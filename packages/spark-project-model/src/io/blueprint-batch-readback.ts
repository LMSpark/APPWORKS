/**
 * @module @spark-appworks/spark-project-model:io/blueprint-batch-readback
 * 职责：按原蓝图命令和当前获准的整树视图核对每个新增、修改目标。
 * 边界：回读相符不能代替原保存回执。结果不带业务行、字段值或查询凭据。
 * AI用途：让策划人按原对象查明待核项，禁止按结果顺序或更新总数分配成功。
 */
import type {DataRow,DataView} from '@spark-appworks/spark-data'
import {PROJECT_BLUEPRINT_MUTABLE_FIELDS,type ProjectBlueprintRecordPatch} from './project-blueprint-record-store'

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
  return readTargets(input)
}

/** 原行可能包含尚未填写的空值，只允许在内部观察，不扩展对外提交字段。 */
type Observation=Omit<BatchInput,'targets'> & Readonly<{
  /** 派发前后的逐行对照值。 */
  targets:ReadonlyArray<Omit<BlueprintBatchTarget,'fields'> & Readonly<{fields:Readonly<Record<string,unknown>>}>>
}>

function readTargets(input:Observation):BlueprintBatchReadback {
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
  function compare(target:Observation['targets'][number]):Item['state'] {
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

/** 纯修改批次只允许读原行和本次编辑，不持有保存能力。 */
type UpdateSource=Query & Pick<DataView,'getEditingPatch'|'getDirtyChanges'|'editActionState'> & Readonly<{
  /** 已暂存修改必须与原来的字段一并捕获。 */
  dirtyTracking:Pick<DataView['dirtyTracking'],'isDirty'|'isPendingCreate'|'isPendingDelete'>
}>

/** 保留原项目、原键及字段差异的核验动作，不向消费者暴露值或行凭据。 */
export type BlueprintUpdateBatch=Readonly<{
  /** 查询限定到本次提交的正式行键。 */
  nodeIds:readonly string[]
  /** 独立查询所需的身份与变更字段。 */
  fields:readonly string[]
  /** 提交前确认原查询、权限、原值与目标仍然一致。 */
  assertCurrent:()=>void
  /** 仅用新查询核对原值，不能据此推导服务已加锁。 */
  assertOriginal:(probe:Query)=>void
  /** 原提交后按键观察各节点，不把现值相符当成回执。 */
  read:(probe:Query,receipt:Receipt)=>BlueprintBatchReadback
}>

/** 显式的多节点原查询命令，不从选中行推导提交范围。 */
type UpdateInput=Readonly<{
  /** 原查询所属项目。 */
  projectId:string
  /** 原查询及其同一层编辑和暂存差异。 */
  view:UpdateSource
  /** 本次人工确认的全部节点，顺序只用于展示。 */
  nodeIds:readonly string[]
}>

const mutable=new Set<string>(PROJECT_BLUEPRINT_MUTABLE_FIELDS)
function scalar(value:unknown):boolean {
  return value===null||typeof value==='string'||(typeof value==='number'&&Number.isFinite(value))
}

/** 暂存前后均按同一份逻辑提取差异，避免将等待期间的编辑混入原命令。 */
function collectUpdates({projectId,view,nodeIds}:UpdateInput) {
  const keys=new Set(nodeIds)
  const rows=new Map<string,DataRow>()
  for(const row of view.rows){
    const id=view.getPkKey(row)
    if(typeof id!=='string'||!keys.has(id))continue
    if(rows.has(id))throw Error('蓝图批次原行不唯一')
    rows.set(id,row)
  }
  return nodeIds.map(nodeId=>{
    const row=rows.get(nodeId),tracking=view.dirtyTracking
    if(!row||tracking.isPendingCreate(nodeId)||tracking.isPendingDelete(nodeId)||view.editActionState(row)!=='enabled'){
      throw Error(`蓝图节点 ${nodeId} 不是当前允许修改的正式行`)
    }
    const diff=tracking.isDirty(nodeId)?view.getDirtyChanges(nodeId):{}
    const patch=view.getEditingPatch(nodeId)??{}
    const names=[...new Set([...Object.keys(diff),...Object.keys(patch)])].sort()
    const fields=['rowid','SysId','prowid',...names]
    if(!names.length||fields.some(key=>!Object.hasOwn(row,key)||view.fieldAccess(row,key).read!=='visible')){
      throw Error(`蓝图节点 ${nodeId} 缺少可核验的修改字段`)
    }
    const parentNodeId=row['prowid']
    if(row['SysId']!==projectId||row['rowid']!==nodeId||typeof parentNodeId!=='string'||!formalKey(parentNodeId)){
      throw Error(`蓝图节点 ${nodeId} 原项目或父键不符`)
    }
    const before:Record<string,unknown>={},after:Record<string,unknown>={}
    for(const key of names){
      const change=diff[key]
      const from=change?change.from:row[key], to=Object.hasOwn(patch,key)?patch[key]:change?.to
      if(!mutable.has(key)||key==='VersionId'||key==='prowid'||view.fieldAccess(row,key).write!=='allowed'
        ||!scalar(from)||!scalar(to)||Object.is(from,to))throw Error(`蓝图节点 ${nodeId} 修改字段无效或不可写`)
      before[key]=from
      after[key]=to
    }
    // 应用编辑后 DataView 用暂存行替换原行。此时仅核对原查询、独立读取的原值及 from/to 差异。
    if(!tracking.isDirty(nodeId))view.captureReadRow(row,fields)()
    return {nodeId,parentNodeId,kind:'update' as const,before,after}
  })
}

/** 冻结纯修改批次。先验证原视图，提交后只接受原项目和父键下同一正式行的独立回读。 */
export function captureBlueprintUpdates(input:UpdateInput):BlueprintUpdateBatch {
  const {projectId,view}=input,nodeIds=Object.freeze([...input.nodeIds])
  if(!formalKey(projectId)||nodeIds.length<2||new Set(nodeIds).size!==nodeIds.length||!nodeIds.every(formalKey)){
    throw Error('蓝图 DataView 多节点保存身份无效')
  }
  const check=view.captureReadResult()
  const capture=()=>collectUpdates({projectId,view,nodeIds})
  const original=capture()
  check()
  const before=original.map(({nodeId,parentNodeId,kind,before:fields})=>({nodeId,parentNodeId,kind,fields}))
  const after=original.map(({nodeId,parentNodeId,kind,after:fields})=>({nodeId,parentNodeId,kind,fields}))
  const fields=Object.freeze([...new Set(['rowid','SysId','prowid',...original.flatMap(item=>Object.keys(item.before))])])
  return Object.freeze({
    nodeIds,fields,
    assertCurrent(){
      check()
      const current=capture()
      for(const [i,item] of original.entries()){
        const next=current[i],names=Object.keys(item.before)
        if(next?.parentNodeId!==item.parentNodeId||Object.keys(next.before).length!==names.length
          ||names.some(key=>!Object.is(next.before[key],item.before[key])||!Object.is(next.after[key],item.after[key]))){
          throw Error(`蓝图节点 ${item.nodeId} 编辑已变化，请重新核对`)
        }
      }
      check()
    },
    assertOriginal(probe:Query){
      const result=readTargets({projectId,view:probe,targets:before,receipt:'unconfirmed'})
      const changed=result.items.filter(item=>item.state!=='matched')
      if(changed.length)throw Error(`蓝图节点 ${changed.map(item=>item.nodeId).join('、')} 原值已变化或身份不可核验，请重新读取后办理`)
    },
    read:(probe:Query,receipt:Receipt)=>readTargets({projectId,view:probe,targets:after,receipt}),
  })
}
