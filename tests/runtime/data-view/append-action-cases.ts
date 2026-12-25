import {connectedView, DataSpaceFixtureHttpClient} from '../data-space/formal-owner/runtime-api.fixture'
import {describe, it, expect, vi} from 'vitest'
import type {DataRow, DataSet, DataView, DataViewKey} from '@spark-appworks/spark-data'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {ActionExecutionContext} from '../../../packages/spark-component/src/page/actions/action-types'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {syncReactiveRow} from '../../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync'

/** 共用桥接测试的正式查询夹具，分别检查父行、定位和返回后的消费。 */
export function registerAppendCases({createDataView, createPageService, createActionContext}: {
  createDataView(options: {allowAdd?: boolean}, secondRow?: boolean): Promise<{view: DataView; dataSet: DataSet}>
  createPageService(options?: Partial<PageServiceCapability>): PageServiceCapability
  createActionContext(dataSet: DataSet, service: PageServiceCapability): ActionExecutionContext
}) {
  describe('append-row original parent', () => {
    it.each(['mirror','rebind','copy','stable','cursor','scope','missing','mask','field','payload','map','view','permission','outer','cancel','released','replace','prompt'])(
      'checks inherited inputs after %s', async change => {
        const {view,dataSet} = await createDataView({allowAdd:true},true)
        const other = await createDataView({allowAdd:true})
        try {
          const add = vi.spyOn(view,'addRow').mockResolvedValue({id:3,name:'child'})
          const second = vi.spyOn(other.view,'addRow').mockResolvedValue({id:4,name:'other'})
          const scope = {row:change === 'copy' ? {...view.rows[1]!} : view.rows[1]!}
          if (['mirror','rebind'].includes(change)) {
            scope.row = {}
            syncReactiveRow(scope.row,{name:'display',id:99},{sourceRow:view.rows[1]!})
          }
          const prompt = {field:'title',message:'title'}
          const payload = {kind:{name:'item'}}
          const map = {parentId:'id'}
          const action = {action:'append-row' as const,dataViewKey:'Users@default' as DataViewKey,prompt,appendPayload:payload,
            inheritFields:['name'],inheritFieldMap:map,then:{action:'show-message' as const,message:'done'}}
          let active = view, live = true
          const changeTarget = () => {
            if (change === 'rebind') syncReactiveRow(scope.row,{}, {sourceRow:view.rows[0]!})
            if (change === 'cursor') view.setCurrentRow(view.rows[1]!)
            if (['scope','outer','cancel'].includes(change)) scope.row = view.rows[0]!
            if (change === 'mask') {
              const access = view.fieldAccess.bind(view)
              vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field),read:'masked'}))
            }
            if (change === 'field') scope.row['name'] = 'changed'
            if (change === 'payload') payload.kind.name = 'new'
            if (change === 'map') map.parentId = 'name'
            if (change === 'view') active = other.view
            if (change === 'permission') vi.spyOn(view,'addActionState').mockReturnValue('disabled')
            if (change === 'released') live = false
            if (change === 'replace') view.replaceRows([{...scope.row}])
            if (change === 'prompt') prompt.field = 'other'
          }
          const service = createPageService({
            showConfirm:vi.fn(async () => {changeTarget();return change !== 'cancel'}),
            showPrompt:vi.fn(async () => {if (!['outer','cancel'].includes(change)) changeTarget();return 'child'}),
          })
          const branch = change === 'cancel' ? {onCancel:action} : {onConfirm:action}
          await executeActionDescriptor(['outer','cancel'].includes(change) ? {action:'confirm',message:'add?',...branch} : action,
            {...createActionContext(dataSet,service),resolveView:()=>active,isCurrent:()=>live},change === 'missing' ? {} : {scope})
          expect(second).not.toHaveBeenCalled()
          if (['stable','cursor','mirror'].includes(change)) {
            expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({title:'child',name:'Bob',parentId:2,kind:{name:'item'}}))
          } else if (change === 'missing') {
            expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({title:'child',name:'Alice',parentId:1,kind:{name:'item'}}))
          } else {
            expect(add).not.toHaveBeenCalled()
            expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
          }
        } finally {dataSet.destroy();other.dataSet.destroy()}
      })
  })

  describe('append-row receipt selection', () => {
    it.each(['absent','no-key','no-data','redirect','switch','blank','invalid','zero','optional'])('checks actual selection after %s', async change => {
      const {view,dataSet} = await createDataView({allowAdd:true})
      try {
        const service = createPageService()
        let active = true
        const select = vi.spyOn(view,'setCurrentRowById')
        const add = vi.spyOn(view,'addRow').mockImplementation(async () => {
          if (change === 'zero') view.replaceRows([...view.rows,{id:0}])
          if (change === 'no-data') return {success:true}
          if (change === 'blank') return {id:'  '}
          if (change === 'invalid') return {id:Infinity}
          if (change === 'no-key') return {name:'new'}
          return {id:change === 'zero' ? 0 : 3}
        })
        if (change === 'redirect') select.mockReturnValue(true)
        if (change === 'switch') select.mockImplementation(() => {active = false; return true})
        await executeActionDescriptor({action:'append-row',dataViewKey:'Users@default' as DataViewKey,
          setCurrentRowOnSuccess:change !== 'optional',then:{action:'show-message',message:'next'}},
        {...createActionContext(dataSet,service),resolveView:()=>active ? view : null})
        expect(add).toHaveBeenCalledTimes(1)
        if (change === 'blank' || change === 'invalid') expect(select).not.toHaveBeenCalled()
        if (change === 'switch') expect(service.showMessage).not.toHaveBeenCalled()
        else if (change === 'zero' || change === 'optional') {
          expect(view.currentRow?.['id']).toBe(change === 'zero' ? 0 : 1)
          expect(service.showMessage).toHaveBeenCalledWith('next',expect.anything())
        } else {
          expect(service.showMessage).not.toHaveBeenCalledWith('next',expect.anything())
          expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('未定位'),'warning')
        }
      } finally {dataSet.destroy()}
    })
  })

  describe('append-row consumer lifetime', () => {
    it.each(['mirror','rebind','stable','parent','target','released','error'])('keeps the original cross-view append during %s', async change => {
      const source = await createDataView({},true), destination = await createDataView({allowAdd:true})
      try {
        const view = destination.view, service = createPageService()
        let parent = source.view, target = view, live = true
        const row: DataRow = ['mirror','rebind'].includes(change) ? {} : source.view.rows[1]!
        if (row !== source.view.rows[1]) syncReactiveRow(row,{id:99},{sourceRow:source.view.rows[1]!})
        const select = vi.spyOn(view,'setCurrentRowById')
        const add = vi.spyOn(view,'addRow').mockImplementation(async () => {
          if (change === 'rebind') syncReactiveRow(row,{id:99},{sourceRow:source.view.rows[0]!})
          if (change === 'parent') parent = view
          if (change === 'target' || change === 'error') target = source.view
          if (change === 'released') live = false
          if (change === 'error') throw Error('old append')
          if (change === 'stable' || change === 'mirror') view.replaceRows([...view.rows,{id:3}])
          return {id:3}
        })
        await executeActionDescriptor({action:'append-row',dataViewKey:'Users@default' as DataViewKey,inheritFieldMap:{parentId:'id'},
          setCurrentRowOnSuccess:true,then:{action:'show-message',message:'done'}},
        {...createActionContext(destination.dataSet,service),resolveView:()=>target,getDataSource:()=>parent,isCurrent:()=>live},
        {scope:{row}})
        expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({parentId:2}))
        if (change === 'stable' || change === 'mirror') {
          expect(select).toHaveBeenCalledWith(3)
          expect(view.currentRow?.['id']).toBe(3)
          expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        } else {
          expect(select).not.toHaveBeenCalled()
          expect(service.showMessage).not.toHaveBeenCalled()
        }
      } finally {source.dataSet.destroy();destination.dataSet.destroy()}
    })
  })

  it('append-row stages an explicit key and recovers only the original save after a changed receipt', async () => {
    const http = new DataSpaceFixtureHttpClient(), service = createPageService()
    const {ds,view} = connectedView(http)
    try {
      await view.loadFromServer()
      await executeActionDescriptor({action:'append-row',dataViewKey:'Payroll@list' as DataViewKey,
        appendPayload:{rowid:'FIXED',salary:115},setCurrentRowOnSuccess:true},createActionContext(ds,service))
      expect(view.currentRow?.['rowid']).toBe('FIXED')
      expect(view.dirtyTracking.isPendingCreate('FIXED')).toBe(true)
      expect(http.saveRequests).toHaveLength(0)
      expect(service.showMessage).toHaveBeenCalledExactlyOnceWith('新增行已暂存，尚未保存','info')
      http.saveResult = {maplistadd:[{physical:[{rowid:'OTHER',salary:115}]}]}
      await expect(view.saveChanges()).rejects.toThrow('SPARK_SAVE_RECEIPT_EXPLICIT_IDENTITY')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(view.dirtyTracking.isPendingCreate('FIXED')).toBe(true)
      expect(view.rows.some(row => row['rowid'] === 'OTHER')).toBe(false)
      http.queryResults.push({primaryKeyField:'rowid',data:{Count:1,Items:[
        {rowid:'FIXED',salary:115,lingma_sys_key:'FRESH',lingma_sys_params:{e:['salary'],d:true}},
      ]}})
      await expect(view.saveChanges()).resolves.toMatchObject({success:true,data:{createdCount:1}})
      expect(http.saveRequests).toHaveLength(1)
      expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {ds.destroy()}
  })
}
