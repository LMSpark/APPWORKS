/**
 * @module @spark-appworks/spark-component:page/actions/action-data
 * 职责：提供 action data 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * 数据变更动作执行器
 *
 * 负责执行所有涉及 DataView CRUD 操作的动作描述符：
 * append-row / delete / patch / move / refresh / set-field / submit-current-form
 *
 * 单一真源：BuiltinAction（内置按钮）与 bind-normalize（on 事件）均通过此模块执行。
 *
 * ## 公共约定
 * - 每个执行器首先通过 `ensureView` 确保 DataView 就绪，否则 fail-fast 返回
 * - 批量操作（selected）使用 `for...of` 逐行调用 CRUD，汇总成功数量
 * - UI 消息通过 `ActionNotifier` 统一发送，`silent=true` 时自动吞掉成功/警告消息
 * - `confirmIfNeeded` 实现统一确认弹窗，`confirmMessage=''` 表示有意跳过确认
 */
import {capturePatchSelection, dispatchSinglePatch, type PatchDispatch} from './patch-dispatch'
import {moveForOriginalTarget} from './move-dispatch'
import {resolveDataViewRow, resolveReactiveRow} from '../../components/containers/support/scope/row-mirror-sync'
import { toRaw } from 'vue'
import { captureSaveJournal, matchesSuccessfulSave } from './action-save-receipt'
import { permissionSafeMessageRow } from './action-message-row'
import { RequestState } from '@spark-appworks/spark-data'
import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import type { DataSetContract, DataView, DataRow, CrudResult, DataSetSaveChangesOptions } from '@spark-appworks/spark-data'
import type {
  ActionExecutionContext,
  ActionExecutionScope,
  ActionRowTarget,
  ActionUiDecorator,
  AppendRowAction,
  DeleteAction,
  DiscardChangesAction,
  MoveAction,
  PatchAction,
  RefreshAction,
  SaveDataSetAction,
  SetFieldAction,
  SubmitCurrentFormAction,
} from './action-types'
import {
  inferNextRowId,
  isActionDescriptorPermitted, discardBlockReason,
  resolveRowId,
  resolveSetFieldRowId,
  resolveRowLabel,
  interpolate,
  resolveFormChanges,
  resolveActionDataCapabilities,
  confirmIfNeeded,
  createActionNotifier,
  resolveActionTargetRows,
  type ActionNotifier,
} from './executor-helpers'
import { isCrudResult, isCrudSuccess, getCrudErrorMessage } from '../../components/containers/support/crud/crud-result-helpers.js'

// ── 目标行解析 ────────────────────────────────────────────────────────────
type AppendOperation = {
  view: DataView
  payload: Record<string, unknown>
  idField: string
  desc: AppendRowAction
  live: () => boolean
  notifier: ActionNotifier
}

/** 仅在原目标仍有效时报告结果。 */
type UpdateOperation = PatchDispatch & {
  notifier: ActionNotifier
  successFallback: string
  failureFallback: string
}

/** 当目标行为空时的标准警告文案（区分 selected 批量和单行场景）。 */
function targetEmptyFallback(target: ActionRowTarget): string {
  return target === 'selected' ? '请先选择记录' : '请先选择当前行'
}

// ── DataView 就绪保护 ─────────────────────────────────────────────────────

/**
 * 确保 DataView 就绪并返回；不就绪时发出警告并返回 null（fail-fast 前置守卫）。
 *
 * 优先从 ctx.getDataSource() 获取作用域 DataView（容器注入），
 * 若无 dataSource 则通过 resolveActionDataCapabilities 按 dataViewKey 解析。
 * 未就绪时发出 `emptyMessage`（默认"数据视图未就绪"）警告并返回 null。
 */
export function ensureView(
  desc: { dataViewKey?: string } & ActionUiDecorator,
  ctx: ActionExecutionContext,
  notifier: ActionNotifier,
): DataView | null {
  const { dataSource } = resolveActionDataCapabilities(desc.dataViewKey, ctx)
  if (!dataSource) {
    const fallback = desc.emptyMessage ?? '数据视图未就绪'
    if (fallback.length > 0) notifier.notify('warning', fallback)
    return null
  }
  return dataSource
}

/** 捕获本次新增的目标视图、配置和继承来源。继承只能使用触发行的可读字段。 */
export function captureAppendTarget(desc: AppendRowAction, ctx: ActionExecutionContext, scope: ActionExecutionScope | undefined) {
  const {dataViewKey,idField} = desc
  const view = resolveActionDataCapabilities(dataViewKey,ctx).dataSource
  if (!view || view.destroyed) throw Error('新增视图未就绪')
  const primary = view.primaryKey, state = view.requestState
  const query = state === RequestState.Loaded ? view.captureReadResult() : undefined
  const config = () => [desc.appendPayload,desc.inheritFields,desc.inheritFieldMap,desc.prompt,desc.setCurrentRowOnSuccess]
  const original = config().map(value => deepClone(toRaw(value)))
  const assignments = [...(desc.inheritFields ?? []).map(field => [field,field] as const),
    ...Object.entries(desc.inheritFieldMap ?? {})]
  const source = () => ctx.getDataSource ? ctx.getDataSource() : view
  const parent = assignments.length ? source() : null
  const row = resolveDataViewRow(parent, scope?.row)
  const fields = [...new Set(assignments.map(([,field]) => field))]
  if (assignments.length && (!parent || !row || assignments.some(([target,field]) =>
    !target.trim() || !field.trim() || !Object.hasOwn(row,field) || row[field] === undefined))) {
    throw Error('新增缺少原父行或继承字段')
  }
  const proof = parent && row ? parent.captureReadRow(row,[...new Set([...parent.effectivePkFields,...fields])]) : undefined
  return (current: DataView | null) => {
    if (current !== view || view.destroyed || view.primaryKey !== primary || view.requestState !== state
      || desc.dataViewKey !== dataViewKey || desc.idField !== idField || !sameFormValue(original,config())
      || view.addActionState() !== 'enabled' || ctx.isCurrent?.() === false) return false
    query?.()
    view.dataSet?.formalQueryGuard?.()
    if (parent && (source() !== parent || resolveDataViewRow(parent, scope?.row) !== row)) return false
    parent?.dataSet?.formalQueryGuard?.()
    proof?.()
    return true
  }
}

