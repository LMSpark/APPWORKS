/**
 * @module app:lowcode/resources/structured-config/logic-view/output/parameter-rules
 * 职责：在原参数模型首写前核对正式名称和本视图设计中的引用。
 * 边界：仅检查本视图，不推断其他调用方或服务端并发条件。
 * AI用途：修改或删除参数前核对本视图引用，保留其他调用方独立验证的边界。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import type {DataView} from '@spark-appworks/spark-data'
import {logicViewParameterReferences, readParameterNames, readStoredDesign} from './publication-inputs'

const registered = new WeakSet<DataView>()

/** 同一工作区重复打开参数面板时只装配一次，保留模型其他保存规则。 */
export function bindParameterRules(view: DataView, id: string, currentFile: () => DataView): void {
  const table = view.dataTable
  if (!table) throw Error('参数模型尚未装配')
  if (registered.has(view)) return
  const fields = ['pid','parname']
  table.setQuerySaveRule({groups:[...(table.querySaveRule?.groups ?? []), {
    fields, validate: () => undefined,
    references: {
      fields, triggerFields:fields, operations:['update','delete'],
      async validate({changes}) {
        const file = currentFile()
        const names = await readParameterNames(view,id)
        if (file !== currentFile()) throw Error('参数所在设计已变化')
        const design = await readStoredDesign(file,id)
        if (file !== currentFile() || file.hasUnconfirmedSave) throw Error('参数所在设计未确认')
        const references = logicViewParameterReferences(parseJsonValue(design))
        const occupied = new Set(names.keys())
        for (const change of changes) {
          const original = change.originalValues?.['parname']
          if (change.originalValues?.['pid'] !== id || change.values['pid'] !== id
            || typeof original !== 'string' || !change.matchesKey(names.get(original))) {
            throw Error('参数名称、归属或原键已变化，请重新核对')
          }
          if (references.has(original)) throw Error('正式设计仍引用参数，请先修改设计并发布')
          if (change.kind === 'update') {
            const next = change.values['parname']
            if (typeof next !== 'string' || !next.trim() || occupied.has(next.trim())) throw Error('参数名称为空或重复')
            occupied.add(next.trim())
          }
        }
      },
    },
  }]})
  registered.add(view)
}
