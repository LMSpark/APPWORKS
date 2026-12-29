/**
 * @module @spark-appworks/spark-batch:excel-import/preview
 * 职责：按单组版式核对 v3 解析标记，保留源行定位和网格截断提示。
 * 边界：标记包含扫描过的空行，不能当作导入行或写入回执。不返回原值。
 * AI用途：展示原工作簿中需要人工复核的范围。
 */
import {isRecord} from '@spark-appworks/spark-utils'

function index(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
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

/** 同一原件的只读补查。页号从零开始，行列数为本张表的完整大小，禁止使用样例。 */
type SourceGridRequest = Readonly<{
  /** 原动作指定且与三区版式相符的工作表序号。 */
  sheetIndex: number
  /** 原件实有行数，不得改为明细数或目标总量。 */
  maxRows: number
  /** 原件实有列数，包含版式区域外的列。 */
  maxCols: number
}>

/** 宿主绑定已获同意的原文件与执行域。只交付当前请求的 Result，批量包解析后丢弃原格。 */
export type ExcelSourceGridReader = (request: SourceGridRequest) => Promise<unknown>

/** 仅在本次复核过程中使用的矩形文本快照。 */
type SheetGrid = ReadonlyArray<readonly string[]>

function validateGrid(value: unknown, rows: number, cols: number): asserts value is SheetGrid {
  if (!Array.isArray(value) || value.length !== rows) throw Error('工作表网格行数不符')
  for (const line of value) {
    if (!Array.isArray(line) || line.length !== cols) throw Error('工作表网格列数不符')
    for (const cell of line) if (typeof cell !== 'string') throw Error('工作表网格缺少原格文本')
  }
}

/** v3 版式已解析整段明细，只有展示网格受默认上限约束。另查的网格不能替代原解析结果。 */
export async function readSourceGrid(value: unknown, sheet: number, readGrid: ExcelSourceGridReader): Promise<SheetGrid | null> {
  const preview = readExcelLayoutPreview(value, sheet)
  if (!preview.warning) return null
  if (!isRecord(value) || value['truncated'] !== true) throw Error('版式解析存在未解决的提示，未确认来源行')
  const rows = value['sourceRowCount'], cols = value['sourceColCount']
  const height = value['gridRowCount'], width = value['gridColCount'], notices = value['messages']
  if (!index(rows) || !index(cols) || !rows || !cols || rows > 10000 || cols > 512) {
    throw Error('原工作表大小不明或超出完整网格范围，未确认来源行')
  }
  // SheetGridSnapshots 的默认范围及原文。跳过区域、置空和其他消息不能作为截断继续。
  if (height !== Math.min(rows, 2000) || width !== Math.min(cols, 128) || (height === rows && width === cols) ||
    !Array.isArray(notices) || notices.length !== 3 ||
    notices[1] !== `网格已截断：源表 ${rows} 行 × ${cols} 列，本次返回 ${height} 行 × ${width} 列` ||
    notices[2] !== 'v3 按 sheetOrder 解析完成：区域步数=3') throw Error('未确认仅网格截断，无法补读原件')
  const highlights = value['highlights'], lists = value['tableLists']
  const details: unknown = isRecord(lists) && Object.keys(lists).length === 1 ? Object.values(lists)[0] : undefined
  if (!Array.isArray(details) || !details.length || !Array.isArray(highlights) ||
    !highlights.some((item: unknown) => isRecord(item) && item['role'] === 'list')) {
    throw Error('预演未取得明细或原格，不补读工作簿')
  }
  const prefix: unknown = value['grid']
  validateGrid(prefix, height, width)
  const result = await readGrid(Object.freeze({sheetIndex: sheet, maxRows: rows, maxCols: cols}))
  if (!isRecord(result) || result['truncated'] !== false || result['sheetIndex'] !== sheet ||
    result['sourceRowCount'] !== rows || result['sourceColCount'] !== cols ||
    result['gridRowCount'] !== rows || result['gridColCount'] !== cols ||
    !Array.isArray(result['messages']) || result['messages'].length !== 1 ||
    result['messages'][0] !== '仅网格快照，未执行 Layout 解析') throw Error('补读的工作表不符或网格仍不完整')
  const sheets = result['sheets']
  const current: unknown = Array.isArray(sheets) ? sheets[sheet] : undefined
  if (!Array.isArray(sheets) || !sheets.every((entry: unknown, i) => isRecord(entry) && entry['index'] === i) ||
    !isRecord(current) || typeof current['name'] !== 'string' || !current['name'] || current['name'] !== result['sheetName'] ||
    current['rowCount'] !== rows || current['colCount'] !== cols) throw Error('补读的工作表与目录不符')
  const grid: unknown = result['grid']
  validateGrid(grid, rows, cols)
  for (const [i, line] of prefix.entries()) {
    if (line.some((cell, j) => grid[i]?.[j] !== cell)) throw Error('两次读取的原件网格不一致')
  }
  return grid
}
