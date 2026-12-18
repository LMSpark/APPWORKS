/**
 * @module app:views/features/data-platform/data-set-management/design/ui/node-panel/configuration/DataSpaceTableConfiguration.props
 * 职责：声明模型绑定编辑区的请求方案与本地字段两种呈现。
 * 边界：同一次挂载固定编辑区类型，查询与保存沿用原模型视图。
 * AI用途：区分模型接口与保存策略编辑和本地列编辑。
 */
import type {DataSpaceModelFieldsProps} from '../fields/DataSpaceModelFields.props'

/** 同一模型绑定定义的编辑区；两种呈现复用DataView查询、草稿及保存。 */
export type DataSpaceTableConfigurationProps = DataSpaceModelFieldsProps & {
  /** 默认requests编辑api/crudConfig，columns编辑本地字段定义。实例生命周期内不切换。 */
  section?: 'requests' | 'columns'
}
