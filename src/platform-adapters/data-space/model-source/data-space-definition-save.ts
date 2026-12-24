/**
 * @module app:lowcode/data-space/model-source/data-space-definition-save
 * 职责：组合模型和字段的原有保存阶段，统一通过DataSet提交。设计会话的元数据保存与回执判断也在这里。
 * 边界：不持有业务数据、权限或请求实现；各定义owner负责领域校验，原数据层负责提交回执。
 * AI用途：模型工作区统一保存，所有阶段预检通过后才应用并派发一个批次。
 */
import {compareSaveTargets, queryContextIdentity, sameQueryReplacementValue, RequestState,DataSetSavePreflightError,type DataSet,type DataView} from '@spark-appworks/spark-data'
import type {PageDataSpaceViewState} from '../view-design/view-design'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import type {DataColumn} from '@spark-appworks/spark-data'
import type {ProjectBlueprintTreeData, ProjectWorkspace, ScenarioDefinitionResource, ScenarioViewConfig, ScenarioViewFile} from '@spark-appworks/spark-project-model'
import type {LowcodeDataSpaceMetadata} from '../metadata'
import type {LowcodeDataSpaceViewMetadata} from '../view-design/view-metadata'
import type {LowcodeDataSpaceRelationMetadata} from '../view-design/relation-metadata'
import type {LowcodeDataSpaceCascadeMetadata} from '../view-design/cascade-metadata'
import type {InputParameterEditHost} from '../input-parameters/input-parameter-session'
import type {SourceInputHandle} from './source/source-input-session'
import type {ModelEditSession} from './model/model-edit-session'
import type {ArrayEditHandle} from './array/array-session'
import type {ModelRenameHandle} from './rename/model-rename-session'
import type {FieldEditSession} from './field/field-edit-session'
import type {FieldCreateHandle} from './field/field-create-session'
import type {FieldRemoveHandle} from './removal/field-remove-session'
import type {ModelSourceEditHandle} from './source/model-source-edit-session'
import type {LowcodeDataSpaceModelDependencies} from './model/model-dependencies'
import type {PublishRuntimeDataSetPlanInput} from '../runtime-data-set-plan-file'
import type {LowcodeDataSpaceQueryPreview} from '../view-design/preview/query-preview'
import type {SessionLoadOptions} from '../view-design/view-design'

/** 按表名和视图定位一次保存捕获的原定义变更。 */
export type DataSpaceDefinitionCapture = Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string
  /** 在目标表内精确定位命名视图。 */
  viewId: string
  /** 限定本次精确定位的记录标识集合。 */
  ids: readonly string[]
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 保留本次元数据查询的身份与权限信息。 */
  queryContext: string
  /** 本次涉及的新增项数。 */
  createdCount: number
  /** 本次已记录保存结果的项数。 */
  savedCount: number
  /** 本次涉及的删除项数。 */
  deletedCount: number
}>

/** 将同次捕获的定义目标与核验进度保存在一起。 */
export type DataSpaceDefinitionCaptureBatch = {
  /** 本次需要逐项确认的变更目标。 */
  readonly targets: readonly DataSpaceDefinitionCapture[]
  /** 标记本批变更是否已经独立核验。 */
  verified: boolean
  /** Proof of how the original operation was resolved; capture disappearance alone proves nothing. */
  resolution?: 'confirmed' | 'not-applied' | 'accepted-current'
  /** 标记回执与原提交范围不符。 */
  receiptInvalid?: boolean
  /** 记录是否已采用当前回读结果。 */
  acceptedCurrent?: boolean
  /** 标记该编辑尝试是否已撤销。 */
  discarded?: boolean
}

/** 明确决定异常回执时是否接纳现状、是否放弃本地修改。 */
export type DataSpaceDefinitionRecoveryOptions = Readonly<{
  /** 在回执无效后按实际读取结果处理当前版本。 */
  acceptCurrentOnInvalidReceipt?: boolean
  /** 撤回本次未提交的本地修改。 */
  discardLocalChanges?: boolean
}>

