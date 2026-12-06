import {DataSet} from '../../dataset/dataset'
import type {DataView} from '../../data-view/data-view'
import type {DataColumn, DataRow, QueryParams, ViewMetadata} from '../../types'
import type {DataViewQueryExecutor, DataViewQueryResult, DataViewQueryRow} from '../../data-view/data-view-query-save-types'

/** Per-result switches for the executor fixture; every field maps to one observable DataViewQueryResult capability. */
export type FixtureResultOptions = Readonly<{
  /** Overrides the reported total (default: number of rows). */
  total?: number
  /** Overrides the owner-reported entity key (default `id`; `''` makes the result keyless). */
  resultPrimaryKey?: string
  /** Marks these confirmed new rows as waiting for owner row permissions. */
  pendingSavedRowIds?: readonly unknown[]
  /** Replaces the identity check performed on every ingest and save. */
  assertIdentity?: DataViewQueryResult['assertIdentity']
  /** Declares a non-entity result kind. */
  resultKind?: NonNullable<DataViewQueryResult['resultKind']>
  /** Declares the owner's formal result columns. */
  columns?: readonly DataColumn[]
}>

/** Builds a complete, writable owner result; field access and action states are all granted so only DataView logic gates behavior. */
export function buildResult(rows: readonly DataViewQueryRow[], options: FixtureResultOptions = {}): DataViewQueryResult {
  const pending = options.pendingSavedRowIds
  return {
    rows,
    total: options.total ?? rows.length,
    resultPrimaryKey: options.resultPrimaryKey ?? 'id',
    ...(options.resultKind === undefined ? {} : {resultKind: options.resultKind}),
    ...(options.columns === undefined ? {} : {columns: options.columns}),
    ...(pending === undefined ? {} : {hasPendingSavedRowPermissions: true, pendingSavedRowIds: pending}),
    assertIdentity: options.assertIdentity ?? (() => undefined),
    rowKey: row => row['id'],
    prepareNewRow: row => ({...row, id: 'GENERATED'}),
    prepareNewRowWithIdentity: (row, identity) => ({...row, [identity.field]: identity.value}),
    newRowFieldAccess: () => ({read: 'visible', write: 'allowed', required: false}),
    fieldAccess: () => ({read: 'visible', write: 'allowed', component: 'editable', required: false, writeMode: 'editable'}),
    readFieldAccess: () => 'visible',
    addActionState: () => 'enabled',
    editActionState: () => 'enabled',
    deleteActionState: () => 'enabled',
    createChildActionState: () => 'enabled',
    viewActionState: () => 'enabled',
  }
}

/** Optional executor capabilities a test opts into; absent members must stay absent so "owner lacks method" paths are real. */
export type FixtureExecutorExtras = Readonly<Pick<DataViewQueryExecutor, 'appendQueryResult' | 'refreshSavedRowPermissions'>>

/** Test construction input. */
export type QueryFixtureOptions = Readonly<{
  /** Rows the fake owner stores at the start (default: ids 1 and 2). */
  rows?: readonly DataRow[]
  /** Extra owner capabilities. */
  extras?: FixtureExecutorExtras
  /** Persisted view configuration applied by DataSet before the owner is bound. */
  viewConfig?: Partial<ViewMetadata>
}>

export function requireView(dataSet: DataSet, viewId = 'default'): DataView {
  const view = dataSet.getView('Items', viewId)
  if (view === undefined) throw new Error('fixture view missing')
  return view
}

/**
 * One staged DataView bound to a scripted query owner.
 * The owner snapshots its stored rows when a query STARTS, then optionally waits on a gate, so a gated
 * response is genuinely "old" relative to later stored changes — exactly what race tests need.
 */
export async function createQueryFixture(options: QueryFixtureOptions = {}) {
  const dataSet = DataSet.fromJson({scenarioId: 'S', tables: {Items: {
    modelBinding: {modelId: 'M', modelName: 'Items'},
    columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}, {name: 'parentId', type: 'string'}, {name: 'rank', type: 'number'}],
    views: {default: {commitMode: 'staged', ...(options.viewConfig ?? {})}},
  }}})
  const view = requireView(dataSet)
  let stored: DataRow[] = structuredClone([...(options.rows ?? [{id: '1', name: 'one'}, {id: '2', name: 'two'}])])
  let resultOptions: FixtureResultOptions = {}
  let failure: Error | undefined
  let unconfirmed = false
  const gates: Array<Promise<void>> = []
  const queries: QueryParams[] = []
  let saveCalls = 0
  const executor: DataViewQueryExecutor = {
    ...(options.extras ?? {}),
    executeQuery: async (_view, params) => {
      queries.push(structuredClone(params))
      const snapshot = structuredClone(stored)
      const gate = gates.shift()
      if (gate !== undefined) await gate
      if (failure !== undefined) throw failure
      return buildResult(snapshot, resultOptions)
    },
    save: async () => {
      saveCalls += 1
      unconfirmed = true
      throw new Error('acknowledgement lost')
    },
    hasUnconfirmedSave: () => unconfirmed,
  }
  view.bindQueryExecutor(executor)
  return {
    dataSet, view, executor, queries,
    /** Replaces what the NEXT started query will snapshot. */
    store: (rows: readonly DataRow[]) => {stored = structuredClone([...rows])},
    /** Replaces result-level switches for queries started from now on. */
    configureResult: (next: FixtureResultOptions) => {resultOptions = next},
    /** Makes queries started from now on fail (or succeed again with undefined). */
    failWith: (error: Error | undefined) => {failure = error},
    /** Gates the next started query; returns the function that releases it. */
    holdNext: () => {
      let release = (): void => undefined
      gates.push(new Promise<void>(resolve => {release = resolve}))
      return release
    },
    /** Lets the owner report that its unverified save is settled, without touching DataView. */
    settleUnconfirmed: () => {unconfirmed = false},
    saveCalls: () => saveCalls,
  }
}

export type QueryFixture = Awaited<ReturnType<typeof createQueryFixture>>

/** Resolves after queued microtasks (deferred-refresh scheduling) had a chance to run. */
export async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 5; index += 1) await Promise.resolve()
}
