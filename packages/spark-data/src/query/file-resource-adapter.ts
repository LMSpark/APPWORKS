/**
 * @module @spark-appworks/spark-data:query/file-resource-adapter
 * 职责：将文件目标、版本基线与传输能力装配到查询和保存流程。
 * 边界：固定原目标与原派发证据，结果未知时只核验原次，目录读取不提供写入口。
 * AI用途：排查文件重装配、历史快照、冲突和按键回读。
 */
import type {DataView} from '../data-view/data-view'
import type {DataSet} from '../dataset/dataset'
import {queryContextIdentity, sameQueryReplacementValue} from '../data-view/data-view-query-replacement'
import {DataViewLocalQuery} from './data-view-local-query'
import type {DataViewSourceAdapter, DataViewSourceHistoryStatus} from './data-view-source'
import type {DataColumn, DataRow, QueryParams} from '../types'
import {recordConfirmedFileDeletion} from '../core/save-recovery-evidence'

/** 文件正式定位键、来源字段及可选的历史操作互斥范围。 */
export type FileResourceTarget=Readonly<{
  /** 区分文件资源目标的稳定键。 */
  key:string
  /** 解析文件位置时所需的目标字段。 */
  fields:Readonly<DataRow>
  /** 声明同一资源内需要互斥的新删除与快照创建范围，随原目标冻结。 */
  historyScope?:string
}>
/** 文件正文和版本基线，可携带本次读取的附加字段。 */
export type FileResourceSnapshot=Readonly<{
  /** 本次读取的文件正文。 */
  text:string;
  /** 用于检测并发变更的原内容版本。 */
  revision:string|null;
  /** 随本次快照返回的文件属性。 */
  fields?:Readonly<DataRow>
}>
/**
 * 只确认已回读到本次目标状态；null目标表示删除，空文本仍是文件内容。
 * false仅表示尚未确认，不能据旧基线或暂时缺失推断未应用。
 * 调用方仍须核对原请求、目标身份及查询权限；本函数不授予权限。
 */
export function isFileResourceReadbackConfirmed(expectedText:string|null,snapshot:Pick<FileResourceSnapshot,'text'>|null):boolean{
  return expectedText===null?snapshot===null:snapshot?.text===expectedText
}
/** 一次历史操作定位的版本与文件名称。 */
export type FileResourceHistoryAttempt=Readonly<{
  /** 定位本次操作关联的版本。 */
  version:string|number;
  /** 定位版本记录所属的文件。 */
  fileName:string
}>
/** 登记原编号仍用回调，支持异步准备的传输在实际写入前调用其派发校验。 */
type FileResourceHistoryCapture = ((attempt: FileResourceHistoryAttempt) => void) & Readonly<{
  /** 发出请求前再次核对目标与执行域仍有效。 */
  assertDispatchCurrent(): void
}>
/** 由宿主注入的文件读写、结果核验与可选历史操作能力。 */
export type FileResourceTransport=Readonly<{
  /** 按目标键读取文件快照，缺失时返回空值。 */
  read(target:FileResourceTarget):Promise<FileResourceSnapshot|null>
  /** 携带原始快照基线写入文件内容。 */
  write(input:Readonly<{target:FileResourceTarget;text:string;baseline:FileResourceSnapshot|null}>):Promise<void>
  /** 按捕获的目标和基线移除文件。 */
  remove?(input:Readonly<{target:FileResourceTarget;baseline:FileResourceSnapshot}>):Promise<void>
  /** 投影已确认的工作文件结果；必须是同步、幂等的本地状态通知，不执行第二次保存。 */
  onWriteConfirmed?(target:FileResourceTarget,text:string,baseline:FileResourceSnapshot|null):void
  /** 判断已发出的操作是否仍待核验。 */
  isUnknown(error:unknown):boolean
  /** 仅供已确认目标、operation、baseline 与text相同的working replacement显式补偿；缺省代表禁止重试。 */
  retryEquivalentWrite?(input:Readonly<{target:FileResourceTarget;text:string;baseline:FileResourceSnapshot}>):Promise<void>
  /** 与当前文件关联的历史版本能力。 */
  history?:Readonly<{
    assertCanCreate?(target:FileResourceTarget):void|Promise<void>
    /** 仅来源明确拒绝或传输证实零派发时作未应用结算；其他已登记尝试保留未知。 */
    isDefiniteRejection?(error:unknown):boolean
    list(target:FileResourceTarget):Promise<ReadonlyArray<Readonly<{version:string|number;fileName:string;lastModified:number|null}>>>
    preview(target:FileResourceTarget,version:string|number):Promise<string>
    create(target:FileResourceTarget,text:string,onAttempt:FileResourceHistoryCapture):Promise<void>
    verify(target:FileResourceTarget,attempt:FileResourceHistoryAttempt,expectedText:string):Promise<boolean>
  }>
}>
/** 文件视图的资源标识、正文与版本字段、目标解析及操作约束。 */
export type BindFileResourceAdapterOptions=Readonly<{
  /** 定位正式资源的标识，独立于场景内表名。 */
  resourceId:string
  /** 承载文件正文的视图列名。 */
  contentField:string
  /** 承载文件版本基线的视图列名。 */
  revisionField?:string
  /** 由资源适配器按目标限制写入；用于只读快照及本地工具草稿冲突。 */
  canWrite?(target:FileResourceTarget):boolean
  /** 新增与更新分开授权；未配置时沿用 canWrite。 */
  canCreate?(target:FileResourceTarget):boolean
  /** 删除与内容写入分开授权；目录资源可只允许删除而不允许改正文。 */
  canDelete?(target:FileResourceTarget):boolean
  /** 从调用视图解析本次文件目标。 */
  target(view:DataView):FileResourceTarget
  /** 执行本资源读写的传输实现。 */
  transport:FileResourceTransport
  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent?(target?:FileResourceTarget):void
}>
/** 只读目录的来源标识、目标定位、完整名称列举及有效性检查。 */
export type BindFileDirectoryQueryAdapterOptions=Readonly<{
  /** 定位正式资源的标识，独立于场景内表名。 */
  resourceId:string
  /** 从当前视图确定待列出的目录。 */
  target(view:DataView):Readonly<{key:string;fields:Readonly<DataRow>}>
  /** 按已解析的目录目标列出文件。 */
  list(target:Readonly<{key:string;fields:Readonly<DataRow>}>):Promise<readonly string[]>
  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent?():void
}>

