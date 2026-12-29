/**
 * @module @spark-appworks/spark-reference-data:dimension-source-binding
 * 职责：蓝图按原键复核已交接的来源，规则按事件核对至少一个可用来源。
 * 边界：只接收本次正式可读的身份。平台注册表和执行域存续由宿主核验。
 * AI用途：读取绑定后交给多个编辑器时共用，禁止把历史协议版本当成当前绑定版本。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {hasBindingScope} from './dimension-binding-rows'
import {readDimensionVersion} from './dimension-reference'
import {DimensionValidity} from './dimension-validity'

/** 本次蓝图节点及已确认的主数据空间。 */
type BindingScope = Readonly<{
  /** 原蓝图所属应用。 */
  applicationId: string
  /** 原蓝图节点键。 */
  nodeId: string
  /** 节点已保存的主数据空间键。 */
  dataSpaceId: string
}>

/** 同一执行域内的原绑定写前检查和子编辑器交接，检查用途时不推导授权。 */
type BindingUsage = BindingScope & Readonly<{
  /** 绑定自身核原行，事件限数据模型，提交协议限业务结果投影。 */
  consumer: 'binding' | 'event' | 'policy'
}>

/** 供子编辑器复核的原绑定。仅携带必要的身份字段，不含原查询的行或许可。 */
export type DimensionSourceSavedBinding = BindingScope & Readonly<{
  /** 同一来源绑定的正式行键。 */
  id: string
  /** 来源类别，决定使用模型键还是登记合同键。 */
  sourceKind: 'data-model' | 'platform-event'
  /** 来源绑定的事件编码。 */
  eventCode: string
  /** 绑定自身的修订版本。 */
  bindingVersion: number
  /** 事件数据的解释版本，独立于绑定版本。 */
  payloadVersion: number
  /** 绑定的投影用途。 */
  projectionRole: string
  /** 数据模型的正式键，平台事件为空。 */
  modelId: string
  /** 数据模型注册名，平台事件为空。 */
  modelMetaName: string
  /** 平台事件的登记合同键，数据模型为空。 */
  contractId: string
}>

function identity(value: unknown, field: string, optional = false): string {
  if (optional && (value === undefined || value === null || value === '')) return ''
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw Error(`来源绑定的${field}无效`)
  return value
}

/** 数据模型或平台事件的正式来源身份，供同键复查与按事件筛选共用。 */
type SourceOrigin = Pick<DimensionSourceSavedBinding, 'sourceKind' | 'modelId' | 'modelMetaName' | 'contractId'>

/** 来源的两种身份互斥。规则按事件查找来源时没有蓝图数据空间参数。 */
function sourceOrigin(row: Readonly<DataRow>): SourceOrigin {
  const sourceKind = row['source_kind']
  if (sourceKind !== 'data-model' && sourceKind !== 'platform-event') throw Error('来源绑定类型无效')
  const platform = sourceKind === 'platform-event'
  const modelId = identity(row['source_model_id'], '模型键', platform)
  const modelMetaName = identity(row['source_model_meta_name'], '模型注册名', platform)
  const contractId = identity(row['source_contract_id'], '平台事件合同键', !platform)
  if (platform ? modelId || modelMetaName : contractId) throw Error('来源绑定的模型与平台合同不能混用')
  return {sourceKind, modelId, modelMetaName, contractId}
}

const anchorFields = ['id', 'binding_code', 'source_application_id', 'source_node_id', 'source_kind', 'source_model_id',
  'source_model_meta_name', 'source_contract_id', 'event_code', 'payload_version', 'binding_version', 'effective_from', 'effective_to', 'status']

/** 规则只能使用原场景按事件编码完整读取的绑定，不复用按原键或节点过滤的视图。 */
function assertEventScope(view: DataView): void {
  const filter = view.filterExpression
  const param = filter && 'field' in filter && filter.field === 'event_code' && filter.operator === 'eq' && filter.value
  if (view.dataTable?.modelBinding?.modelName !== 'Bil_Dimension_Source_Binding' || view.primaryKey !== 'id'
    || view.scopeFilter || param === null || typeof param !== 'object' || !('Type' in param)
    || param['Type'] !== 'GetInputParam' || param['ParamName'] !== 'eventCode' || Object.keys(param).length !== 2) {
    throw Error('来源锚点须按事件编码完整核验')
  }
}

