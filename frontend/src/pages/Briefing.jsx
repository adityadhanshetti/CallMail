import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { AudioLines, Trash2 } from 'lucide-react'
import { api, errorMessage } from '../services/api'
import { Button, Card, Empty, ErrorState, PageHeader, Select, Skeleton, Tag } from '../components/ui'
import BriefingPlayer from '../components/briefing/BriefingPlayer'
import CallMeButton from '../components/briefing/CallMeButton'

function ReportCard({ report }) {
  const qc = useQueryClient()
  const remove = useMutation({ mutationFn: () => api.deleteSummary(report._id), onSuccess: () => qc.invalidateQueries({ queryKey: ['summaries'] }), onError: (e) => toast.error(errorMessage(e)) })
  const s = report.stats || {}
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-fg3">
        <time className="font-mono tnum" dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
        {report.type === 'URGENT' && <Tag tone="accent">Urgent</Tag>}
        <span>{s.total ?? 0} {s.total === 1 ? 'email' : 'emails'} · {s.important ?? 0} important · {s.pendingTasks ?? 0} open {s.pendingTasks === 1 ? 'task' : 'tasks'}</span>
        <span className="ml-auto flex items-center gap-1">
          <CallMeButton reportId={report._id} variant="ghost" label="Call me" />
          <button aria-label="Delete briefing" onClick={() => remove.mutate()} className="grid size-9 place-items-center rounded-lg text-fg3 transition-colors hover:bg-raised hover:text-neg"><Trash2 className="size-4" strokeWidth={1.5} /></button>
        </span>
      </div>
      <BriefingPlayer report={report} />
    </Card>
  )
}

export default function Briefing() {
  const qc = useQueryClient()
  const [hours, setHours] = useState(24)
  const list = useQuery({ queryKey: ['summaries'], queryFn: api.summaries })
  const create = useMutation({
    mutationFn: (withAudio) => api.createSummary({ hours: Number(hours), withAudio }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['summaries'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <div>
      <PageHeader title="Voice briefing" description="A spoken summary kept under one minute. Audio is generated only when you ask for it." />

      <Card className="mb-6 flex flex-wrap items-end gap-3 p-5">
        <div className="space-y-1.5">
          <label htmlFor="hours" className="block text-[13px] font-medium">Cover</label>
          <Select id="hours" value={hours} onChange={(e) => setHours(e.target.value)} className="w-44">
            <option value={24}>Last 24 hours</option><option value={72}>Last 3 days</option><option value={168}>Last 7 days</option>
          </Select>
        </div>
        <Button variant="secondary" loading={create.isPending && create.variables === false} onClick={() => create.mutate(false)}>Write summary</Button>
        <Button loading={create.isPending && create.variables === true} onClick={() => create.mutate(true)}><AudioLines className="size-4" strokeWidth={1.5} aria-hidden />Summary and voice</Button>
      </Card>

      {list.isLoading ? <Skeleton className="h-48" /> : list.error ? <ErrorState error="Could not load briefings." onRetry={list.refetch} /> : list.data.length === 0 ? (
        <Card><Empty icon={AudioLines} title="No briefings yet">Fetch your emails on Overview, then write your first briefing here.</Empty></Card>
      ) : <div className="space-y-4">{list.data.map((r) => <ReportCard key={r._id} report={r} />)}</div>}
    </div>
  )
}
