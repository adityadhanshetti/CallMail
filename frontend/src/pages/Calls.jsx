import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { PhoneCall, PhoneOff } from 'lucide-react'
import { api, errorMessage } from '../services/api'
import { useOnboarding } from '../hooks/useOnboarding'
import { Button, Card, CardHeader, Empty, ErrorState, PageHeader, Skeleton, Tag } from '../components/ui'
import LineLamp from '../components/LineLamp'
import { callStateLabel, isLive } from '../components/lineState'
import CallMeButton from '../components/briefing/CallMeButton'

const trigger = { USER: 'You', SCHEDULE: 'Daily schedule', URGENT_EMAIL: 'Urgent email' }

function LinePanel() {
  const { data: line } = useQuery({ queryKey: ['telephony'], queryFn: api.telephony })
  const { data: ob } = useOnboarding()
  const phone = ob?.preferences?.phone
  const rows = [
    ['Provider', line ? (line.live ? 'Twilio (real calls)' : 'Mock (simulated, nothing is dialled)') : '…'],
    ['Number', phone?.e164 ? `${phone.e164.slice(0, 3)} ••••• •${phone.e164.slice(-4)}` : 'Not set'],
    ['Consent', phone?.callConsent ? 'Given' : 'Not given'],
    ['Daily briefing', ob?.preferences?.dailyBriefing ? `At ${ob.preferences.preferredCallTime}` : 'Off'],
    ['Urgent alerts', ob?.preferences?.urgentNotifications ? `On, ${ob.preferences.urgentCooldownMinutes} min cooldown` : 'Off'],
    ['Voice on the call', line ? (line.live ? (line.playsGroqVoice ? 'Groq voice' : "Twilio's voice (set PUBLIC_BASE_URL for the Groq voice)") : 'Simulated') : '…'],
  ]
  return (
    <Card>
      <CardHeader title="Line" description="How your briefing reaches your phone." action={line && !line.configured && <Tag tone="neg">Not configured</Tag>} />
      <dl className="mt-4 divide-y divide-line border-t border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-6 px-5 py-2.5 text-[13px]"><dt className="text-fg3">{k}</dt><dd className="text-right text-fg">{v}</dd></div>
        ))}
      </dl>
      <p className="border-t border-line px-5 py-3 text-[12px] text-fg3">Change number, time or consent in <Link to="/settings" className="text-fg2 underline underline-offset-2 hover:text-fg">Settings</Link>.</p>
    </Card>
  )
}

function CallRow({ call }) {
  const qc = useQueryClient()
  const end = useMutation({ mutationFn: () => api.endCall(call._id), onSuccess: () => qc.invalidateQueries({ queryKey: ['calls'] }), onError: (e) => toast.error(errorMessage(e)) })
  const live = isLive(call.status)
  return (
    <li className="flex items-center gap-4 px-5 py-3.5">
      <LineLamp state={call.status} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] text-fg">{call.kind === 'URGENT' ? 'Urgent alert' : 'Briefing'} <span className="text-fg3">· {trigger[call.trigger]}</span></p>
        <p className="truncate text-[13px] text-fg3">{call.scriptPreview}</p>
        {call.error && <p className="text-[12px] text-neg">{call.error}</p>}
      </div>
      <div className="hidden text-right sm:block">
        <p className={`text-[13px] ${live ? 'text-accent' : 'text-fg2'}`}>{callStateLabel[call.status]}</p>
        <p className="font-mono text-[12px] text-fg3 tnum">{new Date(call.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{call.durationSeconds ? ` · ${call.durationSeconds}s` : ''}</p>
      </div>
      {live && <Button variant="danger" loading={end.isPending} onClick={() => end.mutate()}><PhoneOff className="size-4" strokeWidth={1.5} aria-hidden />End</Button>}
    </li>
  )
}

export default function Calls() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['calls'], queryFn: api.calls,
    // While a call is in progress, poll each live call so the status moves from connecting to completed.
    refetchInterval: (q) => (q.state.data?.some((c) => isLive(c.status)) ? 3000 : false),
  })
  // The list endpoint returns stored status; refreshing each live call from the provider happens in GET /calls/:id.
  useQuery({
    queryKey: ['calls', 'live-refresh', (data || []).filter((c) => isLive(c.status)).map((c) => c._id).join(',')],
    queryFn: async () => { await Promise.all((data || []).filter((c) => isLive(c.status)).map((c) => api.call(c._id))); return Date.now() },
    enabled: Boolean(data?.some((c) => isLive(c.status))), refetchInterval: 3000,
  })

  return (
    <div>
      <PageHeader title="Calls" description="Your briefing, delivered to your phone. Every call is logged here."
        action={<CallMeButton label="Call me now" />} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="order-2 lg:order-1">
          <CardHeader title="History" />
          <div className="mt-3 border-t border-line">
            {isLoading ? <div className="space-y-3 p-5"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
              : error ? <div className="p-5"><ErrorState error="Could not load calls." onRetry={refetch} /></div>
              : data.length === 0 ? <Empty icon={PhoneCall} title="No calls yet">Press Call me to hear your latest briefing. Daily and urgent calls appear here too.</Empty>
              : <ul className="divide-y divide-line">{data.map((c) => <CallRow key={c._id} call={c} />)}</ul>}
          </div>
        </Card>
        <div className="order-1 lg:order-2"><LinePanel /></div>
      </div>
    </div>
  )
}
