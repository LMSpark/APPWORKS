/**
 * @module @spark-appworks/spark-component:components/containers/data-views/RendererForm/zero-code
 * 职责：封装 RendererForm（r-form）的 zero-code 行为层，向配置动作和脚本暴露稳定的组件操作 API。
 * 边界：只编排 table-level/data-view-container 的运行时能力、原生组件引用和事件控制，不声明视觉 props，也不持久化业务数据。
 * AI用途：当动作、脚本或 ClassModel 需要调用 renderer form 的选择、刷新、编辑、分页或树/表操作时，使用本模块确认 API 语义。
 */
import { watch } from 'vue'
import type { DataView } from '@spark-appworks/spark-data'
import { isRecord, type LoggerApi } from '@spark-appworks/spark-utils'
import { resolveDataViewRow, resolveReactiveRow } from '../../support/scope/row-mirror-sync.js'
import {
  createContainerCrudContext,
  getNativeRefValue,
} from '../zero-code-shared.js'
import type { RendererFormApi } from './types'
import type { ValueRef } from '../../../shared-types.js'

type NativeFormLike = {
  /** 原生表单公开的字段状态，不能将尚未结束的校验当作成功。 */
  fields?: ReadonlyArray<{validateState?: string}>
  validate?: () => Promise<boolean>
  resetFields?: () => void
  clearValidate?: () => void}

function isNativeFormLike(value: unknown): value is NativeFormLike {
  if (typeof value !== 'object' || value === null) return false
  return (!('validate' in value) || typeof value.validate === 'function')
    && (!('resetFields' in value) || typeof value.resetFields === 'function')
    && (!('clearValidate' in value) || typeof value.clearValidate === 'function')
}

/** 将表单的声明式操作关联到当前视图、表单数据和原生表单实例。 */
type RendererFormZeroCodeOptions = {
    /** 组件属性集合。 */
props: Readonly<Record<string, unknown>>
    /** 当前表单操作所针对的视图引用，切换视图后需重新校验。 */
resolvedView: ValueRef<DataView | null>
    /** 表单绑定的当前行模型，原生校验与字段读取使用同一份数据。 */
formModel: Record<string, unknown>
    /** 原生表单实例引用，校验期间实例变化会使本次结果失效。 */
nativeFormRef: ValueRef<unknown>
    /** 诊断日志接口。 */
logger: LoggerApi}

export function createRendererFormZeroCode(options: RendererFormZeroCodeOptions) {
  const { props, resolvedView, formModel, nativeFormRef } = options

  const { baseMethods, assertActive } = createContainerCrudContext({
    props,
    resolvedView,
  })

  let validationSequence = 0
  const formApi: RendererFormApi = {
    ...baseMethods,
    getFormData() {
      assertActive()
      return formModel
    },
    getNativeForm() {
      assertActive()
      return getNativeRefValue(nativeFormRef, isNativeFormLike)
    },
    async validate() {
      assertActive()
      const form = getNativeRefValue(nativeFormRef, isNativeFormLike)
      if (!form || typeof form.validate !== 'function') return false
      const view = baseMethods.getDataSource()
      const row = view?.currentRow
      const sequence = ++validationSequence
      // 同一行也可能在等待期间改动后又恢复。只监听本次校验，避免保存字段副本。
      const invalidate = () => { if (sequence === validationSequence) validationSequence++ }
      const stop = watch(() => formModel, invalidate, { deep: true, flush: 'sync', once: true })
      // 非枚举的原行身份不参与深度监听。同值换行、切换视图或原生表单后切回也要作废原校验。
      const stopBinding = watch([
        () => resolvedView.value, () => nativeFormRef.value, () => resolveReactiveRow(formModel),
      ], invalidate, { flush: 'sync', once: true })
      try {
        if (await form.validate() !== true || sequence !== validationSequence
          || nativeFormRef.value !== form
          || baseMethods.getDataSource() !== view || view?.currentRow !== row) return false
        return !form.fields?.some(field => field.validateState === 'validating' || field.validateState === 'error')
      } catch {
        return false
      } finally {
        stopBinding()
        stop()
      }
    },
    resetFields() {
      assertActive()
      const form = getNativeRefValue(nativeFormRef, isNativeFormLike)
      if (!form || typeof form.resetFields !== 'function') return
      form.resetFields()
    },
    clearValidate() {
      assertActive()
      const form = getNativeRefValue(nativeFormRef, isNativeFormLike)
      if (!form || typeof form.clearValidate !== 'function') return
      form.clearValidate()
    },
    getFieldValue(field) {
      assertActive()
      return formModel[field]
    },
    setFieldValue(field, value) {
      assertActive()
      // 固定行可与游标不同。只允许原视图的原行进入编辑，镜像由视图事件同步。
      const view = baseMethods.getDataSource()
      const row = resolveDataViewRow(view, formModel)
      const id = row && view ? view.getPkKey(row) : undefined
      const formProps = props['formProps']
      if (!view || !row || id === undefined || !field.trim() || field.trim() !== field
        || props['disabled'] === true || (isRecord(formProps) && formProps['disabled'] === true)
        || view.fieldAccess(row, field).write !== 'allowed') {
        throw new Error('FORM_FIELD: 当前表单行或字段不可编辑')
      }
      view.updateEditingValue(id, field, value)
    },
  }

  return {
    formApi,
  }
}
