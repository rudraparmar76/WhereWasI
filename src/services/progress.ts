import { pageProgress, type PageRequest } from '../browser/pageProgress'
import { checkedProgress, isVideoPage } from '../domain/progress'
import type { Progress } from '../domain/types'
import { deepSettings, permittedPage } from './deepSettings'

type Settings = Awaited<ReturnType<typeof deepSettings>>

export async function measure(tab: chrome.tabs.Tab, settings: Settings) {
  const url = permittedPage(tab.url ?? '', settings)
  if (!url || tab.incognito || tab.discarded || tab.id === undefined || tab.pendingUrl) return
  const value = await inject(tab.id, url, settings, 'snapshot')
  return checkedProgress(value, url, settings.options)
}

export async function inject(
  tabId: number, url: URL, settings: Settings, mode: PageRequest['mode'], progress?: Progress,
) {
  const youtube = isVideoPage(url)
  const { options } = settings
  if (youtube ? !options.video : !options.reading) return
  const request: PageRequest = { mode, url: url.href, youtube, options }
  if (progress) request.progress = progress
  // A discarded, restricted or navigating page must never prevent a normal save or resume.
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const execution = chrome.scripting.executeScript({
      target: { tabId }, func: pageProgress, args: [request], injectImmediately: true,
    })
    // A renderer can disappear midway through injection. Release the workspace event queue.
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), 1500)
    })
    const frames = await Promise.race([execution, timeout])
    return frames?.[0]?.result
  } catch {
    return
  } finally {
    clearTimeout(timer)
  }
}
