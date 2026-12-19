/**
 * @module @spark-appworks/spark-ai:agent/native-runtime/native-script-context
 * 职责：构建 native script 可访问的受控上下文，封装路径上下文、动作调用、回调和失败结果。
 * 边界：只暴露白名单脚本能力，不泄露浏览器全局对象、不绕过 Host 工具审批，也不直接修改业务存储。
 * AI用途：编写或审查 AI 生成脚本时，用本模块确认脚本能调用哪些 API、错误如何返回。
 */
import { readJsonProperty } from '@spark-appworks/spark-json-document'
import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import { JsonSchemaValidator, type JsonParams, type JsonSchemaValidateOptions } from '@spark-appworks/spark-json-document'
import { AiAgentToolResult, type AiAgentRuntimeHostContext } from '../tool-runtime'
import type { AiApiActionMetadata, AiApiObjectMetadata, AiApiResultApiRef } from '../../class-model'

type MethodTarget = Readonly<Record<string, unknown>>
/** 原生脚本传入的回调，按实际动作约定接收参数并返回处理结果。 */
type ScriptCallback = (...args: readonly unknown[]) => unknown
/** 脚本调用动作时可提供的 JSON 参数对象或回调，由动作签名区分用途。 */
type ScriptActionArg = JsonParams | ScriptCallback
/** Ai Native Path Context 的运行上下文。 */
type AiNativePathContext = Readonly<{
  /** 从 root 到当前 API 对象的路径段（属性/action 名序列）。 */
  segments: readonly string[]
  /** 可选 Host 运行时上下文，供 takesContext action 注入。 */
  host?: AiAgentRuntimeHostContext
}>
type ApiMethod = (first: AiNativePathContext | JsonParams, second?: JsonParams) => unknown

type ApiProxyState = Readonly<{
  value: Promise<unknown>
  api: AiApiObjectMetadata
  resolved: ResolvedValue
  validateOptions: JsonSchemaValidateOptions
}>

type ResolvedValue = {
  settled: boolean
  value?: unknown
}

/** Ai Api Script Context Command 的命令参数。 */
export type AiApiScriptContextCommand = Readonly<{
  /** 业务实例对象，作为 script 上下文的 root target。 */
  instance: unknown
  /** 该实例对应的 API 对象元数据（actions/attributes 白名单）。 */
  api: AiApiObjectMetadata
  /** 路径与 Host 上下文，供 action 调用链传递。 */
  ctx: AiNativePathContext
  /** 参数校验选项，控制 schema 校验严格度。 */
  validateOptions?: JsonSchemaValidateOptions
}>

/** Execute Ai Api Action Command 的命令参数。 */
export type ExecuteAiApiActionCommand = Readonly<{
  /** 接收 action 调用的业务 target 对象。 */
  target: unknown
  /** 待执行的 API action 元数据。 */
  action: AiApiActionMetadata
  /** script 传入的参数或 callback，归一化前原始形态。 */
  args: ScriptActionArg
  /** 路径与 Host 上下文，供 takesContext action 使用。 */
  ctx: AiNativePathContext
  /** 参数校验选项，控制 schema 校验严格度。 */
  validateOptions?: JsonSchemaValidateOptions
}>

type PreparedActionArgs = Readonly<{
  /** 通过校验的 JSON 参数，异步子对象就绪后仍使用这份快照。 */
  args: JsonParams
  /** 只保留声明允许的原生函数，调用时不传入校验占位值。 */
  callback?: ScriptCallback
}>

type ExecuteAiApiActionValueCommand = Readonly<{
  target: unknown
  action: AiApiActionMetadata
  prepared: PreparedActionArgs | AiAgentToolResult<never>
  ctx: AiNativePathContext
}>

type CreateResolvedApiSurfaceCommand = Readonly<{
  target: unknown
  api: AiApiObjectMetadata
  ctx: AiNativePathContext
  options: ApiProxyOptions
  validateOptions: JsonSchemaValidateOptions
}>

type WrapResultApisCommand = Readonly<{
  value: unknown
  resultApis: readonly AiApiResultApiRef[]
  ctx: AiNativePathContext
  validateOptions: JsonSchemaValidateOptions
}>

type CreateResultProxyCommand = Readonly<{
  value: Promise<unknown>
  resultApis: readonly AiApiResultApiRef[]
  path: readonly string[]
  ctx: AiNativePathContext
  validateOptions: JsonSchemaValidateOptions
}>

