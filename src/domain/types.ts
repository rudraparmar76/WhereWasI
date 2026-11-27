export type Status = 'active' | 'frozen' | 'archived'
export interface Workspace {
  id: string
  name: string
  description: string
  nextAction: string
  status: Status
  createdAt: number
  updatedAt: number
  lastResumedAt?: number
}
export interface SavedTab {
  id: string
  workspaceId: string
  url: string
  title: string
  position: number
  capturedAt: number
}
export interface Later {
  id: string
  url: string
  title: string
  workspaceId?: string
  tags: string[]
  savedAt: number
  status: 'unread' | 'read'
}
export interface Preferences {
  id: 'preferences'
  excludedDomains: string[]
}