/** 在本次规则编辑内比对的有效来源。不同应用的同名来源不能互换。 */
type EventSource = SourceOrigin & Pick<DimensionSourceSavedBinding,'applicationId'|'nodeId'|'bindingVersion'|'payloadVersion'> & Readonly<{
  /** 绑定业务编码，须与正式行键一起保持一致。 */
  code: string
  /** 只比较已读取的两端，不推定业务发生时间。 */
  period: DimensionValidity
}>

/** 同一事件可有多个合法来源。复查保留交集，不据列表顺序选定生产来源。 */
class ActiveRuleSources {
  /** 只保留本次按事件查到的有效身份、版本和期间，不复制行凭据。 */
  constructor(private readonly view: DataView, private readonly event: string, private readonly entries: ReadonlyMap<string, EventSource>) {}

  /** 至少一个原应用、节点、来源及版本组合仍有效。 */
  assertRetained(original: ActiveRuleSources): void {
    const now = Date.now()
    if (this.view === original.view && this.event === original.event && !this.view.destroyed) {
      for (const [id, current] of this.entries) {
        const prior = original.entries.get(id)
        if (current.applicationId === prior?.applicationId && current.nodeId === prior.nodeId
          && current.code === prior.code && current.sourceKind === prior.sourceKind && current.contractId === prior.contractId
          && current.modelId === prior.modelId && current.modelMetaName === prior.modelMetaName
          && current.bindingVersion === prior.bindingVersion && current.payloadVersion === prior.payloadVersion
          && current.period.matches(prior.period) && current.period.contains(now)) return
      }
    }
    throw Error('原事件的有效来源、应用、节点、版本或期间已变化，请重新核对')
  }
}

/** 核对来源的正式身份及版本，区分原绑定交接和规则所需的任一可用来源。 */
export class DimensionSourceBindings {
  /** 必须在本次查询中可见的列，含未被当前编辑器直接显示的字段。 */
  static readonly fields = Object.freeze(['id', 'source_kind', 'source_application_id', 'source_node_id', 'source_model_id',
    'source_model_meta_name', 'source_contract_id', 'projection_role', 'event_code', 'binding_version', 'payload_version'])

  /** 模型保存和交接共用同一正整数规则，不用隐式数值转换代替版本核对。 */
  static versions(row: Readonly<DataRow>): Pick<DimensionSourceSavedBinding, 'bindingVersion' | 'payloadVersion'> {
    return {bindingVersion: readDimensionVersion(row, '来源绑定', 'binding_version'),
      payloadVersion: readDimensionVersion(row, '事件载荷', 'payload_version')}
  }

  /** 启用前独立查找同事件的有效来源。调用方负责返回后核原编辑实例和原事件。 */
  static async requireActive(view: DataView, eventCode: string, enabled: (row: Readonly<DataRow>, field: string) => boolean): Promise<ActiveRuleSources> {
    identity(eventCode, '事件编码')
    assertEventScope(view)
    let rows: DataRow[]
    try {
      rows = await view.queryOptionRows({fields: anchorFields, context: {eventCode}})
    } catch (cause) {
      throw Error(`无法完整读取正式来源锚点：${cause instanceof Error ? cause.message : String(cause)}`)
    }
    assertEventScope(view)
    const now = Date.now()
    const entries = new Map<string, EventSource>()
    for (const row of rows) {
      if (row['event_code'] !== eventCode || !enabled(row, 'status')) continue
      const period = DimensionValidity.read(row)
      if (!period?.contains(now)) continue
      // 单个不合格候选不能阻止同一事件的其他有效来源。
      let id: string, source: EventSource
      try {
        id = identity(row['id'], '行键')
        source = {code: identity(row['binding_code'], '绑定编码'), period,
          applicationId: identity(row['source_application_id'], '应用键'), nodeId: identity(row['source_node_id'], '节点键'),
          ...sourceOrigin(row), ...this.versions(row)}
      } catch {continue}
      if (entries.has(id)) throw Error('来源锚点正式键重复')
      entries.set(id,source)
    }
    if (!entries.size) throw Error('启用规则须存在身份完整且在有效期内的已启用来源锚点')
    return new ActiveRuleSources(view,eventCode,entries)
  }

