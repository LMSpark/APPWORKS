import {beforeEach,expect,it,vi} from 'vitest'
import {sha256} from '@spark-appworks/spark-utils'
import {defineComponent} from 'vue'
import {mount} from '@vue/test-utils'
import {createMemoryHistory,createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import {PageRuntimePool} from '../../../../packages/spark-app/src/router/page-runtime-pool'
import {createBusinessFileHost} from '@/platform-adapters/resources/shared/business-file-host'
import {businessPage,binding,menuGrant,permitted,makeBusinessData} from '../../page/runtime/business-file.fixture'
import {createReportRuntime} from './report.fixture'

const scope = vi.hoisted(()=>({sourceId:'DB',send:vi.fn(),hash:vi.fn(),bytes:vi.fn(),load:vi.fn(),user:'U1'}))
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeHttp:{request:scope.send},lowcodeApi:{
  session:{get:()=>({identity:{userId:scope.user},enterprise:{shortName:'tenant'}})}, design:{readFileHash:scope.hash,readFileBytes:scope.bytes},
  readRequestScope:()=>({headers:{'X-AppId':'APP','tenant-id':'T'},token:'test'}),
  dataSpace:{design:{readModels:async()=>[{id:'M1',name:'Order',sourceId:scope.sourceId,sourceType:'表',sourceName:'orders',businessMain:true,primaryKey:'orderId'}],readRelations:async()=>[]}},
}}))
vi.mock('@/platform-adapters/data-space/runtime',async (readOriginal)=>({
  ...await readOriginal<typeof import('@/platform-adapters/data-space/runtime')>(), loadLowcodeRuntimeScenario:scope.load,
}))

const command='business.exportReport'
const input={...binding,reportId:'R1',version:'V1',saveType:'upload',directory:'original',savePathField:'folder',format:'pdf'}
const ui={showPrompt:vi.fn(async()=>null),downloadFile:vi.fn(async()=>{}),showConfirm:vi.fn(async()=>true),browseFiles:vi.fn(async()=>[])}
const endpoint='/api/FormDesign/menus/withPermissions/APP/U1'
const output='/api/File/report/export'

beforeEach(()=>{
  scope.user='U1'
  scope.sourceId='DB'
  ui.downloadFile.mockClear()
  scope.bytes.mockReset()
  ui.showConfirm.mockReset().mockResolvedValue(true)
  scope.hash.mockReset().mockResolvedValue('a'.repeat(64))
  scope.load.mockReset().mockImplementation(async({scenarioId})=>{
    const f=await createReportRuntime(scenarioId)
    f.http.records['Base_ReportInfo']=[{rowid:'R1',RptName:'报表一',modid:'APP',modname:'应用',RptDesc:'',version_id:'V1',version_dataid:'D1'}]
    f.http.records['Base_Report']=[{rowid:'V1',RptID:'R1',Version:'一',State:'1',isMerg:'0',isDashboards:'0',DataFormID:'D1'}]
    return f.dataSet
  })
  scope.send.mockReset().mockImplementation(async req=>{
    if(req.url===endpoint)return menuGrant()
    if(req.url!==output)throw Error('非预期操作')
    req.onTransportAttempt(true)
    return {Code:200,Type:'success',Result:{state:'success',fileName:'O1.pdf',filePath:`tenant/${req.data.savePath}/O1.pdf`}}
  })
})

it('issues for one business row and verifies the received proof in a new instance without writing again',async()=>{
  const first=await businessPage({projectId:'APP',command,input,ui})
  const result=await first.run()
  expect(result).toMatchObject({message:'出件已确认，文件摘要已回读',evidence:{tenantId:'T',sha256:'a'.repeat(64)}})
  expect(scope.send.mock.calls.map(([request])=>request.url)).toEqual([endpoint,endpoint,output,endpoint])
  const folder=scope.send.mock.calls[2]?.[0].data.savePath
  expect(folder).toMatch(/^original\/01\/[0-9a-f-]{36}$/)
  expect(scope.hash.mock.calls[0]?.[0].customPath).toBe(folder)
  expect(scope.send.mock.calls[2]?.[0].data).toEqual({rowid:'O1',reportid:'R1',format:'pdf',saveType:'upload',savePath:folder,isCrossEnt:false})
  await expect(first.run()).rejects.toThrow('禁止重发')
  first.runtime.dispose()
  if(!result||typeof result!=='object'||!('evidence' in result))throw Error('缺少出件证据')
  const next=await businessPage({projectId:'APP',command:'business.verifyReport',input:{...input,evidenceField:'receipt'},ui,evidence:JSON.stringify(result.evidence)})
  try {
    await expect(next.run()).resolves.toMatchObject({message:'原成果摘要一致，未重新出件'})
    expect(scope.send.mock.calls.filter(([request])=>request.url===output)).toHaveLength(1)
    expect(scope.hash).toHaveBeenCalledTimes(2)
    expect(scope.hash.mock.calls[1]?.[0].customPath).toBe(folder)
    scope.sourceId='DB2'
    await expect(next.run()).rejects.toThrow('原成果归属或版本不符')
    expect(scope.hash).toHaveBeenCalledTimes(2)
    scope.sourceId='DB'
    scope.hash.mockResolvedValue('b'.repeat(64))
    await expect(next.run()).rejects.toThrow('已变化')
  }finally{next.runtime.dispose()}
})

