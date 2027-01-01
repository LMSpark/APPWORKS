/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/init-command
 * 职责：在同一 DataSet 核实上传回执并暂存原任务命令。
 * 边界：由原命令适配记录恢复定位、区分首次派发与未知回查，页面只按原行保存。
 * AI用途：以正式配置和已确认文件发起核验，保留原请求身份。
 */
import { PdfInspectionApi } from '@/platform-adapters/api'
import { PdfInspectionInitResource } from './init-resource'
import {
  PdfInspectionRecoveryJournal,prepareInspectionReview,
  type PdfInspectionRecoveryOwner,
  type PdfInspectionRecoveryStorage,
} from '@spark-appworks/spark-batch'
import {type DataSet, type DataView, settleViewSave} from '@spark-appworks/spark-data'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {hasRegisteredFields} from '../../../data-space/registered-table'
import {isRecord} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceAssemblerInput} from '@/platform-adapters/data-space/assembler'
import {cancelPdfInspectionFile,capturePdfInspectionUpload,PDF_INSPECTION_UPLOAD_TABLE,stagePdfInspectionFile} from './upload-command'
import {PdfExecutionRuleChanged} from './execution-rule'
import {PDF_INSPECTION_SCENARIO_ID} from './runtime-bindings'
import type {PdfInspectionRunStatus} from '../../../api/platform/resources/semi-structured/pdf-inspect/task-api'

class DuplicateUploadPath extends Error {}
export const PDF_INSPECTION_INIT_TABLE = 'PdfInspectionInit'
/** 一次核验的原数据集、规则身份、文件限制、派发前检查与恢复地址解析。 */
export type PdfInspectionExecutionInput=Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet
  /** 定位本次检查所采用的配置。 */
  configId:string
  /** 发起检查前确认输入、文件和会话仍然有效。 */
  assertReady:()=>void
  /** 只在新上传和首次初始化前复读规则。已派发的未知请求按原次恢复。 */
  verifyRule:()=>Promise<void>
  /** 本次文件检查所适用的输入限制。 */
  limits:Readonly<{maxFiles:number;maxFileBytes:number;maxTotalFileBytes:number;maxZipBytes:number}>
  /** 按原请求定位核验结果的地址。 */
  resolveRecoveryUrl:(requestId:string)=>string
  /** 检查进度变化时通知调用方。 */
  onChange?:()=>void
}>

