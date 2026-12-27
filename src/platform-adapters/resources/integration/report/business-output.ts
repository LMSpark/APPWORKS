/**
 * @module app:resources/integration/report/business-output
 * 职责：按发布页的模板、版本和原业务行发起出件，交回可独立核验的文件证据。
 * 边界：目录只提供模板来源，独立重开只能读原证据，不执行生成。
 * AI用途：输出目录从原业务行读取，并核对发布范围，拒绝跨企业和换版。
 */
import {readReportOutputSource,type ReportFileEvidence,type ReportOutputOrder} from '@spark-appworks/spark-report'
import {isRecord} from '@spark-appworks/spark-utils'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'
import type {BusinessFileCall} from '../../shared/business-file-host'
import {prepareReportDelivery} from './output-command'
import {captureReportScope} from './output-scope'

/** 两个入口共用同一正式报表场景。 */
export const reportScenarioId = 'FB291E325272007AEED8921C28B93CFD'

function readEvidence(text:string):ReportFileEvidence {
  const result:unknown = JSON.parse(text)
  if (!isRecord(result) || typeof result['outputId'] !== 'string' || typeof result['identity'] !== 'string' || typeof result['tenantId'] !== 'string'
    || typeof result['sha256'] !== 'string') throw Error('缺少原出件证据')
  return Object.freeze({outputId:result['outputId'],identity:result['identity'],tenantId:result['tenantId'],sha256:result['sha256']})
}

/** 使用原业务视图，读取单个报表头及其正式版本。每次执行前重查模板及功能许可。 */
export async function deliverBusinessReport(call: BusinessFileCall, operation:'export'|'verify'|'download') {
  const reopen = operation !== 'export'
  const {options, read, check, verify, ui, business, rowId, projectId} = call
  const reportId = options('reportId'), version = options('version'), format = options('format')
  const saveType = options('saveType'), root = options('directory'), savePath = read('savePathField')
  if (!savePath.startsWith(`${root}/`) || !savePath.slice(root.length + 1) ||
    (format !== 'docx' && format !== 'pdf' && format !== 'html' && format !== 'txt')) throw Error('未获准的报表输出范围或格式')
  const original = reopen ? readEvidence(read('evidenceField')) : undefined
  let proof: ReportFileEvidence | undefined
  const order:ReportOutputOrder = {
    business,rowId,reportId,version,saveType,savePath,outputId:original?.outputId ?? crypto.randomUUID(),format,assertCurrent:check,claim:call.claim,
    ...(original ? {original} : {}), receive(value) {check(); proof = value},
  }
  await verify()
  const ds = await loadLowcodeRuntimeScenario({projectId,scenarioId:reportScenarioId})
  try {
    check()
    const info = ds.getView('Base_ReportInfo'), versions = ds.getView('Base_Report','byReport')
    const apps = ds.getView('Base_AppSystemList'), models = ds.getView('Base_DataSet')
    if (ds.scenarioId !== reportScenarioId || !info || !versions || !apps || !models) throw Error('未装配正式报表来源')
    info.filterExpression = {field:'rowid',operator:'eq',value:reportId}
    info.queryConfig = {...info.queryConfig,cacheType:'none',allPages:true}
    await info.refresh()
    check()
    const head = info.rows[0]
    if (info.loadingError) throw info.loadingError
    if (!head || info.rows.length !== 1 || !info.isCompleteResult(1) || info.getPkKey(head) !== reportId) throw Error('未取得唯一的原报表')
    const scope = captureReportScope(check)
    const readCurrent = async () => {
      check()
      const source = await readReportOutputSource({info,head,versions,models,apps,check})
      if (source.id !== reportId || source.appId !== projectId || source.version !== version || source.model !== business.dataSet?.scenarioId) {
        throw Error('报表应用、版本或业务空间与原调用不符')
      }
      const range = await scope(source.model)
      check()
      return {source,scope:range}
    }
    const initial = await readCurrent()
    const delivery = prepareReportDelivery(order,initial,async()=>{
      const latest = await readCurrent()
      await verify()
      return latest
    })
    if (!reopen && !await ui.showConfirm(`业务行 ${rowId}，报表 ${reportId}，版本 ${version}，主表 ${initial.scope.model}，关联明细 ${initial.scope.details.join('、') || '无'}，${format}，独立目录 ${delivery.savePath}。确认出件？`,'正式出件')) {
      throw Error('已取消，未出件')
    }
    check()
    if (operation === 'download' && !await ui.showConfirm(`核验并下载业务行 ${rowId} 的原报表 ${reportId}（${version}）？`,'下载原件')) {
      throw Error('已取消，未下载')
    }
    check()
    const message = await delivery.execute(operation === 'download' ? async (fileName,bytes)=>{
      check()
      await ui.downloadFile({fileName,bytes})
    } : undefined)
    if (!proof) throw Error('原文件证据未交接')
    return Object.freeze({message,evidence:proof,records:Object.freeze([delivery.record(proof)])})
  } finally {ds.destroy()}
}
