/**
 * @module app:services/page-design/page-design-inline-delivery
 * 职责：交付活跃 pageDesign runner 本轮的页面文件和场景定义 DataView 变更。
 * 边界：只读取当前 ProjectWorkspace 投影并提交正式 DataView 回执，不创建 AI run owner。
 * AI用途：理解 pageDesign inline runner 的提交结果与待保存状态。
 */
import type { DefinitionDrafts } from './page-design-definition-drafts'
import type { PageToolFileName, ProjectWorkspace } from '@spark-appworks/spark-project-model'
import { PAGE_TOOL_FILE_NAMES, ScenarioDefinitionRecords } from '@spark-appworks/spark-project-model'
import {pageFileResourceViewId} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import type {DataSet, DataSetSaveChangesResult, DataView} from '@spark-appworks/spark-data'
import {
  toError,
  type AiDeliveryArtifact,
  type AiDeliveryMode, type AiDeliveryResult,
  type AiDeliveryPort,
} from '@/services/ai/ai-delivery-port'
import {
  capturePageDesignOperations,
  isPageDesignDataSetOnlyMode,
  type PageDesignAllowedOperations,
} from '@/services/page-design/page-design-gates'
import { canDeliverPageFile } from './page-design-operation-guard'
import {prepareScenarioDefinitionSave} from '@/services/project/scenario-definition-save-receipt'

// --- delivery ---

/** 每次派发独立创建，引用只在本地交付期间有效，不作为服务端批次键。 */
export type PageDesignFileCall = Readonly<{
  /** 原蓝图节点调用的页面工具 ID，提交前复核活动实例。 */
  pageId:string
  /** 本次选中的工作文件名，对应唯一 ProjectToolFile 命名视图。 */
  name:PageToolFileName
  /** 预检前捕获的候选正文，仅比对原编辑行，不覆盖后续人工稿。 */
  text:string
}>
/** 返回原调用与 DataSet 分项，不以同名同文或编辑状态推断本次成功。 */
export type SavePageDesignFile = (call:PageDesignFileCall)=>Promise<Readonly<{
  call:PageDesignFileCall
  receipt:DataSetSaveChangesResult
}> | undefined>

/** pageDesign Agent Run 落盘时携带的 editor 与 pageId 上下文。 */
export type PageDesignDeliveryContext = Readonly<{
  /** 页面设计工作区编辑器。 */
  editor: ProjectWorkspace
  /** 当前页面节点 id。 */
  pageId: string
  /** 运行器只移交本次发生变化的文件，直接人工交付沿用显式保存范围。 */
  changedFileNames?: readonly PageToolFileName[]
  /** 本轮页面设计引用的场景定义草稿。 */
  definitionDrafts?: DefinitionDrafts
  /** 选中规则时先做整批预检，规则实际派发前在宿主复核之后再次检查。 */
  assertRuleReady?: () => void
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
  /** 配对本次智能任务、候选成果与交付回执。 */
  requestId?: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId?: string
  /** 通过工具原保存入口提交指定文件。 */
  savePageFile?: SavePageDesignFile
}>

/** Create Page Design Delivery Port Options 的调用配置。 */
export type CreatePageDesignDeliveryPortOptions = Readonly<{
  /** 交付模式（manual 或 auto）。 */
  mode: AiDeliveryMode
  /** 是否执行实际落盘保存。 */
  shouldSave: boolean
  /** 限定保存的文件名列表（省略则保存全部 dirty 文件）。 */
  saveFileNames?: readonly PageToolFileName[]
  /** 限定本轮可采用的交付动作。 */
  allowedOperations?: PageDesignAllowedOperations
  /** 通过工具原保存入口提交指定文件。 */
  savePageFile?: SavePageDesignFile
}>

