/**
 * @module @spark-appworks/spark-batch:excel-import/preview
 * 职责：按单组版式核对 v3 解析标记，保留源行定位和网格截断提示。
 * 边界：标记包含扫描过的空行，不能当作导入行或写入回执。不返回原值。
 * AI用途：展示原工作簿中需要人工复核的范围。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {readSingleExportLayout, validateSingleExportLayout} from './layout/definition'

function index(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** 旧版高亮坐标基准不同，多表页的标记没有页码，均不能拼到当前页。 */
export function assertExcelPreviewSheet(layout: string, sheet: number): void {
  const parsed = readSingleExportLayout(layout)
  if (parsed?.document['enabled'] !== true || !index(sheet)) throw Error('请选择启用 v3 版式且已指定工作表的节点')
  validateSingleExportLayout(layout)
  for (const region of [parsed.form, parsed.list, parsed.block]) {
    const bounds = region['bounds']
    if (!isRecord(bounds) || (bounds['sheet'] !== undefined && bounds['sheet'] !== null && bounds['sheet'] !== sheet)) throw Error('预检区域须属于同一工作表')
  }
}

/** 只消费本次 v3 预览的结构信息，按 Excel 行号展示定位，解析异常和网格截断单列。 */
export function readExcelLayoutPreview(value: unknown, sheet: number) {
  if (!isRecord(value) || !index(sheet) || (value['sheetIndex'] !== undefined && value['sheetIndex'] !== null && value['sheetIndex'] !== sheet)
    || !index(value['sourceRowCount']) || !index(value['gridRowCount']) || value['gridRowCount'] > value['sourceRowCount']
    || typeof value['truncated'] !== 'boolean' || (!value['truncated'] && value['gridRowCount'] !== value['sourceRowCount'])
    || !Array.isArray(value['highlights']) || !Array.isArray(value['messages']) || value['messages'][0] !== 'layout.version=3'
    || !Array.isArray(value['sections']) || value['sections'].length !== 1 || !isRecord(value['sections'][0])
    || !isRecord(value['tableLists'])) throw Error('工作表或版式预检响应不完整')
  const scanned = new Set<number>()
  for (const cell of value['highlights']) {
    if (!isRecord(cell) || !index(cell['row']) || !index(cell['col']) || typeof cell['role'] !== 'string'
      || typeof cell['field'] !== 'string' || !cell['field'].trim()) throw Error('版式定位缺少行列或字段')
    if (cell['role'] === 'list') scanned.add(cell['row'] + 1)
  }
  const rows = [...scanned].sort((a, b) => a - b)
  let details = 0
  for (const list of Object.values(value['tableLists'])) {
    if (!Array.isArray(list) || !list.every(isRecord)) throw Error('明细解析格式不完整')
    details += list.length
  }
  const notices = value['messages'].filter((message: unknown) => {
    if (typeof message !== 'string') throw Error('解析提示格式不完整')
    return message !== 'layout.version=3' && !message.startsWith('v3 按 sheetOrder 解析完成')
  }).length
  const locations = rows.length ? rows.slice(0, 12).join('、') + (rows.length > 12 ? '…' : '') : '无'
  return {
    warning: !!notices || value['truncated'] || !details || !rows.length,
    summary: `第 ${sheet + 1} 张表，网格 ${value['gridRowCount']}/${value['sourceRowCount']} 行${
       value['truncated'] ? '（已截断）' : ''}，扫描明细行号 ${locations}，解析明细 ${details} 条，额外提示 ${notices} 条`,
  }
}
