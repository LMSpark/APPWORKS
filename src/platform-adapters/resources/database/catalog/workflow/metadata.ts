/**
 * @module app:lowcode/resources/database/catalog/workflow/metadata
 * 职责：为当前表的工作流定义列表装配标准字段及状态字典。
 * 边界：仅描述工作流目录展示，不执行流程或修改流程定义。
 * AI用途：按当前数据集的状态视图解析标签，保留工作流定义的原字段。
 */
import {buildDataViewKey, type DataSet, type SparkNode} from '@spark-appworks/spark-data'
import {DATABASE_CATALOG_WORKFLOW_STATUS_DICT_MODEL} from '../table-view'

export const DATABASE_CATALOG_WORKFLOW_LIST_FIELDS: SparkNode[] = [
  {type: 'r-text', props: {field: 'name', label: '名称', width: 160, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'workflow_key', label: '工作流编码', width: 160, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'description', label: '描述', width: 200, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'status', label: '状态', width: 96}},
  {type: 'r-text', props: {field: 'version', label: '版本号', width: 96}},
]

export const DATABASE_CATALOG_WORKFLOW_FILTER_FIELDS: SparkNode[] = [
  {type: 'r-text', props: {field: 'name', label: '名称', placeholder: '名称', filterOperator: 'contains'}},
  {type: 'r-text', props: {field: 'workflow_key', label: '工作流编码', placeholder: '工作流编码', filterOperator: 'contains'}},
  {type: 'r-text', props: {field: 'description', label: '描述', placeholder: '描述', filterOperator: 'contains'}},
  {type: 'r-text', props: {field: 'status', label: '状态', placeholder: '状态', filterOperator: 'eq'}},
]

export function databaseCatalogHasWorkflowStatusDictionary(dataSet: DataSet): boolean {
  return Boolean(dataSet.getView(DATABASE_CATALOG_WORKFLOW_STATUS_DICT_MODEL, 'default'))
}

export function buildDatabaseCatalogWorkflowListFields(dataSet: DataSet): SparkNode[] {
  const scenarioId = dataSet.scenarioId?.trim()
  const statusKey = scenarioId && databaseCatalogHasWorkflowStatusDictionary(dataSet)
    ? buildDataViewKey(DATABASE_CATALOG_WORKFLOW_STATUS_DICT_MODEL, 'default', scenarioId)
    : undefined
  if (!statusKey) return DATABASE_CATALOG_WORKFLOW_LIST_FIELDS
  return DATABASE_CATALOG_WORKFLOW_LIST_FIELDS.map(node => {
    if (node.type !== 'r-text' || node.props?.['field'] !== 'status') return node
    return {
      type: 'r-select',
      props: {
        field: 'status',
        label: '状态',
        width: 96,
        optionDataViewKey: statusKey,
        labelField: 'txt',
        valueField: 'val',
        readonly: true,
      },
    }
  })
}
