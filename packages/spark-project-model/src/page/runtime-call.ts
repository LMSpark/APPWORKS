/**
 * @module @spark-appworks/spark-project-model:page/runtime-call
 * 职责：捕获一次页面调用开始时的运行实例代次，供宿主命令在异步步骤之间复核调用仍有效。
 * 边界：只判断实例释放、卸载、重载和调用中止；业务执行域、授权和结果身份由调用方另行核对。
 * AI用途：异步操作返回时先检查原调用是否仍有效，再由宿主核对业务对象与执行域。
 */
import type { PageRuntime } from './runtime-page'

/** 调用守卫只读取运行实例的生命周期状态。 */
export type PageRuntimeCallTarget = Pick<PageRuntime, 'generation' | 'isLoaded' | 'destroyed'>

/**
 * 捕获当前运行代次。
 * @param runtime 本次调用所属的页面运行实例。
 * @param signal 本次调用的中止信号；省略时不考虑中止。
 * @returns 调用仍有效时返回true；实例已释放、未加载、已重载或调用已中止时返回false。
 */
export function capturePageRuntimeCall(runtime: PageRuntimeCallTarget, signal?: AbortSignal): () => boolean {
  if (runtime.destroyed || !runtime.isLoaded || signal?.aborted) return () => false
  const generation = runtime.generation
  return () => signal?.aborted !== true && !runtime.destroyed && runtime.isLoaded && runtime.generation === generation
}
