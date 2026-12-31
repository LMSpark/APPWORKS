import {expect,it} from 'vitest'
import {DataSet,buildDataViewKey,type DataViewKey} from '@spark-appworks/spark-data'
import {DictionaryChoiceDraft,DictionaryConsumer} from '../index'

function definitionFixture() {
  const modelName = '_Base_DictType'
  const data = DataSet.fromJson({scenarioId:'dictionary',tables:{[modelName]:{
    modelBinding:{modelName,modelId:'definition'},views:{default:{autoLoad:false}},
    columns:['rowid','AppId','lingma_sys_is_delete','TypeName','txt','val','secondValue'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
  }}})
  const definition = {rowid:'D',AppId:'A',lingma_sys_is_delete:0,TypeName:'状态',txt:'名称',val:'编码',secondValue:'扩展'}
  const source = data.getView(modelName,'default')!
  const hidden = new Set<string>()
  const reply = {total:1, countReported:true, rows:[definition]}
  source.bindQueryExecutor({executeQuery:async () => ({
    ...reply, rows:structuredClone(reply.rows), resultPrimaryKey:'rowid',rowKey:row=>row['rowid'],assertIdentity:()=>undefined,
    readFieldAccess:(_row,field)=>hidden.has(field)?'invisible':'visible',
    fieldAccess:(_key,field)=>({read:hidden.has(field)?'invisible':'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
    addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',
    createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
  })})
  const selection = {id:'D',applicationId:'A',name:'状态',outputs:[{value:'txt',label:'名称'},{value:'exVal_1',label:'扩展'}]}
  const verify=()=>DictionaryConsumer.verifyDefinitions(source,[selection],()=>undefined)
  return {data,source,definition,hidden,reply,verify}
}

it('projects the selected dictionary fields from a fresh query without replacing the picker row',async()=>{
  const {data,source,definition,hidden,verify}=definitionFixture()
  try {
    await source.refresh()
    const original=source.rows[0]
    hidden.add('val')
    await verify()
    definition.secondValue='其他'
    await expect(verify()).rejects.toThrow(/字典/)
    definition.secondValue='扩展'
    hidden.add('secondValue')
    await expect(verify()).rejects.toThrow(/字典/)
    expect(source.rows[0]).toBe(original)
    expect(source.dataTable?.viewList).toHaveLength(1)
  } finally {data.destroy()}
})

it('does not accept an incomplete, duplicate or same-named substitute definition',async()=>{
  const {data,definition,reply,verify}=definitionFixture()
  try {
    reply.total=2
    await expect(verify()).rejects.toThrow()
    reply.rows=[definition,{...definition}]
    await expect(verify()).rejects.toThrow()
    reply.total=1
    reply.rows=[{...definition,rowid:'D2'}]
    await expect(verify()).rejects.toThrow(/字典/)
  } finally {data.destroy()}
})

const definitionTable={
  modelBinding:{modelName:'_Base_DictType',modelId:'definitions'},
  columns:['rowid','AppId','dictionaryType','lingma_sys_is_delete'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
  views:{default:{autoLoad:false}},
} as const

function bindDefinitions(data:DataSet,beforeRead?:()=>void){
  const view=data.getView('_Base_DictType')!
  const definitionKey=buildDataViewKey('_Base_DictType','default',data.scenarioId!)
  const row={rowid:'T',AppId:'SHARED',dictionaryType:'0',lingma_sys_is_delete:0}
  const hidden=new Set<string>()
  const reply={rows:[row],total:1,reads:0}
  view.bindQueryExecutor({executeQuery:async()=>{
    reply.reads++
    beforeRead?.()
    return {
      rows:structuredClone(reply.rows),total:reply.total,countReported:true,resultPrimaryKey:'rowid',rowKey:r=>r['rowid'],assertIdentity:()=>undefined,
      readFieldAccess:(_r,field)=>hidden.has(field)?'invisible':'visible',
      fieldAccess:(_key,field)=>({read:hidden.has(field)?'invisible':'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
      addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
    }
  }})
  return {view,definitionKey,row,hidden,reply}
}

function namedChoices() {
  const modelName='_Base_DictData'
  const data=DataSet.fromJson({scenarioId:'dictionary',tables:{_Base_DictType:definitionTable,[modelName]:{
    modelBinding:{modelName,modelId:'entry'},views:{default:{autoLoad:false},a:{autoLoad:false},b:{autoLoad:false}},
    columns:['rowid','typeid','txt','val'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
  }}})
  const first=data.getView(modelName,'a')!, second=data.getView(modelName,'b')!
  const a=buildDataViewKey(modelName,'a','dictionary'), b=buildDataViewKey(modelName,'b','dictionary')
  const {definitionKey,view:definitions,hidden,reply,row}=bindDefinitions(data)
  const input={definitionKey,keys:[a,b],resolve:(key:DataViewKey)=>key===definitionKey?definitions:key===a?first:second,assertCurrent:()=>undefined}
  const state={rejected:false,changed:false,reads:Array<string>(),rename:true}
  for(const view of [first,second])view.filterExpression={field:'typeid',operator:'eq',value:'T'}
  for(const view of [first,second])view.bindQueryExecutor({executeQuery:async()=>{
    state.reads.push(view.viewId)
    if(state.rejected && view===first)throw Error('读取被拒绝')
    return {
      rows:[{rowid:state.changed?'replacement':'E',typeid:'T',txt:state.rejected && state.rename?'新选项':'旧选项',val:'0'},{rowid:'D',typeid:'T',txt:'旧选项',val:0}],total:2,countReported:true,
      resultPrimaryKey:'rowid',rowKey:row=>row['rowid'],assertIdentity:()=>undefined,
      readFieldAccess:()=>'visible',fieldAccess:()=>({read:'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
      addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',
      createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
    }
  }})
  return {data,input,first,second,reply,state,row,hidden,a,b,definitionKey,definitions}
}

it.each(['首项拒读','末项可用','定义未读全','中途切域'])('多来源复查遇到%s仍按原顺序交付或中止，原批可独立重读',async mode=>{
  const {data,input,first,second,reply,state}=namedChoices()
  try {
    await DictionaryConsumer.refreshOptions(input)
    const selections=[
      DictionaryConsumer.captureChoice({rowId:1,field:'a',view:first,value:'0'}),
      DictionaryConsumer.captureChoice({rowId:1,field:'b',view:second,value:'0'}),
      DictionaryConsumer.captureChoice({rowId:2,field:'a',view:first,value:0}),
    ]
    const check=await DictionaryConsumer.verifyChoices(selections,input.assertCurrent)
    state.reads.length=0
    state.rejected=mode!=='定义未读全'
    state.rename=mode!=='末项可用'
    if(mode==='定义未读全')reply.total++
    if(mode==='中途切域'){
      await expect(check.readback(()=>{if(state.reads.length)throw Error('已切换')})).rejects.toThrow('已切换')
      expect(state.reads).toEqual(['a'])
      expect(first.rows).toHaveLength(2)
      expect(second.rows).toHaveLength(2)
      return
    }
    const report=await check.readback(input.assertCurrent)
    expect(reply.reads).toBe(3)
    expect(state.reads).toEqual(state.rejected?['a','b']:[])
    expect(report).toEqual({complete:false,items:[
      {rowId:1,field:'a',state:'unread'},
      {rowId:1,field:'b',state:!state.rejected?'unread':state.rename?'renamed':'current'},
      {rowId:2,field:'a',state:'unread'},
    ]})
    expect(Object.isFrozen(report)).toBe(true)
    expect(first.rows).toHaveLength(0)
    expect(second.rows).toHaveLength(state.rename?0:2)
    reply.total=1
    state.rejected=false
    const recovered=await check.readback(input.assertCurrent)
    expect(recovered.complete).toBe(true)
    expect(recovered.items.map(item=>item.state)).toEqual(['current','current','current'])
    expect(first.dataTable?.viewList).toHaveLength(3)
    expect(first.rows).toHaveLength(0)
  } finally {data.destroy()}
})

it('refreshes other named views after an earlier denial and rejects a stale caller',async()=>{
  const {data,input,first,second,reply,state,row,hidden,a,b,definitionKey,definitions}=namedChoices()
  try {
    await expect(DictionaryConsumer.refreshOptions({...input,keys:[]})).rejects.toThrow('为空')
    await expect(DictionaryConsumer.refreshOptions({...input,keys:[a,a]})).rejects.toThrow('重复')
    const initial=await DictionaryConsumer.refreshOptions(input)
    expect(reply.reads).toBe(1)
    expect(definitions.dataTable?.viewList).toHaveLength(1)
    expect(initial.get(a)?.()).toEqual({kind:'ready'})
    expect(initial.get(b)?.()).toEqual({kind:'ready'})
    const picked = DictionaryConsumer.captureChoice({rowId:1,field:'choice',view:first,value:'0'})
    const verify = async (value:string|number) => DictionaryConsumer.verifyChoices([DictionaryConsumer.captureChoice({rowId:1,field:'choice',view:first,value})],()=>undefined)
    await expect(DictionaryConsumer.verifyChoices([picked,picked],()=>undefined)).rejects.toThrow('重复')
    await expect(DictionaryConsumer.verifyChoices([],()=>undefined)).rejects.toThrow('为空')
    const textChoice = await verify('0')
    const numericChoice = await verify(0)
    numericChoice.assertCurrent()
    await first.refresh()
    expect(numericChoice.assertCurrent).toThrow()
    state.changed=true
    expect(await textChoice.readback(()=>undefined)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'replaced'}]})
    expect(await numericChoice.readback(()=>undefined)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'current'}]})
    await expect(numericChoice.readback(()=>{throw Error('已切换')})).rejects.toThrow('已切换')
    expect(first.rows).toHaveLength(0)
    await expect(verify('0')).rejects.toThrow()
    await first.refresh()
    await expect(verify(0)).rejects.toThrow()
    await DictionaryConsumer.refreshOptions(input)
    await verify(0)
    expect(first.rows[0]?.['rowid']).toBe('replacement')
    await expect(verify('absent')).rejects.toThrow('不可见')
    await DictionaryConsumer.refreshOptions(input)
    await expect(DictionaryConsumer.verifyChoices([picked],()=>undefined)).rejects.toThrow('重新选择')
    expect(Object.isFrozen(picked)).toBe(true)
    const selected=await verify('0')
    row.dictionaryType='1'
    expect(await selected.readback(()=>undefined)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'definitionChanged'}]})
    expect(first.rows).toHaveLength(0)
    await DictionaryConsumer.refreshOptions(input)
    await selected.readback(()=>undefined)
    expect(first.rows).toHaveLength(2)
    for(const field of ['AppId','lingma_sys_is_delete','dictionaryType']){
      hidden.add(field)
      const blocked=await DictionaryConsumer.refreshOptions({...input,keys:[a]})
      expect(blocked.get(a)?.().kind).toBe('unavailable')
      expect(first.rows).toHaveLength(0)
      expect(second.rows).toHaveLength(2)
      hidden.clear()
    }
    reply.total=2
    const incomplete=await DictionaryConsumer.refreshOptions(input)
    expect(incomplete.get(b)?.().kind).toBe('unavailable')
    expect(second.rows).toHaveLength(0)
    reply.total=1
    state.rejected=true
    const partial=await DictionaryConsumer.refreshOptions(input)
    expect(partial.get(a)?.()).toMatchObject({kind:'unavailable',message:expect.stringContaining('读取被拒绝')})
    expect(partial.get(b)?.()).toEqual({kind:'ready'})
    expect(initial.get(a)?.().kind).toBe('unavailable')
    expect(initial.get(b)?.().kind).toBe('unavailable')
    expect(second.rows[0]?.['txt']).toBe('新选项')
    const wrong=await DictionaryConsumer.refreshOptions({...input,resolve:key=>key===definitionKey?definitions:second})
    expect(wrong.get(a)?.().kind).toBe('unavailable')
    expect(wrong.get(b)?.().kind).toBe('ready')
    let current=true
    const late=DictionaryConsumer.refreshOptions({...input,keys:[b],assertCurrent:()=>{if(!current)throw Error('已切换')}})
    current=false
    await expect(late).rejects.toThrow('已切换')
  } finally {data.destroy()}
})

