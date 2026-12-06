/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-receipt-delegate
 * 职责：校验查询保存回执与提交的对应关系，并把已确认回执接纳回本视图（行、基线、选择、编辑覆盖）。
 * 边界：不派发保存、不决定未确认状态；对 DataView 共享私有状态的写入只经宿主的窄写入方法。
 */

import { dataViewRowFromRecord } from '../../data-view/data-view-rows'
import type { CrudResult, DataRow } from '../../types'
import type { DataViewQuerySaveAcceptance } from '../../data-view/data-view-query-save-types'
import type { SaveChangesData } from '../crud/dirty-tracking-delegate'
import type { QuerySaveCaptureDelegate } from './query-save-capture-delegate'
import type { QuerySaveHost } from './query-save-host'

/** 查询保存回执的校验与接纳委托。 */
export class QuerySaveReceiptDelegate {
  constructor(private readonly host: QuerySaveHost, private readonly capture: QuerySaveCaptureDelegate) {}

  validateQuerySaveReceipt(command: DataViewQuerySaveAcceptance): void {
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
        const key = this.capture.querySaveKey(context, row)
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
      if (retainedKeys.has(this.capture.querySaveKey(context, row)) || this.host.getRows().some(current =>
        this.host.getPkKey(current) === acceptedId && this.host.getPkKey(current) !== submitted?.id)) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执正式主键与保留行或其他本地行冲突')
      }
      if (submitted !== undefined && this.host.hasExplicitNewRowId(submitted.id) && acceptedId !== submitted.id) {
        throw new Error('DATA_VIEW_SAVE_RECEIPT_IDENTITY: 显式正式身份不能被保存回执改写')
      }
      for(const field of receipt.deferredAddedFields?.[index]??[]){
        if(typeof field!=='string'||field.startsWith('_')||!submitted||!this.host.getColumn(field)||!Object.hasOwn(accepted,field)){
          throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增延迟字段无效')
        }
      }
    }
    receipt.deferredChangedFields?.forEach((fields,index)=>{
      const accepted=receipt.changed[index],submitted=changed[index]
      const changedFields=new Set(receipt.changedFields[index])
      for(const field of fields){
        if(typeof field!=='string'||field.startsWith('_')||!this.host.getColumn(field)||!changedFields.has(field)||!submitted||!accepted){
          throw new Error('DATA_VIEW_SAVE_RECEIPT: 更新延迟字段无效')
        }
      }
    })
    }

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
      const effective=this.host.getEditingRow(submitted.id)??current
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
      const effective=current===null?submitted.row:this.host.getEditingRow(submitted.id)??current
      const deferred=deferredFields.flatMap(field=>!this.capture.sameQuerySaveValue(effective[field],accepted[field])
        ?[{field,value:structuredClone(effective[field])}]:[])
      const row = dataViewRowFromRecord(structuredClone(accepted))
      this.host.applyComputedColumns([row])
      const nextId = this.host.getPkKey(row)
      if (nextId === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 新增回执缺少本地可定位的正式主键')
      if (this.host.hasExplicitNewRowId(submitted.id) && nextId !== submitted.id) {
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
    return { success: true, message: this.host.dirtyTracking().hasPendingChanges() || this.host.hasEditingChanges()
      ? '已接纳保存回执，仍有未保存变更' : '已接纳保存回执', data }
  }
}