/**
 * 从 CRUD 结果中提取实际的行数据。
 * - CrudResult<DataRow>：取 result.data（失败时返回 null）
 * - 直接是 DataRow：直接返回
 */
function resolveCreatedRow(result: DataRow | CrudResult<DataRow>): DataRow | null {
  if (isCrudResult(result)) return result.success && result.data ? result.data : null
  return result
}

// ── append-row 执行器 ────────────────────────────────────────────────────

/** 输入与外层确认共用原目标，派发前再次校验再组装新增值。 */
export async function executeAppendRow(
  desc: AppendRowAction,
  ctx: ActionExecutionContext,
  {scope,confirmed}: RowMutationExecution,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const view = ensureView(desc, ctx, notifier)
  if (!view) return false
  const matches = confirmed ?? captureAppendTarget(desc,ctx,scope)
  if (!matches(view)) throw Error('新增目标已变化')
  const prompt = desc.prompt
  let input: string | null = null
  if (prompt) {
    const ps = ctx.getPageService()
    if (!ps) return false
    const opts: {defaultValue?: string; placeholder?: string} = {}
    if (prompt.defaultValue !== undefined) opts.defaultValue = prompt.defaultValue
    if (prompt.placeholder !== undefined) opts.placeholder = prompt.placeholder
    input = await ps.showPrompt(prompt.message ?? `请输入${prompt.field}`,prompt.title ?? '新增',opts)
    if (input === null) return false
    if (!matches(resolveActionDataCapabilities(desc.dataViewKey,ctx).dataSource)) throw Error('新增目标已变化')
  }
  const payload = deepClone(toRaw(desc.appendPayload ?? {}))
  const inherited = (desc.inheritFields?.length ?? 0) > 0 || Object.keys(desc.inheritFieldMap ?? {}).length > 0
  const parent = inherited && ctx.getDataSource ? ctx.getDataSource() : view
  const row = inherited ? resolveDataViewRow(parent, scope?.row) : null
  if (inherited && !row) throw Error('新增父行已变化')
  if (row) {
    for (const field of desc.inheritFields ?? []) payload[field] = deepClone(toRaw(row[field]))
    for (const [field,source] of Object.entries(desc.inheritFieldMap ?? {})) payload[field] = deepClone(toRaw(row[source]))
  }
  if (prompt) payload[prompt.field] = input
  // 已发新增仍由原视图结算。后续定位、提示与动作只交回原调用。
  const {dataViewKey} = desc
  const live = () => {
    try {
      if (ctx.isCurrent?.() === false || view.destroyed || desc.dataViewKey !== dataViewKey
        || resolveActionDataCapabilities(dataViewKey,ctx).dataSource !== view) return false
      view.dataSet?.formalQueryGuard?.()
      if (!inherited) return true
      if (!parent || parent.destroyed || (ctx.getDataSource && ctx.getDataSource() !== parent)) return false
      parent.dataSet?.formalQueryGuard?.()
      return !!row && resolveDataViewRow(parent, scope?.row) === row
    } catch {return false}
  }
  try {
    return await doAppend({view,payload,idField:desc.idField ?? view.primaryKey,desc,notifier,live})
  } catch (cause) {
    if (!live()) return false
    throw cause
  }
}

/**
 * doAppend 内部实现：补充 idField + 调用 view.addRow() + 处理结果。
 * 从 executeAppendRow 中分离，方便 prompt 模式和普通模式复用。
 */
async function doAppend(operation: AppendOperation): Promise<boolean> {
  const { view, payload, idField, desc, notifier } = operation
  if (view.dataSet?.scenarioId === undefined && (!(idField in payload) || payload[idField] === undefined || payload[idField] === null)) {
    payload[idField] = inferNextRowId(view, idField)
  }
  const hasFormalIdentity = view.supportsExplicitIdentityCreate
    && Object.hasOwn(payload, view.primaryKey)
    && payload[view.primaryKey] !== undefined
    && payload[view.primaryKey] !== null
  const locate = desc.setCurrentRowOnSuccess === true, primary = view.primaryKey
  let result: DataRow | CrudResult<DataRow>
  if (hasFormalIdentity) {
    const identityValue = payload[view.primaryKey]
    if ((typeof identityValue !== 'string' && typeof identityValue !== 'number')
      || (typeof identityValue === 'string' && identityValue.trim().length === 0)
      || (typeof identityValue === 'number' && !Number.isFinite(identityValue))) {
      throw new Error('append-row 的主键必须是非空字符串或有限数字')
    }
    result = await view.addRowWithIdentity(
      {field: view.primaryKey, value: identityValue},
      Object.fromEntries(Object.entries(payload).filter(([field]) => field !== view.primaryKey)),
    )
  } else result = await view.addRow(payload)
  if (!operation.live()) return false
  if (isCrudResult(result) && !result.success) {
    notifier.notify('warning', desc.failureMessage
      ? interpolate(desc.failureMessage, {}, null)
      : getCrudErrorMessage(result, '新增失败'))
    return false
  }
  const created = resolveCreatedRow(result)
  const id = created && primary && primary === view.primaryKey ? resolveRowId(created, primary) : null
  const staged = id !== null && view.dirtyTracking.isPendingCreate(id)
  if (locate) {
    const valid = typeof id === 'string' ? id.trim().length > 0 : Number.isFinite(id)
    const selected = valid && id !== null && view.setCurrentRowById(id)
    if (!operation.live()) return false
    if (!selected || !view.currentRow || view.getPkKey(view.currentRow) !== id) {
      notifier.notify('warning', '未定位到新增行，请核对结果，勿重复新增')
      return false
    }
  }
  if (staged) notifier.notify('info', desc.successMessage ?? '新增行已暂存，尚未保存')
  else notifier.notify('success', desc.successMessage ?? '新增成功')
  return true
}

