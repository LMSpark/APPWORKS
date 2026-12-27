/**
 * @module app:services/page-design/page-design-operation-guard
 * 职责：按 allowedOperations 为 pageDesign 编辑器生成对象级受限门面，未放行操作域的方法调用即失败。
 * 边界：只拦截方法调用与 nodeTree 属性读取，不改变领域对象状态；交付保存与闸门评估仍使用原编辑器。
 * AI用途：排查 model_script 为何被拒绝调用某个编辑方法时，用本模块确认操作域映射。
 */
import type { PageTool, PageToolFileName, ProjectBlueprint, ProjectWorkspace } from '@spark-appworks/spark-project-model'
import { DataSet, DataView } from '@spark-appworks/spark-data'
import { PAGE_TOOL_FILE_NAMES, ScenarioDefinitionRecords } from '@spark-appworks/spark-project-model'
import type { PageDesignAllowedOperations, PageDesignRunContext } from '@/services/page-design/page-design-gates'

type OperationDomain = keyof PageDesignAllowedOperations
type EditorMember = keyof ProjectWorkspace | keyof ProjectBlueprint | keyof PageTool

const METHOD_DOMAINS: Readonly<Record<string, OperationDomain>> = {
  editNodeTree: 'nodeTree',
  getNodeTree: 'nodeTree',
  nodeTree: 'nodeTree',
  loadScenarioDefinitions: 'dataSet',
  getScenarioDefinitions: 'dataSet',
  replaceBlueprintChildren: 'blueprint',
  replaceBlueprintTree: 'blueprint',
  readBlueprintPlanningInputs: 'blueprint',
  readProjectPlanningInput: 'blueprint',
} satisfies Partial<Record<EditorMember, OperationDomain>>

const STORAGE_METHODS = new Set<string>(['loadScenarioViews', 'createScenarioViews', 'getScenarioViews', 'saveScenarioViews',
  'verifyScenarioViews', 'previewScenarioViewsRemote', 'adoptScenarioViews', 'listScenarioVersions', 'previewScenarioVersion',
  'createScenarioVersion', 'getScenarioVersionStatus', 'verifyScenarioVersionAttempt',
  'saveDirtyScenarioDefinitions', 'prepareDirtyScenarioSave', 'dispose',
] satisfies Array<keyof ProjectWorkspace>)

const PAGE_FILE_OWNER_METHODS = new Set<string>([
  'bindFileDataView', 'unbindCleanFileDataViews', 'hydrateFileText', 'markLoaded', 'markUnloaded',
] satisfies Array<keyof PageTool>)

const FILE_METHODS = new Set<string>([
  'setFileText', 'getFileText', 'writePageFile', 'readPageFileText',
] satisfies Array<keyof PageTool | keyof ProjectBlueprint>)

const FILE_DOMAINS: Readonly<Record<PageToolFileName, OperationDomain>> = {
  'rule.json': 'nodeTree',
  'script.js': 'script',
  'style.css': 'style',
}

function pageFileName(name: unknown): PageToolFileName | undefined {
  return PAGE_TOOL_FILE_NAMES.find(candidate => candidate === name)
}

function readFileName(args: readonly unknown[]): PageToolFileName | undefined {
  const first = args[0]
  if (typeof first === 'string') return pageFileName(first)
  if (first !== null && typeof first === 'object' && 'fileName' in first) return pageFileName(first.fileName)
  return undefined
}

function resolveDomain(name: string, args: readonly unknown[]): OperationDomain | undefined {
  if (FILE_METHODS.has(name)) {
    const fileName = readFileName(args)
    if (fileName === undefined) throw Error('PAGE_DESIGN_OPERATION_FORBIDDEN: 缺少已登记的页面文件名')
    return FILE_DOMAINS[fileName]
  }
  return METHOD_DOMAINS[name]
}

function isWrappable(value: unknown): value is object {
  if (value === null || typeof value !== 'object') return false
  if (Array.isArray(value) || value instanceof Promise) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto !== null && proto !== Object.prototype
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return value instanceof Promise
}

function isValidProjectWorkspace(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false
  return 'project' in value && 'loadScenarioDefinitions' in value
}

type WrapEditorContext = Readonly<{
  assertAllowed: (name: string, args: readonly unknown[]) => void
  assertScene: (target: object, property: string, args?: readonly unknown[]) => void
  beginWrite: (target: object, method: string, args: readonly unknown[]) => (() => (result: unknown) => void) | undefined
  wrapResult: (value: unknown) => unknown
  proxies: WeakMap<object, object>
}>

