// Simulated telephony for local development. Nothing is dialled. The call "progresses" with time:
// queued (0-2s) -> ringing (2-6s) -> in-progress (until duration) -> completed.
// State is encoded in the call id, so it survives a server restart without any storage.
const RING_AT = 2000;
const ANSWER_AT = 6000;

export const mockProvider = {
  name: 'mock',
  live: false,

  async initiateCall(_to, { script = '', audioUrl } = {}) {
    // ~2.6 words per second of speech; at least 8 seconds.
    const talkMs = Math.max(8, Math.round(script.split(/\s+/).filter(Boolean).length / 2.6)) * 1000;
    return { providerCallId: `mock_${Date.now()}_${talkMs}`, status: 'queued', note: audioUrl ? 'audio' : 'script' };
  },

  async getCallStatus(id) {
    const [, startedAt, talkMs] = String(id).split('_');
    const age = Date.now() - Number(startedAt);
    if (Number.isNaN(age)) return { status: 'failed', error: 'Unknown mock call' };
    if (age < RING_AT) return { status: 'queued' };
    if (age < ANSWER_AT) return { status: 'ringing' };
    if (age < ANSWER_AT + Number(talkMs)) return { status: 'in-progress' };
    return { status: 'completed', durationSeconds: Math.round(Number(talkMs) / 1000) };
  },

  async endCall(id) {
    // The id can't be mutated, so ending a mock call is reported as canceled by the service layer.
    return { providerCallId: id, status: 'canceled' };
  },
};
