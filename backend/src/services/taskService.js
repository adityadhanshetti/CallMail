import { Task } from '../models/Task.js';

/** Lower-cased, punctuation-free title -> same task from different emails collapses to one. */
export const fingerprintOf = (title) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\b(the|a|an|to|please|your|you)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Creates the task or, if it already exists, enriches it (earlier deadline wins, email is linked). */
export async function upsertTasksFromEmail({ clerkUserId, emailId, priority, tasks }) {
  const saved = [];
  for (const t of tasks) {
    const fingerprint = fingerprintOf(t.title);
    if (!fingerprint) continue;
    const deadline = t.deadline ? new Date(t.deadline) : null;
    const existing = await Task.findOne({ clerkUserId, fingerprint });
    if (!existing) {
      saved.push(
        await Task.create({
          clerkUserId, fingerprint, title: t.title, description: t.description, emailId, relatedEmailIds: [emailId],
          deadline, deadlineUncertain: t.deadlineUncertain, priority,
        }),
      );
      continue;
    }
    if (deadline && (!existing.deadline || deadline < existing.deadline)) existing.deadline = deadline;
    if (!existing.relatedEmailIds.some((id) => id.equals(emailId))) existing.relatedEmailIds.push(emailId);
    existing.deadlineUncertain = existing.deadline ? false : existing.deadlineUncertain || t.deadlineUncertain;
    await existing.save();
    saved.push(existing);
  }
  return saved;
}

/** Flags unfinished tasks whose deadline passed. Cheap; called before reads. */
export const markOverdue = (clerkUserId) =>
  Task.updateMany({ clerkUserId, status: { $in: ['PENDING', 'IN_PROGRESS'] }, deadline: { $lt: new Date() } }, { $set: { status: 'OVERDUE' } });
