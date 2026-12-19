import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Pause, Play, Volume2 } from 'lucide-react'
import clsx from 'clsx'
import { api, errorMessage } from '../../services/api'
import { Button, Skeleton } from '../ui'

const BARS = 84
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Reduces decoded audio to BARS peak values (0-1), so the waveform is the real shape of the briefing. */
async function peaksFromUrl(url) {
  const buf = await (await fetch(url)).arrayBuffer()
  const ctx = new AudioContext()
  try {
    const audio = await ctx.decodeAudioData(buf)
    const data = audio.getChannelData(0)
    const step = Math.floor(data.length / BARS)
    const peaks = Array.from({ length: BARS }, (_, i) => {
      let max = 0
      for (let j = i * step; j < (i + 1) * step; j += 16) max = Math.max(max, Math.abs(data[j] || 0))
      return max
    })
    const top = Math.max(...peaks, 0.01)
    return peaks.map((p) => p / top)
  } finally {
    ctx.close()
  }
}

function Waveform({ peaks, progress, onSeek, disabled }) {
  const bars = peaks || Array.from({ length: BARS }, (_, i) => 0.12 + 0.04 * Math.sin(i / 3))
  return (
    <div
      role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} tabIndex={disabled ? -1 : 0}
      onClick={(e) => { if (disabled) return; const r = e.currentTarget.getBoundingClientRect(); onSeek((e.clientX - r.left) / r.width) }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') onSeek(Math.min(1, progress + 0.05)); if (e.key === 'ArrowLeft') onSeek(Math.max(0, progress - 0.05)) }}
      className={clsx('flex h-14 flex-1 items-center gap-[2px]', !disabled && 'cursor-pointer')}>
      {bars.map((p, i) => (
        <span key={i} style={{ height: `${Math.max(8, p * 100)}%` }}
          className={clsx('w-full rounded-full transition-colors duration-150', i / BARS < progress ? 'bg-accent' : disabled ? 'bg-fg3/25' : 'bg-fg3/55')} />
      ))}
    </div>
  )
}

/**
 * The briefing as a memo: the exact script that is spoken, over the real waveform of its audio.
 * Audio is generated on demand (cost control), then streamed through the authenticated API.
 */
export default function BriefingPlayer({ report, compact = false }) {
  const qc = useQueryClient()
  const ready = report.audio?.status === 'READY'
  const { data: src, isLoading } = useQuery({ queryKey: ['audio', report._id], queryFn: () => api.audioBlob(report._id), enabled: ready, staleTime: Infinity, gcTime: 60_000 })
  const { data: peaks } = useQuery({ queryKey: ['peaks', report._id], queryFn: () => peaksFromUrl(src), enabled: Boolean(src), staleTime: Infinity })
  const el = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const duration = report.audio?.durationSeconds || 0

  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  const generate = useMutation({
    mutationFn: () => api.createAudio(report._id),
    onSuccess: () => { toast.success('Voice ready'); qc.invalidateQueries({ queryKey: ['summaries'] }) },
    onError: (e) => { toast.error(errorMessage(e)); qc.invalidateQueries({ queryKey: ['summaries'] }) },
  })
  const progress = useMemo(() => (duration ? Math.min(1, time / duration) : 0), [time, duration])
  const toggle = () => { const a = el.current; if (!a) return; if (a.paused) a.play(); else a.pause() }
  const seek = (f) => { if (el.current) { el.current.currentTime = f * (el.current.duration || duration); setTime(el.current.currentTime) } }

  return (
    <div className="space-y-4">
      <p className={clsx('text-fg', compact ? 'text-[15px] leading-[22px]' : 'text-[17px] leading-[26px]')}>{report.script}</p>
      <div className="flex items-center gap-4 rounded-xl border border-line bg-bg px-4 py-3">
        {ready ? (
          <button onClick={toggle} disabled={isLoading} aria-label={playing ? 'Pause' : 'Play'}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-fg text-bg transition-transform duration-150 hover:bg-white active:scale-[0.97] disabled:opacity-40">
            {playing ? <Pause className="size-4" strokeWidth={1.5} fill="currentColor" /> : <Play className="ml-0.5 size-4" strokeWidth={1.5} fill="currentColor" />}
          </button>
        ) : (
          <Button variant="secondary" loading={generate.isPending} onClick={() => generate.mutate()}><Volume2 className="size-4" strokeWidth={1.5} aria-hidden />Generate voice</Button>
        )}
        {isLoading ? <Skeleton className="h-14 flex-1" /> : <Waveform peaks={peaks} progress={progress} onSeek={seek} disabled={!ready} />}
        <span className="w-[84px] shrink-0 text-right font-mono text-[12px] text-fg3 tnum">{ready ? `${fmt(time)} / ${fmt(duration)}` : `${report.wordCount} words`}</span>
        {src && <audio ref={el} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setTime(0) }} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />}
      </div>
      {report.audio?.status === 'FAILED' && <p className="text-[12px] text-neg">{report.audio.error}</p>}
    </div>
  )
}
