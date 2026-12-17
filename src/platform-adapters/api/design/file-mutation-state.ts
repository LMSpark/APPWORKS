/**
 * @module app:platform-adapters/api/design/file-mutation-state
 * 职责：区分文件命令派发前失败与进入传输后的未知结果。
 * 边界：只在具有派发前证据时认定未发送，不能据网络异常重发。
 * AI用途：排查文件操作应保留原次核验还是修正后重新准备。
 */
import type { DataSpaceRequestScope } from '@spark-appworks/spark-data'
import { fingerprint } from '../request-input-shared.js'
import { LowcodeApiError } from '../core/lowcode-api-error.js'
import { isRequestError } from '@spark-appworks/spark-utils'

/** 本次文件请求在进入传输适配器前失败。保留原错误供调用方诊断。 */
export class FileMutationNotDispatchedError extends Error {
  /** 保留文件命令进入传输前的原始失败原因。 */
  public constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.name = 'FileMutationNotDispatchedError'
  }
}

export function markFileMutationMayHaveApplied(error: unknown): Error {
  return Object.assign(new Error(error instanceof Error ? error.message : String(error), {cause: error}),
    {fileResourceMutationMayHaveApplied: true})
}

export function hasFileMutationMayHaveApplied(error: unknown): boolean {
  return typeof error === 'object' && error !== null
    && ('fileResourceWriteMayHaveApplied' in error || 'fileResourceMutationMayHaveApplied' in error)
}

export function isFileMutationUnconfirmed(error: unknown): boolean {
  return isRequestError(error) && error.response === undefined || hasFileMutationMayHaveApplied(error)
}

/** 文档传输保留无明确裁决的异常。写后回读失败优先于表面的拒绝码。 */
export function isDocumentMutationUnknown(error: unknown): boolean {
  if (hasFileMutationMayHaveApplied(error)) return true
  if (error instanceof FileMutationNotDispatchedError) return false
  return !(error instanceof LowcodeApiError && error.code >= 400 && error.code < 500 && error.code !== 408)
}

/** 在首次异步操作前固定请求身份。宿主可能原地修改 headers，不能留用可变引用作比较。 */
export function captureFileScope(readScope: () => DataSpaceRequestScope) {
  const original = readScope()
  const identity = fingerprint(original)
  const assertCurrent = () => {
    if (fingerprint(readScope()) !== identity) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 文件请求所属执行域已失效')
  }
  const onTransportAttempt = (started: boolean) => { if (started) assertCurrent() }
  const checkFailure = (error: unknown): never => { assertCurrent(); throw error }
  return {headers: {...original.headers}, assertCurrent, onTransportAttempt, checkFailure}
}
