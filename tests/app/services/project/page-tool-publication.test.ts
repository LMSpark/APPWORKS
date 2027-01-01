import {DataSet} from '@spark-appworks/spark-data'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  createPageToolPublicationManifest,
  createPageToolDatasetPublicationManifest,
  parsePageToolPublicationManifest,
  withPageToolPublication,
} from '@spark-appworks/spark-page-delivery'

const ordersText = JSON.stringify({scenarioId:'orders', tables:{}})
const owner = ['enterprise', 'tenant', 'actor', 'app', 'node']
const call = 'a'.repeat(64), digest = 'b'.repeat(64)

async function sha256(text:string):Promise<string>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return [...new Uint8Array(bytes)].map(value=>value.toString(16).padStart(2,'0')).join('')
}

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
})

describe('browser publication recovery', () => {
    const plan=JSON.stringify({
      schemaVersion:1,kind:'spark.runtimeDataSetPlan',scenarioId:'orders',name:'Orders',description:'',type:'数据源',
      savedAt:'2026-11-23T00:00:00.000Z',contentHash:'fnv1a:12345678',
      source:{dataSetId:'orders',exportedFrom:'data-space-design',graphFile:'orders.json'},
      inputParams:[],models:[],modelFields:[],views:[],viewFields:[],relations:[],linkage:{edges:[]},
    })

  it('builds and verifies a four-file manifest with pagedata snapshots', async () => {
    const manifest = await createPageToolPublicationManifest({
      pageId: 'orders-page',
      files: [
        {fileName:'rule.json', version:4, text:'[]'},
        {fileName:'script.js', version:5, text:'export default {}'},
        {fileName:'style.css', version:6, text:'.root{}'},
      ],
      pagedata: [{scenarioId:'orders', version:7, sourceRevision:'3', text:'{"scenarioId":"orders","tables":{}}'}],
    })
    const text = JSON.stringify(manifest)
    await expect(parsePageToolPublicationManifest(text)).resolves.toMatchObject({
      pageId:'orders-page',
      scenarioIds:['orders'],
      files:[{fileName:'rule.json',version:4},{fileName:'script.js',version:5},{fileName:'style.css',version:6}],
      pagedata:[{scenarioId:'orders',version:7,fileName:'7__pagedata.json',sourceRevision:'3'}],
    })
    const tampered=structuredClone(JSON.parse(text)) as {pagedata:Array<{text:string}>}
    tampered.pagedata[0]!.text='tampered'
    await expect(parsePageToolPublicationManifest(JSON.stringify(tampered))).rejects.toThrow('sha256')
  })

  it.each(['{"scenarioId":"other","tables":{}}', '{"scenarioId":"orders","tables":[]}', '{}', '{'])(
    'rejects mismatched pagedata even with matching file and publication hashes (%s)', async text => {
      const files = [
        {fileName:'rule.json' as const, version:1, text:'[]'},
        {fileName:'script.js' as const, version:2, text:''},
        {fileName:'style.css' as const, version:3, text:''},
      ]
      const source = {scenarioId:'orders', version:7, sourceRevision:'3', text}
      const payload = {
        pageId:'orders-page', scenarioIds:['orders'],
        files:await Promise.all(files.map(async file => ({
          fileName:file.fileName, version:file.version, sha256:await sha256(file.text),
        }))),
        pagedata:[{scenarioId:'orders',version:7,fileName:'7__pagedata.json',sha256:await sha256(text),sourceRevision:'3',text}],
      }
      const manifest = {format:'spark-page-tool-publication',schemaVersion:1,...payload,sourceRevision:await sha256(JSON.stringify(payload))}
      await expect.soft(parsePageToolPublicationManifest(JSON.stringify(manifest))).rejects.toThrow('pagedata 场景定义无效')
      await expect(createPageToolPublicationManifest({pageId:payload.pageId, files, pagedata:[source]}))
        .rejects.toThrow('pagedata 场景定义无效')
    })

  it('does not archive another scenario under the target identity', async () => {
    const data = DataSet.fromJson({scenarioId:'orders', tables:{Files:{columns:[{name:'text',type:'string'}],views:{default:{}}}}})
    const fileView = data.getView('Files')!
    const create = vi.spyOn(fileView, 'createSourceVersion').mockRejectedValue(Error('unexpected archive'))
    try {
      await withPageToolPublication(owner, async journal => {
        const intent = journal.open(call, digest, '')
        await expect(journal.scenarioSnapshot({intent,fileView,scenarioId:'orders',text:'{"scenarioId":"other","tables":{}}',
          sourceRevision:'3',assertTarget:()=>undefined,onAttempt:()=>undefined})).rejects.toThrow('pagedata 场景定义无效')
        expect(create).not.toHaveBeenCalled()
        expect(intent.scenarioSnapshots).toEqual({})
      })
    } finally { data.destroy() }
  })

  it('parses an independent Dataset Plan proof without pagedata compatibility', async () => {
    const input: Parameters<typeof createPageToolDatasetPublicationManifest>[0]={
      pageId:'orders-page',
      files:[
        {fileName:'rule.json',version:1,text:'[]'},
        {fileName:'script.js',version:1,text:''},
        {fileName:'style.css',version:1,text:''},
      ],
      dataset:[{scenarioId:'orders',sourceRevision:'fnv1a:12345678',text:plan}],
      call:{version:1, projectId:'app', nodeId:'orders-node', mainScenarioId:'orders', navigationSha256:'d'.repeat(64)},
    }
    const manifest=await createPageToolDatasetPublicationManifest(input)
    await expect(parsePageToolPublicationManifest(JSON.stringify(manifest))).resolves.toMatchObject({
      schemaVersion:2,dataset:[{scenarioId:'orders',fileName:'orders.dataset.json'}],
      call:{projectId:'app', nodeId:'orders-node', mainScenarioId:'orders'},
    })
    await expect(parsePageToolPublicationManifest(JSON.stringify({...manifest,pagedata:[]}))).rejects.toThrow('Dataset proof')

    const modelBindingSha256='a'.repeat(64)
    const bound=await createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingSha256}]})
    expect(bound.sourceRevision).not.toBe(manifest.sourceRevision)
    await expect(parsePageToolPublicationManifest(JSON.stringify(bound))).resolves.toMatchObject({dataset:[{modelBindingSha256}]})
    await expect(parsePageToolPublicationManifest(JSON.stringify({...bound,dataset:manifest.dataset}))).rejects.toThrow('sourceRevision')
    const altered=bound.dataset?.map(snapshot=>({...snapshot,modelBindingSha256:'b'.repeat(64)}))
    await expect(parsePageToolPublicationManifest(JSON.stringify({...bound,dataset:altered}))).rejects.toThrow('sourceRevision')
    await expect(createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingSha256:'invalid'}]}))
      .rejects.toThrow('模型绑定摘要无效')
    await expect(createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingSha256},
      {scenarioId:'another',sourceRevision:'fnv1a:12345678',text:plan.replaceAll('orders','another')}]}))
      .rejects.toThrow('模型绑定证明不完整')
    const execution=await createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingSha256,modelBindingVersion:2}]})
    expect(execution.sourceRevision).not.toBe(bound.sourceRevision)
    await expect(parsePageToolPublicationManifest(JSON.stringify(execution))).resolves.toMatchObject({dataset:[{modelBindingSha256,modelBindingVersion:2}]})
    await expect(parsePageToolPublicationManifest(JSON.stringify({...execution,dataset:bound.dataset}))).rejects.toThrow('sourceRevision')
    await expect(createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingVersion:2}]}))
      .rejects.toThrow('模型绑定证明版本无效')
    await expect(createPageToolDatasetPublicationManifest({...input,dataset:[{...input.dataset[0]!,modelBindingSha256,modelBindingVersion:2},
      {scenarioId:'another',sourceRevision:'fnv1a:12345678',text:plan.replaceAll('orders','another'),modelBindingSha256}]}))
      .rejects.toThrow('模型绑定证明版本不一致')
  })

  it.each([1, 2, 3])('keeps the original publication inputs through hashing and reopen v%s', async version => {
    const source = {
      pageId: 'orders-page',
      files: [
        {fileName:'rule.json' as const, version:1, text:'[]'},
        {fileName:'script.js' as const, version:2, text:'original'},
        {fileName:'style.css' as const, version:3, text:''},
      ],
      call: {version:1 as const, projectId:'app', nodeId:'orders-node', mainScenarioId:'orders', navigationSha256:call},
      pagedata: [{scenarioId:'orders', version:7, sourceRevision:'3', text:ordersText}],
      dataset: [{scenarioId:'orders', sourceRevision:'fnv1a:12345678', text:plan, modelBindingVersion:2 as const, modelBindingSha256:digest}],
      ...(version === 3 ? {snapshotPlan:true as const} : {}),
    }
    const pending = version === 1 ? createPageToolPublicationManifest(source) : createPageToolDatasetPublicationManifest(source)
    source.pageId = 'later-page'
    source.call.nodeId = 'later-node'
    source.files[1]!.text = 'later'
    source.pagedata[0]!.text = 'later'
    source.dataset[0]!.modelBindingSha256 = call
    const built = await pending
    const reopened = await parsePageToolPublicationManifest(JSON.stringify(built))
    for (const proof of [built, reopened]) {
      expect(proof).toMatchObject({schemaVersion:version, pageId:'orders-page', call:{nodeId:'orders-node'}})
      expect(proof.files[1]?.sha256).toBe(await sha256('original'))
      if (proof.schemaVersion === 1) expect(proof.pagedata[0]?.text).toBe(ordersText)
      else expect(proof.dataset[0]?.modelBindingSha256).toBe(digest)
      const scenes = proof.pagedata ?? proof.dataset
      for (const part of [proof.scenarioIds, proof.files, ...proof.files, scenes, ...scenes]) expect(Object.isFrozen(part)).toBe(true)
    }
    await expect(parsePageToolPublicationManifest(JSON.stringify({...built, sourceRevision:[built.sourceRevision]}))).rejects.toThrow('格式无效')
    const files = built.files.map(file => ({...file, sha256:[file.sha256]}))
    await expect(parsePageToolPublicationManifest(JSON.stringify({...built, files}))).rejects.toThrow('工具快照无效')
  })

  it('refuses a node held by another tab without opening its journal', async () => {
    const run = vi.fn(async () => {})
    const request = vi.fn(async (_name: string, _options: LockOptions, enter: LockGrantedCallback<void>) => enter(null))
    vi.stubGlobal('navigator', {locks: {request}})
    await expect(withPageToolPublication(owner, run)).rejects.toThrow('另一标签页')
    expect(request).toHaveBeenCalledOnce()
    expect(run).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

  it('keeps the old manifest format for an in-flight journal while new publications bind the call', async () => {
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      expect(intent.callProof).toBe(true)
      Reflect.deleteProperty(intent, 'callProof')
      intent.snapshots = {'publication-manifest.json': {state:'pending', version:4}}
      journal.write(intent)
    })
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      expect(intent.callProof).toBeUndefined()
      expect(intent.snapshots['publication-manifest.json']).toEqual({state:'pending', version:4})
    })
  })

  it('keeps a legacy confirmation without an original receipt source pending across workspace reopen', async () => {
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      intent.snapshots = {'rule.json': {state:'confirmed',version:1}, 'script.js': {state:'confirmed',version:2}, 'style.css': {state:'confirmed',version:3}}
      intent.pointer = {state:'confirmed', value:'r=1;s=2;t=3'}
      journal.write(intent)
    })
    const key = sessionStorage.key(0)!
    const original = sessionStorage.getItem(key)
    await expect(withPageToolPublication(owner, async journal => {
      journal.confirmedPointer(call)
    })).rejects.toThrow('缺少原保存回执来源')
    await expect(withPageToolPublication(owner, async journal => {
      journal.open(call, digest, '')
    })).rejects.toThrow('请先核验原发布指针')
    expect(sessionStorage.getItem(key)).toBe(original)
  })

  it('reopens a pointer with an original-save receipt only for the original call', async () => {
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      intent.snapshots = {'rule.json': {state:'confirmed',version:1}, 'script.js': {state:'confirmed',version:2}, 'style.css': {state:'confirmed',version:3}}
      intent.pointer = {state:'confirmed', value:'r=1;s=2;t=3', receiptSource:'original-save'}
      journal.write(intent)
    })
    await withPageToolPublication(owner, async journal => {
      expect(journal.confirmedPointer(call)).toBe('r=1;s=2;t=3')
      expect(() => journal.confirmedPointer('c'.repeat(64))).toThrow('所属调用已变化')
    })
  })

  it('keeps the original actor’s pending pointer isolated across workspace instances', async () => {
    const request = vi.fn(async (name: string, _options: LockOptions, enter: LockGrantedCallback<void>) => enter({name, mode: 'exclusive'}))
    vi.stubGlobal('navigator', {locks: {request}})
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      intent.snapshots = {'rule.json': {state:'confirmed',version:1}, 'script.js': {state:'confirmed',version:2}, 'style.css': {state:'confirmed',version:3}}
      intent.pointer = {state:'pending', value:'r=1;s=2;t=3'}
      journal.write(intent)
    })
    expect(localStorage.length).toBe(1)
    expect(sessionStorage.length).toBe(0)
    await withPageToolPublication(['enterprise','tenant','other','app','node'], async journal => {
      expect(journal.confirmedPointer(call)).toBeUndefined()
    })
    await expect(withPageToolPublication(owner, async journal => { journal.confirmedPointer(call) })).rejects.toThrow('尚无权威回执')
    expect(request).toHaveBeenCalledTimes(3)
  })
})


