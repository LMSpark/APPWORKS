/**
 * @module @spark-appworks/spark-data:query/formal-owner/query/query-aggregation
 * 职责：校验既有ValueFun在GetData请求字段中的聚合适用范围。
 * 边界：复用单值函数解析；仅规范安全请求覆盖，不执行值函数、不改模型定义。
 * AI用途：检查聚合字段覆盖是否符合正式来源的值函数声明。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { DataViewFilterFunctionContext, DataViewFilterValueFunction } from '../../filter/data-view-filter-contract'
import { getDataViewFilterFunctionDefinitions } from '../../filter/data-view-filter-catalog'
import type {FormalModelField} from '../model/formal-model'
import {parseDataSpaceValueFunction, parseOptionalDataSpaceValueFunction} from './value-function'

/** 查询聚合所需的正式字段身份及后端字段类型。 */
type DataSpaceAggregateField = Pick<FormalModelField, 'canonicalName' | 'name' | 'type'>

const functions = {Sum: 'SUM', Count: 'COUNT', Avg: 'AVERAGE', Min: 'MIN', Max: 'MAX'} as const

/** 正式字段继承的统计函数只决定结果边界，保留模型原声明，不生成请求覆盖。 */
export function hasModelAggregate(field: Pick<FormalModelField, 'raw'>): boolean {
  const raw = field.raw['ValueFun'] ?? field.raw['valueFun']
  const value = typeof raw === 'string' ? parseOptionalDataSpaceValueFunction(raw) : raw
  if (!isRecord(value)) return false
  const type = value['Type']
  return type === 'GetGroupData' || typeof type === 'string' && Object.hasOwn(functions, type)
}

/** GetData安全聚合合同；名称与Java FunctionEnum及五种值函数子类一致。 */
export class DataSpaceQueryAggregation {
  /**
   * 请求字段位置的标准值函数编辑目录；仅提供本类可执行合同中的聚合。
   * @returns 覆盖共享目录的可用性，不执行函数、不改变正式模型或授予查询能力。
   */
  static editorContext(): DataViewFilterFunctionContext {
    return {definitions: getDataViewFilterFunctionDefinitions({}).map(definition => ({...definition,
      enabled: () => definition.type === 'GetGroupData' || Object.hasOwn(functions, definition.type)}))}
  }
  /** 校验分组标记；正整数表示参与分组，数值不代表优先级；0不代表清除整个模型的缺省分组。 */
  static group(value: unknown): number {
    if (value === undefined) return 0
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('SPARK_QUERY_GROUP: 分组必须是非负整数')
    return value
  }

  /**
   * 将视图JSON声明或已解析值函数规范为GetData安全聚合；空值表示不覆盖模型。
   * 仅允许当前正式字段自身，不能夹带跨表引用或任意表达式。Field由当前查询字段Name确定。
   * @param value valueFunction字符串或已解析的ValueFun对象。
   * @param field 正式输出字段；核对Name、输出名及后端计算/引用字段类型。
   */
  static normalize(value: unknown, field: DataSpaceAggregateField): DataViewFilterValueFunction | undefined {
    if (value === undefined || value === null || value === '') return undefined
    if (['引用', '计算字段'].includes(field.type)) throw new Error('SPARK_QUERY_AGGREGATE: 后端计算或引用字段尚不支持请求级聚合')
    const input = typeof value === 'string' ? parseDataSpaceValueFunction(value, field.name, field.canonicalName) : value
    if (!isRecord(input)) throw new Error('SPARK_QUERY_AGGREGATE: 聚合必须是值函数对象')
    const Type = input['Type']
    const type = Type === 'GetGroupData' ? input['ValType']
      : Object.entries(functions).find(([name]) => name === Type)?.[1]
    const allowed = Type === 'GetGroupData' ? ['Type', 'ValType', 'Field'] : ['Type', 'Field']
    if (!Object.values(functions).some(candidate => candidate === type)
      || Object.keys(input).some(key => !allowed.includes(key))
      || Object.hasOwn(input, 'Field') && input['Field'] !== field.canonicalName && input['Field'] !== field.name) {
      throw new Error(`SPARK_QUERY_AGGREGATE: ${field.canonicalName}仅支持本字段的Sum、Count、Avg、Min、Max`)
    }
    return {Type: 'GetGroupData', ValType: String(type)}
  }
}
