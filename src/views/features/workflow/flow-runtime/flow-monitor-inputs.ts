/**
 * @module app:views/features/workflow/flow-runtime/flow-monitor-inputs
 * 职责：把流程入口已核实的实例、模型标识只交给监控主视图。
 * 边界：办理和业务详情沿用实例条件，运行详情按模型核对，字典不接收流程条件。
 * AI用途：流程页首次装配时使用，不能由查询字符串决定目标视图或字段。
 */
import {buildDataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntimeOptions} from '@spark-appworks/spark-project-model'
import {FLOW_MONITOR_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'

/** 监控主视图的流程实例键与模型键，禁止将二者作为字典过滤条件。 */
type FlowIdentity = Readonly<{
  /** 本次工作流入口使用的正式标识。 */
  wfid: string;
  /** 在当前运行域内定位流程记录。 */
  flowid: string
}>

/** 按入口固定字段映射，同一调用只读取一次已解析的流程身份。 */
export function flowMonitorInputs(query: FlowIdentity, mode: 'instance' | 'model'): NonNullable<PageRuntimeOptions['nodeInputs']> {
  const viewKey = buildDataViewKey('View_FlowObjList', 'default', FLOW_MONITOR_SCENARIO_ID)
  const field = mode === 'model' ? 'WFMID' : 'WFOBJID'
  const rule = {type: 'string', required: true, viewKey} as const
  return {
    declarations: {rowid: rule, [field]: rule},
    args: {rowid: query.wfid, [field]: mode === 'model' ? query.flowid : query.wfid},
  }
}

/** 监听阶段只跟踪引用变化。无效输入仍由装配或加载过程重新解析并展示错误，不能在 Vue 监听源中抛出。 */
export function flowRouteSignal(read: () => FlowIdentity) {
  try {
    return read()
  } catch {
    return undefined
  }
}
