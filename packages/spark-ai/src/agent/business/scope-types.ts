/**
 * @module @spark-appworks/spark-ai:agent/business/scope-types
 * 职责：定义 AI 业务坐标、scope、runtime context、turn key 和 stream key 的类型模型。
 * 边界：只表达作用域数据结构，不生成 ID、不校验输入，也不依赖具体 Host 或 session 实现。
 * AI用途：跨模块传递业务定位或诊断 turn/stream 归属时，用本模块确认字段边界。
 */

import type { AiAgentToolCallOrigin } from '../conversation/chat/chat-types'
import type {
  AiAgentMessageRole,
  AiAgentMessageSource,
} from '../conversation/session/session-types'

/* -------------------------------------------------------------------------------
 * 一、业务定位基类
 * -------------------------------------------------------------------------------
 * 用两个 ID 精确定位一个顶层业务实例：
 *   - businessRegistrationId：业务注册 ID
 *   - businessInstanceId：业务实例 ID
 * ----------------------------------------------------------------------------- */

/**
 * 业务定位基类，用两个 ID 精确定位一个顶层业务实例：
 * businessRegistrationId — 顶层 kind（对应 BusinessRegistry 中的注册项）
 * businessInstanceId     — 顶层实例 ID（同一次会话内不变）
 * @property businessRegistrationId 定位宿主登记的业务能力。
 * @property businessInstanceId 本次任务实际操作的业务实例身份。
 */
export class AiAgentTarget {
    /** 用登记标识与业务实例标识共同定位会话目标。 */
public constructor(
    public readonly businessRegistrationId: string,
    public readonly businessInstanceId: string,
  ) {}
}

/* -------------------------------------------------------------------------------
 * 二、业务作用域（继承自定位基类）
 * -------------------------------------------------------------------------------
 * 在业务定位基础上追加运行时标识，构成完整的"当前上下文坐标"：
 *   - instanceId：顶层实例 ID，参与 kind + instanceId 生成后端 sessionId
 *   - runtimeInstanceId：工具 runtime 内部实例 ID（当前同顶层实例 ID）
 *
 * Scope 是 tool-loop-runner 的核心持有对象，贯穿整个会话生命周期。
 * 同时也是 turnKey / streamKey 的数据来源——键由 Scope 字段编码生成。
 * ----------------------------------------------------------------------------- */

/**
 * 业务作用域（继承自定位基类），在业务定位基础上追加运行时标识。
 * instanceId        — 顶层实例 ID，参与 kind + instanceId 生成后端 sessionId
 * runtimeInstanceId — 工具 runtime 内部实例 ID（当前同顶层实例 ID）
 *
 * Scope 是 tool-loop-runner 的核心持有对象，贯穿整个会话生命周期，
 * 同时也是 turnKey / streamKey 的数据来源。
 * @property instanceId 在当前作用域内区分本次调用的实例标识。
 * @property runtimeInstanceId 绑定本次执行的运行时实例。
 */
export class AiAgentScope extends AiAgentTarget {
    /** 在业务目标上补充实例和运行时实例标识，供本次调用定位上下文。 */
public constructor(
    businessRegistrationId: string,
    businessInstanceId: string,
    public readonly instanceId: string,
    public readonly runtimeInstanceId: string,
  ) {
    super(businessRegistrationId, businessInstanceId)
  }
}

/* -------------------------------------------------------------------------------
 * 三、运行时上下文
 * -------------------------------------------------------------------------------
 * 传递给生命周期回调的精简上下文，只包含模块层标识：
 *   - moduleId：业务模块 ID（对应 registration.moduleId）
 *   - moduleInstanceId：顶层模块实例 ID（pageId、leaveDraftId 等）
 *   - instanceId：顶层实例 ID；后端 sessionId 由 moduleId + instanceId 生成
 *
 * 与 Scope 的区别：不含 businessRegistrationId / businessInstanceId，
 * 因为生命周期回调已在具体业务实例内部执行，无需重复定位。
 * ----------------------------------------------------------------------------- */

/**
 * 传递给生命周期回调的精简上下文。
 * moduleId         — 业务模块 ID（对应 registration.moduleId）
 * moduleInstanceId — 顶层模块实例 ID（pageId、leaveDraftId 等）
 * instanceId       — 顶层实例 ID；后端 sessionId 由 moduleId + instanceId 生成
 *
 * 与 Scope 的区别：不含 businessRegistrationId / businessInstanceId，
 * 因为生命周期回调已在具体业务实例内部执行，无需重复定位。
 * @property moduleId 标识宿主中登记的执行模块。
 * @property moduleInstanceId 区分同一模块的不同运行实例。
 * @property instanceId 在当前作用域内区分本次调用的实例标识。
 * @property toolCall 本次解析业务实例所对应的工具派发，普通会话生命周期不带此项。
 */
export class AiAgentRuntimeContext {
    /** 记录运行模块及其实例标识，供会话存储定位本次读写对象。 */
public constructor(
    public readonly moduleId: string,
    public readonly moduleInstanceId: string,
    public readonly instanceId: string,
    public readonly toolCall?: AiAgentToolCallOrigin,
  ) {}
}

/* -------------------------------------------------------------------------------
 * 四、追加消息参数
 * -------------------------------------------------------------------------------
 * 向会话历史追加一条消息时所需的完整参数。
 * 继承自 RuntimeContext（确定写入哪个会话），追加消息体字段。
 * ----------------------------------------------------------------------------- */

/** 为当前运行的会话追加指定角色的消息，可保留内容来源和附加信息。 */
export type AiAgentAppendMessageOptions = AiAgentRuntimeContext & Readonly<{
  /** 消息角色：user / assistant / system / tool */
  role: AiAgentMessageRole
  /** 消息正文 */
  content: string
  /** 消息来源标注（用于区分用户输入 / LLM 输出 / 工具返回值） */
  source?: AiAgentMessageSource
  /** 附加元数据（如工具调用 ID、token 用量等） */
  metadata?: Record<string, unknown>
}>
