/**
 * @module app:resources/structured-config/workflow-definition/instance
 * 职责：按当前选中定义和指定实例查询执行情况，核对关联的节点记录。
 * 边界：实例和明细无跨表快照，前后状态变化拒绝旧明细。起始记录只核所选节点输入，不交付正文或重试流程。
 * AI用途：核已运行的步骤及终态，不能从定义版本推断历史运行版本。
 */
import {sha256} from '@spark-appworks/spark-utils'
import {readWorkflowEvent,readWorkflowInstance,readWorkflowStart,selectWorkflowRun} from '@spark-appworks/spark-process'
import {DataViewSelectionValue,type DataView,type DataRow} from '@spark-appworks/spark-data'
import {captureRegisteredSource,hasRegisteredFields,readRegisteredRecords,loadRegisteredCatalog} from '../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../lowcode-http'

/** 运行目录和按键复查共用相同的实例头。 */
export const workflowRunFields = ['rowid','workflow_id','status'] as const

/** 输入原实例键期间也固定当前查询，换选、切域、改动定义或重复装配均须重新开始。 */
export function captureWorkflowInstanceQuery(view: DataView, current: () => void) {
  const definitionId = DataViewSelectionValue.singleString(view)
  const row = view.rows.find(item=>view.getPkKey(item)===definitionId)
  const scenarioId = view.dataSet?.scenarioId
  if (!row || !definitionId || !scenarioId || view.dataTable?.modelBinding?.modelName !== 'Base_WorkflowDefinition') throw Error('请先选择正式流程定义')
  const check = view.captureReadRow(row,['rowid'])
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {
    current()
    check()
    execution.assertCurrent()
    if (view.destroyed || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
      || DataViewSelectionValue.singleString(view) !== definitionId || row['rowid'] !== definitionId) throw Error('原定义或选中项已变化')
  }
  return workflowInstanceReader({definitionId,scenarioId,assertCurrent})
}

/** 定义目录和已发布业务页分别持有原查询，读取执行记录时复用同一组正式关联。 */
type InstanceSource=Readonly<{
  /** 从原定义或发布动作取得的正式键。 */
  definitionId:string
  /** 装配执行记录的正式场景。 */
  scenarioId:string
  /** 每次读取复核原会话、视图和业务输入。 */
  assertCurrent():void
}>

