// @vitest-environment node
import {afterEach,expect,it} from 'vitest'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {CachePageReadAdapter} from '@/platform-adapters/resources/system/cache-management/cache-page-read-adapter'
import {DataSpaceRuntimeApi,DataSet} from '@spark-appworks/spark-data'
import {HttpClientBase,isRecord,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
class CacheHttp extends HttpClientBase{
 readonly requests:RequestConfig[]=[]
 before?: (index:number)=>void
 keys=['A','B','C']
 failSecond=false
 overflowPage=0
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  this.requests.push(request);this.before?.(this.requests.length);if(this.failSecond&&this.requests.length===2)throw Error('lookahead failed')
  const body=request.data;if(!isRecord(body)||!Array.isArray(body['Table'])||!isRecord(body['Table'][0]))throw Error('bad query')
  const table=body['Table'][0],inputs=table['inputParams'];if(!Array.isArray(inputs))throw Error('missing inputs')
  const values=Object.fromEntries(inputs.filter(isRecord).map(item=>[String(item['Name']),item['Value']])),page=Number(values['page']),size=Number(values['size'])
  const records=this.keys.map(key=>({cacheKey:key,cacheValue:'opaque',lingma_sys_params:{r:[],e:[],h:['cacheValue']}}))
  return{status:200,statusText:'OK',headers:{},data:{Code:200,Result:{primaryKeyField:null,data:{Items:page===this.overflowPage?records:records.slice((page-1)*size,page*size)}}}}
 }
}
function fixture(){
 const ds=DataSet.fromJson({scenarioId:'SPACE',tables:{Cache:{modelBinding:{modelId:'CACHE',modelName:'CacheInfo'},columns:[{name:'cacheKey',type:'string'},{name:'cacheValue',type:'string'}],views:{default:{pageSize:2,autoLoad:false,queryContext:{prefix:'USER_INFO'},queryConfig:{pagination:'paged',cacheType:'none'}}}}}});sets.push(ds)
 const view=ds.getView('Cache')!,http=new CacheHttp(),runtime=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const model:Awaited<ReturnType<DataSpaceDesignApi['readModel']>>={id:'CACHE',metaName:'CacheInfo',name:'CacheInfo',sourceName:'GetCache',sourceId:'PROVIDER',sourceType:'接口',primaryKey:'',businessMain:false,raw:{},sourceInputBindings:['prefix','page','size'].map(name=>({id:name,name})),fields:['cacheKey','cacheValue'].map(name=>({id:name,modelId:'CACHE',name,canonicalName:name,type:'varchar',primaryKey:false,description:name,output:true,computed:false,order:0,orderType:'',raw:{}}))}
 runtime.bindModelView(view,model,{adapter:new CachePageReadAdapter({scenarioId:'SPACE',modelId:'CACHE',modelName:'CacheInfo'})})
 return{view,http}
}
it('maps native pages to source input and confirms lookahead without ingesting probe rows or forging total',async()=>{
 const f=fixture();await f.view.refresh();expect(f.view.rows.map(row=>row['cacheKey'])).toEqual(['A','B']);expect(f.view.nextPageAvailable).toBe(true);expect(f.view.countReported).toBe(false);expect(f.view.primaryKey).toBe('')
 expect(f.view.readSnapshot().rows[0]).not.toHaveProperty('cacheValue');expect(f.http.requests).toHaveLength(2)
 for(const [index,request]of f.http.requests.entries()){
  expect(request.data).not.toHaveProperty('PageParam');expect(request.data).toMatchObject({Table:[{inputParams:[{Name:'prefix',Value:'USER_INFO'},{Name:'page',Value:String(index+1)},{Name:'size',Value:'2'}]}]})
 }
 await f.view.setPage(2);expect(f.view.rows.map(row=>row['cacheKey'])).toEqual(['C']);expect(f.view.nextPageAvailable).toBe(false);expect(f.http.requests).toHaveLength(4)
})
it('does not turn lookahead failure into a false last-page claim',async()=>{
 const f=fixture();f.http.failSecond=true;await expect(f.view.loadFromServer()).rejects.toThrow('lookahead failed');expect(f.view.rows).toEqual([]);expect(f.view.nextPageAvailable).toBeUndefined()
})
it('rejects a changed query input before accepting either page',async()=>{
 const f=fixture();f.http.before=index=>{if(index===1)f.view.queryContext={prefix:'CHANGED'}}
 await expect(f.view.loadFromServer()).resolves.toEqual({success:false,message:'Request superseded'})
 expect(f.http.requests).toHaveLength(1)
 expect(f.view.rows).toEqual([])
 expect(f.view.nextPageAvailable).toBeUndefined()
 expect(f.view.loadingError).toBeNull()
})

it('uses a repeated key on the next page only as lookahead and reads the actual page afresh',async()=>{
 const {view,http}=fixture()
 http.keys=['A','B','A']
 await view.refresh()
 expect(view.rows.map(row=>row['cacheKey'])).toEqual(['A','B'])
 expect(view.nextPageAvailable).toBe(true)
 expect(view.countReported).toBe(false)
 expect(http.requests).toHaveLength(2)
 http.keys=['A','B','D']
 await view.setPage(2)
 expect(view.rows.map(row=>row['cacheKey'])).toEqual(['D'])
 expect(view.nextPageAvailable).toBe(false)
 expect(http.requests).toHaveLength(4)
})

it.each([1,2])('drops a superseded category even when restored during request %i',async step=>{
 const {view,http}=fixture()
 http.before=index=>{
  if(index!==step)return
  view.queryContext={prefix:'OTHER'}
  view.queryContext={prefix:'USER_INFO'}
 }
 await expect(view.loadFromServer()).resolves.toMatchObject({success:false,message:'Request superseded'})
 expect(http.requests).toHaveLength(step)
 expect(view.rows).toEqual([])
 expect(view.nextPageAvailable).toBeUndefined()
 expect(view.loadingError).toBeNull()
})

it('does not reuse a positive lookahead when the last row disappears before navigation',async()=>{
 const {view,http}=fixture()
 await view.refresh()
 expect(view.nextPageAvailable).toBe(true)
 http.keys=['A','B']
 await view.setPage(2)
 expect(view.rows).toEqual([])
 expect(view.nextPageAvailable).toBe(false)
 expect(view.countReported).toBe(false)
 expect(http.requests).toHaveLength(4)
})

it.each([1,2])('rejects an oversized cache response for source page %i before exposing any row or hint',async page=>{
 const {view,http}=fixture()
 http.overflowPage=page
 await expect(view.loadFromServer()).rejects.toThrow('CACHE_PAGE_SIZE')
 expect(http.requests).toHaveLength(page)
 expect(view.rows).toEqual([])
 expect(view.nextPageAvailable).toBeUndefined()
 http.overflowPage=0
 await view.refresh()
 expect(view.rows.map(row=>row['cacheKey'])).toEqual(['A','B'])
 expect(view.nextPageAvailable).toBe(true)
})