// ── delete 执行器 ────────────────────────────────────────────────────────

/**
 * 执行删除行动作。
 *
 * 两种分支：
 * - `selected` 批量删除：显示确认弹窗（文案含 {count} 插值）→ 逐行调用 removeRow → 汇报成功数
 * - `scope/current` 单行删除：显示含行标签的确认弹窗 → 调用 removeRow → 处理结果
 */
export async function executeDelete(
  desc: DeleteAction,
  ctx: ActionExecutionContext,
  {scope, confirmed}: RowMutationExecution,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const view = ensureView(desc, ctx, notifier)
  if (!view) return false

  const { rows, primary } = resolveActionTargetRows(view, desc.target, scope)
  if (rows.length === 0) {
    notifier.notify('warning', targetEmptyFallback(desc.target))
    return false
  }

  const idField = view.primaryKey
  const matches = captureMutationTarget(desc, view, scope)
  const current = () => desc.dataViewKey === undefined ? ctx.getDataSource?.() ?? null : ctx.resolveView(desc.dataViewKey)
  if ((confirmed && !confirmed(view)) || !matches(view)) throw Error('delete 原目标已失效')
  const {dataViewKey,target,idField:configuredId} = desc
  const state = view.requestState
  const assertQuery = state === RequestState.Loaded ? view.captureReadResult() : undefined
  const live = () => {
    if (ctx.isCurrent?.() === false || view.destroyed || view.requestState !== state || desc.dataViewKey !== dataViewKey || desc.target !== target
      || view.primaryKey !== idField || desc.idField !== configuredId || (target === 'scope' && toRaw(resolveReactiveRow(scope?.row)) !== toRaw(primary))) return false
    try {
      assertQuery?.()
      return current() === view
    } catch { return false }
  }
  // 回执仍归原次删除。目标已替换、切域或释放时，旧页面不再提示、续发或执行 then。
  const remove = async (id: string | number, row: DataRow, ownsSelection?: () => boolean) => {
    if (!live()) return
    try {
      const result = await view.removeRow(id)
      if (!live()) return
      const success = isCrudSuccess(result)
      const remaining = view.rows.find(item => view.getPkKey(item) === id)
      if (remaining !== (success ? undefined : row)) return
      if (target === 'current' && view.currentRow !== (success ? null : row)) return
      return result
    } catch (error) {
      if (live() && ownsSelection?.() !== false && view.rows.includes(row) && (target !== 'current' || view.currentRow === row)) throw error
      return undefined
    }
  }
  const count = rows.length

  if (desc.target === 'selected') {
    const decoratorOverride: ActionUiDecorator = { ...desc }
    if (desc.confirmMessage !== undefined) {
      decoratorOverride.confirmMessage = interpolate(desc.confirmMessage, { count }, null)
    }
    const allowed = await confirmIfNeeded(ctx, decoratorOverride, {
      fallbackMessage: `确认删除已选择的 ${count} 条记录吗？`,
      fallbackTitle: desc.confirmTitle ?? '批量删除确认',
    })
    if (!allowed) return false

    if (!live()) return false
    if (!matches(current()) || !isActionDescriptorPermitted(desc, view, scope)) throw Error('delete 确认目标已失效')
    let removed = 0
    const pending = [...rows]
    const ownsSelection = () => {
      const selected = view.selectedRows
      return selected.length === pending.length && selected.every((item, i) => item === pending[i])
    }
    for (const [index, row] of rows.entries()) {
      // 已删除的行退出选择，失败的行仍占原位置。始终核对原批次的下一项。
      if (!matches(current(), index, removed) || view.deleteActionState(row) !== 'enabled') {
        notifier.notify('warning', `已删除 ${removed}/${count} 条记录，目标或权限变化，已停止后续提交`)
        return false
      }
      const id = resolveRowId(row, idField)
      if (id === null) return false
      const r = await remove(id, row, ownsSelection)
      if (r === undefined || !live()) return false
      if (isCrudSuccess(r)) {
        pending.splice(index - removed,1)
        removed += 1
      }
      if (!ownsSelection()) return false
    }
    if (removed > 0) {
      notifier.notify(
        removed === count ? 'success' : 'warning',
        removed === count
          ? interpolate(desc.successMessage ?? '已删除 {count} 条记录', { count: removed }, null)
          : `已删除 ${removed}/${count} 条记录，其余未确认`,
      )
    } else {
      notifier.notify('warning', desc.failureMessage ?? '未删除任何记录')
    }
    return removed === count
  }

  // single row (scope / current)
  const row = primary
  if (!row) return false
  const label = resolveRowLabel(permissionSafeMessageRow(view, row), idField)
  const allowed = await confirmIfNeeded(ctx, desc, {
    fallbackMessage: `确认删除 ${label} 吗？`,
    fallbackTitle: desc.confirmTitle ?? '删除确认',
  })
  if (!allowed) return false
  if (!live()) return false
  if (!matches(current()) || view.deleteActionState(row) !== 'enabled') throw Error('delete 确认目标已失效')

  const id = resolveRowId(row, idField)
  if (id === null) {
    notifier.notifyError(`当前行缺少主键字段: ${idField}`)
    return false
  }
  const result = await remove(id,row)
  if (result === undefined || !live()) return false
  if (isCrudSuccess(result)) {
    notifier.notify('success', desc.successMessage ?? `已删除 ${label}`)
    return true
  }
  notifier.notify(
    'warning',
    isCrudResult(result)
      ? getCrudErrorMessage(result, desc.failureMessage ?? '删除失败：记录不存在或已删除')
      : (desc.failureMessage ?? '删除失败：记录不存在或已删除'),
  )
  return false
}

// ── patch 执行器 ─────────────────────────────────────────────────────────

