import { env } from '../../config/env.js';
import { mockProvider } from './mockProvider.js';
import { twilioProvider } from './twilioProvider.js';

/**
 * Provider contract (every adapter implements exactly this):
 *   initiateCall(e164Number, { script, audioUrl }) -> { providerCallId, status }
 *   getCallStatus(providerCallId)                  -> { status, durationSeconds? }
 *   endCall(providerCallId)                        -> { providerCallId, status }
 * Provider statuses are normalised by callService (see normaliseStatus).
 * To add Exotel, Plivo, Vonage... write another file with this shape and register it here.
 */
const providers = { mock: mockProvider, twilio: twilioProvider };

export const getTelephony = (name = env.TELEPHONY_PROVIDER) => {
  const p = providers[name];
  if (!p) throw new Error(`Unknown telephony provider: ${name}`);
  return p;
};

const STATUS = {
  queued: 'QUEUED', ringing: 'RINGING', 'in-progress': 'IN_PROGRESS', completed: 'COMPLETED',
  busy: 'BUSY', 'no-answer': 'NO_ANSWER', failed: 'FAILED', canceled: 'CANCELED',
};
export const normaliseStatus = (s) => STATUS[s] || 'FAILED';
export const TERMINAL = ['COMPLETED', 'BUSY', 'NO_ANSWER', 'FAILED', 'CANCELED'];