it('withholds delivery if the output grant is withdrawn during the file read and never resends',async()=>{
  const page=await businessPage({projectId:'APP',command,input,ui})
  scope.hash.mockImplementationOnce(async()=>{
    scope.send.mockResolvedValueOnce(menuGrant({...permitted,hasPermission:false}))
    return 'a'.repeat(64)
  })
  try{
    await expect(page.run()).rejects.toThrow('出件已确认')
    await expect(page.run()).rejects.toThrow('禁止重发')
    expect(scope.send.mock.calls.filter(([request])=>request.url===output)).toHaveLength(1)
    expect(ui.downloadFile).not.toHaveBeenCalled()
  }finally{page.runtime.dispose()}
})

it.each(['disabled','denied','missing','duplicate','wrongNode','wrongSpace','incomplete','revoked','user','stale','cancel','switch'])(
  'does not export when the current grant or original call is %s',async mode=>{
    const f=await businessPage({projectId:'APP',command,input,ui})
    const first=menuGrant()
    const row=first.Result.Items[0]!
    if(mode==='disabled')row.permCodes=[{...permitted,status:0}]
    if(mode==='denied')row.permCodes=[{...permitted,hasPermission:false}]
    if(mode==='missing')row.permCodes=[]
    if(mode==='duplicate')row.permCodes.push(permitted)
    if(mode==='wrongNode')row.rowid='other'
    if(mode==='wrongSpace')row.conid='other'
    if(mode==='incomplete')first.Result.Count=2
    scope.send.mockResolvedValueOnce(first)
    if(mode==='revoked')scope.send.mockResolvedValueOnce(menuGrant({...permitted,hasPermission:false}))
    ui.showConfirm.mockImplementation(async()=>{
      if(mode==='user')scope.user='U2'
      if(mode==='switch')f.view.setCurrentRow(f.view.rows[1]!)
      if(mode==='stale')f.controller.abort()
      return mode!=='cancel'
    })
    try {
      await expect(f.run()).rejects.toThrow()
      expect(scope.send.mock.calls.every(([request])=>request.url===endpoint)).toBe(true)
      expect(scope.hash).not.toHaveBeenCalled()
      expect(scope.send).toHaveBeenCalledTimes(mode==='revoked'?2:1)
    }finally{f.runtime.dispose()}
  })

it('refuses a script override before any query and finds the exact active tag on the second page',async()=>{
  const f=await businessPage({projectId:'APP',command,input,ui})
  try {
    const wrong={...input,tagId:'other'}
    expect(f.host.supportsCommand?.(command,wrong)).toBe(false)
    await expect(f.host.invoke(command,wrong,f.controller.signal)).rejects.toThrow('已发布文件动作')
    expect(scope.send).not.toHaveBeenCalled()
    scope.send.mockResolvedValueOnce({Code:200,Result:{Count:21,Items:Array.from({length:20},(_,i)=>({rowid:String(i)}))}})
    const page=menuGrant();page.Result.Count=21
    scope.send.mockResolvedValueOnce(page)
    await expect(f.run()).resolves.toMatchObject({message:'出件已确认，文件摘要已回读'})
    expect(scope.send.mock.calls[1]?.[0].data).toEqual({index:2,size:20})
  }finally{f.runtime.dispose()}
})

