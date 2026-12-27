import {expect, it} from 'vitest'
import {DataSet, type DataRow} from '@spark-appworks/spark-data'
import {PhysicalSource} from '../index'

function catalog(register=false) {
  const records: Record<string,DataRow[]> = {
    Base_AppSystemList: [{rowid:'A',AppName:'业务应用'}],
    Base_AppAndSource_Relation: [{rowid:'R',sysid:'A',conid:'D',conName:'业务库'}],
    _Base_ViewList: [{rowid:'V',dbid:'D',vewname:'V1',vewdesc:'视图',version:3}],
    _Base_TblList: [{rowid:'T',dbid:'D',tblname:'Orders',tbldesc:'订单'}],
    Base_TblField: [
      {rowid:'F1',tblid:'T',enname:'code',cnname:'编码',DataType:'varchar'},
      {rowid:'F2',tblid:'T',enname:'quantity',cnname:'数量',DataType:'int'},
    ],
  }
  const table = (name:string) => ({
    modelBinding:{modelName:name,modelId:name}, views:{default:{autoLoad:false},...(register && name==='_Base_TblList'?{registrationVerify:{autoLoad:false}}:{})},
    columns:Object.keys(records[name]![0]!).map(field=>({name:field,type:'string' as const,isPrimaryKey:field==='rowid'})),
  })
  const source=DataSet.fromJson({scenarioId:'catalog',tables:Object.fromEntries(Object.keys(records).map(name=>[name,table(name)]))})
  const hidden = new Set<string>()
  const report={missing:0}
  for(const name of Object.keys(records)){
    for(const view of source.getTable(name)!.viewList)view.bindQueryExecutor({executeQuery:async()=>({
      rows:structuredClone(records[name]!),total:records[name]!.length+(name==='Base_TblField'?report.missing:0),countReported:true,
      resultPrimaryKey:'rowid',rowKey:row=>row['rowid'],assertIdentity:()=>undefined,
      readFieldAccess:(_row,field)=>hidden.has(field)?'invisible':'visible',
      fieldAccess:(_key,field)=>({read:hidden.has(field)?'invisible':'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
      addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',
      createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
    })})
  }
  const target={applicationId:'A',applicationName:'业务应用',relationId:'R',databaseId:'D',databaseName:'业务库',
    id:'T',name:'Orders',description:'订单',fieldViewId:'default',
    columns:[{id:'F1',name:'code',title:'编码',dataType:'varchar'},{id:'F2',name:'quantity',title:'数量',dataType:'int'}]}
  const verify=()=>PhysicalSource.verifyTable(source,target,()=>undefined)
  const outputs=()=>PhysicalSource.verifyOutputs({source,fieldViewId:'default',kind:'Table',viewVersion:null,id:'T',name:'Orders',
    databaseId:'D',databaseName:'业务库',origin:{applicationId:'A',relationId:'R'},check:()=>undefined},[target.columns[0]!],'订单')
  return {source,records,target,verify,outputs,hidden,report}
}

it('checks application, database relation and physical object by their original keys',async()=>{
  const {source,records,verify}=catalog()
  try {
    await verify()
    for(const name of ['Base_AppSystemList','Base_AppAndSource_Relation','_Base_TblList']){
      const row=records[name]![0]!,id=row['rowid']
      row['rowid']='同名新键'
      await expect(verify()).rejects.toThrow()
      row['rowid']=id
    }
    records['Base_AppAndSource_Relation']![0]!['sysid']='OTHER'
    await expect(verify()).rejects.toThrow('关系')
  } finally {source.destroy()}
})

it('distinguishes a full table from selected outputs without changing the picker',async()=>{
  const {source,records,verify,outputs}=catalog()
  try {
    const picker=source.getView('Base_TblField')!
    await picker.refresh()
    const first=picker.rows[0]!
    picker.setCurrentRow(first)
    records['Base_TblField']!.reverse()
    await verify()
    records['Base_TblField']![0]!['DataType']='bigint'
    await expect(verify()).rejects.toThrow('类型')
    await outputs()
    records['Base_TblField']![1]!['rowid']='F3'
    await expect(outputs()).rejects.toThrow('字段')
    expect(picker.currentRow).toBe(first)
    expect(picker.dataTable?.viewList).toHaveLength(1)
  } finally {source.destroy()}
})

it('rejects incomplete results, missing type access and an invalidated caller without leaving query views',async()=>{
  const {source,verify,report,hidden,target}=catalog()
  try {
    report.missing=1
    await expect(verify()).rejects.toThrow()
    report.missing=0
    hidden.add('DataType')
    await expect(verify()).rejects.toThrow()
    hidden.clear()
    let calls=0
    await expect(PhysicalSource.verifyTable(source,target,()=>{if(++calls>1)throw Error('实例已变化')})).rejects.toThrow('实例已变化')
    for(const table of Object.values(source.tables))expect(table.viewList).toHaveLength(1)
  } finally {source.destroy()}
})

it('requires an original application and relation pair without choosing a default for a stored reference',async()=>{
  const {source,records,hidden}=catalog()
  try {
    const relations=records['Base_AppAndSource_Relation']!
    relations.push({rowid:'R2',sysid:'B',conid:'D',conName:'业务库'})
    const view=source.getView('Base_AppAndSource_Relation')!
    await view.refresh()
    const capture=()=>PhysicalSource.captureStoredDatabases(view,'业务库').get('D')!
    const storedOrigins=capture()
    expect(storedOrigins).toHaveLength(2)
    const verify=()=>PhysicalSource.verifyStoredDatabase(source,{databaseName:'业务库',databaseId:'D',storedOrigins},()=>{})
    relations.shift()
    await verify()
    relations[0]!['sysid']='A'
    await expect(verify()).rejects.toThrow('数据库关系')
    relations[0]!['rowid']='R3'
    await expect(verify()).rejects.toThrow('数据库关系')
    await view.refresh()
    expect(capture()).toEqual([{relationId:'R3',applicationId:'A'}])
    hidden.add('sysid')
    await expect(verify()).rejects.toThrow()
    expect(view.dataTable?.viewList).toHaveLength(1)
  } finally {source.destroy()}
})

it.each(['table','outputs'])('rejects revocation while reading fields for %s',async mode=>{
  const {source,records,verify,outputs}=catalog()
  const fields=records['Base_TblField']!
  Object.defineProperty(records,'Base_TblField',{get(){
    records['Base_AppAndSource_Relation']=[]
    return fields
  }})
  try {
    await expect(mode==='table'?verify():outputs()).rejects.toThrow('原键')
  }finally{source.destroy()}
})

it.each(['table','outputs'])('rejects a same-name table moved during field selection for %s',async mode=>{
  const {source,records,verify,outputs}=catalog()
  const fields=records['Base_TblField']!
  Object.defineProperty(records,'Base_TblField',{get(){
    records['_Base_TblList']![0]!['dbid']='MOVED'
    return fields
  }})
  try {
    await expect(mode==='table'?verify():outputs()).rejects.toThrow('物理引用路径')
  }finally{source.destroy()}
})

it('distinguishes registered view revisions from a new object with identical names', async()=>{
  const {source,records}=catalog()
  try{
    records['_Base_TblList']=[]
    const input={source,kind:'View',name:'V1',id:'V',databaseId:'D',check:()=>undefined,viewVersion:3} as const
    await expect(PhysicalSource.verifyPath(input)).resolves.toBe('视图')
    records['_Base_ViewList']![0]!['version']=4
    await expect(PhysicalSource.verifyPath(input)).rejects.toThrow('换版')
    records['_Base_ViewList']![0]!['version']=null
    await expect(PhysicalSource.verifyPath({...input,viewVersion:null})).resolves.toBe('视图')
    await expect(PhysicalSource.verifyPath(input)).rejects.toThrow('换版')
  }finally{source.destroy()}
})

it('returns only the current database and candidate registration identities',async()=>{
  const {source,records}=catalog(true)
  try{
    const selection={kind:'table',databaseId:'D',names:['Orders']} as const
    await expect(PhysicalSource.registered(source,selection,()=>undefined)).resolves.toEqual([{key:'T',name:'Orders',databaseId:'D',kind:'table'}])
    records['_Base_TblList']![0]!['dbid']='OTHER'
    await expect(PhysicalSource.registered(source,selection,()=>undefined)).rejects.toThrow('原库')
  }finally{source.destroy()}
})
