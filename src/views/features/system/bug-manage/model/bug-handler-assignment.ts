/**
 * @module app:views/features/system/bug-manage/model/bug-handler-assignment
 * 职责：按原问题和本次人员查询同步处理人，在实际传输前复核同一选择。
 * 边界：仅检查首次写入，编辑、保存及未决回执仍归原 DataView。
 * AI用途：排查候选刷新、暂存重试和历史处理人保留。
 */
import type {DataView, DataRow} from '@spark-appworks/spark-data'

import {captureBugReadback, type BugReadback} from './bug-save-readback'

const assignments = new WeakMap<DataView, () => void>()

function captureAssignment(view: DataView): () => void {
  const check = assignments.get(view)
  const assertCurrent = () => {
    if (!check || assignments.get(view) !== check) throw Error('原 BUG 保存已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 人员引用只在原视图中解析。姓名与身份须始终来自同一可读候选。 */
function resolveHandler(readUsers: () => DataView | undefined, selected: unknown) {
  if (!(typeof selected === 'string' && selected.length > 0 && selected.trim() === selected) && !Number.isSafeInteger(selected)) {
    throw Error('处理人身份无效，请重新选择')
  }
  const users = readUsers()
  if (!users?.isCompleteResult()) throw Error('处理人查询不完整，请重新读取')
  const matches = users.rows.filter(user => user['ID'] === selected)
  const user = matches[0]
  if (!user || matches.length !== 1) throw Error('处理人选项已变化，请重新查询并选择')
  const assertReadable = users.captureReadRow(user, ['ID', 'UserName'])
  const name = user['UserName']
  if (typeof name !== 'string' || !name.trim()) throw Error('处理人姓名缺失或无效')
  return {name, check() {
    assertReadable()
    if (readUsers() !== users || !users.isCompleteResult() || users.rows.some(item => item !== user && item['ID'] === selected)) {
      throw Error('原处理人选项已变化')
    }
  }}
}

/** 固定原问题视图、行键与处理人选择，在原次保存派发前复核查询并捕获回读依据。 */
type BugSave = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 用于操作及回读本次原记录的正式行键。 */
  id: string | number
  /** 保留本次查询身份的原始记录。 */
  row: Readonly<DataRow>
  /** 读取本次缺陷处理可用的人员目录。 */
  readUsers: () => DataView | undefined
  /** 检查操作仍对应发起时的记录。 */
  isCurrent: () => boolean
  /** 在派发前登记本次提交内容。 */
  onCapture: (read: BugReadback) => void
  /** 提交本次捕获的缺陷记录变化。 */
  save: () => Promise<void>
}>

/** 暂存后的行已含新处理人，重试仍用编辑前快照判断是否需要人员证明。 */
export async function saveBugAssignment(input: BugSave): Promise<void> {
  const {view, id, row} = input
  const table = view.dataTable
  const original = requireBugTarget(view, id)
  if (!table || assignments.has(view)) throw Error('无法确认原 BUG 的保存范围')
  const checkQuery = view.captureReadResult()
  const sameScope = view.captureIndependentQuerySource()
  const baseline = view.dirtyTracking.getOriginal(id) ?? original
  const selected = row['CompleteUserID']
  const changed = selected !== baseline['CompleteUserID']
  const handler = changed && selected !== undefined && selected !== null && selected !== ''
    ? resolveHandler(input.readUsers, selected) : undefined
  const name = changed ? handler?.name ?? '' : baseline['CompleteUserName']
  if (name !== row['CompleteUserName']) {
    if (view.dirtyTracking.hasPendingChanges(id)) throw Error('暂存处理人与当前姓名不一致，请核对原修改')
    if (!changed) view.captureReadRow(original, ['CompleteUserID', 'CompleteUserName'])()
    view.updateEditingValue(id, 'CompleteUserName', name)
  }
  // applyEditingRows 会替换原行。只在同次查询中认领一次对应的暂存行。
  let staged: DataRow | undefined
  const check = () => {
    checkQuery()
    handler?.check()
    const target = requireBugTarget(view, id)
    if (!input.isCurrent() || (staged && staged !== target)
      || target['CompleteUserID'] !== selected || target['CompleteUserName'] !== name) {
      throw Error('原 BUG 或处理人已变化，请重新核对')
    }
    if (!staged) input.onCapture(captureBugReadback(view, target, sameScope))
    staged = target
  }
  table.bindFormalSaveGuard(captureAssignment)
  assignments.set(view, check)
  try { await input.save() } finally { assignments.delete(view) }
}

/** 详情入口和实际派发共用同一判断，原生定位键与可读的正式问题键必须唯一对应。 */
export function requireBugTarget(view: DataView, id: string | number): DataRow {
  const rows = view.rows.filter(item => view.getPkKey(item) === id || item['rowid'] === id)
  const target = rows[0]
  if (rows.length !== 1 || !target || view.fieldAccess(target, 'rowid').read !== 'visible'
    || target['rowid'] !== id || view.getPkKey(target) !== id) throw Error('原 BUG 身份不唯一或不可读，请重新查询')
  return target
}
