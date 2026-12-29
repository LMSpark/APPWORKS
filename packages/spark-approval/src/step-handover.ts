/**
 * @module @spark-appworks/spark-approval:step-handover
 * 职责：将原查询中的一步与同一实例的历史图对齐，核对普通流转、汇合来源、退回目标及普通撤回。
 * 边界：图不提供发送人身份或审批决定。不能把归并、回退、人员相同解释成普通转交。
 * AI用途：供双方按同一正式步骤键独立查证。
 */
import {isRecord} from '@spark-appworks/spark-utils'

function key(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw Error('交接缺少正式键')
  return value
}

/** 历史图按整数返回，正式行可为同值的十进制文本。不能将缺项、数组或空串转成状态。 */
export function readApprovalStepCode(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value)
  if (typeof value === 'string' && /^(0|-?[1-9][0-9]*)$/.test(value)) return value
  throw Error('步骤状态缺失或无效，请刷新原步骤')
}

/** 原业务查询的授权步骤。系统状态可为整数或等值十进制文本，空接收人仅用于已处理的无人员记录。 */
export type ApprovalHandoverRow = Readonly<{
  /** 步骤正式键。 */
  rowid:string
  /** 所属运行实例。 */
  WFOBJID:string
  /** 原表前一步，发起行可为空。 */
  LastStepID:string|null
  /** 当前人原查询可读的发件人。 */
  SendUserId:string
  /** 当前步骤接收人。 */
  ReceiveUserId:string
  /** 发送节点模型键。 */
  SendNodeModelId:string
  /** 接收节点模型键。 */
  ReceiveNodeModelId:string
  /** 步骤类型。仅当字段可读且为普通提交时允许无人员记录。 */
  STEPTYPE:number|string|null
  /** 步骤状态码。 */
  StepState:number|string
  /** 办理标志。 */
  STATUS:number|string
}>

/** 本人可见的直接关联步骤。接收人为空不能据此宣告整笔审批完成。 */
type RelatedStep = Readonly<{
  /** 关联步骤正式键。 */
  step:string
  /** 关联接收节点。 */
  node:string
  /** 空值表示服务明确未指定接收人。 */
  receiver:string|null
  /** 原查询和历史图核对一致的状态码。 */
  state:string
}>

/** 一次明确退回及其恢复后形成的可见转交。重复退回同一目标时按退回记录分组。 */
type ApprovalRollback=Readonly<{
  /** 退回记录正式键，仅供核对，不将它用作办理入口。 */
  trail:string
  /** 服务区分普通退回和沿向后连线提交。 */
  kind:'return'|'backward'
  /** 发起这次退回的原步骤，不能以同批被关闭的其他步骤代替。 */
  from:string
  /** 被恢复的原步骤正式键。 */
  anchor:string
  /** 恢复目标本次可读的状态，不回填到各次历史操作。 */
  waiting:boolean
  /** 由该次退回的明确连线引出的转交，不含退回前的旧分支。 */
  transfers:readonly RelatedStep[]
}>

/** 只接收同一执行域本次读取的实例和步骤。不可读的创建人不能用当前登录人代填。 */
export type ApprovalHandoverScope = Readonly<{
  /** 仅查证首步时需要原流程实例的 CrtUserID，其他步骤传 null。 */
  creatorId:string|null
  /** 按原步骤键取本人可读记录，禁止从历史图补全隐藏字段。 */
  visible:(stepId:string)=>ApprovalHandoverRow|undefined
}>