function wrapEditorTarget(target: ProjectWorkspace, context: WrapEditorContext): ProjectWorkspace
function wrapEditorTarget(target: object, context: WrapEditorContext): object
function wrapEditorTarget(target: object, context: WrapEditorContext): object {
  const cached = context.proxies.get(target)
  if (cached !== undefined) return cached
  const proxy = new Proxy(target, {
    set(raw, property, value) {
      if (raw instanceof DataSet || raw instanceof DataView) {
        throw Error('PAGE_DESIGN_STORAGE_INTERNAL: 定义视图只允许通过编辑方法修改')
      }
      return Reflect.set(raw, property, value, raw)
    },
    get(raw, property) {
      if (typeof property === 'string') context.assertScene(raw, property)
      const value: unknown = Reflect.get(raw, property, raw)
      if (typeof property !== 'string') return value
      if (typeof value === 'function') {
        return (...args: unknown[]): unknown => {
          context.assertAllowed(property, args)
          context.assertScene(raw, property, args)
          const capture = context.beginWrite(raw, property, args)
          const editNodeTreeCallback:unknown=args[0]
          if(property==='editNodeTree'&&typeof editNodeTreeCallback==='function'){
            const guardedEdit=(...callbackArgs:unknown[]):unknown=>{
              context.assertAllowed(property,args)
              const result:unknown=Reflect.apply(editNodeTreeCallback,undefined,callbackArgs)
              if(isPromiseLike(result))return result.then(edited=>{context.assertAllowed(property,args);return edited})
              context.assertAllowed(property,args)
              return result
            }
            const edited: unknown = Reflect.apply(value, raw, [guardedEdit, ...args.slice(1)])
            if (isPromiseLike(edited)) return edited.then(result => {
              capture?.()(result)
              return context.wrapResult(result)
            })
            capture?.()(edited)
            return context.wrapResult(edited)
          }
          const result: unknown = Reflect.apply(value, raw, args)
          const finish = capture?.()
          // 查询没有写入回调，返回脚本前仍须确认原运行和定义视图有效。
          if (isPromiseLike(result)) return result.then(resolved => {
            context.assertAllowed(property, args)
            context.assertScene(raw, property, args)
            finish?.(resolved)
            return context.wrapResult(resolved)
          })
          finish?.(result)
          return context.wrapResult(result)
        }
      }
      context.assertAllowed(property, [])
      return context.wrapResult(value)
    },
  })
  context.proxies.set(target, proxy)
  return proxy
}

