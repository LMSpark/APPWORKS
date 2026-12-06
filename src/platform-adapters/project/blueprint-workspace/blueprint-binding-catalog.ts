/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-binding-catalog
 * 职责：按拟绑定场景键核对当前人本次可读的正式目录候选。
 * 边界：复用蓝图运行实例的目录查询 owner，只证明候选可见。引用资格和业务数据权限由正式服务分别核定。
 */
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'

const SCENARIO = getSystemScenarioResource('dataSpaceCatalog').scenarioId
const MODEL = 'Base_DataSet'
const VIEW = 'catalog'
const CANDIDATE_FIELDS = ['rowid', 'Name'] as const

/** 选择界面与保存前核对共用的正式目录视图。 */
export const BLUEPRINT_DATA_SPACE_CATALOG_KEY = buildDataViewKey(MODEL, VIEW, SCENARIO)

/** 新增允许暂不绑定，非空绑定必须使用正式场景键。 */
export function newBlueprintBindingId(fields: Readonly<DataRow>): string | undefined {
  const value = fields['conid']
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value) throw Error('拟绑定的数据空间身份无效')
  return value
}

/** 已绑定的新增节点须从正式查询读回同一个节点、父节点及场景。 */
export function assertNewBlueprintBindingReadback(view: DataView, row: DataRow, fields: Readonly<DataRow>): void {
  const scenarioId = newBlueprintBindingId(fields)
  if (scenarioId === undefined) return
  view.captureReadRow(row, ['rowid', 'SysId', 'prowid', 'conid'])()
  if (row['conid'] !== scenarioId) throw Error('新增节点的原数据空间绑定回读不一致')
}

/** 精确查询本批拟引用的场景。原目录的搜索、选中行和分页不会被修改。 */
export async function verifyBlueprintBindingCandidates(catalog: DataView | undefined, ids: ReadonlySet<string>): Promise<void> {
  if (ids.size === 0) return
  if (!catalog || catalog.destroyed || catalog.dataSet?.scenarioId !== SCENARIO || catalog.viewId !== VIEW
    || catalog.dataTable?.modelBinding?.modelName !== MODEL) throw Error('蓝图运行实例缺少正式数据空间目录')
  if ([...ids].some(id => !id.trim() || id.trim() !== id)) throw Error('拟绑定的数据空间身份无效')
  const probe = catalog.createQueryView(`blueprintBindingCatalog_${crypto.randomUUID()}`)
  try {
    probe.queryContext = {...catalog.queryContext}
    probe.sortExpression = []
    probe.filterExpression = {field: 'rowid', operator: 'in', value: [...ids]}
    probe.queryConfig = {...probe.queryConfig, fields: [...CANDIDATE_FIELDS], cacheType: 'none', allPages: true,
      distinct: false, maxRows: ids.size + 1}
    const result = await probe.requestRefresh({defer: false})
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '拟绑定的数据空间查询未完成')
    if (probe.countReported !== true || probe.nextPageAvailable === true || probe.total !== ids.size || probe.rows.length !== ids.size) {
      throw Error('拟绑定的数据空间已不在可见目录中或结果不唯一，请重新选择')
    }
    const remaining = new Set(ids)
    for (const row of probe.rows) {
      probe.captureReadRow(row, CANDIDATE_FIELDS)()
      const key = probe.getPkKey(row)
      const name = row['Name']
      if (typeof key !== 'string' || row['rowid'] !== key || !remaining.delete(key) || typeof name !== 'string' || !name.trim()) {
        throw Error('拟绑定的数据空间目录身份或名称无法确认，请重新选择')
      }
    }
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
