import { expect, test } from '@playwright/test'
import { filterLibrary } from '../src/domain/search'
import { suggestWorkspaceName } from '../src/domain/title'
import { allowedUrl } from '../src/domain/urlPolicy'
import type { Workspace, SavedTab } from '../src/domain/types'
import { isRequest } from '../src/messaging/protocol'

test('task naming and search run independently of a browser and its database', () => {
  expect(suggestWorkspaceName('Compare plans. Read both offers.', 'Review prices')).toBe(
    'Compare plans',
  )
  expect(suggestWorkspaceName(' ', 'Review prices')).toBe('Review prices')
  const workspace: Workspace = {
    id: 'w',
    name: 'Hosting',
    description: '',
    nextAction: 'Compare renewal',
    status: 'frozen',
    createdAt: 1,
    updatedAt: 1,
  }
  const tab: SavedTab = {
    id: 't',
    workspaceId: 'w',
    title: 'Prices',
    url: 'https://plans.example',
    position: 0,
    capturedAt: 1,
  }
  expect(filterLibrary('Frozen', 'renewal PLANS.example', [workspace], [tab], []).filtered).toEqual(
    [workspace],
  )
  expect(filterLibrary('Active', '', [workspace], [tab], []).filtered).toEqual([])
  expect(allowedUrl('https://sub.plans.example/a', ['plans.example'])).toBeUndefined()
  expect(allowedUrl('https://plans.example/?access_token=example', [])).toBeUndefined()
})

test('worker messages require the fields for their operation', () => {
  expect(isRequest({ kind: 'resume', workspaceId: 'w' })).toBe(true)
  expect(isRequest({ kind: 'freeze', fields: {}, close: true })).toBe(false)
  expect(
    isRequest({ kind: 'closeSaved', windowId: 1, workspaceId: 'w', candidates: [{ id: 2 }] }),
  ).toBe(false)
  expect(isRequest(null)).toBe(false)
})
