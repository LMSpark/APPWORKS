import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'

export type DesignSessionInvalidateHost = Readonly<{
  targetId: string
  metadataDataSet: SparkData.DataSet
  viewMetadata: LowcodeDataSpaceViewMetadata
  bumpGeneration(): void
  clearDefinitionLoad(): void
  clearViewFields(): void
  clearViewFieldLoad(): void
  clearModelFieldReads(): void
  clearDefinition(): void
  resetDefinitionError(): void
  resetDiagnostics(): void
  resetRelationDefinitionKey(): void
  resetProjectionConfig(): void
  clearModelInputsIfNeeded(preserveModelInputs: boolean): void
}>

export function designSessionInvalidate(host: DesignSessionInvalidateHost, options: {preserveModelInputs?: boolean} = {}): void {
  host.bumpGeneration()
  host.clearDefinitionLoad()
  host.clearViewFields()
  host.clearViewFieldLoad()
  host.clearModelFieldReads()
  if (!host.metadataDataSet.destroyed) host.viewMetadata.setFieldOptions(null)
  host.clearModelInputsIfNeeded(options.preserveModelInputs ?? false)
  host.clearDefinition()
  host.resetDefinitionError()
  host.resetDiagnostics()
  host.resetRelationDefinitionKey()
  host.resetProjectionConfig()
}

export type DesignSessionAttachHost = Readonly<{
  getFile(): ScenarioViewFile | null
  setFile(file: ScenarioViewFile | null): void
  clearUnsubscribe(): void
  invalidate(options?: {preserveModelInputs?: boolean}): void
  bumpGeneration(): void
  setUnsubscribe(unsubscribe: (() => void) | null): void
}>

export type DesignSessionDisposeHost = Readonly<{
  getDisposed(): boolean
  markDisposed(): void
  clearSaveCompletion(): void
  drainPreviewListeners(): void
  invalidate(): void
  clearUnsubscribe(): void
  clearFile(): void
  destroyMetadataDataSet(): void
}>

export function designSessionDispose(host: DesignSessionDisposeHost): void {
  if (host.getDisposed()) return
  host.markDisposed()
  host.clearSaveCompletion()
  host.drainPreviewListeners()
  host.invalidate()
  host.clearUnsubscribe()
  host.clearFile()
  host.destroyMetadataDataSet()
}

export function designSessionAttach(host: DesignSessionAttachHost, file: ScenarioViewFile | null): void {
  if (file === host.getFile()) return
  host.clearUnsubscribe()
  host.invalidate({preserveModelInputs: true})
  host.setFile(file)
  if (file) {
    let text = file.getText()
    host.setUnsubscribe(file.subscribe(() => {
      // 保存状态/回执不改变定义；只在原文改变或owner失效时丢弃投影。
      let current: string
      try {current = file.getText()} catch {host.invalidate({preserveModelInputs: true}); return}
      if (current !== text) {text = current; host.invalidate({preserveModelInputs: true})}
      else host.bumpGeneration() // 仍使在途编辑校验失效，不能跨过提交状态变化继续暂存。
    }))
  }
}