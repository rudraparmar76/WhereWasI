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
  lastFocusedTabId?: string
  lastActivityAt?: number
  highlights?: SavedHighlight[]
  rewind?: RewindPage[]
}
export interface Passage {
  quote: string
  before: number
  after: number
  offset: number
  occurrences: number
}
export interface SavedHighlight extends Passage {
  id: string
  url: string
  title: string
  note: string
  createdAt: number
  updatedAt: number
}
export interface RewindPage {
  progress?: Progress
  title: string
  url: string
  removedAt: number
}
export interface SavedTab {
  progress?: Progress
  id: string
  workspaceId: string
  url: string
  title: string
  position: number
  capturedAt: number
}
export interface Later {
  progress?: Progress
  id: string
  url: string
  title: string
  workspaceId?: string
  readingOnly?: boolean
  nextResumeRequest?: string
  tags: string[]
  savedAt: number
  status: 'unread' | 'read'
}
export interface Preferences {
  deepResume?: ResumeOptions
  deepResumeHintDismissed?: boolean
  id: 'preferences'
  draftsEnabled?: boolean
  rewindDisabled?: boolean
  excludedDomains: string[]
}

export interface ResumeOptions {
  reading: boolean
  video: boolean
  speed: boolean
  autoplay: boolean
}

export interface Progress {
  savedAt: number
  scroll?: { x: number; y: number; maxX: number; maxY: number }
  video?: { seconds: number; duration: number; rate?: number }
}

export interface DraftPage {
  url: string
  title: string
}
export interface Draft {
  id: string
  createdAt: number
  updatedAt: number
  pages: DraftPage[]
}