  /** 只解释受支持的协议格式。已有配置版本同样按精确正整数读取，用于版本排序和原草稿复查。 */
  static policyVersion(row: Readonly<DataRow>): number {
    if (readDimensionVersion(row, '来源提交协议', 'protocol_version') !== 1) throw Error('来源提交协议版本不受支持')
    return readDimensionVersion(row, '来源提交配置', 'policy_version')
  }

  /** 只允许在原绑定下建立未启用的第一版协议格式草稿，返回独立的配置版本。 */
  static policyDraft(row: Readonly<DataRow>, saved: DimensionSourceSavedBinding): number {
    if (row['binding_id'] !== saved.id || readDimensionVersion(row, '来源绑定', 'binding_version') !== saved.bindingVersion) {
      throw Error('来源提交协议草稿与原绑定或版本不一致')
    }
    if (row['status'] !== 0 && row['status'] !== '0' && row['status'] !== false) throw Error('来源提交协议仅允许提交未启用的草稿')
    return this.policyVersion(row)
  }

  /** 从已读原行提取用于交接的值。未指定投影用途时沿用原绑定的业务结果语义。 */
  static capture(row: Readonly<DataRow>, scope: BindingScope): DimensionSourceSavedBinding {
    const {applicationId, nodeId, dataSpaceId} = scope
    if (!applicationId || !nodeId || !dataSpaceId || row['source_application_id'] !== applicationId || row['source_node_id'] !== nodeId) {
      throw Error('正式来源绑定不属于当前项目蓝图节点')
    }
    const origin = sourceOrigin(row)
    const projectionRole = identity(row['projection_role'], '投影用途', true) || 'business-result'
    if (projectionRole !== 'business-result' && (origin.sourceKind === 'platform-event' || projectionRole !== 'source-voucher')) throw Error('来源绑定的投影用途无效')
    return Object.freeze({applicationId, nodeId, dataSpaceId, id: identity(row['id'], '行键'), ...origin,
      eventCode: identity(row['event_code'], '事件编码'), projectionRole, ...this.versions(row)})
  }

  /** 只在按原键取得的唯一完整结果中比对。历史版本的取值不参与当前来源身份推导。 */
  static verify(view: DataView, saved: DimensionSourceSavedBinding, scope: BindingUsage): void {
    const [row] = view.rows
    if (!hasBindingScope(view, saved.id, 'Bil_Dimension_Source_Binding') || !view.isIdleQueryResult() || !view.isCompleteResult()
      || !row || view.rows.length !== 1 || view.getPkKey(row) !== saved.id || row['id'] !== saved.id) {
      throw Error('来源绑定必须按原键完整且唯一读取')
    }
    view.captureReadRow(row, this.fields)()
    const current = this.capture(row, scope)
    if (saved.applicationId !== current.applicationId || saved.nodeId !== current.nodeId || saved.dataSpaceId !== current.dataSpaceId) {
      throw Error('维度来源绑定执行域已变化')
    }
    if (saved.sourceKind !== current.sourceKind || saved.contractId !== current.contractId) throw Error('来源绑定类型或平台事件合同已变化')
    if (saved.eventCode !== current.eventCode) throw Error('维度来源绑定事件编码已变化，请刷新后重试')
    if (saved.bindingVersion !== current.bindingVersion) throw Error('来源提交请求绑定版本与正式绑定不一致')
    if (saved.payloadVersion !== current.payloadVersion) throw Error('来源绑定事件载荷版本已变化')
    if (saved.modelId !== current.modelId || saved.modelMetaName !== current.modelMetaName) throw Error('来源绑定模型已变化')
    if (scope.consumer === 'policy' && current.projectionRole !== 'business-result') throw Error('来源提交只允许 business-result 来源绑定')
    if (scope.consumer === 'event' && current.sourceKind !== 'data-model') throw Error('事件维护只允许数据模型来源绑定')
    if (saved.projectionRole !== current.projectionRole) throw Error('来源绑定投影用途已变化')
  }
}
