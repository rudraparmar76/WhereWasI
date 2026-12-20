import type { Passage, SavedHighlight } from '../domain/types'

export type HighlightRequest = { url: string } & (
  | { mode: 'capture' }
  | { mode: 'paint'; items: SavedHighlight[]; jump?: string }
)

// Chrome serializes this function into the extension's isolated world. Never rewrite
// the site's text nodes or persist a copy of the document around a selection.
export function pageHighlights(request: HighlightRequest): Passage | string | undefined {
  const scope = window as Window & { whereWasIHighlights?: () => void }
  if (request.mode === 'paint') scope.whereWasIHighlights?.()
  if (location.href !== request.url || !document.body || !CSS.highlights)
    return 'This page is unavailable. Try a regular web page in an updated browser.'

  const ignore = 'script,style,noscript,template,textarea,select,input,[contenteditable],[role=textbox],[hidden]'
  function indexPage() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const nodes: { node: Text; start: number }[] = []
    let text = ''
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      if (!node.length) continue
      if (node.parentElement?.closest(ignore)) {
        if (!text.endsWith('\0')) text += '\0'
        continue
      }
      nodes.push({ node, start: text.length })
      text += node.data
    }
    return { text, nodes }
  }

  // Short, non-cryptographic context checks distinguish repeated passages.
  function fingerprint(value: string) {
    let n = 0
    for (let i = 0; i < value.length; i++) n = Math.imul(31, n) + value.charCodeAt(i) | 0
    return n
  }
  function anchor(text: string, offset: number, length: number) {
    return {
      before: fingerprint(text.slice(Math.max(0, offset - 40), offset)),
      after: fingerprint(text.slice(offset + length, offset + length + 40)),
    }
  }
  function matches(text: string, quote: string) {
    const starts: number[] = []
    for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) {
      starts.push(i)
      if (starts.length > 200) break
    }
    return starts
  }
  if (request.mode === 'capture') {
    const selection = window.getSelection()
    const empty = 'Select some article text on this page first. Editable fields are skipped.'
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1 ||
        document.designMode === 'on' || document.activeElement?.matches('input,textarea')) return empty
    const range = selection.getRangeAt(0)
    const raw = range.toString()
    const quote = raw.trim()
    if (!quote || quote.includes('\0')) return empty
    if (quote.length > 2000) return 'Select a shorter passage (up to 2,000 characters).'
    const { nodes, text } = indexPage()
    const first = nodes.find(({ node }) => range.intersectsNode(node))
    if (!first) return empty
    const offset = first.start + (first.node === range.startContainer ? range.startOffset : 0) + raw.indexOf(quote)
    if (!text.startsWith(quote, offset)) return empty
    const starts = matches(text, quote)
    const context = anchor(text, offset, quote.length)
    const same = starts.filter((i) => {
      const other = anchor(text, i, quote.length)
      return other.before === context.before && other.after === context.after
    })
    if (starts.length > 200 || same.length !== 1) return 'This repeats on the page. Select a longer passage.'
    return { quote, offset, occurrences: starts.length, ...context }
  }

  const { items, jump } = request
  const controller = new AbortController()
  let retry = 0
  let expiry = 0
  let observer: MutationObserver | undefined
  let tip: HTMLElement | undefined
  let pending = jump
  let painted: { range: Range; note: string }[] = []
  let visible: Range | undefined
  function hide() { tip?.remove(); tip = undefined; visible = undefined }
  function stop() {
    observer?.disconnect()
    clearTimeout(retry)
    clearTimeout(expiry)
    controller.abort()
    hide()
    CSS.highlights.delete('wherewasi-passage')
    CSS.highlights.delete('wherewasi-focus')
    delete scope.whereWasIHighlights
    if (chrome.runtime?.id) chrome.runtime.onMessage.removeListener(message)
  }
  function message(event: { kind?: string }) {
    if (event.kind === 'stopProgress' || event.kind === 'clearPassages') stop()
    if (event.kind === 'checkPassageUrl' && location.href !== request.url) stop()
  }
  scope.whereWasIHighlights = stop
  chrome.runtime.onMessage.addListener(message)
  const events = { signal: controller.signal, passive: true }
  window.addEventListener('pagehide', stop, events)
  window.addEventListener('scroll', hide, events)
  window.addEventListener('blur', hide, events)
  document.addEventListener('mouseleave', hide, events)
  for (const kind of ['keydown', 'wheel', 'touchstart', 'pointerdown'])
    window.addEventListener(kind, () => { pending = undefined; hide() }, events)

  function locate(text: string, item: SavedHighlight) {
    const starts = matches(text, item.quote)
    if (starts.length === 1 && item.occurrences === 1) return starts[0]
    if (starts.length > 200) return
    let best = 0
    let position: number | undefined
    for (const offset of starts) {
      const check = anchor(text, offset, item.quote.length)
      const score = Number(check.before === item.before) + Number(check.after === item.after)
      if (score > best) { best = score; position = offset }
      else if (score === best) position = undefined
    }
    return position
  }
  function paint() {
    if (location.href !== request.url || !chrome.runtime?.id) return stop()
    const { nodes, text } = indexPage()
    const marks = new Highlight()
    const focus = new Highlight()
    focus.priority = 1
    painted = []
    for (const item of items) {
      const start = locate(text, item)
      if (start === undefined) continue
      const end = start + item.quote.length
      const a = nodes.find((entry) => entry.start + entry.node.length > start)
      const b = nodes.find((entry) => entry.start + entry.node.length >= end)
      if (!a || !b) continue
      const range = new Range()
      range.setStart(a.node, start - a.start)
      range.setEnd(b.node, end - b.start)
      if (range.toString() !== item.quote || !range.getClientRects().length) continue
      marks.add(range)
      painted.push({ range, note: item.note })
      if (jump === item.id) focus.add(range)
      if (pending === item.id) {
        pending = undefined
        a.node.parentElement?.scrollIntoView({ block: 'center' })
        window.scrollBy(0, range.getBoundingClientRect().top - innerHeight * 0.4)
      }
    }
    CSS.highlights.set('wherewasi-passage', marks)
    CSS.highlights.set('wherewasi-focus', focus)
    if (painted.length === items.length) observer?.disconnect()
  }

  // Keep notes out of page markup, attributes and HTML parsing.
  window.addEventListener('pointermove', (event) => {
    if (!event.isTrusted || location.href !== request.url) return
    const hit = painted.find(({ range, note }) => note && [...range.getClientRects()].some((r) =>
      event.clientX >= r.left && event.clientX <= r.right &&
      event.clientY >= r.top && event.clientY <= r.bottom))
    if (!hit || hit.range.toString() === '') return hide()
    if (visible === hit.range) return
    hide()
    visible = hit.range
    tip = document.createElement('span')
    tip.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none'
    const box = document.createElement('span')
    box.style.cssText = 'display:block;background:#183e33;color:white;padding:10px 14px;border-radius:8px;' +
      'max-width:min(310px,80vw);max-height:35vh;overflow:hidden;overflow-wrap:anywhere;font:14px/1.5 system-ui'
    box.textContent = hit.note
    tip.attachShadow({ mode: 'closed' }).append(box)
    document.documentElement.append(tip)
    tip.style.left = Math.max(4, Math.min(event.clientX, innerWidth - tip.offsetWidth - 8)) + 'px'
    tip.style.top = (event.clientY + 22 + tip.offsetHeight < innerHeight ?
      event.clientY + 18 : Math.max(4, event.clientY - tip.offsetHeight - 12)) + 'px'
  }, events)
  paint()
  if (painted.length !== items.length) {
    observer = new MutationObserver(() => {
      if (!retry) retry = window.setTimeout(() => { retry = 0; paint() }, 400)
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    expiry = window.setTimeout(() => observer?.disconnect(), 12000)
  }
  if (pending) return 'The passage is still loading or changed. Your saved copy is in Highlights.'
}
