/**
 * @module @spark-appworks/spark-component:page/actions/action-executor
 * 职责：提供 action executor 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * Action Descriptor 执行引擎（单一真源）
 *
 * 解析并执行声明式 action descriptor，提供框架无关的行为执行能力。
 * 由 normalizeRuleEvents（on 事件）、容器 wrapper 区域（如 r-toolbar）以及
 * SparkNode 翻译器（nodeToActionDescriptor）共同使用。
 *
 * ## 执行模型
 * ```
 * executeActionDescriptor(descriptor, ctx, options?)
 *   ├─ cancelDefault → control.cancel = true（通知容器跳过默认行为）
 *   ├─ dispatchAction → 按 action 类型路由到具体执行器
 *   │    ├─ UI 类 → executeShowMessage / executeConfirm / executeAlert / executeNavigate / executeOpen
 *   │    └─ 数据类 → action-data.ts 各执行器
 *   ├─ 异常捕获 → handleTopLevelError（拼接 errorMessage 文案，打日志）
 *   └─ then → 链式执行下一个 descriptor
 * ```
 */

import type {
  ActionDescriptor,
  ActionExecutionContext,
  ActionExecutionControl,
  ActionExecutionScope,
  ActionUiDecorator,
  ShowMessageAction,
  ShowConfirmAction,
  ShowAlertAction,
  NavigateAction,
  OpenAction,
  HostCommandAction,
} from './action-types'
import { isCancellableControl, type CancellableControl } from '../../components/containers/support/interactionControl.js'
import { toRaw } from 'vue'
import { Logger,isRecord,deepClone } from '@spark-appworks/spark-utils'
import {parseJsonValue} from '@spark-appworks/spark-json-document'
import { DataSpaceSaveUnconfirmedError, sameQueryReplacementValue, type DataRow, type DataView } from '@spark-appworks/spark-data'
import type { PageMessageType } from '../../components/internal'
import {
  extractErrorMessage,
  interpolate,
  createActionNotifier,
  confirmIfNeeded,
  isActionDescriptorPermitted, discardBlockReason, messageReadBlock,
  isDataSetSavePermitted,
  isRowLike,
  resolveActionDataCapabilities,
} from './executor-helpers'

import {
  executeAppendRow, captureAppendTarget,
  executeDelete,
  captureMutationTarget,
  executePatch,
  executeMove,
  executeRefresh,
  executeDiscardChanges,
  executeSetField,
  executeSaveDataSet, captureSaveAction,
  captureAssignmentValue,
  captureFormSubmission,
  executeSubmitCurrentForm,
} from './action-data'
import { captureMessageTarget, executeMessageRow } from './action-message-row'
import { executeClearRows, captureClearTarget } from './action-clear-rows'

// ── UI 类动作执行器（不涉及数据变更） ─────────────────────────────────────

/** 展示消息通知，不阻塞，直接返回。 */
function executeShowMessage(desc: ShowMessageAction, ctx: ActionExecutionContext): boolean {
  const ps = ctx.getPageService()
  if (!ps) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
  ps.showMessage(desc.message, desc.messageType ?? 'info')
  return true
}

type HostCommandInputContext=Readonly<{
 pageInputs: Readonly<Record<string, unknown>> | undefined
 query:Readonly<Record<string,unknown>>
 readonly row:DataRow|undefined
 readonly rowKey:ReturnType<DataView['getPkKey']>
 promptValue:string|undefined
}>

function collectHostCommandRouteKeys(value:unknown,keys:Set<string>):void{
 if(Array.isArray(value)) {
 for(const item of value)collectHostCommandRouteKeys(item,keys)
 return
 }
 if(!isRecord(value))return
 if(typeof value['$route']==='string')keys.add(value['$route'])
 for(const item of Object.values(value))collectHostCommandRouteKeys(item,keys)
}

function resolveHostCommandRow(scope: ActionExecutionScope | undefined, view: DataView | null | undefined): DataRow | undefined {
  if (scope && Object.hasOwn(scope, 'row')) return scope.row
  return view?.currentRowExplicit ? view.currentRow ?? undefined : undefined
}

function resolveHostCommandInput(value:unknown,context:HostCommandInputContext):unknown{
 if(Array.isArray(value))return value.map(item=>resolveHostCommandInput(item,context))
 if(!isRecord(value))return value
 const record=value
 if(Object.hasOwn(record, '$pageInput')) {
  const key = record['$pageInput']
  if(typeof key !== 'string' || !key.trim() || Object.keys(record).length !== 1
    || !context.pageInputs || !Object.hasOwn(context.pageInputs, key)) throw Error('host-command 页面参数无效或缺失')
  return context.pageInputs[key]
 }
 if(typeof record['$route']==='string') {
  const key=record['$route']
  const optionalJson=record['parse']==='json' && record['optional']===true
  if(optionalJson && !Object.hasOwn(context.query,key))return undefined
  const selected=optionalJson ? context.query[key] : context.query[key] ?? record['default']
  if(record['parse']==='json') {
   if(typeof selected!=='string')throw Error('host-command 路由 JSON 输入缺失')
   return parseJsonValue(selected)
  }
  return selected
 }
 if(record['$rowKey']===true)return context.rowKey
 if(record['$row']===true)return context.row
 if(typeof record['$row']==='string')return context.row?.[record['$row']]
 if(record['$prompt']===true)return context.promptValue
 return Object.fromEntries(Object.entries(record).map(([key,item])=>[key,resolveHostCommandInput(item,context)]))
}

function readHostCommandResultPath(value:unknown,path:string):unknown{
 if(!path.trim())return value
 return path.split('.').reduce<unknown>((current,part)=>{
  if(!isRecord(current))return undefined
  return current[part]
 },value)
}

