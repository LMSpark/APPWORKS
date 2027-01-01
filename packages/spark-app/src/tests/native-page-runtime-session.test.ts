import {afterEach, describe, expect, it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {type PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {NativePageRuntimeSession, type NativePageRuntimeAcquireInput} from '../router/native-page-runtime-session'

const sessions: NativePageRuntimeSession[] = []
afterEach(() => {for (const session of sessions.splice(0)) session.dispose()})

function data(scenarioId: string): DataSet {
  return DataSet.fromJson({scenarioId, dataSetName: scenarioId, tables: {}})
}

function identity(targetId = 'T1') {
  return {pageId: 'native-editor', scenarioIds: ['META', 'LOOKUP'] as const, mainScenarioId: 'META',
    deferredScenarioIds: ['LOOKUP'] as const, targetId, scenarioInputs: {META: {formid: 'A'}}}
}

describe('native PageRuntime session host', () => {
  it('keeps same-target calls independent and retires an old check after release or parent reload', async () => {
    const session = new NativePageRuntimeSession()
    sessions.push(session)
    const parent = session.acquire({...identity(),loadScenario:async id=>data(id)})
    await parent.load()
    const reference = {pageId:'editor',nodeId:'child',scenarioId:'edit',mode:'embedded' as const}
    let current = {...reference}
    const open = () => session.openChild({assertCurrent:()=>{},resolve:async()=>current})
    const first = await open(), second = await open()
    const late = first.verify()
    first.release()
    await expect(late).rejects.toThrow('原调用')
    await second.verify()
    current = {...reference,nodeId:'other'}
    await expect(second.verify()).rejects.toThrow('引用')
    current = reference
    expect(() => second.assertCurrent()).toThrow('原调用')
    const third = await open()
    session.dispose()
    await expect(third.verify()).rejects.toThrow('原调用')
  })

  it('重复释放旧会话不得撤下后继页面的绑定', () => {
    let visible: PageRuntime | undefined
    let removes = 0
    const binder = {
      provide(runtime: PageRuntime) { visible = runtime },
      remove() { visible = undefined; removes++ },
    }
    const first = new NativePageRuntimeSession(binder)
    const next = new NativePageRuntimeSession(binder)
    sessions.push(first, next)
    first.acquire({...identity(),loadScenario:async id=>data(id)})
    expect(removes).toBe(0)
    first.dispose()
    const active = next.acquire({...identity('T2'),loadScenario:async id=>data(id)})
    first.dispose()
    expect(visible).toBe(active)
    expect(active.destroyed).toBe(false)
    expect(next.isCurrent(active)).toBe(true)
    expect(removes).toBe(1)
  })

  it('reuses one instance for the same route identity and provides it once', async () => {
    const provided: unknown[] = []
    const session = new NativePageRuntimeSession({
      provide: runtime => {provided.push(runtime)},
      remove: () => {provided.pop()},
    })
    sessions.push(session)
    const first = session.acquire({...identity(), loadScenario: async id => data(id)})
    const second = session.acquire({...identity(), loadScenario: async () => data('OTHER')})
    expect(second).toBe(first)
    expect(provided).toEqual([first])
    expect(session.isCurrent(first)).toBe(true)
    await first.load()
    expect(first.getDataSet('META')?.scenarioId).toBe('META')
    expect(first.getDataSet('LOOKUP')).toBeUndefined()
  })

  it('disposes the previous instance when the target changes so old writes stop', async () => {
    const provided: unknown[] = []
    const session = new NativePageRuntimeSession({
      provide: runtime => {provided.push(runtime)},
      remove: () => {provided.pop()},
    })
    sessions.push(session)
    const first = session.acquire({...identity('T1'), loadScenario: async id => data(id)})
    await first.load()
    const owned = first.getDataSet('META')!
    const next = session.acquire({...identity('T2'), loadScenario: async id => data(id)})
    expect(next).not.toBe(first)
    expect(first.destroyed).toBe(true)
    expect(owned.destroyed).toBe(true)
    expect(session.isCurrent(first)).toBe(false)
    expect(() => first.getDataSet('META')).toThrow('DESTROYED')
    expect(provided).toEqual([next])
    expect(session.isCurrent(next)).toBe(true)
  })

  it('retracts a failed provision and binds a fresh instance on same-page retry', async () => {
    const attempts: PageRuntime[] = []
    let visible: NativePageRuntimeSession['runtime']
    const session = new NativePageRuntimeSession({
      provide(runtime) {
        attempts.push(runtime)
        visible = runtime
        if (attempts.length === 1) throw Error('binding failed')
      },
      remove() { visible = undefined },
    })
    sessions.push(session)
    const open = () => session.acquire({...identity(), loadScenario: async id => data(id)})
    expect(open).toThrow('binding failed')
    expect(session.runtime).toBeUndefined()
    expect(visible).toBeUndefined()
    expect(attempts[0]?.destroyed).toBe(true)
    const fresh = open()
    await fresh.load()
    expect(attempts).toHaveLength(2)
    expect(visible).toBe(fresh)
    expect(session.isCurrent(fresh)).toBe(true)
    expect(open()).toBe(fresh)
  })

  it('destroys the old dataset even if the host fails to remove its binding during replacement', async () => {
    let fail = false
    const session = new NativePageRuntimeSession({
      provide: () => undefined,
      remove() { if (fail) { fail = false; throw Error('remove failed') } },
    })
    sessions.push(session)
    const open = (target: string) => session.acquire({...identity(target), loadScenario: async id => data(id)})
    const first = open('A')
    await first.load()
    const previous = first.getDataSet('META')
    fail = true
    expect(() => open('B')).toThrow('remove failed')
    expect(session.runtime).toBeUndefined()
    expect(first.destroyed).toBe(true)
    expect(previous?.destroyed).toBe(true)
    const retry = open('B')
    await retry.load()
    expect(retry.getDataSet('META')).not.toBe(previous)
    expect(session.isCurrent(retry)).toBe(true)
  })

  it('reports both host failures and invalidates a partially provided instance', () => {
    const provision = Error('provide')
    const cleanup = Error('remove')
    let partial: PageRuntime | undefined
    const session = new NativePageRuntimeSession({
      provide(runtime) { partial = runtime; throw provision },
      remove() { if (partial) throw cleanup },
    })
    expect(() => session.acquire({...identity(), loadScenario: async id => data(id)}))
      .toThrow(expect.objectContaining({errors: [provision, cleanup]}))
    expect(session.runtime).toBeUndefined()
    expect(partial?.destroyed).toBe(true)
  })

  it('destroys a late dataset after the session is released', async () => {
    let complete: (ds: DataSet) => void = () => undefined
    const pending = new Promise<DataSet>(resolve => {complete = resolve})
    const session = new NativePageRuntimeSession()
    sessions.push(session)
    const runtime = session.acquire({pageId: 'native-editor', scenarioIds: ['META'], loadScenario: async () => pending})
    const loading = runtime.load()
    const rejected = expect(loading).rejects.toThrow('DESTROYED')
    session.dispose()
    const late = data('META')
    complete(late)
    await rejected
    expect(late.destroyed).toBe(true)
    expect(session.runtime).toBeUndefined()
    expect(session.isCurrent(runtime)).toBe(false)
  })

  it('creates a fresh tool runtime and releases the previous tool', async () => {
    const session = new NativePageRuntimeSession()
    sessions.push(session)
    const firstTool = new PageTool({pageId: 'preview-page'})
    firstTool.markLoaded()
    const first = session.acquire({tool: firstTool, scenarioIds: ['META'], targetId: 'APP:preview-page', loadScenario: async id => data(id)})
    await first.load()
    expect(first.call.pageId).toBe('preview-page')
    expect(first.tool).toBe(firstTool)
    const secondTool = new PageTool({pageId: 'preview-page'})
    secondTool.markLoaded()
    const second = session.acquire({tool: secondTool, scenarioIds: ['META'], targetId: 'APP:preview-page', loadScenario: async id => data(id)})
    expect(second).not.toBe(first)
    expect(first.destroyed).toBe(true)
    expect(second.call.pageId).toBe('preview-page')
    expect(second.tool).toBe(secondTool)
    expect(session.isCurrent(second)).toBe(true)
  })

  it('rejects a call that supplies both a tool and a system page id', () => {
    const session = new NativePageRuntimeSession()
    sessions.push(session)
    const tool = new PageTool({pageId: 'preview-page'})
    expect(() => session.acquire({pageId: 'preview-page', tool, scenarioIds: ['META'], loadScenario: async id => data(id)})).toThrow('二选一')
    expect(() => session.acquire({scenarioIds: ['META'], loadScenario: async id => data(id)})).toThrow('二选一')
  })
})

it('separates same-key native calls by declared source and rejects fixed overrides before reuse', async () => {
  const session = new NativePageRuntimeSession()
  sessions.push(session)
  const open = (source:string, args:Record<string,string> = {}) => session.acquire({
    pageId:'dispatch',targetId:'K',scenarioIds:['ORDERS'],loadScenario:async id => data(id),
    nodeInputs:{declarations:{source:{type:'string',fixed:source},expanded:{type:'boolean',defaultValue:false}},args},
  })
  const first = open('A')
  await first.load()
  expect(first.call.pageInputs).toEqual({source:'A',expanded:false})
  expect(open('A')).toBe(first)
  expect(() => open('A',{source:'B'})).toThrow('nodeInputs')
  expect(session.isCurrent(first)).toBe(true)
  const next = open('B')
  expect(first.destroyed).toBe(true)
  expect(next.call.pageInputs).toEqual({source:'B',expanded:false})
  expect(next.instanceId).not.toBe(first.instanceId)
})

it('never reuses a tool as the same-name native page, even with identical inputs',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const {pageId,...scope}=identity()
  const tool=new PageTool({pageId})
  tool.markLoaded()
  const previous=session.acquire({...scope,tool,loadScenario:async id=>data(id)})
  await previous.load()
  const open=()=>session.acquire({...scope,pageId,loadScenario:async id=>data(id)})
  const native=open()
  expect(native.instanceId).not.toBe(previous.instanceId)
  expect(previous.destroyed).toBe(true)
  await native.load()
  expect(()=>native.tool).toThrow('原生系统页没有三文件工具')
  expect(open()).toBe(native)
})

it('validates scenario values before matching a retained explicit null',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const open=(amount:number|null)=>session.acquire({...identity(),scenarioInputs:{META:{amount,enabled:false}},
    loadScenario:async id=>data(id)})
  const original=open(null)
  await original.load()
  for(const invalid of [NaN,Infinity,-Infinity]){
    expect(()=>open(invalid)).toThrow('scenarioInputs')
    expect(session.isCurrent(original)).toBe(true)
  }
  expect(open(null)).toBe(original)
  const next=open(0)
  expect(original.destroyed).toBe(true)
  expect(next.call.scenarioInputs?.['META']).toEqual({amount:0,enabled:false})
})

