import {expect,it,vi} from 'vitest'
import {DataSpaceQueryContext, DataSpaceQueryTable, SparkData, type DataView} from '@spark-appworks/spark-data'
import {nodeToActionDescriptor} from '../../page/actions/node-to-descriptor'
import {capturePatchSelection,dispatchSinglePatch} from '../../page/actions/patch-dispatch'
import {createMemoryHistory,createRouter} from 'vue-router'
import {executeActionDescriptor} from '../../page/actions/action-executor'
import {buildPageService} from '../../page/services/buildPageService'
import {buildActionRouter} from '../../page/services/providePageRuntimeServices'

it.each([undefined,null,0,1,'false','pending',{action:'unknown'},{}])(
  'does not choose either branch for an unrecognized confirmation %j', async choice => {
    const service = buildPageService(createRouter({history:createMemoryHistory(),routes:[]}), {
      confirmService:{confirm:async()=>choice,alert:async()=>undefined},
    })
    const show = vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const message = (text:string) => ({action:'show-message' as const,message:text})
    await executeActionDescriptor({action:'confirm',message:'继续',onConfirm:message('办理'),
      onCancel:message('撤销'),then:message('完成')},{
      getDataSet:()=>null,resolveView:()=>null,getRouter:()=>null,getPageService:()=>service,
    })
    expect(show).toHaveBeenCalledOnce()
    expect(show).toHaveBeenCalledWith(expect.stringContaining('PAGE_CONFIRM_RESULT_INVALID'),'error')
  })

it.each([true,'confirm',{action:'confirm'},false,'cancel','close',{action:'cancel'},{action:'close'}])(
  'recognizes an explicit confirmation choice %j', async choice => {
    const service = buildPageService(createRouter({history:createMemoryHistory(),routes:[]}), {
      confirmService:{confirm:async()=>choice,alert:async()=>undefined},
    })
    const action = typeof choice === 'object' ? choice.action : choice
    await expect(service.showConfirm('继续')).resolves.toBe(action === true || action === 'confirm')
  })

it.each(['confirm','cancel','nested','follow-up','unchanged','unselected'])(
  'keeps the chosen branch attached to its original confirmation (%s)',async mode=>{
    const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
    const show=vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const message=(text:string)=>({action:'show-message' as const,message:text})
    const choice={action:'confirm' as const,message:'办理',onConfirm:message('办理'),onCancel:message('取消')}
    const root={action:'confirm' as const,message:'继续',onConfirm:choice,then:message('完成')}
    let calls=0
    service.showConfirm=async()=>{
      if(++calls===1){
        if(mode==='confirm'||mode==='nested')choice.onConfirm=choice.onCancel
        if(mode==='cancel')choice.onCancel=choice.onConfirm
        if(mode==='unselected')choice.onCancel=message('未选择')
        if(mode==='follow-up')root.then=choice.onCancel
      }
      return mode!=='cancel'
    }
    await executeActionDescriptor(mode==='nested'||mode==='follow-up'?root:choice,{
      getDataSet:()=>null,resolveView:()=>null,getRouter:()=>null,getPageService:()=>service,
    })
    expect(show.mock.calls.map(([text])=>text)).toEqual(mode==='unchanged'||mode==='unselected'?['办理']:[])
  })

it.each(['changed','rejected','replacement','stable'])('checks the original row key after a single edit (%s)',async mode=>{
  const ds=SparkData.createDataSet({dataSetName:'Tickets',tables:{Ticket:{tableName:'Ticket',
    columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'name',type:'string'}],
    views:{default:{rows:[{id:0,name:'original'}]}}}}})
  const view=ds.getView('Ticket','default')!,row=view.rows[0]!
  view.setCurrentRow(row)
  const edit=vi.spyOn(view,'editRowById').mockImplementation(async (_id,_patch,applied)=>{
    if(mode==='changed'||mode==='rejected')row['id']=9
    if(mode==='rejected')throw Error('original failure')
    if(mode==='replacement'){
      view.replaceRows([{id:0,name:'applied'}])
      view.setCurrentRow(view.rows[0]!)
      applied?.(view.rows[0]!)
    }
    return true
  })
  try{
    const result=await dispatchSinglePatch({
      ctx:{getDataSource:()=>view,getDataSet:()=>ds,resolveView:()=>view,getRouter:()=>null,getPageService:()=>null},
      view,row,id:0,scope:undefined,patch:{name:'applied'},decorator:{action:'set-field',field:'name',value:'applied'},
    })
    expect(edit).toHaveBeenCalledExactlyOnceWith(0,{name:'applied'},expect.any(Function))
    expect(result).toBe(mode==='stable'||mode==='replacement'?true:undefined)
  }finally{ds.destroy()}
})

