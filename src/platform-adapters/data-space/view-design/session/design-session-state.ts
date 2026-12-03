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
  file: ScenarioViewFile | null = null
  definition: SparkData.DataSet | null = null
  definitionError: Error | null = null
  relationDefinitionKey: string | null = null
  relationDefinitionReadVersion = 0
  definitionLoad: Promise<void> | null = null
  diagnostics: readonly string[] = Object.freeze([])
  projectionConfig: string | null = null
  unsubscribe: (() => void) | null = null
  generation = 0
  viewFields: DesignSessionViewFieldsState | null = null
  viewFieldLoad: {key: string; task: Promise<void>} | null = null
  disposed = false
  inputParameterHost: InputParameterEditHost | null = null
  modelCreate: ModelCreateHandle | null = null
  removeSaveCompletion: (() => void) | null = null
  runtimePlanRequested = 0
  runtimePlanConfirmed = 0
  /** 元数据代次由会话关联，提交捕获及回执由原 Plan 文件视图承接。 */
  runtimePlanFileRevision: number | undefined
  runtimePlanPending = false
  runtimePlanError: string | undefined
  metadataSave: Readonly<{intent: symbol; batchId: string}> | undefined
  readonly modelFieldReads = new Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly SparkData.DataColumn[]; task: Promise<readonly SparkData.DataColumn[]>}>()
  readonly previewInvalidationListeners = new Set<() => void>()
  readonly sourceInputs = new Map<string, SourceInputHandle>()
  readonly modelEdits = new Map<string, ModelEditSession>()
  readonly arrayEdits = new Map<string, ArrayEditHandle>()
  readonly modelRenames = new Map<string, ModelRenameHandle>()
  readonly modelRemovals = new Map<string, ModelRemoveHandle>()
  readonly fieldEdits = new Map<string, FieldEditSession>()
  readonly fieldCreates = new Map<string, FieldCreateHandle>()
  readonly fieldRemovals = new Map<string, FieldRemoveHandle>()
  readonly modelSources = new Map<string, ModelSourceEditHandle>()
  readonly sourceRemovalDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
  readonly fieldOutputDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
}
