import { isRequest, type Request } from '../messaging/protocol'
import { closeSavedTabs, freeze } from '../services/capture'
import { resume } from '../services/resume'
import { errorText } from '../shared/format'

function dispatch(message: Request) {
  switch (message.kind) {
    case 'freeze':
      return freeze(message.windowId, message.fields, message.close)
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
  void dispatch(message).then(
    (value) => sendResponse({ value }),
    (error) => sendResponse({ error: errorText(error) }),
  )
  return true
})
