import type { Workspace } from '../../domain/types'

export function Context({ workspace }: { workspace: Workspace }) {
  return (
    <>
      {workspace.description && <p className="note">{workspace.description}</p>}
      {workspace.nextAction && (
        <div className="next">
          <strong>Next action</strong>
          <span>{workspace.nextAction}</span>
        </div>
      )}
    </>
  )
}
