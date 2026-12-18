import type { Progress, ResumeOptions } from './types'

export const defaults: ResumeOptions = { reading: true, video: true, speed: true, autoplay: false }
export const webOrigins = ['https://*/*', 'http://*/*']

export function originPattern(url: URL) {
  return url.protocol + '//' + url.hostname + '/*'
}

export function isVideoPage(url: URL) {
  return /^(www\.|m\.)?youtube\.com$/.test(url.hostname) &&
    url.pathname === '/watch' && Boolean(url.searchParams.get('v'))
}

// Never copy arbitrary page-provided fields into the library or its export.
export function checkedProgress(input: unknown, url: URL, options: ResumeOptions): Progress | undefined {
  if (!input || typeof input !== 'object') return
  const { scroll, video } = input as Progress
  const savedAt = Date.now()
  if (isVideoPage(url)) {
    if (!video || !options.video) return
    const { seconds, duration, rate } = video
    if (!Number.isFinite(seconds) || !Number.isFinite(duration) ||
        seconds < 0 || duration <= 0 || seconds > duration) return
    const speed = options.speed && rate && Number.isFinite(rate) && rate >= 0.0625 && rate <= 16
      ? rate : undefined
    return { savedAt, video: { seconds, duration, rate: speed } }
  }
  if (!scroll || !options.reading) return
  const { x, y, maxX, maxY } = scroll
  if (![x, y, maxX, maxY].every(Number.isFinite) || maxX < 0 || maxY < 0 ||
      Math.abs(x) > maxX + 1 || y < 0 || y > maxY + 1) return
  return { savedAt, scroll: { x, y, maxX, maxY } }
}
