import type { Workspace, SavedTab, Later, Preferences } from '../domain/types'

import Dexie, { type Table } from 'dexie'

export const db = new Dexie('wherewasi') as Dexie & {
  workspaces: Table<Workspace, string>
  tabs: Table<SavedTab, string>
  later: Table<Later, string>
  settings: Table<Preferences, string>
}
db.version(1).stores({
  workspaces: 'id,status,updatedAt',
  tabs: 'id,workspaceId',
  later: 'id,workspaceId,savedAt',
  settings: 'id',
})

// Earlier releases used "active" to mean "resumed sometime". Those windows never opted into auto-save.
db.version(2)
  .stores({})
  .upgrade((transaction) =>
    transaction.table('workspaces').where('status').equals('active').modify({ status: 'frozen' }),
  )