/** One SPARK Data command session for the UI-selected files and task init row. */
export class PdfInspectionExecutionSession{
  private readonly stagedIds:string[]=[]
  /** 调用方只读取本次已暂存的文件编号，不能替换或删减待提交清单。 */
  get uploadIds():readonly string[]{return [...this.stagedIds]}
  /** 用于将检查请求与服务任务配对的标识。 */
  requestId?:string
  /** 记录初始化请求是否已经发出。 */
  dispatched=false
  private requiresPreparation=false
  private ruleChanged=false
  private readonly verifyRule=async()=>{
    try{await this.input.verifyRule()}
    catch(error){
      if(error instanceof PdfExecutionRuleChanged)this.ruleChanged=true
      throw error
    }
  }
  /** 标记原请求回执是否已登记。 */
  receiptRecorded=false
  /** 本次检查回执所处的确认状态。 */
  receiptStatus?:PdfInspectionRunStatus
  /** 根据当前处理阶段显示的提交文字。 */
  submitLabel='开始核验'
  /** 当前是否正在处理请求。 */
  busy=false
  /** 标记取消操作是否仍待处理。 */
  cancellationPending=false
  /** 固定本次核验输入，供文件上传和任务初始化共用。 */
  constructor(private readonly input:PdfInspectionExecutionInput){}
  /** 本次文件检查所适用的输入限制。 */
  get limits():PdfInspectionExecutionInput['limits']{return this.input.limits}
  /** 发起检查前确认输入、文件和会话仍然有效。 */
  assertReady():void{this.input.assertReady()}
  /** 检查本轮任务是否仍处于待处理状态。 */
  get pending():boolean{return this.busy||(!this.requiresPreparation&&this.stagedIds.length>0)}
  /** 把本批已准备好的文件纳入暂存范围。 */
  async stageAll(files:readonly File[]):Promise<void>{
    this.assertReady()
    if(this.busy||this.cancellationPending||this.stagedIds.length>0)throw new Error('PDF_INSPECTION_EXECUTION: 原批次仍待处理')
    const selection=[...files]
    let complete=false
    const assertBatch=()=>{
      if(!complete||this.cancellationPending||this.stagedIds.length!==selection.length)throw Error('PDF_INSPECTION_EXECUTION: 批次未完整暂存')
    }
    const {maxFiles,maxFileBytes,maxTotalFileBytes,maxZipBytes}=this.input.limits
    if(!selection.length||selection.length>maxFiles||selection.some(file=>!(file instanceof File)||!/\.(pdf|zip)$/iu.test(file.name)||file.size<1||file.size>maxFileBytes||(/\.zip$/iu.test(file.name)&&file.size>maxZipBytes))
      ||selection.reduce((total,file)=>total+file.size,0)>maxTotalFileBytes){
      throw new Error('所选文件不符合当前服务限制')
    }
    this.busy=true
    try{
      for(const file of selection){
        this.stagedIds.push(await stagePdfInspectionFile(this.input.dataSet,file,{assertReady:this.input.assertReady,assertBatch}))
      }
      this.assertReady()
      complete=true
    }catch(error){
      this.cancellationPending=this.stagedIds.length>0
      throw error
    }finally{
      this.busy=false
      this.input.onChange?.()
    }
  }
  /** 取消尚未提交的本轮操作。 */
  cancel():void{
    if(this.dispatched||this.busy)return
    this.cancellationPending=true
    while(this.stagedIds.length){
      const id=this.stagedIds[this.stagedIds.length-1]
      if(id===undefined)break
      cancelPdfInspectionFile(this.input.dataSet,id)
      this.stagedIds.pop()
    }
    this.cancellationPending=false
    this.input.onChange?.()
  }
  /** 只展示原清单中的序号与回执进度，续办仍以原视图及保存日志为准。 */
  uploadMessage=''
  private async settleUpload(upload:DataView,id:string):Promise<void>{
    const index=this.stagedIds.indexOf(id)
    const item=`第 ${index+1} 项上传`
    const receipt=await settleViewSave(upload,{id,operation:'create'}).catch((cause:unknown)=>{
      const result=upload.hasUnconfirmedSave?'结果未知':'失败'
      this.uploadMessage=`${item}${result}，已确认 ${index} 项，后续未处理 ${this.stagedIds.length-index-1} 项`
      throw cause
    })
    if(receipt.verified||receipt.followUpError)this.uploadMessage=`${item}回执已确认`
    if(receipt.followUpError)throw receipt.followUpError
  }
  /** 核验上传后等待用户继续。仅初始化已确认并结算恢复定位时返回原请求编号。 */
  async submit():Promise<string|undefined>{
    if(this.requiresPreparation&&this.ruleChanged||this.busy||this.cancellationPending||!this.stagedIds.length)throw new Error('PDF_INSPECTION_EXECUTION: 原文件命令未就绪')
    this.uploadMessage='';this.busy=true;this.dispatched=true;this.input.onChange?.()
    try{
      const {dataSet}=this.input,upload=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)
      const init=dataSet.getView(PDF_INSPECTION_INIT_TABLE)
      if(!upload||!init)throw new Error('原上传或初始化命令未绑定')
      if(upload.hasUnconfirmedSave){
        const original=dataSet.saveJournal.views.find(item=>item.state==='unknown'&&item.tableName===upload.tableName&&item.viewId===upload.viewId)
        const id=original?.ids[0]
        if(typeof id!=='string'||!this.stagedIds.includes(id))throw new Error('原上传批次不属于本次文件选择')
        await this.settleUpload(upload,id)
        this.submitLabel=this.stagedIds.some(fileId=>upload.dirtyTracking.isPendingCreate(fileId))?'继续上传文件':'继续初始化任务'
        return undefined
      }
      const visibleKeys=new Set(upload.rows.map(row=>upload.getPkKey(row)))
      if(this.stagedIds.some(id=>!visibleKeys.has(id)))throw new Error('原文件缺少暂存记录或上传回执')
      const pending=this.stagedIds.filter(id=>upload.dirtyTracking.isPendingCreate(id))
      for(const [index,id] of pending.entries()){
        this.assertReady()
        try{await this.verifyRule()}
        catch(error){
          if(this.ruleChanged){
            for(const remaining of pending.slice(index))cancelPdfInspectionFile(dataSet,remaining)
            this.requiresPreparation=true
          }
          throw error
        }
        this.assertReady()
        await this.settleUpload(upload,id)
      }
      this.requestId??=await stagePdfInspectionTask(dataSet,{configId:this.input.configId,uploadIds:this.stagedIds,
        assertRule:this.input.assertReady,verifyRule:this.verifyRule,resolveRecoveryUrl:this.input.resolveRecoveryUrl})
      this.input.onChange?.()
      if(!this.receiptRecorded){
        const id=this.requestId
        const receipt=await settleViewSave(init,{id,operation:'create'}).catch((cause:unknown)=>{
          // 只有派发前规则复核已判定不符时才释放本次未发命令，不撤销上传回执。
          if(this.ruleChanged&&!init.hasUnconfirmedSave&&init.dirtyTracking.isPendingCreate(id))init.discardPendingChanges([id])
          if(!init.hasUnconfirmedSave&&!init.dirtyTracking.isPendingCreate(id)&&!init.rows.some(row=>init.getPkKey(row)===id)){
            const binding=bindings.get(dataSet)
            if(binding?.activeId===id){
              binding.resource.releaseCancelled(init,id)
              delete binding.activeId
              delete this.requestId
              if(this.ruleChanged)this.requiresPreparation=true
            }
          }
          throw cause
        })
        this.receiptRecorded=true;this.input.onChange?.()
        if(receipt.followUpError)throw receipt.followUpError
      }
      this.receiptStatus=settlePdfInspectionTask(dataSet,this.requestId)
      return this.requestId
    }catch(error){
      const upload=this.input.dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)
      if(!this.requestId&&upload&&!upload.hasUnconfirmedSave&&this.stagedIds.every(id=>upload.dirtyTracking.isPendingCreate(id)))this.dispatched=false
      if(error instanceof DuplicateUploadPath)this.requiresPreparation=true
      this.submitLabel=this.receiptRecorded?'重试清理恢复定位':this.dispatched?'继续核验原操作':'开始核验'
      throw error
    }finally{this.busy=false;this.input.onChange?.()}
  }
}
export const PDF_INSPECTION_RECOVERY_TABLE = 'PdfInspectionRecovery'

