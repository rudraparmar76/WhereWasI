import {
  freezeSession,
  installTracking,
  ordered,
  sessionForWindow,
  undoRemoval,
} from '../services/autosave'
import { isRequest, type Request } from '../messaging/protocol'
import { closeSavedTabs, freeze } from '../services/capture'
import { resume } from '../services/resume'
import { errorText } from '../shared/format'

installTracking()
chrome.runtime.onStartup.addListener(() => {})
chrome.runtime.onInstalled.addListener(() => {})

async function dispatch(message: Request) {
  switch (message.kind) {
    case 'pause':
      return freezeSession(message.workspaceId)
    case 'undo':
      return undoRemoval(message.workspaceId)
    case 'freeze': {
      const result = await freeze(message.windowId, message.fields, message.close)
      const session = sessionForWindow(message.windowId)
      if (session) await freezeSession(session.workspaceId)
      return result
    }
    case 'closeSaved':
      return closeSavedTabs(message.workspaceId, message.windowId, message.candidates)
    case 'resume':
      return navigator.locks.request('resume-' + message.workspaceId, () =>
        resume(message.workspaceId, message.windowId),
      )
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
