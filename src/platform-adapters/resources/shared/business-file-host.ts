/**
 * @module app:resources/shared/business-file-host
 * 职责：将已发布的业务按钮、本人有效功能标签和原查询行绑定成一次业务操作。
 * 边界：路由、脚本、设计稿不能替换动作参数。配置只声明用途，不能授予权限。
 * AI用途：先核发布原文，再读原业务行。选件或确认后重新查询该人、该节点的正式标签。
 */
import type {PublishedPageCommandSource} from '@spark-appworks/spark-app'
import type {ExcelTargetPageChoice} from '@spark-appworks/spark-batch'
import type {PageCommandHost, PageServiceCapability} from '@spark-appworks/spark-component'
import {isDataViewKey,parseDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {createWorkflowRunSequence} from '@spark-appworks/spark-process'
import {isRecord} from '@spark-appworks/spark-utils'
import {captureBusinessFilePermission} from './business-file-permission'

/** 业务命令仅使用确认、选件和下载三种页面交互能力。 */
type Interaction = Pick<PageServiceCapability,'showConfirm'|'browseFiles'|'downloadFile'>

/** 只在原页面的一次用户交互内有效。 */
export type BusinessFileCall = Readonly<{
  /** 发布工具的所属应用。 */
  projectId:string
  /** 明确选行的原视图。 */
  business:DataView
  /** 原业务正式主键。 */
  rowId:string
  /** 宿主提供的确认及文件选择。 */
  ui:Interaction
  /** 只读已核对的发布配置。 */
  options(name:string):string
  /** 读取配置指定的业务字段并登记原行守卫。 */
  read(name:string):string
  /** 同步复核本次页面、执行域和读取过的字段。 */
  check():void
  /** 通过独立 DataView 再查当前人的许可。 */
  verify():Promise<void>
  /** 一次确认只允许派发一次。 */
  claim():void
}>

function declaration(rule:string, name:string, input:unknown) {
  if (!isRecord(input) || !['business.runWorkflow','business.verifyWorkflow','business.importExcel','business.verifyExcelImport','business.readExcelImport','business.exportReport','business.verifyReport','business.downloadReport'].includes(name)) return undefined
  const nodes:unknown = JSON.parse(rule)
  if (!Array.isArray(nodes)) return undefined
  const pending:unknown[] = nodes.slice()
  const matches: Array<Record<string,unknown>> = []
  while (pending.length) {
    const node = pending.pop()
    if (!isRecord(node)) continue
    if (Array.isArray(node['children'])) {
      for (const child of node['children']) pending.push(child)
    }
    const props = node['props']
    if (node['type'] !== 'r-button' || !isRecord(props) || props['action'] !== 'host-command' || props['command'] !== name) continue
    const fixed = props['input']
    if (isRecord(fixed) && Object.keys(fixed).length === Object.keys(input).length &&
      Object.entries(fixed).every(([key,value]) => typeof value === 'string' && !!value.trim() &&
        value === value.trim() && Object.hasOwn(input,key) && input[key] === value)) matches.push(fixed)
  }
  return matches.length === 1 ? matches[0] : undefined
}

function capture(source:PublishedPageCommandSource, fixed:Record<string,unknown>, signal:AbortSignal) {
  const {runtime,scenarioId} = source
  const generation = runtime.generation
  const options = (name:string) => {
    const value = fixed[name]
    if (typeof value !== 'string' || !value.trim() || !Object.hasOwn(fixed,name)) throw Error(`缺少文件动作声明 ${name}`)
    return value
  }
  const key = options('dataViewKey')
  const parsed = parseDataViewKey(key)
  if (!isDataViewKey(key) || parsed?.scope !== scenarioId || parsed.crossPage) throw Error('文件动作必须绑定当前主场景的完整视图键')
  const business = runtime.resolveView(key), row = business?.currentRow
  const pk = business?.effectivePkFields[0]
  if (!business || !row || !pk || business.effectivePkFields.length !== 1 || business.dataTable?.resourceType !== 'database-table'
    || business.dataTable.modelBinding?.modelName !== parsed.tableName || business.dataSet?.scenarioId !== scenarioId) {
    throw Error('未选中唯一的正式业务行')
  }
  const rowId = business.getPkKey(row)
  if (typeof rowId !== 'string' || !rowId.trim() || row[pk] !== rowId) throw Error('文件动作缺少原行正式键')
  const checks = [business.captureReadRow(row,[pk])]
  const permission = captureBusinessFilePermission({
    projectId:source.projectId, nodeId:source.nodeId, scenarioId, tagId:options('tagId'),
    check() {
      source.readRule()
      if (signal.aborted || runtime.generation !== generation || runtime.resolveView(key) !== business ||
        business.currentRow !== row || !business.currentRowExplicit || business.getPkKey(row) !== rowId ||
        business.hasEditingChanges() || business.dirtyTracking.hasPendingChanges() || business.hasUnconfirmedSave) {
        throw Error('业务行已变化、未明确选择或存在未确认编辑')
      }
      for (const guard of checks) guard()
    },
  })
  permission.check()
  const read = (name:string) => {
    const field = options(name)
    const original = business.captureReadRow(row,[field])
    original()
    const value = row[field]
    if (typeof value !== 'string' || !value.trim()) throw Error(`缺少原查询业务字段 ${field}`)
    checks.push(()=>{original();if(row[field] !== value)throw Error('业务输入已变化')})
    return value
  }
  return {projectId:source.projectId, rowId, business, options, read, check:permission.check,
    async verify() {
      permission.check()
      await source.verifyEntry()
      permission.check()
      await permission.verify()
    },
  }
}

/** 每个已发布页面实例独占一份派发记录。重开时不自动重发，验件仍需独立获准。 */
export function createBusinessFileHost(source:PublishedPageCommandSource, interaction:()=>Interaction & Pick<PageServiceCapability,'showPrompt'>):PageCommandHost {
  const claimed = new Set<string>()
  // 只在本页面保留同步返回的事件。未取得原行回执的派发始终留在 claimed。
  const sequences = new Map<string,ReturnType<typeof createWorkflowRunSequence>>()
  let busy = false
  return {
    runtime:source.runtime,
    assertCurrent() {source.readRule()},
    supportsCommand(name,input) {
      return !!declaration(source.readRule(),name,input)
    },
    async invoke(name,input,signal) {
      const fixed = declaration(source.readRule(),name,input)
      if (!fixed || busy) throw Error('未找到唯一的已发布文件动作或原操作尚未结束')
      const call = capture(source,fixed,signal)
      const workflow=name==='business.runWorkflow'||name==='business.verifyWorkflow'
      const field=workflow?'definitionId':name==='business.readExcelImport'?'logField':
        (name==='business.importExcel'||name==='business.verifyExcelImport')?'schemeId':'reportId'
      const id = JSON.stringify([name,call.business.dataSet?.scenarioId,call.business.dataTable?.modelBinding?.modelId,
        call.rowId,call.options(field)])
      if (claimed.has(id)) throw Error('原文件操作已确认或结果待核，禁止重发')
      const claim = () => {
        call.check()
        if (claimed.has(id)) throw Error('原操作不得重发')
        claimed.add(id)
      }
      busy = true
      try {
        const request = {...call,ui:interaction(),claim}
        if (workflow) {
          const {executeBusinessWorkflow,verifyBusinessWorkflow}=await import('../structured-config/workflow-definition/business-run')
          if (Object.hasOwn(fixed,'instanceField')) {
            const lookup=fixed['lookup']
            if (name!=='business.verifyWorkflow'||(lookup!=='instance'&&lookup!=='event-instance')||Object.hasOwn(fixed,'executionField')) {
              throw Error('流程核对必须指定唯一定位方式')
            }
            return await verifyBusinessWorkflow(request,{lookup,instanceId:call.read('instanceField')})
          }
          if (name==='business.runWorkflow') {
            if (Object.hasOwn(fixed,'lookup')||Object.hasOwn(fixed,'executionField')) throw Error('正式运行不能指定已有执行或复核方式')
            const event=Object.hasOwn(fixed,'eventField')?{field:call.options('eventField'),key:call.read('eventField')}:null
            const sequence=sequences.get(id)??createWorkflowRunSequence()
            return await executeBusinessWorkflow(request,{event,sequence,recorded(){
              sequences.set(id,sequence)
              claimed.delete(id)
            }})
          }
          if (Object.hasOwn(fixed,'lookup')) {
            const lookup=call.options('lookup')
            if (lookup==='step'||lookup==='event-step') return await verifyBusinessWorkflow(request,{lookup,stepId:call.read('executionField')})
            if (lookup==='history') return await verifyBusinessWorkflow(request,{lookup,executionId:call.read('executionField')})
            if (lookup!=='event'||Object.hasOwn(fixed,'executionField')) throw Error('流程核对必须指定唯一定位方式')
            return await verifyBusinessWorkflow(request,{lookup:'event'})
          }
          return await verifyBusinessWorkflow(request,{lookup:'execution',executionId:call.read('executionField')})
        }
        const choosePage:ExcelTargetPageChoice=async({visibleTotal,pageSize,pageCount})=>{
          await call.verify()
          const value=await request.ui.showPrompt(
            `本人可见同批目标 ${visibleTotal} 条，每页 ${pageSize} 条。按目标主键排序，与原件行序无关。请输入 1 至 ${pageCount} 的页码。`,
            '核对导入目标',{defaultValue:'1'})
          call.check()
          if (value===null) throw Error('已取消目标核对')
          if (!/^[1-9]\d*$/.test(value)) throw Error('目标页码必须是正整数')
          await call.verify()
          return Number(value)
        }
        if (name === 'business.readExcelImport') {
          const {inspectBusinessImport} = await import('../semi-structured/excel-import/catalog/import-ledger')
          const logField = call.options('logField')
          call.read('logField')
          await call.verify()
          const result = await inspectBusinessImport({view:call.business,logField,assertCurrent:call.check,choosePage})
          await call.verify()
          call.check()
          return result
        }
        if (name === 'business.importExcel' || name === 'business.verifyExcelImport') {
          const {importBusinessWorkbook} = await import('../semi-structured/excel-import/business-import')
          const logField=Object.hasOwn(fixed,'logField')?call.options('logField'):null
          const mode=Object.hasOwn(fixed,'importMode')?call.options('importMode'):'scheme'
          if (mode!=='scheme' && mode!=='snapshot') throw Error('未识别的导入模式')
          if (mode==='snapshot' && (Object.hasOwn(fixed,'paramsField')||Object.hasOwn(fixed,'valuesField'))) {
            throw Error('即时配置不接受运行参数或外部值')
          }
          const exact=Object.hasOwn(fixed,'targetKeyField')
          const scoped=Object.hasOwn(fixed,'targetViewKey')||Object.hasOwn(fixed,'targetLogField')
          if (exact&&(!scoped||name!=='business.verifyExcelImport')) throw Error('指定目标键只适用于原批次独立目标复核')
          const target=scoped?{...captureImportTarget(source,request,exact?call.read('targetKeyField'):null),
            choosePage:name==='business.verifyExcelImport' ? choosePage : null}:null
          if (logField && target) throw Error('不能同时绑定原行和独立目标视图')
          const binding=logField===null?{logField,targetView:target}:{logField,targetView:null}
          const sourceNodeId=Object.hasOwn(fixed,'sourceNodeId')?call.options('sourceNodeId'):null
          if (sourceNodeId!==null) {
            if (name!=='business.verifyExcelImport'||!(logField||target)) throw Error('复查原件必须指定导入目标')
            if (target && !exact) {
              await call.verify()
              const value=await request.ui.showPrompt('按原件明细顺序每页 20 条，空行不计。请输入从 1 开始的页码。','核对原件明细',{defaultValue:'1'})
              call.check()
              if (value===null) throw Error('已取消原件明细核对')
              if (!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(Number(value))) throw Error('原件明细页码必须是正整数')
              return await importBusinessWorkbook(request,{kind:'source-page',mode,
                binding:{logField:null,targetView:target},page:Number(value),sourceNodeId})
            }
          }
          if (name==='business.verifyExcelImport') return await importBusinessWorkbook(request,{kind:'verify',mode,binding,sourceNodeId})
          return await importBusinessWorkbook(request,{kind:'import',mode,binding})
        }
        const {deliverBusinessReport} = await import('../integration/report/business-output')
        return await deliverBusinessReport(request,name === 'business.downloadReport' ? 'download' : name === 'business.verifyReport' ? 'verify' : 'export')
      } finally {busy = false}
    },
  }
}

/** 参数行无需冒充导入目标。只从本次场景的正式绑定选取获准的业务输出。 */
function captureImportTarget(source:PublishedPageCommandSource,call:BusinessFileCall,targetKey:string|null) {
  const key=call.options('targetViewKey'),logField=call.options('targetLogField')
  const parsed=parseDataViewKey(key)
  if (!isDataViewKey(key)||parsed?.scope!==source.scenarioId||parsed.crossPage||logField.toLowerCase().startsWith('lingma_sys_')) {
    throw Error('导入目标必须是当前主场景的正式视图和业务日志字段')
  }
  const view=source.runtime.resolveView(key)
  if (!view||view.dataSet!==call.business.dataSet||view.dataTable?.resourceType!=='database-table'||
      view.dataTable.modelBinding?.modelName!==parsed.tableName) throw Error('导入目标未登记')
  const assertCurrent=()=>{
    call.check()
    if (source.runtime.resolveView(key)!==view||view.destroyed||view.hasEditingChanges()||
        view.dirtyTracking.hasPendingChanges()||view.hasUnconfirmedSave) throw Error('目标业务视图已变化或存在未决编辑')
  }
  assertCurrent()
  return {view,logField,targetKey,assertCurrent}
}
