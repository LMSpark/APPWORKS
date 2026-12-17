import {describe,expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {bindWechatChannelsAccounts} from '@/platform-adapters/resources/integration/mp-open/channels-accounts-resource'

describe('dedicated channels account DataView',()=>{
  class ChannelTransport extends HttpClientBase {
    readonly requests: RequestConfig[] = []
    body: unknown = undefined
    pending: Promise<unknown> | undefined

    protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
      this.requests.push(config)
      const data = this.pending ? await this.pending : this.body
      return {data,status:200,statusText:'OK',headers:{}}
    }
  }
  function fixture() {
    const http=new ChannelTransport()
    const dataSet=DataSet.fromJson({scenarioId:'CHANNEL-FIXTURE',tables:{}})
    let valid=true
    const scope={token:'fixture',headers:{'X-AppId':'APP'}}
    bindWechatChannelsAccounts({dataSet,http,readScope:()=>scope,assertCurrent(){
      if (!valid) throw Error('原视频号实例已失效')
    }})
    return {http,dataSet,scope,view:dataSet.getView('WechatChannelsAccounts')!,invalidate(){valid=false}}
  }

  it.each(['应用','登录身份','实例','清空视图','释放空间'] as const)('视频号派发前变更%s时不发送旧请求',async change=>{
    const f=fixture()
    f.http.body={Code:200,Result:[{authorizerAppId:'old',accountType:'CHANNELS'}]}
    const remove=f.http.interceptors.request.use({beforeDispatch:()=>{
      if(change==='应用')f.scope.headers['X-AppId']='OTHER'
      if(change==='登录身份')f.scope.token='changed'
      if(change==='实例')f.invalidate()
      if(change==='清空视图')f.view.resetState()
      if(change==='释放空间')f.dataSet.destroy()
    }})
    try{
      const result=await f.view.requestRefresh()
      expect(f.http.requests).toHaveLength(0)
      expect(result.refreshStatus).not.toBe('read')
      if(!f.view.destroyed)expect(f.view.rows).toEqual([])
    }finally{remove();if(!f.dataSet.destroyed)f.dataSet.destroy()}
  })

  it.each(['应用','登录身份'] as const)('视频号派发后变更%s时拒收回包且旧实例不能重查',async change=>{
    const f=fixture()
    let finish=()=>{}
    f.http.pending=new Promise(resolve=>{finish=()=>resolve({Code:200,Result:[{authorizerAppId:'old',accountType:'CHANNELS'}]})})
    try{
      const read=f.view.requestRefresh()
      await vi.waitFor(()=>expect(f.http.requests).toHaveLength(1))
      if(change==='应用')f.scope.headers['X-AppId']='OTHER'
      else f.scope.token='changed'
      finish()
      expect((await read).refreshStatus).toBe('failed')
      expect(f.view.rows).toEqual([])
      expect((await f.view.requestRefresh()).refreshStatus).toBe('failed')
      expect(f.http.requests).toHaveLength(1)
    }finally{finish();f.dataSet.destroy()}
  })

  it('视频号查询被清空后可由原实例手动重查一次',async()=>{
    const f=fixture()
    const remove=f.http.interceptors.request.use({beforeDispatch:()=>{f.view.resetState()}})
    try{
      await f.view.requestRefresh()
      remove()
      f.http.body={Code:200,Result:[{authorizerAppId:'new',accountType:'CHANNELS'}]}
      expect((await f.view.requestRefresh()).refreshStatus).toBe('read')
      expect(f.view.rows).toMatchObject([{authorizerAppId:'new'}])
      expect(f.http.requests).toHaveLength(1)
    }finally{f.dataSet.destroy()}
  })

  it('视频号等待发送时同视图重查仅发新请求',async()=>{
    const f=fixture()
    let release=()=>{}
    const gate=new Promise<void>(resolve=>{release=resolve})
    let entered=false
    const remove=f.http.interceptors.request.use({onRequest:async config=>{
      if(!entered){entered=true;await gate}
      return config
    }})
    try{
      f.http.body={Code:200,Result:[{authorizerAppId:'current',accountType:'CHANNELS'}]}
      const old=f.view.requestRefresh()
      await vi.waitFor(()=>expect(entered).toBe(true))
      f.view.resetState()
      expect((await f.view.requestRefresh()).refreshStatus).toBe('read')
      const proof=f.view.captureReadResult()
      release()
      expect((await old).refreshStatus).not.toBe('read')
      expect(f.http.requests).toHaveLength(1)
      proof()
      expect(f.view.rows).toMatchObject([{authorizerAppId:'current'}])
    }finally{release();remove();f.dataSet.destroy()}
  })

  it.each(['应用','登录身份'] as const)('视频号已读结果在切换%s后失效',async change=>{
    const f=fixture()
    try{
      f.http.body={Code:200,Result:[{authorizerAppId:'channel-1',accountType:'CHANNELS'}]}
      expect((await f.view.requestRefresh()).refreshStatus).toBe('read')
      const proof=f.view.captureReadRow(f.view.rows[0]!,['authorizerAppId'])
      if(change==='应用')f.scope.headers['X-AppId']='OTHER'
      else f.scope.token='changed'
      expect(proof).toThrow()
      expect(()=>f.view.readSnapshot()).toThrow()
      expect(f.http.requests).toHaveLength(1)
    }finally{f.dataSet.destroy()}
  })

  it('uses the dedicated route and only retains its allowed projection',async()=>{
    const {http,dataSet,view}=fixture()
    try {
      http.body={Code:200,Result:[{authorizerAppId:'channel-1',accountType:'CHANNELS',nickName:'视频号',enabled:false,
        principalName:'extra field'}]}
      expect((await view.requestRefresh()).refreshStatus).toBe('read')
      expect(http.requests.map(request=>({url:request.url,method:request.method,scenario:request.headers?.['X-FormKey']})))
        .toEqual([{url:'/api/wechat-open/channels/accounts',method:'GET',scenario:'CHANNEL-FIXTURE'}])
      const row=view.rows[0]!
      const projected = Object.fromEntries(Object.entries(row).filter(([name])=>name!=='_pk'))
      expect(projected).toEqual({authorizerAppId:'channel-1',nickName:'视频号',enabled:false})
      view.captureReadRow(row,['authorizerAppId','nickName','enabled'])()
      expect(view.fieldAccess(row,'enabled').write).toBe('denied')
      expect(view.fieldAccess(row,'principalName').read).toBe('invisible')
    } finally {dataSet.destroy()}
  })

  it('preserves a business denial and distinguishes an empty array from confirmed absence',async()=>{
    const {http,dataSet,view}=fixture()
    try {
      http.body={Code:403,Message:'无专用账号列表权限',Result:[]}
      expect((await view.requestRefresh()).refreshStatus).toBe('failed')
      expect(view.loadingError?.message).toBe('无专用账号列表权限')
      expect(()=>view.captureReadResult()).toThrow()
      expect(http.requests).toHaveLength(1)
      http.body={Code:200,Result:[]}
      expect((await view.requestRefresh()).refreshStatus).toBe('read')
      expect(view.total).toBe(0)
      expect(view.countReported).toBe(false)
      expect(view.isCompleteResult()).toBe(false)
      view.captureReadResult()()
      expect(http.requests).toHaveLength(2)
    } finally {dataSet.destroy()}
  })

  it.each(['排序','过滤'] as const)('专用账号不静默忽略%s条件',async change=>{
    const {view,http,dataSet}=fixture()
    try{
      http.body={Code:200,Result:[]}
      if(change==='排序')view.sortExpression=[{field:'nickName',direction:'desc'}]
      else view.filterExpression={field:'enabled',operator:'eq',value:true}
      expect((await view.requestRefresh()).refreshStatus).toBe('failed')
      expect(http.requests).toHaveLength(0)
      expect(view.loadingError?.message).toContain('不支持')
      expect(()=>view.captureReadResult()).toThrow()
    }finally{dataSet.destroy()}
  })

  it('rejects the same identity twice and a different account type',async()=>{
    const {http,dataSet,view}=fixture()
    try {
      const account={authorizerAppId:'channel-1',accountType:'CHANNELS'}
      http.body={Code:200,Result:[account,{...account}]}
      expect((await view.requestRefresh()).refreshStatus).toBe('failed')
      expect(view.loadingError?.message).toBe('视频号专用账号结果身份不一致')
      http.body={Code:200,Result:[{...account,accountType:'MINIAPP'}]}
      expect((await view.requestRefresh()).refreshStatus).toBe('failed')
      expect(view.rows).toEqual([])
    } finally {dataSet.destroy()}
  })

  it('rejects an otherwise valid list arriving after the owning scope changed',async()=>{
    const {http,dataSet,view,invalidate}=fixture()
    let settle!: (value:unknown)=>void
    http.pending=new Promise(resolve=>{settle=resolve})
    try {
      const read=view.requestRefresh()
      await vi.waitFor(()=>expect(http.requests).toHaveLength(1))
      invalidate()
      settle({Code:200,Result:[{authorizerAppId:'old-account',accountType:'CHANNELS'}]})
      expect((await read).refreshStatus).toBe('failed')
      expect(view.rows).toEqual([])
      expect(view.loadingError?.message).toBe('原视频号实例已失效')
    } finally {dataSet.destroy()}
  })
})
