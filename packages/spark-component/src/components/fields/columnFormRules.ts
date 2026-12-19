/**
 * @module @spark-appworks/spark-component:components/fields/columnFormRules
 * 职责：提供 column Form Rules 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 field-level/data-field，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * 列验证规则 → 渲染层表单规则转换
 *
 * 将 spark-data 的框架无关 ColumnValidationRule 转换为渲染层可消费的 rules。
 * 仅在渲染层使用，spark-data 不依赖任何 UI 框架。
 */

import type { ColumnValidationRule } from '@spark-appworks/spark-data'
import type { DataColumn } from '@spark-appworks/spark-data'
import { extractColumnRules } from '@spark-appworks/spark-data'

/** 渲染层 FormItemRule 最小子集（避免引入具体实现类型依赖） */
export type FormItemRule = {
    /** 仅转换校验副本，保存前的正式写回由 DataView 执行。 */
    transform?: (value: unknown) => unknown
    /** 是否必填。 */
required?: boolean
    /** 用户可读消息。 */
message?: string
    /** 执行表单校验的交互时机，如字段失焦。 */
trigger?: string | string[]
    /** 类型标识。 */
type?: string
    /** 校验允许的长度或数值下界。 */
min?: number
    /** 校验允许的长度或数值上界。 */
max?: number
    /** 匹配输入格式的正则表达式。 */
pattern?: RegExp
    /** 执行自定义检查并通过回调报告校验错误。 */
validator?: (rule: unknown, value: unknown, callback: (error?: Error) => void) => void}

/**
 * 将框架无关的 ColumnValidationRule 数组转为渲染层 FormItemRule 数组。
 *
 * @param rules - 来自 extractColumnRules() 的描述符
 * @returns 渲染层表单验证规则
 */
export function toElFormRules(rules: ColumnValidationRule[]): FormItemRule[] {
  return rules.map(rule => convertRule(rule))
}

/**
 * 从 DataColumn 直接生成 Element Plus 表单验证规则（便捷函数）。
 *
 * @param column - 列定义
 * @returns Element Plus 表单验证规则数组
 */
export function columnToFormRules(column: DataColumn): FormItemRule[] {
  const rules = toElFormRules(extractColumnRules(column))
  // async-validator 将转换后的副本交给后续规则，包括原查询追加的必填条件。
  if (column.trim === 'normalize') {
    rules.unshift({
      transform: value => typeof value === 'string' ? value.trim() : value,
      validator: (_rule, _value, done) => done(),
      trigger: 'blur',
    })
  } else if (column.trim === 'reject') {
    rules.unshift({
      validator: (_rule, value, done) => {
        if (typeof value === 'string' && value !== value.trim()) {
          done(new Error(`${column.label ?? column.name}不能包含首尾空白`))
        } else done()
      },
      trigger: 'blur',
    })
  }
  return rules
}

function convertRule(rule: ColumnValidationRule): FormItemRule {
  switch (rule.type) {
    case 'required':
      return { required: true, message: rule.message, trigger: 'blur' }

    case 'minLength':
      return {
        min: rule.value,
        message: rule.message,
        trigger: 'blur',
      }

    case 'maxLength':
      return {
        max: rule.value,
        message: rule.message,
        trigger: 'blur',
      }

    case 'min':
      return {
        validator: (_r: unknown, value: unknown, callback: (error?: Error) => void) => {
          if (value === null || value === undefined || value === '') {
            callback()
            return
          }
          const num = Number(value)
          if (isNaN(num) || num < rule.value) {
            callback(new Error(rule.message))
          } else {
            callback()
          }
        },
        trigger: 'blur',
      }

    case 'max':
      return {
        validator: (_r: unknown, value: unknown, callback: (error?: Error) => void) => {
          if (value === null || value === undefined || value === '') {
            callback()
            return
          }
          const num = Number(value)
          if (isNaN(num) || num > rule.value) {
            callback(new Error(rule.message))
          } else {
            callback()
          }
        },
        trigger: 'blur',
      }

    case 'pattern': {
      let regex: RegExp | undefined
      try { regex = new RegExp(rule.value) } catch { /* invalid pattern */ }
      return regex
        ? { pattern: regex, message: rule.message, trigger: 'blur' }
        : { validator: (_r: unknown, _v: unknown, cb: (e?: Error) => void) => { cb(new Error(`无效正则: ${String(rule.value)}`)) }, trigger: 'blur' }
    }

    case 'type':
      return { message: rule.message, trigger: 'blur' }
  }
}
