import {businessPage,binding,menuGrant,permitted,orderRegistration} from '../../runtime/business-file.fixture'
import {readSingleExportLayout} from '@spark-appworks/spark-batch'
import type {PageSelectedFile} from '@spark-appworks/spark-component'
import {expect, it, vi} from 'vitest'
import {buildFormalModels} from '../../structured-config/catalog/structured-config-catalog.fixture'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open, seedLayout, stageOrdinaryEdit} from './excel-import-formal-editor.fixtures'

vi.mock('@spark-appworks/spark-app', async () => {
  const {NativePageRuntimeSession} = await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession, useSystemPageDirtySource: (source: {isDirty: boolean}) => state.dirtySources.push(source)}
})
const scope = vi.hoisted(() => ({tenant:'tenant', digest:'aa'.repeat(32), fail:false, late:false, digestRead:vi.fn<()=>void>()}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return state.http},
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected upload')},
  lowcodeApi: {session:{get:()=>({identity:{userId:'U1'}})},readRequestScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76','tenant-id':scope.tenant}}), design: {
    async readFileHash(locator: {appType:string; customPath:string; fileName:string}) {
      if (scope.fail) throw Error('download lost')
      if (locator.appType !== 'xlsxtemp' || locator.customPath !== 'xlsxtemp' || !locator.fileName) throw Error('模板路径不能定位')
      if (scope.late) scope.tenant = 'another'
      scope.digestRead()
      return scope.digest
    },
  }, dataSpace: {
    get runtime() {return state.runtime}, design: {
      readSpaceDefinition: async ({dataSpaceId}: {dataSpaceId: string}) => ({dataSpaceId, name: 'Excel'}),
      readModel:async()=>orderRegistration(),
      readTableModel:async({sourceName}:{sourceName:string})=>{
        if (sourceName==='Base_AppAndSource_Relation') {
          const fields=['rowid','sysid','conid','conName']
          return {...buildFormalModels({[sourceName]:fields})[0]!,sourceTableId:'Relations'}
        }
        const fields=sourceName==='Base_ImportData_log' ? ['rowid','batch_id','type','import_status','uploadFileName']
          : ['rowid','log_id','db_name','table_name','row_count']
        return {...buildFormalModels({[sourceName]:fields})[0]!,sourceTableId:`${sourceName}-register`}
      },
      readModelBatch: async ({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) => (dataSpaceId === EXCEL_DESIGN ? excelDesignModels() : dataSpaceId === SOURCE_SCENE ? await sourceModels() : dataSpaceId===EXCEL_DICTIONARY?excelDictionaryReferenceModels():topicModels(dataSpaceId)).filter(model => metaNames.includes(model.metaName)),
      readRelations: async () => [],
    },
  }},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readText: async (id: string) => id === EXCEL_DESIGN ? designText : id === SOURCE_SCENE ? sourceText : id===EXCEL_DICTIONARY?dictionaryText:topicTexts[id] ?? null}}),
}))

installExcelEditorHooks()

const browse = vi.fn<() => Promise<PageSelectedFile[]>>()

function workbook(text='one') {
  const file = new File([text], '订单.xlsx')
  if (!file.arrayBuffer) Object.defineProperty(file, 'arrayBuffer', {value: async () => new TextEncoder().encode(text).buffer})
  return {file, name:file.name, type:file.type, size:file.size, lastModified:file.lastModified}
}

function completeDesign() {
  scope.tenant = 'tenant'
  scope.digest = 'aa'.repeat(32)
  scope.fail = false
  scope.late = false
  scope.digestRead.mockReset()
  browse.mockReset().mockResolvedValue([workbook()])
  const data = state.http.records
  const scheme = data['Base_Import_solution']![0]!
  Object.assign(scheme,{templatePath:'/tenant/xlsxtemp/v1.xlsx', coding:'one', description:null})
  const nodes = data['Base_ImportData_Config']!, fields = data['Base_ImportData_Field']!
  Object.assign(nodes[0]!,{relatedappid:'app',table:'db@order',relatedAppName:null,tableDesc:null,parentField:null,
    parentFieldDesc:null,foreignKeyField:null,foreignKeyFieldDesc:null,filters:null})
  nodes.push({...nodes[0],rowid:'C2',pid:'C1',sheetName:'明细',table:'db@items'})
  Object.assign(fields[0]!,{isReadOnly:0,isDict:0,refTable:null,refTableDesc:null,refDataid:null,textField:null,
    textFieldDesc:null,valueField:null,valueFieldDesc:null,filterField:null,filterValue:null,DesenID:null})
  fields.push({...fields[0],rowid:'F2',configid:'C2',name:'price'})
  const rule = data['Base_Import_Transform_Rule']![0]!
  Object.assign(rule,{description:null,phase:'IMPORT'})
  return {scheme,fields,rule}
}

it('reopens saved declarations for all sheets, detects changes without advancing the original or dispatching', async () => {
  const {scheme,fields,rule} = completeDesign()
  const {wrapper, click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('2 个节点、2 条映射、1 条规则')
  await click('复核导入输入')
  await see('上次复核一致')
  fields[1]!['name'] = 'amount'
  rule['enabled'] = 0
  scheme['templatePath'] = '/tenant/xlsxtemp/v2.xlsx'
  browse.mockResolvedValueOnce([workbook('two')])
  await click('复核导入输入')
  await see('工作簿、模板引用、字段映射、转换规则')
  expect(wrapper.get('.excel-input-status').attributes('role')).toBe('alert')
  await click('复核导入输入')
  await see('发现变化：模板引用、字段映射、转换规则')
  await click('解除固定')
  await see('尚未固定')
  expect(state.http.saves).toEqual([])
  expect(state.http.invocations).toEqual([])
})

it('rejects unreadable configuration, cancelled selection and unsaved changes', async () => {
  completeDesign()
  const f = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(f.wrapper.text()).toContain(text))
  await see('固定导入输入')
  state.http.hiddenFieldsById['Base_ImportData_Field'] = {F2:['name']}
  await f.click('固定导入输入')
  await see('字段不可读或缺失')
  state.http.hiddenFieldsById = {}
  browse.mockResolvedValueOnce([])
  await f.click('固定导入输入')
  await see('尚未固定')
  await f.click('固定导入输入')
  await see('2 个节点、2 条映射、1 条规则')
  await stageOrdinaryEdit(f, 'Base_ImportData_Config')
  await see('请先保存或取消修改')
  expect(f.wrapper.get('.excel-input-status').attributes('role')).toBe('status')
  await f.click('复核导入输入')
  expect(browse).toHaveBeenCalledTimes(3)
  expect(state.http.saves).toEqual([])
})

