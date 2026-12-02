import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile, ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceAssembly } from '../lowcode-data-space-assembler'
import type { LowcodeDataSpaceRelationMetadata } from './lowcode-data-space-relation-metadata'
import type { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'
import type { ViewDesignOptions } from './lowcode-data-space-view-design-types'
import { projectionConfig } from './lowcode-data-space-view-design-helpers'

export type DesignSessionDefinitionAssemblyHost = Readonly<{
  assertOwner(): void
  assertMetadataClean(): void
  targetId: string
  metadataDataSet: SparkData.DataSet
  options: ViewDesignOptions
  definitionResource: ScenarioDefinitionResource
  getFile(): ScenarioViewFile | null
  getGeneration(): number
  setDefinitionError(value: Error | null): void
  relationMetadata: LowcodeDataSpaceRelationMetadata
  viewMetadata: LowcodeDataSpaceViewMetadata
  setDefinitionState(state: Readonly<{projectionConfig: string; diagnostics: readonly string[]; definition: SparkData.DataSet}>): void
}>

export async function designSessionAssembleDefinition(host: DesignSessionDefinitionAssemblyHost, file: ScenarioViewFile): Promise<void> {
  const ownGeneration = host.getGeneration()
  const revision = file.revision
  const text = file.getText()
  const assertAssemblyCurrent = (): void => {
    host.assertOwner()
    if (ownGeneration !== host.getGeneration() || file.revision !== revision || file.getText() !== text) {
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 装配期间视图配置已改变')
    }
  }
  let candidate: LowcodeDataSpaceAssembly
  try {
    candidate = await host.options.assemble({scenarioId: host.targetId, config: file.value})
  } catch (error) {
    assertAssemblyCurrent()
    const definitionError = error instanceof Error ? error : new Error(String(error))
    host.setDefinitionError(definitionError)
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
  host.definitionResource.useResolvedRelations(host.getFile(), incomplete ? undefined : candidate.dataSet.resourceRelations)
  await host.relationMetadata.reset(host.getFile(), candidate.dataSet.resourceRelations)
  assertCurrent()
  host.assertMetadataClean()
  host.viewMetadata.setFieldOptions(candidate.dataSet)
  host.setDefinitionState({projectionConfig: config, diagnostics: Object.freeze([...candidate.diagnostics]), definition: candidate.dataSet})
}