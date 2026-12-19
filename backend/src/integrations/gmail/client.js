import { google } from 'googleapis';
import { createOAuthClient } from './oauth.js';
import { parseMessage } from './parser.js';
import { withRetry } from '../../utils/retry.js';

export const gmailFor = (refreshToken) => {
  const auth = createOAuthClient();
  auth.setCredentials({ refresh_token: refreshToken });
  return google.gmail({ version: 'v1', auth });
};

/** Newest `limit` inbox messages from the last `days` days, fully parsed. */
export async function fetchRecentEmails(refreshToken, { limit = 10, days = 7 } = {}) {
  const gmail = gmailFor(refreshToken);
  const list = await withRetry(() =>
    gmail.users.messages.list({ userId: 'me', maxResults: limit, q: `in:inbox newer_than:${days}d` }),
  );
  const ids = (list.data.messages || []).map((m) => m.id);
  const messages = await Promise.all(
    ids.map((id) => withRetry(() => gmail.users.messages.get({ userId: 'me', id, format: 'full' })).then((r) => parseMessage(r.data))),
  );
  const profile = await gmail.users.getProfile({ userId: 'me' });
  return { messages, historyId: profile.data.historyId };
}
