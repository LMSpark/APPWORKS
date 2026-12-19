/**
 * @module @spark-appworks/spark-data:strategies/cascade/field-cascade-definition
 * 职责：校验字段级联定义及依赖图。
 * 边界：不发起选项查询，不能用本空间同名视图替代外部空间来源。
 * AI用途：检查当前空间的引用和环路，跨空间选项来源留到运行时核验。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { DataSet } from '../../dataset/dataset'
import type { DataViewFieldCascade } from '../../types'

function object(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`FIELD_CASCADE_CONFIG: ${path} 必须是对象`)
  return value
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error(`FIELD_CASCADE_CONFIG: ${path}.${key} 未知`)
  }
}

function name(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
    throw new Error(`FIELD_CASCADE_CONFIG: ${path} 必须是非空原始名称`)
  }
  return value
}

function scalar(value: unknown, path: string): string | number | boolean | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))) return value
  throw new Error(`FIELD_CASCADE_CONFIG: ${path} 必须是 JSON 标量`)
}

/** 字段输入级联的唯一形状、引用和依赖图校验。 */
export class DataViewFieldCascadeDefinition {
  /** 把声明解析为可核验的字段级联配置。 */
  static parse(input: unknown): DataViewFieldCascade {
    const value = object(input, 'viewCascades.field')
    exactKeys(value, ['kind', 'cascadeId', 'tableName', 'viewId', 'valueFormat', 'targetField',
      'parents', 'optionsView', 'valuePolicy'], 'viewCascades.field')
    if (value['kind'] !== 'field' || (value['valueFormat'] !== 'native' && value['valueFormat'] !== 'selection-string')) {
      throw new Error('FIELD_CASCADE_CONFIG: kind/valueFormat 无效')
    }
    const cascadeId = name(value['cascadeId'], 'cascadeId')
    const tableName = name(value['tableName'], 'tableName')
    const viewId = name(value['viewId'], 'viewId')
    const targetField = name(value['targetField'], 'targetField')
    if (!Array.isArray(value['parents']) || value['parents'].length === 0) {
      throw new Error('FIELD_CASCADE_CONFIG: parents 必须是非空数组')
    }
    const parents = value['parents'].map((inputParent: unknown) => {
      const parent = object(inputParent, 'parents')
      exactKeys(parent, ['tableName', 'viewId', 'field', 'parameter'], 'parents')
      return { tableName: name(parent['tableName'], 'parents.tableName'), viewId: name(parent['viewId'], 'parents.viewId'),
        ...(parent['field'] === undefined ? {} : { field: name(parent['field'], 'parents.field') }),
        parameter: name(parent['parameter'], 'parents.parameter') }
    })
    if (new Set(parents.map(parent => JSON.stringify([parent.tableName, parent.viewId, parent.field]))).size !== parents.length
      || new Set(parents.map(parent => parent.parameter)).size !== parents.length) {
      throw new Error('FIELD_CASCADE_CONFIG: parents 字段或参数重复')
    }
    const options = object(value['optionsView'], 'optionsView')
    exactKeys(options, ['scope', 'tableName', 'viewId'], 'optionsView')
    const optionsView = { ...(options['scope'] === undefined ? {} : { scope: name(options['scope'], 'optionsView.scope') }),
      tableName: name(options['tableName'], 'optionsView.tableName'), viewId: name(options['viewId'], 'optionsView.viewId') }
    const policy = object(value['valuePolicy'], 'valuePolicy')
    exactKeys(policy, ['mode', 'clearValue'], 'valuePolicy')
    const mode = policy['mode']
    let valuePolicy: DataViewFieldCascade['valuePolicy']
    if (mode === 'retain') {
      if ('clearValue' in policy) throw new Error('FIELD_CASCADE_CONFIG: retain 不接受 clearValue')
      valuePolicy = { mode }
    } else if (mode === 'clear' || mode === 'retain-valid') {
      if (!Object.hasOwn(policy, 'clearValue')) throw new Error('FIELD_CASCADE_CONFIG: clearValue 必填')
      const raw = policy['clearValue']
      const clearValue = Array.isArray(raw) ? raw.map((item: unknown) => {
        const parsed = scalar(item, 'clearValue')
        if (parsed === null) throw new Error('FIELD_CASCADE_CONFIG: 多选清空数组不接受 null 项')
        return parsed
      }) : scalar(raw, 'clearValue')
      if (value['valueFormat'] === 'selection-string' && clearValue !== null && typeof clearValue !== 'string') {
        throw new Error('FIELD_CASCADE_CONFIG: selection-string 的 clearValue 必须为字符串或 null')
      }
      valuePolicy = { mode, clearValue }
    } else throw new Error('FIELD_CASCADE_CONFIG: valuePolicy.mode 无效')
    for (const field of [targetField, ...parents.flatMap(parent => parent.field === undefined ? [] : [parent.field])]) {
      if (field === '_pk' || field.startsWith('lingma_sys_')) throw new Error(`FIELD_CASCADE_CONFIG: 框架字段 ${field}`)
    }
    return { kind: 'field', cascadeId, tableName, viewId, valueFormat: value['valueFormat'],
      targetField, parents, optionsView, valuePolicy }
  }

