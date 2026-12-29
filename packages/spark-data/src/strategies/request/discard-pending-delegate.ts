/**
 * @module @spark-appworks/spark-data:strategies/request/discard-pending-delegate
 * 职责：丢弃 query-backed 视图的待提交本地状态：按原查询基线恢复被修改行、移除待新增行、还原待删除行，并清理编辑覆盖与新增身份登记。
 * 边界：无状态；查询 owner、结果与原行均归 DataView，只经 DiscardPendingHost 读取，本委托不写入任何共享私有状态。
 * AI用途：检查丢弃本地修改时如何按原基线恢复行集。
 */

import { DataFieldMember, type DataFieldMemberRef } from '../../core/data-field-member'
import type { DataView } from '../../data-view/data-view'
import { dataViewRowFromRecord } from '../../data-view/data-view-rows'
import type { DataViewQueryResult, DataViewQueryRow } from '../../data-view/data-view-query-save-types'
import { RequestState } from '../../types'
import type { DataRow } from '../../types'
import type { DirtyTrackingDelegate } from '../crud/dirty-tracking-delegate'
import type { EditingRowsDelegate } from '../editing/editing-rows-delegate'
import { captureDetachedCreateDrafts, discardDetachedCreateDrafts, hasDetachedCreateDrafts } from '../query-save/detached-create-drafts'

/**
 * 丢弃宿主：由 DataView 的懒 getter 以闭包对象构造，每个视图一份。
 * 只读取共享私有状态，不写入；行替换、编辑态清理与新增登记清理沿 DataView 既有入口。
 */
type DiscardPendingHost = Readonly<{
  /** 视图自身；委托只经它访问公开成员（events、mutation、hasUnconfirmedSave 等）。 */
  readonly getView: () => DataView
  /** 核对视图生命周期，实例已释放则中止。 */
  readonly checkDestroyed: () => void
  /** 对应 `#queryExecutor` 是否存在；丢弃只需要“有原 owner”，不使用 owner 本身。 */
  readonly hasQueryExecutor: () => boolean
  /** 对应 currentQueryResult：校验结果身份后返回当前结果。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 对应 `_dirtyTrackingDelegate?.hasPendingChanges()`：委托未创建时为 undefined，不为此装配委托。 */
  readonly hasPendingTrackedChanges: () => boolean | undefined
  /** 对应 `_mutatingCount`。 */
  readonly getMutatingCount: () => number
  /** 保存尚在编辑的行及其补丁。 */
  readonly editingRows: () => EditingRowsDelegate
  /** 跟踪基线与当前修改间的差异。 */
  readonly dirtyTracking: () => DirtyTrackingDelegate
  /** 按列声明更新行内计算值。 */
  readonly applyComputedColumns: (rows: DataRow[]) => void
  /** 撤销新行时清除显式身份记录。 */
  readonly forgetExplicitNewRowId: (id: string | number) => void
  /** 清除子行对应的新增父行依据。 */
  readonly forgetChildCreateParent: (id: string | number) => void
  /** 从当前行集同步树管理器。 */
  readonly syncTreeManagerFromRows: () => void
  /** 发布本次编辑状态变化。 */
  readonly emitEditingChanged: () => void
}>

/** 待提交修改丢弃委托；不含状态。 */
export class DiscardPendingDelegate {
  /** 绑定持有查询基线及待提交修改的视图宿主。 */
  constructor(private readonly host: DiscardPendingHost) {}

  private get view(): DataView { return this.host.getView() }

