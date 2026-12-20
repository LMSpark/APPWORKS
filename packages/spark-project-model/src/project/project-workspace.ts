/**
 * @module @spark-appworks/spark-project-model:project/project-workspace
 * 职责：提供项目模型和页面配置域中的 project workspace 能力，支撑 navigation、page content、project session 或远程 IO。
 * 边界：不渲染 Vue 组件；定义数据空间由宿主正式装配，业务运行数据不在工作区维护。
 * AI用途：读取、生成或同步项目页面配置时，用本模块确认项目模型字段和 IO 边界。
 */
/**
 * ProjectWorkspace — 持有 ProjectBlueprint 并提交 IO（设计即编辑）。
 * 领域状态、事件与投影属于 ProjectBlueprint；谁 new 谁负责生命周期。
 */

import {isFileResourceReadbackConfirmed} from '@spark-appworks/spark-data'
import type {
  ProjectBlueprintTreeData,
} from '../blueprint/project-blueprint-node'
import type { ProjectBlueprintGateway } from '../io/project-blueprint-client'
import type { PageToolFileVersionSummary } from '../page/page-file'
import type {PageToolFileName} from '../page/page-file'
import type {PageTool} from '../page/page-tool'
import { ProjectBlueprint } from './project-blueprint'
import {ScenarioViewFile, ScenarioViewWriteNotAppliedError, type ScenarioViewSubmission} from '../scenario/scenario-view-file'
import { ScenarioViewConfig } from '../scenario/scenario-view-config'
import type {ScenarioSubmissionCapture, ScenarioSubmissionJournal} from '../scenario/scenario-submission-journal'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {ScenarioDefinitionRecords} from '../scenario/scenario-definition-records'
import {prepareScenarioDefinitionSave} from '../scenario/scenario-definition-save'
import {
  ProjectReferenceClient,
  type ProjectReferenceGateway,
  type ProjectPageReference,
  type ProjectSummary,
} from '../io/project-reference-client'

/** 按不透明请求scope读写共享场景文件；null仅表示宿主已确认文件不存在。 */
/** 宿主在任何可能写请求发出前交付的不可变快照身份。 */
export type ScenarioViewVersionAttempt = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string
  /** 定位共享场景配置所在的文件资源。 */
  resourceId: string
  /** 发起原操作时所处的执行域。 */
  scope: string
  /** 与原文件配对使用的版本编号。 */
  version: number
  /** 定位工具或场景中指定的文件。 */
  fileName: string
  /** 对应本次编辑、预览或写入的文件正文。 */
  text: string
}>

/** 页面可见的快照状态；原文本、scope和owner身份留在工作区。 */
export type ScenarioViewVersionAttemptStatus = Readonly<{
  /** 记录历史版本操作的派发与确认进度。 */
  state: 'idle' | 'pending' | 'unknown' | 'confirmed' | 'not-applied'
  /** 与原文件配对使用的版本编号。 */
  version: number | null
  /** 定位工具或场景中指定的文件。 */
  fileName: string | null
  /** 供调用方展示的任务或核验结果。 */
  message: string | null
}>

/**
 * 资源适配只在可证明本次固定N未应用时抛出。
 * @property resourceId 定位共享场景配置所在的文件资源。
 * @property scope 发起原操作时所处的执行域。
 * @property version 与原文件配对使用的版本编号。
 */
export class ScenarioViewVersionNotAppliedError extends Error {
  /** 记录已明确未应用的资源、执行范围和固定快照编号，无法核实结果时不得据此重试。 */
  constructor(readonly resourceId: string, readonly scope: string, readonly version: number,
    message = '该编号的场景快照未应用') {
    super(message)
    this.name = 'ScenarioViewVersionNotAppliedError'
  }
}

/** 宿主提供的场景文件读写、版本和提交记录能力。缺少写入能力时不能用读取结果推定已保存。 */
type ScenarioViewGateway = Readonly<{
  /** 派发前同步保存原捕获；重开仅核验，不恢复权限凭据或自动写入。 */
  submissionJournal?: ScenarioSubmissionJournal
  /** 读取当前场景访问所用执行域。 */
  readScope: () => string
  /** 按目标资源读取场景配置正文。 */
  readText: (scenarioId: string) => Promise<string | null>
  /**
   * 写入已加载场景；expectedText 是 ProjectWorkspace 刚捕获并核对的原文，未持久化草稿时为 null。
   * 仅资源适配器明确证明本次提交尚未应用且资源身份匹配时，才可抛 ScenarioViewWriteNotAppliedError；回读失败或超时必须保持未知。
   */
  writeText?: (scenarioId: string, text: string, expectedText?: string | null) => Promise<void>
  /** 列出指定场景文件的历史版本。 */
  listVersions?: (scenarioId: string) => Promise<PageToolFileVersionSummary[]>
  /** 按原文件与版本号读取历史内容。 */
  readVersion?: (scenarioId: string, version: number) => Promise<string>
  /** 为目标场景文件建立历史版本。 */
  createVersion?: (command: ScenarioViewVersionCreateCommand) => Promise<PageToolFileVersionSummary>
}>
/**
 * 给场景文件适配器的一次显式快照创建命令。版本由调用方按当前真实历史列表分配；适配器不得自行换号重试。
 */
