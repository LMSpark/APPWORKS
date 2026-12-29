/**
 * @module app:platform-adapters/resources/shared/planning-file-resource
 * 职责：把本人 AI 文件的独立登记和原件核对装配到原工作区下的命令与只读视图。
 * 边界：服务按用户持有文件。命令键仅限本次保存，不能按它向服务查找缺失的文件键。
 * AI用途：核对上传、登记、下载三个受权步骤，无项目绑定或删除操作。
 */
import {DataSet, ensureDataSetResourceView, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery, submitDataSetCommand} from '@spark-appworks/spark-data'
import {FileUploadAttempt, FileUploadUnconfirmed, RegisteredFileReader, type RegisteredFile} from '@spark-appworks/spark-files'
import {AjaxResultError, isRecord, requestAjaxResult} from '@spark-appworks/spark-utils'
import {fingerprint} from '../../api/request-input-shared'
import {lowcodeApi, lowcodeHttp} from '../../lowcode-http'

/** 文件交互必须在原窗口。已发送的登记回执只归原工作区和修订。 */
export type PlanningFilePhase = 'interaction'|'receipt'

/** 保留原工作区身份、执行域和本次选中的唯一原件，文件不进入命令行。 */
type PlanningSource = Readonly<{
  /** 当前工作区持有的正式数据空间，原件核对不得提交它的草稿。 */
  original: DataSet
  /** 原蓝图租约的请求执行域，不使用目标项目替代。 */
  executionProjectId: string
  /** 用户主动选择的原件，仅显式登记时上传。 */
  file: File
  /** 已派发的原登记可在窗口关闭后接收回执。派发和原件读取仍要求当前窗口。 */
  assertCurrent: (phase:PlanningFilePhase) => void
  /** 用户持有的原文件键，提供时只允许读取。 */
  existingId?: string
}>

const readable = ['UPLOADED','SCANNING','EXTRACTING','OCR_PROCESSING','OCR_REQUIRED','CHUNKING','EMBEDDING','INDEXING','READY','NATIVE_READY','FAILED'] as const
const register = {resourceType:'command',resourceId:'ai-file:register'} as const
const inspect = {resourceType:'service-query',resourceId:'ai-file:original'} as const

function fileKey(value: unknown): string {
  if (typeof value !== 'string' || !/^aif_[0-9]+$/.test(value)) throw Error('请提供原 AI 文件 ID')
  return value
}

function registration(value: unknown) {
  if (!isRecord(value)) throw Error('未取得文件登记记录')
  const {fileId,originalName,sizeBytes,statusVersion} = value
  const status = readable.find(item=>item===value['status'])
  if (typeof originalName !== 'string' || !originalName.trim() || typeof sizeBytes !== 'number' || !Number.isSafeInteger(sizeBytes)
    || sizeBytes <= 0 || typeof statusVersion !== 'number' || !Number.isSafeInteger(statusVersion) || statusVersion < 0 ||
    !status) throw Error('文件登记不完整或当前状态不可读取')
  return Object.freeze({fileId:fileKey(fileId), originalName, sizeBytes, status, statusVersion} satisfies RegisteredFile)
}

