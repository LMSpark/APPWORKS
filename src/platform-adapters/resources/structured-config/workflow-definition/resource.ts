/**
 * @module app:lowcode/resources/structured-config/workflow-definition/resource
 */
import type {DataSet,DataView,DataRow} from '@spark-appworks/spark-data'
import {lowcodeApi} from '../../../lowcode-http'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'

export class LowcodeWorkflowDefinition {
  static readonly navigationScenarioId = '5E9676B1E38860B023921F48FB4370DE'
  static readonly designScenarioId = '0DD8D28D462F51C5790AA6FBFAE39366'
  static readonly catalogMetaName = 'Base_WorkflowDefinition'

  /** 按已确认的原定义核本次目录投影。后续编辑覆盖不参与回读，也不证明调度已采用该版本。 */
  static assertCatalogReadback(catalog:DataView, editor:DataView, confirmed:DataRow): void {
    const id=editor.getPkKey(confirmed)
    if(typeof id!=='string'||!id.trim()||editor.queryContext['definitionId']!==id||catalog.dataTable!==editor.dataTable||catalog===editor)
      throw Error('工作流目录与原定义不属于同一目标')
    const matches=catalog.rows.filter(row=>catalog.getPkKey(row)===id),current=matches[0]
    if(!current||matches.length!==1)throw Error('目录未返回唯一的原工作流定义')
    const fields=editor.queryConfig.fields
    if(!fields?.includes('rowid')||!fields.includes('version'))throw Error('缺少工作流定义键或版本字段')
    if(editor.rows[0]!==confirmed||fields.some(field=>editor.fieldAccess(confirmed,field).read!=='visible'))
      throw Error('原定义已变化或字段不可读')
    catalog.captureReadRow(current,fields)()
    if(confirmed['version']===undefined||confirmed['version']===null||String(confirmed['version']).trim()==='')throw Error('原工作流版本缺失')
    if(fields.some(field=>Object.hasOwn(confirmed,field)!==Object.hasOwn(current,field)||!Object.is(confirmed[field],current[field])))
      throw Error('目录版本或配置与已确认的工作流定义不一致')
  }

  static async loadCatalog(scenarioId: string): Promise<DataSet> {
    if (scenarioId !== this.navigationScenarioId) throw new Error('工作流目录场景身份不匹配')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }

  static async loadEditor(scenarioId: string): Promise<DataSet> {
    if (scenarioId !== this.designScenarioId) throw new Error('工作流设计场景身份不匹配')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }
}
