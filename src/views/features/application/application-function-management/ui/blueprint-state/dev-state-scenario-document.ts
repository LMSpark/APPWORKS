/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-document
 * 职责：随选中节点加载、编辑和保存场景定义，提供历史快照预览和恢复。
 * 边界：对照已保存的空间标识及定义视图，恢复只更新草稿。
 * AI用途：核对预览与恢复正文一致，提示用户复查后显式保存。
 */
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { DataView } from '@spark-appworks/spark-data'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import { lowcodeApi } from '@/platform-adapters/lowcode-http'
import { prepareScenarioDefinitionSave } from '@/services/project/scenario-definition-save-receipt'
import type { StatusMessage } from './dev-state-shared'
import {
  definitionViews,
  scenarioHistoryViews,
  scenarioHistoryViewsFingerprint,
  assertScenarioHistoryViewsCurrent,
} from './dev-state-scenario-helpers'

/** 绑定当前场景文档、加载代次和已保存的空间标识，防止旧响应覆盖新选择。 */
export type DevStateScenarioDocumentOptions = Readonly<{
  /** 本次设计所用的共享场景定义。 */
  scenarioDefinitionDocument: ShallowRef<ProjectBlueprintDomain.ScenarioDefinitionDocument | null>
  /** 区分同一场景定义的不同编辑版本。 */
  scenarioDefinitionRevision: Ref<number>
  /** 保留页面数据场景的装配错误。 */
  pageDataError: Ref<string | null>
  /** 跟踪当前选择的场景读取进度。 */
  scenarioLoad: { value: number }
  /** 最近确认保存的数据空间标识。 */
  persistedDataSpaceId: ComputedRef<string>
  /** 标记场景引用是否尚待确认。 */
  sceneBindingPending: ComputedRef<boolean>
  /** 蓝图树中当前选中的节点。 */
  selectedNode: ComputedRef<ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null>
  /** 持有当前蓝图稿件及选择状态的编辑器。 */
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  /** 向当前工作区追加有类别的进度消息。 */
  addStatus: (text: string, type?: StatusMessage['type']) => void
}>