/** 本次交付的明确文件范围及允许操作；省略范围与非法空范围语义不同。 */
type PageDesignDeliverySelection = Pick<CreatePageDesignDeliveryPortOptions, 'saveFileNames' | 'allowedOperations'>
/** 内联交付设置；沿用已确定的目标范围并显式决定是否实际保存。 */
type PageDesignInlineDeliveryOptions = PageDesignDeliverySelection & Readonly<{
  /** 控制采纳后是否触发文件保存。 */
  autoSave: boolean;
  /** 通过工具原保存入口提交指定文件。 */
  savePageFile?: SavePageDesignFile
}>

export function createPageDesignInlineDeliveryPort(options: PageDesignInlineDeliveryOptions): AiDeliveryPort<PageDesignDeliveryContext> {
  const mode: AiDeliveryMode = options.autoSave ? 'auto' : 'manual'
  return createPageDesignDeliveryPort({
    mode,
    shouldSave: options.autoSave,
    ...(options.saveFileNames === undefined ? {} : { saveFileNames: Object.freeze([...options.saveFileNames]) }),
    ...(options.allowedOperations === undefined ? {} : { allowedOperations: capturePageDesignOperations(options.allowedOperations) }),
    ...(options.savePageFile === undefined ? {} : {savePageFile:options.savePageFile}),
  })
}

