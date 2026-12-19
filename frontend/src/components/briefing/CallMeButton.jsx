import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { PhoneCall } from 'lucide-react'
import { api, errorMessage } from '../../services/api'
import { useOnboarding } from '../../hooks/useOnboarding'
import { Button } from '../ui'

const mask = (e164 = '') => (e164 ? `${e164.slice(0, 3)} ••••• •${e164.slice(-4)}` : 'your number')

/**
 * Starts a call to the number saved in Settings. With a real provider it asks once more first,
 * because a live call costs money and rings a real phone. With the mock provider it just simulates.
 */
export default function CallMeButton({ reportId, variant = 'primary', label = 'Call me with this' }) {
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const { data: onboarding } = useOnboarding()
  const { data: line } = useQuery({ queryKey: ['telephony'], queryFn: api.telephony, staleTime: 60_000 })
  const call = useMutation({
    mutationFn: () => api.createCall(reportId),
    onSuccess: (c) => { toast.success(c.provider === 'mock' ? 'Simulated call started' : 'Calling you now'); qc.invalidateQueries({ queryKey: ['calls'] }) },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setConfirming(false),
  })

  const live = line?.live
  if (live && confirming) {
    return (
      <div className="flex items-center gap-2">
        <Button loading={call.isPending} onClick={() => call.mutate()}>Call {mask(onboarding?.preferences?.phone?.e164)}</Button>
        <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
      </div>
    )
  }
  return (
    <Button variant={variant} loading={call.isPending} disabled={!line?.configured} title={line && !line.configured ? 'Telephony is not configured on the server' : undefined}
      onClick={() => (live ? setConfirming(true) : call.mutate())}>
      <PhoneCall className="size-4" strokeWidth={1.5} aria-hidden />{label}
    </Button>
  )
}