type CreateResolvedResultProxyCommand = Readonly<{
  value: unknown
  resultApis: readonly AiApiResultApiRef[]
  path: readonly string[]
  ctx: AiNativePathContext
  validateOptions: JsonSchemaValidateOptions
}>

type CreateResultPathSurfaceCommand = CreateResultProxyCommand & Readonly<{
  options: ApiProxyOptions
}>

type CreateResolvedResultPathSurfaceCommand = Readonly<{
  value: unknown
  resultApis: readonly AiApiResultApiRef[]
  path: readonly string[]
  ctx: AiNativePathContext
  options: ApiProxyOptions
  validateOptions: JsonSchemaValidateOptions
}>

type CallApiMethodCommand = Readonly<{
  method: ApiMethod
  target: MethodTarget
  action: AiApiActionMetadata
  ctx: AiNativePathContext
  args: JsonParams
}>

type ApiProxyOptions = Readonly<{
  /** true：可被 await；false：await 解包后的 facade，不再暴露 then 以免 Promise 递归采纳。 */
  awaitable: boolean
}>

export function createAiApiScriptContext(
  command: AiApiScriptContextCommand,
): Readonly<Record<string, unknown>> {
  const validateOptions = command.validateOptions ?? {}
  const proxy = createResolvedApiSurface({
    target: command.instance,
    api: command.api,
    ctx: command.ctx,
    options: {awaitable: false},
    validateOptions,
  })
  const context: Record<string, unknown> = {}
  for (const action of command.api.actions) {
    context[action.name] = (...args: readonly unknown[]) => {
      const fn = readScriptProxyProperty(proxy, action.name)
      if (!isScriptCallable(fn)) {
        throw new Error(`${command.api.kind}.${action.name} script proxy is not callable`)
      }
      return fn(...args)
    }
  }
  for (const attribute of command.api.attributes ?? []) {
    Object.defineProperty(context, attribute.name, {
      enumerable: true,
      get: () => readScriptProxyProperty(proxy, attribute.name),
    })
  }
  return context
}

export async function executeAiApiAction(
  command: ExecuteAiApiActionCommand,
): Promise<AiAgentToolResult<unknown>> {
  return await executeAiApiActionValue({
    target: command.target,
    action: command.action,
    prepared: prepareActionArgs(command.action, [command.args], command.validateOptions ?? {}),
    ctx: command.ctx,
  })
}

/** 等待异步子对象前就固定本次调用。回调单独保存，其余参数只交付校验器返回的 JSON。 */
function prepareActionArgs(
  action: AiApiActionMetadata,
  supplied: readonly unknown[],
  options: JsonSchemaValidateOptions,
): PreparedActionArgs | AiAgentToolResult<never> {
  const normalized = normalizeScriptActionArgList(action, supplied)
  if (normalized === undefined) {
    return AiAgentToolResult.failCode(
      'SCHEMA_VALIDATION_FAILED',
      `${action.name} 的实参数量或形态与声明不符。`,
      '请按动作指南传入位置参数或具名对象。',
    )
  }
  const acceptsCallback = actionRequiresRun(action)
  const args = acceptsCallback ? {...normalized} : normalized
  const run = acceptsCallback && Object.hasOwn(args, 'run') ? args['run'] : undefined
  const callback = isScriptCallable(run) ? run : undefined
  const validation = JsonSchemaValidator.readValidatedParams(
    callback ? {...args, run: action.runCallback ? {} : null} : args,
    action.paramsSchema,
    options,
  )
  if (validation.value === undefined) {
    return AiAgentToolResult.failCode(
      'SCHEMA_VALIDATION_FAILED',
      `${action.name} 参数不符合 paramsSchema: ${JsonSchemaValidator.formatJsonValidationIssues(validation.issues)}`,
      '先读取 model_action_guide 或脚本上下文对应方法的 paramsSchema，再按 schema 修正参数。',
    )
  }
  if (acceptsCallback && !callback) {
    return AiAgentToolResult.failCode(
      'SCHEMA_VALIDATION_FAILED',
      `${action.name} requires a callback argument; compatible { run } must be a function.`,
      `${action.name} 需要 callback 参数；见 model_action_guide（ClassModel 知识索引）与 RECOVERY_HINT。`,
    )
  }
  const rest = action.restParameter
  if (rest !== undefined && !Array.isArray(validation.value[rest])) {
    return AiAgentToolResult.failCode('SCHEMA_VALIDATION_FAILED', `${action.name}.${rest} 必须是数组。`)
  }
  return {args: validation.value, ...(callback ? {callback} : {})}
}