/** 同一模型定义owner提供的单次保存阶段，不能跨实例拼接。 */
export type DataSpaceDefinitionSavePart = {
  /** 原元数据实例。 */
  dataSet: DataSet
  /** 被维护的空间。 */
  targetId: string
  /** 被维护的模型。 */
  modelId: string
  /** 校验完整草稿及依赖，不提交。 */
  prepare(): Promise<void>
  /** 将已经校验的编辑覆盖应用到原视图。 */
  apply(): Promise<void>
  /** 派发前再次检查权限、身份及预检快照。 */
  check(): void | Promise<void>
  /** 返回原DataSet保存范围；不含记录值。 */
  targets(): Array<{tableName: string; viewId: string; ids: string[]}>
  /** 派发时使旧目标投影失效。 */
  dispatched(capture: DataSpaceDefinitionCaptureBatch): void
  /** 消费原数据层确认；仅领域结构命令执行必要的关联核验。 */
  confirm(): Promise<void>
  /** 整个联合批次全部完成领域核验后清理临时身份元信息。 */
  settled?(): void
  /** 按最后已执行阶段保留可恢复状态。 */
  failed(stage: 'preparing' | 'applying' | 'dispatched' | 'confirmed'): void
}

/** Original selector draft signature, including native diffs whose editing overlay was already applied. */
export function definitionTargetDraftSignature(view: DataView, ids: readonly string[]): string {
  return queryContextIdentity(ids.map(id => {
    const row = view.dirtyTracking.getPendingDeleteSnapshot(id) ?? view.getEditingRow(id)
      ?? view.rows.find(item => String(view.getPkKey(item)) === id)
    return [id, view.getEditingPatch(id), row ? view.dirtyTracking.getDiff(id, row) : undefined,
      view.dirtyTracking.isPendingCreate(id), view.dirtyTracking.isPendingDelete(id)]
  }))
}

/** 一次原DataSet保存；失败不回滚已派发写入，也不自动重放。 */
export class DataSpaceDefinitionSave {
  /** 核对同一实例/空间/模型，依次预检、应用并消费原DataSet提交结果。 */
  static async run(parts: readonly DataSpaceDefinitionSavePart[]): Promise<void> {
    const first = parts[0]
    if (!first) return
    if (parts.some(part => part.dataSet !== first.dataSet || part.targetId !== first.targetId || part.modelId !== first.modelId)) {
      throw new Error('定义批次必须属于同一数据空间实例和模型')
    }
    let stage: Parameters<DataSpaceDefinitionSavePart['failed']>[0] = 'preparing'
    try {
      for (const part of parts) await part.prepare()
      stage = 'applying'
      for (const part of parts) await part.apply()
      for (const part of parts) await part.check()
      const views: ReturnType<DataSpaceDefinitionSavePart['targets']> = []
      for (const target of parts.flatMap(part => part.targets())) {
        const existing = views.find(view => view.tableName === target.tableName && view.viewId === target.viewId)
        if (new Set(target.ids).size !== target.ids.length || existing && target.ids.some(id => existing.ids.includes(id))) throw new Error('定义批次记录身份重复，不能重复提交同一草稿')
        if (existing) existing.ids.push(...target.ids)
        else views.push({...target, ids: [...target.ids]})
      }
      if (!views.length) return
      const capture = views.map(target => {
        const view = first.dataSet.getView(target.tableName, target.viewId)
        if (!view || view.destroyed) throw new Error('定义批次原视图已失效，不能派发')
        const ids = [...target.ids], createdCount = ids.filter(id => view.dirtyTracking.isPendingCreate(id)).length
        const deletedCount = ids.filter(id => view.dirtyTracking.isPendingDelete(id)).length
        return {...target, ids, view, queryContext: queryContextIdentity(view.queryContext), createdCount, deletedCount,
          savedCount: ids.length - createdCount - deletedCount}
      })
      const batch: DataSpaceDefinitionCaptureBatch = {targets: capture, verified: false}
      stage = 'dispatched'; parts.forEach(part => part.dispatched(batch))
      const saved = await first.dataSet.saveChanges({applyEditingRows: false, views}).catch((cause:unknown)=>{
        if(cause instanceof DataSetSavePreflightError){batch.verified=true;batch.resolution='not-applied';stage='applying'}
        throw cause
      })
      try {assertDefinitionReceipt(saved, batch)} catch (cause) {batch.receiptInvalid = true; throw cause}
      batch.verified = true
      batch.resolution = 'confirmed'
      stage = 'confirmed'
      for (const part of parts) await part.confirm()
      parts.forEach(part => part.settled?.())
    } catch (cause) {parts.forEach(part => part.failed(stage)); throw cause}
  }
}

