import {
  suggestContextLocally,
  type ContextSuggestion,
  type ContextTabInput,
} from '../domain/suggest'

/**
 * Suggest a workspace name, context note, and next action locally from safe tab metadata.
 * Runs synchronously in-memory with zero downloads and zero network calls.
 */
export async function suggestContext(tabs: ContextTabInput[]): Promise<ContextSuggestion> {
  return suggestContextLocally(tabs)
}
