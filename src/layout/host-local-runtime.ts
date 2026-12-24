/**
 * @module app:layout/host-local-runtime
 * 职责：为宿主界面状态（主题开关、项目上下文选择、系统设置与本机缓存列表）装配本地 static-data DataSet 与 PageRuntime，供标准组件按 dataViewKey 绑定。
 * 边界：不持久化、不访问后端、不授予任何业务数据权限；字段编辑经 onFieldEdit 回传宿主状态，宿主状态变化经 write 写回当前行。
 * AI用途：核对宿主本地字段如何绑定标准组件，以及关闭工作区时应释放的资源。
 */
import {SparkData, buildDataViewKey, type DataRow, type DataSet, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'

/** 本地列；首列为主键。 */
export type HostLocalColumn = Readonly<{
  /** 本地表中用于绑定视图的列名。 */
  name: string;
  /** 限定本地列采用字符串或布尔值。 */
  type: 'string' | 'boolean'
}>
/** 本地表：列定义与初始行。 */
export type HostLocalTable = Readonly<{
  /** 本地视图可用的列声明。 */
  columns: readonly HostLocalColumn[];
  /** 装配视图时载入的本地记录。 */
  rows: DataRow[]
}>
/** scenarioId 只标识本次宿主本地空间，不对应正式数据空间。 */
export type HostLocalRuntimeInput = Readonly<{
  /** 为当前宿主调用声明的场景标识。 */
  scenarioId: string;
  /** 按表键组织的本地列定义与初始行。 */
  tables: Readonly<Record<string, HostLocalTable>>
}>
/** 字段编辑回调：field 为字段名，value 为编辑后的值。 */
export type HostLocalFieldEdit = (field: string, value: unknown) => void

const VIEW_ID = 'default'
const LOCAL_PAGE_SIZE = 1000

/**
 * 将宿主界面状态装配为本地场景与页面实例，统一处理字段回传和释放。
 * @property runtime 本次调用独占的页面运行实例。
 */
export class HostLocalRuntime {
  private writing = false

  /** 将宿主本地数据集、场景标识和页面实例绑定到同一生命周期。 */
  private constructor(
    readonly runtime: PageRuntime,
    private readonly dataSet: DataSet,
    private readonly scenarioId: string,
  ) {}

  /** 按声明创建本地空间并向实例装入各表记录。 */
  static async create(input: HostLocalRuntimeInput): Promise<HostLocalRuntime> {
    const tables = Object.fromEntries(Object.entries(input.tables).map(([tableName, table]) => [tableName, {
      tableName, resourceType: 'static-data',
      columns: table.columns.map((column, index) => index === 0 ? {...column, isPrimaryKey: true} : {...column}),
      views: {[VIEW_ID]: {pageSize: LOCAL_PAGE_SIZE, rows: table.rows}},
    }]))
    const dataSet = SparkData.createDataSet({dataSetName: '宿主界面状态', scenarioId: input.scenarioId, tables})
    const runtime = new PageRuntime({pageId: `host-local:${input.scenarioId}`, scenarioIds: [input.scenarioId], loadScenario: () => Promise.resolve(dataSet)})
    await runtime.load()
    const local = new HostLocalRuntime(runtime, dataSet, input.scenarioId)
    for (const tableName of Object.keys(input.tables)) {
      const view = local.view(tableName)
      view.commitMode = 'staged'
      const first = view.rows[0]
      const id = first ? view.getPkKey(first) : undefined
      if (id !== undefined) view.setCurrentRowById(id)
    }
    return local
  }

  /** 本地表默认视图的完整绑定键。 */
  key(tableName: string): DataViewKey {
    return buildDataViewKey(tableName, VIEW_ID, this.scenarioId)
  }

  /** 按本地表名解析本实例下的视图。 */
  view(tableName: string): DataView {
    const view = this.dataSet.getView(tableName, VIEW_ID)
    if (!view) throw new Error(`HOST_LOCAL_VIEW_MISSING: ${tableName}`)
    return view
  }

  /** 宿主值写回当前编辑行；写回期间不触发 onFieldEdit，避免把宿主自身的变化再回传给宿主。 */
  write(tableName: string, id: string, values: Readonly<Record<string, unknown>>): void {
    const view = this.view(tableName)
    this.writing = true
    try {
      for (const [field, value] of Object.entries(values)) {
        if (view.getEditingRow(id)?.[field] !== value) view.updateEditingValue(id, field, value)
      }
    } finally {
      this.writing = false
    }
  }

  /** 整批替换选项行（选项视图无编辑）。 */
  replaceRows(tableName: string, rows: DataRow[]): void {
    this.view(tableName).replaceRows(rows)
  }

  /** 订阅本地表的用户字段编辑；值未变化或来自 write 的事件不回传。 */
  onFieldEdit(tableName: string, handler: HostLocalFieldEdit): () => void {
    return this.dataSet.onAnyViewChange({editingFieldChanged: (table, viewId, event) => {
      if (this.writing || table !== tableName || viewId !== VIEW_ID || event.nextValue === event.previousValue) return
      handler(event.field, event.nextValue)
    }})
  }

  /** 释放本地页面调用持有的资源。 */
  dispose(): void {
    this.runtime.dispose()
    if (!this.dataSet.destroyed) this.dataSet.destroy()
  }
}