export function createDevStateScenarioDocumentApi(options: DevStateScenarioDocumentOptions) {
  let releaseScenarioDocument = () => {}

  function installScenarioDocument(document: ProjectBlueprintDomain.ScenarioDefinitionDocument | null): void {
    releaseScenarioDocument()
    options.scenarioDefinitionDocument.value?.dispose()
    options.scenarioDefinitionDocument.value = document
    const views = document ? scenarioHistoryViews(document) : []
    const changed = () => { options.scenarioDefinitionRevision.value++ }
    const events = ['editingChanged', 'editingDiscarded', 'rowsChanged', 'mutatingChanged'] as const
    for (const view of views) for (const event of events) view.events.on(event, changed)
    releaseScenarioDocument = () => { for (const view of views) for (const event of events) view.events.off(event, changed) }
    changed()
  }

  function selectedScenarioMatches(id: string): boolean {
    return options.persistedDataSpaceId.value === id && !options.sceneBindingPending.value
  }

  async function loadSelectedScenarioViews(forceReload = false): Promise<void> {
    const scenarioId = options.persistedDataSpaceId.value
    const generation = ++options.scenarioLoad.value
    options.pageDataError.value = null
    const previous = options.scenarioDefinitionDocument.value
    if (previous?.scenarioId !== scenarioId && options.currentEditor.value.hasPendingScenarioVersionAttempt) {
      throw new Error('SCENARIO_VIEW_VERSION_UNKNOWN: 原场景快照结果未核验，不能切换或释放其定义owner')
    }
    if (!scenarioId || options.sceneBindingPending.value) { installScenarioDocument(null); return }
    const workspace = options.currentEditor.value
    const nodeId = options.selectedNode.value?.nodeId
    const token = lowcodeApi.readRequestScope().token
    const current = () => generation === options.scenarioLoad.value && options.currentEditor.value === workspace &&
      options.selectedNode.value?.nodeId === nodeId && selectedScenarioMatches(scenarioId) &&
      lowcodeApi.readRequestScope().token === token
    if (!forceReload && previous?.scenarioId === scenarioId && workspace.getScenarioDefinitions(scenarioId) === previous.dataSet) return
    if (forceReload && previous?.isDirty) throw new Error('SCENARIO_VIEW_UNSAVED: 请先保存或撤销当前定义修改')
    installScenarioDocument(null)
    try {
      const dataSet = await workspace.loadScenarioDefinitions({ scenarioId })
      if (!current()) return
      if (forceReload) {
        const source = dataSet.getView('DataViewDefinition')
        if (!source) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 正式元数据缺少定义视图')
        const snapshot = await source.previewSource()
        if (!current()) return
        if (snapshot.version !== null) {
          await source.adoptSource(snapshot)
          if (!current()) return
        }
        for (const name of Object.keys(ProjectBlueprintDomain.ScenarioDefinitionRecords.resources)) {
          const view = dataSet.getView(name)
          if (!view) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 正式元数据缺少定义视图')
          await view.refresh()
          if (!current()) return
        }
      }
      const document = await ProjectBlueprintDomain.ScenarioDefinitionDocument.open(dataSet, scenarioId)
      if (!current()) { document.dispose(); return }
      installScenarioDocument(document)
    } catch (error) {
      if (!current()) return
      options.pageDataError.value = `场景 ${scenarioId} 视图配置加载失败: ${String(error)}`
      throw error
    }
  }

  async function createSelectedScenarioViews(): Promise<void> {
    const scenarioId = options.persistedDataSpaceId.value
    const nodeId = options.selectedNode.value?.nodeId
    if (options.sceneBindingPending.value) throw new Error('场景绑定尚未正式保存并回读，不能创建场景视图')
    if (!scenarioId || !nodeId) throw new Error('请先绑定现有业务场景')
    const document = options.scenarioDefinitionDocument.value
    if (document?.scenarioId !== scenarioId || document.isPersisted || document.isDirty) throw new Error('请先加载尚无配置的正式场景')
    const modelView = document.dataSet.getView('Base_DataModel')
    if (!modelView) throw new Error('正式模型目录尚未加载')
    if (modelView.queryContext['dataSpaceId'] !== scenarioId) throw new Error('正式模型查询目标与场景不一致')
    if (!modelView.isCompleteResult() || modelView.hasUnconfirmedSave || modelView.hasEditingChanges() ||
      modelView.dirtyTracking.hasPendingChanges()) throw new Error('正式模型目录未完整读取或仍有待确认修改')
    const target = captureScenarioVersionTarget()
    const ids = new Set<string>()
    const models = modelView.rows
    if (models.length === 0) throw new Error('当前场景没有正式模型，不能创建视图草稿')
    const tables: Record<string, unknown> = {}
    for (const model of models) {
      if (['rowid', 'Name', 'dataSetId'].some(field => modelView.fieldAccess(model, field).read !== 'visible')) {
        throw new Error('正式模型标识、名称或场景归属不可读')
      }
      const id = model['rowid'], name = model['Name']
      if (model['dataSetId'] !== scenarioId || typeof id !== 'string' || id.length === 0 || id !== id.trim() || ids.has(id) ||
        typeof name !== 'string' || name.length === 0 || name !== name.trim() || Object.hasOwn(tables, name)) {
        throw new Error('正式模型归属不符、标识或名称无效或重复')
      }
      ids.add(id)
      Object.defineProperty(tables, name, { enumerable: true, value: { modelBinding: { modelId: id, modelName: name }, views: { default: {} } } })
    }
    await document.setText(JSON.stringify({ ...JSON.parse(document.getText()), tables }))
    target.assertCurrent()
    options.scenarioDefinitionRevision.value++
    options.pageDataError.value = null
    options.addStatus('已按正式模型新建场景视图草稿，请检查并保存', 'info')
  }

  /** 版本请求绑定实际工作区、节点与共享文件，迟到结果不能落入新的选择。 */
  function captureScenarioVersionTarget() {
    const workspace = options.currentEditor.value
    const file = options.scenarioDefinitionDocument.value
    const nodeId = options.selectedNode.value?.nodeId
    const token = lowcodeApi.readRequestScope().token
    if (options.sceneBindingPending.value) throw new Error('场景绑定尚未正式保存并回读，不能操作场景设计器')
    if (!file || !selectedScenarioMatches(file.scenarioId)) throw new Error('场景视图文件尚未加载或选择已切换')
    const assertCurrent = (): void => {
      if (options.currentEditor.value !== workspace || options.scenarioDefinitionDocument.value !== file || options.selectedNode.value?.nodeId !== nodeId
        || !selectedScenarioMatches(file.scenarioId) || lowcodeApi.readRequestScope().token !== token) {
        throw new Error('SCENARIO_VIEW_SCOPE_STALE: 场景版本目标已切换')
      }
    }
    const source = definitionViews(file).find(view => view.tableName === 'DataViewDefinition')
    if (!source) throw new Error('正式定义视图缺失')
    return { document: file, source, scenarioId: file.scenarioId, assertCurrent }
  }

  async function writeScenarioViewText(text: string): Promise<void> {
    const target = captureScenarioVersionTarget()
    await target.document.setText(text)
    target.assertCurrent(); options.scenarioDefinitionRevision.value++; options.pageDataError.value = null
  }

  async function saveScenarioViewText(): Promise<string | undefined> {
    const target = captureScenarioVersionTarget()
    const save = prepareScenarioDefinitionSave({dataSet: target.document.dataSet, scenarioId: target.scenarioId,
      views: target.document.viewSelectors, assertCurrent: target.assertCurrent})
    const receipt = await save()
    if (receipt.state === 'not-submitted') throw Error('缺少场景定义保存回执')
    options.scenarioDefinitionRevision.value++
    return receipt.followUpError?.message
  }

  async function listScenarioVersions(): ReturnType<DataView['listSourceVersions']> {
    const target = captureScenarioVersionTarget()
    const versions = await target.source.listSourceVersions()
    target.assertCurrent()
    return versions
  }

  async function previewScenarioVersion(version: string | number): Promise<string> {
    const target = captureScenarioVersionTarget()
    const text = await target.source.previewSourceVersion(version)
    target.assertCurrent()
    return text
  }

  async function createScenarioVersion(): Promise<void> {
    const target = captureScenarioVersionTarget()
    await target.source.createSourceVersion()
    target.assertCurrent()
  }

  async function restoreScenarioVersion(version: string | number, previewText: string): Promise<void> {
    const target = captureScenarioVersionTarget()
    const views = scenarioHistoryViews(target.document)
    const baseline = scenarioHistoryViewsFingerprint(views)
    const hasChanges = () => target.document.isDirty || views.some(view =>
      view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
    if (hasChanges()) throw new Error('SCENARIO_VIEW_UNSAVED: 请先处理当前定义修改')
    const current = target.document.getText()
    const verified = await target.source.previewSourceVersion(version)
    target.assertCurrent()
    assertScenarioHistoryViewsCurrent(target.document, views, baseline)
    if (verified !== previewText) throw new Error('SCENARIO_VIEW_PREVIEW_CHANGED: 快照与预览不一致')
    if (hasChanges() || target.document.getText() !== current) throw new Error('SCENARIO_VIEW_UNSAVED: 预览期间定义已改变')
    await target.document.setText(verified)
    target.assertCurrent()
    assertScenarioHistoryViewsCurrent(target.document, views)
    options.scenarioDefinitionRevision.value++
    options.pageDataError.value = null
    options.addStatus('已将所选历史快照恢复到定义草稿，请检查并显式保存', 'info')
  }

  return {
    installScenarioDocument,
    loadSelectedScenarioViews,
    createSelectedScenarioViews,
    writeScenarioViewText,
    saveScenarioViewText,
    listScenarioVersions,
    previewScenarioVersion,
    createScenarioVersion,
    restoreScenarioVersion,
  }
}