function serializeHostCommandResult(value:unknown):string{
 return JSON.stringify(value,(_key:string,item:unknown)=>typeof item==='function'?undefined:item)
}

async function callHostCommandResultMethod(result:unknown,methodPath:string,args:unknown[]):Promise<unknown>{
 const parts=methodPath.split('.').filter(Boolean)
 if(parts.length===0)throw Error('host-command 结果方法为空')
 const methodName=parts.pop()
 const owner=parts.length===0?result:readHostCommandResultPath(result,parts.join('.'))
 const method=methodName && isRecord(owner) ? owner[methodName] : undefined
 if(typeof method!=='function')throw Error('host-command 结果方法缺失')
 return await Reflect.apply(method,owner,args)
}

/** 展示 Alert 弹窗（异步阻塞，只有确认按钮）。 */
async function executeAlert(desc: ShowAlertAction, ctx: ActionExecutionContext): Promise<boolean> {
  const ps = ctx.getPageService()
  if (!ps) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
  await ps.showAlert(desc.message, desc.title, {})
  return true
}

/**
 * 展示确认弹窗，根据用户选择执行对应子动作分支。
 *
 * - 确认 → 执行 desc.onConfirm（若存在）
 * - 取消 → 执行 desc.onCancel（若存在）
 * - 确认分支的结果决定外层成功续接。取消分支独立执行。
 */
async function executeConfirm(input: ConfirmExecutionInput): Promise<boolean> {
  const { desc, ctx, options } = input
  const ps = ctx.getPageService()
  if (!ps) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')

  const opts: { type?: PageMessageType } = {}
  if (desc.confirmType) opts.type = desc.confirmType

  const confirmed = await ps.showConfirm(desc.message, desc.title ?? '确认', opts)
  if (!options.confirmedLinks?.get(desc)?.(confirmed)) return false
  if (confirmed) return desc.onConfirm ? runActionDescriptor(desc.onConfirm, ctx, options) : true

  if (desc.onCancel) await runActionDescriptor(desc.onCancel, ctx, options)
  return false
}

type NavigateExecutionInput = Readonly<{
  desc: NavigateAction
  ctx: ActionExecutionContext
  options: ChainOptions
}>

/** 捕获发起事件的正式行和可读字段。静态路径不触碰数据视图。 */
function captureNavigation({desc,ctx,options}: NavigateExecutionInput) {
  const {path,dataViewKey} = desc
  const router = ctx.getRouter()
  const matches = () => router !== null && ctx.getRouter() === router && desc.path === path && desc.dataViewKey === dataViewKey
  const fields = [...new Set(Array.from(path.matchAll(/\{\w+\}/g), match => match[0].slice(1,-1)))]
  if (!fields.length) return () => {
    if (!matches()) throw Error('页面路径已变化')
    return null
  }
  const source = () => dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
  const view = source()
  if (!view) throw Error('页面路径缺少来源视图')
  // 确认期间即使仍指向同一行，也不能改用其他来源补齐已撤回的引用。
  const origin = navigationRowSource(options)
  const target = () => origin === 'event' ? options.eventArgs?.[0]
    : origin === 'scope' ? options.scope?.row : view.currentRowExplicit ? view.currentRow : null
  const row = target()
  if (!isRowLike(row)) throw Error('页面路径缺少原记录')
  const check = view.captureReadRow(row,fields)
  return () => {
    if (!matches() || source() !== view || navigationRowSource(options) !== origin || target() !== row) throw Error('页面跳转原目标已失效')
    check()
    return row
  }
}

async function executeNavigate(input: NavigateExecutionInput): Promise<boolean> {
  const {desc,ctx,options} = input
  const router = ctx.getRouter()
  if (!router) throw Error('页面路由未就绪')
  const resolve = options.confirmedNavigation ? options.confirmedNavigation.get(desc) : captureNavigation(input)
  if (!resolve) throw Error('页面跳转缺少原目标')
  const row = resolve()

  const path = desc.path.replace(/\{(\w+)\}/g, (_, name: string) => {
    if (!row || !Object.hasOwn(row,name)) throw Error('页面路径参数不可用')
    const value = row[name]
    if (typeof value === 'string' && value.trim() && value !== '.' && value !== '..') return encodeURIComponent(value)
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return String(value)
    throw Error('页面路径需要非空标量参数')
  })
  if (!path.trim() || /[{}]/.test(path)) throw Error('页面路径无效')
  // 跳转派发后，成功续办和失败提示都只属于原入口与原记录。
  const stillCurrent = () => {
    try {return ctx.isCurrent?.() !== false && resolve() === row}
    catch {return false}
  }
  try {
    // 取消、重复或中断导航返回失败对象，不触发成功分支。
    return await router.push(path) === undefined && stillCurrent()
  } catch (cause) {
    if (!stillCurrent()) return false
    throw cause
  }
}

// 首次确认前固定同名实例。确认中卸载、重挂或目标更名都不能接管本次动作。
function captureOverlay(desc: OpenAction, ctx: ActionExecutionContext) {
  const name = desc.target
  const api = ctx.resolveOverlay?.(name)
  return () => !!api && desc.target === name && ctx.resolveOverlay?.(name) === api
}

const logger = Logger('action-executor')

// ── 公开执行入口 ──────────────────────────────────────────────────────────

/** 为本次声明式动作指定事件实参、执行控制和作用域。 */
export type ActionExecutionOptions = {
  /** 原始事件参数（如行数据、CancellableControl 等） */
  eventArgs?: unknown[]
  /** 流程控制信号（cancelDefault 时置 cancel=true） */
  control?: ActionExecutionControl
  /** 执行作用域（行内动作注入的当前行 + formApi 等） */
  scope?: ActionExecutionScope}

