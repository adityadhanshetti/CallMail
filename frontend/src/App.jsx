import { Navigate, Route, Routes } from 'react-router-dom'
import { SignIn, SignUp, UserProfile } from '@clerk/react'
import { AuthBridge, RequireAuth, RequireOnboarded } from './routes/guards'
import AppLayout from './components/layout/AppLayout'
import LineLamp from './components/LineLamp'
import Onboarding from './pages/Onboarding'
import Overview from './pages/Overview'
import Emails from './pages/Emails'
import Tasks from './pages/Tasks'
import Briefing from './pages/Briefing'
import Calls from './pages/Calls'
import Settings from './pages/Settings'

const Centered = ({ children }) => <div className="grid min-h-full place-items-center p-4">{children}</div>

// Sign-in / sign-up: plain statement of the product on the left, Clerk on the right.
function AuthLayout({ children }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="hidden flex-col justify-between border-r border-line bg-side p-12 lg:flex">
        <p className="text-[17px] font-medium leading-none tracking-[-0.01em]">CallMail Email Secretary</p>
        <div className="max-w-md">
          <h1 className="text-[44px] font-normal leading-[1.08] tracking-[-0.02em]">It reads your Gmail, then phones you the one minute that matters.</h1>
          <p className="mt-5 text-[16px] leading-6 text-fg2">Tasks and deadlines are pulled out of your inbox, and a short spoken briefing reaches your mobile at the time you choose.</p>
        </div>
        <p className="flex items-center gap-2.5 text-[13px] text-fg3"><LineLamp state="idle" />Read-only Gmail access. Calls only with your consent.</p>
      </section>
      <section className="grid place-items-center p-4">{children}</section>
    </div>
  )
}

export default function App() {
  return (
    <>
      <AuthBridge />
      <Routes>
        <Route path="/sign-in/*" element={<AuthLayout><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" /></AuthLayout>} />
        <Route path="/sign-up/*" element={<AuthLayout><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthLayout>} />

        <Route element={<RequireAuth />}>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route element={<RequireOnboarded />}>
            <Route element={<AppLayout />}>
              <Route index element={<Overview />} />
              <Route path="emails" element={<Emails />} />
              <Route path="tasks" element={<Tasks />} />
              <Route path="briefing" element={<Briefing />} />
              <Route path="calls" element={<Calls />} />
              <Route path="settings" element={<Settings />} />
              <Route path="profile/*" element={<Centered><UserProfile routing="path" path="/profile" /></Centered>} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