type Executor=Parameters<DataView['bindQueryExecutor']>[0]
type SaveCommand=Parameters<NonNullable<Executor['save']>>[0]
type SaveReceipt=Awaited<ReturnType<NonNullable<Executor['save']>>>[number]
type PendingWrite=Readonly<{target:FileResourceTarget;operation:'write';baseline:FileResourceSnapshot|null;text:string;message:string|null;projectionNotified:boolean}&({state:'unknown'}|{state:'confirmed';revision:string|null})>
type PendingDelete=Readonly<{target:FileResourceTarget;operation:'delete';baseline:FileResourceSnapshot;origin:SaveCommand['changes'][number];state:'unknown'|'confirmed';message:string|null}>
type PendingResourceChange=PendingWrite|PendingDelete
type HistoryAttempt=Readonly<{target:FileResourceTarget;attempt:FileResourceHistoryAttempt;text:string;state:'pending'|'unknown'|'confirmed'|'not-applied';message:string|null;deliveryPending:boolean}>
type SharedFileResourceState=Readonly<{pending:Map<string,PendingResourceChange>;owners:Map<string,Readonly<{view:DataView;context:SaveCommand['changes'][number]['context']}>>;historyAttempts:Map<string,HistoryAttempt>;saving:Set<string>;creatingHistory:Map<string,FileResourceTarget>;removing:Map<string,FileResourceTarget>}>
const sharedStates=new WeakMap<object,Map<string,SharedFileResourceState>>()
const fileResourceBindings=new WeakMap<DataView,FileResourceEngine>()

/** 读取当前 DataSet 原文件 owner 保留的在途或未决快照目标，释放单个视图后仍可检查。不读取历史正文或派发。 */
export function listPendingFileResourceHistoryTargets(dataSet:DataSet,resourceId:string):readonly FileResourceTarget[]{
  if(dataSet.destroyed)throw new Error('FILE_RESOURCE_DATASET: 资源 DataSet 已释放')
  const state=sharedStates.get(dataSet)?.get(resourceId)
  if(!state)return []
  return Object.freeze([...pendingHistoryTargets(state)])
}

/** Lists frozen deletion targets whose original views have been released. Does not read files or settle receipts. */
export function listDetachedFileResourceDeletionTargets(dataSet:DataSet,resourceId:string):readonly FileResourceTarget[]{
  if(dataSet.destroyed)throw new Error('FILE_RESOURCE_DATASET: 资源 DataSet 已释放')
  const state=sharedStates.get(dataSet)?.get(resourceId)
  if(!state)return []
  const targets=new Map(state.removing)
  for(const [key,attempt] of state.pending){
    if(attempt.operation==='delete')targets.set(key,attempt.target)
  }
  return Object.freeze([...targets.values()].filter(target=>state.owners.get(target.key)?.view.destroyed===true))
}

/** Verify only the exact original deletion listed for this resource, with a currently bound file view. */
export async function verifyDetachedFileResourceDeletion(view:DataView,target:FileResourceTarget):Promise<boolean>{
  const engine=fileResourceBindings.get(view)
  if(!engine)throw new Error('FILE_RESOURCE_VIEW_STALE: 原文件恢复视图未绑定')
  return engine.verifyDetachedDelete(view,target)
}

function pendingHistoryTargets(state:SharedFileResourceState):Iterable<FileResourceTarget>{
  const pending=new Map(state.creatingHistory)
  for(const [key,item] of state.historyAttempts){
    if(item.state==='pending'||item.state==='unknown')pending.set(key,item.target)
  }
  return pending.values()
}

function assertNoPendingDelete(state:SharedFileResourceState,target:FileResourceTarget):void{
  const scope=target.historyScope
  if(scope===undefined)return
  const removing=[...state.removing.values()].some(item=>item.historyScope===scope)
  const unresolved=[...state.pending.values()].some(item=>item.operation==='delete'&&item.state==='unknown'&&item.target.historyScope===scope)
  if(removing||unresolved)throw new Error('FILE_RESOURCE_DELETE_PENDING: 文件范围内的删除仍在提交或待核')
}

function confirmFileDeletion(state:SharedFileResourceState,attempt:PendingDelete):PendingDelete{
  const confirmed:PendingDelete=attempt.state==='confirmed'?attempt:{...attempt,state:'confirmed',message:null}
  state.pending.set(attempt.target.key,confirmed)
  recordConfirmedFileDeletion(attempt.origin)
  return confirmed
}

/**
 * Get a named file-resource view from its DataSet, creating its table and binding once.
 * queryContext supplies initial query inputs; reassembly checks explicit keys without replacing the existing context.
 */
export function getOrCreateFileResourceView(input:Readonly<{
  dataSet:DataSet
  tableName:string
  viewId:string
  columns:readonly DataColumn[]
  resourceId:string
  contentField:string
  revisionField?:string
  canWrite?(target:FileResourceTarget):boolean
  canCreate?(target:FileResourceTarget):boolean
  canDelete?(target:FileResourceTarget):boolean
  queryContext?:Readonly<Record<string,unknown>>
  target:(view:DataView)=>FileResourceTarget
  transport:FileResourceTransport
  assertCurrent?:(target?:FileResourceTarget)=>void
}>):DataView{
  if(input.dataSet.destroyed)throw new Error('FILE_RESOURCE_DATASET: 资源视图未绑定存活DataSet')
  if(!input.resourceId.trim())throw new Error('FILE_RESOURCE_IDENTITY: 文件资源身份不能为空')
  const originalTable=input.dataSet.getTable(input.tableName)
  if(originalTable&&(originalTable.modelBinding!==undefined||originalTable.resourceType!=='file'||originalTable.resourceId!==input.resourceId)){
    throw new Error('FILE_RESOURCE_IDENTITY: 表已绑定其他语义资源')
  }
  const columns=originalTable?.columns??input.columns
  const primary=columns.filter(column=>column.isPrimaryKey===true)
  if(new Set(columns.map(column=>column.name)).size!==columns.length||primary.length!==1||(primary[0]?.type??'string')!=='string'
    ||!columns.some(column=>column.name===input.contentField)||input.contentField===primary[0]?.name
    ||input.revisionField!==undefined&&(!columns.some(column=>column.name===input.revisionField)
      ||input.revisionField===input.contentField||input.revisionField===primary[0]?.name)){
    throw new Error('FILE_RESOURCE_COLUMNS: 文件正文、版本及唯一主键字段必须存在且互不重叠')
  }
  for(const expected of input.columns){
    const actual=columns.find(column=>column.name===expected.name)
    if(actual?.name!==expected.name||actual.type!==expected.type||Boolean(actual.isPrimaryKey)!==Boolean(expected.isPrimaryKey)){
      throw new Error('FILE_RESOURCE_COLUMNS: 文件字段声明与原表不一致')
    }
  }
  const table=originalTable??input.dataSet.addTable(input.tableName,[...input.columns])
  if(!originalTable){table.resourceType='file';table.resourceId=input.resourceId}
  const originalView=table.getView(input.viewId)
  const view=originalView??table.getOrCreateView(input.viewId),originalContext=view.queryContext
  const options:BindFileResourceAdapterOptions={resourceId:input.resourceId,contentField:input.contentField,
    ...(input.revisionField?{revisionField:input.revisionField}:{}),target:input.target,transport:input.transport,
    ...(input.canWrite?{canWrite:input.canWrite}:{}),...(input.canCreate?{canCreate:input.canCreate}:{}),
    ...(input.canDelete?{canDelete:input.canDelete}:{}),...(input.assertCurrent?{assertCurrent:input.assertCurrent}:{})}
  const existing=fileResourceBindings.get(view)
  try{
    if(view.primaryKey!==primary[0]?.name)throw new Error('FILE_RESOURCE_COLUMNS: 视图主键与文件目标键不一致')
    if(existing){
      if(input.queryContext&&Object.entries(input.queryContext).some(([name,value])=>
        !Object.hasOwn(originalContext,name)||!sameQueryReplacementValue(originalContext[name],value))){
        throw new Error('FILE_RESOURCE_IDENTITY: 初始查询输入不可改绑')
      }
      existing.update(options,view)
      return view
    }
    const engine=createFileResourceEngine(options)
    view.assertCanBindQueryExecutor(engine.executor,{resource:{resourceType:'file',resourceId:input.resourceId}})
    if(input.queryContext)view.queryContext={...originalContext,...input.queryContext}
    engine.lockTarget(view)
    assertFileViewBinding(view,engine.executor,options)
    view.bindQueryExecutor(engine.executor,{resource:{resourceType:'file',resourceId:input.resourceId}})
    assertFileViewBinding(view,engine.executor,options)
    fileResourceBindings.set(view,engine)
    return view
  }catch(error){
    view.queryContext=originalContext
    if(!originalTable&&input.dataSet.getTable(input.tableName)===table)input.dataSet.removeTable(input.tableName)
    else if(originalTable&&!originalView&&table.getView(input.viewId)===view)table.destroyView(input.viewId)
    throw error
  }
}