/** 仅说明同一流程实例的交接事实，不代表动作授权或服务并发裁决。 */
export type ApprovalHandover = Readonly<{
  /** 本次查证所属实例。 */
  instance:string
  /** 本人参与的原步骤。 */
  step:string
  /** 原步骤指定的接收人。 */
  receiver:string|null
  /** 发起步骤明确没有前一步时为 null，退回恢复时仍保留原行的前一步键。 */
  previous:string|null
  /** 本步骤汇合时，原查询可读且与历史图相符的主来源与其他贡献步骤。 */
  mergeSources:readonly RelatedStep[]
  /** 当前步骤参与汇合产生的可见后继，与单一来源的直接后继分开。 */
  mergeTargets:readonly RelatedStep[]
  /** 仅普通直连且本人可独立读取前序行时提供。 */
  predecessor:RelatedStep|null
  /** 交接、汇合或退回的实际解释。 */
  relation:string
  /** 与所选步骤直接相关的退回及重办，不从图中恢复不可读的业务行。 */
  rollbacks:readonly ApprovalRollback[]
  /** 普通撤回只列本次能与发送步骤逐项对齐的撤回记录，不推定第几轮重办。 */
  revocations:readonly RelatedStep[]
  /** 本人可见的直接普通后继。 */
  next:readonly RelatedStep[]
}>

function recipient(row:ApprovalHandoverRow) {
  key(row.SendUserId)
  if (row.ReceiveUserId==='' && readApprovalStepCode(row.STEPTYPE)==='0' && readApprovalStepCode(row.STATUS)==='1' && ['1','2'].includes(readApprovalStepCode(row.StepState))) return null
  return key(row.ReceiveUserId)
}

function relatedStep(row:ApprovalHandoverRow):RelatedStep {
  return Object.freeze({step:key(row.rowid),node:key(row.ReceiveNodeModelId),receiver:recipient(row),state:readApprovalStepCode(row.StepState)})
}

/** 仅以服务显式标识的空前序、原实例创建人和自收发记录识别发起步骤。待办还须有明确的恢复记录。 */
function previousStep(original:ApprovalHandoverRow,creatorId:string|null,restored:boolean) {
  if (original.LastStepID!=='') return key(original.LastStepID)
  if (!creatorId || creatorId!==original.SendUserId || creatorId!==original.ReceiveUserId ||
      readApprovalStepCode(original.STEPTYPE)!=='0' ||
      (!restored&&(readApprovalStepCode(original.STATUS)!=='1'||readApprovalStepCode(original.StepState)!=='1'))) throw Error('空前序缺少发起步骤的正式键或状态')
  return null
}

type LinkKind = 'FLOW'|'MERGE'|'ROLLBACK'