it('keeps a static page free of scenario loads even after a rejected extra input',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const calls:string[]=[]
  const options={pageId:'help',scenarioIds:[],loadScenario:async(id:string)=>{calls.push(id);return data(id)}}
  const runtime=session.acquire(options)
  await runtime.load()
  expect(()=>session.acquire({...options,scenarioInputs:{META:{amount:0}}})).toThrow('未声明')
  expect(session.acquire(options)).toBe(runtime)
  expect(calls).toEqual([])
})

it('retains the original native owner until its draft is explicitly discarded',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const open=(target:string)=>session.acquire({...identity(target),loadScenario:async id=>data(id)})
  const first=open('A')
  await first.load()
  const content=first.getContent('layout')
  content.acceptRead('base')
  content.setDraft('local')
  expect(open('A')).toBe(first)
  expect(()=>open('B')).toThrow('未保存')
  expect(session.isCurrent(first)).toBe(true)
  expect(content.draft).toBe('local')
  content.discardDraft()
  expect(open('B')).not.toBe(first)
  expect(first.destroyed).toBe(true)
})

it('releases staged scenarios on target switch before the old lookup resolves',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const early=data('META'),late=data('LOOKUP')
  let release=()=>{}
  const gate=new Promise<void>(resolve=>{release=resolve})
  const first=session.acquire({...identity('A'),deferredScenarioIds:[],loadScenario:async id=>{
    if(id==='META')return early
    await gate
    return late
  }})
  const result=Promise.allSettled([first.load()])
  await Promise.resolve()
  const next=session.acquire({...identity('B'),loadScenario:async id=>data(id)})
  try{
    await next.load()
    expect(early.destroyed).toBe(true)
    expect(first.destroyed).toBe(true)
    expect(session.isCurrent(next)).toBe(true)
  }finally{release();await result}
  expect(late.destroyed).toBe(true)
  expect(next.getDataSet('META')?.destroyed).toBe(false)
})

it('does not reuse an optional binding as a required binding on the same target',async()=>{
  const session=new NativePageRuntimeSession()
  sessions.push(session)
  const edit='META@Orders@edit'
  const options:NativePageRuntimeAcquireInput={...identity(),loadScenario:async(id:string)=>data(id),
    nodeInputs:{declarations:{orderKey:{type:'string',fixed:'K',viewKey:edit}},args:{}}}
  const optional=session.acquire({...options,optionalViewKeys:[edit]})
  await optional.load()
  expect(optional.resolveView(edit)).toBeUndefined()
  expect(session.acquire({...options,optionalViewKeys:[edit]})).toBe(optional)
  const required=session.acquire(options)
  expect(required).not.toBe(optional)
  expect(optional.destroyed).toBe(true)
  await expect(required.load()).rejects.toThrow(edit)
})