/** 外部同步回调返回后的纯实例/字段/owner复核，不执行用户回调。 */
function assertFileViewBinding(view:DataView,executor:Executor,options:BindFileResourceAdapterOptions):void{
  const table=view.dataTable,dataSet=table?.dataSet,primary=table?.columns.filter(column=>column.isPrimaryKey===true)??[]
  if(view.destroyed||!table||!dataSet||dataSet.destroyed||dataSet.getTable(table.tableName)!==table||table.getView(view.viewId)!==view){
    throw new Error('FILE_RESOURCE_VIEW_STALE: 原文件DataView已释放或解绑')
  }
  if(primary.length!==1||primary[0]?.type!=='string'||view.primaryKey!==primary[0].name
    ||!table.columns.some(column=>column.name===options.contentField)
    ||options.revisionField!==undefined&&!table.columns.some(column=>column.name===options.revisionField)
    ||view.primaryKey===options.contentField||options.revisionField!==undefined&&(options.revisionField===view.primaryKey||options.revisionField===options.contentField)){
    throw new Error('FILE_RESOURCE_COLUMNS: 文件视图主键或字段合同已变化')
  }
  view.assertCanBindQueryExecutor(executor,{resource:{resourceType:'file',resourceId:options.resourceId}})
}

function sharedState(view:DataView,resourceId:string):SharedFileResourceState{
  const dataSet=view.dataSet
  if(!dataSet||dataSet.destroyed)throw new Error('FILE_RESOURCE_DATASET: 资源视图未绑定存活DataSet')
  let resources=sharedStates.get(dataSet)
  if(!resources){resources=new Map();sharedStates.set(dataSet,resources)}
  let state=resources.get(resourceId)
  if(!state){state={pending:new Map(),owners:new Map(),historyAttempts:new Map(),saving:new Set(),creatingHistory:new Map(),removing:new Map()};resources.set(resourceId,state)}
  return state
}

type FileResourceQueryContext=Readonly<{view:DataView;rows:readonly DataRow[];target:FileResourceTarget;primaryKey:string;output:ReadonlySet<string>;baseline:FileResourceSnapshot|null}>
type FileResourceSelection=ReturnType<typeof DataViewLocalQuery.select>&Readonly<{primaryKey:string;baseline:FileResourceSnapshot|null}>
type FileResourceEngine=Readonly<{
  executor:Executor;lockTarget(view:DataView):void;update(options:BindFileResourceAdapterOptions,view:DataView):void
  verifyDetachedDelete(view:DataView,target:FileResourceTarget):Promise<boolean>
}>

type FileResourceHistory=NonNullable<DataViewSourceAdapter['history']>
/** One immutable rebind generation; every async operation keeps the generation it started with. */
type FileResourceBinding=Readonly<{options:BindFileResourceAdapterOptions;history:FileResourceHistory|undefined}>

function deepFreeze<T>(value:T):T{
  if(typeof value==='object'&&value!==null&&!Object.isFrozen(value)){for(const item of Object.values(value))deepFreeze(item);Object.freeze(value)}
  return value
}

