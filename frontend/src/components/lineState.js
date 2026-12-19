export const callStateLabel = {
  QUEUED: 'Connecting', RINGING: 'Ringing', IN_PROGRESS: 'On the line', COMPLETED: 'Completed',
  BUSY: 'Busy', NO_ANSWER: 'No answer', CANCELED: 'Canceled', FAILED: 'Failed',
}
export const isLive = (s) => ['QUEUED', 'RINGING', 'IN_PROGRESS'].includes(s)
