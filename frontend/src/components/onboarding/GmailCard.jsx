import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { CheckCircle2, Mail, ShieldCheck } from 'lucide-react'
import { api, errorMessage } from '../../services/api'
import { onboardingKey } from '../../hooks/useOnboarding'
import { Button, Tag } from '../ui'

export default function GmailCard({ gmail }) {
  const qc = useQueryClient()
  const connected = gmail?.status === 'CONNECTED'

  const connect = useMutation({
    mutationFn: api.gmailAuthUrl,
    onSuccess: (url) => { window.location.href = url }, // full redirect to Google's consent screen
    onError: (e) => toast.error(errorMessage(e)),
  })
  const disconnect = useMutation({
    mutationFn: api.gmailDisconnect,
    onSuccess: () => { toast.success('Gmail disconnected'); qc.invalidateQueries({ queryKey: onboardingKey }) },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-bg p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-raised"><Mail className="size-4 text-fg2" strokeWidth={1.5} aria-hidden /></span>
          <div>
            <p className="text-[14px] font-medium">{connected ? gmail.email : 'Gmail'}</p>
            <p className="text-[12px] text-fg3">
              {connected ? (gmail.lastSyncAt ? `Last synced ${new Date(gmail.lastSyncAt).toLocaleString()}` : 'Not synced yet') : 'Not connected'}
            </p>
          </div>
        </div>
        {connected ? <Tag tone="pos"><CheckCircle2 className="size-3" strokeWidth={1.5} aria-hidden />Connected</Tag> : <Tag>Not connected</Tag>}
      </div>
      {gmail?.lastError && <p className="text-[12px] text-neg">Last sync error: {gmail.lastError}</p>}

      <p className="flex items-start gap-2 text-[12px] text-fg3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden />
        Read-only access. Your password is never seen, mail can’t be sent or deleted, and you can disconnect any time.
      </p>

      {connected ? (
        <Button variant="danger" loading={disconnect.isPending} onClick={() => disconnect.mutate()}>Disconnect Gmail</Button>
      ) : (
        <Button variant="primary" loading={connect.isPending} onClick={() => connect.mutate()}>Connect Gmail with Google</Button>
      )}
    </div>
  )
}
