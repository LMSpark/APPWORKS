/**
 * @module @spark-appworks/spark-reference-data:dimension-source-binding
 * 职责：在同一蓝图节点按原绑定核对来源、事件编码、绑定版本和载荷版本。
 * 边界：只接收本次正式可读的身份。平台注册表和执行域存续由宿主核验。
 * AI用途：读取绑定后交给多个编辑器时共用，禁止把历史协议版本当成当前绑定版本。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {hasBindingScope} from './dimension-binding-rows'
import {readDimensionVersion} from './dimension-reference'

/** 本次蓝图节点及已确认的主数据空间。 */
type BindingScope = Readonly<{
  /** 原蓝图所属应用。 */
  applicationId: string
  /** 原蓝图节点键。 */
  nodeId: string
  /** 节点已保存的主数据空间键。 */
  dataSpaceId: string
}>

/** 同一执行域内接收原绑定的子编辑器，检查用途时不推导授权。 */
type BindingUsage = BindingScope & Readonly<{
  /** 事件限数据模型，提交协议限业务结果投影。 */
  consumer: 'event' | 'policy'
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

/** 核对同一绑定从主窗到两个独立子窗的正式身份。 */
export class DimensionSourceBindings {
  /** 必须在本次查询中可见的列，含未被当前编辑器直接显示的字段。 */
  static readonly fields = Object.freeze(['id', 'source_kind', 'source_application_id', 'source_node_id', 'source_model_id',
    'source_model_meta_name', 'source_contract_id', 'projection_role', 'event_code', 'binding_version', 'payload_version'])

  /** 模型保存和交接共用同一正整数规则，不用隐式数值转换代替版本核对。 */
  static versions(row: Readonly<DataRow>): Pick<DimensionSourceSavedBinding, 'bindingVersion' | 'payloadVersion'> {
    return {bindingVersion: readDimensionVersion(row, '来源绑定', 'binding_version'),
      payloadVersion: readDimensionVersion(row, '事件载荷', 'payload_version')}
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
    const sourceKind = row['source_kind']
    if (sourceKind !== 'data-model' && sourceKind !== 'platform-event') throw Error('来源绑定类型无效')
    const platform = sourceKind === 'platform-event'
    const modelId = identity(row['source_model_id'], '模型键', platform)
    const modelMetaName = identity(row['source_model_meta_name'], '模型注册名', platform)
    const contractId = identity(row['source_contract_id'], '平台事件合同键', !platform)
    if (platform ? modelId || modelMetaName : contractId) throw Error('来源绑定的模型与平台合同不能混用')
    const projectionRole = identity(row['projection_role'], '投影用途', true) || 'business-result'
    if (projectionRole !== 'business-result' && (platform || projectionRole !== 'source-voucher')) throw Error('来源绑定的投影用途无效')
    return Object.freeze({applicationId, nodeId, dataSpaceId, id: identity(row['id'], '行键'), sourceKind,
      eventCode: identity(row['event_code'], '事件编码'), modelId, modelMetaName, contractId, projectionRole, ...this.versions(row)})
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
