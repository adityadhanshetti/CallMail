import { Integration } from '../models/Integration.js';
import { buildAuthUrl, exchangeCode, revokeToken } from '../integrations/gmail/oauth.js';
import { signState, verifyState, encrypt, decrypt } from '../utils/crypto.js';
import { AppError, preconditionFailed } from '../utils/errors.js';
import { GMAIL_SCOPES } from '../integrations/gmail/oauth.js';

export const getAuthUrl = (clerkUserId) => buildAuthUrl(signState(clerkUserId));

/** Handles Google's redirect. Returns the Clerk user id the connection was stored for. */
export async function handleCallback({ code, state }) {
  const clerkUserId = verifyState(state);
  if (!clerkUserId) throw new AppError('Invalid or expired OAuth state. Please try connecting again.', 400, 'BAD_STATE');
  const { tokens, emailAddress, historyId } = await exchangeCode(code);

  const existing = await Integration.findOne({ clerkUserId, provider: 'gmail' }).select('+refreshTokenEncrypted');
  const refresh = tokens.refresh_token || (existing?.refreshTokenEncrypted ? decrypt(existing.refreshTokenEncrypted) : null);
  if (!refresh) throw new AppError('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and reconnect.', 400, 'NO_REFRESH_TOKEN');

  await Integration.updateOne(
    { clerkUserId, provider: 'gmail' },
    {
      $set: { accountEmail: emailAddress, status: 'CONNECTED', scopes: GMAIL_SCOPES, refreshTokenEncrypted: encrypt(refresh), lastHistoryId: historyId, lastError: null },
    },
    { upsert: true },
  );
  return clerkUserId;
}

export async function getRefreshToken(clerkUserId) {
  const integ = await Integration.findOne({ clerkUserId, provider: 'gmail', status: 'CONNECTED' }).select('+refreshTokenEncrypted');
  if (!integ?.refreshTokenEncrypted) throw preconditionFailed('Gmail is not connected', 'GMAIL_NOT_CONNECTED');
  return decrypt(integ.refreshTokenEncrypted);
}

export async function disconnect(clerkUserId) {
  const integ = await Integration.findOne({ clerkUserId, provider: 'gmail' }).select('+refreshTokenEncrypted');
  if (!integ) return;
  if (integ.refreshTokenEncrypted) await revokeToken(decrypt(integ.refreshTokenEncrypted));
  integ.status = 'DISCONNECTED';
  integ.refreshTokenEncrypted = undefined;
  await integ.save();
}
