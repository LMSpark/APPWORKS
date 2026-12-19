/**
 * @module lowcode/data-space/view-design/view-design-facade
 * 职责：通过宿主打开数据空间设计会话和独立查询预览。
 * 边界：预览实例与编辑会话分开释放。
 * AI用途：根据目标选择命名视图预览或已保存模型预览。
 */
import {ScenarioDefinitionResource, ScenarioDefinitionRecords, DataSpaceReferenceLayoutResource, ProjectToolResource, type ScenarioViewConfig, ScenarioViewFile} from '@spark-appworks/spark-project-model'
import type * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { LowcodeDataSpaceViewLayout } from './view-layout'
import { LowcodeDataSpaceModelRenameTools } from '../model-source/rename/model-rename-tools'
import {createPageToolFileResourceExecutor} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import type {
  ViewDesignAssembleInput,
  ViewDesignOptions,
  SessionLoadOptions,
  NativeViewSelection,
  PageDataSpaceViewModelInput,
  PageDataSpaceViewSelection,
} from './view-design-types'
import { LowcodeDataSpaceDesignSession } from './design-session'
import { captureFormalTarget, readOnlyFileExecutor, record, viewName } from './view-design-helpers'
import { LowcodeDataSpaceQueryPreview } from './preview/query-preview'

/** 通过项目工作区和执行域检查打开设计会话、视图预览与模型预览。 */
export class LowcodeDataSpaceViewDesign {
  /** 接收项目工作区提供的设计选项，供打开会话与预览时使用。 */
  constructor(private readonly options: ViewDesignOptions) {}

  private referenceLayoutResource(metadataScenarioId: string): DataSpaceReferenceLayoutResource {
    return new DataSpaceReferenceLayoutResource({metadataScenarioId, assertCurrent: this.options.assertScope,
      read: targetId => {
        if (!this.options.readLegacyLayout) throw new Error('DATA_SPACE_LAYOUT_UNAVAILABLE: 缺少旧布局读取能力')
        return this.options.readLegacyLayout(targetId)
      }})
  }

