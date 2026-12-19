import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api, errorMessage } from '../services/api'

/** Fetches the latest Gmail messages and runs them through the AI pipeline. */
export function useSync() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.gmailSync,
    onSuccess: (r) => {
      if (r.skipped) toast('A sync is already running')
      else toast.success(`${r.new} new email${r.new === 1 ? '' : 's'}: ${r.processed} analysed${r.failed ? `, ${r.failed} failed` : ''}`)
      qc.invalidateQueries()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
}
