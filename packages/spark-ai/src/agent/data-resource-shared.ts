/**
 * @module @spark-appworks/spark-ai:agent/data-resource-shared
 * 职责：集中 AI 语义资源在 SPARK data 提交链路上共用的纯函数：判定服务端明确失败、构造单视图 saveChanges 提交范围。
 * 边界：只做错误分类与提交范围描述，不发请求、不持有 DataSet，也不决定重试、回读或结果未知的处理。
 * AI用途：排查 Agent 配置、轮次或批量录入资源为何把错误视为明确失败、或一次提交覆盖哪个视图时，用本模块定位唯一实现。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {AjaxResultError} from '@spark-appworks/spark-utils'

/** 判定错误为服务端明确失败（AjaxResultError 正码且不在 5xx 区间）。 */
export function isExplicitFailure(error: unknown): boolean {
  return error instanceof AjaxResultError && error.code > 0 && (error.code < 500 || error.code > 599)
}

/** 构造只提交给定视图的 saveChanges 范围。 */
export function selectedView(view: DataView) { return {views: [{tableName: view.tableName, viewId: view.viewId}]} }