function createPageDesignDeliveryPort(
  options: CreatePageDesignDeliveryPortOptions,
): AiDeliveryPort<PageDesignDeliveryContext> {
  return {
    mode: options.mode,
    async save(context) {
      const {editor, pageId, requestId, scenarioId, assertCurrent} = context
      const sameTarget = () => context.editor === editor && context.pageId === pageId
        && context.requestId === requestId && context.scenarioId === scenarioId
      const page = editor.project.getActivePage()
      if (page?.pageId !== pageId) throw new Error('PAGE_DESIGN_REQUEST_MISMATCH: 交付页面已改变')
      const dirtyFileNames = readDirtyPageFileNames(editor)
      const selectedNames = resolveDeliveryTargetFileNames(dirtyFileNames, options.saveFileNames)
      const targetNames = isPageDesignDataSetOnlyMode(options.allowedOperations) ? [] : selectedNames.filter(name =>
        canDeliverPageFile(name, options.allowedOperations) && context.changedFileNames?.includes(name) !== false)
      const artifactNames = options.saveFileNames ?? dirtyFileNames
      const scene = scenarioId === undefined ? null : editor.getScenarioDefinitions(scenarioId)
      if (scenarioId !== undefined && scene === null) throw new Error('PAGE_DESIGN_SCENARIO_MISSING: 场景尚未加载')
      const sceneViews = scene === null || scenarioId === undefined ? [] : definitionViews(scene, scenarioId)
      const sceneDirty = sceneViews.some(hasDefinitionDraft)
      const selection = context.definitionDrafts?.select(sceneViews)
      const shouldSaveScene = options.allowedOperations?.dataSet !== false && sceneDirty && selection?.length !== 0
      const sceneArtifact: AiDeliveryArtifact[] = scene === null || scenarioId === undefined ? [] : [{ kind: 'scenario-view', name: scenarioId, status: sceneDirty ? 'dirty' : 'skipped' }]
      if (!options.shouldSave || (targetNames.length === 0 && !shouldSaveScene)) {
        return {
          mode: options.mode,
          status: 'skipped',
          artifacts: [...createFilteredPageFileArtifacts({ artifactNames, dirtyFileNames, shouldSave: options.shouldSave }), ...sceneArtifact],
        }
      }
      const savePageFile=context.savePageFile??options.savePageFile
      if(targetNames.length>0&&savePageFile===undefined)throw new Error('PAGE_TOOL_FILE_SAVE_DATAVIEW_REQUIRED: AI autoSave 缺少当前活跃 DataView owner')
      if(targetNames.length>0&&!page.isLoaded)throw new Error('PAGE_DESIGN_REQUEST_MISMATCH: AI交付页面未就绪')
      const fileSaves: Array<() => Promise<void>> = []
      const dispatched = new Set<PageToolFileName>()
      const fileFollowUpErrors: string[] = []
      if(targetNames.length>0){
        if(savePageFile===undefined)throw new Error('PAGE_TOOL_FILE_SAVE_DATAVIEW_REQUIRED: AI autoSave owner缺失')
        for (const name of targetNames) {
          const text = page.getFileText(name)
          const assertFile = page.captureFileDelivery(name)
          fileSaves.push(async () => {
            assertCurrent?.()
            if (name === 'rule.json') context.assertRuleReady?.()
            try { if (!assertFile()) throw new Error('原草稿已撤回或替换') } catch (cause) {
              throw new Error(`PAGE_DESIGN_FILE_CHANGED: ${name} 的原查询、绑定、草稿或编辑许可已失效`, {cause})
            }
            if (!sameTarget() || editor.project.getActivePage() !== page || !page.isLoaded || page.getFileText(name) !== text) {
              throw new Error(`PAGE_DESIGN_FILE_CHANGED: ${name} 的页面或草稿已变化，请另行保存`)
            }
            const call = Object.freeze({pageId, name, text})
            dispatched.add(name)
            const outcome = await savePageFile(call)
            const receipt = outcome?.call === call ? outcome.receipt : undefined
            // 已调用保存的文件即使编辑态已清除，也必须独立核对原次汇总和唯一分项。
            const expectedView = pageFileResourceViewId(pageId, name)
            if (!receipt
              || !matchesFileReceipt(receipt, expectedView)
              || (!page.isFileDirty(name) && page.getFileText(name) !== text)) {
              throw new Error(`PAGE_DESIGN_FILE_RECEIPT: ${name} 缺少本次文件保存分项`)
            }
            // 仅后续处理失败时，已核对的本次保存仍成立。
            if (receipt.followUpError) fileFollowUpErrors.push(`${name} 已确认保存，后续处理失败：${receipt.followUpError.message}`)
          })
        }
      }
      if (targetNames.includes('rule.json')) context.assertRuleReady?.()
      let scenarioBatchId: string | undefined
      let scenarioSettlement: AiDeliveryResult['scenarioSettlement']
      let submitScene: ReturnType<typeof prepareScenarioDefinitionSave> | undefined
      if (scene && shouldSaveScene && scenarioId !== undefined) {
        try {
          if (selection && scene.saveJournal.views.some(view => view.state === 'unknown')) {
            throw Error('场景定义存在其他批次待核回执，请先独立核验原次')
          }
          submitScene = prepareScenarioDefinitionSave({dataSet: scene, scenarioId,
            onJournal: journal => {
              scenarioSettlement = Object.freeze(journal.views.map(({tableName, viewId, ids, state, confirmedCount}) =>
                Object.freeze({tableName, viewId, ids: Object.freeze([...ids]), state, confirmedCount})))
            },
            views: selection ?? sceneViews.map(({tableName, viewId}) => ({tableName, viewId})),
            assertCurrent: () => {
              assertCurrent?.()
              if (!sameTarget() || editor.project.getActivePage() !== page || editor.getScenarioDefinitions(scenarioId) !== scene) {
                throw Error('PAGE_DESIGN_REQUEST_MISMATCH: 交付页面或场景已变化')
              }
            }})
          scenarioBatchId = scene.saveJournal.batchId ?? undefined
        } catch (cause) {submitScene = () => Promise.reject(toError(cause))}
      }
      // 具名文件共享同一个 DataSet，各自提交和结算。场景定义由独立 DataSet 持有。
      const fileResults = (async () => {
        const results: Array<PromiseSettledResult<void>> = []
        for (const save of fileSaves) {
          try {
            await save()
            results.push({status: 'fulfilled', value: undefined})
          } catch (reason) {
            results.push({status: 'rejected', reason})
          }
        }
        return results
      })()
      const sceneSave = submitScene?.()
      const scenarioResults = Promise.allSettled(sceneSave ? [sceneSave] : [])
      const [files, scenarios] = await Promise.all([fileResults, scenarioResults])
      const sceneResult = scenarios[0]
      const sceneOutcome = sceneResult?.status === 'fulfilled' ? sceneResult.value : undefined
      const errors = [...files, ...scenarios].flatMap(result => result.status === 'rejected' ? [toError(result.reason).message] : [])
      errors.push(...fileFollowUpErrors)
      if (sceneOutcome?.state === 'not-submitted') errors.push('场景定义未提交，缺少实际保存分项')
      if (sceneOutcome?.state === 'confirmed' && sceneOutcome.followUpError) {
        errors.push(`场景定义保存已确认，后续处理失败：${sceneOutcome.followUpError.message}`)
      }
      const remainingFiles = new Set(page.getDirtyFileNames())
      const scenePending = selection ? selection.some(({ tableName, viewId, ids }) => {
        const view = scene?.getView(tableName, viewId)
        return !view || view.hasUnconfirmedSave || ids.some(id => view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id))
      }) : scene !== null && scenarioId !== undefined && definitionViews(scene, scenarioId).some(hasDefinitionDraft)
      const sceneStatus = scenePending ? 'dirty' : sceneOutcome?.state === 'confirmed' ? 'saved'
        : sceneOutcome?.state === 'not-submitted' ? 'skipped' : 'dirty'
      const artifacts: AiDeliveryArtifact[] = [...targetNames.map((name, index): AiDeliveryArtifact => ({kind: 'page-file', name,
        status: remainingFiles.has(name) ? 'dirty' : files[index]?.status === 'fulfilled' ? 'saved' : 'skipped'})),
      ...sceneArtifact.map(artifact => ({...artifact, status: shouldSaveScene ? sceneStatus : artifact.status}))]
      const remaining: string[] = targetNames.filter((name, index) => files[index]?.status === 'fulfilled' && remainingFiles.has(name))
      if (sceneOutcome?.state === 'confirmed' && scenePending && scenarioId) remaining.push(scenarioId)
      if (remaining.length) errors.push(`本轮提交已确认，仍有修改待保存：${remaining.join('、')}`)
      const confirmed = targetNames.filter((_, index) => files[index]?.status === 'fulfilled')
      const unresolved = targetNames.filter((name, index) => dispatched.has(name) && files[index]?.status !== 'fulfilled')
      const notDispatched = targetNames.filter(name => !dispatched.has(name))
      if (errors.length && targetNames.length) {
        const summary = [requestId ? `原请求 ${requestId}` : `页面 ${pageId}`]
        if (confirmed.length) summary.push(`已确认：${confirmed.join('、')}`)
        if (unresolved.length) summary.push(`待核：${unresolved.join('、')}，请核对原次，勿重复提交`)
        if (notDispatched.length) summary.push(`未调用保存：${notDispatched.join('、')}`)
        errors.unshift(summary.join('；'))
      }
      return {
        mode: options.mode,
        status: errors.length === 0 ? 'saved' : 'failed',
        ...(scenarioId === undefined ? {} : {scenarioId}),
        ...(scenarioBatchId === undefined ? {} : { scenarioBatchId }),
        ...(scenarioSettlement === undefined ? {} : {scenarioSettlement}),
        ...(requestId === undefined ? {} : { requestId }),
        ...(targetNames.length ? { fileSettlement: { confirmed, unresolved, notDispatched } } : {}),
        artifacts,
        ...(errors.length === 0 ? {} : { message: errors.join('\n') }),
      }
    },
    trace() {
      return Promise.resolve()
    },
    rollback(context, error) {
      const dirtyFileNames = readDirtyPageFileNames(context.editor)
      const artifactNames = options.saveFileNames ?? dirtyFileNames
      const scenarioId = context.scenarioId
      const scene = scenarioId === undefined ? null : context.editor.getScenarioDefinitions(scenarioId)
      const sceneArtifacts: AiDeliveryArtifact[] = scene === null || scenarioId === undefined ? [] : [{ kind: 'scenario-view', name: scenarioId, status: definitionViews(scene, scenarioId).some(hasDefinitionDraft) ? 'dirty' : 'skipped' }]
      return Promise.resolve({
        mode: options.mode,
        status: 'skipped',
        artifacts: [...createFilteredPageFileArtifacts({ artifactNames, dirtyFileNames, shouldSave: false }), ...sceneArtifacts],
        message: error.message,
      })
    },
  }
}

