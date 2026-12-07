import { vi } from 'vitest'
import { DataSet } from '../../../dataset/dataset'
import type { DataView } from '../../../data-view/data-view'
import type { DataRow } from '../../../types'

/** Supplies a formal query context to model and file owners in the save tests. */
export function query(tableName: string, rows: readonly DataRow[]) {
  return {
    rows, total: rows.length,
    assertIdentity(identity: { scenarioId: string; metaName: string }) {
      if (identity.scenarioId !== 'SPACE' || identity.metaName !== tableName) throw new Error('identity mismatch')
    },
    rowKey: (row: DataRow) => row['id'],
    prepareNewRow: (row: DataRow) => ({ ...row, id: 'TEMP' }),
    fieldAccess: () => ({ read: 'visible' as const, write: 'allowed' as const,
      component: 'editable' as const, required: false, writeMode: 'editable' as const }),
    readFieldAccess: () => 'visible' as const,
    addActionState: () => 'enabled' as const, editActionState: () => 'enabled' as const,
    deleteActionState: () => 'enabled' as const, createChildActionState: () => 'enabled' as const,
    viewActionState: () => 'enabled' as const,
  }
}

/** Opens staged model and file views backed by owners that track dispatches. */
export async function resourceOwners(beforeDatabaseSave: () => Promise<void> = async () => {}, separateOrders = false) {
  const columns = [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string', required: true}]
  const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {
    Items: {modelBinding: {modelId: 'I', modelName: 'Items'}, columns, views: {default: {commitMode: 'staged'}}},
    Orders: {modelBinding: {modelId: 'O', modelName: 'Orders'}, columns, views: {default: {commitMode: 'staged'}}},
    File: {resourceType: 'file', resourceId: 'config', columns, views: {default: {commitMode: 'staged'}}},
  }})
  const stored = new Map(['Items', 'Orders', 'File'].map(name => [name, [{id: '1', title: 'Before'}]]))
  const batches: string[][] = []
  type SaveCommand = Parameters<NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>>[0]
  const owner = (database: boolean) => ({
    hasUnconfirmedSave: vi.fn((_context: unknown) => false),
    executeQuery: async (view: DataView) => query(view.tableName, structuredClone(stored.get(view.tableName)!)),
    save: vi.fn(async (command: SaveCommand) => {
      if (database) await beforeDatabaseSave()
      batches.push(command.changes.map(change => change.identity.metaName))
      return command.changes.map(change => {
        const changed = change.changes.changed ?? [], name = change.identity.metaName
        stored.set(name, changed.map(row => ({id: String(row['id']), title: String(row['title'])})))
        return {metaName: name, added: [], deleted: [], changed, changedFields: changed.map(() => ['title']),
          context: query(name, structuredClone(stored.get(name)!))}
      })
    }),
  })
  const items = dataSet.getView('Items')!, orders = dataSet.getView('Orders')!, file = dataSet.getView('File')!
  const database = owner(true)
  const orderOwner = separateOrders ? owner(false) : database, fileOwner = owner(false)
  items.bindQueryExecutor(database); orders.bindQueryExecutor(orderOwner)
  file.bindQueryExecutor(fileOwner, {resource: {resourceType: 'file', resourceId: 'config'}})
  await Promise.all([items.refresh(), orders.refresh(), file.refresh()])
  return {dataSet, items, orders, file, stored, batches, database, orderOwner, fileOwner}
}