// 同一次确认链沿用最初的路由值，宿主命令只复核实际引用的键。
type ChainOptions = ActionExecutionOptions & {
  confirmedTargets?: ReadonlyMap<ActionDescriptor, (view: DataView | null) => boolean>
  confirmedSaves?: ReadonlyMap<ActionDescriptor, ReturnType<typeof captureSaveAction>>
  confirmedNavigation?: ReadonlyMap<NavigateAction, () => DataRow | null>
  confirmedHosts?: ReadonlyMap<HostCommandAction, ReturnType<typeof captureHostTarget>>
  confirmedQuery?: Readonly<Record<string, unknown>>
  confirmedLinks?: ReadonlyMap<ActionDescriptor, (confirmed?: boolean) => boolean>
}
type ConfirmExecutionInput = {
  desc: ShowConfirmAction
  ctx: ActionExecutionContext
  options: ChainOptions
}

type DispatchActionInput = {
  descriptor: ActionDescriptor
  ctx: ActionExecutionContext
  options: ChainOptions
}

/**
 * 执行单个 action descriptor（单一真源入口）。
 *
 * @param descriptor - 要执行的动作描述符
 * @param ctx - 执行上下文（DataSet、PageService、Router 等工厂函数）
 * @param options - 执行选项，包含原始事件参数、流程控制信号和执行作用域
 *
 * 执行顺序：
 * 1. cancelDefault 预处理
 * 2. dispatchAction（捕获异常 → handleTopLevelError）
 * 3. then 链式递归
 */
export async function executeActionDescriptor(
  descriptor: ActionDescriptor,
  ctx: ActionExecutionContext,
  options: ActionExecutionOptions = {},
): Promise<void> {
  await runActionDescriptor(descriptor, ctx, options)
}

async function runActionDescriptor(
  descriptor: ActionDescriptor,
  ctx: ActionExecutionContext,
  options: ChainOptions,
): Promise<boolean> {
  if (ctx.isCurrent?.() === false) return false
  const next: ChainOptions = { ...options }
  const { eventArgs, scope } = options
  const control = options.control ?? extractActionExecutionControl(eventArgs)
  try {
    const blocked = actionExecutionBlock(descriptor, ctx, scope)
    if (blocked) {
      if (control) control.cancel = true
      const ps = ctx.getPageService()
      if (!ps) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
      ps.showMessage(blocked, 'warning')
      return false
    }
    if (descriptor.cancelDefault && control) control.cancel = true
    if (next.confirmedLinks && !next.confirmedLinks.get(descriptor)?.()) return false
    if (control) next.control = control
    // 按钮内置确认与独立确认共用原草稿范围，避免弹窗期间的新编辑被一并撤销。
    const discard = descriptor.action === 'discard-changes' ? descriptor : undefined
    // 脚本或事件直接传入的配置不一定经过按钮翻译器。
    const discardTarget: unknown = discard?.target
    if (discardTarget !== undefined && discardTarget !== 'current' && discardTarget !== 'all') {
      throw Error('discard-changes 撤销范围无效')
    }
    const builtinConfirm = (descriptor.action === 'refresh' || descriptor.action === 'save-dataset'
      || descriptor.action === 'append-row' || descriptor.action === 'message-row' || descriptor.action === 'host-command'
      || descriptor.action === 'navigate' || descriptor.action === 'open' || descriptor.action === 'set-field')
      && !!descriptor.confirmMessage?.trim()
    const needsConfirmation = descriptor.action === 'confirm' || !!discard?.confirmMessage?.trim() || builtinConfirm
    if (needsConfirmation && !next.confirmedTargets) {
      const captured = captureConfirmedTargets(descriptor, ctx, next)
      next.confirmedTargets = captured.targets
      next.confirmedNavigation = captured.navigation
      next.confirmedSaves = captured.saves
      next.confirmedHosts = captured.hosts
      next.confirmedLinks = captured.links
    }
    if (needsConfirmation && !next.confirmedQuery && ctx.getRouteQuery) {
      next.confirmedQuery = snapshotRouteQuery(ctx)
    }
    if (discard && needsConfirmation) {
      if (!await confirmIfNeeded(ctx, discard, {fallbackMessage:'', fallbackTitle:'取消修改'})) return false
      if (ctx.isCurrent?.() === false || !next.confirmedLinks?.get(discard)?.()) return false
    }
    if (builtinConfirm && (descriptor.action === 'append-row' || descriptor.action === 'message-row' || descriptor.action === 'host-command'
      || descriptor.action === 'navigate' || descriptor.action === 'open' || descriptor.action === 'set-field')) {
      if (!await confirmIfNeeded(ctx, descriptor, {fallbackMessage: '', fallbackTitle: descriptor.confirmTitle ?? '操作确认'})) return false
      if (ctx.isCurrent?.() === false || !next.confirmedLinks?.get(descriptor)?.()) return false
      if (descriptor.action === 'host-command' && !next.confirmedHosts?.get(descriptor)) return false
      if (descriptor.action === 'navigate') {
        const resolve = next.confirmedNavigation?.get(descriptor)
        if (!resolve) throw Error('页面跳转缺少原目标')
        resolve()
      } else if (descriptor.action !== 'host-command' && !next.confirmedTargets?.get(descriptor)?.(
        descriptor.action === 'open' ? null
          : resolveActionDataCapabilities(descriptor.dataViewKey, ctx).dataSource ?? null,
      )) return false
    }
    // 宿主办理期间同名列表可能重新挂载。返回后只接续原调用声明的刷新。
    const followUp = descriptor.action === 'host-command' ? descriptor.then : undefined
    const refresh = followUp?.action === 'refresh' ? captureListRefresh(followUp, ctx) : undefined
    const completed = await dispatchAction({ descriptor, ctx, options: next })
    if (!completed || ctx.isCurrent?.() === false) return false
    if (descriptor.action === 'host-command' && descriptor.then !== followUp) return false
    if (refresh && (followUp?.action !== 'refresh'
      || !refresh(resolveActionDataCapabilities(followUp.dataViewKey,ctx).dataSource ?? null))) return false
  } catch (error) {
    if (ctx.isCurrent?.() !== false) handleTopLevelError(descriptor, ctx, error)
    return false
  }
  if (next.confirmedLinks && !next.confirmedLinks.get(descriptor)?.()) return false
  return descriptor.then
    ? runActionDescriptor(descriptor.then, ctx, next)
    : true
}

