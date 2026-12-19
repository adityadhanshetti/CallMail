import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { setTokenGetter } from '../services/api'
import { useOnboarding } from '../hooks/useOnboarding'
import { Skeleton, ErrorState } from '../components/ui'

/** Gives the axios layer access to the current Clerk session token. */
export function AuthBridge() {
  const { getToken } = useAuth()
  useEffect(() => { setTokenGetter(() => getToken()) }, [getToken])
  return null
}

const FullPageLoader = () => (
  <div className="grid h-full place-items-center"><Skeleton className="h-8 w-40" /></div>
)

/** Users must be signed in to see anything inside. */
export function RequireAuth() {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) return <FullPageLoader />
  return isSignedIn ? <Outlet /> : <Navigate to="/sign-in" replace />
}

/** Signed-in users who have not finished onboarding are sent there first. */
export function RequireOnboarded() {
  const { data, isLoading, error, refetch } = useOnboarding()
  if (isLoading) return <FullPageLoader />
  if (error) return <div className="mx-auto max-w-md p-6"><ErrorState error="Could not reach the server. Is the backend running on port 5000?" onRetry={refetch} /></div>
  return data.completed ? <Outlet /> : <Navigate to="/onboarding" replace />
}