it('stops the selected batch when the first item changes a key field but retains its computed key',()=>{
  const ds=SparkData.createDataSet({dataSetName:'Tickets',tables:{Ticket:{tableName:'Ticket',
    columns:[{name:'group',type:'string',isPrimaryKey:true},{name:'id',type:'number',isPrimaryKey:true}],
    views:{default:{rows:[{group:'A',id:1},{group:'B',id:1}]}}}}})
  try{
    const view=ds.getView('Ticket','default')!,row=view.rows[0]!
    view.setSelectedRows([...view.rows])
    const batch=capturePatchSelection({view,rows:view.selectedRows,decorator:{action:'patch',target:'selected'},
      ctx:{getDataSource:()=>view,getDataSet:()=>ds,resolveView:()=>view,getRouter:()=>null,getPageService:()=>null}})
    expect(batch.live()).toBe(true)
    const key=view.getPkKey(row)
    row['group']='C'
    expect(view.getPkKey(row)).toBe(key)
    expect(batch.live()).toBe(false)
  }finally{ds.destroy()}
})

it.each(['missing','removed','replaced','unrelated','stable'])('requires the original route registration after navigation (%s)',async mode=>{
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  const route={path:'/ticket/:key',name:'ticket',component:{render:()=>null}}
  if(mode!=='missing')router.addRoute(route)
  router.beforeResolve(()=>{
    if(mode==='removed')router.removeRoute('ticket')
    if(mode==='replaced')router.addRoute({...route})
    if(mode==='unrelated')router.addRoute({path:'/other',component:route.component})
  })
  const result=await buildActionRouter(router).push('/ticket/K')
  if(mode==='stable'||mode==='unrelated')expect(result).toBeUndefined()
  else expect(result).toBe(false)
})

it.each([{target:'selected'},{target:''},{target:null},{confirmMessage:true}])(
  'never widens malformed discard settings to the whole inherited view (%j)',props=>{
    expect(()=>nodeToActionDescriptor({type:'r-button',props:{action:'discard-changes',...props}})).toThrow('discard-changes')
  })
it.each([{dataViewKey:' '},{dataViewKey:42}])(
  'rejects a malformed discard dataViewKey before inheriting the view (%j)',props=>{
    expect(()=>nodeToActionDescriptor({type:'r-button',props:{action:'discard-changes',...props}})).toThrow('动作 dataViewKey 必须是 scenarioId@modelName@viewId 或 modelName@viewId')
  })
type ConfirmDispatchAction = 'delete' | 'patch' | 'move'
type ConfirmDispatchChange =
  | 'current' | 'scope' | 'selected' | 'denied' | 'field' | 'rewrite' | 'cancel' | 'close'
  | 'outer-current' | 'outer-denied' | 'outer-rewrite' | 'default' | 'selected-stable' | 'stable'

function confirmChoice(change: ConfirmDispatchChange): unknown {
  if (change === 'cancel') return 'cancel'
  if (change === 'close') return 'close'
  return true
}

function confirmDispatchCases(): Array<{action: ConfirmDispatchAction; change: ConfirmDispatchChange}> {
  const shared: ConfirmDispatchChange[] = [
    'current', 'scope', 'denied', 'cancel', 'close', 'outer-current', 'outer-denied', 'stable',
  ]
  return (['delete', 'patch', 'move'] as const).flatMap(action => {
    const changes = [...shared]
    if (action !== 'move') changes.push('selected', 'selected-stable')
    if (action === 'delete') changes.push('default')
    if (action === 'patch') changes.push('field', 'rewrite', 'outer-rewrite')
    return changes.map(change => ({action, change}))
  })
}

it.each(confirmDispatchCases())(
  'rechecks the original $action target after confirmation ($change)', async ({action, change}) => {
    const ds = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{id: 0, name: 'A'}, {id: 1, name: 'B'}]}}}}})
    try {
      const view = ds.getView('Ticket', 'default')!
      const first = view.rows[0]!
      const second = view.rows[1]!
      const scope = {row: first}
      view.setCurrentRow(first)
      if (change === 'selected' || change === 'selected-stable') view.setSelectedRows([first])
      let rowWritable = true
      let fieldWritable = true
      vi.spyOn(view, 'deleteActionState').mockImplementation(() => rowWritable ? 'enabled' : 'disabled')
      vi.spyOn(view, 'editActionState').mockImplementation(() => rowWritable ? 'enabled' : 'disabled')
      const access = view.fieldAccess.bind(view)
      vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => ({
        ...access(row, field), write: fieldWritable ? 'allowed' as const : 'denied' as const,
      }))
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      const edit = vi.spyOn(view, 'editRowById').mockResolvedValue(true)
      const move = vi.spyOn(view, 'moveTreeNode').mockResolvedValue(first)
      const patch = {name: 'new'}
      const target = change === 'selected' || change === 'selected-stable' ? 'selected' as const
        : change === 'scope' ? 'scope' as const : 'current' as const
      const skipInnerConfirm = change.startsWith('outer')
      const inner = action === 'delete'
        ? {action, target, ...(change === 'default' ? {} : {confirmMessage: skipInnerConfirm ? '' : '确认删除'})}
        : action === 'patch'
          ? {action, target, patch, confirmMessage: skipInnerConfirm ? '' : '确认更新'}
          : {action, target: change === 'scope' ? 'scope' as const : 'current' as const, newParentId: null,
            confirmMessage: skipInnerConfirm ? '' : '确认移动'}
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (change === 'current' || change === 'outer-current') view.setCurrentRow(second)
          if (change === 'scope') scope.row = second
          if (change === 'selected') view.setSelectedRows([second])
          if (change === 'denied' || change === 'outer-denied') rowWritable = false
          if (change === 'field') fieldWritable = false
          if (change === 'rewrite' || change === 'outer-rewrite') patch.name = 'rewritten'
          return confirmChoice(change)
        }, alert: async () => undefined},
      })
      const confirm = vi.spyOn(service, 'showConfirm')
      vi.spyOn(service, 'showMessage').mockImplementation(() => {})
      const descriptor = change.startsWith('outer')
        ? {action: 'confirm' as const, message: '确认', onConfirm: inner}
        : inner
      await executeActionDescriptor(descriptor, {
        getDataSet: () => ds, getDataSource: () => view, resolveView: () => view,
        getRouter: () => null, getPageService: () => service,
      }, {scope})
      expect(confirm).toHaveBeenCalledOnce()
      const dispatched = change === 'stable' || change === 'default' || change === 'selected-stable'
      if (action === 'delete') expect(remove.mock.calls.map(([id]) => id)).toEqual(dispatched ? [0] : [])
      if (action === 'patch') expect(edit.mock.calls.map(([id, value]) => [id, value])).toEqual(dispatched ? [[0, {name: 'new'}]] : [])
      if (action === 'move') expect(move.mock.calls).toEqual(dispatched ? [[0, null, undefined]] : [])
    } finally {ds.destroy()}
  })