function assertDefinitionReceipt(result: Awaited<ReturnType<DataSet['saveChanges']>>, batch: DataSpaceDefinitionCaptureBatch): void {
  const data = result.data
  const comparison = result.success === true && data ? compareSaveTargets(data, batch.targets) : undefined
  if (comparison?.status === 'mismatch') {
    throw new Error(`定义保存回执与原目标不匹配：${comparison.tableName}@${comparison.viewId}`)
  }
  if (comparison?.status !== 'matched') {
    throw new Error(result.message ? `定义保存回执未确认原联合批次全部目标：${result.message}` : '定义保存回执未确认原联合批次全部目标')
  }
}

/** 只核验协调器原批次；不会加入后来编辑或DataSet中的其他视图。 */
export async function verifyDataSpaceDefinitionCapture(dataSet: DataSet, batch: DataSpaceDefinitionCaptureBatch, acceptCurrent = false): Promise<'already-confirmed' | 'confirmed' | 'not-applied' | 'accepted-current'> {
  const capture = batch.targets
  if (!capture.length) throw new Error('缺少原定义批次身份，不能核验未知结果')
  const assertOriginalViews = () => {
    for (const target of capture) {
      const current = dataSet.getView(target.tableName, target.viewId)
      if (current !== target.view || current.destroyed || queryContextIdentity(current.queryContext) !== target.queryContext) {
        throw new Error('原定义批次视图或查询上下文已变化，未知结果仍保留')
      }
    }
  }
  assertOriginalViews()
  const hasCapture = () => capture.some(target => target.view.hasUnconfirmedSave)
  const watchEdits = () => {
    const edited = new Set<DataView>(), listeners = new Map<DataView, (event: unknown) => void>()
    for (const view of new Set(capture.map(target => target.view))) {
      const listener = () => edited.add(view)
      view.events.on('editingFieldChanged', listener); listeners.set(view, listener)
    }
    return {edited, dispose: () => listeners.forEach((listener, view) => view.events.off('editingFieldChanged', listener))}
  }
  if (batch.receiptInvalid && !hasCapture()) {
    if (!acceptCurrent) throw new Error('原定义回执无效；请明确选择读取并采用当前正式结果')
    const byView = new Map<DataView, Set<string>>()
    for (const target of capture) {
      const ids = byView.get(target.view) ?? new Set<string>()
      target.ids.forEach(id => ids.add(id)); byView.set(target.view, ids)
    }
    for (const [view, ids] of byView) {
      const outside = view.rows.some(row => {
        const id = view.getPkKey(row)
        return id !== undefined && !ids.has(String(id)) && (view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id))
      }) || [...view.dirtyTracking.pendingDeleteIds].some(id => !ids.has(String(id)))
      if (outside || view.hasUnconfirmedSave || view.mutating || view.requestState === RequestState.Loading) {
        throw new Error('回执无效；原视图存在范围外草稿或请求，不能刷新覆盖，请先处理后重新读取当前正式结果')
      }
    }
    const readOrder = definitionReadOrder(dataSet, byView.keys())
    const guard = watchEdits()
    try {
      // An explicit accept-current action authorizes these original targets as a unit. Discard every
      // target synchronously before the first await so a later view cannot lose an intervening edit.
      for (const [view, ids] of byView) view.discardPendingChanges([...ids])
      // 任一视图切域都使联合回读失效，包括已经读完和尚未发起查询的视图。
      assertOriginalViews()
      const reads: Array<() => void> = []
      for (const view of readOrder) {
        if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) {
          throw new Error('读取当前正式结果期间出现新草稿；已保留修改，请重新明确选择采用当前结果')
        }
        await waitForDefinitionViewLoad(view)
        const result = await view.loadFromServer({...(view.filterExpression ? {filter: view.filterExpression} : {}), allPages: true, maxRows: 50000})
        if (!result.success) throw new Error(result.message ?? '读取当前正式结果失败；定义核验状态仍保留')
        assertOriginalViews()
        // 文件按完整快照投影，可能包含多个定义或删除后为空。数据库仍须服务端报告总数。
        const complete = view.dataTable?.resourceType === 'file'
          ? view.nextPageAvailable !== true && view.total === view.rows.length
          : view.isCompleteResult()
        if (!complete) throw new Error('定义视图回读不完整，不能采用当前结果')
        reads.push(view.captureReadResult())
        if (guard.edited.size || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) {
          throw new Error('读取当前正式结果期间出现新草稿；已保留修改，请重新明确选择采用当前结果')
        }
      }
      // 同条件重查也会替换先前结果，确认整批前逐一核对原查询。
      for (const assertCurrent of reads) assertCurrent()
    } finally {guard.dispose()}
    batch.acceptedCurrent = true
    batch.discarded = true
    delete batch.receiptInvalid
    batch.verified = true
    batch.resolution = 'accepted-current'
    return 'accepted-current'
  }
  if (batch.resolution === 'confirmed') {batch.verified = true; return 'already-confirmed'}
  if (batch.resolution === 'not-applied') return 'not-applied'
  if (batch.resolution === 'accepted-current') return 'accepted-current'
  if (batch.verified || !hasCapture()) throw new Error('原定义捕获已消失但没有有效回执证明；未知结果仍保留')
  const guard = watchEdits()
  try {
    const result = await dataSet.saveChanges({applyEditingRows: false, views: capture.map(({tableName, viewId, ids}) => ({tableName, viewId, ids: [...ids]}))})
    try {assertDefinitionReceipt(result, batch)} catch (cause) {batch.receiptInvalid = true; throw cause}
    if (hasCapture()) throw new Error(result.message ?? '原定义批次尚未完整核验')
    delete batch.receiptInvalid
    batch.verified = true
    batch.resolution = 'confirmed'
    if (guard.edited.size) throw new Error('原定义核验期间出现新字段编辑；修改已保留，请重新核验')
    return 'confirmed'
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    if (message.startsWith('SPARK_SAVE_NOT_APPLIED:') && !hasCapture()) {
      batch.verified = true
      batch.resolution = 'not-applied'
      return 'not-applied'
    }
    throw cause
  } finally {guard.dispose()}
}

