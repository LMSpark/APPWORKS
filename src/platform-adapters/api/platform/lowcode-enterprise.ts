/**
 * @module app:platform-adapters/api/platform/lowcode-enterprise
 * 职责：描述企业目录记录与服务字段的对应关系。
 * 边界：企业名称和简称只供展示或合同指定的寻址，不代表当前人管理许可。
 * AI用途：核对企业目录的可见字段和来源标识。
 */
/**
 * 企业目录归一化：GetBaseData 的 wire 字段映射。
 * 企业 wire 键多为 PascalCase（ShortName、ShortCName 等）；目录按记录键与登录简称核对唯一性。
 */
import {isRecord} from '@spark-appworks/spark-utils'

import {readLowcodeQueryItems} from '../core/lowcode-query-items.js'

/** 企业目录条目；shortName 为登录 entName 与域标识。 */
export type LowcodeEnterpriseCatalogItem = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 目录返回的简称，独立于正式身份。 */
  shortName: string
  /** 企业目录中的短编码。 */
  shortCode: string
}>

function catalogText(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new Error('企业目录字段格式无效')
  return value.trim()
}

function enterpriseRowId(row: Record<string, unknown>): string {
  const ids = new Set(['rowid', 'ROWID', 'row_id'].map(key => catalogText(row[key])).filter(Boolean))
  const [id] = ids
  if (ids.size !== 1 || !id) throw new Error('企业目录记录标识缺失或冲突')
  return id
}

function queryItems(value: unknown): readonly unknown[] {
  return readLowcodeQueryItems(value,{label:'企业目录',itemKeys:['Items','items']})
}

/** 构造 Base_Enterprise_Info 企业目录 GetBaseData 查询体。 */
export function enterpriseCatalogQuery(): Readonly<Record<string, unknown>> {
  return {
    Table: [{
      Name: 'Base_Enterprise_Info',
      Type: '数据库表',
      DbName: 'QYVirtualPlat',
      Fields: [
        { Name: 'rowid', FieldType: 'varchar', IsOutput: true },
        { Name: 'ShortCName', FieldType: 'varchar', IsOutput: true },
        { Name: 'ShortName', FieldType: 'varchar', IsOutput: true },
      ],
    }],
  }
}

/** 只合并重复的同一记录。登录简称无法唯一定位企业时交由公开页提示手动输入。 */
export function normalizeEnterpriseCatalog(value: unknown): readonly LowcodeEnterpriseCatalogItem[] {
  const byId = new Map<string, LowcodeEnterpriseCatalogItem>()
  const names = new Set<string>()
  for (const item of queryItems(value)) {
    if (!isRecord(item)) throw new Error('企业目录记录格式无效')
    const id = enterpriseRowId(item)
    const shortName = catalogText(item['ShortName'])
    const shortCode = catalogText(item['ShortCName'])
    if (!shortName) throw new Error('企业目录缺少企业英文简称')
    const previous = byId.get(id)
    if (previous?.shortName === shortName && previous.shortCode === shortCode) continue
    if (previous || names.has(shortName)) throw new Error('企业目录记录与英文简称对应关系冲突')
    names.add(shortName)
    byId.set(id, {id, name: shortCode || shortName, shortName, shortCode})
  }
  return [...byId.values()]
}
