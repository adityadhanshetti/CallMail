import fs from 'node:fs/promises';
import path from 'node:path';
import { DailyReport } from '../models/DailyReport.js';
import { getTtsProvider } from '../integrations/tts/index.js';
import { resolveGroqKey } from './preferenceService.js';
import { enforceWordLimit, countWords } from '../langchain/chains/summarize.js';
import { MAX_BRIEFING_SECONDS } from '../constants/index.js';
import { notFound } from '../utils/errors.js';

export const AUDIO_ROOT = path.resolve('storage', 'audio');
const safe = (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, '_');

/** Synthesises the report's script. If the audio runs past a minute, the script is trimmed and retried once. */
export async function generateAudio(clerkUserId, reportId, { provider = 'groq-orpheus', tts } = {}) {
  const report = await DailyReport.findOne({ _id: reportId, clerkUserId });
  if (!report) throw notFound('Report not found');
  const { apiKey, prefs } = await resolveGroqKey(clerkUserId);
  const engine = tts || getTtsProvider(provider);
  const voice = prefs.ai?.voice || 'hannah';

  try {
    let script = report.script;
    let speech = await engine.generateSpeech(script, { voice, apiKey });
    if (speech.durationSeconds > MAX_BRIEFING_SECONDS) {
      // Scale the word budget by how much we overshot (with a safety margin), then re-synthesise.
      const budget = Math.floor(countWords(script) * (MAX_BRIEFING_SECONDS / speech.durationSeconds) * 0.9);
      script = enforceWordLimit(script, Math.max(30, budget));
      speech = await engine.generateSpeech(script, { voice, apiKey });
      report.script = script;
      report.wordCount = countWords(script);
    }
    const dir = path.join(AUDIO_ROOT, safe(clerkUserId));
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(safe(clerkUserId), `${report._id}.${speech.extension}`);
    await fs.writeFile(path.join(AUDIO_ROOT, file), speech.buffer);
    report.audio = {
      status: 'READY', file, durationSeconds: Math.round(speech.durationSeconds * 10) / 10,
      provider: speech.provider, voice: speech.voice, characters: speech.characters,
    };
  } catch (err) {
    report.audio = { status: 'FAILED', error: String(err.message).slice(0, 300) };
    await report.save();
    throw err;
  }
  await report.save();
  return report;
}

/** Resolves the audio path only inside the user's own folder (ownership + traversal check). */
export async function getAudioPath(clerkUserId, reportId) {
  const report = await DailyReport.findOne({ _id: reportId, clerkUserId }).lean();
  if (!report || report.audio?.status !== 'READY') throw notFound('Audio not available');
  const full = path.resolve(AUDIO_ROOT, report.audio.file);
  if (!full.startsWith(path.join(AUDIO_ROOT, safe(clerkUserId)))) throw notFound('Audio not available');
  return full;
}
