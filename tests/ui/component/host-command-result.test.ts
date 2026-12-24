import {expect, it, vi} from 'vitest'
import {SparkData, type DataViewKey} from '@spark-appworks/spark-data'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {navigationFixture, createPageService} from './zero-code-events.fixture'

const command = {action:'host-command', command:'ticket.read', resultDataViewKey:'NAV@Users@default' as DataViewKey, successMessage:'已读取'} as const

it.each(['confirm','sent','replace'])('preserves a newer result of the same query (%s)', async mode => {
  const {ds,view,ctx,service} = await navigationFixture('Bob')
  const refresh = async () => {
    if (mode === 'replace') view.replaceRows([{id:42,name:'New'}])
    else await view.loadFromServer()
  }
  service.showConfirm = async () => {
    if (mode === 'confirm') await refresh()
    return true
  }
  const invokeHostCommand = vi.fn(async () => {
    if (mode !== 'confirm') await refresh()
    return {id:42,name:'Old'}
  })
  try {
    await executeActionDescriptor({action:'confirm',message:'继续',onConfirm:command},{...ctx,invokeHostCommand})
    expect(invokeHostCommand).toHaveBeenCalledTimes(mode === 'confirm' ? 0 : 1)
    expect(view.rows.find(row=>row['id']===42)?.['name']).toBe(mode === 'replace' ? 'New' : 'Bob')
    expect(service.showMessage).not.toHaveBeenCalledWith('已读取','success')
  } finally {ds.destroy()}
})

it.each(['old-first','old-last','independent','cancel'])('publishes only the current command per result view (%s)',async mode=>{
  const ds=SparkData.createDataSet({dataSetName:'Local',tables:{Result:{tableName:'Result',
    columns:[{name:'name',type:'string'}],views:{default:{rows:[]},other:{rows:[]}}}}})
  const first=ds.getView('Result','default')!, second=ds.getView('Result','other')!
  const service=createPageService({showConfirm:async()=>false})
  let oldDone!:()=>void, newDone!:()=>void
  const old=new Promise<void>(resolve=>{oldDone=resolve})
  const next=new Promise<void>(resolve=>{newDone=resolve})
  const invokeHostCommand=vi.fn(async (name:string)=>{
    await (name==='old'?old:next)
    return {name}
  })
  const ctx={getDataSet:()=>ds,getPageService:()=>service,getRouter:()=>null,invokeHostCommand,
    resolveView:(key:DataViewKey)=>key==='Result@other'?second:first}
  const run=(name:string)=>({...command,command:name,resultDataViewKey:(name==='new'&&mode==='independent'?'Result@other':'Result@default') as DataViewKey})
  try{
    const a=executeActionDescriptor(run('old'),ctx)
    const b=executeActionDescriptor(mode==='cancel'?{action:'confirm',message:'继续',onConfirm:run('new')}:run('new'),ctx)
    if(mode==='old-first'){
      oldDone();await a
      expect(first.rows).toHaveLength(0)
    }
    newDone();await b
    oldDone();await a
    expect(first.rows[0]?.['name']).toBe(mode==='independent'||mode==='cancel'?'old':'new')
    expect(second.rows[0]?.['name']).toBe(mode==='independent'?'new':undefined)
    expect(invokeHostCommand).toHaveBeenCalledTimes(mode==='cancel'?1:2)
    expect(vi.mocked(service.showMessage).mock.calls.filter(([,kind])=>kind==='success')).toHaveLength(mode==='independent'?2:1)
  } finally {oldDone();newDone();ds.destroy()}
})

