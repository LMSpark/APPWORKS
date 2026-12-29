/**
 * @module app:workflow/flow-run-page/query/history-binding
 * 职责：用原步骤视图和当前登录人核对本人参与的转交、汇合或退回。
 * 边界：发送人与接收人分别查询。所有身份只收窄查询，不授予办理权，不代替决定。
 * AI用途：在办理历史中按正式键查证交接。
 */
import type {BindReadonlyCommandQueryOptions, DataRow, DataSet, DataView, QueryParams} from '@spark-appworks/spark-data'
import {captureFlowWorkbenchInstance,type FlowRunPreparedPage} from '../flow-run-page-runtime'
import {captureInstanceState,describeStepDecision} from './decision'
import {readStepHandover,type ApprovalHandover,type ApprovalHandoverRow} from '@spark-appworks/spark-approval'
import {hasRegisteredFields} from '@/platform-adapters/data-space/registered-table'
import {captureUniqueFlowStep} from '../../flow-step-identity'
import {FLOW_WORKBENCH_PROCESSED_META} from '../../flow-workbench/flow-workbench-filters'
import type {FlowRunPageClient} from '../flow-run-page-client'

const table = 'ApprovalHistory'
/** 一次历史查证所依赖的原实例与当前人读取能力。 */
type HistoryInput = Readonly<{
  /** 本次办理实例中的只读交接视图。 */
  view: DataView
  /** 仅按正式步骤键取得当前人获准的历史图。 */
  client: Pick<FlowRunPageClient,'fetchStepHistory'>
  /** 随原查询复核本次登录人的身份。 */
  user(): string | undefined
  /** 切换执行域或销毁实例后中止查询。 */
  guard(): void
}>

/** 只从已证明可读的正式步骤收窄字段。空字符串、缺失字段与被遮蔽的值不能互换。 */
function handoverRow(view:DataView,row:DataRow):ApprovalHandoverRow {
  const text=(field:string)=>{
    const value=row[field]
    if (typeof value!=='string' || value.trim()!==value) throw Error(`步骤身份无效：${field}`)
    return value
  }
  const code=(field:string)=>{
    const value=row[field]
    if (typeof value!=='number' && typeof value!=='string') throw Error(`步骤状态无效：${field}`)
    return value
  }
  const typed=Object.hasOwn(row,'STEPTYPE') && view.fieldAccess(row,'STEPTYPE').read==='visible'
  if (typed) view.captureReadRow(row,['STEPTYPE'])()
  return Object.freeze({rowid:text('rowid'),WFOBJID:text('WFOBJID'),LastStepID:row['LastStepID']===null?null:text('LastStepID'),
    SendUserId:text('SendUserId'),ReceiveUserId:text('ReceiveUserId'),SendNodeModelId:text('SendNodeModelId'),
    ReceiveNodeModelId:text('ReceiveNodeModelId'),STATUS:code('STATUS'),StepState:code('StepState'),STEPTYPE:typed?code('STEPTYPE'):null})
}

/** 仅空前序需要实例创建人。按工作台的原查询证明身份，不能以当前人、显示名或审计列代替。 */
function captureCreator(ds:DataSet,wfid:string,person:string) {
  const view=ds.getView('WFOBJ_FLOW')
  const row=view?.rows[0]
  const verify=captureFlowWorkbenchInstance(view,{objectId:wfid})
  if (!view || !row) throw Error('缺少原流程实例')
  const fields=view.captureReadRow(row,['rowid','CrtUserID'])
  const check=()=>{
    verify()
    fields()
    if (ds.getView('WFOBJ_FLOW')!==view || row['CrtUserID']!==person) throw Error('发起步骤与原实例创建人不符')
  }
  check()
  const id=row['CrtUserID']
  if (typeof id!=='string') throw Error('原流程缺少创建人')
  return {id,check}
}