it('rejects same-path template byte changes, unreadable templates and unlocatable paths', async () => {
  const {scheme} = completeDesign()
  const {wrapper, click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('已固定')
  scope.digest = 'bb'.repeat(32)
  await click('复核导入输入')
  await see('发现变化：模板内容')
  scope.fail = true
  await click('复核导入输入')
  await see('模板不可读')
  scope.fail = false
  scheme['templatePath'] = '/v1.xlsx'
  await click('复核导入输入')
  await see('模板路径不能定位')
  expect(wrapper.text()).toContain('已固定')
  expect(state.http.saves).toEqual([])
})

it('does not apply a late template digest after the original tenant has changed', async () => {
  completeDesign()
  const f = await open('E1','/editor',browse)
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('固定导入输入'))
  scope.late = true
  await f.click('固定导入输入')
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('原执行域已失效'))
  expect(f.wrapper.text()).not.toContain('已固定 订单.xlsx')
  expect(state.http.saves).toEqual([])
})

it('does not query the new tenant or apply a late file selection to it', async () => {
  completeDesign()
  const f = await open('E1','/editor',browse)
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('固定导入输入'))
  const reads = state.http.reads.length
  browse.mockImplementationOnce(async () => {
    scope.tenant = 'another'
    return [workbook()]
  })
  await f.click('固定导入输入')
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('原执行域已失效'))
  expect(f.wrapper.text()).not.toContain('已固定 订单.xlsx')
  expect(state.http.reads).toHaveLength(reads)
  expect(state.http.saves).toEqual([])
})

it('uploads only an explicitly rechecked workbook for the selected layout and recovers from a failed preview', async () => {
  completeDesign()
  const text = seedLayout().replace('"enabled":false', '"enabled":true')
  const nodes = state.http.records['Base_ImportData_Config']!
  nodes.pop()
  nodes[0]!['sheet_layout_json'] = text
  const request = state.http.request.bind(state.http)
  const uploads:FormData[] = []
  vi.spyOn(state.http, 'request').mockImplementation(async config => {
    if (config.url !== '/api/File/excel-transform/layout/preview') return request(config)
    if (!(config.data instanceof FormData)) throw Error('expected multipart')
    uploads.push(config.data)
    return uploads.length === 1 ? {Code:500} : {Code:200,Result:{gridRowCount:6,sourceRowCount:6,truncated:false,
      sections:[{}],highlights:[{row:4,col:0,role:'list',field:'code'}],tableLists:{detail:[{}]},messages:['layout.version=3']}}
  })
  const {wrapper,click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('已固定')
  await wrapper.get('.el-tree-node__content').trigger('click')
  await vi.waitFor(() => expect(wrapper.findAll('button').find(button => button.text() === '上传并预检当前版式')?.attributes('disabled')).toBeUndefined())
  browse.mockResolvedValueOnce([workbook('different')])
  await click('上传并预检当前版式')
  await see('发现变化')
  expect(uploads).toHaveLength(0)
  await click('上传并预检当前版式')
  await see('未取得有效响应')
  await click('上传并预检当前版式')
  await see('扫描明细行号 5，解析明细 1 条')
  expect(uploads).toHaveLength(2)
  expect(uploads[1]?.get('sheetIndex')).toBe('0')
  expect(uploads[1]?.get('layoutJson')).toBe(text)
  expect(uploads[1]?.get('file')).toBeInstanceOf(File)
  expect(state.http.saves).toEqual([])
})

it('sends only selected detail rows and projected rules on explicit trial and discards a late response', async () => {
  const {scheme} = completeDesign()
  scheme['transform_enabled'] = 1
  const text = seedLayout().replace('"enabled":false', '"enabled":true')
  const nodes = state.http.records['Base_ImportData_Config']!
  nodes.pop()
  nodes[0]!['sheet_layout_json'] = text
  const detail = String(readSingleExportLayout(text)?.detailTable['id'])
  const request = state.http.request.bind(state.http)
  const trials: unknown[] = []
  vi.spyOn(state.http, 'request').mockImplementation(async config => {
    if (config.url === '/api/File/excel-transform/layout/preview') return {Code:200,Result:{
      sheetIndex:0,gridRowCount:6,sourceRowCount:6,truncated:false,sections:[{listStartRow:5,listEndRow:5}],messages:['layout.version=3'],
      highlights:['','item'].map((raw,i)=>({row:4+i,col:0,role:'list',field:'code',raw,value:raw})),
      tableLists:{[detail]:[{code:'item'}]},tableForms:{other:{title:'hidden'}},
    }}
    if (config.url !== '/api/File/excel-transform/preview') return request(config)
    trials.push(config.data)
    if (trials.length === 2) scope.tenant = 'other'
    return {Code:200,Result:{sourceRowCount:1,outputRowCount:0,rows:[],errors:Array(15).fill({ruleId:'R1',sourceRow:1,message:'private'})}}
  })
  const {wrapper,click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('已固定')
  await wrapper.get('.el-tree-node__content').trigger('click')
  await vi.waitFor(() => expect(wrapper.findAll('button').find(button => button.text() === '上传并试算明细规则')?.attributes('disabled')).toBeUndefined())
  await click('上传并预检当前版式')
  await see('扫描明细行号 5')
  expect(trials).toHaveLength(0)
  await click('上传并试算明细规则')
  await see('明细 #1 / 规则 R1 / 工作表第 6 行')
  await see('工作表行号')
  expect(wrapper.text()).toContain('规则编号')
  await vi.waitFor(()=>expect(wrapper.findAll('tr').filter(row=>row.text().replace(/\s/g,'')==='161R1')).toHaveLength(15))
  expect(wrapper.text()).not.toContain('private')
  expect(trials).toEqual([{rows:[{code:'item'}],rules:[expect.objectContaining({id:'R1',config_id:'C1'})]}])
  expect(JSON.stringify(trials)).not.toContain('description')
  await click('上传并试算明细规则')
  await vi.waitFor(() => expect(trials).toHaveLength(2))
  await vi.waitFor(() => expect(wrapper.text()).not.toContain('明细 #1 / 规则 R1'))
  expect(wrapper.text()).not.toContain('工作表行号')
  scope.tenant = 'tenant'
  expect(state.http.saves).toEqual([])
})

it.each(['success','error','failed','invalid','mixed','empty'])('classifies the original import receipt (%s) without replay',async type=>{
  completeDesign()
  for (const node of state.http.records['Base_ImportData_Config']!) node['relatedappid']='D99A1DCE9894698799101EFD70F8FC76'
  const order={schemeId:'E1',params:'{"p":1}',values:'{"dict":{"v":1}}',assertCurrent:vi.fn(),claim:vi.fn()}
  const {wrapper,click}=await open('E1','/editor',{browseFiles:browse,importOrder:order})
  await vi.waitFor(()=>expect(wrapper.text()).toContain('固定导入输入'))
  expect(wrapper.text()).not.toContain('按原方案正式导入')
  await click('固定导入输入')
  await vi.waitFor(()=>expect(wrapper.text()).toContain('按原方案正式导入'))
  const request=state.http.request.bind(state.http)
  const form: FormData[]=[]
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if (config.url !== '/api/File/importExcel') return request(config)
    config.onTransportAttempt?.(true)
    if (config.data instanceof FormData) form.push(config.data)
    if(type==='failed')return {Code:500,Type:'error',Message:'导入失败；根因：Excel 第 2 行规则“PRIVATE”执行失败：secret'}
    if(type==='invalid')return {Code:500,Type:'success',Message:'导入失败'}
    if(type==='mixed')return {Code:500,Type:'error',Result:{},Message:'导入失败'}
    if(type==='empty')return {Code:500,Type:'error',Message:' '}
    return {Code:200,Type:type,Message:'导入成功'}
  })
  try {
    await click('按原方案正式导入')
    const expected=type==='success'?'批次未定位':type==='failed'?'转换输入第 2 条':'结果待核，禁止重发'
    await vi.waitFor(()=>expect(wrapper.text()).toContain(expected))
    expect(wrapper.text()).not.toMatch(/PRIVATE|secret/)
    expect(form).toHaveLength(1)
    expect(form[0]?.get('encodingId')).toBe('E1')
    expect(form[0]?.get('values')).toBe(order.values)
    expect(form[0]?.get('params')).toBe(order.params)
    expect(form[0]?.get('upCtrl_Input')).toBeInstanceOf(File)
    expect(wrapper.text()).not.toContain('按原方案正式导入')
  } finally {spy.mockRestore()}
})

