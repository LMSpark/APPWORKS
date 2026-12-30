import {expect,it} from 'vitest'
import {createSingleExportLayout,readSingleExportLayout,prepareExcelRuleTrial,excelImportFailure,prepareExcelFailureLookup,prepareExcelSourceLookup,prepareExcelSourcePage,reconcileExcelSourcePage} from '../index'

async function noGrid():Promise<never>{throw Error('完整预演不应补查工作表')}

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

it('extracts only the strict input ordinal for the matching endpoint, never the exception text',()=>{
  const cause='Excel 第 2 行规则“private”执行失败：secret'
  const result=excelImportFailure('scheme',`导入失败；根因：${cause}`)
  expect(result).toMatchObject({receipt:'failed',failure:{kind:'rule',inputRow:2}})
  expect(JSON.stringify(result)).not.toMatch(/secret|private/)
  expect(excelImportFailure('snapshot',cause)).toEqual(result)
  for(const text of [`other ${cause}`,`导入失败；根因：${cause}`,...['0','-1','02','1048577','1.5'].map(n=>cause.replace('2',n))]){
    expect(excelImportFailure('snapshot',text).failure).toEqual({kind:'service'})
  }
  expect(excelImportFailure('scheme',cause).failure).toEqual({kind:'service'})
})

it('requires an unfiltered single detail stream and rechecks the cells before locating a reported input',async()=>{
  const {input,node,parsed}=fixture()
  const rule={scheme_id:'S',config_id:'C',enabled:1,rule_type:'TRIM',config_json:'{}'}
  const base={...input,scheme:{rowid:'S',transform_enabled:1},rules:[rule],inputRow:2,runtime:{params:'{}',values:'{}'}}
  const reader=prepareExcelFailureLookup(base)
  await expect(reader.locate(parsed,noGrid)).resolves.toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2})
  await expect(reader.locate({...parsed,highlights:parsed.highlights.slice(2)},noGrid)).rejects.toThrow()
  await expect(prepareExcelFailureLookup({...base,inputRow:3}).locate(parsed,noGrid)).rejects.toThrow()
  for(const change of [{inputRow:0},{inputRow:1.5},{projectId:'wrong'},{nodes:[node,node]},{nodes:[{...node,filters:'{}'}]},
    {runtime:{params:'{"db@orders":{}}',values:'{}'}},{rules:[]},{rules:[{...rule,config_id:'other'}]},
    {rules:[{...rule,rule_type:'FILTER'}]},{rules:[{...rule,enabled:0}]}]){
    expect(()=>prepareExcelFailureLookup({...base,...change})).toThrow()
  }
})

it('links a verified physical text key to its original worksheet row across a blank with fill-down',async()=>{
  const {input,parsed}=fixture()
  const position=await prepareExcelSourceLookup(input).locate(parsed,noGrid)
  expect(position).toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2})
  expect(Object.isFrozen(position)).toBe(true)
})

it('never pairs reordered, incomplete or ambiguous worksheet cells by row count or by position alone',async()=>{
  const {input,parsed,values,highlights}=fixture()
  const lookup=prepareExcelSourceLookup(input)
  for(const delta of [{sheetIndex:1},{truncated:true},{sections:[{listStartRow:5,listEndRow:6}]},
    {highlights:highlights.slice(2)},{highlights:highlights.slice(0,-1)},{highlights:[...highlights,highlights[0]]}]){
    await expect(lookup.locate({...parsed,...delta},noGrid)).rejects.toThrow()
  }
  highlights[2]!.raw='other'
  await expect(lookup.locate(parsed,noGrid)).rejects.toThrow('原格')
  highlights[2]!.raw=''
  values.reverse()
  await expect(lookup.locate(parsed,noGrid)).rejects.toThrow()
  values[1]!.order_id='B'
  highlights[0]!.raw=highlights[0]!.value='B'
  await expect(lookup.locate(parsed,noGrid)).rejects.toThrow('唯一')
})

it.each(['TRIM','REPLACE','CONVERT','LOOKUP','COMPUTE','DEFAULT','OVERRIDE','VALIDATE'])('允许 %s 保持原主键的逐行转换，核查单行和原件页',async kind=>{
  const {input,parsed}=fixture()
  const rule={id:'R',config_id:'C',scheme_id:'S',enabled:1,rule_type:kind,source_field:'group',target_field:kind==='VALIDATE'?'order_id':null,config_json:'{}'}
  const query={...input,scheme:{rowid:'S',transform_enabled:1},rules:[rule]}
  expect(await prepareExcelSourceLookup(query).locate(parsed,noGrid)).toMatchObject({worksheetRow:7,sourceRow:2})
  const page=await prepareExcelSourcePage({...query,page:1}).locate(parsed,noGrid)
  expect(page.rows.map(row=>row.sourceKey)).toEqual(['A','B'])
})

it('逐条核对方向、实际写入列和行数，不凭结果等长推断原行',async()=>{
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
  expect((await prepareExcelSourceLookup({...query,rules}).locate(parsed,noGrid)).worksheetRow).toBe(7)
})