it.each(['command','method','alert','prompt'].flatMap(phase=>
  ['current','replaced','route','newer'].map(change=>({phase,change}))))(
  'reports a rejected $phase only to the original invocation ($change)',async({phase,change})=>{
    const {ds,view,service,ctx}=await navigationFixture('Bob')
    let id='A'
    ctx.getRouteQuery=()=>({id})
    const newer=vi.fn(async()=>({id:99,name:'New'}))
    const fail=async()=>{
      if(change==='replaced')view.replaceRows([{id:99,name:'New'}])
      if(change==='route')id='B'
      if(change==='newer')await executeActionDescriptor({...command,command:'ticket.new',successMessage:''},{...ctx,invokeHostCommand:newer})
      throw Error('original failure')
    }
    const select=vi.fn(async()=>phase==='method'?fail():{id:42,name:'Original'})
    const invokeHostCommand=vi.fn(async()=>phase==='command'?fail():{select})
    service.showPrompt=async()=>phase==='prompt'?fail():'yes'
    service.showAlert=async()=>{if(phase==='alert')await fail()}
    try{
      await executeActionDescriptor({...command,input:{id:{$route:'id'}},prompt:{message:'确认'},
        resultMethod:'select',resultAlertTitle:'详情',then:{action:'show-message',message:'next'}},{...ctx,invokeHostCommand})
      expect(invokeHostCommand).toHaveBeenCalledTimes(phase==='prompt'?0:1)
      expect(select).toHaveBeenCalledTimes(phase==='alert'||phase==='method'?1:0)
      expect(newer).toHaveBeenCalledTimes(change==='newer'?1:0)
      if(change==='current')expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('original failure'),'error')
      else expect(service.showMessage).not.toHaveBeenCalled()
      if(change==='newer'||change==='replaced')expect(view.rows[0]?.['name']).toBe('New')
    }finally{ds.destroy()}
  })

it.each(['foreign', 'changed-before-click', 'whole-row', 'original'])('checks the original query before opening a same-key ticket (%s)', async mode => {
  const a = await navigationFixture('A')
  const b = await navigationFixture('B')
  try {
    const row = (mode === 'foreign' ? a : b).view.rows[1]!
    if (mode === 'changed-before-click' || mode === 'whole-row') row['id'] = 1
    const invokeHostCommand = vi.fn(async () => ({}))
    await executeActionDescriptor({action: 'host-command', command: 'ticket.open', input: mode === 'whole-row' ? {record: {$row: true}} : {key: {$rowKey: true}}},
      {...b.ctx, invokeHostCommand}, {scope: {row}})
    if (mode === 'original') expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.open', {key: 42})
    else expect(invokeHostCommand).not.toHaveBeenCalled()
  } finally {
    a.ds.destroy()
    b.ds.destroy()
  }
})

it.each([
  {records:null, valid:false},
  {records:false, valid:false},
  {records:[{id:43}, null], valid:false},
  {records:[[42]], valid:false},
  {records:[], valid:true},
  {records:[{id:43},{id:44}], valid:true},
])('projects only a complete row set ($records)',async ({records,valid})=>{
  const {ds,view,ctx,service}=await navigationFixture('Bob')
  const original=[...view.rows]
  const invokeHostCommand=vi.fn(async()=>({records}))
  try {
    await executeActionDescriptor({...command,resultPath:'records',then:{action:'show-message',message:'next'}},
      {...ctx,invokeHostCommand})
    expect(invokeHostCommand).toHaveBeenCalledTimes(1)
    expect(valid ? view.rows.map(row=>({id:row['id']})) : view.rows).toEqual(valid?records:original)
    if(valid){
      expect(service.showMessage).toHaveBeenCalledWith('已读取','success')
      expect(service.showMessage).toHaveBeenCalledWith('next',expect.anything())
    }else{
      expect(view.rows[0]).toBe(original[0])
      expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('结果视图'),'error')
    }
  } finally {ds.destroy()}
})

it.each(['before','prompt','sent'])('protects draft rows in the host result view (%s)',async phase=>{
  const {ds,view,ctx,service}=await navigationFixture('Bob')
  const edit=()=>view.updateEditingValue(42,'name','draft')
  const invokeHostCommand=vi.fn(async()=>{
    if(phase==='sent')edit()
    return {id:42,name:'replacement'}
  })
  service.showPrompt=vi.fn(async()=>{
    if(phase==='prompt')edit()
    return 'ok'
  })
  try{
    if(phase==='before')edit()
    await executeActionDescriptor({...command,prompt:{message:'确认'},then:{action:'show-message',message:'next'}},
      {...ctx,invokeHostCommand})
    expect(invokeHostCommand).toHaveBeenCalledTimes(phase==='sent'?1:0)
    expect(service.showPrompt).toHaveBeenCalledTimes(phase==='before'?0:1)
    expect(view.getEditingPatch(42)).toMatchObject({name:'draft'})
    expect(view.rows[1]?.['name']).toBe('Bob')
    expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.any(String),'error')
  }finally{ds.destroy()}
})

