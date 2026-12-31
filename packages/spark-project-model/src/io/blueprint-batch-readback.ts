/**
 * @module @spark-appworks/spark-project-model:io/blueprint-batch-readback
 * 职责：按原蓝图命令和当前获准的整树视图核对每个新增、修改目标。
 * 边界：回读相符不能代替原保存回执。结果不带业务行、字段值或查询凭据。
 * AI用途：让策划人按原对象查明待核项，禁止按结果顺序或更新总数分配成功。
 */
import {isRecord,sha256} from '@spark-appworks/spark-utils'
import {parseJsonValue} from '@spark-appworks/spark-json-document'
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

const numericFields=new Set(['FunOrderValue','NavigationType','IsShowAtNav','BeginGroup','IsShowChildItem','DifficultyFactor','Manhour','Number','Sum','Total'])

/** 排序等数字字段可以按服务器十进制文本回读。标识、绑定和名称均须精确匹配。 */
function matchesField(field:string,value:unknown,actual:unknown):boolean {
  if(Object.is(value,actual))return true
  if(!numericFields.has(field))return false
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

type NodeKey=Pick<BlueprintBatchTarget,'nodeId'|'parentNodeId'>
type Lookup=Readonly<{state:'matched';row:DataRow;confirm:()=>boolean}>|Readonly<{state:Exclude<Item['state'],'matched'|'different'>}>
type ReadScope=Pick<Observation,'view'|'projectId'> & Readonly<{targets:readonly NodeKey[]}>

/** 只允许在同一次有效读取内比对。异步摘要完成后必须再验行及查询证明。 */
function blueprintReadScope({projectId,view,targets}:ReadScope){
  if(!formalKey(projectId)||!targets.length||!view.isCompleteResult())throw Error('蓝图批次缺少项目、原命令或完整回读')
  const check=view.captureReadResult()
  const keys=new Set<string>()
  for(const item of targets){
    if(!formalKey(item.nodeId)||!formalKey(item.parentNodeId))throw Error('蓝图批次缺少原节点、父键或提交字段')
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
  function lookup(target:NodeKey,names:readonly string[]):Lookup {
    if(!names.length)throw Error('蓝图批次缺少提交字段')
    const row=byId.get(target.nodeId)
    if(row===undefined)return {state:'missing'}
    if(row===null)return {state:'duplicate'}
    const fields=[...new Set(['rowid','SysId','prowid',...names])]
    if(fields.some(field=>!Object.hasOwn(row,field)||view.fieldAccess(row,field).read!=='visible'))return {state:'unreadable'}
    if(view.getPkKey(row)!==target.nodeId||row['SysId']!==projectId||row['prowid']!==target.parentNodeId)return {state:'identity'}
    return {state:'matched',row,confirm:()=>{
      try{proofs.push(view.captureReadRow(row,fields));return true}catch{return false}
    }}
  }
  return {lookup,check:()=>{for(const proof of proofs)proof();check()}}
}

function readTargets(input:Observation, onMatch?:(row:DataRow,fields:readonly string[])=>void):BlueprintBatchReadback {
  const {projectId,targets,receipt}=input
  const rows=blueprintReadScope(input)
  function compare(target:Observation['targets'][number]):Item['state']{
    const names=Object.keys(target.fields)
    const found=rows.lookup(target,names)
    if(found.state!=='matched')return found.state
    if(Object.entries(target.fields).some(([field,value])=>!matchesField(field,value,found.row[field])))return 'different'
    if(!found.confirm())return 'unreadable'
    onMatch?.(found.row,names)
    return 'matched'
  }
  const items=Object.freeze(targets.map(target=>Object.freeze({nodeId:target.nodeId,kind:target.kind,state:compare(target)})))
  rows.check()
  return Object.freeze({projectId,receipt,items,complete:receipt==='accepted'&&items.every(item=>item.state==='matched')})
}

/** 独立预检只消费本次查询的编辑许可，不将行或凭据带回保存视图。 */
type UpdateProbe=Query & Pick<DataView,'editActionState'>
type OriginalUpdates=Pick<Observation,'projectId'|'targets'> & Readonly<{view:UpdateProbe}>

/** 纯修改与混合批共用。逐键核原值、行编辑和本行实改字段，派发后的查证不要求写权。 */
export function assertBlueprintUpdateOriginals(input:OriginalUpdates):void {
  if(input.targets.some(target=>target.kind!=='update'))throw Error('蓝图修改预检只接受已有节点')
  const {view}=input
  const result=readTargets({...input,receipt:'unconfirmed'},(row,fields)=>{
    if(view.editActionState(row)!=='enabled'||fields.some(field=>view.fieldAccess(row,field).write!=='allowed')){
      throw Error(`蓝图节点 ${String(row['rowid'])} 的编辑或字段写入权限已变化，请重新读取后办理`)
    }
  })
  const changed=result.items.filter(item=>item.state!=='matched')
  if(changed.length)throw Error(`蓝图节点 ${changed.map(item=>item.nodeId).join('、')} 原值已变化或身份不可核验，请重新读取后办理`)
}

/** 纯修改批次只允许读原行和本次编辑，不持有保存能力。 */
type UpdateSource=UpdateProbe & Pick<DataView,'getEditingPatch'|'getDirtyChanges'> & Readonly<{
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
  /** 用新查询核对原值和写权，不能据此推导服务已加锁。 */
  assertOriginal:(probe:UpdateProbe)=>void
  /** 原提交后按键观察各节点，不把现值相符当成回执。 */
  read:(probe:Query,receipt:Receipt)=>BlueprintBatchReadback
}>

/** 显式的原查询修改命令，不从选中行推导提交范围。 */
type UpdateInput=Readonly<{
  /** 原查询所属项目。 */
  projectId:string
  /** 原查询及其同一层编辑和暂存差异。 */
  view:UpdateSource
  /** 本次人工确认的全部节点，顺序只用于展示。 */
  nodeIds:readonly string[]
  /** 采纳的计划必须与原批逐字段相同，普通手工保存没有 AI 候选。 */
  approved?:readonly BlueprintCandidateCommand[]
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
  if(!formalKey(projectId)||nodeIds.length===0||new Set(nodeIds).size!==nodeIds.length||!nodeIds.every(formalKey)){
    throw Error('蓝图 DataView 修改批次身份无效')
  }
  const check=view.captureReadResult()
  const capture=()=>collectUpdates({projectId,view,nodeIds})
  const original=capture()
  const approved=input.approved
  if(approved!==undefined){
    const byId=new Map(approved.map(command=>[command.nodeId,command]))
    if(approved.length!==original.length||byId.size!==approved.length)throw Error('采纳节点与提交范围不符')
    for(const {nodeId,parentNodeId,after} of original){
      const command=byId.get(nodeId),names=Object.keys(after)
      if(command?.kind!=='update'||command.parentNodeId!==parentNodeId||names.length!==Object.keys(command.fields).length
        ||names.some(name=>!Object.hasOwn(command.fields,name)||!Object.is(command.fields[name],after[name]))){
        throw Error(`蓝图节点 ${nodeId} 与采纳的修改不符`)
      }
    }
  }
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
    assertOriginal:(probe:UpdateProbe)=>assertBlueprintUpdateOriginals({projectId,view:probe,targets:before}),
    read:(probe:Query,receipt:Receipt)=>readTargets({projectId,view:probe,targets:after,receipt}),
  })
}