function executeAiApiActionValue(
  command: ExecuteAiApiActionValueCommand,
): AiAgentToolResult<unknown> | Promise<AiAgentToolResult<unknown>> {
  if (command.prepared instanceof AiAgentToolResult) return command.prepared
  if (!isMethodTarget(command.target)) {
    return AiAgentToolResult.failCode(
      'FUNCTION_NOT_IMPLEMENTED',
      `${command.action.name} 未实现方法 "${command.action.methodName}"`,
      '检查业务 class 是否实现了 ClassModel 声明的 methodName。',
    )
  }
  const method = command.target[command.action.methodName]
  if (!isApiMethod(method)) {
    return AiAgentToolResult.failCode(
      'FUNCTION_NOT_IMPLEMENTED',
      `${command.action.name} 未实现方法 "${command.action.methodName}"`,
      '检查业务 class 是否实现了 ClassModel 声明的 methodName。',
    )
  }
  const raw: unknown = command.prepared.callback
    ? Reflect.apply(method, command.target, [command.prepared.callback])
    : callApiMethod({method, target: command.target, action: command.action, ctx: command.ctx, args: command.prepared.args})
  if (isPromiseLike(raw)) {
    return Promise.resolve(raw).then(value => wrapRawActionResult(value))
  }
  return wrapRawActionResult(raw)
}

function wrapRawActionResult(raw: unknown): AiAgentToolResult<unknown> {
  if (raw instanceof AiAgentToolResult) return raw
  return AiAgentToolResult.ok(raw)
}

/**
 * 脚本动作执行失败时抛出的异常，保留动作名称和原始结果，供调用方定位失败步骤。
 * @property actionName 在所属模型中定位声明的动作。
 * @property result 触发失败判定的原动作结果。
 */
export class AiApiScriptActionFailure extends Error {
    /** 创建 Ai Api Script Action Failure 实例。 */
public constructor(
    public readonly actionName: string,
    public readonly result: AiAgentToolResult<unknown>,
  ) {
    const first = result.checks?.[0]
    super(first === undefined ? `${actionName} failed` : `${first.code}: ${first.message}`)
  }
}

function createApiProxyState(
  value: Promise<unknown>,
  api: AiApiObjectMetadata,
  validateOptions: JsonSchemaValidateOptions,
): ApiProxyState {
  const resolved: ResolvedValue = { settled: false }
  void value.then(target => {
    resolved.settled = true
    resolved.value = target
  }, () => undefined) // 缓存观察分支不重复抛错；原value仍向脚本传播失败。
  return { value, api, resolved, validateOptions }
}

function createApiSurface(
  state: ApiProxyState,
  ctx: AiNativePathContext,
  options: ApiProxyOptions,
): unknown {
  return new Proxy({}, {
    get(_target, property) {
      if (options.awaitable && property === 'then') {
        return (onFulfilled?: ((value: unknown) => unknown) | null, onRejected?: ((reason: unknown) => unknown) | null) => state.value.then(
          target => onFulfilled?.(createResolvedApiSurface({
            target,
            api: state.api,
            ctx,
            options: { awaitable: false },
            validateOptions: state.validateOptions,
          })),
          onRejected,
        )
      }
      if (options.awaitable && property === 'catch') {
        return (onRejected?: ((reason: unknown) => unknown) | null) => state.value.then(
          target => createResolvedApiSurface({
            target,
            api: state.api,
            ctx,
            options: { awaitable: false },
            validateOptions: state.validateOptions,
          }),
        ).catch(onRejected)
      }
      if (options.awaitable && property === 'finally') {
        return (onFinally?: (() => void) | null) => state.value.then(
          target => createResolvedApiSurface({
            target,
            api: state.api,
            ctx,
            options: { awaitable: false },
            validateOptions: state.validateOptions,
          }),
        ).finally(onFinally)
      }
      if (property === 'then' || property === 'catch' || property === 'finally') {
        return undefined
      }
      if (typeof property !== 'string') return undefined

      const action = state.api.actions.find(candidate => candidate.name === property)
      if (action !== undefined) {
        return (...args: readonly unknown[]) => {
          const prepared = prepareActionArgs(action, args, state.validateOptions)
          const invoke = (target: unknown) => callApiActionInScriptValue({target, action, prepared, ctx})
          return wrapResultApis({
            value: state.resolved.settled ? invoke(state.resolved.value) : state.value.then(invoke),
            resultApis: action.resultApis ?? [],
            ctx,
            validateOptions: state.validateOptions,
          })
        }
      }

      const propertyApi = resolvePropertyApi(state.api, property)
      if (state.resolved.settled) {
        const propertyValue = readJsonProperty(state.resolved.value, property)
        return propertyApi === undefined
          ? snapshotScriptData(propertyValue)
          : createResolvedApiSurface({
            target: propertyValue,
            api: propertyApi,
            ctx,
            options,
            validateOptions: state.validateOptions,
          })
      }

      return createApiSurface(
        createApiProxyState(
          state.value.then(target => readJsonProperty(target, property)),
          propertyApi ?? state.api,
          state.validateOptions,
        ),
        ctx,
        options,
      )
    },
  })
}