  /** 检查整组字段级联声明的引用与约束。 */
  static validateAll(cascades: readonly unknown[]): DataViewFieldCascade[] {
    const fields: DataViewFieldCascade[] = []
    const ids = new Set<string>()
    const targets = new Set<string>()
    for (const input of cascades) {
      const cascade = object(input, 'viewCascades')
      if (cascade['cascadeId'] !== undefined) {
        const id = name(cascade['cascadeId'], 'cascadeId')
        if (ids.has(id)) throw new Error(`FIELD_CASCADE_DUPLICATE: cascadeId ${id}`)
        ids.add(id)
      }
      if (cascade['kind'] !== 'field') continue
      const field = this.parse(cascade)
      const target = JSON.stringify([field.tableName, field.viewId, field.targetField])
      if (targets.has(target)) throw new Error(`FIELD_CASCADE_DUPLICATE: target ${target}`)
      targets.add(target)
      fields.push(field)
    }
    const byTarget = new Map(fields.map(field => [JSON.stringify([field.tableName, field.viewId, field.targetField]), field]))
    const visiting = new Set<string>()
    const visited = new Set<string>()
    const visit = (key: string): void => {
      if (visiting.has(key)) throw new Error('FIELD_CASCADE_CYCLE: 字段输入依赖成环')
      if (visited.has(key)) return
      visiting.add(key)
      const definition = byTarget.get(key)
      if (definition) {
        for (const parent of definition.parents) {
          visit(JSON.stringify([parent.tableName, parent.viewId, parent.field]))
        }
      }
      visiting.delete(key)
      visited.add(key)
    }
    for (const key of byTarget.keys()) visit(key)
    return fields
  }

  /** 同伴空间的选项来源在运行解析时核验，这里只核本 DataSet 的视图。 */
  static validateViews(definitions: readonly DataViewFieldCascade[], hasView: (tableName: string, viewId: string) => boolean): void {
    for (const definition of definitions) {
      if (!hasView(definition.tableName, definition.viewId)
        || (definition.optionsView.scope === undefined && !hasView(definition.optionsView.tableName, definition.optionsView.viewId))
        || definition.parents.some(parent => !hasView(parent.tableName, parent.viewId))) {
        throw new Error(`FIELD_CASCADE_VIEW: 视图不存在 ${definition.cascadeId}`)
      }
    }
  }

  /** 按已装配实例检查级联源和目标。 */
  static validateRuntime(definitions: readonly DataViewFieldCascade[], dataSet: DataSet): void {
    this.validateViews(definitions, (tableName, viewId) => dataSet.getView(tableName, viewId) !== undefined)
    for (const definition of definitions) {
      if (definition.optionsView.scope !== undefined && definition.optionsView.scope === dataSet.scenarioId) throw new Error(`FIELD_CASCADE_VIEW: 本空间选项来源不声明 scope ${definition.cascadeId}`)
      const target = dataSet.getView(definition.tableName, definition.viewId)
      const options = definition.optionsView.scope === undefined
        ? dataSet.getView(definition.optionsView.tableName, definition.optionsView.viewId) : undefined
      if (!target || (definition.optionsView.scope === undefined && !options)) throw new Error(`FIELD_CASCADE_VIEW: 视图不存在 ${definition.cascadeId}`)
      const output = new Set(target.columns.map(column => column.name))
      const parentMissing = definition.parents.some(parent => {
        const view = dataSet.getView(parent.tableName, parent.viewId)
        return parent.field !== undefined && !view?.columns.some(column => column.name === parent.field)
      })
      if (!output.has(definition.targetField) || parentMissing) throw new Error(`FIELD_CASCADE_FIELD: 输出字段不存在 ${definition.cascadeId}`)
      if (options) {
        const valueFields = options.valueField ?? (options.effectivePkFields.length === 1 ? options.effectivePkFields[0] : undefined)
        const optionFields = typeof valueFields === 'string' ? [valueFields] : valueFields ?? []
        if (optionFields.length === 0 || [...optionFields, ...(options.labelField === undefined ? [] : [options.labelField])]
          .some(field => !options.columns.some(column => column.name === field))) {
          throw new Error(`FIELD_CASCADE_FIELD: 输出字段不存在 ${definition.cascadeId}`)
        }
      }
      const targetColumn = target.columns.find(column => column.name === definition.targetField)
      if (targetColumn?.computeExpression !== undefined || target.effectivePkFields.includes(definition.targetField)) {
        throw new Error(`FIELD_CASCADE_TARGET: 计算列或主键不可写 ${definition.cascadeId}`)
      }
    }
  }
}
