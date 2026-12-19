import Groq from 'groq-sdk';
import { env } from '../../config/env.js';
import { withRetry } from '../../utils/retry.js';
import { chunkForTts } from './chunker.js';
import { concatWav } from './wav.js';
import { AppError } from '../../utils/errors.js';

/**
 * Groq Orpheus TTS adapter. Implements the common interface:
 *   generateSpeech(text, { voice, apiKey }) -> { buffer, mimeType, extension, durationSeconds, characters, provider, voice }
 * Facts verified against console.groq.com/docs/text-to-speech: max 200 chars/request, WAV only, paid per character.
 */
export const groqTtsProvider = {
  name: 'groq-orpheus',

  async generateSpeech(text, { voice = 'hannah', apiKey } = {}) {
    if (!apiKey) throw new AppError('No Groq API key configured', 412, 'GROQ_KEY_MISSING');
    const client = new Groq({ apiKey });
    const chunks = chunkForTts(text);
    if (!chunks.length) throw new AppError('Nothing to synthesise', 400, 'EMPTY_TEXT');

    const wavs = [];
    for (const input of chunks) {
      // Sequential on purpose: keeps us well inside the 250 RPM limit and preserves order.
      const res = await withRetry(() =>
        client.audio.speech.create({ model: env.GROQ_TTS_MODEL, voice, input, response_format: 'wav' }),
      ).catch((err) => {
        if (err?.status === 400 && /terms/i.test(err?.message || '')) {
          throw new AppError('Accept the Orpheus model terms in the Groq console (Playground -> Text to Speech) first', 412, 'GROQ_TTS_TERMS');
        }
        throw err;
      });
      wavs.push(Buffer.from(await res.arrayBuffer()));
    }
    const { buffer, durationSeconds } = concatWav(wavs);
    return {
      buffer,
      mimeType: 'audio/wav',
      extension: 'wav',
      durationSeconds,
      characters: chunks.join('').length,
      provider: this.name,
      voice,
    };
  },
};
