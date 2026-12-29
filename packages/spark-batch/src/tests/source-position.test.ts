import {expect,it} from 'vitest'
import {createSingleExportLayout,readSingleExportLayout,prepareExcelRuleTrial,prepareExcelSourceLookup,prepareExcelSourcePage,reconcileExcelSourcePage} from '../index'

function fixture() {
  const part=readSingleExportLayout(JSON.stringify(createSingleExportLayout('db@master','db@orders')))!
  part.document['enabled']=true
  part.form['bounds']={sheet:0,from:'B2',to:'B2'}
  part.form['fields']=[{name:'title',locate:{mode:'cell',cell:'B2'}}]
  part.block['bounds']={sheet:0,from:'C6',to:'C9'}
  part.block['fields']=[{name:'note',locate:{mode:'afterList',rowOffset:1,column:'C'}}]
  part.list['bounds']={sheet:0,from:'A4',to:'B8'}
  part.list['scan']={headerRow:4,dataStartOffset:1,fillDown:['group']}
  part.list['fields']=['order_id','group'].map((name,i)=>({name,locate:{mode:'listColumn',column:i?'B':'A'}}))
  part.list['link']={fromTableId:part.rootTable['id']!,fromRegionId:part.form['id']!,parentField:'id',foreignKeyField:'parent'}
  const layout=JSON.stringify(part.document),detail=String(part.detailTable['id'])
  const data=['A','','B']
  const values=data.filter(Boolean).map(order_id=>({order_id,group:'private'}))
  const highlights=data.flatMap((raw,i)=>[
    {role:'list',field:'order_id',row:4+i,col:0,raw,value:raw},
    {role:'list',field:'group',row:4+i,col:1,raw:i===0?'private':'',value:'private'},
  ])
  const parsed={sheetIndex:0,truncated:false,sourceRowCount:8,gridRowCount:8,messages:['layout.version=3'],
    sections:[{listStartRow:4,listEndRow:6}],highlights,tableLists:{[detail]:values}}
  const target={model:'Order',db:'db',table:'orders',key:'B',logId:'L',detailKey:'D',rowOutcome:'unknown',replayAllowed:false} as const
  const node={rowid:'C',schemeid:'S',pid:'S',table:'db@orders',relatedappid:'A',sheet:0,filters:null,sheet_layout_json:layout}
  const field={configid:'C',name:'order_id',isReadOnly:0,isDict:0,refTable:null}
  const input={projectId:'A',nodeId:'C',target,primaryField:'order_id',scheme:{rowid:'S',transform_enabled:0},nodes:[node],fields:[field],rules:[]}
  return {input,parsed,field,node,values,layout,highlights}
}

it('links a verified physical text key to its original worksheet row across a blank with fill-down',()=>{
  const {input,parsed}=fixture()
  const position=prepareExcelSourceLookup(input).locate(parsed)
  expect(position).toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2})
  expect(Object.isFrozen(position)).toBe(true)
})

it('never pairs reordered, incomplete or ambiguous worksheet cells by row count or by position alone',()=>{
  const {input,parsed,values,highlights}=fixture()
  const lookup=prepareExcelSourceLookup(input)
  for(const delta of [{sheetIndex:1},{truncated:true},{sections:[{listStartRow:5,listEndRow:6}]},
    {highlights:highlights.slice(2)},{highlights:highlights.slice(0,-1)},{highlights:[...highlights,highlights[0]]}]){
    expect(()=>lookup.locate({...parsed,...delta})).toThrow()
  }
  highlights[2]!.raw='other'
  expect(()=>lookup.locate(parsed)).toThrow('原格')
  highlights[2]!.raw=''
  values.reverse()
  expect(()=>lookup.locate(parsed)).toThrow()
  values[1]!.order_id='B'
  highlights[0]!.raw=highlights[0]!.value='B'
  expect(()=>lookup.locate(parsed)).toThrow('唯一')
})

it.each(['TRIM','REPLACE','CONVERT','LOOKUP','COMPUTE','DEFAULT','OVERRIDE','VALIDATE'])('允许 %s 保持原主键的逐行转换，核查单行和原件页',kind=>{
  const {input,parsed}=fixture()
  const rule={id:'R',config_id:'C',scheme_id:'S',enabled:1,rule_type:kind,source_field:'group',target_field:kind==='VALIDATE'?'order_id':null,config_json:'{}'}
  const query={...input,scheme:{rowid:'S',transform_enabled:1},rules:[rule]}
  expect(prepareExcelSourceLookup(query).locate(parsed)).toMatchObject({worksheetRow:7,sourceRow:2})
  const page=prepareExcelSourcePage({...query,page:1}).locate(parsed)
  expect(page.rows.map(row=>row.sourceKey)).toEqual(['A','B'])
})