it.each(['exact','changed','revoked'])('downloads only the verified original bytes, never calls export again (%s)',async mode=>{
  const bytes=Uint8Array.of(0,255,100)
  scope.hash.mockResolvedValue(await sha256(bytes))
  const initial=await businessPage({projectId:'APP',command,input,ui})
  const result=await initial.run()
  initial.runtime.dispose()
  if(!result||typeof result!=='object'||!('evidence' in result))throw Error('原出件未核实')
  const next=await businessPage({projectId:'APP',command:'business.downloadReport',input:{...input,tagId:'READ',evidenceField:'receipt'},
    ui,evidence:JSON.stringify(result.evidence)})
  let reads=0
  scope.send.mockImplementation(async req=>{
    if(req.url!==endpoint)throw Error('禁止再次出件')
    reads++
    return menuGrant({rowid:'READ',hasPermission:mode!=='revoked'||reads<3,status:1})
  })
  scope.bytes.mockResolvedValue(mode==='changed'?Uint8Array.of(0,1):bytes)
  try{
    if(mode==='exact'){
      await expect(next.run()).resolves.toMatchObject({message:'原文件字节核对一致，已交给下载器'})
      expect(ui.downloadFile).toHaveBeenCalledExactlyOnceWith({fileName:'O1.pdf',bytes})
    }else{
      await expect(next.run()).rejects.toThrow(mode==='changed'?'已变化':'功能标签')
      expect(ui.downloadFile).not.toHaveBeenCalled()
    }
    expect(scope.bytes).toHaveBeenCalledExactlyOnceWith({appType:'upload',customPath:scope.hash.mock.calls[0]?.[0].customPath,fileName:'O1.pdf',isCrossEnterprise:false})
    expect(scope.send.mock.calls.filter(([request])=>request.url===output)).toHaveLength(1)
  }finally{next.runtime.dispose()}
})

it('dispatches a real published button through the application runtime pool and rechecks after confirmation',async()=>{
  registerAllRenderers()
  const tool={projectId:'APP',pageId:'TOOL'}
  const rule=JSON.stringify([{type:'r-button',id:'print',props:{label:'按单出件',action:'host-command',command,input,resultDataViewKey:'D1@Receipt@default',resultPath:'records'}}])
  const files=[{fileName:'rule.json',version:1,text:rule},{fileName:'script.js',version:1,text:''},{fileName:'style.css',version:1,text:''}] as const
  const fileProofs=await Promise.all(files.map(async({fileName,version,text})=>({fileName,version,sha256:await sha256(text)})))
  const publication={publicationRef:'P1',assertCurrent:()=>{},manifest:{schemaVersion:2 as const,pageId:'TOOL',sourceRevision:'R1',scenarioIds:['D1'],
    dataset:[{scenarioId:'D1',fileName:'D1.dataset.json',sha256:'proof',sourceRevision:'plan'}],files:fileProofs}}
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/orders',component:defineComponent({}),meta:{type:'config-page',nodeId:'NODE',blueprintScenarioId:'D1',tool}}]})
  await router.push('/orders')
  const recheck=vi.fn(async()=>undefined)
  const {ds,view}=makeBusinessData()
  const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,readPageFile:undefined,readCurrentRoute:()=>router.currentRoute.value,
    readNavTree:()=>({projectId:'APP',title:'App',childPlacement:'header',items:[{id:'NODE',title:'Order',path:'/orders',tool,blueprintScenarioId:'D1'}]}),
    refreshRoutes:async()=>undefined,resolvePageNavigationReceipt:async()=>({state:'READY',publication,files,recheck,assertCurrent(){}}),
    loadScenario:async()=>ds,createPublishedHost:source=>createBusinessFileHost(source,()=>ui),
  })
  const component=pool.getPageRuntimeView(router.currentRoute.value)
  if(!component)throw Error('missing view')
  const wrapper=mount(component,{global:{plugins:[router,Spark.createPlugin(),ElementPlus],stubs:{SparkComponentRenderer:false,'spark-component-renderer':false}}})
  try{
    await vi.waitFor(()=>expect(wrapper.text()).toContain('按单出件'),{timeout:3000})
    await view.refresh()
    view.setCurrentRow(view.rows[0]!)
    await wrapper.get('button').trigger('click')
    await vi.waitFor(()=>expect(ds.getView('Receipt')?.rows[0]).toMatchObject({
      rowId:'O1',reportId:'R1',fileName:'O1.pdf',version:'V1',sha256:'a'.repeat(64),receipt:expect.stringContaining('tenantId'),
    }),{timeout:3000})
    expect(scope.hash).toHaveBeenCalledOnce()
    expect(ui.showConfirm).toHaveBeenCalledOnce()
    expect(scope.send.mock.calls.map(([request])=>request.url)).toEqual([endpoint,endpoint,output,endpoint])
    expect(recheck).toHaveBeenCalledTimes(4)
  }finally{wrapper.unmount();pool.invalidatePageRuntimes()}
})

it('keeps concurrent outputs for the same row in separate folders even for identical bytes',async()=>{
  const pages=await Promise.all([businessPage({projectId:'APP',command,input,ui}),businessPage({projectId:'APP',command,input,ui})])
  try {
    const outcomes=await Promise.all(pages.map(page=>page.run()))
    const paths=scope.send.mock.calls.filter(([req])=>req.url===output).map(([req])=>req.data.savePath)
    expect(new Set(paths).size).toBe(2)
    expect(scope.hash.mock.calls.map(([request])=>request.customPath).sort()).toEqual([...paths].sort())
    expect(outcomes[0]).not.toEqual(outcomes[1])
  } finally {for(const page of pages)page.runtime.dispose()}
})
