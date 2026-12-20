import { analysisPrompt } from '../prompts/index.js';
import { emailAnalysisSchema } from '../schemas/analysis.js';

const BODY_LIMIT = 3500; // chars sent to the LLM, keeps token cost low

/**
 * Classification + priority + extraction in ONE structured call (3x cheaper than three calls).
 * Each concern is still a separate field group of the schema and is post-processed independently
 * (see services/priorityRules.js), so the stages remain independently testable.
 * `model` is any LangChain chat model; tests inject a fake.
 */
export function createAnalyzeEmailChain(model) {
  const structured = model.withStructuredOutput(emailAnalysisSchema, { name: 'email_analysis' });
  const chain = analysisPrompt.pipe(structured);

  return async function analyzeEmail(email, { timezone = 'Asia/Kolkata' } = {}) {
    const input = {
      from: `${email.fromName || ''} <${email.fromEmail || ''}>`.trim(),
      subject: email.subject || '',
      receivedAt: new Date(email.receivedAt).toISOString(),
      timezone,
      attachments: (email.attachments || []).map((a) => a.filename).join(', ') || 'none',
      body: (email.bodyText || email.snippet || '').slice(0, BODY_LIMIT),
    };
    // Re-validate: never trust the provider to have enforced the schema. One retry covers the
    // occasional empty answer in JSON mode ("json_validate_failed"); key and rate-limit errors are not retried.
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return emailAnalysisSchema.parse(await chain.invoke(input));
      } catch (err) {
        if (err?.status === 401 || err?.status === 429) throw err;
        lastErr = err;
      }
    }
    throw lastErr;
  };
}
