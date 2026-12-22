/**
 * @module @spark-appworks/spark-reference-data:dimension-dictionary
 * 职责：在维度中心当前字典类型的正式明细中检查父项编码，给出选中项的可读路径。
 * 边界：只解释当前可读的编码引用，不判定全库缺失、通用维度归属或写入许可。
 * AI用途：在原视图选择变化或重新查询时重算，禁止把路径用于保存或跨字典重挂。
 */
import {RequestState, type DataView} from '@spark-appworks/spark-data'

/** 本次只读展示。查询或选择变化后重新读取，不缓存业务行。 */
type DictionaryReading = Readonly<{
  /** 原查询可确认的类型编码。 */
  typeCode?: string
  /** 明细已按当前类型取得。字段展示仍由原视图控制。 */
  showItems?: boolean
  /** 仅在当前行整条父链可定位时给出从上到下的原始编码。 */
  path?: readonly string[]
  /** 选中项问题优先，其次提示其他分支的首个问题。 */
  notice?: string
}>

function isCode(value: unknown): value is string {
  return typeof value === 'string' && !!value && value.trim() === value
}

/** 不接受叠加筛选或另一类型的迟到结果。 */
function coversType(items: DataView, typeCode: string): boolean {
  const filter = items.filterExpression
  if (items.scopeFilter || !filter || !('field' in filter) || filter.field !== 'dict_type_code' || filter.operator !== 'eq') return false
  const input = filter.value
  return input !== null && typeof input === 'object' && 'Type' in input && input['Type'] === 'GetInputParam'
    && input['ParamName'] === 'dictTypeCode' && items.queryContext['dictTypeCode'] === typeCode
}

/** 先走当前行，再检查其余分支。已走完的后缀不再展开，深链无需递归。 */
function inspectLinks(parents: ReadonlyMap<string, string | null>, selected: string | undefined): DictionaryReading {
  const checked = new Set<string>()
  let path: string[] | undefined
  function visit(start: string): string | undefined {
    const branch = new Set<string>()
    let code: string | null = start
    while (code !== null && !checked.has(code)) {
      if (branch.has(code)) return `字典项「${code}」的父项引用形成循环`
      const parent = parents.get(code)
      if (parent === undefined) return `在当前字典的可读范围内无法定位父项「${code}」`
      branch.add(code)
      code = parent
    }
    for (const key of branch) checked.add(key)
    if (selected === start) path = [...branch].reverse()
    return undefined
  }
  if (selected) {
    const notice = visit(selected)
    if (notice) return {notice}
  }
  for (const code of parents.keys()) {
    if (checked.has(code)) continue
    const notice = visit(code)
    if (notice) return path ? {path, notice} : {notice}
  }
  return path ? {path} : {}
}

/** 原生主键确认行身份。只在本次类型内以精确编码解析父项，不把缺列解释成顶层。 */
function readItems(items: DataView, typeCode: string): DictionaryReading {
  if (!items.isIdleQueryResult() || !items.isCompleteResult()) return {notice: '字典项未读全，无法核对层级，请刷新'}
  const parents = new Map<string, string | null>()
  let selected: string | undefined
  for (const row of items.rows) {
    items.captureReadRow(row, ['rowid', 'dict_type_code'])
    if (row['dict_type_code'] !== typeCode) return {notice: '字典类型与本次明细不符，请刷新'}
  }
  try {
    for (const row of items.rows) {
      items.captureReadRow(row, ['item_code', 'parent_code'])
      const code = row['item_code'], parent = row['parent_code']
      if (!isCode(code)) return {showItems: true, notice: '字典项编码无效，无法核对层级'}
      if (parents.has(code)) return {showItems: true, notice: `字典项编码「${code}」不唯一，无法核对层级`}
      if (parent !== null && parent !== '' && !isCode(parent)) return {showItems: true, notice: '父项编码缺失或无效，无法核对层级'}
      parents.set(code, parent === '' ? null : parent)
      if (items.currentRow === row) selected = code
    }
  } catch {
    return {showItems: true, notice: '编码或父项编码不可读或已变化，无法核对层级'}
  }
  return {showItems: true, ...inspectLinks(parents, selected)}
}

/** 从同一数据空间的类型目录与 byType 级联检查父链。仅消费已装载结果，不触发读取。 */
export function readDimensionDictionary(types: DataView, items: DataView): DictionaryReading {
  if (types.destroyed || items.destroyed || !types.currentRow || types.requestState !== RequestState.Loaded) return {}
  try {
    const data = types.dataSet
    if (!data || data !== items.dataSet || data.getView('Bil_Dimension_Dict_Type', 'default') !== types
      || data.getView('Bil_Dimension_Dict_Item', 'byType') !== items || types.primaryKey !== 'rowid' || items.primaryKey !== 'rowid'
      || types.dataTable?.modelBinding?.modelName !== 'Bil_Dimension_Dict_Type'
      || items.dataTable?.modelBinding?.modelName !== 'Bil_Dimension_Dict_Item'
      || !types.isIdleQueryResult() || !types.isCompleteResult() || types.filterExpression || types.scopeFilter) {
      return {notice: '无法确认字典类型的查询范围，请刷新'}
    }
    types.captureReadRow(types.currentRow, ['rowid', 'dict_type_code'])
    const typeCode = types.currentRow['dict_type_code']
    for (const row of types.rows) {
      if (row === types.currentRow) continue
      types.captureReadRow(row, ['rowid', 'dict_type_code'])
      if (row['dict_type_code'] === typeCode) return {notice: '字典类型编码不唯一，无法核对层级'}
    }
    if (!isCode(typeCode)) return {notice: '字典类型编码无效，无法核对层级'}
    if (items.requestState !== RequestState.Loaded) return {typeCode}
    if (!coversType(items, typeCode)) return {typeCode, notice: '明细查询范围与所选字典类型不符，请刷新'}
    return {typeCode, ...readItems(items, typeCode)}
  } catch {
    return {notice: '字典类型不可读或原查询已变化，无法核对层级，请刷新'}
  }
}