/** 返回同一实例的操作门面；存储owner始终内部使用，定义数据只从DataSet入口访问。 */
export function guardPageDesignEditor(editor: ProjectWorkspace, allowedOperations: PageDesignAllowedOperations | undefined,
  run?: PageDesignRunContext | (() => void)): ProjectWorkspace {
  const assertCurrent = typeof run === 'function' ? run : run?.assertCurrent
  const beginWrite: WrapEditorContext['beginWrite'] = (target, method, args) => {
    if (!run || typeof run === 'function') return
    if (target instanceof DataView && DEFINITION_EDITS.has(method)) {
      return run.definitionDrafts?.begin(target, { method, input: args[0], toolCall: run.toolCall })
    }
    if (!run.beginFileWrite) return
    if (method !== 'setFileText' && method !== 'writePageFile' && method !== 'editNodeTree') return
    const name = method === 'editNodeTree' ? 'rule.json' : readFileName(args)
    const command = args[0]
    const requested = method === 'writePageFile' && command !== null && typeof command === 'object' && 'pageId' in command
      ? command.pageId : undefined
    if (!name || (target !== editor.project && target !== editor.project.getActivePage()) ||
      (requested !== undefined && requested !== run.pageId)) {
      throw new Error('PAGE_DESIGN_REQUEST_MISMATCH: 只能编辑本轮页面文件')
    }
    const finish = run.beginFileWrite(name, run.toolCall)
    return () => finish
  }
  const assertScene: WrapEditorContext['assertScene'] = (target, property, args) => {
    if (!run || typeof run === 'function' || property === 'then') return
    const scope = run.scenarioId
    if (target === editor && args && property === 'checkPageDesignScenario' && args[0] !== scope) {
      throw Error('PAGE_DESIGN_SCENARIO_SCOPE: 只能核对本次声明的场景')
    }
    if (target === editor && args && (property === 'loadScenarioDefinitions' || property === 'getScenarioDefinitions')) {
      const input = args[0]
      const requested = property === 'loadScenarioDefinitions' && typeof input === 'object' &&
        input !== null && 'scenarioId' in input ? input.scenarioId : input
      if (!scope?.trim() || requested !== scope) throw Error('PAGE_DESIGN_SCENARIO_SCOPE: 未指定本轮目标场景或场景不匹配')
    }
    if (!(target instanceof DataSet) && !(target instanceof DataView)) return
    assertCurrent?.()
    const scene = scope ? editor.getScenarioDefinitions(scope) : null
    if (!scene || (target instanceof DataSet ? target !== scene : !isRunDefinitionView(target, scene, scope))) {
      throw Error('PAGE_DESIGN_SCENARIO_SCOPE: 原场景或定义视图已失效')
    }
    if (target instanceof DataView && target.commitMode !== 'staged' && DEFINITION_EDITS.has(property)) {
      throw Error('PAGE_DESIGN_STORAGE_INTERNAL: 场景定义只允许暂存编辑')
    }
    const operations = target instanceof DataSet ? SCENE_ACCESS : DEFINITION_VIEW_ACCESS
    if (!operations.has(property)) throw Error(`PAGE_DESIGN_STORAGE_INTERNAL: ${property} 不属于脚本定义编辑操作`)
  }
  const proxies = new WeakMap<object, object>()
  const assertAllowed = (name: string, args: readonly unknown[]): void => {
    assertCurrent?.()
    if (STORAGE_METHODS.has(name)) throw new Error(`PAGE_DESIGN_STORAGE_INTERNAL: ${name} 仅供资源存储适配使用，请通过场景定义DataSet操作`)
    if(PAGE_FILE_OWNER_METHODS.has(name))throw new Error(`PAGE_DESIGN_STORAGE_INTERNAL: ${name} 仅由宿主绑定正式文件DataView`)
    const domain = resolveDomain(name, args)
    if (domain !== undefined && allowedOperations?.[domain] === false) {
      throw new Error(`PAGE_DESIGN_OPERATION_FORBIDDEN: ${name} 属于未放行的操作域 ${domain}`)
    }
  }
  const wrapResult = (value: unknown): unknown => {
    if (isPromiseLike(value)) return value.then(wrapResult)
    if (isWrappable(value)) return wrapEditorTarget(value, { assertAllowed, assertScene, beginWrite, wrapResult, proxies })
    return value
  }
  const facade = wrapEditorTarget(editor, { assertAllowed, assertScene, beginWrite, wrapResult, proxies })
  if (!isValidProjectWorkspace(facade)) throw new Error('PAGE_DESIGN_GUARD_FAILED: 门面构造失败')
  return facade
}

/** 保存与脚本使用同一文件操作域，未知文件不能交付。 */
export function canDeliverPageFile(name: string, operations?: PageDesignAllowedOperations): boolean {
  const file = pageFileName(name)
  return file !== undefined && operations?.[FILE_DOMAINS[file]] !== false
}

// 只开放正式定义查询和草稿编辑。保存、批次核验和资源装配属于宿主。
const SCENE_ACCESS = new Set(['scenarioId', 'getView', 'destroyed'])
const DEFINITION_EDITS = new Set([
  'updateEditingValue', 'updateEditingMember', 'editRowById', 'addRow', 'removeRow', 'discardEditingRows', 'discardPendingChanges',
])
const DEFINITION_VIEW_ACCESS = new Set([
  'tableName', 'viewId', 'rows', 'currentRow', 'columns', 'queryColumns', 'loadingError', 'getPkKey',
  'getRowById', 'getEditingRow', 'getEditingPatch', 'getDirtyChanges', 'hasEditingChanges', 'editingRows',
  'fieldAccess', 'editActionState', 'createActionState', 'deleteActionState', 'viewActionState',
  'loadFromServer', 'refresh', ...DEFINITION_EDITS,
])

function isRunDefinitionView(view: DataView, scene: DataSet, scope: string | undefined): boolean {
  return !view.destroyed && view.dataSet === scene && scene.getView(view.tableName, view.viewId) === view &&
    view.queryContext['dataSpaceId'] === scope && view.dataTable?.resourceType === 'file' &&
    Object.entries(ScenarioDefinitionRecords.resources).some(([table, resource]) =>
      table === view.tableName && resource === view.dataTable?.resourceId)
}
