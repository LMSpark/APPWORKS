import {DataSet} from '@spark-appworks/spark-data'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {describe, expect, it, vi} from 'vitest'

type AiTurnResource = import('../../../../agent/conversation/turn/ai-turn-resource').AiTurnResource

type Row = Record<string, unknown>

class AiTurnHttp extends HttpClientBase {
  readonly requests: RequestConfig[] = []
  readonly responses: unknown[] = []
  constructor() { super({retry: 2, retryDelay: 0}) }
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config)
    const response = this.responses.shift()
    if (response === undefined) throw new Error(`Unexpected request ${config.method} ${config.url}`)
    const result = typeof response === 'function' ? await (response as () => Promise<unknown>)() : response
    const envelope = typeof result === 'object' && result !== null && 'Code' in result
      ? result : {Code: 200, Result: result}
    const data = config.responseType==='text' ? typeof result==='string'?result:JSON.stringify(envelope) : envelope
    return {data, status: 200, statusText: 'OK', headers: {}}
  }
}

function enqueueRequestError(http: AiTurnHttp, status: number, body: unknown): void {
  http.responses.push(async () => {
    const config = http.requests.at(-1)!
    throw Object.assign(new Error(`HTTP ${status}`), {name: 'RequestError', config, status, response: body})
  })
}

async function fixture() {
  const {AiTurnResource} = await import('../../../../agent/conversation/turn/ai-turn-resource')
  const dataSet = DataSet.fromJson({scenarioId: 'AI-TURN', tables: {}})
  const http = new AiTurnHttp()
  let valid = true
  const guard = vi.fn(() => { if (!valid) throw new Error('AI turn scope expired') })
  const resource = new AiTurnResource({dataSet, http, guard})
  const invalidate = () => { valid = false }
  const selector = (view: {tableName: string; viewId: string}) => ({views: [{tableName: view.tableName, viewId: view.viewId}]})
  return {dataSet, http, guard, resource, invalidate, selector}
}

async function stageRequest(resource: AiTurnResource, values: Row = {agentId: 'agent-metadata-admin', message: '生成字典候选'}) {
  await resource.requests.refresh()
  return resource.requests.addRow(values)
}

