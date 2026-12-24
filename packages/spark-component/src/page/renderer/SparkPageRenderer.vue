<!--
@module @spark-appworks/spark-component:page/renderer/SparkPageRenderer
职责：渲染 PageRuntime 物化定义并装载当前调用的场景、脚本和样式。
边界：借用宿主拥有的页面运行实例；卸载只释放渲染资源，最终实例由创建者销毁。
AI用途：接入页面调用渲染或检查多实例隔离、脚本响应更新和资源释放。
-->
<template>
  <div v-if="loading" class="spark-page-loading">
    <slot name="loading">加载中...</slot>
  </div>
  <div v-else-if="error" class="spark-page-error">
    <slot name="error" :error="error">
      <h3>❌ 页面加载失败</h3>
      <p>{{ error }}</p>
    </slot>
  </div>
  <div v-else>
    <p v-if="initializationState === 'failed'" role="alert">页面初始化失败，部分功能暂不可用。</p>
    <p v-if="initializationState === 'interrupted'" role="status">页面初始化已中断。请先核对已发操作并保留未保存的编辑，再关闭并重新打开页面。</p>
    <!-- 动态注入页面样式（自动添加作用域） -->
    <component :is="'style'" v-if="scopedCss">{{ scopedCss }}</component>

    <!-- 页面内容树（rule.json → buildPageChildren → children，递归渲染） -->
    <div ref="pageContainer" :data-page="currentInstanceId" class="spark-page-container">
      <slot name="content" :children="children">
        <SparkComponentRenderer
          v-for="(child, i) in children"
          :key="nodeId(child) ?? `spark-child-${i}`"
          :config="child"
        />
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { cloneVNode, toRaw, ref, watch, nextTick, getCurrentInstance, shallowRef, defineComponent, markRaw, onActivated, onDeactivated, onErrorCaptured, onUnmounted, isVNode, type VNode, type VNodeArrayChildren } from 'vue'
import { type DataSet, type DataViewKey, type SparkNode, getSparkNodeChildren, nodeId, SparkNodeTree, buildDataViewKey } from '@spark-appworks/spark-data'
import { Logger, isCallable } from '@spark-appworks/spark-utils'
import type { PageRuntime, PageToolDefinition } from '@spark-appworks/spark-project-model'
import {capturePageRoute} from '../../runtime/page-route'
import type { PageRoute } from '../../runtime'
import { PAGE_RUNTIME, PAGE_SERVICE, PAGE_HOST_COMMAND, PAGE_HOST_COMMAND_READY, PAGE_INPUTS, PAGE_ROUTE_QUERY, PAGE_PERMISSION_MODE, MODULE_CONTEXT, CSS_SCOPE } from '../../core/capability-keys'
import { resolvePageOverlay } from '../context/page-component-registry'
import { buildActionRouter } from '../services/providePageRuntimeServices'
import { useRendererSetup } from './useRendererSetup'
import { useCssScope } from './useCssScope'
import { compileFunctions } from '../createSandbox'
import { buildPageService, type PageServiceOverrides } from '../services/buildPageService'
import { buildPageContext, type PageCommandHost } from '../context/buildPageContext'
import { buildPageChildren } from '../binding'
import type { PageContext } from '../context/types'
import { sparkBindPageRootContext, sparkResolveContextOwner, sparkUnbindPageRootContext } from '../../core/capability-context'
import SparkComponentRenderer from '../../components/SparkComponentRenderer.vue'
const logger = Logger('SparkPageRenderer')
/** 页面调用失败所处阶段，区分装载、脚本编译、初始化、函数执行和渲染。 */
type PageRuntimeErrorPhase = 'load' | 'script-compile' | 'init' | 'script-function' | 'render'
/** 当前页面运行失败诊断；包含阶段、工具身份和发生时间，不携带业务行或权限凭据。 */
type PageRuntimeErrorPayload = {
  /** 定位出错的页面加载或运行阶段。 */
  phase: PageRuntimeErrorPhase;
  /** 供宿主展示的错误说明。 */
  message: string;
  /** 发生异常的页面工具标识。 */
  pageId: string;
  /** 记录运行时错误发生的时间。 */
  at: string
}
/** 渲染器调用输入；运行实例与路由快照必须由宿主提供，回调用于装载和错误呈现。 */
type Props = {
 /** 本次页面调用持有的独立运行实例。 */
 pageRuntime: PageRuntime
 /** 页面运行时按实例注入的宿主能力。 */
 host?: PageCommandHost
 /** 本次调用解析使用的路由快照。 */
 routeSnapshot: PageRoute
 /** 是否按当前实例隔离页面样式。 */
 enableCssScope?: boolean
 /** 原生宿主已按业务范围装配视图时，可关闭渲染器的自动查询与初始选择。 */
 autoLoad?: boolean
 /** 注入页面提示的宿主实现。 */
 messageService?: PageServiceOverrides['messageService']
 /** 注入需要用户确认时使用的交互实现。 */
 confirmService?: PageServiceOverrides['confirmService']
 /** 装载工具文件前按页面标识调用。 */
 beforeLoad?: (pageId: string) => void | Promise<void>
 /** 工具定义装载完成后交给调用方处理。 */
 afterLoad?: (state: PageToolDefinition) => void | Promise<void>
 /** 向调用方报告页面异常。 */
 onError?: (error: Error) => void
 /** 按阶段和页面身份上报运行时错误。 */
 onRuntimeError?: (payload: PageRuntimeErrorPayload) => void
}
// 缓存标签停用只结束本次交互，保留页面草稿和已发请求的归属。
let activation: AbortController | undefined = new AbortController()
onDeactivated(()=>{
 const previous=activation
 activation=undefined
 previous?.abort()
})
onActivated(()=>{activation ??= new AbortController()})
const props = withDefaults(defineProps<Props>(), { enableCssScope: true, autoLoad: true })
const { router, sparkProvide, sparkConsume, loading, error, componentRegistry, pageRuntimeServices, runLoad } = useRendererSetup('spark-page', logger)
const instance = getCurrentInstance()
const capabilityContext = instance ? sparkResolveContextOwner(instance) : null
const moduleContext = sparkConsume(MODULE_CONTEXT)
const actionRouter = buildActionRouter(router)
const hostService = buildPageService(router, {messageService:props.messageService,confirmService:props.confirmService,pageService:pageRuntimeServices.pageService})
// 文件上传先于字段提交。脚本和字段组件必须在调用宿主或默认传输前核对本次来源。
const pageService: typeof hostService = {
 ...hostService,
 async uploadFiles(options) {
  const runtime = activeRuntime
  if (!runtime || runtime.destroyed || controller?.signal.aborted || runtime !== toRaw(props.pageRuntime)) {
   throw new Error('PAGE_UPLOAD_STALE: 原页面调用已结束')
  }
  if (runtime.source.mode === 'preview') throw new Error('PAGE_PREVIEW_UPLOAD: 预览不能上传文件')
  return hostService.uploadFiles(options)
 },
}
sparkProvide(PAGE_SERVICE,pageService)
sparkProvide(PAGE_PERMISSION_MODE,'masked')
const currentInstanceId = ref('')
const initializationState = ref<'waiting' | 'ready' | 'interrupted' | 'failed'>('waiting')
const children = shallowRef<SparkNode[]>([])
const pageContainer = ref<HTMLElement|null>(null)
const {scopedCss,setScopedCss} = useCssScope({enableScope:props.enableCssScope})
sparkProvide(CSS_SCOPE,{inject(css:string){ setScopedCss(currentInstanceId.value,css) }})
let activeRuntime:PageRuntime|undefined
let controller:AbortController|undefined
let releaseViewSubscriptions:(()=>void)[]=[]
let pageContext:PageContext|undefined
let functions:Record<string,(...args:unknown[])=>unknown> = {}
let nodeTree:SparkNodeTree|null = null
let revision = 0
const renderRevision = ref(0)
const invalidate = () => { renderRevision.value++ }
function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
 return value !== null && (typeof value === 'object' || typeof value === 'function') && typeof Reflect.get(value,'then') === 'function'
}
function isRenderEventProp(key: string, value: unknown): boolean {
  if (!key.startsWith('on') || key.length <= 2) return false
  if (key.startsWith('onVnode')) return false
  if (isCallable(value)) return true
  return Array.isArray(value) && value.some(isCallable)
}

