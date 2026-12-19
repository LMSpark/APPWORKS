/**
 * @module @spark-appworks/spark-component:core/system/keys
 * 职责：提供在 Vue 组件树中注入组件注册表的共享键。
 * 边界：这里只定义注入标识，注册表实例由安装方提供。
 * AI用途：核对注册方和消费方是否使用相同的注入键。
 */
import type { InjectionKey } from 'vue'
import type { ComponentRegistry } from '../types.js'

/** 组件注册表注入键 */
export const SPARK_REGISTRY_KEY: InjectionKey<ComponentRegistry> = Symbol('sparkRegistry')