it.each(['accepted','revoked','wrongApp','cancel','changed','switchRow'])('published workbook action %s uses the original scheme and user',async mode=>{
  completeDesign()
  const projectId='D99A1DCE9894698799101EFD70F8FC76'
  const nodes=state.http.records['Base_ImportData_Config']!
  for (const node of nodes) node['relatedappid']=projectId
  if(mode==='wrongApp')nodes[1]!['relatedappid']='other'
  let checks=0
  const posted:FormData[]=[]
  const request=state.http.request.bind(state.http)
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if(config.url === `/api/FormDesign/menus/withPermissions/${projectId}/U1`){
      checks++
      return menuGrant({...permitted,hasPermission:mode!=='revoked'||checks===1})
    }
    if(config.url !== '/api/File/importExcel')return request(config)
    config.onTransportAttempt?.(true)
    if(config.data instanceof FormData)posted.push(config.data)
    return {Code:200,Type:'success',Message:'导入成功'}
  })
  const showConfirm=vi.fn(async()=>true)
  const f=await businessPage({projectId,command:'business.importExcel',input:{...binding,schemeId:'E1',paramsField:'params',valuesField:'values'},
    ui:{browseFiles:browse,showConfirm,downloadFile:vi.fn()}})
  try{
    showConfirm.mockImplementation(async()=>{
      if(mode==='switchRow')f.view.setCurrentRow(f.view.rows[1]!)
      if(mode==='changed')nodes[1]!['sheetName']='changed'
      return mode!=='cancel'
    })
    if(mode==='accepted'){
      await expect(f.run()).resolves.toMatchObject({receipt:'accepted',target:null,message:expect.stringContaining('批次未定位')})
      expect(posted[0]?.get('encodingId')).toBe('E1')
      expect(posted[0]?.get('params')).toBe('{"p":1}')
      expect(posted[0]?.get('values')).toBe('{"dict":{"v":1}}')
      await expect(f.run()).rejects.toThrow('禁止重发')
    }else await expect(f.run()).rejects.toThrow()
    expect(checks).toBe(mode==='accepted'?3:mode==='revoked'?2:1)
    expect(posted).toHaveLength(mode==='accepted'?1:0)
  } finally {spy.mockRestore();f.runtime.dispose()}
})

