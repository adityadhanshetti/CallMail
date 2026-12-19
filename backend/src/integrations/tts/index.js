import { groqTtsProvider } from './groqTts.js';

// Provider registry. A local Piper adapter can be added later by implementing the same
// generateSpeech(text, options) contract and registering it here.
const providers = { 'groq-orpheus': groqTtsProvider };

export const getTtsProvider = (name = 'groq-orpheus') => {
  const p = providers[name];
  if (!p) throw new Error(`Unknown TTS provider: ${name}`);
  return p;
};
