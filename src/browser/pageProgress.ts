import type { Progress, ResumeOptions } from '../domain/types'

export interface PageRequest {
  url: string
  options: ResumeOptions
  youtube: boolean
  mode: 'snapshot' | 'watch' | 'restore'
  progress?: Progress
}

// Chrome serializes this function into the tab's isolated world. Keep it self-contained.
export function pageProgress(request: PageRequest) {
  const { url, youtube, options, mode } = request
  if (location.href !== url) return
  const scope = window as Window & {
    whereWasI?: { key: string; stop: () => void }
  }
  function player() {
    const videoId = document.querySelector('ytd-watch-flexy[video-id]')?.getAttribute('video-id')
    if (videoId && videoId !== new URL(url).searchParams.get('v')) return
    const root = document.querySelector('#movie_player')
    if (root?.matches('.ad-showing, .ad-interrupting') ||
        root?.querySelector('.ytp-live-badge:not([disabled])')?.getClientRects().length) return
    const video = document.querySelector<HTMLVideoElement>('#movie_player video.html5-main-video, video.html5-main-video')
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    return video
  }
  function snapshot() {
    if (location.href !== url) return
    if (youtube) {
      const video = player()
      if (!video || !options.video) return
      return { video: {
        seconds: video.currentTime, duration: video.duration,
        rate: options.speed ? video.playbackRate : undefined,
      } }
    }
    const root = document.scrollingElement
    if (!root || !options.reading) return
    const maxX = Math.max(0, root.scrollWidth - root.clientWidth)
    const maxY = Math.max(0, root.scrollHeight - root.clientHeight)
    if (!maxX && !maxY) return
    return { scroll: { x: window.scrollX, y: Math.max(0, window.scrollY), maxX, maxY } }
  }
  if (mode === 'snapshot') return snapshot()
  const key = JSON.stringify([url, options])
  if (mode === 'watch' && scope.whereWasI?.key === key) return
  scope.whereWasI?.stop()
  const controller = new AbortController()
  const listener = { signal: controller.signal, capture: true, passive: true }
  let pending = request.progress
  let delay = 0
  let retry = 0
  let last = ''
  let lastSent = 0
  let guardUntil = 0
  function stop() {
    controller.abort()
    clearTimeout(delay)
    clearTimeout(retry)
    delete scope.whereWasI
    if (chrome.runtime?.id) chrome.runtime.onMessage.removeListener(onMessage)
  }
  function onMessage(message: { kind?: string }) {
    if (message.kind === 'stopProgress') stop()
    if (message.kind === 'jumpToPassage') pending = undefined
  }
  scope.whereWasI = { key, stop }
  chrome.runtime.onMessage.addListener(onMessage)
  function save() {
    if (!chrome.runtime?.id || location.href !== url) return stop()
    if (pending || controller.signal.aborted) return
    const value = snapshot()
    if (!value || JSON.stringify(value) === last) return
    last = JSON.stringify(value)
    lastSent = Date.now()
    void chrome.runtime.sendMessage({ kind: 'checkpoint', url, value })
      .then((accepted) => { if (!accepted && scope.whereWasI?.stop === stop) stop() })
      .catch(() => { if (scope.whereWasI?.stop === stop) stop() })
  }
  function userInput(event: Event) {
    if (!event.isTrusted) return
    pending = undefined
    guardUntil = 0
    clearTimeout(retry)
  }
  for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown'])
    window.addEventListener(event, userInput, listener)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save()
  }, listener)
  window.addEventListener('pagehide', save, listener)
  if (youtube) {
    for (const event of ['pause', 'seeked', 'ratechange', 'ended', 'timeupdate', 'play']) {
      document.addEventListener(event, (e) => {
        const media = player()
        if (!media || media !== e.target) return
        if (e.type === 'play' && Date.now() < guardUntil) media.pause()
        if (e.type !== 'timeupdate' || Date.now() - lastSent >= 5000) save()
      }, listener)
    }
  } else {
    window.addEventListener('scroll', () => {
      if (pending) return
      clearTimeout(delay)
      if (Date.now() - lastSent >= 1000) save()
      delay = window.setTimeout(save, 250)
    }, listener)
  }

  const started = Date.now()
  function restore() {
    if (!pending || controller.signal.aborted) return
    if (location.href !== url) return stop()
    const elapsed = Date.now() - started
    if (youtube && pending.video && options.video) {
      const media = player()
      if (media && media.readyState >= 1 &&
          Math.abs(media.duration - pending.video.duration) < Math.max(2, media.duration * 0.01)) {
        const { seconds, rate } = pending.video
        if (!options.autoplay) {
          guardUntil = Date.now() + 2500
          media.pause()
        }
        media.currentTime = Math.min(seconds, media.duration)
        if (options.speed && rate) media.playbackRate = rate
        if (options.autoplay) void media.play().catch(() => undefined)
        pending = undefined
        return
      }
    } else if (pending.scroll && options.reading) {
      const root = document.scrollingElement
      const saved = pending.scroll
      if (root) {
        const height = Math.max(0, root.scrollHeight - root.clientHeight)
        const width = Math.max(0, root.scrollWidth - root.clientWidth)
        // Give late-loading pages time to reach their original size before using a fraction.
        if ((height >= saved.y && width >= Math.abs(saved.x)) || elapsed >= 3000) {
          const position = (offset: number, oldMax: number, max: number) =>
            oldMax && Math.abs(max - oldMax) > oldMax * 0.15 ? offset * max / oldMax : offset
          window.scrollTo({
            top: position(saved.y, saved.maxY, height),
            left: position(saved.x, saved.maxX, width),
            behavior: 'instant',
          })
          if (elapsed >= 1000 && (height || width)) {
            pending = undefined
            return
          }
        }
      }
    }
    if (elapsed >= (youtube ? 60000 : 10000)) {
      pending = undefined
      return
    }
    retry = window.setTimeout(restore, elapsed < 1500 ? 150 : 500)
  }
  restore()
}
