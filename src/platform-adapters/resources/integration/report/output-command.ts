/**
 * @module app:resources/integration/report/output-command
 * 职责：将业务主行与当前模板配对，按原执行域出件，独立查询成果摘要。
 * 边界：目录只能核对来源。业务调用另行携带使用许可和存储策略。旧回执只读。
 * AI用途：按业务键、版本与摘要复验，文件变化不能覆盖旧证据。
 */
import {DataSet,bindDataSetReadonlyCommandQuery,ensureDataSetResourceView} from '@spark-appworks/spark-data'
import {captureReportOutput,type ReportFileEvidence,type ReportOutputOrder} from '@spark-appworks/spark-report'
import {isRecord,sha256} from '@spark-appworks/spark-utils'
import {exactFileContentPath,exactFileName} from '../../../api/design/lowcode-file-identity'
import {fingerprint} from '../../../api/request-input-shared'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'
import {isSuccessfulBusinessResponse,submitBusinessOperation} from '../../shared/file-operation'

/** 同次复读的模板和主从模型，两者必须一并复查。 */
type OutputSource = Readonly<{
  /** 当前启用报表和数据空间。 */
  source: Parameters<typeof captureReportOutput>[1]
  /** 正式主表和可达关系。 */
  scope: Parameters<typeof captureReportOutput>[2]
}>

/** 在实际业务行上检查模板适用性，用户确认后重新读取版本、关系和使用范围。 */
export function prepareReportDelivery(order:ReportOutputOrder, initial:OutputSource, read:()=>Promise<OutputSource>) {
  const original = captureReportOutput(order,initial.source,initial.scope)
  const scope = lowcodeApi.readRequestScope(), identity = fingerprint(scope)
  const tenant = lowcodeApi.session.get()?.enterprise.shortName
  const scenarioId = initial.source.model, tenantId = scope.headers['tenant-id']
  const previous = order.original
  const {data,fileName} = original
  exactFileName(fileName)
  exactFileContentPath(data.savePath)
  if (!scope.token || !tenantId || !tenant || initial.source.appId !== scope.headers['X-AppId']) throw Error('报表与原业务应用不符')
  if (previous && (previous.tenantId !== tenantId || previous.identity !== original.identity)) throw Error('原成果归属或版本不符')
  // 先按正式成果合同检查原回执，损坏的摘要不得触发原文件读取。
  if (previous) original.record(previous,tenantId)
  const guard = () => {
    original.check()
    if (order.original !== previous || fingerprint(lowcodeApi.readRequestScope()) !== identity ||
      lowcodeApi.session.get()?.enterprise.shortName !== tenant) throw Error('原报表调用已失效')
  }
  guard()

  // 一次出件与文件读取并非同一事务。交接前再次核原模板、关系范围和调用方许可。
  const revalidate = async () => {
    guard()
    const fresh = await read()
    guard()
    const latest = captureReportOutput(order,fresh.source,fresh.scope)
    if (latest.identity !== original.identity) throw Error('原模板或范围已变化')
  }

  type ReceiveFile = (fileName:string,bytes:Uint8Array)=>Promise<void>
  const readHash = async (receiveFile?:ReceiveFile) => {
    let content: Uint8Array | undefined
    guard()
    const ds = DataSet.fromJson({scenarioId,tables:{}})
    try {
      const resource = {resourceType:'file',resourceId:'report:output'}
      const view = ensureDataSetResourceView({dataSet:ds,resource,tableName:'ReportFile',
        columns:[{name:'fileName',primary:true},{name:'sha256'}]})
      view.queryConfig = {...view.queryConfig,pagination:'none'}
      bindDataSetReadonlyCommandQuery(view,{resource,guard,derivedQueries:'bound-view-only',loadRows:async()=>{
        guard()
        const locator = {appType:data.saveType,customPath:data.savePath,fileName,isCrossEnterprise:false}
        if (receiveFile) {
          const bytes = await lowcodeApi.design.readFileBytes(locator)
          guard()
          if (!bytes.length) throw Error('原报表文件为空')
          content = new Uint8Array(bytes)
          const digest = await sha256(content)
          guard()
          return [{fileName,sha256:digest}]
        }
        const digest = await lowcodeApi.design.readFileHash(locator)
        guard()
        return [{fileName,sha256:digest}]
      }})
      const result = await view.requestRefresh({defer:false})
      guard()
      const row = view.rows[0]
      if (result.refreshStatus !== 'read' || view.rows.length !== 1 || row?.['fileName'] !== fileName ||
        typeof row['sha256'] !== 'string') throw Error('原文件摘要未能回读')
      view.captureReadRow(row,['fileName','sha256'])()
      const evidence = original.verify(row['sha256'],tenantId,previous)
      await revalidate()
      if (receiveFile) {
        if (!content) throw Error('未取得原报表内容')
        guard()
        await receiveFile(fileName,content)
        guard()
      }
      return evidence
    } finally {ds.destroy()}
  }

  return {reopen:!!previous,savePath:data.savePath,record:(proof:ReportFileEvidence)=>original.record(proof,tenantId), async execute(receiveFile?:ReceiveFile) {
    if (receiveFile && !previous) throw Error('下载须持有原成果证据')
    await revalidate()
    if (!previous) {
      await submitBusinessOperation({
        order,resourceId:'report:export',scenarioId,target:data.reportid,check:guard,
        send:async(headers,onTransportAttempt)=>{
          const body = await lowcodeHttp.request<unknown>({url:'/api/File/report/export',method:'POST',data,headers,
            retry:0,cache:false,meta:{rawEnvelope:true},onTransportAttempt})
          if (!isSuccessfulBusinessResponse(body) || !isRecord(body['Result'])) throw Error('未取得出件回执')
          return original.accept(body['Result'],tenant)
        },
      })
    }
    try {
      const proof = await readHash(receiveFile)
      guard()
      order.receive(proof)
      return receiveFile ? '原文件字节核对一致，已交给下载器' : previous ? '原成果摘要一致，未重新出件' : '出件已确认，文件摘要已回读'
    } catch (cause) {
      if (previous) throw cause
      throw Error('出件已确认，原成果核验或交接未完成，禁止重复出件',{cause})
    }
  }}
}
