import { google } from 'googleapis';
import { env } from '../../config/env.js';

// Minimum scopes: read-only mail + the account's email address. No send/modify access.
export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'openid', 'email'];

export const createOAuthClient = () =>
  new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);

export function buildAuthUrl(state) {
  return createOAuthClient().generateAuthUrl({
    access_type: 'offline', // we need a refresh token
    prompt: 'consent', // forces a refresh token even on re-connect
    scope: GMAIL_SCOPES,
    include_granted_scopes: false,
    state,
  });
}

export async function exchangeCode(code) {
  const client = createOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const profile = await google.gmail({ version: 'v1', auth: client }).users.getProfile({ userId: 'me' });
  return { tokens, emailAddress: profile.data.emailAddress, historyId: profile.data.historyId };
}

export const revokeToken = (token) => createOAuthClient().revokeToken(token).catch(() => null);
