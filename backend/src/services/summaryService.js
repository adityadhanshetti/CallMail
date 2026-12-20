import { Email } from '../models/Email.js';
import { Task } from '../models/Task.js';
import { DailyReport } from '../models/DailyReport.js';
import { resolveGroqKey } from './preferenceService.js';
import { markOverdue } from './taskService.js';
import { createChatModel } from '../langchain/model.js';
import { createBriefingChain, emptyBriefing, enforceWordLimit, countWords } from '../langchain/chains/summarize.js';
import { env } from '../config/env.js';

const spokenDate = (d, tz) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(new Date(d));
const orgOf = (e) => e.fromName || e.fromEmail?.split('@')[1]?.split('.')[0] || 'someone';

/** Counts come from the database, never from the LLM, so they are always correct. */
export async function collectFacts(clerkUserId, { hours = 24, timezone = 'Asia/Kolkata' } = {}) {
  await markOverdue(clerkUserId);
  const since = new Date(Date.now() - hours * 3600e3);
  const emails = await Email.find({ clerkUserId, receivedAt: { $gte: since }, status: 'PROCESSED' }).sort({ 'analysis.importanceScore': -1 }).lean();
  const count = (fn) => emails.filter(fn).length;
  const important = emails.filter((e) => ['P0', 'P1'].includes(e.analysis.priority));
  const open = { clerkUserId, status: { $in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] } };
  const [pendingTasks, nextTask, tasksExtracted] = await Promise.all([
    Task.countDocuments(open),
    Task.findOne({ ...open, deadline: { $gte: new Date() } }).sort({ deadline: 1 }).lean(),
    Task.countDocuments({ clerkUserId, createdAt: { $gte: since } }),
  ]);
  const stats = {
    total: emails.length,
    important: important.length,
    urgent: count((e) => e.analysis.priority === 'P0'),
    promotional: count((e) => e.analysis.category === 'PROMOTIONAL'),
    spam: count((e) => e.analysis.category === 'SPAM'),
    tasksExtracted,
    pendingTasks,
    upcomingDeadlines: nextTask ? 1 : 0,
  };
  const top = important.slice(0, 3);
  const factLines = [
    `Emails received: ${stats.total}. Important: ${stats.important}. Urgent: ${stats.urgent}. Promotional or spam (ignore): ${stats.promotional + stats.spam}.`,
    ...top.map((e, i) => `Important ${i + 1} [${e.analysis.priority}] from ${orgOf(e)}: ${e.analysis.summary}${e.analysis.recommendedAction ? ` Action: ${e.analysis.recommendedAction}` : ''}`),
    `Pending tasks: ${pendingTasks}.`,
    nextTask ? `Nearest deadline: "${nextTask.title}" on ${spokenDate(nextTask.deadline, timezone)}.` : 'No upcoming deadlines.',
  ];
  return { stats, top, facts: factLines.join('\n'), sourceEmailIds: top.map((e) => e._id), hasSubstance: stats.important > 0 || pendingTasks > 0 };
}

/** Used when the model gives no usable text: still a correct, short briefing, built only from stored facts. */
export function templateBriefing(data, period) {
  const { stats, top } = data;
  const parts = [`Good day! You received ${stats.total} emails ${period}, and ${stats.important} of them are important.`];
  for (const e of top.slice(0, 2)) parts.push(`${orgOf(e)}: ${e.analysis.summary.replace(/[.!?]+$/, '')}.`);
  if (stats.pendingTasks) parts.push(`You have ${stats.pendingTasks} pending ${stats.pendingTasks === 1 ? 'task' : 'tasks'}.`);
  return parts.join(' ');
}

/**
 * Builds the <1 minute briefing. The LLM is called only when there is something worth saying;
 * otherwise a fixed template is used (zero tokens). Word budget is enforced deterministically.
 */
export async function generateSummary(clerkUserId, { hours = 24, type = 'ON_DEMAND', maxWords = env.SUMMARY_MAX_WORDS, writer } = {}) {
  const { apiKey, prefs } = await resolveGroqKey(clerkUserId);
  const data = await collectFacts(clerkUserId, { hours, timezone: prefs.timezone });
  const period = hours <= 24 ? 'in the last day' : `in the last ${Math.round(hours / 24)} days`;

  let script;
  if (!data.hasSubstance) {
    script = data.stats.total ? `Good day! You received ${data.stats.total} emails ${period}, and none of them need your attention. You have no pending tasks.` : emptyBriefing(period);
  } else {
    const write = writer || createBriefingChain(createChatModel({ apiKey, model: prefs.ai?.model, temperature: 0.3 }), { maxWords, fallback: () => templateBriefing(data, period) });
    script = await write({ period, facts: data.facts, language: 'English' });
  }
  script = enforceWordLimit(script, maxWords);

  return DailyReport.create({
    clerkUserId,
    type,
    periodStart: new Date(Date.now() - hours * 3600e3),
    periodEnd: new Date(),
    stats: data.stats,
    script,
    wordCount: countWords(script),
    sourceEmailIds: data.sourceEmailIds,
  });
}

export const listReports = (clerkUserId, limit = 20) => DailyReport.find({ clerkUserId }).sort({ createdAt: -1 }).limit(limit).lean();
