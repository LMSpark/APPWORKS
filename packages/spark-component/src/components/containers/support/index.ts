/**
 * @module @spark-appworks/spark-component:components/containers/support/index
 * 职责：汇集可取消交互、事件默认行为、行编辑与增删改操作的公共方法。
 * 边界：将事件和编辑方法提供给容器，持久化依赖数据视图。
 * AI用途：为多种容器复用同一套行操作流程。
 */
export {
  runControlledInteraction,
  createCancellableControl,
  isCancellableControl,
  createCancelledCrudResult,
} from './interactionControl.js'
export type {
  CancellableControl,
  InteractionControl,
  CancelableHandler,
  AddRowHandler,
  EditRowHandler,
  RemoveRowHandler,
  RowClickHandler,
  CurrentRowChangeHandler,
  RowSelectionHandler,
} from './interactionControl.js'

export {
  useEventDefaults,
} from './useEventDefaults.js'
export type {
  EventDefaultDeclaration,
  EventDispatcher,
} from './useEventDefaults.js'

export {
  isCrudResult,
  isCrudSuccess,
  getCrudErrorMessage,
} from './crud/crud-result-helpers.js'

export { createCrudEventDefaults, createCrudDispatcher } from './crud/crud-defaults.js'

export type {
  BaseCrudContainerApi,
  BaseContainerApi,
  VisibilityContainerApi,
} from './crud/base-container-api.js'

export { createBaseCrudMethods } from './crud/base-crud-methods.js'
export {useDataViewRecordEditing} from './crud/useDataViewRecordEditing.js'
export type {DataViewRecordEditing,DataViewRecordEditingInput,DataViewRecordEditingFinish} from './crud/useDataViewRecordEditing.js'

export { createToolbarScope, createRowScope, createCurrentRowScope } from './scope/scopeFactories.js'