function actionExecutionBlock(
  descriptor: ActionDescriptor,
  ctx: ActionExecutionContext,
  scope: ActionExecutionScope | undefined,
): string | undefined {
  const denied = `后端权限不允许执行 ${descriptor.action}`
  if (descriptor.action === 'save-dataset') return isDataSetSavePermitted(descriptor, ctx) ? undefined : denied
  const { dataSource } = resolveActionDataCapabilitiesForGuard(descriptor, ctx)
  if (descriptor.action === 'message-row' && dataSource) return messageReadBlock(dataSource)
  const pending = descriptor.action === 'discard-changes' && dataSource ? discardBlockReason(dataSource) : undefined
  return pending ?? (isActionDescriptorPermitted(descriptor, dataSource, scope) ? undefined : denied)
}

type ActionGuardDataSource = Readonly<{
  dataSource: DataView | null
}>

function resolveActionDataCapabilitiesForGuard(
  descriptor: ActionDescriptor,
  ctx: ActionExecutionContext,
): ActionGuardDataSource {
  switch (descriptor.action) {
    case 'set-field':
    case 'append-row':
    case 'delete':
    case 'patch':
    case 'move':
    case 'message-row':
    case 'refresh':
    case 'clear-rows':
    case 'submit-current-form':
    case 'discard-changes':
      return resolveActionDataCapabilities(descriptor.dataViewKey, ctx)
    case 'show-message':
    case 'confirm':
    case 'alert':
    case 'navigate':
    case 'open':
    case 'save-dataset':
      return { dataSource: null }
    case 'host-command':
      return { dataSource: null }
    default:
      return { dataSource: null }
  }
}

/** 提取 descriptor 上的 UI 装饰字段（data-mutating 类型才有，其他类型安全转型取 undefined）。 */
function decoratorOf(descriptor: ActionDescriptor): ActionUiDecorator | undefined {
  switch (descriptor.action) {
    case 'show-message':
    case 'confirm':
    case 'alert':
    case 'navigate':
    case 'open':
    case 'set-field':
      return undefined
    case 'append-row':
    case 'delete':
    case 'patch':
    case 'move':
    case 'message-row':
    case 'refresh':
    case 'clear-rows':
    case 'submit-current-form':
    case 'save-dataset':
    case 'discard-changes':
    case 'host-command':
      return descriptor
    default:
      return undefined
  }
}

function readUnknownActionName(value: unknown): string {
  if (value !== null && typeof value === 'object' && 'action' in value) {
    if (typeof value.action === 'string') return value.action
  }
  return 'unknown'
}

/**
 * 顶层错误处理：捕获执行器抛出的异常，组合 errorMessage 文案后通过 notifier 展示。
 * 同时在开发模式下打 warn 日志，生产环境不额外上报。
 */
function handleTopLevelError(
  descriptor: ActionDescriptor,
  ctx: ActionExecutionContext,
  error: unknown,
): void {
  const decorator = decoratorOf(descriptor)
  // 请求已经发出，通用失败文案可能诱导重复提交。只依据数据层的原次异常判定。
  if (error instanceof DataSpaceSaveUnconfirmedError) {
    createActionNotifier(ctx, decorator).notifyError('提交结果尚未确认，请在原提交入口核验，请勿重复提交。')
    return
  }
  const detail = extractErrorMessage(error)
  const fallback = decorator?.errorMessage
    ? interpolate(decorator.errorMessage, {}, null)
    : `${descriptor.action}失败`
  const message = detail.length > 0 ? `${fallback}: ${detail}` : fallback
  const notifier = createActionNotifier(ctx, decorator)
  notifier.notifyError(message)
  if (import.meta.env.DEV) {
    logger.warn(`action 执行失败 action=${descriptor.action} message=${message}`)
  }
}

// ── 动作路由分发（switch 穷举，TypeScript 窄化） ──────────────────────────

/**
 * 按 descriptor.action 分发到对应执行器。
 * switch 覆盖所有 ActionDescriptorActionName，default 分支做 never 穷举检查。
 * 新增动作类型时：1) 在 action-types.ts 添加类型；2) 在此处添加 case；3) 在 action-data.ts 实现执行器。
 */
