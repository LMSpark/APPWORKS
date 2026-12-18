/** @vitest-environment node */
import {expose} from 'comlink'
import {afterEach, expect, it, vi} from 'vitest'
import {createWorkerDtsClassModelKnowledgeProvider} from '../../class-model/knowledge/worker-knowledge-client'

const channels: MessageChannel[] = []
afterEach(() => {
  vi.unstubAllGlobals()
  for (const channel of channels.splice(0)) {
    channel.port1.close()
    channel.port2.close()
  }
})

function connect(api: object) {
  const channel = new MessageChannel()
  channels.push(channel)
  expose(api, channel.port2)
  vi.stubGlobal('Worker', function () { return channel.port1 })
  return createWorkerDtsClassModelKnowledgeProvider({
    workerUrl: 'https://app.example/worker.js',
    dtsClassModelManifestUrl: 'https://app.example/catalog/manifest.json',
    rootClassName: 'Order',
  })
}

function barrier() {
  let release = () => {}
  const promise = new Promise<void>(resolve => { release = resolve })
  return {promise, release}
}

it('retries a failed manifest init only on explicit refresh', async () => {
  const init = vi.fn().mockRejectedValueOnce(Error('missing manifest')).mockResolvedValue({initialized:true})
  const provider = connect({init, query: () => 'ready'})
  await expect(provider.query({includeMembers:true})).rejects.toThrow('missing manifest')
  expect(init).toHaveBeenCalledOnce()
  await provider.refresh()
  expect(init).toHaveBeenCalledTimes(2)
  expect(init.mock.calls[1]).toEqual(init.mock.calls[0])
  await expect(provider.query({includeMembers:true})).resolves.toBe('ready')
})

it.each(['query', 'modelGuide', 'attributeGuide', 'methodGuide'] as const)('isolates %s across an in-flight refresh', async operation => {
  const started = barrier(), release = barrier(), refreshing = barrier(), loaded = barrier()
  let version = 'old'
  const read = vi.fn(async () => {
    const captured = version
    started.release()
    await release.promise
    return captured
  })
  const provider = connect({
    init: () => ({initialized:true}),
    refresh: async () => {
      refreshing.release()
      await loaded.promise
      version = 'new'
      return {refreshed:true}
    },
    [operation]: read,
  })
  const request = () => provider[operation]({includeMembers:true, kind:'Order', attributeName:'name', methodName:'assign'})
  const old = request()
  await started.promise
  const refresh = provider.refresh()
  await refreshing.promise
  const fresh = request()
  const stale = expect(old).rejects.toThrow('Stale DTS')
  release.release()
  try {
    await stale
    expect(read).toHaveBeenCalledOnce()
  } finally { loaded.release() }
  await refresh
  await expect(fresh).resolves.toBe('new')
  expect(read).toHaveBeenCalledTimes(2)
})

it('blocks stale data after a failed reload and serializes explicit retries', async () => {
  const started = barrier(), release = barrier()
  const query = vi.fn(() => 'current')
  const refresh = vi.fn().mockRejectedValueOnce(Error('missing version')).mockImplementationOnce(async () => {
    started.release()
    await release.promise
    return {refreshed:true}
  }).mockResolvedValue({refreshed:true})
  const provider = connect({init: () => ({initialized:true}), query, refresh})
  await expect(provider.refresh()).rejects.toThrow('missing version')
  await expect(provider.query({includeMembers:true})).rejects.toThrow('missing version')
  expect(query).not.toHaveBeenCalled()
  const first = provider.refresh('Order')
  await started.promise
  const waiting = provider.query({includeMembers:true})
  const second = provider.refresh('Dispatch')
  const stale = expect(waiting).rejects.toThrow('Stale DTS')
  release.release()
  await Promise.all([first, second, stale])
  expect(refresh.mock.calls).toEqual([[{}], [{requestedClassName:'Order'}], [{requestedClassName:'Dispatch'}]])
  await expect(provider.query({includeMembers:true})).resolves.toBe('current')
  expect(query).toHaveBeenCalledOnce()
})

it('validates the knowledge root before allocating a worker', () => {
  const createWorker = vi.fn()
  expect(() => createWorkerDtsClassModelKnowledgeProvider({
    workerUrl:'worker.js', dtsClassModelManifestUrl:'manifest.json', rootClassName:' ', createWorker,
  })).toThrow('rootClassName')
  expect(createWorker).not.toHaveBeenCalled()
})

it.each(['error', 'messageerror'])('rejects all outstanding reads on %s and only reconnects on refresh', async event => {
  const started = barrier(), release = barrier()
  const init = vi.fn()
  const query = vi.fn(async () => {
    if (query.mock.calls.length === 2) started.release()
    await release.promise
    return 'obsolete'
  })
  const terminate = vi.fn()
  vi.stubGlobal('Worker', function () {
    const channel = new MessageChannel()
    channels.push(channel)
    expose({init, query: channels.length === 1 ? query : () => 'new'}, channel.port2)
    return Object.assign(channel.port1, {terminate})
  })
  const provider = createWorkerDtsClassModelKnowledgeProvider({
    workerUrl:'worker.js', dtsClassModelManifestUrl:'manifest.json', rootClassName:'Order',
  })
  const reads = Promise.allSettled([provider.query({includeMembers:true}), provider.query({includeMembers:true})])
  await started.promise
  channels[0]?.port1.dispatchEvent(new Event(event))
  try {
    expect((await reads).map(item => item.status)).toEqual(['rejected', 'rejected'])
  } finally { release.release() }
  await expect(provider.query({includeMembers:true})).rejects.toThrow('ClassModel')
  expect(terminate).toHaveBeenCalledOnce()
  expect(channels).toHaveLength(1)
  await provider.refresh()
  expect(init.mock.calls).toEqual(Array(2).fill([{rootClassName:'Order', dtsClassModelManifestUrl:'manifest.json'}]))
  channels[0]?.port1.dispatchEvent(new Event('error'))
  await expect(provider.query({includeMembers:true})).resolves.toBe('new')
  expect(query).toHaveBeenCalledTimes(2)
})

it('disposes pending initialization once and never recreates a closed session', async () => {
  const started = barrier(), finish = barrier()
  const provider = connect({init: async () => { started.release(); await finish.promise }})
  const terminate = vi.fn()
  Object.assign(channels[0]!.port1, {terminate})
  const reading = provider.query({includeMembers:true})
  await started.promise
  try {
    provider.dispose()
    provider.dispose()
    await expect(reading).rejects.toThrow('已释放')
    await expect(provider.refresh()).rejects.toThrow('已释放')
    expect(terminate).toHaveBeenCalledOnce()
  } finally { finish.release() }
})