/** Complete workspace recovery: verify the original batch first, then synchronously discard only its captured ids. */
export async function verifyAndDiscardDataSpaceDefinitionCapture(dataSet: DataSet, batch: DataSpaceDefinitionCaptureBatch,
  options: DataSpaceDefinitionRecoveryOptions = {}): Promise<'already-confirmed' | 'confirmed' | 'not-applied' | 'accepted-current'> {
  const signatures = batch.targets.map(target => [target, definitionTargetDraftSignature(target.view, target.ids)] as const)
  const outcome = await verifyDataSpaceDefinitionCapture(dataSet, batch,
    (options.acceptCurrentOnInvalidReceipt ?? true) && batch.receiptInvalid === true)
  const discardLocalChanges = options.discardLocalChanges ?? true
  if (outcome !== 'accepted-current') {
    const hasTargetChanges = batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))
    if ((outcome === 'confirmed' || outcome === 'already-confirmed') && hasTargetChanges && !discardLocalChanges) {
      throw new Error('原定义提交已确认，但目标仍有本地新修改；请明确选择放弃本地新修改并核验')
    }
    for (const [target, signature] of signatures) {
      const currentSignature = definitionTargetDraftSignature(target.view, target.ids)
      if (outcome === 'not-applied' && currentSignature !== signature) {
        throw new Error('完整批次核验期间原目标草稿发生变化；保留修改，请重新核验')
      }
      if ((outcome === 'confirmed' || outcome === 'already-confirmed') && hasTargetChanges && currentSignature !== signature
        && target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id))) {
        throw new Error('完整批次核验后原目标出现新草稿；保留修改，请重新选择放弃本地新修改并核验')
      }
    }
    const byView = new Map<DataView, Set<string>>()
    for (const target of batch.targets) {
      const ids = byView.get(target.view) ?? new Set<string>()
      target.ids.forEach(id => ids.add(id)); byView.set(target.view, ids)
    }
    for (const [view, ids] of byView) view.discardPendingChanges([...ids])
    batch.discarded = true
  }
  return outcome
}

