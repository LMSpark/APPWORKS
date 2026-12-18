/**
 * @module app:views/features/application/smart-bid/domain/content-reference
 * 职责：按投标业务规格§1.2检查引用值形状，不解析事实或受控原对象。
 * 边界：通过不表示版本、权限或业务值有效；敏感ownerRef只核存在，具体身份交原对象合同。
 * AI用途：按引用种类校验字段形状，将原对象的身份与可用性留给所属业务核实。
 */

import {isRecord} from '@spark-appworks/spark-utils'
import {identity} from './identity-shared'

const fieldsByType: Readonly<Record<string, readonly string[]>> = {
  fact: ['factId'], number: ['number', 'unit'], date: ['date'], bool: ['bool'],
  page: ['nodeId'], xref: ['nodeId', 'show'], resource: ['resourceVersionId'], sensitive: ['ownerRef', 'field'],
}
/** 编辑器和校验共用的闭合引用种类，不返回可修改的规则真源。 */
export function contentReferenceTypes():readonly string[] {return Object.freeze(Object.keys(fieldsByType))}
/** 指定种类的正式业务成员；不包含呈现属性，不替调用方选择默认类型。 */
export function contentReferenceFields(type:string):readonly string[] {
  return Object.freeze(Object.hasOwn(fieldsByType,type)?[...fieldsByType[type]??[]]:[])
}

/** 返回引用形状错误；保留零和false，不转换原值或猜默认值。 */
export function validateContentReference(value: unknown): string[] {
  if (!isRecord(value)) return ['REFERENCE_OBJECT']
  const record = value, type = record['type']
  if (typeof type !== 'string' || !Object.hasOwn(fieldsByType, type)) return ['REFERENCE_TYPE']
  const fields = fieldsByType[type] ?? [], errors: string[] = []
  for (const key of Object.keys(record)) if (key !== 'type' && !fields.includes(key)) errors.push(`REFERENCE_FIELD:${key}`)
  for (const key of fields) {
    const field = record[key]
    if (!Object.hasOwn(record, key)) {errors.push(`REFERENCE_MISSING:${key}`); continue}
    if (key === 'bool') {
      if (typeof field !== 'boolean') errors.push('REFERENCE_BOOL')
    } else if (key === 'ownerRef') {
      if (field === null || field === undefined || field === '') errors.push('REFERENCE_OWNER')
    } else if (key === 'factId' || key === 'nodeId' || key === 'resourceVersionId') {
      if (!identity(field)) errors.push(`REFERENCE_TEXT:${key}`)
    } else if (typeof field !== 'string' || field.trim().length === 0) errors.push(`REFERENCE_TEXT:${key}`)
  }
  if (type === 'number' && (typeof record['number'] !== 'string' || !/^-?\d+(?:\.\d+)?$/u.test(record['number']))) errors.push('REFERENCE_NUMBER')
  if (type === 'xref' && record['show'] !== 'title' && record['show'] !== 'number') errors.push('REFERENCE_SHOW')
  if (type === 'date') {
    const date = record['date']
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(date)) errors.push('REFERENCE_DATE')
    else {
      const parsed = new Date(`${date}T00:00:00.000Z`)
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) errors.push('REFERENCE_DATE')
    }
  }
  return errors
}