  /** 捕获一次字段撤回。只认原查询及同一行草稿，不用当前选项重建原值。 */
  captureField(id:string|number, target:string|DataFieldMemberRef): (()=>void)|undefined {
    const view=this.view
    if(view.destroyed||view.requestState!==RequestState.Loaded||!this.host.hasQueryExecutor())return undefined
    const field=typeof target==='string'?target:target.field
    const column=view.getColumn(field)
    if(!column||column.isComputed||column.computeExpression||field.startsWith('lingma_sys_')||
      view.effectivePkFields.includes(field)) return undefined
    const tracking=this.host.dirtyTracking(), editing=this.host.editingRows()
    const added=tracking.isPendingCreate(id)
    const diff=tracking.getOriginal(id), patch=editing.getEditingPatchIdentity(id)
    if(!added&&!diff&&!patch) return undefined
    const rows=view.rows.filter(row=>view.getPkKey(row)===id),row=rows[0]
    if(!row||rows.length!==1)return undefined
    const allowed=()=>{
      if(view.mutating||view.hasUnconfirmedSave||tracking.isPendingDelete(id)||
        added!==tracking.isPendingCreate(id))return false
      const access=added?view.newRowFieldAccess(field):view.fieldAccess(row,field)
      return access.read==='visible'&&access.write==='allowed'&&
        (added?view.addActionState():view.editActionState(row))==='enabled'
    }
    if(!allowed())return undefined
    const baseline=added?tracking.getPendingCreateSnapshot(id):diff??row
    if(!baseline||(!added&&(!Object.hasOwn(row,field)||!Object.hasOwn(baseline,field))))return undefined
    const original=baseline[field], staged=row[field], current=patch&&Object.hasOwn(patch,field)?patch[field]:staged
    if(Object.is(original,staged)&&Object.is(staged,current))return undefined
    const restore=(value:unknown)=>{
      if(typeof target==='string'||Object.is(value,original))return original
      const merged=DataFieldMember.merge(value,{...target,value:DataFieldMember.read(original,target)})
      return DataFieldMember.equivalent(merged,original,target.format)?original:merged
    }
    const restored=restore(staged)
    let next=Object.is(current,staged)?restored:restore(current)
    if(typeof target!=='string'&&DataFieldMember.equivalent(next,restored,target.format))next=restored
    const changeRow=!Object.is(staged,restored)
    if(!changeRow&&Object.is(current,next))return undefined
    const confirmQuery=view.captureReadResult(), confirmDraft=this.captureTarget(id)
    let used=false
    return ()=>{
      confirmQuery()
      editing.assertEditingApplyIdle([id])
      if(used||!confirmDraft()||!allowed()||view.rows.find(candidate=>view.getPkKey(candidate)===id)!==row)
        throw Error('DATA_VIEW_DISCARD_STALE: 原字段或草稿已变化，请重新确认')
      used=true
      if(!changeRow){
        view.updateEditingValue(id,field,next)
        return
      }
      // 在行更新通知之前同时恢复暂存基线与编辑覆盖，避免一次撤回清掉其他字段或被当成一次新修改。
      const rest={...patch}
      if(Object.is(next,restored))Reflect.deleteProperty(rest,field)
      else rest[field]=next
      const overlay=Object.keys(rest).length?rest:undefined
      let restoredRow:DataRow|undefined
      const updated=view.mutation.updateRowById(id,{[field]:restored},applied=>{
        restoredRow=applied
        if(diff&&!Object.keys(tracking.getDiff(id,applied)).length)tracking.clearDirty(id)
        editing.replaceQueryDraft(id,{patch:overlay,original:overlay?{...applied}:undefined})
      })
      if(!updated)throw Error('DATA_VIEW_DISCARD_STALE: 原字段所在行已失效')
      if(view.destroyed)return
      this.host.syncTreeManagerFromRows()
      // 行事件可能已经启动新编辑或切换查询，不能再通知旧字段值。
      if(editing.getEditingPatchIdentity(id)!==overlay||view.requestState!==RequestState.Loaded||
        view.rows.find(candidate=>view.getPkKey(candidate)===id)!==restoredRow)return
      const editingRow=editing.getEditingRow(id)
      if(!editingRow||!Object.is(editingRow[field],next))return
      view.events.emit('editingFieldChanged',{tableName:view.tableName,viewId:view.viewId,rowId:id,field,
        previousValue:current,nextValue:next,editingRow,patch:{...overlay}})
      this.host.emitEditingChanged()
    }
  }

  /** 保存核验与撤销共用原行的编辑、增删及修改身份。 */
  captureRowIdentity(id: string | number, includeEditing: boolean, getRow: () => DataRow | undefined | null): () => boolean {
    const tracking = this.host.dirtyTracking()
    const delegate = this.host.editingRows()
    const editing = includeEditing ? delegate.getEditingPatchIdentity(id) : undefined
    const changed = tracking.getOriginal(id)
    const deleted = tracking.getPendingDeleteSnapshot(id)
    const created = tracking.isPendingCreate(id) ? getRow() : undefined
    return () => (!includeEditing || delegate.getEditingPatchIdentity(id) === editing)
      && tracking.getOriginal(id) === changed
      && tracking.getPendingDeleteSnapshot(id) === deleted
      && (tracking.isPendingCreate(id) ? getRow() : undefined) === created
  }

  private pendingIds(): Set<string | number> {
    const tracking = this.host.dirtyTracking(), editingDelegate = this.host.editingRows()
    return new Set<string | number>([
      ...tracking.pendingCreateIds,
      ...tracking.dirtyRowIds,
      ...tracking.pendingDeleteIds,
      ...editingDelegate.getEditingPatchKeys(),
      ...editingDelegate.getEditingOriginalKeys(),
    ])
  }