it.each(['confirm', 'prompt', 'same-row', 'after-dispatch', 'current', 'trigger'] as const)(
  'pins the host row source through confirmation and delivery (%s)', async mode => {
    const {view, destroy} = await openConfirmTickets()
    try {
      const [first, second] = view.rows
      if (!first || !second) throw Error('missing ticket rows')
      view.setCurrentRow(first)
      const scope = mode === 'trigger' ? {row:second} : {}
      const service = buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
      const show = vi.spyOn(service,'showMessage').mockImplementation(() => {})
      vi.spyOn(service, 'showConfirm').mockImplementation(async () => {
        if (mode === 'confirm' || mode === 'same-row') Reflect.set(scope, 'row', mode === 'confirm' ? second : first)
        return true
      })
      vi.spyOn(service, 'showPrompt').mockImplementation(async () => {
        Reflect.set(scope, 'row', second)
        return 'confirmed'
      })
      const invoke = vi.fn(async (_command: string, _input: unknown) => {
        if (mode === 'after-dispatch') Reflect.set(scope, 'row', second)
        return {}
      })
      const success = '已办理原工单'
      const action = {
        action:'host-command' as const, command:'ticket.open', input:{key:{$rowKey:true}, name:{$row:'name'}},
        successMessage:success, ...(mode === 'prompt' ? {prompt:{message:'输入'}} : {}),
      }
      await executeActionDescriptor({action:'confirm',message:'确认',onConfirm:action}, {
        getDataSet:()=>view.dataSet ?? null, getDataSource:()=>view, resolveView:()=>view,
        getRouter:()=>null, getPageService:()=>service, invokeHostCommand:invoke,
      }, {scope})
      const chosen = mode === 'trigger' ? second : first
      const stable = mode === 'current' || mode === 'trigger'
      if (stable || mode === 'after-dispatch') {
        expect(invoke).toHaveBeenCalledExactlyOnceWith('ticket.open',{key:chosen['id'],name:chosen['name']})
      } else expect(invoke).not.toHaveBeenCalled()
      expect(show.mock.calls.some(([text]) => text === success)).toBe(stable)
    } finally {destroy()}
  },
)

it.each([null,undefined])('does not capture the current row for an explicitly empty navigation scope (%s)',async value=>{
  const ds=SparkData.createDataSet({dataSetName:'Tickets',tables:{Ticket:{tableName:'Ticket',
    columns:[{name:'id',type:'number',isPrimaryKey:true}],views:{default:{rows:[{id:0}]}}}}})
  try{
    const view=ds.getView('Ticket','default')!
    view.setCurrentRow(view.rows[0]!)
    const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
    vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const capture=vi.spyOn(view,'captureReadRow')
    const router={push:vi.fn()}
    const scope={row:view.rows[0]!}
    Reflect.set(scope,'row',value)
    await executeActionDescriptor({action:'navigate',path:'/ticket/{id}'},{
      getDataSet:()=>ds,getDataSource:()=>view,resolveView:()=>view,getRouter:()=>router,getPageService:()=>service,
    },{scope})
    expect(capture).not.toHaveBeenCalled()
    expect(router.push).not.toHaveBeenCalled()
  }finally{ds.destroy()}
})

it.each(['original','draft','other','read','stable'])('binds confirmation to the target field value and draft (%s)', async mode => {
  const {captureMutationTarget} = await import('../../page/actions/action-data')
  const ds = SparkData.createDataSet({dataSetName:'Tickets',tables:{Ticket:{tableName:'Ticket',
    columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'name',type:'string'},{name:'other',type:'string'}],
    views:{default:{rows:[{id:0,name:'original',other:'x'}]}}}}})
  try {
    const view = ds.getView('Ticket','default')!, row = view.rows[0]!
    view.setCurrentRow(row)
    let visible = true
    const access = view.fieldAccess.bind(view)
    vi.spyOn(view,'fieldAccess').mockImplementation((record,field) => ({...access(record,field),
      read:visible ? 'visible' as const : 'masked' as const}))
    const current = captureMutationTarget({action:'patch',target:'current',patch:{name:'new'}},view,undefined)
    if (mode === 'original') row['name'] = 'changed'
    if (mode === 'draft') view.updateEditingValue(0,'name','changed')
    if (mode === 'other') view.updateEditingValue(0,'other','changed')
    if (mode === 'read') visible = false
    expect(current(view)).toBe(mode === 'stable' || mode === 'other')
  } finally {ds.destroy()}
})

