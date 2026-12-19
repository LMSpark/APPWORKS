/**
 * @module @spark-appworks/spark-component:components/containers/support/crud/crud-defaults
 * 职责：声明新增、编辑和移除行的默认事件，并为处理方创建派发器。
 * 边界：允许补充事件声明，具体行变更由处理方执行。
 * AI用途：核对容器操作事件的名称与默认处理配置。
 */
import { useEventDefaults, type EventDefaultDeclaration, type EventDispatcher } from '../useEventDefaults.js'

export function createCrudEventDefaults(
  extraDeclarations: Readonly<Record<string, EventDefaultDeclaration>> = {},
): Readonly<Record<string, EventDefaultDeclaration>> {
  return {
    'add-row': {},
    'edit-row': {},
    'remove-row': {},
    ...extraDeclarations,
  }
}

export function createCrudDispatcher(
  handlerSource: Readonly<Record<string, unknown>>,
  extraDeclarations: Readonly<Record<string, EventDefaultDeclaration>> = {},
): { dispatch: EventDispatcher } {
  return useEventDefaults(createCrudEventDefaults(extraDeclarations), handlerSource)
}