/** 调用者必须在每次读取时保持原定义或已发布业务动作有效。 */
export function workflowInstanceReader({definitionId,scenarioId,assertCurrent}:InstanceSource) {
  assertCurrent()
  const {design,runtime} = lowcodeApi.dataSpace
  const lookup = {design,runtime,scenarioId,http:lowcodeHttp,assertCurrent}
  const checkRegistration = captureRegisteredSource()
  const source = {sourceName:'Base_Workflow_Instance',fields:[...workflowRunFields],checkRegistration}
  type Trace=ReturnType<typeof readWorkflowEvent>['inspectSteps']
  async function inspectRun(instanceId:string,trace:Trace|null) {
    assertCurrent()
    const readState = () => readRegisteredRecords(lookup,{
      ...source,
      equals:{rowid:instanceId,workflow_id:definitionId},single:true,
    },rows => rows[0])
    const run = await readState()
    if (!run) throw Error('原流程实例不存在')
    const checkNodes = captureRegisteredSource()
    const readSteps = () => readRegisteredRecords(lookup,{
      sourceName:'Base_Workflow_NodeInstance',checkRegistration:checkNodes,fields:['rowid','workflow_instance_id','node_id','status'],
      optionalFields:['retry_count','error_message','output_params',...(trace?['input_params']:[])],
      equals:{workflow_instance_id:instanceId},single:false,
    },rows=>{
      const result = readWorkflowInstance(run,rows,{instanceId,definitionId})
      // 运行中可独立写入节点。只带出摘要，不按返回顺序配对，也不持有业务输出。
      const digest = sha256(JSON.stringify(rows.map(step=>JSON.stringify(step)).sort()))
      const transfer=trace?.(rows)
      return digest.then(value=>({value,result:{...result,transfer}}))
    })
    const first = await readSteps()
    assertCurrent()
    const last = await readSteps()
    if (first.value !== last.value) throw Error('步骤执行记录已变化，请重查原实例')
    if ((await readState())?.status !== run.status) throw Error('运行状态已变化，请重查原实例')
    assertCurrent()
    return last.result
  }
  const read=(instanceId:string)=>inspectRun(instanceId,null)
  type EventSource=Omit<Parameters<typeof readWorkflowEvent>[0],'definitionId'>
  function startGuard() {
    let original:string|undefined
    return {
      node:captureRegisteredSource(),entry:captureRegisteredSource(),
      async record(step:Readonly<Record<'rowid'|'node_id'|'workflow_instance_id'|'status'|'input_params',unknown>>) {
        const output='output_params' in step?step.output_params:null
        const digest=await sha256(JSON.stringify([step.rowid,step.node_id,step.workflow_instance_id,step.status,step.input_params,output]))
        original??=digest
        if (original!==digest) throw Error('原起始执行已变化，请重新核对')
      },
    }
  }
  async function inspectStart(executionId:string,event:EventSource|null,guard=startGuard()) {
    assertCurrent()
    const sourceName='Base_Workflow_NodeInstance'
    const fields=['rowid','workflow_instance_id','node_id','status'] as const
    const head=await readRegisteredRecords(lookup,{sourceName,fields,equals:{rowid:executionId},single:true},rows=>rows[0])
    if (!head || typeof head.node_id!=='string' || typeof head.workflow_instance_id!=='string') throw Error('未取得起始执行与实例键')
    const nodeId=head.node_id, instanceId=head.workflow_instance_id
    const definition={sourceName:'Base_WorkflowNodeDefinition',fields:['rowid','workflow_id','position_type'] as const,
      equals:{rowid:nodeId,workflow_id:definitionId},single:true,checkRegistration:guard.node}
    const entry={sourceName,fields:[...fields,'input_params'] as const,
      optionalFields:event?['output_params']:[],
      equals:{rowid:executionId,workflow_instance_id:instanceId,node_id:nodeId},single:true,checkRegistration:guard.entry}
    const confirm=async()=>{
      const node=await readRegisteredRecords(lookup,definition,rows=>rows[0])
      if (!node || (node.position_type!==0 && node.position_type!=='0')) throw Error('该记录不是所选定义的起点')
      return readRegisteredRecords(lookup,entry,async rows=>{
        const step=rows[0]
        if (!step || step.status!==head.status) throw Error('执行记录已变化')
        await guard.record(step)
        if (event) {
          const {inspectSteps,...start}=readWorkflowEvent({...event,definitionId},node,step)
          return {start:Object.freeze(start),inspectSteps,eventMatch:start.eventMatch}
        }
        return {start:readWorkflowStart({executionId,definitionId},node,step),inspectSteps:null,eventMatch:null}
      })
    }
    const {start,inspectSteps,eventMatch}=await confirm()
    const result=await inspectRun(instanceId,inspectSteps)
    const same=result.steps.find(step=>step.id===executionId)
    await confirm()
    if (same?.nodeId!==nodeId || same.status!==start.status) {
      throw Error('原起始执行与实例记录已变化，请重新核对')
    }
    assertCurrent()
    const match=eventMatch ? (eventMatch==='input-and-output'?'原事件在起始输入和输出中均唯一命中。':'原事件在起始输入中唯一命中，尚未核实成功输出。') : ''
    const carried=result.transfer
    const trace=carried ? `其他节点共享输入命中原事件的执行记录：${carried.observed.join('、')||'未核到'}。另有 ${carried.unavailable.length} 条无法核实。共享输入不证明人工签收。` : ''
    return Object.freeze({...result,start,eventMatch,summary:`${match}起始执行 ${executionId}，节点 ${nodeId}，输入 ${start.inputCount} 行。${trace}${result.summary}`})
  }
  type BusinessEvent=Omit<EventSource,'executionId'|'business'> & Readonly<{business:NonNullable<EventSource['business']>}>
  // 派发前查重和派发后定位使用同一原生投影、起点和候选条件。零条可见记录不能证明全局唯一。
  function trackEvent(event:BusinessEvent) {
    const guard=startGuard()
    let originalNode:string|undefined
    const candidate={field:'input_params',operator:'contains',value:JSON.stringify(event.eventKey)} as const
    const entry=async()=>{
      const nodeId=await readRegisteredRecords(lookup,{
        sourceName:'Base_WorkflowNodeDefinition',fields:['rowid','workflow_id','position_type'],
        equals:{workflow_id:definitionId},single:true,checkRegistration:guard.node,
        candidate:{field:'position_type',operator:'eq',value:0},
      },rows=>{
        const node=rows[0]
        if (!node||typeof node.rowid!=='string'||(node.position_type!==0&&node.position_type!=='0')) throw Error('未定位唯一流程起点')
        return node.rowid
      })
      assertCurrent()
      originalNode??=nodeId
      if (nodeId!==originalNode) throw Error('原事件的流程起点已变化')
      return {
        sourceName:'Base_Workflow_NodeInstance',fields:['rowid','workflow_instance_id','node_id','status','input_params'],
        optionalFields:['output_params'],equals:{node_id:nodeId},checkRegistration:guard.entry,
      } as const
    }
    async function beforeRun() {
      const ds=await loadRegisteredCatalog(lookup,await entry())
      try {
        const view=ds.getView('original')
        if (!view) throw Error('未装配原事件查重视图')
        view.pageSize=2
        view.filterExpression=candidate
        const result=await view.requestRefresh({defer:false})
        assertCurrent()
        if (result.refreshStatus!=='read'||view.loadingError) throw Error('原事件查重失败，未发起运行')
        view.captureReadResult()()
        if (view.rows.length) throw Error('已有同事件候选，请核对原执行，禁止重发')
        if (!view.isCompleteResult(0)) throw Error('原事件查重未读全，未发起运行')
      } finally {ds.destroy()}
    }
    const locate=async()=>readRegisteredRecords(lookup,{...await entry(),single:true,candidate},async rows=>{
      const step=rows[0]
      if (!step||typeof step.rowid!=='string'||typeof step.workflow_instance_id!=='string') throw Error('未定位唯一事件执行')
      await guard.record(step)
      return step.rowid
    })
    return {beforeRun,async find() {
      const first=await locate()
      assertCurrent()
      if (first===event.eventKey) throw Error('原事件缺少独立身份')
      const result=await inspectStart(first,{...event,executionId:first},guard)
      await locate()
      assertCurrent()
      return result
    }}
  }
  return {
    scenarioId, assertCurrent, read,trackEvent,
    fromStart:(executionId:string)=>inspectStart(executionId,null),
    fromEvent:(event:EventSource)=>inspectStart(event.executionId,event),
    load: () => loadRegisteredCatalog(lookup,{...source,equals:{workflow_id:definitionId}}),
    async inspect(selected: Readonly<DataRow>, verify: () => Promise<void>) {
      assertCurrent()
      if (!hasRegisteredFields(selected,workflowRunFields)) throw Error('未取得所选实例头')
      const target = selectWorkflowRun(selected,definitionId)
      const result = await read(target.instanceId)
      await verify()
      assertCurrent()
      if (result.status !== target.status) throw Error('所选实例状态已变化，请刷新目录')
      return result
    },
  }
}