function wrapRenderEventHandler(
  handler: (...args: unknown[]) => unknown,
  alive: () => boolean,
): (...args: unknown[]) => unknown {
  return function wrappedRenderEvent(this: unknown, ...args: unknown[]) {
    const owner = activation
    if (!owner || !alive()) return undefined
    const refresh = () => { if (owner === activation && alive()) invalidate() }
    try {
      const result = handler.apply(this, args)
      if (isPromiseLike(result)) return Promise.resolve(result).finally(refresh)
      refresh()
      return result
    } catch (error) {
      refresh()
      throw error
    }
  }
}

function wrapRenderEventProp(value: unknown, alive: () => boolean): unknown {
  if (isCallable(value)) {
    return wrapRenderEventHandler(value, alive)
  }
  if (Array.isArray(value)) {
    return value.map(item => isCallable(item)
      ? wrapRenderEventHandler(item, alive)
      : item)
  }
  return value
}

function wrapVNodeChildren(childrenValue: VNode['children'], alive: () => boolean): VNode['children'] {
  if (!Array.isArray(childrenValue)) return childrenValue
  return childrenValue.map(item => wrapVNodeArrayChild(item, alive))
}

function wrapVNodeArrayChild(child: VNodeArrayChildren[number], alive: () => boolean): VNodeArrayChildren[number] {
  if (Array.isArray(child)) {
    return child.map(item => wrapVNodeArrayChild(item, alive))
  }
  if (!isVNode(child)) return child
  return wrapScriptVNode(child, alive)
}