/** 正式请求只能使用同一实例的原配置和已核对的上传编号。 */
type InitInput = Readonly<{
  /** 定位本次检查所采用的配置。 */
  configId: string;
  /** 本批待检查文件对应的正式上传标识。 */
  uploadIds: readonly string[];
  /** 提交前核对检查规则仍适用。 */
  assertRule: () => void;
  /** 按原规则与版本复核本次检查配置。 */
  verifyRule: () => Promise<void>;
  /** 按原请求定位核验结果的地址。 */
  resolveRecoveryUrl: (requestId: string) => string}>
/** 初始化适配与当前命令视图，只暂存一次原输入许可。 */
type Binding = {view: DataView; resource: PdfInspectionInitResource; openJournal: (resolveUrl: InitInput['resolveRecoveryUrl']) => PdfInspectionRecoveryJournal; pending?: InitInput; activeId?: string; staging: boolean}
/** 按原请求确认的任务身份和文件证据，单列恢复记录的清理结果。 */
export type PdfInspectionRecoveryResult = Readonly<{
  /** 保留原文件与上传结果的对应依据。 */
  fileEvidence:string
  /** 用于将检查请求与服务任务配对的标识。 */
  requestId: string
  /** 服务接受检查后分配的任务标识。 */
  inspectJobId: string
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 追踪原检查请求及其恢复结果的日志。 */
  journal: Readonly<{state: 'settled' | 'not-pending'}> | Readonly<{state: 'failed'; error: unknown}>
}>
/**
 * 无法确认原核验请求时的错误，调用方据此保留待核验状态。
 * @property reason 说明本次结果或阻断条件。
 */
