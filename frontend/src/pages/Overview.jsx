import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Inbox, RefreshCw } from 'lucide-react'
import { api } from '../services/api'
import { useSync } from '../hooks/useSync'
import { Button, Card, CardHeader, Empty, ErrorState, PageHeader, Priority, Skeleton } from '../components/ui'
import EmailCard from '../components/emails/EmailCard'
import BriefingPlayer from '../components/briefing/BriefingPlayer'
import CallMeButton from '../components/briefing/CallMeButton'

function Stat({ label, value, loading, accent }) {
  return (
    <Card className="px-5 py-4">
      <p className="text-[13px] text-fg2">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-12" /> : <p className={`mt-2 text-[30px] font-medium leading-none tnum ${accent && value > 0 ? 'text-accent' : 'text-fg'}`}>{value}</p>}
    </Card>
  )
}

export default function Overview() {
  const sync = useSync()
  const emails = useQuery({ queryKey: ['emails', 'overview'], queryFn: () => api.emails({ pageSize: 50 }) })
  const tasks = useQuery({ queryKey: ['tasks'], queryFn: api.tasks })
  const reports = useQuery({ queryKey: ['summaries'], queryFn: api.summaries })

  const items = emails.data?.items || []
  const important = items.filter((e) => ['P0', 'P1'].includes(e.analysis?.priority))
  const urgent = items.filter((e) => e.analysis?.priority === 'P0')
  const open = (tasks.data || []).filter((t) => ['PENDING', 'IN_PROGRESS', 'OVERDUE'].includes(t.status))
  const latest = reports.data?.[0]

  return (
    <div>
      <PageHeader title="Overview" description="What came in, what needs you, and your next briefing."
        action={<Button loading={sync.isPending} onClick={() => sync.mutate()}><RefreshCw className="size-4" strokeWidth={1.5} aria-hidden />{sync.isPending ? 'Reading emails' : 'Fetch latest 10'}</Button>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Processed" value={emails.data?.total ?? 0} loading={emails.isLoading} />
        <Stat label="Important" value={important.length} loading={emails.isLoading} />
        <Stat label="Urgent" value={urgent.length} loading={emails.isLoading} accent />
        <Stat label="Open tasks" value={open.length} loading={tasks.isLoading} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card className="rise" style={{ '--i': 1 }}>
          <CardHeader title="Latest briefing" description={latest ? new Date(latest.createdAt).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : undefined}
            action={latest && <CallMeButton reportId={latest._id} variant="secondary" label="Call me" />} />
          <div className="p-5">
            {reports.isLoading ? <Skeleton className="h-40" /> : latest ? <BriefingPlayer report={latest} compact /> : (
              <Empty title="No briefing yet">Fetch your emails, then write the first briefing on the Voice briefing page.</Empty>
            )}
          </div>
        </Card>

        <Card className="rise" style={{ '--i': 2 }}>
          <CardHeader title="Needs you" description="Urgent and important, most pressing first" />
          <ul className="mt-3 pb-2">
            {emails.isLoading ? <li className="space-y-3 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /></li> : important.length === 0 ? (
              <li className="px-5 pb-5 pt-2 text-[13px] text-fg3">Nothing urgent right now.</li>
            ) : important.slice(0, 5).map((e) => (
              <li key={e._id} className="flex items-start gap-3 px-5 py-2.5">
                <span className="w-8 pt-0.5"><Priority value={e.analysis.priority} /></span>
                <div className="min-w-0"><p className="truncate text-[14px] text-fg">{e.fromName || e.fromEmail}</p><p className="line-clamp-2 text-[13px] text-fg3">{e.analysis.summary}</p></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent emails" action={<Link to="/emails" className="text-[13px] text-fg2 transition-colors hover:text-fg">View all</Link>} />
        <div className="mt-3 divide-y divide-line border-t border-line">
          {emails.isLoading ? <div className="space-y-4 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            : emails.error ? <div className="p-5"><ErrorState error="Could not load emails." onRetry={emails.refetch} /></div>
            : items.length === 0 ? <Empty icon={Inbox} title="No emails processed yet">Press Fetch latest 10 to read your newest Gmail messages.</Empty>
            : items.slice(0, 6).map((e) => <EmailCard key={e._id} email={e} />)}
        </div>
      </Card>
    </div>
  )
}
