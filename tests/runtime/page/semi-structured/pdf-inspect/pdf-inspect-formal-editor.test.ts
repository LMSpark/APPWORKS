import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView, useRoute} from 'vue-router'
import {computed, defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {FieldJson, FieldText, RendererButton, RendererTable, Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { LowcodeDesignFileUpload } from '@/platform-adapters/api'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import SparkJsonEditor from '../../../../../packages/spark-component/src/components/editors/SparkJsonEditor.vue'
import {createDynamicRouter} from '../../../../../packages/spark-app/src/router/dynamic'
import {SystemPageIdentityPool} from '../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import FeatureRecordDialog from '@/views/features/shared/record/feature-record-dialog.vue'
import PdfList from '@/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue'
import {LowcodePdfInspect} from '@/platform-adapters/resources/semi-structured/pdf-inspect/resource'
import {provideTestPageService} from '../../../../support/helpers/page-service-host'
import PdfEditor from '@/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-editor-page.vue'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {PDF, topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
const state = vi.hoisted(() => ({http: undefined as unknown as ApiBackend, runtime: undefined as unknown as DataSpaceRuntimeApi,
  catalogRuntime: undefined as unknown as DataSpaceRuntimeApi}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return state.http},
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected upload')},
  readLowcodeCatalogRuntimeRequestScope: () => ({token:'scope',headers:{}}),
  lowcodeCatalogRuntimeDataSpace: {get runtime() {return state.catalogRuntime}, design: {
    readSpaceDefinition: async ({dataSpaceId}: {dataSpaceId: string}) => ({dataSpaceId,name:'PDF'}),
    readModelBatch: async ({dataSpaceId}: {dataSpaceId: string}) => topicModels(dataSpaceId), readRelations: async () => [],
  }},
  lowcodeApi: {session: {get: () => ({enterprise: {id: 'COMPANY', shortName: 'company'}, identity: {userId: 'USER'}})},
   application: {get: () => null}, readAuthenticatedRequestScope: () => ({token:'scope',headers:{}}),
   readRequestScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76'}}), dataSpace: {
    get runtime() {return state.runtime}, design: {
      readSpaceDefinition: async ({dataSpaceId}: {dataSpaceId: string}) => ({dataSpaceId, name: 'PDF'}),
      readModelBatch: async ({dataSpaceId}: {dataSpaceId: string}) => topicModels(dataSpaceId), readRelations: async () => [],
    },
  }},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readText: async (id: string) => topicTexts[id] ?? null}}),
}))
const ruleText=(value:string)=>JSON.stringify({version:'1.0',rules:[{id:'title',type:'TEXT_COMPARE',source:{locator:{type:'KEYWORD',keywords:['名称'],relativePosition:'RIGHT'}},target:{type:'CONSTANT',value},compare:{operator:'EQUAL'}}]})
const wrappers: VueWrapper[] = []
const originalStubs={...config.global.stubs}
afterEach(()=>{config.global.stubs=originalStubs})
beforeEach(() => {
  registerAllRenderers()
  const stubs={...originalStubs}
  delete stubs['SparkComponentRenderer']
  delete stubs['spark-component-renderer']
  config.global.stubs=stubs
  state.http = new ApiBackend(); state.http.primaryKeys['Base_FileInspectConfig'] = 'id'
  state.http.records = {Base_FileInspectConfig: [
    {id: 'P1', name: '发票规则', enabled: 1, rule_config: '{"pattern":"old","keep":false}'},
    {id: 'P2', name: '其他规则', rule_config: '{"other":true}'},
  ]}
  state.runtime = new DataSpaceRuntimeApi({http: state.http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76'}})})
  state.catalogRuntime = new DataSpaceRuntimeApi({http:state.http,readScope:()=>({token:'scope',headers:{}})})
})
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()))
function useRealTable(){
  const stubs={...config.global.stubs}
  delete stubs['el-table']
  delete stubs['el-table-column']
  config.global.stubs=stubs
}
function pdfEditorRoute() {
  const pool = new SystemPageIdentityPool()
  const getInstance = (route: ReturnType<typeof useRoute>) => pool.get(route, {
    scope: 'application', nodeId: PDF, pageId: PDF, path: route.path, title: 'PDF 规则设计',
    component: PdfEditor, explicitQuery: {},
  })
  const component = defineComponent({setup() {
    const route = useRoute()
    const instance = computed(() => getInstance(route))
    return () => h(instance.value.view)
  }})
  return {component, pool}
}
async function open(ruleId = 'P1',catalog:boolean|string=false,recoveryRequestId?:string|string[],file?:File|File[]) {
  const path=typeof catalog==='string'?catalog:'/catalog'
  const editor = pdfEditorRoute()
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/editor', component: editor.component, meta: {blueprintScenarioId: PDF}}, {path: '/other', component: {template: '<div>other</div>'}}]})
  if(catalog){
    const dynamic=createDynamicRouter({router,pageComponent:PdfList,loadNavigation:async()=>({id:'root',title:'Root',childPlacement:'header',items:[{id:PDF,title:'PDF',path,itemKind:'system-page',blueprintScenarioId:PDF}]}),componentMap:{[path]:PdfList}})
    await dynamic.registerRoutes()
    const record=router.getRoutes().find(item=>item.path===path)
    if(record)record.meta['blueprintScenarioId']=PDF
  }
  await router.push({path:catalog?path:'/editor',query:catalog?{__sparkNavigationId:PDF,pdfInspectionRequestId:recoveryRequestId}:{ruleId}}); await router.isReady()
  const copied: string[] = []
  const downloads:File[]=[]
  const reviewFiles:File[]=[]
  const selection=()=>reviewFiles.length?reviewFiles:Array.isArray(file)?file:file?[file]:[]
  const wrapper = mount(defineComponent({setup: () => {
    const service = provideTestPageService(router)
    service.showPrompt = async ()=>'1'
    service.downloadFile = async target => {downloads.push(new File([new Uint8Array(target.bytes)],target.fileName))}
    service.browseFiles = async () => selection().map(item=>({name:item.name,size:item.size,type:item.type,lastModified:item.lastModified,file:item}))
    service.copyText = async text => {copied.push(text)}
    return () => h(RouterView)
  }}), {global: {plugins: [router, ElementPlus, Spark.createPlugin()]}}); wrappers.push(wrapper)
  await flushPromises()
  const click = async (label: string) => {await wrapper.findAll('button').find(button => button.text() === label)!.trigger('click'); await flushPromises()}
  return {wrapper, click, router, copied, editor,downloads,reviewFiles}
}
describe('formal PDF rule editor', () => {
  it('disposes the rule editor when its route changes to a different application with the same rule ID',async()=>{
    const editor = pdfEditorRoute()
    const router=createRouter({history:createMemoryHistory(),routes:[
      {path:'/apps/:app/pdf/editor',component:editor.component,meta:{blueprintScenarioId:PDF}},
    ]})
    const query={ruleId:'P1'}
    await router.push({path:'/apps/D99A1DCE9894698799101EFD70F8FC76/pdf/editor',query})
    const wrapper=mount(defineComponent({setup:()=>()=>h(RouterView)}),
      {global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    const original=wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(PDF)!
    const reads=state.http.reads.length
    await router.push({path:'/apps/another-app/pdf/editor',query})
    await vi.waitFor(()=>expect(wrapper.text()).toContain('PDF目录导航与当前执行应用不一致'))
    expect(wrapper.findComponent(SparkJsonEditor).exists()).toBe(false)
    expect(original.destroyed).toBe(true)
    expect(state.http.reads).toHaveLength(reads)
    expect(state.http.saves).toEqual([])
  })
  it('releases the PDF catalog when the same route changes to an application outside the current request scope', async()=>{
    const routePath='/apps/:app/pdf'
    const router=createRouter({history:createMemoryHistory(),routes:[]})
    const dynamic=createDynamicRouter({router,pageComponent:PdfList,
      loadNavigation:async()=>({id:'root',title:'Root',childPlacement:'header',items:[{id:PDF,title:'PDF',path:routePath,itemKind:'system-page',blueprintScenarioId:PDF}]}),
      componentMap:{[routePath]:PdfList}})
    await dynamic.registerRoutes()
    const record=router.getRoutes().find(item=>item.path===routePath)!
    record.meta['blueprintScenarioId']=PDF
    const query={__sparkNavigationId:PDF}
    await router.push({path:'/apps/D99A1DCE9894698799101EFD70F8FC76/pdf',query})
    const wrapper=mount(defineComponent({setup(){provideTestPageService(router);return()=>h(RouterView)}}),
      {global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await vi.waitFor(()=>expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true))
    const original=wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(PDF)!
    await vi.waitFor(()=>expect(original.getView('Base_FileInspectConfig')?.rows[0]?.['name']).toBe('发票规则'))
    const reads=state.http.reads.length
    await router.push({path:'/apps/another-app/pdf',query})
    await vi.waitFor(()=>expect(wrapper.text()).toContain('PDF目录导航与当前执行应用不一致'))
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    expect(original.destroyed).toBe(true)
    expect(state.http.reads).toHaveLength(reads)
    expect(state.http.saves).toEqual([])
  })

  it('reads the registered platform PDF directory without choosing an execution application', async () => {
    const path='/apps/homepage/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page'
    const text=topicTexts[PDF]!,resourceId=`repository:scenario-view:${PDF}`
    const fetchScenario=vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{
      expect(url).toBe(`/__spark/repository-scenarios?resourceId=${encodeURIComponent(resourceId)}`)
      return Response.json({resourceId,scenarioId:PDF,text,sourceRevision:createHash('sha256').update(text).digest('hex')})
    })
    try {
      const {wrapper}=await open('P1',path)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('请进入已授权应用'))
      expect(state.http.reads.map(read=>read.table)).toContain('Base_FileInspectConfig')
      expect(wrapper.findAll('button').map(button=>button.text())).not.toContain('新增规则')
      expect(wrapper.findAll('button').map(button=>button.text())).not.toContain('核验准备')
      expect(state.http.saves).toHaveLength(0)
    } finally {fetchScenario.mockRestore()}
  })
  it.each(['accepted','retry','cold','rejected','between-files','middle-unknown','middle-no-ack','middle-failed','changed-before-upload','changed-before-init','disabled-before-init'] as const)('selects without writes and dispatches only once (%s)', async mode => {
    const multiple=mode==='between-files'||mode==='middle-unknown'||mode==='middle-no-ack'||mode==='middle-failed'
    if(mode==='middle-unknown'||mode==='middle-failed')useRealTable()
    const lostReply = mode === 'retry' || mode === 'cold'
    const backend = new class extends ApiBackend {
      reportIds:string[]=[]
      initCalls: RequestConfig[] = []
      recoverCalls: RequestConfig[] = []
      protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
        let result:unknown
        if (request.url === '/api/File/inspect/limits') {
          result = {protocolVersion:'2.0',maxFiles:4,maxFileBytes:1024,maxTotalFileBytes:4096,maxTotalSourceBytes:8192,
            maxZipBytes:4096,maxZipEntries:16,maxPages:32,maxTextCharsPerPage:512,maxRenderedPixels:4096}
        } else if (multiple && request.url === '/api/File/inspect/history') {
          result={page:1,pageSize:20,total:1,items:[{inspectJobId:'JOB',requestId:Reflect.get(Object(this.initCalls[0]?.data),'requestId'),configId:'P1',status:'COMPLETED',fileCount:3,
            sourceFiles:Reflect.get(Object(this.initCalls[0]?.data),'files').map((item: Record<string,string>)=>({fileId:item['fileId'],format:'PDF'}))}]}
        } else if (multiple && request.url === '/api/File/inspect/result') {
          result={protocolVersion:'2.0',inspectJobId:'JOB',requestId:Reflect.get(Object(this.initCalls[0]?.data),'requestId'),
            status:this.reportIds.length===3?'COMPLETED':'RUNNING',progress:{total:3,finished:this.reportIds.length},files:this.reportIds.map(fileId=>({fileId}))}
        } else if (request.url === '/api/File/inspect/init') {
          this.initCalls.push(request)
          if (lostReply) throw Error('reply lost')
          result = {protocolVersion:'2.0',inspectJobId:'JOB',status:mode==='rejected'?'REJECTED':'ACCEPTED',fileCount:multiple?3:1}
        } else if (request.url === '/api/File/inspect/recover') {
          this.recoverCalls.push(request)
          result = {protocolVersion:'2.0',inspectJobId:'JOB',requestId:Reflect.get(Object(request.data),'requestId'),
            status:'ACCEPTED',progress:{total:1,finished:0},files:[]}
        } else return super.executeRequest(request)
        return {data:{Code:200,Result:result},status:200,statusText:'OK',headers:{}}
      }
    }()
    backend.primaryKeys = state.http.primaryKeys
    backend.records = {Base_FileInspectConfig: [{id:'P1',name:'核验规则',enabled:1,rule_config:ruleText('value')}]}
    state.http = backend
    state.runtime = new DataSpaceRuntimeApi({http:backend,readScope:()=>({token:'scope',headers:{'X-AppId':'D99A1DCE9894698799101EFD70F8FC76'}})})
    const upload = vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockResolvedValue({
      templatePath:'/tenant/filedata/original.pdf',locator:{appType:'filedata',customPath:'',fileName:'original.pdf'},
    })
    const verify = vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
    const load = vi.spyOn(LowcodePdfInspect,'loadCatalog')
    try {
      const files=['one.pdf','two.pdf','three.pdf'].map(name=>new File([name],name))
      if(multiple)upload.mockImplementation(async({file})=>{
        if(mode==='middle-no-ack'&&upload.mock.calls.length===2)throw Object.assign(Error('上传回执丢失'),{fileResourceMutationMayHaveApplied:true})
        if(mode==='middle-failed'&&upload.mock.calls.length===2)throw Error('上传前检查失败')
        return {templatePath:`/tenant/filedata/${file.name}`,locator:{appType:'filedata',customPath:'',fileName:file.name}}
      })
      const f = await open('P1',true,undefined,multiple?files:new File(['%PDF-fixture'],'original.pdf'))
      const catalog = (await load.mock.results[0]!.value).getView('Base_FileInspectConfig')!
      catalog.setSelectedRows([catalog.rows[0]!]); await flushPromises()
      await f.click('核验准备')
      await f.click('选择 PDF 或 ZIP')
      expect(upload).not.toHaveBeenCalled()
      expect(backend.initCalls).toHaveLength(0)
      await f.click('取消所选文件')
      await f.click('选择 PDF 或 ZIP')
      const readsBeforeRefresh = backend.reads.length
      expect(f.wrapper.findAll('button').find(button => button.text() === '刷新')?.element.disabled).toBe(true)
      await f.click('刷新')
      expect(backend.reads).toHaveLength(readsBeforeRefresh)
      await f.router.push('/other')
      expect(f.router.currentRoute.value.path).toBe('/catalog')
      const rule=backend.records['Base_FileInspectConfig']![0]!
      if(mode==='between-files')verify.mockImplementationOnce(async()=>{rule['enabled']=0})
      if(mode==='middle-unknown')verify.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('原件暂不可读'))
      if(mode==='changed-before-upload')rule['rule_config']=ruleText('changed')
      if(mode==='changed-before-init'||mode==='disabled-before-init'){
        verify.mockResolvedValueOnce(undefined).mockImplementationOnce(async()=>{
          if(mode==='changed-before-init')rule['rule_config']=ruleText('changed')
          else rule['enabled']=0
        })
      }
      await f.click('开始核验')
      if(multiple){
        const sent=()=>upload.mock.calls.map(([input])=>input.file.name)
        if(mode==='between-files'){
          await vi.waitFor(()=>expect(f.wrapper.text()).toContain('原规则已变化'))
          expect(sent()).toEqual(['one.pdf'])
          expect((await load.mock.results[0]!.value).getView('PdfInspectionUpload')?.rows).toMatchObject([{originalName:'one.pdf',filePath:'/tenant/filedata/one.pdf'}])
          expect(backend.initCalls).toEqual([])
          expect(f.wrapper.findAll('button').find(button=>button.text()==='核验准备')?.element.disabled).toBe(false)
          return
        }
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain(mode!=='middle-failed'?'第 2 项上传结果未知':'第 2 项上传失败'))
        expect(f.wrapper.text()).toContain('已确认 1 项，后续未处理 1 项')
        expect(sent()).toEqual(['one.pdf','two.pdf'])
        expect(backend.initCalls).toEqual([])
        await f.click('继续核验原操作')
        if(mode==='middle-no-ack'){
          await f.click('继续核验原操作')
          expect(f.wrapper.text()).toContain('第 2 项上传结果未知')
          expect(sent()).toEqual(['one.pdf','two.pdf'])
          expect(verify).toHaveBeenCalledTimes(1)
          expect(backend.initCalls).toEqual([])
          expect(f.wrapper.text()).not.toContain('取消所选文件')
          return
        }
        if(mode==='middle-unknown'){
          expect(sent()).toEqual(['one.pdf','two.pdf'])
          expect(verify.mock.calls[2]?.[0].receipt).toBe(verify.mock.calls[1]?.[0].receipt)
          expect(backend.initCalls).toEqual([])
          expect(f.wrapper.text()).toContain('第 2 项上传回执已确认')
          await f.click('继续上传文件')
        }
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('任务已接纳'))
        expect(sent()).toEqual(mode==='middle-unknown'?['one.pdf','two.pdf','three.pdf']:['one.pdf','two.pdf','two.pdf','three.pdf'])
        expect(backend.initCalls).toHaveLength(1)
        expect(backend.initCalls[0]?.data).toMatchObject({files:files.map(file=>({filePath:`/tenant/filedata/${file.name}`}))})
        const dataSet=await load.mock.results[0]!.value
        const original=dataSet.getView('PdfInspectionUpload')!.rows.map((row:Readonly<Record<string,unknown>>)=>String(row['uploadId']))
        await f.click('核验历史')
        expect(dataSet.getView('PdfInspectionHistory')?.rows,f.wrapper.text()).toHaveLength(1)
        const table=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@PdfInspectionHistory@'))!
        await vi.waitFor(()=>expect(table.find('.el-table__body .el-table__row').exists(),f.wrapper.text()).toBe(true))
        const target=table.get('.el-table__body .el-table__row')
        backend.reportIds=[...original.slice(1),'FOREIGN']
        await target.trigger('click')
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('不属于原上传清单'))
        expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
        backend.reportIds=[original[2]!,original[0]!]
        await target.trigger('click')
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain(`尚无明细：第 2 件（${original[1]}）`))
        backend.reportIds=original.reverse()
        await target.trigger('click')
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('已核对 3 项文件编号'))
        expect(f.wrapper.text()).not.toContain('尚无明细')
        expect(f.wrapper.text()).toContain('文件与规则核验明细')
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('下载复核清单'))
        await f.click('取回原件')
        await vi.waitFor(()=>expect(f.downloads[0]?.name,f.wrapper.text()).toBe('three.pdf'))
        await f.click('下载复核清单')
        await vi.waitFor(()=>expect(f.downloads[1]?.name).toMatch(/\.json$/))
        const reopened=await open('P1',true)
        await reopened.click('核验历史')
        const another=reopened.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@PdfInspectionHistory@'))!
        await vi.waitFor(()=>expect(another.find('.el-table__body .el-table__row').exists()).toBe(true))
        await another.get('.el-table__body .el-table__row').trigger('click')
        await vi.waitFor(()=>expect(reopened.wrapper.text()).toContain('比对清单与原件'))
        expect(reopened.wrapper.text()).not.toContain('取回原件')
        reopened.reviewFiles.push(new File(['changed'],'three.pdf'),f.downloads[1]!)
        await reopened.click('比对清单与原件')
        await vi.waitFor(()=>expect(reopened.wrapper.text()).toContain('清单与本次报告或原件不一致'))
        reopened.reviewFiles[0]=f.downloads[0]!
        await reopened.click('比对清单与原件')
        await vi.waitFor(()=>expect(reopened.wrapper.text()).toContain('three.pdf 和当前报告均与本地清单一致'))
        expect(backend.initCalls).toHaveLength(1)
        return
      }
      if(mode==='changed-before-upload'||mode==='changed-before-init'||mode==='disabled-before-init'){
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('原规则已变化'))
        expect(upload).toHaveBeenCalledTimes(mode==='changed-before-upload'?0:1)
        expect(backend.initCalls).toEqual([])
        expect(backend.recoverCalls).toEqual([])
        expect(f.wrapper.text()).not.toContain('复制原请求恢复链接')
        expect(f.wrapper.findAll('button').find(button=>button.text()==='核验准备')?.element.disabled).toBe(false)
        expect(f.wrapper.text()).not.toContain('任务已接纳')
        rule['enabled']=1
        await f.click('核验准备')
        await f.click('选择 PDF 或 ZIP')
        await f.click('开始核验')
        await vi.waitFor(()=>expect(f.wrapper.text()).toContain('任务已接纳'))
        expect(backend.initCalls).toHaveLength(1)
        expect(backend.recoverCalls).toHaveLength(0)
        return
      }
      if (lostReply) {
        await vi.waitFor(() => expect(f.wrapper.text()).toContain('继续核验原操作'))
        expect(backend.initCalls).toHaveLength(1)
        rule['enabled']=0
        await f.click('复制原请求恢复链接')
        expect(f.copied.map(link=>new URL(link).pathname+new URL(link).search)).toEqual([`/catalog?__sparkNavigationId=${PDF}&pdfInspectionRequestId=${Reflect.get(Object(backend.initCalls[0]?.data),'requestId')}`])
        if (mode === 'cold') {
          f.wrapper.unmount()
          wrappers.splice(wrappers.indexOf(f.wrapper), 1)
          const reopened = await open('P1', true)
          const requestId = Reflect.get(Object(backend.initCalls[0]?.data), 'requestId')
          expect(backend.recoverCalls).toHaveLength(0)
          await reopened.click(`核验原请求 ${  String(requestId)}`)
          await vi.waitFor(() => expect(reopened.wrapper.text()).toContain('文件与规则核验明细'))
          expect(backend.recoverCalls[0]?.data).toMatchObject({requestId})
          const third = await open('P1', true)
          await vi.waitFor(() => expect(third.wrapper.text()).toContain('新增规则'))
          expect(third.wrapper.text()).not.toContain(`核验原请求 ${String(requestId)}`)
        } else await f.click('继续核验原操作')
      }
      if (mode === 'rejected') {
        await vi.waitFor(() => expect(f.wrapper.text()).toContain('REJECTED'))
        expect(f.wrapper.text()).not.toContain('任务已接纳')
      } else if (mode !== 'cold') await vi.waitFor(() => expect(f.wrapper.text()).toContain('任务已接纳'))
      expect(upload).toHaveBeenCalledTimes(1)
      expect(verify).toHaveBeenCalledTimes(2)
      for (const [proof] of verify.mock.calls) {
        expect(proof.file).toBe(upload.mock.calls[0]?.[0].file)
        expect(proof.receipt).toBe(verify.mock.calls[0]?.[0].receipt)
      }
      expect(backend.initCalls).toHaveLength(1)
      expect(backend.recoverCalls).toHaveLength(lostReply ? 1 : 0)
      expect(backend.initCalls[0]?.data).toMatchObject({configId:'P1',files:[{filePath:'/tenant/filedata/original.pdf'}]})
    } finally {load.mockRestore(); upload.mockRestore(); verify.mockRestore()}
  })
  it.each([1, 0])('prepares only an authorized enabled formal rule before reading limits (%s)', async enabled => {
    const backend = new class extends ApiBackend {
      limitsCalls = 0
      protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
        if (request.url !== '/api/File/inspect/limits') return super.executeRequest(request)
        this.limitsCalls++
        return {data: {Code: 200, Result: {protocolVersion: '2.0', maxFiles: 4, maxFileBytes: 1024,
          maxTotalFileBytes: 4096, maxTotalSourceBytes: 8192, maxZipBytes: 2, maxZipEntries: 16,
          maxPages: 32, maxTextCharsPerPage: 512, maxRenderedPixels: 4096}}, status: 200, statusText: 'OK', headers: {}}
      }
    }()
    backend.primaryKeys = state.http.primaryKeys
    backend.records = {Base_FileInspectConfig: [{id: 'P1', name: '核验规则', enabled, rule_config: ruleText('value')}]}
    state.http = backend
    state.runtime = new DataSpaceRuntimeApi({http: backend, readScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76'}})})
    const load = vi.spyOn(LowcodePdfInspect, 'loadCatalog')
    const f = await open('P1', true, undefined, new File(['123'], 'input.ZIP'))
    const dataSet = await load.mock.results[0]!.value
    load.mockRestore()
    const catalog = dataSet.getView('Base_FileInspectConfig')!
    catalog.setSelectedRows([catalog.rows[0]!])
    await flushPromises()
    await f.click('核验准备')
    expect(backend.limitsCalls).toBe(enabled)
    if (enabled) {
      expect(f.wrapper.text()).toContain('ZIP 字节上限')
      await f.click('选择 PDF 或 ZIP')
      expect(f.wrapper.text()).toContain('所选文件不符合当前服务限制')
      expect(dataSet.getView('PdfInspectionUpload')?.rows).toEqual([])
    }
    expect(f.wrapper.text()).toContain(enabled ? '最多文件数' : '规则未启用')
    expect(backend.saves).toHaveLength(0)
  })
  it('retries only the original request when cold recovery initially returns no task', async () => {
    const backend = new class extends ApiBackend {
      calls: string[] = []
      protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
        if (!request.url.startsWith('/api/File/inspect/')) return super.executeRequest(request)
        this.calls.push(request.url)
        expect(request.url).toBe('/api/File/inspect/recover')
        expect(request.data).toEqual({requestId: 'REQ'})
        const data = this.calls.length === 1 ? {Code: 404, Message: 'missing'} : {Code: 200, Result: {
          protocolVersion: '2.0', inspectJobId: 'JOB', requestId: 'REQ', status: 'COMPLETED', progress: this.calls.length === 2 ? {total: 0, finished: 0} : {total: 1, finished: 1},
          files: this.calls.length === 2 ? [] : [{fileId: 'F'}],
        }}
        return {data, status: 200, statusText: 'OK', headers: {}}
      }
    }()
    backend.primaryKeys = state.http.primaryKeys
    backend.records = state.http.records
    state.http = backend
    state.runtime = new DataSpaceRuntimeApi({http: backend, readScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76'}})})
    const f = await open('P1', true, 'REQ')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('原请求结果尚未核定'))
    expect(backend.calls).toEqual(['/api/File/inspect/recover'])
    expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    await f.click('重新核验原请求')
    expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    expect(f.wrapper.text()).toContain('原请求结果尚未核定')
    await f.click('重新核验原请求')
    expect(f.wrapper.text()).toContain('文件与规则核验明细')
    expect(backend.calls).toEqual(Array(3).fill('/api/File/inspect/recover'))
    expect(backend.saves).toHaveLength(0)
  })
  it('rejects ambiguous original request links without querying the recovery resource', async () => {
    const f = await open('P1', true, ['REQ', 'OTHER'])
    expect(f.wrapper.text()).toContain('恢复链接缺少唯一有效的原请求编号')
    expect(state.http.saves).toHaveLength(0)
  })
  it.each(['REQ', 'OTHER', 'wrong-rule', 'replace-result', 'replace-history', 'after-selection', 'stale-click', 'copy-click', 'table-click', 'snapshot', 'wrong-source'])('checks history request identity before rendering the original task (%s)', async mode => {
    if(mode==='table-click')useRealTable()
    const requestId = mode === 'OTHER' ? 'OTHER' : 'REQ'
    const snapshot = mode === 'snapshot' || mode === 'wrong-source'
    const historyFields = snapshot ? {fileCount:1,sourceFiles:[{fileId:'ARCHIVE',format:'ZIP'}]} : {}
    const files = snapshot
      ? [{fileId:'FILE',sourceFileId:mode === 'snapshot' ? 'ARCHIVE' : 'OTHER',entryName:'doc.pdf',
          rules:[{ruleId:'RULE',status:'FAIL',evidence:{page:5,region:{x:1,y:2,width:31,height:42}}}]}]
      : [{fileId: 'FILE', rules: [{ruleId: 'RULE', matched: false}]}]
    const backend = new class extends ApiBackend {
      historyCalls = 0
      resultCalls = 0
      protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
        let result: unknown
        if (request.url.endsWith('/api/File/inspect/history')) {
          this.historyCalls++
          result = {page: 1, pageSize: 20, total: 1, items: [{inspectJobId: 'JOB', requestId: 'REQ', configId: 'P1', status: 'COMPLETED', ...historyFields}]}
        } else if (request.url.endsWith('/api/File/inspect/result')) {
          this.resultCalls++
          expect(request.data).toEqual({inspectJobId: 'JOB'})
          result = {protocolVersion: '2.0', inspectJobId: 'JOB', requestId, configId: mode === 'wrong-rule' ? 'P2' : 'P1', status: 'COMPLETED', progress: {total: 1, finished: 1}, files}
        } else {
          return super.executeRequest(request)
        }
        return {data: {Code: 200, Result: result}, status: 200, statusText: 'OK', headers: {}}
      }
    }()
    backend.primaryKeys = state.http.primaryKeys
    backend.records = state.http.records
    state.http = backend
    state.runtime = new DataSpaceRuntimeApi({http: backend, readScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76'}})})
    const load = vi.spyOn(LowcodePdfInspect, 'loadCatalog')
    const f = await open('P1', true)
    const dataSet = await load.mock.results[0]!.value
    load.mockRestore()
    expect(backend.historyCalls).toBe(0)
    await f.click('核验历史')
    expect(backend.historyCalls, f.wrapper.text()).toBe(1)
    const row = dataSet.getView('PdfInspectionHistory')?.rows[0]
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.includes('@PdfInspectionHistory@'))
    expect(row?.['inspectJobId']).toBe('JOB')
    expect(table?.props('onRowClick')).toBeTypeOf('function')
    const result = dataSet.getView('PdfInspectionResult')!
    if (mode === 'after-selection') {
      const select = result.setCurrentRowById.bind(result)
      vi.spyOn(result, 'setCurrentRowById').mockImplementationOnce(id => {
        const selected = select(id)
        void result.refresh()
        return selected
      })
    }
    if (mode === 'stale-click') await dataSet.getView('PdfInspectionHistory')!.refresh()
    if (mode === 'table-click') {
      await vi.waitFor(() => expect(table!.find('.el-table__body .el-table__row').exists()).toBe(true))
      const target = table!.get('.el-table__body .el-table__row')
      await target.trigger('click')
    } else {
      await table!.props('onRowClick')!(mode === 'copy-click' ? {...row} : row!, undefined, undefined, {cancel: false})
    }
    await flushPromises()
    if (mode === 'stale-click' || mode === 'copy-click') {
      expect(backend.resultCalls).toBe(0)
      expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
      return
    }
    expect(backend.resultCalls).toBe(mode === 'after-selection' ? 2 : 1)
    if (mode === 'after-selection') {
      expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    } else if (mode === 'replace-history' || mode === 'replace-result') {
      expect(f.wrapper.text()).toContain('文件与规则核验明细')
      await (mode === 'replace-history' ? dataSet.getView('PdfInspectionHistory')! : result).refresh()
      await flushPromises()
      expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    } else if (mode === 'snapshot') {
      expect(f.wrapper.text()).toContain('第 1 件 ZIP 已对应 1 项')
      expect(f.wrapper.text()).toContain('第 5 页，原件 #1')
    expect(f.wrapper.text()).toContain('原区域（x, y, 宽, 高）1, 2, 31, 42')
    } else if (mode === 'wrong-source') {
      expect(f.wrapper.text()).toContain('展开来源不属于原上传清单')
      expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    } else if (mode === 'REQ' || mode === 'table-click') {
      const field = f.wrapper.getComponent(FieldJson)
      expect(f.wrapper.text()).toContain('本次未保留原上传清单')
      expect(field.props('field')).toBe('files')
      const editor = field.getComponent(SparkJsonEditor)
      expect(editor.props('readOnly')).toBe(true)
      expect(JSON.parse(String(editor.props('modelValue')))).toEqual(files)
      expect(f.wrapper.text()).toContain('文件与规则核验明细')
    } else {
      expect(f.wrapper.text()).toContain('服务返回的原任务与历史记录不一致')
      expect(f.wrapper.text()).not.toContain('文件与规则核验明细')
    }
    expect(backend.saves).toHaveLength(0)
  })
  it('saves a new enabled rule under its native ID and reopens it',async()=>{
    const load=vi.spyOn(LowcodePdfInspect,'loadCatalog')
    const f=await open('P1',true)
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('新增规则'))
    await f.click('新增规则')
    await vi.waitFor(()=>expect(f.wrapper.findComponent(FeatureRecordDialog).exists()).toBe(true))
    const ds=await load.mock.results[0]!.value,view=ds.getView('Base_FileInspectConfig','creation')!
    const id=[...view.dirtyTracking.pendingCreateIds][0]!
    expect(typeof id).toBe('string')
    view.updateEditingValue(id,'name','新核验规则')
    view.updateEditingValue(id,'rule_config',ruleText('new'))
    view.updateEditingValue(id,'enabled',1)
    f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='确定')!.vm.$emit('click')
    await flushPromises()
    await vi.waitFor(()=>expect(state.http.records['Base_FileInspectConfig']?.some(row=>row['id']===id&&row['enabled']===1)).toBe(true))
    expect(state.http.saves).toHaveLength(1)
    await f.router.push({path:'/editor',query:{ruleId:String(id)}})
    await flushPromises()
    await vi.waitFor(()=>expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toBe(ruleText('new')))
    load.mockRestore()
  })
  it('creates a native rule draft and cancels without a write',async()=>{
    const f=await open('P1',true)
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('新增规则'))
    await f.click('新增规则')
    await vi.waitFor(()=>expect(f.wrapper.findComponent(FeatureRecordDialog).exists()).toBe(true))
    expect(state.http.saves).toHaveLength(0)
    f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消')!.vm.$emit('click');await flushPromises()
    expect(state.http.saves).toHaveLength(0)
  })
  it('hosts the PDF design runtime through the shared native session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-editor-page.vue'), 'utf8')
    expect(source).toContain('scenarioInputs: {[scene]: {ruleId: id}}')
  })
  it('preserves a malformed existing rule when only the name is changed', async () => {
    state.http.records['Base_FileInspectConfig']![0]!['rule_config'] = '{legacy-invalid'
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toBe('{legacy-invalid')
    const name = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'name')!
    await name.get('input').setValue('重命名'); await flushPromises(); await f.click('保存规则')
    expect(state.http.saves[0]!.changed[0]).not.toHaveProperty('rule_config')
    expect(state.http.records['Base_FileInspectConfig']![0]!['rule_config']).toBe('{legacy-invalid')
  })
  it('blocks target changes with unsaved edits and loads the new identity only after cancellation', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', '{"pending":true}'); await flushPromises()
    expect(() => f.editor.pool.assertClean()).toThrow('未保存')
    await f.router.push({path: '/editor', query: {ruleId: 'P2'}})
    expect(f.router.currentRoute.value.query['ruleId']).toBe('P1')
    await f.click('取消修改')
    expect(() => f.editor.pool.assertClean()).not.toThrow()
    await f.router.push({path: '/editor', query: {ruleId: 'P2'}}); await flushPromises()
    await vi.waitFor(() => expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toContain('other'))
    expect(state.http.saves).toEqual([])
  })
  it('edits the bound rule_config and saves only the selected formal primary key', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(FieldJson).exists()).toBe(true))
    expect(f.wrapper.getComponent(FieldJson).props('field')).toBe('rule_config')
    expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toContain('old')
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', ruleText('new')); await flushPromises()
    await f.click('保存规则')
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_FileInspectConfig'])
    expect(state.http.saves[0]!.changed).toEqual([expect.objectContaining({id: 'P1', rule_config: ruleText('new')})])
    expect(state.http.records['Base_FileInspectConfig']![1]!['rule_config']).toBe('{"other":true}')
  })
  it('cancels invalid editor input without clearing the stored rule', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', '{'); await flushPromises()
    expect(f.wrapper.findAll('button').find(button => button.text() === '保存规则')!.attributes('disabled')).toBeDefined()
    await f.click('取消修改')
    expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toContain('old')
    expect(state.http.saves).toEqual([])
  })
  it('does not expose an editable form for a missing formal target', async () => {
    const f = await open('MISSING')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('当前规则不存在'))
    expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false)
    expect(state.http.saves).toEqual([])
  })
  it('keeps an unknown save pending when the original receipt cannot be recovered', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', ruleText('committed')); await flushPromises()
    state.http.failAfterWrite = true; await f.click('保存规则')
    expect(state.http.saves).toHaveLength(1)
    const ds = f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(PDF)!
    const save = vi.spyOn(ds, 'saveChanges'), verify = vi.spyOn(ds, 'verifySaveJournalAndRead')
    await f.click('核验保存结果')
    expect(save).not.toHaveBeenCalled()
    expect(verify).toHaveBeenCalledOnce()
    expect(state.http.saves).toHaveLength(1)
    expect(() => f.editor.pool.assertClean()).not.toThrow()
    expect(f.wrapper.text()).not.toContain('保存结果尚未确认')
    expect(f.wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.wrapper.getComponent(SparkJsonEditor).props('modelValue')).toContain('committed')
  })
  it('reports a rule draft withdrawn before dispatch', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', ruleText('withdrawn')); await flushPromises()
    const ds = f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(PDF)!
    const save = ds.saveChanges.bind(ds)
    vi.spyOn(ds, 'saveChanges').mockImplementationOnce(options => {
      ds.getView('Base_FileInspectConfig', 'definition')!.discardPendingChanges()
      return save(options)
    })
    await f.click('保存规则')
    expect(f.wrapper.text()).toContain('本次未提交变更')
    expect(state.http.saves).toEqual([])
  })
  it('retains rule confirmation when a post-save operation fails', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(SparkJsonEditor).exists()).toBe(true))
    f.wrapper.getComponent(SparkJsonEditor).vm.$emit('update:modelValue', ruleText('accepted')); await flushPromises()
    const ds = f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(PDF)!
    ds.setSaveCompletionHandler(async () => {throw new Error('后续读取中断')})
    await f.click('保存规则')
    expect(f.wrapper.text()).toContain('规则已确认，后续处理失败')
    expect(state.http.saves).toHaveLength(1)
    expect(state.http.records['Base_FileInspectConfig']?.[0]?.['rule_config']).toBe(ruleText('accepted'))
  })
})
