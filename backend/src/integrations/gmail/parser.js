import { convert } from 'html-to-text';

const MAX_BODY_CHARS = 6000;

const header = (headers, name) => headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
const decode = (data) => Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

/** "Jane Doe <jane@x.com>" -> { name, email } */
export function parseFrom(raw = '') {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim().toLowerCase() };
  return { name: '', email: raw.trim().toLowerCase() };
}

/** Collects text/plain, text/html and attachment metadata from a (possibly nested) MIME payload. */
function walk(part, acc) {
  if (!part) return;
  const mime = part.mimeType || '';
  if (part.filename && part.body?.attachmentId) {
    acc.attachments.push({ filename: part.filename, mimeType: mime, size: part.body.size || 0 });
  } else if (part.body?.data) {
    if (mime === 'text/plain') acc.text += decode(part.body.data);
    else if (mime === 'text/html') acc.html += decode(part.body.data);
  }
  (part.parts || []).forEach((p) => walk(p, acc));
}

/** Strips tracking pixels, scripts, styles and link noise, then converts HTML to compact plain text. */
export function cleanHtml(html) {
  return convert(html, {
    wordwrap: false,
    selectors: [
      { selector: 'img', format: 'skip' }, // tracking pixels / decorative images
      { selector: 'style', format: 'skip' },
      { selector: 'script', format: 'skip' },
      { selector: 'a', options: { ignoreHref: true } },
    ],
  });
}

export function normaliseText(text) {
  return text
    .replace(/\r/g, '')
    .replace(/https?:\/\/\S{60,}/g, '[link]') // long tracking URLs
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Converts a Gmail API `messages.get(format=full)` response into our storage shape. */
export function parseMessage(msg) {
  const h = msg.payload?.headers || [];
  const acc = { text: '', html: '', attachments: [] };
  walk(msg.payload, acc);
  const body = normaliseText(acc.text || (acc.html ? cleanHtml(acc.html) : msg.snippet || ''));
  const from = parseFrom(header(h, 'From'));
  return {
    gmailMessageId: msg.id,
    threadId: msg.threadId,
    fromName: from.name,
    fromEmail: from.email,
    subject: header(h, 'Subject') || '(no subject)',
    snippet: msg.snippet || '',
    receivedAt: new Date(Number(msg.internalDate)),
    labels: msg.labelIds || [],
    bodyText: body.slice(0, MAX_BODY_CHARS),
    attachments: acc.attachments,
  };
}