/** 正式模型读取返回的设计描述，供视图装配核对。 */
export type DesignFormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
/** 按场景、模型键及注册名定位需要读取的模型。 */
type DesignModelInput = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string;
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string;
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
}>
/** 保留原表、命名视图与模型身份，供设计选择恢复。 */
type DesignNativeSelection = Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string; modelId: string; modelName: string}> | Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string; fileResourceId: string}>
/** 指定是否允许缺少定义以及需要预览的模型。 */
type DesignReadOptions = Readonly<{
  /** 限定未找到定义文件时能否继续装配。 */
  allowMissingDefinition?: boolean
  /** 当前预览绑定的模型标识。 */
  previewModelId?: string
  /** 确认预览仍属于原字段和查询。 */
  fieldPreviewGuard?: () => void
  /** 尚未形成正式视图的新建草稿。 */
  newViewDraft?: Readonly<{id: string; signature: string}>
  /** 核对预览是否仍指向原目标的身份。 */
  previewIdentity?: DesignNativeSelection
  /** 装配元数据时用于定位各声明的名称。 */
  metadataNames?: readonly string[]
}>
/** 依据预期修订号和预览文本决定能否接纳设计结果。 */
type DesignAdopt = Readonly<{
  /** 采纳远端内容前需保持一致的本地修订。 */
  expectedRevision: number
  /** 已核对并准备采纳的远端正文。 */
  previewText: string | null
  /** 放弃本地修改涉及的视图范围。 */
  discardViews?: ReadonlyArray<{tableName: string; viewId: string}>
}>