it.each(['saving','unknown','local'])('checks pending submissions before offering discard (%s)',async mode=>{
  const {isActionDescriptorDisabled} = await import('../../page/actions/executor-helpers')
  const ds=SparkData.createDataSet({dataSetName:'Tickets',tables:{Ticket:{tableName:'Ticket',
    columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'name',type:'string'}],
    views:{default:{rows:[{id:0,name:'original'}]}}}}})
  try {
    const view=ds.getView('Ticket','default')!
    view.updateEditingValue(0,'name','later')
    vi.spyOn(view,'hasUnconfirmedSave','get').mockReturnValue(mode==='unknown')
    view.mutating = mode==='saving'
    const action={action:'discard-changes' as const, target:'all' as const,confirmMessage:'取消？'}
    expect(isActionDescriptorDisabled(action,view)).toBe(mode!=='local')
  } finally {ds.destroy()}
})

it('allows an omitted optional route JSON value without accepting a missing required or malformed value',async()=>{
  const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
  const messages=vi.spyOn(service,'showMessage').mockImplementation(()=>{})
  const invokeHostCommand=vi.fn(async()=>({}))
  const run=(query:Record<string,unknown>,optional:boolean)=>executeActionDescriptor({
    action:'host-command',command:'inspect',input:{source:{$route:'source',parse:'json',optional}},
  },{getDataSet:()=>null,resolveView:()=>null,getPageService:()=>service,getRouter:()=>null,
    getRouteQuery:()=>query,invokeHostCommand})
  await run({},true)
  expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('inspect',{source:undefined})
  await run({},false)
  for(const source of [null,'','{',['{}','{}']])await run({source},true)
  expect(invokeHostCommand).toHaveBeenCalledOnce()
  expect(messages).toHaveBeenCalledTimes(5)
  await run({source:'null'},true)
  expect(invokeHostCommand).toHaveBeenLastCalledWith('inspect',{source:null})
  await run({source:'{"key":0}'},true)
  expect(invokeHostCommand).toHaveBeenLastCalledWith('inspect',{source:{key:0}})
})

it.each(['current','scope'] as const)('withdraws %s messages while the original read is unavailable',async target=>{
  let fail=false
  const {view,destroy}=await openConfirmTickets(()=>fail)
  try {
    const row=view.rows[0]
    if(!row) throw Error('missing row')
    view.setCurrentRow(row)
    const scope={row}
    const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
    const show=vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const desc={action:'message-row' as const,target,dataViewKey:'Ticket@default',message:'record:{name}',then:{action:'show-message' as const,message:'continued'}} as const
    const run=()=>executeActionDescriptor(desc,{getDataSet:()=>view.dataSet??null,resolveView:()=>view,getPageService:()=>service,getRouter:()=>null},{scope})
    await run()
    expect(show.mock.calls.map(([text])=>text)).toContain('record:A')
    show.mockClear()
    fail=true
    await view.refresh()
    expect(view.loadingError?.message).toContain('query denied')
    expect(view.rows[0]).toBe(row)
    await run()
    expect(show.mock.calls.map(([text])=>text).filter(text=>text==='continued'||text.startsWith('record:'))).toEqual([])
    expect(show).toHaveBeenCalledWith('读取失败，请重新查询','warning')
    fail=false
    const retry=view.refresh()
    show.mockClear()
    await run()
    expect(show.mock.calls.map(([text])=>text).filter(text=>text==='continued'||text.startsWith('record:'))).toEqual([])
    expect(show).toHaveBeenCalledWith('正在读取，请稍后查看','warning')
    await retry
    const fresh=view.rows[1]
    if (!fresh) throw Error('missing new row')
    view.setCurrentRow(fresh)
    scope.row=fresh
    show.mockClear()
    await run()
    expect(show.mock.calls.map(([text])=>text)).toEqual(['record:B','continued'])
  }finally{destroy()}
})

async function openConfirmTickets(failed?:()=>boolean): Promise<{view: DataView; destroy: () => void}> {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'Tickets', scenarioId: 'SCENE',
    tables: {Ticket: {
      tableName: 'Ticket', modelBinding: {modelId: 'MODEL', modelName: 'Ticket'},
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}, {name: 'parentId', type: 'number'}],
      views: {default: {commitMode: 'staged', rows: [{id: 0, name: 'A', parentId: 0}, {id: 1, name: 'B', parentId: 1}]}},
    }},
  })
  const view = dataSet.getView('Ticket', 'default')
  if (!view) throw new Error('Ticket@default missing')
  const identity = {scenarioId: 'SCENE', metaName: 'Ticket'}
  const table = new DataSpaceQueryTable(identity)
  const rows = view.rows.map(row => ({...row, lingma_sys_params: {r: [], e: ['name', 'parentId'], d: true, h: [], m: []}}))
  view.bindQueryExecutor({executeQuery: async () => {
    if (failed?.()) throw Error('query denied')
    return new DataSpaceQueryContext({
    identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: rows.length}}}),
    })
  }})
  await view.loadFromServer()
  return {view, destroy: () => dataSet.destroy()}
}

