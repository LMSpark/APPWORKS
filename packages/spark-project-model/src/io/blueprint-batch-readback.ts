/**
 * @module @spark-appworks/spark-project-model:io/blueprint-batch-readback
 * 职责：按原蓝图命令和当前获准的整树视图核对每个新增、修改目标。
 * 边界：回读相符不能代替原保存回执。结果不带业务行、字段值或查询凭据。
 * AI用途：让策划人按原对象查明待核项，禁止按结果顺序或更新总数分配成功。
 */
import type {DataRow,DataView} from '@spark-appworks/spark-data'
import type {ProjectBlueprintRecordPatch} from './project-blueprint-record-store'

/** 已捕获的单个节点命令。节点身份和原父键来自派发前的正式工作区。 */
export type BlueprintBatchTarget=Readonly<{
  /** 仅承接新增与既有节点更新。 */
  kind:'create'|'update'
  /** 稳定的蓝图节点键。 */
  nodeId:string
  /** 原批指定的父节点，不能按新树的位置推测。 */
  parentNodeId:string
  /** 本次实际提交的字段，不能替换为当前编辑值。 */
  fields:ProjectBlueprintRecordPatch & Readonly<{
    /** 显式新增时保留原提交的稳定行键。 */
    rowid?:string
    /** 新增的项目键必须与本次查询一致。 */
    SysId?:string
  }>
}>

/** 原保存回执是否已与整批新增、更新及删除数相符。 */
type Receipt='accepted'|'unconfirmed'
/** 仅对照原命令中的一个目标，不披露查询返回的行值。 */
type Item=Pick<BlueprintBatchTarget,'nodeId'|'kind'> & Readonly<{
  /** 只说明当前查询与原提交的对应情况。缺行也可能由读取范围变化引起。 */
  state:'matched'|'missing'|'duplicate'|'identity'|'unreadable'|'different'
}>

/** 按原命令顺序冻结的结果，单项相符与整批可交付分别判定。 */
export type BlueprintBatchReadback=Readonly<{
  /** 当前蓝图所属应用。 */
  projectId:string
  /** 原保存回执，核验过程不替代服务裁决。 */
  receipt:Receipt
  /** 仅原批回执成立且所有正式目标可读并相符时成立。 */
  complete:boolean
  /** 每个新增和更新各有一项，不返回业务字段。 */
  items:readonly Item[]
}>

/** 仅依赖本次查询及逐行可读证明，无保存或重新派发能力。 */
type Query=Pick<DataView,'rows'|'isCompleteResult'|'getPkKey'|'fieldAccess'|'captureReadResult'|'captureReadRow'>
/** 按原应用提交的命令和正式回执核对同一批视图结果。 */
type BatchInput=Readonly<{
  /** 原批归属的应用。 */
  projectId:string
  /** 刚完成整树查询的同一个正式视图。 */
  view:Query
  /** 原命令中的全部对象。 */
  targets:readonly BlueprintBatchTarget[]
  /** 按保存结果与原批新增、修改数核对后的回执状态。 */
  receipt:Receipt
}>

/** 排序等数字字段可以按服务器十进制文本回读。标识、绑定和名称均须精确匹配。 */
function matchesField(field:string,value:unknown,actual:unknown):boolean {
  if(Object.is(value,actual))return true
  if(!['FunOrderValue','NavigationType','IsShowAtNav','BeginGroup','IsShowChildItem','DifficultyFactor','Manhour','Number','Sum','Total'].includes(field))return false
  const number=typeof value==='number'?value:actual
  const text=typeof value==='string'?value:actual
  return typeof number==='number'&&Number.isFinite(number)&&typeof text==='string'&&String(number)===text
}

function formalKey(value:string):boolean {
  return typeof value==='string'&&value.length>0&&value===value.trim()
}

/** 按正式行键建立一次索引，逐目标复核原查询权限，不复制同名字段或借其他节点确认。 */
export function readBlueprintBatch(input:BatchInput):BlueprintBatchReadback {
  const {projectId,view,targets,receipt}=input
  if(!formalKey(projectId)||!targets.length||!view.isCompleteResult())throw Error('蓝图批次缺少项目、原命令或完整回读')
  const check=view.captureReadResult()
  const keys=new Set<string>()
  for(const item of targets){
    if(!formalKey(item.nodeId)||!formalKey(item.parentNodeId)||!Object.keys(item.fields).length)throw Error('蓝图批次缺少原节点、父键或提交字段')
    if(keys.has(item.nodeId))throw Error('蓝图批次原目标重复')
    keys.add(item.nodeId)
  }
  const byId=new Map<string,DataRow|null>()
  for(const row of view.rows){
    if(view.fieldAccess(row,'rowid').read!=='visible')throw Error('蓝图批次无法核对原行键')
    const id=row['rowid']
    if(typeof id==='string'&&keys.has(id))byId.set(id,byId.has(id)?null:row)
  }
  const proofs:Array<()=>void>=[]
  function compare(target:BlueprintBatchTarget):Item['state'] {
    const row=byId.get(target.nodeId)
    if(row===undefined)return 'missing'
    if(row===null)return 'duplicate'
    const fields=[...new Set(['rowid','SysId','prowid',...Object.keys(target.fields)])]
    if(fields.some(field=>!Object.hasOwn(row,field)||view.fieldAccess(row,field).read!=='visible'))return 'unreadable'
    if(view.getPkKey(row)!==target.nodeId||row['SysId']!==projectId||row['prowid']!==target.parentNodeId)return 'identity'
    if(Object.entries(target.fields).some(([field,value])=>!matchesField(field,value,row[field])))return 'different'
    try{proofs.push(view.captureReadRow(row,fields))}catch{return 'unreadable'}
    return 'matched'
  }
  const items=Object.freeze(targets.map(target=>Object.freeze({nodeId:target.nodeId,kind:target.kind,state:compare(target)})))
  for(const proof of proofs)proof()
  check()
  return Object.freeze({projectId,receipt,items,complete:receipt==='accepted'&&items.every(item=>item.state==='matched')})
}