export type ScenarioViewVersionCreateCommand = Readonly<{
  /** 本次快照所属的场景文件身份。 */
  scenarioId: string
  /** 调用方预先分配并需原样回执的快照编号。 */
  version: number
  /** 与已保存活动文件一致的精确快照原文。 */
  text: string
  /** 适配器在首次可能写入前同步捕获原attempt。 */
  onAttempt: (attempt: ScenarioViewVersionAttempt) => void
  /** 检查调用期间原工作区、scope和视图身份仍有效。 */
  assertCurrent?: () => void
  /** 紧邻新文件写入时检查发起操作，回读不依赖发起面板。 */
  assertDispatchCurrent?: () => void
}>
/** 读取明确场景文件，强制重载不得覆盖dirty。 */
type ScenarioViewLoadCommand = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 是否忽略已加载内容重新读取。 */
  forceReload?: boolean
}>
/** 用户显式新建的单场景合法文本，远端必须确认不存在。 */
type ScenarioViewCreateCommand = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 对应本次编辑、预览或写入的文件正文。 */
  text: string;
  /** 检查调用仍属于原实例和执行域，失效即中止。 */
  assertCurrent?: () => void
}>
/** 保存已持有场景owner，写前比较基线并写后真实读回。 */
type ScenarioViewSaveCommand = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 检查调用仍属于原实例和执行域，失效即中止。 */
  assertCurrent?: () => void
  /** 记录派发前捕获的场景提交信息。 */
  onAttempt?: (attempt: Readonly<{version: number; fileName: string}>) => void
  /** 派发写入前复核场景、调用和执行域。 */
  assertDispatchCurrent?: () => void }>
/** 接纳已展示的远端原文；异步读取前后核对调用方，失效时保留本地文件。 */
type ScenarioViewAdoptCommand = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 采纳预览前应匹配的本地修订号。 */
  expectedRevision: number;
  /** 已供核对的远端场景正文。 */
  previewText: string | null;
  /** 检查调用仍属于原实例和执行域，失效即中止。 */
  assertCurrent?: () => void
  /** 远端原文、格式、作用域与修订均确认后，紧邻替换同步执行；用于取消明确批准的原生视图修改。失败时不接纳远端。 */
  beforeApply?: () => void
}>

/** 场景编号快照操作，版本为非负安全整数，不是工具发布VersionId。 */
type ScenarioViewVersionCommand = Readonly<{
  /** 定位多个页面可共享的数据场景。 */
  scenarioId: string;
  /** 与原文件配对使用的版本编号。 */
  version: number
}>
/** 版本操作捕获的场景owner、请求scope和工作文本基线。 */
type ScenarioViewVersionContext = Readonly<{ scenarioId: string; scope: string; file: ScenarioViewFile; text: string; revision: number; key: string }>
type ScenarioVersionAttemptRecord = Readonly<{
  context: ScenarioViewVersionContext
  status: ScenarioViewVersionAttemptStatus
  attempt?: ScenarioViewVersionAttempt
}>
const emptyScenarioVersionStatus: ScenarioViewVersionAttemptStatus = Object.freeze({
  state: 'idle', version: null, fileName: null, message: null,
})

function scenarioVersionStatus(state: ScenarioViewVersionAttemptStatus['state'], attempt: ScenarioViewVersionAttempt,
  message: string): ScenarioViewVersionAttemptStatus {
  return Object.freeze({state, version: attempt.version, fileName: attempt.fileName, message})
}

/** 将工作区绑定到指定项目的蓝图读写服务，并按需提供项目引用和场景装配能力。 */
export type ProjectWorkspaceOptions = {
    /** 当前工作区绑定的应用标识，用于装配该应用的设计上下文。 */
projectId: string
    /** 项目蓝图语义网关。 */
blueprint: ProjectBlueprintGateway
    /** 跨项目引用语义网关。 */
projectReferences?: ProjectReferenceGateway
  /** 场景文件 IO 与不透明请求代次；缺少能力时明确拒绝，不回退页面文件。 */
  scenarioViews?: ScenarioViewGateway
  /** 按目标空间装配正式元数据DataSet；模型与资源身份由宿主核验，工作区不创建替代表。 */
  scenarioDefinitions?: (workspace: ProjectWorkspace, scenarioId: string, assertCurrent: () => void) => Promise<DataSet>
}

/**
 * 项目 IO 编排层：将 ProjectBlueprint 的操作委托到远端 API。
 */
export class ProjectWorkspace {
    /** 本工作区持有的应用蓝图实例，供本次页面设计与节点操作共同使用。 */
readonly project: ProjectBlueprint
  private readonly projectReferenceClient: ProjectReferenceClient | null
  private readonly blueprintGateway: ProjectBlueprintGateway
  private readonly scenarioGateway: ScenarioViewGateway | undefined
  private readonly definitionLoader: ProjectWorkspaceOptions['scenarioDefinitions']
  private readonly definitionDataSets = new Map<string, DataSet>()
  private readonly definitionLoads = new Map<string, Promise<DataSet>>()
  private disposed = false
  private scenarioScope: string | undefined
  private readonly scenarioFiles = new Map<string, ScenarioViewFile>()
  private readonly scenarioLoads = new Map<string, Promise<ScenarioViewFile>>()
  private readonly scenarioSaves = new Set<string>()
  private readonly scenarioSubmissionCaptures = new WeakMap<ScenarioViewFile, ScenarioSubmissionCapture>()
  private readonly recoveredScenarioSubmissions = new WeakSet<ScenarioViewFile>()
  private readonly scenarioVersionAttempts = new Map<string, ScenarioVersionAttemptRecord>()
  /** 原场景owner仍持有待提交或结果未知的快照attempt时，宿主不得释放该工作区。 */
  get hasPendingScenarioVersionAttempt(): boolean {
    let scope: string
    try {scope = this.scenarioGateway?.readScope() ?? ''} catch {return false}
    if (!scope.trim()) return false
    return [...this.scenarioVersionAttempts.values()].some(record => record.context.scope === scope
      && this.scenarioFiles.get(record.context.scenarioId) === record.context.file
      && (record.status.state === 'pending' || record.status.state === 'unknown'))
  }
  /** 固定项目身份与真实IO能力，持有场景scope缓存并编排可验证保存。 */

constructor(options: ProjectWorkspaceOptions) {
    const projectReferenceClient = options.projectReferences === undefined
      ? undefined
      : new ProjectReferenceClient(options.projectReferences)
    this.project = new ProjectBlueprint({ projectId: options.projectId })
    this.blueprintGateway = options.blueprint
    this.projectReferenceClient = projectReferenceClient ?? null
    this.scenarioGateway = options.scenarioViews
    this.definitionLoader = options.scenarioDefinitions
  }

