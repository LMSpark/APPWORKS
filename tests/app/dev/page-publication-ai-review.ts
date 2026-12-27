import {expect, it, vi} from 'vitest'
import type {usePageDesign} from '@/views/features/application/application-function-management/ui/page-design/use-page-design'
import {parsePageToolPublicationVersions} from '@spark-appworks/spark-project-model'
import {parsePageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import {sha256} from '@spark-appworks/spark-utils'
import type {createDevStateWithConfigPages} from './dev-state-test-fixture'
import {configurePublicationSources, planModelBindings, designVersions, designWorking, beforePublicationVersionRead, httpGet, httpPut, savedVersions, previewCalls} from './use-dev-state-page-data-history.fixtures'

type OpenPublication = (rule: string) => Promise<{
  page: ReturnType<typeof usePageDesign>
  state: ReturnType<typeof createDevStateWithConfigPages>
  wrapper: { unmount(): void }
  save: { mock: { calls: readonly unknown[] } }
}>

/** 在原发布套件中复用同一次页面挂载，核待审期间的快照留存和指针切换。 */
export function registerPublicationAiReviewCases(openPublication: OpenPublication, openReviewed: (rule:string,script:string) => ReturnType<OpenPublication>) {
  it.each(['readback','unknown'])('keeps pointer recovery bound to the original review after %s failure', async phase => {
    configurePublicationSources('Dataset Plan')
    const {page,state,wrapper} = await openPublication('[]')
    const call = previewCalls.get('orders-page-node')!
    const unknown = phase === 'unknown'
    if (unknown) call.loseReceipt = true
    else call.failReadback = true
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    const hash = await sha256('')
    const pointer = vi.spyOn(savedVersions,'set')
    const snapshots = vi.spyOn(designVersions,'set')
    const original = vi.spyOn(state,'capturePageAiDecisions').mockReturnValue({
      assertCurrent:vi.fn(), read:async () => [{mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page', requestId:'first', fileName:'script.js', decision:'accept',
        sourceText:`工作流 original · 原文 SHA-256 ${hash}`, requestHash:hash, beforeHash:hash, candidateHash:hash, decidedHash:hash}],
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(status()).toContain(unknown ? 'publication receipt lost' : 'publication readback interrupted')
      expect(status()).not.toContain('发布对照')
      snapshots.mockClear()
      original.mockImplementation(() => { throw Error('不能改用新决定') })
      vi.spyOn(state,'hasUnresolvedPageAiFiles').mockReturnValue(true)
      state.notifyExternalDataViewChanged()
      expect(page.canVerifyPendingWrites.value).toBe(true)
      page.verifyPendingWrites()
      page.verifyPendingWrites()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      if (unknown) {
        expect(status()).toContain('原提交缺少权威保存回执')
        expect(status()).not.toContain('发布对照')
      } else {
        expect(status()).toContain('发布对照 first')
        expect(status()).toContain(`工作流 original · 原文 SHA-256 ${hash}`)
        expect(status()).toContain('发布指针已一次切换并读回')
      }
      expect(page.canVerifyPendingWrites.value).toBe(unknown)
      expect(original).toHaveBeenCalledOnce()
      expect(pointer).toHaveBeenCalledOnce()
      expect(snapshots).not.toHaveBeenCalled()
    } finally {
      snapshots.mockRestore()
      pointer.mockRestore()
      original.mockRestore()
      wrapper.unmount()
    }
  })
  it.each(['start','manifest','staged','submitted'])('keeps the original publication when the decision changes at %s', async phase => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    const hash = await sha256('')
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    let requestId = 'first'
    const read = vi.spyOn(state,'capturePageAiDecisions').mockImplementation(() => {
      const original = requestId
      return {
        assertCurrent() { if (original !== requestId) throw Error('人工决定已变化') },
        read: async () => [{mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page', requestId:original, fileName:'script.js', decision:'accept',
          sourceText:`工作流 original · 原文 SHA-256 ${hash}`, requestHash:hash, beforeHash:hash, candidateHash:hash, decidedHash:hash}],
      }
    })
    const owner = state.blueprintWorkspaceDataView.value!
    const update = owner.update.bind(owner)
    const stage = vi.spyOn(owner,'update').mockImplementation((field,value) => {
      update(field,value)
      if (phase === 'staged' && field === 'VersionId') requestId = 'second'
    })
    const store = savedVersions.set.bind(savedVersions)
    const pointer = vi.spyOn(savedVersions,'set').mockImplementation((key,value) => {
      if (phase === 'submitted') requestId = 'second'
      return store(key,value)
    })
    beforePublicationVersionRead.mockImplementation(async name => {
      if (phase === 'manifest' && name === 'publication-manifest.json') requestId = 'second'
    })
    try {
      page.actions.value.saveDelivery()
      if (phase === 'start') requestId = 'second'
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(requestId).toBe('second')
      if (phase === 'submitted') {
        expect(status()).toContain('发布对照 first')
        expect(status()).toContain(`工作流 original · 原文 SHA-256 ${hash}`)
        expect(status()).not.toContain('发布对照 second')
      } else {
        if (phase === 'staged') {
          expect(owner.dirty).toBe(false)
          expect(owner.value('VersionId')).toBe('')
        } else expect(save).not.toHaveBeenCalled()
        expect(pointer).not.toHaveBeenCalled()
        expect(status()).toContain('人工决定已变化')
        expect(status()).not.toContain('发布对照')
        if (phase === 'start') expect(designVersions.size).toBe(0)
        page.actions.value.saveDelivery()
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
        expect(status()).toContain('发布对照 second')
      }
      expect(pointer).toHaveBeenCalledOnce()
    } finally {
      stage.mockRestore()
      pointer.mockRestore()
      read.mockRestore()
      beforePublicationVersionRead.mockReset()
      wrapper.unmount()
    }
  })

  it('holds new publication before any snapshot when the file review is not visible', async () => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const pending = vi.spyOn(state, 'hasUnresolvedPageAiFiles').mockReturnValue(true)
      state.notifyExternalDataViewChanged()
      expect(state.pageAiReview.value).toHaveLength(0)
      expect.soft(page.canSaveDelivery.value).toBe(false)
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect.soft(designVersions.size).toBe(0)
      expect.soft(save).not.toHaveBeenCalled()
      expect(pending).toHaveBeenCalledWith('orders-page')
      pending.mockReturnValue(false)
      state.notifyExternalDataViewChanged()
      expect(page.canSaveDelivery.value).toBe(true)
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
    } finally { wrapper.unmount() }
  })
  it.each([
    {outcome:'confirmed', changed:false}, {outcome:'unknown', changed:false},
    {outcome:'confirmed', changed:true}, {outcome:'unknown', changed:true},
    {outcome:'confirmed', changed:true, hidden:true}, {outcome:'unknown', changed:false, hidden:true},
    {outcome:'confirmed', changed:true, decision:'reject' as const},
    {outcome:'confirmed', changed:true, decision:'modified' as const},
  ])('keeps $outcome snapshots while AI review holds publication, changed=$changed hidden=$hidden decision=$decision', async scenario => {
    const {outcome,changed} = scenario
    const hidden = 'hidden' in scenario && scenario.hidden
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    const upload = vi.spyOn(designVersions, 'set')
    const originalHash = await sha256('')
    const decision = scenario.decision ?? 'accept'
    const replacementHash = await sha256('function reviewed() {}')
    const decisions = vi.spyOn(state,'capturePageAiDecisions').mockReturnValue({assertCurrent:vi.fn(), read:async () => [{
      mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page', requestId:'review-1', fileName:'script.js', decision, sourceText:'工作流 script', requestHash:await sha256('request'),
      beforeHash:decision === 'reject' ? originalHash : replacementHash, candidateHash:decision === 'reject' ? replacementHash : originalHash,
      decidedHash:decision === 'modified' ? replacementHash : originalHash,
    }, {
      mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page', requestId:'review-rule', fileName:'rule.json', decision:'modified', sourceText:'工作流 rule', requestHash:await sha256('rule'),
      beforeHash:await sha256('prior rule'), candidateHash:await sha256('invalid'), decidedHash:await sha256('[]'),
      validation:{version:'page-tool-reference/v4', candidate:'失败', decided:'通过', pendingScenes:['ALT'], conflicts:['OTHER@Orders@default 未声明']},
    }]})
    const review = vi.spyOn(state.pageAiReview, 'value', 'get')
    const pending = vi.spyOn(state, 'hasUnresolvedPageAiFiles')
    beforePublicationVersionRead.mockImplementation(async name => {
      if (name !== 'publication-manifest.json') return
      pending.mockReturnValue(true)
      if (!hidden) review.mockReturnValue([{sourceText:'测试定义',planningText:'工单策划',description:'工单',name:'script.js', nodeId:'orders-page-node', requestId:'review',
        before:'', proposed:'return 1', validation:'未执行', available:()=>true, readDraft:()=>'', decide:vi.fn()}])
      if (outcome === 'unknown') throw Error('lost manifest readback during review')
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain(outcome === 'unknown'
        ? 'lost manifest readback during review' : '请先完成页面 AI 编辑和文件审查'))
      beforePublicationVersionRead.mockReset()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      const original = [...designVersions]
      expect(original.some(([key]) => key.includes('/versions/publication-manifest.json/'))).toBe(true)
      upload.mockClear()
      if (outcome === 'unknown') {
        page.verifyPendingWrites()
        await vi.waitFor(() => expect(status()).toContain('原工具快照已核验'))
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      }
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain('请先完成页面 AI 编辑和文件审查'))
      expect(save).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(state.pageAiReview.value).toHaveLength(hidden ? 0 : 1)
      expect(status()).not.toContain('发布对照')
      expect(upload).not.toHaveBeenCalled()
      pending.mockReturnValue(false)
      review.mockReturnValue([])
      if (decision === 'reject') vi.spyOn(state, 'refreshBlueprintTreeProjection').mockImplementationOnce(() => {
        throw Error('projection unavailable')
      })
      const script = changed ? 'function reviewed() {}' : ''
      if (changed) {
        const read = httpGet.getMockImplementation()
        if (!read) throw Error('缺少工作文件读取')
        httpGet.mockImplementation(async (url:string) => url === 'designfile:homepage/orders-page/script.js'
          ? {content:script} : read(url))
        const view = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
        await view.refresh()
        expect(view.currentRow?.['text']).toBe(script)
      }
      state.notifyExternalDataViewChanged()
      expect(page.canSaveDelivery.value).toBe(true)
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
      expect(save).toHaveBeenCalledOnce()
      const pointer = parsePageToolPublicationVersions(savedVersions.get('orders-page-node') ?? '')
      const version = changed ? 2 : 1
      expect(pointer).toMatchObject({script:version, manifest:version})
      expect(decisions).toHaveBeenCalledWith('orders-page-node','orders-page')
      expect(status()).toContain(`发布对照 review-1 · script.js v${version} · 清单 v${version}`)
      expect(status()).toContain('规则引用 page-tool-reference/v4 · 原候选失败 · 决定稿通过 · 原候选冲突：OTHER@Orders@default 未声明 · 原候选待核场景：ALT')
      expect(status()).toContain('无规则引用检查记录 · 生成与决定阶段运行验证未执行')
      if (decision === 'modified') expect(status()).toContain('人工修改 · 发布正文与决定稿一致')
      else if (decision === 'reject') {
        expect(status()).toContain('发布已确认，蓝图树刷新失败：Error: projection unavailable')
        expect(status()).toContain('拒绝候选 · 发布正文与决定稿不同')
        expect(status()).toContain('发布正文与已拒绝候选一致')
        expect(status()).not.toContain('发布正文与采纳候选一致')
      } else expect(status()).toContain(changed ? '发布正文与决定稿不同' : '发布正文与采纳候选一致')
      expect(status()).toContain(`原稿 ${await sha256('prior rule')}`)
      if (decision === 'accept' && changed) expect(status()).toContain('发布正文与生成前原稿一致')
      expect(status()).toContain(await sha256(script))
      const root = 'homepage/homepage/orders-page/versions/'
      expect(designVersions.get(`${root}script.js/${pointer.script}`)).toBe(script)
      const manifest = await parsePageToolPublicationManifest(designVersions.get(`${root}publication-manifest.json/${pointer.manifest}`) ?? '')
      expect(manifest.files.find(file => file.fileName === 'script.js')).toMatchObject({version, sha256:await sha256(script)})
      for (const [key,text] of original) expect(designVersions.get(key)).toBe(text)
      if (!changed) expect(upload).not.toHaveBeenCalled()
    } finally {upload.mockRestore();pending.mockRestore();review.mockRestore();beforePublicationVersionRead.mockReset();wrapper.unmount()}
    await checkIndependentPublication(changed ? 'function reviewed() {}' : '', changed ? 2 : 1)
  })
  it('refuses to compare an identically named file from another node or an incomplete manifest', async () => {
    const {digestPageAiDecision, comparePageAiPublication} = await import('@/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison')
    const decision = await digestPageAiDecision({mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page', description:'',planningText:'',before:'',proposed:'A',decided:'A',
      requestId:'request', fileName:'rule.json',sourceText:'description',decision:'accept'})
    const manifest = {format:'spark-page-tool-publication',schemaVersion:1,pageId:'orders-page',scenarioIds:[],pagedata:[],sourceRevision:'r',
      call:{version:1,projectId:'homepage',nodeId:'other',mainScenarioId:null,navigationSha256:''},
      files:[{fileName:'rule.json',version:1,sha256:decision.decidedHash}]} as const
    expect(comparePageAiPublication(manifest, [decision], 1)[0]?.text).toContain('待核')
    expect(comparePageAiPublication({...manifest,call:{...manifest.call,nodeId:decision.nodeId},files:[]}, [decision], 1)[0]?.text).toContain('待核')
    const call = {...manifest.call,nodeId:decision.nodeId,mainScenarioId:'scene',navigationSha256:decision.navigationSha256}
    expect(comparePageAiPublication({...manifest,call}, [decision], 1)[0]?.changed).toBe(false)
    for(const changed of [{mainScenarioId:'other'},{navigationSha256:await sha256('cfg:orders-page')}]){
      expect(comparePageAiPublication({...manifest,call:{...call,...changed}},[decision],1)[0]?.text).toContain('场景调用')
    }
  })
  it('keeps all three AI sources and the confirmed pointer visible together', async () => {
    configurePublicationSources('Dataset Plan')
    const {page,state,wrapper} = await openPublication('[]')
    const {digestPageAiDecision} = await import('@/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison')
    const common = {mainScenarioId:'scene',navigationSha256:await sha256('cfg:orders-page?additionalScenarioIds=extra'),projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page',description:'工单', planningText:'登记', before:'', proposed:'候选', decided:''}
    const files = await Promise.all([
      digestPageAiDecision({...common,requestId:'first',fileName:'rule.json',sourceText:'来源甲',decision:'modified',decided:'[]'}),
      digestPageAiDecision({...common,requestId:'second',fileName:'script.js',sourceText:'来源乙',decision:'reject'}),
      digestPageAiDecision({...common,requestId:'third',fileName:'style.css',sourceText:'来源丙',decision:'accept',decided:'候选'}),
    ])
    vi.spyOn(state,'capturePageAiDecisions').mockReturnValue({assertCurrent:vi.fn(),read:async () => files})
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      const visible = state.statusMessages.value.slice(0,3)
      expect(visible.some(item => item.text.includes('发布指针已一次切换并读回'))).toBe(true)
      const report = visible.find(item => item.text.includes('发布对照 first'))
      expect(report?.type).toBe('warning')
      expect(report?.text).toMatch(/first · rule.json .*人工修改 · 发布正文与决定稿一致.*来源甲/)
      expect(report?.text).toMatch(/second · script.js .*拒绝候选 · 发布正文与决定稿一致.*来源乙/)
      expect(report?.text).toMatch(/third · style.css .*发布正文与决定稿不同.*来源丙/)
    } finally { wrapper.unmount() }
    await checkIndependentPublication('',1)
  })
  it.each(['accept','modified','reject','keepAccepted','keepModified','manualReplacement','rejectDraft','keepRejectedDraft','replaceRejectedDraft','independentSame','keepIndependentSame','retypedBefore','retypedReview'] as const)('publishes the reviewed script from guarded candidate through independent reopen %s', async mode => {
    const rebuilt = mode === 'independentSame' || mode === 'keepIndependentSame'
    const rejectedDraft = rebuilt || mode === 'rejectDraft' || mode === 'keepRejectedDraft' || mode === 'replaceRejectedDraft'
    const retyped = mode === 'retypedBefore' || mode === 'retypedReview'
    const replacement = retyped || mode === 'manualReplacement' || mode === 'replaceRejectedDraft'
    const decision = rejectedDraft ? 'reject' : mode === 'keepModified' ? 'modified' : retyped || mode === 'keepAccepted' || mode === 'manualReplacement' ? 'accept' : mode
    configurePublicationSources('Dataset Plan')
    const app = await import('@spark-appworks/spark-app')
    const bindings = await import('@/services/ai/agent-workflow-bindings')
    const {readPageDesignRunContext} = await import('@/services/page-design/page-design-gates')
    const {guardPageDesignEditor} = await import('@/services/page-design/page-design-operation-guard')
    const adapter = app.createAiRunAdapter()
    const factory = vi.spyOn(app,'createAiRunAdapter').mockReturnValueOnce(adapter)
    const source = {directoryKey:'pages',workflowId:'page',designId:'orders',designSchema:1,sha256:await sha256('orders definition')}
    const activation = vi.spyOn(bindings,'activatePageDesignAgentWorkflow').mockImplementation(async ({host}) => ({host,source}))
    const {state,page,wrapper} = await openReviewed(orderRule,orderScript('original'))
    const script = orderScript('candidate')
    const retrying = mode !== decision && mode !== 'rejectDraft' && mode !== 'independentSame'
    const draft = rebuilt ? script : decision === 'modified' || rejectedDraft ? orderScript('manual') : orderScript('original')
    const expected = replacement && !retyped ? orderScript('independent') : decision === 'accept' ? script : draft
    const key = 'designfile:homepage/orders-page/script.js'
    const read = httpGet.getMockImplementation()!
    let stored = orderScript('original')
    httpGet.mockImplementation(async (url:string) => url === key ? {content:stored} : read(url))
    httpPut.mockImplementation(async (url:string, body:{content:string}) => {
      expect(url).toBe(key)
      stored = body.content
    })
    vi.spyOn(adapter,'run').mockImplementationOnce(async () => {
      const context = readPageDesignRunContext('orders-review')!
      guardPageDesignEditor(state.editor,context.allowedOperations,context).project.writePageFile({fileName:'script.js',text:script})
      if (rebuilt) {
        const tool = state.project.openPageDesign('orders-page')
        tool.setFileText('script.js','')
        tool.setFileText('script.js',script)
      }
      return 'completed'
    })
    const status = () => state.statusMessages.value.map(item => item.text).join(' ')
    try {
      await state.runPageDesignAi({requestId:'orders-review',description:'登记工单'})
      const [review] = state.pageAiReview.value
      expect(review,status()).toMatchObject({name:'script.js',before:orderScript('original'),proposed:script})
      if (draft && !rebuilt) state.project.openPageDesign('orders-page').setFileText('script.js',draft)
      if (rebuilt) expect(review!.readDraft()).toBe(script)
      review!.decide(decision,draft)
      if (rebuilt) {
        expect(state.project.openPageDesign('orders-page').getFileText('script.js')).toBe(script)
        expect(status()).toContain('拒绝候选，保留人工稿')
      }
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(httpPut).not.toHaveBeenCalled()
      if (retrying) {
        const replaceDraft = () => {
          const tool = state.project.openPageDesign('orders-page')
          tool.setFileText('script.js', orderScript('original'))
          tool.setFileText('script.js', expected)
        }
        if (replacement && mode !== 'retypedReview') replaceDraft()
        const revised = {...source,sha256:await sha256('revised definition')}
        activation.mockImplementation(async ({host}) => ({host,source:revised}))
        for (const requestId of ['retry-one','retry-two']) {
          vi.mocked(adapter.run).mockImplementationOnce(async () => {
            const context = readPageDesignRunContext(requestId)!
            guardPageDesignEditor(state.editor,context.allowedOperations,context).project.writePageFile({fileName:'script.js',text:`// ${requestId}`})
            return 'completed'
          })
          await state.runPageDesignAi({requestId,description:'重新生成工单登记'})
          const [retry] = state.pageAiReview.value
          expect(retry?.requestId,status()).toBe(requestId)
          if (mode === 'retypedReview' && requestId === 'retry-one') replaceDraft()
          retry!.decide('reject')
          expect(state.pageAiReview.value).toHaveLength(0)
        }
      }
      if (mode !== 'reject') await state.savePageToolFile({pageId:'orders-page',fileName:'script.js'})
      expect(stored).toBe(expected)
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      if (retrying) {
        expect(status()).toContain('发布对照 retry-two · script.js')
        expect(status()).toContain('拒绝候选 · 发布正文与决定稿一致')
        expect(status().includes('保留稿来源 orders-review')).toBe(!replacement)
      }
      if (!retrying) expect(status()).toContain('发布对照 orders-review · script.js')
      const comparison = state.statusMessages.value.find(item => item.text.includes(!retrying ? '发布对照 orders-review' : '发布对照 retry-two'))?.text
      if (!replacement) expect(comparison).toContain({accept:'采纳候选',modified:'人工修改',reject:'拒绝候选'}[decision])
      expect(review!.planningText).toContain('应用 homepage · 页面工具 orders-page')
      expect(review!.planningText).toContain('主场景 scene · 附加场景 extra')
      const pointer = parsePageToolPublicationVersions(savedVersions.get('orders-page-node') ?? '')
      const manifest = await parsePageToolPublicationManifest(designVersions.get(`homepage/homepage/orders-page/versions/publication-manifest.json/${pointer.manifest}`) ?? '')
      expect(review!.planningText).toContain(`节点调用 SHA-256 ${manifest.call?.navigationSha256}`)
      expect(status()).toContain(`版本 ${savedVersions.get('orders-page-node')} · 主场景 scene · 调用场景 scene、extra · 节点调用 SHA-256 ${manifest.call?.navigationSha256} · 企业启用及运行消费待核验`)
      const originalRequest = await sha256(JSON.stringify([review!.description,review!.planningText,review!.sourceText]))
      expect(comparison?.includes(originalRequest)).toBe(!replacement)
      expect(comparison?.includes(source.sha256)).toBe(!replacement)
      if (retrying) expect(comparison).toContain(await sha256('revised definition'))
      expect(comparison).toContain(`发布稿 ${await sha256(expected)}`)
      if (rejectedDraft && !replacement) {
        expect(comparison).toContain('拒绝候选，保留人工稿')
        if (rebuilt) expect(comparison).toContain('人工稿与已拒绝候选正文相同')
        expect(comparison).not.toContain('采纳候选')
      }
      expect(httpPut).toHaveBeenCalledTimes(mode === 'reject' ? 0 : 1)
    } finally { wrapper.unmount();factory.mockRestore();activation.mockRestore() }
    await checkIndependentPublication(expected,1,expectedOrderAction(mode))
  })

  it.each(['fileKey','pageId','fileName','versionId'])('checks working file identity proof for %s before snapshots and pointer writes', async field => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const view = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
      const access = view.fieldAccess.bind(view)
      let masked = true
      vi.spyOn(view,'fieldAccess').mockImplementation((row,key) => masked && key === field
        ? {...access(row,key),read:'masked'} : access(row,key))
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(designVersions.size).toBe(0)
      expect(save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.at(-1)?.text).toContain('不可读')
      masked = false
      beforePublicationVersionRead.mockImplementation(async name => {
        if (name === 'publication-manifest.json') masked = true
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(masked).toBe(true)
      expect(designVersions.size).toBeGreaterThan(0)
      expect(state.statusMessages.value.at(-1)?.text).toContain('不可读')
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  it.each(['fileKey','versionId'])('rejects a changed working file identity after snapshot readback (%s)', async field => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const view = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
      const row = view.currentRow!
      beforePublicationVersionRead.mockImplementation(async name => {
        if (name === 'publication-manifest.json') row[field] = 'another-version'
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(row[field]).toBe('another-version')
      expect(state.statusMessages.value.at(-1)?.text).toContain(field === 'fileKey' ? '工作文件身份或正文不可读' : '工作文件或版本已改变')
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })
  registerSameVersionSources(openPublication)
  it.each(['stable','replaced','unavailable','review'])('rereads the selected node before reporting an unchanged pointer %s', async mode => {
    configurePublicationSources('Dataset Plan')
    const original = 'r=1;s=1;t=1;m=1'
    const other = 'r=2;s=2;t=2;m=2'
    const nodeId = 'orders-page-node'
    savedVersions.set(nodeId,original)
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const owner = state.blueprintWorkspaceDataView.value!
      expect(owner.value('VersionId')).toBe(original)
      const reread = owner.rereadSelectedNode.bind(owner)
      const refresh = vi.spyOn(owner,'rereadSelectedNode')
      if (mode === 'review') refresh.mockImplementationOnce(async () => {
        await reread()
        vi.spyOn(state,'hasUnresolvedPageAiFiles').mockReturnValue(true)
      })
      if (mode === 'unavailable') refresh.mockRejectedValueOnce(new Error('pointer unavailable'))
      beforePublicationVersionRead.mockImplementation(async name => {
        if (name === 'publication-manifest.json' && mode === 'replaced') savedVersions.set(nodeId,other)
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      const messages = state.statusMessages.value.map(item => item.text).join(' ')
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.get(nodeId)).toBe(mode === 'replaced' ? other : original)
      expect(messages.includes('发布版本未变')).toBe(mode === 'stable')
      expect(refresh).toHaveBeenCalledTimes(1)
      if (mode === 'replaced') expect(messages).toContain('发布身份已改变(VersionId)')
      if (mode === 'review') expect(messages).toContain('请先完成页面 AI 编辑和文件审查')
      if (mode === 'unavailable') {
        expect(messages).toContain('pointer unavailable')
        const snapshots = [...designVersions]
        page.actions.value.saveDelivery()
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
        expect(refresh).toHaveBeenCalledTimes(2)
        expect(save).not.toHaveBeenCalled()
        expect([...designVersions]).toEqual(snapshots)
        expect(state.statusMessages.value.some(item => item.text.includes('发布版本未变'))).toBe(true)
      }
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })
  checkPublicationKinds(() => openReviewed('[]',''))
  it.each(['fileKey','pageId','fileName','versionId','text','after-save'])('guards the working manifest before replacement and snapshot %s', async field => {
    configurePublicationSources('Dataset Plan')
    const key = 'homepage/orders-page/publication-manifest.json'
    designWorking.set(key,'previous')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const view = state.getPagePublicationManifestDataView('orders-page')
      const access = view.fieldAccess.bind(view)
      vi.spyOn(view,'fieldAccess').mockImplementation((row,name) => {
        const hidden = field === 'after-save' ? name === 'versionId' && designWorking.get(key) !== 'previous' : name === field
        return hidden ? {...access(row,name),read:'masked'} : access(row,name)
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(designWorking.get(key) === 'previous',state.statusMessages.value.at(-1)?.text).toBe(field !== 'after-save')
      expect([...designVersions.keys()].some(path => path.includes('/versions/publication-manifest.json/'))).toBe(false)
      expect(save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.at(-1)?.text).toContain('publication-manifest.json 工作文件身份或正文不可读')
    } finally {wrapper.unmount()}
  })

  it.each(['version','concurrent','stable'])('guards the working manifest against a changed source %s', async mode => {
    configurePublicationSources('Dataset Plan')
    const key = 'homepage/orders-page/publication-manifest.json'
    designWorking.set(key,'previous')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const view = state.getPagePublicationManifestDataView('orders-page')
      const refresh = view.refresh.bind(view)
      vi.spyOn(view,'refresh').mockImplementation(async (...args) => {
        if (mode === 'concurrent' && designWorking.get(key) !== 'previous') designWorking.set(key,'newer')
        const result = await refresh(...args)
        if (mode === 'version' && view.currentRow) view.currentRow['versionId'] = 'unexpected'
        return result
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect([...designVersions.keys()].some(path => path.includes('/versions/publication-manifest.json/'))).toBe(mode === 'stable')
      expect(save).toHaveBeenCalledTimes(mode === 'stable' ? 1 : 0)
      if (mode === 'version') expect(designWorking.get(key)).toBe('previous')
      if (mode === 'concurrent') {
        expect(designWorking.get(key)).toBe('newer')
        expect(state.statusMessages.value.at(-1)?.text).toContain('发布清单工作正文已改变')
      }
    } finally {wrapper.unmount()}
  })
}

/** 设计器释放后只从节点指针和原版本文件重新进入，不使用工作台的清单对象。 */
async function checkIndependentPublication(script: string, version: number, action?: string) {
  const {resolveLowcodePageNavigationReceipt} = await import('@/platform-adapters/application-access/lowcode-navigation')
  const command = {projectId:'homepage',nodeId:'orders-page-node',pageId:'orders-page',mainScenarioId:'scene',scenarioIds:['scene','extra']}
  const root = 'homepage/homepage/orders-page/versions/'
  const open = (input: Parameters<typeof resolveLowcodePageNavigationReceipt>[0] = command) => resolveLowcodePageNavigationReceipt(input, async commands => commands.map(file => {
    const versions = parsePageToolPublicationVersions(file.versionId ?? '')
    const number = {'rule.json':versions.rule,'script.js':versions.script,'style.css':versions.style}[file.fileName]
    const text = designVersions.get(`${root}${file.fileName}/${number}`)
    if (text === undefined) throw Error('未找到发布快照')
    return text
  }))
  const receipt = await open()
  expect(receipt.state,receipt.reason).toBe('READY')
  expect(receipt.publication?.publicationRef).toBe(savedVersions.get(command.nodeId))
  expect(receipt.files?.find(file => file.fileName === 'script.js')).toMatchObject({version,text:script})
  expect(receipt.files).toHaveLength(3)
  await checkRuntimeConsumption(open,script,action)
  const key = `${root}script.js/${version}`
  designVersions.set(key,'function replacement() {}')
  try {
    const conflict = await open()
    expect(conflict).toMatchObject({state:'IDENTITY_CONFLICT',reason:'script.js 发布 proof 冲突'})
    expect(conflict.files).toBeUndefined()
    await checkRuntimeConsumption(open,undefined)
  } finally {designVersions.set(key,script)}
  const pointer = savedVersions.get(command.nodeId)!
  savedVersions.set(command.nodeId,'r=9;s=9;t=9;m=9')
  try {
    await expect(receipt.recheck?.()).resolves.toMatchObject({state:'IDENTITY_CONFLICT'})
  } finally {savedVersions.set(command.nodeId,pointer)}
}

/** 从保存后的节点重新装配路由，运行实例只消费发布快照。 */
async function checkRuntimeConsumption(
  open: typeof import('@/platform-adapters/application-access/lowcode-navigation').resolveLowcodePageNavigationReceipt,
  script: string | undefined, action?: string,
) {
  const {createDynamicRouter} = await import('@spark-appworks/spark-app')
  const {createMemoryHistory,createRouter} = await import('vue-router')
  const {defineComponent} = await import('vue')
  const {DataSet,compileRuntimeDataSetPlan,parseRuntimeDataSetPlanFile} = await import('@spark-appworks/spark-data')
  const {assembleLowcodeRuntimeNavigation} = await import('@/platform-adapters/application-access/lowcode-navigation')
  const {readLowcodeSavedBlueprintNode} = await import('@/platform-adapters/data-space/runtime')
  const {readNavigationAuthorizationDataView} = await import('@/platform-adapters/resources/shared/navigation-authorization-resource')
  const projectId = 'homepage', nodeId = 'orders-page-node', navigationRootId = 'homepage_root'
  const assertCurrent = () => {}
  const record = await readLowcodeSavedBlueprintNode({projectId,nodeId,assertCurrent,includePublication:true})
  if (!record) throw Error('未回读原发布节点')
  const authorization = await readNavigationAuthorizationDataView({applicationId:projectId,navigationRootId,assertCurrent})
  const navigation = assembleLowcodeRuntimeNavigation({projectId,applicationName:projectId,navigationRootId,records:[record],authorization})
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const dynamic = createDynamicRouter({router,pageComponent:defineComponent({render:()=>null}),applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async()=>navigation,resolvePageNavigationReceipt:open,
    readNavigationScope:()=>({projectId,scopeKey:'orders-review'}),
    async loadScenario({scenarioId,dataset}) {
      expect(dataset?.scenarioId).toBe(scenarioId)
      if (!dataset?.text) throw Error('未取得发布场景快照')
      expect(await sha256(dataset.text)).toBe(dataset.sha256)
      return DataSet.fromJson(compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(dataset.text,scenarioId)).metadata)
    }})
  try {
    await dynamic.registerRoutes()
    const item = navigation.items.find(entry => entry.id === nodeId)
    if (!item) throw Error('缺少原发布路由')
    if (script!==undefined) {
      const app=await import('@spark-appworks/spark-app')
      const selected=vi.spyOn(app,'getDynamicRouter').mockReturnValue(dynamic)
      try {
        const {verifyPageDelivery}=await import('@/platform-adapters/project/publication-delivery')
        const source=(await open({projectId,nodeId,pageId:'orders-page',mainScenarioId:'scene',scenarioIds:['scene','extra']})).publication
        if (!source || !record.navigation?.target) throw Error('缺少正式发布调用')
        const original={projectId,nodeId,pageId:'orders-page',target:record.navigation.target,scenarioId:'scene',
          publicationRef:source.publicationRef,sourceRevision:source.manifest.sourceRevision,assertCurrent}
        const before=router.currentRoute.value
        expect(await verifyPageDelivery(original)).toMatchObject({nodeId,publicationRef:source.publicationRef,sourceRevision:source.manifest.sourceRevision})
        await expect(verifyPageDelivery({...original,sourceRevision:'other'})).rejects.toThrow('修订不符')
        expect(router.currentRoute.value).toBe(before)
      } finally {selected.mockRestore()}
    }
    await router.push(`/apps/${projectId}${item.path}`)
    const runtime = dynamic.getPageRuntime(router.currentRoute.value)
    if (!runtime) throw Error('未创建发布实例')
    if (script === undefined) {
      await expect(runtime.load()).rejects.toThrow('PAGE_NAVIGATION_RECEIPT_IDENTITY_CONFLICT')
      expect(runtime.isLoaded).toBe(false)
      expect(runtime.getDataSet('scene')).toBeUndefined()
      expect(runtime.getDataSet('extra')).toBeUndefined()
      return
    }
    await runtime.load()
    expect(runtime.tool.getFileText('script.js')).toBe(script)
    expect(runtime.getDataSet('scene')?.scenarioId).toBe('scene')
    expect(runtime.getDataSet('extra')?.scenarioId).toBe('extra')
    if (action) await clickPublishedOrder(runtime,router,action)
    dynamic.disposePageRuntimes()
    expect(runtime.destroyed).toBe(true)
  } finally {dynamic.disposePageRuntimes()}
}

/** 指针未变时，工作稿和正式模型仍可能在读取节点期间被更换。 */
function registerSameVersionSources(openPublication: OpenPublication) {
  it.each([
    ['binding', 'PAGE_PUBLICATION_MODEL_BINDING_CHANGED'],
    ['plan', 'Dataset Plan 来源已变化'],
    ['script', 'script.js 的工作来源已变化'],
  ])('rechecks unchanged publication sources after node readback %s', async (mode, reason) => {
    const {sources} = configurePublicationSources('Dataset Plan')
    const original = 'r=1;s=1;t=1;m=1'
    savedVersions.set('orders-page-node', original)
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const owner = state.blueprintWorkspaceDataView.value!
      const reread = owner.rereadSelectedNode.bind(owner)
      const read = httpGet.getMockImplementation()!
      const refresh = vi.spyOn(owner,'rereadSelectedNode').mockImplementationOnce(async () => {
        await reread()
        if (mode === 'binding') planModelBindings.set('extra','b'.repeat(64))
        if (mode === 'plan') sources.set('extra', `${sources.get('extra')} `)
        if (mode === 'script') httpGet.mockImplementation(async (url:string) =>
          url.endsWith('/script.js') ? {content:'function edited() {}'} : read(url))
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(refresh).toHaveBeenCalledOnce()
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.get('orders-page-node')).toBe(original)
      const messages = state.statusMessages.value.map(item => item.text).join(' ')
      expect(messages).toContain(reason)
      expect(messages).not.toContain('发布版本未变')
      expect(messages).not.toContain('发布对照')
    } finally {wrapper.unmount()}
  })
}

const orderRule = JSON.stringify([{type:'r-button',id:'lookup',props:{label:'查询工单',onClick:'lookup'}}])

function orderScript(action:string) {
  return `async function lookup() {
    const main = $page.resolveView('scene@Orders@default')
    const extra = $page.resolveView('extra@Orders@default')
    if (!main || !extra || main === extra) throw Error('工单视图未独立装配')
    await $page.invokeHostCommand('ticket.lookup', {
      mode:'${action}', main:main.dataTable.dataSet.scenarioId, extra:extra.dataTable.dataSet.scenarioId
    })
  }`
}

/** 从操作场景独立推导预期调用，人工重写同文稿保留相同行为，来源由审查对照另核。 */
function expectedOrderAction(mode:string) {
  if (mode === 'reject') return 'original'
  if (['manualReplacement','replaceRejectedDraft'].includes(mode)) return 'independent'
  if (['modified','keepModified','rejectDraft','keepRejectedDraft'].includes(mode)) return 'manual'
  return 'candidate'
}

async function clickPublishedOrder(runtime: import('@spark-appworks/spark-project-model').PageRuntime,
  router: import('vue-router').Router, action:string) {
  const {mount,flushPromises} = await import('@vue/test-utils')
  const {Spark,SparkPageRenderer,RendererButton} = await import('@spark-appworks/spark-component')
  const {default:ElementPlus} = await import('element-plus')
  const registry = Spark.createRegistry()
  registry.register('r-button',RendererButton)
  const invoke = vi.fn(async () => ({}))
  const errors:unknown[] = []
  const route = router.currentRoute.value
  const wrapper = mount(SparkPageRenderer,{props:{
    pageRuntime:runtime, autoLoad:false, routeSnapshot:{...route,name:route.name ?? null},
    host:{runtime,assertCurrent(){if (runtime.destroyed) throw Error('工单实例已释放')},invoke},
    onRuntimeError:error=>{errors.push(error)},
  },global:{plugins:[router,ElementPlus,Spark.createPlugin({registry})],
    stubs:{SparkComponentRenderer:false,'spark-component-renderer':false}}})
  try {
    await flushPromises()
    expect(errors).toEqual([])
    const button = wrapper.get('button')
    expect(button.text()).toBe('查询工单')
    expect(invoke).not.toHaveBeenCalled()
    await button.trigger('click')
    await flushPromises()
    expect(errors).toEqual([])
    expect(invoke).toHaveBeenCalledExactlyOnceWith('ticket.lookup',{mode:action,main:'scene',extra:'extra'},expect.anything())
  } finally {wrapper.unmount()}
}

function checkPublicationKinds(open:() => ReturnType<OpenPublication>) {
  it.each(['Model','service','embedded','unknown','unreadable','after-snapshot'])(
    'stops page delivery when the original node no longer supplies a page (%s)', async mode => {
      configurePublicationSources('Dataset Plan')
      const {page,state,save,wrapper} = await open()
      const owner = state.blueprintWorkspaceDataView.value!
      const read = owner.value.bind(owner)
      const canRead = owner.canRead.bind(owner)
      const late = mode === 'after-snapshot'
      let changed = false
      try {
        const actions = page.actions.value
        expect(page.canSaveDelivery.value).toBe(true)
        expect(page.canRunPageDesignAi.value).toBe(true)
        vi.spyOn(owner,'canRead').mockImplementation(field => !(field === 'conType' && mode === 'unreadable') && canRead(field))
        vi.spyOn(owner,'value').mockImplementation(field => field === 'conType' && changed ? (late ? 'service' : mode) : read(field))
        if (late) beforePublicationVersionRead.mockImplementation(async name => {
          if (name === 'publication-manifest.json') changed = true
        })
        else {
          changed = true
          state.notifyExternalDataViewChanged()
          actions.preview()
          expect.soft(page.previewRequest.value).toBeUndefined()
          expect.soft(page.canPreviewCurrentPage.value).toBe(false)
          expect.soft(page.canSaveDelivery.value).toBe(false)
          expect.soft(page.canRunPageDesignAi.value).toBe(false)
        }
        actions.saveDelivery()
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
        expect(changed).toBe(true)
        expect(save).not.toHaveBeenCalled()
        expect(savedVersions.has('orders-page-node')).toBe(false)
        expect(designVersions.size > 0).toBe(late)
        expect(state.statusMessages.value.map(item => item.text).join(' ')).toContain('节点种类')
      } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
    },
  )
}
