import { createServer } from 'node:net'
import { describe, expect, it } from 'vitest'
import {
  assertNoUnexpectedTestNetworkListenAttempts,
  assertTestNetworkListenGuardInstalled,
  consumeExpectedTestNetworkListenAttempts,
  readTestNetworkListenAttempts,
} from './forbid-test-network-listen'

describe('test network listen guard', () => {
  it('rejects TCP listen attempts before a port opens', () => {
    assertTestNetworkListenGuardInstalled()
    const server = createServer()
    expect(() => server.listen(0, '127.0.0.1')).toThrow('TEST_NETWORK_LISTEN_FORBIDDEN: net.Server.listen')
    expect(readTestNetworkListenAttempts()).toEqual([
      expect.objectContaining({
        kind: 'net.Server.listen',
        message: 'TEST_NETWORK_LISTEN_FORBIDDEN: net.Server.listen',
      }),
    ])
    consumeExpectedTestNetworkListenAttempts({
      kind: 'net.Server.listen',
      message: 'TEST_NETWORK_LISTEN_FORBIDDEN: net.Server.listen',
      count: 1,
    })
    expect(readTestNetworkListenAttempts()).toEqual([])
  })

  it('still reports a caught listen attempt until it is paired exactly', () => {
    assertTestNetworkListenGuardInstalled()
    try {
      createServer().listen(0, '127.0.0.1')
    } catch {
      // 调用方吞掉拒绝后，环境结束检查仍须看见这次拦截。
    }
    expect(() => assertNoUnexpectedTestNetworkListenAttempts()).toThrow('unexpected test network listen attempt: net.Server.listen')
    consumeExpectedTestNetworkListenAttempts({
      kind: 'net.Server.listen',
      message: 'TEST_NETWORK_LISTEN_FORBIDDEN: net.Server.listen',
      count: 1,
    })
    expect(() => assertNoUnexpectedTestNetworkListenAttempts()).not.toThrow()
  })
})
