/**
 * @module @spark-appworks/spark-data:strategies/query/option-query-delegate
 * 职责：封装选项字段完整查询，不替换主视图行集。
 * 边界：不授予额外权限；staleness 由宿主身份快照判定。
 * AI用途：检查候选查询如何隔离主视图，以及来源改变后如何拒收迟到结果。
 */

import { sameQueryReplacementValue } from '../../data-view/data-view-query-replacement'
import { DataTreeField } from '../../core/tree-field'
import { DataViewFilter } from '../../query/filter/data-view-filter'
import type { DataView } from '../../data-view/data-view'
import type { DataTable } from '../../data-table'
import type {
  DataViewOptionQueryOptions, DataViewQueryExecutor, DataViewQueryIdentity,
  DataViewResourceIdentity,
} from '../../data-view/data-view-query-save-types'
import type { DataFieldMemberRef } from '../../core/data-field-member'
import type { DataRow, DataViewQueryContext, ViewMetadata } from '../../types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'

/** 选项查询宿主：仅暴露编排所需的窄入口。 */
type OptionQueryHost = Readonly<{
  /** 取得当前操作所绑定的命名视图。 */
  readonly getView: () => DataView
  /** 核对视图生命周期，实例已释放则中止。 */
  readonly checkDestroyed: () => void
  /** 建立派生查询前核对原视图状态。 */
  readonly assertDerivedQueryAllowed: (kind: 'options' | 'named-view') => void
  /** 读取当前装载轮次，用于丢弃迟到结果。 */
  readonly getCurrentLoadRequestId: () => number
  /** 取得视图所属的表实例。 */
  readonly getDataTable: () => DataTable | null
  /** 取得当前表为视图装配的查询执行器。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 区分本地配置数据与正式查询结果。 */
  readonly isLocalConfiguration: () => boolean
  /** 定位本次查询的模型与执行上下文。 */
  readonly queryIdentity: () => DataViewQueryIdentity
  /** 合并查询范围与当前视图的筛选条件。 */
  readonly mergeRemoteFilters: (cascade: DataViewFilterTree | undefined, user: DataViewFilterTree | undefined) => DataViewFilterTree | undefined
  /** 读取计算字段依赖的运行上下文。 */
  readonly getComputedContext: () => unknown
  /** 为临时视图配置计算上下文。 */
  readonly applyTemporaryComputedContext: (view: DataView) => void
  /** 取得候选查询所绑定的资源身份。 */
  readonly getResourceIdentity: () => DataViewResourceIdentity | undefined
  /** 向指定视图挂接候选查询表。 */
  readonly attachOptionQueryTableOn: (view: DataView, table: DataTable, primaryKey: string) => void
  /** 更新指定视图的本地筛选结果。 */
  readonly replaceLocalFilterRowsOn: (view: DataView, rows: DataRow[]) => void
  /** 按指定视图的条件筛选本地记录。 */
  readonly filteredLocalRowsOn: (view: DataView, filter: DataViewFilter | undefined, context: DataViewQueryContext) => DataRow[]
  /** 为独立查询建立临时视图。 */
  readonly createTemporaryView: (config: ViewMetadata, tableName: string, viewId: string) => DataView
  /** 将查询执行器绑定到指定视图。 */
  readonly bindQueryExecutorOn: (temporary: DataView, executor: DataViewQueryExecutor, resource?: DataViewResourceIdentity) => void
  /** 关联候选查询所用的数据表。 */
  readonly bindOptionQueryTable: (table: DataTable, primaryKey: string) => void
}>

/** 选项完整行集查询委托。 */
export class OptionQueryDelegate {
  /** 接入原视图的执行器与临时视图装配能力，供独立候选查询使用。 */
  constructor(private readonly host: OptionQueryHost) {}