it.each([
  ['host-command', 'current'],
  ['host-command', 'scope'],
  ['host-command', 'stable'],
  ['host-command', 'scope-stable'],
  ['append-row', 'current'],
  ['append-row', 'scope'],
  ['append-row', 'stable'],
  ['append-row', 'scope-stable'],
  ['set-field', 'current'],
  ['set-field', 'stable'],
  ['navigate', 'current'],
  ['navigate', 'scope'],
  ['navigate', 'stable'],
  ['navigate', 'scope-stable'],
  ['message-row', 'current'],
  ['message-row', 'scope'],
  ['message-row', 'stable'],
  ['message-row', 'scope-stable'],
  ['discard-changes', 'current'],
  ['discard-changes', 'stable'],
] as const)('rechecks the original %s target after confirmation (%s)', async (action, change) => {
  const {view, destroy} = await openConfirmTickets()
  try {
    const first = view.rows[0]!
    const second = view.rows[1]!
    const scoped = change === 'scope' || change === 'scope-stable'
    const scope = scoped ? {row: first} : undefined
    view.setCurrentRow(scoped ? second : first)
    if (action === 'discard-changes') view.updateEditingValue(0, 'name', 'draft-A')
    const add = vi.spyOn(view, 'addRow').mockResolvedValue({id: 2, name: 'child', parentId: 0})
    const edit = vi.spyOn(view, 'editRowById').mockResolvedValue(true)
    const invokeHostCommand = vi.fn(async (_command: string, _input: unknown) => ({}))
    const router = {push: vi.fn()}
    const inner = action === 'host-command'
      ? {action, command: 'ticket.open', input: {key: {$rowKey: true}}}
      : action === 'append-row'
        ? {action, inheritFieldMap: {parentId: 'id'}}
        : action === 'set-field'
          ? {action, field: 'name', value: 'picked'}
          : action === 'navigate'
            ? {action, path: '/ticket/{id}'}
            : action === 'message-row'
              ? {action, target: scoped ? 'scope' as const : 'current' as const, message: '{name}'}
              : {action, target: 'current' as const, confirmMessage: '取消修改'}
    const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
      confirmService: {confirm: async () => {
        if (change === 'current') view.setCurrentRow(second)
        if (change === 'scope' && scope) scope.row = second
        return true
      }, alert: async () => undefined},
    })
    const confirm = vi.spyOn(service, 'showConfirm')
    const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
    const descriptor = action === 'discard-changes'
      ? inner
      : {action: 'confirm' as const, message: '确认', onConfirm: inner}
    await executeActionDescriptor(descriptor, {
      getDataSet: () => view.dataSet ?? null, getDataSource: () => view, resolveView: () => view,
      getRouter: () => router, getPageService: () => service, invokeHostCommand,
    }, scope ? {scope} : {})
    expect(confirm).toHaveBeenCalled()
    const dispatched = change === 'stable' || change === 'scope-stable'
    if (action === 'host-command') {
      expect(invokeHostCommand.mock.calls.map(([, input]) => input)).toEqual(dispatched ? [{key: 0}] : [])
    }
    if (action === 'append-row') {
      expect(add.mock.calls.map(([payload]) => payload)).toEqual(dispatched ? [expect.objectContaining({parentId: 0})] : [])
    }
    if (action === 'set-field') {
      expect(edit.mock.calls.map(([id, patch]) => [id, patch])).toEqual(change === 'stable' ? [[0, {name: 'picked'}]] : [])
    }
    if (action === 'navigate') {
      expect(router.push.mock.calls.map(([path]) => path)).toEqual(dispatched ? ['/ticket/0'] : [])
    }
    if (action === 'message-row') {
      if (dispatched) expect(show).toHaveBeenCalledWith('A', 'info')
      else expect(show).not.toHaveBeenCalledWith('A', 'info')
    }
    if (action === 'discard-changes') {
      expect(view.getEditingPatch(0)).toEqual(change === 'stable' ? undefined : {name: 'draft-A'})
    }
  } finally {destroy()}
})

it.each(['confirm', 'cancel', 'skip', 'rebind'] as const)(
  'honors builtin refresh confirmation (%s)', async mode => {
    const first = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}], views: {default: {rows: [{id: 0}]}}}}})
    const second = SparkData.createDataSet({dataSetName: 'Other', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}], views: {default: {rows: [{id: 1}]}}}}})
    try {
      const view = first.getView('Ticket', 'default')!
      const other = second.getView('Ticket', 'default')!
      let active = view
      const refresh = vi.spyOn(view, 'requestRefresh').mockResolvedValue({success: true, refreshStatus: 'read'})
      const replacement = vi.spyOn(other, 'requestRefresh')
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (mode === 'rebind') active = other
          return mode !== 'cancel'
        }, alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      await executeActionDescriptor({
        action: 'refresh', dataViewKey: 'Ticket@default',
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定刷新？'}),
      }, {
        getDataSet: () => first, resolveView: () => active, getRouter: () => null, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      expect(refresh).toHaveBeenCalledTimes(mode === 'confirm' || mode === 'skip' ? 1 : 0)
      expect(replacement).not.toHaveBeenCalled()
    } finally {first.destroy(); second.destroy()}
  })

