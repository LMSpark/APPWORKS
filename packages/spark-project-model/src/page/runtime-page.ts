/**
 * @module @spark-appworks/spark-project-model:page/runtime-page
 * 职责：每次页面调用的数据装配与生命周期。
 * 边界：实例身份固定，数据集独占，代次失效必须销毁。
 * AI用途：装配明确场景、物化绑定及刷新干净实例。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { deepClone, isRecord, Logger } from '@spark-appworks/spark-utils'
import { SparkData, hasDetachedCreateDrafts, isDataViewKey, visitSparkNodeDataViewBindings, type DataSet, type DataView, type DataViewKey, type DataViewQueryContext } from '@spark-appworks/spark-data'
import {inputScenario, resolveNodeInputs, type NodeInputs} from './node-inputs'
import type { PageTool, PageToolDefinition } from './page-tool'
import { PageContentRuntime, notifyContentObservers } from './content/runtime-content'

const logger=Logger('PageRuntime')

/** 登记已失效，单个外部监听的清理异常不能中断其他草稿和数据集的释放。 */
function detachDirtySource(unsubscribe:()=>void):void {
  try { unsubscribe() }
  catch { logger.warn('页面外部草稿监听解除失败，原通知已失效') }
}

/** 按本次声明空间 ID 分组的业务查询输入；空间参数名称保留原样。 */
type PageScenarioInputs = Readonly<Record<string, DataViewQueryContext>>
/** 按完整视图键定向的查询条件；键必须是 DataViewKey。 */
type PageViewInputs = Readonly<Partial<Record<DataViewKey, DataViewQueryContext>>>
/** 本次页面装载来源的模式。设计使用工作稿，预览标明临时修订，发布运行须核对发布引用。 */
export type PageRuntimeMode = 'design' | 'preview' | 'published'
/** Immutable source identity for one complete runtime configuration. */
export type PageRuntimeSource = Readonly<{
  /** 区分本次调用加载内容的方式。 */
  mode: PageRuntimeMode
  /** 本次运行所依据的来源修订。 */
  sourceRevision: string
  /** 定位经过核对的发布版本。 */
  publicationRef: string | null
  /** 当前调用明确声明的数据场景集合。 */
  scenarioIds: readonly string[]
}>
/** 一次页面调用的工具、明确场景列表及真实装配回调；局部绑定仅使用显式主场景。 */
export type PageRuntimeOptions = {
  /** 三文件工具；与系统页pageId二选一。 */
  tool?: PageTool
  /** 已注册Vue系统页的稳定身份；无三文件工具，仍复用同一数据运行链。 */
  pageId?: string
  /** 当前调用明确声明的数据场景集合。 */
  scenarioIds: readonly string[]
  /** 已声明但由业务工作区显式按需装配的空间；不影响未配置此项的原装载行为。 */
  deferredScenarioIds?: readonly string[]
  /** 允许省略场景前缀的显式主场景。 */
  mainScenarioId?: string
  /** 按已声明空间 ID 提供 JSON 业务输入，覆盖该空间各视图的同名 queryContext。 */
  scenarioInputs?: PageScenarioInputs
  /** 宿主按 scenarioId@modelName@viewId 定向传入的查询条件，禁止覆盖场景共用参数。 */
  viewInputs?: PageViewInputs
  /** 页面显式声明的可选区块完整视图键。仅允许目标缺失，不放宽实参和场景校验。 */
  optionalViewKeys?: readonly DataViewKey[]
  /** 当前节点的输入声明及宿主传递的调用实参。 */
  nodeInputs?: NodeInputs
  /** 本次页面调用的独立身份，隔离同页多次打开。 */
  instanceId?: string
  /** Static design/preview source. Published routes resolve the source before loading any file. */
  source?: PageRuntimeSource
  /** Resolves a published source atomically before tool or scenario materialization. */
  resolveSource?: () => Promise<PageRuntimeSource>
  /** 为本次调用返回独占的场景实例。装配失败或来源复核被拒绝时由运行实例回收。 */
  loadScenario: (scenarioId: string) => Promise<DataSet>
  /** 仅对本代次独占的场景同步绑定宿主查询守卫，失败由页面调用回收。 */
  bindScenarioGuard?: (dataSet: DataSet, generation: number) => void
  /** 已发布配置页须先确定来源和复核能力，再读取同一工具的文件。 */
  loadTool?: () => Promise<PageTool>
  /** 已发布配置页必填。整组场景装配后、交付前复核本次调用的正式来源。 */
  verifyLoad?: () => Promise<void>
}
/** 不可变调用身份快照，重载保持 instanceId，场景身份不能取默认首空间。 */
export type PageRuntimeCall = Readonly<{
  /** 本次页面调用的独立身份，隔离同页多次打开。 */
  instanceId: string;
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  pageId: string;
  /** 当前调用明确声明的数据场景集合。 */
  scenarioIds: readonly string[];
  /** 允许省略场景前缀的显式主场景。 */
  mainScenarioId?: string;
  /** 本次调用固定的按需空间身份，必须属于scenarioIds。 */
  deferredScenarioIds?: readonly string[];
  /** 深冻结的调用输入快照；不包含数据权限，reload 保持原值。 */
  scenarioInputs?: PageScenarioInputs
  /** 本次装配允许独立缺失的视图，不由参数是否必填推断。 */
  optionalViewKeys?: readonly DataViewKey[]
  /** 本次调用的不可变命名视图条件，按需装配及重载沿用同一快照。 */
  viewInputs?: PageViewInputs
  /** 按节点声明核对后的页面参数，不自动广播给数据视图。 */
  pageInputs?: DataViewQueryContext }>