/** 设计会话交给已有文件的命令入口。只暴露本次准备和校验要读写的状态，不把会话类引进这些文件。 */
export type DesignSessionCommandGate = {
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  readonly metadataDataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 标记设计实例是否已释放。 */
  readonly disposed: boolean
  /** 本次编辑关联的共享场景文件。 */
  readonly file: ScenarioViewFile | null
  /** 区分同一会话内不同轮次的操作。 */
  readonly generation: number
  /** 当前装配或修改的场景定义。 */
  readonly definition: DataSet | null
  /** 读取或解析场景定义时保留的异常。 */
  definitionError: Error | null
  /** 收集空间装配过程的异常与提示。 */
  diagnostics: readonly string[]
  /** 定位本次模型关系定义的键。 */
  relationDefinitionKey: string | null
  /** 识别关系读取轮次，阻止过期结果写回。 */
  relationDefinitionReadVersion: number
  /** 为本次设计提供正式模型与字段信息的元数据。 */
  readonly metadata: LowcodeDataSpaceMetadata
  /** 用于读取并维护命名视图声明的元数据视图。 */
  readonly viewMetadata: LowcodeDataSpaceViewMetadata
  /** 用于维护模型间显式关系的元数据视图。 */
  readonly relationMetadata: LowcodeDataSpaceRelationMetadata
  /** 用于维护视图间级联声明的元数据视图。 */
  readonly cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  /** 编辑输入参数前保存的原始内容。 */
  readonly inputParameterBaseline: unknown
  /** 向参数编辑提供当前查询和提交能力的宿主。 */
  inputParameterHost: InputParameterEditHost | null
  /** 按模型跟踪来源输入配置。 */
  readonly sourceInputs: Map<string, SourceInputHandle>
  /** 按目标模型跟踪尚未确认的编辑。 */
  readonly modelEdits: Map<string, ModelEditSession>
  /** 当前未结束的数组字段编辑。 */
  readonly arrayEdits: Map<string, ArrayEditHandle>
  /** 保留模型更名及其引用改写尝试。 */
  readonly modelRenames: Map<string, ModelRenameHandle>
  /** 保存当前字段的编辑会话及待提交内容。 */
  readonly fieldEdits: Map<string, FieldEditSession>
  /** 跟踪已启动的字段创建及其确认状态。 */
  readonly fieldCreates: Map<string, FieldCreateHandle>
  /** 跟踪待移除字段及其核验状态。 */
  readonly fieldRemovals: Map<string, FieldRemoveHandle>
  /** 当前模型所绑定的来源配置。 */
  readonly modelSources: Map<string, ModelSourceEditHandle>
  /** 移除来源前必须检查的下游引用。 */
  readonly sourceRemovalDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  /** 更改输出字段前需检查的使用位置。 */
  readonly fieldOutputDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  /** 跟踪各模型的字段装载，隔离迟到结果。 */
  readonly modelFieldReads: Map<string, {key: string; model?: DesignFormalModel; columns?: readonly DataColumn[]; task: Promise<readonly DataColumn[]>}>
  /** 预览范围失效时需要通知的订阅方。 */
  readonly previewInvalidationListeners: Set<() => void>
  /** 供设计器选择节点的蓝图树投影。 */
  readonly blueprintTreeProjection: (() => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>) | undefined
  /** 最近请求写入的运行方案修订号。 */
  readonly runtimePlanRequested: number
  /** 最近获写入确认的运行方案修订号。 */
  runtimePlanConfirmed: number
  /** 标记运行方案是否仍待处理。 */
  runtimePlanPending: boolean
  /** 生成或持久化运行方案时出现的异常。 */
  runtimePlanError: string | undefined
  /** 用于核对运行方案文件的修订号。 */
  runtimePlanFileRevision: number | undefined
  /** 记录本轮元数据保存的范围与处理进度。 */
  metadataSave: Readonly<{intent: symbol; batchId: string}> | undefined
  /** 本次设计操作使用的工作区与装配选项。 */
  readonly options: {
    workspace: ProjectWorkspace
    publishRuntimeDataSetPlan?(input: PublishRuntimeDataSetPlanInput): Promise<void>
  }
  /** 定位共享场景定义的文件资源。 */
  readonly definitionResource: ScenarioDefinitionResource
  /** 承接当前会话设计与预览能力的宿主。 */
  readonly design: {
    openPreview(input: object, options?: {
      assertCurrent?: () => void
      configOverride?: ScenarioViewConfig
      subscribe?: (listener: () => void) => () => void
      blueprintTreeProjection?: (() => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>) | undefined
    }): Promise<LowcodeDataSpaceQueryPreview>
    openModelPreview(input: object, assertCurrent?: () => void, subscribe?: (listener: () => void) => () => void): Promise<LowcodeDataSpaceQueryPreview>
  }
  /** 当前选定视图的字段与配置状态。 */
  readonly viewState: Pick<PageDataSpaceViewState, 'saveStatus'> | null
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive(): void
  /** 核对输入参数仍属于当前模型。 */
  assertInputParameterContext(): void
  /** 继续设计操作前检查尚未处理的元数据变更。 */
  assertMetadataClean(): void
  /** 检查是否存在未处理的投影修改。 */
  assertProjectionClean(): void
  /** 核验目标模型字段草稿的处理条件。 */
  assertModelFieldDrafts(modelId: string, viewId: string): void
  /** 核对预览所依赖的元数据身份。 */
  assertPreviewMetadataIdentity(input: DesignNativeSelection): void
  /** 按正式标识定位当前模型记录。 */
  readModel(input: DesignModelInput): Promise<DesignFormalModel>
  /** 读取指定模型的列声明。 */
  readModelColumns(tableName: string): Promise<readonly DataColumn[]>
  /** 取得当前模型关联的函数定义。 */
  readFunctionDefinition(): DataSet | ScenarioViewConfig | null
  /** 先读取远端配置供比较，保留本地编辑。 */
  previewRemoteViews(): Promise<string | null>
  /** 检查是否存在需要核验的原元数据提交。 */
  hasMetadataSaveToVerify(intent: symbol): boolean
  /** 检查运行方案依赖的元数据是否仍待处理。 */
  hasPendingRuntimePlanMetadata(): boolean
  /** 检查来源输入是否仍有未确认变更。 */
  hasPendingSourceInputs(): boolean
  /** 检查字段编辑是否尚未结束。 */
  hasPendingFieldEdits(): boolean
  /** 检查模型是否仍有待处理的修改。 */
  hasPendingModelEdits(): boolean
  /** 检查是否仍有模型删除等待处理。 */
  hasPendingModelRemovals(): boolean
  /** 检查是否仍有模型创建等待确认。 */
  hasPendingModelCreate(): boolean
  /** 检查是否仍有模型来源编辑尚未确认。 */
  hasPendingModelSourceEdits(): boolean
  /** 按元数据确认进度推进运行方案处理。 */
  advanceRuntimeDataSetPlan(): Promise<void>
  /** 保存按当前定义生成的运行时数据集方案。 */
  persistRuntimeDataSetPlan(revision: number): Promise<boolean>
  /** 保留本次关系声明供后续比对。 */
  relationDefinitionSnapshot(): string
  /** 按字段标识取得当前编辑会话。 */
  getFieldEdit(fieldId: string, viewId?: 'default' | 'modelFields'): FieldEditSession
  /** 定位目标模型尚未结束的编辑。 */
  getModelEdit(modelId: string): ModelEditSession
  /** 读取目标模型声明的数据源参数。 */
  getModelSourceInputs(modelId: string): SourceInputHandle[]
  /** 检查模型与视图引用是否匹配。 */
  validateModelViewConfiguration(model: DesignFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean): Promise<() => void>
  /** 检查数据来源配置是否足以装配。 */
  validateSourceConfiguration(): Promise<() => void>
  /** 按当前选择刷新设计数据。 */
  refresh(options?: SessionLoadOptions): Promise<void>
  /** 核对修订后采纳读取的视图配置。 */
  adoptViews(input: DesignAdopt): Promise<unknown>
  /** 采用场景定义中声明的命名视图。 */
  adoptDefinitionViews(input: DesignAdopt, refreshGraph: boolean): Promise<unknown>
  /** 保留本次模型字段预览的目标和输入。 */
  captureModelFieldPreview(modelId: string): {assertCurrent(): void; apply(view: DataView): void} | undefined
  /** 新建视图预览前捕获当前草稿。 */
  captureNewViewPreviewDraft(input: DesignNativeSelection): {id: string; signature: string; config: ScenarioViewConfig} | undefined
  /** 在读取结果生效前核对定义版本。 */
  definitionReadGuard(options?: DesignReadOptions): () => void
  /** 订阅预览失效通知。 */
  subscribePreviewGuard(assertCurrent: () => void, listener: () => void): () => void
  /** 准备预览所需的默认字段目录。 */
  ensureDefaultFieldCatalogForPreview(): Promise<void>
}


