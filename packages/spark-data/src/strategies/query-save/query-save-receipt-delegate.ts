/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-receipt-delegate
 * 职责：校验查询保存回执与提交的对应关系，并把已确认回执接纳回本视图（行、基线、选择、编辑覆盖）。
 * 边界：不派发保存、不决定未确认状态；对 DataView 共享私有状态的写入只经宿主的窄写入方法。
 * AI用途：核对回执行与提交行的对应关系，检查接纳结果时如何保留提交后的编辑。
 */

import { isSaveReceiptKey } from '../../query/query-save-value'
import { dataViewRowFromRecord } from '../../data-view/data-view-rows'
import type { CrudResult, DataRow } from '../../types'
import type { DataViewQuerySaveAcceptance } from '../../data-view/data-view-query-save-types'
import type { SaveChangesData } from '../crud/dirty-tracking-delegate'
import type { QuerySaveCaptureDelegate } from './query-save-capture-delegate'
import type { QuerySaveHost } from './query-save-host'
import { rememberDetachedCreateDraft } from './detached-create-drafts'

/** 查询保存回执的校验与接纳委托。 */
export class QuerySaveReceiptDelegate {
  /** 配对原视图与其捕获委托，依据相同的行身份和基线校验回执。 */
  constructor(private readonly host: QuerySaveHost, private readonly capture: QuerySaveCaptureDelegate) {}

