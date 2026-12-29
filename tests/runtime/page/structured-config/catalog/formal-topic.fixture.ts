import type {ApiBackend} from '../../api-provider/api-provider.fixture'
import workflow from '../../../../../config/pages/structured-config/workflow-catalog/pagedata.json?raw'
import excel from '../../../../../config/pages/semi-structured/excel-import-catalog/pagedata.json?raw'
import pdf from '../../../../../config/pages/semi-structured/pdf-inspect-catalog/pagedata.json?raw'
import json from '../../../../../config/pages/semi-structured/json-data/pagedata.json?raw'
import {buildFormalModels} from './structured-config-catalog.fixture'
export const WORKFLOW = '5E9676B1E38860B023921F48FB4370DE', EXCEL = '36B01771C627B9BF5CD493DC75B996A1', PDF = 'A2D63AB2AAEF156E7727094A23AEA433'
export const topicTexts: Record<string, string> = {[WORKFLOW]: workflow, [EXCEL]: excel, [PDF]: pdf, FFDEF2AED3E19A38C0FCDDC748CF939B: json}
type TopicConfig = {tables: Record<string, {modelBinding?: {modelId: string; modelName: string}; views: Record<string, {queryConfig: {fields: string[]}}>}>}
export function topicModels(scenarioId: string) {
  const config = JSON.parse(topicTexts[scenarioId]!) as TopicConfig
  return Object.values(config.tables).flatMap(table => {
    const binding=table.modelBinding
    if(!binding)return []
    const name=binding.modelName
    const fields = [...new Set(Object.values(table.views).flatMap(view => view.queryConfig.fields))]
    if(name==='Base_TblField')fields.push('tblid')
    const key = name === 'Base_FileInspectConfig' ? 'id' : name === 'Base_UserInfo' ? 'ID' : name === '_base_dbInfo' ? 'Id' : 'rowid'
    return buildFormalModels({[name]: fields}).map(model => ({...model, id: binding.modelId, primaryKey: key,
      fields: model.fields.map(field => ({...field, modelId: binding.modelId, primaryKey: field.name === key,...(name==='Base_FileInspectConfig'&&field.name==='enabled'?{type:'INT'}:{}),...(name==='Base_Import_solution'&&field.name==='transform_enabled'?{type:'tinyint'}:{}),...(name==='Base_TblField'&&field.name==='tblid'?{output:false}:{})}))}))
  })
}

/** 当前事件和历史事件共用正式订单目录。版本由各用例指定，运行实例单独提供。 */
export function workflowOrderDefinition(records:ApiBackend['records'],appId:string,version:string) {
  const definition=records['Base_WorkflowDefinition']![0]!
  Object.assign(definition,{version,sysid:appId,dbName:'physical_db',tblName:'Orders',tblid:'T1',activeType:'table',tableOperate:'edit',filter:''})
  records['_base_dbInfo']=[{Id:'D1',Name:'physical_db'}]
  records['Base_WorkflowNodeDefinition']=[{rowid:'N2',workflow_id:'W1',position_type:0}]
  return definition
}

/** 生成原行起点、同值备注与后继候选。派发和迟到时机由宿主用例控制。 */
export function workflowEventRecords(mode:string) {
  const original={order_id:mode==='event-other-row'?'O2':'O1',source_log:mode==='event-other-field'?'L1':'L2',note:'L2'}
  const entry={rowid:'S2',workflow_instance_id:'I1',node_id:'N2',status:'SUCCESS',
    input_params:JSON.stringify({N2:[original]}),output_params:JSON.stringify([original])}
  const executions=[entry,{...entry,rowid:'S1',workflow_instance_id:'I2',input_params:JSON.stringify({N2:[{order_id:'O1',source_log:'L1'}]})},
    {...entry,rowid:'S3',node_id:'N3'}]
  const duplicate=()=>executions.push({...entry,rowid:'S4',workflow_instance_id:'I4'})
  if (mode.startsWith('tracked')&&mode!=='tracked-existing') executions.splice(0)
  if (mode==='event-text'||mode==='event-truncated'||mode==='tracked-text') {
    const other={order_id:'O1',source_log:'L1',note:'L2'}
    for (let i=0;i<(mode==='event-truncated'?21:2);i++) executions.unshift({...entry,rowid:`X${i}`,workflow_instance_id:`OTHER${i}`,
      input_params:JSON.stringify({N2:[other]}),output_params:JSON.stringify([other])})
  }
  if (mode==='event-duplicate') duplicate()
  if (mode==='event-gone') executions.shift()
  return {original,entry,executions,duplicate}
}
