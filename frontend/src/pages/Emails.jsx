import { useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Inbox, Search } from 'lucide-react'
import { api } from '../services/api'
import { Button, Card, Empty, ErrorState, Input, PageHeader, Select, Skeleton } from '../components/ui'
import EmailCard from '../components/emails/EmailCard'

const CATEGORIES = ['JOB_OPPORTUNITY', 'EDUCATION', 'WORK', 'FINANCE', 'PERSONAL', 'IMPORTANT_NOTIFICATION', 'GENERAL_NOTIFICATION', 'PROMOTIONAL', 'SPAM', 'OTHER']
const PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4']

export default function Emails() {
  const [filters, setFilters] = useState({ q: '', category: '', priority: '', page: 1 })
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value, page: 1 }))
  const params = Object.fromEntries(Object.entries({ ...filters, pageSize: 20 }).filter(([, v]) => v !== ''))
  const { data, isLoading, error, refetch, isPlaceholderData } = useQuery({ queryKey: ['emails', params], queryFn: () => api.emails(params), placeholderData: keepPreviousData })
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <div>
      <PageHeader title="Emails" description="Everything your secretary has read, sorted by what matters." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_140px]">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 size-4 text-fg3" strokeWidth={1.5} aria-hidden />
          <Input aria-label="Search emails" placeholder="Search" className="pl-9" value={filters.q} onChange={set('q')} />
        </div>
        <Select aria-label="Category" value={filters.category} onChange={set('category')}>
          <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ').toLowerCase()}</option>)}
        </Select>
        <Select aria-label="Priority" value={filters.priority} onChange={set('priority')}>
          <option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </Select>
      </div>

      <Card className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        {isLoading ? <div className="space-y-4 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          : error ? <div className="p-5"><ErrorState error="Could not load emails." onRetry={refetch} /></div>
          : data.items.length === 0 ? <Empty icon={Inbox} title="No emails match">Try different filters, or fetch new mail from Overview.</Empty>
          : <div className="divide-y divide-line">{data.items.map((e) => <EmailCard key={e._id} email={e} />)}</div>}
      </Card>

      {data && data.total > data.pageSize && (
        <div className="mt-4 flex items-center justify-between text-[13px] text-fg3">
          <span className="font-mono tnum">Page {filters.page} of {pages} · {data.total} emails</span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>Previous</Button>
            <Button variant="secondary" disabled={filters.page >= pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}>Next</Button>
          </div>
        </div>
      )}
    </div>
  )
}