  /** 对照原提交逐项检查回执。 */
  validateQuerySaveReceipt(command: DataViewQuerySaveAcceptance, detached = false): void {
    const { identity, context, added, changed, deleted, receipt } = command
    receipt.assertAcceptance?.()
    receipt.context.assertIdentity(identity)
    if (receipt.added.length !== added.length || receipt.changed.length !== changed.length
      || receipt.deleted.length !== deleted.length || !Array.isArray(receipt.changedFields)
      || receipt.changedFields.length !== changed.length
      || receipt.deferredAddedFields!==undefined&&(receipt.deferredAddedFields.length!==added.length
        ||receipt.deferredAddedFields.some(fields=>!Array.isArray(fields)))
      || receipt.deferredChangedFields!==undefined&&(receipt.deferredChangedFields.length!==changed.length
        ||receipt.deferredChangedFields.some(fields=>!Array.isArray(fields)))
      || Array.from(receipt.changedFields).some(fields => !Array.isArray(fields)
        || Array.from(fields).some(field => typeof field !== 'string'))) {
      throw new Error('DATA_VIEW_SAVE_RECEIPT: 动作回执不完整')
    }
    for (const [rows, submitted] of [[receipt.changed, changed], [receipt.deleted, deleted]] as const) {
      const expected = new Set(submitted.map(item => this.capture.querySaveKey(context, item.row)))
      const accepted = new Set<string>()
      for (const row of rows) {
        const raw = context.rowKey(row)
        if (!isSaveReceiptKey(raw)) throw new Error('DATA_VIEW_SAVE_RECEIPT: 原行回执主键无效')
        const key = String(raw).trim()
        if (!key || !expected.has(key) || accepted.has(key)) {
          throw new Error('DATA_VIEW_SAVE_RECEIPT: 行身份重复或不属于提交')
        }
        accepted.add(key)
      }
      if (expected.size !== submitted.length || accepted.size !== expected.size) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT: 行身份未完整覆盖提交')
      }
    }
    const addedIds = new Set<string | number>()
    const deletedKeys = new Set(deleted.map(item => this.capture.querySaveKey(context, item.row)))
    const retainedKeys = new Set(context.rows.map(row => this.capture.querySaveKey(context, row)).filter(key => !deletedKeys.has(key)))
    for (const [index, accepted] of receipt.added.entries()) {
      const row = dataViewRowFromRecord(structuredClone(accepted))
      this.host.applyComputedColumns([row])
      const acceptedId = this.host.getPkKey(row)
      if (acceptedId === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执缺少本地可定位的正式主键')
      if (addedIds.has(acceptedId)) throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执正式主键重复')
      addedIds.add(acceptedId)
      const submitted = added[index]
      if (retainedKeys.has(this.capture.querySaveKey(context, row)) || !detached && this.host.getRows().some(current =>
        this.host.getPkKey(current) === acceptedId && this.host.getPkKey(current) !== submitted?.id)) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执正式主键与保留行或其他本地行冲突')
      }
      if (submitted !== undefined && command.originalDraft.created.get(submitted.id)?.explicitId && acceptedId !== submitted.id) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT_IDENTITY: 显式正式身份不能被保存回执改写')
      }
      for(const field of receipt.deferredAddedFields?.[index]??[]){
        if(typeof field!=='string'||field.startsWith('_')||!submitted||!this.host.getView().getColumn(field)||!Object.hasOwn(accepted,field)){
          throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增延迟字段无效')
        }
      }
    }
    receipt.deferredChangedFields?.forEach((fields,index)=>{
      const accepted=receipt.changed[index],submitted=changed[index]
      const changedFields=new Set(receipt.changedFields[index])
      for(const field of fields){
        if(typeof field!=='string'||field.startsWith('_')||!this.host.getView().getColumn(field)||!changedFields.has(field)||!submitted||!accepted){
          throw new Error('DATA_VIEW_SAVE_RECEIPT: 更新延迟字段无效')
        }
      }
    })
    }

  /** 原查询过期时先确认回执及正式键，视图草稿由独立步骤处理。 */
  confirmDetachedQuerySaveReceipt(command: DataViewQuerySaveAcceptance): CrudResult<SaveChangesData> {
    const {receipt, identity} = command
    receipt.assertAcceptance?.()
    receipt.context.assertIdentity(identity)
    const createdIdentities = command.added.map((item, index) => {
      const accepted = receipt.added[index]
      if (!accepted) throw Error('DATA_VIEW_SAVE_RECEIPT: 新增行未对应提交')
      const savedId = this.host.getPkKey(dataViewRowFromRecord(structuredClone(accepted)))
      if (savedId === undefined) throw Error('DATA_VIEW_SAVE_RECEIPT: 新增回执缺少正式主键')
      return {submittedId: item.id, savedId}
    })
    return {success: true, message: '原保存已确认，查询结果已过期', data: {
      createdCount: receipt.added.length, createdIdentities, savedCount: receipt.changed.length, deletedCount: receipt.deleted.length,
      failedCount: 0, failedIds: [], failedErrors: {},
    }}
  }

  /** 保留晚到本地修改及明确删除意图；正式行和权限仍由下一次原查询提供。 */
  retireDetachedSaveDrafts(command: DataViewQuerySaveAcceptance, confirmed: SaveChangesData | undefined): void {
    const {context, receipt, executor, identity, originalDraft} = command, tracking = this.host.dirtyTracking()
    const edits = this.host.editingRows(), view = this.host.getView()
    for (const item of command.changed) {
      const row = this.host.getRowById(item.id)
      const accepted = receipt.changed.find(candidate => this.capture.querySaveKey(context, candidate) === this.capture.querySaveKey(context, item.row))
      if (row && accepted && (!this.capture.querySaveHasChanges(row, item.row, context) || !this.capture.querySaveHasChanges(row, accepted, context))) {
        tracking.clearDirty(item.id)
      }
    }
    for (const item of command.deleted) {
      if (tracking.getPendingDeleteSnapshot(item.id) === originalDraft.deleted.get(item.id)) tracking.cancelDelete(item.id)
    }
    for (const [index, item] of command.added.entries()) {
      const accepted = receipt.added[index]
      const id = confirmed?.createdIdentities?.[index]?.savedId
      if (!accepted || id === undefined) throw Error('DATA_VIEW_SAVE_RECEIPT: 原新增行未对应已确认的正式键')
      const original = originalDraft.created.get(item.id)?.row, current = tracking.getPendingCreateSnapshot(item.id)
      if (!original || current && current !== original) continue
      const refreshIdentity = originalDraft.refreshIdentity
      const assertOrigin = () => {
        if (this.host.getQueryExecutor() !== executor) throw Error('DATA_VIEW_SAVE_OWNER: 原新增来源已变化')
        receipt.context.assertIdentity(identity)
      }
      const effective = edits.getEditingRow(item.id)
      const deferred = receipt.deferredAddedFields?.[index] ?? []
      const patch = effective && Object.fromEntries(Object.entries(this.host.stripComputedColumns(effective)).filter(([field, value]) =>
        field !== '_pk' && !field.startsWith('lingma_sys_') && !this.host.getEffectivePkFields().includes(field)
        && !this.capture.sameQuerySaveValue(value, deferred.includes(field) ? accepted[field] : item.row[field])))
      if (refreshIdentity) {
        const draft = {id, refreshIdentity, assertOrigin, ...(originalDraft.readback ? {readback: originalDraft.readback} : {})}
        if (!current && tracking.wasPendingCreateRemoved(original)) {
          rememberDetachedCreateDraft(view, {...draft, change: {action: 'remove'}})
        } else if (current && patch && Object.keys(patch).length) {
          rememberDetachedCreateDraft(view, {...draft, change: {action: 'edit', patch: structuredClone(patch)}})
        }
      }
      if (current && (refreshIdentity || !patch || Object.keys(patch).length === 0)) {
        tracking.cancelCreate(item.id)
        edits.removeEditingStateForId(item.id)
        this.host.forgetExplicitNewRowId(item.id)
        this.host.forgetChildCreateParent(item.id)
      }
    }
  }

  /** 采纳已核验的回执并更新本地状态。 */
  acceptQuerySaveReceipt(command: DataViewQuerySaveAcceptance): CrudResult<SaveChangesData> {
    const { context, added, changed, deleted, receipt } = command
    receipt.assertAcceptance?.()
    this.host.acceptReceiptContext(receipt.context)
    this.host.rebuildColumnMap()
    receipt.changed.forEach((accepted, index) => {
      const submitted = changed.find(item => this.capture.querySaveKey(context, item.row) === this.capture.querySaveKey(context, accepted))
      if (submitted === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 更新身份不属于提交行')
      const current = this.host.getRowById(submitted.id)
      if (current === null) return
      const deferredFields=receipt.deferredChangedFields?.[index]??[]
      const effective=this.host.editingRows().getEditingRow(submitted.id)??current
      const deferred=deferredFields.flatMap(field=>!this.capture.sameQuerySaveValue(effective[field],accepted[field])
        ?[{field,value:structuredClone(effective[field])}]:[])
      const patch: DataRow = {}
      for (const field of receipt.changedFields[index] ?? []) {
        if (field === '_pk' || this.host.getComputedColumnNames().has(field) || this.host.getEffectivePkFields().includes(field)) continue
        if(deferredFields.includes(field)||this.capture.sameQuerySaveValue(current[field],submitted.row[field]))patch[field]=accepted[field]
      }
      this.host.updateRowById(submitted.id, structuredClone(patch))
      this.capture.rebaseQuerySaveDirty(submitted.id, accepted)
      if(deferred.length) this.host.editingRows().setEditingOriginalRow(submitted.id, dataViewRowFromRecord(structuredClone(accepted)))
      for(const item of deferred)this.host.updateEditingValue(submitted.id,item.field,item.value)
    })
    receipt.deleted.forEach(accepted => {
      const submitted = deleted.find(item => this.capture.querySaveKey(context, item.row) === this.capture.querySaveKey(context, accepted))
      if (submitted === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 删除身份不属于提交行')
      this.host.dirtyTracking().cancelDelete(submitted.id)
      const restored = this.host.getRowById(submitted.id)
      if (restored !== null) this.host.dirtyTracking().trackCreate(submitted.id, restored)
    })
    const createdIdentities: Array<NonNullable<SaveChangesData['createdIdentities']>[number]> = []
    receipt.added.forEach((accepted, index) => {
      const submitted = added[index]
      if (submitted === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增行未对应提交')
      const current = this.host.getRowById(submitted.id)
      const deferredFields=receipt.deferredAddedFields?.[index]??[]
      const effective=current===null?submitted.row:this.host.editingRows().getEditingRow(submitted.id)??current
      const deferred=deferredFields.flatMap(field=>!this.capture.sameQuerySaveValue(effective[field],accepted[field])
        ?[{field,value:structuredClone(effective[field])}]:[])
      const row = dataViewRowFromRecord(structuredClone(accepted))
      this.host.applyComputedColumns([row])
      const nextId = this.host.getPkKey(row)
      if (nextId === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执缺少本地可定位的正式主键')
      if (command.originalDraft.created.get(submitted.id)?.explicitId && nextId !== submitted.id) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT_IDENTITY: 显式正式身份不能被保存回执改写')
      }
      createdIdentities.push({submittedId: submitted.id, savedId: nextId})
      this.host.forgetExplicitNewRowId(submitted.id)
      this.host.forgetChildCreateParent(submitted.id)
      this.host.dirtyTracking().cancelCreate(submitted.id)
      if (current === null) {
        if (!command.recovered) this.host.dirtyTracking().trackDelete(nextId, row)
        return
      }
      for (const [field, value] of Object.entries(this.host.stripComputedColumns(current))) {
        if (!this.host.getEffectivePkFields().includes(field) && !this.capture.sameQuerySaveValue(value, submitted.row[field])) row[field] = value
      }
      const currentId = this.host.getCurrentRowId()
      const selectedIds = [...this.host.getSelectedRowIds()]
      this.host.deleteRowById(submitted.id)
      this.host.appendRow(row)
      if (currentId === submitted.id) this.host.setCurrentRowId(nextId)
      this.host.setSelectedRowIds(selectedIds.map(id => id === submitted.id ? nextId : id))
      this.host.editingRows().rekeyEditingState(submitted.id, nextId, accepted)
      this.capture.rebaseQuerySaveDirty(nextId, accepted)
      if(deferred.length) this.host.editingRows().setEditingOriginalRow(nextId, dataViewRowFromRecord(structuredClone(accepted)))
      for(const item of deferred)this.host.updateEditingValue(nextId,item.field,item.value)
    })
    this.host.setTotal(receipt.context.total)
    this.host.emitRowsChanged()
    const data: SaveChangesData = { createdCount: receipt.added.length, createdIdentities, savedCount: receipt.changed.length,
      deletedCount: receipt.deleted.length, failedCount: 0, failedIds: [], failedErrors: {} }
    return { success: true, message: this.host.dirtyTracking().hasPendingChanges() || this.host.editingRows().hasEditingChanges()
      ? '已接纳保存回执，仍有未保存变更' : '已接纳保存回执', data }
  }
}
