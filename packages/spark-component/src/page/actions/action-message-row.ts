/**
 * @module @spark-appworks/spark-component:page/actions/action-message-row
 * 职责：按触发行或当前行显示本次查询允许读取的内容。
 * 边界：渲染副本只定位，权限和值均来自原视图。确认期间不得切换消息目标。
 * AI用途：核对行消息模板、列举字段、脱敏和动作续接。
 */
import {RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {ActionExecutionContext, ActionExecutionScope, MessageRowAction} from './action-types'
import {messageReadBlock, createActionNotifier, interpolate, resolveActionDataCapabilities} from './executor-helpers'

import {resolveDataViewRow} from '../../components/containers/support/scope/row-mirror-sync'

/** 只接受当前视图原行及其标准镜像，完整主键仅用于排除歧义。 */
function originalRow(view: DataView, input: DataRow): DataRow | undefined {
  const source = resolveDataViewRow(view, input)
  if (!source) return undefined
  const keys = view.effectivePkFields
  if (!keys.length) return source
  if (keys.some(field => source[field] === undefined || source[field] === null)) return undefined
  let matches = 0
  view.visitRowsDeep(row => {
    if (keys.every(field => Object.is(row[field], source[field]))) matches++
  })
  return matches === 1 ? source : undefined
}

/** 只比较可展示的消息，隐藏字段与脱敏原文不进入确认快照。 */
export function captureMessageTarget(desc: MessageRowAction, ctx: ActionExecutionContext, scope: ActionExecutionScope | undefined) {
  const {dataViewKey,target,message,messageType} = desc
  const fields = desc.messageFields?.slice()
  const view = resolveActionDataCapabilities(dataViewKey,ctx).dataSource
  const input = target === 'scope' ? scope?.row : view?.currentRowExplicit ? view.currentRow : undefined
  const row = view && input && originalRow(view,input)
  if (!view || !row || messageReadBlock(view)) return () => false
  const state = view.requestState, keys = view.effectivePkFields.map(field => ({field,value:row[field]}))
  const query = state === RequestState.Loaded ? view.captureReadResult() : undefined
  const text = formatRowMessage(view,row,desc)
  return (current: DataView | null) => {
    if (current !== view || messageReadBlock(view) || view.requestState !== state || desc.dataViewKey !== dataViewKey
      || desc.target !== target || desc.message !== message || desc.messageType !== messageType
      || fields?.length !== desc.messageFields?.length || fields?.some((field,i) => field !== desc.messageFields?.[i])
      || (target === 'scope' ? scope?.row : view.currentRowExplicit ? view.currentRow : null) !== input || originalRow(view,input) !== row) return false
    query?.()
    const now = view.effectivePkFields
    return now.length === keys.length && keys.every(({field,value},i) => now[i] === field && Object.is(row[field],value))
      && formatRowMessage(view,row,desc) === text
  }
}

/** 展示前重读字段许可，不能把空消息作为成功动作续接。 */
export function executeMessageRow(desc: MessageRowAction, ctx: ActionExecutionContext,
  execution: Readonly<{scope: ActionExecutionScope | undefined; confirmed?: (view: DataView | null) => boolean}>): boolean {
  const notifier = createActionNotifier(ctx,desc)
  const {dataSource:view} = resolveActionDataCapabilities(desc.dataViewKey,ctx)
  if (!view || messageReadBlock(view)) {
    if (desc.emptyMessage) notifier.notify('warning',desc.emptyMessage)
    return false
  }
  if (execution.confirmed && !execution.confirmed(view)) throw Error('行消息目标已变化，请重新确认')
  const input = desc.target === 'scope' ? execution.scope?.row : view.currentRowExplicit ? view.currentRow : null
  if (!input) {
    notifier.notify('warning','请先选择当前行')
    return false
  }
  const row = originalRow(view,input)
  if (!row) return false
  view.dataSet?.formalQueryGuard?.()
  const text = formatRowMessage(view,row,desc)
  if (!text.trim()) {
    notifier.notify('warning', desc.emptyMessage ?? '当前行没有可显示的消息')
    return false
  }
  notifier.notify(desc.messageType ?? 'info',text)
  return true
}

function formatRowMessage(view: DataView, row: DataRow, desc: MessageRowAction): string {
  const permittedRow = permissionSafeMessageRow(view, row)
  if (desc.message) return interpolate(desc.message, {}, permittedRow)
  if (desc.messageFields && desc.messageFields.length > 0) {
    return desc.messageFields
      .filter(field => !field.startsWith('lingma_sys_') && view.fieldAccess(row, field).read !== 'invisible')
      .map(field => `${field}: ${permittedRow[field] ?? '-'}`)
      .join(' | ')
  }
  const compact = Object.fromEntries(
    Object.entries(permittedRow)
      .filter(([field]) => !field.startsWith('lingma_sys_') && permittedRow[field] !== '')
      .slice(0, 6),
  )
  return JSON.stringify(compact)
}

/** 行消息与删除确认共用当前视图的字段展示规则。 */
export function permissionSafeMessageRow(view: DataView, row: DataRow): DataRow {
  const permitted: DataRow = {}
  for (const [field, value] of Object.entries(row)) {
    if (field.startsWith('lingma_sys_')) continue
    const read = view.fieldAccess(row, field).read
    if (read === 'invisible') {
      permitted[field] = ''
    } else if (read === 'masked') {
      permitted[field] = '••••'
    } else {
      permitted[field] = value
    }
  }
  return permitted
}