/** 只解析一次原历史回包。服务的退回引用不参与正常前后顺序。 */
function historyGraph(graph:unknown,instance:string,target:string) {
  if (!isRecord(graph) || graph['currentNodeId'] !== target || !Array.isArray(graph['nodes'])
    || !Array.isArray(graph['edges']) || !Array.isArray(graph['issues']) || graph['relationsComplete']!==(graph['issues'].length===0)) {
    throw Error('步骤历史关系不完整或未定位原步骤')
  }
  const nodes = new Map<string, Record<string,unknown>>()
  for (const item of graph['nodes']) {
    if (!isRecord(item) || item['nodeType'] !== 'STEP' || item['WFOBJID'] !== instance || item['rowid'] !== key(item['stepId'])) throw Error('历史步骤与实例不符')
    const id = `step:${item['rowid']}`
    if (item['nodeId'] !== id || nodes.has(id)) throw Error('历史步骤键重复或冲突')
    nodes.set(id, item)
  }
  // FlowHistoryGraphBuilder 只给撤回记录和原发送步骤标记恢复轮次不明。其他不完整图一律拒绝。
  const warnings=new Set<string>()
  for (const issue of graph['issues']) {
    if (!isRecord(issue)||issue['code']!=='REVOKE_RESUME_UNKNOWN') throw Error('步骤历史关系不完整')
    const id=key(issue['nodeId'])
    if (!nodes.has(id)||warnings.has(id)) throw Error('撤回提示与历史步骤不符')
    warnings.add(id)
  }
  for (const [id,node] of nodes) {
    if ((node['StepState']===2||node['StepState']==='2')&&!warnings.has(id)) throw Error('历史图缺少撤回提示')
  }
  const targets = new Map<string,string>()
  const incoming = new Map<string,Map<string,LinkKind>>()
  const outgoing = new Map<string,string[]>()
  for (const edge of graph['edges']) {
    if (!isRecord(edge)) throw Error('历史连线无效')
    const from = key(edge['from']), to = key(edge['to']), type = key(edge['type'])
    if (type!=='FLOW' && type!=='MERGE' && type!=='ROLLBACK' && type!=='ROLLBACK_TARGET') throw Error('历史连线类型无效')
    if (!nodes.has(from) || !nodes.has(to) || from===to) throw Error('历史连线缺少有效端点')
    if (type === 'ROLLBACK_TARGET') {
      if (targets.has(from)) throw Error('退回目标不唯一')
      targets.set(from,to)
      continue
    }
    const sources = incoming.get(to) ?? new Map<string,LinkKind>()
    if (sources.has(from)) throw Error('交接来源重复')
    sources.set(from,type)
    incoming.set(to,sources)
    if (type==='FLOW') {
      const children=outgoing.get(from)??[]
      children.push(to)
      outgoing.set(from,children)
    }
  }
  // 退回连线的图起点也可能是前一次退回。沿正式前序逐次核对，不能跳过缺失的恢复记录。
  function checkPath(start:string,expected:string,child:string) {
    const checked=new Set([child])
    let current=start
    while (current!==expected) {
      const parents=incoming.get(current)
      const edge=parents?.entries().next().value
      if (checked.has(current)||targets.get(current)!==expected||parents?.size!==1||edge?.[1]!=='ROLLBACK') {
        throw Error('缺少唯一退回步骤或恢复目标与原交接不符')
      }
      checked.add(current)
      expected=`step:${key(nodes.get(current)?.['LastStepID'])}`
      current=edge[0]
    }
    if (checked.has(current)) throw Error('退回恢复连线形成循环')
  }
  return {nodes,targets,incoming,outgoing,checkPath,warnings}
}

/** 服务将恢复节点折叠到退回记录，业务行仍以实际恢复步骤为前序。两条路径须同时核实。 */
function readRollbacks(graph:ReturnType<typeof historyGraph>,target:string,read:(id:string)=>ApprovalHandoverRow|undefined) {
  const {incoming,targets}=graph
  const result:ApprovalRollback[]=[]
  for (const [id,to] of targets) {
    const sources=incoming.get(id)
    const edge=sources?.entries().next().value
    const start=edge?.[0]
    const from=start&&(targets.get(start)??start)
    if (target!==to&&target!==from&&incoming.get(target)?.get(id)!=='FLOW') continue
    if (!start||!from||sources?.size!==1||edge[1]!=='ROLLBACK'||from===to||targets.has(to)) throw Error('退回来源或恢复目标冲突')
    if (start!==from) graph.checkPath(start,from,id)
    const trail=read(id)
    if (!trail) continue
    const anchor=read(to),source=read(from)
    if (!anchor||!source) continue
    const state=readApprovalStepCode(trail.StepState)
    if (trail.LastStepID!==source.rowid||trail.SendNodeModelId!==source.ReceiveNodeModelId||
        trail.ReceiveNodeModelId!==anchor.ReceiveNodeModelId||trail.SendUserId!==''||trail.ReceiveUserId!==''||
        readApprovalStepCode(trail.STATUS)!=='1'||(state!=='3'&&state!=='9')) {
      throw Error('退回记录与原步骤或恢复目标不符')
    }
    const receiver=recipient(anchor)
    if (!receiver) throw Error('退回目标缺少正式接收人')
    const transfers:RelatedStep[]=[]
    for (const child of graph.outgoing.get(id)??[]) {
      if (target!==to&&target!==from&&target!==child) continue
      if (incoming.get(child)?.size!==1||targets.has(child)||child===to||child===from) throw Error('恢复后继连线冲突')
      const next=read(child)
      if (!next) continue
      if (next.LastStepID!==anchor.rowid||next.SendNodeModelId!==anchor.ReceiveNodeModelId||next.SendUserId!==receiver) {
        throw Error('恢复后继与原目标步骤不符')
      }
      transfers.push(relatedStep(next))
    }
    result.push(Object.freeze({trail:trail.rowid,kind:state==='3'?'return':'backward',from:source.rowid,
      anchor:anchor.rowid,waiting:readApprovalStepCode(anchor.STATUS)==='0'&&['0','1'].includes(readApprovalStepCode(anchor.StepState)),
      transfers:Object.freeze(transfers)}))
  }
  return Object.freeze(result)
}

