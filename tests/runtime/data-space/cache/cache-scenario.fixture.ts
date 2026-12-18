import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {readFileSync} from 'node:fs'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {HttpClientBase,isRecord,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {createCacheScenarioBindings} from '@/platform-adapters/resources/system/cache-management/runtime-bindings'

/** 实服只读已核的正式身份/输出投影；HTTP结果仍为测试夹具，不冒称实服响应。 */
export function cacheScenarioModels():Awaited<ReturnType<DataSpaceDesignApi['readModel']>>[]{
 return [
  {id:'84e3c2b4-0df0-4b5d-b148-885c7c812baf',name:'缓存过滤条件',fields:['txt','val','rowid','ordIdx'],sourceType:'字典',inputs:[]},
  {id:'4f22a823-4da7-472c-8b0e-5dc8a7c23b18',name:'获取缓存信息',fields:['cacheKey','cacheValue'],sourceType:'接口',inputs:['prefix','page','size']},
  {id:'2f47b3e2-f619-4330-b355-4f217fc5cfd5',name:'根据键删除缓存中的值',fields:['Code','Type','Result','Time','Extras','Message'],sourceType:'接口',inputs:['key']},
 ].map(model=>({id:model.id,name:model.name,metaName:model.name,sourceName:model.name,sourceId:'FORMAL_SOURCE',sourceType:model.sourceType,primaryKey:'',businessMain:false,raw:{},sourceInputBindings:model.inputs.map(name=>({id:name,name})),fields:model.fields.map(name=>({id:name,modelId:model.id,name,canonicalName:name,type:'varchar',primaryKey:false,description:name,output:true,computed:false,order:0,orderType:'',raw:{}}))}))
}

/** 复用正式场景文件和运行装配，按分类、页码和页大小返回本地样本。 */
export function pagedCacheFixture(){
 const scene='348D1C50B204C779AABBE2489C5E2FDF'
 class CacheHttp extends HttpClientBase{
  requests:RequestConfig[]=[];deletes=0;keys=['A','B','C']
  protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
   this.requests.push(request)
   const body=request.data
   if(!isRecord(body)||!Array.isArray(body['Table'])||!isRecord(body['Table'][0]))throw Error('bad query')
   const table=body['Table'][0]
   let rows:Record<string,unknown>[]
   if(table['Name']==='缓存过滤条件')rows=[{txt:'用户信息',val:'USER_INFO',rowid:'C1',ordIdx:1},{txt:'其他',val:'OTHER',rowid:'C2',ordIdx:2}]
   else{
    const inputs=table['inputParams']
    if(!Array.isArray(inputs))throw Error('missing original inputs')
    const values=Object.fromEntries(inputs.filter(isRecord).map(item=>[String(item['Name']),item['Value']]))
    if(table['Name']==='获取缓存信息'){
     if((values['prefix']!=='USER_INFO'&&values['prefix']!=='OTHER')||Object.hasOwn(body,'PageParam'))throw Error('bad cache source input')
     const page=Number(values['page']),size=Number(values['size'])
     const keys=values['prefix']==='USER_INFO'?this.keys:['Other-key']
     rows=keys.slice((page-1)*size,page*size).map(cacheKey=>({cacheKey,cacheValue:'hidden',lingma_sys_params:{r:[],e:[],h:['cacheValue'],d:true}}))
    }else if(table['Name']==='根据键删除缓存中的值'){
     this.deletes++;this.keys=this.keys.filter(key=>key!==values['key']);rows=[{Code:'200',Type:'success'}]
    }else throw Error('unexpected model')
   }
   return{status:200,statusText:'OK',headers:{},data:{Code:200,Result:{primaryKeyField:null,data:{Items:rows}}}}
  }
 }
 const http=new CacheHttp(),runtime=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})}),definition=new ScenarioViewConfig(scene,readFileSync('config/pages/system/cache-management/pagedata.json','utf8'))
 const {dataSet:ds}=new LowcodeDataSpaceAssembler(runtime,http).assemble({config:definition,space:{dataSpaceId:scene,name:'缓存管理'},models:cacheScenarioModels(),relations:[],...createCacheScenarioBindings({config:definition,runtime,assertCurrent:()=>undefined})})
 return{ds,http}
}
