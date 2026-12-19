/**
 * @module lowcode/data-space/view-design/session/design-session-command-gate-access
 * 职责：从当前会话取得命令需要的状态与引用。
 * 边界：读取实时状态，不复制编辑会话。
 * AI用途：判断命令是否可继续时取当前文件与编辑句柄。
 */
import type { InputParameterEditHost } from '../../input-parameters/input-parameter-session'
import type { SourceInputHandle } from '../../model-source/source/source-input-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { ArrayEditHandle } from '../../model-source/array/array-session'
import type { ModelRenameHandle } from '../../model-source/rename/model-rename-session'
import type { FieldEditSession } from '../../model-source/field/field-edit-session'
import type { FieldCreateHandle } from '../../model-source/field/field-create-session'
import type { FieldRemoveHandle } from '../../model-source/removal/field-remove-session'
import type { ModelSourceEditHandle } from '../../model-source/source/model-source-edit-session'
import type { LowcodeDataSpaceModelDependencies } from '../../model-source/model/model-dependencies'
import type { DesignSessionFormalModel, SessionLoadOptions } from '../view-design-types'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceMetadata } from '../../metadata'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from '../relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from '../cascade-metadata'
import type { DataColumn, DataSet } from '@spark-appworks/spark-data'
/** 命令执行时读取的会话存活状态、定义文件和当前编辑数据。 */
export type DesignSessionCommandGateState = {
  /** 标记设计实例是否已释放。 */
  get disposed(): boolean
  /** 本次编辑关联的共享场景文件。 */
  get file(): ScenarioViewFile | null
  /** 区分同一会话内不同轮次的操作。 */
  get generation(): number
  /** 当前装配或修改的场景定义。 */
  get definition(): DataSet | null
  /** 读取或解析场景定义时保留的异常。 */
  get definitionError(): Error | null
  set definitionError(value: Error | null)
  /** 收集空间装配过程的异常与提示。 */
  get diagnostics(): readonly string[]
  set diagnostics(value: readonly string[])
  /** 定位本次模型关系定义的键。 */
  get relationDefinitionKey(): string | null
  set relationDefinitionKey(value: string | null)
  /** 识别关系读取轮次，阻止过期结果写回。 */
  get relationDefinitionReadVersion(): number
  set relationDefinitionReadVersion(value: number)
  /** 向参数编辑提供当前查询和提交能力的宿主。 */
  get inputParameterHost(): InputParameterEditHost | null
  set inputParameterHost(value: InputParameterEditHost | null)
  /** 最近获写入确认的运行方案修订号。 */
  get runtimePlanConfirmed(): number
  set runtimePlanConfirmed(value: number)
  /** 标记运行方案是否仍待处理。 */
  get runtimePlanPending(): boolean
  set runtimePlanPending(value: boolean)
  /** 生成或持久化运行方案时出现的异常。 */
  get runtimePlanError(): string | undefined
  set runtimePlanError(value: string | undefined)
  /** 用于核对运行方案文件的修订号。 */
  get runtimePlanFileRevision(): number | undefined
  set runtimePlanFileRevision(value: number | undefined)
  /** 记录本轮元数据保存的范围与处理进度。 */
  get metadataSave(): Readonly<{intent: symbol; batchId: string}> | undefined
  set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined)
}

/** 供命令复用的元数据、视图元数据与会话服务引用。 */
export type DesignSessionCommandGateRefs = Readonly<{
  /** 为本次设计提供正式模型与字段信息的元数据。 */
  metadata: LowcodeDataSpaceMetadata
  /** 用于读取并维护命名视图声明的元数据视图。 */
  viewMetadata: LowcodeDataSpaceViewMetadata
  /** 用于维护模型间显式关系的元数据视图。 */
  relationMetadata: LowcodeDataSpaceRelationMetadata
  /** 用于维护视图间级联声明的元数据视图。 */
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  /** 编辑输入参数前保存的原始内容。 */
  inputParameterBaseline: unknown
  /** 按模型跟踪来源输入配置。 */
  sourceInputs: Map<string, SourceInputHandle>
  /** 按目标模型跟踪尚未确认的编辑。 */
  modelEdits: Map<string, ModelEditSession>
  /** 当前未结束的数组字段编辑。 */
  arrayEdits: Map<string, ArrayEditHandle>
  /** 保留模型更名及其引用改写尝试。 */
  modelRenames: Map<string, ModelRenameHandle>
  /** 保存当前字段的编辑会话及待提交内容。 */
  fieldEdits: Map<string, FieldEditSession>
  /** 跟踪已启动的字段创建及其确认状态。 */
  fieldCreates: Map<string, FieldCreateHandle>
  /** 跟踪待移除字段及其核验状态。 */
  fieldRemovals: Map<string, FieldRemoveHandle>
  /** 当前模型所绑定的来源配置。 */
  modelSources: Map<string, ModelSourceEditHandle>
  /** 移除来源前必须检查的下游引用。 */
  sourceRemovalDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  /** 更改输出字段前需检查的使用位置。 */
  fieldOutputDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  /** 跟踪各模型的字段装载，隔离迟到结果。 */
  modelFieldReads: Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly DataColumn[]; task: Promise<readonly DataColumn[]>}>
  /** 预览范围失效时需要通知的订阅方。 */
  previewInvalidationListeners: Set<() => void>
  /** 供设计器选择节点的蓝图树投影。 */
  blueprintTreeProjection: SessionLoadOptions['blueprintTreeProjection']
  /** 最近请求写入的运行方案修订号。 */
  runtimePlanRequested: number
}>