/** 普通撤回关闭子步并重开父步。只核本人选择及可读的另一端，不将现在的父步状态归因到某次撤回。 */
function readRevocations(graph:ReturnType<typeof historyGraph>,target:string,read:(id:string)=>ApprovalHandoverRow|undefined) {
  const {nodes,warnings,incoming,targets}=graph
  const records:RelatedStep[]=[]
  let pending=false
  for (const id of warnings) {
    const point=nodes.get(id)
    if (point?.['StepState']!==2&&point?.['StepState']!=='2') continue
    const parent=`step:${key(point['LastStepID'])}`
    if (target!==id&&target!==parent) continue
    const links=incoming.get(id)
    if (!warnings.has(parent)||links?.size!==1||links.get(parent)!=='FLOW'||targets.has(id)||targets.has(parent)) {
      throw Error('撤回与原发送步骤缺少唯一普通连线')
    }
    const child=read(id),sender=read(parent)
    if (!child||!sender) continue
    if (child.LastStepID!==sender.rowid||child.SendUserId!==recipient(sender)||child.SendNodeModelId!==sender.ReceiveNodeModelId||
        readApprovalStepCode(child.STATUS)!=='1'||readApprovalStepCode(child.StepState)!=='2') {
      throw Error('普通撤回记录与原发送步骤不符')
    }
    records.push(relatedStep(child))
    pending=readApprovalStepCode(sender.STATUS)==='0'&&['0','1'].includes(readApprovalStepCode(sender.StepState))
  }
  if (!records.length) throw Error('缺少可核实的本人普通撤回记录')
  return {pending,records:Object.freeze(records)}
}

