import { clearData } from '../services/data'
import { installProgress, openReading, refreshProgress, syncHighlights, jumpHighlight } from './deepResume'
import {
  discardDraft,
  eraseDrafts,
  pauseDraftWindow,
  promoteDraft,
  releaseFrozenDraft,
  resumeDraft,
  setDraftCapture,
} from './draftWindows'
import {
  freezeSession,
  finishReading,
  installTracking,
  ordered,
  sessionForWindow,
  undoRemoval,
  restoreRewind,
} from '../services/autosave'
import { isRequest, type Request } from '../messaging/protocol'
import { closeSavedTabs, freeze } from '../services/capture'
import { resume } from '../services/resume'
import { errorText } from '../shared/format'

installTracking()
installProgress()
chrome.runtime.onStartup.addListener(() => {})
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // Some unpacked installations report another install when the browser restarts.
  // Record updates too, so an existing profile never sees setup on a later reload.
  const { welcomeHandled } = await chrome.storage.local.get('welcomeHandled')
  if (welcomeHandled) return
  await chrome.storage.local.set({ welcomeHandled: true })
  if (reason === 'install') await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') })
})

async function dispatch(message: Request) {
  switch (message.kind) {
    case 'syncHighlights':
      return syncHighlights(message.workspaceId, message.url, message.tabId)
    case 'jumpHighlight':
      return jumpHighlight(message.workspaceId, message.highlightId)
    case 'openReading':
      return openReading(message.itemId)
    case 'refreshProgress':
      return refreshProgress()
    case 'restoreRewind':
      return restoreRewind(message.workspaceId, message.url)
    case 'finishReading':
      return finishReading(message.itemId, message.workspaceId)
    case 'setDraftCapture':
      return setDraftCapture(message.enabled)
    case 'eraseDrafts':
      return eraseDrafts()
    case 'clearAll':
      await eraseDrafts()
      try {
        await clearData()
      } finally {
        await refreshProgress()
      }
      return
    case 'pauseDraft':
      return pauseDraftWindow(message.windowId)
    case 'discardDraft':
      return discardDraft(message.draftId)
    case 'resumeDraft':
      return resumeDraft(message.draftId)
    case 'promoteDraft':
      return promoteDraft(message.draftId, message.name, message.nextAction, message.urls)
    case 'pause':
      return freezeSession(message.workspaceId)
    case 'undo':
      return undoRemoval(message.workspaceId)
    case 'freeze': {
      const result = await freeze(message.windowId, message.fields, message.close, message.selection)
      if (result.partial) return result
      const session = sessionForWindow(message.windowId)
      if (session) await freezeSession(session.workspaceId)
      await releaseFrozenDraft(message.windowId)
      return result
    }
    case 'closeSaved':
      return closeSavedTabs(message.workspaceId, message.windowId, message.candidates)
    case 'resume': {
      const result = await resume(message.workspaceId, message.windowId)
      if (!result.focused && message.windowId !== undefined)
        await pauseDraftWindow(message.windowId)
      return result
    }
  }
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return
  if (!isRequest(message)) {
    sendResponse({ error: 'Invalid workspace command.' })
    return
  }
  void ordered(() => dispatch(message)).then(
    (value) => sendResponse({ value }),
    (error) => sendResponse({ error: errorText(error) }),
  )
  return true
})