/** 页面外部编辑源提供的未保存标记和订阅解除函数，供实例汇总离开前的待处理状态。 */
type ExternalDirtySource = Readonly<{
  /** 检查当前内容是否含尚未确认的修改。 */
  isDirty: boolean;
  /** 订阅本实例的变更通知。 */
  subscribe(listener: () => void): () => void
}>
/** 一次页面调用拥有自身数据空间、代次和销毁边界；工具定义不持业务数据。 */
export class PageRuntime {
  // 每个运行数据集仅能交付一次。弱引用不延长页面生命周期，不按场景名或行键合并。
  static readonly #claimed = new WeakSet<DataSet>()
  readonly #bindScenarioGuard: PageRuntimeOptions['bindScenarioGuard']
  readonly #tool: PageTool | undefined
  /** 三文件工具定义；原生系统页不伪造工具，读取时明确拒绝。 */
  get tool(): PageTool {
    if (!this.#tool) throw new Error('原生系统页没有三文件工具')
    return this.#tool
  }
  static #snapshotSource(source:PageRuntimeSource,scenarioIds:readonly string[]):PageRuntimeSource {
    if(!['design','preview','published'].includes(source.mode)
      ||typeof source.sourceRevision!=='string'||!source.sourceRevision.trim()
      ||source.scenarioIds.length!==scenarioIds.length
      ||new Set(source.scenarioIds).size!==source.scenarioIds.length
      ||source.scenarioIds.some(id=>!scenarioIds.includes(id))){
      throw new Error('PAGE_RUNTIME_SOURCE_CONTRACT: 页面运行来源身份与场景集合不一致')
    }
    if(source.mode==='published'){
      if(typeof source.publicationRef!=='string'||!source.publicationRef.trim()
        ||source.publicationRef!==source.publicationRef.trim())throw new Error('PAGE_RUNTIME_PUBLICATION_REQUIRED: 发布运行缺少 publicationRef')
    }else if(source.publicationRef!==null)throw new Error('PAGE_RUNTIME_SOURCE_CONFLICT: 非发布运行不能携带 publicationRef')
    assertSourceRevision(source)
    return Object.freeze({mode:source.mode,sourceRevision:source.sourceRevision,publicationRef:source.publicationRef,
      scenarioIds:Object.freeze([...source.scenarioIds])})
  }
  /** 本次调用绑定的工具、实例与场景。 */
  readonly call: PageRuntimeCall
  #source: PageRuntimeSource | undefined
  readonly #resolveSource: PageRuntimeOptions['resolveSource']
  readonly #loadScenario: PageRuntimeOptions['loadScenario']
  readonly #loadTool: PageRuntimeOptions['loadTool']
  readonly #verifyLoad: PageRuntimeOptions['verifyLoad']
  readonly #dataSets = new Map<string,DataSet>()
  readonly #scenarioLoading = new Map<string,Promise<DataSet>>()
  readonly #scenarioLoadedListeners = new Set<(dataSet:DataSet)=>void>()
  readonly #content = new Map<string,PageContentRuntime>()
  readonly #contentListeners = new Set<() => void>()
  readonly #externalDirtySources = new Map<string, { source: ExternalDirtySource; unsubscribe: () => void; token: symbol }>()
  #generation = 0
  #destroyed = false
  #loaded = false
  #configPending = false
  #loading: Promise<void> | undefined
  /** 创建独立调用 owner，验证场景身份；DataSet 在 load 后归此实例销毁。 */
  constructor(options:PageRuntimeOptions) {
    if ((options.tool !== undefined) === (options.pageId !== undefined)) throw new Error('页面工具与系统页pageId必须二选一')
    const pageId = options.tool?.pageId ?? options.pageId?.trim()
    if (!pageId || options.pageId !== undefined && pageId !== options.pageId) throw new Error('系统页缺少有效pageId')
    if (!options.tool && options.loadTool) throw new Error('系统页不能加载三文件工具')
    const ids=options.scenarioIds.map(id=>id.trim())
    if(ids.some(id=>!id || id.includes('@') || id.startsWith('#')) || new Set(ids).size!==ids.length)throw new Error('页面调用场景身份非法或重复')
    const {mainScenarioId,optionalViewKeys,deferredScenarioIds:deferred,scenarioInputs:sharedInputs}=options
    if(mainScenarioId && !ids.includes(mainScenarioId))throw new Error('主场景不属于本次调用')
    const optional=optionalViewKeys===undefined ? undefined : snapshotOptionalViews(optionalViewKeys,ids)
    if(deferred && (new Set(deferred).size!==deferred.length || deferred.some(id=>!ids.includes(id))))throw new Error('延后装配空间身份未声明或重复')
    const scenarioInputs=sharedInputs===undefined ? undefined : PageRuntime.#snapshotInputs(sharedInputs)
    if(scenarioInputs && Object.keys(scenarioInputs).some(id=>!ids.includes(id)))throw new Error('scenarioInputs 引用了未声明的场景')
    if(options.source && options.resolveSource)throw new Error('页面运行来源不能同时使用静态配置和异步解析')
    const source=options.source ?? {mode:'design' as const,sourceRevision:'working',publicationRef:null,scenarioIds:ids}
    if(!options.resolveSource) this.#source=PageRuntime.#snapshotSource(source,ids)
    this.#bindScenarioGuard=options.bindScenarioGuard
    this.#tool=options.tool;this.#loadScenario=options.loadScenario;this.#loadTool=options.loadTool
    this.#resolveSource=options.resolveSource;this.#verifyLoad=options.verifyLoad
    const {viewInputs:requestedViews,nodeInputs:inputs}=options
    const direct=requestedViews===undefined ? undefined : PageRuntime.#snapshotViewInputs(requestedViews)
    const resolved=inputs===undefined ? undefined : resolveNodeInputs(PageRuntime.#copyInput(inputs,new Set(),'nodeInputs'),ids,{shared:scenarioInputs,views:direct})
    const viewInputs=resolved?.views??direct
    for(const [key,values] of Object.entries(viewInputs??{})){
      if(!values)continue
      if(!isDataViewKey(key))throw new Error(`viewInputs 必须使用完整视图键: ${key}`)
      const scope=inputScenario(key,ids)
      const shared=scenarioInputs?.[scope]
      if(shared && Object.keys(values).some(field=>Object.hasOwn(shared,field)))throw new Error(`viewInputs 不能覆盖场景共用输入: ${key}`)
    }
    this.call=Object.freeze({instanceId:options.instanceId ?? crypto.randomUUID(),pageId,scenarioIds:Object.freeze(ids),...(deferred===undefined ? {} : {deferredScenarioIds:Object.freeze([...deferred])}),...(mainScenarioId ? {mainScenarioId} : {}),...(scenarioInputs===undefined ? {} : {scenarioInputs}),
      ...(optional===undefined ? {} : {optionalViewKeys:optional}),
      ...(viewInputs===undefined ? {} : {viewInputs}),...(resolved ? {pageInputs:resolved.page} : {})})
  }
  /** 解析 URL 的单个 scenarioInputs JSON；场景归属由构造本次调用时校验。 */
  static parseScenarioInputs(text:string):PageScenarioInputs {
    let value:unknown
    try { value = parseJsonValue(text) } catch (cause) {
      const repeated = cause instanceof Error && cause.message.startsWith('JSON 字段重复')
      throw new TypeError(repeated ? 'scenarioInputs 存在重复键' : 'scenarioInputs 必须是有效 JSON 对象', {cause})
    }
    return PageRuntime.#snapshotInputs(value)
  }
  static #snapshotInputs(value:unknown,source='scenarioInputs'):PageScenarioInputs {
    const copy=PageRuntime.#copyInput(value,new Set(),source)
    if(!isRecord(copy))throw new TypeError(`${source} 必须提供参数对象`)
    return Object.freeze(Object.fromEntries(Object.entries(copy).map(([id,context])=>{
      if(!isRecord(context) || Object.keys(context).some(name=>!name.trim()))throw new TypeError(`${source}[${JSON.stringify(id)}] 必须是具名参数对象`)
      return [id,context]
    })))
  }
  static #snapshotViewInputs(value:unknown):PageViewInputs {
    const copy=PageRuntime.#snapshotInputs(value,'viewInputs')
    const entries: Array<readonly [DataViewKey, DataViewQueryContext]> = []
    for(const [key,context] of Object.entries(copy)){
      if(!isDataViewKey(key))throw new TypeError(`viewInputs 必须使用完整视图键: ${key}`)
      entries.push([key,context])
    }
    return Object.freeze(Object.fromEntries(entries))
  }
  static #copyInput(value:unknown,ancestors:Set<object>,path:string):unknown {
    if(value===null || typeof value==='string' || typeof value==='boolean')return value
    if(typeof value==='number' && Number.isFinite(value))return value
    if(typeof value!=='object' || ancestors.has(value))throw new TypeError(`${path} 只支持无循环的 JSON 值`)
    const array=Array.isArray(value)
    const prototype:unknown=Object.getPrototypeOf(value)
    if(!array && prototype!==Object.prototype && prototype!==null)throw new TypeError(`${path} 只支持普通 JSON 对象`)
    const descriptors=Object.getOwnPropertyDescriptors(value)
    const keys=Reflect.ownKeys(value)
    if(keys.some(key=>typeof key!=='string' || (!array || key!=='length')
      && (!descriptors[key]?.enumerable || !Object.hasOwn(descriptors[key] ?? {},'value'))))throw new TypeError(`${path} 不支持访问器或非 JSON 属性`)
    ancestors.add(value)
    try {
      if(array){
        if(keys.length!==value.length+1)throw new TypeError(`${path} 数组必须连续且无额外属性`)
        return Object.freeze(Array.from({length:value.length},(_,index)=>{
          if(!Object.hasOwn(value,index))throw new TypeError(`${path} 数组不能有空洞`)
          return PageRuntime.#copyInput(value[index],ancestors,`${path}[${index}]`)
        }))
      }
      return Object.freeze(Object.fromEntries(Object.entries(descriptors).map(([name,descriptor])=>[name,PageRuntime.#copyInput(descriptor.value,ancestors,inputMemberPath(path,name))])))
    } finally { ancestors.delete(value) }
  }
  /** 本次页面调用的独立身份，隔离同页多次打开。 */
  get instanceId():string { return this.call.instanceId }
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  get pageId():string { return this.call.pageId }
  /** 本次实例实际加载的配置来源。 */
  get source():PageRuntimeSource {
    this.#assertAlive()
    if(!this.#source)throw new Error('PAGE_RUNTIME_SOURCE_PENDING: 页面运行来源尚未解析')
    return this.#source
  }
  /** 实例异步加载的轮次，识别过期结果。 */
  get generation():number { return this.#generation }
  /** 标记本次配置是否仍待处理。 */
  get configPending():boolean { return this.#configPending }
  /** 更新本次配置的待处理标记。 */
  markConfigPending():void { this.#assertAlive();this.#configPending=true }
  /** 三文件工具的干净实例允许刷新；系统页由宿主重开完整会话，不能仅重建数据集。 */
  async reload():Promise<void> {
    this.#assertAlive()
    if(!this.#tool)throw new Error('原生系统页须由宿主重新打开完整会话')
    this.assertCanLeave()
    this.#clearExternalDirtySources()
    this.#generation++;this.#loaded=false;this.#loading=undefined
    if(this.#resolveSource)this.#source=undefined
    this.#scenarioLoading.clear();this.#discardStaged()
    for(const content of this.#content.values())content.dispose()
    this.#content.clear()
    for(const ds of this.#dataSets.values())ds.destroy()
    this.#dataSets.clear()
    await this.load()
  }
  /** 指示实例是否已释放。 */
  get destroyed():boolean { return this.#destroyed }
  /** 检查本次调用所需内容是否已装入。 */
  get isLoaded():boolean { return this.#loaded && !this.#destroyed }
  /** 检查当前内容是否含尚未确认的修改。 */
  get isDirty(): boolean { return this.#exitBlock() !== undefined }

  /** 关闭、切域和刷新前检查原调用，禁止把已派发的提交当作可丢弃的草稿。 */
  assertCanLeave(): void {
    const reason = this.#exitBlock()
    if (reason) throw new Error(`PAGE_RUNTIME_DIRTY: ${reason}`)
  }
  #exitBlock(): string | undefined {
    const contents = [...this.#content.values()]
    if (contents.some(item => item.status === 'unknown')) return '内容保存结果待确认，请先核验原提交，勿重复提交'
    let draft = contents.some(item => item.isDirty) || [...this.#externalDirtySources.values()].some(entry => entry.source.isDirty)
    let submitting = contents.some(item => item.status === 'pending'), readback = false
    for (const dataSet of this.#dataSets.values()) {
      for (const table of Object.values(dataSet.tables)) {
        for (const view of Object.values(table.views)) {
          if (view.hasUnconfirmedSave) return '保存结果待确认，请先核验原提交，勿重复提交'
          submitting ||= view.mutating
          readback ||= view.hasPendingSavedRowPermissions
          draft ||= view.dirtyTracking.hasPendingChanges() || view.editingRows.length > 0 || hasDetachedCreateDrafts(view)
        }
      }
    }
    if (submitting) return '页面正在提交，请等待原操作完成'
    if (readback) return '新增行已保存，请先回读原行权限，勿重复提交'
    return draft ? '页面有未保存修改，请保存或明确放弃草稿' : undefined
  }
  /** 接入工具以外的编辑状态变化。 */
  setExternalDirtySource(key:string,source:ExternalDirtySource|null):void {
    this.#assertAlive();if(!key.trim())throw new Error('PAGE_RUNTIME_EXTERNAL_DIRTY_KEY: 配置 owner 身份不能为空')
    const previous=this.#externalDirtySources.get(key)
    if(previous?.source===source)return
    if(previous?.source.isDirty)throw new Error('PAGE_RUNTIME_DIRTY: 不能替换有未保存修改的配置 owner')
    if(source){
      // 订阅成功才替换原守卫。同键重挂同一来源也不能接收上一次的通知。
      const token=Symbol()
      const unsubscribe=source.subscribe(()=>{
        if(this.#externalDirtySources.get(key)?.token===token)notifyContentObservers(this.#contentListeners)
      })
      this.#externalDirtySources.set(key,{source,unsubscribe,token})
    }else this.#externalDirtySources.delete(key)
    if(previous)detachDirtySource(previous.unsubscribe)
    notifyContentObservers(this.#contentListeners)
  }
  #clearExternalDirtySources():void {
    const entries=[...this.#externalDirtySources.values()]
    this.#externalDirtySources.clear()
    for(const entry of entries)detachDirtySource(entry.unsubscribe)
  }
  /** 读取当前实例持有的页面内容。 */
  getContent(key:string):PageContentRuntime { this.#assertAlive();if(!key)throw new Error('页面内容身份不能为空');let content=this.#content.get(key);if(!content){content=new PageContentRuntime();content.subscribe(()=>{notifyContentObservers(this.#contentListeners)});this.#content.set(key,content)}return content }
  /** 订阅本实例的内容变化。 */
  onContentChange(listener:()=>void):()=>void { this.#assertAlive();this.#contentListeners.add(listener);return ()=>this.#contentListeners.delete(listener) }
  /** 装载工具与非延后声明场景；迟到或身份错误的数据集销毁并显式失败。 */
  async load():Promise<void> {
    this.#assertAlive();if(this.isLoaded)return;if(this.#loading)return this.#loading
    const generation=++this.#generation
    const loading=this.#load(generation).finally(()=>{if(this.#loading===loading)this.#loading=undefined})
    this.#loading=loading;return loading
  }
  // 只持有本次首次装配已取得、尚未交付的数据集。失败重试不接收上次迟到的结果。
  #staged: Set<DataSet> | undefined
  #discardStaged():void {
    const staged=this.#staged
    this.#staged=undefined
    if(!staged)return
    for(const ds of staged)ds.destroy()
    staged.clear()
  }
  async #claimScenario(id:string,generation:number,staged?:Set<DataSet>):Promise<DataSet> {
    const ds=await this.#loadScenario(id)
    if(PageRuntime.#claimed.has(ds))throw new Error('页面场景共享了同一个运行数据集，调用身份冲突')
    PageRuntime.#claimed.add(ds)
    try {
      this.#assertGeneration(generation)
      if(staged && this.#staged!==staged)throw new Error('PAGE_RUNTIME_STALE: 页面装配已终止')
      if(ds.scenarioId!==id || ds.destroyed)throw new Error('场景装配返回错误的数据空间身份')
      staged?.add(ds)
      this.#bindScenarioGuard?.(ds,generation)
      return ds
    } catch(error) {staged?.delete(ds);ds.destroy();throw error}
  }
  async #load(generation:number):Promise<void> {
    if(this.#resolveSource){
      const resolved=await this.#resolveSource()
      this.#assertGeneration(generation)
      this.#source=PageRuntime.#snapshotSource(resolved,this.call.scenarioIds)
    }
    if(this.#tool && this.#source?.mode==='published' && typeof this.#verifyLoad!=='function'){
      throw new Error('PAGE_RUNTIME_VERIFIER_REQUIRED: 已发布配置页缺少装配后的来源复核')
    }
    if(this.#loadTool){const tool=await this.#loadTool();this.#assertGeneration(generation);if(tool!==this.tool)throw new Error('页面工具装载身份改变')}
    this.#tool?.toDefinition()
    const ids=this.call.scenarioIds.filter(id=>!this.call.deferredScenarioIds?.includes(id))
    const staged=new Set<DataSet>()
    this.#staged=staged
    try {
      const dataSets=await Promise.all(ids.map(async id=>
        [id,await this.#claimScenario(id,generation,staged)] as const))
      this.#assertGeneration(generation)
      if(this.#verifyLoad){await this.#verifyLoad();this.#assertGeneration(generation)}
      for(const [id,ds] of dataSets){
        if(!id || ds.scenarioId!==id || ds.destroyed)throw new Error('场景装配返回错误的数据空间身份')
        this.#applyScenarioInputs(id,ds);this.#bindPeers(ds)
        this.#assertGeneration(generation)
      }
      for(const [id,ds] of dataSets)this.#dataSets.set(id,ds)
      this.#staged=undefined
      this.#loaded=true;this.#configPending=false
    } catch(error) {
      if(this.#staged===staged)this.#discardStaged()
      throw error
    }
  }
  /**
   * 显式装配已声明的按需空间，并沿同一PageRuntime解析绑定及管理销毁。
   * @param scenarioId 本次调用声明的完整空间身份，不推导首空间或同名资源。
   * @returns 同一代次独占的DataSet；并发读取复用装配，失败可重试，迟到结果销毁。
   */
  async ensureScenarioLoaded(scenarioId:string):Promise<DataSet> {
    this.#assertAlive()
    if(!this.call.scenarioIds.includes(scenarioId))throw new Error(`视图场景未声明: ${scenarioId}`)
    const pageLoading=this.load(),generation=this.#generation
    await pageLoading;this.#assertGeneration(generation)
    const existing=this.#dataSets.get(scenarioId)
    if(existing)return existing
    const pending=this.#scenarioLoading.get(scenarioId)
    if(pending)return pending
    const loading=this.#loadDeferredScenario(scenarioId,generation).finally(()=>{
      if(this.#scenarioLoading.get(scenarioId)===loading)this.#scenarioLoading.delete(scenarioId)
    })
    this.#scenarioLoading.set(scenarioId,loading);return loading
  }
  async #loadDeferredScenario(id:string,generation:number):Promise<DataSet> {
    const ds=await this.#claimScenario(id,generation)
    try {
      this.#assertGeneration(generation)
      this.#applyScenarioInputs(id,ds);this.#bindPeers(ds)
      this.#assertGeneration(generation)
      this.#dataSets.set(id,ds)
    } catch(error) {ds.destroy();throw error}
    for(const listener of this.#scenarioLoadedListeners){
      try{listener(ds)}
      catch{logger.warn('按需场景已装配，但页面场景订阅回调失败')}
      this.#assertGeneration(generation)
    }
    return ds
  }
  /** Observes deferred scenarios after the runtime has registered their identities and peers. */
  onDeferredScenarioLoaded(listener:(dataSet:DataSet)=>void):()=>void {
    this.#assertAlive()
    this.#scenarioLoadedListeners.add(listener)
    return ()=>this.#scenarioLoadedListeners.delete(listener)
  }
  /** 选项来源跨空间只解析本次调用声明且已装配的同伴 DataSet。 */
  #bindPeers(ds:DataSet):void {
    ds.bindPeerDataSets(id=>!this.#destroyed && this.call.scenarioIds.includes(id) ? this.#dataSets.get(id) : undefined)
  }
  // 可选视图按本次数据集固定。晚到的同名视图未接收原参数，不能替代原区块。
  readonly #optionalTargets=new WeakMap<DataSet,Map<DataViewKey,DataView|undefined>>()
  #applyScenarioInputs(id:string,ds:DataSet):void {
    const inputs=this.call.scenarioInputs
    if(inputs && Object.hasOwn(inputs,id))for(const table of Object.values(ds.tables))for(const view of Object.values(table.views)){
      view.queryContext=deepClone({...view.queryContext,...inputs[id]})
    }
    for(const [key,values] of Object.entries(this.call.viewInputs??{})){
      if(!values || !isDataViewKey(key) || SparkData.parseDataViewKey(key)?.scope!==id)continue
      const view=SparkData.resolveDataViewKey(key,ds)
      if(this.call.optionalViewKeys?.includes(key)){
        const targets=this.#optionalTargets.get(ds) ?? new Map<DataViewKey,DataView|undefined>()
        targets.set(key,view)
        this.#optionalTargets.set(ds,targets)
        if(!view)continue
      }
      if(!view)throw new Error(`viewInputs 引用的视图不存在: ${key}`)
      if(Object.keys(values).length)view.queryContext=deepClone({...view.queryContext,...values})
    }
  }
  /** 按已声明的场景标识取得本次调用所属的数据空间。 */
  getDataSet(scenarioId:string):DataSet|undefined { this.#assertAlive();return this.#dataSets.get(scenarioId) }
  /** 按场景、模型名称、视图 ID 解析绑定；局部绑定须声明主场景，模型名称必须唯一。 */
  resolveView(binding:DataViewKey):DataView|undefined {
    this.#assertAlive()
    const descriptor=SparkData.parseDataViewKey(binding)
    const scenarioId=descriptor?.scope ?? this.call.mainScenarioId
    if(!descriptor || !scenarioId)throw new Error('视图绑定必须是 scenarioId@modelName@viewId；本地绑定必须声明主场景')
    if(!this.call.scenarioIds.includes(scenarioId))throw new Error(`视图场景未声明: ${scenarioId}`)
    const dataSet=this.#dataSets.get(scenarioId)
    if(!dataSet)return undefined
    const key=SparkData.buildDataViewKey(descriptor.tableName,descriptor.viewId,scenarioId)
    const view=SparkData.resolveDataViewKey(key,dataSet)
    const targets=this.#optionalTargets.get(dataSet)
    return targets?.has(key) && targets.get(key)!==view ? undefined : view
  }
  /** 复制工具规则并展开局部绑定，引用不存在的视图时失败，不修改原工具。 */
  materialize():PageToolDefinition {
    this.#assertAlive();if(!this.isLoaded)throw new Error('页面运行实例尚未装载')
    const definition=deepClone(this.tool.toDefinition())
    // 显式和继承的行字段都按本次命名视图核对。动态无列视图留待查询后解析。
    const outputs = new Map<DataView, Set<string>>()
    const check = (binding:DataViewKey, field?:string) => {
      const descriptor = SparkData.parseDataViewKey(binding)
      if (!descriptor) throw new Error(`视图绑定必须是 scenarioId@modelName@viewId 或 modelName@viewId`)
      const key = SparkData.buildDataViewKey(descriptor.tableName, descriptor.viewId, descriptor.scope ?? this.call.mainScenarioId)
      const view = this.resolveView(key)
      if (!view) throw new Error(`页面绑定的视图不存在: ${binding}`)
      if (!field) return
      let names = outputs.get(view)
      if (!names) {
        names = new Set(view.columns.map(column => column.name))
        outputs.set(view, names)
      }
      // 数据层自动注入 _pk，单独出现时不能证明动态模型已提供业务列。显式投影仍按输出白名单核对。
      if (!view.fieldProjection.length && view.dataTable?.modelBinding && names.size === 1 && names.has('_pk')) return
      if (!names.has(field.split('.')[0] ?? '')) throw new Error(`${binding} 找不到视图输出字段 ${field}`)
    }
    visitSparkNodeDataViewBindings(definition.rule, (binding, replace, field) => {
      const descriptor=SparkData.parseDataViewKey(binding)
      if(!descriptor)throw new Error('视图绑定必须是 scenarioId@modelName@viewId 或 modelName@viewId')
      if(descriptor.scope===undefined) {
        if(!this.call.mainScenarioId)throw new Error('局部视图绑定必须声明主场景')
        const normalized=SparkData.buildDataViewKey(descriptor.tableName,descriptor.viewId,this.call.mainScenarioId)
        check(normalized,field)
        if(normalized!==binding)replace(normalized)
        return
      }
      check(binding,field)
    },check)
    return definition
  }
  /** 销毁本次调用全部 DataSet，并使尚未完成的装配代次失效。 */
  dispose():void { if(this.#destroyed)return;this.#destroyed=true;this.#loaded=false;this.#generation++;this.#scenarioLoading.clear();this.#scenarioLoadedListeners.clear();this.#discardStaged();this.#clearExternalDirtySources();for(const content of this.#content.values())content.dispose();this.#content.clear();this.#contentListeners.clear();for(const ds of this.#dataSets.values())ds.destroy();this.#dataSets.clear() }
  #assertAlive():void { if(this.#destroyed)throw new Error('PAGE_RUNTIME_DESTROYED: 页面调用已销毁') }
  #assertGeneration(generation:number):void { this.#assertAlive();if(generation!==this.#generation)throw new Error('PAGE_RUNTIME_STALE: 页面调用代次已失效') }
}

/** 页面级工作稿和预览修订不能替代发布版本。共享场景的独立修订由发布清单核验。 */
function assertSourceRevision({mode,sourceRevision}:PageRuntimeSource):void {
  const revision=sourceRevision.trim()
  if(mode==='preview'&&(!sourceRevision.startsWith('preview:')||!sourceRevision.slice('preview:'.length).trim())){
    throw new Error('PAGE_RUNTIME_PREVIEW_SOURCE: 预览必须使用明确临时 sourceRevision')
  }
  if(mode==='published'&&(revision.startsWith('preview:')||revision==='working'||revision.startsWith('working:'))){
    throw new Error('PAGE_RUNTIME_SOURCE_CONFLICT: 发布运行不能使用预览或工作稿版本')
  }
}

/** 节点合同入口沿用声明和实参的诊断前缀，业务键按 JSON 字符串原样引用。 */
function inputMemberPath(path:string,name:string):string {
  if(path==='nodeInputs' && (name==='args'||name==='declarations'))return `${path}.${name}`
  return `${path}[${JSON.stringify(name)}]`
}

/** 可选区块只使用本次已声明的完整视图键。 */
function snapshotOptionalViews(value:unknown,ids:readonly string[]):readonly DataViewKey[] {
  if(!Array.isArray(value))throw new Error('optionalViewKeys 必须是完整视图键数组')
  const keys=new Set<DataViewKey>()
  for(const key of value){
    if(typeof key!=='string'||!isDataViewKey(key)||keys.has(key))throw new Error('optionalViewKeys 视图键无效或重复')
    inputScenario(key,ids,'optionalViewKeys ')
    keys.add(key)
  }
  return Object.freeze([...keys])
}