export class PdfInspectionRecoveryProofError extends Error {
  /** 区分请求标识无效与当前无法取得恢复证据。 */
  constructor(readonly reason: 'invalid-request' | 'unavailable') {
    super(`PDF_RECOVERY_PROOF: ${reason}`)
  }
}
type RecoveryProof = Readonly<{
  fileEvidence:string
  binding: Binding
  requestId: string
  inspectJobId: string
  assertCurrent: () => void
}>
/** 正式场景和当前认证域提供初始化及恢复存储。 */
type Options = ConstructorParameters<typeof PdfInspectionApi>[0] & Readonly<{
  /** 装配当前资源及其视图时使用的配置。 */
  config: ScenarioViewConfig;
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent: () => void;
      /** 取得原检查所属的用户及执行范围。 */
      readOwner: () => PdfInspectionRecoveryOwner;
  /** 读取用于恢复原尝试的存储实例。 */
  readStorage: () => PdfInspectionRecoveryStorage
}>

const bindings = new WeakMap<DataSet, Binding>()

/** 只为正式场景中身份匹配的命令声明注册原适配。 */
export function createPdfInspectionInitBindings(input: Options): NonNullable<LowcodeDataSpaceAssemblerInput['commandBindings']> {
  if (input.config.scenarioId !== PDF_INSPECTION_SCENARIO_ID) return {}
  const tables = input.config.toJSON()['tables']
  if (!isRecord(tables) || !Object.hasOwn(tables, PDF_INSPECTION_INIT_TABLE)) return {}
  const table = tables[PDF_INSPECTION_INIT_TABLE]
  if (!isRecord(table) || table['resourceType'] !== 'command' || table['resourceId'] !== PdfInspectionInitResource.resourceId ||
    Object.hasOwn(table, 'modelBinding')) throw Error('PDF_INSPECTION_INIT_BINDING: 正式命令声明不匹配')
  return {[PdfInspectionInitResource.resourceId]: view => bindInit(view, input)}
}

function bindInit(view: DataView, input: Options) {
  const dataSet = view.dataSet
  if (dataSet?.scenarioId !== PDF_INSPECTION_SCENARIO_ID || view.viewId !== 'default' || bindings.has(dataSet)) {
    throw Error('PDF_INSPECTION_INIT_BINDING: 原命令实例不匹配')
  }
  const openJournal = (resolveUrl: InitInput['resolveRecoveryUrl']) => {
    input.assertCurrent()
    return new PdfInspectionRecoveryJournal({storage: input.readStorage(), owner: input.readOwner(), resolveUrl})
  }
  let journal: PdfInspectionRecoveryJournal | undefined
  const currentJournal = () => {
    input.assertCurrent()
    if (!journal) throw Error('PDF_INSPECTION_INIT_RECOVERY: 缺少原恢复定位')
    return journal
  }
  const resource = new PdfInspectionInitResource({
    api: new PdfInspectionApi(input), assertCurrent: input.assertCurrent,
    recovery: {
      begin: requestId => {
        const pointer = currentJournal().begin(requestId)
        binding.activeId = requestId
        return pointer
      },
      assertCurrent: pointer => currentJournal().assertCurrent(pointer),
      settle: pointer => currentJournal().settle(pointer),
    },
    prepare: (command, row) => {
      const pending = binding.pending, requestId = row['requestId']
      if (command !== view || !pending || typeof requestId !== 'string') throw Error('PDF_INSPECTION_INIT_CAPTURE: 缺少原请求许可')
      delete binding.pending
      const uploads = pending.uploadIds.map(id => capturePdfInspectionUpload(dataSet, id))
      const assertReady = (phase?: 'verify') => {
        pending.assertRule()
        for (const upload of uploads) {
          if (phase === 'verify') upload.assertOriginal()
          else upload.assertCurrent()
        }
      }
      assertReady()
      journal = openJournal(pending.resolveRecoveryUrl)
      const verifyFiles = async () => {
        for (const upload of uploads) {
          pending.assertRule()
          await upload.verifyBytes()
        }
        await pending.verifyRule()
      }
      const archiveIds = uploads.filter(upload => upload.archive).map(upload => upload.input.fileId)
      return {hasArchive:archiveIds.length > 0,archiveIds,input: {requestId, configId: pending.configId, files: uploads.map(upload => upload.input)}, assertReady, verifyFiles}
    },
  })
  const binding: Binding = {resource, view, openJournal, staging: false}
  const result = resource.binding(view)
  bindings.set(dataSet, binding)
  return result
}

