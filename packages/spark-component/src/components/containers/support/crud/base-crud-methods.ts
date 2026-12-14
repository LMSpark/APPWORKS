/**
 * @module @spark-appworks/spark-component:components/containers/support/crud/base-crud-methods
 * 职责：提供 base crud methods 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * BaseContainerApi 通用实现工厂
 *
 * Form / Detail / List 可直接展开使用；Table 展开后覆盖 setCurrentRow / setCurrentRowById。
 */
import type { DataView, DataRow } from '@spark-appworks/spark-data'
import type { ValueRef } from '../../../shared-types.js'
import type { BaseContainerApi } from './base-container-api.js'
import { createCancelledCrudResult } from '../interactionControl.js'
import type { EventDispatcher } from '../useEventDefaults.js'

async function addRowThroughCurrentOwner(view: DataView, row: DataRow) {
  if (!view.requiresExplicitIdentitySubmission || !Object.hasOwn(row, view.primaryKey)) return view.addRow(row)
  if (!view.supportsExplicitIdentityCreate) return view.addRow(row)
  const value = row[view.primaryKey]
  if ((typeof value !== 'string' && typeof value !== 'number')
    || (typeof value === 'string' && value.trim().length === 0)
    || (typeof value === 'number' && !Number.isFinite(value))) {
    throw new Error(`DATA_VIEW_NEW_ROW_IDENTITY: ${view.primaryKey} 必须是非空字符串或有限数字`)
  }
  return view.addRowWithIdentity({field: view.primaryKey, value},
    Object.fromEntries(Object.entries(row).filter(([field]) => field !== view.primaryKey)))
}

export function createBaseCrudMethods(
  resolvedView: ValueRef<DataView | null>,
  dispatch: EventDispatcher,
): BaseContainerApi {
  function assertOriginalView(view: DataView) {
    if (resolvedView.value !== view) throw new Error('COMPONENT_VIEW_STALE: 业务确认期间视图已切换')
  }
  return {
    getDataSource() {
      return resolvedView.value ?? null
    },
    getCurrentRow() {
      return resolvedView.value?.currentRow ?? null
    },
    async refresh() {
      const view = resolvedView.value
      if (!view) return
      await view.refresh()
      assertOriginalView(view)
    },
    async addRow(row) {
      const view = resolvedView.value
      if (!view) return null
      const { cancel } = await dispatch('add-row', row)
      if (cancel) return createCancelledCrudResult<DataRow>('addRow cancelled by business handler')
      assertOriginalView(view)
      return await addRowThroughCurrentOwner(view, row)
    },
    async editRowById(id, patch) {
      const view = resolvedView.value
      if (!view) return false
      const { cancel } = await dispatch('edit-row', id, patch)
      if (cancel) return createCancelledCrudResult<DataRow>('editRowById cancelled by business handler')
      assertOriginalView(view)
      return await view.editRowById(id, patch)
    },
    async removeRow(id) {
      const view = resolvedView.value
      if (!view) return false
      const { cancel } = await dispatch('remove-row', id)
      if (cancel) return createCancelledCrudResult<boolean>('removeRow cancelled by business handler')
      assertOriginalView(view)
      return await view.removeRow(id)
    },
    appendRow(row) {
      resolvedView.value?.appendRow(row)
    },
    updateRowById(id, patch) {
      return resolvedView.value?.updateRowById(id, patch) ?? false
    },
    deleteRowById(id) {
      return resolvedView.value?.deleteRowById(id) ?? false
    },
    setCurrentRow(row) {
      resolvedView.value?.setCurrentRow(row ?? null)
    },
    setCurrentRowById(id) {
      return resolvedView.value?.setCurrentRowById(id ?? null) ?? false
    },
  }
}