  /** 打开正式元数据与文件定义；deferDefinition由分层页面使用，目标装配仍由同一会话承接。 */
  async openDesignSession(targetId: string, options: SessionLoadOptions = {}): Promise<LowcodeDataSpaceDesignSession> {
    if (typeof targetId !== 'string' || targetId.trim() !== targetId || !targetId
      || targetId === '.' || targetId === '..' || /[\\/%\u0000-\u001f\u007f]/.test(targetId)) {
      throw new Error('DATA_SPACE_DESIGN_TARGET: 数据空间 ID 无效')
    }
    const id = viewName(targetId, '空间')
    const loadMetadata = this.options.loadMetadata
    if (!loadMetadata) throw new Error('DATA_SPACE_DESIGN_METADATA_UNAVAILABLE: 缺少正式元数据入口')
    this.options.assertScope()
    const cached = this.options.workspace.getScenarioViews(id), cachedRevision = cached?.revision
    const refreshCachedSource = cached !== null && !cached.isDirty
    let resource: ScenarioDefinitionResource | undefined
    const requireResource = () => {
      if (!resource) throw new Error('SCENARIO_DEFINITION_LOADING: 元数据空间尚未装配')
      return resource
    }
    const executor: Parameters<SparkData.DataView['bindQueryExecutor']>[0] = {
      hasUnconfirmedSave: context => requireResource().hasUnconfirmedSave(context),
      source: {
        verifyWriteAttempt: (view, hooks) => {
          const verify = requireResource().source.verifyWriteAttempt
          if (!verify) throw new Error('SCENARIO_DEFINITION_SOURCE: 缺少原提交核验能力')
          return verify(view, hooks)
        },
        history: {
          list: view => requireResource().source.history.list(view),
          preview: (view, version) => requireResource().source.history.preview(view, version),
          status: view => requireResource().source.history.status(view),
          verify: (view, hooks) => requireResource().source.history.verify(view, hooks),
          acknowledge: view => requireResource().source.history.acknowledge?.(view),
          create: (view, hooks) => requireResource().source.history.create(view, hooks),
        },
        views: view => requireResource().source.views(view),
        preview: view => requireResource().source.preview(view),
        adopt: (view, snapshot, hooks) => requireResource().source.adopt(view, snapshot, hooks),
      },
      executeQuery: (view, params) => {
        if (!resource) throw new Error('SCENARIO_DEFINITION_LOADING: 元数据空间尚未装配')
        return resource.executeQuery(view, params)
      },
      save: command => {
        if (!resource) throw new Error('SCENARIO_DEFINITION_LOADING: 元数据空间尚未装配')
        return resource.save(command)
      },
    }
    const fileExecutors = {...Object.fromEntries(Object.keys(ScenarioDefinitionRecords.resources).map(name => [name, executor])),
      ...(this.options.fileResourceExecutors ?? {})}
    const catalogResources=new Map<string,ProjectToolResource>()
    const projectionBindings = {ProjectToolCatalog: (view:SparkData.DataView) => {
      const metadataScenarioId=view.dataSet?.scenarioId
      if(!metadataScenarioId)throw new Error('PROJECT_TOOL_IDENTITY: 元空间身份缺失')
      let toolResource=catalogResources.get(metadataScenarioId)
      if(!toolResource){toolResource=new ProjectToolResource({workspace:this.options.workspace,metadataScenarioId,assertCurrent:this.options.assertScope,
        ...(options.blueprintTreeProjection?{blueprintTreeProjection:options.blueprintTreeProjection}:{})});catalogResources.set(metadataScenarioId,toolResource)}
      return toolResource.queryBinding(view)
    }}
    fileExecutors['ProjectToolFile'] = this.options.fileResourceExecutors?.['ProjectToolFile'] ?? createPageToolFileResourceExecutor({appId: this.options.workspace.project.projectId, workspace: this.options.workspace, assertCurrent: this.options.assertScope})
    fileExecutors[DataSpaceReferenceLayoutResource.tableName] = {executeQuery: (view, params) => {
      const scenarioId = view.dataSet?.scenarioId
      if (!scenarioId) throw new Error('DATA_SPACE_REFERENCE_IDENTITY: 元空间身份缺失')
      return this.referenceLayoutResource(scenarioId).executeQuery(view, params)
    }}
    const metadata = await loadMetadata(id, {fileExecutors,projectionBindings})
    const assemble = (input: ViewDesignAssembleInput) => this.options.assemble({...input,
      metadataDataSet: metadata,
      fileExecutors: input.fileExecutors ?? fileExecutors, projectionBindings: input.projectionBindings ?? projectionBindings})
    let session: LowcodeDataSpaceDesignSession | undefined
    try {
      this.options.assertScope()
      const assertTarget = captureFormalTarget(metadata, id, this.options.assertScope)
      if (!metadata.scenarioId) throw new Error('DATA_SPACE_DESIGN_METADATA_IDENTITY: 元数据空间缺少身份')
      resource = new ScenarioDefinitionResource({workspace: this.options.workspace,
        metadataScenarioId: metadata.scenarioId, targetScenarioId: id, assertCurrent: this.options.assertScope,
        validate: async (next, previous, resources) => {
          if (resources.includes(ScenarioDefinitionRecords.resources.DataSpaceLayoutDefinition)) {
            const fileModels = metadata.getView('DataTableBindingDefinition', 'fileModels')
            LowcodeDataSpaceViewLayout.assertModels({
              base: previous.toJSON(),
              config: next.toJSON(),
              targetId: id,
              models: metadata.getView('Base_DataModel', 'default'),
              ...(fileModels ? {files: fileModels} : {}),
            })
          }
          const bindings = ScenarioDefinitionRecords.resources.DataTableBindingDefinition
          if (resources.includes(bindings)) {
            const retained = new Set(ScenarioDefinitionRecords.read(next, bindings).map(row => row['tableName']))
            for (const row of ScenarioDefinitionRecords.read(previous, bindings)) {
              if (retained.has(row['tableName'])) continue
              const name = row['dataModelName'] ?? row['tableName']
              if (typeof name !== 'string' || !name.trim()) throw new Error('SCENARIO_VIEW_MODEL_IDENTITY: 解绑来源无效')
              await LowcodeDataSpaceModelRenameTools.assertUnreferenced({
                dataSet: metadata, targetId: id, before: name, assertLive: this.options.assertScope,
              })
            }
          }
          const scope = ScenarioDefinitionRecords.validationScope(next, previous, resources)
          if (!scope) return
          const candidate = await assemble({scenarioId: id, config: scope})
          try {
            if (candidate.diagnostics.length) throw new Error(`SCENARIO_DEFINITION_INCOMPLETE: ${candidate.diagnostics.join('；')}`)
          } finally {candidate.dataSet.destroy()}
        }})
      if (refreshCachedSource) {
        const assertCachedClean = () => {
          assertTarget()
          if (this.options.workspace.getScenarioViews(id) !== cached || cached.revision !== cachedRevision || cached.isDirty) {
            throw new Error('SCENARIO_VIEW_DRAFT_STALE: 重开期间目标配置已改变，保留本地状态')
          }
        }
        assertCachedClean()
        const source = metadata.getView('DataViewDefinition', 'default')
        if (!source) throw new Error('SCENARIO_DEFINITION_IDENTITY: 文件定义视图缺失')
        const remote = await source.previewSource()
        assertCachedClean()
        if (remote.content !== cached.getText()) await source.adoptSource(remote)
      }
      assertTarget()
      session = new LowcodeDataSpaceDesignSession({
        targetId: id, metadataDataSet: metadata, design: this, options: {...this.options, assemble}, definitionResource: resource,
        ...(options.blueprintTreeProjection ? {blueprintTreeProjection: options.blueprintTreeProjection} : {}),
      })
      try { await session.refresh(options) } catch (error) {
        if (session.metadataDataSet.destroyed || session.definitionError !== error) throw error
      }
      assertTarget()
      return session
    } catch (error) {
      if (session) session.dispose()
      else metadata.destroy()
      throw error
    }
  }

