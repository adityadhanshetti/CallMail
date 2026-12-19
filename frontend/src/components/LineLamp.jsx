import clsx from 'clsx'

// The product's signature: one lamp that shows the state of the phone line, like a desk phone.
//   idle = dim, ringing = blinks, live = steady amber, ok/fail = settled colours.
const states = {
  idle: 'bg-fg3/50',
  QUEUED: 'bg-accent/60',
  RINGING: 'bg-accent lamp-ring',
  IN_PROGRESS: 'bg-accent shadow-[0_0_0_3px_rgb(232_163_61/0.18)]',
  COMPLETED: 'bg-pos',
  BUSY: 'bg-fg3',
  NO_ANSWER: 'bg-fg3',
  CANCELED: 'bg-fg3',
  FAILED: 'bg-neg',
}

export default function LineLamp({ state = 'idle', className }) {
  return <span role="img" aria-label={`Line ${String(state).toLowerCase().replace('_', ' ')}`} className={clsx('inline-block size-2 shrink-0 rounded-full', states[state] || states.idle, className)} />
}
