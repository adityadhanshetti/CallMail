import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import { dark } from '@clerk/ui/themes'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import './index.css'
import App from './App.jsx'
import MissingKey from './components/MissingKey.jsx'

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

// Clerk's prebuilt screens follow the same graphite + amber system.
const clerkAppearance = {
  theme: dark,
  variables: { colorPrimary: '#ededed', colorBackground: '#19191b', colorInputBackground: '#232325', colorText: '#ededed', borderRadius: '0.5rem', fontFamily: '"Geist Variable", system-ui, sans-serif' },
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/sign-in" appearance={clerkAppearance}>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <App />
            <Toaster position="top-right" toastOptions={{ style: { background: '#232325', color: '#ededed', border: '1px solid rgb(237 237 237 / 0.16)', fontSize: '13px' } }} />
          </BrowserRouter>
        </QueryClientProvider>
      </ClerkProvider>
    ) : (
      <MissingKey />
    )}
  </StrictMode>,
)