/** 合并 desc.patch 和 desc.field/value 为统一的 patch 对象。 */
function resolveStaticPatch(desc: PatchAction): Partial<DataRow> {
  const out: Record<string, unknown> = { ...(desc.patch ?? {}) }
  if (desc.field !== undefined) out[desc.field] = desc.value
  return out
}

// 逐字段脱离配置对象，避免批内下一次改值回写已经派发的参数。
function snapshotPatch(desc: PatchAction): Partial<DataRow> {
  return Object.fromEntries(Object.entries(resolveStaticPatch(desc)).map(([field,value]) => [field,deepClone(toRaw(value))]))
}

/** 单次更新、移动或删除的调用上下文，贯穿独立确认、输入与实际派发。 */
type RowMutationExecution = Readonly<{
  /** 原事件携带的行作用域。仅 scope 目标消费触发行。 */
  scope: ActionExecutionScope | undefined
  /** 存在独立确认时，校验当前视图和目标是否仍与首次确认前一致。 */
  confirmed?: (view: DataView | null) => boolean
}>

/** 独立确认、输入和逐行提交共用原目标。已完成的行可能因回执替换，只核待发项。 */
export function captureMutationTarget(desc: PatchAction | DeleteAction | MoveAction, view: DataView, scope: ActionExecutionScope | undefined) {
  const {target, dataViewKey, idField} = desc
  const primary = view.primaryKey
  const fields = [...view.effectivePkFields]
  const move = desc.action === 'move' ? resolveMoveParent(desc, view, scope) : undefined
  const prompt = desc.action === 'patch' ? desc.prompt?.field : undefined
  const assignment = desc.action === 'patch' && prompt === undefined ? snapshotPatch(desc) : undefined
  const original = resolveActionTargetRows(view, target, scope).rows.map(row => ({
    row, id: resolveRowId(row, primary), key: view.getPkKey(row), values: fields.map(field => row[field]),
    unchanged: capturePatchFields(view, row, prompt === undefined ? Object.keys(assignment ?? {}) : [prompt]),
  }))
  return (current: DataView | null, index?: number, removed = 0): boolean => {
    if (view !== current || view.destroyed || view.primaryKey !== primary || desc.target !== target
      || desc.dataViewKey !== dataViewKey || desc.idField !== idField || (idField !== undefined && idField !== primary)
      || !original.length) return false
    if (desc.action === 'patch' && desc.prompt?.field !== prompt) return false
    if (desc.action === 'move') {
      const next = resolveMoveParent(desc, view, scope)
      if (next.id !== move?.id || next.source !== move.source || next.parent !== move.parent
        || next.index !== move.index || next.field !== move.field || next.mode !== move.mode) return false
    }
    const keys = view.effectivePkFields
    if (fields.length !== keys.length || fields.some((field, i) => field !== keys[i])) return false
    if (desc.action === 'patch' && assignment && !sameFormValue(assignment,resolveStaticPatch(desc))) return false
    const rows = target === 'selected' ? view.selectedRows : resolveActionTargetRows(view, target, scope).rows
    if (rows.length !== original.length - removed) return false
    const matches = (i: number) => {
      const item = original[i]
      return item?.key !== undefined && item.id !== null && rows[i - removed] === item.row
        && view.getPkKey(item.row) === item.key && item.row[primary] === item.id
        && fields.every((field, j) => item.row[field] === item.values[j]) && item.unchanged()
    }
    if (index !== undefined) return matches(index)
    if (target === 'scope') {
      const membership = {present:false}
      view.visitRowsDeep(row => { if (row === rows[0]) membership.present = true })
      if (!membership.present) return false
    }
    return rows.every((_, i) => matches(i))
  }
}

/**
 * 执行更新行字段动作。
 *
 * 三种模式：
 * 1. `prompt` 模式（仅 scope/current）：弹输入框，用当前字段值作为 defaultValue
 * 2. `selected` 批量更新：逐行调用 editRowById，汇报成功数
 * 3. `scope/current` 单行更新：调用 editRowById，处理 CrudResult
 */