/** 完整图核发起、直连、汇合及退回。仅撤回轮次不明时单独核撤回，不交付普通后继。 */
export function readStepHandover(graph: unknown, original: ApprovalHandoverRow, {creatorId,visible}:ApprovalHandoverScope):ApprovalHandover {
  const receiver=recipient(original)
  const step = key(original.rowid), instance = key(original.WFOBJID)
  const target = `step:${step}`
  const history=historyGraph(graph,instance,target)
  const {nodes,targets,incoming}=history
  const row = nodes.get(target)
  if (row?.['ReceiveUserId']!==original.ReceiveUserId || row['LastStepID']!==original.LastStepID ||
      (['ReceiveNodeModelId','SendNodeModelId'] as const).some(field => row[field] !== key(original[field]))) {
    throw Error('前后步骤、接收人或节点与原查询不符')
  }
  for (const field of ['StepState','STATUS'] as const) {
    if (readApprovalStepCode(row[field]) !== readApprovalStepCode(original[field])) throw Error('交接期间步骤状态已变化，请刷新原步骤')
  }
  function visibleRecord(id:string,relation:'后继'|'汇合'|'退回'|'撤回') {
    const point=nodes.get(id)
    const stepId=key(point?.['stepId'])
    const record=visible(stepId)
    if (!record) return
    if (!point || record.rowid!==stepId || record.WFOBJID!==instance ||
        point['ReceiveUserId']!==record.ReceiveUserId || point['LastStepID']!==record.LastStepID ||
        (['ReceiveNodeModelId','SendNodeModelId'] as const).some(field=>point[field]!==key(record[field])) ||
        (['StepState','STATUS'] as const).some(field=>readApprovalStepCode(point[field])!==readApprovalStepCode(record[field]))) {
      throw Error(`${relation}步骤与本人查询不符，请重新查询`)
    }
    return record
  }
  if (history.warnings.size) {
    const {pending,records}=readRevocations(history,target,id=>id===target?original:visibleRecord(id,'撤回'))
    const previous=previousStep(original,creatorId,pending)
    if (previous===step|| (previous===null&&incoming.has(target))) throw Error('撤回记录的原步骤前序冲突')
    const relation=`普通撤回，无法确认重办轮次${pending?'。原发送步骤当前未办':''}`
    const empty=Object.freeze([])
    return Object.freeze({instance,step,receiver,previous,predecessor:null,relation,revocations:records,
      rollbacks:empty,next:empty,mergeSources:empty,mergeTargets:empty})
  }
  const rollbacks=readRollbacks(history,target,id=>id===target?original:visibleRecord(id,'退回'))
  const previous=previousStep(original,creatorId,rollbacks.some(item=>item.anchor===step&&item.waiting))
  const source=previous===null?null:`step:${previous}`
  if (step===previous) throw Error('原步骤不能是自身的前序')
  const parent=source===null?undefined:nodes.get(source)
  if (source!==null && parent?.['ReceiveNodeModelId']!==original.SendNodeModelId) throw Error('前后步骤、接收人或节点与原查询不符')
  const sources = incoming.get(target)
  const mergeSources:RelatedStep[]=[],mergeTargets:RelatedStep[]=[]
  const next:RelatedStep[]=[]
  function result(relation:string,predecessor:RelatedStep|null=null):ApprovalHandover {
    return Object.freeze({instance,step,receiver,previous,predecessor,relation,rollbacks,revocations:Object.freeze([]),next:Object.freeze(next),
      mergeSources:Object.freeze(mergeSources),mergeTargets:Object.freeze(mergeTargets)})
  }
  // 历史图用一条 FLOW 标出主来源，MERGE 逐条标出其他来源。普通前序不能代替整个汇合。
  function collectMerge(id:string,edges:ReadonlyMap<string,LinkKind>) {
    const child=nodes.get(id)
    const node=key(child?.['SendNodeModelId'])
    const main=`step:${key(child?.['LastStepID'])}`
    if (edges.get(main)!=='FLOW' || targets.has(id)) throw Error('汇合缺少主来源或与退回冲突')
    for (const [from,type] of edges) {
      const contributor=nodes.get(from)
      if (type!==(from===main?'FLOW':'MERGE') || targets.has(from) || contributor?.['ReceiveNodeModelId']!==node ||
          readApprovalStepCode(contributor['STATUS'])!=='1' || readApprovalStepCode(contributor['StepState'])!=='1') {
        throw Error('汇合来源与原交接不符')
      }
    }
    // 查询只收窄图中已有的明确关系。来源方不读取其他来源的办理材料。
    const items=id===target ? edges.keys() : [id]
    for (const related of items) {
      const record=visibleRecord(related,'汇合')
      if (!record) continue
      if (id===target) mergeSources.push(relatedStep(record))
      else mergeTargets.push(relatedStep(record))
    }
  }
  function collectNext() {
    for (const [id,edges] of incoming) {
      if (!edges.has(target)) continue
      if (edges.size>1 || edges.get(target)==='MERGE') {
        collectMerge(id,edges)
        continue
      }
      if (edges.get(target)!=='FLOW' || targets.has(id)) continue
      const record=visibleRecord(id,'后继')
      if (!record) continue
      if (!receiver || record.rowid===previous || record.LastStepID!==step ||
          record.SendUserId!==receiver || record.SendNodeModelId!==original.ReceiveNodeModelId) {
        throw Error('后继步骤与原交接不符，请重新查询')
      }
      next.push(relatedStep(record))
    }
  }
  if (source===null || previous===null) {
    if (sources || targets.has(target)) throw Error('发起步骤不能有前序或退回连线')
    collectNext()
    return result('已核流程创建人与发起步骤')
  }
  if (!sources || !parent) throw Error('缺少原交接主连线')
  let primary: LinkKind | undefined
  let resumed=false
  for (const [from,type] of sources) {
    if (type==='MERGE') continue
    if (primary) throw Error('交接主连线冲突')
    primary = type
    // 服务将恢复节点折叠到退回步骤。原行 LastStepID 仍指向恢复目标，不能改成图上的起点。
    if (from !== source) {
      history.checkPath(from,source,target)
      resumed=true
    }
  }
  if (!primary) throw Error('缺少原交接主连线')
  const rollbackTarget = targets.get(target)
  if (primary === 'ROLLBACK') {
    if (!rollbackTarget || sources.size !== 1) throw Error('退回缺少明确目标或混入汇合')
    const anchor=visibleRecord(rollbackTarget,'退回')
    return result(`${resumed?'退回恢复后再次':''}退回，目标步骤${anchor?` ${anchor.rowid}`:'不可见'}`)
  }
  if (rollbackTarget) throw Error('普通交接不能指向退回目标')
  if (sources.size>1) collectMerge(target,sources)
  collectNext()
  const relation = sources.size > 1 ? `汇合，共 ${sources.size} 个来源步骤` : '普通转交'
  // 只在直连的普通交接上比对前序。汇合或恢复的发起者不能由单个上游步骤推定。
  let predecessor:RelatedStep|null=null
  const before=!resumed && sources.size===1 ? visible(previous) : undefined
  if (before) {
    if (before.rowid!==previous || before.WFOBJID!==instance || before.ReceiveUserId!==original.SendUserId ||
        before.ReceiveNodeModelId!==original.SendNodeModelId ||
        (['ReceiveUserId','ReceiveNodeModelId','SendNodeModelId'] as const).some(field=>parent[field]!==key(before[field])) ||
        (['StepState','STATUS'] as const).some(field=>readApprovalStepCode(parent[field])!==readApprovalStepCode(before[field]))) {
      throw Error('前序办理记录与原交接或本次历史不符')
    }
    predecessor=relatedStep(before)
  }
  return result(resumed ? `退回恢复后${sources.size>1?relation:'转交'}` : relation,predecessor)
}