it.each(['confirm', 'cancel', 'skip', 'rewrite'] as const)(
  'honors builtin save-dataset confirmation (%s)', async mode => {
    const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', scenarioId: 'SCENE', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{id: 0, name: 'A'}]}}}}})
    try {
      const view = dataSet.getView('Ticket', 'default')!
      view.updateEditingValue(0, 'name', 'draft')
      vi.spyOn(view, 'editActionState').mockReturnValue('enabled')
      const access = view.fieldAccess.bind(view)
      vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => ({
        ...access(row, field), write: 'allowed' as const,
      }))
      const save = vi.spyOn(dataSet, 'saveChanges').mockResolvedValue({success: true, data: {
        viewCount: 1, appliedEditingRows: 1, failedEditingRows: 0, createdCount: 0, savedCount: 1,
        deletedCount: 0, failedCount: 0, failedViews: [], viewResults: [],
      }})
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (mode === 'rewrite') {
            view.discardPendingChanges([0])
            view.updateEditingValue(0, 'name', 'draft')
          }
          return mode !== 'cancel'
        }, alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      await executeActionDescriptor({
        action: 'save-dataset', scenarioId: 'SCENE',
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定保存？'}),
      }, {
        getDataSet: id => id === 'SCENE' ? dataSet : null, resolveView: () => view, getRouter: () => null, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      expect(save).toHaveBeenCalledTimes(mode === 'confirm' || mode === 'skip' ? 1 : 0)
    } finally {dataSet.destroy()}
  })

it.each(['confirm', 'cancel', 'skip', 'rebind'] as const)(
  'honors builtin append-row confirmation (%s)', async mode => {
    const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{id: 0, name: 'A'}]}, other: {rows: [{id: 1, name: 'B'}]}}}}})
    try {
      const view = dataSet.getView('Ticket', 'default')!
      const other = dataSet.getView('Ticket', 'other')!
      let active = view
      vi.spyOn(view, 'addActionState').mockReturnValue('enabled')
      vi.spyOn(other, 'addActionState').mockReturnValue('enabled')
      const add = vi.spyOn(view, 'addRow').mockResolvedValue({id: 2, name: 'C'})
      const replacement = vi.spyOn(other, 'addRow')
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (mode === 'rebind') active = other
          return mode !== 'cancel'
        }, alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      await executeActionDescriptor({
        action: 'append-row', dataViewKey: 'Ticket@default', appendPayload: {name: 'B'},
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定新增？'}),
      }, {
        getDataSet: () => dataSet, resolveView: () => active, getRouter: () => null, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      expect(add).toHaveBeenCalledTimes(mode === 'confirm' || mode === 'skip' ? 1 : 0)
      expect(replacement).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

it.each(['confirm', 'cancel', 'skip'] as const)(
  'honors builtin message-row confirmation (%s)', async mode => {
    const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{id: 0, name: 'A'}]}}}}})
    try {
      const view = dataSet.getView('Ticket', 'default')!
      view.setCurrentRowById(0)
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => mode !== 'cancel', alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
      await executeActionDescriptor({
        action: 'message-row', dataViewKey: 'Ticket@default', target: 'current', message: 'A',
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定查看？'}),
      }, {
        getDataSet: () => dataSet, resolveView: () => view, getRouter: () => null, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      if (mode === 'cancel') expect(show).not.toHaveBeenCalledWith('A', 'info')
      else expect(show).toHaveBeenCalledWith('A', 'info')
    } finally {dataSet.destroy()}
  })

it.each(['confirm', 'cancel', 'skip'] as const)(
  'honors builtin host-command confirmation (%s)', async mode => {
    const invokeHostCommand = vi.fn(async () => ({}))
    const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
      confirmService: {confirm: async () => mode !== 'cancel', alert: async () => undefined},
    })
    const showConfirm = vi.spyOn(service, 'showConfirm')
    await executeActionDescriptor({
      action: 'host-command', command: 'inspect',
      ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定执行？'}),
    }, {
      getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => service,
      invokeHostCommand,
    })
    expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
    expect(invokeHostCommand).toHaveBeenCalledTimes(mode === 'confirm' || mode === 'skip' ? 1 : 0)
  })

