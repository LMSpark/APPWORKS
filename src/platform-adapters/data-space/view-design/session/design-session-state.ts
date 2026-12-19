/**
 * @module app:lowcode/data-space/view-design/session/design-session-state
 * 职责：持有 LowcodeDataSpaceDesignSession 的可变会话状态，供会话及 session/ 下的协作函数按同一对象读写。
 * 边界：只有字段，没有行为；不判断所有权、不做断言、不属于任何包入口，也不是第二份数据真源。
 * AI用途：新增会话状态时在此声明；读写时序由调用方决定，传入本对象而非快照即可观察最新值。
 */
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { InputParameterEditHost } from '../../input-parameters/input-parameter-session'
import type { SourceInputHandle } from '../../model-source/source/source-input-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { ArrayEditHandle } from '../../model-source/array/array-session'
import type { ModelRenameHandle } from '../../model-source/rename/model-rename-session'
import type { ModelRemoveHandle } from '../../model-source/removal/model-remove-session'
import type { FieldEditSession } from '../../model-source/field/field-edit-session'
import type { FieldCreateHandle } from '../../model-source/field/field-create-session'
import type { FieldRemoveHandle } from '../../model-source/removal/field-remove-session'
import type { ModelCreateHandle } from '../../model-source/model/model-create-session'
import type { ModelSourceEditHandle } from '../../model-source/source/model-source-edit-session'
import type { LowcodeDataSpaceModelDependencies } from '../../model-source/model/model-dependencies'
import type { DesignSessionFormalModel } from '../view-design-types'
import type { DesignSessionViewFieldsState } from './design-session-view-field-cache'

/** 一次设计会话的全部可变状态；每个会话独占一个实例，释放后不复用。 */
export class DesignSessionState {
  /** 本次编辑关联的共享场景文件。 */
  file: ScenarioViewFile | null = null
  /** 当前装配或修改的场景定义。 */
  definition: SparkData.DataSet | null = null
  /** 读取或解析场景定义时保留的异常。 */
  definitionError: Error | null = null
  /** 定位本次模型关系定义的键。 */
  relationDefinitionKey: string | null = null
  /** 识别关系读取轮次，阻止过期结果写回。 */
  relationDefinitionReadVersion = 0
  /** 跟踪场景定义的装载过程。 */
  definitionLoad: Promise<void> | null = null
  /** 收集空间装配过程的异常与提示。 */
  diagnostics: readonly string[] = Object.freeze([])
  /** 保存本次投影采用的配置内容。 */
  projectionConfig: string | null = null
  /** 解除当前设计监听。 */
  unsubscribe: (() => void) | null = null
  /** 区分同一会话内不同轮次的操作。 */
  generation = 0
  /** 当前视图的投影字段及编辑状态。 */
  viewFields: DesignSessionViewFieldsState | null = null
  /** 跟踪视图字段的装载进度。 */
  viewFieldLoad: {key: string; task: Promise<void>} | null = null
  /** 标记设计实例是否已释放。 */
  disposed = false
  /** 向参数编辑提供当前查询和提交能力的宿主。 */
  inputParameterHost: InputParameterEditHost | null = null
  /** 跟踪尚未结束的模型创建。 */
  modelCreate: ModelCreateHandle | null = null
  /** 移除保存完成时注册的处理函数。 */
  removeSaveCompletion: (() => void) | null = null
  /** 最近请求写入的运行方案修订号。 */
  runtimePlanRequested = 0
  /** 最近获写入确认的运行方案修订号。 */
  runtimePlanConfirmed = 0
  /** 元数据代次由会话关联，提交捕获及回执由原 Plan 文件视图承接。 */
  runtimePlanFileRevision: number | undefined
  /** 标记运行方案是否仍待处理。 */
  runtimePlanPending = false
  /** 生成或持久化运行方案时出现的异常。 */
  runtimePlanError: string | undefined
  /** 记录本轮元数据保存的范围与处理进度。 */
  metadataSave: Readonly<{intent: symbol; batchId: string}> | undefined
  /** 跟踪各模型的字段装载，隔离迟到结果。 */
  readonly modelFieldReads = new Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly SparkData.DataColumn[]; task: Promise<readonly SparkData.DataColumn[]>}>()
  /** 预览范围失效时需要通知的订阅方。 */
  readonly previewInvalidationListeners = new Set<() => void>()
  /** 按模型跟踪来源输入配置。 */
  readonly sourceInputs = new Map<string, SourceInputHandle>()
  /** 按目标模型跟踪尚未确认的编辑。 */
  readonly modelEdits = new Map<string, ModelEditSession>()
  /** 当前未结束的数组字段编辑。 */
  readonly arrayEdits = new Map<string, ArrayEditHandle>()
  /** 保留模型更名及其引用改写尝试。 */
  readonly modelRenames = new Map<string, ModelRenameHandle>()
  /** 按模型跟踪删除与恢复进度。 */
  readonly modelRemovals = new Map<string, ModelRemoveHandle>()
  /** 保存当前字段的编辑会话及待提交内容。 */
  readonly fieldEdits = new Map<string, FieldEditSession>()
  /** 跟踪已启动的字段创建及其确认状态。 */
  readonly fieldCreates = new Map<string, FieldCreateHandle>()
  /** 跟踪待移除字段及其核验状态。 */
  readonly fieldRemovals = new Map<string, FieldRemoveHandle>()
  /** 当前模型所绑定的来源配置。 */
  readonly modelSources = new Map<string, ModelSourceEditHandle>()
  /** 移除来源前必须检查的下游引用。 */
  readonly sourceRemovalDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
  /** 更改输出字段前需检查的使用位置。 */
  readonly fieldOutputDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
}