describe('原会话工具消息只读回查', () => {
  const first = {toolCallId:'C1',toolName:'apply',arguments:'秘密甲',result:'工单内容'}
  const second = {toolCallId:'C2',toolName:'read',arguments:'秘密乙',result:'{}'}
  const header = {id:'S1',user_id:'U',agent_id:'A',message_count:3,status:1,version:2}
  const request = {sessionId:'S1',conversationUserId:'U',agentId:'A',scenarioId:'original',prompt:'需求',toolResults:[first,second]}
  const calls = [first,second].map(item=>({id:item.toolCallId,type:'function',function:{name:item.toolName,arguments:item.arguments}}))
  const messages = [
    {role:'user',content:'需求'},
    {role:'assistant',toolCalls:JSON.stringify(calls)},
    {role:'tool',toolCallId:'C1',content:first.result},
  ].map((message,i)=>({...message,id:i+1,conversationId:'S1',seq:i+1,turnId:null}))

  it.each(['original','system','changed','missing','different-user-message','wrong-digest','duplicate','extra','blank'])(
    '刷新后以原输入及工具摘要重新取证 %s',async mode=>{
      const {prepareAiToolReceipt,restoreAiToolReceipt}=await import('../../../../agent')
      const review=await prepareAiToolReceipt(request)
      const pointer=review.serialize()
      expect(pointer).not.toMatch(/需求|工单内容|toolResults|content|http|guard/)
      const data=JSON.parse(pointer)
      if(mode==='wrong-digest')data.expected[0].digest='bad'
      if(mode==='duplicate')data.expected.push(data.expected[0])
      if(mode==='extra')data.expected[0].result='unexpected'
      if(mode==='blank')data.sessionId=''
      if(['wrong-digest','duplicate','extra','blank'].includes(mode)){
        expect(()=>restoreAiToolReceipt(JSON.stringify(data))).toThrow()
        return
      }
      const restored=restoreAiToolReceipt(pointer)
      expect(restored.matchesOwner('U')).toBe(true)
      expect(restored.matchesOwner('OTHER')).toBe(false)
      expect(restored.includesCall('original','C1')).toBe(true)
      expect(restored.includesCall('original','X')).toBe(false)
      expect(restored.includesCall('different','C1')).toBe(false)
      const {conversationUserId,...rest}=data
      expect(()=>restoreAiToolReceipt(JSON.stringify({...rest,userId:conversationUserId}))).toThrow()
      const http=new AiTurnHttp()
      const reader={scenarioId:'original',conversationUserId:'U',http,guard:()=>undefined}
      await expect(restored.inspect({...reader,conversationUserId:'other'})).rejects.toThrow()
      expect(http.requests).toHaveLength(0)
      const history:Row[]=messages.map(row=>({...row}))
      if(mode==='changed')history[0]!['content']='其他需求'
      if(mode==='missing')history.shift()
      if(mode==='system')history.unshift({role:'system',content:'system'})
      if(mode==='different-user-message')history.splice(1,0,{role:'user',content:'其他需求'})
      history.push({role:'tool',toolCallId:'C2',content:'{}'},{role:'assistant',content:'答复'})
      const head={...header,message_count:history.length}
      http.responses.push(head,history.map((row,i)=>({...row,conversationId:'S1',id:i+1,seq:i+1})),head)
      if(mode==='original'||mode==='system'){
        expect(await restored.inspect(reader)).toEqual({items:[
          {toolCallId:'C1',toolName:'apply',status:'recorded'},{toolCallId:'C2',toolName:'read',status:'recorded'}],origin:'initial',next:'reply',replyObserved:true})
      }else await expect(restored.inspect(reader)).rejects.toThrow()
      expect(http.requests.every(row=>row.method==='GET')).toBe(true)
    })
  it.each(['reply','tools','none','interrupted','partial','conflict','missingOther','extraResult'])('重开后按本次工具整组核紧随的助手记录 %s',async mode=>{
    const {prepareAiToolReceipt} = await import('../../../../agent')
    const http = new AiTurnHttp()
    const review = await prepareAiToolReceipt(request)
    const reader = {scenarioId:request.scenarioId,conversationUserId:request.conversationUserId,http,guard:()=>undefined}
    await expect(review.inspect({...reader,conversationUserId:'other'})).rejects.toThrow()
    await expect(review.inspect({...reader,scenarioId:'other'})).rejects.toThrow()
    expect(http.requests).toHaveLength(0)
    const list: Row[] = messages.map(row=>({...row}))
    if (mode==='missingOther' || mode==='extraResult') list[1]!['toolCalls']=JSON.stringify([...calls,{...calls[0],id:'backend'}])
    if (mode==='extraResult') list.push({role:'tool',toolCallId:'backend',content:'服务端结果'})
    if (mode!=='partial') list.push({role:'tool',toolCallId:'C2',content:mode==='conflict'?'changed':'{}'})
    if (mode==='interrupted') list.push({role:'user',content:'下一条需求'})
    if (mode!=='none') list.push(mode==='tools'
      ? {role:'assistant',toolCalls:JSON.stringify([{...calls[0],id:'NEXT'}])}
      : {role:'assistant',content:'不应回显的后续答案'})
    const current={...header,message_count:list.length}
    http.responses.push(current,list.map((row,i)=>({...row,id:i+1,seq:i+1,conversationId:'S1'})),current)
    const result=await review.inspect(reader)
    expect(result.next).toBe(mode==='reply'||mode==='extraResult'?'reply':mode==='tools'?'tools':'unknown')
    expect(result.items.map(item=>item.status)).toEqual(['recorded',mode==='partial'?'unconfirmed':mode==='conflict'?'conflict':'recorded'])
    expect(JSON.stringify({review,result})).not.toMatch(/不应回显|工单内容|服务端结果/)
    expect(http.requests.map(r=>r.method)).toEqual(['GET','GET','GET'])
  })

  it.each(['arguments','chain','missing','interrupted','prepared'])('同名工具逐笔核参数和后续指令 %s',async mode=>{
    const {prepareAiToolReceipt,restoreAiToolReceipt}=await import('../../../../agent')
    const group=[first,{...second,toolName:first.toolName}]
    const review=await prepareAiToolReceipt({...request,toolResults:mode==='prepared'
      ?group.map(item=>({...item,result:null})):group})
    const raw=review.serialize()
    expect(raw).not.toMatch(/秘密甲|秘密乙|工单内容/)
    const list:Row[]=[
      {role:'user',content:'需求'},
      {role:'assistant',toolCalls:JSON.stringify(group.map((item,index)=>({
        id:item.toolCallId,type:'function',function:{name:item.toolName,arguments:mode==='arguments'&&index===1?first.arguments:item.arguments},
      })))},
      ...[...group].reverse().map(item=>({role:'tool',toolCallId:item.toolCallId,content:item.result})),
      {role:'assistant',toolCalls:JSON.stringify([{...calls[0],id:'NEXT'}])},
    ]
    if(mode!=='missing')list.push({role:'tool',toolCallId:'NEXT',content:'下一组结果'})
    if(mode==='interrupted')list.push({role:'user',content:'另一条需求'})
    list.push({role:'assistant',content:'后续回复'})
    const http=new AiTurnHttp(),current={...header,message_count:list.length}
    http.responses.push(current,list.map((row,i)=>({...row,id:i+1,seq:i+1,conversationId:'S1'})),current)
    const result=await restoreAiToolReceipt(raw).inspect({scenarioId:'original',conversationUserId:'U',http,guard:()=>undefined})
    expect(result.items.map(item=>item.status)).toEqual(mode==='prepared'?['unconfirmed','unconfirmed']:
      ['recorded',mode==='arguments'?'conflict':'recorded'])
    expect(result.replyObserved).toBe(mode==='chain')
    expect(JSON.stringify(result)).not.toMatch(/秘密甲|秘密乙|工单内容|下一组结果|后续回复/)
  })


  it.each(['origin','complete','parallel','missing','answer','empty','unrelated','absent'])('以首条需求追溯当前指令，前一组未闭合不能领走后到答复 %s',async mode=>{
    const {prepareAiToolReceipt,restoreAiToolReceipt}=await import('../../../../agent')
    const target=restoreAiToolReceipt((await prepareAiToolReceipt(request)).serialize())
    const http=new AiTurnHttp()
    const list:Row[]=[{role:'system',content:'系统'},{role:'user',content:'需求'}]
    const instruction=(id:string)=>({...calls[0],id})
    if(mode!=='origin'){
      list.push({role:'assistant',toolCalls:JSON.stringify([instruction('prior'),instruction('peer')])},
        {role:'tool',toolCallId:'peer',content:'并行结果'})
      if(mode!=='missing'&&mode!=='unrelated')list.push({role:'tool',toolCallId:'prior',content:'前一组'})
      if(mode==='unrelated'||mode==='parallel')list.push({role:'assistant',toolCalls:JSON.stringify([instruction('middle')])},
        {role:'tool',toolCallId:'middle',content:'中间结果'})
      if(mode==='answer'||mode==='empty')list.push({role:'assistant',content:mode==='answer'?'已经答复':''})
    }
    if(mode!=='absent')list.push(...messages.slice(1),{role:'tool',toolCallId:'C2',content:second.result})
    list.push({role:'assistant',content:'后到答复'})
    const current={...header,message_count:list.length}
    http.responses.push(current,list.map((row,i)=>({...row,id:i+1,seq:i+1,conversationId:'S1'})),current)
    const result=await target.inspect({scenarioId:'original',conversationUserId:'U',http,guard:()=>undefined})
    const linked=['origin','complete','parallel'].includes(mode)
    expect(result.replyObserved).toBe(linked)
    expect(result.next).toBe(linked?'reply':'unknown')
    expect(result.origin).toBe(mode==='origin'?'initial':linked?'continued':mode==='absent'?'missing':'interrupted')
    expect(result.items.map(item=>item.status)).toEqual(mode==='absent'?['unconfirmed','unconfirmed']:['recorded','recorded'])
    expect(http.requests.map(request=>request.method)).toEqual(['GET','GET','GET'])
  })

  it.each(['distinct','duplicate','overflow'])('按原始十进制区分 Long 编号 %s',async mode=>{
    const {prepareAiToolReceipt} = await import('../../../../agent')
    const http=new AiTurnHttp()
    const review=await prepareAiToolReceipt(request)
    const secondId=mode==='duplicate'?'9007199254740992':mode==='overflow'?'9223372036854775808':'9007199254740993'
    const text=JSON.stringify({Code:200,Result:messages}).replace('"id":1','"id":9007199254740992').replace('"id":2',`"id":${secondId}`)
    http.responses.push(header,text,header)
    const inspection=review.inspect({http,guard:()=>undefined,conversationUserId:request.conversationUserId,scenarioId:request.scenarioId})
    if(mode==='distinct')expect((await inspection).items[0]?.status).toBe('recorded')
    else await expect(inspection).rejects.toThrow()
    expect(http.requests[1]?.responseType).toBe('text')
  })

  it('新视图逐调用核对，下一次只读重查迟到消息，不投影正文',async()=>{
    const {prepareAiToolReceipt} = await import('../../../../agent')
    const http = new AiTurnHttp()
    let current = true
    const guard = () => { if (!current) throw Error('expired') }
    const review = await prepareAiToolReceipt(request)
    const reader = {conversationUserId:request.conversationUserId,scenarioId:request.scenarioId,http,guard}
    http.responses.push(header,messages,header)
    const {items:rows} = await review.inspect(reader)
    expect(rows).toEqual([{toolCallId:'C1',toolName:'apply',status:'recorded'},{toolCallId:'C2',toolName:'read',status:'unconfirmed'}])
    const next = {...header,message_count:4}
    http.responses.push(next,[...messages,{id:4,seq:4,conversationId:'S1',role:'tool',toolCallId:'C2',content:'{}'}],next)
    expect((await review.inspect(reader)).items.map(row=>row.status)).toEqual(['recorded','recorded'])
    expect(http.requests).toHaveLength(6)
    expect(http.requests.every(item=>item.method==='GET' && item.retry===0 && !item.cache)).toBe(true)
    expect(http.requests[1]).toMatchObject({url:'/api/ai/v1/conversations/S1/messages',params:{limit:500}})
    expect(JSON.stringify({review,rows,requests:http.requests})).not.toContain(first.result)
    current=false
    await expect(review.inspect(reader)).rejects.toThrow()
    expect(http.requests).toHaveLength(6)
  })

  it.each(['owner','agent','status','large','count','version','late','denied','session','duplicate','turn','sequence','truncated','before','role','malformed','repeatedResult','split','unsafe'])(
    '拒绝错误来源、非完整消息和迟到响应 %s',async mode=>{
      const {prepareAiToolReceipt} = await import('../../../../agent')
      const http=new AiTurnHttp()
      let active=true
      const review=await prepareAiToolReceipt(request)
      const reader={conversationUserId:request.conversationUserId,scenarioId:request.scenarioId,http,guard:()=>{if(!active)throw Error('stale')}}
      const source={...header}
      const list: Row[]=messages.map(x=>({...x}))
      if(mode==='owner')source.user_id='B'
      if(mode==='agent')source.agent_id='B'
      if(mode==='status')source.status=0
      if(mode==='large')source.message_count=501
      if(mode==='session')list[2]!['conversationId']='S2'
      if(mode==='duplicate')list[1]!['toolCalls']=JSON.stringify([...calls,calls[0]])
      if(mode==='turn')list[2]!['turnId']='V1'
      if(mode==='sequence')list[1]!['seq']=1
      if(mode==='truncated')list.pop()
      if(mode==='before')list[0]={...list[2],id:1,seq:1}
      if(mode==='role')list[2]!['role']='assistant'
      if(mode==='malformed')list[1]!['toolCalls']='['
      if(mode==='unsafe')list[0]!['id']=1e25
      if(mode==='repeatedResult'){
        source.message_count=4
        list.push({...list[2],seq:4,id:4})
      }
      if(mode==='split'){
        source.message_count=5
        list[1]!['toolCalls']=JSON.stringify(calls.slice(0,1))
        list.push({...list[1],seq:4,id:4,toolCalls:JSON.stringify(calls.slice(1))},
          {...list[2],seq:5,id:5,toolCallId:'C2',content:'{}'})
      }
      http.responses.push(source,mode==='denied'?{Code:403}:list,()=>{
        if(mode==='late')active=false
        return {...source,version:mode==='version'?3:2,message_count:mode==='count'?4:3}
      })
      await expect(review.inspect(reader)).rejects.toThrow()
      if(['owner','agent','status','large'].includes(mode))expect(http.requests).toHaveLength(1)
    })

  it.each(['name','content'])('同号不同%s不得确认，原会话其他项不被冒认',async mode=>{
    const {prepareAiToolReceipt} = await import('../../../../agent')
    const http=new AiTurnHttp()
    const expected=mode==='name'?{...first,toolName:'renamed'}:{...first,result:`${first.result} `}
    const review=await prepareAiToolReceipt({...request,toolResults:[expected,second]})
    const reader={conversationUserId:request.conversationUserId,scenarioId:request.scenarioId,http,guard:()=>undefined}
    http.responses.push(header,messages,header)
    expect((await review.inspect(reader)).items.map(row=>row.status)).toEqual(['conflict','unconfirmed'])
  })
})

