import { CallLog } from '../models/CallLog.js';
import { DailyReport } from '../models/DailyReport.js';
import { Email } from '../models/Email.js';
import { getTelephony, normaliseStatus, TERMINAL } from '../integrations/telephony/index.js';
import { getOrCreatePreferences } from './preferenceService.js';
import { generateSummary } from './summaryService.js';
import { generateAudio } from './voiceService.js';
import { signAudioLink } from '../utils/crypto.js';
import { enforceWordLimit, countWords } from '../langchain/chains/summarize.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { AppError, notFound, preconditionFailed } from '../utils/errors.js';

const maskNumber = (e164) => `${e164.slice(0, 3)} ••••• •${e164.slice(-4)}`;

/** User-local calendar date, e.g. 2026-12-19, so "once a day" respects the user's timezone. */
export const dayKeyFor = (timezone, date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(date);

export function telephonyStatus() {
  const p = getTelephony();
  return {
    provider: p.name,
    live: p.live,
    configured: p.name === 'mock' ? true : Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER),
    // Groq voice can only be played if the provider can reach this machine from the internet.
    playsGroqVoice: p.live && Boolean(env.PUBLIC_BASE_URL),
    minGapMinutes: env.CALL_MIN_GAP_MINUTES,
  };
}

/** Everything that must be true before ANY call: consent and a number on file. */
async function requireCallable(clerkUserId) {
  const prefs = await getOrCreatePreferences(clerkUserId);
  if (!prefs.phone?.e164) throw preconditionFailed('Add your mobile number in Settings first', 'NO_PHONE');
  if (!prefs.phone.callConsent) throw preconditionFailed('You have not consented to calls. Enable it in Settings', 'NO_CONSENT');
  return prefs;
}

/**
 * Places one call. Order matters: consent -> rate limits -> script/audio -> provider -> log.
 * trigger: USER (button), SCHEDULE (daily briefing), URGENT_EMAIL.
 */
export async function placeCall(clerkUserId, { reportId, trigger = 'USER', kind = 'BRIEFING' } = {}) {
  const prefs = await requireCallable(clerkUserId);
  const provider = getTelephony();
  const dayKey = dayKeyFor(prefs.timezone);

  // Rate limits protect your phone and your wallet.
  if (trigger === 'USER') {
    const recent = await CallLog.findOne({ clerkUserId, trigger: 'USER', status: { $ne: 'FAILED' }, createdAt: { $gt: new Date(Date.now() - env.CALL_MIN_GAP_MINUTES * 60_000) } });
    if (recent) throw new AppError(`Please wait ${env.CALL_MIN_GAP_MINUTES} minutes between calls`, 429, 'CALL_COOLDOWN');
  }
  if (trigger === 'SCHEDULE' && (await CallLog.exists({ clerkUserId, trigger: 'SCHEDULE', dayKey, status: { $ne: 'FAILED' } }))) {
    throw new AppError('Daily briefing already called today', 409, 'ALREADY_CALLED_TODAY');
  }
  if (trigger === 'URGENT_EMAIL') {
    const since = new Date(Date.now() - prefs.urgentCooldownMinutes * 60_000);
    if (await CallLog.exists({ clerkUserId, trigger: 'URGENT_EMAIL', status: { $ne: 'FAILED' }, createdAt: { $gt: since } })) {
      throw new AppError('Urgent-call cooldown active', 429, 'URGENT_COOLDOWN');
    }
  }

  let report = reportId ? await DailyReport.findOne({ _id: reportId, clerkUserId }) : null;
  if (reportId && !report) throw notFound('Briefing not found');
  if (!report) report = await generateSummary(clerkUserId, { hours: 24, type: trigger === 'SCHEDULE' ? 'DAILY' : 'ON_DEMAND' });

  // Use the Groq voice only when the provider can fetch it; otherwise the provider reads the script.
  let audioUrl;
  let twimlUrl;
  if (provider.live && env.PUBLIC_BASE_URL) {
    if (report.audio?.status !== 'READY') report = await generateAudio(clerkUserId, report._id);
    const { exp, sig } = signAudioLink(report._id.toString());
    const root = env.PUBLIC_BASE_URL.replace(/\/$/, '');
    audioUrl = `${root}/api/public/audio/${report._id}?exp=${exp}&sig=${sig}`;
    const t = signAudioLink(report._id.toString(), undefined, 'twiml');
    twimlUrl = `${root}/api/public/twiml/${report._id}?exp=${t.exp}&sig=${t.sig}`;
  }

  const log = await CallLog.create({
    clerkUserId, reportId: report._id, kind, trigger, provider: provider.name, toMasked: maskNumber(prefs.phone.e164),
    deliveredWith: audioUrl ? 'AUDIO' : 'SCRIPT', scriptPreview: report.script.slice(0, 160), dayKey,
  });
  try {
    const r = await provider.initiateCall(prefs.phone.e164, { script: report.script, audioUrl, twimlUrl });
    log.providerCallId = r.providerCallId;
    log.status = normaliseStatus(r.status);
    await log.save();
    logger.info('Call initiated', { provider: provider.name, trigger, callId: log.id });
  } catch (err) {
    log.status = 'FAILED';
    log.error = String(err.message).slice(0, 300);
    await log.save();
    throw err;
  }
  return log;
}

