/**
 * @module app:views/features/data-platform/data-set-management/ui/data-set-auth-fields
 * 职责：把功能明细中的字段名单与显示方式互相投影。
 * 边界：只处理已读取的配置文本，不查询、不保存。
 * AI用途：核对字段可写、必填、脱敏和不显示如何写回原明细字段。
 */

/** 字段显示方式。 */
export type DataSetAuthShowMode = 'display' | 'masked' | 'displayNone'

/** 一条资源字段在授权页上的投影。 */
export type DataSetAuthFieldRow = Readonly<{
  name: string
  label: string
  editable: boolean
  required: boolean
  showMode: DataSetAuthShowMode
}>

function splitNames(value: unknown): string[] {
  if (typeof value !== 'string' || !value.trim()) return []
  const seen = new Set<string>()
  const names: string[] = []
  for (const item of value.split(',')) {
    const name = item.trim()
    if (!name || seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names
}

function joinNames(names: readonly string[]): string {
  return names.join(',')
}

/** 从明细行投影字段权限；名单缺失按未配置处理。 */
export function projectAuthFields(
  fields: ReadonlyArray<Readonly<{name: string; label: string}>>,
  detail: Readonly<Record<string, unknown>> | undefined,
): DataSetAuthFieldRow[] {
  const editable = new Set(splitNames(detail?.['AllowEditFields']))
  const required = new Set(splitNames(detail?.['RequiredFields']))
  const masked = new Set(splitNames(detail?.['DesensitizationFields']))
  const hidden = new Set(splitNames(detail?.['displayNoneFields']))
  return fields.map(field => ({
    name: field.name,
    label: field.label,
    editable: editable.has(field.name) || required.has(field.name),
    required: required.has(field.name),
    showMode: hidden.has(field.name) ? 'displayNone' : masked.has(field.name) ? 'masked' : 'display',
  }))
}

/** 把字段投影写回明细名单字段。 */
export function encodeAuthFields(rows: readonly DataSetAuthFieldRow[]): Readonly<{
  AllowEditFields: string
  RequiredFields: string
  DesensitizationFields: string
  displayNoneFields: string
}> {
  return {
    AllowEditFields: joinNames(rows.filter(row => row.editable && !row.required).map(row => row.name)),
    RequiredFields: joinNames(rows.filter(row => row.required).map(row => row.name)),
    DesensitizationFields: joinNames(rows.filter(row => row.showMode === 'masked').map(row => row.name)),
    displayNoneFields: joinNames(rows.filter(row => row.showMode === 'displayNone').map(row => row.name)),
  }
}

/** 从功能选项文本去掉一个功能标签编号，保留其余唯一编号。 */
export function omitFunctionOptionId(functionoption: unknown, functionNodeId: string): Readonly<{
  removed: boolean
  functionoption: string
}> {
  const removedId = functionNodeId.trim()
  const seen = new Set<string>()
  const next: string[] = []
  let removed = false
  for (const item of splitNames(functionoption)) {
    if (removedId && item === removedId) {
      removed = true
      continue
    }
    if (seen.has(item)) continue
    seen.add(item)
    next.push(item)
  }
  return {removed, functionoption: next.join(',')}
}