it('extends only the explicitly selected definition projection and preserves its query policy',()=>{
  const {data,source}=definitionFixture()
  try {
    source.queryConfig={fields:['rowid','TypeName'],allPages:true}
    DictionaryConsumer.includeDefinitionIdentity(source)
    DictionaryConsumer.includeDefinitionIdentity(source)
    expect(source.queryConfig).toMatchObject({fields:['rowid','TypeName','AppId','lingma_sys_is_delete'],allPages:true})
  } finally {data.destroy()}
})

it('rejects an unchanged dictionary name and fields when its original owning application changed or became unreadable',async()=>{
  const {data,definition,hidden,verify}=definitionFixture()
  try {
    await verify()
    definition.lingma_sys_is_delete=1
    await expect(verify()).rejects.toThrow('字典定义不可用')
    definition.lingma_sys_is_delete=0
    hidden.add('lingma_sys_is_delete')
    await expect(verify()).rejects.toThrow('字典定义不可用')
    hidden.clear()
    definition.AppId='B'
    await expect(verify()).rejects.toThrow(/所属应用/)
    definition.AppId='A'
    hidden.add('AppId')
    await expect(verify()).rejects.toThrow(/所属应用/)
  } finally {data.destroy()}
})

function draftFixture(){
  const data=DataSet.fromJson({scenarioId:'choices',tables:{
    _Base_DictType:definitionTable,
    Items:{modelBinding:{modelId:'items',modelName:'Items'},columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'choice',type:'string'},{name:'memo',type:'string'}],
      views:{default:{autoLoad:false}}},
    _Base_DictData:{modelBinding:{modelId:'source',modelName:'_Base_DictData'},
      columns:['rowid','typeid','val','txt'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
      views:{default:{autoLoad:false}}},
  }})
  const source=data.getView('Items')!, options=data.getView('_Base_DictData')!
  source.commitMode='staged'
  source.bindQueryExecutor({executeQuery:async()=>({
    rows:[{id:1,choice:'old',memo:''},{id:2,choice:'old',memo:''}],total:2,countReported:true,resultPrimaryKey:'id',rowKey:row=>row['id'],assertIdentity:()=>undefined,
    readFieldAccess:()=>'visible',fieldAccess:()=>({read:'visible',write:'allowed',component:'editable',required:false,writeMode:'editable'}),
    addActionState:()=>'hidden',editActionState:()=>'enabled',deleteActionState:()=>'hidden',createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
  })})
  options.filterExpression={field:'typeid',operator:'eq',value:'T'}
  const entry={rowid:'entry',typeid:'T',val:'a',txt:'甲'}
  const reply={rows:[entry],total:1}
  let nextRead: (()=>Promise<void>) | undefined
  options.bindQueryExecutor({executeQuery:async()=>{
    const before=nextRead
    nextRead=undefined
    await before?.()
    return {
      ...reply,rows:structuredClone(reply.rows),countReported:true,resultPrimaryKey:'rowid',rowKey:row=>row['rowid'],assertIdentity:()=>undefined,
      readFieldAccess:()=>'visible',fieldAccess:()=>({read:'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
      addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
    }
  }})
  const guard=()=>undefined
  const draft=new DictionaryChoiceDraft(source,[{field:'choice',options:()=>options}])
  const beforeRead=(read:()=>Promise<void>)=>{nextRead=read}
  return {data,draft,source,options,entry,reply,guard,beforeRead}
}

it.each(['定义删除','定义拒读','条目拒读','条目空集','同值换键','来源有效','切域','刷新后迟回'])('备注变更与%s并发，只撤下已确认失效的原次候选',async mode=>{
  const {data,draft,source,options,entry,reply,beforeRead}=draftFixture()
  try {
    let current=true
    const guard=()=>{if(!current)throw Error('执行域已切换')}
    let onDefinition:(()=>void)|undefined
    const {definitionKey,view,row}=bindDefinitions(data,()=>onDefinition?.())
    const key=buildDataViewKey('_Base_DictData','default','choices')
    const refresh=()=>DictionaryConsumer.refreshOptions({definitionKey,keys:[key],assertCurrent:guard,resolve:k=>k===key?options:view})
    await source.refresh()
    const initial=await refresh()
    source.updateEditingValue(1,'choice','a')
    const edit=()=>source.updateEditingValue(1,'memo','新备注')
    if(mode.startsWith('定义')){
      onDefinition=()=>{
        edit()
        if(mode==='定义拒读')throw Error('定义拒读')
        row.lingma_sys_is_delete=1
      }
    }else beforeRead(async()=>{
      edit()
      if(mode==='来源有效')return
      if(mode==='同值换键'){entry.rowid='next';return}
      if(mode==='条目空集'){reply.rows=[];reply.total=0;return}
      if(mode==='切域')current=false
      if(mode==='刷新后迟回'){
        entry.rowid='fresh'
        await refresh()
      }
      throw Error('原条目拒读')
    })
    await expect(draft.verify([1],guard)).rejects.toThrow(mode==='切域'?'执行域已切换':'草稿已变化')
    expect(source.getEditingPatch(1)).toEqual({choice:'a',memo:'新备注'})
    if(mode==='刷新后迟回')expect(options.rows[0]?.['rowid']).toBe('fresh')
    else if(mode==='来源有效'||mode==='切域')expect(options.rows[0]?.['rowid']).toBe('entry')
    else {
      expect(options.rows).toHaveLength(0)
      expect(initial.get(key)?.().kind).toBe('unavailable')
    }
  } finally {draft.dispose();data.destroy()}
})

it.each(['换键','改名','改值','撤销','查询未读全','释放','原视图未刷新','旧查询迟回','文本编码冲突','同类型其他条目撤回'])('字典引用跟随原行和原选项，重读发现%s后不冒用新键',async mode=>{
  const {data,draft,source,options,entry,reply,guard,beforeRead}=draftFixture()
  try {
    if(mode==='同类型其他条目撤回'){
      reply.rows.push({rowid:'other',typeid:'T',val:'b',txt:'乙'})
      reply.total++
    }
    const {definitionKey,view}=bindDefinitions(data)
    const key=buildDataViewKey('_Base_DictData','default','choices')
    await source.refresh()
    await DictionaryConsumer.refreshOptions({definitionKey,keys:[key],assertCurrent:guard,resolve:k=>k===key?options:view})
    source.updateEditingValue(1,'choice','a')
    source.updateEditingValue(2,'choice','a')
    const both=await draft.verify([2,1],guard)
    const {items:results}=await both!.readback(guard)
    expect(results).toEqual([2,1].map(rowId=>({rowId,field:'choice',state:'current'})))
    expect(Object.isFrozen(results)).toBe(true)
    expect(results.every(item=>Object.isFrozen(item))).toBe(true)
    source.discardEditingRows([2])
    expect(draft.verify([2],guard)).toBeUndefined()
    const check=await draft.verify([1],guard)
    if(!check)throw Error('未捕获字典选择')
    check.assertCurrent()
    if(mode==='文本编码冲突'){
      reply.rows.push({...entry,rowid:'other',val:' A '})
      reply.total++
      expect(await check.readback(guard)).toEqual({complete:false,items:[{rowId:1,field:'choice',state:'unread'}]})
      expect(options.rows).toHaveLength(0)
      expect(source.getEditingPatch(1)).toEqual({choice:'a'})
      reply.rows.pop()
      reply.total--
      expect(await check.readback(guard)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'current'}]})
      return
    }
    if(mode==='旧查询迟回'){
      beforeRead(async()=>{
        entry.rowid='new'
        await options.refresh()
        throw Error('上一轮读取被拒绝')
      })
      expect(await check.readback(guard)).toEqual({complete:false,items:[{rowId:1,field:'choice',state:'unread'}]})
      expect(options.rows[0]?.['rowid']).toBe('new')
      expect(await check.readback(guard)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'replaced'}]})
      expect(options.rows[0]?.['rowid']).toBe('new')
      return
    }
    if(mode==='同类型其他条目撤回'){
      reply.rows.pop()
      reply.total--
      expect(await check.readback(guard)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:'current'}]})
      expect(options.rows).toHaveLength(0)
      expect(source.getEditingPatch(1)).toEqual({choice:'a'})
      return
    }
    if(mode==='原视图未刷新'||mode==='查询未读全'){
      if(mode==='原视图未刷新')entry.rowid='new'
      else reply.total++
      await expect(draft.verify([1],guard)).rejects.toThrow(mode==='原视图未刷新'?'原字典条目':'未读全')
      expect(options.rows).toHaveLength(0)
      expect(check.assertCurrent).toThrow()
      expect(source.getEditingPatch(1)).toEqual({choice:'a'})
      reply.total=1
      expect((await check.readback(guard)).items[0]?.state).toBe(mode==='原视图未刷新'?'replaced':'current')
      return
    }
    if(mode==='换键')entry.rowid='new'
    if(mode==='改名')entry.txt='乙'
    if(mode==='改值')entry.val='b'
    if(mode==='撤销'){reply.rows=[];reply.total=0}
    if(mode==='释放')draft.dispose()
    else await options.refresh()
    expect(check.assertCurrent).toThrow()
    const expected=mode==='撤销'?'missing':mode==='释放'?'current':mode==='换键'?'replaced':mode==='改名'?'renamed':'recoded'
    expect(await check.readback(guard)).toEqual({complete:true,items:[{rowId:1,field:'choice',state:expected}]})
    await expect(async()=>draft.verify([1],guard)).rejects.toThrow()
    expect(source.getEditingPatch(1)).toEqual({choice:'a'})
  } finally {draft.dispose();data.destroy()}
})