/** 同时绑定历史查询和原行，切换人员或替换查询后不消费旧图。 */
export function createHistoryBinding({view,client,user,guard}: HistoryInput): BindReadonlyCommandQueryOptions {
  function capture() {
    guard()
    const ds = view.dataSet, source = ds?.getView(FLOW_WORKBENCH_PROCESSED_META)
    const person = user(), id = view.queryContext['stepId'], instance = view.queryContext['wfid']
    const row = source?.rows.find(item => item['rowid'] === id)
    if (!ds || !source || !row || !person?.trim() || typeof id !== 'string' || !id.trim() || id !== id.trim()
      || typeof instance !== 'string' || !instance.trim()) throw Error('查证缺少原实例、人员或步骤')
    const checkResult = source.captureReadResult()
    const fields = ['rowid','WFOBJID','LastStepID','SendUserId','ReceiveUserId','SendNodeModelId','ReceiveNodeModelId'] as const
    const states = ['StepState','STATUS'] as const
    const required = [...fields,...states] as const
    // 生命周期与命令投影一致，只保留实际参与解释的原行读取守卫。
    const evidence=new Map<DataRow,()=>void>()
    function retain(steps:DataView,item:DataRow) {
      if (evidence.has(item)) return
      const extra=['STEPTYPE','Executor'].filter(field=>Object.hasOwn(item,field) && steps.fieldAccess(item,field).read==='visible')
      evidence.set(item,captureUniqueFlowStep(steps,item,[...required,...extra]))
    }
    retain(source,row)
    if (!hasRegisteredFields(row,required)) throw Error('原交接字段不全或人员、实例、步骤已变化')
    const creator=row['LastStepID']==='' ? captureCreator(ds,instance,person) : undefined
    const codes = states.map(field=>row[field])
    const snapshot = fields.map(field => {
      const value=row[field]
      if (typeof value!=='string' || value.trim()!==value ||
          (!value && field!=='ReceiveUserId' && !(field==='LastStepID' && creator))) throw Error('原交接字段不全')
      return value
    })
    const sent = row['SendUserId'] === person, received = row['ReceiveUserId'] === person
    const check = () => {
      guard()
      checkResult()
      creator?.check()
      for (const verify of evidence.values()) verify()
      if (ds.destroyed || view.destroyed || ds.getView(table) !== view || ds.getView(FLOW_WORKBENCH_PROCESSED_META) !== source
        || !source.isCompleteResult() || source.queryContext['WFOBJID'] !== instance || row['WFOBJID'] !== instance
        || view.queryContext['stepId'] !== id || view.queryContext['wfid'] !== instance || user() !== person
        || states.some((field,i)=>codes[i]!==row[field])
        || fields.some((field,i) => snapshot[i] !== row[field])) {
        throw Error('原交接字段不全或人员、实例、步骤已变化')
      }
      if (!sent && !received) throw Error('只能核对本人发送或接收的步骤')
    }
    check()
    // 从读图后到生成投影全程同步，首尾统一核原查询，避免每读一项都遍历前面所有来源。
    function visible(stepId:string) {
      const next = source?.rows.find(item=>item['rowid']===stepId)
      if (!source || !next || !hasRegisteredFields(next,required)
        || required.some(field=>source.fieldAccess(next,field).read!=='visible')) return undefined
      retain(source,next)
      return next
    }
    return {id, row, check, visible, creatorId:creator?.id??null, direction: sent ? received ? '本人发送并接收' : '本人发送' : '本人接收'}
  }
  // 同一次查询的 captureQueryInputs 与 loadRows 共享原行守卫，并发查询各用自己的参数对象。
  const inputs=new WeakMap<Readonly<QueryParams>,ReturnType<typeof capture>>()
  return {
    resource:{resourceType:'logical-view',resourceId:'workflow:approval-history'}, derivedQueries:'bound-view-only', guard,
    captureQueryInputs: (_,params) => {
      const original=capture()
      inputs.set(params,original)
      return original.check
    },
    loadRows: async (_,params) => {
      const original=inputs.get(params)
      if (!original) throw Error('未取得本次交接原查询')
      inputs.delete(params)
      const {id,row,check,visible,direction} = original
      const graph = await client.fetchStepHistory(id)
      check()
      const source=view.dataSet?.getView(FLOW_WORKBENCH_PROCESSED_META)
      if (!source) throw Error('原步骤已失效')
      const evidence = readStepHandover(graph,handoverRow(source,row),{
        creatorId:original.creatorId,
        visible(stepId) {
          const related=visible(stepId)
          return related ? handoverRow(source,related) : undefined
        },
      })
      if (evidence.revocations.length) {
        const records=evidence.revocations.map(item=>{
          const record=visible(item.step)
          if (!record) throw Error('原撤回记录已变化')
          const executor=source.fieldAccess(record,'Executor').read==='visible'&&Object.hasOwn(record,'Executor')?record['Executor']:null
          const actor=typeof executor==='string'&&executor.trim()&&executor===executor.trim()?`撤回执行人 ${executor}`:'撤回执行人待核'
          return `普通撤回记录：步骤 ${item.step}（节点 ${item.node}，${item.receiver?`接收人 ${item.receiver}`:'无指定接收人'}）。${actor}`
        })
        check()
        return [{id:evidence.step,previous:evidence.previous,direction,relation:[evidence.relation,...records].join('。')}]
      }
      const actor=evidence.receiver===null?'无指定接收人，不推断签收或整笔结束':describeStepDecision(source,row)
      const describe=(item:ApprovalHandover['next'][number])=>{
        const step=visible(item.step)
        if (!step) throw Error('关联步骤已变化')
        const to=item.receiver===null?'无指定接收人':`接收人 ${item.receiver}`
        const decision=item.receiver===null?'未据此推断签收或整笔结束':describeStepDecision(source,step)
        return `步骤 ${item.step}（节点 ${item.node}，${to}，步骤状态码 ${item.state}）。${decision}`
      }
      const before=evidence.predecessor?`前序${describe(evidence.predecessor)}。`:''
      const sources=evidence.mergeSources.map(describe)
      const merged=evidence.mergeTargets.map(describe)
      const contribution=sources.length?`汇合来源：${sources.join('、')}。`:''
      const subsequent=merged.length?`汇合后继：${merged.join('、')}。`:''
      const returns=evidence.rollbacks.map(({trail,kind,from,anchor,transfers})=>{
        const action=kind==='return'?'普通退回':'向后连线退回'
        const resumed=transfers.map(item=>`恢复后转交${describe(item)}`)
        return [`${action}记录 ${trail}，原步骤 ${from}，恢复步骤 ${anchor}`,...resumed].join('。')
      })
      const restored=evidence.rollbacks.some(item=>item.anchor===id)
      const pending=evidence.rollbacks.some(item=>item.waiting&&item.anchor===id)
      const rollback=returns.length?`${returns.join('。')}。`:''
      const next=evidence.next.map(describe)
      const label=restored?'退回前直接后继':'已核直接后继记录'
      const continuation=next.length?`${label}：${next.join('、')}`:'未核到可见直接后继，不代表流程结束'
      check()
      return [{id:evidence.step,previous:evidence.previous,direction,relation:`${evidence.relation}。${before}${contribution}${pending?'恢复步骤仍待办理':actor}。${rollback}${subsequent}${continuation}`}]
    },
  }
}