export async function commitDesignMetadataSave(gate: DesignSessionCommandGate, intent: symbol, views: readonly DataView[]) {
    gate.assertOwner()
    const dataSet = gate.metadataDataSet
    if (views.length === 0 || views.some(view => view.destroyed || dataSet.getView(view.tableName, view.viewId) !== view)) {
      throw new Error('保存目标不属于当前元数据设计实例')
    }
    if (views.some(view => view.hasUnconfirmedSave)) throw new Error('请先核验原元数据提交')
    const previous = dataSet.saveJournal.batchId
    const result = dataSet.saveChanges({views: views.map(({tableName, viewId}) => ({tableName, viewId}))})
    const {batchId} = dataSet.saveJournal
    try {
      return await result
    } catch (cause) {
      const journal = dataSet.saveJournal
      if (batchId && batchId !== previous && journal.batchId === batchId && journal.views.some(view => view.state === 'unknown')) {
        gate.metadataSave = {intent, batchId}
      }
      throw cause
    }
}

export function designMetadataSaveIsPending(gate: DesignSessionCommandGate, intent: symbol) {
    const original = gate.metadataSave
    const journal = gate.metadataDataSet.saveJournal
    return original?.intent === intent && original.batchId === journal.batchId && journal.currentRecoverableAction === 'verify-original-receipt'
}