export async function executePatch(
  desc: PatchAction,
  ctx: ActionExecutionContext,
  {scope, confirmed}: RowMutationExecution,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const view = ensureView(desc, ctx, notifier)
  if (!view) return false

  const { rows, primary } = resolveActionTargetRows(view, desc.target, scope)
  if (rows.length === 0) {
    notifier.notify('warning', targetEmptyFallback(desc.target))
    return false
  }

  const idField = view.primaryKey
  const matches = captureMutationTarget(desc, view, scope)
  const currentView = () => desc.dataViewKey === undefined ? ctx.getDataSource?.() ?? null : ctx.resolveView(desc.dataViewKey)
  const check = () => {
    if (ctx.isCurrent?.() === false || !matches(currentView()) || !isActionDescriptorPermitted(desc, view, scope)) throw Error('patch 原目标或字段已失效')
  }
  if (confirmed && !confirmed(view)) throw Error('patch 确认时的目标已失效')
  check()
  if (desc.confirmMessage?.trim()) {
    const confirmMessage = interpolate(desc.confirmMessage, {count:rows.length}, null)
    if (!await confirmIfNeeded(ctx, {...desc, confirmMessage}, {fallbackMessage:'', fallbackTitle:'确认更新'})) return false
    check()
  }

  // prompt 模式：弹窗输入字段值
  if (desc.prompt) {
    if (desc.target === 'selected') {
      notifier.notifyError('prompt 模式不支持 selected target')
      return false
    }
    const row = primary
    if (!row) return false
    const ps = ctx.getPageService()
    if (!ps) return false
    const id = resolveRowId(row, idField)
    if (id === null) {
      notifier.notifyError(`当前行缺少主键字段: ${idField}`)
      return false
    }
    const currentVal = view.fieldAccess(row, desc.prompt.field).read === 'visible' ? view.getEditingRow(id)?.[desc.prompt.field] : undefined
    const defaultVal = typeof currentVal === 'string'
      ? currentVal
      : (typeof currentVal === 'number' ? String(currentVal) : '')
    const promptOpts: { defaultValue: string; placeholder?: string } = { defaultValue: defaultVal }
    if (desc.prompt.placeholder !== undefined) promptOpts.placeholder = desc.prompt.placeholder
    const result = await ps.showPrompt(
      desc.prompt.message ?? `请输入${desc.prompt.field}`,
      desc.prompt.title ?? '编辑',
      promptOpts,
    )
    if (result === null) return false
    check()
    return doUpdate({
      view, ctx, scope, row,
      id,
      patch: { [desc.prompt.field]: result },
      decorator: desc,
      notifier,
      successFallback: '更新成功',
      failureFallback: '更新失败',
    })
  }

  const patch = snapshotPatch(desc)
  if (Object.keys(patch).length === 0) {
    notifier.notify('warning', '缺少 patch/field 配置，无法更新')
    return false
  }

  if (desc.target === 'selected') {
    const selection = capturePatchSelection({view, rows, ctx, decorator: desc})
    let updated = 0
    for (const [index, row] of rows.entries()) {
      if (!matches(currentView(), index) || view.editActionState(row) !== 'enabled'
        || Object.keys(patch).some(field => view.fieldAccess(row, field).write !== 'allowed')) {
        notifier.notify('warning', `已更新 ${updated}/${rows.length} 条记录，目标或权限变化，已停止后续提交`)
        return false
      }
      const id = resolveRowId(row, idField)
      if (id === null) return false
      const r = await view.editRowById(id, deepClone(patch), selection.applied(index)).catch(selection.failed)
      if (!selection.live()) return false
      if (isCrudSuccess(r)) updated += 1
    }
    if (updated > 0) {
      notifier.notify(
        updated === rows.length ? 'success' : 'warning',
        updated === rows.length
          ? interpolate(desc.successMessage ?? '已更新 {count} 条记录', { count: updated }, null)
          : `已更新 ${updated}/${rows.length} 条记录，其余未确认`,
      )
    } else {
      notifier.notify('warning', desc.failureMessage ?? '未更新任何记录')
    }
    return updated === rows.length
  }

  const row = primary
  if (!row) return false
  const id = resolveRowId(row, idField)
  if (id === null) {
    notifier.notifyError(`当前行缺少主键字段: ${idField}`)
    return false
  }
  return doUpdate({
    view, ctx, scope, row,
    id,
    patch,
    decorator: desc,
    notifier,
    successFallback: '更新成功',
    failureFallback: '更新失败：记录不存在或已删除',
  })
}

async function doUpdate(operation: UpdateOperation): Promise<boolean> {
  const { decorator, notifier, successFallback, failureFallback } = operation
  const result = await dispatchSinglePatch(operation)
  if (result === undefined) return false
  if (isCrudSuccess(result)) {
    notifier.notify('success', decorator.successMessage ?? successFallback)
    return true
  }
  notifier.notify(
    'warning',
    isCrudResult(result)
      ? getCrudErrorMessage(result, decorator.failureMessage ?? failureFallback)
      : (decorator.failureMessage ?? failureFallback),
  )
  return false
}

// ── move 执行器（树节点移动） ─────────────────────────────────────────────

function moveKey(value: unknown): string | number {
  if (typeof value === 'string' && value.trim() || typeof value === 'number' && Number.isFinite(value)) return value
  throw Error('移动目标父键缺失或无效')
}

/** 只有显式 null 表示移到根。动态来源必须是本视图原行，字段取值还需可读。 */
function resolveMoveParent(desc: MoveAction, view: DataView, scope: ActionExecutionScope | undefined) {
  if (desc.targetParentSource !== undefined && !['field','scope'].includes(desc.targetParentSource)) {
    throw Error('移动父节点来源无效')
  }
  if (desc.index !== undefined && !Number.isInteger(desc.index)) throw Error('移动位置无效')
  const literal = Object.hasOwn(desc, 'newParentId')
  const scoped = desc.targetParentSource === 'scope' || (desc.targetParentSource === 'field' && scope?.row !== undefined)
  const source = literal ? null : scoped ? resolveDataViewRow(view, scope?.row) : view.currentRow
  if (!literal && !source) throw Error('移动目标父节点来源缺失')
  const field = desc.targetParentSource === 'field' ? desc.targetParentField : view.primaryKey
  if (source && (!field || !Object.hasOwn(source, field)
    || (desc.targetParentSource === 'field' && view.fieldAccess(source, field).read !== 'visible'))) {
    throw Error('移动目标父字段不可用')
  }
  const id = literal && desc.newParentId === null ? null
    : moveKey(literal ? desc.newParentId : source?.[field ?? ''])
  const found: {source: boolean; parent?: DataRow} = {source: !source}
  view.visitRowsDeep(row => {
    if (row === source) found.source = true
    if (id !== null && row[view.primaryKey] === id) {
      if (found.parent && found.parent !== row) throw Error('移动目标父键不唯一')
      found.parent = row
    }
  })
  if (!found.source) throw Error('移动目标父节点来源已失效')
  return {id, source, parent:found.parent, index:desc.index, field, mode:desc.targetParentSource}
}

/** 确认后仍按原视图的原节点、父节点及位置移动。 */
export async function executeMove(
  desc: MoveAction,
  ctx: ActionExecutionContext,
  {scope, confirmed}: RowMutationExecution,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const view = ensureView(desc, ctx, notifier)
  if (!view) return false
  const {primary: row} = resolveActionTargetRows(view, desc.target, scope)
  if (!row) return false
  const matches = captureMutationTarget(desc, view, scope)
  const id = resolveRowId(row, view.primaryKey)
  const parent = resolveMoveParent(desc, view, scope)
  if (id === null || id === parent.id || (confirmed && !confirmed(view))) {
    throw Error('移动原节点或目标父节点无效')
  }
  if (desc.confirmMessage?.trim()) {
    if (!matches(view)) throw Error('移动原节点无效')
    if (!await confirmIfNeeded(ctx, desc, {fallbackMessage:'',fallbackTitle:'确认移动'})) return false
  }
  const current = desc.dataViewKey === undefined ? ctx.getDataSource?.() ?? null : ctx.resolveView(desc.dataViewKey)
  if (ctx.isCurrent?.() === false || !matches(current) || view.editActionState(row) !== 'enabled') throw Error('移动目标或许可已失效')
  if (!await moveForOriginalTarget({view, ctx, desc, scope, row, id, parent})) return false
  notifier.notify('success', desc.successMessage ?? '移动成功')
  return true
}

