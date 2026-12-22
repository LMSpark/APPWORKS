/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/query/runtime-bindings
 * 职责：为原审批工作台装配只读选项投影并捕获正式步骤/实例。
 * 边界：装配查询能力，写命令另按本人原待办检查。
 * AI用途：为审批工作台准备选项和候选视图，复核步骤及流程实例归属。
 */
import {captureUniqueFlowStep} from '../../flow-step-identity'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {LowcodeDataSpaceAssemblerInput} from '@/platform-adapters/data-space/assembler'
import {createFlowRunOptionsBinding} from './options-binding'
import {createFlowRunCandidatesBinding} from './candidates-binding'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {createHistoryBinding} from './history-binding'
import {createFlowRunContinuationBinding} from './continuation-binding'
import {createFlowRunPageClient, type FlowRunPageClientOptions} from '../flow-run-page-client'
import {FLOW_WORKBENCH_SCENARIO_ID, FLOW_MONITOR_SCENARIO_ID} from '../../flow-runtime-client'
import {isRecord} from '@spark-appworks/spark-utils'
import {createFlowAppendDictionaryBindings} from '../../flow-append-user/dictionary-bindings'
import {createFlowAppendOptionsBinding} from '../../flow-append-user/options-binding'
import {createFlowAppendUserClient} from '../../flow-append-user/flow-append-user-client'
import {captureFlowWorkbenchInstance} from '../flow-run-page-runtime'

/** 为原工作台注入查询场景、传输、执行范围与宿主有效性检查。 */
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
export function createApprovalOptionsBindings(input: Input): Pick<LowcodeDataSpaceAssemblerInput, 'projectionBindings'> {
  if (input.config.scenarioId !== FLOW_WORKBENCH_SCENARIO_ID) return {}
  const tables = input.config.toJSON()['tables'], declared = isRecord(tables) ? tables['ApprovalOptions'] : undefined
  if (!isRecord(declared) || declared['resourceType'] !== 'logical-view' || declared['resourceId'] !== 'workflow:approval-options' || Object.hasOwn(declared, 'modelBinding')) throw Error('审批选项投影声明无效')
  const candidates = isRecord(tables) ? tables['ApprovalCandidates'] : undefined
  if (!isRecord(candidates) || candidates['resourceType'] !== 'logical-view' || candidates['resourceId'] !== 'workflow:approval-candidates' || Object.hasOwn(candidates, 'modelBinding')) throw Error('审批候选投影声明无效')
  const projections: ProjectionBindings = {...createFlowAppendDictionaryBindings(input), ApprovalOptions: view => {
    const ds = view.dataSet
    const guard = () => {input.assertCurrent(); if (!ds || ds.destroyed || view.destroyed || ds.getView('ApprovalOptions') !== view) throw Error('审批选项空间已失效')}
    const client = createFlowRunPageClient({http: input.http, readScope: input.readScope, scenarioId: FLOW_MONITOR_SCENARIO_ID, assertCurrent: guard})
    return createFlowRunOptionsBinding({view, client, guard, captureTarget: params => {
      guard()
      const steps = ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP'), objects = ds?.getView('WFOBJ_FLOW')
      const matches = steps?.rows.filter(row => row['rowid'] === params.stepId) ?? []
      const step = matches[0]
      if (!steps || matches.length !== 1 || !step) throw Error('审批选项缺少唯一正式步骤')
      const assertStep = captureUniqueFlowStep(steps, step, ['rowid', 'WFOBJID'])
      const assertObject = captureFlowWorkbenchInstance(objects, {objectId: step['WFOBJID'], modelId: params.modelId ?? '', businessRowId: params.busRowId ?? ''})
      return () => {
        guard()
        assertStep()
        assertObject()
        if (ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP') !== steps || ds.getView('WFOBJ_FLOW') !== objects) {
          throw Error('审批选项原步骤或实例视图已变化')
        }
      }
    }})
  }, ApprovalCandidates: view => {
    const ds = view.dataSet, source = ds?.getView('ApprovalOptions', 'default')
    if (!source) throw Error('审批人员候选缺少原选项视图')
    return createFlowRunCandidatesBinding({view, source, guard: () => {
      input.assertCurrent()
      if (ds?.destroyed || ds?.getView('ApprovalOptions', 'default') !== source) throw Error('审批人员候选空间已失效')
    }})
  }, AppendOptions: view => {
    const ds = view.dataSet, source = ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
    if (!source) throw Error('追加配置缺少原步骤视图')
    const guard = () => {
      input.assertCurrent()
      if (ds?.destroyed || view.destroyed || ds?.getView('AppendOptions') !== view) throw Error('原追加配置空间已失效')
    }
    const client = createFlowAppendUserClient({http: input.http, readScope: input.readScope, scenarioId: FLOW_MONITOR_SCENARIO_ID, assertCurrent: guard})
    return createFlowAppendOptionsBinding({view, source, client, guard})
  }, AppendCandidates: view => {
    const source = view.dataSet?.getView('AppendOptions')
    if (!source) throw Error('追加候选缺少原配置视图')
    return createFlowRunCandidatesBinding({view, source, resourceId: 'workflow:append-candidates', guard: input.assertCurrent})
  }, ApprovalHistory: view => {
    const guard = input.assertCurrent
    const client = createFlowRunPageClient({http:input.http, readScope:input.readScope, scenarioId:FLOW_MONITOR_SCENARIO_ID, assertCurrent:guard})
    return createHistoryBinding({view, client, user:() => readLowcodePrincipal()?.userId, guard})
  }, ApprovalContinuation: view => {
    const ds = view.dataSet, source = ds?.getView('ApprovalOptions')
    if (!source) throw Error('自动后继缺少原办理选项')
    const guard = () => {input.assertCurrent(); if (ds?.destroyed || view.destroyed) throw Error('自动后继空间已失效')}
    const client = createFlowRunPageClient({http: input.http, readScope: input.readScope, scenarioId: FLOW_MONITOR_SCENARIO_ID, assertCurrent: guard})
    return createFlowRunContinuationBinding({view, source, client, guard})
  }}
  return {projectionBindings: bindWorkbenchViews(projections)}
}

type ProjectionBindings = NonNullable<LowcodeDataSpaceAssemblerInput['projectionBindings']>

/** 仅向原工作台的登记视图装配。普通场景可有同名表，不能借用工作台投影。 */
function bindWorkbenchViews(projections: ProjectionBindings): ProjectionBindings {
  const bindings: Record<string, ProjectionBindings[string]> = {}
  for (const [name, factory] of Object.entries(projections)) {
    bindings[name] = view => {
      const ds = view.dataSet
      const assertView = () => {
        if (ds?.scenarioId !== FLOW_WORKBENCH_SCENARIO_ID || ds.destroyed || view.destroyed ||
          view.dataSet !== ds || view.tableName !== name || view.viewId !== 'default' || ds.getView(name) !== view) {
          throw Error('审批工作台投影与原登记视图不符')
        }
      }
      assertView()
      const options = factory(view)
      return {...options, guard: () => {assertView(); options.guard()}}
    }
  }
  return bindings
}