  /** 先捕获现有草稿，再按实际撤销的范围核对。单行不受其他行编辑影响。 */
  captureTarget(id?: string | number): () => boolean {
    const view = this.view, dataSet = view.dataSet
    if (!dataSet || view.destroyed || view.hasUnconfirmedSave) return () => false
    const ids = id === undefined ? [...this.pendingIds()] : [id]
    const matches = ids.map(key => dataSet.capturePendingRowDraft(view,key))
    const detached = id === undefined ? captureDetachedCreateDrafts(view) : undefined
    return () => {
      if (view.destroyed || dataSet.destroyed || view.dataSet !== dataSet || view.hasUnconfirmedSave) return false
      if (detached && (!detached() || this.pendingIds().size !== ids.length)) return false
      return matches.every(check => check())
    }
  }

  /**
   * 丢弃 query-backed 视图的待提交本地状态；无变更的懒加载视图无需查询基线。
   * 实际取消完全部本地变更且无未知保存或新增权限恢复责任时，清理已知变更错误；空操作不清理错误。
   * 后续重新查询由调用方显式发起。
   */
  discardPendingChanges(ids?: ReadonlyArray<string | number>): number {
    const view = this.view
    this.host.checkDestroyed()
    const editingDelegate = this.host.editingRows()
    editingDelegate.assertEditingApplyIdle(ids)
    if (ids?.length === 0) return 0
    if (view.mutating || view.requestState === RequestState.Loading) {
      throw new Error('DATA_VIEW_DISCARD_BUSY: 保存或查询期间不能丢弃待处理变更')
    }
    if (!view.hasUnconfirmedSave && !view.hasEditingChanges() && !this.host.hasPendingTrackedChanges()) {
      const discarded = ids === undefined ? discardDetachedCreateDrafts(view) : 0
      view.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
      return discarded
    }
    const hasExecutor = this.host.hasQueryExecutor()
    const context = this.host.currentQueryResult()
    if (!hasExecutor || context === undefined) {
      throw new Error('DATA_VIEW_DISCARD_OWNER: 丢弃需要原查询 owner 与强查询基线')
    }

    const tracking = this.host.dirtyTracking()
    const pendingIds = this.pendingIds()
    const targets = ids === undefined
      ? [...pendingIds]
      : [...new Set(ids)].filter(id => pendingIds.has(id))
    if (targets.length === 0) {
      const discarded = ids === undefined ? discardDetachedCreateDrafts(view) : 0
      view.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
      return discarded
    }
    const targetIds = new Set(targets)

    const baselineByOwnerKey = new Map<unknown, DataViewQueryRow[]>()
    const baselineRows = context.rows.map(row => {
      const ownerKey = context.rowKey(row)
      const dataRow = dataViewRowFromRecord(structuredClone(row))
      this.host.applyComputedColumns([dataRow])
      const id = view.getPkKey(dataRow)
      if (ownerKey === undefined || ownerKey === null || id === undefined) {
        throw new Error('DATA_VIEW_DISCARD_BASELINE: 查询基线缺少唯一行身份')
      }
      const matches = baselineByOwnerKey.get(ownerKey) ?? []
      matches.push(row)
      baselineByOwnerKey.set(ownerKey, matches)
      return { id, ownerKey, row: dataRow }
    })
    const baselineById = new Map<string | number, typeof baselineRows>()
    for (const item of baselineRows) {
      const matches = baselineById.get(item.id) ?? []
      matches.push(item)
      baselineById.set(item.id, matches)
    }
    const currentById = new Map<string | number, DataRow[]>()
    for (const row of view.rows) {
      const id = view.getPkKey(row)
      if (id === undefined) continue
      const matches = currentById.get(id) ?? []
      matches.push(row)
      currentById.set(id, matches)
    }

    const restoreRows = new Map<string | number, DataRow>()
    const createIds = new Set(tracking.pendingCreateIds)
    for (const id of targets) {
      const pendingCreate = createIds.has(id)
      const pendingDelete = tracking.pendingDeleteIds.has(id)
      const currentRows = currentById.get(id) ?? []
      const deletedSnapshot = tracking.getPendingDeleteSnapshot(id)
      const targetRow = currentRows[0] ?? deletedSnapshot
      if (currentRows.length > 1 || (pendingCreate && currentRows.length !== 1)
        || (pendingDelete && currentRows.length !== 0)) {
        throw new Error(`DATA_VIEW_DISCARD_ROW: 待丢弃行 ${String(id)} 不能唯一定位`)
      }
      if (targetRow === undefined) {
        const editingOriginal = editingDelegate.getEditingOriginalRow(id)
        const hasEditingOverlay = editingDelegate.hasEditingOverlay(id)
        const hasPendingRowState = pendingCreate || pendingDelete || tracking.dirtyRowIds.has(id)
        const editingOwnerKey = editingOriginal === undefined ? undefined : context.rowKey(editingOriginal)
        const baselineHasEditingIdentity = editingOwnerKey === undefined || editingOwnerKey === null
          || baselineByOwnerKey.has(editingOwnerKey) || (baselineById.get(id)?.length ?? 0) > 0
        if (!hasEditingOverlay || hasPendingRowState || editingOriginal === undefined || baselineHasEditingIdentity) {
          throw new Error(`DATA_VIEW_DISCARD_ROW: 待丢弃行 ${String(id)} 缺少本地行身份`)
        }
        continue
      }
      const ownerKey = context.rowKey(targetRow)
      const originals = ownerKey === undefined || ownerKey === null ? [] : baselineByOwnerKey.get(ownerKey) ?? []
      if (pendingCreate) {
        if (originals.length > 0) throw new Error(`DATA_VIEW_DISCARD_BASELINE: 新增行 ${String(id)} 与查询基线身份冲突`)
        continue
      }
      if (originals.length !== 1) throw new Error(`DATA_VIEW_DISCARD_BASELINE: 行 ${String(id)} 缺少唯一查询基线`)
      const originalMatches = baselineById.get(id) ?? []
      const original = originalMatches[0]
      if (originalMatches.length !== 1 || original === undefined || original.ownerKey !== ownerKey) {
        throw new Error(`DATA_VIEW_DISCARD_BASELINE: 行 ${String(id)} 的查询基线身份不匹配`)
      }
      restoreRows.set(id, original.row)
    }

    const nextRows = view.rows.flatMap(row => {
      const id = view.getPkKey(row)
      if (id === undefined || !targetIds.has(id)) return [row]
      if (createIds.has(id)) return []
      const restored = restoreRows.get(id)
      return restored === undefined ? [row] : [restored]
    })
    const nextRowIds = new Set(nextRows.flatMap(row => {
      const id = view.getPkKey(row)
      return id === undefined ? [] : [id]
    }))
    const pendingDeleteIds = new Set([...tracking.pendingDeleteIds].filter(id => targetIds.has(id)))
    const rowsBefore = new Map<string | number, DataRow[]>()
    const rowsAfter = new Map<string | number, DataRow[]>()
    let pendingBeforeNextSurvivor: DataRow[] = []
    let previousSurvivorId: string | number | undefined
    for (const item of baselineRows) {
      if (pendingDeleteIds.has(item.id)) {
        pendingBeforeNextSurvivor.push(item.row)
      } else if (nextRowIds.has(item.id)) {
        if (pendingBeforeNextSurvivor.length > 0) {
          rowsBefore.set(item.id, pendingBeforeNextSurvivor)
          pendingBeforeNextSurvivor = []
        }
        previousSurvivorId = item.id
      }
    }
    let rowsAtStart: DataRow[] = []
    if (pendingBeforeNextSurvivor.length > 0) {
      if (previousSurvivorId === undefined) {
        rowsAtStart = pendingBeforeNextSurvivor
      } else {
        rowsAfter.set(previousSurvivorId, pendingBeforeNextSurvivor)
      }
    }
    const orderedRows: DataRow[] = [...rowsAtStart]
    for (const row of nextRows) {
      const id = view.getPkKey(row)
      if (id !== undefined) orderedRows.push(...(rowsBefore.get(id) ?? []))
      orderedRows.push(row)
      if (id !== undefined) orderedRows.push(...(rowsAfter.get(id) ?? []))
    }

    let editingChanged = false
    for (const id of targets) {
      tracking.cancelCreate(id)
      tracking.clearDirty(id)
      tracking.cancelDelete(id)
      this.host.forgetExplicitNewRowId(id)
      if (!view.hasUnconfirmedSave) this.host.forgetChildCreateParent(id)
      editingChanged = editingDelegate.removeEditingStateForId(id) || editingChanged
    }
    const discarded = ids === undefined ? discardDetachedCreateDrafts(view) : 0
    view.mutation.replaceRows(orderedRows)
    this.host.syncTreeManagerFromRows()
    view.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
    if (editingChanged) this.host.emitEditingChanged()
    // 同步取消事件可能启动新操作，因此重新核对实际并发计数。
    if (!view.destroyed && view.mutatingError !== null && this.host.getMutatingCount() === 0
      && !view.hasUnconfirmedSave && !view.hasPendingSavedRowPermissions
      && !view.hasEditingChanges() && !tracking.hasPendingChanges() && !hasDetachedCreateDrafts(view)) {
      view.mutatingError = null
      view.events.emit('mutatingChanged', false)
    }
    return targets.length + discarded
  }
}
