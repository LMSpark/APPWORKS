/**
 * @module @spark-appworks/spark-numbering:initialization-plan
 * 职责：从当前已保存主/节点视图读取初始化命令的完整目标与循环范围。
 * 边界：不改设计、不查询组合、不存草稿；显示标题不替代可执行规则JSON。
 * AI用途：初始化入口和资源目标读取器共用，拒绝新增、修改及未知结果。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {RequestState,type DataSet,type DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {codeNodeTypeLabel, takeCodeSegmentNumber} from './node-type'

/** 已保存分段的正式标识、次序、标签、解析规则和原始规则文本。 */
export type InitializationNode=Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id:string;
  /** 节点在编码规则中的序号。 */
  number:number;
  /** 展示给使用者的名称，独立于关联键。 */
  label:string;
  /** 决定该节点如何参与编码的规则。 */
  rule:Readonly<Record<string,unknown>>;
  /** 供核对编码节点的原始记录。 */
  raw:string
}>
/** 锁定应用、设计、顺序号节点、格式、增量与循环列的初始化基线，签名用于复核目标。 */
export type CodeInitializationPlan=Readonly<{
  /** 定位本次初始化涉及的编码定义。 */
  codeId:string;
  /** 定位本次操作所属应用的正式标识。 */
  applicationId:string;
    /** 标识当前编码或流程图中的目标节点。 */
    nodeId:string;
    /** 用于生成编码的格式声明。 */
    format:string;
    /** 每次生成后使用的递增步长。 */
    increment:number;
    /** 决定循环计数范围的列集合。 */
    loopColumns:readonly string[];
    /** 当前规则或流程涉及的节点集合。 */
    nodes:readonly InitializationNode[];
    /** 用于核对两次输入或编码规则是否一致的签名。 */
    signature:string
  }>
/** @param view 原正式节点视图。 @returns 获准读取并按段号排序的保存规则。 */
export function readInitializationNodes(view:DataView):InitializationNode[]{
  if(!view.isCompleteResult())throw new Error('编码初始化节点尚未完整读取')
  const numbers=new Set<number>()
  return view.rows.map(row=>{
    const read=(field:string):unknown=>{if(view.fieldAccess(row,field).read!=='visible')throw new Error('编码初始化节点字段不可读');return row[field]}
    const id=view.getPkKey(row),storedNumber=read('NodeNo'),type=read('NodeType'),raw=read('CodeNodeDesignJson')
    const number=takeCodeSegmentNumber(storedNumber,numbers)
    if(typeof id!=='string'||!id||typeof raw!=='string')throw new Error('编码初始化节点身份或规则无效')
    const rule:unknown=raw?parseJsonValue(raw):{}
    if(!isRecord(rule))throw new Error('编码初始化节点规则须为JSON对象')
    const label=view.dataSet?codeNodeTypeLabel(view.dataSet,type):''
    if(!label)throw new Error('编码初始化节点类型无法解析')
    return {id,number,label,rule,raw}
  }).sort((left,right)=>left.number-right.number)
}
/** @param dataSet 当前编辑器同一运行空间。 @returns 已保存初始化目标；不以临时草稿调用后端。 */
export function getCodeInitializationPlan(dataSet:DataSet):CodeInitializationPlan {
  const main=dataSet.getView('Base_CodeDesign'),nodes=dataSet.getView('Base_CodeNodeDesign'),row=main?.currentRow
  if(dataSet.destroyed||!main||!nodes||!row||main.rows.length!==1||main.requestState!==RequestState.Loaded||nodes.requestState!==RequestState.Loaded)throw new Error('编码初始化尚未读取唯一设计')
  if([main,nodes].some(view=>view.hasUnconfirmedSave||view.mutating||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()))throw new Error('请先保存当前编码设计及分段修改，再设置编码初始值')
  if(!main.isCompleteResult(1))throw new Error('编码初始化主定义未完整读取')
  const read=(field:string):unknown=>{if(main.fieldAccess(row,field).read!=='visible')throw new Error('编码初始化主记录字段不可读');return row[field]}
  const codeId=main.getPkKey(row),applicationId=read('AppID'),businessTable=read('BusTableRowid')
  if(typeof codeId!=='string'||!codeId||typeof applicationId!=='string'||applicationId!==main.queryContext['applicationId']||codeId!==main.queryContext['codeDesignId'])throw new Error('编码初始化目标身份已改变')
  for(const node of nodes.rows)if(nodes.fieldAccess(node,'CodeDesignID').read!=='visible'||node['CodeDesignID']!==codeId)throw new Error('初始化节点不属于当前设计')
  const definitions=readInitializationNodes(nodes)
  const [sequence,other]=definitions.filter(node=>node.label==='顺序号串')
  if(other)throw new Error('存在多个顺序号串，不能唯一确定初始化目标')
  if(!sequence)throw new Error('分段设计中必须包含顺序号串')
  const integer=(field:string):number=>{const value=sequence.rule[field];return typeof value==='number'||typeof value==='string'&&value.trim()!==''?Number(value):Number.NaN}
  const format=sequence.rule['Format'],increment=integer('Incre'),start=integer('StartNo'),end=integer('EndNo')
  if(typeof format!=='string'||!format.trim()||!Number.isSafeInteger(increment)||increment===0||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end>sequence.number)throw new Error('顺序号串格式、增量或循环范围无效')
  const loopColumns=definitions.filter(node=>node.number>=start&&node.number<=end).map(node=>String(node.number))
  if(!loopColumns.length)throw new Error('顺序号串没有可用的循环前段')
  return {codeId,applicationId,nodeId:sequence.id,format:format.trim(),increment,loopColumns,nodes:definitions,
    signature:JSON.stringify([codeId,applicationId,businessTable,definitions])}
}
