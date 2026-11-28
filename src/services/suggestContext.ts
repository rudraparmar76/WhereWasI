import {
  extractHost,
  suggestContextLocally,
  type ContextSuggestion,
  type ContextTabInput,
} from '../domain/suggest'

interface BuiltInLanguageModelSession {
  prompt(input: string): Promise<string>
  destroy?: () => void
}

interface BuiltInLanguageModelOptions {
  systemPrompt?: string
  expectedOutputs?: Array<{ type: 'text'; languages: string[] }>
}

interface BuiltInLanguageModelApi {
  availability?: (options?: BuiltInLanguageModelOptions) => Promise<string>
  capabilities?: () => Promise<{ available?: string }>
  create(options?: BuiltInLanguageModelOptions): Promise<BuiltInLanguageModelSession>
}

const MODEL_OUTPUT_OPTIONS: BuiltInLanguageModelOptions = {
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

function getBuiltInLanguageModel(): BuiltInLanguageModelApi | undefined {
  const scope = globalThis as unknown as {
    LanguageModel?: BuiltInLanguageModelApi
    ai?: { languageModel?: BuiltInLanguageModelApi }
  }
  return scope.LanguageModel ?? scope.ai?.languageModel
}

let warmupStarted = false

function warmupModel(api: BuiltInLanguageModelApi) {
  if (warmupStarted) return
  warmupStarted = true
  void api
    .create(MODEL_OUTPUT_OPTIONS)
    .then((session) => session.destroy?.())
    .catch(() => {
      warmupStarted = false
    })
}

async function isBuiltInAvailable(api: BuiltInLanguageModelApi): Promise<boolean> {
  if (api.availability) {
    const status = await api.availability(MODEL_OUTPUT_OPTIONS)
    if (status === 'available' || status === 'readily') return true
    if (status === 'downloadable' || status === 'after-download') warmupModel(api)
    return false
  }
  if (api.capabilities) {
    const caps = await api.capabilities()
    if (caps.available === 'readily' || caps.available === 'available') return true
    if (caps.available === 'after-download' || caps.available === 'downloadable') warmupModel(api)
    return false
  }
  return false
}

function parseJsonSuggestion(raw: string): Omit<ContextSuggestion, 'source'> | null {
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[0]) as Record<string, unknown>
    const name = typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 160) : ''
    const description =
      typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 280) : ''
    const nextAction =
      typeof parsed.nextAction === 'string' ? parsed.nextAction.trim().slice(0, 160) : ''
    if (!name && !description && !nextAction) return null
    return { name, description, nextAction }
  } catch {
    return null
  }
}

/**
 * Suggest a workspace name, context note, and next action on-device.
 * Uses Chrome's built-in LanguageModel when available and falls back to local metadata grouping.
 * Only sanitized tab titles and hostnames are inspected; no data leaves the device.
 */
export async function suggestContext(tabs: ContextTabInput[]): Promise<ContextSuggestion> {
  const fallback = suggestContextLocally(tabs)
  if (tabs.length === 0) return fallback

  const api = getBuiltInLanguageModel()
  if (!api) return fallback

  let session: BuiltInLanguageModelSession | undefined
  try {
    if (!(await isBuiltInAvailable(api))) return fallback
    session = await api.create({
      ...MODEL_OUTPUT_OPTIONS,
      systemPrompt:
        'You summarize browser tab metadata into a concise task JSON object with keys "name" (<=60 chars), "description" (<=140 chars), and "nextAction" (<=100 chars). Only use the provided titles and domains. Reply with JSON only.',
    })
    const safeItems = tabs.slice(0, 20).map((tab, i) => {
      const host = extractHost(tab.url)
      const title = tab.title.trim().slice(0, 120)
      return `${i + 1}. ${title || '(untitled)'}${host ? ` [${host}]` : ''}`
    })
    const raw = await session.prompt(`Tabs:\n${safeItems.join('\n')}`)
    const parsed = parseJsonSuggestion(raw)
    if (!parsed) return fallback
    return {
      name: parsed.name || fallback.name,
      description: parsed.description || fallback.description,
      nextAction: parsed.nextAction || fallback.nextAction,
      source: 'chrome-ai',
    }
  } catch {
    return fallback
  } finally {
    session?.destroy?.()
  }
}