// ── refresh 执行器 ───────────────────────────────────────────

/**
 * 执行刷新数据视图动作：调用 `view.requestRefresh()`，由视图决定正式查询或本地数据来源。
 * 适用于用户手动刷新或条件变化后需要重新加载的场景。
 */
export async function executeRefresh(
  desc: RefreshAction,
  ctx: ActionExecutionContext,
  confirmed?: (view: DataView | null) => boolean,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const {dataViewKey} = desc
  const view = ensureView(desc, ctx, notifier)
  if (!view || view.destroyed || ctx.isCurrent?.() === false || (confirmed && !confirmed(view))) return false

  const matches = view.captureRefreshTarget()
  const current = () => {
    try {
      return ctx.isCurrent?.() !== false && !view.destroyed && desc.dataViewKey === dataViewKey
        && resolveActionDataCapabilities(dataViewKey,ctx).dataSource === view && matches()
    } catch {return false}
  }
  let result
  try {result = await view.requestRefresh({ defer: false })}
  catch (error) {
    if (!current()) return false
    throw error
  }
  if (!current()) return false
  if (result.refreshStatus !== 'read' || !result.success) {
    throw result.error ?? new Error(result.message ?? '刷新未完成')
  }
  notifier.notify('success', desc.successMessage ?? '刷新完成')
  return true
}

// ── set-field 执行器（静默字段赋值） ────────────────────────────────────

/** 外层确认前固定实际赋值，含对象内部的值。 */
export function captureAssignmentValue(desc: SetFieldAction) {
  const value = deepClone(toRaw(desc.value))
  return () => sameFormValue(value,desc.value)
}

/** 静默字段联动仅允许原视图中本次实际应用的当前行继续后续动作。 */
export async function executeSetField(desc: SetFieldAction, dataSource: DataView | null, ctx: ActionExecutionContext): Promise<boolean> {
  const id = resolveSetFieldRowId(desc, dataSource)
  const row = dataSource?.currentRow
  if (!dataSource || !row || id === null) return false
  const result = await dispatchSinglePatch({
    view: dataSource, ctx, scope: undefined, row, id, decorator: desc,
    patch: { [desc.field]: deepClone(toRaw(desc.value)) },
  })
  return result !== undefined && isCrudSuccess(result)
}

// ── submit-current-form 执行器 ───────────────────────────────────────────

function sameFormValue(original: unknown, current: unknown): boolean {
  if (Object.is(original,current)) return true
  if (original instanceof Date) return current instanceof Date && original.getTime() === current.getTime()
  if (Array.isArray(original)) return Array.isArray(current) && original.length === current.length
    && original.every((value,index) => sameFormValue(value,current[index]))
  if (!isRecord(original) || !isRecord(current) || Object.getPrototypeOf(original) !== Object.prototype
    || Object.getPrototypeOf(current) !== Object.prototype) return false
  return Object.keys(original).length === Object.keys(current).length
    && Object.entries(original).every(([key,value]) => Object.hasOwn(current,key) && sameFormValue(value,current[key]))
}

/** 确认、验证与提交共用第一次捕获的改项，原表单、视图、行或改项变化即失效。 */
export function captureFormSubmission(desc: SubmitCurrentFormAction, view: DataView, scope: ActionExecutionScope | undefined) {
  const original = resolveFormChanges(desc,view,scope)
  if (!original) return null
  const {dataViewKey,idField} = desc
  const primary = view.primaryKey
  const keys = view.effectivePkFields.map(field => ({field,value:original.row[field]}))
  const changes = Object.fromEntries(Object.entries(original.changes).map(([key,value]) => [key,deepClone(toRaw(value))]))
  // 标准字段由 DataView 持有编辑态。表单独立草稿不得覆盖或夹带同键的其他编辑。
  const editing = view.hasEditingChanges(original.id)
  const matchesEditing = () => editing
    ? sameFormValue(changes,view.getEditingPatch(original.id))
    : !view.hasEditingChanges(original.id)
  if (!matchesEditing()) return null
  const matches = (current: DataView | null) => {
    if (current !== view || view.destroyed || !matchesEditing() || desc.dataViewKey !== dataViewKey || desc.idField !== idField
      || view.primaryKey !== primary || view.effectivePkFields.length !== keys.length) return false
    const next = resolveFormChanges(desc,view,scope)
    return next !== null && next.form === original.form && next.row === original.row && next.id === original.id
      && keys.every(({field,value},i) => view.effectivePkFields[i] === field && next.row[field] === value)
      && sameFormValue(changes,next.changes)
  }
  return {matches, changes, editing, id:original.id, form:original.form}
}