export async function verifyDesignMetadataSave(gate: DesignSessionCommandGate, intent: symbol, views: readonly DataView[]) {
    gate.assertOwner()
    const dataSet = gate.metadataDataSet
    const original = gate.metadataSave
    if (!original || !gate.hasMetadataSaveToVerify(intent)) throw new Error('没有本操作待核验的元数据提交')
    const {batchId} = original
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: views, readbackViews: []})
    gate.assertOwner()
    if (result.settlement === 'not-applied' || result.settlement === 'partial') {
      dataSet.releaseSettledSaveJournal(batchId)
      gate.metadataSave = undefined
      throw new Error(result.settlement === 'partial' ? '原元数据提交部分已确认，未生效的草稿已保留'
        : '原元数据提交明确未生效，已保留草稿，请显式重试')
    }
    if (result.settlement !== 'confirmed') {
      throw result.verificationError ?? result.journal.originalError ?? new Error('原元数据提交仍未确认')
    }
    gate.metadataSave = undefined
}

/** 父视图回读可能已触发子级联查询。等原请求结束后再按本批参数读取。 */
async function waitForDefinitionViewLoad(view: DataView): Promise<void> {
  if (view.requestState !== RequestState.Loading && view.requestState !== RequestState.Preparing) return
  await new Promise<void>((resolve, reject) => {
    const finish = () => {
      if (view.destroyed) {
        view.events.off('requestStateChanged', finish)
        reject(new Error('读取当前正式结果失败；定义核验状态仍保留'))
        return
      }
      if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing) return
      view.events.off('requestStateChanged', finish)
      resolve()
    }
    view.events.on('requestStateChanged', finish)
    finish()
  })
}

/** 父查询刷新会使子视图的旧证明失效。仅排序本批回读，不改变保存顺序或扩大读取范围。 */
function definitionReadOrder(dataSet: DataSet, targets: Iterable<DataView>): DataView[] {
  const pending = new Set(targets)
  const ordered: DataView[] = []
  while (pending.size) {
    const next = [...pending].find(view => dataSet.getParentCascades(view.tableName, view.viewId).every(link => {
      const parent = dataSet.getView(link.parentTable, link.parentViewId)
      return !parent || !pending.has(parent)
    }))
    if (!next) throw new Error('定义视图查询级联成环，不能采用当前结果')
    ordered.push(next)
    pending.delete(next)
  }
  return ordered
}

/** 核对原定义声明的字段及其原生值。缺失与显式 undefined 分开，允许回读附带服务生成的其他字段。 */
export function matchesDefinitionValues(row: Readonly<Record<string, unknown>>, values: Readonly<Record<string, unknown>>): boolean {
  return Object.entries(values).every(([key, value]) => Object.hasOwn(row, key) && sameQueryReplacementValue(row[key], value))
}