it.each(['confirm', 'cancel', 'skip', 'rebind'] as const)(
  'honors builtin navigate confirmation (%s)', async mode => {
    const {view, destroy} = await openConfirmTickets()
    try {
      view.setCurrentRow(view.rows[0]!)
      const router = {push: vi.fn()}
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (mode === 'rebind') view.setCurrentRow(view.rows[1]!)
          return mode !== 'cancel'
        }, alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      vi.spyOn(service, 'showMessage').mockImplementation(() => {})
      await executeActionDescriptor({
        action: 'navigate', path: '/ticket/{id}', dataViewKey: 'SCENE@Ticket@default',
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定跳转？'}),
      }, {
        getDataSet: () => view.dataSet ?? null, getDataSource: () => view, resolveView: () => view,
        getRouter: () => router, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      expect(router.push.mock.calls.map(([path]) => path)).toEqual(
        mode === 'confirm' || mode === 'skip' ? ['/ticket/0'] : [],
      )
    } finally {destroy()}
  })

it.each(['confirm', 'cancel', 'skip', 'rebind'] as const)(
  'honors builtin open confirmation (%s)', async mode => {
    let visible = false
    const original = {open: vi.fn(() => {visible = true}), isVisible: () => visible}
    const replacement = {open: vi.fn(), isVisible: () => false}
    let active = original
    const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
      confirmService: {confirm: async () => {
        if (mode === 'rebind') active = replacement
        return mode !== 'cancel'
      }, alert: async () => undefined},
    })
    const showConfirm = vi.spyOn(service, 'showConfirm')
    vi.spyOn(service, 'showMessage').mockImplementation(() => {})
    await executeActionDescriptor({
      action: 'open', target: 'detail',
      ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定打开？'}),
    }, {
      getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => service,
      resolveOverlay: () => active,
    })
    expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
    expect(original.open).toHaveBeenCalledTimes(mode === 'confirm' || mode === 'skip' ? 1 : 0)
    expect(replacement.open).not.toHaveBeenCalled()
  })

it.each(['confirm', 'cancel', 'skip', 'rebind'] as const)(
  'honors builtin set-field confirmation (%s)', async mode => {
    const {view, destroy} = await openConfirmTickets()
    try {
      view.setCurrentRow(view.rows[0]!)
      const edit = vi.spyOn(view, 'editRowById').mockResolvedValue(true)
      const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
        confirmService: {confirm: async () => {
          if (mode === 'rebind') view.setCurrentRow(view.rows[1]!)
          return mode !== 'cancel'
        }, alert: async () => undefined},
      })
      const showConfirm = vi.spyOn(service, 'showConfirm')
      vi.spyOn(service, 'showMessage').mockImplementation(() => {})
      await executeActionDescriptor({
        action: 'set-field', dataViewKey: 'SCENE@Ticket@default', field: 'name', value: 'picked',
        ...(mode === 'skip' ? {confirmMessage: ''} : {confirmMessage: '确定赋值？'}),
      }, {
        getDataSet: () => view.dataSet ?? null, getDataSource: () => view, resolveView: () => view,
        getRouter: () => null, getPageService: () => service,
      })
      expect(showConfirm).toHaveBeenCalledTimes(mode === 'skip' ? 0 : 1)
      expect(edit.mock.calls.map(([id, patch]) => [id, patch])).toEqual(
        mode === 'confirm' || mode === 'skip' ? [[0, {name: 'picked'}]] : [],
      )
    } finally {destroy()}
  })

it('reports a missing page service instead of silently skipping prompt append', async () => {
  const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
    views: {default: {rows: [{id: 0, name: 'A'}]}}}}})
  try {
    const view = dataSet.getView('Ticket', 'default')!
    vi.spyOn(view, 'addActionState').mockReturnValue('enabled')
    const add = vi.spyOn(view, 'addRow')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await executeActionDescriptor({
        action: 'append-row', dataViewKey: 'Ticket@default', prompt: {field: 'name'},
      }, {
        getDataSet: () => dataSet, resolveView: () => view, getRouter: () => null, getPageService: () => null,
      })
      expect(add).not.toHaveBeenCalled()
      expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
    } finally {error.mockRestore()}
  } finally {dataSet.destroy()}
})

it('reports an empty row message instead of silently returning', async () => {
  const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
    views: {default: {rows: [{id: 0, name: ''}]}}}}})
  try {
    const view = dataSet.getView('Ticket', 'default')!
    view.setCurrentRowById(0)
    const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
    const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
    await executeActionDescriptor({
      action: 'message-row', dataViewKey: 'Ticket@default', target: 'current', message: '   ',
    }, {
      getDataSet: () => dataSet, resolveView: () => view, getRouter: () => null, getPageService: () => service,
    })
    expect(show).toHaveBeenCalledWith(expect.stringContaining('消息'), 'warning')
  } finally {dataSet.destroy()}
})

it('reports a stale refresh target after confirmation instead of silently returning', async () => {
  const first = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}], views: {default: {rows: [{id: 0}]}}}}})
  const second = SparkData.createDataSet({dataSetName: 'Other', tables: {Ticket: {tableName: 'Ticket',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}], views: {default: {rows: [{id: 1}]}}}}})
  try {
    const view = first.getView('Ticket', 'default')!
    const other = second.getView('Ticket', 'default')!
    let active = view
    const refresh = vi.spyOn(view, 'requestRefresh')
    const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
      confirmService: {confirm: async () => {active = other; return true}, alert: async () => undefined},
    })
    const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
    await executeActionDescriptor({
      action: 'refresh', dataViewKey: 'Ticket@default', confirmMessage: '确定刷新？',
    }, {
      getDataSet: () => first, resolveView: () => active, getRouter: () => null, getPageService: () => service,
    })
    expect(refresh).not.toHaveBeenCalled()
    expect(show).toHaveBeenCalledWith(expect.stringContaining('刷新目标已变化'), 'warning')
  } finally {first.destroy(); second.destroy()}
})