/** 保存前后在同一登记上一次查两种在途状态，首个可见实例即可否决。空集不证明历史可删。 */
export function captureWorkflowInFlight(editor:DataView, definitionId:string) {
  const scenarioId = editor.dataSet?.scenarioId
  if (!scenarioId) throw Error('缺少工作流定义的原空间')
  const execution = readLowcodeExecutionProject()

  const {design,runtime} = lowcodeApi.dataSpace
  const checkRegistration = captureRegisteredSource()
  const fields = workflowRunFields
  return async (current:()=>void, phase:'before-save'|'after-save') => {
    const assertCurrent = () => {current();execution.assertCurrent()}
    assertCurrent()
    const ds = await loadRegisteredCatalog({design,runtime,http:lowcodeHttp,scenarioId,assertCurrent},{
      sourceName:'Base_Workflow_Instance',fields,checkRegistration,equals:{workflow_id:definitionId},
    })
    try {
      const view = ds.getView('original')
      if (!view) throw Error('在途记录视图不可用')
      const statuses = ['READY','RUNNING']
      view.filterExpression = {field:'status',operator:'in',value:statuses}
      const result = await view.requestRefresh({defer:false})
      assertCurrent()
      if (result.refreshStatus !== 'read') throw Error('在途记录未读全')
      view.captureReadResult()()
      const row = view.rows[0]
      if (row) {
        view.captureReadRow(row,fields)()
        if (row['workflow_id'] !== definitionId || !statuses.some(status=>row['status']===status) || row['rowid'] !== view.getPkKey(row)) throw Error('在途记录与原定义不符')
        throw Error(phase==='after-save' ? '保存后查到待执行或运行中的实例，须核对原定义影响，请勿重发'
          : '该定义存在待执行或运行中的实例，不能变更状态或版本')
      }
      if (!view.isCompleteResult()) throw Error('在途记录未读全')
    } finally {ds.destroy()}
    assertCurrent()
  }
}
