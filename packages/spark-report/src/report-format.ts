/**
 * @module @spark-appworks/spark-report:report-format
 * 职责：业务报表页面的展示格式与应用名称冗余回填。
 * 边界：只读写调用方传入的正式DataView编辑态，不发起查询或保存。
 * AI用途：按正式应用键和可读名称核对报表头，展示格式不得用于匹配身份。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

export const reportFieldText = (row: Readonly<DataRow> | undefined, field: string): string => {
  const raw = row?.[field]
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}

export function formatReportDay(value: unknown): string {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  return text ? text.slice(0, 10) : '-'
}

export const isReportFlagOn = (value: unknown): boolean => value === 1 || value === true || value === '1' || value === 'true'

/** 报表头编辑行、原记录键及用于核对所选应用名称的正式目录。 */
type AppNameSync = Readonly<{
  /** 提供当前应用信息的来源视图。 */
  info: DataView;
  /** 同步应用名称所用的目录视图。 */
  apps: DataView;
  /** 用于操作及回读本次原记录的正式行键。 */
  id: string | number;
  /** 保留本次查询身份的原始记录。 */
  row: Readonly<DataRow>
}>

/** 报表头的 modname 随所选应用系统冗余存储，提交前按当前选项回填；未选应用返回提示。 */
export function syncReportAppName({info, apps, id, row}: AppNameSync): string | undefined {
  const key = row['modid']
  const validKey = typeof key === 'string' ? key.length > 0 && key.trim() === key : typeof key === 'number' && Number.isFinite(key)
  if (!validKey) return '请选择应用系统'
  if (!apps.isCompleteResult() || apps.scopeFilter || apps.filterExpression) return '应用目录未完整读取，请重新加载'
  const matches = apps.rows.filter(item => apps.fieldAccess(item, 'rowid').read === 'visible' && apps.getPkKey(item) === key)
  const app = matches[0]
  if (!app || matches.length !== 1) return '请选择应用系统'
  const name = apps.fieldAccess(app, 'AppDesc').read === 'visible' ? reportFieldText(app, 'AppDesc') : ''
  if (!name) return '应用名称不可用，请重新选择'
  if (row['modname'] !== name) info.updateEditingValue(id, 'modname', name)
  return undefined
}

/** 正式引用不得以去除空格后的显示值替代。 */
export function reportReference(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string' || value.trim() !== value) throw Error('报表头与启用版本不一致，请核对原引用')
  return value
}

/** 未知状态不能按停用处理。 */
export function isReportVersionActive(value: unknown): boolean {
  if (isReportFlagOn(value)) return true
  if (value === false || value === 0 || value === '0' || value === 'false') return false
  throw Error('报表版本状态无效')
}