it.each(['show-message', 'alert', 'confirm'] as const)(
  'reports a missing page service instead of silently skipping %s', async action => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const descriptor = action === 'confirm'
        ? {action, message: '继续', onConfirm: {action: 'show-message' as const, message: '办理'}}
        : {action, message: '提示'}
      await executeActionDescriptor(descriptor, {
        getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => null,
      })
      expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
    } finally {error.mockRestore()}
  })

it('reports a missing router instead of silently skipping navigate', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
  await executeActionDescriptor({action: 'navigate', path: '/ticket'}, {
    getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => service,
  })
  expect(show).toHaveBeenCalledWith(expect.stringContaining('页面路由未就绪'), 'error')
})

it('reports a missing overlay instead of silently skipping open', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const show = vi.spyOn(service, 'showMessage').mockImplementation(() => {})
  await executeActionDescriptor({action: 'open', target: 'detail'}, {
    getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => service,
  })
  expect(show).toHaveBeenCalledWith(expect.stringContaining('页面弹窗未就绪'), 'error')
})

it('reports a missing page service instead of silently skipping host-command prompt', async () => {
  const invokeHostCommand = vi.fn(async () => ({}))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await executeActionDescriptor({
      action: 'host-command', command: 'inspect', prompt: {message: '请输入'},
    }, {
      getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => null,
      invokeHostCommand,
    })
    expect(invokeHostCommand).not.toHaveBeenCalled()
    expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
  } finally {error.mockRestore()}
})

it('reports a missing page service instead of silently skipping a blocked action warning', async () => {
  const dataSet = SparkData.createDataSet({dataSetName: 'Tickets', tables: {Ticket: {tableName: 'Ticket',
    columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
    views: {default: {rows: [{id: 0, name: 'A'}]}}}}})
  try {
    const view = dataSet.getView('Ticket', 'default')!
    view.setCurrentRowById(0)
    vi.spyOn(view, 'editActionState').mockReturnValue('disabled')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await executeActionDescriptor({
        action: 'patch', target: 'current', dataViewKey: 'Ticket@default', field: 'name', value: 'B',
      }, {
        getDataSet: () => dataSet, resolveView: () => view, getRouter: () => null, getPageService: () => null,
      })
      expect(error.mock.calls.flat().join(' ')).toMatch(/PAGE_SERVICE|权限/)
    } finally {error.mockRestore()}
  } finally {dataSet.destroy()}
})

it('reports a missing page service instead of silently skipping host-command result alert', async () => {
  const invokeHostCommand = vi.fn(async () => ({name: 'A'}))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await executeActionDescriptor({
      action: 'host-command', command: 'inspect', resultAlertTitle: '详情',
    }, {
      getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => null,
      invokeHostCommand,
    })
    expect(invokeHostCommand).toHaveBeenCalledOnce()
    expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
  } finally {error.mockRestore()}
})

it('reports a missing page service instead of silently skipping host-command success message', async () => {
  const invokeHostCommand = vi.fn(async () => ({name: 'A'}))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await executeActionDescriptor({
      action: 'host-command', command: 'inspect', successMessage: '已读取',
    }, {
      getDataSet: () => null, resolveView: () => null, getRouter: () => null, getPageService: () => null,
      invokeHostCommand,
    })
    expect(invokeHostCommand).toHaveBeenCalledOnce()
    expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
  } finally {error.mockRestore()}
})

it.each(['own','other','changed','ordinary','later','separate'])('withdraws only a failed scoped projection (%s)',async mode=>{
  const ds=SparkData.createDataSet({dataSetName:'Local',tables:{Result:{tableName:'Result',
    columns:[{name:'name',type:'string'}],views:{default:{rows:[]},separate:{rows:[]}}}}})
  const view=ds.getView('Result','default')!
  const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
  vi.spyOn(service,'showMessage').mockImplementation(()=>{})
  let attempts=0
  const invokeHostCommand=vi.fn(async()=>{
    if (++attempts===1) return {steps:[{name:'A'}],...(mode==='ordinary'?{}:{assertCurrent:()=>undefined})}
    if (attempts===3) return {steps:[{name:'B'}],assertCurrent:()=>undefined}
    if (mode==='changed') view.replaceRows([{name:'new'}])
    if (mode==='later') await run('review')
    throw Error('核验失败')
  })
  async function run(command:string):Promise<void> {
    await executeActionDescriptor({action:'host-command',command,resultPath:'steps',resultDataViewKey:mode==='separate' && attempts===1?'Result@separate':'Result@default'},
      {getDataSet:()=>ds,getPageService:()=>service,getRouter:()=>null,invokeHostCommand,resolveView:key=>key==='Result@separate'?ds.getView('Result','separate')!:view})
  }
  try {
    await run('review')
    expect(view.rows[0]?.['name']).toBe('A')
    await run(mode==='other'?'other':'review')
    expect(view.rows.map(item=>item['name'])).toEqual(mode==='own'?[]:[mode==='changed'?'new':mode==='later'?'B':'A'])
    expect(attempts).toBe(mode==='later'?3:2)
  } finally {ds.destroy()}
})