/** 确认和异步校验通过后，仅按原键提交通过复核的改项。 */
export async function executeSubmitCurrentForm(
  desc: SubmitCurrentFormAction,
  ctx: ActionExecutionContext,
  {scope,confirmed}: RowMutationExecution,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const dataSource = ensureView(desc,ctx,notifier)
  if (!dataSource) return false
  const submission = captureFormSubmission(desc,dataSource,scope)
  if (!submission || (confirmed && !confirmed(dataSource))) throw Error('表单确认目标已失效')
  const currentView = () => desc.dataViewKey === undefined ? ctx.getDataSource?.() ?? null : ctx.resolveView(desc.dataViewKey)
  const check = () => {
    if (ctx.isCurrent?.() === false || !submission.matches(currentView())) throw Error('表单原行、改项或权限已变化，请重新校验')
  }
  if (desc.confirmMessage?.trim()) {
    if (!await confirmIfNeeded(ctx,desc,{fallbackMessage:'',fallbackTitle:'确认提交'})) return false
    check()
  }
  if (submission.form.validate && !await submission.form.validate()) {
    notifier.notify('warning', desc.validateMessage ?? '请先修正表单校验错误')
    return false
  }
  check()
  const failure = desc.failureMessage ?? '保存失败'
  if (submission.editing) {
    const result = await dataSource.applyEditingRows([submission.id])
    if (ctx.isCurrent?.() === false) return false
    if (!result.success || result.data?.appliedCount !== 1 || result.data.failedCount !== 0) {
      if (submission.matches(currentView())) notifier.notify('warning', result.data?.failedErrors[String(submission.id)] ?? failure)
      return false
    }
    // 业务结果属于原次应用。界面续办还要求原表单持有此次实际应用的新行。
    if (scope?.formApi !== submission.form || dataSource.destroyed || currentView() !== dataSource) return false
    const row = submission.form.getCurrentRow()
    if (!row || !result.data.isAppliedRowCurrent?.(submission.id,row)) return false
  } else {
    let applied: DataRow | undefined
    const result = await dataSource.editRowById(submission.id, submission.changes, row => { applied = row })
    if (ctx.isCurrent?.() === false) return false
    if (!isCrudSuccess(result)) {
      if (!submission.matches(currentView())) return false
      notifier.notify('warning', isCrudResult(result) ? getCrudErrorMessage(result, failure) : failure)
      return false
    }
    if (!applied || scope?.formApi !== submission.form || dataSource.destroyed || currentView() !== dataSource
      || submission.form.getCurrentRow() !== applied || dataSource.hasEditingChanges(submission.id)) return false
    const draft = submission.form.getFormData()
    if (!Object.entries(submission.changes).every(([field,value]) => sameFormValue(value,draft[field]))) return false
  }
  notifier.notify('success', desc.successMessage ?? '已应用表单改动')
  return true
}

