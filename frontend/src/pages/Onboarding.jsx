import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Check } from 'lucide-react'
import clsx from 'clsx'
import { useOnboarding, onboardingKey } from '../hooks/useOnboarding'
import GmailCard from '../components/onboarding/GmailCard'
import PhoneForm from '../components/onboarding/PhoneForm'
import AiForm from '../components/onboarding/AiForm'
import { Button, Card, ErrorState, Skeleton } from '../components/ui'

const STEPS = [
  { key: 'gmail', title: 'Connect Gmail', description: 'The inbox your secretary reads.' },
  { key: 'phone', title: 'Your phone', description: 'Where the spoken briefing is delivered.' },
  { key: 'ai', title: 'AI settings', description: 'Your own Groq key keeps usage and cost in your hands.' },
]

export default function Onboarding() {
  const { data, isLoading, error, refetch } = useOnboarding()
  const [params, setParams] = useSearchParams()
  const [active, setActive] = useState(null)
  const navigate = useNavigate()
  const qc = useQueryClient()

  // Handle the redirect back from Google (?gmail=connected|denied|error).
  useEffect(() => {
    const g = params.get('gmail')
    if (!g) return
    if (g === 'connected') { toast.success('Gmail connected'); qc.invalidateQueries({ queryKey: onboardingKey }) }
    else if (g === 'denied') toast.error('Gmail access was not granted')
    else toast.error(`Could not connect Gmail (${params.get('reason') || 'unknown'})`)
    setParams({}, { replace: true })
  }, [params, setParams, qc])

  if (isLoading) return <div className="mx-auto max-w-3xl space-y-4 p-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-64" /></div>
  if (error) return <div className="mx-auto max-w-3xl p-6"><ErrorState error="Could not load your setup. Is the backend running?" onRetry={refetch} /></div>

  const { steps, completed, preferences, gmail } = data
  const firstOpen = STEPS.findIndex((s) => !steps[s.key])
  const idx = active ?? (firstOpen === -1 ? 0 : firstOpen) // until the user picks a step, show the first unfinished one
  const next = () => setActive(Math.min(idx + 1, STEPS.length - 1))

  return (
    <div className="mx-auto grid min-h-full max-w-4xl content-center gap-10 px-5 py-12 md:grid-cols-[240px_minmax(0,1fr)] md:px-8">
      <div>
        <p className="text-[17px] font-medium leading-none tracking-[-0.01em]">CallMail Email Secretary</p>
        <h1 className="mt-10 text-[28px] font-normal leading-[1.15]">Set up your line</h1>
        <p className="mt-2 text-[14px] text-fg2">Three steps. Everything can be changed later in Settings.</p>
        <ol className="mt-8 space-y-1" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.key}>
              <button onClick={() => setActive(i)} aria-current={i === idx ? 'step' : undefined}
                className={clsx('flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[14px] transition-colors duration-150', i === idx ? 'bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]' : 'text-fg2 hover:bg-raised/60')}>
                <span className={clsx('grid size-5 shrink-0 place-items-center rounded-full font-mono text-[11px]', steps[s.key] ? 'bg-accent text-bg' : 'border border-line-strong text-fg3')}>
                  {steps[s.key] ? <Check className="size-3" strokeWidth={2} aria-hidden /> : i + 1}
                </span>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <Card className="rise p-6" key={idx}>
          <h2 className="text-[17px] font-medium">{STEPS[idx].title}</h2>
          <p className="mb-5 mt-1 text-[13px] text-fg2">{STEPS[idx].description}</p>
          {idx === 0 && <GmailCard gmail={gmail} />}
          {idx === 1 && <PhoneForm key={preferences.updatedAt} prefs={preferences} submitLabel="Save and continue" onSaved={next} />}
          {idx === 2 && <AiForm key={preferences.updatedAt} prefs={preferences} submitLabel="Save settings" />}
        </Card>
        <div className="mt-4 flex items-center justify-between">
          <Button variant="ghost" disabled={idx === 0} onClick={() => setActive(idx - 1)}>Back</Button>
          {idx < STEPS.length - 1
            ? <Button variant="secondary" onClick={next}>Next</Button>
            : <Button disabled={!completed} onClick={() => navigate('/', { replace: true })}>{completed ? 'Finish' : 'Finish all steps first'}</Button>}
        </div>
      </div>
    </div>
  )
}
