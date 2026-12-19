/**
 * @module lowcode/data-space/view-design/session/design-session-command-gate-bindings
 * 职责：将会话状态和服务引用绑定到命令入口。
 * 边界：复用原实例，不重新创建元数据集。
 * AI用途：接入设计命令时传递当前会话引用和校验动作。
 */
import type { DesignSessionCommandGateRefs } from './design-session-command-gate-access'
import { createDesignSessionCommandGateAccess } from './design-session-command-gate-access'
import type { DesignSessionState } from './design-session-state'

/** 将会话状态和必要服务引用组合成命令绑定输入。 */
export type DesignSessionCommandGateBindingInput = Readonly<{
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 引用当前设计会话持有的元数据对象。 */
  refs: Pick<DesignSessionCommandGateRefs, 'metadata' | 'viewMetadata' | 'relationMetadata' | 'cascadeMetadata' | 'inputParameterBaseline' | 'blueprintTreeProjection'>
}>

/**
 * 以会话状态对象装配一次命令门的访问面：标量沿 state 实时读写；集合引用及 runtimePlanRequested 在装配这一刻取值，与原先每次 commandGate() 重取 refs 的语义一致。
 */
export function designSessionCommandGateBindings({state, refs}: DesignSessionCommandGateBindingInput) {
  return createDesignSessionCommandGateAccess(state, {
    ...refs,
    sourceInputs: state.sourceInputs,
    modelEdits: state.modelEdits,
    arrayEdits: state.arrayEdits,
    modelRenames: state.modelRenames,
    fieldEdits: state.fieldEdits,
    fieldCreates: state.fieldCreates,
    fieldRemovals: state.fieldRemovals,
    modelSources: state.modelSources,
    sourceRemovalDependencies: state.sourceRemovalDependencies,
    fieldOutputDependencies: state.fieldOutputDependencies,
    modelFieldReads: state.modelFieldReads,
    previewInvalidationListeners: state.previewInvalidationListeners,
    runtimePlanRequested: state.runtimePlanRequested,
  })
}
