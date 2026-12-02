import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceViewFields } from './lowcode-data-space-view-fields'
import type { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'
import type { LowcodeDataSpaceQueryPreview } from './preview/lowcode-data-space-query-preview'
import type { NativeViewSelection, SessionSelection } from './lowcode-data-space-view-design-types'
import { viewName } from './lowcode-data-space-view-design-helpers'
import type { designSessionModelFieldSnapshot, designSessionViewFieldSnapshot } from './lowcode-data-space-design-session-field-catalog'
import type { LowcodeDataSpaceViewFieldCatalog } from './lowcode-data-space-view-fields'

export type DesignSessionViewFieldsSnapshot = ReturnType<typeof designSessionViewFieldSnapshot>
export type DesignSessionModelFieldSnapshot = ReturnType<typeof designSessionModelFieldSnapshot>
export type DesignSessionViewFieldsState = Readonly<{
  key: string
  columns: readonly SparkData.DataColumn[]
  outputProjection?: ReturnType<typeof LowcodeDataSpaceViewFields.project>['outputProjection']
}>

export type DesignSessionViewFieldCacheHost = Readonly<{
  targetId: string
  viewFieldSnapshot(input: NativeViewSelection): DesignSessionViewFieldsSnapshot
  modelFieldSnapshot(tableName: string): DesignSessionModelFieldSnapshot
  readFilterContext(
    input: Pick<SessionSelection, 'modelId' | 'modelName'> & {tableName?: string} | Readonly<{tableName: string; fileResourceId: string}>,
    assertCurrent: () => void,
    currentColumns?: readonly SparkData.DataColumn[],
  ): Promise<SparkData.DataViewFilterFunctionContext>
  readViewFieldCatalog(input: NativeViewSelection): Promise<{snapshot: DesignSessionViewFieldsSnapshot; catalog: LowcodeDataSpaceViewFieldCatalog}>
  assertOwner(): void
  getViewFieldsState(): DesignSessionViewFieldsState | null
  setViewFieldsState(value: DesignSessionViewFieldsState | null): void
  getViewFieldLoad(): {key: string; task: Promise<void>} | null
  setViewFieldLoad(value: {key: string; task: Promise<void>} | null): void
  getFile(): ScenarioViewFile | null
  viewMetadata: LowcodeDataSpaceViewMetadata
}>

/** Read the selected view's disposable field catalog; null means it has not been loaded for this identity/configuration. */
export function designSessionGetViewFields(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): readonly SparkData.DataColumn[] | null {
  const snapshot = host.viewFieldSnapshot(input)
  const cached = host.getViewFieldsState()
  return cached !== null && cached.key === snapshot.key ? cached.columns : null
}

export function designSessionGetViewOutputProjection(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): readonly SparkData.DataViewFieldProjection[] | null {
  const snapshot = host.viewFieldSnapshot(input)
  const cached = host.getViewFieldsState()
  return cached !== null && cached.key === snapshot.key && cached.outputProjection !== undefined
    ? structuredClone(cached.outputProjection) : null
}

export async function designSessionLoadViewFilterContext(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): Promise<SparkData.DataViewFilterFunctionContext> {
  const initial = host.viewFieldSnapshot(input), text = initial.file?.getText() ?? null
  const assertCurrent = (): void => {
    const current = host.viewFieldSnapshot(input)
    if (current.file !== initial.file || (current.file?.getText() ?? null) !== text || current.key !== initial.key) throw new Error('视图函数目录身份已变化')
  }
  return host.readFilterContext(input, assertCurrent)
}

export async function designSessionLoadPreviewFilterContext(host: DesignSessionViewFieldCacheHost, preview: LowcodeDataSpaceQueryPreview): Promise<SparkData.DataViewFilterFunctionContext> {
  host.assertOwner()
  const view = preview.queryView, table = view.dataTable, binding = table?.modelBinding
  if (!table || view.dataSet?.scenarioId !== host.targetId) throw new Error('预览函数目录正式模型身份不一致')
  const input = binding ?? (table.resourceType === 'file' && table.resourceId ? {tableName: table.tableName, fileResourceId: table.resourceId} : undefined)
  if (!input) throw new Error('预览函数目录正式模型身份不一致')
  const assertCurrent = (): void => {
    host.assertOwner()
    if (preview.queryView !== view || view.dataTable !== table) throw new Error('预览函数目录身份已变化')
  }
  return host.readFilterContext(input, assertCurrent, view.queryColumns)
}

export async function designSessionLoadCascadeFields(host: DesignSessionViewFieldCacheHost, tableName: string, viewId: string): Promise<void> {
  const model = host.modelFieldSnapshot(tableName)
  let input: NativeViewSelection
  if (model.input) input = {tableName, viewId, modelId: model.input.modelId, modelName: model.input.modelName}
  else {
    const resourceId = model.table['resourceId']
    if (typeof resourceId !== 'string') throw new Error('字段目录缺少文件资源身份')
    input = {tableName, viewId, fileResourceId: viewName(resourceId, '文件资源')}
  }
  const {snapshot, catalog} = await host.readViewFieldCatalog(input)
  const assertCurrent = (): void => {
    if (host.viewFieldSnapshot(input).key !== snapshot.key || host.getFile() !== snapshot.file) throw new Error('字段目录读取已过期')
  }
  assertCurrent()
  const fieldCatalog: LowcodeDataSpaceViewFieldCatalog = catalog.outputProjection !== undefined
    ? {...catalog, outputProjection: catalog.outputProjection}
    : {columns: catalog.columns, selectionColumns: catalog.selectionColumns, primaryKeys: catalog.primaryKeys}
  await host.viewMetadata.setViewFieldOptions(tableName, viewId, fieldCatalog)
  assertCurrent()
}

export async function designSessionLoadViewFields(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): Promise<void> {
  const snapshot = host.viewFieldSnapshot(input)
  if (host.getViewFieldsState()?.key === snapshot.key) return
  const inFlight = host.getViewFieldLoad()
  if (inFlight?.key === snapshot.key) return inFlight.task
  host.setViewFieldsState(null)
  host.viewMetadata.setFieldOptions(null)
  const pending = {key: snapshot.key, task: Promise.resolve()}
  host.setViewFieldLoad(pending)
  pending.task = (async () => {
    const {catalog} = await host.readViewFieldCatalog(input)
    if (host.getViewFieldLoad() !== pending || host.viewFieldSnapshot(input).key !== snapshot.key || host.getFile() !== snapshot.file) throw new Error('字段目录读取已过期')
    const fieldCatalog: LowcodeDataSpaceViewFieldCatalog = catalog.outputProjection !== undefined
      ? {...catalog, outputProjection: catalog.outputProjection}
      : {columns: catalog.columns, selectionColumns: catalog.selectionColumns, primaryKeys: catalog.primaryKeys}
    await host.viewMetadata.setViewFieldOptions(input.tableName, input.viewId, fieldCatalog)
    if (host.getViewFieldLoad() !== pending || host.viewFieldSnapshot(input).key !== snapshot.key) throw new Error('字段目录读取已过期')
    const viewFieldsState: DesignSessionViewFieldsState = catalog.outputProjection !== undefined
      ? {key: snapshot.key, columns: catalog.columns, outputProjection: catalog.outputProjection}
      : {key: snapshot.key, columns: catalog.columns}
    host.setViewFieldsState(viewFieldsState)
  })()
  try {await pending.task} finally {if (host.getViewFieldLoad() === pending) host.setViewFieldLoad(null)}
}