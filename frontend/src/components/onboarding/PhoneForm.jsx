import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { getCountries, getCountryCallingCode, isValidPhoneNumber } from 'libphonenumber-js'
import { api, errorMessage } from '../../services/api'
import { onboardingKey } from '../../hooks/useOnboarding'
import { Button, Field, Input, Select, Switch } from '../ui'

const names = new Intl.DisplayNames(['en'], { type: 'region' })

export default function PhoneForm({ prefs, submitLabel = 'Save', onSaved }) {
  const qc = useQueryClient()
  const countries = useMemo(
    () => getCountries().map((c) => ({ code: c, name: names.of(c), dial: getCountryCallingCode(c) })).sort((a, b) => a.name.localeCompare(b.name)),
    [],
  )
  const savedNational = prefs.phone?.e164 && prefs.phone?.countryCode ? prefs.phone.e164.replace(`+${getCountryCallingCode(prefs.phone.countryCode)}`, '') : ''
  const [form, setForm] = useState({
    countryCode: prefs.phone?.countryCode || 'IN',
    number: savedNational,
    preferredCallTime: prefs.preferredCallTime || '08:00',
    timezone: prefs.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    dailyBriefing: prefs.dailyBriefing ?? true,
    urgentNotifications: prefs.urgentNotifications ?? true,
    callConsent: prefs.phone?.callConsent || false,
  })
  const [touched, setTouched] = useState(false)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

  const numberError = touched && !isValidPhoneNumber(form.number, form.countryCode) ? 'Enter a valid mobile number for this country' : ''
  const consentError = touched && !form.callConsent ? 'We need your consent before we can ever call you' : ''

  const save = useMutation({
    mutationFn: () =>
      api.savePreferences({
        phone: { countryCode: form.countryCode, number: form.number },
        callConsent: form.callConsent,
        preferredCallTime: form.preferredCallTime,
        timezone: form.timezone,
        dailyBriefing: form.dailyBriefing,
        urgentNotifications: form.urgentNotifications,
      }),
    onSuccess: (state) => { qc.setQueryData(onboardingKey, state); toast.success('Phone settings saved'); onSaved?.(state) },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (isValidPhoneNumber(form.number, form.countryCode) && form.callConsent) save.mutate()
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field label="Country" htmlFor="country">
          <Select id="country" value={form.countryCode} onChange={(e) => set('countryCode')(e.target.value)}>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name} (+{c.dial})</option>)}
          </Select>
        </Field>
        <Field label="Mobile number" htmlFor="mobile" error={numberError}>
          <Input id="mobile" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" value={form.number} onChange={(e) => set('number')(e.target.value)} aria-invalid={Boolean(numberError)} />
        </Field>
      </div>
      <Field label="Briefing time" htmlFor="time" hint={`In your timezone (${form.timezone})`}>
        <Input id="time" type="time" value={form.preferredCallTime} onChange={(e) => set('preferredCallTime')(e.target.value)} className="sm:w-40" />
      </Field>
      <div className="space-y-4">
        <Switch checked={form.dailyBriefing} onChange={set('dailyBriefing')} label="Daily briefing" description="One short call at your preferred time." />
        <Switch checked={form.urgentNotifications} onChange={set('urgentNotifications')} label="Urgent alerts" description="Only for genuinely urgent (P0) emails, with a cooldown." />
      </div>
      <div className="rounded-xl border border-line bg-bg p-4">
        <label className="flex cursor-pointer items-start gap-3 text-[14px] text-fg2">
          <input type="checkbox" className="mt-0.5 size-4 accent-[#e8a33d]" checked={form.callConsent} onChange={(e) => set('callConsent')(e.target.checked)} />
          <span>I agree that CallMail Email Secretary may call this number to read me email briefings. I can withdraw consent in Settings at any time.</span>
        </label>
        {consentError && <p role="alert" className="mt-2 text-[12px] text-neg">{consentError}</p>}
      </div>
      <Button type="submit" variant="primary" loading={save.isPending}>{submitLabel}</Button>
    </form>
  )
}
