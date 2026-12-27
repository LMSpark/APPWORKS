/* global $page, h */
let detail

async function __init__() {
  detail = await $page.invokeHostCommand('workflow.connectDetail')
}

function bindDetail() {
  const state = detail?.status()
  return {status: state?.loading ? '正在读取运行详情…' : '', error: state?.error ?? '',
    retryable: !!state && !state.loading && !state.ready}
}

function bindIdentity() { return {title: detail?.identity() ?? ''} }
function bindOpenRun() { return {visible: detail?.canOpenRun() === true} }
function bindGraph() {
  const graph = detail?.graph()
  return graph ? {...graph, visible: true} : {visible: false}
}
function bindDesignNotice() {
  const text = detail?.status().designNotice
  return text ? {visible: true, title: text + ' 点击连线可按发送和接收节点筛选步骤。'} : {visible: false}
}

function bindGraphUnavailable() {
  const state = detail?.status()
  return {visible: !!state && !state.loading && !state.ready}
}

function bindWaitingStep({row, dataSource}) {
  return {visible: !!row && !!dataSource && detail?.showsWaitingStep(dataSource, row) === true}
}

function stepStateError() {
  const states = $page.resolveView('A5BADCEE11D2438CB9E75C2453A220A6@AppendStepStates@default')
  if (!states) return '缺少流程步骤状态字典'
  if (states.loadingError) return '流程步骤状态字典读取失败：' + states.loadingError.message
  return ''
}

function stepDialog(rule, table, state) {
  const {dialog, render, tabs, tabPane, stepTable} = detail.controls
  const [filter, group] = rule.children
  const [voided] = filter.children
  const toggle = {...voided, props: {...voided.props, modelValue: state.showVoided, 'onUpdate:modelValue': state.setShowVoided}}
  return h(dialog, {...rule.props, id: rule.id, modelValue: state.open, title: state.title,
    'onUpdate:modelValue': state.setOpen}, () => [
    h(render, {config: {...filter, children: [toggle]}}),
    h(tabs, {...group.props, modelValue: state.tab, 'onUpdate:modelValue': state.setTab}, () =>
      group.children.map((pane, index) => h(tabPane, {...pane.props, index, key: pane.props.name}, () =>
        state.open ? h(stepTable, {rule: table, viewKey: state.viewKey, showVoided: state.showVoided, statusError: stepStateError(),
          ...state.filters(pane.props.name)}) : null))),
  ])
}

function RenderFlowStepDrilldowns({node, edge, stepTable}) {
  if (!detail) return null
  const state = detail.drilldown()
  return [stepDialog(node, stepTable, state.node), stepDialog(edge, stepTable, state.edge)]
}

async function retryDetail() { await $page.invokeHostCommand('workflow.retryDetail') }
async function openRun() { await $page.invokeHostCommand('workflow.openRun') }

function bindHandover() { return detail?.historyStatus() ?? {visible:false} }
function bindHistoryCheck() { return {disabled:!detail || detail.handover()?.busy === true} }
async function checkHistory(row) { await $page.invokeHostCommand('workflow.history', row?.rowid) }