it.each(['snapshot','snapshot-lost','snapshot-page-lost','snapshot-exact','snapshot-other','insert','insert-lost','duplicate','no-node-moved','no-node-count','no-node-denied','snapshot-page-total','snapshot-page-order','observed','lost','old','other-upload','changed','revoked','replaced-before'])('follows the submitted target to its formal log without replay (%s)',async mode=>{
  completeDesign()
  const projectId='D99A1DCE9894698799101EFD70F8FC76'
  for (const node of state.http.records['Base_ImportData_Config']!) node['relatedappid']=projectId
  state.http.records['Base_AppAndSource_Relation']=[{rowid:'R1',sysid:projectId,conid:'D1',conName:'db'}]
  state.http.records['Base_ImportData_Config']![0]!['table']=mode==='snapshot-other'?'other@orders':'db@orders'
  const pageReview=mode.startsWith('snapshot-page-')
  const many=mode==='snapshot-exact'||pageReview
  const scenario=many?{targetKeys:['O1',...Array.from({length:25},(_,i)=>`O1-${String(i).padStart(2,'0')}`),'O27']}:{}
  const snapshot=mode.startsWith('snapshot')
  if (snapshot) {
    for (const row of state.http.records['Base_ImportData_Field']!) row['index']='C'
    state.http.records['Base_Import_solution']![0]!['transform_enabled']=1
  }
  const request=state.http.request.bind(state.http)
  let writes=0, reads=0, grants=0, uploaded=''
  let afterReview=false
  function targetLog(){
    if (afterReview && mode==='no-node-denied') throw Error('目标拒读')
    if (afterReview && mode==='no-node-moved') return 'L4'
    if (!writes) return mode==='replaced-before' && ++reads>1?'OTHER':'L2'
    if (mode==='old') return 'L2'
    return mode==='changed' && ++reads>1?'REPLACED':'L3'
  }
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if(config.url === `/api/FormDesign/menus/withPermissions/${projectId}/U1`){
      grants++
      return menuGrant({...permitted,hasPermission:mode!=='revoked'||grants<4})
    }
    if(config.url!==(snapshot?'/api/File/importExcelData':'/api/File/importExcel')) return request(config)
    if (snapshot) {
      const data=config.data
      if (!(data instanceof FormData)) throw Error('即时导入缺少配置')
      expect([...data.keys()]).toEqual(['upCtrl_Input','sheetConfigs'])
      expect(JSON.parse(String(data.get('sheetConfigs')))).toMatchObject([{rowid:'C1',fields:[{index:'C'}],
        transformRules:[{id:'R1'}],childTables:[{rowid:'C2',fields:[{name:'price'}]}]}])
    }
    config.onTransportAttempt?.(true)
    writes++
    const file=config.data instanceof FormData ? config.data.get('upCtrl_Input'):null
    if (!(file instanceof File)) throw Error('缺少工作簿')
    uploaded=file.name
    state.http.records['Base_ImportData_log']=['L3','latest'].map(id=>({rowid:id,batch_id:id,type:'excel',import_status:'success',
      uploadFileName:mode==='other-upload'||(id==='latest' && mode!=='duplicate')?'订单.xlsx':uploaded}))
    state.http.records['Base_ImportData_log_table']=[{rowid:'D3',log_id:'L3',db_name:'db',table_name:'orders',row_count:many?27:2}]
    if (mode==='lost' || mode.endsWith('-lost')) throw Error('lost')
    return {Code:200,Type:'success',Message:'导入成功'}
  })
  const showConfirm=vi.fn(async(_message:string)=>true)
  const insert=snapshot || mode.startsWith('insert') || mode==='duplicate'
  const fields=snapshot?{importMode:'snapshot',targetViewKey:binding.dataViewKey,targetLogField:'sourceLog'}:{paramsField:'params',valuesField:'values',...(insert?{}:{logField:'sourceLog'})}
  const f=await businessPage({projectId,command:'business.importExcel',targetLog,...scenario,
    input:{...binding,schemeId:'E1',...fields},
    ui:{browseFiles:browse,showConfirm,downloadFile:vi.fn()}})
  try{
    if (mode==='snapshot-other') {
      await expect(f.run()).rejects.toThrow('原方案')
      expect(writes).toBe(0)
      return
    }
    if (mode==='replaced-before'){
      await expect(f.run()).rejects.toThrow('已被其他导入')
      expect(writes).toBe(0)
      return
    }
    const result=await f.run()
    expect(uploaded).toMatch(/^订单-[a-f0-9-]{36}-[a-f0-9]{64}\.xlsx$/)
    expect(showConfirm.mock.calls[0]?.[0]).toContain(uploaded)
    if (many) {
      expect(result).toMatchObject({targetScope:'page',targets:expect.arrayContaining([expect.objectContaining({key:'O1'})])})
      expect(result).toHaveProperty('targets.length',20)
      expect(JSON.stringify(result)).not.toContain('"O27"')
    } else if (snapshot) expect(result).toMatchObject({targets:[{model:'Order',key:'O1',logId:'L3',rowOutcome:'unknown',replayAllowed:false}]})
    if(mode==='duplicate'){
      expect(result).toMatchObject({message:expect.stringContaining('批次未定位'),target:null,batch:null,targets:[],records:[],
        visibility:'unverified',targetScope:'pending',rowOutcome:'unknown',replayAllowed:false})
    } else if(insert) {
      expect(result).toMatchObject({receipt:mode.endsWith('-lost')?'unknown':'accepted',target:null,batch:{logId:'L3',rowOutcome:'unknown'},
        records:[{key:'D3',logId:'L3',written:many?27:2}],replayAllowed:false})
    } else if(mode==='observed'||mode==='lost'||mode.startsWith('no-node-')){
      expect(result).toMatchObject({receipt:mode==='lost'?'unknown':'accepted',target:{key:'O1',model:'Order',logId:'L3'},
        records:[{key:'D3',logId:'L3',written:2}],replayAllowed:false})
    } else expect(result).toMatchObject({target:null,replayAllowed:false})
    if (mode==='observed' || mode==='lost' || mode.startsWith('no-node-') || insert){
      if (mode==='duplicate') state.http.records['Base_ImportData_log']!.pop()
      if(!result || typeof result!=='object' || !('proofs' in result) || !Array.isArray(result.proofs)) throw Error('缺少原凭据')
      const evidence:unknown=result.proofs[0]?.receipt
      if(typeof evidence!=='string') throw Error('凭据未回传')
      let prompts=0, digests=0
      const next=await businessPage({projectId,command:'business.verifyExcelImport',targetLog,evidence,...scenario,get sourcePage(){prompts++;return '2'},
        input:{...binding,schemeId:'E1',...fields,evidenceField:'receipt',...(mode==='snapshot-exact'?{targetKeyField:'targetOrder'}:{})},
        ui:{browseFiles:browse,showConfirm,downloadFile:vi.fn()}})
      try{
        scope.digestRead.mockImplementation(()=>{
          if (++digests!==2) return
          afterReview=true
          if (mode==='no-node-count') state.http.records['Base_ImportData_log_table']![0]!['row_count']=3
          if (mode==='snapshot-page-total') scenario.targetKeys?.pop()
          if (mode==='snapshot-page-order') scenario.targetKeys?.splice(21,1,'O1-20a')
        })
        if (mode.startsWith('no-node-') || mode==='snapshot-page-total' || mode==='snapshot-page-order') {
          await expect(next.run()).rejects.toThrow()
          expect(afterReview).toBe(true)
          expect(prompts).toBe(pageReview?1:0)
          expect(writes).toBe(1)
          expect(showConfirm).toHaveBeenCalledOnce()
          return
        }
        const reopened=await next.run()
        expect(prompts).toBe(pageReview?1:0)
        expect(reopened).toMatchObject({receipt:'reviewed',sources:[],target:insert?null:{key:'O1',logId:'L3'},records:[{key:'D3'}]})
        if (pageReview) {
          expect(reopened).toMatchObject({targetScope:'page',targetPage:{page:2,visibleTotal:27,hasNextPage:false},
            targets:scenario.targetKeys?.slice(20).map(key=>({key,logId:'L3',detailKey:'D3',rowOutcome:'unknown',replayAllowed:false}))})
          expect(next.view.currentRow?.['orderId']).toBe('O1')
        } else if (snapshot) expect(reopened).toMatchObject({targetScope:mode==='snapshot-exact'?'exact':'page',
          targets:[{model:'Order',key:mode==='snapshot-exact'?'O27':'O1',logId:'L3',rowOutcome:'unknown',detailKey:'D3'}]})
        const file=state.http.records['Base_ImportData_log']![0]!
        file['uploadFileName']=uploaded.replace(/[a-f0-9-]{36}(?=-[a-f0-9]{64})/,crypto.randomUUID())
        await expect(next.run()).rejects.toThrow(/原记录|范围|关联|原提交登记/)
        file['uploadFileName']=uploaded
        browse.mockResolvedValueOnce([workbook('changed')])
        await expect(next.run()).rejects.toThrow('无法匹配原次提交')
        scope.digest='ee'.repeat(32)
        await expect(next.run()).rejects.toThrow('无法匹配原次提交')
        expect(showConfirm).toHaveBeenCalledOnce()
      } finally {next.runtime.dispose()}
    }
    expect(f.view.currentRow?.['sourceLog']).toBe('L2')
    await expect(f.run()).rejects.toThrow('禁止重发')
    expect(writes).toBe(1)
  }finally{spy.mockRestore();f.runtime.dispose()}
})

