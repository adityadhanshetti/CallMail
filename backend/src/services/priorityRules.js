import { PRIORITIES } from '../constants/index.js';

const rank = (p) => PRIORITIES.indexOf(p);
const best = (a, b) => (rank(a) <= rank(b) ? a : b); // more urgent wins
const worst = (a, b) => (rank(a) >= rank(b) ? a : b);

const RULES = [
  { id: 'interview', re: /\b(interview|shortlisted|offer letter|job offer|assessment link)\b/i, floor: 'P1' },
  { id: 'security', re: /\b(security alert|suspicious (sign[- ]?in|activity)|password (reset|changed)|unauthori[sz]ed|account (locked|compromised))\b/i, floor: 'P1' },
  { id: 'payment-due', re: /\b(payment (due|failed|overdue)|invoice (due|overdue)|final notice|bill is due|emi due)\b/i, floor: 'P1' },
  { id: 'deadline-wording', re: /\b(deadline|due (today|tomorrow)|last date|submit by|by (eod|end of day)|urgent|asap)\b/i, floor: 'P1' },
];

/** Gmail's own labels are a free, deterministic signal that saves an LLM call. */
export function classifyByLabels(labels = []) {
  if (labels.includes('SPAM')) return { category: 'SPAM', priority: 'P4' };
  if (labels.includes('CATEGORY_PROMOTIONS')) return { category: 'PROMOTIONAL', priority: 'P4' };
  return null;
}

/**
 * Merges the LLM priority with deterministic rules.
 *  - Keyword rules can RAISE urgency to their floor (never silently lower it).
 *  - SPAM/PROMOTIONAL are capped at P3/P4 so promotional text full of "urgent!" cannot reach a call.
 *  - An imminent task deadline (<48h) raises to at least P1; <6h to P0.
 */
export function applyPriorityRules({ email, analysis, now = new Date() }) {
  let priority = analysis.priority;
  const reasons = [];
  const text = `${email.subject || ''}\n${email.bodyText || email.snippet || ''}`;
  const lowValue = ['SPAM', 'PROMOTIONAL'].includes(analysis.category);

  if (!lowValue) {
    for (const rule of RULES) {
      if (rule.re.test(text) && rank(priority) > rank(rule.floor)) {
        priority = best(priority, rule.floor);
        reasons.push(rule.id);
      }
    }
    for (const t of analysis.tasks || []) {
      if (!t.deadline) continue;
      const ms = new Date(t.deadline).getTime() - now.getTime();
      if (Number.isNaN(ms) || ms < 0) continue;
      const floor = ms < 6 * 3600e3 ? 'P0' : ms < 48 * 3600e3 ? 'P1' : null;
      if (floor && rank(priority) > rank(floor)) {
        priority = best(priority, floor);
        reasons.push('imminent-deadline');
      }
    }
  } else {
    const cap = analysis.category === 'SPAM' ? 'P4' : 'P3';
    if (rank(priority) < rank(cap)) {
      priority = worst(priority, cap);
      reasons.push(`${analysis.category.toLowerCase()}-cap`);
    }
  }

  const floorScore = { P0: 90, P1: 70, P2: 40, P3: 15, P4: 0 }[priority];
  const importanceScore = priority === analysis.priority ? analysis.importanceScore : Math.max(analysis.importanceScore, floorScore);
  return { ...analysis, priority, importanceScore, ruleReasons: reasons };
}

/** Drops deadlines that are not valid dates (LLM output is never trusted blindly). */
export function sanitiseDeadlines(analysis) {
  const fix = (d) => (d && !Number.isNaN(new Date(d).getTime()) ? new Date(d).toISOString() : null);
  return {
    ...analysis,
    tasks: analysis.tasks.map((t) => {
      const deadline = fix(t.deadline);
      return { ...t, deadline, deadlineUncertain: t.deadlineUncertain || (Boolean(t.deadline) && !deadline) };
    }),
    importantDates: analysis.importantDates.map((d) => ({ ...d, date: fix(d.date), uncertain: d.uncertain || (Boolean(d.date) && !fix(d.date)) })),
  };
}