describe('AiTurnResource native DataSet contract', () => {
  it('reads the requested option turn context without replacing the displayed turn', async () => {
    const f = await fixture()
    const turn = (id: string) => ({id, conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null, errorCode: null, errorMessage: null})
    try {
      f.resource.turns.queryContext = {turnId: 'A'}
      f.http.responses.push(turn('A'))
      await f.resource.turns.refresh()
      const row = f.resource.turns.rows[0]
      f.http.responses.push(turn('B'))
      expect(await f.resource.turns.queryOptionRows({fields: ['id'], context: {turnId: 'B'}})).toEqual([{id: 'B'}])
      expect(f.http.requests.at(-1)?.url).toBe('/api/ai/v1/turns/B')
      expect(f.resource.turns.rows[0]).toBe(row)
      expect(f.resource.turns.queryContext).toEqual({turnId: 'A'})
    } finally { f.dataSet.destroy() }
  })

  it('keeps the complete default agent catalog beyond one page', async () => {
    const f = await fixture()
    try {
      f.http.responses.push(Array.from({length: 31}, (_, index) => ({id: `A${index}`, agentName: `Agent ${index}`, description: null})))
      await f.resource.agents.refresh()
      expect(f.resource.agents.rows).toHaveLength(31)
      expect(f.resource.agents.rows.at(-1)?.['id']).toBe('A30')
    } finally { f.dataSet.destroy() }
  })

  it('rejects a requested turn when the base target changes during final validation', async () => {
    const f = await fixture()
    try {
      const view = f.resource.turns
      view.queryContext = {turnId: 'A'}
      f.http.responses.push({id: 'B', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null, errorCode: null, errorMessage: null})
      view.validateQueryResult = () => {view.queryContext = {turnId: 'C'}}
      await expect(view.loadFromServer({context: {turnId: 'B'}})).resolves.toEqual({success: false, message: 'Request superseded'})
      expect(view.loadingError).toBeNull()
      expect(view.queryContext).toEqual({turnId: 'C'})
      expect(view.rows).toEqual([])
      expect(f.http.requests.at(-1)?.url).toBe('/api/ai/v1/turns/B')
    } finally { f.dataSet.destroy() }
  })

  it('loads only the allowlisted Agent catalog fields and denies edits', async () => {
    const f = await fixture()
    f.http.responses.push([{id: 'agent-metadata-admin', agentName: '元数据管理', description: '字典候选', agentPrompt: 'secret', tools: ['secret']}])
    try {
      await f.resource.agents.refresh()
      expect(f.http.requests[0]).toMatchObject({method: 'GET', url: '/api/ai/v1/agents'})
      expect(f.resource.agents.rows).toMatchObject([{id: 'agent-metadata-admin', agentName: '元数据管理', description: '字典候选'}])
      expect(f.resource.agents.rows[0]).not.toHaveProperty('agentPrompt')
      expect(f.resource.agents.fieldAccess(f.resource.agents.rows[0]!, 'agentName').write).toBe('denied')
    } finally { f.dataSet.destroy() }
  })

  it.each([null, {}, [{id: '', agentName: 'bad', description: 'bad'}]])('rejects malformed Agent catalog %j', async result => {
    const f = await fixture()
    f.http.responses.push(result)
    try {
      await f.resource.agents.refresh()
      expect(f.resource.agents.loadingError).toBeInstanceOf(Error)
      expect(f.resource.agents.rows).toEqual([])
    } finally { f.dataSet.destroy() }
  })

  it('does not query turn status without queryContext.turnId and encodes a known id', async () => {
    const f = await fixture()
    try {
      await f.resource.turns.refresh()
      expect(f.http.requests).toHaveLength(0)
      f.resource.turns.queryContext = {turnId: 'turn/a b'}
      f.http.responses.push({id: 'turn/a b', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      await f.resource.turns.refresh()
      expect(f.http.requests[0]).toMatchObject({method: 'GET', url: '/api/ai/v1/turns/turn%2Fa%20b'})
      expect(f.resource.turns.rows[0]).toMatchObject({id: 'turn/a b', status: 'RUNNING', assistantDraft: null})
    } finally { f.dataSet.destroy() }
  })

  it('rejects status identity mismatch and unknown status rather than accepting a result', async () => {
    const f = await fixture()
    f.resource.turns.queryContext = {turnId: 'T1'}
    try {
      f.http.responses.push({id: 'T2', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      await f.resource.turns.refresh()
      expect(f.resource.turns.loadingError).toBeInstanceOf(Error)
      f.http.responses.push({id: 'T1', conversationId: 'C1', agentId: 'A1', status: 'NOT_A_STATUS', assistantDraft: null,
        errorCode: null, errorMessage: null})
      await f.resource.turns.refresh()
      expect(f.resource.turns.loadingError).toBeInstanceOf(Error)
    } finally { f.dataSet.destroy() }
  })

  it('stages a request without HTTP and submits only the selected command view once', async () => {
    const f = await fixture()
    try {
      const input = await stageRequest(f.resource)
      expect(f.http.requests).toHaveLength(0)
      expect(input).toMatchObject({idempotencyKey: expect.any(String), agentId: 'agent-metadata-admin'})
      f.http.responses.push({conversationId: 'C1', turnId: 'T1', status: 'QUEUED', acceptedAt: '2026-10-24T01:00:00Z'})
      const result = await f.dataSet.saveChanges(f.selector(f.resource.requests))
      expect(result.success).toBe(true)
      expect(f.http.requests).toHaveLength(1)
      expect(f.http.requests[0]).toMatchObject({method: 'POST', url: '/api/ai/v1/turns', data: expect.objectContaining({agentId: 'agent-metadata-admin', message: '生成字典候选'})})
      expect(f.resource.requests.rows[0]).toMatchObject({conversationId: 'C1', turnId: 'T1', status: 'QUEUED'})
      expect(f.resource.requests.fieldAccess(f.resource.requests.rows[0]!, 'message').write).toBe('denied')
      expect(f.resource.requests.rows[0]?.['status']).not.toBe('COMPLETED')
    } finally { f.dataSet.destroy() }
  })

  it('keeps unrelated DataView edits outside request command save', async () => {
    const f = await fixture()
    f.dataSet.addTable('OtherWork', [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'value', type: 'string'}])
    try {
      await stageRequest(f.resource)
      const otherView = f.dataSet.getView('OtherWork', 'default')!
      await otherView.addRow({id: 'O1', value: 'draft'})
      f.http.responses.push({conversationId: 'C1', turnId: 'T1', status: 'QUEUED', acceptedAt: null})
      await f.dataSet.saveChanges(f.selector(f.resource.requests))
      expect(f.http.requests).toHaveLength(1)
      expect(otherView.dirtyTracking.hasPendingChanges()).toBe(true)
    } finally { f.dataSet.destroy() }
  })

  it('allows an empty staged row for editing, then rejects it locally before HTTP', async () => {
    const f = await fixture()
    try {
      await f.resource.requests.refresh()
      await f.resource.requests.addRow({agentId: '', message: ''})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      expect(f.http.requests).toHaveLength(0)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(false)
      expect(f.resource.requests.dirtyTracking.hasPendingChanges()).toBe(true)
    } finally { f.dataSet.destroy() }
  })

  it('keeps a definite business rejection editable without marking it unknown', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      f.http.responses.push({Code: 1004, Message: 'Agent unavailable'})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      expect(f.resource.requests.hasUnconfirmedSave).toBe(false)
      expect(f.resource.requests.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(f.http.requests).toHaveLength(1)
    } finally { f.dataSet.destroy() }
  })

  it.each([1004, 500])('treats HTTP 503 with AjaxResult Code %i as unknown and never retries the POST', async code => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      enqueueRequestError(f.http, 503, {Code: code, Message: 'server failed after dispatch'})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      expect(f.http.requests).toHaveLength(1)
      expect(f.http.requests[0]).toMatchObject({retry: 0})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId|核验|待核验/)
      expect(f.http.requests).toHaveLength(1)
    } finally { f.dataSet.destroy() }
  })

  it('treats AjaxResult Code 500 as unknown while retaining Code 1004 as a definite business refusal', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      f.http.responses.push({Code: 500, Message: 'server failure'})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      expect(f.http.requests).toHaveLength(1)
    } finally { f.dataSet.destroy() }
  })

  it('preserves unknown create capture and never POSTs or GETs without a trusted turnId', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      f.http.responses.push(async () => { throw new Error('socket reset') })
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      const count = f.http.requests.length
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId|核验|待核验/)
      expect(f.http.requests).toHaveLength(count)
      await expect(f.resource.requests.refresh()).rejects.toThrow()
      f.resource.requests.discardPendingChanges()
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId|核验|待核验/)
      expect(f.http.requests).toHaveLength(count)
    } finally { f.dataSet.destroy() }
  })

  it('rejects a caller supplied turnId before HTTP and does not use it as verification identity', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource, {idempotencyKey: 'K1', agentId: 'A1', message: 'hello', turnId: 'forged'})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId/)
      expect(f.http.requests).toHaveLength(0)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(false)
    } finally { f.dataSet.destroy() }
  })

  it('keeps a legal create unknown when ACK is lost and does not use an input ID to verify', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      f.http.responses.push(async () => { throw new Error('timeout') })
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow()
      const count = f.http.requests.length
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId|核验|待核验/)
      expect(f.http.requests).toHaveLength(count)
      expect(f.http.requests.some(request => String(request.url).includes('/turns/'))).toBe(false)
    } finally { f.dataSet.destroy() }
  })

  it('marks a malformed success ACK unknown and preserves its original capture without replay', async () => {
    const f = await fixture()
    try {
      await stageRequest(f.resource)
      f.http.responses.push({conversationId: 'C1', turnId: '', status: 'QUEUED', acceptedAt: null})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/待核验/)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      const count = f.http.requests.length
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).rejects.toThrow(/turnId|核验|待核验/)
      expect(f.http.requests).toHaveLength(count)
    } finally { f.dataSet.destroy() }
  })

  it('uses a known turn id to verify unknown cancellation without replaying cancel', async () => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: 'T1'})
      f.http.responses.push(async () => { throw new Error('timeout') })
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow()
      expect(f.resource.cancellations.hasUnconfirmedSave).toBe(true)

      f.http.responses.push({id: 'T1', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      const requestCount = f.http.requests.length
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow()
      expect(f.http.requests).toHaveLength(requestCount + 1)
      expect(f.http.requests.at(-1)).toMatchObject({method: 'GET', url: '/api/ai/v1/turns/T1'})
      expect(f.http.requests.filter(request => String(request.url).endsWith('/cancel'))).toHaveLength(1)
      expect(f.resource.cancellations.hasUnconfirmedSave).toBe(true)
    } finally { f.dataSet.destroy() }
  })

  it.each([200, 500])('treats cancellation HTTP 503 Code %i as unknown and verifies by GET without replaying POST', async code => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: 'T1'})
      enqueueRequestError(f.http, 503, {Code: code, Result: true})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow()
      expect(f.resource.cancellations.hasUnconfirmedSave).toBe(true)
      f.http.responses.push({id: 'T1', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow()
      expect(f.http.requests.filter(request => String(request.url).endsWith('/cancel'))).toHaveLength(1)
      expect(f.http.requests[0]).toMatchObject({retry: 0})
      expect(f.http.requests.at(-1)).toMatchObject({method: 'GET', url: '/api/ai/v1/turns/T1'})
    } finally { f.dataSet.destroy() }
  })

  it('rejects an empty cancellation turnId before HTTP without creating an unknown result', async () => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: ''})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow(/turnId/)
      expect(f.http.requests).toHaveLength(0)
      expect(f.resource.cancellations.hasUnconfirmedSave).toBe(false)
      expect(f.resource.cancellations.dirtyTracking.hasPendingChanges()).toBe(true)
    } finally { f.dataSet.destroy() }
  })

  it('keeps an invalidated cancellation scope as a local preflight failure', async () => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: 'T1'})
      f.invalidate()
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow('scope expired')
      expect(f.http.requests).toHaveLength(0)
      expect(f.resource.cancellations.hasUnconfirmedSave).toBe(false)
    } finally { f.dataSet.destroy() }
  })

  it.each([true, false])('records direct cancel ACK %s without claiming an observed terminal status', async requested => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: 'T1'})
      f.http.responses.push(requested)
      await f.dataSet.saveChanges(f.selector(f.resource.cancellations))
      expect(f.resource.cancellations.rows[0]).toMatchObject({requested, observedStatus: null})
      expect(f.http.requests.filter(request => String(request.url).endsWith('/cancel'))).toHaveLength(1)
    } finally { f.dataSet.destroy() }
  })

  it.each([
    {status: 'CANCELLING', requested: true},
    {status: 'CANCELLED', requested: true},
    {status: 'COMPLETED', requested: null},
  ] as const)('records unknown cancel readback $status without inventing request acceptance', async ({status, requested}) => {
    const f = await fixture()
    try {
      await f.resource.cancellations.refresh()
      await f.resource.cancellations.addRow({turnId: 'T1'})
      f.http.responses.push(async () => { throw new Error('timeout') })
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).rejects.toThrow()
      f.http.responses.push({id: 'T1', conversationId: 'C1', agentId: 'A1', status, assistantDraft: null,
        errorCode: null, errorMessage: null})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.cancellations))).resolves.toMatchObject({success: true})
      expect(f.http.requests.filter(request => String(request.url).endsWith('/cancel'))).toHaveLength(1)
      expect(f.resource.cancellations.rows[0]).toMatchObject({requested, observedStatus: status})
    } finally { f.dataSet.destroy() }
  })

  it('checks scope before dispatch and after slow responses before accepting them', async () => {
    const f = await fixture()
    try {
      f.invalidate()
      await f.resource.agents.refresh()
      expect(f.resource.agents.loadingError?.message).toContain('scope expired')
      expect(f.http.requests).toHaveLength(0)
    } finally { f.dataSet.destroy() }

    const slow = await fixture()
    let release!: (value: unknown) => void
    slow.http.responses.push(() => new Promise(resolve => { release = resolve }))
    const refresh = slow.resource.agents.refresh()
    await vi.waitFor(() => expect(slow.http.requests).toHaveLength(1))
    slow.invalidate()
    release([{id: 'A1', agentName: 'A', description: 'D'}])
    await refresh
    expect(slow.resource.agents.loadingError).toBeInstanceOf(Error)
    expect(slow.resource.agents.rows).toEqual([])
    slow.dataSet.destroy()
  })

  it('does not accept a slow create ACK after its DataSet scope expires', async () => {
    const f = await fixture()
    let release!: (value: unknown) => void
    f.http.responses.push(() => new Promise(resolve => { release = resolve }))
    try {
      await stageRequest(f.resource)
      const save = f.dataSet.saveChanges(f.selector(f.resource.requests))
      await vi.waitFor(() => expect(f.http.requests).toHaveLength(1))
      f.invalidate()
      release({conversationId: 'C1', turnId: 'T1', status: 'QUEUED', acceptedAt: null})
      await expect(save).rejects.toThrow(/待核验|作用域失效/)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(true)
      expect(f.resource.requests.rows).toHaveLength(1)
      expect(f.resource.requests.rows[0]).not.toHaveProperty('turnId')
    } finally { f.dataSet.destroy() }
  })

  it('rejects refresh after DataSet destruction before dispatching HTTP', async () => {
    const f = await fixture()
    f.dataSet.destroy()
    await expect(f.resource.agents.refresh()).rejects.toThrow(/destroyed/)
    expect(f.http.requests).toHaveLength(0)
  })

  it('only accepts the latest turn query result after an in-flight target switch', async () => {
    const f = await fixture()
    let releaseFirst!: (value: unknown) => void
    f.http.responses.push(() => new Promise(resolve => { releaseFirst = resolve }))
    try {
      f.resource.turns.queryContext = {turnId: 'T1'}
      const first = f.resource.turns.refresh()
      await vi.waitFor(() => expect(f.http.requests).toHaveLength(1))
      f.resource.turns.queryContext = {turnId: 'T2'}
      f.http.responses.push({id: 'T2', conversationId: 'C2', agentId: 'A2', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      const second = f.resource.turns.refresh()
      await vi.waitFor(() => expect(f.http.requests).toHaveLength(2))
      releaseFirst({id: 'T1', conversationId: 'C1', agentId: 'A1', status: 'RUNNING', assistantDraft: null,
        errorCode: null, errorMessage: null})
      await Promise.allSettled([first, second])
      expect(f.resource.turns.rows).toMatchObject([{id: 'T2', conversationId: 'C2'}])
    } finally { f.dataSet.destroy() }
  })

  it('preserves the first request identity across concurrent save calls without duplicate POST', async () => {
    const f = await fixture()
    let release!: (value: unknown) => void
    f.http.responses.push(() => new Promise(resolve => { release = resolve }))
    try {
      await stageRequest(f.resource)
      const save1 = f.dataSet.saveChanges(f.selector(f.resource.requests))
      await vi.waitFor(() => expect(f.http.requests).toHaveLength(1))
      const save2 = f.dataSet.saveChanges(f.selector(f.resource.requests))
      const settled = Promise.allSettled([save1, save2])
      await Promise.resolve()
      release({conversationId: 'C1', turnId: 'T1', status: 'QUEUED', acceptedAt: null})
      const outcomes = await settled
      expect(outcomes.filter(outcome => outcome.status === 'rejected')).toHaveLength(1)
      expect(f.http.requests.filter(request => request.method === 'POST')).toHaveLength(1)
      expect(f.resource.requests.rows.filter(row => row['turnId'] === 'T1')).toHaveLength(1)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(false)
      await f.resource.requests.refresh()
      await stageRequest(f.resource, {agentId: 'agent-metadata-admin', message: '第二次请求'})
      f.http.responses.push({conversationId: 'C2', turnId: 'T2', status: 'QUEUED', acceptedAt: null})
      await expect(f.dataSet.saveChanges(f.selector(f.resource.requests))).resolves.toMatchObject({success: true})
      expect(f.http.requests.filter(request => request.method === 'POST')).toHaveLength(2)
      expect(f.resource.requests.hasUnconfirmedSave).toBe(false)
    } finally { f.dataSet.destroy() }
  })

  it('refuses conflicting pre-existing command tables without replacing their DataViews', async () => {
    const dataSet = DataSet.fromJson({scenarioId: 'AI-TURN', tables: {
      AiTurnCancel: {columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {}}},
    }})
    const existing = dataSet.getView('AiTurnCancel', 'default')
    try {
      const {AiTurnResource} = await import('../../../../agent/conversation/turn/ai-turn-resource')
      expect(() => new AiTurnResource({dataSet, http: new AiTurnHttp(), guard: () => undefined})).toThrow()
      expect(dataSet.getView('AiTurnCancel', 'default')).toBe(existing)
      expect(dataSet.getTable('AiTurnAgents')).toBeUndefined()
      expect(dataSet.getTable('AiTurnRequest')).toBeUndefined()
      expect(dataSet.getTable('AiTurnStatus')).toBeUndefined()
    } finally { dataSet.destroy() }
  })
})
