/**
 * @module app:lowcode/resources/structured-config/workflow-definition/resource
 * 职责：按正式场景加载工作流目录和设计，核对生命周期变更前的原定义及保存后的目录投影。
 * 边界：目录与编辑视图独立核对原键、版本和字段，调度采用情况另行验证。
 * AI用途：变更状态或版本前复读正式定义，保存后按原键核对目录与编辑结果。
 */
import {RequestState,withQueryView,type DataSet,type DataView,type DataRow} from '@spark-appworks/spark-data'
import {workflowHistoryScenario} from '../../shared/record-sources'
import {captureWorkflowInFlight} from './instance'
import {lowcodeApi} from '../../../lowcode-http'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'

/** 工作流定义静态入口，加载目录和设计并核对原定义版本，无需构造实例。 */
export class LowcodeWorkflowDefinition {
  /** 目录入口引用的导航场景标识。 */
  static readonly navigationScenarioId = workflowHistoryScenario
  /** 承载配置设计数据的场景身份。 */
  static readonly designScenarioId = '0DD8D28D462F51C5790AA6FBFAE39366'
  /** 装配资源目录时使用的正式模型名。 */
  static readonly catalogMetaName = 'Base_WorkflowDefinition'

  /** 按已确认的原定义核本次目录投影。后续编辑覆盖不参与回读，也不证明调度已采用该版本。 */
  private static assertCatalogReadback(catalog:DataView, editor:DataView, confirmed:DataRow): void {
    const id=editor.getPkKey(confirmed)
    if(typeof id!=='string'||!id.trim()||editor.queryContext['definitionId']!==id||catalog.dataTable!==editor.dataTable||catalog===editor)
      throw Error('工作流目录与原定义不属于同一目标')
    const matches=catalog.rows.filter(row=>catalog.getPkKey(row)===id),current=matches[0]
    if(!current||matches.length!==1)throw Error('目录未返回唯一的原工作流定义')
    const fields=editor.queryConfig.fields
    if(!fields?.includes('rowid')||!fields.includes('version'))throw Error('缺少工作流定义键或版本字段')
    const original=editor.rows[0]
    if(!original||editor.rows.length!==1||editor.getPkKey(original)!==id||fields.some(field=>editor.fieldAccess(original,field).read!=='visible'||Object.hasOwn(confirmed,field)!==Object.hasOwn(original,field)||!Object.is(confirmed[field],original[field])))
      throw Error('原定义已变化或字段不可读')
    catalog.captureReadRow(current,fields)()
    if(confirmed['version']===undefined||confirmed['version']===null||String(confirmed['version']).trim()==='')throw Error('原工作流版本缺失')
    if(fields.some(field=>Object.hasOwn(confirmed,field)!==Object.hasOwn(current,field)||!Object.is(confirmed[field],current[field])))
      throw Error('目录版本或配置与已确认的工作流定义不一致')
  }

