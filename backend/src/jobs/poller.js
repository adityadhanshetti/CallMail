import cron from 'node-cron';
import { Integration } from '../models/Integration.js';
import { UserPreference } from '../models/UserPreference.js';
import { Email } from '../models/Email.js';
import { syncAndProcess } from '../services/emailService.js';
import { CallLog } from '../models/CallLog.js';
import { placeCall, dayKeyFor } from '../services/callService.js';
import { logger } from '../utils/logger.js';

/** Every minute: sync users whose own processing interval has elapsed. */
async function pollOnce() {
  const integrations = await Integration.find({ provider: 'gmail', status: 'CONNECTED' }).lean();
  for (const integ of integrations) {
    const prefs = await UserPreference.findOne({ clerkUserId: integ.clerkUserId }).lean();
    const every = (prefs?.ai?.processingFrequencyMinutes ?? 30) * 60_000;
    if (integ.lastSyncAt && Date.now() - new Date(integ.lastSyncAt).getTime() < every) continue;
    try {
      const r = await syncAndProcess(integ.clerkUserId);
      logger.info('Scheduled sync finished', { user: integ.clerkUserId, ...r });
    } catch (err) {
      logger.warn('Scheduled sync failed', { user: integ.clerkUserId, error: err.message });
    }
  }
}

/** Minutes since midnight in the user's own timezone. */
function localMinutes(timezone, date = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).split(':').map(Number);
  return h * 60 + m;
}

/**
 * Every minute: place today's briefing call for users who enabled it, once their preferred time has
 * passed (within a 3-hour window, so a restart at 08:01 still delivers). One scheduled call per local day.
 */
export async function dailyBriefingTick(now = new Date()) {
  const users = await UserPreference.find({ dailyBriefing: true, 'phone.callConsent': true, 'phone.e164': { $ne: null } }).lean();
  for (const p of users) {
    const [ph, pm] = p.preferredCallTime.split(':').map(Number);
    const since = localMinutes(p.timezone, now) - (ph * 60 + pm);
    if (since < 0 || since > 180) continue;
    const dayKey = dayKeyFor(p.timezone, now);
    // Any earlier attempt today (even a failed one) stops retries, so a broken provider can't redial all morning.
    if (await CallLog.exists({ clerkUserId: p.clerkUserId, trigger: 'SCHEDULE', dayKey })) continue;
    try {
      await placeCall(p.clerkUserId, { trigger: 'SCHEDULE' });
    } catch (err) {
      logger.warn('Scheduled briefing call failed', { user: p.clerkUserId, error: err.message });
    }
  }
}

/** Daily: drop stored bodies older than each user's retention window (keeps metadata + analysis). */
async function purgeOldBodies() {
  const prefs = await UserPreference.find({}, 'clerkUserId retentionDays').lean();
  for (const p of prefs) {
    const cutoff = new Date(Date.now() - p.retentionDays * 86_400_000);
    await Email.updateMany({ clerkUserId: p.clerkUserId, receivedAt: { $lt: cutoff }, bodyText: { $ne: null } }, { $unset: { bodyText: '' } });
  }
}

export function startJobs() {
  cron.schedule('* * * * *', () => pollOnce().catch((e) => logger.error(e.message)));
  cron.schedule('* * * * *', () => dailyBriefingTick().catch((e) => logger.error(e.message)));
  cron.schedule('30 3 * * *', () => purgeOldBodies().catch((e) => logger.error(e.message)));
  logger.info('Background jobs scheduled (email polling, daily briefing calls, retention purge)');
}
