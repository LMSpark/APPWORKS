/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/runtime-bindings
 * 职责：将审批命令绑定原运行工作台DataSet及已读取的实例/步骤。
 * 边界：绑定时不代替当前人作决定，派发时须复核原目标。
 * AI用途：根据原场景声明装配命令，派发前重核实例和原输入。
 */
import {captureUniqueFlowStep} from '../../flow-step-identity'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {parseDataViewKey, readDataViewKey, resolveDataViewKey} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceAssemblerInput} from '@/platform-adapters/data-space/assembler'
import {captureHandlingPeople} from '@spark-appworks/spark-approval'
import {captureHandlingOptions} from './handling-options'
import {captureDecisionStep, captureHandlingWaiting, recheckHandlingWaiting} from './handling-waiting'
import {FlowRunCommandResource} from './flow-run-command-resource'
import {createFlowRunPageClient, readFlowFormParams, type FlowRunPageClientOptions} from '../flow-run-page-client'
import {FLOW_WORKBENCH_SCENARIO_ID, FLOW_MONITOR_SCENARIO_ID} from '../../flow-runtime-client'
import {canRevokeFlowAppendRecord} from '../../flow-append-user/flow-append-user-records'
import {captureAppendConfiguration, captureAppendSelection, readFlowAppendReceivers} from '../../flow-append-user/command-input'
import {createFlowAppendUserClient} from '../../flow-append-user/flow-append-user-client'
import {captureFlowWorkbenchInstance} from '../flow-run-page-runtime'

