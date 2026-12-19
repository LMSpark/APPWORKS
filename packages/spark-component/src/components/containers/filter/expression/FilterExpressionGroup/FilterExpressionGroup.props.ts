/**
 * @module @spark-appworks/spark-component:components/containers/filter/expression/FilterExpressionGroup/FilterExpressionGroup.props
 * 职责：递归过滤分组的交互输入。边界：共享编辑器草稿与字段约束，不拥有查询；AI用途：可用此合同配置嵌套分组编辑。
 */
import type { DataColumn, DataViewFilterField, DataViewFilterFunctionContext } from '@spark-appworks/spark-data'
import type {
  FilterExpressionEditorDraft, FilterExpressionEditorGroup,
} from '../FilterExpressionEditor/FilterExpressionEditor.props'

/** 单个分组与共享草稿的递归渲染输入，深度和条件数限制由编辑器统一提供。 */
export type FilterExpressionGroupProps = {
  /** 当前组件正在编辑的条件分组。 */
  group: FilterExpressionEditorGroup
  /** 各级条件共享的编辑草稿。 */
  draft: FilterExpressionEditorDraft
  /** 过滤条件可选用的字段及其操作符。 */
  fields: ReadonlyArray<DataViewFilterField & Pick<DataColumn, 'label'>>
  /** 同一过滤编辑上下文，用于函数摘要；编辑及执行权限仍由原责任方核验。 */
  functionContext?: DataViewFilterFunctionContext
  /** 当前分组在草稿中的嵌套深度。 */
  depth: number
  /** 限制条件组可嵌套的层数。 */
  maxDepth: number
  /** 限制草稿可包含的条件数量。 */
  maxRules: number
  /** 禁止用户在当前交互中修改或选择。 */
  disabled?: boolean
  /** 嵌套分组在自身工具栏提供删除入口；根组不删除，清空由完整编辑器处理。 */
  removable?: boolean
}