async function dispatchAction(input: DispatchActionInput): Promise<boolean> {
  const { descriptor, ctx, options } = input
  const { scope } = options
  switch (descriptor.action) {
    case 'show-message':
      return executeShowMessage(descriptor, ctx)
    case 'confirm':
      return executeConfirm({ desc: descriptor, ctx, options })
    case 'alert':
      return executeAlert(descriptor, ctx)
    case 'navigate':
      return executeNavigate({ desc: descriptor, ctx, options })
    case 'open': {
      if (options.confirmedTargets && !options.confirmedTargets.get(descriptor)?.(null)) return false
      const name = descriptor.target
      const api = ctx.resolveOverlay?.(name)
      if (!api) throw Error('页面弹窗未就绪')
      api.open()
      return ctx.isCurrent?.() !== false && descriptor.target === name
        && ctx.resolveOverlay?.(name) === api && api.isVisible() === true
    }
    case 'set-field': {
      const {dataSource} = resolveActionDataCapabilities(descriptor.dataViewKey, ctx)
      if (options.confirmedTargets && !options.confirmedTargets.get(descriptor)?.(dataSource)) {
        throw Error('set-field 确认时的赋值目标已失效')
      }
      return executeSetField(descriptor, dataSource, ctx)
    }
    case 'message-row':
    case 'append-row':
    case 'delete':
    case 'move':
    case 'submit-current-form':
    case 'patch': {
      const execution = {scope, ...(options.confirmedTargets
        ? {confirmed: options.confirmedTargets.get(descriptor) ?? (() => false)} : {})}
      if (descriptor.action === 'message-row') return executeMessageRow(descriptor, ctx, execution)
      if (descriptor.action === 'append-row') return executeAppendRow(descriptor, ctx, execution)
      if (descriptor.action === 'submit-current-form') return executeSubmitCurrentForm(descriptor, ctx, execution)
      if (descriptor.action === 'move') return executeMove(descriptor, ctx, execution)
      return descriptor.action === 'delete'
        ? executeDelete(descriptor, ctx, execution)
        : executePatch(descriptor, ctx, execution)
    }
    case 'refresh':
      return executeRefresh(descriptor, ctx, options.confirmedTargets
        ? options.confirmedTargets.get(descriptor) ?? (() => false) : undefined)
    case 'clear-rows':
      return executeClearRows(descriptor, ctx, options.confirmedTargets
        ? options.confirmedTargets.get(descriptor) ?? (() => false) : undefined)
    case 'save-dataset':
      return executeSaveDataSet(descriptor, ctx, options.confirmedSaves
        ? options.confirmedSaves.get(descriptor) ?? (() => false) : undefined)
    case 'discard-changes':
      return executeDiscardChanges(descriptor, ctx, options.confirmedTargets
        ? options.confirmedTargets.get(descriptor) ?? (() => false) : undefined)
    case 'host-command': {
      if(!descriptor.command.trim()||!ctx.invokeHostCommand)throw Error('host-command 缺少命令宿主')
      const target = options.confirmedHosts ? options.confirmedHosts.get(descriptor) : captureHostTarget(descriptor,ctx,scope)
      if (!target) throw Error('host-command 原行已失效')
      const {resultView,assertResultView,pageInputs,checkRow} = target
      assertResultView()
      const querySnapshotSource=options.confirmedQuery ?? snapshotRouteQuery(ctx)
      const routeKeys=new Set<string>()
      collectHostCommandRouteKeys(descriptor.input,routeKeys)
      collectHostCommandRouteKeys(descriptor.methodArgs,routeKeys)
      const routeSnapshot=Object.fromEntries(Array.from(routeKeys).map(key=>[key,querySnapshotSource[key]]))
      const assertInputsCurrent=()=>{
       if (ctx.getPageInputs?.() !== pageInputs) throw Error('host-command 页面参数已失效')
       checkRow()
       const current=ctx.getRouteQuery?.()??{}
       for(const [key,value] of Object.entries(routeSnapshot)) {
        if(!sameRouteValue(current[key], value))throw Error('host-command 路由输入已失效')
       }
      }
      // 原引用和方法结果各保留自己的证明，投影或弹窗让出控制后继续核对。
      const proofs: Array<() => void> = []
      const assertDelivery = () => {
        assertInputsCurrent()
        assertResultView()
        for (const check of proofs) check()
      }
      const reportFailure = (error: unknown): false => {
        if (ctx.isCurrent?.() === false || !target.isLatest()) return false
        try { assertDelivery() } catch { return false }
        throw error
      }
      if (descriptor.prompt) {
        assertInputsCurrent()
        resultView?.assertResultReplacementAllowed()
      }
      const pageService=ctx.getPageService()
      let promptValue: string | null | undefined
      if (descriptor.prompt) {
        if (!pageService) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
        try { promptValue = await pageService.showPrompt(descriptor.prompt.message,descriptor.prompt.title??'输入') }
        catch (error) { return reportFailure(error) }
      }
      if (ctx.isCurrent?.() === false || (descriptor.prompt && !promptValue)) return false
      const inputContext:HostCommandInputContext={
       pageInputs,query:querySnapshotSource,row:target.row,
       rowKey:target.rowKey,
       promptValue:promptValue??undefined,
      }
      assertInputsCurrent()
      const commandInput=resolveHostCommandInput(descriptor.input,inputContext)
      const args=descriptor.resultMethod
        ? (descriptor.methodArgs??[]).map(value=>resolveHostCommandInput(value,inputContext)) : []
      assertResultView()
      // 结果视图已有草稿时停止派发。派发后新增的草稿仍由 replaceRows 在回送时保护。
      resultView?.assertResultReplacementAllowed()
      target.beginDispatch()
      let result: unknown
      try { result = await ctx.invokeHostCommand(descriptor.command,commandInput) }
      catch (error) {
        if (ctx.isCurrent?.() === false || !target.isLatest()) return false
        try { assertDelivery() } catch { return false }
        target.withdrawProjection()
        throw error
      }
      if (ctx.isCurrent?.() === false || !target.isLatest()) return false
      assertInputsCurrent()
      assertResultView()
      proofs.push(captureHostResultCheck(result))
      assertDelivery()
      if(descriptor.resultMethod) {
       try { result = await callHostCommandResultMethod(result,descriptor.resultMethod,args) }
       catch (error) { return reportFailure(error) }
       if (ctx.isCurrent?.() === false || !target.isLatest()) return false
       assertDelivery()
       proofs.push(captureHostResultCheck(result))
       assertDelivery()
      }
      if (resultView) {
       assertResultView()
       const selected=descriptor.resultPath?readHostCommandResultPath(result,descriptor.resultPath):result
       const json=parseJsonValue(serializeHostCommandResult(selected))
       const values=Array.isArray(json)?json:[json]
       const rows:DataRow[]=[]
       for(const value of values){
        if(!isRecord(value))throw Error('host-command 结果视图需要单条记录或完整的记录数组')
        rows.push({...value})
       }
       if (ctx.isCurrent?.() === false || !target.isLatest()) return false
       assertDelivery()
       resultView.replaceRows(rows)
       target.acceptProjection(result)
       if (ctx.isCurrent?.() === false || !target.isLatest()) return false
       assertDelivery()
      }
      if(descriptor.resultAlertTitle){
       const selected=descriptor.resultAlertPath?readHostCommandResultPath(result,descriptor.resultAlertPath):result
       const text=typeof selected==='string'?selected:serializeHostCommandResult(selected)
       if (ctx.isCurrent?.() === false || !target.isLatest()) return false
       assertDelivery()
       const alertService = ctx.getPageService()
       if (!alertService) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
       try { await alertService.showAlert(text,descriptor.resultAlertTitle,{}) }
       catch (error) { return reportFailure(error) }
       if (ctx.isCurrent?.() === false || !target.isLatest()) return false
       assertDelivery()
      }
      if(descriptor.successMessage){
       const successService = ctx.getPageService()
       if (!successService) throw new Error('PAGE_SERVICE_REQUIRED: 缺少确认服务，操作已阻止')
       successService.showMessage(descriptor.successMessage,'success')
      }
      return true
    }
    default: {
      const exhaustive: never = descriptor
      logger.warn(`未知 action 类型: ${readUnknownActionName(exhaustive)}`)
      return false
    }
  }
}

