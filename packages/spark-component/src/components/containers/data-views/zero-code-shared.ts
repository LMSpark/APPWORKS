/**
 * @module @spark-appworks/spark-component:components/containers/data-views/zero-code-shared
 * 职责：支撑 zero-code-shared（未注册组件类型）在 table-level/data-view-container 中的运行时协作，补齐配置、状态或渲染器之间的连接逻辑。
 * 边界：只覆盖当前组件目录 containers/data-views 的局部能力，不定义全局页面模型，也不越级操作业务数据源。
 * AI用途：需要判断 zero code shared 的组件分层、辅助类型或内部接线时，用本模块作为局部语义入口。
 */
import { getCurrentScope } from 'vue'
import { isDataRow, type DataView } from '@spark-appworks/spark-data'
import { createBaseCrudMethods, createCrudDispatcher } from '../support/index.js'
import type { ValueRef } from '../../shared-types.js'

/** 用容器属性和已解析的视图创建增删改交互环境，可指定默认事件处理。 */
type CreateContainerCrudContextOptions = {
    /** 组件属性集合。 */
props: Readonly<Record<string, unknown>>
    /** 容器增删改查共用的动态视图引用，异步操作返回时核对实例是否仍有效。 */
resolvedView: ValueRef<DataView | null>
  /** CRUD 事件默认处理器；直接沿用 createCrudDispatcher 的第二个参数契约。 */
  eventDefaults?: Parameters<typeof createCrudDispatcher>[1]}

/**
 * 容器零代码层公共上下文：支持按需注入事件默认处理（eventDefaults）。
 *
 * 初始化顺序：
 * 1. 先用 props + eventDefaults 创建统一事件分发器。
 * 2. 再把分发器接入基础 CRUD 方法，确保 create/update/delete 后能走同一套事件出口。
 */
export function createContainerCrudContext(options: CreateContainerCrudContextOptions) {
  const { dispatch } = createCrudDispatcher(options.props, options.eventDefaults)
  const scope = getCurrentScope()
  // 组件卸载后共享视图可能仍由其他组件使用，不能以视图存活替代原调用存活。
  const isActive = () => scope?.active !== false
  function assertActive() {
    if (!isActive()) throw new Error('COMPONENT_VIEW_STALE: 组件已释放')
  }
  const resolvedView = {
    get value() {
      assertActive()
      const view = options.resolvedView.value
      if (view?.destroyed) throw new Error('COMPONENT_VIEW_STALE: 视图已释放')
      return view
    },
  }
  const baseMethods = createBaseCrudMethods(resolvedView, dispatch)

  return {
    dispatch,
    baseMethods,
    resolvedView,
    assertActive,
    isActive,
  }
}

/** 列表及虚拟卡片在业务事件结束后只向原视图交付本次点击。 */
export function createItemCrudContext(options: CreateContainerCrudContextOptions) {
  const context = createContainerCrudContext({...options, eventDefaults:{...options.eventDefaults, 'item-click':{}}})
  // 同一组件的点击可交错完成，只有最后一次点击能改变当前行。
  let clickSequence = 0
  const dispatch: typeof context.dispatch = async (event, ...args) => {
    const click = event === 'item-click' ? ++clickSequence : undefined
    const view = context.resolvedView.value
    const control = await context.dispatch(event, ...args)
    const row = args[0]
    if (click === clickSequence && !control.cancel && view && context.isActive()
      && !view.destroyed && options.resolvedView.value === view && isDataRow(row)) {
      view.setCurrentRow(row)
    }
    return control
  }
  return {...context, dispatch}
}

/**
 * 统一读取原生组件 ref，屏蔽重复的空值与类型断言模板。
 */
export function getNativeRefValue<T>(
  nativeRef: ValueRef<unknown>,
  accept: (value: unknown) => value is T,
): T | null {
  const value = nativeRef.value
  if (value === null || value === undefined) return null
  return accept(value) ? value : null
}
