import { NavLink, Outlet } from 'react-router-dom'
import { UserButton } from '@clerk/react'
import { useQuery } from '@tanstack/react-query'
import { LayoutDashboard, Mail, ListChecks, AudioLines, PhoneCall, Settings } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'
import LineLamp from '../LineLamp'
import { callStateLabel, isLive } from '../lineState'

const groups = [
  { label: 'Workspace', items: [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/emails', label: 'Emails', icon: Mail },
    { to: '/tasks', label: 'Tasks', icon: ListChecks },
  ] },
  { label: 'Briefing', items: [
    { to: '/briefing', label: 'Voice briefing', icon: AudioLines },
    { to: '/calls', label: 'Calls', icon: PhoneCall },
  ] },
]
const settings = { to: '/settings', label: 'Settings', icon: Settings }

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink to={to} end={end}
      className={({ isActive }) => clsx(
        'flex h-9 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-[14px] transition-colors duration-150',
        isActive ? 'bg-raised font-medium text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]' : 'text-fg2 hover:bg-raised/60 hover:text-fg')}>
      <Icon className="size-4 shrink-0 text-fg3" strokeWidth={1.5} aria-hidden />{label}
    </NavLink>
  )
}

/** The signature: the phone line's state, always visible. Polls faster while a call is live. */
function LineStatus() {
  const { data } = useQuery({ queryKey: ['calls'], queryFn: api.calls, refetchInterval: (q) => (q.state.data?.some((c) => isLive(c.status)) ? 3000 : 60_000) })
  const live = data?.find((c) => isLive(c.status))
  const state = live?.status || 'idle'
  return (
    <div className="flex items-center gap-2.5 px-2.5 text-[13px]">
      <LineLamp state={state} />
      <span className={live ? 'text-fg' : 'text-fg3'}>{live ? callStateLabel[live.status] : 'Line idle'}</span>
    </div>
  )
}

export default function AppLayout() {
  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-1 border-b border-line bg-side px-3 py-3 md:w-[248px] md:border-b-0 md:border-r md:py-4">
        <div className="flex h-9 items-center justify-between px-2.5 md:mb-4">
          <span className="flex flex-col gap-1"><span className="text-[17px] font-medium leading-none tracking-[-0.01em]">CallMail</span><span className="hidden text-[12px] leading-none text-fg3 md:block">Email Secretary</span></span>
          <span className="md:hidden"><UserButton userProfileMode="navigation" userProfileUrl="/profile" /></span>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto md:flex-1 md:flex-col md:gap-0 md:overflow-visible">
          {groups.map((g, gi) => (
            <div key={g.label} className={clsx('flex gap-1 md:flex-col md:gap-0.5', gi > 0 && 'md:mt-6')}>
              <p className="mb-2 hidden px-2.5 text-[12px] text-fg3 md:block">{g.label}</p>
              {g.items.map((i) => <NavItem key={i.to} {...i} />)}
            </div>
          ))}
          <div className="md:mt-auto"><NavItem {...settings} /></div>
        </nav>
        <div className="hidden items-center justify-between border-t border-line px-1 pt-3 md:flex">
          <LineStatus />
          <UserButton userProfileMode="navigation" userProfileUrl="/profile" />
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1280px] px-5 py-6 md:px-8 md:py-8"><Outlet /></div>
      </main>
    </div>
  )
}
