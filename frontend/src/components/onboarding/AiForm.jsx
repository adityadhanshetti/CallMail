import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api, errorMessage } from '../../services/api'
import { onboardingKey } from '../../hooks/useOnboarding'
import { Button, Field, Input, Select } from '../ui'

const MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
const VOICES = ['hannah', 'autumn', 'diana', 'austin', 'daniel', 'troy']
const FREQUENCIES = [[15, 'Every 15 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour'], [180, 'Every 3 hours'], [1440, 'Once a day']]

export default function AiForm({ prefs, submitLabel = 'Save', onSaved }) {
  const qc = useQueryClient()
  const ai = prefs.ai || {}
  const [form, setForm] = useState({
    groqApiKey: '',
    model: ai.model || MODELS[0],
    voice: ai.voice || 'hannah',
    processingFrequencyMinutes: ai.processingFrequencyMinutes || 30,
  })
  const [touched, setTouched] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const keyError = touched && !ai.hasGroqKey && !form.groqApiKey ? 'A Groq API key is required' : ''

  const save = useMutation({
    mutationFn: () =>
      api.savePreferences({
        ai: {
          ...(form.groqApiKey ? { groqApiKey: form.groqApiKey.trim() } : {}),
          model: form.model, voice: form.voice, summaryLanguage: 'en',
          processingFrequencyMinutes: Number(form.processingFrequencyMinutes),
        },
      }),
    onSuccess: (state) => { qc.setQueryData(onboardingKey, state); setForm((f) => ({ ...f, groqApiKey: '' })); toast.success('AI settings saved'); onSaved?.(state) },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (ai.hasGroqKey || form.groqApiKey) save.mutate()
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="Groq API key" htmlFor="groq" error={keyError}
        hint={ai.hasGroqKey ? 'A key is saved (encrypted). Leave blank to keep it, or paste a new one to replace it.' : 'Create one at console.groq.com/keys. It is encrypted on the server and never shown again.'}>
        <Input id="groq" type="password" autoComplete="off" placeholder={ai.hasGroqKey ? '••••••••••••••••' : 'gsk_...'} value={form.groqApiKey} onChange={set('groqApiKey')} aria-invalid={Boolean(keyError)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Language model" htmlFor="model">
          <Select id="model" value={form.model} onChange={set('model')}>{MODELS.map((m) => <option key={m}>{m}</option>)}</Select>
        </Field>
        <Field label="Voice" htmlFor="voice" hint="English voices only for now.">
          <Select id="voice" value={form.voice} onChange={set('voice')}>{VOICES.map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}</Select>
        </Field>
      </div>
      <Field label="Check mail" htmlFor="freq">
        <Select id="freq" value={form.processingFrequencyMinutes} onChange={set('processingFrequencyMinutes')} className="sm:w-60">
          {FREQUENCIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <Button type="submit" variant="primary" loading={save.isPending}>{submitLabel}</Button>
    </form>
  )
}