it('逐条核对方向、实际写入列和行数，不凭结果等长推断原行',()=>{
  const {input,parsed}=fixture()
  const rule={id:'R',config_id:'C',scheme_id:'S',enabled:1,rule_type:'TRIM',source_field:'order_id',target_field:'group',config_json:'{}'}
  const query={...input,scheme:{rowid:'S',transform_enabled:1}}
  const change={...rule,id:'R2',target_field:'ORDER_ID'}
  for (const item of [change,{...change,target_field:''},{...change,target_field:'  '},{...change,target_field:null},
    {...change,config_json:'{"executionScope":"BOTH"}'},{...change,scheme_id:'other'}, {...change,enabled:undefined},
    ...['EXPLODE','FILTER','DEDUPLICATE','PIVOT','UNPIVOT','FUTURE'].map(rule_type=>({...change,rule_type,target_field:'group'}))]){
    const rules=[rule,item]
    expect(()=>prepareExcelSourceLookup({...query,rules})).toThrow()
    expect(()=>prepareExcelSourcePage({...query,rules,page:1})).toThrow()
  }
  const rules=[rule,{...change,config_json:'{"executionScope":"EXPORT"}'},{...change,id:'R3',enabled:0}]
  expect(prepareExcelSourceLookup({...query,rules}).locate(parsed).worksheetRow).toBe(7)
})

it('refuses incomplete rules, filters, key replacements and other source tables before uploading',()=>{
  const {input,field,node}=fixture()
  for(const diff of [{nodes:[node,node]},{nodes:[{...node,filters:'condition'}]},{primaryField:'orderId'},
    {fields:[field,{...field,name:'ORDER_ID'}]},{fields:[{...field,isReadOnly:1}]},{fields:[{...field,refTable:'other'}]},{projectId:'other'},
    {scheme:{rowid:'S',transform_enabled:1},rules:[{enabled:1,config_id:'C',config_json:'{}'}]}]){
    expect(()=>prepareExcelSourceLookup({...input,...diff})).toThrow()
  }
})

it('原件每页只按唯一直接键查证，跨行重复与未命中不认领，不回显未获准的键', () => {
  const {input,parsed,values,highlights}=fixture()
  const page = prepareExcelSourcePage({...input,page:1}).locate(parsed)
  expect(page.sourceCount).toBe(2)
  expect(page.rows.map(row=>row.worksheetRow)).toEqual([5,7])
  const origin={...input.target,logId:'L',detailKey:'D'}
  const {sources,hasNextPage}=reconcileExcelSourcePage({page,origin,targets:[input.target]})
  expect(hasNextPage).toBe(false)
  expect(sources).toMatchObject([
    {worksheetRow:5,state:'unconfirmed',key:null,rowOutcome:'unknown',replayAllowed:false},
    {worksheetRow:7,state:'matched',key:'B',model:'Order',logId:'L',detailKey:'D',rowOutcome:'unknown',replayAllowed:false},
  ])
  expect(JSON.stringify(sources)).not.toContain('"A"')
  for (const change of [{key:'foreign'},{model:'other'},{db:'other'},{table:'other'},{logId:'other'},{detailKey:'other'}]) {
    expect(()=>reconcileExcelSourcePage({page,origin,targets:[{...input.target,...change}]})).toThrow()
  }
  expect(()=>reconcileExcelSourcePage({page,origin,targets:[input.target,input.target]})).toThrow()
  values[0]!.order_id='B'
  highlights[0]!.raw=highlights[0]!.value='B'
  const conflict=prepareExcelSourcePage({...input,page:1}).locate(parsed)
  expect(conflict.rows.map(row=>row.sourceKey)).toEqual([null,null])
  expect(reconcileExcelSourcePage({page:conflict,origin,targets:[]}).sources.map(row=>row.state)).toEqual(['duplicate','duplicate'])
})

it('无直接文本键的非空明细仍列为待核，错页、超页和排版截断不得给出结果',()=>{
  const {input,parsed,values,highlights}=fixture()
  values[0]!.order_id=''
  highlights[0]!.raw=highlights[0]!.value=''
  const first=prepareExcelSourcePage({...input,page:1})
  expect(first.locate(parsed).rows[0]).toMatchObject({state:'unkeyed',sourceKey:null,sourceRow:1})
  for(const page of [0,1.5,2,NaN,Number.MAX_SAFE_INTEGER]) expect(()=>prepareExcelSourcePage({...input,page}).locate(parsed)).toThrow()
  expect(()=>first.locate({...parsed,truncated:true})).toThrow()
  expect(()=>first.locate({...parsed,highlights:highlights.slice(2)})).toThrow()
})

it('exposes every trial issue without raw text, preserving the input ordinal when the physical row is uncertain',()=>{
  const {layout,parsed}=fixture()
  const rules=[{scheme_id:'S',config_id:'C',id:'R1',enabled:1,config_json:'{}'}]
  const trial=prepareExcelRuleTrial({scheme:{rowid:'S',transform_enabled:1},node:'C',sheet:0,rules},layout)
  const response={sourceRowCount:2,outputRowCount:1,rows:[{}],errors:Array(15).fill({sourceRow:2,ruleId:'R1',message:'private'})}
  const report=trial(parsed).summarize(response)
  expect(report.issues).toHaveLength(15)
  expect(report.issues[14]).toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2,ruleId:'R1'})
  expect(JSON.stringify(report)).not.toContain('private')
  expect(trial({...parsed,highlights:[]}).summarize(response).issues[0]).toMatchObject({worksheetRow:null,sourceRow:2})
})