// ── 控制信号提取工具 ──────────────────────────────────────────────────────

/**
 * 从事件参数列表的最后一个元素中提取 CancellableControl。
 *
 * 约定：容器在触发事件时将 CancellableControl 作为最后一个参数注入。
 * 例如 r-table 的 `onRowClick([row, index, control])`，或 r-form 的 `onSubmit([formData, control])`。
 * 若最后一个元素不是 CancellableControl，返回 undefined（不影响执行流程）。
 */
export function extractActionExecutionControl(
  eventArgs?: readonly unknown[],
): CancellableControl | undefined {
  if (!Array.isArray(eventArgs) || eventArgs.length === 0) return undefined
  const last: unknown = eventArgs[eventArgs.length - 1]
  if (isCancellableControl(last)) return last
  return undefined
}

// 路由的重复参数是有序标量数组。保留确认前的内容，允许路由器重建等值数组。
function snapshotRouteQuery(ctx: ActionExecutionContext): Readonly<Record<string, unknown>> {
  return Object.fromEntries(Object.entries(ctx.getRouteQuery?.() ?? {}).map(([key, value]) =>
    [key, Array.isArray(value) ? Object.freeze(Array.from<unknown>(value)) : value]))
}

function sameRouteValue(current: unknown, original: unknown): boolean {
  if (!Array.isArray(original)) return current === original
  return Array.isArray(current) && current.length === original.length
    && original.every((value, index) => current[index] === value)
}

const hostKey = Symbol('rowKey')
const hostObject = Symbol('row')

// 取值标记的优先级与参数解析相同。整行是宿主核对原对象所需的引用。
function hostRowReferences(action: HostCommandAction) {
  const refs: Array<string | typeof hostKey | typeof hostObject> = []
  function collect(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach(collect)
      return
    }
    if (!isRecord(value) || Object.hasOwn(value, '$pageInput') || typeof value['$route'] === 'string') return
    if (value['$rowKey'] === true) refs.push(hostKey)
    else if (value['$row'] === true) refs.push(hostObject)
    else if (typeof value['$row'] === 'string') refs.push(value['$row'])
    else if (value['$prompt'] !== true) Object.values(value).forEach(collect)
  }
  collect(action.input)
  collect(action.methodArgs)
  return refs
}

// 只为实际发出的命令登记结果归属。取消确认不抢占旧请求，不同视图互不影响。
const latestDispatch = new WeakMap<DataView, symbol>()

// 只有带原次有效性证明的结果才随复查失效。按目标视图、命令及投影列区分，不保留宿主或原业务行。
const checkedProjection = new WeakMap<DataView, Readonly<{
  command:string
  method:string|undefined
  path:string|undefined
  rows:DataView['rows']
}>>()

