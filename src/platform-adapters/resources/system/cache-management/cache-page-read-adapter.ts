/**
 * @module app:lowcode/resources/system/cache-management/cache-page-read-adapter
 * 职责：将缓存来源分页映射到原正式读取，并实际探测下一页。
 * 边界：不读取角色、不保存缓存值、不持有页面行数组或权限副本；只返回原查询结果。
 * AI用途：按原分类和页大小读取缓存并探测下一页，识别过期查询。
 */
import type {DataSpaceModelReadAdapter} from '@spark-appworks/spark-data'

/** 正式场景、模型ID与查询名称共同定位一个缓存列表来源。 */
type CachePageIdentity=Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId:string;
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId:string;
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName:string
}>
/** 将缓存分页与下一页探测限制在原模型和同一次查询输入内。 */
export class CachePageReadAdapter implements DataSpaceModelReadAdapter{
 /** 标明本次引用或变更所属的资源类别。 */
 readonly kind='paged-read'
 readonly #identity:CachePageIdentity
 /** 固定场景和模型身份，避免后续配置变动改指查询。 */
 constructor(identity:CachePageIdentity){this.#identity=Object.freeze({...identity})}
 /** 调用本次已装配的命令执行能力。 */
 async execute(input:Parameters<DataSpaceModelReadAdapter['execute']>[0]):ReturnType<DataSpaceModelReadAdapter['execute']>{
  const {view,params,read}=input,identity=this.#identity,model=view.dataTable?.modelBinding
  if(view.dataSet?.scenarioId!==identity.scenarioId||model?.modelId!==identity.modelId||model.modelName!==identity.modelName)throw Error('CACHE_PAGE_IDENTITY: 缓存列表正式身份不符')
  if(params.pagination==='none'||params.allPages||params.parentResult||params.tree||params.children||view.treeConfig
   ||params.filter||params.sort||params.outputType&&params.outputType!=='Table'||view.queryConfig.cacheType&&view.queryConfig.cacheType!=='none')throw Error('CACHE_PAGE_QUERY: 缓存来源只支持无结果缓存的平面分页读取')
  const context=params.context??view.queryContext,prefix=context['prefix'],page=params.page??view.page,size=params.pageSize??view.pageSize
  if(typeof prefix!=='string'||!prefix.trim()||!Number.isSafeInteger(page)||page<1||page>=Number.MAX_SAFE_INTEGER
   ||!Number.isSafeInteger(size)||size<1||size>1000||Object.hasOwn(context,'page')||Object.hasOwn(context,'size'))throw Error('CACHE_PAGE_INPUT: 缓存类型和唯一原生分页输入无效')
  const signature=JSON.stringify([view.queryContext,view.queryConfig,view.page,view.pageSize,view.filterExpression,view.sortExpression])
  const guard=()=>{
   if(view.destroyed||view.dataSet?.destroyed||JSON.stringify([view.queryContext,view.queryConfig,view.page,view.pageSize,view.filterExpression,view.sortExpression])!==signature)throw Error('CACHE_PAGE_STALE: 本次缓存分类或分页已变化')
  }
  const {page:_page,pageSize:_size,context:_context,...captured}=params
  const load=async(index:number)=>{
   guard();const result=await read({...captured,pagination:'none',sourceInputMode:'direct',context:{prefix,page:String(index),size:String(size)}})
   guard()
   if(result.rows.length>size)throw Error('CACHE_PAGE_SIZE: 缓存来源返回的记录数超过请求页大小')
   return result
  }
  const result=await load(page),probe=await load(page+1)
  guard()
  return{result,nextPageAvailable:probe.rows.length>0}
 }
}