/** 完整版式解析与网格截断分别模拟。第 2006 行在默认快照之外。 */
function longWorksheet(detail:string,sheet:number,pageMode:boolean) {
  const keys=pageMode
    ? ['DUPLICATE',...Array.from({length:1999},(_,i)=>`order-${i+2}`),'DUPLICATE','O22','PRIVATE-23','O24']
    : [...Array<string>(2003).fill(''),'O1']
  const grid=[...Array.from({length:5},()=>['','']),...keys.map(key=>[key,''])]
  const size={sourceRowCount:grid.length,sourceColCount:2,gridColCount:2}
  const sheets=Array.from({length:sheet+1},(_,index)=>({index,name:`表${index}`,rowCount:grid.length,colCount:2}))
  const preview={...size,sheetIndex:null,truncated:true,grid:grid.slice(0,2000),gridRowCount:2000,
    messages:['layout.version=3','网格已截断：源表 2009 行 × 2 列，本次返回 2000 行 × 2 列','v3 按 sheetOrder 解析完成：区域步数=3'],
    sections:[{listStartRow:pageMode?5:2008,listEndRow:2008}],
    highlights:['',...keys].map((raw,index)=>({field:'order_id',role:'list',row:4+index,col:0,raw,value:raw})),
    tableLists:{[detail]:keys.filter(Boolean).map(order_id=>({order_id}))}}
  return {preview,snapshot:{...size,sheets,sheetIndex:sheet,sheetName:`表${sheet}`,grid,gridRowCount:grid.length,
    truncated:false,messages:['仅网格快照，未执行 Layout 解析']}}
}