/** 只暂存原任务行；只有 DataSet 保存该行才会派发。 */
export async function stagePdfInspectionTask(dataSet: DataSet, input: InitInput): Promise<string> {
  const binding = bindings.get(dataSet)
  if (!binding || binding.staging || binding.activeId !== undefined || binding.view.mutating || binding.view.hasUnconfirmedSave ||
    binding.view.dirtyTracking.hasPendingChanges() || !input.uploadIds.length || new Set(input.uploadIds).size !== input.uploadIds.length) {
    throw Error('PDF_INSPECTION_INIT_CAPTURE: 原命令未就绪或文件身份不唯一')
  }
  input.assertRule()
  const uploadIds = [...input.uploadIds]
  const files = uploadIds.map(id => capturePdfInspectionUpload(dataSet, id).input)
  if (new Set(files.map(file => file.filePath)).size !== files.length) {
    throw new DuplicateUploadPath('已上传的原件路径重复，未初始化任务，请核对文件存储后重新准备')
  }
  binding.staging = true
  binding.pending = {...input, uploadIds}
  try {
    const row = await binding.view.addRow({configId: input.configId, files})
    const id = binding.view.getPkKey(row)
    if (typeof id !== 'string') throw Error('PDF_INSPECTION_INIT_CAPTURE: 原请求缺少身份')
    return id
  } finally {delete binding.pending; binding.staging = false}
}

/** 只在原 DataSet 接纳可读回执后清理恢复定位。 */
export function settlePdfInspectionTask(dataSet: DataSet, requestId: string): PdfInspectionRunStatus {
  const binding = bindings.get(dataSet)
  if (binding?.activeId !== requestId) throw Error('PDF_INSPECTION_INIT_BINDING: 原命令未绑定')
  const status = binding.resource.settleConfirmed(binding.view, requestId)
  delete binding.activeId
  return status
}

/** 枚举本次实例拥有者的原请求定位。任务结果仍从恢复视图查询。 */
export function pendingPdfInspectionRequests(dataSet: DataSet, resolveUrl: InitInput['resolveRecoveryUrl']): string[] {
  return bindings.get(dataSet)?.openJournal(resolveUrl).pending().map(pointer => pointer.requestId) ?? []
}

function asRequestId(value: unknown): string {
  if (typeof value !== 'string' || !/^[-A-Za-z0-9_]{1,128}$/u.test(value)) {
    throw new PdfInspectionRecoveryProofError('invalid-request')
  }
  return value
}

/** 按原请求查询所需的数据集、请求标识、地址解析与当前范围检查。 */
type RecoverPdfInspectionInput=Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet
  /** 用于将检查请求与服务任务配对的标识。 */
  requestId:unknown
  /** 按检查任务定位结果地址。 */
  resolveUrl:InitInput['resolveRecoveryUrl']
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

