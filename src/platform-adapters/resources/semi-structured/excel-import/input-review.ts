/**
 * @module app:lowcode/resources/semi-structured/excel-import/input-review
 * 职责：从本次设计器的两个场景独立重读保存方案和全部节点配置，交给批量包固定或复核。
 * 边界：只读取配置和已保存模板字节，字段沿用正式视图声明，不取来源业务行，不提交导入或改动用户选择。
 * AI用途：复核时重新选件并取完整配置与模板摘要，不把当前节点、模板路径、最后修改时间或本地缓存当成原版本。
 */
import {ExcelImportInput, type ExcelImportRuntime, type ExcelSourceTarget, type ExcelSourcePageInput,
  prepareExcelFailureLookup, prepareExcelRuleTrial, prepareExcelSourceLookup, prepareExcelSourcePage} from '@spark-appworks/spark-batch'
import type {DataSet, DataViewFilterTree} from '@spark-appworks/spark-data'
import {fingerprint} from '../../../api/request-input-shared'
import {lowcodeApi} from '../../../lowcode-http'
import {excelTemplateLocator} from './catalog/template-locator'
import {previewExcelLayout} from './layout-preview'
import {readExcelTransformRows} from './metadata/queries'

/** 固定开页时的登录人与执行域。异步选择文件、查询及计算期间均须保持原域。 */
export function captureExcelInputScope(): () => void {
  const original = lowcodeApi.readRequestScope()
  const identity = fingerprint(original)
  return () => {
    if (!original.token || !original.headers['X-AppId'] || !original.headers['tenant-id'] || fingerprint(lowcodeApi.readRequestScope()) !== identity) {
      throw Error('导入输入的原执行域已失效，请重新打开方案')
    }
  }
}

/** 本次模板读取所需的已保存路径和调用守卫。 */
type TemplateDigestRead = Readonly<{
  /** 方案上已保存的模板路径。 */
  templatePath: string
  /** 每次异步前后确认调用和执行域未改变。 */
  check(): void
}>

/** 按上传回执路径定位当前租户模板，并读取内容摘要。路径、时间和缓存都不能代替本次字节。 */
async function readTemplateDigest(input: TemplateDigestRead): Promise<string> {
  const {templatePath, check} = input
  const tenant = lowcodeApi.readRequestScope().headers['tenant-id']
  const locator = excelTemplateLocator(templatePath,tenant)
  check()
  let digest: string
  try {
    digest = await lowcodeApi.design.readFileHash(locator)
  } catch (cause) {
    throw new Error('模板不可读，无法固定导入输入', {cause})
  }
  check()
  if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) throw Error('模板内容摘要缺失或无法核对')
  return digest
}

/** 一次读取仅能指定一个用途。原批查证必须由已核对的目标和原节点发起。 */
type ExcelPreviewSelection = Readonly<{
  /** 仅对当前选中的已保存设计节点解析或试算。 */
  kind:'layout'|'trial'
  /** 设计场景当前行的正式键。 */
  node:string
}|{
  /** 严格转换报告只允许按原输入定位，不查目标。 */
  kind:'failure'
  /** 原业务命令所属应用。 */
  projectId:string
  /** 明确失败回包报告的转换输入序号。 */
  inputRow:number
  /** 上传或网格补读前复核原业务权限。 */
  verifyGrid(): Promise<void>
}|{
  /** 从已复核的原批目标反查工作表位置。 */
  kind:'source'
  /** 首次上传与每次补读前，重新核对业务入口、原行和本人权限。 */
  verifyGrid(): Promise<void>
  /** 原录入应用、已发布节点和精确目标，不能由设计器选择替代。 */
  origin:ExcelSourceTarget
}|{
  /** 按原件明细顺序查证选定页，禁止按目标列表的排序推断位置。 */
  kind:'source-page'
  /** 首次上传与每次补读前，重新核对业务入口、原行和本人权限。 */
  verifyGrid(): Promise<void>
  /** 原正式模型、工作表节点和本次复核的明细页。 */
  origin:ExcelSourcePageInput
}>

/** 在同一次设计调用内核对工作簿和完整的已保存方案，原基准为空仅表示首次固定。 */
type ExcelInputReviewRequest = Readonly<{
  /** 本次调用的方案目录。 */
  catalog: DataSet
  /** 持有节点、映射、规则的设计场景。 */
  design: DataSet
  /** 当前方案正式行键。 */
  schemeId: string
  /** 用户刚选择的工作簿，仅显式预检且复核一致才交解析服务。 */
  file: File
  /** 只有选定预检或明确同意原件复查时才上传工作簿。 */
  preview?:ExcelPreviewSelection
  /** 复核始终保留初次基准。 */
  original: ExcelImportInput | undefined
  /** 原业务操作唯一的参数和关联值。 */
  runtime?: ExcelImportRuntime
  /** 仅正式入口在重读原配置后准备单次提交。 */
  submit?:boolean
  /** 每次异步前后确认调用、查询及待处理状态未改变。 */
  check(): void
}>