it.each(['failure','failure-snapshot-page','failure-cancel','failure-changed','failure-switched','failure-conflict','failure-service',
  'pre-revoked-exact','pre-revoked-page','filtered-exact','filtered-page','tail-exact','tail-page',
  'extended-drift-exact','multi-extended-other','extended-exact','multi-extended-page','extended-failed','extended-switched','extended-revoked','extended-conflict','extended-count','exact','page','multi-exact','multi-page','multi-snapshot-page','transform-exact','transform-page','snapshot-page','changed','unauthorized','extra','truncated','invalid','cancel','switched'])('reopens the original workbook without another import (%s)',async mode=>{
  const pageMode=!mode.endsWith('exact')
  const failure=mode.startsWith('failure')
  const extended=mode.includes('extended')
  const early=mode.startsWith('pre-revoked-'), filtered=mode.startsWith('filtered-'), tail=mode.startsWith('tail-')
  const count=extended?2004:24
  const snapshot=mode.endsWith('snapshot-page')
  const multiple=mode.startsWith('multi-'), sheet=multiple?1:0
  const {scheme,fields,rule}=completeDesign()
  const projectId='D99A1DCE9894698799101EFD70F8FC76'
  const records=state.http.records, nodes=records['Base_ImportData_Config']!
  const part=readSingleExportLayout(seedLayout())!
  part.document['enabled']=true
  part.rootTable['table']='db@master'
  part.detailTable['table']='db@orders'
  part.list['fields']=[{name:'order_id',locate:{mode:'listColumn',column:'A'}}]
  if(pageMode || extended) {
    part.list['bounds']={sheet:0,from:'A4',to:`A${count+5}`}
    part.block['bounds']={sheet:0,from:'B6',to:`B${count+6}`}
  }
  if (tail) {
    part.list['bounds']={sheet:0,from:'A4',to:'A8'}
    part.block['bounds']={sheet:0,from:'B6',to:'B9'}
  }
  const baseLayout=JSON.stringify(part.document)
  const layout=multiple?baseLayout.replaceAll('"sheet":0','"sheet":1'):baseLayout
  const detail=String(part.detailTable['id'])
  scheme['transform_enabled']=mode.startsWith('transform-')||snapshot||failure?1:0
  Object.assign(rule,{rule_type:'TRIM',source_field:'order_id',target_field:'note',enabled:1,config_json:'{}'})
  if (snapshot) fields[0]!['index']='A'
  nodes.splice(1)
  fields.splice(1)
  fields[0]!['name']='order_id'
  Object.assign(nodes[0]!,{sheet,relatedappid:projectId,table:'db@orders',sheet_layout_json:layout})
  if(multiple){
    nodes.unshift({...nodes[0],rowid:'C0',sheet:0,table:'db@items',
      sheet_layout_json:baseLayout.replace('db@master','db@header').replace('db@orders','db@items')})
    fields.unshift({...fields[0],rowid:'F0',configid:'C0'})
  }
  records['Base_AppAndSource_Relation']=[{rowid:'R1',sysid:projectId,conid:'D1',conName:'db'}]
  const large=extended?longWorksheet(detail,sheet,pageMode):null
  let reads=0,selectedFile:FormDataEntryValue|null=null
  const request=state.http.request.bind(state.http)
  let writes=0, previews=0, moved=false, revoked=false
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if(config.url===`/api/FormDesign/menus/withPermissions/${projectId}/U1`)return menuGrant({...permitted,hasPermission:!revoked && (mode!=='extended-revoked'||!previews)})
    if(config.url==='/api/File/excel-transform/layout/sheet-grid'){
      reads++
      if(!large || !(config.data instanceof FormData))throw Error('未取得本次原工作表')
      expect(config.data.get('file')).toBe(selectedFile)
      expect(config.data.get('sheetIndex')).toBe(String(sheet))
      expect(config.data.get('maxRows')).toBe('2009')
      expect(config.data.get('maxCols')).toBe('2')
      expect(config.data.has('layoutJson')).toBe(false)
      expect(config).toMatchObject({method:'POST',retry:0,cache:false,headers:{'X-FormKey':EXCEL_DESIGN}})
      if(mode==='extended-switched')scope.tenant='other'
      if(mode==='extended-failed')return {Code:500,Result:large.snapshot}
      if(mode==='extended-conflict')large.snapshot.grid[2008]=['OTHER','']
      if(mode==='extended-drift-exact'||mode==='multi-extended-other')records['Base_ImportData_log_table']![0]!['row_count']=3
      if(mode==='extended-count')records['Base_ImportData_log_table']![0]!['row_count']=1
      return {Code:200,Result:large.snapshot}
    }
    if(config.url==='/api/File/excel-transform/layout/preview'){
      previews++
      if(!(config.data instanceof FormData))throw Error('未取得工作簿')
      expect(config.data.get('layoutJson')).toBe(layout)
      expect(config.data.get('sheetIndex')).toBe(String(sheet))
      if(mode==='failure-switched')scope.tenant='other'
      if(mode==='failure-changed')nodes[0]!['sheetName']='changed'
      if(previews===2)moved=true
      if(large){
        selectedFile=config.data.get('file')
        return {Code:200,Result:large.preview}
      }
      if(tail)return {Code:200,Result:{sheetIndex:sheet,grid:[[],[],[],[],[''],['O1'],['O2'],['O1']],
        sourceRowCount:8,gridRowCount:8,truncated:false,sections:[{listStartRow:5,listEndRow:6}],
        messages:['layout.version=3'],highlights:['','O1','O2'].map((raw,index)=>({field:'order_id',role:'list',row:4+index,col:0,raw,value:raw})),
        tableLists:{[detail]:[{order_id:'O1'},{order_id:'O2'}]}}}
      if(pageMode){
        const keys=['DUPLICATE',...Array.from({length:19},(_,i)=>`order-${i+2}`),'DUPLICATE','O22','PRIVATE-23','O24']
        return {Code:200,Result:{sheetIndex:multiple?null:sheet,
          ...(multiple?{grid:[[],[],[],[],[''],...keys.map(key=>[key])]}:{}),sourceRowCount:29,gridRowCount:29,truncated:false,sections:[{listStartRow:5,listEndRow:28}],
          messages:['layout.version=3'],highlights:['',...keys].map((raw,index)=>({field:'order_id',role:'list',row:4+index,col:0,raw,value:raw})),
          tableLists:{[detail]:keys.map(order_id=>({order_id}))}}}
      }
      return {Code:200,Result:{sheetIndex:sheet,sourceRowCount:6,gridRowCount:6,truncated:false,sections:[{listStartRow:5,listEndRow:5}],
        messages:['layout.version=3'],highlights:['','O1'].map((raw,index)=>({field:'order_id',role:'list',row:4+index,col:0,raw,value:raw})),
        tableLists:{[detail]:[{order_id:'O1'}]}}}
    }
    if(config.url!==(snapshot?'/api/File/importExcelData':'/api/File/importExcel'))return request(config)
    config.onTransportAttempt?.(true)
    writes++
    const file=config.data instanceof FormData?config.data.get('upCtrl_Input'):null
    if(!(file instanceof File))throw Error('未收到导入原件')
    const hint=mode==='failure-service'?'PRIVATE':'Excel 第 2 行规则“PRIVATE”执行失败：secret'
    const rejected={Code:500,Type:'error',Message:snapshot?hint:`导入失败；根因：${hint}`}
    if(failure && mode!=='failure-conflict')return rejected
    records['Base_ImportData_log']=[{rowid:'L3',batch_id:'L3',type:'excel',import_status:'success',uploadFileName:file.name}]
    records['Base_ImportData_log_table']=[{rowid:'D3',log_id:'L3',db_name:'db',table_name:'orders',row_count:pageMode?count:1}]
    if(multiple)records['Base_ImportData_log_table'].unshift({rowid:'D0',log_id:'L3',db_name:'db',table_name:'items',row_count:2})
    return failure?rejected:{Code:200,Type:'success',Message:'导入成功'}
  })
  const showConfirm=vi.fn(async()=>true)
  if(mode==='failure-cancel')showConfirm.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
  const params=JSON.stringify({'db@orders':{Type:'cond',Field:'order_id',Operator:'equal',ValueFun:{Type:'GetConstValue',Value:'OTHER'}}})
  const context={projectId,...(filtered?{params}:{}),targetLog:()=>moved?'L4':writes?'L3':'L2',ui:{browseFiles:browse,showConfirm,downloadFile:vi.fn()}}
  const input={...binding,schemeId:'E1',...(snapshot?{importMode:'snapshot'}:{paramsField:'params',valuesField:'values'}),...(pageMode?{}:{logField:'sourceLog'})}
  const f=await businessPage({...context,command:'business.importExcel',input})
  try{
    if(mode==='failure-switched'){
      try{await expect(f.run()).rejects.toThrow()}finally{scope.tenant='tenant'}
      expect([writes,previews]).toEqual([1,1])
      return
    }
    const result=await f.run()
    if(!result||typeof result!=='object'||!('proofs' in result)||!Array.isArray(result.proofs))throw Error('缺少原凭据')
    const evidence:unknown=result.proofs[0]?.receipt
    if(typeof evidence!=='string')throw Error('缺少原凭据')
    if(failure){
      const located=mode==='failure'||snapshot
      const service=mode==='failure-service',conflict=mode==='failure-conflict'
      expect(result).toMatchObject({receipt:'failed',failure:service?{kind:'service'}:{kind:'rule',inputRow:2},
        reportedSource:located?{sheetNumber:1,sourceRow:2,worksheetRow:7}:null,
        target:null,batch:null,targets:[],records:[],rowOutcome:'unknown',replayAllowed:false,
        message:expect.stringContaining(conflict?'冲突':located?'工作表 1 第 7 行':'服务报告导入失败')})
      expect(JSON.stringify([result,showConfirm.mock.calls])).not.toMatch(/PRIVATE|secret|导入成功/)
      expect(previews).toBe(service||conflict||mode==='failure-cancel'?0:1)
      await expect(f.run()).rejects.toThrow('禁止重发')
      expect(writes).toBe(1)
      return
    }
    f.runtime.dispose()
    if (early || filtered || tail) {
      let digests=0
      scope.digestRead.mockImplementation(()=>{if (++digests===2 && early) revoked=true})
      const targets=pageMode?{targetViewKey:binding.dataViewKey,targetLogField:'sourceLog'}:{}
      const review=await businessPage({...context,command:'business.verifyExcelImport',evidence,sourcePage:'1',
        input:{...input,...targets,evidenceField:'receipt',sourceNodeId:'C1'}})
      try {
        await expect(review.run()).rejects.toThrow()
        expect(showConfirm).toHaveBeenCalledTimes(2)
        expect([writes,previews,reads]).toEqual([1,tail?1:0,0])
        expect(digests).toBe(2)
      } finally {review.runtime.dispose()}
      return
    }
    if(pageMode){
      const queried:string[][]=[]
      const config={...input,evidenceField:'receipt',targetViewKey:binding.dataViewKey,targetLogField:'sourceLog',sourceNodeId:'C1'}
      const verify=await businessPage({...context,command:'business.verifyExcelImport',evidence,
        ...(mode==='cancel'?{}:{sourcePage:mode==='invalid'?'02':extended?'101':'2'}),input:config,
        targetLog:()=>mode==='switched' && queried.length===1?'L4':'L3',
        onPage:(keys,logId)=>{
          queried.push([...keys])
          expect(logId).toBe('L3')
          if(mode==='unauthorized')throw Error('撤权')
          if(mode==='changed' && queried.length===2)return ['O22']
          if(mode==='extra')return ['O1']
          if(mode==='truncated')return ['O22','O24','O25','O26']
          return ['O24','O22']
        }})
      const selected=verify.view.currentRow
      const originalLog=selected?.['sourceLog']
      try{
        if(mode==='invalid' || mode==='cancel'){
          await expect(verify.run()).rejects.toThrow(mode==='invalid'?'页码':'取消')
          expect(previews).toBe(0)
        } else if(mode.endsWith('page')){
          const reply=await verify.run()
          expect(reply).toMatchObject({receipt:'reviewed',targetScope:'source-page',sourcePage:extended?101:2,sourceCount:count,
            hasNextPage:false,rowOutcome:'unknown',replayAllowed:false,
            sources:[
              {nodeId:'C1',sheetNumber:sheet+1,sourceRow:count-3,worksheetRow:count+2,key:null,state:'duplicate'},
              {sourceRow:count-2,worksheetRow:count+3,key:'O22',state:'matched',logId:'L3',detailKey:'D3'},
              {sourceRow:count-1,key:null,state:'unconfirmed',rowOutcome:'unknown',replayAllowed:false},
              {sourceRow:count,key:'O24',state:'matched'},
            ]})
          expect(JSON.stringify(reply)).not.toContain('PRIVATE-23')
          expect(JSON.stringify(reply)).not.toContain('DUPLICATE')
          expect(queried).toEqual([['O22','PRIVATE-23','O24'],['O22','PRIVATE-23','O24']])
        } else {
          await expect(verify.run()).rejects.toThrow()
          if(!extended)expect(queried.length).toBe(mode==='changed'||mode==='switched'?2:1)
          else if(!['extended-count','multi-extended-other'].includes(mode))expect(queried).toHaveLength(0)
        }
        expect(reads).toBe(extended && mode!=='extended-revoked'?1:0)
        expect(writes).toBe(1)
        expect(verify.view.currentRow).toBe(selected)
        expect(verify.view.currentRow?.['sourceLog']).toBe(originalLog)
      } finally {verify.runtime.dispose()}
      return
    }
    const next=await businessPage({...context,command:'business.verifyExcelImport',evidence,input:{...input,evidenceField:'receipt',sourceNodeId:'C1'}})
    try{
      showConfirm.mockResolvedValueOnce(false)
      await expect(next.run()).rejects.toThrow('取消')
      expect(previews).toBe(0)
      if(mode==='extended-drift-exact'){
        await expect(next.run()).rejects.toThrow('分表')
        expect(reads).toBe(1)
        expect(writes).toBe(1)
        return
      }
      const reply=await next.run()
      expect(reply).toMatchObject({receipt:'reviewed',rowOutcome:'unknown',replayAllowed:false,
        sources:[{nodeId:'C1',model:'Order',key:'O1',logId:'L3',detailKey:'D3',sheetNumber:sheet+1,sourceRow:1,worksheetRow:extended?2009:6}]})
      expect(reads).toBe(extended?1:0)
      expect(JSON.stringify(reply)).not.toContain('order_id')
      await expect(next.run()).rejects.toThrow(/日志键|换批|变化/)
      expect(moved).toBe(true)
      expect(writes).toBe(1)
    }finally{next.runtime.dispose()}
  }finally{spy.mockRestore();f.runtime.dispose()}
})

