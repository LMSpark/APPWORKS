import {expect,it,vi} from 'vitest'
import {HttpClientBase,type HttpResponse} from '@spark-appworks/spark-utils'
import {DataSpaceQueryCache} from '../../../query/formal-owner/query/query-cache'
import {DataSpaceModelCommandNotDispatchedError} from '../../../query/formal-owner/model/model-command-error'

class CommandHttp extends HttpClientBase {
  sent=0
  override async executeRequest():Promise<HttpResponse<unknown>> {
    this.sent++
    throw Error('response lost')
  }
}

function fixture(){
  const http=new CommandHttp()
  let token='original'
  const cache=new DataSpaceQueryCache({http,readScope:()=>({token,headers:{}})})
  const execute=(check:()=>void)=>cache.executeOnce({identity:{scenarioId:'SPACE',metaName:'Command'},options:{pagination:'none'}},check)
  return {http,execute,switchScope:()=>{token='other'}}
}

it.each(['scope','intent','prepare'])('identifies a command stopped by %s before entering transport',async mode=>{
  const f=fixture()
  f.http.interceptors.request.use({beforeDispatch(){
    if(mode==='scope')f.switchScope()
    if(mode==='prepare')throw Error('preparation failed')
  }})
  await expect(f.execute(()=>{if(mode==='intent')throw Error('intent expired')})).rejects.toBeInstanceOf(DataSpaceModelCommandNotDispatchedError)
  expect(f.http.sent).toBe(0)
})

it('does not recheck a command intent after entering transport or classify lost receipts as unsent',async()=>{
  const f=fixture(),check=vi.fn()
  await expect(f.execute(check)).rejects.toThrow('response lost')
  expect(check).toHaveBeenCalledTimes(1)
  expect(f.http.sent).toBe(1)
})

it('does not infer that a failed command was unsent when the client supplied no attempt signal',async()=>{
  const f=fixture(),failure=Error('no observation')
  vi.spyOn(f.http,'request').mockRejectedValueOnce(failure)
  await expect(f.execute(vi.fn())).rejects.toBe(failure)
})
