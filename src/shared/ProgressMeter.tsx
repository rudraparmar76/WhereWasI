import type { Progress } from '../domain/types'

export function timestamp(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)]
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600))
  return parts.map((value, i) => String(value).padStart(i ? 2 : 1, '0')).join(':')
}

export function ProgressMeter({ progress }: { progress?: Progress }) {
  if (!progress) return null
  const { scroll, video } = progress
  const fraction = video ? video.seconds / video.duration :
    scroll?.maxY ? scroll.y / scroll.maxY : 0
  const percent = Math.min(100, Math.round(fraction * 100))
  const label = video ? timestamp(video.seconds) + ' / ' + timestamp(video.duration) +
    (video.rate ? ' · ' + video.rate + '×' : '') : 'Reading position'
  return (
    <span className="progress-meter" title={'Saved ' + new Date(progress.savedAt).toLocaleString()}>
      <progress max={100} value={percent} aria-label={label} />
      <small>{label} · {percent}%</small>
    </span>
  )
}
