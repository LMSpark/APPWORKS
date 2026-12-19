/**
 * @module lowcode/data-space/view-design/session/design-session-validation
 * 职责：组合设计会话的定义与操作前提校验。
 * 边界：校验通过不代表已提交或已发布。
 * AI用途：按操作检查元数据读取范围及草稿冲突。
 */
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import type { DesignSessionCommandGate } from '../../model-source/data-space-definition-save'
import { assertDesignFieldViewEditable, assertDesignModelFieldDrafts, refreshDesignFieldDirectory, validateDesignFieldOutputs } from '../../model-source/field/field-edit-session'
import { validateDesignFieldCreation } from '../../model-source/field/field-create-session'
import { validateDesignFieldRemoval } from '../../model-source/removal/field-remove-session'
import { validateDesignArrayDefinition, type ArrayDefinitionChange } from '../../model-source/array/array-session'
import { validateDesignModelViewConfiguration } from '../../model-source/model/model-edit-session'
import { prepareDesignModelConfigurationChange } from '../../model-source/rename/model-rename-session'
import { validateDesignModelRemoval } from '../../model-source/removal/model-remove-session'
import { validateDesignSourceConfiguration, validateDesignSourceRemovals, validateDesignSourceTransition, type SourceContractChange } from '../../model-source/source/model-source-edit-session'
import type { DesignSessionFormalModel, PrepareModelConfigurationChangeInput } from '../view-design-types'

/** 由原会话提供存活、元数据及命令前提检查。 */
export type DesignSessionValidationHost = Readonly<{
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive(): void
  /** 继续设计操作前检查尚未处理的元数据变更。 */
  assertMetadataClean(): void
  /** 在执行设计命令前核对会话与编辑条件。 */
  commandGate(): DesignSessionCommandGate
}>

/**
 * 会话各编辑流程共用的提交前校验入口：先按各自既有顺序核对所有权/存活/元数据洁净，再取当次命令门转调 model-source 校验。
 * async 条目保持异步，核对失败仍表现为 rejected promise，而非同步抛出。
 */
export function createDesignSessionValidation(host: DesignSessionValidationHost) {
  return {
    /** 检查字段输出是否满足引用要求。 */
    validateFieldOutputs: async (changes: ReadonlyArray<{original: SparkData.DataRow; patch: Readonly<Record<string, unknown>>; creating?: boolean}>,
      modelPatch: Readonly<Record<string, unknown>> | undefined, viewId: 'default' | 'modelFields'): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldOutputs(host.commandGate(), {changes, modelPatch, viewId})
    },
    /** 核对新增字段名称、归属与约束。 */
    validateFieldCreation: async (modelId: string, values: SparkData.DataRow): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldCreation(host.commandGate(), modelId, values)
    },
    /** 检查字段删除对下游引用的影响。 */
    validateFieldRemoval: async (row: SparkData.DataRow, views: readonly SparkData.DataView[], ownerKey: string): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldRemoval(host.commandGate(), {row, views, ownerKey})
    },
    /** 检查数组子字段与结构定义。 */
    validateArrayDefinition: async (change: ArrayDefinitionChange, views: readonly SparkData.DataView[]): Promise<() => void> => {
      host.assertLive(); host.assertMetadataClean()
      return validateDesignArrayDefinition(host.commandGate(), change, views)
    },
    /** 字段集合或主键改变只核模型关联配置。 */
    validateModelViewConfiguration: async (model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews = false): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignModelViewConfiguration(host.commandGate(), {model, ...(configuration === undefined ? {} : {configuration}), validateViews})
    },
    /** 在模型配置切换前处理待提交编辑。 */
    prepareModelConfigurationChange: async (input: PrepareModelConfigurationChangeInput) => prepareDesignModelConfigurationChange(host.commandGate(), input),
    /** 核对删除模型前必须处理的依赖。 */
    validateModelRemoval: async (modelId: string, views: readonly SparkData.DataView[]) => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignModelRemoval(host.commandGate(), modelId, views)
    },
    /** 来源命令共享文件身份核对；模型列冲突由完整候选合同检查，不另按输出名校验。 */
    validateSourceConfiguration: async (): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignSourceConfiguration(host.commandGate())
    },
    /** 核对切换来源时字段映射是否可沿用。 */
    validateSourceTransition: async (modelId: string, model: Pick<DesignSessionFormalModel, 'sourceType' | 'sourceName'>): Promise<() => void> =>
      validateDesignSourceTransition(host.commandGate(), modelId, model),
    /** 检查来源移除是否影响现有引用。 */
    validateSourceRemovals: async (modelId: string, ids: readonly string[], contract?: SourceContractChange): Promise<() => void> =>
      validateDesignSourceRemovals(host.commandGate(), {modelId, ids, ...(contract === undefined ? {} : {contract})}),
    /** 检查目标字段视图是否处于可编辑状态。 */
    assertFieldViewEditable: (fieldId: string, viewId: string): void => {
      host.assertLive()
      assertDesignFieldViewEditable(host.commandGate(), fieldId, viewId)
    },
    /** 核验目标模型字段草稿的处理条件。 */
    assertModelFieldDrafts: (modelId: string, viewId: string): void => assertDesignModelFieldDrafts(host.commandGate(), modelId, viewId),
    /** 按最新模型声明刷新字段目录。 */
    refreshFieldDirectory: async (viewId: string): Promise<void> => refreshDesignFieldDirectory(host.commandGate(), viewId),
  }
}
/** 绑定到当前会话的设计校验函数集合。 */
export type DesignSessionValidation = ReturnType<typeof createDesignSessionValidation>