  /** 取得本工作区为目标空间持有的正式定义DataSet；编辑真源是其中的DataView。 */
  public getScenarioDefinitions(scenarioId: string): DataSet | null {
    this.currentScenarioScope()
    const dataSet = this.definitionDataSets.get(this.requireScenarioId(scenarioId))
    return dataSet && !dataSet.destroyed ? dataSet : null
  }

  /**
   * 按显式目标空间加载正式元数据DataSet，同工作区与请求代次复用同一实例。
   * @param command scenarioId为被设计空间T；返回DataSet的身份是正式元数据空间C，二者不能互换。
   * @returns 定义视图按消费需要loadFromServer，使用DataView编辑/取消及DataSet.saveChanges提交。
   */
  public async loadScenarioDefinitions(command: Readonly<{scenarioId: string}>): Promise<DataSet> {
    const id = this.requireScenarioId(command.scenarioId), scope = this.currentScenarioScope()
    const cached = this.getScenarioDefinitions(id)
    if (cached) {await Promise.resolve(); this.assertScenarioScope(scope); return cached}
    const pending = this.definitionLoads.get(id)
    if (pending) {const dataSet = await pending; this.assertScenarioScope(scope); return dataSet}
    const loader = this.definitionLoader
    if (!loader) throw new Error('SCENARIO_DEFINITION_UNAVAILABLE: 宿主未提供正式元数据空间装配能力')
    const loading = Promise.resolve().then(() => loader(this, id, () => this.assertScenarioScope(scope))).then(dataSet => {
      try {
        this.assertScenarioScope(scope)
        if (dataSet.destroyed || !dataSet.scenarioId) throw new Error('SCENARIO_DEFINITION_IDENTITY: 元数据空间身份无效')
        this.definitionDataSets.set(id, dataSet)
        return dataSet
      } catch (error) {dataSet.destroy(); throw error}
    }).finally(() => {if (this.definitionLoads.get(id) === loading) this.definitionLoads.delete(id)})
    this.definitionLoads.set(id, loading)
    return loading
  }

  /** 立即提交工作区已有的定义修改。跨文件的全部保存须在首次等待前准备同一范围。 */
  public async saveDirtyScenarioDefinitions(): Promise<void> {
    const submit = this.prepareDirtyScenarioSave()
    await submit()
  }

  /**
   * 固定目标场景已改的定义视图及草稿。准备期间不创建提交日志，不选中数据库或工具文件。
   * @param assertCurrent 宿主在各场景派发和接收前核验本次工作区，切换后不得继续。
   * @returns 只能执行一次的提交。前项已确认后如后项换稿，保留两者并等待重新确认。
   */
  public prepareDirtyScenarioSave(assertCurrent?: () => void): () => Promise<void> {
    const scope = this.scenarioGateway && this.currentScenarioScope()
    const targets = this.dirtyScenarioIds.map(scenarioId => {
      const dataSet = this.getScenarioDefinitions(scenarioId)
      const views = dataSet && pendingDefinitionViews(dataSet, scenarioId)
      if (!dataSet || !views?.length) {
        throw new Error('SCENARIO_DEFINITION_UNAVAILABLE: 场景修改尚未接入正式定义DataSet，保留原草稿')
      }
      const selection = {views: views.map(({tableName, viewId}) => ({tableName, viewId}))}
      return {scenarioId, dataSet, selection, matches: dataSet.captureSaveTarget(selection)}
    })
    const check = () => {
      assertCurrent?.()
      if (scope !== undefined) this.assertScenarioScope(scope)
    }
    let started = false
    return async () => {
      if (started) throw new Error('SCENARIO_DEFINITION_USED: 本轮场景保存已经执行')
      started = true
      check()
      for (const {scenarioId, dataSet, selection, matches} of targets) {
        if (this.getScenarioDefinitions(scenarioId) !== dataSet || !matches(selection)) {
          throw new Error(`SCENARIO_DEFINITION_CHANGED: 场景 ${scenarioId} 的定义已变化，请核对后重新保存`)
        }
        const submit = prepareScenarioDefinitionSave({scenarioId, dataSet, views: selection.views, assertCurrent: check})
        const result = await submit()
        if (result.state === 'not-submitted') throw new Error(`场景 ${scenarioId} 的定义缺少本次保存回执`)
        if (result.followUpError) {
          throw new Error(`场景 ${scenarioId} 的定义写入已确认，后续处理失败：${result.followUpError.message}`, {cause: result.followUpError})
        }
      }
    }
  }

  /** 宿主释放工作区时销毁所属定义DataSet；未决快照attempt必须先核验，不能随owner释放。 */
  /** @throws 原快照仍pending或unknown时拒绝释放owner。 */
  public dispose(): void {
    if (this.hasPendingScenarioVersionAttempt) throw new Error('SCENARIO_VIEW_VERSION_UNKNOWN: 原场景快照结果未核验，不能释放其工作区owner')
    this.disposed = true
    for (const dataSet of this.definitionDataSets.values()) dataSet.destroy()
    this.definitionDataSets.clear(); this.definitionLoads.clear()
    this.scenarioFiles.clear(); this.scenarioLoads.clear()
  }