/** Builds the single FileResource query/save engine; each view locks its target on first query. */
function createFileResourceEngine(initialOptions:BindFileResourceAdapterOptions,eagerView?:DataView):FileResourceEngine{
  const targets=new WeakMap<DataView,FileResourceTarget>()
  const targetSignatures=new WeakMap<DataView,string>()
  const contexts=new WeakMap<object,FileResourceQueryContext>()
  const verifiedDeletes=new WeakMap<DataView,Readonly<{attempt:PendingDelete;binding:FileResourceBinding}>>()
  const resourceId=initialOptions.resourceId
  const targetIdentity=(target:FileResourceTarget)=>queryContextIdentity([target.key,target.fields,target.historyScope])
  const targetFor=(view:DataView,bound:FileResourceBinding=current):FileResourceTarget=>{
    const locked=targets.get(view),signature=targetSignatures.get(view)
    if(locked&&signature!==targetIdentity(bound.options.target(view)))throw new Error('FILE_RESOURCE_IDENTITY: 文件DataView目标不可改绑')
    if(locked)return locked
    const stable=deepFreeze(structuredClone(bound.options.target(view)))
    targets.set(view,stable);targetSignatures.set(view,targetIdentity(stable))
    return stable
  }
  /** View, target and the operation's own scope; does not by itself reject a later rebind. */
  const assertScope=(view:DataView,target:FileResourceTarget|undefined,bound:FileResourceBinding)=>{
    if(view.destroyed||view.dataTable?.getView(view.viewId)!==view)throw new Error('FILE_RESOURCE_VIEW_STALE: DataView已释放或解绑')
    const locked=targetFor(view,bound)
    if(target&&targetIdentity(locked)!==targetIdentity(target))throw new Error('FILE_RESOURCE_IDENTITY: 文件DataView目标不可改绑')
    bound.options.assertCurrent?.(locked)
  }
  const assertBinding=(bound:FileResourceBinding)=>{
    if(current!==bound)throw new Error('FILE_RESOURCE_BINDING_STALE: 文件DataView绑定已在本次操作期间替换')
  }
  /** The guard may rebind synchronously, so the generation is compared after it returns. */
  const assertCurrent=(view:DataView,target:FileResourceTarget|undefined,bound:FileResourceBinding)=>{assertScope(view,target,bound);assertBinding(bound)}
  const stateFor=(view:DataView)=>sharedState(view,resourceId)
  const formalSnapshotFields=(view:DataView,fields:Readonly<DataRow>|undefined):DataRow=>Object.fromEntries(
    Object.entries(fields??{}).filter(([name])=>view.columns.some(column=>column.name===name)))
  const canWrite=(options:BindFileResourceAdapterOptions,target:FileResourceTarget)=>options.canWrite?.(target)??true
  const canCreate=(options:BindFileResourceAdapterOptions,target:FileResourceTarget)=>options.canCreate?.(target)??canWrite(options,target)
  const canDelete=(options:BindFileResourceAdapterOptions,target:FileResourceTarget)=>options.canDelete?.(target)??canWrite(options,target)
  const assertWritable=(options:BindFileResourceAdapterOptions,target:FileResourceTarget)=>{if(!canWrite(options,target))throw new Error('FILE_RESOURCE_READ_ONLY: 文件目标只读')}
  const errorMessage=(error:unknown)=>error instanceof Error?error.message:String(error)
  /** Stored as confirmed before notifying, so a stale or failed projection keeps the proven result for later delivery. */
  const confirmWriteProjection=(view:DataView,attempt:ConfirmedWrite,bound:FileResourceBinding):PendingWrite=>{
    const state=stateFor(view),confirmed={...attempt,state:'confirmed' as const,message:null,projectionNotified:false}
    state.pending.set(attempt.target.key,confirmed)
    if(!attempt.projectionNotified){
      const {target,text,baseline}=attempt
      assertCurrent(view,target,bound)
      bound.options.transport.onWriteConfirmed?.(target,text,baseline)
      assertCurrent(view,target,bound)
    }
    const delivered={...confirmed,projectionNotified:true}
    state.pending.set(attempt.target.key,delivered)
    return delivered
  }
  const readHistoryStatus=(state:SharedFileResourceState,key:string):DataViewSourceHistoryStatus=>{
    const item=state.historyAttempts.get(key)
    if(state.creatingHistory.has(key)&&item?.state!=='pending'){
      return {state:'pending',version:null,fileName:null,message:null}
    }
    return item?{state:item.state,version:item.attempt.version,fileName:item.attempt.fileName,message:item.message}
      :{state:'idle',version:null,fileName:null,message:null}
  }
  const historyFor=(bound:FileResourceBinding,transport:NonNullable<FileResourceTransport['history']>):FileResourceHistory=>({
    list:async view=>{const target=targetFor(view,bound);assertCurrent(view,target,bound);const items=await transport.list(target);assertCurrent(view,target,bound);return items.map(item=>({...item,label:item.fileName}))},
    preview:async(view,version)=>{const target=targetFor(view,bound);assertCurrent(view,target,bound);const text=await transport.preview(target,version);assertCurrent(view,target,bound);return text},
    status:view=>readHistoryStatus(stateFor(view),targetFor(view,bound).key),
    isDeliveryPending:view=>{const target=targetFor(view,bound),item=stateFor(view).historyAttempts.get(target.key);return item?.state==='confirmed'&&item.deliveryPending},
    acknowledge:view=>{const target=targetFor(view,bound),state=stateFor(view),item=state.historyAttempts.get(target.key)
      if(item&&(item.state==='confirmed'||item.state==='not-applied'))state.historyAttempts.set(target.key,{...item,deliveryPending:false})},
    verify:async(view,hooks)=>{const target=targetFor(view,bound),state=stateFor(view),item=state.historyAttempts.get(target.key)
      if(item?.state!=='unknown')return readHistoryStatus(state,target.key)
      hooks.assertCurrent();assertCurrent(view,target,bound)
      const applied=await transport.verify(target,item.attempt,item.text);hooks.assertCurrent();assertCurrent(view,target,bound)
      const latest=state.historyAttempts.get(target.key)
      if(latest?.attempt!==item.attempt)throw new Error('FILE_RESOURCE_HISTORY_STALE: 核验所属历史提交已变化')
      const next:HistoryAttempt=latest.state==='unknown'
        ? {...latest,state:applied?'confirmed':'unknown',message:applied?null:'尚未读到原历史版本，不能证明原请求未应用',deliveryPending:applied}
        : latest
      if(next!==latest)state.historyAttempts.set(target.key,next)
      return {state:next.state,version:next.attempt.version,fileName:next.attempt.fileName,message:next.message}},
    create:async(view,hooks)=>{
      const target=targetFor(view,bound),state=stateFor(view)
      if(state.creatingHistory.has(target.key))throw new Error('FILE_RESOURCE_HISTORY_PENDING: 文件目标正在创建历史快照')
      state.creatingHistory.set(target.key,target)
      try{
        assertCurrent(view,target,bound)
        assertWritable(bound.options,target)
        assertNoPendingDelete(state,target)
        await transport.assertCanCreate?.(target)
        assertCurrent(view,target,bound)
        const snapshot=await bound.options.transport.read(target)
        assertCurrent(view,target,bound)
        if(!snapshot)throw new Error('FILE_RESOURCE_MISSING: 来源文件不存在')
        const matching=view.rows.filter(row=>String(row[view.primaryKey])===target.key)
        const baseline=matching[0]
        if(matching.length!==1||baseline?.[bound.options.contentField]!==snapshot.text){
          throw new Error('FILE_RESOURCE_SOURCE_CONFLICT: 来源文件与当前DataView查询基线不同')
        }
        if(bound.options.revisionField!==undefined&&String(baseline[bound.options.revisionField]??'')!==String(snapshot.revision??'')){
          throw new Error('FILE_RESOURCE_SOURCE_CONFLICT: 来源文件与当前DataView查询基线不同')
        }
        let captured:HistoryAttempt|undefined
        try{
          const captureAttempt = (attempt: FileResourceHistoryAttempt) => {
            hooks.assertCurrent()
            assertCurrent(view,target,bound)
            if(captured)throw new Error('FILE_RESOURCE_ATTEMPT_INVALID: attempt重复捕获')
            hooks.onAttempt(attempt)
            const identity=Object.freeze({version:attempt.version,fileName:attempt.fileName})
            captured={target,attempt:identity,text:snapshot.text,state:'pending',message:null,deliveryPending:true}
            state.historyAttempts.set(target.key,captured)
          }
          await transport.create(target, snapshot.text, Object.assign(captureAttempt, {assertDispatchCurrent: () => {
            assertCurrent(view, target, bound)
            assertWritable(bound.options, target)
            if (!captured || state.historyAttempts.get(target.key) !== captured) {
              throw new Error('FILE_RESOURCE_HISTORY_STALE: 派发前原历史提交已变化')
            }
            hooks.assertCurrent()
            hooks.assertDispatchCurrent?.()
          }}))
          if(!captured)throw new Error('FILE_RESOURCE_ATTEMPT_MISSING: 创建来源历史未捕获attempt')
          if(state.historyAttempts.get(target.key)!==captured)throw new Error('FILE_RESOURCE_HISTORY_STALE: 原历史提交已变化')
          state.historyAttempts.set(target.key,{...captured,state:'confirmed'})
        }catch(error){
          if(captured&&state.historyAttempts.get(target.key)===captured){
            const notApplied=transport.isDefiniteRejection?.(error)===true
            state.historyAttempts.set(target.key,{...captured,state:notApplied?'not-applied':'unknown',
              deliveryPending:!notApplied,message:errorMessage(error)})
          }
          throw error
        }
      }finally{state.creatingHistory.delete(target.key)}
    },
  })
  const bindingFor=(options:BindFileResourceAdapterOptions):FileResourceBinding=>{
    const binding:{options:BindFileResourceAdapterOptions;history:FileResourceHistory|undefined}={options,history:undefined}
    if(options.transport.history)binding.history=historyFor(binding,options.transport.history)
    return binding
  }
  let current:FileResourceBinding=bindingFor(initialOptions)
  if(eagerView)targetFor(eagerView)
  const result=(view:DataView,selected:FileResourceSelection,target:FileResourceTarget):Awaited<ReturnType<Executor['executeQuery']>>=>{
    const {primaryKey}=selected
    // Policy for later operations follows the live binding; each save re-checks it with its own generation.
    const live=()=>current.options
    const assertQueryCurrent=()=>{assertScope(view,target,current);if(view.primaryKey!==primaryKey)throw new Error('FILE_RESOURCE_QUERY_IDENTITY: 本次查询主键已变化')}
    const keys=new Set(selected.rows.map(row=>String(row[primaryKey])))
    const rowKey=(row:Readonly<DataRow>)=>row[primaryKey],creating=selected.baseline===null
    const allowed=(key:unknown,field:string)=>keys.has(String(key))&&selected.output.has(field)
    const queryResult={rows:selected.rows,total:selected.total,rowKey,resultPrimaryKey:primaryKey,
      newRowFieldAccess:(field:string)=>{
        assertQueryCurrent()
        const visible=selected.output.has(field),writable=visible&&creating&&canCreate(live(),target)&&field!==primaryKey&&field!==live().revisionField
        return {read:visible?'visible' as const:'invisible' as const,write:writable?'allowed' as const:'denied' as const,required:false}
      },
      isFieldReadOnly:(field:string)=>!selected.output.has(field)||field===primaryKey||field===live().revisionField,
      prepareNewRow:(row:Readonly<DataRow>)=>{
        assertQueryCurrent()
        if(!creating||!canCreate(live(),target)||!selected.output.has(live().contentField))throw new Error('FILE_RESOURCE_CREATE_UNAVAILABLE: 本次文件查询不允许新增正文')
        for(const [field,value] of Object.entries(target.fields))if(Object.hasOwn(row,field)&&!Object.is(row[field],value))throw new Error('FILE_RESOURCE_SCOPE: 新文件身份与当前DataView目标不一致')
        return Object.fromEntries(Object.entries({...row,...target.fields,[primaryKey]:target.key}).filter(([field])=>selected.output.has(field)))
      },
      assertIdentity:assertQueryCurrent,
      fieldAccess:(key:unknown,field:string)=>{const existingRow=allowed(key,field),newTarget=creating&&key===target.key&&selected.output.has(field)
        const visible=existingRow||newTarget,writable=canWrite(live(),target),write=writable&&((existingRow&&field===live().contentField)
          ||(newTarget&&field!==primaryKey&&field!==live().revisionField))
        return {read:visible?'visible' as const:'invisible' as const,write:write?'allowed' as const:'denied' as const,
          component:!visible?'hidden' as const:write?'editable' as const:'readonly' as const,required:false,
          writeMode:write?'editable' as const:'readonly' as const}},
      readFieldAccess:(row:Readonly<DataRow>,field:string)=>selected.rows.includes(row)&&selected.output.has(field)?'visible' as const:'invisible' as const,
      addActionState:(available=true)=>creating&&available&&selected.output.has(live().contentField)&&canCreate(live(),target)?'enabled' as const:'disabled' as const,
      editActionState:(key:unknown)=>keys.has(String(key))&&canWrite(live(),target)?'enabled' as const:'disabled' as const,
      deleteActionState:(key:unknown,available=true)=>keys.has(String(key))&&available&&canDelete(live(),target)&&live().transport.remove?'enabled' as const:'disabled' as const,
      createChildActionState:()=> 'disabled' as const,
      viewActionState:(key:unknown)=>keys.has(String(key))?'enabled' as const:'disabled' as const}
    contexts.set(queryResult,{view,rows:selected.rows.map(row=>({...row})),target,primaryKey,output:selected.output,baseline:selected.baseline===null?null:{text:selected.baseline.text,revision:selected.baseline.revision}});return queryResult
  }
  const sameBaseline=(snapshot:FileResourceSnapshot|null,baseline:FileResourceSnapshot|null):boolean=>{
    if(snapshot===null||baseline===null)return false
    return snapshot.text===baseline.text&&snapshot.revision===baseline.revision
  }
  const receiptResult=(input:Readonly<{
    origin:FileResourceQueryContext
    rows:readonly DataRow[]
    baseline:FileResourceSnapshot|null
  }>)=>{
    const {origin}=input
    const selected=DataViewLocalQuery.select({rows:input.rows,fields:origin.output,primaryKeys:[origin.primaryKey],params:{page:1,allPages:true,treeMode:'flat'}})
    return result(origin.view,{...selected,primaryKey:origin.primaryKey,baseline:input.baseline},origin.target)
  }
  const source:DataViewSourceAdapter={
    views:view=>{const currentTarget=targetFor(view);return view.dataTable?.viewList.filter(candidate=>{
      try{return targetIdentity(targets.get(candidate)??current.options.target(candidate))===targetIdentity(currentTarget)}catch{return false}
    })??[]},
    preview:async view=>{const bound=current,target=targetFor(view,bound);assertCurrent(view,target,bound);const snapshot=await bound.options.transport.read(target);assertCurrent(view,target,bound)
      if(snapshot===null)throw new Error('FILE_RESOURCE_MISSING: 来源文件不存在')
      return {version:snapshot.revision,content:snapshot.text}},
    adopt:async(view,snapshot,hooks)=>{const bound=current,target=targetFor(view,bound);assertCurrent(view,target,bound);assertWritable(bound.options,target)
      const remote=await bound.options.transport.read(target);assertCurrent(view,target,bound);hooks.assertCurrent()
      if(remote?.text !== snapshot.content||remote.revision!==snapshot.version)throw new Error('FILE_RESOURCE_SOURCE_CONFLICT: 来源文件已变化')
      hooks.beforeApply()},
    get history(){return current.history},
    verifyWriteAttempt:async(view,hooks)=>{
      const bound=current,target=targetFor(view,bound),state=stateFor(view),attempt=state.pending.get(target.key)
      if(!attempt)return {state:'idle',text:null,message:null}
      const originalTarget=attempt.operation==='delete'?attempt.target:target
      hooks.assertCurrent();assertCurrent(view,originalTarget,bound)
      const remote=await bound.options.transport.read(attempt.target);hooks.assertCurrent();assertCurrent(view,originalTarget,bound)
      if(state.pending.get(target.key)!==attempt)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交已接纳或替换')
      if(attempt.state==='confirmed'&&(attempt.operation==='delete'?remote!==null:!matchesWrite(attempt,remote))){
        return {state:'unknown',text:attempt.operation==='write'?attempt.text:null,message:'原提交已确认，但来源随后变化'}
      }
      const expected=attempt.operation==='write'?attempt.text:null
      if(isFileResourceReadbackConfirmed(expected,remote)){
        if(attempt.operation==='write')confirmWriteProjection(view,confirmedWrite(attempt,remote),bound)
        else verifiedDeletes.set(view,{attempt:confirmFileDeletion(state,attempt),binding:bound})
        return {state:'confirmed',text:expected,message:null}
      }
      const baselineUnchanged=sameBaseline(remote,attempt.baseline)
      const retry=bound.options.transport.retryEquivalentWrite
      const retryable=attempt.operation==='write'&&attempt.baseline!==null&&baselineUnchanged&&retry!==undefined
      return {state:'unknown',text:expected,message:baselineUnchanged?'当前仍是写前基线，不能证明原请求未应用':'远端文件与原提交及原基线均不一致',
        ...(retryable?{retryable:true as const}:{})}
    },
    retryWriteAttempt:async(view,hooks)=>{
      const bound=current,target=targetFor(view,bound),state=stateFor(view),attempt=state.pending.get(target.key)
      if(attempt?.state!=='unknown'||attempt.operation!=='write'||attempt.baseline===null){
        throw new Error('FILE_RESOURCE_RETRY_UNAVAILABLE: 仅未知的工作文件替换可补偿')
      }
      const retry=bound.options.transport.retryEquivalentWrite
      if(!retry)throw new Error('FILE_RESOURCE_RETRY_UNSUPPORTED: 当前文件来源未声明同内容补偿能力')
      const baseline=attempt.baseline
      hooks.assertCurrent();assertCurrent(view,target,bound)
      assertWritable(bound.options,target)
      const before=await bound.options.transport.read(attempt.target);hooks.assertCurrent();assertCurrent(view,attempt.target,bound)
      if(state.pending.get(target.key)!==attempt)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交已接纳或替换')
      if(matchesWrite(attempt,before)){
        confirmWriteProjection(view,confirmedWrite(attempt,before),bound)
        return {state:'confirmed',text:attempt.text,message:null}
      }
      if(!sameBaseline(before,baseline)){
        return {state:'unknown',text:attempt.text,message:'远端文件与原提交及原基线均不一致'}
      }
      const captured=attempt
      try{
        await retry({target:captured.target,text:captured.text,baseline})
        hooks.assertCurrent();assertCurrent(view,captured.target,bound)
        const remote=await bound.options.transport.read(captured.target);hooks.assertCurrent();assertCurrent(view,captured.target,bound)
        if(state.pending.get(target.key)!==captured)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交已接纳或替换')
        if(!matchesWrite(captured,remote))throw new Error('FILE_RESOURCE_READBACK: 补偿写入回读不一致')
        confirmWriteProjection(view,confirmedWrite(captured,remote),bound)
        return {state:'confirmed',text:captured.text,message:null}
      }catch(error){
        if(state.pending.get(target.key)===captured){
          state.pending.set(target.key,{...captured,state:'unknown',message:errorMessage(error)})
        }
        throw error
      }
    },
    acknowledgeWriteAttempt:view=>{
      const target=targetFor(view),state=stateFor(view),attempt=state.pending.get(target.key)
      const owner=state.owners.get(target.key)
      if(attempt?.state==='confirmed'&&(!owner||owner.view.destroyed)){
        if(attempt.operation==='delete'){
          const proof=verifiedDeletes.get(view),bound=current
          if(proof?.attempt!==attempt||proof.binding!==bound)return
          assertCurrent(view,attempt.target,bound)
          if(state.pending.get(target.key)!==attempt)return
        }
        state.pending.delete(target.key);state.owners.delete(target.key)
        verifiedDeletes.delete(view)
      }
    },
  }
  const saveFile=async(command:SaveCommand,verifyOnly=false):Promise<SaveReceipt[]>=>{
      // One generation for the whole command: a rebind between changes stops later changes before any I/O.
      const bound=current,{options}=bound,transport=options.transport
      const receipts:SaveReceipt[]=[]
      /** After dispatch: only the dispatching binding may prove the result; a later rebind keeps the proven confirmation undelivered. */
      const readBackWrite=async(input:Readonly<{view:DataView;target:FileResourceTarget;baseline:FileResourceSnapshot|null;text:string;mismatch:string}>):Promise<FileResourceSnapshot>=>{
        const {view,target,baseline,text}=input,state=stateFor(view)
        const confirmed=await (async()=>{
          try{command.assertDispatchCurrent?.();const readback=await transport.read(target);assertScope(view,target,bound)
            if(readback?.text!==text)throw new Error(input.mismatch)
            return readback
          }catch(error){state.pending.set(target.key,{target,operation:'write',baseline,text,state:'unknown',message:errorMessage(error),projectionNotified:false});throw error}
        })()
        const attempt:ConfirmedWrite={target,operation:'write',baseline,text,state:'confirmed',revision:confirmed.revision,message:null,projectionNotified:false}
        state.pending.set(target.key,attempt)
        assertBinding(bound)
        confirmWriteProjection(view,attempt,bound)
        return confirmed
      }
      const dispatchWrite=async(input:Readonly<{view:DataView;target:FileResourceTarget;baseline:FileResourceSnapshot|null;text:string;mismatch:string}>):Promise<FileResourceSnapshot>=>{
        const {target,text,baseline}=input,state=stateFor(input.view)
        command.assertDispatchCurrent?.()
        command.assertNewWriteCurrent?.()
        assertWritable(options,target)
        if(baseline===null&&!canCreate(options,target))throw new Error('FILE_RESOURCE_READ_ONLY: 文件来源不允许新增')
        assertCurrent(input.view,target,bound)
        try{await transport.write({target,text,baseline})}
        catch(error){
          if(transport.isUnknown(error))state.pending.set(target.key,
            {target,operation:'write',baseline,text,state:'unknown',message:errorMessage(error),projectionNotified:false})
          throw error
        }
        return readBackWrite(input)
      }
      const recoverWrite=async(input:Readonly<{
        view:DataView
        target:FileResourceTarget
        prior:PendingWrite
        baselineUnchanged:(snapshot:FileResourceSnapshot|null)=>boolean
        unresolved:string
        conflict:string
      }>):Promise<FileResourceSnapshot>=>{
        const {view,target,prior}=input
        const state=stateFor(view)
        command.assertDispatchCurrent?.()
        if(state.pending.get(target.key)!==prior)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交核验状态已变化')
        const remote=await transport.read(prior.target);assertCurrent(view,target,bound)
        command.assertDispatchCurrent?.()
        if(state.pending.get(target.key)!==prior)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交核验状态已变化')
        if(remote&&matchesWrite(prior,remote)){
          confirmWriteProjection(view,confirmedWrite(prior,remote),bound)
          return remote
        }
        if(prior.state==='confirmed')throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 原文件已确认，但来源随后变化')
        if(input.baselineUnchanged(remote))throw new Error(input.unresolved)
        throw new Error(input.conflict)
      }
      for(const change of command.changes){
        const context=contexts.get(change.context),original=context?.rows[0]
        const added=change.changes.added??[],changed=change.changes.changed??[],deleted=change.changes.deleted??[]
        const operationCount=Number(added.length>0)+Number(changed.length>0)+Number(deleted.length>0)
        if(!context||operationCount!==1||added.length+changed.length+deleted.length!==1){throw new Error('FILE_RESOURCE_CHANGE: 每次文件资源保存只允许一个新增、更新或删除行')}
        const {view,target}=context,state=stateFor(view)
        const assertAcceptance=()=>{
          if(verifyOnly)command.assertDispatchCurrent?.()
          assertCurrent(view,target,bound)
        }
        assertCurrent(view,target,bound)
        if(!deleted.length)assertWritable(options,target)
        if(state.saving.has(target.key))throw new Error('FILE_RESOURCE_SAVE_PENDING: 文件目标正在提交')
        if(verifyOnly)command.assertDispatchCurrent?.()
        const owner=state.owners.get(target.key)
        const prior=state.pending.get(target.key)
        if(verifyOnly&&(!prior||owner?.context!==change.context||owner.view!==view
          ||prior.operation==='write'&&(added[0]??changed[0])?.[options.contentField]!==prior.text)){
          throw new Error('FILE_RESOURCE_VERIFY_STALE: 缺少与原查询及内容一致的待核验提交')
        }
        if(prior&&owner&&!owner.view.destroyed&&owner.context!==change.context)throw new Error('FILE_RESOURCE_SAVE_OWNER: 原文件提交须由原查询上下文接纳')
        if(!prior)state.owners.set(target.key,{view,context:change.context})
        state.saving.add(target.key)
        try{
        let confirmedSnapshot:FileResourceSnapshot|null=null
        if(added.length){
          const submitted=added[0]
          const writeText=submitted?.[options.contentField]
          if(!canCreate(options,target))throw new Error('FILE_RESOURCE_READ_ONLY: 文件来源不允许新增')
          if(!submitted||context.rows.length!==0||submitted[view.primaryKey]!==target.key||typeof writeText!=='string'
            ||Object.entries(target.fields).some(([field,value])=>context.output.has(field)&&!Object.is(submitted[field],value)))throw new Error('FILE_RESOURCE_SCOPE: 文件新增身份或内容无效')
          if(prior){
            if(prior.operation!=='write')throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 原文件提交与当前新增操作不一致')
            confirmedSnapshot=await recoverWrite({view,target,prior,
              baselineUnchanged:remote=>remote===null,
              unresolved:'FILE_RESOURCE_UNRESOLVED: 尚未读到原新增文件，不能证明原请求未应用',
              conflict:'FILE_RESOURCE_UNKNOWN_CONFLICT: 远端文件与原提交及空基线均不一致'})
          }else{
            const baseline=await transport.read(target);assertCurrent(view,target,bound)
            if(baseline!==null)throw new Error('FILE_RESOURCE_CONFLICT: 新增目标文件已存在')
            confirmedSnapshot=await dispatchWrite({view,target,baseline:null,text:writeText,mismatch:'FILE_RESOURCE_READBACK: 文件新增回读不一致'})
          }
          const saved=confirmedSnapshot
          assertCurrent(view,target,bound)
          const receiptText=prior?.operation==='write'?prior.text:writeText
          if(saved.text!==receiptText)throw new Error('FILE_RESOURCE_RECEIPT: 文件新增回执无法确认')
          const snapshotFields=formalSnapshotFields(view,saved.fields)
          const accepted=Object.fromEntries(Object.entries({...submitted,...snapshotFields,[options.contentField]:receiptText,
            ...(options.revisionField?{[options.revisionField]:saved.revision??''}:{})}).filter(([field])=>context.output.has(field)))
          state.owners.set(target.key,{view,context:change.context})
          receipts.push({metaName:change.identity.metaName,added:[accepted],changed:[],deleted:[],changedFields:[],
            deferredAddedFields:[[...(prior?.operation==='write'?[options.contentField]:[])]],
            context:receiptResult({origin:context,rows:[accepted],baseline:saved}),assertAcceptance})
          continue
        }
        if(changed.length){
          const submitted=changed[0]
          const writeText=submitted?.[options.contentField]
          if(!submitted||!original||submitted[view.primaryKey]!==original[view.primaryKey]||typeof writeText!=='string')throw new Error('FILE_RESOURCE_SCOPE: 文件更新行身份或内容无效')
          if(prior){
            if(prior.operation!=='write')throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 原文件提交与当前更新操作不一致')
            confirmedSnapshot=await recoverWrite({view,target,prior,
              baselineUnchanged:remote=>sameBaseline(remote,prior.baseline),
              unresolved:'FILE_RESOURCE_UNRESOLVED: 当前仍是写前基线，不能证明原请求未应用',
              conflict:'FILE_RESOURCE_UNKNOWN_CONFLICT: 远端文件与原提交及原基线均不一致'})
          }else{
            const baseline=await transport.read(target);assertCurrent(view,target,bound)
            if(!sameBaseline(baseline,context.baseline))throw new Error('FILE_RESOURCE_CONFLICT: 远端文件已不同于DataView查询基线')
            confirmedSnapshot=await dispatchWrite({view,target,baseline,text:writeText,mismatch:'FILE_RESOURCE_READBACK: 文件保存回读不一致'})
          }
          const saved=confirmedSnapshot
          assertCurrent(view,target,bound)
          const receiptText=prior?.operation==='write'?prior.text:writeText
          if(saved.text!==receiptText)throw new Error('FILE_RESOURCE_RECEIPT: 文件保存回执无法确认')
          const snapshotFields=formalSnapshotFields(view,saved.fields)
          const accepted=Object.fromEntries(Object.entries({...submitted,...snapshotFields,[options.contentField]:receiptText,
            ...(options.revisionField?{[options.revisionField]:saved.revision??''}:{})}).filter(([field])=>context.output.has(field)))
          state.owners.set(target.key,{view,context:change.context})
          receipts.push({metaName:change.identity.metaName,added:[],changed:[accepted],deleted:[],
            changedFields:[[options.contentField,...(options.revisionField?[options.revisionField]:[]),...Object.keys(snapshotFields)]
              .filter(field=>context.output.has(field))],
            deferredChangedFields:[[...(prior?.operation==='write'?[options.contentField]:[])]],
            context:receiptResult({origin:context,rows:[accepted],baseline:saved}),
            assertAcceptance})
          continue
        }
        const submitted=deleted[0]
        if(!canDelete(options,target))throw new Error('FILE_RESOURCE_READ_ONLY: 文件目标只读')
        const remove=transport.remove
        if(!submitted||!original||!remove||submitted[view.primaryKey]!==original[view.primaryKey])throw new Error('FILE_RESOURCE_DELETE_UNSUPPORTED: 来源不支持或无法确认目标文件行删除')
        if(prior){
          if(prior.operation!=='delete')throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 原文件提交与当前删除操作不一致')
          assertCurrent(view,prior.target,bound)
          command.assertDispatchCurrent?.()
          if(state.pending.get(target.key)!==prior)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交核验状态已变化')
          const remote=await transport.read(prior.target);assertCurrent(view,prior.target,bound)
          command.assertDispatchCurrent?.()
            if(state.pending.get(target.key)!==prior)throw new Error('FILE_RESOURCE_VERIFY_STALE: 原文件提交核验状态已变化')
          if(remote===null){confirmFileDeletion(state,prior)}
          else if(prior.state==='confirmed')throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 原删除已确认，但来源随后变化')
          else if(sameBaseline(remote,prior.baseline))throw new Error('FILE_RESOURCE_UNRESOLVED: 当前仍是删除前基线，不能证明原请求未应用')
          else throw new Error('FILE_RESOURCE_UNKNOWN_CONFLICT: 远端文件与删除前来源均不一致')
        }else{
          const baseline=await transport.read(target);assertCurrent(view,target,bound)
          if(!sameBaseline(baseline,context.baseline)||!baseline)throw new Error('FILE_RESOURCE_CONFLICT: 远端文件已不同于DataView删除基线')
          if(target.historyScope!==undefined){
            for(const pending of pendingHistoryTargets(state)){
              if(pending.historyScope===target.historyScope)throw new Error('FILE_RESOURCE_HISTORY_PENDING: 文件范围内的快照仍在提交或待核')
            }
          }
          command.assertDispatchCurrent?.()
          command.assertNewWriteCurrent?.()
          if(!canDelete(options,target))throw new Error('FILE_RESOURCE_READ_ONLY: 文件目标只读')
          assertCurrent(view,target,bound)
          state.removing.set(target.key,target)
          const attempt:PendingDelete={target,operation:'delete',baseline,origin:change,state:'unknown',message:null}
          try{await remove.call(transport,{target,baseline})}
          catch(error){if(transport.isUnknown(error))state.pending.set(target.key,{...attempt,message:errorMessage(error)});throw error}
          try{command.assertDispatchCurrent?.();const readback=await transport.read(target);assertScope(view,target,bound)
            if(readback!==null)throw new Error('FILE_RESOURCE_READBACK: 文件删除回读仍存在')
          }catch(error){state.pending.set(target.key,{...attempt,message:errorMessage(error)});throw error}
          confirmFileDeletion(state,attempt)
          assertBinding(bound)
        }
        state.owners.set(target.key,{view,context:change.context})
        receipts.push({metaName:change.identity.metaName,added:[],changed:[],deleted:[submitted],changedFields:[],
          context:receiptResult({origin:context,rows:[],baseline:null}),assertAcceptance})
        }finally{state.removing.delete(target.key);state.saving.delete(target.key);if(!state.pending.has(target.key))state.owners.delete(target.key)}
      }
      return receipts
  }
  const executor:Executor={localAggregates:false,saveIndependently:true,source,
    executeQuery:async(currentView,params:QueryParams)=>{
      const bound=current,{options}=bound
      const primaryKey=currentView.primaryKey,fields=new Set(currentView.columns.filter(column=>!column.computeExpression&&column.name!=='_pk').map(column=>column.name))
      const captured=DataViewLocalQuery.captureParams({fields,primaryKeys:[primaryKey],params})
      const target=targetFor(currentView,bound);assertCurrent(currentView,target,bound)
      const snapshot=await options.transport.read(target);assertCurrent(currentView,target,bound)
      if(currentView.primaryKey!==primaryKey)throw new Error('FILE_RESOURCE_QUERY_IDENTITY: 本次查询主键已变化')
      const revisionField=options.revisionField
      const rows:DataRow[]=snapshot===null?[]:[{...target.fields,...snapshot.fields,[primaryKey]:target.key,[options.contentField]:snapshot.text,
        ...(revisionField?{[revisionField]:snapshot.revision??''}:{})}]
      const selected=DataViewLocalQuery.select({rows,fields,primaryKeys:[primaryKey],params:captured})
      return result(currentView,{...selected,primaryKey,baseline:snapshot},target)
    },
    save:saveFile,
    verifyPendingSave:command=>saveFile(command,true),
    hasUnconfirmedSave:context=>{const captured=contexts.get(context);if(!captured)return false
      const state=stateFor(captured.view),owner=state.owners.get(captured.target.key)
      return state.pending.has(captured.target.key)&&(!owner||owner.view.destroyed||owner.context===context)},
    acknowledgeSave:context=>{
      const captured=contexts.get(context)
      if(captured){const state=stateFor(captured.view),owner=state.owners.get(captured.target.key)
        if(state.pending.get(captured.target.key)?.state==='confirmed'&&owner?.context===context){state.pending.delete(captured.target.key);state.owners.delete(captured.target.key)}}
      return undefined
    },
  }
  const update=(next:BindFileResourceAdapterOptions,view:DataView)=>{
    const before=current,{options}=before
    view.assertCanBindQueryExecutor(executor,{resource:{resourceType:'file',resourceId}})
    if(next.resourceId!==resourceId||next.contentField!==options.contentField||next.revisionField!==options.revisionField){
      throw new Error('FILE_RESOURCE_IDENTITY: DataView 已绑定另一资源或字段合同')
    }
    assertCurrent(view,undefined,before)
    if(targetIdentity(next.target(view))!==targetSignatures.get(view))throw new Error('FILE_RESOURCE_IDENTITY: DataView 已绑定另一文件目标')
    next.assertCurrent?.(targetFor(view,before))
    assertFileViewBinding(view,executor,next)
    assertBinding(before)
    current=bindingFor(next)
  }
  return {executor,update,lockTarget:view=>{targetFor(view);assertCurrent(view,undefined,current)},
    verifyDetachedDelete:async(view,target)=>{
      const bound=current,state=stateFor(view)
      assertCurrent(view,target,bound)
      const attempt=state.pending.get(target.key)
      if(attempt?.operation!=='delete'||attempt.target!==target||state.owners.get(target.key)?.view.destroyed!==true)return false
      const verification=await view.verifySourceWriteAttempt()
      assertCurrent(view,target,bound)
      const proof=verifiedDeletes.get(view)
      return verification.state==='confirmed'&&proof?.binding===bound&&proof.attempt.origin===attempt.origin
        &&state.pending.get(target.key)===proof.attempt
    },
  }
}