it.each(['original','replaced','late','failed'])('refreshes only the calling list after a host command (%s)',async mode=>{
  const a=await navigationFixture('A')
  const b=await navigationFixture('B')
  const original=vi.spyOn(a.view,'requestRefresh')
  const replacement=vi.spyOn(b.view,'requestRefresh')
  let current=mode==='late'?null:a.view
  const invokeHostCommand=vi.fn(async()=>{
    if(mode==='failed')throw Error('未确认')
    if(mode!=='original')current=b.view
  })
  try{
    await executeActionDescriptor({action:'host-command',command:'ticket.dispatch',
      then:{action:'refresh',dataViewKey:command.resultDataViewKey,then:{action:'show-message',message:'已刷新'}}},
      {...a.ctx,resolveView:()=>current,invokeHostCommand})
    expect(invokeHostCommand).toHaveBeenCalledTimes(1)
    expect(replacement).not.toHaveBeenCalled()
    expect(original).toHaveBeenCalledTimes(mode==='original'?1:0)
    if(mode==='original')expect(a.service.showMessage).toHaveBeenCalledWith('已刷新',expect.anything())
    else expect(a.service.showMessage).not.toHaveBeenCalledWith('已刷新',expect.anything())
  }finally{a.ds.destroy();b.ds.destroy()}
})

it.each([true,false])('never dispatches a host command reassigned to the opposite choice (%s)',async confirmed=>{
  const {ds,service,ctx}=await navigationFixture('Bob')
  const decision={action:'confirm' as const,message:'继续',
    onConfirm:{...command,command:'ticket.dispatch'},onCancel:{...command,command:'ticket.cancel'}}
  service.showConfirm=async()=>{
    const original=decision.onConfirm
    decision.onConfirm=decision.onCancel
    decision.onCancel=original
    return confirmed
  }
  const invokeHostCommand=vi.fn(async()=>({id:42,name:'unexpected'}))
  try{
    await executeActionDescriptor(decision,{...ctx,invokeHostCommand})
    expect(invokeHostCommand).not.toHaveBeenCalled()
  }finally{ds.destroy()}
})

it.each(['original','changed','released','replaced-proof'])('rechecks the original ticket reference after awaiting a result method (%s)',async mode=>{
  const {ds,view,ctx,service}=await navigationFixture('Bob')
  let revision=1, active=true
  const reference={
    version:1,
    assertCurrent(){
      if(!active || this.version!==revision)throw Error('原工单引用已失效')
    },
    async detail(){
      await Promise.resolve()
      if(mode==='changed')revision++
      if(mode==='released')active=false
      if(mode==='replaced-proof'){revision++;this.assertCurrent=()=>{}}
      return {record:{id:42,name:'Detail'},assertCurrent:()=>{}}
    },
  }
  const alert=vi.fn(async()=>{})
  service.showAlert=alert
  try{
    await executeActionDescriptor({...command,resultMethod:'detail',resultPath:'record',resultAlertTitle:'详情',
      resultAlertPath:'record.name',then:{action:'show-message',message:'next'}},{...ctx,invokeHostCommand:async()=>reference})
    const valid=mode==='original'
    expect(view.rows.find(row=>row['id']===42)?.['name']).toBe(valid?'Detail':'Bob')
    expect(alert).toHaveBeenCalledTimes(valid?1:0)
    expect(vi.mocked(service.showMessage).mock.calls.some(([text])=>text==='已读取')).toBe(valid)
    expect(vi.mocked(service.showMessage).mock.calls.some(([text])=>text==='next')).toBe(valid)
  }finally{ds.destroy()}
})