/** 一个文件一次保存。独立 DataSet 隔离蓝图草稿，按租约释放，已有文件只有核对视图。 */
export function createPlanningFileResource(input: PlanningSource) {
  const {file,original,executionProjectId} = input
  const scope = lowcodeApi.readRequestScope()
  const identity = fingerprint(scope)
  const scenarioId = original.scenarioId
  if (!scenarioId || !executionProjectId || scope.headers['X-AppId'] !== executionProjectId) throw Error('项目策划文件缺少原执行域')
  const existingId = input.existingId === undefined ? undefined : fileKey(input.existingId)
  let disposed = false
  const check = (phase:PlanningFilePhase) => {
    input.assertCurrent(phase)
    const current = lowcodeApi.readRequestScope()
    if (original.destroyed || disposed || fingerprint(current) !== identity) throw Error('项目策划文件执行域已失效')
  }
  const guard = () => check('interaction')
  guard()
  const dataSet = DataSet.fromJson({scenarioId,tables:{}})
  const request = {
    retry:0, cache:false, headers:{...scope.headers}, meta:{rawEnvelope:true},
    onTransportAttempt:(started:boolean)=>{if(started)guard()},
  }
  const fields = [{name:'fileId'},{name:'originalName'},{name:'sizeBytes',type:'number'},{name:'status'},{name:'statusVersion',type:'number'}] as const
  const query = ensureDataSetResourceView({dataSet,tableName:'PlanningFileOriginal',resource:inspect,
    columns:fields.map(field=>({...field,primary:field.name==='fileId'}))})
  query.queryConfig = {...query.queryConfig,pagination:'none'}
  let bytes: Uint8Array | undefined
  let receipt: RegisteredFile | undefined
  let reader: RegisteredFileReader | undefined
  bindDataSetReadonlyCommandQuery(query,{
    resource:inspect,guard,
    loadRows:async()=>{
      const id = fileKey(existingId ?? receipt?.fileId)
      if (!reader) {
        if (!bytes) throw Error('尚未取得本次原件')
        reader = new RegisteredFileReader({
          file,bytes,fileId:id,...(receipt ? {receipt}:{}),assertCurrent:guard,
          read:async()=>registration(await requestAjaxResult(lowcodeHttp,{
            ...request,url:`/api/ai/v1/files/${id}`,method:'GET',
          })),
          download:async()=>{
            const value = await lowcodeHttp.request<unknown>({
              ...request,url:`/api/ai/v1/files/${id}/download`,method:'GET',responseType:'arraybuffer',
            })
            if (value instanceof ArrayBuffer) return new Uint8Array(value)
            if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer,value.byteOffset,value.byteLength)
            throw Error('未取得文件原始字节')
          },
        })
        bytes = undefined
      }
      const proof = await reader.verify()
      return [{...proof}]
    },
  })
  const readOriginal = async () => {
    guard()
    const result = await query.requestRefresh({defer:false})
    guard()
    // 按键详情是单对象响应，无分页总数。逐项核唯一原行、原键与本次字段权限。
    if (result.refreshStatus !== 'read' || query.rows.length !== 1) throw query.loadingError ?? Error('未能独立确认原件')
    query.captureReadResult()()
    const row = query.rows[0]
    if (!row || query.getPkKey(row) !== (existingId ?? receipt?.fileId)) throw Error('未取得原文件登记行')
    query.captureReadRow(row,fields.map(field=>field.name))()
    return registration(row)
  }
  const upload = existingId ? undefined : ensureDataSetResourceView({dataSet,tableName:'PlanningFileRegistration',resource:register,
    columns:[{name:'commandId',primary:true},...fields]})
  // 仅登记命令收到有效返回后，允许原租约接收。不能据此触发下载或向新窗口交付旧结论。
  let returned=false
  if (upload) bindDataSetCommandSubmit(upload,{
    resource:register,guard:()=>check(returned?'receipt':'interaction'),createKey:()=>crypto.randomUUID(),inputFields:['originalName','sizeBytes'],
    allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
    isUnconfirmed:error=>error instanceof FileUploadUnconfirmed,
    submit:async row=>{
      guard()
      if (row['originalName'] !== file.name || row['sizeBytes'] !== file.size || !bytes) throw Error('策划文件输入已变化')
      const form = new FormData()
      form.append('file',file)
      try {
        const value = await requestAjaxResult(lowcodeHttp,{...request,url:'/api/ai/v1/files',method:'POST',data:form})
        const record=registration(value)
        if (record.originalName!==file.name || record.sizeBytes!==file.size) throw Error('登记回执与原文件不符')
        returned=true
        return {...row,...record}
      } catch(error) {
        if (error instanceof AjaxResultError && error.code > 0 && (error.code < 500 || error.code > 599)) throw error
        throw new FileUploadUnconfirmed('登记结果未知，未取得可靠的文件 ID，禁止重传',{cause:error})
      }
    },
    verify:()=>Promise.reject(new FileUploadUnconfirmed('缺少原文件回执，不能按文件名或时间猜测')),
  })
  let admitted = false
  let confirmed = false
  const attempt = new FileUploadAttempt({
    file,label:'策划资料',assertCurrent:guard,
    dispatch:async()=>{
      if (!upload) throw Error('只读核对不能上传')
      try {
        const row = await submitDataSetCommand(upload,{originalName:file.name,sizeBytes:file.size},{assertCurrent:guard,onOwnerAdmitted:()=>{admitted=true}})
        check('receipt')
        receipt = registration(row)
        return receipt
      }catch(error){
        if (admitted && upload.hasUnconfirmedSave) throw new FileUploadUnconfirmed('文件登记结果未知，请核实原操作',{cause:error})
        throw error
      }
    },
    verifyBytes:async()=>{await readOriginal()},
  })
  return {
    get fileId(){return existingId ?? receipt?.fileId},
    get pendingRegistration(){return admitted && attempt.dispatched && !confirmed},
    async check() {
      guard()
      if (!reader) {
        bytes ??= new Uint8Array(await file.arrayBuffer())
        guard()
        if (bytes.length !== file.size) throw Error('原件长度已变化')
      }
      if (existingId) return readOriginal()
      if (attempt.dispatched) await attempt.verify()
      else await attempt.submit()
      if (!attempt.confirmed) throw Error('原件未确认')
      const result = registration(query.rows[0])
      confirmed = true
      return result
    },
    dispose(){disposed = true; dataSet.destroy(); reader = undefined; bytes = undefined},
  }
}