export function createDesignSessionCommandGateAccess(state: DesignSessionCommandGateState, refs: DesignSessionCommandGateRefs) {
  return {
    /** 标记设计实例是否已释放。 */
    get disposed() { return state.disposed },
    /** 本次编辑关联的共享场景文件。 */
    get file() { return state.file },
    /** 区分同一会话内不同轮次的操作。 */
    get generation() { return state.generation },
    /** 当前装配或修改的场景定义。 */
    get definition() { return state.definition },
    get definitionError() { return state.definitionError },
    set definitionError(value: Error | null) { state.definitionError = value },
    get diagnostics() { return state.diagnostics },
    set diagnostics(value: readonly string[]) { state.diagnostics = value },
    get relationDefinitionKey() { return state.relationDefinitionKey },
    set relationDefinitionKey(value: string | null) { state.relationDefinitionKey = value },
    get relationDefinitionReadVersion() { return state.relationDefinitionReadVersion },
    set relationDefinitionReadVersion(value: number) { state.relationDefinitionReadVersion = value },
    /** 为本次设计提供正式模型与字段信息的元数据。 */
    get metadata() { return refs.metadata },
    /** 用于读取并维护命名视图声明的元数据视图。 */
    get viewMetadata() { return refs.viewMetadata },
    /** 用于维护模型间显式关系的元数据视图。 */
    get relationMetadata() { return refs.relationMetadata },
    /** 用于维护视图间级联声明的元数据视图。 */
    get cascadeMetadata() { return refs.cascadeMetadata },
    /** 编辑输入参数前保存的原始内容。 */
    get inputParameterBaseline() { return refs.inputParameterBaseline },
    get inputParameterHost() { return state.inputParameterHost },
    set inputParameterHost(value: InputParameterEditHost | null) { state.inputParameterHost = value },
    /** 按模型跟踪来源输入配置。 */
    get sourceInputs() { return refs.sourceInputs },
    /** 按目标模型跟踪尚未确认的编辑。 */
    get modelEdits() { return refs.modelEdits },
    /** 当前未结束的数组字段编辑。 */
    get arrayEdits() { return refs.arrayEdits },
    /** 保留模型更名及其引用改写尝试。 */
    get modelRenames() { return refs.modelRenames },
    /** 保存当前字段的编辑会话及待提交内容。 */
    get fieldEdits() { return refs.fieldEdits },
    /** 跟踪已启动的字段创建及其确认状态。 */
    get fieldCreates() { return refs.fieldCreates },
    /** 跟踪待移除字段及其核验状态。 */
    get fieldRemovals() { return refs.fieldRemovals },
    /** 当前模型所绑定的来源配置。 */
    get modelSources() { return refs.modelSources },
    /** 移除来源前必须检查的下游引用。 */
    get sourceRemovalDependencies() { return refs.sourceRemovalDependencies },
    /** 更改输出字段前需检查的使用位置。 */
    get fieldOutputDependencies() { return refs.fieldOutputDependencies },
    /** 跟踪各模型的字段装载，隔离迟到结果。 */
    get modelFieldReads() { return refs.modelFieldReads },
    /** 预览范围失效时需要通知的订阅方。 */
    get previewInvalidationListeners() { return refs.previewInvalidationListeners },
    /** 供设计器选择节点的蓝图树投影。 */
    get blueprintTreeProjection() { return refs.blueprintTreeProjection },
    /** 最近请求写入的运行方案修订号。 */
    get runtimePlanRequested() { return refs.runtimePlanRequested },
    get runtimePlanConfirmed() { return state.runtimePlanConfirmed },
    set runtimePlanConfirmed(value: number) { state.runtimePlanConfirmed = value },
    get runtimePlanPending() { return state.runtimePlanPending },
    set runtimePlanPending(value: boolean) { state.runtimePlanPending = value },
    get runtimePlanError() { return state.runtimePlanError },
    set runtimePlanError(value: string | undefined) { state.runtimePlanError = value },
    get runtimePlanFileRevision() { return state.runtimePlanFileRevision },
    set runtimePlanFileRevision(value: number | undefined) { state.runtimePlanFileRevision = value },
    get metadataSave() { return state.metadataSave },
    set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined) { state.metadataSave = value },
  }
}

/**
 * 在命令执行时读取当前状态和编辑引用的访问入口。
 * @property definitionError 读取或解析场景定义时保留的异常。
 * @property diagnostics 收集空间装配过程的异常与提示。
 * @property inputParameterHost 向参数编辑提供当前查询和提交能力的宿主。
 * @property metadataSave 记录本轮元数据保存的范围与处理进度。
 * @property relationDefinitionKey 定位本次模型关系定义的键。
 * @property relationDefinitionReadVersion 识别关系读取轮次，阻止过期结果写回。
 * @property runtimePlanConfirmed 最近获写入确认的运行方案修订号。
 * @property runtimePlanError 生成或持久化运行方案时出现的异常。
 * @property runtimePlanFileRevision 用于核对运行方案文件的修订号。
 * @property runtimePlanPending 标记运行方案是否仍待处理。
 */
export type DesignSessionCommandGateAccess = ReturnType<typeof createDesignSessionCommandGateAccess>