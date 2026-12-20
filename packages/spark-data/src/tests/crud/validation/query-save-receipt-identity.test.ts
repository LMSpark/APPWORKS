import { describe, expect, it, vi } from 'vitest'
import { DataSet } from '../../../dataset/dataset'
import { DataViewSaveNotAppliedError, type DataView } from '../../../data-view/data-view'
import type { DataRow } from '../../../types'
import { query, resourceOwners } from './query-save.fixture'

describe('formal query-save receipt identity', () => {
  it('按原实例和原生行键核验单条保存，拒绝同键的其他视图和后来的草稿', async () => {
    const f = await resourceOwners()
    const other = await resourceOwners()
    const persist = f.database.save.getMockImplementation()!
    let pending = false
    f.database.hasUnconfirmedSave.mockImplementation(() => pending)
    f.database.save.mockImplementation(async command => {
      if (!pending) {pending = true; throw Error('lost')}
      const receipts = await persist(command)
      pending = false
      return receipts
    })
    try {
      f.items.updateEditingValue('1', 'title', 'original')
      await expect(f.dataSet.saveRecord(f.items, '1')).rejects.toThrow('lost')
      const verify = vi.spyOn(f.dataSet, 'verifySaveJournalAndRead')
      await expect(f.dataSet.verifyRecordSave(f.items, 1)).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      await expect(f.dataSet.verifyRecordSave(f.orders, '1')).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      await expect(f.dataSet.verifyRecordSave(other.items, '1')).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      expect(verify).not.toHaveBeenCalled()
      const save = vi.spyOn(f.dataSet, 'saveChanges')
      f.items.updateEditingValue('1', 'title', 'later')
      await expect(f.dataSet.verifyRecordSave(f.items, '1')).resolves.toMatchObject({settlement: 'confirmed', readbacks: []})
      expect(f.items.getEditingRow('1')?.['title']).toBe('later')
      await expect(f.dataSet.verifyRecordSave(f.items, '1')).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      expect(verify).toHaveBeenCalledOnce()
      expect(save).not.toHaveBeenCalled()
    } finally {f.dataSet.destroy(); other.dataSet.destroy()}
  })

  it('keeps recovery on the original view and passes through an explicit original receipt requirement', async () => {
    const f = await resourceOwners(), other = await resourceOwners()
    let pending = false
    f.database.hasUnconfirmedSave.mockImplementation(() => pending)
    f.database.save.mockImplementation(async () => {pending = true; throw Error('lost')})
    try {
      f.items.updateEditingValue('1', 'title', 'original')
      await expect(f.dataSet.saveRecord(f.items, '1')).rejects.toThrow('lost')
      const verify = vi.spyOn(f.dataSet, 'verifySaveJournalAndRead')
      await expect(f.dataSet.verifyViewSave(other.items)).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      await expect(f.dataSet.verifyViewSave(f.orders)).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      expect(verify).not.toHaveBeenCalled()
      const save = vi.spyOn(f.dataSet, 'saveChanges')
      await f.dataSet.verifyRecordSave(f.items, '1', {requireOriginalReceipt:true})
      expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({receiptViews:[f.items],readbackViews:[],requireOriginalReceipt:true}))
      expect(save).not.toHaveBeenCalled()
    } finally {f.dataSet.destroy();other.dataSet.destroy()}
  })

  it('rejects a newly staged write when the formal page call changed before dispatch', async () => {
    const f = await resourceOwners()
    let current = true
    f.dataSet.bindFormalQueryGuard(() => {if (!current) throw Error('Original page call changed')})
    try {
      f.items.updateEditingValue('1', 'title', 'Retained draft')
      current = false
      await expect(f.dataSet.saveChanges()).rejects.toThrow('Original page call changed')
      expect(f.batches).toEqual([])
      expect(f.items.getEditingRow('1')?.['title']).toBe('Retained draft')
      expect(f.items.hasUnconfirmedSave).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('does not cascade a recovered receipt into an unsubmitted child view',async()=>{
    const f=await resourceOwners(),persist=f.database.save.getMockImplementation()!
    let pending=false
    f.database.hasUnconfirmedSave.mockImplementation(()=>pending)
    f.database.save.mockImplementation(async command=>{
      if(!pending){pending=true;throw new Error('lost')}
      const receipts=await persist(command);pending=false
      return receipts.map(receipt=>({...receipt,changed:receipt.changed.map(row=>({...row,title:'Formal title'})),
        context:query('Items',[{id:'1',title:'Formal title'}])}))
    })
    try{
      f.items.setCurrentRow(f.items.rows[0]!)
      f.items.updateEditingValue('1','title','Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('lost')
      f.dataSet.addCascade({parentTable:'Items',parentViewId:'default',childTable:'File',childViewId:'default',
        filterBindings:[{sourceField:'title',targetField:'title'}]})
      await Promise.resolve()
      const childRows=[...f.file.rows],read=vi.spyOn(f.fileOwner,'executeQuery')
      expect((await f.dataSet.resolveUnconfirmedSaves()).state).toBe('confirmed')
      await Promise.resolve()
      expect(read).not.toHaveBeenCalled()
      expect(f.file.rows).toEqual(childRows)
      expect(f.fileOwner.save).not.toHaveBeenCalled()
    }finally{f.dataSet.destroy()}
  })

  it('recovers independent original batches of the same model row without cross-batch conflict',async()=>{
    const f=await resourceOwners(),persist=f.database.save.getMockImplementation()!,pending=new Set<unknown>()
    f.database.hasUnconfirmedSave.mockImplementation(context=>pending.has(context))
    f.database.save.mockImplementation(async command=>{
      const context=command.changes[0]!.context
      if(!pending.has(context)){pending.add(context);throw new Error('lost')}
      expect(command.changes).toHaveLength(1)
      const receipts=await persist(command);pending.delete(context);return receipts
    })
    try{
      const peer=f.items.createQueryView('peer');await peer.refresh()
      for(const view of [f.items,peer]){
        view.updateEditingValue('1','title',view.viewId)
        await expect(f.dataSet.saveChanges({views:[{tableName:'Items',viewId:view.viewId}]})).rejects.toThrow('lost')
      }
      expect(await f.dataSet.resolveUnconfirmedSaves()).toMatchObject({state:'confirmed',views:[{viewId:'default',state:'confirmed'},
        {viewId:'peer',state:'confirmed'}]})
      expect(f.database.save).toHaveBeenCalledTimes(4)
    }finally{f.dataSet.destroy()}
  })

  it('does not use a stale not-applied proof for a new capture on the same query context',async()=>{
    const f=await resourceOwners(),lost=new Error('lost')
    let pending=false,proof:DataViewSaveNotAppliedError|undefined
    f.database.hasUnconfirmedSave.mockImplementation(()=>pending)
    f.database.save.mockImplementation(async command=>{
      if(proof){pending=true;throw proof}
      if(!pending){pending=true;throw lost}
      pending=false;proof=new DataViewSaveNotAppliedError(command.changes,'not applied');throw proof
    })
    try{
      f.items.updateEditingValue('1','title','First')
      await expect(f.dataSet.saveChanges()).rejects.toBe(lost)
      expect((await f.dataSet.resolveUnconfirmedSaves()).state).toBe('not-applied')
      f.items.updateEditingValue('1','title','New intent')
      await expect(f.dataSet.saveChanges()).rejects.toBe(proof)
      expect(f.items.hasUnconfirmedSave).toBe(true)
    }finally{f.dataSet.destroy()}
  })

  it('accepts the first recoverable original batch before a later unverifiable batch stops recovery',async()=>{
    const f=await resourceOwners(undefined,true),persist=f.database.save.getMockImplementation()!
    let pending=false
    f.database.hasUnconfirmedSave.mockImplementation(()=>pending)
    f.database.save.mockImplementation(async command=>{
      if(!pending){pending=true;throw new Error('item lost')}
      const receipts=await persist(command);pending=false;return receipts
    })
    const saveOrders=f.orderOwner.save.getMockImplementation()!
    f.orderOwner.save.mockImplementation(async command=>(await saveOrders(command)).map(receipt=>({...receipt,changed:[]})))
    try{
      f.items.updateEditingValue('1','title','Item')
      await expect(f.dataSet.saveChanges({views:[{tableName:'Items',viewId:'default'}]})).rejects.toThrow('item lost')
      f.orders.updateEditingValue('1','title','Order')
      await expect(f.dataSet.saveChanges({views:[{tableName:'Orders',viewId:'default'}]})).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(await f.dataSet.resolveUnconfirmedSaves()).toMatchObject({state:'partial',views:[{tableName:'Items',state:'confirmed'},
        {tableName:'Orders',state:'unknown'}]})
      expect(f.database.save).toHaveBeenCalledTimes(2);expect(f.orderOwner.save).toHaveBeenCalledOnce()
    }finally{f.dataSet.destroy()}
  })

  it.each(['shared','independent'] as const)('recovers the original %s batches without writing a new file draft',async mode=>{
    const f=await resourceOwners(),persist=f.database.save.getMockImplementation()!,pending=new Set<unknown>()
    const originalBatches:unknown[][]=[],failure=new Error('same reusable transport error')
    f.database.hasUnconfirmedSave.mockImplementation(context=>pending.has(context))
    f.database.save.mockImplementation(async command=>{
      const contexts=command.changes.map(change=>change.context)
      if(!contexts.some(context=>pending.has(context))){originalBatches.push(contexts);contexts.forEach(context=>pending.add(context));throw failure}
      const original=originalBatches.shift()
      expect(contexts).toEqual(original)
      contexts.forEach((context,index)=>expect(context).toBe(original?.[index]))
      const receipts=await persist(command);contexts.forEach(context=>pending.delete(context));return receipts
    })
    try{
      f.items.updateEditingValue('1','title','Item original');f.orders.updateEditingValue('1','title','Order original')
      if(mode==='shared')await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
      else for(const name of ['Items','Orders'])await expect(f.dataSet.saveChanges({views:[{tableName:name,viewId:'default'}]})).rejects.toBe(failure)
      f.file.updateEditingValue('1','title','New file draft')
      f.items.updateEditingValue('1','title','Later item input')
      expect(await f.dataSet.resolveUnconfirmedSaves()).toMatchObject({state:'confirmed',views:[{tableName:'Items',state:'confirmed'},
        {tableName:'Orders',state:'confirmed'}]})
      expect(f.database.save).toHaveBeenCalledTimes(mode==='shared'?2:4)
      expect(f.fileOwner.save).not.toHaveBeenCalled()
      expect(f.file.getEditingRow('1')?.['title']).toBe('New file draft')
      expect(f.items.getEditingRow('1')?.['title']).toBe('Later item input')
      expect(await f.dataSet.resolveUnconfirmedSaves()).toEqual({state:'none',views:[]})
    }finally{f.dataSet.destroy()}
  })

  it('keeps a source without not-applied proof and a later unverified source unknown',async()=>{
    const f=await resourceOwners(undefined,true),persist=f.database.save.getMockImplementation()!
    const pending=new Set<unknown>(),failures=[new Error('item lost'),new Error('order lost'),new Error('file lost')]
    const refusal=new Error('pending cleared without authoritative proof')
    for(const [index,owner] of [f.database,f.orderOwner,f.fileOwner].entries()){
      owner.hasUnconfirmedSave.mockImplementation(context=>pending.has(context))
      owner.save.mockImplementation(async command=>{
        const context=command.changes[0]!.context
        if(!pending.has(context)){pending.add(context);throw failures[index]}
        pending.delete(context)
        if(index===0)return persist(command)
        throw refusal
      })
    }
    try{
      for(const [name,view] of [['Items',f.items],['Orders',f.orders],['File',f.file]] as const){
        view.updateEditingValue('1','title','Original')
        await expect(f.dataSet.saveChanges({views:[{tableName:name,viewId:'default'}]})).rejects.toBe(failures[['Items','Orders','File'].indexOf(name)])
      }
      expect(await f.dataSet.resolveUnconfirmedSaves()).toMatchObject({state:'partial',views:[{tableName:'Items',state:'confirmed'},
        {tableName:'Orders',state:'unknown',error:refusal},{tableName:'File',state:'unknown',error:failures[2]}]})
      expect(f.orders.hasUnconfirmedSave).toBe(true)
      expect(f.fileOwner.save).toHaveBeenCalledOnce()
      await f.dataSet.resolveUnconfirmedSaves()
      expect(f.orderOwner.save).toHaveBeenCalledTimes(2)
    }finally{f.dataSet.destroy()}
  })

  it.each(['unchanged', 'edited'] as const)('keeps partial recovery evidence when the original draft is %s', async mode => {
    const f = await resourceOwners(undefined, true)
    const settled = vi.fn(() => undefined)
    const stop = f.dataSet.setSaveCompletionHandler(() => undefined, settled)
    const read = vi.spyOn(f.fileOwner, 'executeQuery')
    const normalOrderSave = f.orderOwner.save.getMockImplementation()!
    let rejected = false
    f.orderOwner.hasUnconfirmedSave.mockImplementation(() => rejected)
    f.orderOwner.save.mockImplementation(async command => {
      if (!rejected) {
        rejected = true
        throw new Error('order original result lost')
      }
      rejected = false
      throw new DataViewSaveNotAppliedError(command.changes, 'order original not applied')
    })
    try {
      f.items.updateEditingValue('1', 'title', 'Confirmed item')
      f.orders.updateEditingValue('1', 'title', 'Original order draft')
      const selection = {views: [{tableName: 'Items'}, {tableName: 'Orders'}]}
      f.dataSet.prepareSaveJournal(selection)
      await expect(f.dataSet.saveChanges(selection)).rejects.toThrow('order original result lost')
      expect(settled).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({savedCount: 1, viewResults: [
        expect.objectContaining({tableName: 'Items', viewId: 'default', savedCount: 1}),
      ]}))
      const batchId = f.dataSet.saveJournal.batchId
      if (!batchId) throw new Error('missing original batch')
      if (mode === 'edited') f.orders.updateEditingValue('1', 'title', 'Later order draft')
      const recovered = await f.dataSet.verifySaveJournalAndRead({
        batchId, receiptViews: [f.orders], readbackViews: [f.file], discardNotApplied: true,
      })
      expect(recovered).toMatchObject({
        settlement: 'partial', journal: {batchId, views: [
          {tableName: 'Items', state: 'applied', confirmedCount: 1}, {tableName: 'Orders', state: 'not-applied', confirmedCount: 0},
        ]}, draftCleanup: mode === 'edited' ? 'retained' : 'discarded',
        journalReleased: mode === 'edited',
        readbacks: mode === 'edited' ? [] : [{refreshStatus: 'read', view: f.file}],
      })
      expect(recovered).not.toHaveProperty('confirmedViewResults')
      expect(f.stored.get('Orders')?.[0]?.['title']).toBe('Before')
      expect(f.stored.get('Items')?.[0]?.['title']).toBe('Confirmed item')
      expect(settled).toHaveBeenCalledOnce()
      expect(f.batches).toEqual([['Items']])
      if (mode === 'unchanged') {
        expect(f.orders.hasEditingChanges()).toBe(false)
        expect(f.orders.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(f.dataSet.saveJournal).toMatchObject({batchId, completed: true})
        expect(read).toHaveBeenCalledOnce()
        return
      }
      expect(f.orders.getEditingRow('1')?.['title']).toBe('Later order draft')
      expect(read).not.toHaveBeenCalled()
      expect(f.dataSet.saveJournal.batchId).toBeNull()
      f.orderOwner.save.mockImplementation(normalOrderSave)
      expect((await f.dataSet.saveChanges({views: [{tableName: 'Orders'}]})).success).toBe(true)
      expect(f.stored.get('Orders')?.[0]?.['title']).toBe('Later order draft')
      expect(f.batches).toEqual([['Items'], ['Orders']])
    } finally {stop(); f.dataSet.destroy()}
  })

  it('rejects a superseded or settled original batch before dispatching another draft', async () => {
    const f = await resourceOwners()
    const options = {views: [{tableName: 'Items', viewId: 'default'}]}
    try {
      f.items.updateEditingValue('1', 'title', 'Original')
      const original = f.dataSet.prepareSaveJournal(options).batchId
      if (!original) throw Error('missing original batch')
      f.dataSet.cancelPreparedSaveJournal(options, original)
      f.items.updateEditingValue('1', 'title', 'Later')
      const next = f.dataSet.prepareSaveJournal(options).batchId
      if (!next) throw Error('missing later batch')
      expect(() => f.dataSet.savePreparedChanges(original)).toThrow('原准备批次已变化')
      expect(f.database.save).not.toHaveBeenCalled()
      expect((await f.dataSet.savePreparedChanges(next)).success).toBe(true)
      expect(() => f.dataSet.savePreparedChanges(next)).toThrow('原准备批次已变化')
      expect(f.database.save).toHaveBeenCalledOnce()
      expect(f.dataSet.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
      expect(f.stored.get('Items')?.[0]?.['title']).toBe('Later')
    } finally {f.dataSet.destroy()}
  })

  it.each(['replaced','disposed','deferred'] as const)('retains the confirmed journal when post-save readback is %s',async mode=>{
    const f=await resourceOwners()
    const persist=f.database.save.getMockImplementation()!
    let pending=false
    f.database.hasUnconfirmedSave.mockImplementation(()=>pending)
    f.database.save.mockImplementation(async command=>{
      if(!pending){pending=true;throw new Error('item result lost')}
      const receipts=await persist(command);pending=false;return receipts
    })
    const stop = f.dataSet.setSaveCompletionHandler(() => undefined, recovered => {
      recovered.viewResults[0]?.failedIds.push('notification-only')
    })
    let release!:()=>void,entered!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    const started=new Promise<void>(resolve=>{entered=resolve})
    try{
      f.items.updateEditingValue('1','title','Confirmed item')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('item result lost')
      const batchId=f.dataSet.saveJournal.batchId
      if(!batchId)throw new Error('missing original batch')
      const queryFile=f.fileOwner.executeQuery
      const read=vi.spyOn(f.fileOwner,'executeQuery').mockImplementationOnce(async view=>{entered();await gate;return queryFile(view)})
      if(mode==='disposed')f.file.destroy()
      if(mode==='deferred')f.file.updateEditingValue('1','title','Unsaved file draft')
      const readbackViews=[f.file]
      const outcome=f.dataSet.verifySaveJournalAndRead({batchId,receiptViews:[f.items],readbackViews})
      readbackViews[0]=f.orders
      if(mode==='replaced'){
        await Promise.race([started,outcome])
        f.file.queryContext={target:'replacement'}
        f.stored.set('File',[{id:'1',title:'Replacement'}])
        await f.file.refresh()
        release()
        expect(f.file.rows[0]?.['title']).toBe('Replacement')
      } else expect(read).not.toHaveBeenCalled()
      await expect(outcome).resolves.toMatchObject({settlement:'confirmed',journal:{batchId,completed:true},
        confirmedViewResults: [{tableName: 'Items', viewId: 'default', savedCount: 1, failedIds: []}],
        readbacks:[{view:f.file,refreshStatus:mode==='deferred'?'deferred':'invalidated'}]})
      if(mode==='deferred'){
        expect(f.file.getEditingRow('1')?.['title']).toBe('Unsaved file draft')
        expect(f.file.refreshPending).toBe(true)
        expect(read).not.toHaveBeenCalled()
      }
      expect(f.batches).toEqual([['Items']])
    }finally{release();stop();f.dataSet.destroy()}
  })

  it.each(['unchanged', 'changed', 'restored'] as const)(
    'keeps post-save readback on its original query when the input is %s during receipt verification', async mode => {
      const f = await resourceOwners()
      const persist = f.database.save.getMockImplementation()!
      let pending = false
      let release!: () => void, entered!: () => void
      const gate = new Promise<void>(resolve => {release = resolve})
      const started = new Promise<void>(resolve => {entered = resolve})
      f.database.hasUnconfirmedSave.mockImplementation(() => pending)
      f.database.save.mockImplementation(async command => {
        if (!pending) {
          pending = true
          throw new Error('item result lost')
        }
        entered()
        await gate
        const receipts = await persist(command)
        pending = false
        return receipts
      })
      try {
        f.items.updateEditingValue('1', 'title', 'Confirmed item')
        await expect(f.dataSet.saveChanges()).rejects.toThrow('item result lost')
        const batchId = f.dataSet.saveJournal.batchId
        if (!batchId) throw new Error('missing original batch')
        const originalContext = {target: 'original'}
        f.file.queryContext = originalContext
        const read = vi.spyOn(f.fileOwner, 'executeQuery')
        const outcome = f.dataSet.verifySaveJournalAndRead({batchId, receiptViews: [f.items], readbackViews: [f.file, f.orders]})
        await Promise.race([started, outcome])
        if (mode !== 'unchanged') f.file.queryContext = {target: 'replacement'}
        if (mode === 'restored') f.file.queryContext = originalContext
        release()

        await expect(outcome).resolves.toMatchObject({settlement: 'confirmed', journal: {batchId, completed: true},
          readbacks: [{view: f.file, refreshStatus: mode === 'unchanged' ? 'read' : 'invalidated'},
            {view: f.orders, refreshStatus: 'read'}]})
        expect(read).toHaveBeenCalledTimes(mode === 'unchanged' ? 1 : 0)
        expect(f.batches).toEqual([['Items']])
      } finally {release(); f.dataSet.destroy()}
    },
  )

  it('withholds post-save reads while the original result remains unknown',async()=>{
    const f=await resourceOwners()
    const read=vi.spyOn(f.fileOwner,'executeQuery')
    const originalError = new Error('original verification unavailable')
    const verificationError = new Error('original source still shows the prior state')
    let pending=false
    f.database.hasUnconfirmedSave.mockImplementation(()=>pending)
    f.database.save.mockImplementation(async()=>{
      const error = pending ? verificationError : originalError
      pending=true
      throw error
    })
    try{
      f.items.updateEditingValue('1','title','Unconfirmed item')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('original verification unavailable')
      const batchId=f.dataSet.saveJournal.batchId
      if(!batchId)throw new Error('missing original batch')
      const result=await f.dataSet.verifySaveJournalAndRead({batchId,receiptViews:[f.items],readbackViews:[f.file]})
      expect(result).toMatchObject({settlement:'unknown',verificationError,
        journal:{batchId,originalError,currentRecoverableAction:'verify-original-receipt'},readbacks:[]})
      expect(f.items.hasUnconfirmedSave).toBe(true)
      expect(f.batches).toEqual([])
      expect(read).not.toHaveBeenCalled()
    }finally{f.dataSet.destroy()}
  })

  it('does not collapse confirmed and not-applied sources into an entirely not-applied recovery',async()=>{
    const f=await resourceOwners(undefined,true),timeout=new Error('receipt unavailable')
    const persist=f.database.save.getMockImplementation()!
    let itemPending=false,orderPending=false
    f.database.hasUnconfirmedSave.mockImplementation(()=>itemPending)
    f.orderOwner.hasUnconfirmedSave.mockImplementation(()=>orderPending)
    f.database.save.mockImplementation(async command=>{
      if(!itemPending){itemPending=true;throw timeout}
      const receipts=await persist(command);itemPending=false;return receipts
    })
    f.orderOwner.save.mockImplementation(async command=>{
      if(!orderPending){orderPending=true;throw timeout}
      orderPending=false;throw new DataViewSaveNotAppliedError(command.changes,'source verified not applied')
    })
    try{
      for(const [name,view] of [['Items',f.items],['Orders',f.orders]] as const){
        view.updateEditingValue('1','title','Submitted')
        await expect(f.dataSet.saveChanges({views:[{tableName:name,viewId:'default'}]})).rejects.toBe(timeout)
      }
      const result=await f.dataSet.resolveUnconfirmedSaves()
      expect(result).toMatchObject({state:'partial',views:[{tableName:'Items',viewId:'default',state:'confirmed'},
        {tableName:'Orders',viewId:'default',state:'not-applied'}]})
      expect(f.database.save).toHaveBeenCalledTimes(2);expect(f.orderOwner.save).toHaveBeenCalledTimes(2)
      expect(f.items.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.orders.dirtyTracking.hasPendingChanges()).toBe(true)
    }finally{f.dataSet.destroy()}
  })

  type Save = NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>
  type Receipt = Awaited<ReturnType<Save>>[number]

  async function open() {
    const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {Items: {
      modelBinding: {modelId: 'I', modelName: 'Items'},
      crudConfig: {timeout: 1000},
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'}, {name: 'payload', type: 'json'}],
      views: {default: {commitMode: 'staged'}},
    }}})
    const view = dataSet.getView('Items')!
    const initial = [{id: 'A', title: 'Before A', payload: {value: 'original'}}, {id: 'B', title: 'Before B', payload: {value: 'original'}}]
    let sequence = 0
    let transform = (receipt: Receipt): Receipt => receipt
    const save = vi.fn(async (command: Parameters<Save>[0]): Promise<Receipt[]> => command.changes.map(change => {
      const changed = change.changes.changed ?? [], deleted = change.changes.deleted ?? []
      const added = (change.changes.added ?? []).map((row, index) => ({...row, id: `CREATED${index + 1}`}))
      const stored = initial.filter(row => !deleted.some(item => item['id'] === row.id))
        .map(row => changed.find(item => item['id'] === row.id) ?? row)
      return transform({metaName: 'Items', added, changed, deleted, changedFields: changed.map(() => ['title']),
        context: query('Items', [...stored, ...added])})
    }))
    const executor = {save, executeQuery: async () => ({...query('Items', structuredClone(initial)),
      prepareNewRow: (row: Readonly<DataRow>) => ({...row, id: `TEMP${++sequence}`})})}
    view.bindQueryExecutor(executor)
    await view.refresh()
    return {dataSet, view, save, executor, transform: (next: typeof transform) => {transform = next}}
  }

  it.each(['absent', 'false'] as const)('blocks replay after an invalid receipt when source verification is %s', async mode => {
    const f = await open(), abandon = vi.fn()
    let writes = 0
    try {
      if (mode === 'false') Object.assign(f.executor, {hasUnconfirmedSave: () => false, abandonUnconfirmedSave: abandon})
      f.transform(receipt => {writes++; return {...receipt, changed: [{id: 'WRONG', title: 'Invalid'}]}})
      f.view.updateEditingValue('A', 'title', 'Submitted')
      const failure: unknown = await f.dataSet.saveChanges().catch((error: unknown) => error)
      if (!(failure instanceof Error)) throw new Error('invalid receipt must fail')
      f.view.updateEditingValue('B', 'title', 'Later input')
      await f.dataSet.saveChanges().catch(() => undefined)
      expect(writes).toBe(1)
      expect(f.save).toHaveBeenCalledOnce()
      expect(f.view.hasUnconfirmedSaveFor(['A'], failure)).toBe(true)
      expect(f.view.abandonUnconfirmedSave()).toBe(false)
      expect(abandon).not.toHaveBeenCalled()
      expect(await f.dataSet.resolveUnconfirmedSaves()).toMatchObject({state:'unknown',views:[{state:'unknown',error:failure}]})
      await expect(f.view.discardAndReload()).rejects.toThrow()
      expect(f.view.hasUnconfirmedSaveFor(['A'])).toBe(true)
      expect(f.view.getEditingRow('B')?.['title']).toBe('Later input')
      expect(writes).toBe(1)
    } finally {f.dataSet.destroy()}
  })

  it.each(['length', 'identity'] as const)('protects every unaccepted view in the dispatched batch after a bad %s receipt', async fault => {
    const f = await resourceOwners(), persist = f.database.save.getMockImplementation()!
    f.database.save.mockImplementation(async command => {
      const receipts = await persist(command)
      return fault === 'length' ? receipts.slice(0, 1)
        : receipts.map((receipt, index) => index === 0 ? {...receipt, changed: [{id: 'WRONG', title: 'Invalid'}]} : receipt)
    })
    try {
      for (const view of [f.items, f.orders, f.file]) view.updateEditingValue('1', 'title', 'Submitted')
      const failure: unknown = await f.dataSet.saveChanges().catch((error: unknown) => error)
      if (!(failure instanceof Error)) throw new Error('invalid receipt must fail')
      expect(f.items.hasUnconfirmedSaveFor(['1'], failure)).toBe(true)
      expect(f.orders.hasUnconfirmedSaveFor(['1'], failure)).toBe(true)
      expect(f.file.hasUnconfirmedSave).toBe(false)
      expect(f.fileOwner.save).not.toHaveBeenCalled()
      await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
      expect(f.database.save).toHaveBeenCalledOnce()
      expect((await f.dataSet.saveChanges({views: [{tableName: 'File', viewId: 'default'}]})).success).toBe(true)
      expect(f.fileOwner.save).toHaveBeenCalledOnce()
      expect(f.items.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(f.orders.dirtyTracking.hasPendingChanges()).toBe(true)
    } finally {f.dataSet.destroy()}
  })

  it('uses the original capture for source verification and preserves later input', async () => {
    const f = await open(), persist = f.save.getMockImplementation()!
    let pending = false, originalContext: unknown
    let receipts: Awaited<ReturnType<Save>> = [], writes = 0, verifies = 0
    Object.assign(f.executor, {hasUnconfirmedSave: () => pending})
    f.save.mockImplementation(async command => {
      if (!pending) {
        writes++; originalContext = command.changes[0]!.context
        receipts = await persist(command); pending = true
        return receipts.map(receipt => ({...receipt, changed: [{id: 'WRONG', title: 'Invalid'}]}))
      }
      verifies++
      expect(command.changes[0]!.context).toBe(originalContext)
      expect(command.changes[0]!.changes.changed).toMatchObject([{id: 'A', title: 'Submitted'}])
      expect(command.changes[0]!.changes.changed).toHaveLength(1)
      pending = false
      return receipts
    })
    try {
      f.view.updateEditingValue('A', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      f.view.updateEditingValue('A', 'title', 'Later A'); f.view.updateEditingValue('B', 'title', 'Later B')
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(writes).toBe(1); expect(verifies).toBe(1)
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect(f.view.getEditingRow('A')?.['title']).toBe('Later A')
      expect(f.view.getEditingRow('B')?.['title']).toBe('Later B')
    } finally {f.dataSet.destroy()}
  })

  it('allows a new attempt after an explicit source refusal without a returned receipt', async () => {
    const f = await open()
    try {
      f.save.mockRejectedValueOnce(new Error('explicit business refusal'))
      f.view.updateEditingValue('A', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('explicit business refusal')
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.save).toHaveBeenCalledTimes(2)
    } finally {f.dataSet.destroy()}
  })

  it('keeps the original capture independent from a JavaScript source mutating submitted keys and nested values', async () => {
    const f = await open()
    let pending = false, originalContext: unknown, writes = 0, verifies = 0
    let accepted: Awaited<ReturnType<Save>> = []
    Object.assign(f.executor, {hasUnconfirmedSave: () => pending})
    f.save.mockImplementation(async command => {
      const change = command.changes[0]!, row = change.changes.changed![0]!
      if (!pending) {
        writes++; originalContext = change.context
        const applied = structuredClone(row)
        accepted = [{metaName: 'Items', added: [], deleted: [], changed: [applied], changedFields: [['title']],
          context: query('Items', [applied, {id: 'B', title: 'Before B'}])}]
        Reflect.set(change.identity, 'metaName', 'Other')
        if (!change.tableConfig?.crudConfig) throw new Error('table config fixture missing')
        Reflect.set(change.tableConfig.crudConfig, 'timeout', 999)
        Reflect.set(row, 'id', 'B')
        const payload = row['payload']
        if (typeof payload !== 'object' || payload === null) throw new Error('nested fixture value missing')
        Reflect.set(payload, 'value', 'mutated by source')
        pending = true
        return accepted.map(receipt => ({...receipt, changed: [row]}))
      }
      verifies++
      expect(change.context).toBe(originalContext)
      expect(change.identity.metaName).toBe('Items')
      expect(change.tableConfig?.crudConfig?.timeout).toBe(1000)
      expect(row).toMatchObject({id: 'A', title: 'Submitted', payload: {value: 'original'}})
      pending = false
      return accepted
    })
    try {
      f.view.updateEditingValue('A', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      f.view.updateEditingValue('A', 'payload', {value: 'later input'})
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(writes).toBe(1); expect(verifies).toBe(1)
      expect(f.view.getEditingRow('A')?.['payload']).toEqual({value: 'later input'})
    } finally {f.dataSet.destroy()}
  })

  it.each(['changed', 'deleted'] as const)('rejects duplicate %s identities before accepting either submitted row', async action => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, [action]: [receipt[action][0]!, receipt[action][0]!]}))
      if (action === 'changed') {
        f.view.updateEditingValue('A', 'title', 'Edited A'); f.view.updateEditingValue('B', 'title', 'Edited B')
      } else {
        await f.view.removeRow('A'); await f.view.removeRow('B')
      }
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      const pending = action === 'changed' ? f.view.dirtyTracking.dirtyRowIds : f.view.dirtyTracking.pendingDeleteIds
      expect([...pending].sort()).toEqual(['A', 'B'])
      expect(f.save).toHaveBeenCalledOnce()
    } finally {f.dataSet.destroy()}
  })

  it('rejects duplicate allocated primary keys without replacing local added identities', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map(row => ({...row, id: 'SAME'}))}))
      await f.view.addRow({title: 'New A'}); await f.view.addRow({title: 'New B'})
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect([...f.view.dirtyTracking.pendingCreateIds].sort()).toEqual(['TEMP1', 'TEMP2'])
      expect(f.view.rows.some(row => row['id'] === 'SAME')).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('rejects an unrelated single-row update receipt while retaining the original edit', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, changed: [{id: 'OTHER', title: 'Wrong'}]}))
      f.view.updateEditingValue('A', 'title', 'Edited A')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.view.dirtyTracking.dirtyRowIds.has('A')).toBe(true)
      expect(f.view.rows.find(row => row['id'] === 'A')?.['title']).toBe('Edited A')
    } finally {f.dataSet.destroy()}
  })

  it('rejects an allocated key already held by a retained formal row without accepting an earlier update', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map(row => ({...row, id: 'A'}))}))
      f.view.updateEditingValue('A', 'title', 'Edited A')
      await f.view.addRow({title: 'New'})
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.view.rows.map(row => row['id'])).toEqual(['A', 'B', 'TEMP1'])
      expect(f.view.dirtyTracking.dirtyRowIds.has('A')).toBe(true)
      expect(f.view.dirtyTracking.pendingCreateIds.has('TEMP1')).toBe(true)
    } finally {f.dataSet.destroy()}
  })

  it('does not replace another unsaved added row or its selection when saving only one target', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map(row => ({...row, id: 'TEMP2'}))}))
      await f.view.addRow({title: 'First'}); const second = await f.view.addRow({title: 'Second'})
      if (!('id' in second)) throw new Error('second added row missing')
      f.view.setCurrentRow(second); f.view.setSelectedRows([second])
      await expect(f.dataSet.saveChanges({views: [{tableName: 'Items', viewId: 'default', ids: ['TEMP1']}]}))
        .rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.view.rows.map(row => row['id'])).toEqual(['A', 'B', 'TEMP1', 'TEMP2'])
      expect(f.view.currentRow?.['id']).toBe('TEMP2')
      expect(f.view.selectedRows.map(row => row['id'])).toEqual(['TEMP2'])
      expect([...f.view.dirtyTracking.pendingCreateIds].sort()).toEqual(['TEMP1', 'TEMP2'])
    } finally {f.dataSet.destroy()}
  })

  it('can accept a new row using a formal key explicitly deleted by the same batch', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map(row => ({...row, id: 'A'}))}))
      await f.view.removeRow('A'); await f.view.addRow({title: 'Replacement'})
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.view.rows.map(row => row['id'])).toEqual(['B', 'A'])
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('rejects an allocation that steals another added identity in the same submitted group', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map((row, index) => ({...row, id: index === 0 ? 'TEMP2' : 'CREATED2'}))}))
      await f.view.addRow({title: 'First'}); await f.view.addRow({title: 'Second'})
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.view.rows.map(row => row['id'])).toEqual(['A', 'B', 'TEMP1', 'TEMP2'])
      expect([...f.view.dirtyTracking.pendingCreateIds].sort()).toEqual(['TEMP1', 'TEMP2'])
    } finally {f.dataSet.destroy()}
  })

  it('accepts an added row whose original unique identity is retained by the service', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, added: receipt.added.map(row => ({...row, id: 'TEMP1'}))}))
      await f.view.addRow({title: 'New'})
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.view.rows.map(row => row['id'])).toEqual(['A', 'B', 'TEMP1'])
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('accepts a complete update receipt in a different order', async () => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, changed: [...receipt.changed].reverse(), changedFields: [...receipt.changedFields].reverse()}))
      f.view.updateEditingValue('A', 'title', 'Edited A'); f.view.updateEditingValue('B', 'title', 'Edited B')
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.view.rows.map(row => row['title'])).toEqual(['Edited A', 'Edited B'])
    } finally {f.dataSet.destroy()}
  })

  it('accepts distinct allocated primary keys for ordinary added rows', async () => {
    const f = await open()
    try {
      await f.view.addRow({title: 'New A'}); await f.view.addRow({title: 'New B'})
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.view.rows.map(row => row['id'])).toEqual(['A', 'B', 'CREATED1', 'CREATED2'])
    } finally {f.dataSet.destroy()}
  })

  it.each(['changed', 'deleted'] as const)('does not confirm an array masquerading as a %s key', async action => {
    const f = await open()
    try {
      f.transform(receipt => ({...receipt, [action]: [{...receipt[action][0], id: ['A']}]}))
      if (action === 'changed') f.view.updateEditingValue('A', 'title', 'Edited A')
      else await f.view.removeRow('A')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.view.hasUnconfirmedSave).toBe(true)
      expect(f.save).toHaveBeenCalledOnce()
    } finally {f.dataSet.destroy()}
  })
})
