import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPriorityRules, classifyByLabels, sanitiseDeadlines } from '../src/services/priorityRules.js';
import { chunkForTts } from '../src/integrations/tts/chunker.js';
import { buildWav, concatWav } from '../src/integrations/tts/wav.js';
import { enforceWordLimit, countWords } from '../src/langchain/chains/summarize.js';
import { fingerprintOf } from '../src/services/taskService.js';
import { encrypt, decrypt, signState, verifyState } from '../src/utils/crypto.js';
import { parseFrom, parseMessage } from '../src/integrations/gmail/parser.js';
import { normalisePhone } from '../src/services/preferenceService.js';

const base = { category: 'WORK', priority: 'P3', importanceScore: 20, summary: 's', actionRequired: false, recommendedAction: '', tasks: [], importantDates: [], organizations: [], financialInformation: [] };

test('rules raise interview emails to at least P1', () => {
  const r = applyPriorityRules({ email: { subject: 'Interview invitation', bodyText: 'Please confirm' }, analysis: base });
  assert.equal(r.priority, 'P1');
  assert.ok(r.ruleReasons.includes('interview'));
});

test('promotional text saying "urgent" can never become urgent', () => {
  const r = applyPriorityRules({ email: { subject: 'URGENT sale ends today!!', bodyText: 'asap deadline' }, analysis: { ...base, category: 'PROMOTIONAL', priority: 'P0' } });
  assert.equal(r.priority, 'P3');
});

test('spam is forced to P4', () => {
  assert.equal(applyPriorityRules({ email: { subject: 'x' }, analysis: { ...base, category: 'SPAM', priority: 'P1' } }).priority, 'P4');
});

test('imminent deadline escalates to P0', () => {
  const now = new Date('2026-01-01T10:00:00Z');
  const task = { title: 't', description: '', deadline: '2026-01-01T12:00:00Z', deadlineUncertain: false };
  assert.equal(applyPriorityRules({ email: { subject: 'hi', bodyText: '' }, analysis: { ...base, tasks: [task] }, now }).priority, 'P0');
});

test('gmail labels classify promo/spam without an LLM', () => {
  assert.deepEqual(classifyByLabels(['INBOX', 'CATEGORY_PROMOTIONS']), { category: 'PROMOTIONAL', priority: 'P4' });
  assert.equal(classifyByLabels(['INBOX']), null);
});

test('invalid LLM dates are dropped and flagged uncertain, not guessed', () => {
  const out = sanitiseDeadlines({ ...base, tasks: [{ title: 't', description: '', deadline: 'next Friday-ish', deadlineUncertain: false }] });
  assert.equal(out.tasks[0].deadline, null);
  assert.equal(out.tasks[0].deadlineUncertain, true);
});

test('TTS chunks never exceed 200 chars and keep all words', () => {
  const text = 'Good morning. ' + 'You have three important emails from your university about the project submission. '.repeat(6) + 'x'.repeat(250);
  const chunks = chunkForTts(text);
  assert.ok(chunks.every((c) => c.length <= 200));
  assert.equal(chunks.join(' ').replace(/\s/g, ''), text.replace(/\s/g, ''));
});

test('WAV chunks are stitched into one valid file with correct duration', () => {
  const pcm = Buffer.alloc(24000 * 2); // 1s of 24kHz mono 16-bit silence
  const wav = buildWav({ channels: 1, sampleRate: 24000, bitsPerSample: 16, pcm });
  const { buffer, durationSeconds } = concatWav([wav, wav], 0);
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
  assert.ok(Math.abs(durationSeconds - 2) < 0.01);
});

test('word limit trims on sentence boundaries and strips markdown', () => {
  const t = '**Hello there.** One two three four five. Six seven eight nine ten eleven twelve.';
  const out = enforceWordLimit(t, 8);
  assert.ok(countWords(out) <= 8);
  assert.ok(out.endsWith('.') && !out.includes('*'));
});

test('task fingerprints collapse near-duplicates', () => {
  assert.equal(fingerprintOf('Confirm the interview availability!'), fingerprintOf('confirm interview availability'));
});

test('encryption round-trips and state is tamper-proof', () => {
  assert.equal(decrypt(encrypt('gsk_secret')), 'gsk_secret');
  assert.notEqual(encrypt('a'), encrypt('a'));
  const s = signState('user_1');
  assert.equal(verifyState(s), 'user_1');
  assert.equal(verifyState(s.replace(/.$/, 'x')), null);
  assert.equal(verifyState(signState('user_1', -1)), null);
});

test('gmail parsing handles names, html-only bodies and attachments', () => {
  assert.deepEqual(parseFrom('"HR Team" <HR@Corp.com>'), { name: 'HR Team', email: 'hr@corp.com' });
  const html = Buffer.from('<p>Hello <b>world</b></p><img src="https://t.co/pixel.gif"><style>p{}</style>').toString('base64url');
  const msg = parseMessage({
    id: 'm1', threadId: 't1', internalDate: '1767225600000', snippet: 'snip', labelIds: ['INBOX'],
    payload: {
      headers: [{ name: 'From', value: 'A <a@b.com>' }, { name: 'Subject', value: 'Hi' }],
      mimeType: 'multipart/mixed',
      parts: [{ mimeType: 'text/html', body: { data: html } }, { mimeType: 'application/pdf', filename: 'cv.pdf', body: { attachmentId: 'x', size: 10 } }],
    },
  });
  assert.equal(msg.bodyText, 'Hello world');
  assert.deepEqual(msg.attachments, [{ filename: 'cv.pdf', mimeType: 'application/pdf', size: 10 }]);
});

test('phone validation accepts Indian mobiles and rejects junk', () => {
  assert.equal(normalisePhone({ countryCode: 'IN', number: '98765 43210' }).e164, '+919876543210');
  assert.throws(() => normalisePhone({ countryCode: 'IN', number: '12345' }));
});
