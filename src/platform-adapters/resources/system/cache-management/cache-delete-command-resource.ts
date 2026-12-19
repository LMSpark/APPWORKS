/**
 * @module app:lowcode/resources/system/cache-management/cache-delete-command-resource
 * 职责：捕获原缓存行的单键删除意图，沿原命令DataView提交和保留未知结果。
 * 边界：不改列表权限、不构造缓存主键、不重放未知命令；校验快照不是可编辑数据真源。
 * AI用途：定位原缓存行的删除权限、单次派发与未知回执核验。
 */
import {DataSetCommandAttempt,type BindCommandSubmitOptions,type DataRow,type DataView} from '@spark-appworks/spark-data'
import type {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {DataSpaceModelCommandNotDispatchedError} from '@spark-appworks/spark-data'
import {LowcodeApiError} from '@/platform-adapters/api'
/** 同实例列表、命令定义及当次执行域检查。 */
type Options=Readonly<{
  /** 按范围读取配置目录。 */
  list:DataView;
  /** 当前编辑或执行所对应的流程定义。 */
  definition:DataView;
  /** 本次实例用于装配视图或执行数据操作的运行环境。 */
  runtime:Pick<DataSpaceRuntimeApi,'executeModelCommand'>;
  /** 定位本次读写所指向的资源，独立于视图名称。 */
  resourceId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
type Intent={key:string;row:DataRow;assertRead:()=>void;attempt:DataSetCommandAttempt}
class CacheDeleteUnknown extends Error{}
/** 逐命令保留原行与派发状态，未知结果只允许核验。 */
export class CacheDeleteCommandResource{
 /** 接收本次装配的缓存资源，绑定时再校验视图归属。 */
 constructor(private readonly input:Options){}
 /** 绑定已经由pagedata装配的命令视图，不创建表、查询或第二保存入口。 */
 binding(command:DataView):BindCommandSubmitOptions{
  const {list,definition,runtime,resourceId,assertCurrent}=this.input,intents=new Map<string,Intent>()
  const guard=()=>{
   assertCurrent()
   if(command.destroyed||list.destroyed||definition.destroyed||!command.dataSet||command.dataSet.destroyed
    ||command.dataSet!==list.dataSet||command.dataSet!==definition.dataSet||command.dataTable?.resourceType!=='command'
    ||command.dataTable.resourceId!==resourceId||!command.primaryKey)throw Error('CACHE_DELETE_SCOPE: 原缓存命令资源已失效')
  }
  const capture=(row:Readonly<DataRow>):Intent=>{
   const id=row[command.primaryKey],intent=typeof id==='string'?intents.get(id):undefined
   if(!intent||row['key']!==intent.key)throw Error('CACHE_DELETE_CAPTURE: 命令与原删除意图不符')
   return intent
  }
  const assertDelete=(row:DataRow)=>{
   if(list.deleteActionState(row)!=='enabled')throw Error('CACHE_DELETE_PERMISSION: 当前缓存无法确认删除权限')
   // 命令只传缓存键。同页可读键冲突时，行标识无法约束服务端删除范围。
   if(list.rows.some(other=>other!==row&&list.fieldAccess(other,'cacheKey').read==='visible'&&other['cacheKey']===row['cacheKey'])){
    throw Error('CACHE_DELETE_AMBIGUOUS: 当前页存在相同缓存键，无法确认单条删除目标')
   }
  }
  const receipt=(row:Readonly<DataRow>)=>({[command.primaryKey]:row[command.primaryKey],key:row['key'],outcome:'confirmed'})
  guard()
  return{resource:{resourceType:'command',resourceId},inputFields:['key'],guard,createKey:()=>crypto.randomUUID(),
   onPrepareInput:row=>{
    guard()
    for(const [id,intent]of intents)if(!intent.attempt.isActive()&&!command.rows.some(candidate=>command.getPkKey(candidate)===id))intents.delete(id)
    const id=row[command.primaryKey],key=row['key'],source=list.currentRow
    if(typeof id!=='string'||!id||intents.has(id)||command.hasUnconfirmedSave||[...intents.values()].some(intent=>intent.attempt.isActive()))throw Error('CACHE_DELETE_CAPTURE: 原命令未处理或命令身份重复')
    if(typeof key!=='string'||!key.trim()||!source||!list.rows.includes(source)||list.fieldAccess(source,'cacheKey').read!=='visible'
     ||source['cacheKey']!==key||list.hasEditingChanges()||list.dirtyTracking.hasPendingChanges())throw Error('CACHE_DELETE_SOURCE: 缺少原可读缓存键或列表已有修改')
    assertDelete(source)
    const assertRead=list.captureReadRow(source,['cacheKey'])
    intents.set(id,{key,row:source,assertRead,attempt:new DataSetCommandAttempt()})
   },
   submit:async row=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row)
    if(!intent.attempt.isPrepared())throw new CacheDeleteUnknown('缓存删除结果未知；保留原命令，不重新发送')
    if([...intents.values()].some(other=>other!==intent&&other.attempt.isActive()))throw new Error('原缓存删除命令仍在执行或结果未知；本命令未发送，可取消此待处理输入')
    const assertDispatch=()=>{
     guard()
     intent.assertRead()
     if(list.currentRow!==intent.row||!list.rows.includes(intent.row)||list.fieldAccess(intent.row,'cacheKey').read!=='visible'
      ||intent.row['cacheKey']!==intent.key||list.hasEditingChanges()||list.dirtyTracking.hasPendingChanges())throw Error('CACHE_DELETE_SOURCE: 原缓存行、分类或读取身份已变化')
     assertDelete(intent.row)
    }
    assertDispatch()
    intent.attempt.dispatch()
    try{
     const result=await runtime.executeModelCommand(definition,{key:intent.key},assertDispatch);guard()
     const item=result.rows[0]
     if(result.rows.length!==1||!item||result.readFieldAccess(item,'Code')!=='visible'||result.readFieldAccess(item,'Type')!=='visible'
      ||(item['Code']!==200&&item['Code']!=='200')
      ||typeof item['Type']!=='string'||item['Type'].toLowerCase()!=='success')throw Error('缓存服务未返回可确认的单键删除回执')
     intent.attempt.confirm();return receipt(row)
    }catch(cause){
     if(cause instanceof DataSpaceModelCommandNotDispatchedError||cause instanceof LowcodeApiError&&[401,403,404].includes(cause.code)){intent.attempt.reset();throw cause}
     intent.attempt.unknown();throw new CacheDeleteUnknown('缓存删除结果未知；保留原命令，不重新发送',{cause})
    }
   },
   verify:row=>Promise.resolve().then(()=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row)
    throw new CacheDeleteUnknown('缓存删除结果未知；服务未提供本次命令核验合同，键缺席不证明原命令结果')
   }),
   isUnconfirmed:failure=>failure instanceof CacheDeleteUnknown,
  }
 }
}