it('keeps the original pending scenario protected by caller and authenticated workspace', async () => {
  const previousText = '{"scenarioId":"orders","tables":{}}'
  const hash = await sha256(previousText)
  await withPageToolPublication(owner, async journal => {
    const intent = journal.open(call, digest, '')
    intent.scenarioSnapshots['orders'] = {state:'pending', version:7, sourceRevision:'3', sha256:hash, text:previousText}
    journal.write(intent)
  })
  const resolveView = vi.fn(async () => { throw Error('must not read an unrelated original scene') })
  const base = {call, draft:{digest, baseline:''}, resolveFileView: () => {throw Error('must not read an unrelated original tool')},
    resolveScenarioView: resolveView, assertTarget: () => undefined}
  await withPageToolPublication(['enterprise','tenant','other','app','node'], async journal => {
    await expect(journal.verifyPendingSnapshots({...base, draft:{digest:'c'.repeat(64), baseline:''}})).resolves.toEqual({files:0, scenarios:0})
  })
  await withPageToolPublication(owner, async journal => {
    await expect(journal.verifyPendingSnapshots(base)).resolves.toEqual({files:0, scenarios:0})
    expect(journal.open(call, digest, '').scenarioSnapshots['orders']?.state).toBe('pending')
    await expect(journal.verifyPendingSnapshots({...base, call:'d'.repeat(64)})).rejects.toThrow('页面工具调用已经变化')
    expect(() => journal.open(call, 'c'.repeat(64), '')).toThrow('原发布仍待核验')
    expect(journal.open(call, digest, '').scenarioSnapshots['orders']?.state).toBe('pending')
  })
  expect(resolveView).not.toHaveBeenCalled()
})

