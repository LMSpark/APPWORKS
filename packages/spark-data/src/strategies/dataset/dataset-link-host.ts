/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-link-host
 * 职责：声明级联与资源关系委托从单个 DataSet 取得所需入口的窄宿主合同。
 * 边界：只暴露具名读取入口与两个定义字段的写入入口；不暴露 DataSet 私有字段，也不提供通用 setter。
 * AI用途：核对级联所需的表和视图查找范围，避免借用其他实例的目标。
 */

import type { DataSet } from '../../dataset/dataset'
import type { DataTable } from '../../data-table'
import type { DataResourceRelation, DataViewCascade } from '../../types'

/**
 * 级联与资源关系宿主：由 DataSet 的懒 getter 以闭包对象构造，每个 DataSet 一份。
 * 读取均为每次调用即时读取（`tables` 会被整体替换）；写入共享状态只有 setResourceRelations、setViewCascades 两个入口，
 * 对应 DataSet 的公开字段 `resourceRelations`、`viewCascades`。
 */
export type DataSetLinkHost = Readonly<{
  /** DataSet 自身；仅作运行时与静态校验器的实参，委托不读取其私有状态。 */
  readonly getDataSet: () => DataSet
  /** 已释放空间抛错，与 DataSet 结构变更入口一致。 */
  readonly assertNotDestroyed: () => void
  /** 列出当前空间中的表实例。 */
  readonly getTables: () => Record<string, DataTable>
  /** 按空间内的表名查找表实例。 */
  readonly getTable: (name: string) => DataTable | undefined
  /** 读取空间声明的资源间关系。 */
  readonly getResourceRelations: () => DataResourceRelation[] | undefined
  /** 写入 `resourceRelations`：仅资源关系的新增、更新与删除使用。 */
  readonly setResourceRelations: (relations: DataResourceRelation[]) => void
  /** 读取视图间显式配置的级联关系。 */
  readonly getViewCascades: () => DataViewCascade[] | undefined
  /** 写入 `viewCascades`：仅级联的新增、更新与删除使用。 */
  readonly setViewCascades: (cascades: DataViewCascade[]) => void
}>
