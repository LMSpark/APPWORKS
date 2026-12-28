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

/** 仅说明同一流程实例的交接事实，不代表动作授权或服务并发裁决。 */
export type ApprovalHandover = Readonly<{
  /** 本次查证所属实例。 */
  instance:string
  /** 本人参与的原步骤。 */
  step:string
  /** 原步骤指定的接收人。 */
  receiver:string|null
  /** 原行的前一步键，退回恢复时仍保留原值。 */
  previous:string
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

/** 前后两步都依赖本人原查询。只给出可复核的直接普通后继，不能据此推断决定或签收。 */
export function readStepHandover(graph: unknown, original: ApprovalHandoverRow, visible: (stepId:string)=>ApprovalHandoverRow | undefined):ApprovalHandover {
  const receiver=recipient(original)
  const step = key(original['rowid']), previous = key(original['LastStepID']), instance = key(original['WFOBJID'])
  const target = `step:${step}`, source = `step:${previous}`
  if (step === previous || !isRecord(graph) || graph['currentNodeId'] !== target || !Array.isArray(graph['nodes'])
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
  const row = nodes.get(target), parent = nodes.get(source)
  if (row?.['ReceiveUserId']!==original.ReceiveUserId || parent?.['ReceiveNodeModelId'] !== key(original['SendNodeModelId'])
    || (['LastStepID','ReceiveNodeModelId','SendNodeModelId'] as const).some(field => row[field] !== key(original[field]))) {
    throw Error('前后步骤、接收人或节点与原查询不符')
  }
  for (const field of ['StepState','STATUS'] as const) {
    if (readApprovalStepCode(row[field]) !== readApprovalStepCode(original[field])) throw Error('交接期间步骤状态已变化，请刷新原步骤')
  }
  const targets = new Map<string,string>()
  const incoming = new Map<string,Map<string,string>>()
  for (const edge of graph['edges']) {
    if (!isRecord(edge)) throw Error('历史连线无效')
    const from = key(edge['from']), to = key(edge['to']), type = key(edge['type'])
    if (!nodes.has(from) || !nodes.has(to) || from===to) throw Error('历史连线缺少有效端点')
    if (type === 'ROLLBACK_TARGET') {
      if (targets.has(from)) throw Error('退回目标不唯一')
      targets.set(from,to)
      continue
    }
    const sources = incoming.get(to) ?? new Map<string,string>()
    if (sources.has(from)) throw Error('交接来源重复')
    sources.set(from,type)
    incoming.set(to,sources)
  }
  const sources = incoming.get(target)
  if (!sources) throw Error('缺少原交接主连线')
  let primary: string | undefined
  let resumed: string | undefined
  for (const [from,type] of sources) {
    if (type==='MERGE') {
      if (from===source || targets.has(from) || nodes.get(from)?.['ReceiveNodeModelId'] !== original['SendNodeModelId']) {
        throw Error('汇合来源与原交接不符')
      }
      continue
    }
    if (primary || (type!=='FLOW' && type!=='ROLLBACK')) throw Error('交接主连线冲突')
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
  function nextStep(id: string) {
    const node = nodes.get(id)
    const nextId = key(node?.['stepId'])
    const record = visible(nextId)
    if (!record) return []
    if (!node || !receiver || node['ReceiveUserId']!==record.ReceiveUserId || nextId === previous || record.rowid !== nextId || record.WFOBJID !== instance || record.LastStepID !== step
      || record.SendUserId !== original.ReceiveUserId || record.SendNodeModelId !== original.ReceiveNodeModelId
      || (['LastStepID','ReceiveNodeModelId','SendNodeModelId'] as const).some(field => node[field] !== key(record[field]))
      || (['StepState','STATUS'] as const).some(field => readApprovalStepCode(node[field]) !== readApprovalStepCode(record[field]))) {
      throw Error('后继步骤与原交接或本次历史不符，请重新查询')
    }
    return [relatedStep(record)]
  }
  const rollbackTarget = targets.get(target)
  if (primary === 'ROLLBACK') {
    if (!rollbackTarget || sources.size !== 1) throw Error('退回缺少明确目标或混入汇合')
    return Object.freeze({instance,step,receiver,previous,predecessor:null,relation:`${resumed?'退回恢复后再次':''}退回，目标步骤 ${key(nodes.get(rollbackTarget)?.['stepId'])}`,next:Object.freeze([])})
  }
  if (rollbackTarget) throw Error('普通交接不能指向退回目标')
  const relation = sources.size > 1 ? `汇合，共 ${sources.size} 个来源步骤` : '普通转交'
  const next = [...incoming].flatMap(([id,edges])=>edges.get(target)==='FLOW' && edges.size===1 && !targets.has(id) ? nextStep(id) : [])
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
  return Object.freeze({instance, step, receiver, previous, predecessor, relation:resumed ? `退回恢复后${sources.size>1?relation:'转交'}，退回步骤 ${resumed}` : relation,
    next:Object.freeze(next)})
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
