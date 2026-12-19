import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Check, ListChecks } from 'lucide-react'
import clsx from 'clsx'
import { api, errorMessage } from '../services/api'
import { Card, Empty, ErrorState, PageHeader, Priority, Skeleton, Tag } from '../components/ui'

function TaskRow({ t, onToggle }) {
  const finished = t.status === 'COMPLETED'
  return (
    <li className="flex items-start gap-3 px-5 py-3.5">
      <button aria-label={finished ? 'Mark as pending' : 'Mark as completed'} onClick={() => onToggle(t)}
        className={clsx('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors duration-150', finished ? 'border-accent bg-accent text-bg' : 'border-line-strong hover:border-fg2')}>
        {finished && <Check className="size-3" strokeWidth={2} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={clsx('text-[14px]', finished ? 'text-fg3 line-through' : 'text-fg')}>{t.title}</p>
        {t.description && <p className="text-[13px] text-fg3">{t.description}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Priority value={t.priority} />
          {t.status === 'OVERDUE' && <Tag tone="neg">Overdue</Tag>}
          {t.deadline ? <Tag>Due {new Date(t.deadline).toLocaleDateString([], { day: 'numeric', month: 'short' })}</Tag> : t.deadlineUncertain && <Tag>Deadline unclear</Tag>}
        </div>
      </div>
    </li>
  )
}

export default function Tasks() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks })
  const update = useMutation({
    mutationFn: ({ id, status }) => api.updateTask(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })
  const toggle = (t) => update.mutate({ id: t._id, status: t.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' })

  const open = (data || []).filter((t) => ['PENDING', 'IN_PROGRESS', 'OVERDUE'].includes(t.status))
  const done = (data || []).filter((t) => ['COMPLETED', 'CANCELLED'].includes(t.status))

  return (
    <div>
      <PageHeader title="Tasks" description="Pulled from emails that clearly ask you to do something." />
      {isLoading ? <Skeleton className="h-40" /> : error ? <ErrorState error="Could not load tasks." onRetry={refetch} /> : data.length === 0 ? (
        <Card><Empty icon={ListChecks} title="No tasks yet">Tasks appear here when an email asks you to act.</Empty></Card>
      ) : (
        <div className="space-y-6">
          <Card><ul className="divide-y divide-line">{open.length ? open.map((t) => <TaskRow key={t._id} t={t} onToggle={toggle} />) : <li className="p-5 text-[13px] text-fg3">Nothing pending.</li>}</ul></Card>
          {done.length > 0 && (
            <section><h2 className="mb-2 text-[13px] text-fg3">Done</h2><Card><ul className="divide-y divide-line">{done.map((t) => <TaskRow key={t._id} t={t} onToggle={toggle} />)}</ul></Card></section>
          )}
        </div>
      )}
    </div>
  )
}