/** 审批命令装配所需的场景配置、传输服务、请求范围和当前性检查。 */
type Input = Readonly<{
  /** 装配当前资源及其视图时使用的配置。 */
  config: ScenarioViewConfig;
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: FlowRunPageClientOptions['http'];
  /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
  readScope: FlowRunPageClientOptions['readScope'];
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>
export function createApprovalCommandBindings(input: Input): Pick<LowcodeDataSpaceAssemblerInput, 'commandBindings'> {
  if (input.config.scenarioId !== FLOW_WORKBENCH_SCENARIO_ID) return {}
  const tables = input.config.toJSON()['tables']
  const table = isRecord(tables) ? tables['ApprovalCommand'] : undefined
  if (!isRecord(table) || table['resourceType'] !== 'command' || table['resourceId'] !== FlowRunCommandResource.resourceId) throw Error('审批场景缺少正式命令声明')
  return {commandBindings: {[FlowRunCommandResource.resourceId]: view => {
    const ds = view.dataSet
    const {token, headers} = input.readScope()
    const appId = headers['X-AppId']
    const guard = () => {
      input.assertCurrent()
      const scope = input.readScope()
      if (scope.token !== token || scope.headers['X-AppId'] !== appId) throw Error('审批命令执行域已变化')
      if (!ds || ds.destroyed || ds.scenarioId !== FLOW_WORKBENCH_SCENARIO_ID || ds.getView('ApprovalCommand') !== view) throw Error('审批命令所属空间失效')
    }
    const client = createFlowRunPageClient({http: input.http, readScope: input.readScope, scenarioId: FLOW_MONITOR_SCENARIO_ID, assertCurrent: guard})
    const appendClient = createFlowAppendUserClient({http: input.http, readScope: input.readScope, scenarioId: FLOW_MONITOR_SCENARIO_ID, assertCurrent: guard})
    return new FlowRunCommandResource({view, guard,
      captureInput: row => row['action'] === 'submit' ? captureHandlingPeople(ds, row['nextNode'], 'command')
        : row['action'] === 'append' ? captureAppendSelection(ds, row) : undefined,
      captureTarget: row => {
        if (row['action'] === 'forceBack' && !String(row['nodeId'] ?? '').trim()) throw Error('强制退回缺少目标节点')
        guard()
        const key = row['targetStepViewKey'], explicit = key !== undefined && key !== ''
        const descriptor = typeof key === 'string' ? parseDataViewKey(key) : null
        if (explicit && (row['action'] !== 'revoke' || !descriptor || descriptor.scope !== ds?.scenarioId
          || descriptor.tableName !== 'WFOBJ_FLOW_RELATIONLINE_STEP' || descriptor.viewId !== 'appendParticipants')) throw Error('撤回追加行缺少本空间原步骤完整视图键')
        const resolveSteps = () => explicit && typeof key === 'string' ? resolveDataViewKey(readDataViewKey(key), ds) : ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
        const steps = resolveSteps()
        const instances = ds?.getView('WFOBJ_FLOW')
        const targets = steps?.rows.filter(item => item['rowid'] === row['stepId']) ?? []
        const step = targets[0]
        if (!ds || !steps || targets.length !== 1 || !step || step['WFOBJID'] !== row['flowObjectId']) throw Error('审批命令缺少唯一正式步骤')
        const ordinary = row['action'] !== 'append' && row['action'] !== 'revoke'
        const assertStep = ordinary
          ? captureDecisionStep(steps, step, instances?.rows[0]?.['WFMID'])
          : captureUniqueFlowStep(steps, step, explicit || row['action'] === 'append' ? ['rowid', 'WFOBJID', 'STATUS', 'StepState', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'] : ['rowid', 'WFOBJID'])
        if (explicit && !canRevokeFlowAppendRecord({STATUS: step['STATUS'], StepState: step['StepState']})) throw Error('原追加步骤当前不可撤回')
        const assertObject = captureFlowWorkbenchInstance(instances, {objectId: row['flowObjectId'], ...(ordinary
          ? {modelId: String(row['flowId'] ?? ''), businessRowId: String(row['busRowid'] ?? '')} : {})})
        const assertWaiting = !ordinary ? undefined
          : captureHandlingWaiting(ds, step, instances?.rows[0]?.['WFMID'])
        const assertOptions = assertWaiting ? captureHandlingOptions(ds, step, row) : undefined
        const appendConfig = row['action'] === 'append' ? captureAppendConfiguration(ds, row) : undefined
        if (appendConfig && appendConfig.nodeId !== step['ReceiveNodeModelId']) throw Error('追加配置不是原接收节点')
        return () => {
          guard(); assertStep(); assertObject()
          appendConfig?.assertCurrent()
          assertWaiting?.(); assertOptions?.()
          if (resolveSteps() !== steps || ds.getView('WFOBJ_FLOW') !== instances) throw Error('审批命令原步骤或实例视图已变化')
        }
      },
      dispatch: async (row, notifyAttempt) => {
        let assertInstance: (() => void) | undefined
        const onTransportAttempt = (started: boolean) => {
          if (started) assertInstance?.()
          notifyAttempt(started)
        }
        const flowObjId = String(row['flowObjectId']), curStepId = String(row['stepId'])
        const params = {flowObjId, curStepId, nodeId: String(row['nodeId'] ?? ''), idea: String(row['idea'] ?? '')}
        if (['submit','back','forceBack','toCreator'].includes(String(row['action']))) {
          try {
            guard()
            assertInstance = await recheckHandlingWaiting(ds, String(row['busRowid'] ?? ''))
            guard()
          } catch (cause) {
            onTransportAttempt(false)
            throw Error('本人待办、步骤或实例复核未通过，本次未发送审批，请重查原任务及办理结果', {cause})
          }
        }
        switch (row['action']) {
          case 'append': await appendClient.addReceiveUsers({rowid: curStepId, WFOBJID: flowObjId}, readFlowAppendReceivers(row['receiveUsers']), onTransportAttempt); break
          case 'submit': {
            const nextNode = Array.isArray(row['nextNode']) ? row['nextNode'].map((node: unknown) => {
              if (!isRecord(node) || typeof node['NodeId'] !== 'string') throw Error('审批节点输入无效')
              const users = node['ExecUserList']
              return {NodeId: node['NodeId'], ExecUserList: Array.isArray(users) ? users.filter((user: unknown): user is string => typeof user === 'string') : []}
            }) : []
            await client.submitOrStart({flowId: String(row['flowId'] ?? ''), flowObjId, curStepId, nextNode,
              formKey: String(row['formKey'] ?? ''),
              ...(row['formParams'] === undefined || row['formParams'] === '' ? {} : {formParams: readFlowFormParams(row['formParams'])}),
              busRowid: String(row['busRowid'] ?? ''), idea: params.idea, isReturn: row['isReturn'] === true, notifyType: String(row['notifyType'] ?? '')}, onTransportAttempt)
            break
          }
          case 'back': await client.backByHistory(params, onTransportAttempt); break
          case 'forceBack': await client.forceBack(params, onTransportAttempt); break
          case 'toCreator': await client.rejectToCreator(params, onTransportAttempt); break
          case 'revoke': await client.revokeCurrentStep(flowObjId, curStepId, onTransportAttempt); break
          default: throw Error('审批提交结构尚未绑定；本命令不派发')
        }
      },
      captureStepQuery: () => {
        const steps = ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
        if (!steps) throw Error('审批命令缺少宿主步骤查询')
        return steps.captureReadResult()
      },
    }).binding()
  }}}
}
