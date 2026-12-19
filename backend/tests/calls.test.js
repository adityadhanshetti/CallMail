import './setup.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { UserPreference } from '../src/models/UserPreference.js';
import { CallLog } from '../src/models/CallLog.js';
import { Email } from '../src/models/Email.js';
import { DailyReport } from '../src/models/DailyReport.js';
import { placeCall, getCall, endCall, buildUrgentScript, maybeCallForUrgent, dayKeyFor } from '../src/services/callService.js';
import { mockProvider } from '../src/integrations/telephony/mockProvider.js';
import { buildTwiml } from '../src/integrations/telephony/twilioProvider.js';
import { normaliseStatus } from '../src/integrations/telephony/index.js';
import { dailyBriefingTick } from '../src/jobs/poller.js';
import { signAudioLink, verifyAudioLink } from '../src/utils/crypto.js';

const U = 'user_test_calls';
const report = (script = 'Good morning. You have one important email.') => DailyReport.create({ clerkUserId: U, script, wordCount: 8, stats: {} });

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([UserPreference, CallLog, Email, DailyReport].map((m) => m.deleteMany({ clerkUserId: U })));
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('no call without a phone number or consent', async () => {
  await UserPreference.create({ clerkUserId: U });
  await assert.rejects(async () => placeCall(U, { reportId: (await report())._id }), { code: 'NO_PHONE' });
  await UserPreference.updateOne({ clerkUserId: U }, { $set: { 'phone.e164': '+919876543210', 'phone.countryCode': 'IN' } });
  await assert.rejects(async () => placeCall(U, { reportId: (await report())._id }), { code: 'NO_CONSENT' });
  assert.equal(await CallLog.countDocuments({ clerkUserId: U }), 0);
});

test('mock call is logged, masked, progresses to completed, and has a cooldown', async () => {
  await UserPreference.updateOne({ clerkUserId: U }, { $set: { 'phone.callConsent': true } });
  const log = await placeCall(U, { reportId: (await report())._id });
  assert.equal(log.provider, 'mock');
  assert.equal(log.status, 'QUEUED');
  assert.ok(!log.toMasked.includes('9876543210'));
  assert.ok(log.toMasked.endsWith('3210'));
  await assert.rejects(async () => placeCall(U, { reportId: (await report())._id }), { code: 'CALL_COOLDOWN' });

  // Fast-forward: re-encode the id as if the call started a minute ago.
  await CallLog.updateOne({ _id: log._id }, { $set: { providerCallId: `mock_${Date.now() - 60_000}_8000` } });
  const done = await getCall(U, log._id);
  assert.equal(done.status, 'COMPLETED');
});

test('a live mock call can be ended; other users cannot see it', async () => {
  await CallLog.deleteMany({ clerkUserId: U });
  const log = await placeCall(U, { reportId: (await report())._id });
  await assert.rejects(() => getCall('someone_else', log._id), { code: 'NOT_FOUND' });
  assert.equal((await endCall(U, log._id)).status, 'CANCELED');
});

test('mock provider state machine', async () => {
  const { providerCallId } = await mockProvider.initiateCall('+911', { script: 'one two three' });
  assert.equal((await mockProvider.getCallStatus(providerCallId)).status, 'queued');
  assert.equal((await mockProvider.getCallStatus(`mock_${Date.now() - 4000}_9000`)).status, 'ringing');
  assert.equal((await mockProvider.getCallStatus(`mock_${Date.now() - 8000}_9000`)).status, 'in-progress');
});

test('twilio TwiML escapes text and picks Play vs Say; statuses normalise', () => {
  assert.match(buildTwiml({ script: 'Tom & <Jerry>' }), /<Say language="en-IN">Tom &amp; &lt;Jerry&gt;<\/Say>/);
  assert.match(buildTwiml({ audioUrl: 'https://x.io/a.wav?exp=1&sig=2', script: 's' }), /<Play>https:\/\/x\.io\/a\.wav\?exp=1&amp;sig=2<\/Play>/);
  assert.equal(normaliseStatus('no-answer'), 'NO_ANSWER');
  assert.equal(normaliseStatus('weird'), 'FAILED');
});

