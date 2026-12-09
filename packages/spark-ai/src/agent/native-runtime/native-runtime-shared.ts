/**
 * @module @spark-appworks/spark-ai:agent/native-runtime/native-runtime-shared
 * 职责：为 native script 与 DTS native script 两条运行入口构造同一形态的根路径上下文，避免两处各自拼装 host 注入。
 * 边界：只描述根路径段与可选宿主上下文，不执行脚本、不校验参数，也不读取 ClassModel 元数据。
 * AI用途：排查脚本根上下文的 segments 或 host 为何缺失时，用本模块确认唯一构造规则。
 */
import type { AiAgentRuntimeHostContext } from '../tool-runtime'

/** 构造脚本根路径上下文；未提供宿主时省略 host 字段。 */
export function createNativePathContext(host: AiAgentRuntimeHostContext | undefined): Readonly<{
  segments: readonly string[]
  host?: AiAgentRuntimeHostContext
}> {
  return host === undefined
    ? { segments: [] }
    : { segments: [], host }
}