// 确认、提示与异步返回共用同一目标。只保存动作配置，不复制业务结果行。
function captureHostTarget(action: HostCommandAction, ctx: ActionExecutionContext, scope: ActionExecutionScope | undefined) {
  const {row, rowKey, checkRow, ownsSource} = captureHostRow(action,ctx,scope)
  const pageInputs = ctx.getPageInputs?.()
  const invoke = ctx.invokeHostCommand
  const config = () => [action.command,action.input,action.resultMethod,action.methodArgs,action.prompt,
    action.resultDataViewKey,action.resultPath,action.resultAlertPath,action.resultAlertTitle,action.successMessage]
  const original = config().map(value => deepClone(toRaw(value)))
  const binding = action.resultDataViewKey
  const resultView = binding ? ctx.resolveView(binding) : null
  const matches = resultView?.captureRefreshTarget()
  let dispatch = resultView && latestDispatch.get(resultView)
  let rows = resultView?.rows
  const state = resultView?.requestState
  let read = resultView?.resultKind === undefined ? undefined : resultView.captureReadResult()
  const isLatest = () => ownsSource() && (!resultView || latestDispatch.get(resultView) === dispatch)
  function beginDispatch() {
    if (!resultView) return
    dispatch = Symbol()
    latestDispatch.set(resultView,dispatch)
  }
  function withdrawProjection() {
    if (!resultView || !isLatest()) return
    const previous=checkedProjection.get(resultView)
    if (previous?.rows!==resultView.rows || previous.command!==action.command || previous.method!==action.resultMethod || previous.path!==action.resultPath) return
    resultView.assertResultReplacementAllowed()
    checkedProjection.delete(resultView)
    resultView.replaceRows([])
  }
  function acceptProjection(result:unknown) {
    rows = resultView?.rows
    if (resultView && rows) {
      if (isRecord(result) && typeof result['assertCurrent']==='function') {
        checkedProjection.set(resultView,{command:action.command,method:action.resultMethod,path:action.resultPath,rows})
      } else checkedProjection.delete(resultView)
    }
    read = undefined
  }
  return {row,rowKey,checkRow,pageInputs,resultView,beginDispatch,acceptProjection,withdrawProjection,isLatest,assertResultView() {
    if (ctx.invokeHostCommand !== invoke || !sameQueryReplacementValue(config(),original)) {
      throw Error('host-command 命令或参数已变化')
    }
    if (binding && (!resultView || resultView.destroyed || ctx.resolveView(binding) !== resultView || !matches?.()
      || !isLatest() || resultView.rows !== rows || resultView.requestState !== state)) {
      throw Error('host-command 结果 DataView 未就绪')
    }
    read?.()
  }}
}

// 按分支保留原查询，未选分支不可阻断正常命令。
function captureHostRow(action: HostCommandAction, ctx: ActionExecutionContext, scope: ActionExecutionScope | undefined) {
  const refs = hostRowReferences(action)
  const checkReferences = () => {
    const current = hostRowReferences(action)
    if (refs.length !== current.length || refs.some((ref, i) => ref !== current[i])) throw Error('host-command 行参数已变化')
  }
  if (!refs.length) return {row:undefined, rowKey:undefined, checkRow: checkReferences, ownsSource: () => true}
  const scoped = () => !!scope && Object.hasOwn(scope, 'row')
  const fromScope = scoped()
  const view = ctx.getDataSource?.()
  const row = resolveHostCommandRow(scope, view)
  if (!isRowLike(row)) throw Error('host-command 缺少原记录')
  const query = view?.captureRefreshTarget()
  const read = view?.resultKind === undefined ? undefined : view.captureReadResult()
  const fields = view?.effectivePkFields ?? []
  const values = fields.map(field => row[field])
  const key = view && !view.destroyed ? view.getPkKey(row) : undefined
  const names = hostReadFields(refs, read ? fields : [])
  if (names.some(name => !Object.hasOwn(row, name))) throw Error('host-command 原行字段缺失')
  const checkFields = names.length && view ? view.captureReadRow(row, names) : undefined
  const checkRow = () => {
    checkReferences()
    if (!query?.()) throw Error('host-command 原行已失效')
    read?.()
    checkFields?.()
    // 不允许确认期间在显式当前行与事件行之间换源，即使两者暂时是同一对象。
    const stillSame = scoped() === fromScope && (fromScope ? scope?.row === row
      : !!view && view.currentRowExplicit && view.currentRow === row)
    if (!stillSame || !view || view.destroyed || ctx.getDataSource?.() !== view
      || key === undefined || view.getPkKey(row) !== key) throw Error('host-command 原行已失效')
    const current = view.effectivePkFields
    const membership = { present: false }
    view.visitRowsDeep(item => { if (item === row) membership.present = true })
    if (!membership.present || fields.length !== current.length
      || fields.some((field, index) => field !== current[index] || row[field] !== values[index])) throw Error('host-command 原行已失效')
  }
  return {row, rowKey:key, checkRow, ownsSource: () => !!view && !view.destroyed && ctx.getDataSource?.() === view}
}

// 缺失的查询不能在确认或办理结束后由新视图接管。
function captureListRefresh(action: Extract<ActionDescriptor, {action:'refresh'}>, ctx: ActionExecutionContext) {
  const {dataViewKey} = action
  try {
    const view = resolveActionDataCapabilities(dataViewKey,ctx).dataSource
    if (view) {
      const matches = view.captureRefreshTarget()
      return (current: DataView | null) => current === view && !view.destroyed && action.dataViewKey === dataViewKey && matches()
    }
  } catch { /* 未选分支允许缺失。 */ }
  return () => false
}