it.each([true, false])('工具快照恢复在补读前复核原发布目标，切换=%s', async switched => {
  const view = DataSet.fromJson({scenarioId:'orders', tables:{Files:{columns:[{name:'text', type:'string'}],
    views:{default:{commitMode:'staged'}}}}}).getView('Files')!
  let current = true
  vi.spyOn(view, 'createSourceVersion').mockImplementation(async () => {
    current = !switched
    return {state:'confirmed', version:7, fileName:'7__rule.json', message:null}
  })
  const preview = vi.spyOn(view, 'previewSourceVersion').mockResolvedValue('{}')
  const acknowledge = vi.spyOn(view, 'acknowledgeSourceHistoryAttempt').mockImplementation(() => undefined)
  await withPageToolPublication(owner, async journal => {
    const intent = journal.open(call, digest, '')
    const result = journal.snapshot({intent, fileView:view, fileName:'rule.json', text:'{}',
      assertTarget: () => { if (!current) throw Error('发布目标已改变') }, onAttempt:vi.fn()})
    if (switched) {
      await expect(result).rejects.toThrow('发布目标已改变')
      expect(intent.snapshots['rule.json']).toBeUndefined()
    } else {
      await expect(result).resolves.toBe(7)
    }
    expect(preview).toHaveBeenCalledTimes(switched ? 0 : 1)
    expect(acknowledge).toHaveBeenCalledTimes(switched ? 0 : 1)
  })
})