function wrapScriptRenderOutput(output: unknown, alive: () => boolean): unknown {
  if (Array.isArray(output)) {
    return output.map(item => wrapScriptRenderOutput(item, alive))
  }
  if (!isVNode(output)) return output

  return wrapScriptVNode(output, alive)
}

function wrapScriptVNode(vnode: VNode, alive: () => boolean): VNode {
  const cloned = cloneVNode(vnode)
  const props = cloned.props
  if (props) {
    let hasWrappedEvent = false
    const nextProps: Record<string, unknown> = { ...props }
    for (const [key, value] of Object.entries(props)) {
      if (!isRenderEventProp(key, value)) continue
      nextProps[key] = wrapRenderEventProp(value, alive)
      hasWrappedEvent = true
    }
    if (hasWrappedEvent) {
      cloned.props = nextProps
    }
  }

  cloned.children = wrapVNodeChildren(cloned.children, alive)

  return cloned
}

function report(phase:PageRuntimeErrorPhase,runtime:PageRuntime,errorLike:unknown):void {
 const message=errorLike instanceof Error ? errorLike.stack ?? errorLike.message : String(errorLike)
 props.onRuntimeError?.({phase,message,pageId:runtime.pageId,at:new Date().toISOString()})
}
function registerRenders(current:Record<string,(...args:unknown[])=>unknown>,alive:()=>boolean):void {
 componentRegistry.clearRenders()
 for(const [name,fn] of Object.entries(current)) {
  if(!name.startsWith('Render'))continue
  const component=markRaw(defineComponent({name,setup:(_, {attrs})=>()=>{
   renderRevision.value
   if(!alive())return null
   return wrapScriptRenderOutput(fn({...attrs}),alive)
  }}))
  componentRegistry.registerRender(name,component)
  componentRegistry.registerRender(name.charAt(0).toLowerCase()+name.slice(1),component)
 }
}
function release():void {
 controller?.abort();controller=undefined
 for(const unsubscribe of releaseViewSubscriptions.splice(0))unsubscribe()
 componentRegistry.clearRenders();functions={};children.value=[];pageContext=undefined;nodeTree=null
 activeRuntime=undefined
}
async function loadConfig():Promise<void> {
 const runtime=toRaw(props.pageRuntime)
 activeRuntime?.assertCanLeave()
 const expiredInteraction=new Error('PAGE_RUNTIME_STALE: 原页面交互已结束')
 const token=++revision
 if(activeRuntime!==runtime)release()
 else {controller?.abort();for(const unsubscribe of releaseViewSubscriptions.splice(0))unsubscribe();componentRegistry.clearRenders()}
 activeRuntime=runtime;controller=new AbortController()
 initializationState.value='waiting'
 const signal=controller.signal
 const alive=()=>token===revision && !signal.aborted && !runtime.destroyed && toRaw(props.pageRuntime)===runtime
 currentInstanceId.value=runtime.instanceId
 await runLoad(async(isStale)=>{
  const current=()=>alive() && !isStale()
  const route = capturePageRoute(props.routeSnapshot)
  if(props.beforeLoad)await props.beforeLoad(runtime.pageId)
  if(!current())return
  await runtime.load()
  if(!current())return
  const definition=runtime.materialize()
  const refresh=()=>{if(current())invalidate()}
  releaseViewSubscriptions.push(runtime.onContentChange(refresh))
  for(const scenarioId of runtime.call.scenarioIds) {
   const ds=runtime.getDataSet(scenarioId)
   if(!ds){
    if(runtime.call.deferredScenarioIds?.includes(scenarioId))continue
    throw new Error(`页面场景尚未装载: ${scenarioId}`)
   }
   ds.setAppServices(pageRuntimeServices);ds.setPageRoute(route)
  }
  sparkProvide(PAGE_RUNTIME,runtime)
  const host = props.host ? toRaw(props.host) : undefined
  pageContext=buildPageContext({pageRuntime:runtime,signal,pageRoute:route,pageContainer,pageService,
   getSelectionSignal:()=>activation?.signal,
   captureInteraction(){
    const initial=activation
    return ()=>{if(initial===undefined || initial!==activation || !current())throw expiredInteraction}
   },
   ...(host ? {host:{
    runtime: toRaw(host.runtime),
    ...(host.supportsCommand ? {supportsCommand:host.supportsCommand.bind(host)} : {}),
    assertCurrent() {
     if (!current() || !props.host || toRaw(props.host) !== host) throw new Error('PAGE_RUNTIME_STALE: 页面宿主已失效')
     host.assertCurrent()
    },
    invoke: (name,input,commandSignal) => host.invoke(name,input,commandSignal),
   }} : {}),getComponentRegistry:()=>componentRegistry,getModuleContext:()=>moduleContext?.getCurrent() ?? null})
  const currentPage = pageContext.$page
  sparkProvide(PAGE_INPUTS, () => currentPage.inputs)
  sparkProvide(PAGE_ROUTE_QUERY,()=>({...pageContext?.$route.query}))
  setScopedCss(runtime.instanceId,definition.css ?? '')
  try {functions=compileFunctions(definition.script ?? '',pageContext)}
  catch(errorLike){report('script-compile',runtime,errorLike);throw errorLike}
  const currentFunctions=functions
  if (!currentFunctions['__init__']) initializationState.value='ready'
  const invokeHostCommand=pageContext.$page.invokeHostCommand
  const hostReady=()=>initializationState.value==='ready' && current() && runtime.source.mode !== 'preview'
    && host !== undefined && toRaw(host.runtime)===runtime && toRaw(props.host)===host
  sparkProvide(PAGE_HOST_COMMAND_READY,(name,input)=>hostReady() && (!host?.supportsCommand || host.supportsCommand(name,input)))
  sparkProvide(PAGE_HOST_COMMAND,async (name,input)=>{
   if(!hostReady())throw new Error('PAGE_HOST_COMMAND_NOT_READY: 当前页面宿主命令不可用')
   return invokeHostCommand(name,input)
  })
  const callFunc=(name:string,...args:unknown[]):unknown=>{
   if(!current())throw new Error('PAGE_RUNTIME_STALE: 页面脚本已失效')
   const fn=currentFunctions[name];if(!fn)return undefined
   try {
    const result=fn(...args)
    if(isPromiseLike(result))return Promise.resolve(result).then(value=>{if(current())invalidate();return value},errorLike=>{
     if(errorLike===expiredInteraction)return undefined
     if(current())report('script-function',runtime,errorLike)
     throw errorLike
    })
    invalidate();return result
   }catch(errorLike){if(current())report('script-function',runtime,errorLike);throw errorLike}
  }
  const callBeforeRender=(name:string,...args:unknown[]):unknown=>{
   renderRevision.value
   if(!current())throw new Error('PAGE_RUNTIME_STALE: 页面脚本已失效')
   const fn=currentFunctions[name];if(!fn)return undefined
   try {
    const result=fn(...args)
    if(isPromiseLike(result))return Promise.resolve(result).catch(errorLike=>{if(current())report('script-function',runtime,errorLike);throw errorLike})
    return result
   }catch(errorLike){if(current())report('script-function',runtime,errorLike);throw errorLike}
  }
  const subscribeScenario=(ds:DataSet)=>{
   releaseViewSubscriptions.push(ds.onAnyViewChange({
    currentRowChanged:refresh,
    selectedRowsChanged:refresh,
    rowsChanged:refresh,
    cleared:refresh,
    configChanged:refresh,
    requestStateChanged:refresh,
    mutatingChanged:refresh,
    editingChanged:refresh,
    summaryChanged:refresh,
    selectionSummaryChanged:refresh,
    requestCompleted:(tableName,viewId)=>{
     if(!current())return
     const view=ds.getView(tableName,viewId),name=view?.onRequestComplete
     if(!view || view.destroyed || !name)return
     if(!Object.hasOwn(currentFunctions,name)) {
      report('script-function',runtime,new Error(`DATA_VIEW_COMPLETION_HANDLER: 页面未声明函数 ${name}`))
      return
     }
     const dataViewKey=buildDataViewKey(view.dataTable?.modelBinding?.modelName ?? tableName,viewId,ds.scenarioId)
     // 查询已经成功；脚本错误由callFunc诊断，不回流为查询失败。异步动作复用页面失效信号。
     try {
      const result=callFunc(name,{view,dataViewKey,signal})
      if(isPromiseLike(result))void Promise.resolve(result).catch(()=>undefined)
     }catch { /* callFunc已记录当前页面的诊断。 */ }
     },
   }))
  }
  for(const scenarioId of runtime.call.scenarioIds) {
   const ds=runtime.getDataSet(scenarioId)
   if(ds)subscribeScenario(ds)
  }
  releaseViewSubscriptions.push(runtime.onDeferredScenarioLoaded(ds=>{
   if(!current())return
   ds.setAppServices(pageRuntimeServices);ds.setPageRoute(route)
   subscribeScenario(ds)
   invalidate()
  }))
  registerRenders(currentFunctions,current)
  nodeTree=SparkNodeTree.fromPageChildren(definition.rule)
  children.value=buildPageChildren(getSparkNodeChildren(nodeTree.root.children),{callFunc,callBeforeRender,actionCtx:{
   getDataSet(scenarioId:string){if(!current())throw new Error('PAGE_RUNTIME_STALE');return runtime.getDataSet(scenarioId) ?? null},
   resolveView(binding:DataViewKey){if(!current())throw new Error('PAGE_RUNTIME_STALE');return runtime.resolveView(binding) ?? null},
   resolveOverlay:name=>current()?resolvePageOverlay(componentRegistry,name):null,
   captureEvent(){
    const initial=activation
    const valid=()=>initial!==undefined && initial===activation && current()
    return {...this,isCurrent:valid,getPageService:()=>valid()?pageService:null,getRouter:()=>valid()?actionRouter:null}
   },
   isCurrent:current,getPageService:()=>current()?pageService:null,getRouter:()=>current()?actionRouter:null,
  }})
  if(props.afterLoad)await props.afterLoad(definition)
  if(!current())return
 },errorLike=>{if(alive()){report('load',runtime,errorLike);props.onError?.(errorLike)}})
 if(!alive() || error.value)return
 await nextTick()
 if(!alive())return
 try {await functions['__init__']?.()}
 catch(errorLike) {
  if(!alive())return
  // 初始化可能已发出业务命令，切回标签不能自动重放脚本。
  if(errorLike===expiredInteraction)initializationState.value='interrupted'
  else {initializationState.value='failed';report('init',runtime,errorLike)}
  invalidate()
  return
 }
 if(!alive())return
 initializationState.value='ready'
 if(props.autoLoad){
  for(const id of runtime.call.scenarioIds){
   // 按需装配可以早于初始化结束，查询和选择仍由原调用入口负责。
   if(runtime.call.deferredScenarioIds?.includes(id))continue
   const ds=runtime.getDataSet(id)
   ds?.triggerAutoLoad()
   ds?.initAutoSelection()
  }
 }
 invalidate()
}
onErrorCaptured(errorLike=>{if(activeRuntime && !controller?.signal.aborted)report('render',activeRuntime,errorLike)})
watch(()=>props.pageRuntime,()=>{void loadConfig().catch(errorLike=>{error.value=String(errorLike);props.onError?.(errorLike instanceof Error ? errorLike : new Error(String(errorLike)))})},{immediate:true,flush:'post'})
watch(pageContainer,(next,prev)=>{if(prev)sparkUnbindPageRootContext(prev);if(next && capabilityContext)sparkBindPageRootContext(next,capabilityContext)},{immediate:true})
onUnmounted(()=>{revision++;if(pageContainer.value)sparkUnbindPageRootContext(pageContainer.value);release()})
defineExpose({loadConfig,reload:loadConfig,get pageContext(){return pageContext},get pageRuntime(){return activeRuntime},get nodeTree(){return nodeTree}})
</script>
<style scoped>
.spark-page-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  color: #409eff;
  font-size: 14px;
}

.spark-page-error {
  padding: 20px;
  color: #f56c6c;
}

.spark-page-error h3 {
  margin: 0 0 10px;
  font-size: 16px;
}

.spark-page-error p {
  margin: 0;
  font-size: 14px;
}

.spark-page-container {
  width: 100%;
}
</style>