async function provePdfInspectionRecovery(input:RecoverPdfInspectionInput):Promise<RecoveryProof> {
  const {dataSet,value}= {dataSet:input.dataSet,value:input.requestId}
  const requestId = asRequestId(value)
  try {
    input.assertCurrent()
    const binding = bindings.get(dataSet), view = dataSet.getView(PDF_INSPECTION_RECOVERY_TABLE, 'default')
    if (!binding || dataSet.destroyed || binding.view.destroyed || binding.view.dataSet !== dataSet ||
      !view || view.destroyed || view.dataSet !== dataSet) {
      throw new PdfInspectionRecoveryProofError('unavailable')
    }
    view.queryContext = {requestId}
    if ((await view.requestRefresh({defer:false})).refreshStatus !== 'read') throw new PdfInspectionRecoveryProofError('unavailable')
    input.assertCurrent()
    const row = view.rows[0], inspectJobId = row?.['inspectJobId']
    if (view.loadingError || view.rows.length !== 1 || row?.['requestId'] !== requestId || typeof inspectJobId !== 'string' ||
      !/^[-A-Za-z0-9_]{1,128}$/u.test(inspectJobId) || view.queryContext['requestId'] !== requestId) {
      throw new PdfInspectionRecoveryProofError('unavailable')
    }
    const assertResult = view.captureReadResult()
    const assertRow = view.captureReadRow(row, ['requestId', 'inspectJobId', 'configId', 'status', 'total', 'finished', 'files'])
    const assertCurrent = () => {
      assertResult()
      assertRow()
      if (view.currentRow !== row) throw new PdfInspectionRecoveryProofError('unavailable')
    }
    view.setCurrentRowById(inspectJobId)
    assertCurrent()
    return {binding, requestId, inspectJobId, assertCurrent, fileEvidence:binding.resource.fileEvidence(binding.view,row)}
  } catch (cause) {
    if (cause instanceof PdfInspectionRecoveryProofError) throw cause
    input.assertCurrent()
    throw new PdfInspectionRecoveryProofError('unavailable')
  }
}

function settleRecoveredPdfInspection(proof:RecoveryProof,resolveUrl:InitInput['resolveRecoveryUrl'],assertCurrent:()=>void):PdfInspectionRecoveryResult['journal']{
  try {
    assertCurrent()
    proof.assertCurrent()
    const journal = proof.binding.openJournal(resolveUrl)
    const pointer = journal.pending().find(item => item.requestId === proof.requestId)
    assertCurrent()
    proof.assertCurrent()
    if (!pointer) return {state: 'not-pending'}
    journal.settle(pointer)
    return {state: 'settled'}
  } catch (error) {
    return {state: 'failed', error}
  }
}

/** 冷重开时只回读原恢复视图；证明成功后独立结算定位，失败只阻断本次清理。 */
export async function recoverPdfInspectionTask(
  input:RecoverPdfInspectionInput,
): Promise<PdfInspectionRecoveryResult> {
  input.assertCurrent()
  const proof=await provePdfInspectionRecovery(input)
  const journal=settleRecoveredPdfInspection(proof,input.resolveUrl,input.assertCurrent)
  proof.assertCurrent()
  input.assertCurrent()
  return {
    requestId: proof.requestId,
    inspectJobId: proof.inspectJobId,
    journal, assertCurrent:proof.assertCurrent, fileEvidence:proof.fileEvidence,
  }
}

/** 仅在读取原历史行和结果行后核对本实例的任务与文件身份。 */
export function pdfInspectionFileEvidence(dataSet:DataSet, row:Readonly<Record<string,unknown>>, history:Readonly<Record<string,unknown>>):string{
  const binding=bindings.get(dataSet)
  if(!binding)throw Error('原任务命令视图未绑定')
  return binding.resource.fileEvidence(binding.view,row,history)
}

/** 复核资料只取当前装配的历史与结果，单独重开后只能比对本人另行提供的文件。 */
export async function capturePdfReview(dataSet:DataSet, row:Readonly<Record<string,unknown>>, history:Readonly<Record<string,unknown>>){
  const binding=bindings.get(dataSet), requestId=row['requestId']
  if(!binding || typeof requestId!=='string' ||
    !hasRegisteredFields(row,['inspectJobId','requestId','configId','status','total','finished','files'] as const)
    || !hasRegisteredFields(history,['inspectJobId','requestId','configId','status','fileCount','sourceFiles'] as const)) return undefined
  binding.resource.fileEvidence(binding.view,row,history)
  const review = await prepareInspectionReview(row,history)
  if(!review?.targets.some(target=>target))return undefined
  const owns=(source:string)=>binding.resource.ownsSource(binding.view,requestId,source)
  return Object.freeze({
    ...review, canRetrieve:review.targets.some(item=>item && owns(item.source)),
    async retrieve(index:number) {
      const target=review.targets[index]
      if(!target || !owns(target.source))throw Error('仅原上传页面可取回本次文件')
      const proof=capturePdfInspectionUpload(dataSet,target.source)
      const original=await proof.readOriginal()
      const manifest=await review.manifest(index,original.bytes)
      proof.assertCurrent()
      return {original,manifest}
    },
  })
}
