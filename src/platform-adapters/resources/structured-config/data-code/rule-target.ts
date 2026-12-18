/**
 * @module app:lowcode/resources/structured-config/data-code/rule-target
 * 职责：核对编码主定义和分段归属，读取原主视图当前生效的业务表标识。
 * 边界：仅检查原视图，不发起查询、复制草稿或更改权限。
 * AI用途：打开规则和后续操作时重核应用、设计与分段，避免引用旧业务表。
 */
import {RequestState,type DataSet} from '@spark-appworks/spark-data'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'

/** @param dataSet 当前编码设计实例。 @param nodeId 本次规则节点。 @returns 已核身份与可读性的当前有效业务表ID。 */
export function readCodeRuleBusinessTable(dataSet:DataSet,nodeId:string|number):string{
  const main=dataSet.getView('Base_CodeDesign'),nodes=dataSet.getView('Base_CodeNodeDesign'),owner=main?.currentRow
  if(dataSet.destroyed||dataSet.scenarioId!==getSystemScenarioResource('dataCodeEditor').scenarioId||!main||!nodes||!owner||main.rows.length!==1
    ||main.dataTable?.modelBinding?.modelName!=='Base_CodeDesign'||nodes.dataTable?.modelBinding?.modelName!=='Base_CodeNodeDesign')throw new Error('编码规则所属设计已改变')
  if([main,nodes].some(view=>view.hasUnconfirmedSave||view.mutating||view.requestState!==RequestState.Loaded))throw new Error('编码规则目标正在读取、保存或结果未确认')
  const id=main.getPkKey(owner),node=nodes.rows.find(row=>nodes.getPkKey(row)===nodeId)
  if(id===undefined||!node||main.fieldAccess(owner,'AppID').read!=='visible'||main.fieldAccess(owner,'BusTableRowid').read!=='visible'
    ||nodes.fieldAccess(node,'CodeDesignID').read!=='visible')throw new Error('编码规则身份或业务表不可读')
  const effective=main.getEditingRow(id)??owner,applicationId=effective['AppID'],tableId=effective['BusTableRowid']
  if(applicationId!==owner['AppID']||applicationId!==main.queryContext['applicationId']||id!==main.queryContext['codeDesignId']
    ||(nodes.getEditingRow(nodeId)??node)['CodeDesignID']!==id)throw new Error('编码规则所属设计已改变')
  if(typeof tableId!=='string'||!tableId.trim())throw new Error('当前设计未选择业务表')
  return tableId.trim()
}