it.each(['hash', 'preview', 'current'])('场景快照恢复按原发布目标确认 %s', async phase => {
  const fileView = DataSet.fromJson({scenarioId:'orders', tables:{Files:{columns:[{name:'text', type:'string'}],
    views:{default:{commitMode:'staged'}}}}}).getView('Files')!
  const create = vi.spyOn(fileView, 'createSourceVersion').mockResolvedValue({
    state:'confirmed', version:7, fileName:'7__pagedata.json', message:null,
  })
  let current = true
  const preview = vi.spyOn(fileView, 'previewSourceVersion').mockImplementation(async () => {
    if (phase === 'preview') current = false
    return ordersText
  })
  const acknowledge = vi.spyOn(fileView, 'acknowledgeSourceHistoryAttempt').mockImplementation(() => undefined)
  await withPageToolPublication(owner, async journal => {
    const intent = journal.open(call, digest, '')
    const result = journal.scenarioSnapshot({intent, fileView, scenarioId:'orders', text:ordersText, sourceRevision:'v1',
      assertTarget: () => { if (!current) throw Error('发布目标已改变') }, onAttempt:vi.fn()})
    if (phase === 'hash') current = false
    if (phase === 'current') {
      await expect(result).resolves.toMatchObject({version:7})
      expect(acknowledge).toHaveBeenCalledOnce()
      expect(journal.open(call, digest, '').scenarioSnapshots['orders']?.state).toBe('confirmed')
    } else {
      await expect(result).rejects.toThrow('发布目标已改变')
      expect(acknowledge).not.toHaveBeenCalled()
      expect(intent.scenarioSnapshots['orders']).toBeUndefined()
      expect(journal.open(call, digest, '').scenarioSnapshots['orders']).toBeUndefined()
    }
    expect(create).toHaveBeenCalledTimes(phase === 'hash' ? 0 : 1)
    expect(preview).toHaveBeenCalledTimes(phase === 'hash' ? 0 : 1)
  })
})

