/**
 * @module app:views/features/integration/api-management/ui/interface-list/interface-list-workspace
 * 职责：组织接口视图键、路径参数同步、单次调用命令和输出字段推导。
 * 边界：定义由页面经原视图编辑，调用交给命令视图，结果未知时不重发。
 * AI用途：同步参数时区分显式空值和缺失键，按原调用回执推导输出。
 */
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import {currentInterfaceReceipt, type InterfaceReceipt} from '@/platform-adapters/resources/integration/api-management/registered-interface-call-resource'

export const INTERFACE_SCENARIO_ID = 'EC84BD89BDBDF46B1FE5132DD53836E5'
export const interfaceViewKey = (table: string, view = 'default') => buildDataViewKey(table, view, INTERFACE_SCENARIO_ID)
export const INTERFACE_KEYS = {
  interfaces: interfaceViewKey('Base_DataServiceInterface'),
  parameters: interfaceViewKey('_Base_ParamList'),
  references: interfaceViewKey('_Base_ParamList', 'references'),
  headers: interfaceViewKey('Base_InterfaceApi_Headers'),
  outputs: interfaceViewKey('Base_TblField'),
  publicParameters: interfaceViewKey('Base_Interface_PublicParam'),
  bindings: interfaceViewKey('Base_Interface_PublicParam', 'outputBinding'),
  calls: interfaceViewKey('InterfaceCallRequest'),
  paramTypes: interfaceViewKey('ParamType'),
} as const

const PATH_PARAMETER = /\{([^{}]+)\}/g

/** 按地址中的 {参数名} 顺序重建路径参数对象，同名参数保留原值函数；地址无参数时为空文本。 */
export function syncPathParameters(linkUrl: string, pathStr: string): string {
  let existing: Record<string, unknown> = {}
  if (pathStr.trim()) {
    const parsed: unknown = JSON.parse(pathStr)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('原路径参数不是JSON对象，未按请求地址同步')
    existing = Object.fromEntries(Object.entries(parsed))
  }
  const names = [...new Set([...linkUrl.matchAll(PATH_PARAMETER)].map(match => (match[1] ?? '').trim()).filter(Boolean))]
  return names.length ? JSON.stringify(Object.fromEntries(names.map(name => [name, Object.hasOwn(existing, name) ? existing[name] : '']))) : ''
}

/** 结果字段类型须落在“参数类型”字典内：整数int、非整数double、空值按string。 */
function outputType(value: unknown): string {
  if (typeof value === 'boolean') return 'bool'
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'double'
  if (Array.isArray(value)) return 'array'
  if (value !== null && typeof value === 'object') return 'object'
  return 'string'
}

/** 本次接口选择所在的正式视图和同一工作区中的调用命令视图。 */
export type InterfaceCallViews = Readonly<{
  /** 承载接口调用记录的视图。 */
  calls: DataView;
  /** 用于解析已登记接口的目录视图。 */
  interfaces: DataView
}>
const unconfirmed = (view: DataView) => view.hasUnconfirmedSave

/** 经调用命令资源对当前接口发起一次真实调用；明确失败时移除本次命令行，结果未知时保留待放弃，从不重新发送。 */
export async function invokeApi(input: InterfaceCallViews): Promise<InterfaceReceipt> {
  const {calls, interfaces} = input
  if (calls.hasUnconfirmedSave) throw new Error('上次调用结果未知，请核对原请求，勿重复调用')
  const row = interfaces.currentRow, interfaceId = row ? interfaces.getPkKey(row) : undefined
  if (!row || interfaceId === undefined) throw new Error('请先选择接口')
  const resultFilter = String(interfaces.getEditingRow(interfaceId)?.['resultPath'] ?? '').trim() || '$'
  const added = await calls.addRow({interfaceId, resultFilter}), id = calls.getPkKey(added)
  if (id === undefined) throw new Error('调用命令缺少原生身份')
  calls.setCurrentRow(added)
  try {
    const dataSet = calls.dataSet
    if (!dataSet) throw new Error('调用命令缺少所属数据空间')
    await dataSet.saveRecord(calls,id)
  } catch (error) {
    if (!calls.destroyed && !unconfirmed(calls) && calls.dirtyTracking.isPendingCreate(id)) await calls.removeRow(id)
    throw error
  }
  const receipt = currentInterfaceReceipt(calls)
  if (!receipt || !calls.currentRow || calls.getPkKey(calls.currentRow) !== id) throw Error('原调用结果已失效，请核对当前输入')
  return receipt
}

/** 明确放弃结果未知的调用；不撤销服务端可能已执行的调用。 */
export function abandonInterfaceCall(calls: DataView): void {
  const dataSet = calls.dataSet, journal = dataSet?.saveJournal
  const target = journal?.views[0], id = target?.ids[0]
  if (!dataSet || !journal?.batchId || journal.views.length !== 1 || target?.owner !== 'command'
    || target.state !== 'unknown' || target.tableName !== calls.tableName || target.viewId !== calls.viewId
    || dataSet.getView(target.tableName,target.viewId) !== calls || target.ids.length !== 1
    || id === undefined || !calls.dirtyTracking.isPendingCreate(id)) {
    throw new Error('调用结果缺少原命令批次，无法放弃')
  }
  if (!calls.abandonUnconfirmedSave()) throw new Error('调用结果仍待核验，无法放弃')
  calls.discardPendingChanges([id])
  dataSet.abandonPreparedSaveJournal(journal.batchId)
}

/** 按一次已确认调用的结果成员推导的输出名称和参数类型。 */
export type InterfaceOutputField = Readonly<{
  /** 接口输出字段在记录中的键名。 */
  enname: string;
  /** 服务声明的输出字段类型。 */
  DataType: string
}>

/** 调用结果须为JSON对象；每个成员生成一个输出字段。 */
export function outputFieldsOf(result: string): readonly InterfaceOutputField[] {
  let parsed: unknown = result
  try {parsed = JSON.parse(result)} catch {parsed = result}
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('调用结果不是对象，无法生成输出字段')
  return Object.entries(parsed).map(([enname, value]) => ({enname, DataType: outputType(value)}))
}
