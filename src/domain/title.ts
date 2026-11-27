export function suggestWorkspaceName(note: string, nextAction: string) {
  return (note.trim() || nextAction.trim())
    .split(/[.!?](?:\s|$)|\n/)[0]
    .slice(0, 160)
    .trim()
}