it('预演没有回显页号时须由指定工作表的完整网格逐格印证，明确错页始终拒绝',async()=>{
  const {input,parsed}=fixture()
  const lookup=prepareExcelSourceLookup(input)
  const grid=[[],[],[],[],['A','private'],['',''],['B',''],[]]
  for(const sheetIndex of [null,undefined]){
    const snapshot={...parsed,sheetIndex,grid}
    expect((await lookup.locate(snapshot,noGrid)).worksheetRow).toBe(7)
    await expect(lookup.locate({...snapshot,grid:undefined},noGrid)).rejects.toThrow()
    await expect(lookup.locate({...snapshot,grid:grid.slice(0,7)},noGrid)).rejects.toThrow()
    await expect(lookup.locate({...snapshot,grid:grid.map((row,i)=>i===6?['A','']:row)},noGrid)).rejects.toThrow()
    await expect(lookup.locate({...snapshot,sheetIndex:1},noGrid)).rejects.toThrow()
  }
})

it('只在指定根节点独占目标表时定位，多工作表不按节点顺序配对',async()=>{
  const {input,node,field,layout,parsed}=fixture()
  const other={...node,rowid:'C2',table:'db@items',sheet:1,
    sheet_layout_json:layout.replace('db@master','db@header').replace('db@orders','db@items').replaceAll('"sheet":0','"sheet":1')}
  const query={...input,scheme:{...input.scheme,transform_enabled:1},nodes:[other,node],
    fields:[{...field,configid:'C2'},field],rules:[{id:'R',config_id:'C2',scheme_id:'S',enabled:1,rule_type:'FILTER',config_json:'{}'}]}
  expect(await prepareExcelSourceLookup(query).locate(parsed,noGrid)).toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2})
  const page=await prepareExcelSourcePage({...query,page:1}).locate(parsed,noGrid)
  expect(page.rows.map(row=>row.sourceKey)).toEqual(['A','B'])
  for (const patch of [{table:'db@ORDERS'}, {rowid:'C'}, {pid:'C'}, {relatedappid:'OTHER'}, {schemeid:'OTHER'},
    {sheet_layout_json:other.sheet_layout_json.replace('db@header','DB@ORDERS')},
    {sheet_layout_json:other.sheet_layout_json.replace('db@items','db@orders')},
    {sheet_layout_json:'{}'}, {sheet:0}]) {
    const conflict={...query,nodes:[node,{...other,...patch}]}
    expect(()=>prepareExcelSourceLookup(conflict)).toThrow()
    expect(()=>prepareExcelSourcePage({...conflict,page:1})).toThrow()
  }
  expect(()=>prepareExcelSourceLookup({...query,rules:[{...query.rules[0],config_id:'missing'}]})).toThrow()
  expect(()=>prepareExcelSourceLookup({...query,nodes:[{...node,sheet_layout_json:layout.replace('db@master','DB@ORDERS')},other]})).toThrow()
})

it('refuses incomplete rules, filters, key replacements and other source tables before uploading',()=>{
  const {input,field,node}=fixture()
  for(const diff of [{nodes:[node,node]},{nodes:[{...node,filters:'condition'}]},{primaryField:'orderId'},
    {fields:[field,{...field,name:'ORDER_ID'}]},{fields:[{...field,isReadOnly:1}]},{fields:[{...field,refTable:'other'}]},{projectId:'other'},
    {scheme:{rowid:'S',transform_enabled:1},rules:[{enabled:1,config_id:'C',config_json:'{}'}]}]){
    expect(()=>prepareExcelSourceLookup({...input,...diff})).toThrow()
  }
})

it('原件每页只按唯一直接键查证，跨行重复与未命中不认领，不回显未获准的键', async () => {
  const {input,parsed,values,highlights}=fixture()
  const page=await prepareExcelSourcePage({...input,page:1}).locate(parsed,noGrid)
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
  const conflict=await prepareExcelSourcePage({...input,page:1}).locate(parsed,noGrid)
  expect(conflict.rows.map(row=>row.sourceKey)).toEqual([null,null])
  expect(reconcileExcelSourcePage({page:conflict,origin,targets:[]}).sources.map(row=>row.state)).toEqual(['duplicate','duplicate'])
})

