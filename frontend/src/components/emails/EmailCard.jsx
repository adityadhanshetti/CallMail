import { ArrowUpRight, Paperclip } from 'lucide-react'
import { Priority, Tag } from '../ui'

const label = (c) => c.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (m) => m.toUpperCase())

export default function EmailCard({ email }) {
  const a = email.analysis
  return (
    <article className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-3 px-5 py-4 transition-colors duration-150 hover:bg-raised/40">
      <div className="pt-0.5">{a ? <Priority value={a.priority} /> : <span className="font-mono text-[12px] text-fg3">{email.status === 'FAILED' ? 'err' : '…'}</span>}</div>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-[14px] font-medium text-fg">{email.fromName || email.fromEmail}</p>
          <time className="shrink-0 font-mono text-[12px] text-fg3 tnum" dateTime={email.receivedAt}>
            {new Date(email.receivedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </time>
        </div>
        <p className="truncate text-[14px] text-fg2">{email.subject}</p>
        {a?.summary && <p className="mt-1 text-[13px] leading-5 text-fg3">{a.summary}</p>}
        {email.status === 'FAILED' && <p className="mt-1 text-[12px] text-neg">Analysis failed: {email.failureReason}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {a && <Tag>{label(a.category)}</Tag>}
          {a?.actionRequired && <Tag tone="accent">Action required</Tag>}
          {email.attachments?.length > 0 && <Tag><Paperclip className="size-3" strokeWidth={1.5} aria-hidden />{email.attachments.length}</Tag>}
          <a className="ml-auto inline-flex items-center gap-1 text-[12px] text-fg3 transition-colors hover:text-fg" target="_blank" rel="noreferrer"
            href={`https://mail.google.com/mail/u/0/#all/${email.threadId || email.gmailMessageId}`}>Open in Gmail<ArrowUpRight className="size-3" strokeWidth={1.5} aria-hidden /></a>
        </div>
      </div>
    </article>
  )
}