  /** 仅在变更状态或版本时复核编辑依据。临时查询不覆盖草稿，也不替代服务端条件写入。 */
  static async prepareLifecycle(editor:DataView,id:string,status:DataView|undefined|null){
    const row=editor.rows[0],fields=editor.queryConfig.fields
    if(!row||!fields||!['rowid','version','status'].every(key=>fields.includes(key)))throw Error('缺少定义或状态版本字段')
    const draft=editor.getEditingRow(id)??row
    const snapshot=fields.map(key=>draft[key])
    const checkDraft=()=>{
      const current=editor.getEditingRow(id)??row
      if(editor.rows[0]!==row||editor.queryContext['definitionId']!==id||fields.some((key,i)=>!Object.is(snapshot[i],current[key])))
        throw Error('编辑目标或草稿已变化')
    }
    if(['status','version'].every(key=>Object.is(row[key],draft[key])))return {check:checkDraft,verifyRuns:undefined}
    // 取消编辑会按查询基线重建行。保留本次查询凭据，再逐字段对照独立读取的原行。
    const checkResult=editor.captureReadResult()
    const checkRow=()=>{
      checkResult()
      if(fields.some(key=>editor.fieldAccess(row,key).read!=='visible'))throw Error('原定义字段不可读')
    }
    checkRow()
    if(!status||status.dataSet!==editor.dataSet||![row,draft].every(item=>/^[1-9][0-9]*$/.test(String(item['version']??''))))throw Error('缺少状态目录或定义版本')
    const code=draft['status'],option=this.statusOption(status,code)
    const keys=['rowid','val','txt'],checkOption=status.captureReadRow(option,keys)
    const check=()=>{
      checkDraft();checkRow();checkOption()
      if(this.statusOption(status,code)!==option)throw Error('当前状态选项已变化')
    }
    await withQueryView(status,'workflowStatusCheck',async fresh=>{
      await fresh.refresh();check()
      const current=this.statusOption(fresh,code)
      if(keys.some(key=>!Object.is(option[key],current[key])))throw Error('状态选项已变化，请重新打开定义')
    })
    await withQueryView(editor,'workflowDefinitionCheck',async fresh=>{
      fresh.queryConfig={...fresh.queryConfig,allPages:true}
      await fresh.refresh();check()
      const current=fresh.rows[0]
      if(fresh.loadingError||fresh.requestState!==RequestState.Loaded||!fresh.isCompleteResult(1)||
        !current||fresh.getPkKey(current)!==id||fresh.queryContext['definitionId']!==id)throw Error('未读到唯一的原工作流定义')
      fresh.captureReadRow(current,fields)()
      if(fields.some(key=>Object.hasOwn(row,key)!==Object.hasOwn(current,key)||!Object.is(row[key],current[key])))
        throw Error('原定义版本、状态或配置已变化，请重新打开定义')
      if(fresh.editActionState(current)!=='enabled'||fields.some(key=>!Object.is(row[key],draft[key])&&fresh.fieldAccess(current,key).write!=='allowed'))
        throw Error('当前查询不允许修改定义或目标字段')
    })
    const inspect = captureWorkflowInFlight(editor,id)
    await inspect(check,'before-save')
    return {check,verifyRuns:(current:()=>void)=>inspect(current,'after-save')}
  }

  /** 按选择器的字符串值匹配，保留原生值与正式键，拒绝同码歧义。 */
  static statusOption(view:DataView,code:unknown):DataRow{
    if(view.loadingError||view.requestState!==RequestState.Loaded||!view.isCompleteResult()||
      (typeof code!=='string'&&typeof code!=='number')||!String(code).trim())throw Error('状态目录不完整或未选择有效状态')
    const matches=view.rows.filter(item=>{
      view.captureReadRow(item,['val'])()
      const value=item['val']
      return (typeof value==='number'||typeof value==='string')&&String(value)===String(code)
    })
    const option=matches[0]
    if(!option||matches.length!==1)throw Error('状态选项不存在或不唯一')
    view.captureReadRow(option,['rowid','txt'])()
    if(!String(option['rowid']??'').trim()||typeof option['txt']!=='string'||!option['txt'].trim())throw Error('状态选项缺少身份或名称')
    return option
  }

  /** 保存已确认时固定可见投影。只在当前编辑视图核对原次结果，不持有行凭据或后续草稿。 */
  static captureCatalogReadback(editor:DataView,id:string):((catalog:DataView)=>void)|undefined{
    const row=editor.rows[0],fields=editor.queryConfig.fields?.slice()
    if(!row||editor.rows.length!==1||editor.getPkKey(row)!==id||editor.queryContext['definitionId']!==id||
      !fields?.includes('rowid')||!fields.includes('version')||fields.some(key=>editor.fieldAccess(row,key).read!=='visible'))return undefined
    const confirmed:DataRow={}
    for(const key of fields){
      if(!Object.hasOwn(row,key))continue
      const value=row[key]
      if(value!==null&&typeof value==='object')return undefined
      confirmed[key]=value
    }
    return catalog=>{
      const current=editor.queryConfig.fields
      if(current?.length!==fields.length||fields.some(key=>!current.includes(key)))throw Error('原工作流定义字段已变化')
      this.assertCatalogReadback(catalog,editor,confirmed)
    }
  }

  /** 按当前执行域装载可读取的资源目录。 */
  static async loadCatalog(scenarioId: string): Promise<DataSet> {
    if (scenarioId !== this.navigationScenarioId) throw new Error('工作流目录场景身份不匹配')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }

  /** 按目标目录项装配编辑工作区。 */
  static async loadEditor(scenarioId: string): Promise<DataSet> {
    if (scenarioId !== this.designScenarioId) throw new Error('工作流设计场景身份不匹配')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }
}