it.each(['pendingScene','missingManifest','extraManifest','mixedSources','invalidProof','invalidDigest','confirmed'])(
  '发布指针重开核对整组来源 %s', async mode => {
    const hash = await sha256(ordersText)
    const version = 'r=1;s=2;t=3;m=4'
    await withPageToolPublication(owner, async journal => {
      const intent = journal.open(call, digest, '')
      intent.snapshots = {'rule.json': {state:'confirmed',version:1}, 'script.js': {state:'confirmed',version:2},
        'style.css': {state:'confirmed',version:3}, 'publication-manifest.json': {state:'confirmed',version:4}}
      intent.scenarioSnapshots['orders'] = {state:'confirmed', version:0, sourceRevision:'v1', sha256:hash, text:ordersText}
      intent.pointer = {state:'confirmed', value:version, receiptSource:'original-save'}
      journal.write(intent)
    })
    const key = sessionStorage.key(0)!
    const data = JSON.parse(sessionStorage.getItem(key)!)
    if (mode === 'pendingScene') data.scenarioSnapshots.orders.state = 'pending'
    if (mode === 'missingManifest' || mode === 'extraManifest') data.pointer.value = 'r=1;s=2;t=3'
    if (mode === 'missingManifest') Reflect.deleteProperty(data.snapshots, 'publication-manifest.json')
    if (mode === 'extraManifest') data.scenarioSnapshots = {}
    if (mode === 'mixedSources') data.datasetModelBindings = {orders:hash}
    if (mode === 'invalidProof') data.callProof = 'true'
    if (mode === 'invalidDigest') data.scenarioSnapshots.orders.sha256 = [hash]
    const original = JSON.stringify(data)
    sessionStorage.setItem(key, original)
    await withPageToolPublication(owner, async journal => {
      if (mode === 'confirmed') expect(journal.confirmedPointer(call)).toBe(version)
      else expect(() => journal.confirmedPointer(call)).toThrow('恢复')
    })
    expect(sessionStorage.getItem(key)).toBe(original)
  })