/** 首次确认前保存各分支的变更目标。只在实际执行的分支复核，不发起查询或重选当前行。 */
function captureConfirmedTargets(root: ActionDescriptor, ctx: ActionExecutionContext, options: ChainOptions) {
  const saves = new Map<ActionDescriptor, ReturnType<typeof captureSaveAction>>()
  const hosts = new Map<HostCommandAction, ReturnType<typeof captureHostTarget>>()
  const navigation = new Map<NavigateAction, () => DataRow | null>()
  const {scope} = options
  const targets = new Map<ActionDescriptor, (view: DataView | null) => boolean>()
  const links = new Map<ActionDescriptor, (confirmed?: boolean) => boolean>()
  function capture(action: ActionDescriptor | undefined): void {
    if (!action || links.has(action)) return
    links.set(action, captureActionLinks(action))
    if (action.action === 'confirm') {
      capture(action.onConfirm)
      capture(action.onCancel)
    }
    if (action.action === 'host-command') {
      try { hosts.set(action, captureHostTarget(action,ctx,scope)) }
      catch { /* 缺少原字段证明的分支选中后拒绝派发。 */ }
    }
    if (action.action === 'open') {
      targets.set(action, captureOverlay(action,ctx))
    }
    if (action.action === 'navigate') {
      try { navigation.set(action, captureNavigation({desc:action,ctx,options})) }
      catch { /* 未选分支可以缺少来源，实际选中时拒绝补取。 */ }
    }
    if (action.action === 'message-row') {
      try { targets.set(action,captureMessageTarget(action,ctx,scope)) }
      catch { /* 未选分支允许缺少来源，选中时不得改取其他行。 */ }
    }
    if (action.action === 'append-row') {
      try { targets.set(action,captureAppendTarget(action,ctx,scope)) }
      catch { /* 未选分支可以缺少来源，选中时不得重新认领。 */ }
    }
    if (action.action === 'save-dataset') {
      try { saves.set(action,captureSaveAction(action,ctx)) }
      catch { /* 未选分支可无目标，执行时禁止补取新草稿。 */ }
    }
    if (action.action === 'discard-changes') {
      try {
        const {dataViewKey,target} = action
        const view = resolveActionDataCapabilities(dataViewKey,ctx).dataSource
        if (view) {
          const row = target === 'current' && view.currentRowExplicit ? view.currentRow : null
          const id = row ? view.getPkKey(row) : undefined
          if (target !== 'current' || id !== undefined) {
            const matches = view.captureDiscardTarget(id)
            targets.set(action, current => current === view && !view.destroyed
              && action.dataViewKey === dataViewKey && action.target === target
              && (!row || (view.currentRowExplicit && view.currentRow === row && view.getPkKey(row) === id)) && matches())
          }
        }
      } catch { /* 未选分支无需草稿，选中后不能接管新的修改。 */ }
    }
    if (action.action === 'refresh') targets.set(action, captureListRefresh(action, ctx))
    if (action.action === 'clear-rows') {
      try {
        const view = resolveActionDataCapabilities(action.dataViewKey,ctx).dataSource
        if (view) targets.set(action,captureClearTarget(action,view))
      } catch { /* 未选分支允许缺失，实际执行时拒绝改取新列表。 */ }
    }
    if (action.action === 'set-field' || action.action === 'patch' || action.action === 'delete' || action.action === 'move'
      || action.action === 'submit-current-form') {
      const {dataViewKey, idField} = action
      try {
        const view = dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
        if (action.action === 'submit-current-form') {
          const submission = view && captureFormSubmission(action,view,scope)
          if (submission) targets.set(action,submission.matches)
        } else if (action.action !== 'set-field' && view) targets.set(action, captureMutationTarget(action, view, scope))
        const row = action.action === 'set-field' && view?.currentRowExplicit ? view.currentRow : undefined
        if (action.action === 'set-field' && view && row && !view.destroyed) {
          const matchesValue = captureAssignmentValue(action)
          const field = action.field
          const primaryKey = view.primaryKey
          const id = row[primaryKey]
          const fields = [...view.effectivePkFields]
          const values = fields.map(name => row[name])
          const key = view.getPkKey(row)
          targets.set(action, current => current === view && !view.destroyed && current.currentRowExplicit && current.currentRow === row
            && key !== undefined && view.primaryKey === primaryKey && view.getPkKey(row) === key
            && row[primaryKey] === id && view.effectivePkFields.length === fields.length
            && fields.every((name, index) => view.effectivePkFields[index] === name && row[name] === values[index])
            && action.dataViewKey === dataViewKey && action.field === field && action.idField === idField && matchesValue())
        }
      } catch {
        // 未选分支可能尚不可用。没有原目标的动作即使稍后能解析，也不得提交。
        targets.set(action, () => false)
      }
    }
    capture(action.then)
  }
  capture(root)
  return {targets,navigation,saves,hosts,links}
}

/** 正式行键及整行输入必须与原查询一致，避免点击前换键后误派发给同表另一对象。 */
function hostReadFields(refs: ReturnType<typeof hostRowReferences>, keyFields: readonly string[]) {
  const names = new Set(refs.filter((ref): ref is string => typeof ref === 'string'))
  if (refs.includes(hostKey) || refs.includes(hostObject)) {
    for (const field of keyFields) names.add(field)
  }
  return [...names]
}

/** 首次确认时固定动作的去向，未选择分支的变动不影响本次决定。 */
function captureActionLinks(action: ActionDescriptor) {
  const {action:kind,then} = action
  const matches = () => action.action === kind && action.then === then
  if (action.action === 'discard-changes' || action.action === 'navigate' || action.action === 'open' || action.action === 'set-field') {
    const {confirmMessage,confirmTitle,confirmType} = action
    return () => matches() && action.confirmMessage === confirmMessage
      && action.confirmTitle === confirmTitle && action.confirmType === confirmType
  }
  if (action.action !== 'confirm') return matches
  const {message,title,confirmType,onConfirm,onCancel} = action
  return (confirmed?: boolean) => matches() && action.message === message && action.title === title
    && action.confirmType === confirmType && (confirmed === undefined
      || (confirmed ? action.onConfirm === onConfirm : action.onCancel === onCancel))
}

/** 仅按宿主提供的结果证明复核，保持方法接收者为生成该证明的对象。 */
function captureHostResultCheck(result:unknown):()=>void {
  const check = result !== null && typeof result === 'object' && 'assertCurrent' in result
    ? result.assertCurrent : undefined
  return () => {if (typeof check === 'function') Reflect.apply(check,result,[])}
}

/** 显式空值表示没有目标，只有事件和宿主都未提供行时才使用当前行。 */
function navigationRowSource(options: ActionExecutionOptions): 'event' | 'scope' | 'current' {
  if (options.eventArgs?.length) return 'event'
  return options.scope && Object.hasOwn(options.scope, 'row') ? 'scope' : 'current'
}