  /** 按场景标识取得已载入的共享配置文件。 */
  public getScenarioViews(scenarioId: string): ScenarioViewFile | null {
    this.currentScenarioScope()
    return this.scenarioFiles.get(this.requireScenarioId(scenarioId)) ?? null
  }

  /** 只标识由持久捕获恢复的文件owner；不表示提交已生效或允许写入。 */
  public isScenarioSubmissionRecovered(scenarioId: string): boolean {
    const file = this.getScenarioViews(scenarioId)
    return file !== null && file.saveStatus === 'unknown' && this.recoveredScenarioSubmissions.has(file)
  }

  /** 装载共享场景的视图与关系配置。 */
  public async loadScenarioViews(command: ScenarioViewLoadCommand): Promise<ScenarioViewFile> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const cached = this.scenarioFiles.get(scenarioId)
    if (cached !== undefined && command.forceReload !== true) {
      await Promise.resolve()
      this.assertScenarioScope(scope)
      return cached
    }
    if (this.scenarioSaves.has(JSON.stringify([scope, scenarioId]))) throw new Error('SCENARIO_VIEW_SAVE_PENDING: 该场景正在保存')
    if (cached?.isDirty === true) throw new Error('SCENARIO_VIEW_UNSAVED: 场景配置有未保存修改')
    const pending = this.scenarioLoads.get(scenarioId)
    if (pending !== undefined) {
      const file = await pending
      this.assertScenarioScope(scope)
      return file
    }
    const loading = this.readScenarioViews(scenarioId, scope).finally(() => {
      if (this.scenarioLoads.get(scenarioId) === loading) this.scenarioLoads.delete(scenarioId)
    })
    this.scenarioLoads.set(scenarioId, loading)
    const file = await loading
    this.assertScenarioScope(scope)
    return file
  }

  /** 为指定场景建立初始配置文件。 */
  public async createScenarioViews(command: ScenarioViewCreateCommand): Promise<ScenarioViewFile> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const file = ScenarioViewFile.createDraft(scenarioId, command.text)
    if (this.scenarioFiles.has(scenarioId) || this.scenarioLoads.has(scenarioId)) throw new Error('SCENARIO_VIEW_EXISTS: 场景文件已加载或正在加载')
    const remote = await this.requireScenarioGateway().readText(scenarioId)
    this.assertScenarioScope(scope)
    command.assertCurrent?.()
    if (remote !== null || this.scenarioFiles.has(scenarioId) || this.scenarioLoads.has(scenarioId)) throw new Error('SCENARIO_VIEW_EXISTS: 场景文件已存在，请加载现有文件')
    this.scenarioFiles.set(scenarioId, file)
    return file
  }

  private async readScenarioViews(scenarioId: string, scope: string): Promise<ScenarioViewFile> {
    const text = await this.requireScenarioGateway().readText(scenarioId)
    this.assertScenarioScope(scope)
    const capture = this.requireScenarioGateway().submissionJournal?.read(scenarioId)
    if (capture) {
      const restored = capture.baseline === null ? ScenarioViewFile.createDraft(scenarioId, capture.text) : new ScenarioViewFile(scenarioId, capture.baseline)
      restored.setText(capture.text)
      restored.beginSave(capture.text, capture.baseline); restored.markSaveUnknown()
      this.scenarioSubmissionCaptures.set(restored, capture)
      this.recoveredScenarioSubmissions.add(restored)
      this.scenarioFiles.set(scenarioId, restored)
      return restored
    }
    if (text === null) throw new Error('SCENARIO_VIEW_FILE_MISSING: 场景视图文件不存在，请显式新建')
    const current = this.scenarioFiles.get(scenarioId)
    if (current?.isDirty === true) throw new Error('SCENARIO_VIEW_UNSAVED: 装载期间产生未保存修改')
    const file = current ?? new ScenarioViewFile(scenarioId, text)
    if (current !== undefined) file.loadText(text)
    this.scenarioFiles.set(scenarioId, file)
    return file
  }

  /** 离开或切换项目时保护整个元数据空间的未结编辑，包含由其他操作负责的数据库草稿。 */
  public get hasPendingScenarioChanges(): boolean {
    if (this.scenarioGateway) this.currentScenarioScope()
    return [...this.scenarioFiles.values()].some(file => file.isDirty)
      || [...this.definitionDataSets.values()].some(dataSet => !dataSet.destroyed
        && Object.values(dataSet.tables).some(table => table.viewList.some(hasPendingChanges)))
  }

  /** 只列出需要处理场景正文或定义的目标空间，其他来源的编辑不扩大保存范围。 */
  public get dirtyScenarioIds(): string[] {
    if (this.scenarioGateway) this.currentScenarioScope()
    return [...new Set([...this.scenarioFiles.values()].filter(file => file.isDirty).map(file => file.scenarioId)
      .concat([...this.definitionDataSets].filter(([id, dataSet]) => pendingDefinitionViews(dataSet, id).length > 0).map(([id]) => id)))]
  }

  /** 提交当前共享场景的配置修改。 */
  public async saveScenarioViews(command: ScenarioViewSaveCommand): Promise<void> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const file = this.scenarioFiles.get(scenarioId)
    if (file === undefined) throw new Error('场景视图文件尚未加载')
    const gateway = this.requireScenarioGateway()
    const write = gateway.writeText
    if (write === undefined) throw new Error('当前平台未提供场景视图文件保存能力')
    const key = JSON.stringify([scope, scenarioId])
    if (this.scenarioSaves.has(key)) throw new Error('SCENARIO_VIEW_SAVE_PENDING: 该场景正在保存')
    if (file.saveStatus !== 'idle') throw new Error('SCENARIO_VIEW_SAVE_PENDING: 须先核验上次保存')
    if (!file.isDirty) return
    this.scenarioSaves.add(key)
    const rejection: {submission?: ScenarioViewSubmission; error?: ScenarioViewWriteNotAppliedError} = {}
    try {
      await file.saveChanges(async submitted => {
        const preimage = await gateway.readText(scenarioId)
        this.assertScenarioScope(scope)
        if (preimage !== (file.isPersisted ? file.savedText : null)) throw new Error('SCENARIO_VIEW_CONFLICT: 远端场景配置已改变')
        command.assertCurrent?.()
        const capture = gateway.submissionJournal?.begin(scenarioId, submitted, preimage)
        if (capture) this.scenarioSubmissionCaptures.set(file, capture)
        file.beginSave(submitted, preimage)
        const submission = file.submission
        if (!submission) throw new Error('SCENARIO_VIEW_SAVE_STATE: 缺少当前提交身份')
        try { await write(scenarioId, submitted, preimage) }
        catch (error) {
          if (error instanceof ScenarioViewWriteNotAppliedError) {
            rejection.submission = submission
            rejection.error = error
          }
          throw error
        }
        this.assertScenarioScope(scope)
        const readback = await gateway.readText(scenarioId)
        this.assertScenarioScope(scope)
        if (readback !== submitted) throw new Error('SCENARIO_VIEW_SAVE_UNCONFIRMED: 写后原文回读不一致')
      })
      const capture = this.scenarioSubmissionCaptures.get(file)
      if (capture) gateway.submissionJournal?.settle(capture, 'confirmed')
      file.confirmSubmitted()
      this.scenarioSubmissionCaptures.delete(file); this.recoveredScenarioSubmissions.delete(file)
    } catch (error) {
      if (error instanceof ScenarioViewWriteNotAppliedError && rejection.error === error
        && rejection.submission !== undefined && file.submission === rejection.submission) {
        const capture = this.scenarioSubmissionCaptures.get(file)
        try {if (capture) gateway.submissionJournal?.settle(capture, 'not-applied')}
        catch (failure) {file.markSaveUnknownIfPending(); throw failure}
        file.rejectSaveBeforeApply(rejection.submission)
        this.scenarioSubmissionCaptures.delete(file); this.recoveredScenarioSubmissions.delete(file)
      } else file.markSaveUnknownIfPending()
      throw error
    } finally {
      this.scenarioSaves.delete(key)
    }
  }

  /** 核对上次提交的场景内容是否已落地。 */
  public async verifyScenarioViews(command: ScenarioViewSaveCommand): Promise<'confirmed'> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const file = this.scenarioFiles.get(scenarioId)
    if (file?.saveStatus !== 'unknown' || !file.submission) throw new Error('SCENARIO_VIEW_SAVE_STATE: 无未知提交')
    if (this.scenarioSaves.has(JSON.stringify([scope, scenarioId]))) throw new Error('SCENARIO_VIEW_SAVE_PENDING: 场景正在写入')
    const submission = file.submission
    const remote = await this.requireScenarioGateway().readText(scenarioId)
    this.assertScenarioScope(scope)
    if (this.scenarioFiles.get(scenarioId) !== file || file.submission !== submission) throw new Error('SCENARIO_VIEW_SAVE_STATE: 核验目标已变化')
    command.assertCurrent?.()
    const capture = this.scenarioSubmissionCaptures.get(file), journal = this.requireScenarioGateway().submissionJournal
    if (isFileResourceReadbackConfirmed(submission.text,remote===null?null:{text:remote})) {
      if (capture) journal?.settle(capture, 'confirmed')
      file.confirmSubmitted()
      this.scenarioSubmissionCaptures.delete(file); this.recoveredScenarioSubmissions.delete(file)
      return 'confirmed'
    }
    if (remote === submission.baseline) {
      throw Error('SCENARIO_VIEW_RECOVERY_UNRESOLVED: 当前仍是写前基线，不能证明原请求未应用；保留未知且不重传')
    }
    throw new Error('SCENARIO_VIEW_CONFLICT: 远端与提交文本及写前基线均不一致')
  }

  /** 仅读取远端内容供采纳前比较。 */
  public async previewScenarioViewsRemote(command: ScenarioViewSaveCommand): Promise<string | null> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const remote = await this.requireScenarioGateway().readText(scenarioId)
    this.assertScenarioScope(scope)
    if (remote !== null) new ScenarioViewFile(scenarioId, remote)
    return remote
  }

  /** 核对修订后采用预览过的远端配置。 */
  public async adoptScenarioViews(command: ScenarioViewAdoptCommand): Promise<void> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const file = this.scenarioFiles.get(scenarioId)
    if (!file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 场景文件尚未加载')
    if (file.saveStatus === 'unknown' && this.scenarioSubmissionCaptures.has(file)) throw new Error('SCENARIO_VIEW_RECOVERY_UNRESOLVED: 原持久捕获尚未核验，不能采用远端清除核验入口')
    if (file.saveStatus === 'pending' || this.scenarioSaves.has(JSON.stringify([scope, scenarioId]))) throw new Error('SCENARIO_VIEW_SAVE_PENDING: 场景正在写入')
    if (file.revision !== command.expectedRevision) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 本地配置已改变')
    command.assertCurrent?.()
    const remote = await this.requireScenarioGateway().readText(scenarioId)
    this.assertScenarioScope(scope)
    if (this.scenarioFiles.get(scenarioId) !== file || file.revision !== command.expectedRevision) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 接受远端期间配置已改变')
    if (remote !== command.previewText) throw new Error('SCENARIO_VIEW_PREVIEW_CHANGED: 远端配置与已预览原文不一致')
    if (remote !== null) new ScenarioViewConfig(scenarioId, remote)
    command.assertCurrent?.()
    command.beforeApply?.()
    if (remote === null) { file.invalidate(); this.scenarioFiles.delete(scenarioId); return }
    file.loadText(remote)
  }

  /** 列出真实N__pagedata.json快照，编号不参与页面工具的发布引用。 */
  public async listScenarioVersions(command: ScenarioViewSaveCommand): Promise<PageToolFileVersionSummary[]> {
    const scenarioId = this.requireScenarioId(command.scenarioId)
    const scope = this.currentScenarioScope()
    const list = this.requireScenarioGateway().listVersions
    if (list === undefined) throw new Error('当前平台未提供场景版本读取能力')
    const versions = await list(scenarioId)
    this.assertScenarioScope(scope)
    return versions
  }

  /** 当前相同scenario/scope/file owner的历史快照提交状态。 */
  public getScenarioVersionStatus(command: ScenarioViewSaveCommand): ScenarioViewVersionAttemptStatus {
    const scenarioId = this.requireScenarioId(command.scenarioId), scope = this.currentScenarioScope()
    const key = JSON.stringify([scope, scenarioId]), record = this.scenarioVersionAttempts.get(key)
    const file = this.scenarioFiles.get(scenarioId)
    if (!file) {
      command.assertCurrent?.()
      return emptyScenarioVersionStatus
    }
    if (record && record.context.file !== file) {
      command.assertCurrent?.()
      return emptyScenarioVersionStatus
    }
    command.assertCurrent?.()
    return record?.status ?? emptyScenarioVersionStatus
  }

  /** 已确认或明确未应用的场景快照回执已交付，原owner不再保留恢复入口。 */
  public acknowledgeScenarioVersionAttempt(command: ScenarioViewSaveCommand): void {
    const scenarioId = this.requireScenarioId(command.scenarioId), scope = this.currentScenarioScope()
    const key = JSON.stringify([scope, scenarioId]), record = this.scenarioVersionAttempts.get(key)
    const file = this.scenarioFiles.get(scenarioId)
    command.assertCurrent?.()
    if (!record || !file || record.context.file !== file
      || record.status.state !== 'confirmed' && record.status.state !== 'not-applied') return
    this.scenarioVersionAttempts.delete(key)
  }

  /** 只读核验Workspace捕获的原编号和原文本；允许当前定义视图有后续草稿。 */
  public async verifyScenarioVersionAttempt(command: ScenarioViewSaveCommand): Promise<ScenarioViewVersionAttemptStatus> {
    const scenarioId = this.requireScenarioId(command.scenarioId), scope = this.currentScenarioScope()
    const key = JSON.stringify([scope, scenarioId]), record = this.scenarioVersionAttempts.get(key)
    const file = this.scenarioFiles.get(scenarioId)
    if (!record?.attempt) throw new Error('SCENARIO_VIEW_VERSION_ATTEMPT_NONE: 没有待核验的场景快照')
    if (!file || record.context.file !== file) {
      if (record.status.state === 'pending' || record.status.state === 'unknown') {
        throw new Error('SCENARIO_VIEW_OWNER_CHANGED: 原快照attempt属于已释放的场景owner')
      }
      throw new Error('SCENARIO_VIEW_VERSION_ATTEMPT_NONE: 没有待核验的场景快照')
    }
    const context: ScenarioViewVersionContext = {scenarioId, scope, file, text: file.getText(), revision: file.revision, key}
    if (record.context.file !== context.file) throw new Error('SCENARIO_VIEW_OWNER_CHANGED: 原快照attempt属于已释放的场景owner')
    if (record.status.state === 'pending') throw new Error('SCENARIO_VIEW_VERSION_PENDING: 场景快照仍在提交')
    if (record.status.state !== 'unknown') return record.status
    const attempt = record.attempt
    const gateway = this.requireScenarioGateway(), list = gateway.listVersions, read = gateway.readVersion
    if (list === undefined || read === undefined) throw new Error('当前平台未提供场景版本核验能力')
    const assertCurrent = (): void => {
      this.assertScenarioVersionContext(context, false)
      command.assertCurrent?.()
      if (this.scenarioVersionAttempts.get(context.key) !== record) throw new Error('SCENARIO_VIEW_VERSION_ATTEMPT_STALE: 原快照attempt已改变')
    }
    assertCurrent()
    try {
      const versions = await list(context.scenarioId)
      assertCurrent()
      const matches = versions.filter(item => item.version === attempt.version && item.fileName === attempt.fileName)
      if (matches.length !== 1) return record.status
      const text = await read(context.scenarioId, attempt.version)
      assertCurrent()
      if (text !== attempt.text) return record.status
      new ScenarioViewFile(context.scenarioId, text)
      const confirmed = scenarioVersionStatus('confirmed', attempt, '快照原编号及原文已核验')
      this.scenarioVersionAttempts.set(context.key, {...record, status: confirmed})
      return confirmed
    } catch (error) {
      if (error instanceof Error && (error.message.includes('SCOPE_STALE') || error.message.includes('OWNER_CHANGED')
        || error.message.includes('ATTEMPT_STALE') || error.message.includes('DISPOSED'))) throw error
      return record.status
    }
  }

  /** 读取并校验用户将要恢复的单场景快照，不改变工作文件或本地owner。 */
  public async previewScenarioVersion(command: ScenarioViewVersionCommand): Promise<string> {
    this.assertScenarioVersion(command.version)
    const context = this.scenarioVersionContext(command.scenarioId)
    const read = this.requireScenarioGateway().readVersion
    if (read === undefined) throw new Error('当前平台未提供场景版本预览能力')
    const text = await read(context.scenarioId, command.version)
    this.assertScenarioVersionContext(context)
    new ScenarioViewFile(context.scenarioId, text)
    return text
  }

  /** 为真实已保存且干净的工作文件建立下一编号快照，捕获原attempt并核对精确原文。 */
  public async createScenarioVersion(command: ScenarioViewSaveCommand): Promise<void> {
    const context = this.scenarioVersionContext(command.scenarioId)
    if (this.scenarioSaves.has(context.key)) throw new Error('SCENARIO_VIEW_VERSION_PENDING: 场景快照或保存仍在提交')
    const previous = this.scenarioVersionAttempts.get(context.key)
    if (previous?.status.state === 'pending') throw new Error('SCENARIO_VIEW_VERSION_PENDING: 场景快照仍在提交')
    if (previous?.status.state === 'unknown') throw new Error('SCENARIO_VIEW_VERSION_UNKNOWN: 请先只读核验原快照attempt')
    this.scenarioSaves.add(context.key)
    const pending: ScenarioVersionAttemptRecord = {context,
      status: {state: 'pending', version: null, fileName: null, message: '正在创建场景快照'}}
    this.scenarioVersionAttempts.set(context.key, pending)
    let attemptCaptured = false
    let gatewayCreateReturned = false
    const didCaptureAttempt = (): boolean => attemptCaptured
    const assertCurrent = () => {this.assertScenarioVersionContext(context, !attemptCaptured); command.assertCurrent?.()}
    try {
      assertCurrent()
      const gateway = this.requireScenarioGateway()
      const create = gateway.createVersion, list = gateway.listVersions, read = gateway.readVersion
      if (create === undefined || list === undefined || read === undefined) throw new Error('当前平台未提供场景版本创建及确认能力')
      const baseline = await gateway.readText(context.scenarioId)
      assertCurrent()
      if (baseline !== context.text) throw new Error('SCENARIO_VIEW_CONFLICT: 工作文件已改变')
      const versions = await list(context.scenarioId)
      assertCurrent()
      const seen = new Set<number>()
      for (const item of versions) {
        this.assertScenarioVersion(item.version)
        if (item.fileName !== `${item.version}__pagedata.json` || seen.has(item.version)) {
          throw new Error('SCENARIO_VIEW_HISTORY_INVALID: 场景历史列表编号无效或重复')
        }
        seen.add(item.version)
      }
      const version = Math.max(0, ...seen) + 1
      this.assertScenarioVersion(version)
      const onAttempt = (attempt: ScenarioViewVersionAttempt): void => {
        assertCurrent()
        if (attemptCaptured || attempt.scenarioId !== context.scenarioId || attempt.scope !== context.scope
          || attempt.version !== version || attempt.fileName !== `${version}__pagedata.json`
          || attempt.text !== context.text || typeof attempt.resourceId !== 'string' || !attempt.resourceId.trim()) {
          throw new Error('SCENARIO_VIEW_VERSION_ATTEMPT_INVALID: 快照attempt与原工作区不匹配')
        }
        command.onAttempt?.({version: attempt.version, fileName: attempt.fileName})
        attemptCaptured = true
        const captured = Object.freeze({...attempt})
        this.scenarioVersionAttempts.set(context.key, {context,
          status: scenarioVersionStatus('pending', captured, '原快照attempt已捕获'), attempt: captured})
      }
      const {assertDispatchCurrent} = command
      const summary = await create({scenarioId: context.scenarioId, version, text: context.text, onAttempt, assertCurrent,
        ...(assertDispatchCurrent ? {assertDispatchCurrent} : {})})
      gatewayCreateReturned = true
      if (!didCaptureAttempt()) throw new Error('SCENARIO_VIEW_VERSION_ATTEMPT_MISSING: 写入网关未捕获快照attempt')
      assertCurrent()
      if (summary.version !== version || summary.fileName !== `${version}__pagedata.json`) throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 快照身份错误')
      const snapshot = await read(context.scenarioId, version)
      assertCurrent()
      if (snapshot !== context.text) throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 快照回读原文不一致')
      const current = this.scenarioVersionAttempts.get(context.key)
      if (current?.attempt) this.scenarioVersionAttempts.set(context.key,
        {...current, status: scenarioVersionStatus('confirmed', current.attempt, '场景快照已回读确认')})
    } catch (error) {
      const current = this.scenarioVersionAttempts.get(context.key)
      if (didCaptureAttempt() && current?.attempt) {
        const typed = !gatewayCreateReturned && error instanceof ScenarioViewVersionNotAppliedError
          && error.resourceId === current.attempt.resourceId && error.scope === current.attempt.scope
          && error.version === current.attempt.version
        this.scenarioVersionAttempts.set(context.key, {...current, status: typed
          ? scenarioVersionStatus('not-applied', current.attempt, error.message)
          : scenarioVersionStatus('unknown', current.attempt, error instanceof Error ? error.message : '场景快照结果未知')})
      } else if (current === pending) this.scenarioVersionAttempts.delete(context.key)
      throw error
    } finally { this.scenarioSaves.delete(context.key) }
  }

  private scenarioVersionContext(value: string): ScenarioViewVersionContext {
    const scenarioId = this.requireScenarioId(value)
    const scope = this.currentScenarioScope()
    const file = this.scenarioFiles.get(scenarioId)
    if (file === undefined) throw new Error('场景视图文件尚未加载')
    return { scenarioId, scope, file, text: file.getText(), revision: file.revision, key: JSON.stringify([scope, scenarioId]) }
  }

  private assertScenarioVersionContext(context: ScenarioViewVersionContext, requireClean = false): void {
    this.assertScenarioScope(context.scope)
    if (this.scenarioFiles.get(context.scenarioId) !== context.file) throw new Error('SCENARIO_VIEW_OWNER_CHANGED: 场景owner已改变')
    if (requireClean && (context.file.getText() !== context.text || context.file.revision !== context.revision)) {
      throw new Error('SCENARIO_VIEW_EDIT_DURING_VERSION: 版本操作期间已发生编辑')
    }
    if (requireClean && (context.file.isDirty || !context.file.isPersisted)) throw new Error('SCENARIO_VIEW_UNSAVED: 场景文件未持久化或有未保存编辑')
  }

  private assertScenarioVersion(version: number): void {
    if (!Number.isSafeInteger(version) || version < 0) throw new Error('场景版本必须为非负安全整数')
  }

  private requireScenarioId(scenarioId: string): string {
    const id = scenarioId.trim()
    if (!id) throw new Error('scenarioId 不能为空')
    return id
  }

  private requireScenarioGateway(): ScenarioViewGateway {
    if (this.scenarioGateway === undefined) throw new Error('当前平台未提供场景视图文件 IO 能力')
    return this.scenarioGateway
  }

  private currentScenarioScope(): string {
    if (this.disposed) throw new Error('PROJECT_WORKSPACE_DISPOSED: 工作区已释放')
    const scope = this.requireScenarioGateway().readScope()
    if (!scope.trim()) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 场景文件缺少有效请求代次')
    if (this.scenarioScope !== scope) {
      for (const dataSet of this.definitionDataSets.values()) dataSet.destroy()
      this.definitionDataSets.clear()
      this.definitionLoads.clear()
      this.scenarioFiles.clear()
      this.scenarioLoads.clear()
      this.scenarioScope = scope
    }
    return scope
  }

  private assertScenarioScope(scope: string): void {
    if (this.currentScenarioScope() !== scope) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 场景文件所属请求代次已失效')
  }

  /** 读取当前设计会话选中的页面工具。 */
  public getActivePageTool(): PageTool | null { return this.project.getActivePage() }

  /** 只读远端正式蓝图，不覆盖本地策划草稿或活动页。 */
    /** 加载项目蓝图。 */