it('无直接文本键的非空明细仍列为待核，错页、超页和排版截断不得给出结果',async()=>{
  const {input,parsed,values,highlights}=fixture()
  values[0]!.order_id=''
  highlights[0]!.raw=highlights[0]!.value=''
  const first=prepareExcelSourcePage({...input,page:1})
  expect((await first.locate(parsed,noGrid)).rows[0]).toMatchObject({state:'unkeyed',sourceKey:null,sourceRow:1})
  await expect(prepareExcelSourcePage({...input,page:2}).locate(parsed,noGrid)).rejects.toThrow('超出')
  for(const page of [0,1.5,NaN,Number.MAX_SAFE_INTEGER]) expect(()=>prepareExcelSourcePage({...input,page})).toThrow()
  await expect(first.locate({...parsed,truncated:true},noGrid)).rejects.toThrow()
  await expect(first.locate({...parsed,highlights:highlights.slice(2)},noGrid)).rejects.toThrow()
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

function wideSheet() {
  const {input,node,parsed}=fixture()
  const layout=node.sheet_layout_json.replace('"B8"','"DY8"').replace('"column":"A"','"column":"DY"')
  const request={...input,nodes:[{...node,sheet_layout_json:layout}]}
  const grid=Array.from({length:8},()=>Array<string>(129).fill(''))
  grid[4]![1]='private'
  grid[4]![128]='A'
  grid[6]![128]='B'
  const highlights=parsed.highlights.map(cell=>({...cell,col:cell.col===0?128:1}))
  highlights.push(...highlights.slice(2,4).map(cell=>({...cell,row:7})))
  const preview={...parsed,highlights,sheetIndex:null,sourceColCount:129,gridColCount:128,truncated:true,
    grid:grid.map(row=>row.slice(0,128)),
    messages:['layout.version=3','网格已截断：源表 8 行 × 129 列，本次返回 8 行 × 128 列','v3 按 sheetOrder 解析完成：区域步数=3']}
  const snapshot={sheetIndex:0,sheetName:'订单',sheets:[{index:0,name:'订单',rowCount:8,colCount:129}],
    grid,sourceColCount:129,gridColCount:129,sourceRowCount:8,gridRowCount:8,truncated:false,messages:['仅网格快照，未执行 Layout 解析']}
  return {request,preview,snapshot}
}

it('直接主键在第 129 列时按指定工作表补读，原预演和完整网格各自保持原样',async()=>{
  const {request,preview,snapshot}=wideSheet()
  const before=JSON.stringify({preview,snapshot})
  const answer=await prepareExcelSourceLookup(request).locate(preview,async range=>{
    expect(range).toEqual({sheetIndex:0,maxRows:8,maxCols:129})
    return snapshot
  })
  expect(answer).toEqual({sheetNumber:1,worksheetRow:7,sourceRow:2})
  expect(JSON.stringify({preview,snapshot})).toBe(before)
})

it('仍截断、工作表不符、重叠区变化或第 129 列无法对应均拒绝原件定位',async()=>{
  const {request,preview,snapshot}=wideSheet()
  const page=prepareExcelSourcePage({...request,page:1})
  const changed=(i:number,j:number,value:unknown)=>snapshot.grid.map((row,r)=>r===i?row.map((text,c)=>c===j?value:text):row)
  for(const patch of [{truncated:true},{sheetIndex:1},{sheetName:'另一张'},{gridColCount:128},{gridRowCount:7},
    {sheets:[]},{sheets:[...snapshot.sheets,...snapshot.sheets]},{sourceRowCount:7},{sourceColCount:130},
    {grid:snapshot.grid.slice(1)},{grid:changed(0,0,'changed')},{grid:changed(0,128,5)},
    {grid:changed(6,128,'X')},{grid:changed(7,128,'B')},{messages:[...snapshot.messages,'跳过区']}]) {
    await expect(page.locate(preview,async()=>({...snapshot,...patch}))).rejects.toThrow()
  }
  await expect(page.locate({...preview,highlights:preview.highlights.slice(0,-2)},async()=>snapshot)).rejects.toThrow()
})

it('补读只将正式停止锚点或明确空行停止视为提前结束，不按当前明细数量配对',async()=>{
  const {request,preview,snapshot}=wideSheet()
  const node=request.nodes[0]!
  const withStop=(scan:string)=>prepareExcelSourceLookup({...request,nodes:[{
    ...node,sheet_layout_json:node.sheet_layout_json.replace('"headerRow"',`${scan},"headerRow"`),
  }]})
  const early={...preview,highlights:preview.highlights.slice(0,-2)}
  const anchor=withStop('"stopAnchors":["合计"]')
  await expect(anchor.locate(early,async()=>snapshot)).rejects.toThrow()
  snapshot.grid[7]![0]=preview.grid[7]![0]='合计金额'
  await expect(anchor.locate(early,async()=>snapshot)).resolves.toMatchObject({worksheetRow:7})
  await expect(anchor.locate(preview,async()=>snapshot)).rejects.toThrow()
  const stop=withStop('"emptyRow":"stop"')
  await expect(stop.locate(preview,async()=>snapshot)).rejects.toThrow()
})

it('超上限、非默认截断、预演另有警告或原网格缺格时连补查都不发',async()=>{
  const {request,preview,snapshot}=wideSheet()
  let sent=0
  for(const patch of [{sourceRowCount:10001},{sourceColCount:513},{gridRowCount:7},{gridColCount:127},{sheetIndex:1},
    {highlights:[]},{tableLists:{}},{grid:preview.grid.slice(1)},{messages:[...preview.messages,'区置空']},{messages:preview.messages.slice(0,1)}]){
    await expect(prepareExcelSourceLookup(request).locate({...preview,...patch},async()=>{sent++;return snapshot})).rejects.toThrow()
  }
  expect(sent).toBe(0)
})
