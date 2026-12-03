import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { DesignSessionState } from './design-session-state'

export type DesignSessionInvalidateHost = Readonly<{
  state: DesignSessionState
  targetId: string
  metadataDataSet: SparkData.DataSet
  viewMetadata: LowcodeDataSpaceViewMetadata
}>

export function designSessionInvalidate(host: DesignSessionInvalidateHost, options: {preserveModelInputs?: boolean} = {}): void {
  const {state} = host
  state.generation++
  state.definitionLoad = null
  state.viewFields = null
  state.viewFieldLoad = null
  state.modelFieldReads.clear()
  if (!host.metadataDataSet.destroyed) host.viewMetadata.setFieldOptions(null)
  const inputs = host.metadataDataSet.destroyed ? undefined : host.metadataDataSet.getView('Base_DataModel_Field', 'modelInputFields')
  if (!options.preserveModelInputs && inputs?.queryContext['modelId'] !== undefined) {
    inputs.configure({queryContext: {dataSpaceId: host.targetId, modelId: '', modelIds: []}})
    inputs.replaceRows([])
  }
  state.definition?.destroy()
  state.definition = null
  state.definitionError = null
  state.diagnostics = Object.freeze([])
  state.relationDefinitionKey = null
  state.projectionConfig = null
}

export type DesignSessionAttachHost = Readonly<{
  state: DesignSessionState
  invalidate(options?: {preserveModelInputs?: boolean}): void
}>

export type DesignSessionDisposeHost = Readonly<{
  state: DesignSessionState
  invalidate(): void
  destroyMetadataDataSet(): void
}>

export function designSessionDispose(host: DesignSessionDisposeHost): void {
  const {state} = host
  if (state.disposed) return
  state.disposed = true
  state.removeSaveCompletion?.(); state.removeSaveCompletion = null
  for (const listener of [...state.previewInvalidationListeners]) listener()
  state.previewInvalidationListeners.clear()
  host.invalidate()
  state.unsubscribe?.(); state.unsubscribe = null
  state.file = null
  host.destroyMetadataDataSet()
}

export function designSessionAttach(host: DesignSessionAttachHost, file: ScenarioViewFile | null): void {
  const {state} = host
  if (file === state.file) return
  state.unsubscribe?.(); state.unsubscribe = null
  host.invalidate({preserveModelInputs: true})
  state.file = file
  if (file) {
    let text = file.getText()
    state.unsubscribe = file.subscribe(() => {
      // 保存状态/回执不改变定义；只在原文改变或owner失效时丢弃投影。
      let current: string
      try {current = file.getText()} catch {host.invalidate({preserveModelInputs: true}); return}
      if (current !== text) {text = current; host.invalidate({preserveModelInputs: true})}
      else state.generation++ // 仍使在途编辑校验失效，不能跨过提交状态变化继续暂存。
    })
  }
}