function createResolvedApiSurface(command: CreateResolvedApiSurfaceCommand): unknown {
  return new Proxy({}, {
    get(_target, property) {
      if (command.options.awaitable && property === 'then') {
        return (onFulfilled?: ((value: unknown) => unknown) | null, onRejected?: ((reason: unknown) => unknown) | null) => Promise.resolve(command.target).then(
          () => onFulfilled?.(createResolvedApiSurface({
            target: command.target,
            api: command.api,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          })),
          onRejected,
        )
      }
      if (command.options.awaitable && property === 'catch') {
        return (onRejected?: ((reason: unknown) => unknown) | null) => Promise.resolve(
          createResolvedApiSurface({
            target: command.target,
            api: command.api,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).catch(onRejected)
      }
      if (command.options.awaitable && property === 'finally') {
        return (onFinally?: (() => void) | null) => Promise.resolve(
          createResolvedApiSurface({
            target: command.target,
            api: command.api,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).finally(onFinally)
      }
      if (property === 'then' || property === 'catch' || property === 'finally') {
        return undefined
      }
      if (typeof property !== 'string') return undefined

      const action = command.api.actions.find(candidate => candidate.name === property)
      if (action !== undefined) {
        return (...args: readonly unknown[]) => wrapResultApis({
          value: callApiActionInScriptValue({
            target: command.target,
            action,
            prepared: prepareActionArgs(action, args, command.validateOptions),
            ctx: command.ctx,
          }),
          resultApis: action.resultApis ?? [],
          ctx: command.ctx,
          validateOptions: command.validateOptions,
        })
      }

      const propertyValue = readJsonProperty(command.target, property)
      const propertyApi = resolvePropertyApi(command.api, property)
      if (propertyApi !== undefined) {
        return createResolvedApiSurface({
          target: propertyValue,
          api: propertyApi,
          ctx: command.ctx,
          options: command.options,
          validateOptions: command.validateOptions,
        })
      }
      return snapshotScriptData(propertyValue)
    },
  })
}

function callApiActionInScriptValue(command: ExecuteAiApiActionValueCommand): unknown {
  const result = executeAiApiActionValue(command)
  if (isPromiseLike(result)) {
    return result.then(value => unwrapActionResult(command.action.name, value))
  }
  return unwrapActionResult(command.action.name, result)
}

function unwrapActionResult(actionName: string, result: AiAgentToolResult<unknown>): unknown {
  if (!result.ok) {
    throw new AiApiScriptActionFailure(actionName, result)
  }
  return result.data
}

function wrapResultApis(command: WrapResultApisCommand): unknown {
  if (command.resultApis.length === 0) {
    return isPromiseLike(command.value)
      ? Promise.resolve(command.value).then(snapshotScriptData)
      : snapshotScriptData(command.value)
  }
  if (!isPromiseLike(command.value)) {
    return createResolvedResultProxy({
      value: command.value,
      resultApis: command.resultApis,
      path: [],
      ctx: command.ctx,
      validateOptions: command.validateOptions,
    })
  }
  return createResultProxy({
    value: Promise.resolve(command.value),
    resultApis: command.resultApis,
    path: [],
    ctx: command.ctx,
    validateOptions: command.validateOptions,
  })
}

function snapshotScriptData(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  const prototype: unknown = Object.getPrototypeOf(value)
  // 数据副本可编辑；原实例的变更仍须经过声明的 action。
  return Array.isArray(value) || prototype === Object.prototype || prototype === null ? deepClone(value) : value
}

function createResolvedResultProxy(command: CreateResolvedResultProxyCommand): unknown {
  return createResolvedResultPathSurface({
    value: command.value,
    resultApis: command.resultApis,
    path: command.path,
    ctx: command.ctx,
    options: { awaitable: true },
    validateOptions: command.validateOptions,
  })
}

function createResultProxy(command: CreateResultProxyCommand): unknown {
  return createResultPathSurface({
    value: command.value,
    resultApis: command.resultApis,
    path: command.path,
    ctx: command.ctx,
    options: { awaitable: true },
    validateOptions: command.validateOptions,
  })
}

function createResultPathSurface(command: CreateResultPathSurfaceCommand): unknown {
  const api = command.resultApis.find(ref => samePath(ref.resultPath, command.path))?.api
  if (api !== undefined) {
    return createApiSurface(
      createApiProxyState(command.value, api, command.validateOptions),
      command.ctx,
      command.options,
    )
  }
  return new Proxy({}, {
    get(_target, property) {
      if (command.options.awaitable && property === 'then') {
        return (onFulfilled?: ((value: unknown) => unknown) | null, onRejected?: ((reason: unknown) => unknown) | null) => command.value.then(
          target => onFulfilled?.(createResolvedResultPathSurface({
            value: target,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          })),
          onRejected,
        )
      }
      if (command.options.awaitable && property === 'catch') {
        return (onRejected?: ((reason: unknown) => unknown) | null) => command.value.then(
          target => createResolvedResultPathSurface({
            value: target,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).catch(onRejected)
      }
      if (command.options.awaitable && property === 'finally') {
        return (onFinally?: (() => void) | null) => command.value.then(
          target => createResolvedResultPathSurface({
            value: target,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).finally(onFinally)
      }
      if (property === 'then' || property === 'catch' || property === 'finally') {
        return undefined
      }
      if (typeof property !== 'string') return undefined
      const nextPath = [...command.path, property]
      return createResultPathSurface({
        value: command.value.then(target => readJsonProperty(target, property)),
        resultApis: command.resultApis,
        path: nextPath,
        ctx: command.ctx,
        options: command.options,
        validateOptions: command.validateOptions,
      })
    },
  })
}

function createResolvedResultPathSurface(command: CreateResolvedResultPathSurfaceCommand): unknown {
  const api = command.resultApis.find(ref => samePath(ref.resultPath, command.path))?.api
  if (api !== undefined) {
    return createResolvedApiSurface({
      target: command.value,
      api,
      ctx: command.ctx,
      options: command.options,
      validateOptions: command.validateOptions,
    })
  }
  return new Proxy({}, {
    get(_target, property) {
      if (command.options.awaitable && property === 'then') {
        return (onFulfilled?: ((value: unknown) => unknown) | null, onRejected?: ((reason: unknown) => unknown) | null) => Promise.resolve(command.value).then(
          () => onFulfilled?.(createResolvedResultPathSurface({
            value: command.value,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          })),
          onRejected,
        )
      }
      if (command.options.awaitable && property === 'catch') {
        return (onRejected?: ((reason: unknown) => unknown) | null) => Promise.resolve(
          createResolvedResultPathSurface({
            value: command.value,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).catch(onRejected)
      }
      if (command.options.awaitable && property === 'finally') {
        return (onFinally?: (() => void) | null) => Promise.resolve(
          createResolvedResultPathSurface({
            value: command.value,
            resultApis: command.resultApis,
            path: command.path,
            ctx: command.ctx,
            options: { awaitable: false },
            validateOptions: command.validateOptions,
          }),
        ).finally(onFinally)
      }
      if (property === 'then' || property === 'catch' || property === 'finally') {
        return undefined
      }
      if (typeof property !== 'string') return undefined
      const nextPath = [...command.path, property]
      return createResolvedResultPathSurface({
        value: readJsonProperty(command.value, property),
        resultApis: command.resultApis,
        path: nextPath,
        ctx: command.ctx,
        options: command.options,
        validateOptions: command.validateOptions,
      })
    },
  })
}

function resolvePropertyApi(api: AiApiObjectMetadata, property: string): AiApiObjectMetadata | undefined {
  const attributeApi = api.attributes?.find(attribute => attribute.name === property)?.api
  if (attributeApi !== undefined) return attributeApi
  for (const action of api.actions) {
    const found = action.resultApis?.find(ref => ref.resultPath.length === 1 && ref.resultPath[0] === property)
    if (found !== undefined) return found.api
  }
  return undefined
}

function readScriptProxyProperty(proxy: unknown, property: string): unknown {
  if (proxy === null || (typeof proxy !== 'object' && typeof proxy !== 'function')) {
    return undefined
  }
  return Reflect.get(proxy, property)
}

function isMethodTarget(value: unknown): value is MethodTarget {
  return value !== null && typeof value === 'object'
}

function isScriptCallable(value: unknown): value is ScriptCallback {
  return typeof value === 'function'
}

function isApiMethod(value: unknown): value is ApiMethod {
  return typeof value === 'function'
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  if (value === null) return false
  if (typeof value !== 'object' && typeof value !== 'function') return false
  return typeof Reflect.get(value, 'then') === 'function'
}

function callApiMethod(command: CallApiMethodCommand): unknown {
  if (command.action.takesContext === true) return command.method.call(command.target, command.ctx, command.args)
  if (command.action.takesContext === false) {
    return Reflect.apply(command.method, command.target, projectPositionalArgs(command.action, command.args))
  }
  return command.method.length >= 2
    ? command.method.call(command.target, command.ctx, command.args)
    : command.method.call(command.target, command.args)
}

function actionRequiresRun(action: AiApiActionMetadata): boolean {
  // 手工注册的 run: true 可另带待校验字段。DTS 则以声明为准，包括同名的 unknown 数据。
  return action.runCallback ?? (action.paramsSchema.properties?.['run'] === true)
}

function projectPositionalArgs(action: AiApiActionMetadata, args: JsonParams): readonly unknown[] {
  if (action.namedArgument) return [args]
  const values: unknown[] = []
  for (const name of Object.keys(action.paramsSchema.properties ?? {})) {
    // 具名输入允许跳过前面的可选参数，不能把继承成员传入这个空位。
    const value = Object.hasOwn(args, name) ? args[name] : undefined
    if (name === action.restParameter && Array.isArray(value)) values.push(...value)
    else values.push(value)
  }
  return values
}

/** 解析原生位置实参或完整具名对象。只在此处决定形态，不把已经归一化的对象再次包装。 */
function normalizeScriptActionArgList(
  action: AiApiActionMetadata,
  args: readonly unknown[],
): Readonly<Record<string, unknown>> | undefined {
  const schema = action.paramsSchema
  const properties = schema.properties ?? {}
  const names = Object.keys(properties)
  const first = names[0]
  const single = args[0]
  const rest = action.restParameter
  if (rest !== undefined && names.at(-1) !== rest) return undefined
  if (action.namedArgument) {
    if (!args.length && action.namedArgument === 'optional') return {}
    return args.length === 1 && isRecord(single) ? single : undefined
  }
  if (args.length === 1 && isRecord(single)) {
    const named = names.some(name => Object.hasOwn(single, name))
    if (named || first === undefined || actionRequiresRun(action)
      || (first !== rest && !schemaAcceptsObject(properties[first], schema['$defs']))) {
      return rest !== undefined && !Object.hasOwn(single, rest) ? {...single, [rest]: []} : single
    }
  }
  if (rest === undefined && args.length > names.length) return undefined
  const entries: Array<[string, unknown]> = []
  for (const [index, name] of names.entries()) {
    if (name === rest) entries.push([name, args.slice(index)])
    else if (index < args.length && (args[index] !== undefined || schema.required?.includes(name))) {
      entries.push([name, args[index]])
    }
  }
  return Object.fromEntries(entries)
}

function schemaAcceptsObject(schema: unknown, definitions: unknown, visited = new Set<string>()): boolean {
  if (schema === true) return true
  if (!isRecord(schema)) return false
  const ref = schema['$ref']
  if (typeof ref === 'string' && ref.startsWith('#/$defs/') && isRecord(definitions)) {
    if (visited.has(ref)) return false
    visited.add(ref)
    const name = ref.slice('#/$defs/'.length).replaceAll('~1', '/').replaceAll('~0', '~')
    return schemaAcceptsObject(definitions[name], definitions, visited)
  }
  const type = schema['type']
  if (type === 'object') return true
  if (Array.isArray(type) && type.includes('object')) return true
  return ['anyOf', 'oneOf', 'allOf'].some(keyword => {
    const branches = schema[keyword]
    return Array.isArray(branches) && branches.some(branch => schemaAcceptsObject(branch, definitions, new Set(visited)))
  })
}

function samePath(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((part, index) => part === right[index])
}
