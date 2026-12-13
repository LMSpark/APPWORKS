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
  assertOwner(): void
  assertMetadataClean(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  options: ViewDesignOptions
  definitionResource: ScenarioDefinitionResource
  state: DesignSessionState
  relationMetadata: LowcodeDataSpaceRelationMetadata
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