it.each([
  'known','pending','voided','duplicate','moving',
  '指定-换批','指定-空引用','指定-作废','指定-核对中换批','指定-目标不可见','指定-作废仍关联','指定-重复标记',
])('两次导入同一文件，旧凭据只核原文件和分表 %s',async mode=>{
  const separate=mode.startsWith('指定-')
  completeDesign()
  const projectId='D99A1DCE9894698799101EFD70F8FC76'
  const records=state.http.records
  for(const row of records['Base_ImportData_Config']!)row['relatedappid']=projectId
  records['Base_ImportData_Config']![0]!['table']='db@orders'
  records['Base_AppAndSource_Relation']=[{rowid:'R1',sysid:projectId,conid:'D1',conName:'db'}]
  const logs: Array<Record<string,unknown>>=[]
  records['Base_ImportData_log']=logs
  const details: Array<Record<string,unknown>>=[]
  records['Base_ImportData_log_table']=details
  const request=state.http.request.bind(state.http)
  let writes=0, current='L0', checking=false, reads=0
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if(config.url===`/api/FormDesign/menus/withPermissions/${projectId}/U1`)return menuGrant()
    if(config.url!=='/api/File/importExcel')return request(config)
    config.onTransportAttempt?.(true)
    const file=config.data instanceof FormData?config.data.get('upCtrl_Input'):null
    if(!(file instanceof File))throw Error('缺少工作簿')
    const id=`L${++writes}`
    logs.push({rowid:id,batch_id:id,type:'excel',import_status:'success',uploadFileName:file.name})
    details.push({rowid:`D${writes}`,log_id:id,db_name:'db',table_name:'orders',row_count:writes})
    if(mode==='pending'&&writes===1)throw Error('首次回包失联')
    current=id
    return {Code:200,Type:'success',Message:'导入成功'}
  })
  const input={...binding,schemeId:'E1',paramsField:'params',valuesField:'values',...(separate?{}:{logField:'sourceLog'})}
  const context={projectId,targetLog:()=>{
    if(!checking)return current
    if(mode==='指定-空引用')return ''
    if(mode==='指定-作废仍关联')return 'L1'
    if((mode==='moving'||mode==='指定-核对中换批')&&++reads>2)return 'L3'
    return current
  },
    ui:{browseFiles:browse,showConfirm:vi.fn(async()=>true),downloadFile:vi.fn()}}
  async function submit(){
    const page=await businessPage({...context,input,command:'business.importExcel'})
    try{
      const result=await page.run()
      if(!result||typeof result!=='object'||!('proofs' in result)||!Array.isArray(result.proofs))throw Error('缺少原凭据')
      const proof:unknown=result.proofs[0]?.receipt
      if(typeof proof!=='string')throw Error('凭据未回传')
      if(mode==='pending'&&writes===1)expect(result).toMatchObject({targetScope:'pending',receipt:'unknown'})
      return proof
    }finally{page.runtime.dispose()}
  }
  try{
    const evidence=await submit()
    current='L1'
    const second=await submit()
    checking=true
    expect(second).not.toBe(evidence)
    expect(logs[0]!['uploadFileName']).not.toBe(logs[1]!['uploadFileName'])
    if(mode==='duplicate'||mode==='指定-重复标记')logs.push({...logs[0],rowid:'copy',batch_id:'copy'})
    const voided=mode==='voided'||mode.startsWith('指定-作废')
    if(voided)logs[0]!['import_status']='voided'
    const options=separate?{...input,evidenceField:'receipt',targetViewKey:binding.dataViewKey,
      targetLogField:'sourceLog',targetKeyField:'targetOrder',sourceNodeId:'C1'}:{...input,evidenceField:'receipt'}
    const page=await businessPage({...context,evidence,command:'business.verifyExcelImport',input:options,
      ...(separate&&mode!=='指定-目标不可见'?{targetKeys:['O1','O27']}:{})})
    try{
      if(mode==='moving'||mode==='指定-核对中换批')await expect(page.run()).rejects.toThrow('原目标行在核对中变化')
      else if(mode==='duplicate'||mode==='指定-重复标记'||mode==='指定-目标不可见')await expect(page.run()).rejects.toThrow()
      else if(mode==='指定-作废仍关联')await expect(page.run()).rejects.toThrow('作废')
      else{
        const result=await page.run()
        expect(result).toMatchObject({receipt:'reviewed',targetScope:'file-only',reason:mode==='指定-空引用'?'no-log':'different-log',
          batch:{logId:'L1',status:voided?'voided':'success'},target:null,targets:[],sources:[],
          records:[{key:'D1',logId:'L1',written:1}],rowOutcome:'unknown',replayAllowed:false})
        expect(JSON.stringify(result)).not.toMatch(/"L2"|"O27"/)
        expect(context.ui.showConfirm).toHaveBeenCalledTimes(2)
        expect(spy.mock.calls.some(([command])=>command.url==='/api/File/excel-transform/layout/preview')).toBe(false)
        expect(page.view.currentRow?.['sourceLog']).toBe(mode==='指定-空引用'?'':'L2')
      }
      expect(writes).toBe(2)
    }finally{page.runtime.dispose()}
  }finally{spy.mockRestore()}
})
