/**
 * @module app:lowcode/resources/repository/scenarios/protocol
 * 职责：定义仓内场景开发宿主与浏览器之间的端点、响应结构和校验函数。
 * 边界：仅描述传输协议，不依赖 Node 或存储实现，历史清单与指定版本内容分开处理。
 * AI用途：联调浏览器客户端、Vite 插件与仓内存储时核对成功结果、失败信息和版本字段。
 */
import { isRecord } from '@spark-appworks/spark-utils'
export const REPOSITORY_SCENARIO_ENDPOINT = '/__spark/repository-scenarios'

/** 成功读取或写入时返回的仓内资源身份、精确原文及其 SHA-256 修订值。 */
export type RepositoryScenarioSuccess = Readonly<{
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 文件在当前版本下的正文。 */
  text: string
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
}>

/** 仓内场景历史目录中的真实编号清单。 */
export type RepositoryScenarioHistoryList = Readonly<{
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 按资源定位的历史版本记录。 */
  versions: ReadonlyArray<Readonly<{version: number; fileName: string; lastModified: number | null}>>
}>

/** 精确编号的只读历史原文。 */
export type RepositoryScenarioVersionSuccess = Readonly<{
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 定位所依据的文件或记录版本。 */
  version: number
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: string
  /** 文件在当前版本下的正文。 */
  text: string
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
}>

/**
 * 请求失败结果。`not-applied` 仅代表服务端能证明替换尚未开始；`unknown` 要求调用方只读核验，不能重放写入。
 * resourceId 为 null 表示服务端尚未确认目标身份，客户端不得据此清除某个资源的待保存状态。
 */
export type RepositoryScenarioFailure = Readonly<{
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId: string | null
  /** 区分已知失败与仍需核验的结果。 */
  outcome: 'not-applied' | 'unknown'
  /** 供调用方区分失败原因的业务码。 */
  code: string
  /** 说明本次资源操作失败的原因。 */
  message: string
  /** 定位所依据的文件或记录版本。 */
  version?: number
}>

/** 判断未知响应是否满足失败 DTO 结构；不对未应用语义作真实性推断。 */
export function isRepositoryScenarioFailure(value: unknown): value is RepositoryScenarioFailure {
  if (!isRecord(value)) return false
  const record = value
  return (record['resourceId'] === null || typeof record['resourceId'] === 'string')
    && (record['outcome'] === 'not-applied' || record['outcome'] === 'unknown')
    && typeof record['code'] === 'string' && typeof record['message'] === 'string'
    && (record['version'] === undefined || isNonnegativeSafeInteger(record['version']))
}

/** 判断不可信传输值是否为非负安全整数。 */
export function isNonnegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** 判断未知响应是否满足成功 DTO 结构；资源身份及修订匹配由调用方进一步核验。 */
export function isRepositoryScenarioSuccess(value: unknown): value is RepositoryScenarioSuccess {
  if (!isRecord(value)) return false
  const record = value
  return typeof record['resourceId'] === 'string' && typeof record['scenarioId'] === 'string'
    && typeof record['text'] === 'string' && typeof record['sourceRevision'] === 'string'
}
