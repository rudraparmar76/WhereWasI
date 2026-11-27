export const openDashboard = () =>
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })
