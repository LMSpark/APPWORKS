/**
 * @module @spark-appworks/spark-approval:step-handover
 * 职责：将原查询中的一步与同一实例的历史图对齐，核对普通流转、汇合来源及退回目标。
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
  /** 本人可见的直接普通后继。 */
  next:readonly RelatedStep[]
}>

function recipient(row:ApprovalHandoverRow) {
  key(row.SendUserId)
  if (row.ReceiveUserId==='' && readApprovalStepCode(row.STEPTYPE)==='0' && readApprovalStepCode(row.STATUS)==='1' && readApprovalStepCode(row.StepState)==='1') return null
  return key(row.ReceiveUserId)
}

function relatedStep(row:ApprovalHandoverRow):RelatedStep {
  return Object.freeze({step:key(row.rowid),node:key(row.ReceiveNodeModelId),receiver:recipient(row),state:readApprovalStepCode(row.StepState)})
}

/** 仅以服务显式标识的空前序、原实例创建人和已办自收发记录识别发起步骤。 */
function previousStep(original:ApprovalHandoverRow,creatorId:string|null) {
  if (original.LastStepID!=='') return key(original.LastStepID)
  if (!creatorId || creatorId!==original.SendUserId || creatorId!==original.ReceiveUserId ||
      readApprovalStepCode(original.STEPTYPE)!=='0' || readApprovalStepCode(original.STATUS)!=='1' ||
      readApprovalStepCode(original.StepState)!=='1') throw Error('空前序缺少发起步骤的正式键或状态')
  return null
}

type LinkKind = 'FLOW'|'MERGE'|'ROLLBACK'

/** 只解析一次原历史回包。服务的退回引用不参与正常前后顺序。 */
function historyGraph(graph:unknown,instance:string,target:string) {
  if (!isRecord(graph) || graph['currentNodeId'] !== target || !Array.isArray(graph['nodes'])
    || !Array.isArray(graph['edges']) || graph['relationsComplete'] !== true || !Array.isArray(graph['issues']) || graph['issues'].length) {
    throw Error('步骤历史关系不完整或未定位原步骤')
  }
  const nodes = new Map<string, Record<string,unknown>>()
  for (const item of graph['nodes']) {
    if (!isRecord(item) || item['nodeType'] !== 'STEP' || item['WFOBJID'] !== instance || item['rowid'] !== key(item['stepId'])) throw Error('历史步骤与实例不符')
    const id = `step:${item['rowid']}`
    if (item['nodeId'] !== id || nodes.has(id)) throw Error('历史步骤键重复或冲突')
    nodes.set(id, item)
  }
  const targets = new Map<string,string>()
  const incoming = new Map<string,Map<string,LinkKind>>()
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
  }
  return {nodes,targets,incoming}
}

/** 本人原查询与完整历史图共同核对发起、直连、汇合及退回。不能据此推断决定或签收。 */
export function readStepHandover(graph: unknown, original: ApprovalHandoverRow, {creatorId,visible}:ApprovalHandoverScope):ApprovalHandover {
  const receiver=recipient(original)
  const step = key(original['rowid']), previous = previousStep(original,creatorId), instance = key(original['WFOBJID'])
  const target = `step:${step}`, source = previous===null ? null : `step:${previous}`
  if (step===previous) throw Error('原步骤不能是自身的前序')
  const {nodes,targets,incoming}=historyGraph(graph,instance,target)
  const row = nodes.get(target), parent = source===null ? undefined : nodes.get(source)
  if (row?.['ReceiveUserId']!==original.ReceiveUserId || row['LastStepID']!==original.LastStepID ||
      (source!==null && parent?.['ReceiveNodeModelId']!==original.SendNodeModelId) ||
      (['ReceiveNodeModelId','SendNodeModelId'] as const).some(field => row[field] !== key(original[field]))) {
    throw Error('前后步骤、接收人或节点与原查询不符')
  }
  for (const field of ['StepState','STATUS'] as const) {
    if (readApprovalStepCode(row[field]) !== readApprovalStepCode(original[field])) throw Error('交接期间步骤状态已变化，请刷新原步骤')
  }
  function visibleRecord(id:string,relation:'后继'|'汇合') {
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
  const sources = incoming.get(target)
  const mergeSources:RelatedStep[]=[],mergeTargets:RelatedStep[]=[]
  const next:RelatedStep[]=[]
  function result(relation:string,predecessor:RelatedStep|null=null):ApprovalHandover {
    return Object.freeze({instance,step,receiver,previous,predecessor,relation,next:Object.freeze(next),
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
  let resumed: string | undefined
  for (const [from,type] of sources) {
    if (type==='MERGE') continue
    if (primary) throw Error('交接主连线冲突')
    primary = type
    // 服务将恢复节点折叠到退回步骤。原行 LastStepID 仍指向恢复目标，不能改成图上的起点。
    if (from !== source) {
      const checked = new Set([target])
      let current = from, expected = source
      while (current !== expected) {
        const parentEdges = incoming.get(current)
        const rollback = parentEdges?.entries().next().value
        if (checked.has(current) || targets.get(current)!==expected || parentEdges?.size!==1 || rollback?.[1]!=='ROLLBACK') {
          throw Error('缺少唯一退回步骤或恢复目标与原交接不符')
        }
        checked.add(current)
        expected = `step:${key(nodes.get(current)?.['LastStepID'])}`
        current = rollback[0]
      }
      if (checked.has(current)) throw Error('退回恢复连线形成循环')
      resumed = key(nodes.get(from)?.['stepId'])
    }
  }
  if (!primary) throw Error('缺少原交接主连线')
  const rollbackTarget = targets.get(target)
  if (primary === 'ROLLBACK') {
    if (!rollbackTarget || sources.size !== 1) throw Error('退回缺少明确目标或混入汇合')
    return result(`${resumed?'退回恢复后再次':''}退回，目标步骤 ${key(nodes.get(rollbackTarget)?.['stepId'])}`)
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
  return result(resumed ? `退回恢复后${sources.size>1?relation:'转交'}，退回步骤 ${resumed}` : relation,predecessor)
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