it.each(['open','closed','reloaded'])('returns same-key orders only to their original node invocation (%s)',async mode=>{
  const {PageRuntime,PageTool,capturePageRuntimeCall}=await import('@spark-appworks/spark-project-model')
  const tool=new PageTool({pageId:'orders'})
  tool.markLoaded()
  let started=()=>{},release=()=>{}
  const waiting=new Promise<void>(resolve=>{started=resolve})
  const gate=new Promise<void>(resolve=>{release=resolve})
  const open=async (node:string)=>{
    const fixture=await navigationFixture(node)
    const runtime=new PageRuntime({tool,scenarioIds:['NAV','DEVICE'],mainScenarioId:'NAV',deferredScenarioIds:['DEVICE'],
      nodeInputs:{declarations:{mode:{type:'string',fixed:node}},args:{}},
      loadScenario:async id=>{
        if(id==='DEVICE')return SparkData.createDataSet({dataSetName:'Device',scenarioId:id,tables:{
          Device:{tableName:'Device',columns:[{name:'id',type:'number',isPrimaryKey:true}],views:{default:{},detail:{rows:[{id:42}]}}}}})
        return fixture.ds.destroyed ? (await navigationFixture('reopened')).ds : fixture.ds
      }})
    await runtime.load()
    const invokeHostCommand=vi.fn(async()=>({async detail(){
      if(node==='query'){started();await gate}
      return {id:42,name:`${node}-result`}
    }}))
    const run=()=>executeActionDescriptor({...command,resultMethod:'detail',input:{mode:{$pageInput:'mode'}},
      then:{action:'show-message',message:'next'}},{...fixture.ctx,invokeHostCommand,
      isCurrent:capturePageRuntimeCall(runtime),
      getPageInputs:()=>{
        const inputs=runtime.call.pageInputs
        if(!inputs)throw Error('缺少工单节点固定模式')
        return inputs
      },
      resolveView:key=>runtime.resolveView(key)??null})
    return {runtime,run,invokeHostCommand,service:fixture.service}
  }
  const a=await open('query'), b=await open('dispatch')
  try{
    expect(a.runtime.instanceId).not.toBe(b.runtime.instanceId)
    const pending=a.run()
    await Promise.race([waiting,pending.then(()=>{throw Error('原调用未等待详情')})])
    if(mode==='closed')a.runtime.dispose()
    if(mode==='reloaded')await a.runtime.reload()
    await b.runtime.ensureScenarioLoaded('DEVICE')
    expect(b.runtime.resolveView('DEVICE@Device@detail')?.rows[0]?.['id']).toBe(42)
    await b.run()
    release()
    await pending
    for(const [entry,node] of [[a,'query'],[b,'dispatch']] as const){
      expect(entry.invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.read',{mode:node})
      const delivered=entry===b||mode==='open'
      expect(vi.mocked(entry.service.showMessage).mock.calls.some(([text])=>text==='next')).toBe(delivered)
      if(entry.runtime.destroyed)continue
      const view=entry.runtime.resolveView('NAV@Users@default')!
      expect(view.queryContext).not.toHaveProperty('mode')
      expect(view.rows.find(row=>row['id']===42)?.['name']).toBe(delivered?`${node}-result`:'reopened')
    }
    if(!a.runtime.destroyed)expect(a.runtime.getDataSet('DEVICE')).toBeUndefined()
  }finally{release();a.runtime.dispose();b.runtime.dispose()}
})

it.each(['valid','projection','reference','detail','alert-failure','method-failure','direct','serialize'])(
  'keeps ticket proof through the last result handoff (%s)',async mode=>{
    const {ds,view,ctx,service}=await navigationFixture('Bob')
    let revision=1, detailRevision=1
    const detail={
      version:1,
      assertCurrent(){if(this.version!==detailRevision)throw Error('详情已换版')},
      record:{id:42,get name(){
        if(mode==='serialize')detailRevision++
        return 'Detail'
      }},
    }
    const original={
      version:1,
      assertCurrent(){if(this.version!==revision)throw Error('工单已换版')},
      async detail(){
        if(mode==='method-failure'){revision++;throw Error('过期方法异常')}
        return detail
      },
    }
    const replace=view.replaceRows.bind(view)
    vi.spyOn(view,'replaceRows').mockImplementation(rows=>{
      replace(rows)
      if(mode==='projection')revision++
    })
    const alert=vi.fn(async()=>{
      await Promise.resolve()
      if(mode==='reference'||mode==='alert-failure'){revision++;original.assertCurrent=()=>{}}
      if(mode==='detail'||mode==='direct'){detailRevision++;detail.assertCurrent=()=>{}}
      if(mode==='alert-failure')throw Error('过期弹窗异常')
    })
    service.showAlert=alert
    try{
      await executeActionDescriptor({...command,...(mode==='direct'?{}:{resultMethod:'detail'}),
        resultPath:'record',resultAlertTitle:'工单详情',resultAlertPath:'record.name',
        then:{action:'show-message',message:'next'}},{...ctx,invokeHostCommand:async()=>mode==='direct'?detail:original})
      const projected=mode!=='method-failure'&&mode!=='serialize'
      expect(view.rows.find(row=>row['id']===42)?.['name']).toBe(projected?'Detail':'Bob')
      expect(alert).toHaveBeenCalledTimes(projected&&mode!=='projection'?1:0)
      const messages=vi.mocked(service.showMessage).mock.calls.map(([text])=>text)
      expect(messages.includes('已读取')).toBe(mode==='valid')
      expect(messages.includes('next')).toBe(mode==='valid')
      expect(messages.join(' ')).not.toContain('过期')
    }finally{ds.destroy()}
  })