/** 采纳时冻结的原项目和工具调用，只用于定位当前人获准复查的字段。 */
type CandidateIdentity=Readonly<{
  /** 当前蓝图所属项目。 */
  projectId:string
  /** 原前端工具调用号。 */
  callId:string
  /** 原次人工采纳决定的候选号。 */
  candidateId:string
}>

/** 独立复读只比较存续节点。删除不能通过查无行认定。 */
export type BlueprintCandidateCommand=Readonly<{
  /** 原候选命令类型，删除在捕获时拒绝。 */
  kind:'create'|'update'|'move'|'reorder'|'delete'
  /** 正式节点键。 */
  nodeId:string
  /** 目标父键。 */
  parentNodeId:string
  /** 该目标实际送审的标量字段。 */
  fields:Readonly<Record<string,string|number|null>>
}>

/** 只保留待查的正式字段名和整行目标摘要。 */
type Fingerprint=Pick<BlueprintCandidateCommand,'nodeId'|'parentNodeId'> & Readonly<{
  /** 本次采纳涉及的字段名，按名称升序。 */
  names:readonly string[]
  /** 包含原项目、候选、调用、键及字段值的摘要。 */
  digest:string
}>

/** 只说明当前正式记录与采纳时的值是否一致。此结果没有原始保存回执。 */
export type BlueprintObservation=CandidateIdentity & Readonly<{
  /** 查询范围必须限定为原节点集合。 */
  nodeIds:readonly string[]
  /** 节点身份与原字段的最小并集。 */
  fields:readonly string[]
  /** 仅序列化原键、字段名和摘要，不保留业务行。 */
  serialize:()=>string
  /** 独立查询后按原行比对，不能作为提交、授权或发布依据。 */
  inspect:(view:Query)=>Promise<ReadonlyArray<Pick<Item,'nodeId'|'state'>>>
}>

