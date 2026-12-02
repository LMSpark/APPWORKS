// ═══════════════════════════════════════════════════════
// 11. 请求状态 & 提交模式
//
// 描述视图数据加载的生命周期状态和编辑提交策略。
// ═══════════════════════════════════════════════════════

/**
 * DataView 请求状态机。
 *
 * ```
 * Idle ──requestData()──▶ Preparing ──loadFromServer()──▶ Loading
 *                                                                │
 *                                                ┌──────────────┴──────────────┐
 *                                              Loaded                        Failed
 * ```
 */
export enum RequestState {
  /** 未请求（初始态 / 被外部重置后） */
  Idle = 0,
  /** 准备中：逐个检查父依赖、组装查询参数（条件具备前） */
  Preparing = 1,
  /** loadFromServer 网络请求中（从服务器请求中） */
  Loading = 2,
  /** 已完成 */
  Loaded = 3,
  /** 失败（父依赖不满足 / 网络错误） */
  Failed = 4,
}

/**
 * 增删改提交模式。
 *
 * - `'immediate'`（默认）：`addRow` / `editRowById` / `removeRow` 立即调用对应网络 CRUD（如已配置 API）
 * - `'staged'`：仅修改内存并标记脏状态，需调用 `saveChanges()` 批量提交
 */
export type CommitMode = 'immediate' | 'staged'