/** Creates the shared DataView executor for a declared file resource table, including named query clones. */
export function createFileResourceAdapterExecutor(options:BindFileResourceAdapterOptions):Parameters<DataView['bindQueryExecutor']>[0]{
  return createFileResourceEngine(options).executor
}

/** Binds an already identified DataView immediately; a different target requires a new DataView. */
export function bindFileResourceAdapter(view:DataView,options:BindFileResourceAdapterOptions):void{
  const existing=fileResourceBindings.get(view)
  if(existing){existing.update(options,view);return}
  const engine=createFileResourceEngine(options,view)
  assertFileViewBinding(view,engine.executor,options)
  view.bindQueryExecutor(engine.executor,{resource:{resourceType:'file',resourceId:options.resourceId}})
  assertFileViewBinding(view,engine.executor,options)
  fileResourceBindings.set(view,engine)
}

export {bindFileDirectoryQueryAdapter} from './file-resource/directory'

type ConfirmedWrite=PendingWrite & {readonly state:'confirmed'}
function matchesWrite(attempt:PendingWrite,remote:FileResourceSnapshot|null):boolean{
  return remote?.text===attempt.text&&(attempt.state==='unknown'||remote.revision===attempt.revision)
}
function confirmedWrite(attempt:PendingWrite,remote:FileResourceSnapshot|null):ConfirmedWrite{
  if(!remote||!matchesWrite(attempt,remote))throw new Error('FILE_RESOURCE_READBACK: 文件内容或版本不一致')
  return {...attempt,state:'confirmed',revision:remote.revision}
}
