import { Email } from '../models/Email.js';
import { Integration } from '../models/Integration.js';
import { fetchRecentEmails } from '../integrations/gmail/client.js';
import { getRefreshToken } from './gmailService.js';
import { resolveGroqKey } from './preferenceService.js';
import { createChatModel } from '../langchain/model.js';
import { createAnalyzeEmailChain } from '../langchain/chains/analyzeEmail.js';
import { applyPriorityRules, classifyByLabels, sanitiseDeadlines } from './priorityRules.js';
import { upsertTasksFromEmail, markOverdue } from './taskService.js';
import { maybeCallForUrgent } from './callService.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const syncing = new Set(); // per-user lock so overlapping polls/clicks do not double-process

/** Analysis for emails that Gmail already labelled promo/spam: free, no LLM call. */
function ruleOnlyAnalysis(email, { category, priority }) {
  return {
    category, priority, importanceScore: 0, summary: email.subject.slice(0, 200), actionRequired: false, recommendedAction: '',
    importantDates: [], organizations: [], financialInformation: [], tasks: [], ruleReasons: ['gmail-label'], source: 'RULES',
  };
}

/**
 * Pipeline for one user: fetch -> dedupe -> analyse -> rules -> store -> tasks.
 * Returns counts. `analyze` can be injected for testing.
 */
export async function syncAndProcess(clerkUserId, { limit = env.EMAIL_FETCH_LIMIT, analyze } = {}) {
  if (syncing.has(clerkUserId)) return { skipped: true, reason: 'sync already running' };
  syncing.add(clerkUserId);
  const result = { fetched: 0, new: 0, processed: 0, failed: 0, tasksTouched: 0 };
  const processedIds = [];
  try {
    const refreshToken = await getRefreshToken(clerkUserId);
    const { apiKey, prefs } = await resolveGroqKey(clerkUserId);
    const { messages, historyId } = await fetchRecentEmails(refreshToken, { limit });
    result.fetched = messages.length;

    // Dedupe: only messages we have never stored for this user.
    const known = new Set((await Email.find({ clerkUserId, gmailMessageId: { $in: messages.map((m) => m.gmailMessageId) } }).select('gmailMessageId')).map((e) => e.gmailMessageId));
    const fresh = messages.filter((m) => !known.has(m.gmailMessageId));
    result.new = fresh.length;

    const run = analyze || createAnalyzeEmailChain(createChatModel({ apiKey, model: prefs.ai?.model }));

    for (const msg of fresh) {
      let doc;
      try {
        doc = await Email.create({ ...msg, clerkUserId, status: 'PENDING' });
      } catch (err) {
        if (err.code === 11000) continue; // raced with another sync; already stored
        throw err;
      }
      try {
        const labelHit = classifyByLabels(msg.labels);
        const analysis = labelHit
          ? ruleOnlyAnalysis(msg, labelHit)
          : { ...applyPriorityRules({ email: msg, analysis: sanitiseDeadlines(await run(msg, { timezone: prefs.timezone })) }), source: 'LLM', model: prefs.ai?.model };
        doc.analysis = analysis;
        doc.status = 'PROCESSED';
        doc.processedAt = new Date();
        await doc.save();
        if (analysis.tasks?.length) {
          const tasks = await upsertTasksFromEmail({ clerkUserId, emailId: doc._id, priority: analysis.priority, tasks: analysis.tasks });
          result.tasksTouched += tasks.length;
        }
        result.processed += 1;
        processedIds.push(doc._id);
      } catch (err) {
        // A bad LLM response must not lose the email: keep it as FAILED and retry on a later sync.
        logger.warn('Email analysis failed', { gmailMessageId: msg.gmailMessageId, error: err.message });
        doc.status = 'FAILED';
        doc.failureReason = String(err.message).slice(0, 300);
        await doc.save();
        result.failed += 1;
      }
    }
    await markOverdue(clerkUserId);
    // Fire-and-forget: a slow or failing call must never delay or break the sync response.
    void maybeCallForUrgent(clerkUserId, processedIds);
    await Integration.updateOne({ clerkUserId, provider: 'gmail' }, { $set: { lastSyncAt: new Date(), lastHistoryId: historyId, lastError: null } });
    return result;
  } catch (err) {
    await Integration.updateOne({ clerkUserId, provider: 'gmail' }, { $set: { lastError: String(err.message).slice(0, 300) } });
    throw err;
  } finally {
    syncing.delete(clerkUserId);
  }
}

/** Re-runs analysis for emails that failed earlier (their body is still stored). */
export async function retryFailed(clerkUserId, { analyze } = {}) {
  const { apiKey, prefs } = await resolveGroqKey(clerkUserId);
  const run = analyze || createAnalyzeEmailChain(createChatModel({ apiKey, model: prefs.ai?.model }));
  const failed = await Email.find({ clerkUserId, status: 'FAILED' }).limit(20);
  let ok = 0;
  for (const doc of failed) {
    try {
      const analysis = applyPriorityRules({ email: doc, analysis: sanitiseDeadlines(await run(doc, { timezone: prefs.timezone })) });
      doc.analysis = { ...analysis, source: 'LLM', model: prefs.ai?.model };
      doc.status = 'PROCESSED';
      doc.failureReason = undefined;
      doc.processedAt = new Date();
      await doc.save();
      if (analysis.tasks.length) await upsertTasksFromEmail({ clerkUserId, emailId: doc._id, priority: analysis.priority, tasks: analysis.tasks });
      ok += 1;
    } catch (err) {
      doc.failureReason = String(err.message).slice(0, 300);
      await doc.save();
    }
  }
  return { retried: failed.length, recovered: ok };
}

export async function listEmails(clerkUserId, { page, pageSize, category, priority, q, from }) {
  const filter = { clerkUserId };
  if (category) filter['analysis.category'] = category;
  if (priority) filter['analysis.priority'] = priority;
  if (from) filter.fromEmail = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ subject: rx }, { 'analysis.summary': rx }, { fromName: rx }];
  }
  const [items, total] = await Promise.all([
    Email.find(filter).select('-bodyText').sort({ receivedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Email.countDocuments(filter),
  ]);
  return { items, total, page, pageSize };
}
