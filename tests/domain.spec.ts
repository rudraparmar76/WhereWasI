import { expect, test } from '@playwright/test'
import { filterLibrary } from '../src/domain/search'
import { cleanTabTitle, extractHost, suggestContextLocally, suggestGroups } from '../src/domain/suggest'
import { updateRewind } from '../src/domain/rewind'
import { checkedProgress, defaults, isVideoPage } from '../src/domain/progress'
import { suggestWorkspaceName } from '../src/domain/title'
import { allowedUrl } from '../src/domain/urlPolicy'
import type { Workspace, SavedTab } from '../src/domain/types'
import { isRequest } from '../src/messaging/protocol'

test('Deep Resume accepts only supported media and numeric progress', () => {
  const youtube = new URL('https://www.youtube.com/watch?v=example')
  const article = new URL('https://example.test/guide')
  expect(isVideoPage(new URL('https://www.youtube.com.example.test/watch?v=x'))).toBe(false)
  const video = { seconds: 60, duration: 150, rate: 1.25, private: 'discard' }
  expect(checkedProgress({ video }, article, defaults)).toBeUndefined()
  expect(checkedProgress({ video }, youtube, { ...defaults, video: false })).toBeUndefined()
  expect(checkedProgress({ video }, youtube, { ...defaults, speed: false })?.video)
    .toEqual({ seconds: 60, duration: 150 })
  expect(checkedProgress({ video: { ...video, duration: Infinity } }, youtube, defaults)).toBeUndefined()
  const scroll = { x: 0, y: 300, maxX: 0, maxY: 1000 }
  expect(checkedProgress({ scroll }, article, defaults)?.scroll).toEqual(scroll)
  expect(checkedProgress({ scroll: { ...scroll, y: 1500 } }, article, defaults)).toBeUndefined()
})

test('topic suggestions span sites and ignore duplicates and singletons', () => {
  const pages = [
    { title: 'Stripe refunds', url: 'https://docs.example/refunds' },
    { title: 'Stripe fees', url: 'https://prices.example/fees' },
    { title: 'Unrelated', url: 'https://other.example/' },
  ]
  expect(suggestGroups([...pages, pages[2]])).toEqual([
    { label: 'Stripe', urls: new Set(pages.slice(0, 2).map((page) => page.url)) },
  ])
  expect(suggestGroups(pages.slice(0, 2))).toEqual([])
  expect(isRequest({ kind: 'freeze', windowId: 1, fields: {
    name: 'test', description: '', nextAction: '',
  }, close: true, selection: [{ id: 'bad', url: 'x' }] })).toBe(false)
})

test('Rewind caps unique pages and rejects open, restricted or excluded URLs', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({
    title: 'Doc', url: 'https://docs.example/' + i, removedAt: 1,
  }))
  const page = { id: 'a', workspaceId: 'w', position: 0, capturedAt: 1, ...history[3] }
  const pages = updateRewind([
    { ...page, url: 'https://docs.example/?token=private' },
    { ...page, url: 'https://sub.blocked.example/' },
    ...history,
  ], [page], new Set([history[0].url]), ['blocked.example'], 5)
  expect(pages).toHaveLength(20)
  expect(pages[0]).toEqual({ ...history[3], removedAt: 5 })
  expect(pages.at(-1)).toEqual(history[20])
})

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

test('local context suggestions summarize safe tab metadata without network calls', () => {
  expect(extractHost('https://www.github.com/org/repo?token=secret')).toBe('github.com')
  expect(extractHost('not-a-url')).toBe('')
  expect(cleanTabTitle('what does dodo payments do - Google Search')).toBe(
    'what does dodo payments do',
  )
  expect(suggestContextLocally([])).toEqual({
    name: '',
    description: '',
    nextAction: '',
    source: 'local',
  })
  expect(
    suggestContextLocally([
      { title: 'Stripe Webhooks Guide - Google Search', url: 'https://www.google.com/search?q=stripe' },
      { title: 'Stripe API Keys | Documentation', url: 'https://docs.stripe.com/keys' },
      { title: 'Stripe Pricing & Fees', url: 'https://stripe.com/pricing' },
    ]),
  ).toEqual({
    name: 'Stripe · Webhooks · API (Comparing)',
    description: 'Comparing 3 tabs across google.com, docs.stripe.com, stripe.com',
    nextAction: 'Compare Stripe · Webhooks',
    source: 'local',
  })
})
