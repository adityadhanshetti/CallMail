import { Card, CardHeader, ErrorState, PageHeader, Skeleton } from '../components/ui'
import { useOnboarding } from '../hooks/useOnboarding'
import GmailCard from '../components/onboarding/GmailCard'
import PhoneForm from '../components/onboarding/PhoneForm'
import AiForm from '../components/onboarding/AiForm'

export default function Settings() {
  const { data, isLoading, error, refetch } = useOnboarding()
  if (isLoading) return <Skeleton className="h-96" />
  if (error) return <ErrorState error="Could not load settings." onRetry={refetch} />
  const { preferences, gmail } = data
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <Card><CardHeader title="Gmail" /><div className="p-5"><GmailCard gmail={gmail} /></div></Card>
        <Card><CardHeader title="Phone and briefings" description="Calls are never placed without your consent." /><div className="p-5"><PhoneForm key={preferences.updatedAt} prefs={preferences} /></div></Card>
        <Card><CardHeader title="AI and voice" /><div className="p-5"><AiForm key={preferences.updatedAt} prefs={preferences} /></div></Card>
      </div>
    </div>
  )
}
