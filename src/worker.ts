import { freeze, resume } from './model'

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return
  if (message.kind !== 'freeze' && message.kind !== 'resume') return
  const operation = message.kind === 'freeze'
    ? freeze(message.windowId, message.fields, message.close)
    : navigator.locks.request('resume-' + message.workspaceId, () => resume(message.workspaceId, message.windowId))
  void operation.then(value => sendResponse({ value }), error => sendResponse({ error: String(error.message || error) }))
  return true
})

