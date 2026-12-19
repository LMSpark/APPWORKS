/**
 * @module lowcode/data-space/view-design/session/design-session-view-field-cache
 * 职责：按模型、命名视图和配置快照复用字段目录。
 * 边界：缓存仅供设计选择，不承载查询授权或业务行。
 * AI用途：同键读取可等待在途任务，切换目标后拒绝接纳旧结果。
 */
import type * as SparkData from '@spark-appworks/spark-data'
import type { LowcodeDataSpaceViewFields } from '../view-fields'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { LowcodeDataSpaceQueryPreview } from '../preview/query-preview'
import type { NativeViewSelection, SessionSelection } from '../view-design-types'
import { viewName } from '../view-design-helpers'
import type { designSessionModelFieldSnapshot, designSessionViewFieldSnapshot } from './design-session-field-catalog'
import type { LowcodeDataSpaceViewFieldCatalog } from '../view-fields'
import type { DesignSessionState } from './design-session-state'

/** 当前视图选择、模型定义和输出投影对应的读取快照。 */
export type DesignSessionViewFieldsSnapshot = ReturnType<typeof designSessionViewFieldSnapshot>
/** 场景文件中模型绑定或文件资源及其列配置的快照。 */
export type DesignSessionModelFieldSnapshot = ReturnType<typeof designSessionModelFieldSnapshot>
/** 按快照键保存已装载的列与可选输出投影。 */
export type DesignSessionViewFieldsState = Readonly<{
  /** 标识本次字段工作区的查询范围。 */
  key: string
  /** 视图装配所用的当前列集合。 */
  columns: readonly SparkData.DataColumn[]
  /** 用于预览和校验的输出字段投影。 */
  outputProjection?: ReturnType<typeof LowcodeDataSpaceViewFields.project>['outputProjection']
}>

/** 提供视图快照、目录读取及元数据选项更新的宿主。 */
export type DesignSessionViewFieldCacheHost = Readonly<{
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 变更前的视图字段快照。 */
  viewFieldSnapshot(input: NativeViewSelection): DesignSessionViewFieldsSnapshot
  /** 变更前的模型字段快照。 */
  modelFieldSnapshot(tableName: string): DesignSessionModelFieldSnapshot
  /** 取得筛选表达式可用的字段与取值上下文。 */
  readFilterContext(
    input: Pick<SessionSelection, 'modelId' | 'modelName'> & {tableName?: string} | Readonly<{tableName: string; fileResourceId: string}>,
    assertCurrent: () => void,
    currentColumns?: readonly SparkData.DataColumn[],
  ): Promise<SparkData.DataViewFilterFunctionContext>
  /** 读取当前命名视图的字段目录。 */
  readViewFieldCatalog(input: NativeViewSelection): Promise<{snapshot: DesignSessionViewFieldsSnapshot; catalog: LowcodeDataSpaceViewFieldCatalog}>
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 用于读取并维护命名视图声明的元数据视图。 */
  viewMetadata: LowcodeDataSpaceViewMetadata
}>

/** Read the selected view's disposable field catalog; null means it has not been loaded for this identity/configuration. */
export function designSessionGetViewFields(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): readonly SparkData.DataColumn[] | null {
  const snapshot = host.viewFieldSnapshot(input)
  const cached = host.state.viewFields
  return cached !== null && cached.key === snapshot.key ? cached.columns : null
}

export function designSessionGetViewOutputProjection(host: DesignSessionViewFieldCacheHost, input: NativeViewSelection): readonly SparkData.DataViewFieldProjection[] | null {
  const snapshot = host.viewFieldSnapshot(input)
  const cached = host.state.viewFields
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
    if (host.viewFieldSnapshot(input).key !== snapshot.key || host.state.file !== snapshot.file) throw new Error('字段目录读取已过期')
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
  if (host.state.viewFields?.key === snapshot.key) return
  const inFlight = host.state.viewFieldLoad
  if (inFlight?.key === snapshot.key) return inFlight.task
  host.state.viewFields = null
  host.viewMetadata.setFieldOptions(null)
  const pending = {key: snapshot.key, task: Promise.resolve()}
  host.state.viewFieldLoad = pending
  pending.task = (async () => {
    const {catalog} = await host.readViewFieldCatalog(input)
    if (host.state.viewFieldLoad !== pending || host.viewFieldSnapshot(input).key !== snapshot.key || host.state.file !== snapshot.file) throw new Error('字段目录读取已过期')
    const fieldCatalog: LowcodeDataSpaceViewFieldCatalog = catalog.outputProjection !== undefined
      ? {...catalog, outputProjection: catalog.outputProjection}
      : {columns: catalog.columns, selectionColumns: catalog.selectionColumns, primaryKeys: catalog.primaryKeys}
    await host.viewMetadata.setViewFieldOptions(input.tableName, input.viewId, fieldCatalog)
    if (host.state.viewFieldLoad !== pending || host.viewFieldSnapshot(input).key !== snapshot.key) throw new Error('字段目录读取已过期')
    const viewFieldsState: DesignSessionViewFieldsState = catalog.outputProjection !== undefined
      ? {key: snapshot.key, columns: catalog.columns, outputProjection: catalog.outputProjection}
      : {key: snapshot.key, columns: catalog.columns}
    host.state.viewFields = viewFieldsState
  })()
  try {await pending.task} finally {if (host.state.viewFieldLoad === pending) host.state.viewFieldLoad = null}
}