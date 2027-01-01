<!--
@module app:views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page
职责：编排 PDF 规则目录、文件选择、校验提交与历史结果读取。
边界：校验结果按原请求恢复，规则编辑与校验执行分别处理。
AI用途：根据原请求标识恢复校验结果，避免重复提交文件。
-->
<template>
  <SparkPageRenderer v-if="ready && catalogRuntime && catalogHost" :page-runtime="catalogRuntime"
    :route-snapshot="routeSnapshot" :host="catalogHost" :auto-load="false" :after-load="startCatalogQuery" />
  <RendererSection v-else title="PDF 识别规则" :bordered="false"
    :status="loading ? '正在读取规则目录…' : ''" :error="error" />
  <FeatureRecordDialog v-if="creationId !== undefined" ref="creationDialog" headless :data-view-key="creationKey" :record-id="creationId"
    title="新增PDF核验规则" :created="true" :specs="creationFields" :validate="validateCreation" @close="closeCreation" />
</template>

<script setup lang="ts">
import {capturePageRoute} from '@spark-appworks/spark-component'
import {computed, onBeforeUnmount, ref, shallowRef, toRaw, watch} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter} from 'vue-router'
import {buildDataViewKey, RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {NativePageRuntimeSession, SYSTEM_PAGE_NAVIGATION_ID_QUERY, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import * as SparkComponent from '@spark-appworks/spark-component'
import {LowcodePdfInspect} from '@/platform-adapters/resources/semi-structured/pdf-inspect/resource'
import {PDF_INSPECTION_HISTORY_TABLE} from '@/platform-adapters/resources/semi-structured/pdf-inspect/runtime-bindings'
import {readPdfExecutionRule} from '@/platform-adapters/resources/semi-structured/pdf-inspect/execution-rule'
import {PDF_INSPECTION_UPLOAD_TABLE} from '@/platform-adapters/resources/semi-structured/pdf-inspect/upload-command'
import {PDF_INSPECTION_INIT_TABLE, PDF_INSPECTION_RECOVERY_TABLE, PdfInspectionExecutionSession, PdfInspectionRecoveryProofError, pendingPdfInspectionRequests, recoverPdfInspectionTask, pdfInspectionFileEvidence, capturePdfReview} from '@/platform-adapters/resources/semi-structured/pdf-inspect/init-command'
import {APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath, parseApplicationPathScope, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import FeatureRecordDialog from '@/views/features/shared/record/feature-record-dialog.vue'
import type {FeatureFieldSpec} from '@/views/features/shared/record/feature-field-spec'
import {validatePdfRuleConfig} from '@spark-appworks/spark-batch'
import {PageTool,type PageRuntime} from '@spark-appworks/spark-project-model'
import catalogRule from './rule.json?raw'
import catalogScript from './script.js?raw'
import catalogStyle from './style.css?raw'

const {PAGE_RUNTIME, RendererSection, SparkPageRenderer,
  useSparkComponent, consumeRequiredPageService} = SparkComponent
const route = useRoute()
const router = useRouter()
const creationId=ref<string|number>(),adding=ref(false)
const creationDialog=shallowRef<InstanceType<typeof FeatureRecordDialog>>()
const creationKey=computed(()=>buildDataViewKey(LowcodePdfInspect.catalogMetaName,'creation',scenarioId.value))
const creationFields:readonly FeatureFieldSpec[]=[{field:'name',label:'规则名称',required:true},{field:'description',label:'描述'},
  {field:'rule_config',label:'规则JSON',kind:'textarea',required:true},
  {field:'enabled',label:'启用',kind:'radio',required:true,options:[{value:0,label:'停用'},{value:1,label:'启用'}]}]
const pendingCreation=()=>adding.value||creationId.value!==undefined||pendingExecution()||session.runtime?.isDirty===true
useSystemPageDirtySource({get isDirty(){return pendingCreation()}})
onBeforeRouteLeave(()=>!pendingCreation())
onBeforeRouteUpdate(()=>!pendingCreation())
function validateCreation(row:Readonly<DataRow>):string|undefined{try{validatePdfRuleConfig(row['rule_config']);return undefined}catch(cause){return cause instanceof Error?cause.message:String(cause)}}
async function createRule():Promise<void>{
  if(adding.value||creationId.value!==undefined||preparing.value||pendingExecution())return
  adding.value=true
  try{
    const current=session.runtime,creation=current?.resolveView(creationKey.value)
    if(!creation)throw Error('PDF创建视图尚未装配')
    await creation.refresh()
    if(session.runtime!==current)throw Error('PDF创建实例已变化')
    if(creation.loadingError)throw creation.loadingError
    await creation.addRow({})
    const ids=[...creation.dirtyTracking.pendingCreateIds]
    const id=ids.length===1?ids[0]:undefined
    if(id===undefined)throw Error('新规则缺少唯一原生身份')
    creation.setCurrentRowById(id)
    creationId.value=id
  }catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}finally{adding.value=false}
}
async function closeCreation():Promise<void>{creationId.value=undefined;await refreshCatalog()}
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'pdf-inspect-list-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'pdf-inspect-list-page')
const session = new NativePageRuntimeSession({
  provide: () => undefined,
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const view = shallowRef<DataView>(), loading = ref(false), ready = ref(false), error = ref(''), revision = ref(0)
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const selected = computed(() => {
  revision.value
  const row = view.value?.selectedRows[0]
  const id = row && view.value?.selectedRows.length === 1 ? view.value.getPkKey(row) : undefined
  return typeof id === 'string' || typeof id === 'number' ? String(id) : ''
})
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'] : '')
const projectId = computed(() => resolveExecutionProjectId(route.path))
const catalogScope = computed(() => projectId.value === APPLICATION_CATALOG_PROJECT_ID)
const historyKey = computed(() => buildDataViewKey(PDF_INSPECTION_HISTORY_TABLE, 'default', scenarioId.value))
const limitsKey = computed(() => buildDataViewKey('PdfInspectionLimits', 'default', scenarioId.value))
const uploadKey = computed(() => buildDataViewKey(PDF_INSPECTION_UPLOAD_TABLE, 'default', scenarioId.value))
const resultKey = computed(() => buildDataViewKey('PdfInspectionResult', 'default', scenarioId.value))
const recoveryKey = computed(() => buildDataViewKey(PDF_INSPECTION_RECOVERY_TABLE, 'default', scenarioId.value))
const pendingRequests = ref<string[]>([])
const recoveryRequest = computed(() => route.query['pdfInspectionRequestId'])
const historyAvailable = ref(false), historyOpen = ref(false), historyLoading = ref(false), historyError = ref('')
const resultOpen = ref(false), resultLoading = ref(false), resultReady = ref(false), resultError = ref('')
const recovering = ref(false)
const fileEvidence=ref('')
const review = shallowRef<Awaited<ReturnType<typeof capturePdfReview>>>()
const reviewing = ref(false), reviewMessage = ref('')
let resultGeneration = 0
const executionAvailable = ref(false), preparationOpen = ref(false), preparing = ref(false)
const preparationReady = ref(false), preparationError = ref('')
const execution = shallowRef<PdfInspectionExecutionSession>(), executionBusy = ref(false), executionMessage = ref(''),executionRevision=ref(0)
function pendingExecution(): boolean {
  void executionRevision.value
  return executionBusy.value || execution.value?.pending === true
}
async function selectInspectionFiles(): Promise<void> {
  const run = execution.value
  if (!run || executionBusy.value || run.uploadIds.length) return
  executionBusy.value = true; preparationError.value = ''
  try {
    const selectedFiles = await pageService.browseFiles({title: '选择待核验 PDF 或 ZIP', accept: '.pdf,.zip', multiple: true})
    run.assertReady()
    if (!selectedFiles.length) return
    const files=selectedFiles.map(item=>item.file)
    await run.stageAll(files)
  } catch (cause) {
    if (execution.value === run) {
      preparationError.value = cause instanceof Error ? cause.message : String(cause)
      try {run.cancel()}
      catch {preparationError.value = '文件未完整暂存，请取消所选文件后再试'}
    }
  } finally {if (execution.value === run) executionBusy.value = false}
}
function cancelInspectionFiles(): void {
  const run = execution.value
  if (!run || run.dispatched || executionBusy.value) return
  try {run.cancel(); preparationError.value = ''; executionMessage.value = ''}
  catch (cause) {preparationError.value = cause instanceof Error ? cause.message : String(cause)}
}
function resolveInspectionRecoveryUrl(requestId: string): string {
  return router.resolve({path: route.path, query: {
    [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: route.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY], pdfInspectionRequestId: requestId,
  }}).href
}
async function copyInspectionRecoveryLink(): Promise<void> {
  const requestId = execution.value?.requestId
  if (!requestId) return
  try {await pageService.copyText(new URL(resolveInspectionRecoveryUrl(requestId), window.location.href).href)}
  catch (cause) {preparationError.value = cause instanceof Error ? cause.message : String(cause)}
}
async function submitInspection(): Promise<void> {
  const run = execution.value
  if (!run || executionBusy.value || !run.uploadIds.length) return
  executionBusy.value = true; preparationError.value = ''
  try {
    executionMessage.value = ''
    const requestId=await run.submit()
    if (execution.value !== run) return
    if (requestId === undefined) {
      executionMessage.value = run.uploadMessage + '，请继续本次核验。'
      return
    }
    const result = run.receiptStatus === 'ACCEPTED' || run.receiptStatus === 'PENDING' ? '任务已接纳' : `任务状态 ${run.receiptStatus}`
    executionMessage.value = `${result}，原请求编号 ${requestId}`
    executionBusy.value = false
    execution.value = undefined
  } catch (cause) {
    if (execution.value === run) {
      executionMessage.value = run.uploadMessage
      preparationError.value = cause instanceof Error ? cause.message : String(cause)
    }
  } finally {if (execution.value === run) executionBusy.value = false}
}
async function prepareInspection(): Promise<void> {
  const current = session.runtime, ruleId = selected.value, limits = current?.resolveView(limitsKey.value)
  const dataSet = current?.getDataSet(scenarioId.value)
  if (!current || !dataSet || !limits || !ruleId || preparing.value || pendingExecution() || adding.value || creationId.value !== undefined) return
  const own = generation
  const assertCurrent = () => {
    if (!active || own !== generation || !session.isCurrent(current) || selected.value !== ruleId) {
      throw Error('核验准备的原规则已变化，请重新选择')
    }
  }
  preparationOpen.value = true; preparing.value = true; preparationReady.value = false; preparationError.value = ''; executionMessage.value = ''
  execution.value = undefined
  try {
    const {assertRule,verifyRule} = await readPdfExecutionRule(dataSet, ruleId, assertCurrent)
    await limits.refresh()
    assertRule()
    const row = limits.rows[0]
    if (limits.loadingError || limits.rows.length !== 1 || !row) throw Error('未读取到服务限制')
    const assertResult = limits.captureReadResult()
    const assertRow = limits.captureReadRow(row, ['id', 'maxFiles', 'maxFileBytes', 'maxTotalFileBytes', 'maxZipBytes'])
    const assertLimits = () => {assertResult(); assertRow()}
    const {maxFiles, maxFileBytes, maxTotalFileBytes, maxZipBytes} = row
    if (typeof maxFiles !== 'number' || typeof maxFileBytes !== 'number' || typeof maxTotalFileBytes !== 'number' || typeof maxZipBytes !== 'number') throw Error('服务限制不可读')
    limits.setCurrentRowById('limits')
    const upload = dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE), init = dataSet.getView(PDF_INSPECTION_INIT_TABLE)
    if (upload && init) {
      await upload.refresh(); await init.refresh()
      assertRule(); assertLimits()
      if (upload.loadingError || init.loadingError) throw Error('核验命令尚未就绪')
      execution.value=new PdfInspectionExecutionSession({
        dataSet,limits:{maxFiles,maxFileBytes,maxTotalFileBytes,maxZipBytes},configId:ruleId,
        assertReady:()=>{assertRule();assertLimits()},verifyRule,resolveRecoveryUrl:resolveInspectionRecoveryUrl,
        onChange:()=>{executionRevision.value++}})
    }
    preparationReady.value = true
  } catch (cause) {
    if (active && own === generation) preparationError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === generation) preparing.value = false
  }
}
watch(selected, () => {
  if (pendingExecution()) return
  execution.value = undefined; preparationReady.value = false; preparationOpen.value = false
})
let assertDisplayed: (() => void) | undefined
function checkDisplayed(): void {
  if (!resultReady.value || !assertDisplayed) return
  try {assertDisplayed()} catch {
    resultReady.value = false
    review.value = undefined
    resultError.value = '原核验结果已失效，请重新读取'
    assertDisplayed = undefined
  }
}
function openHistoryResult(row: DataRow): void {
  if (!resultLoading.value) void readHistoryResult(row)
}
async function readHistoryResult(row: DataRow): Promise<void> {
  const current = session.runtime, history = current?.resolveView(historyKey.value), result = current?.resolveView(resultKey.value)
  if (!history || !result) return
  const own = ++resultGeneration
  recovering.value = false
  review.value = undefined; reviewMessage.value = ''
  resultOpen.value = true; resultLoading.value = true; resultReady.value = false; resultError.value = ''
  try {
    const assertHistory = history.captureReadResult()
    const assertOriginal = history.captureReadRow(row, ['inspectJobId', 'requestId', 'configId', 'status', 'fileCount', 'sourceFiles'])
    const {inspectJobId, requestId} = row
    if (typeof inspectJobId !== 'string' || typeof requestId !== 'string') throw Error('历史记录缺少原任务或请求编号')
    result.queryContext = {inspectJobId}
    const read = await result.requestRefresh({defer:false})
    if (!active || own !== resultGeneration) return
    assertOriginal()
    if (read.refreshStatus !== 'read') throw Error('原任务结果未读取或已失效')
    const assertResult = result.captureReadResult()
    const original = result.rows[0]
    if (!original || result.rows.length !== 1 || original['requestId'] !== requestId || original['inspectJobId'] !== inspectJobId ||
      (original['configId'] !== null && original['configId'] !== row['configId'])) {
      throw Error('服务返回的原任务与历史记录不一致')
    }
    const assertRow = result.captureReadRow(original, ['inspectJobId','requestId','configId','status','total','finished','files'])
    if(!result.dataSet)throw Error('原核验结果已失效')
    fileEvidence.value=pdfInspectionFileEvidence(result.dataSet,original,row)
    result.setCurrentRowById(inspectJobId)
    assertDisplayed = () => {
      assertHistory(); assertOriginal(); assertResult(); assertRow()
      if (result.currentRow !== original) throw Error('原任务结果已失效')
    }
    assertDisplayed()
    const evidence = await capturePdfReview(result.dataSet,original,row)
    if (!active || own !== resultGeneration) return
    assertDisplayed()
    review.value = evidence
    resultReady.value = true
  } catch (cause) {
    if (active && own === resultGeneration) resultError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === resultGeneration) resultLoading.value = false
  }
}
async function recoverOriginal(): Promise<void> {
  const own = ++resultGeneration, requestId = recoveryRequest.value
  recovering.value = true; resultOpen.value = true; resultReady.value = false; resultLoading.value = false; resultError.value = ''
  const dataSet = session.runtime?.getDataSet(scenarioId.value)
  if (!dataSet) {
    resultError.value = '原请求结果尚未核定，可重新核验同一请求'
    return
  }
  resultLoading.value = true
  try {
    const recovered=await recoverPdfInspectionTask({dataSet,requestId,resolveUrl:resolveInspectionRecoveryUrl,
      assertCurrent:()=>{if(!active||own!==resultGeneration||recoveryRequest.value!==requestId)throw new Error('PDF 恢复目标已变化')}})
    if (!active || own !== resultGeneration) return
    recovered.assertCurrent()
    fileEvidence.value=recovered.fileEvidence
    assertDisplayed = recovered.assertCurrent
    resultReady.value = true
    if (recovered.journal.state === 'failed') {
      resultError.value = '已读取原任务，恢复定位尚未清理，可重新核验原请求。'
    } else {
      pendingRequests.value = pendingRequests.value.filter(id => id !== recovered.requestId)
    }
  } catch (cause) {
    if (active && own === resultGeneration) {
      resultError.value = cause instanceof PdfInspectionRecoveryProofError && cause.reason === 'invalid-request'
        ? '恢复链接缺少唯一有效的原请求编号'
        : '原请求结果尚未核定，可重新核验同一请求'
    }
  } finally {
    if (active && own === resultGeneration) resultLoading.value = false
  }
}
watch([ready, recoveryRequest], ([loaded, requestId]) => {
  if (loaded && requestId !== undefined) void recoverOriginal()
  else if (recovering.value) {
    resultGeneration++
    recovering.value = false; resultOpen.value = false; resultLoading.value = false; resultReady.value = false; resultError.value = ''
  }
})
async function reviewFile(action:'original'|'manifest'|'compare') {
  const proof = review.value, own = resultGeneration, check = assertDisplayed
  if (!proof || !check || !resultReady.value || recovering.value || reviewing.value) return
  const assertCurrent = () => {
    if (!active || own !== resultGeneration || proof !== review.value || !resultReady.value || recovering.value) throw Error('原任务已变化')
    check()
  }
  reviewing.value = true; resultError.value = ''; reviewMessage.value = ''
  try {
    assertCurrent()
    const ordinal = proof.targets.length===1 ? '1' : await pageService.showPrompt('输入问题明细中的结果序号（从 1 开始）','定位原件')
    if (ordinal===null) return
    assertCurrent()
    const index = Number(ordinal)-1, target = proof.targets[index]
    if (!target || !/^[1-9][0-9]*$/.test(ordinal)) throw Error('该结果序号没有可核实的原件')
    if (action==='compare') {
      const selected = await pageService.browseFiles({title:'同时选择复核清单和原 PDF 或 ZIP',accept:'.json,.pdf,.zip',multiple:true})
      if (!selected.length) return
      assertCurrent()
      const manifest = selected.find(item=>/\.json$/i.test(item.name))
      const original = selected.find(item=>item.name.toUpperCase().endsWith('.'+target.format))
      if (selected.length!==2 || !manifest || !original || manifest.file.size>16384) throw Error('请选择一份复核清单和对应的原 '+target.format)
      const expected = await proof.manifest(index,new Uint8Array(await original.file.arrayBuffer()))
      const supplied = await manifest.file.text()
      assertCurrent()
      if (supplied!==expected) throw Error('清单与本次报告或原件不一致，请核对原任务和结果序号')
      reviewMessage.value = `结果 #${index+1} 的原件 ${original.name} 和当前报告均与本地清单一致。清单不代表服务签章。`
    } else {
      const result = await proof.retrieve(index)
      assertCurrent()
      await pageService.downloadFile(action==='original' ? result.original : {
        fileName:`复核-${proof.reportDigest.slice(0,12)}-${index+1}.json`,bytes:new TextEncoder().encode(result.manifest),
      })
    }
  } catch (cause) {
    if (active && own===resultGeneration) resultError.value = cause instanceof Error ? cause.message : '原件核对失败'
  } finally {reviewing.value = false}
}

async function openHistory(): Promise<void> {
  const current = session.runtime, history = current?.resolveView(historyKey.value)
  if (!history || historyLoading.value) return
  const own = generation
  historyOpen.value = true; historyLoading.value = true; historyError.value = ''
  try {
    await history.refresh()
    if (history.loadingError) throw history.loadingError
  } catch (cause) {
    if (active && own === generation) historyError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === generation) historyLoading.value = false
  }
}
const editorPath = '/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-editor-page'
const catalogRuntime=shallowRef<PageRuntime>()
const catalogHost=shallowRef<ReturnType<typeof makeCatalogHost>>()
const routeSnapshot = computed(() => capturePageRoute(route))
function makeCatalogHost(runtime:PageRuntime){
  const assertCurrent=()=>{if(!active||!session.isCurrent(runtime))throw Error('PDF目录实例已失效')}
  return {runtime,assertCurrent,async invoke(command:string,input:unknown){
    assertCurrent()
    if(command==='pdf.catalog.connect')return {
      status:()=>({loading:loading.value,error:error.value}),
      creation:()=>({id:creationId.value,key:creationKey.value,session:creationDialog.value?.state()}),
      actions:()=>({catalogScope:catalogScope.value,loading:loading.value,adding:adding.value||creationId.value!==undefined,selected:!!selected.value,
        executionAvailable:executionAvailable.value,preparing:preparing.value,pending:pendingExecution(),
        historyAvailable:historyAvailable.value,historyLoading:historyLoading.value,resultLoading:resultLoading.value,requests:pendingRequests.value}),
      preparation:()=>{void executionRevision.value;return {open:preparationOpen.value,loading:preparing.value,ready:preparationReady.value,
        error:preparationError.value,message:executionMessage.value,limitsKey:limitsKey.value,uploadKey:uploadKey.value,
        running:!!execution.value && (execution.value.pending || !execution.value.dispatched),busy:executionBusy.value,hasFiles:execution.value?.pending===true && !!execution.value.uploadIds.length,
       dispatched:execution.value?.dispatched===true,hasRequest:!!execution.value?.requestId,submitLabel:execution.value?.submitLabel}},
      history:()=>({open:ready.value&&historyOpen.value,error:historyError.value,key:historyKey.value}),
      result:()=>({open:resultOpen.value,recovering:recovering.value,loading:resultLoading.value,ready:resultReady.value,
        review:!recovering.value && resultReady.value ? review.value?.reportDigest : undefined,canRetrieve:review.value?.canRetrieve,
      reviewing:reviewing.value,reviewMessage:reviewMessage.value,error:resultError.value,fileEvidence:resultReady.value?fileEvidence.value:undefined,key:recovering.value?recoveryKey.value:resultKey.value}),
    }
    if(command==='pdf.catalog.openResult'){
      const row=runtime.resolveView(historyKey.value)?.rows.find(item=>toRaw(item)===toRaw(input))
      if(row)openHistoryResult(row)
    }
    if(command==='pdf.catalog.submitCreation')await creationDialog.value?.submit()
    if(command==='pdf.catalog.cancelCreation')creationDialog.value?.cancel()
    if(command==='pdf.catalog.create'&&!catalogScope.value)await createRule()
    if(command==='pdf.catalog.design'&&!catalogScope.value)await openEditor()
    if(command==='pdf.catalog.prepare'&&executionAvailable.value)await prepareInspection()
    if(command==='pdf.catalog.refresh')await refreshCatalog()
    if(command==='pdf.catalog.history'&&historyAvailable.value)await openHistory()
    if(command==='pdf.catalog.openRequest'&&typeof input==='string'&&pendingRequests.value.includes(input)&&!resultLoading.value&&!pendingExecution()){
      await router.push(resolveInspectionRecoveryUrl(input))
    }
    if(command==='pdf.catalog.original')await reviewFile('original')
    if(command==='pdf.catalog.manifest')await reviewFile('manifest')
    if(command==='pdf.catalog.compare')await reviewFile('compare')
    if(command==='pdf.catalog.recover')await recoverOriginal()
    if(command==='pdf.catalog.selectFiles')await selectInspectionFiles()
    if(command==='pdf.catalog.submitInspection')await submitInspection()
    if(command==='pdf.catalog.cancelFiles')await cancelInspectionFiles()
    if(command==='pdf.catalog.copyRecovery')await copyInspectionRecoveryLink()
    if(command==='pdf.catalog.select'){
      const row=view.value?.rows.find(item=>view.value?.getPkKey(item)===input)
      if(row)choose(row)
    }
    return undefined
  }}
}
function choose(row: DataRow): void {if (!pendingExecution()) view.value?.setSelectedRows([row])}
/** 目录有独立的正式查询范围，脚本连接只负责页面交互。 */
function startCatalogQuery(): void {
  const runtime = catalogRuntime.value, source = view.value
  if (!active || !runtime || !session.isCurrent(runtime) || !source?.autoLoad || source.requestState !== RequestState.Idle) return
  void source.requestData().catch((cause: unknown) => {
    if (active && session.isCurrent(runtime) && view.value === source) error.value = cause instanceof Error ? cause.message : String(cause)
  })
}
async function refreshCatalog(): Promise<void> {
  if (loading.value || preparing.value || pendingExecution() || !view.value) return
  try {await view.value.refresh()}
  catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause)}
}
async function openEditor(): Promise<void> {
  if (!selected.value) return
  const scope = parseApplicationPathScope(route.path)
  const path = scope ? buildApplicationPath(scope, editorPath) : editorPath
  await router.push({path, query: {ruleId: selected.value}})
}
watch([scenarioId, projectId], async ([id, project]) => {
  const own = ++generation
  pendingRequests.value = []
  ready.value = false; loading.value = true; error.value = ''
  historyAvailable.value = false; historyOpen.value = false; historyLoading.value = false; historyError.value = ''
  executionAvailable.value = false; preparationOpen.value = false; preparing.value = false; preparationReady.value = false; preparationError.value = ''
  execution.value = undefined; executionBusy.value = false; executionMessage.value = ''
  resultGeneration++
  recovering.value = false; resultOpen.value = false; resultLoading.value = false; resultReady.value = false; resultError.value = ''
  unsubscribe?.(); catalogRuntime.value=undefined; catalogHost.value=undefined; view.value = undefined
  session.dispose()
  try {
    if (!id) throw new Error('PDF 识别入口缺少导航绑定的数据空间ID')
    const dataSet = await LowcodePdfInspect.loadCatalog(id, project)
    if (!active || own !== generation) {dataSet.destroy(); return}
    const tool = PageTool.fromBundledFiles('pdf-inspect-list-page', {rule: catalogRule, script: catalogScript, style: catalogStyle})
    const current = session.acquire({tool, scenarioIds: [id], targetId: project===undefined?id:`${project}:${id}`,
      loadScenario: async () => dataSet})
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) return
    view.value = dataSet.getView(LowcodePdfInspect.catalogMetaName, 'default')
    historyAvailable.value = current.resolveView(historyKey.value) !== undefined
    executionAvailable.value = dataSet.getView(LowcodePdfInspect.catalogMetaName, 'executionRule') !== undefined &&
      current.resolveView(limitsKey.value) !== undefined
    unsubscribe = dataSet.onAnyViewChange({selectedRowsChanged: () => revision.value++,
      requestStateChanged: checkDisplayed, rowsChanged: checkDisplayed, currentRowChanged: checkDisplayed, configChanged: checkDisplayed})
    if (active && own === generation && session.isCurrent(current)) {sparkProvide(PAGE_RUNTIME, current); catalogRuntime.value=current; catalogHost.value=makeCatalogHost(current); ready.value = true}
    if (executionAvailable.value) pendingRequests.value = pendingPdfInspectionRequests(dataSet, resolveInspectionRecoveryUrl)
  } catch (cause) {if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) loading.value = false}
}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; unsubscribe?.(); session.dispose()})
</script>
