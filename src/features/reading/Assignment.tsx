import type { Workspace } from '../../domain/types'

export function Assignment({
  workspaces,
  selected,
  change,
}: {
  workspaces: Workspace[]
  selected?: string
  change: (id: string) => void
}) {
  return (
    <label>
      Workspace
      <select
        aria-label="Workspace"
        value={selected ?? ''}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">Unassigned</option>
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>
    </label>
  )
}