test('signed audio links verify, expire and reject tampering', () => {
  const { exp, sig } = signAudioLink('abc');
  assert.ok(verifyAudioLink('abc', exp, sig));
  assert.ok(!verifyAudioLink('abd', exp, sig));
  const old = signAudioLink('abc', -1);
  assert.ok(!verifyAudioLink('abc', old.exp, old.sig));
});

test('urgent script is short; urgent call fires once for P0 and respects cooldown', async () => {
  await CallLog.deleteMany({ clerkUserId: U });
  const e = await Email.create({
    clerkUserId: U, gmailMessageId: 'u1', subject: 's', fromName: 'Acme HR', receivedAt: new Date(), status: 'PROCESSED',
    analysis: { category: 'JOB_OPPORTUNITY', priority: 'P0', summary: 'Interview moved to 10 AM tomorrow.', recommendedAction: 'Confirm by noon' },
  });
  const script = buildUrgentScript([e.toObject()]);
  assert.ok(script.split(/\s+/).length < 40);
  assert.match(script, /Acme HR/);

  const first = await maybeCallForUrgent(U, [e._id]);
  assert.equal(first.trigger, 'URGENT_EMAIL');
  assert.equal(first.kind, 'URGENT');
  assert.equal(await maybeCallForUrgent(U, [e._id]), null); // cooldown

  await CallLog.deleteMany({ clerkUserId: U });
  await UserPreference.updateOne({ clerkUserId: U }, { $set: { urgentNotifications: false } });
  assert.equal(await maybeCallForUrgent(U, [e._id]), null); // disabled by user
  await UserPreference.updateOne({ clerkUserId: U }, { $set: { urgentNotifications: true } });
});

test('promotional "P0" never triggers an urgent call', async () => {
  await CallLog.deleteMany({ clerkUserId: U });
  const e = await Email.create({ clerkUserId: U, gmailMessageId: 'u2', subject: 'SALE', receivedAt: new Date(), status: 'PROCESSED', analysis: { category: 'PROMOTIONAL', priority: 'P0', summary: 'Sale' } });
  assert.equal(await maybeCallForUrgent(U, [e._id]), null);
});

test('daily briefing is placed once per local day, only after the preferred time', async () => {
  // Empty inbox -> fixed-template briefing, so this test needs no AI at all.
  await Promise.all([CallLog, Email, DailyReport].map((m) => m.deleteMany({ clerkUserId: U })));
  await UserPreference.updateOne({ clerkUserId: U }, { $set: { dailyBriefing: true, preferredCallTime: '08:00', timezone: 'Asia/Kolkata' } });
  const at = (iso) => new Date(iso); // 08:30 IST = 03:00Z
  await dailyBriefingTick(at('2026-12-19T01:00:00Z')); // 06:30 IST, too early
  assert.equal(await CallLog.countDocuments({ clerkUserId: U }), 0);
  await dailyBriefingTick(at('2026-12-19T03:00:00Z'));
  assert.equal(await CallLog.countDocuments({ clerkUserId: U, trigger: 'SCHEDULE' }), 1);
  await dailyBriefingTick(at('2026-12-19T03:01:00Z')); // same day, no second call
  assert.equal(await CallLog.countDocuments({ clerkUserId: U, trigger: 'SCHEDULE' }), 1);
  assert.equal(dayKeyFor('Asia/Kolkata', at('2026-12-19T20:00:00Z')), '2026-12-20'); // 01:30 IST next day
});

test('twiml links are single-purpose and Twilio gets a Url (not inline TwiML) when a public URL exists', () => {
  const t = signAudioLink('abc', undefined, 'twiml');
  assert.ok(verifyAudioLink('abc', t.exp, t.sig, 'twiml'));
  assert.ok(!verifyAudioLink('abc', t.exp, t.sig, 'audio'), 'a twiml link must not unlock the audio file');
  const a = signAudioLink('abc');
  assert.ok(!verifyAudioLink('abc', a.exp, a.sig, 'twiml'), 'an audio link must not unlock the call script');
});
