/**
 * @module lowcode/data-space/view-design/session/design-session-definition-assembly
 * 职责：在设计会话中装配目标场景定义。
 * 边界：文件执行器与投影绑定由宿主提供。
 * AI用途：按本次所需模型范围装配，复用原元数据查询上下文。
 */
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile, ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceAssembly } from '../../assembler'
import type { LowcodeDataSpaceRelationMetadata } from '../relation-metadata'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { ViewDesignOptions } from '../view-design-types'
import { projectionConfig } from '../view-design-helpers'
import type { DesignSessionState } from './design-session-state'

/** 用当前元数据和宿主执行能力装配定义并核对有效性。 */
export type DesignSessionDefinitionAssemblyHost = Readonly<{
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 继续设计操作前检查尚未处理的元数据变更。 */
  assertMetadataClean(): void
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 本次设计操作使用的工作区与装配选项。 */
  options: ViewDesignOptions
  /** 定位共享场景定义的文件资源。 */
  definitionResource: ScenarioDefinitionResource
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 用于维护模型间显式关系的元数据视图。 */
  relationMetadata: LowcodeDataSpaceRelationMetadata
  /** 用于读取并维护命名视图声明的元数据视图。 */
  viewMetadata: LowcodeDataSpaceViewMetadata
}>

export async function designSessionAssembleDefinition(host: DesignSessionDefinitionAssemblyHost, file: ScenarioViewFile): Promise<void> {
  const ownGeneration = host.state.generation
  const revision = file.revision
  const text = file.getText()
  const assertAssemblyCurrent = (): void => {
    host.assertOwner()
    if (ownGeneration !== host.state.generation || file.revision !== revision || file.getText() !== text) {
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 装配期间视图配置已改变')
    }
  }
  let candidate: LowcodeDataSpaceAssembly
  try {
    candidate = await host.options.assemble({scenarioId: host.targetId, config: file.value})
  } catch (error) {
    assertAssemblyCurrent()
    const definitionError = error instanceof Error ? error : new Error(String(error))
    host.state.definitionError = definitionError
    throw definitionError
  }
  try {
    assertAssemblyCurrent()
    host.assertMetadataClean()
    await designSessionAcceptDefinition(host, candidate, assertAssemblyCurrent)
  } catch (error) {
    candidate.dataSet.destroy()
    throw error
  }
}

async function designSessionAcceptDefinition(host: DesignSessionDefinitionAssemblyHost, candidate: LowcodeDataSpaceAssembly, assertCurrent: () => void): Promise<void> {
  const config = projectionConfig(candidate.dataSet)
  const source = host.metadataDataSet.getView('Base_DataModel_Relation', 'default')
  const converted = new Set(candidate.dataSet.resourceRelations?.map(relation => relation.sourceRelationId))
  const incomplete = candidate.diagnostics.length > 0 || source?.rows.some(row =>
    source.fieldAccess(row, 'rowid').read !== 'visible' || !converted.has(String(row['rowid'])))
  host.definitionResource.useResolvedRelations(host.state.file, incomplete ? undefined : candidate.dataSet.resourceRelations)
  await host.relationMetadata.reset(host.state.file, candidate.dataSet.resourceRelations)
  assertCurrent()
  host.assertMetadataClean()
  host.viewMetadata.setFieldOptions(candidate.dataSet)
  host.state.projectionConfig = config
  host.state.diagnostics = Object.freeze([...candidate.diagnostics])
  host.state.definition = candidate.dataSet
}