/** 当前场景中可参加定义交付和原回执核验的视图。实际脏行由原 DataSet 捕获。 */
function definitionViews(dataSet: DataSet, target: string): DataView[] {
  return Object.entries(ScenarioDefinitionRecords.resources).flatMap(([name, resourceId]) => {
    const table = dataSet.getTable(name)
    if (table?.resourceType !== 'file' || table.resourceId !== resourceId) throw new Error(`PAGE_DESIGN_SCENARIO_IDENTITY: 缺少正式定义资源 ${name}`)
    return table.viewList.filter(view => view.queryContext['dataSpaceId'] === target)
  })
}

function hasDefinitionDraft(view: DataView): boolean {
  return view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
}

function resolveDeliveryTargetFileNames(
  dirtyFileNames: readonly PageToolFileName[],
  saveFileNames: readonly PageToolFileName[] | undefined,
): PageToolFileName[] {
  if (saveFileNames === undefined) return [...dirtyFileNames]
  if (!Array.isArray(saveFileNames) || saveFileNames.length === 0
    || saveFileNames.some((name: unknown) => !PAGE_TOOL_FILE_NAMES.some(file => file === name))) {
    throw new Error('PAGE_DESIGN_SAVE_SCOPE_INVALID: 保存范围必须为非空有效文件名数组')
  }
  return dirtyFileNames.filter(name => saveFileNames.includes(name))
}