ingestBlueprintTree(
    root: ProjectBlueprintTreeData,
    options?: { selectedNodeId?: string | null },
  ): ProjectBlueprintTreeData {
    return this.project.replaceBlueprintTree(root, {
      selectedNodeId: options?.selectedNodeId ?? null,
    })
  }

/** 向工作区报告指定工具的文件变化。 */
notifyPageFileChanged(
    pageId: string,
    filename: PageToolFileName | '__created' | '__deleted' | '__bulk',
  ): void {
    if (filename === '__created' || filename === '__deleted' || filename === '__bulk') {
      this.project.markPageLoadedChanged(pageId, false)
      return
    }
    this.project.markPageFileChanged(pageId, filename)
  }

/** 检查指定目标能否内嵌打开。 */
probeLink(url: string): Promise<{ embeddable: boolean; reason: string }> {
    const probe = this.blueprintGateway.probeLink
    if (!probe) throw new Error('当前平台未提供蓝图 probeLink 能力')
    return probe(url)
  }

/** 列出允许引用的项目摘要。 */
async listReferenceProjects(): Promise<ProjectSummary[]> {
    return this.requireProjectReferenceClient().listProjects({
      excludeProjectId: this.project.projectId,
    })
  }

/** 列出目标项目内可引用的页面。 */
async listReferenceProjectPages(projectId: string): Promise<ProjectPageReference[]> {
    return this.requireProjectReferenceClient().listProjectPages(projectId)
  }

  private requireProjectReferenceClient(): ProjectReferenceClient {
    if (this.projectReferenceClient !== null) return this.projectReferenceClient
    throw new Error('ProjectReferenceClient 未配置，无法读取跨项目引用')
  }

  /** 确认活动工具与当前蓝图配置入口唯一对应，不以同名页面推断节点。 */
  public checkPageDesignEntry(): true | string {
    if (this.disposed) return '工作区已释放'
    const page = this.getActivePageTool()
    if (!page?.isLoaded) return '请先加载当前配置页'
    return this.project.resolvePageDesignEntry(page.pageId) ? true : '当前页面缺少唯一匹配的配置节点'
  }

  /** 仅核对本轮显式加载的元数据空间，未指定场景时不发起查询。 */
  public checkPageDesignScenario(scenarioId?: string): true | string {
    const entry = this.checkPageDesignEntry()
    if (entry !== true || scenarioId === undefined) return entry
    if (scenarioId.trim().length === 0 || scenarioId.trim() !== scenarioId) return '场景身份无效'
    if (!this.scenarioGateway) return '当前工作区未装配场景网关'
    return this.getScenarioDefinitions(scenarioId) ? true : '当前场景的元数据尚未装配'
  }

  /** agent_complete 仅确认当前配置页面候选可解析，不提交草稿，不代表正式发布。 */
  public completePageDesign(): true | string {
    const entry = this.checkPageDesignEntry()
    if (entry !== true) return entry
    return this.getActivePageTool()?.checkPageCandidate() ?? '页面工具已切换'
  }
}

function hasPendingChanges(view: DataView): boolean {
  return view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
}

/** 仅选择登记为场景定义且指向本目标的视图。派发前由共用保存入口复核文件资源身份。 */
function pendingDefinitionViews(dataSet: DataSet, scenarioId: string): DataView[] {
  if (dataSet.destroyed) return []
  return Object.keys(ScenarioDefinitionRecords.resources).flatMap(name =>
    dataSet.getTable(name)?.viewList.filter(view => view.queryContext['dataSpaceId'] === scenarioId && hasPendingChanges(view)) ?? [])
}
