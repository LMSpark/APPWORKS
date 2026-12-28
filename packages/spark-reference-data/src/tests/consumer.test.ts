import {expect,it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {DictionaryConsumer} from '../index'

function definitionFixture() {
  const modelName = '_Base_DictType'
  const data = DataSet.fromJson({scenarioId:'dictionary',tables:{[modelName]:{
    modelBinding:{modelName,modelId:'definition'},views:{default:{autoLoad:false}},
    columns:['rowid','AppId','TypeName','txt','val','secondValue'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
  }}})
  const definition = {rowid:'D',AppId:'A',TypeName:'状态',txt:'名称',val:'编码',secondValue:'扩展'}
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

it('refreshes other named views after an earlier denial and rejects a stale caller',async()=>{
  const modelName='_Base_DictData'
  const data=DataSet.fromJson({scenarioId:'dictionary',tables:{[modelName]:{
    modelBinding:{modelName,modelId:'entry'},views:{default:{autoLoad:false},a:{autoLoad:false},b:{autoLoad:false}},
    columns:['rowid','typeid','txt','val'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
  }}})
  const first=data.getView(modelName,'a')!, second=data.getView(modelName,'b')!
  let rejected=false, changed=false
  try {
    for(const view of [first,second])view.filterExpression={field:'typeid',operator:'eq',value:'T'}
    for(const view of [first,second])view.bindQueryExecutor({executeQuery:async()=>{
      if(rejected && view===first)throw Error('读取被拒绝')
      return {
        rows:[{rowid:changed?'replacement':'E',typeid:'T',txt:rejected?'新选项':'旧选项',val:'0'},{rowid:'D',typeid:'T',txt:'旧选项',val:0}],total:2,countReported:true,
        resultPrimaryKey:'rowid',rowKey:row=>row['rowid'],assertIdentity:()=>undefined,
        readFieldAccess:()=>'visible',fieldAccess:()=>({read:'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
        addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',
        createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
      }
    }})
    await DictionaryConsumer.refreshOptions([first,second],()=>undefined)
    const verify = (value:string|number) => DictionaryConsumer.verifyChoices([{view:first,value}],()=>undefined)
    const textChoice = await verify('0')
    const numericChoice = await verify(0)
    numericChoice.assertCurrent()
    await first.refresh()
    expect(numericChoice.assertCurrent).toThrow()
    changed=true
    expect(await textChoice.readback(()=>undefined)).toBe('changed')
    expect(await numericChoice.readback(()=>undefined)).toBe('current')
    await expect(numericChoice.readback(()=>{throw Error('已切换')})).rejects.toThrow('已切换')
    await expect(verify('0')).rejects.toThrow('原字典条目')
    await verify(0)
    expect(first.rows[0]?.['rowid']).toBe('E')
    await expect(verify('absent')).rejects.toThrow('不可见')
    rejected=true
    await expect(DictionaryConsumer.refreshOptions([first,second],()=>undefined)).rejects.toThrow('读取被拒绝')
    expect(second.rows[0]?.['txt']).toBe('新选项')
    let current=true
    const late=DictionaryConsumer.refreshOptions([second],()=>{if(!current)throw Error('已切换')})
    current=false
    await expect(late).rejects.toThrow('已切换')
  } finally {data.destroy()}
})

it('extends only the explicitly selected definition projection and preserves its query policy',()=>{
  const {data,source}=definitionFixture()
  try {
    source.queryConfig={fields:['rowid','TypeName'],allPages:true}
    DictionaryConsumer.includeApplicationId(source)
    DictionaryConsumer.includeApplicationId(source)
    expect(source.queryConfig).toMatchObject({fields:['rowid','TypeName','AppId'],allPages:true})
  } finally {data.destroy()}
})

it('rejects an unchanged dictionary name and fields when its original owning application changed or became unreadable',async()=>{
  const {data,definition,hidden,verify}=definitionFixture()
  try {
    await verify()
    definition.AppId='B'
    await expect(verify()).rejects.toThrow(/所属应用/)
    definition.AppId='A'
    hidden.add('AppId')
    await expect(verify()).rejects.toThrow(/所属应用/)
  } finally {data.destroy()}
})