it.each(['删除','隐藏','空集','标志异常','归属变化'])('原定义%s只影响原选值，不借删除标记推断条目停用',async mode=>{
  const {data,input,first,reply,state,row,hidden}=namedChoices()
  try {
    await DictionaryConsumer.refreshOptions(input)
    const selected=DictionaryConsumer.captureChoice({rowId:1,field:'a',view:first,value:'0'})
    const check=await DictionaryConsumer.verifyChoices([selected],input.assertCurrent)
    state.reads.length=0
    row.lingma_sys_is_delete=1
    if(mode==='隐藏')hidden.add('lingma_sys_is_delete')
    if(mode==='空集'){reply.rows=[];reply.total=0}
    if(mode==='标志异常')row.lingma_sys_is_delete=9
    if(mode==='归属变化')row.AppId='OTHER'
    const expected=mode==='隐藏'?'definitionRestricted':mode==='空集'?'definitionMissing':
      mode==='标志异常'?'unread':mode==='归属变化'?'definitionChanged':'definitionDeleted'
    expect(await check.readback(input.assertCurrent)).toEqual({complete:mode!=='标志异常',items:[{rowId:1,field:'a',state:expected}]})
    expect(state.reads).toHaveLength(0)
    expect(first.rows).toHaveLength(0)
    hidden.clear()
    row.AppId='SHARED'
    row.lingma_sys_is_delete=0
    reply.rows=[row];reply.total=1
    expect(await check.readback(input.assertCurrent)).toEqual({complete:true,items:[{rowId:1,field:'a',state:'current'}]})
  } finally {data.destroy()}
})