/** 独立读完整的方案声明，不按当前树节点、页码或本地草稿缩小范围。 */
export async function reviewExcelInput(input: ExcelInputReviewRequest) {
  const {catalog, design, schemeId, file, original, check} = input
  const read = (table: string, filter: DataViewFilterTree) => {
    const directory = table === 'Base_Import_solution'
    const dataSet = directory ? catalog : design
    const viewId = directory ? 'editorTarget' : 'default'
    const view = dataSet.getView(table, viewId)
    const columns = view?.queryConfig.fields
    if (!view || !columns?.length || (table !== 'Base_ImportData_Field' && view.queryContext['importConfigId'] !== schemeId)) {
      throw Error('导入方案范围或字段声明不完整')
    }
    return readExcelTransformRows({dataSet, table, viewId, fields:columns, filter, check})
  }
  const schemes = await read('Base_Import_solution', {field:'rowid', operator:'eq', value:schemeId})
  const scheme = schemes[0]
  if (schemes.length !== 1 || scheme?.['rowid'] !== schemeId) throw Error('原导入方案缺失或身份不唯一')
  if (typeof scheme['templatePath'] !== 'string' || !scheme['templatePath'].trim()) throw Error('请先在方案目录确认模板引用')
  const templateDigest = await readTemplateDigest({templatePath:scheme['templatePath'], check})
  const nodes = await read('Base_ImportData_Config', {field:'schemeid', operator:'eq', value:schemeId})
  const ids = nodes.map(row => {
    const id = row['rowid']
    if (row['schemeid'] !== schemeId || typeof id !== 'string' || !id.trim()) throw Error('配置节点不属于当前方案')
    return id
  })
  if (!ids.length) throw Error('请先保存配置节点')
  const fields = await read('Base_ImportData_Field', {field:'configid', operator:'in', value:ids})
  const rules = await read('Base_Import_Transform_Rule', {field:'scheme_id', operator:'eq', value:schemeId})
  check()
  const source = {schemeId, scheme, nodes, fields, rules, file, templateDigest,...(input.runtime ? {runtime:input.runtime} : {})}
  if (input.submit) {
    if (!original || !input.runtime || input.preview) throw Error('正式导入缺少原基准或运行输入')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw Error('正式导入缺少当前应用')
    const prepared = await original.prepareImport({...source,projectId,runtime:input.runtime})
    check()
    return {baseline:original,changes:[],prepared,nodes:nodes.length,fields:fields.length,rules:rules.length}
  }
  const baseline = original ?? await ExcelImportInput.capture(source)
  const changes = original ? await original.compare(source) : []
  check()
  const selection=input.preview
  if (selection && original && !changes.length) {
    if (selection.kind==='failure') {
      if(!input.runtime)throw Error('缺少原次导入参数')
      const {nodeId,layout,sheet,locate}=prepareExcelFailureLookup({...source,runtime:input.runtime,
        projectId:selection.projectId,inputRow:selection.inputRow})
      const preview=await previewExcelLayout(design,{file,node:nodeId,sheet,layout,
        operation:{kind:'source',locate,verifyGrid:selection.verifyGrid},check})
      check()
      return {baseline,changes,preview,nodes:nodes.length,fields:fields.length,rules:rules.length}
    }
    if (selection.kind==='source-page' || selection.kind==='source') {
      if (!input.runtime) throw Error('缺少原次导入参数')
      const saved={scheme,nodes,fields,rules,runtime:input.runtime}
      if (selection.kind==='source-page') {
        const {origin}=selection
        const {sheet,layout,locate}=prepareExcelSourcePage({...origin,...saved})
        const preview=await previewExcelLayout(design,{file,node:origin.nodeId,sheet,layout,
          operation:{kind:'source-page',page:origin.page,locate,verifyGrid:selection.verifyGrid},check})
        check()
        return {baseline,changes,preview,nodes:nodes.length,fields:fields.length,rules:rules.length}
      }
      const {origin}=selection
      const {sheet,layout,locate}=prepareExcelSourceLookup({...origin,...saved})
      const preview=await previewExcelLayout(design,{file,node:origin.nodeId,sheet,layout,operation:{kind:'source',locate,verifyGrid:selection.verifyGrid},check})
      check()
      return {baseline,changes,preview,nodes:nodes.length,fields:fields.length,rules:rules.length}
    }
    const node = selection.node
    const matches = nodes.filter(row => row['rowid'] === node)
    const sheet = matches[0]?.['sheet'], layout = matches[0]?.['sheet_layout_json']
    const sourceView = design.getView('Base_ImportData_Config'), row = sourceView?.currentRow
    if (matches.length !== 1 || typeof sheet !== 'number' || typeof layout !== 'string' || !sourceView || row?.['rowid'] !== node || row['schemeid'] !== schemeId || row['sheet'] !== sheet || row['sheet_layout_json'] !== layout) throw Error('请重新打开原版式节点')
    const assertNode = sourceView.captureReadRow(row, ['rowid','schemeid','sheet','sheet_layout_json'])
    const operation=selection.kind==='trial'
      ? {kind:'trial',select:prepareExcelRuleTrial({scheme,node,rules,sheet},layout)} as const
      : {kind:'layout'} as const
    const preview = await previewExcelLayout(design, {file, node, sheet, layout, operation, check: () => {
      check()
      assertNode()
      if (sourceView.currentRow !== row || sourceView.queryContext['importConfigId'] !== schemeId) throw Error('预检节点已变化')
    }})
    return {baseline, changes, preview, nodes:nodes.length, fields:fields.length, rules:rules.length}
  }
  return {baseline, changes, nodes:nodes.length, fields:fields.length, rules:rules.length}
}
