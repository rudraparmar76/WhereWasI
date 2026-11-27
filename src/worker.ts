import { closeSavedTabs, freeze, resume } from './model'

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return
  if (message.kind !== 'freeze' && message.kind !== 'resume' && message.kind !== 'closeSaved') return
  const operation = message.kind === 'freeze'
    ? freeze(message.windowId, message.fields, message.close)
    : message.kind === 'closeSaved' ? closeSavedTabs(message.workspaceId, message.windowId, message.candidates)
    : navigator.locks.request('resume-' + message.workspaceId, () => resume(message.workspaceId, message.windowId))
  void operation.then(value => sendResponse({ value }), error => sendResponse({ error: String(error.message || error) }))
  return true
})