  private currentFile(scenarioId: string): ScenarioViewFile {
    this.options.assertScope()
    const file = this.options.workspace.getScenarioViews(viewName(scenarioId, '空间'))
    if (!file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 请先加载或显式创建视图配置')
    return file
  }

  /**
   * 装配可供标准组件绑定的独立预览实例；调用方关闭时必须dispose。
   * @param subscribe 调用方定义/会话失效订阅；与文件订阅共同释放已绑定的SparkData.DataView，预览关闭时解除。
   */
  async openPreview(selection: NativeViewSelection & {scenarioId: string}, options: Readonly<{assertCurrent?: () => void;
    configOverride?: ScenarioViewConfig; subscribe?: (listener: () => void) => () => void;
    blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']}> = {}): Promise<LowcodeDataSpaceQueryPreview> {
    const input = {...selection}
    const {assertCurrent, configOverride} = options
    const file = this.currentFile(input.scenarioId)
    const text = file.getText()
    const revision = file.revision
    const tableName = viewName(input.tableName, '表')
    const viewId = viewName(input.viewId, '视图')
    const tables = record(file.value.toJSON()['tables'], 'tables')
    const table = record(tables[tableName], 'table')
    const config = configOverride ?? file.value
    if (config.scenarioId !== input.scenarioId) throw new Error('SCENARIO_VIEW_PREVIEW_IDENTITY: 预览配置不属于目标空间')
    const configuredTable = configOverride ? record(record(config.toJSON()['tables'], 'tables')[tableName], 'table') : table
    for (const source of [table, configuredTable]) {
      const binding = source['modelBinding']
      if ('fileResourceId' in input ? binding !== undefined || source['resourceType'] !== 'file' || source['resourceId'] !== input.fileResourceId
        : !isRecord(binding) || binding['modelId'] !== input.modelId || binding['modelName'] !== input.modelName) {
        throw new Error('SCENARIO_VIEW_MODEL_BINDING: 预览选择与正式模型绑定不一致')
      }
    }
    if (!Object.hasOwn(record(configuredTable['views'], 'views'), viewId)) throw new Error('SCENARIO_VIEW_PREVIEW_VIEW: 视图不存在')
    assertCurrent?.()
    const executor = ScenarioDefinitionResource.forQueries({workspace: this.options.workspace, metadataScenarioId: input.scenarioId,
      assertCurrent: () => {this.options.assertScope(); assertCurrent?.()},
      validate: () => Promise.reject(new Error('SCENARIO_VIEW_PREVIEW_READ_ONLY: 预览不提交定义'))})
    const fileExecutors = {...Object.fromEntries(Object.keys(ScenarioDefinitionRecords.resources).map(name => [name, executor])),
      ...(this.options.fileResourceExecutors ?? {})}
    fileExecutors[DataSpaceReferenceLayoutResource.tableName] = this.referenceLayoutResource(input.scenarioId)
    const catalogResources=new Map<string,ProjectToolResource>()
    const projectionBindings = {ProjectToolCatalog: (view:SparkData.DataView) => {
      const metadataScenarioId=view.dataSet?.scenarioId
      if(!metadataScenarioId)throw new Error('PROJECT_TOOL_IDENTITY: 元空间身份缺失')
      let toolResource=catalogResources.get(metadataScenarioId)
      if(!toolResource){toolResource=new ProjectToolResource({workspace:this.options.workspace,metadataScenarioId,
        assertCurrent:()=>{this.options.assertScope();assertCurrent?.()},...(options.blueprintTreeProjection?{blueprintTreeProjection:options.blueprintTreeProjection}:{})});catalogResources.set(metadataScenarioId,toolResource)}
      return toolResource.queryBinding(view)
    }}
    fileExecutors['ProjectToolFile'] = readOnlyFileExecutor(this.options.fileResourceExecutors?.['ProjectToolFile']
      ?? createPageToolFileResourceExecutor({appId: this.options.workspace.project.projectId, workspace: this.options.workspace,
        assertCurrent: () => {this.options.assertScope(); assertCurrent?.()}, readOnly: true}))
    const assembled = await this.options.assemble({scenarioId: input.scenarioId, config, fileExecutors, projectionBindings, modelScope: tableName})
    let preview: LowcodeDataSpaceQueryPreview | undefined
    try {
      const assertTarget = capturePreviewTarget(assembled.dataSet, {...input, tableName, viewId})
      const validate = (): void => {
        this.options.assertScope(); assertCurrent?.()
        assertTarget()
        if (this.currentFile(input.scenarioId) !== file || file.revision !== revision || file.getText() !== text) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 预览配置已改变')
      }
      validate()
      if (assembled.diagnostics.length) throw new Error(`SCENARIO_ASSEMBLY_INCOMPLETE: ${assembled.diagnostics.join('；')}`)
      preview = new LowcodeDataSpaceQueryPreview(assembled.dataSet, 'fileResourceId' in input ? tableName : input.modelName, viewId,
        {assertCurrent: validate, subscribe: listener => {
          const fileStop = file.subscribe(listener), metadataStop = options.subscribe?.(listener)
          return () => {fileStop(); metadataStop?.()}
        }})
      await preview.runtime.load()
      if (preview.view !== assembled.dataSet.getView(tableName, viewId)) throw new Error('SCENARIO_VIEW_PREVIEW_VIEW: 命名视图绑定不唯一')
      return preview
    } catch (cause) {preview?.dispose(); assembled.dataSet.destroy(); throw cause}
  }

  /** 独立装配正式模型的临时默认视图；不注册场景文件，不叠加已有命名视图规则。 */
  async openModelPreview(selection: PageDataSpaceViewModelInput, assertCurrent?: () => void,
    subscribe?: (listener: () => void) => () => void): Promise<LowcodeDataSpaceQueryPreview> {
    const input = {...selection}
    const scenarioId = viewName(input.scenarioId, '空间')
    const original = this.options.workspace.getScenarioViews(scenarioId)
    const text = original?.getText(), revision = original?.revision
    const validate = (): void => {
      this.options.assertScope(); assertCurrent?.()
      if (this.options.workspace.getScenarioViews(scenarioId) !== original || original?.getText() !== text || original?.revision !== revision) {
        throw new Error('SCENARIO_VIEW_PREVIEW_STALE: 预览期间空间配置已变化')
      }
    }
    validate()
    const file = new ScenarioViewFile(scenarioId, JSON.stringify({scenarioId, schemaVersion: 2, resourceRelations: [], tables: {PreviewModel: {
      modelBinding: {modelId: input.modelId, modelName: input.modelName}, views: {default: {autoLoad: false}},
    }}}))
    const assembled = await this.options.assemble({scenarioId, config: file.value})
    let preview: LowcodeDataSpaceQueryPreview | undefined
    try {
      validate()
      const assertTarget = capturePreviewTarget(assembled.dataSet, {...input, scenarioId, tableName: 'PreviewModel', viewId: 'default'})
      const table = assembled.dataSet.getTable('PreviewModel')
      preview = new LowcodeDataSpaceQueryPreview(assembled.dataSet, input.modelName, 'default',
        {assertCurrent: () => {validate(); assertTarget()}, subscribe: listener => {
          const fileStop = original?.subscribe(listener), metadataStop = subscribe?.(listener)
          return () => {fileStop?.(); metadataStop?.()}
        }})
      await preview.runtime.load()
      if (preview.view !== table?.getView('default')) throw new Error('SCENARIO_VIEW_PREVIEW_VIEW: 模型默认视图绑定不唯一')
      return preview
    } catch (cause) {preview?.dispose(); assembled.dataSet.destroy(); throw cause}
  }

  /** 准备本次来源或字段变更的预览。 */
  async preview(input: PageDataSpaceViewSelection) {
    const preview = await this.openPreview(input)
    try {await preview.query({context: {}}); return preview.snapshot()}
    finally {preview.dispose()}
  }
}

/** 名称相同不能证明装配来源相同。预览从交付到查询结束都要持有原表与原视图。 */
function capturePreviewTarget(dataSet: SparkData.DataSet, input: NativeViewSelection & {scenarioId: string}) {
  const table = dataSet.getTable(input.tableName)
  const view = table?.getView(input.viewId)
  const check = () => {
    if (dataSet.destroyed || dataSet.scenarioId !== input.scenarioId || !table || dataSet.getTable(input.tableName) !== table
      || !view || view.destroyed || table.getView(input.viewId) !== view) {
      throw new Error('SCENARIO_VIEW_PREVIEW_IDENTITY: 预览空间、表或视图身份不一致')
    }
    if ('fileResourceId' in input ? table.modelBinding !== undefined || table.resourceType !== 'file' || table.resourceId !== input.fileResourceId
      : table.modelBinding?.modelId !== input.modelId || table.modelBinding.modelName !== input.modelName) {
      throw new Error('SCENARIO_VIEW_MODEL_IDENTITY: 预览装配来源与所选模型或文件资源不一致')
    }
  }
  check()
  return check
}
