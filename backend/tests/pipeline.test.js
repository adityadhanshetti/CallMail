import './setup.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { RunnableLambda } from '@langchain/core/runnables';
import { createAnalyzeEmailChain } from '../src/langchain/chains/analyzeEmail.js';
import { createBriefingChain, countWords } from '../src/langchain/chains/summarize.js';
import { Email } from '../src/models/Email.js';
import { Task } from '../src/models/Task.js';
import { upsertTasksFromEmail } from '../src/services/taskService.js';
import { collectFacts, generateSummary } from '../src/services/summaryService.js';
import { generateAudio } from '../src/services/voiceService.js';
import { buildWav } from '../src/integrations/tts/wav.js';
import { chunkForTts } from '../src/integrations/tts/chunker.js';
import { UserPreference } from '../src/models/UserPreference.js';

const U = 'user_test_pipeline';
const goodAnalysis = {
  category: 'JOB_OPPORTUNITY', priority: 'P1', importanceScore: 80, summary: 'Acme invites you to an interview.', actionRequired: true,
  recommendedAction: 'Confirm availability', importantDates: [], organizations: ['Acme'], financialInformation: [],
  tasks: [{ title: 'Confirm interview availability', description: 'Reply to Acme', deadline: null, deadlineUncertain: true }],
};
// Fake LangChain chat model: withStructuredOutput returns a runnable producing a canned object.
const fakeModel = (obj) => ({ withStructuredOutput: () => RunnableLambda.from(async () => obj) });

// Plain-text chat model (the briefing is free text, not JSON).
const textModel = (...answers) => {
  let i = 0;
  return RunnableLambda.from(async () => {
    const a = answers[Math.min(i++, answers.length - 1)];
    if (a instanceof Error) throw a;
    return a;
  });
};

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Email.deleteMany({ clerkUserId: U }), Task.deleteMany({ clerkUserId: U }), mongoose.model('DailyReport').deleteMany({ clerkUserId: U }), UserPreference.deleteMany({ clerkUserId: U })]);
  await Promise.all([Email.init(), Task.init()]); // make sure unique indexes exist
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('analysis chain validates structured output with Zod', async () => {
  const analyze = createAnalyzeEmailChain(fakeModel(goodAnalysis));
  const out = await analyze({ fromName: 'HR', fromEmail: 'hr@acme.com', subject: 'Interview', receivedAt: new Date(), bodyText: 'Please confirm' });
  assert.equal(out.category, 'JOB_OPPORTUNITY');
  const bad = createAnalyzeEmailChain(fakeModel({ ...goodAnalysis, category: 'NOT_A_CATEGORY' }));
  await assert.rejects(() => bad({ subject: 's', receivedAt: new Date(), bodyText: '' }));
});

test('same gmail message cannot be stored twice for a user', async () => {
  const doc = { clerkUserId: U, gmailMessageId: 'dup1', subject: 's', receivedAt: new Date() };
  await Email.create(doc);
  await assert.rejects(() => Email.create(doc), /E11000/);
});

test('duplicate tasks are merged, earlier deadline wins', async () => {
  const e1 = new mongoose.Types.ObjectId();
  const e2 = new mongoose.Types.ObjectId();
  const mk = (deadline) => [{ title: 'Confirm interview availability', description: 'd', deadline, deadlineUncertain: false }];
  await upsertTasksFromEmail({ clerkUserId: U, emailId: e1, priority: 'P1', tasks: mk('2099-01-10T00:00:00.000Z') });
  await upsertTasksFromEmail({ clerkUserId: U, emailId: e2, priority: 'P1', tasks: mk('2099-01-05T00:00:00.000Z') });
  const tasks = await Task.find({ clerkUserId: U });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].deadline.toISOString(), '2099-01-05T00:00:00.000Z');
  assert.equal(tasks[0].relatedEmailIds.length, 2);
});

test('summary stays under the word budget even if the LLM rambles, and audio is stored', async () => {
  await Email.create({ clerkUserId: U, gmailMessageId: 'imp1', subject: 'Interview', fromName: 'Acme', receivedAt: new Date(), status: 'PROCESSED', analysis: { ...goodAnalysis, ruleReasons: [], source: 'LLM' } });
  const facts = await collectFacts(U);
  assert.equal(facts.stats.important, 1);
  assert.equal(facts.stats.pendingTasks, 1);

  const ramble = Array.from({ length: 60 }, (_, i) => `This is a long sentence number ${i} that keeps going on.`).join(' ');
  const writer = createBriefingChain(textModel(ramble), { maxWords: 110 });
  const report = await generateSummary(U, { writer });
  assert.ok(report.wordCount <= 110, `got ${report.wordCount} words`);
  assert.equal(report.stats.important, 1);

  // Fake TTS: 1 second of audio per chunk -> well under a minute.
  const tts = {
    async generateSpeech(text) {
      const n = chunkForTts(text).length;
      const pcm = Buffer.alloc(24000 * 2 * n);
      return { buffer: buildWav({ channels: 1, sampleRate: 24000, bitsPerSample: 16, pcm }), extension: 'wav', durationSeconds: n, characters: text.length, provider: 'fake', voice: 'hannah' };
    },
  };
  const withAudio = await generateAudio(U, report._id, { tts });
  assert.equal(withAudio.audio.status, 'READY');
  assert.ok(withAudio.audio.durationSeconds <= 60);
});

test('with nothing important, no LLM call is made (zero token cost)', async () => {
  await Email.deleteMany({ clerkUserId: U });
  await Task.deleteMany({ clerkUserId: U });
  const writer = async () => {
    throw new Error('LLM must not be called');
  };
  await UserPreference.updateOne({ clerkUserId: U }, { $setOnInsert: { clerkUserId: U } }, { upsert: true });
  const report = await generateSummary(U, { writer });
  assert.ok(countWords(report.script) < 40);
});

test('briefing survives an empty or failing model answer (json_validate_failed): retries, then falls back', async () => {
  const jsonFail = Object.assign(new Error('400 json_validate_failed'), { status: 400 });
  const okText = 'Good day! You received three emails and one is important. Acme needs your reply about the interview.';
  const fallback = () => 'Fallback briefing built from stored facts, so you still get a call that makes sense today.';
  // First attempt fails, second works: model text is used.
  assert.equal(await createBriefingChain(textModel(jsonFail, okText), { maxWords: 110, fallback })({ period: 'p', facts: 'f' }), okText);
  // Empty then error: deterministic fallback is used instead of failing the request.
  assert.equal(await createBriefingChain(textModel('', jsonFail), { maxWords: 110, fallback })({ period: 'p', facts: 'f' }), fallback());
  // A bad key is not retried or hidden.
  const badKey = Object.assign(new Error('401'), { status: 401 });
  await assert.rejects(() => createBriefingChain(textModel(badKey), { maxWords: 110, fallback })({ period: 'p', facts: 'f' }), /401/);
});

test('email analysis retries once on an empty structured answer', async () => {
  let calls = 0;
  const flaky = { withStructuredOutput: () => RunnableLambda.from(async () => { if (calls++ === 0) throw Object.assign(new Error('json_validate_failed'), { status: 400 }); return goodAnalysis; }) };
  const out = await createAnalyzeEmailChain(flaky)({ subject: 's', receivedAt: new Date(), bodyText: 'x' });
  assert.equal(out.category, 'JOB_OPPORTUNITY');
  assert.equal(calls, 2);
});
