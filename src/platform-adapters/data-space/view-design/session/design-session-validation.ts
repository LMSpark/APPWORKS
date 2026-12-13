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
  assertOwner(): void
  assertLive(): void
  assertMetadataClean(): void
  commandGate(): DesignSessionCommandGate
}>

/**
 * 会话各编辑流程共用的提交前校验入口：先按各自既有顺序核对所有权/存活/元数据洁净，再取当次命令门转调 model-source 校验。
 * async 条目保持异步，核对失败仍表现为 rejected promise，而非同步抛出。
 */
export function createDesignSessionValidation(host: DesignSessionValidationHost) {
  return {
    validateFieldOutputs: async (changes: ReadonlyArray<{original: SparkData.DataRow; patch: Readonly<Record<string, unknown>>; creating?: boolean}>,
      modelPatch: Readonly<Record<string, unknown>> | undefined, viewId: 'default' | 'modelFields'): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldOutputs(host.commandGate(), {changes, modelPatch, viewId})
    },
    validateFieldCreation: async (modelId: string, values: SparkData.DataRow): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldCreation(host.commandGate(), modelId, values)
    },
    validateFieldRemoval: async (row: SparkData.DataRow, views: readonly SparkData.DataView[], ownerKey: string): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignFieldRemoval(host.commandGate(), {row, views, ownerKey})
    },
    validateArrayDefinition: async (change: ArrayDefinitionChange, views: readonly SparkData.DataView[]): Promise<() => void> => {
      host.assertLive(); host.assertMetadataClean()
      return validateDesignArrayDefinition(host.commandGate(), change, views)
    },
    /** 字段集合或主键改变只核模型关联配置。 */
    validateModelViewConfiguration: async (model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews = false): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignModelViewConfiguration(host.commandGate(), {model, ...(configuration === undefined ? {} : {configuration}), validateViews})
    },
    prepareModelConfigurationChange: async (input: PrepareModelConfigurationChangeInput) => prepareDesignModelConfigurationChange(host.commandGate(), input),
    validateModelRemoval: async (modelId: string, views: readonly SparkData.DataView[]) => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignModelRemoval(host.commandGate(), modelId, views)
    },
    /** 来源命令共享文件身份核对；模型列冲突由完整候选合同检查，不另按输出名校验。 */
    validateSourceConfiguration: async (): Promise<() => void> => {
      host.assertOwner(); host.assertMetadataClean()
      return validateDesignSourceConfiguration(host.commandGate())
    },
    validateSourceTransition: async (modelId: string, model: Pick<DesignSessionFormalModel, 'sourceType' | 'sourceName'>): Promise<() => void> =>
      validateDesignSourceTransition(host.commandGate(), modelId, model),
    validateSourceRemovals: async (modelId: string, ids: readonly string[], contract?: SourceContractChange): Promise<() => void> =>
      validateDesignSourceRemovals(host.commandGate(), {modelId, ids, ...(contract === undefined ? {} : {contract})}),
    assertFieldViewEditable: (fieldId: string, viewId: string): void => {
      host.assertLive()
      assertDesignFieldViewEditable(host.commandGate(), fieldId, viewId)
    },
    assertModelFieldDrafts: (modelId: string, viewId: string): void => assertDesignModelFieldDrafts(host.commandGate(), modelId, viewId),
    refreshFieldDirectory: async (viewId: string): Promise<void> => refreshDesignFieldDirectory(host.commandGate(), viewId),
  }
}
/** 绑定到当前会话的设计校验函数集合。 */
export type DesignSessionValidation = ReturnType<typeof createDesignSessionValidation>
