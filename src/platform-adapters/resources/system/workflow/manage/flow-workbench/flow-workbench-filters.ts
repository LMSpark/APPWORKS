/**
 * @module app:lowcode/resources/system/workflow/manage/flow-workbench/flow-workbench-filters
 * 职责：流程工作台各页签过滤语义（对齐参考 flow-workbench-filters.ts），供 pagedata 与测试核对。
 * 边界：过滤表达式服务于原视图查询，不在前端重算办理资格。
 * AI用途：按页签选择当前人的待办、已办、传阅或发起视图。
 */
/** 标识工作台的待办、已办、传阅和发起页签，供选择对应的模型、视图和过滤条件。 */
export type FlowWorkbenchTab = 'pending' | 'processed' | 'shared' | 'started'

export const FLOW_WORKBENCH_WAITING_META = 'WFOBJ_FLOW_Waiting'
export const FLOW_WORKBENCH_PROCESSED_META = 'WFOBJ_FLOW_RELATIONLINE_STEP'
export const FLOW_WORKBENCH_FLOW_META = 'WFOBJ_FLOW'

/** 工作台页签对应的正式模型与命名视图。 */
export type FlowWorkbenchTabBinding = Readonly<{
  /** 定位工作台中当前所选分类。 */
  tab: FlowWorkbenchTab
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
  /** 在目标表内精确定位命名视图。 */
  viewId: string
}>

/** 单个工作台过滤条件的字段、运算符与取值。 */
export type FlowWorkbenchFilterLeaf = Readonly<{
  /** 筛选条件要比较的目标字段。 */
  field: string
  /** 决定当前条件的比较方式。 */
  operator: string
  /** 按当前字段或输入合同解释的原始值。 */
  value: unknown
}>

/** 按逻辑关系组合的工作台页签查询条件。 */
export type FlowWorkbenchFilterExpression = Readonly<{
  /** 控制组内条件按全部或任一命中。 */
  logic: 'and' | 'or'
  /** 本层包含的比较条件或嵌套组。 */
  filters: ReadonlyArray<FlowWorkbenchFilterLeaf | FlowWorkbenchFilterExpression>
}>

const CURRENT_USER_PARAM = Object.freeze({Type: 'GetInputParam', ParamName: 'currentUserId'})

export function flowWorkbenchMetaName(tab: FlowWorkbenchTab): string {
  if (tab === 'pending') return FLOW_WORKBENCH_WAITING_META
  if (tab === 'processed' || tab === 'shared') return FLOW_WORKBENCH_PROCESSED_META
  return FLOW_WORKBENCH_FLOW_META
}

export function flowWorkbenchTabViewId(tab: FlowWorkbenchTab): string {
  if (tab === 'pending') return 'workbenchPending'
  if (tab === 'processed') return 'workbenchProcessed'
  if (tab === 'shared') return 'workbenchShared'
  return 'workbenchStarted'
}

export function flowWorkbenchTabBinding(tab: FlowWorkbenchTab): FlowWorkbenchTabBinding {
  return {
    tab,
    modelName: flowWorkbenchMetaName(tab),
    viewId: flowWorkbenchTabViewId(tab),
  }
}

function eq(field: string, value: unknown): FlowWorkbenchFilterLeaf {
  return {field, operator: 'eq', value}
}

function orEq(field: string, values: readonly string[]): FlowWorkbenchFilterExpression {
  return {
    logic: 'or',
    filters: values.map(value => eq(field, value)),
  }
}

function andFilters(
  filters: ReadonlyArray<FlowWorkbenchFilterLeaf | FlowWorkbenchFilterExpression>,
): FlowWorkbenchFilterExpression {
  return {logic: 'and', filters}
}

/** 输出本仓 pagedata 可用的 filterExpression（用户维度用 GetInputParam）。 */
export function buildFlowWorkbenchTabFilterExpression(tab: FlowWorkbenchTab): FlowWorkbenchFilterExpression | FlowWorkbenchFilterLeaf {
  if (tab === 'pending') return eq('UserID', CURRENT_USER_PARAM)
  if (tab === 'started') return eq('createuser', CURRENT_USER_PARAM)
  if (tab === 'shared') {
    return andFilters([eq('ReceiveUserId', CURRENT_USER_PARAM), eq('STEPTYPE', '4')])
  }
  return andFilters([
    eq('SendUserId', CURRENT_USER_PARAM),
    orEq('STEPTYPE', ['0', '3', '9']),
    orEq('StepState', ['0', '1', '9']),
  ])
}
