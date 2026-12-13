/**
 * @module @spark-appworks/spark-data:types/foundation
 * 职责：定义数据行、事件及正式查询权限载荷的公共形状。
 * 边界：权限字段来自原查询，公开业务行不能自行补造凭据。
 * AI用途：核对字段名单、删除许可与树子行新增许可的类型。
 */
// ═══════════════════════════════════════════════════════
// 1. 基础数据行 & 事件发射器
//
// 所有数据容器中最底层的行结构和事件机制。
// ═══════════════════════════════════════════════════════

/** 事件发射器：DataSet/DataView 内部使用的最小事件接口 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SparkEventEmitter<TEventMap extends Record<string, any[]> = Record<string, any[]>> = {
  /** 订阅指定事件；同一 handler 可重复注册，每次 emit 都会调用 */
  on<K extends string & keyof TEventMap>(event: K, handler: (...args: TEventMap[K]) => void): void
  /** 取消订阅指定事件的指定 handler；必须与 on 传入的是同一函数引用 */
  off<K extends string & keyof TEventMap>(event: K, handler: (...args: TEventMap[K]) => void): void
  /** 同步触发指定事件，按注册顺序调用所有 handler */
  emit<K extends string & keyof TEventMap>(event: K, ...args: TEventMap[K]): void
  /** 移除指定事件的所有 handler；省略 event 时移除全部事件的所有 handler */
  removeAllListeners<K extends string & keyof TEventMap>(event?: K): void
  /** 返回指定事件当前注册的 handler 数量；省略 event 时返回所有事件 handler 总数 */
  listenerCount<K extends string & keyof TEventMap>(event?: K): number}

/** 数据行形状；原始响应可携带后端权限，DataView 公开行不暴露系统权限及签名，消费方经视图读取权限。 */
export type DataRow = Record<string, unknown> & {
  /** 后端当次查询的字段权限及行操作许可；由原查询上下文保存和消费。 */
  lingma_sys_params?: DataPermissionSets
  /** lowcode 后端签发的当前行防篡改上下文。 */
  lingma_sys_key?: string
}

/** 正式行的字段权限名单与删除、子行新增许可，必填名单不表示可读。 */
export type DataPermissionSets = Readonly<{
  /** 必填字段；后端同时并入 e，默认可编辑分支可省略，省略不表示全部必填。 */
  r?: readonly string[]
  /** 可写字段名单；不由 h/m 撤销。 */
  e: readonly string[]
  /** 原值不可见的字段名单。 */
  h: readonly string[]
  /** 由后端脱敏的字段名单。 */
  m: readonly string[]
  /** 当前行删除许可，与字段可写独立。 */
  d: boolean
  /** 当前行作为父行新增子项的许可；仅自引用模型返回，只有明确 true 才允许。 */
  c?: boolean
}>
