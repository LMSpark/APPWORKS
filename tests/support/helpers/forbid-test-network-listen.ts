/**
 * 测试进程无监听守卫。拦截 TCP 与 HTTP(S) 服务绑定，出现尝试即失败。
 * 不把 listen 改成空操作，也不模拟成功。
 */
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'

/** 一次被拦截的监听尝试。 */
export type TestNetworkListenAttempt = {
  kind: string
  message: string
  stack: string
}

/** 自测用例允许精确配对并消费的预期拒绝。 */
export type ExpectedTestNetworkListenAttempt = {
  kind: string
  message: string
  count: number
}

const listenAttempts: TestNetworkListenAttempt[] = []

function rejectListen(kind: string): (...args: unknown[]) => never {
  return (..._args: unknown[]) => {
    const error = new Error(`TEST_NETWORK_LISTEN_FORBIDDEN: ${kind}`)
    listenAttempts.push({
      kind,
      message: error.message,
      stack: error.stack ?? kind,
    })
    throw error
  }
}

const guardedNetListen = rejectListen('net.Server.listen')
const guardedHttpListen = rejectListen('http.Server.listen')
const guardedHttpsListen = rejectListen('https.Server.listen')

function installListenGuard(prototype: object, listen: (...args: unknown[]) => never): void {
  Object.defineProperty(prototype, 'listen', {
    configurable: true,
    writable: true,
    value: listen,
  })
}

installListenGuard(net.Server.prototype, guardedNetListen)
installListenGuard(http.Server.prototype, guardedHttpListen)
installListenGuard(https.Server.prototype, guardedHttpsListen)

/** 守卫缺失时立即失败，避免自测在错误配置下触发真实绑定。 */
export function assertTestNetworkListenGuardInstalled(): void {
  if (net.Server.prototype.listen !== guardedNetListen
    || http.Server.prototype.listen !== guardedHttpListen
    || https.Server.prototype.listen !== guardedHttpsListen) {
    throw new Error('TEST_NETWORK_LISTEN_GUARD_MISSING')
  }
}

/** 返回本进程尚未消费的监听尝试。 */
export function readTestNetworkListenAttempts(): readonly TestNetworkListenAttempt[] {
  return listenAttempts
}

/** 仅按目标、错误和次数精确配对后消费预期拒绝。 */
export function consumeExpectedTestNetworkListenAttempts(expected: ExpectedTestNetworkListenAttempt): void {
  const matched = listenAttempts.filter(attempt =>
    attempt.kind === expected.kind && attempt.message === expected.message)
  if (matched.length !== expected.count) {
    throw new Error(`expected ${expected.count} ${expected.kind} attempts, found ${matched.length}`)
  }
  let remaining = expected.count
  for (let index = listenAttempts.length - 1; index >= 0 && remaining > 0; index -= 1) {
    const attempt = listenAttempts[index]
    if (attempt && attempt.kind === expected.kind && attempt.message === expected.message) {
      listenAttempts.splice(index, 1)
      remaining -= 1
    }
  }
}

/** 调用方捕获拒绝后仍报告非预期拦截，并保留首次调用栈。 */
export function assertNoUnexpectedTestNetworkListenAttempts(): void {
  const first = listenAttempts[0]
  if (!first) return
  throw new Error(`unexpected test network listen attempt: ${first.kind}\n${first.stack}`)
}
