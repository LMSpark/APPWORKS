/**
 * @module lowcode/data-space/view-design/session/design-session-lifecycle
 * 职责：管理定义挂接、派生状态失效和会话释放。
 * 边界：失效处理与销毁整个元数据集分开。
 * AI用途：更换文件时检查旧缓存和订阅，结束会话时释放所属资源。
 */
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { DesignSessionState } from './design-session-state'

/** 清理派生设计状态所需的原空间与元数据引用。 */
export type DesignSessionInvalidateHost = Readonly<{
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 用于读取并维护命名视图声明的元数据视图。 */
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

/** 挂接新定义时管理会话状态及旧内容失效。 */
export type DesignSessionAttachHost = Readonly<{
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 使旧读取或旧编辑状态失效，防止切换后继续使用。 */
  invalidate(options?: {preserveModelInputs?: boolean}): void
}>

/** 结束会话时使状态失效并销毁所属元数据实例。 */
export type DesignSessionDisposeHost = Readonly<{
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 使旧读取或旧编辑状态失效，防止切换后继续使用。 */
  invalidate(): void
  /** 释放本轮设计装配的元数据空间。 */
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