/** 交接原业务键和流程实例来自本次装配，查证的历史行可与当前办理步骤不同。 */
type HandoverTarget=Pick<FlowRunPreparedPage,'flowObjectId'|'flowModelId'|'busRowId'|'stepId'>

/** 业务、监控与办理详情共用的查证结果。展示前重核本次实例和历史查询。 */
type HandoverReceipt = Readonly<{
  /** 原查询的流程实例键。 */
  flowObjectId:HandoverTarget['flowObjectId']
  /** 同一实例绑定的正式模型键。 */
  flowModelId:HandoverTarget['flowModelId']
  /** 当前业务行，正式无业务行时为空串。 */
  busRowId:HandoverTarget['busRowId']
  /** 参与交接的原步骤。 */
  stepId:HandoverTarget['stepId']
  /** 发起步骤明确无前序，其余步骤保留原表前序键。 */
  previous:string|null
  /** 仅限本次原行证明的参与关系。 */
  direction:'本人发送'|'本人接收'|'本人发送并接收'
  /** 本人独立打开时取得的实例状态，未核到时不推断。 */
  instanceState:ReturnType<typeof captureInstanceState>['state']
  /** 面向业务页的交接说明。 */
  message:string
}>

/** 查询凭据只在原实例有效，不属于可交接的业务字段。 */
type HandoverGuard = Readonly<{
  /** 原查询、步骤或实例已变化时不得沿用。 */
  assertCurrent():void
}>