function createAutoRequestId(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export async function executeSaveDataSet(
  desc: SaveDataSetAction,
  ctx: ActionExecutionContext,
  matchesSave?: (owner: DataSetContract, options: DataSetSaveChangesOptions) => boolean,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const scenarioId = desc.scenarioId
  if (!scenarioId.trim()) throw new Error('save-dataset 必须指定场景 scenarioId')
  const dataSet = ctx.getDataSet(scenarioId)
  if (!dataSet) {
    notifier.notify('warning', desc.emptyMessage ?? 'DataSet 未就绪')
    return false
  }

  const options = saveOptions(desc)
  if (matchesSave && !matchesSave(dataSet,options)) throw Error('原保存范围或草稿已变化，请重新确认')

  // Capture the same target instances and row range before awaiting the receipt.
  // An omitted viewId selects default, as in DataSet.saveChanges; other drafts do not affect this action.
  const targets: Array<{view: DataView; ids?: Array<string | number>}> = []
  if (options.views === undefined) {
    for (const table of Object.values(dataSet.tables)) {
      for (const view of Object.values(table.views)) targets.push({view})
    }
  } else {
    for (const selector of options.views) {
      const view = dataSet.getView(selector.tableName, selector.viewId ?? 'default')
      if (view) targets.push({view, ...(selector.ids === undefined ? {} : {ids: selector.ids})})
    }
  }

  const originalViews = new Set(targets.map(({view}) => view))
  const hasUnconfirmed = () => targets.some(({view}) => view.hasUnconfirmedSave)
  const recovering = hasUnconfirmed() // 原提交核验成功后标记会清除，须在派发前记录。
  const confirmedViews = captureSaveJournal(dataSet, originalViews)
  const pendingMessage = '目标范围仍有提交结果待核验，请先核验原提交，勿重复提交'
  let scopeChanged = false
  const invalidateScope = () => {scopeChanged = true}
  const isOriginalOwner = () => {
    if (scopeChanged || dataSet.destroyed || ctx.isCurrent?.() === false) return false
    for (const view of originalViews) {
      if (view.destroyed || dataSet.getView(view.tableName, view.viewId) !== view) return false
      try {view.dataSet?.formalQueryGuard?.()} catch {return false}
    }
    try {return ctx.getDataSet(scenarioId) === dataSet} catch {return false}
  }
  for (const view of originalViews) view.events.on('configChanged', invalidateScope)
  let result
  try {
    // 已确认新增的恢复单位是原查询视图。只读回原权限，不重投新增，也不顺带提交后来的编辑。
    const pending = [...originalViews].filter(view => view.hasPendingSavedRowPermissions)
    if (pending.length && !recovering) {
      for (const view of pending) {
        if (!isOriginalOwner()) return false
        try {
          await view.refreshSavedRowPermissions()
          if (!isOriginalOwner()) return false
          if (view.hasPendingSavedRowPermissions) {
            notifier.notify('warning', '新增行已保存，原行权限尚未完整回读')
            return false
          }
        } catch (error) {
          if (isOriginalOwner()) notifier.notify('warning', `新增行已保存，原行权限回读失败，请重试回读。${error instanceof Error ? error.message : ''}`)
          return false
        }
      }
      if (isOriginalOwner()) notifier.notify('info', '已回读新增行权限，本次未提交修改')
      return false
    }
    if (desc.requestId === undefined && desc.requestIdStrategy === 'auto') options.transaction = {requestId:createAutoRequestId()}
    result = await dataSet.saveChanges(options)
  } catch (error) {
    if (!isOriginalOwner()) return false
    if (hasUnconfirmed()) {
      notifier.notify('warning', error instanceof Error ? `${pendingMessage}：${error.message}` : pendingMessage)
      return false
    }
    throw error
  } finally {
    for (const view of originalViews) view.events.off('configChanged', invalidateScope)
  }
  if (!isOriginalOwner()) return false
  const receipt = result.data
  const confirmed = receipt ? receipt.createdCount + receipt.savedCount + receipt.deletedCount : 0
  const prefix = confirmed > 0 ? `已确认 ${confirmed} 条变更，` : ''
  if (hasUnconfirmed()) {
    const detail = result.success ? undefined : result.error?.message ?? result.message
    notifier.notify('warning', prefix + pendingMessage + (detail ? `：${detail}` : ''))
    return false
  }
  if (result.success && (!receipt || !matchesSuccessfulSave(receipt, originalViews, confirmedViews()))) {
    notifier.notify('warning', `${receipt ? '保存分项回执与目标或汇总不一致' : '缺少保存明细回执'}，${pendingMessage}`)
    return false
  }
  if (result.success && receipt?.failedCount === 0 && receipt.failedEditingRows === 0) {
    if (targets.some(({view}) => view.hasPendingSavedRowPermissions)) {
      notifier.notify('warning', '新增行已保存，原行权限待回读。再次执行保存只会回读，不会重复提交')
      return false
    }
    const hasRemainingChanges = targets.some(({view, ids}) => ids === undefined
      ? view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges()
      : ids.some(id => view.dirtyTracking.hasPendingChanges(id) || view.hasEditingChanges(id)))
    if (confirmed === 0) {
      if (hasRemainingChanges) notifier.notify('warning', '本轮未提交，目标范围仍有修改待保存')
      else notifier.notify('info', desc.emptyMessage ?? '本轮未提交更改')
      return false
    }
    if (receipt.followUpError) {
      notifier.notify('warning', `${recovering ? '已核验原提交' : '本轮保存已确认'}，后续处理失败：${receipt.followUpError.message}`)
      return false
    }
    if (hasRemainingChanges) {
      notifier.notify('warning', recovering ? '本次只核验了原提交，新修改仍待保存' : '本轮保存已确认，目标范围仍有修改待保存')
      return false
    }
    notifier.notify('success', desc.successMessage ?? (recovering ? '已核验原提交，本次未重复提交' : result.message ?? '保存成功'))
    return true
  }
  const details = []
  if (receipt?.failedEditingRows) details.push(`编辑失败 ${receipt.failedEditingRows} 行`)
  if (receipt?.failedCount) details.push(`保存失败 ${receipt.failedCount} 条`)
  const message = desc.failureMessage ?? result.error?.message ?? result.message
  if (message) details.push(message)
  const status = confirmed > 0 ? `${prefix}其他变更未全部确认` : '保存失败'
  notifier.notify('warning', details.length ? `${status}：${details.join('，')}` : status)
  return false
}

export function executeDiscardChanges(
  desc: DiscardChangesAction,
  ctx: ActionExecutionContext,
  confirmed?: (view: DataView | null) => boolean,
): boolean {
  const notifier = createActionNotifier(ctx, desc)
  const { dataSource } = resolveActionDataCapabilities(desc.dataViewKey, ctx)
  const blocked = dataSource && discardBlockReason(dataSource)
  if (!dataSource || blocked) {
    notifier.notify('warning', blocked ?? desc.emptyMessage ?? '数据视图未就绪')
    return false
  }
  if (confirmed && !confirmed(dataSource)) throw Error('原撤销范围已变化，请重新确认')
  const currentRow=desc.target==='current'?dataSource.currentRow:null
  const currentKey=currentRow===null?undefined:dataSource.getPkKey(currentRow)
  if (desc.target === 'current' && currentKey === undefined) {
    notifier.notify('warning', desc.emptyMessage ?? '请先选择当前行')
    return false
  }
  // 当前行缺键已在上方拒绝，只有全视图撤销可省略键集。
  const discarded = dataSource.discardPendingChanges(currentKey === undefined ? undefined : [currentKey])
  notifier.notify('success', desc.successMessage ?? (discarded > 0 ? '已取消本次修改' : '当前没有待取消修改'))
  return discarded > 0
}

function saveOptions(desc: SaveDataSetAction): DataSetSaveChangesOptions {
  const options: DataSetSaveChangesOptions = {}
  if (desc.mode !== undefined) options.mode = desc.mode
  if (desc.applyEditingRows !== undefined) options.applyEditingRows = desc.applyEditingRows
  if (desc.views !== undefined) options.views = desc.views.map(selector => ({...selector,
    ...(selector.ids === undefined ? {} : {ids: [...selector.ids]}),
  }))
  if (desc.requestId !== undefined) options.transaction = {requestId:desc.requestId}
  return options
}

/** 只在实际派发时生成自动请求键，确认期间固定策略、空间和草稿。 */
export function captureSaveAction(desc: SaveDataSetAction, ctx: ActionExecutionContext) {
  const {scenarioId,requestIdStrategy} = desc
  const original = ctx.getDataSet(scenarioId)
  if (!original) throw Error('保存空间未就绪')
  const matches = original.captureSaveTarget(saveOptions(desc))
  return (owner: DataSetContract, options: DataSetSaveChangesOptions) => owner === original && desc.scenarioId === scenarioId
    && desc.requestIdStrategy === requestIdStrategy && matches(options)
}

/** 仅核对本次写入字段。不可读的原值不进入快照，其他字段的本地编辑不阻断当前动作。 */
function capturePatchFields(view: DataView, row: DataRow, fields: string[]) {
  if (!fields.length) return () => true
  const key = view.getPkKey(row)
  if (key === undefined) return () => false
  const snapshot = () => {
    const draft = view.getEditingPatch(key)
    return fields.map(field => {
      const read = view.fieldAccess(row, field).read
      return {
        read,
        ...(read === 'visible' && Object.hasOwn(row, field) ? {value: toRaw(row[field])} : {}),
        ...(draft && Object.hasOwn(draft, field) ? {draft: toRaw(draft[field])} : {}),
      }
    })
  }
  const original = deepClone(snapshot())
  return () => sameFormValue(original, snapshot())
}