/** Refreshes a non-finished call from the provider (the UI polls this while a call is live). */
export async function getCall(clerkUserId, id) {
  const log = await CallLog.findOne({ _id: id, clerkUserId });
  if (!log) throw notFound('Call not found');
  if (!TERMINAL.includes(log.status) && log.providerCallId) {
    try {
      const s = await getTelephony(log.provider).getCallStatus(log.providerCallId);
      log.status = normaliseStatus(s.status);
      if (s.durationSeconds != null) log.durationSeconds = s.durationSeconds;
      await log.save();
    } catch (err) {
      logger.warn('Call status refresh failed', { callId: log.id, error: err.message });
    }
  }
  return log;
}

export async function endCall(clerkUserId, id) {
  const log = await getCall(clerkUserId, id);
  if (TERMINAL.includes(log.status)) return log;
  await getTelephony(log.provider).endCall(log.providerCallId);
  log.status = 'CANCELED';
  await log.save();
  return log;
}

export const listCalls = (clerkUserId, limit = 30) => CallLog.find({ clerkUserId }).sort({ createdAt: -1 }).limit(limit).lean();

/** Deterministic, no-LLM script for an urgent email: short enough to be spoken in ~20 seconds. */
export function buildUrgentScript(emails) {
  const lead = emails[0];
  const who = lead.fromName || lead.fromEmail?.split('@')[1]?.split('.')[0] || 'someone';
  const more = emails.length > 1 ? ` You have ${emails.length - 1} more urgent ${emails.length === 2 ? 'email' : 'emails'} waiting.` : '';
  const action = lead.analysis.recommendedAction ? ` Suggested action: ${lead.analysis.recommendedAction}.` : '';
  return enforceWordLimit(`Urgent email from ${who}. ${lead.analysis.summary.replace(/\.$/, '')}.${action}${more}`, 60);
}

/**
 * Called after a sync with the emails it just analysed. Calls only for genuine P0 emails, only if the user
 * enabled urgent alerts, and never twice within the cooldown. Failures never break the sync.
 */
export async function maybeCallForUrgent(clerkUserId, emailIds) {
  try {
    const prefs = await getOrCreatePreferences(clerkUserId);
    if (!prefs.urgentNotifications || !prefs.phone?.callConsent || !emailIds.length) return null;
    const urgent = await Email.find({ _id: { $in: emailIds }, 'analysis.priority': 'P0', 'analysis.category': { $nin: ['PROMOTIONAL', 'SPAM'] } }).lean();
    if (!urgent.length) return null;
    const script = buildUrgentScript(urgent);
    const report = await DailyReport.create({
      clerkUserId, type: 'URGENT', periodStart: new Date(), periodEnd: new Date(), script, wordCount: countWords(script),
      stats: { total: urgent.length, urgent: urgent.length }, sourceEmailIds: urgent.map((e) => e._id),
    });
    return await placeCall(clerkUserId, { reportId: report._id, trigger: 'URGENT_EMAIL', kind: 'URGENT' });
  } catch (err) {
    logger.warn('Urgent call skipped', { user: clerkUserId, reason: err.code || err.message });
    return null;
  }
}