  /**
   * Query one complete option set without replacing this view's rows or query permission.
   * @throws 来源声明只允许原绑定实例时在捕获输入及查询前拒绝；选项结果不完整或不可读时拒绝。
   */
  async queryOptionRows(options: DataViewOptionQueryOptions): Promise<DataRow[]> {
    const view = this.host.getView()
    this.host.checkDestroyed()
    this.host.assertDerivedQueryAllowed('options')
    const table = this.host.getDataTable()
    const dataSet = table?.dataSet
    const executor = this.host.getQueryExecutor()
    if (!table || !dataSet || dataSet.destroyed || (!executor && !this.host.isLocalConfiguration())) {
      throw new Error('DATA_VIEW_OPTIONS_UNBOUND: 选项查询需要存活的正式模型查询绑定')
    }
    dataSet.formalQueryGuard?.()
    const identity = executor ? this.host.queryIdentity() : undefined
    const fields = [...options.fields]
    if (fields.length === 0 || fields.some(field => typeof field !== 'string' || !field
      || field === '_pk' || field.startsWith('lingma_sys_'))
      || new Set(fields).size !== fields.length) {
      throw new Error('DATA_VIEW_OPTIONS_FIELDS: 必须指定非空且唯一的输出字段')
    }
    const declared = new Set(view.columns.map(column => column.name))
    for (const field of fields) {
      if (!declared.has(field)) throw new Error(`DATA_VIEW_OPTIONS_FIELD: 字段未声明或未投影 ${field}`)
    }
    const config = structuredClone(view.toJson())
    const memberFields = [config.treeConfig?.parentIdField, config.treeConfig?.orderField]
      .filter((field): field is DataFieldMemberRef => typeof field === 'object')
    const scalarFields = new Set([...view.effectivePkFields, ...(Array.isArray(config.valueField) ? config.valueField : config.valueField === undefined ? [] : [config.valueField]),
      ...(config.labelField === undefined ? [] : [config.labelField]),
      ...(config.treeConfig ? [config.treeConfig.idField ?? view.primaryKey, config.treeConfig.textField ?? config.labelField ?? 'label'] : [])])
    const optionFilter = this.host.mergeRemoteFilters(config.filterExpression, options.filter)
    const computedDefinition = this.optionContextSignature(this.host.getComputedContext())
    const mergedContext = structuredClone({ ...config.queryContext, ...options.context })
    const tableDefinition = JSON.stringify({ modelBinding: table.modelBinding, columns: table.columns })
    const requestId = this.host.getCurrentLoadRequestId()
    const primaryKey = view.primaryKey
    const isCurrent = () => !view.destroyed && !dataSet.destroyed && this.host.getDataTable() === table
      && this.host.getQueryExecutor() === executor && this.host.getCurrentLoadRequestId() === requestId
      && view.primaryKey === primaryKey && sameQueryReplacementValue(view.toJson(), config)
      && this.optionContextSignature(this.host.getComputedContext()) === computedDefinition
      && JSON.stringify({ modelBinding: table.modelBinding, columns: table.columns }) === tableDefinition
      && (identity === undefined || (this.host.queryIdentity().scenarioId === identity.scenarioId
      && this.host.queryIdentity().metaName === identity.metaName))
    const temporary = this.host.createTemporaryView({ ...config, rows: [] }, view.tableName, view.viewId)
    try {
      this.host.attachOptionQueryTableOn(temporary, table, primaryKey)
      this.host.applyTemporaryComputedContext(temporary)
      temporary.autoCurrentFirst = false
      temporary.autoSelectFirst = false
      temporary.treeMode = 'flat'
      if (executor) {
        this.host.bindQueryExecutorOn(temporary, executor, this.host.getResourceIdentity())
        const result = await temporary.loadFromServer({ pagination: 'paged', page: 1, allPages: true, treeMode: 'flat',
          ...(optionFilter === undefined ? {} : { filter: optionFilter }),
          context: mergedContext })
        if (!result.success || temporary.total !== temporary.rows.length) {
          throw new Error('DATA_VIEW_OPTIONS_INCOMPLETE: 选项查询未返回完整结果')
        }
      } else {
        const parsed = optionFilter === undefined ? undefined : DataViewFilter.parse(optionFilter)
        if (parsed && !parsed.ok) throw new Error(parsed.issues.map(issue => issue.message).join('; '))
        this.host.replaceLocalFilterRowsOn(temporary, this.host.filteredLocalRowsOn(temporary, parsed?.value, mergedContext))
      }
      if (!isCurrent()) throw new Error('DATA_VIEW_OPTIONS_STALE: 选项来源已改变')
      dataSet.formalQueryGuard?.()
      return temporary.rows.map(row => {
        const option: DataRow = {}
        for (const field of fields) {
          if (!Object.hasOwn(row, field) || temporary.fieldAccess(row, field).read !== 'visible') {
            throw new Error(`DATA_VIEW_OPTIONS_FIELD: 字段缺失或不可读 ${field}`)
          }
          const value = row[field]
          const members = memberFields.filter(member => member.field === field)
          for (const member of members) DataTreeField.read(row, member)
          if (value !== null && typeof value !== 'string' && typeof value !== 'boolean'
            && !(typeof value === 'number' && Number.isFinite(value))
            && (members.length === 0 || scalarFields.has(field))) {
            throw new Error(`DATA_VIEW_OPTIONS_VALUE: 字段不是标量 ${field}`)
          }
          Object.defineProperty(option, field, { value: members.length ? structuredClone(value) : value, enumerable: true, writable: true, configurable: true })
        }
        return option
      })
    } finally {
      temporary.destroy()
    }
  }

  /** 为当前候选查询装配表实例。 */
  attachOptionQueryTable(table: DataTable, primaryKey: string): void {
    this.host.bindOptionQueryTable(table, primaryKey)
  }

  /** 用于判断候选查询上下文是否改变的签名。 */
  optionContextSignature(context: unknown): string {
    const seen = new Set<object>()
    const visit = (value: unknown): void => {
      if (value === null || typeof value === 'string' || typeof value === 'boolean') return
      if (typeof value === 'number' && Number.isFinite(value)) return
      if (typeof value !== 'object' || seen.has(value)
        || (Object.getPrototypeOf(value) !== Object.prototype && !Array.isArray(value))) {
        throw new Error('DATA_VIEW_OPTIONS_CONTEXT: 计算上下文必须是可比较的 JSON 值')
      }
      seen.add(value)
      if (Array.isArray(value)) {
        if (Reflect.ownKeys(value).some(key => key !== 'length' && (typeof key !== 'string'
          || !/^(0|[1-9]\d*)$/.test(key)))) {
          throw new Error('DATA_VIEW_OPTIONS_CONTEXT: 计算上下文数组不能有附加字段')
        }
        for (let index = 0; index < value.length; index++) {
          if (!Object.hasOwn(value, index)) throw new Error('DATA_VIEW_OPTIONS_CONTEXT: 计算上下文数组不能有空位')
          visit(value[index])
        }
      } else {
        for (const key of Reflect.ownKeys(value)) {
          const descriptor = Object.getOwnPropertyDescriptor(value, key)
          if (typeof key !== 'string' || !descriptor?.enumerable || !('value' in descriptor)) {
            throw new Error('DATA_VIEW_OPTIONS_CONTEXT: 计算上下文不能有隐藏字段')
          }
          visit(descriptor.value)
        }
      }
      seen.delete(value)
    }
    visit(context)
    return JSON.stringify(context)
  }
}