/** 原步骤实际执行人。执行人独立于接收人和待办，汇合时可能由他人完成。 */
type StepDecision = Readonly<{
  /** 原步骤办理标志。 */
  STATUS:number|string
  /** 当前步骤状态。 */
  StepState:number|string
  /** 原查询可读的接收人。 */
  ReceiveUserId:string
  /** 执行人不可读或未记录时显式传 null。 */
  Executor:string|null
}>

/** 只核已落库的执行事实。多个会话可属于同一人，不能据此认领某次网络请求。 */
export function readStepDecision(row:StepDecision) {
  const receiver=key(row.ReceiveUserId)
  const executor=row.Executor===null ? null : key(row.Executor)
  const status=readApprovalStepCode(row.STATUS), state=readApprovalStepCode(row.StepState)
  if (status==='1' && executor) {
    if (state==='8' && executor!==receiver) return Object.freeze({kind:'preempted',executor,receiver} as const)
    // 同批可能关闭多个步骤。仅解释本步的关闭状态，不从执行人反推发起退回的步骤。
    if (state==='2') return Object.freeze({kind:'revoked',executor,receiver} as const)
    if (state==='3') return Object.freeze({kind:'returned',executor,receiver} as const)
    if (state==='9') return Object.freeze({kind:'backward',executor,receiver} as const)
    if (state==='4') return Object.freeze({kind:'forced-return',executor,receiver} as const)
    if (state==='5') return Object.freeze({kind:'forced-revoke',executor,receiver} as const)
    if (state==='7') return Object.freeze({kind:'rejected',executor,receiver} as const)
  }
  if (status==='1' && state==='1' && executor) {
    return Object.freeze({kind:executor===receiver?'receiver':'other',executor,receiver} as const)
  }
  if (status==='0' && (state==='0' || state==='1') && !executor) {
    return Object.freeze({kind:'pending',executor:null,receiver} as const)
  }
  return Object.freeze({kind:'unverified',executor:null,receiver} as const)
}