type CreateFilteredPageFileArtifactsOptions = Readonly<{
  artifactNames: readonly PageToolFileName[]
  dirtyFileNames: readonly PageToolFileName[]
  shouldSave: boolean
}>

function createFilteredPageFileArtifacts(
  options: CreateFilteredPageFileArtifactsOptions,
): readonly AiDeliveryArtifact[] {
  return options.artifactNames.map((name) => {
    const isDirty = options.dirtyFileNames.includes(name)
    if (!options.shouldSave) {
      return { kind: 'page-file', name, status: isDirty ? 'dirty' : 'skipped' }
    }
    return { kind: 'page-file', name, status: 'skipped' }
  })
}

function readDirtyPageFileNames(editor: ProjectWorkspace): PageToolFileName[] {
  return [...new Set(editor.project.readDirtyProjection().dirtyFiles)]
}

/** 一份工作文件只允许一次新增或更新。汇总、视图及行失败明细互相矛盾时保留原次待核。 */
function matchesFileReceipt(receipt: DataSetSaveChangesResult, expectedView: string): boolean {
  const item = receipt.viewResults[0]
  if (receipt.viewCount !== 1 || receipt.viewResults.length !== 1 ||
      item?.tableName !== 'ProjectToolFile' || item.viewId !== expectedView) return false
  const singleWrite = (item.createdCount === 1 && item.savedCount === 0) ||
    (item.createdCount === 0 && item.savedCount === 1)
  return singleWrite && receipt.createdCount === item.createdCount && receipt.savedCount === item.savedCount &&
    receipt.deletedCount === 0 && item.deletedCount === 0 &&
    receipt.appliedEditingRows === item.appliedEditingRows && (item.appliedEditingRows === 0 || item.appliedEditingRows === 1) &&
    receipt.failedEditingRows === 0 && item.failedEditingRows === 0 && receipt.failedCount === 0 && item.failedCount === 0 &&
    receipt.failedViews.length === 0 && item.failedIds.length === 0 && Object.keys(item.failedErrors).length === 0
}