/** 双方各自使用当次查询。原业务单据、流程模型或步骤失效即停止交付。 */
export async function queryStepHandover(ds:DataSet,target:HandoverTarget):Promise<HandoverReceipt & HandoverGuard> {
  const {flowObjectId:wfid,flowModelId:modelId,busRowId:businessRowId,stepId}=target
  const instance=ds.getView('WFOBJ_FLOW')
  const original={objectId:wfid,modelId,businessRowId}
  const check=captureFlowWorkbenchInstance(instance,original)
  check()
  const status=captureInstanceState(instance)
  const view = ds.getView(table)
  if (!view || view.dataTable?.resourceId !== 'workflow:approval-history') throw Error('当前实例缺少步骤查证入口')
  view.queryContext = {wfid,stepId}
  const result = await view.requestRefresh({defer:false})
  if (result.refreshStatus !== 'read') throw view.loadingError ?? result.error ?? Error('本次步骤查证未完成')
  check()
  if (ds.getView('WFOBJ_FLOW')!==instance || ds.getView(table)!==view) throw Error('原交接查询已变化')
  captureFlowWorkbenchInstance(instance,original)()
  const rows = view.readSnapshot().rows, row = rows[0]
  if (rows.length !== 1 || row?.['id'] !== stepId || (row['previous']!==null && (typeof row['previous']!=='string'||!row['previous'].trim())) || typeof row['direction'] !== 'string' || typeof row['relation'] !== 'string' || !row['relation']
    || view.queryContext['wfid'] !== wfid || view.queryContext['stepId'] !== stepId) throw Error('步骤查证与本次选择不符')
  const direction=row['direction'], previous=row['previous']
  if (direction!=='本人发送' && direction!=='本人接收' && direction!=='本人发送并接收') throw Error('交接方向不明')
  const subject=businessRowId ? `业务行 ${businessRowId}，` : ''
  const path=previous===null?`发起步骤 ${stepId}`:`步骤 ${previous} → ${stepId}`
  const message=`${subject}流程实例 ${wfid}。${direction}，${path}。${row['relation']}。打开时${status.description}。仅核对交接关系，未确认审批决定。`
  const proof=view.captureReadResult()
  const assertCurrent=()=>{
    check()
    proof()
    status.assertCurrent?.()
    if (ds.getView('WFOBJ_FLOW')!==instance || ds.getView(table)!==view || view.queryContext['wfid']!==wfid ||
        view.queryContext['stepId']!==stepId) throw Error('原交接查询已变化')
    captureFlowWorkbenchInstance(instance,original)()
  }
  assertCurrent()
  return Object.freeze({flowObjectId:wfid,flowModelId:modelId,busRowId:businessRowId,stepId,previous,direction,instanceState:status.state,message,assertCurrent})
}