function candidateDigest(scope:CandidateIdentity,item:Omit<Fingerprint,'digest'>,row:Readonly<DataRow>){
  const values=item.names.map(name=>{
    const value=row[name]
    if(!scalar(value))throw Error('蓝图候选字段缺失或不是正式标量')
    return [name,numericFields.has(name)&&typeof value==='number'?String(value):value]
  })
  return sha256(JSON.stringify([scope.projectId,scope.callId,scope.candidateId,item.nodeId,item.parentNodeId,values]))
}

function candidateReview(scope:CandidateIdentity,targets:readonly Fingerprint[]):BlueprintObservation {
  const {projectId,callId,candidateId}=scope
  const nodeIds=Object.freeze(targets.map(t=>t.nodeId))
  if(![projectId,callId,candidateId].every(formalKey)||!targets.length||new Set(nodeIds).size!==targets.length
    ||targets.some(item=>!formalKey(item.nodeId)||!formalKey(item.parentNodeId)||!item.names.length
      ||item.names.some((name,i)=>!mutable.has(name)||name==='VersionId'||(i>0&&name<=(item.names[i-1]??''))))){
    throw Error('蓝图候选原键或字段范围无效')
  }
  const fields=Object.freeze([...new Set(['rowid','SysId','prowid',...targets.flatMap(item=>item.names)])])
  const pointer=JSON.stringify({projectId,callId,candidateId,targets})
  return Object.freeze({
    projectId,callId,candidateId,nodeIds,fields,serialize:()=>pointer,
    async inspect(view:Query){
      const rows=blueprintReadScope({projectId,view,targets})
      const items=await Promise.all(targets.map(async target=>{
        const found=rows.lookup(target,target.names)
        const state=found.state!=='matched'?found.state:!found.confirm()?'unreadable' as const:
          await candidateDigest(scope,target,found.row)===target.digest?'matched' as const:'different' as const
        return Object.freeze({nodeId:target.nodeId,state})
      }))
      rows.check()
      return Object.freeze(items)
    },
  })
}

/** 人工采纳的候选及其正式节点命令，按原工具定位整批复查。 */
type ObservationInput=CandidateIdentity & Readonly<{
  /** 仅原提交涉及的字段，不能补入模型未输出的默认值。 */
  commands:readonly BlueprintCandidateCommand[]
}>

/** 对同一批人工采纳目标计算摘要，异步等待期间不保存对原行的引用。 */
async function prepareBlueprintObservation(input:ObservationInput):Promise<BlueprintObservation>{
  const scope={projectId:input.projectId,callId:input.callId,candidateId:input.candidateId}
  const targets=await Promise.all(input.commands.map(async command=>{
    if(!['create','update','move','reorder'].includes(command.kind))throw Error('删除或未知命令不能按节点现值核验')
    if(Object.hasOwn(command.fields,'prowid')&&command.fields['prowid']!==command.parentNodeId)throw Error('蓝图候选父键不符')
    const names=Object.freeze(Object.keys(command.fields).sort())
    const item={nodeId:command.nodeId,parentNodeId:command.parentNodeId,names}
    return {...item,digest:await candidateDigest(scope,item,command.fields)}
  }))
  return candidateReview(scope,targets)
}

/** 外部定位不可信。拒绝多余正文、越界字段、重复节点与缺失的摘要。 */
function restoreBlueprintObservation(pointer:string):BlueprintObservation {
  const data=parseJsonValue(pointer)
  if(!isRecord(data)||Object.keys(data).length!==4||typeof data['projectId']!=='string'||typeof data['callId']!=='string'
    ||typeof data['candidateId']!=='string'||!Array.isArray(data['targets']))throw Error('蓝图候选定位损坏')
  const targets=data['targets'].map(item=>{
    if(!isRecord(item)||Object.keys(item).length!==4||typeof item['nodeId']!=='string'||typeof item['parentNodeId']!=='string'
      ||typeof item['digest']!=='string'||!/^[0-9a-f]{64}$/.test(item['digest'])
      ||!Array.isArray(item['names'])||!item['names'].every(name=>typeof name==='string'))throw Error('蓝图候选分项损坏')
    return {nodeId:item['nodeId'],parentNodeId:item['parentNodeId'],digest:item['digest'],names:item['names']}
  })
  return candidateReview({projectId:data['projectId'],callId:data['callId'],candidateId:data['candidateId']},targets)
}

/** 原命令和刷新后的工作区通过同一入口创建只读核验，不接受原业务行作为恢复输入。 */
export const blueprintObservation=Object.freeze({
  /** 在原命令中按当前正式项目、工具、候选和目标计算摘要。 */
  prepare:prepareBlueprintObservation,
  /** 从只含身份、字段与摘要的定位信息恢复独立核验。 */
  restore:restoreBlueprintObservation,
})
