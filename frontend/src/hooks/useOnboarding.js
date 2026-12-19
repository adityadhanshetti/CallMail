import { useQuery } from '@tanstack/react-query'
import { api } from '../services/api'

export const onboardingKey = ['onboarding']
export const useOnboarding = () => useQuery({ queryKey: onboardingKey, queryFn: api.onboarding })
