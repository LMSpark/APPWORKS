import type { ScenarioDefinitionResource, ScenarioViewConfig, ScenarioViewFile } from '@spark-appworks/spark-project-model'
import * as SparkData from '@spark-appworks/spark-data'
import { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'
import type { LowcodeDataSpaceViewFields } from './lowcode-data-space-view-fields'
import { LowcodeDataSpaceRelationMetadata } from './lowcode-data-space-relation-metadata'
import { LowcodeDataSpaceCascadeMetadata } from './lowcode-data-space-cascade-metadata'
import {commitDesignMetadataSave, designMetadataSaveIsPending, verifyDesignMetadataSave, type DesignSessionCommandGate} from '../model-source/data-space-definition-save'
import {advanceDesignRuntimePlan, designRuntimePlanMetadataPending, designRuntimePlanStatus, persistDesignRuntimePlan, resumeDesignRuntimePlan} from '../runtime-data-set-plan-file'
import {designInputParameterHost, designInputParameterPendingFromView} from '../input-parameters/lowcode-data-space-input-parameter-session'
import {assertDesignFieldViewEditable, assertDesignModelFieldDrafts, refreshDesignFieldDirectory, validateDesignFieldOutputs} from '../model-source/field/lowcode-data-space-field-edit-session'
import {validateDesignFieldCreation} from '../model-source/field/lowcode-data-space-field-create-session'
import {validateDesignFieldRemoval} from '../model-source/removal/lowcode-data-space-field-remove-session'
import {validateDesignArrayDefinition} from '../model-source/array/lowcode-data-space-array-session'
import {validateDesignModelViewConfiguration} from '../model-source/model/lowcode-data-space-model-edit-session'
import {prepareDesignModelConfigurationChange} from '../model-source/rename/lowcode-data-space-model-rename-session'
import {validateDesignModelRemoval} from '../model-source/removal/lowcode-data-space-model-remove-session'
import {validateDesignSourceConfiguration, validateDesignSourceRemovals, validateDesignSourceTransition} from '../model-source/source/lowcode-data-space-model-source-edit-session'
import {designRelationDefinitionSnapshot, loadDesignGraphRelations, loadDesignRelationDefinitions} from './lowcode-data-space-relation-metadata'
import {assertDesignPreviewMetadataIdentity, captureDesignModelFieldPreview, captureDesignNewViewPreviewDraft, designDefinitionReadGuard, ensureDesignDefaultFieldCatalog, openDesignModelPreview, openDesignSessionPreview, prepareDesignPreviewEligibility, subscribeDesignPreviewGuard} from './preview/lowcode-data-space-query-preview'
import {
  inputParameterGetState, inputParameterReload, inputParameterSave, inputParameterStage,
  type InputParameterEditHost, type ParameterEditStatus,
} from '../input-parameters/lowcode-data-space-input-parameter-session'
import { LowcodeDataSpaceInputParameterReferences, type InputParameterInspection } from '../input-parameters/lowcode-data-space-input-parameter-references'
import type { SourceInputHandle } from '../model-source/source/lowcode-data-space-source-input-session'
import type { ModelEditSession } from '../model-source/model/lowcode-data-space-model-edit-session'
import type { ArrayDefinitionChange, ArrayEditHandle } from '../model-source/array/lowcode-data-space-array-session'
import type { ModelRenameFilePlan, ModelRenameHandle } from '../model-source/rename/lowcode-data-space-model-rename-session'
import type { LowcodeDataSpaceModelRemovalFilePlan, ModelRemoveHandle } from '../model-source/removal/lowcode-data-space-model-remove-session'
import type { FieldEditSession } from '../model-source/field/lowcode-data-space-field-edit-session'
import type { FieldCreateHandle } from '../model-source/field/lowcode-data-space-field-create-session'
import type { FieldRemoveHandle } from '../model-source/removal/lowcode-data-space-field-remove-session'
import type { ModelCreateHandle } from '../model-source/model/lowcode-data-space-model-create-session'
import type { ModelSourceEditHandle, SourceContractChange, SourceContractPlan } from '../model-source/source/lowcode-data-space-model-source-edit-session'
import type { LowcodeDataSpaceModelDependencies } from '../model-source/model/lowcode-data-space-model-dependencies'
import type { LowcodeDataSpaceQueryPreview } from './preview/lowcode-data-space-query-preview'
import {LowcodeDataSpaceMetadata} from '../lowcode-data-space-metadata'
import type {
  RuntimeDataSetPlanStatus,
  DesignSessionFormalModel,
  PageDataSpaceViewState,
  PageDataSpaceViewModelInput,
  SessionSelection,
  NativeViewSelection,
  SessionAdopt,
  SessionLoadOptions,
  DefinitionReadOptions,
  SessionBindingRemoval,
  DesignSessionConstruction,
  LowcodeDataSpaceViewDesignHost,
  PrepareModelConfigurationChangeInput,
  ViewDesignOptions,
} from './lowcode-data-space-view-design-types'
import { projectionConfig, state } from './lowcode-data-space-view-design-helpers'
import {
  designSessionLoadQueryPlanFields,
  designSessionLoadRelationFields,
  designSessionModelFieldSnapshot,
  designSessionReadFilterContext,
  designSessionReadModelColumns,
  designSessionReadViewFieldCatalog,
  designSessionViewFieldSnapshot,
  designSessionFieldCatalogReadHost,
  type DesignSessionFieldCatalogHost,
  type DesignSessionFieldCatalogReadHost,
} from './lowcode-data-space-design-session-field-catalog'
import { createDesignSessionCommandGate } from './lowcode-data-space-design-session-command-gate'
import { createDesignSessionCommandGateAccess, type DesignSessionCommandGateRefs } from './lowcode-data-space-design-session-command-gate-access'
import { designSessionCommandGateState } from './lowcode-data-space-design-session-command-gate-bindings'
import {
  designSessionGetViewFields,
  designSessionGetViewOutputProjection,
  designSessionLoadCascadeFields,
  designSessionLoadPreviewFilterContext,
  designSessionLoadViewFields,
  designSessionLoadViewFilterContext,
  type DesignSessionViewFieldsState,
  type DesignSessionViewFieldCacheHost,
} from './lowcode-data-space-design-session-view-field-cache'
import {
  designSessionGetFieldCreate,
  designSessionGetFieldEdit,
  designSessionGetFieldRemove,
  designSessionGetModelFieldRemovals,
  designSessionGetModelSourceInputs,
  designSessionGetSourceInput,
  designSessionGetUnresolvedFieldIds,
  designSessionHasPendingFieldEdits,
  designSessionHasPendingSourceInputs,
  designSessionLoadModelFields,
  designSessionLoadModelInputFields,
  designSessionLoadSourceInputFields,
  designSessionReleaseFieldCreate,
  type DesignSessionFieldWorkspaceHost,
} from './lowcode-data-space-design-session-field-workspace'
import {
  designSessionGetArrayEdit,
  designSessionGetModelCreate,
  designSessionGetModelEdit,
  designSessionGetModelRemove,
  designSessionGetModelRename,
  designSessionGetModelSourceEdit,
  designSessionHasPendingModelCreate,
  designSessionHasPendingModelEdits,
  designSessionHasPendingModelRemovals,
  designSessionHasPendingModelSourceEdits,
  designSessionReleaseArrayEdit,
  designSessionReleaseModelRename,
  type DesignSessionModelWorkspaceHost,
} from './lowcode-data-space-design-session-model-workspace'
import { designSessionAttach, designSessionDispose } from './lowcode-data-space-design-session-lifecycle'
import { designSessionAssembleDefinition } from './lowcode-data-space-design-session-definition-assembly'
import { designSessionReadApiInfo } from './lowcode-data-space-design-session-api-info'
import { designSessionRemoveModelBinding } from './lowcode-data-space-design-session-binding'
import { designSessionAdoptDefinitionViews } from './lowcode-data-space-design-session-adopt'
import { createDesignSessionCommandGateActions, type DesignSessionCommandGateActionsHost } from './lowcode-data-space-design-session-command-gate-actions'
import { designSessionReadReferenceLayout } from './lowcode-data-space-design-session-reference-layout'

export class LowcodeDataSpaceDesignSession {
  readonly targetId: string
  readonly metadataDataSet: SparkData.DataSet
  #file: ScenarioViewFile | null = null
  #definition: SparkData.DataSet | null = null
  #definitionError: Error | null = null
  #relationDefinitionKey: string | null = null
  #relationDefinitionReadVersion = 0
  #definitionLoad: Promise<void> | null = null
  #diagnostics: readonly string[] = Object.freeze([])
  #projectionConfig: string | null = null
  #unsubscribe: (() => void) | null = null
  #generation = 0
  #viewFields: {key: string; columns: readonly SparkData.DataColumn[]; outputProjection?: ReturnType<typeof LowcodeDataSpaceViewFields.project>['outputProjection']} | null = null
  #viewFieldLoad: {key: string; task: Promise<void>} | null = null
  readonly #modelFieldReads = new Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly SparkData.DataColumn[]; task: Promise<readonly SparkData.DataColumn[]>}>()
  #disposed = false
  readonly #previewInvalidationListeners = new Set<() => void>()
  readonly #metadata: LowcodeDataSpaceMetadata
  readonly #viewMetadata: LowcodeDataSpaceViewMetadata
  readonly #relationMetadata: LowcodeDataSpaceRelationMetadata
  readonly #cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  readonly #blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']
  #inputParameterHost: InputParameterEditHost | null = null
  readonly #inputParameterBaseline: unknown
  readonly #sourceInputs = new Map<string, SourceInputHandle>()
  readonly #modelEdits = new Map<string, ModelEditSession>()
  readonly #arrayEdits = new Map<string, ArrayEditHandle>()
  readonly #modelRenames = new Map<string, ModelRenameHandle>()
  readonly #modelRemovals = new Map<string, ModelRemoveHandle>()
  readonly #fieldEdits = new Map<string, FieldEditSession>()
  readonly #fieldCreates = new Map<string, FieldCreateHandle>()
  readonly #fieldRemovals = new Map<string, FieldRemoveHandle>()
  #modelCreate: ModelCreateHandle | null = null
  readonly #modelSources = new Map<string, ModelSourceEditHandle>()
  readonly #sourceRemovalDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
  readonly #fieldOutputDependencies = new Map<string, LowcodeDataSpaceModelDependencies>()
  #removeSaveCompletion: (() => void) | null = null
  #runtimePlanRequested = 0
  #runtimePlanConfirmed = 0
  /** 元数据代次由会话关联，提交捕获及回执由原 Plan 文件视图承接。 */
  #runtimePlanFileRevision: number | undefined
  #runtimePlanPending = false
  #runtimePlanError: string | undefined
  #metadataSave: Readonly<{intent: symbol; batchId: string}> | undefined

  private readonly design: LowcodeDataSpaceViewDesignHost
  private readonly options: ViewDesignOptions
  private readonly definitionResource: ScenarioDefinitionResource

  constructor(input: DesignSessionConstruction) {
    const {targetId, metadataDataSet, design, options, definitionResource, blueprintTreeProjection} = input
    this.targetId = targetId
    this.metadataDataSet = metadataDataSet
    this.design = design
    this.options = options
    this.definitionResource = definitionResource
    this.#blueprintTreeProjection = blueprintTreeProjection
    this.#inputParameterBaseline = metadataDataSet.getView('Base_DataSet', 'default')?.rows
      .find(row => row['rowid'] === targetId)?.['inputParams']
    this.#metadata = new LowcodeDataSpaceMetadata(metadataDataSet, targetId, () => this.assertLive())
    this.#viewMetadata = new LowcodeDataSpaceViewMetadata(metadataDataSet)
    this.#relationMetadata = new LowcodeDataSpaceRelationMetadata(metadataDataSet, definitionResource)
    this.#cascadeMetadata = new LowcodeDataSpaceCascadeMetadata(metadataDataSet)
    if (options.publishRuntimeDataSetPlan) {
      const relevantTables = new Set([
        ...LowcodeDataSpaceMetadata.tables,
        'DataTableBindingDefinition',
        'DataViewDefinition',
        'DataResourceRelationDefinition',
        'DataViewCascadeDefinition',
      ])
      const confirmedMetadata = (result?: SparkData.DataSetSaveChangesResult) => result?.viewResults.some(view =>
        relevantTables.has(view.tableName) && view.createdCount + view.savedCount + view.deletedCount !== 0) === true
      this.#removeSaveCompletion = metadataDataSet.setSaveCompletionHandler(async result => {
        if (!confirmedMetadata(result.data)) return
        this.#runtimePlanRequested++
        if (this.#runtimePlanPending || this.#runtimePlanError !== undefined) return
        await this.advanceRuntimeDataSetPlan()
      }, result => {
        if (confirmedMetadata(result)) this.#runtimePlanRequested++
      })
    }
  }

  private fieldCatalogHost(): DesignSessionFieldCatalogHost {
    return {assertOwner: () => this.assertOwner(), targetId: this.targetId, metadataDataSet: this.metadataDataSet, getFile: () => this.#file, metadata: this.#metadata, modelFieldReads: this.#modelFieldReads, readModel: input => this.readModel(input)}
  }

  private fieldCatalogReadHost(): DesignSessionFieldCatalogReadHost {
    return designSessionFieldCatalogReadHost(this.fieldCatalogHost())
  }

  private modelFieldSnapshot(tableName: string) {
    return designSessionModelFieldSnapshot(this.fieldCatalogHost(), tableName)
  }

  private viewFieldSnapshot(input: NativeViewSelection) {
    return designSessionViewFieldSnapshot(this.fieldCatalogHost(), input)
  }

  private readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel> {
    this.assertLive()
    return this.options.readModel(input, this.metadataDataSet)
  }

  private async readModelColumns(tableName: string): Promise<readonly SparkData.DataColumn[]> {
    return designSessionReadModelColumns(this.fieldCatalogHost(), tableName)
  }

  private async readFilterContext(
    input: Pick<SessionSelection, 'modelId' | 'modelName'> & {tableName?: string} | Readonly<{tableName: string; fileResourceId: string}>,
    assertCurrent: () => void, currentColumns?: readonly SparkData.DataColumn[],
  ): Promise<SparkData.DataViewFilterFunctionContext> {
    return designSessionReadFilterContext(this.fieldCatalogReadHost(), {
      input,
      assertCurrent,
      ...(currentColumns === undefined ? {} : {currentColumns}),
    })
  }

  private async readViewFieldCatalog(input: NativeViewSelection) {
    return designSessionReadViewFieldCatalog(this.fieldCatalogReadHost(), input)
  }

  #commandGateBindingHost() {
    const s = this
    return {
      getDisposed: () => s.#disposed,
      getFile: () => s.#file,
      getGeneration: () => s.#generation,
      getDefinition: () => s.#definition,
      getDefinitionError: () => s.#definitionError,
      setDefinitionError: (value: Error | null) => { s.#definitionError = value },
      getDiagnostics: () => s.#diagnostics,
      setDiagnostics: (value: readonly string[]) => { s.#diagnostics = value },
      getRelationDefinitionKey: () => s.#relationDefinitionKey,
      setRelationDefinitionKey: (value: string | null) => { s.#relationDefinitionKey = value },
      getRelationDefinitionReadVersion: () => s.#relationDefinitionReadVersion,
      setRelationDefinitionReadVersion: (value: number) => { s.#relationDefinitionReadVersion = value },
      getInputParameterHost: () => s.#inputParameterHost,
      setInputParameterHost: (value: InputParameterEditHost | null) => { s.#inputParameterHost = value },
      getRuntimePlanConfirmed: () => s.#runtimePlanConfirmed,
      setRuntimePlanConfirmed: (value: number) => { s.#runtimePlanConfirmed = value },
      getRuntimePlanPending: () => s.#runtimePlanPending,
      setRuntimePlanPending: (value: boolean) => { s.#runtimePlanPending = value },
      getRuntimePlanError: () => s.#runtimePlanError,
      setRuntimePlanError: (value: string | undefined) => { s.#runtimePlanError = value },
      getRuntimePlanFileRevision: () => s.#runtimePlanFileRevision,
      setRuntimePlanFileRevision: (value: number | undefined) => { s.#runtimePlanFileRevision = value },
      getMetadataSave: () => s.#metadataSave,
      setMetadataSave: (value: Readonly<{intent: symbol; batchId: string}> | undefined) => { s.#metadataSave = value },
      commandGateRefs: (): DesignSessionCommandGateRefs => ({
        metadata: s.#metadata,
        viewMetadata: s.#viewMetadata,
        relationMetadata: s.#relationMetadata,
        cascadeMetadata: s.#cascadeMetadata,
        inputParameterBaseline: s.#inputParameterBaseline,
        sourceInputs: s.#sourceInputs,
        modelEdits: s.#modelEdits,
        arrayEdits: s.#arrayEdits,
        modelRenames: s.#modelRenames,
        fieldEdits: s.#fieldEdits,
        fieldCreates: s.#fieldCreates,
        fieldRemovals: s.#fieldRemovals,
        modelSources: s.#modelSources,
        sourceRemovalDependencies: s.#sourceRemovalDependencies,
        fieldOutputDependencies: s.#fieldOutputDependencies,
        modelFieldReads: s.#modelFieldReads,
        previewInvalidationListeners: s.#previewInvalidationListeners,
        blueprintTreeProjection: s.#blueprintTreeProjection,
        runtimePlanRequested: s.#runtimePlanRequested,
      }),
    }
  }

  private commandGateActionsHost(): DesignSessionCommandGateActionsHost {
    const s = this
    return {
      assertOwner: () => s.assertOwner(),
      assertLive: () => s.assertLive(),
      assertInputParameterContext: () => s.assertInputParameterContext(),
      assertMetadataClean: () => s.assertMetadataClean(),
      assertProjectionClean: () => s.assertProjectionClean(),
      assertModelFieldDrafts: (modelId: string, viewId: string) => s.assertModelFieldDrafts(modelId, viewId),
      assertPreviewMetadataIdentity: (input: NativeViewSelection) => s.assertPreviewMetadataIdentity(input),
      readModel: (input: PageDataSpaceViewModelInput) => s.readModel(input),
      readModelColumns: (tableName: string) => s.readModelColumns(tableName),
      readFunctionDefinition: () => s.readFunctionDefinition(),
      previewRemoteViews: () => s.previewRemoteViews(),
      hasMetadataSaveToVerify: (intent: symbol) => s.hasMetadataSaveToVerify(intent),
      hasPendingRuntimePlanMetadata: () => s.hasPendingRuntimePlanMetadata(),
      hasPendingSourceInputs: () => s.hasPendingSourceInputs(),
      hasPendingFieldEdits: () => s.hasPendingFieldEdits(),
      hasPendingModelEdits: () => s.hasPendingModelEdits(),
      hasPendingModelRemovals: () => s.hasPendingModelRemovals(),
      hasPendingModelCreate: () => s.hasPendingModelCreate(),
      hasPendingModelSourceEdits: () => s.hasPendingModelSourceEdits(),
      advanceRuntimeDataSetPlan: () => s.advanceRuntimeDataSetPlan(),
      persistRuntimeDataSetPlan: (revision: number) => s.persistRuntimeDataSetPlan(revision),
      relationDefinitionSnapshot: () => s.relationDefinitionSnapshot(),
      getFieldEdit: (fieldId: string, viewId?: 'default' | 'modelFields') => s.getFieldEdit(fieldId, viewId),
      getModelEdit: (modelId: string) => s.getModelEdit(modelId),
      getModelSourceInputs: (modelId: string) => s.getModelSourceInputs(modelId),
      validateModelViewConfiguration: (model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean) => s.validateModelViewConfiguration(model, configuration, validateViews),
      validateSourceConfiguration: () => s.validateSourceConfiguration(),
      refresh: (loadOptions?: SessionLoadOptions) => s.refresh(loadOptions),
      adoptViews: (input: SessionAdopt) => s.adoptViews(input),
      adoptDefinitionViews: (input: SessionAdopt, refreshGraph: boolean) => s.adoptDefinitionViews(input, refreshGraph),
      captureModelFieldPreview: (modelId: string) => s.captureModelFieldPreview(modelId),
      captureNewViewPreviewDraft: (input: NativeViewSelection) => s.captureNewViewPreviewDraft(input),
      definitionReadGuard: (readOptions?: DefinitionReadOptions) => s.definitionReadGuard(readOptions),
      subscribePreviewGuard: (assertCurrent: () => void, listener: () => void) => s.subscribePreviewGuard(assertCurrent, listener),
      ensureDefaultFieldCatalogForPreview: () => s.ensureDefaultFieldCatalogForPreview(),
    }
  }

  private commandGate(): DesignSessionCommandGate {
    const binding = this.#commandGateBindingHost()
    return createDesignSessionCommandGate({
      metadataDataSet: this.metadataDataSet,
      targetId: this.targetId,
      options: this.options,
      definitionResource: this.definitionResource,
      design: this.design,
      viewState: this.viewState,
      access: createDesignSessionCommandGateAccess(designSessionCommandGateState(binding), binding.commandGateRefs()),
      actions: createDesignSessionCommandGateActions(this.commandGateActionsHost()),
    })
  }

  private viewFieldCacheHost(): DesignSessionViewFieldCacheHost {
    const s = this
    return {
      targetId: s.targetId,
      viewFieldSnapshot: (input: NativeViewSelection) => s.viewFieldSnapshot(input),
      modelFieldSnapshot: (tableName: string) => s.modelFieldSnapshot(tableName),
      readFilterContext: (...args: Parameters<typeof s.readFilterContext>) => s.readFilterContext(...args),
      readViewFieldCatalog: (input: NativeViewSelection) => s.readViewFieldCatalog(input),
      assertOwner: () => s.assertOwner(),
      getViewFieldsState: () => s.#viewFields,
      setViewFieldsState: (value: DesignSessionViewFieldsState | null) => { s.#viewFields = value },
      getViewFieldLoad: () => s.#viewFieldLoad,
      setViewFieldLoad: (value: {key: string; task: Promise<void>} | null) => { s.#viewFieldLoad = value },
      getFile: () => s.#file,
      viewMetadata: s.#viewMetadata,
    }
  }

  private fieldWorkspaceHost(): DesignSessionFieldWorkspaceHost {
    const s = this
    return {
      targetId: s.targetId,
      metadataDataSet: s.metadataDataSet,
      getDisposed: () => s.#disposed,
      assertLive: () => s.assertLive(),
      assertOwner: () => s.assertOwner(),
      assertMetadataClean: () => s.assertMetadataClean(),
      invalidate: () => s.invalidate(),
      commandGate: () => s.commandGate(),
      getSourceInputs: () => s.#sourceInputs,
      getFieldEdits: () => s.#fieldEdits,
      getFieldCreates: () => s.#fieldCreates,
      getFieldRemovals: () => s.#fieldRemovals,
      getModelEdits: () => s.#modelEdits,
      assertFieldViewEditable: (fieldId: string, viewId: string) => s.assertFieldViewEditable(fieldId, viewId),
      refreshFieldDirectory: (viewId: string) => s.refreshFieldDirectory(viewId),
      readModel: (input: PageDataSpaceViewModelInput) => s.readModel(input),
      readFunctionDefinition: () => s.readFunctionDefinition(),
      validateFieldOutputs: (
        changes: ReadonlyArray<{original: SparkData.DataRow; patch: Readonly<Record<string, unknown>>; creating?: boolean}>,
        modelPatch: Readonly<Record<string, unknown>> | undefined,
        viewId: 'default' | 'modelFields',
      ) => s.validateFieldOutputs(changes, modelPatch, viewId),
      assertModelFieldDrafts: (modelId: string, viewId: string) => s.assertModelFieldDrafts(modelId, viewId),
      validateFieldCreation: (modelId: string, values: SparkData.DataRow) => s.validateFieldCreation(modelId, values),
      validateFieldRemoval: (row: SparkData.DataRow, views: readonly SparkData.DataView[], ownerKey: string) => s.validateFieldRemoval(row, views, ownerKey),
      getModelEdit: (modelId: string) => s.getModelEdit(modelId),
      getModelSourceInputs: (modelId: string) => s.getModelSourceInputs(modelId),
      hasPendingModelRemovals: () => s.hasPendingModelRemovals(),
      hasPendingModelCreate: () => s.hasPendingModelCreate(),
      hasPendingModelSourceEdits: () => s.hasPendingModelSourceEdits(),
    }
  }

  private modelWorkspaceHost(): DesignSessionModelWorkspaceHost {
    const s = this
    return {
      targetId: s.targetId,
      metadataDataSet: s.metadataDataSet,
      options: s.options,
      assertLive: () => s.assertLive(),
      assertOwner: () => s.assertOwner(),
      assertMetadataClean: () => s.assertMetadataClean(),
      invalidate: (options?: {preserveModelInputs?: boolean}) => s.invalidate(options),
      commandGate: () => s.commandGate(),
      getModelEdits: () => s.#modelEdits,
      getArrayEdits: () => s.#arrayEdits,
      getModelRenames: () => s.#modelRenames,
      getModelRemovals: () => s.#modelRemovals,
      getFieldEdits: () => s.#fieldEdits,
      getSourceInputs: () => s.#sourceInputs,
      getModelSources: () => s.#modelSources,
      getModelCreate: () => s.#modelCreate,
      setModelCreate: (value: ModelCreateHandle | null) => { s.#modelCreate = value },
      validateModelViewConfiguration: (model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean) => s.validateModelViewConfiguration(model, configuration, validateViews),
      validateArrayDefinition: (change: ArrayDefinitionChange, views: readonly SparkData.DataView[]) => s.validateArrayDefinition(change, views),
      prepareModelConfigurationChange: (input: PrepareModelConfigurationChangeInput) => s.prepareModelConfigurationChange(input),
      validateModelRemoval: (modelId: string, views: readonly SparkData.DataView[]) => s.validateModelRemoval(modelId, views),
      validateSourceConfiguration: () => s.validateSourceConfiguration(),
      validateSourceTransition: (modelId: string, model: Pick<DesignSessionFormalModel, 'sourceType' | 'sourceName'>) => s.validateSourceTransition(modelId, model),
      validateSourceRemovals: (modelId: string, ids: readonly string[], contract?: SourceContractChange) => s.validateSourceRemovals(modelId, ids, contract),
    }
  }

  /** 提交本操作选定的元数据视图，并保留实际新派发批次的身份。 */

  async saveMetadata(intent: symbol, views: readonly SparkData.DataView[]): Promise<SparkData.CrudResult<SparkData.DataSetSaveChangesResult>> {
    this.assertOwner()
    return commitDesignMetadataSave(this.commandGate(), intent, views)
  }

  /** 当前操作持有这个 DataSet 的原核验身份。 */
  hasMetadataSaveToVerify(intent: symbol): boolean {
    return designMetadataSaveIsPending(this.commandGate(), intent)
  }

  /** 只核验当前操作实际派发的原元数据批次。 */
  async verifyMetadataSave(intent: symbol, views: readonly SparkData.DataView[]): Promise<void> {
    this.assertOwner()
    return verifyDesignMetadataSave(this.commandGate(), intent, views)
  }

  /** Plan 承接结果独立于元数据回执。状态仅指当前设计会话的后续发布。 */
  getRuntimeDataSetPlanState(): Readonly<{status: RuntimeDataSetPlanStatus; message?: string}> {
    return designRuntimePlanStatus(this.commandGate())
  }

  /** 继续当前空间 Plan。未知时本次动作仅回读原文件，之后的请求仍需明确处理。 */
  async resumeRuntimeDataSetPlan(): Promise<void> {
    this.assertOwner()
    return resumeDesignRuntimePlan(this.commandGate())
  }

  private async advanceRuntimeDataSetPlan(): Promise<void> {
    this.assertOwner()
    return advanceDesignRuntimePlan(this.commandGate())
  }

  private hasPendingRuntimePlanMetadata(): boolean {
    return designRuntimePlanMetadataPending(this.commandGate())
  }

  /** 正式 metadata 与当前已保存定义都确认后，发布唯一独立 Plan。 */
  private async persistRuntimeDataSetPlan(revision: number): Promise<boolean> {
    this.assertLive()
    return persistDesignRuntimePlan(this.commandGate(), revision)
  }

  private assertLive(): void {
    if (this.#disposed) throw new Error('DATA_SPACE_DESIGN_SESSION_DISPOSED: 会话已释放')
    try { this.options.assertScope() } catch (error) { this.dispose(); throw error }
  }

  /** 参数声明链路的 scope 校验：失效时 fail-fast，但不释放整段设计会话。 */
  private assertInputParameterContext(): void {
    if (this.#disposed) throw new Error('DATA_SPACE_DESIGN_SESSION_DISPOSED: 会话已释放')
    this.options.assertScope()
  }

  private assertOwner(): void {
    this.assertLive()
    const current = this.options.workspace.getScenarioViews(this.targetId)
    if (!this.#file && this.definitionResource.ownsCreatedFile(current)) this.attach(current)
    if (current !== this.#file) {
      this.attach(null)
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 视图文件 owner 已变化，请刷新')
    }
  }

  private invalidate(options: {preserveModelInputs?: boolean} = {}): void {
    this.#generation++
    this.#definitionLoad = null
    this.#viewFields = null
    this.#viewFieldLoad = null
    this.#modelFieldReads.clear()
    if (!this.metadataDataSet.destroyed) this.#viewMetadata.setFieldOptions(null)
    const inputs = this.metadataDataSet.destroyed ? undefined : this.metadataDataSet.getView('Base_DataModel_Field', 'modelInputFields')
    if (!options.preserveModelInputs && inputs?.queryContext['modelId'] !== undefined) {
      inputs.configure({queryContext: {dataSpaceId: this.targetId, modelId: '', modelIds: []}})
      inputs.replaceRows([])
    }
    this.#definition?.destroy()
    this.#definition = null
    this.#definitionError = null
    this.#diagnostics = Object.freeze([])
    this.#relationDefinitionKey = null
    this.#projectionConfig = null
  }

  private assertMetadataClean(): void {
    this.#viewMetadata.assertClean()
    this.#relationMetadata.assertClean()
    this.#cascadeMetadata.assertClean()
  }

  private assertProjectionClean(): void {
    if (this.#definitionError) throw this.#definitionError
    if (!this.#definition || this.#projectionConfig === null) {
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 定义投影已失效，请刷新')
    }
    if (projectionConfig(this.#definition) !== this.#projectionConfig) {
      throw new Error('DATA_SPACE_DESIGN_PROJECTION_EDIT: 原生投影被直接修改，请刷新后通过会话编辑')
    }
  }

  private attach(file: ScenarioViewFile | null): void {
    const session = this
    designSessionAttach({
      getFile: () => session.#file,
      setFile: value => { session.#file = value },
      clearUnsubscribe: () => { session.#unsubscribe?.(); session.#unsubscribe = null },
      invalidate: opts => session.invalidate(opts),
      bumpGeneration: () => { session.#generation++ },
      setUnsubscribe: value => { session.#unsubscribe = value },
    }, file)
  }

  get viewState(): PageDataSpaceViewState | null {
    this.assertOwner()
    return this.#file ? state(this.#file) : null
  }

  /**
   * 子计划按正式模型读取字段目录，不依赖任意命名视图的投影，也不抢占视图编辑器目录。
   * @param input 本空间已绑定的正式模型身份；不接受文件资源或另一模型的表键。
   * @returns 正式输出字段、可过滤的全部正式字段和原值函数目录；不查询业务行、不保存。
   */
  async loadQueryPlanFields(input: Pick<SessionSelection, 'tableName' | 'modelId' | 'modelName'>) {
    return designSessionLoadQueryPlanFields(this.fieldCatalogReadHost(), input)
  }

  /**
   * 为选中原生关系读取父子及显式引用模型的字段，其他绑定通过标准独立编辑器按需读取。
   * @param rowKey 当前元数据SparkData.DataView中关系定义的主键；不接受另一空间或无读取许可的行。
   * @returns 条件字段与值函数目录；模型和字段来自正式readModel，缓存可丢弃，不装配完整目标或保存。
   * @throws 模型/关系身份、字段读取权限、文件或会话发生变化时拒绝旧目录。
   */
  async loadRelationFields(rowKey: string | number): Promise<Readonly<{columns: readonly SparkData.DataColumn[]; context: SparkData.DataViewFilterFunctionContext}>> {
    return designSessionLoadRelationFields(this.fieldCatalogReadHost(), rowKey)
  }

  /** Read the selected view's disposable field catalog; null means it has not been loaded for this identity/configuration. */
  getViewFields(input: NativeViewSelection): readonly SparkData.DataColumn[] | null {
    return designSessionGetViewFields(this.viewFieldCacheHost(), input)
  }
  /**
   * 当前正式模型的输出投影模板，与loadViewFields共用身份/字段读取；返回副本，不修改定义。
   * @param input 精确模型与命名视图身份。
   * @returns 目录尚未加载或文件资源返回null；用户显式初始化后才由原定义SparkData.DataView记录变更。
   * @throws 目标、模型、视图或会话身份失效时拒绝读取。
   */
  getViewOutputProjection(input: NativeViewSelection): readonly SparkData.DataViewFieldProjection[] | null {
    return designSessionGetViewOutputProjection(this.viewFieldCacheHost(), input)
  }

  /**
   * 读取命名视图值函数的本模型、正式上游及关联字段目录，沿参考节点请求设置的语义提供候选。
   * @param input 当前空间中的精确模型绑定和视图；旧格式仅补读关系端点，原生格式直接使用文件关系。
   * @returns 模型名称为正式modelName，字段为本仓正式输出；与视图字段目录共用按模型读取，不装配完整目标或执行函数。
   * @throws 文件、正式模型、视图身份、可读权限或会话变化时拒绝过期目录；不改变原过滤定义。
   */
  async loadViewFilterContext(input: NativeViewSelection): Promise<SparkData.DataViewFilterFunctionContext> {
    return designSessionLoadViewFilterContext(this.viewFieldCacheHost(), input)
  }

  /**
   * 为当前预览提供正式本模型与上游值函数目录，供标准r-filter消费。
   * @param preview 本空间仍有效的模型或命名视图预览；当前字段复用原SparkData.DataView查询来源合同。
   * @returns 正式模型名称及字段目录；仅补读尚未缓存的上游模型，不装配目标或修改预览与持久定义。
   * @throws 预览关闭、模型/文件/会话身份变化或上游字段不可读取时拒绝过期目录。
   */
  async loadPreviewFilterContext(preview: LowcodeDataSpaceQueryPreview): Promise<SparkData.DataViewFilterFunctionContext> {
    return designSessionLoadPreviewFilterContext(this.viewFieldCacheHost(), preview)
  }

  /**
   * 为配置级联读取一个绑定视图的字段，写入元空间已有DataViewFieldOption，多个端点共享模型读取。
   * @param tableName 当前文件内的模型表键；正式模型身份从已核定绑定读取，不接受模型名或首表回退。
   * @param viewId 所属模型的命名视图；输出投影和主键/计算字段只读约束沿原生视图合同。
   * @returns 候选SparkData.DataView已刷新；不装配整个目标、不查询业务行、不修改定义或持久化。
   * @throws 不可读身份、失效作用域或读取期间的绑定/投影变化拒绝发布候选。
   */
  async loadCascadeFields(tableName: string, viewId: string): Promise<void> {
    return designSessionLoadCascadeFields(this.viewFieldCacheHost(), tableName, viewId)
  }

  /**
   * Read only the selected formal model and project its named-view fields without assembling the target SparkData.DataSet.
   * @param input Exact table binding, model identity and view name in the current metadata definition view.
   * @returns Populates the existing field-option SparkData.DataView; no business query, definition edit or persistence occurs.
   * @throws Missing/read-restricted identity, changed file/scope or obsolete request prevents publication.
   */
  async loadViewFields(input: NativeViewSelection): Promise<void> {
    return designSessionLoadViewFields(this.viewFieldCacheHost(), input)
  }

  /** 工作区按需读取字段或来源关系，复用正式 SparkData.DataView；不是保存前的全量检查。 */
  async loadMetadataViews(names: ReadonlyArray<'Base_DataModel_Field' | 'Base_DataModel_Relation'>): Promise<void> {
    this.assertLive()
    await this.#metadata.load(names)
    this.assertLive()
  }

  /**
   * 当前文件的关系定义已可交给默认SparkData.DataView编辑；不代表整个目标SparkData.DataSet已经装配。
   * 原生文件直接就绪，旧格式须有完整投影或同文件/代次/正式来源的成功转换记录。
   * @returns 关系工作区是否就绪；源查询或身份不再成立时拒绝复用。
   */
  get relationDefinitionsReady(): boolean {
    this.assertOwner()
    if (this.#file?.value.usesNativeResourceRelations || this.#definition && !this.#definitionError) return true
    return this.#relationDefinitionKey !== null && this.#relationDefinitionKey === this.relationDefinitionSnapshot()
  }

  private relationDefinitionSnapshot(): string {
    return designRelationDefinitionSnapshot(this.commandGate())
  }

  /**
   * 读取完整旧关系并按端点/值函数依赖转换；不装配目标业务视图、不查询业务行或写旧库。
   * 不完整来源和转换诊断不能升级为原生定义；文件自身坏引用保留供显式修复。
   */
  async loadRelationDefinitions(): Promise<void> {
    this.assertOwner()
    return loadDesignRelationDefinitions(this.commandGate())
  }

  /**
   * 读取画布关系端点，保持完整运行定义未装配；标准画布绑定关系表的只读graph视图。
   * @returns 完成后graph只包含当前文件及可确认正式模型的端点；不会读取字段、查询业务行或保存。
   * @throws 元关系/模型权限与范围不符、文件改变或本次会话失效时拒绝显示旧端点。
   */
  async loadGraphRelations(): Promise<void> {
    this.assertOwner()
    return loadDesignGraphRelations(this.commandGate())
  }

  /** 校验目标空间的参数声明并写入原元数据视图编辑态；不提交数据库或修改引用。 */
  private inputParameterHost(): InputParameterEditHost {
    this.assertInputParameterContext()
    return designInputParameterHost(this.commandGate())
  }

  stageInputParameters(input: Readonly<{expectedValue: unknown; value: unknown}>): void {
    inputParameterStage(this.inputParameterHost(), input)
  }

  /** FieldJson 等直接写 SparkData.DataView 时未必已创建 host；pending 仍须读正式视图编辑态。 */
  private inputParameterPendingFromView(): boolean {
    return designInputParameterPendingFromView(this.commandGate())
  }

  /** 声明编辑流程状态；页面与复制 API 经会话读取，不暴露独立命令类。 */
  getInputParameterState(): {status: ParameterEditStatus; pending: boolean} {
    if (this.#disposed) throw new Error('DATA_SPACE_DESIGN_SESSION_DISPOSED: 会话已释放')
    const host = this.#inputParameterHost
    if (!host) return {status: 'idle', pending: this.inputParameterPendingFromView()}
    return inputParameterGetState(host)
  }

  /** 省略 expectedValue 时以会话最近一次确认读取的 inputParams 为并发基线。 */
  async saveInputParameters(input: Readonly<{expectedValue?: unknown; onReceipt?: () => void}>): Promise<Array<Record<string, unknown>>> {
    return inputParameterSave(this.inputParameterHost(), input)
  }

  async reloadInputParameters(input: Readonly<{discardPending: boolean}>): Promise<Array<Record<string, unknown>>> {
    return inputParameterReload(this.inputParameterHost(), input)
  }

  private assertFieldViewEditable(fieldId: string, viewId: string): void {
    this.assertLive()
    assertDesignFieldViewEditable(this.commandGate(), fieldId, viewId)
  }

  /** 模型预览读取正式字段候选前，丢弃已无保存意义的目录编辑覆盖并补读完整默认目录。 */
  private async ensureDefaultFieldCatalogForPreview(): Promise<void> {
    this.assertLive()
    return ensureDesignDefaultFieldCatalog(this.commandGate())
  }

  private async refreshFieldDirectory(viewId: string): Promise<void> {
    return refreshDesignFieldDirectory(this.commandGate(), viewId)
  }

  /** 维护正式来源入参的ValueFun；同一字段复用流程状态，提交即使旧目标投影失效。 */
  getSourceInput(fieldId: string, viewId: 'default' | 'sourceInputFields' = 'default'): SourceInputHandle {
    return designSessionGetSourceInput(this.fieldWorkspaceHost(), fieldId, viewId)
  }

  /** 读取当前模型的正式来源入参；过滤及查询选项来自pagedata，不替换目录视图。 */
  async loadSourceInputFields(modelId: string): Promise<SparkData.DataView> {
    return designSessionLoadSourceInputFields(this.fieldWorkspaceHost(), modelId)
  }

  /** 取得模型工作区的原入参owner；保留未决行身份，回读缺行仍能从原批次核验。 */
  getModelSourceInputs(modelId: string): SourceInputHandle[] {
    return designSessionGetModelSourceInputs(this.fieldWorkspaceHost(), modelId)
  }

  /** 供宿主释放检查；包含没有本地delta但仍待核验的来源入参提交。 */
  hasPendingSourceInputs(): boolean {
    return designSessionHasPendingSourceInputs(this.fieldWorkspaceHost())
  }

  /**
   * 查询请求设置右侧的上游模型字段；原生关系仅决定模型集合，不执行关系过滤或推导输入级联。
   * @param modelId 当前正式模型ID；端点经目标配置的modelBinding解析，不用物理来源名猜测。
   * @returns 元字段表的modelInputFields视图，范围过滤保留在pagedata及queryContext中。
   * 原生v2直接读取文件关系；旧格式只读取关系目录并映射端点，不装配完整目标。
   * @throws 关系定义、正式身份、查询范围或本次会话失效时明确报错，不把未知关系当作空结果。
   */
  async loadModelInputFields(modelId: string): Promise<SparkData.DataView> {
    return designSessionLoadModelInputFields(this.fieldWorkspaceHost(), modelId)
  }

  /**
   * 加载统一模型工作区的正式字段视图和已配置的脱敏规则候选；全空间目录仍保留在default。
   * @param modelId 当前被设计空间内唯一、可读的模型ID。
   * @returns 由metadataDataSet持有的命名视图，表格和编辑器共同消费。
   * @throws 有字段草稿、未决请求或返回范围失配时拒绝切换，不复制旧权限或数据。
   */
  async loadModelFields(modelId: string): Promise<SparkData.DataView> {
    return designSessionLoadModelFields(this.fieldWorkspaceHost(), modelId)
  }

  /**
   * 取得正式字段配置流程；字段草稿及权限属于指定查询视图。
   * @param fieldId 正式字段ID。
   * @param viewId 独立字段入口用default；统一模型列工作区用modelFields，不回退查询身份。
   */
  getFieldEdit(fieldId: string, viewId: 'default' | 'modelFields' = 'default'): FieldEditSession {
    return designSessionGetFieldEdit(this.fieldWorkspaceHost(), fieldId, viewId)
  }

  private async validateFieldOutputs(changes: ReadonlyArray<{original: SparkData.DataRow; patch: Readonly<Record<string, unknown>>; creating?: boolean}>,
    modelPatch: Readonly<Record<string, unknown>> | undefined, viewId: 'default' | 'modelFields'): Promise<() => void> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignFieldOutputs(this.commandGate(), {changes, modelPatch, viewId})
  }

  private assertModelFieldDrafts(modelId: string, viewId: string): void {
    assertDesignModelFieldDrafts(this.commandGate(), modelId, viewId)
  }

  /** 同一模型只保留一个创建流程；输入视图不保存为正式元模型。 */
  getFieldCreate(modelId: string, viewId: 'default' | 'modelFields' = 'default'): FieldCreateHandle {
    return designSessionGetFieldCreate(this.fieldWorkspaceHost(), modelId, viewId)
  }

  /** 离开字段新增工作区时释放空的输入视图；草稿及未决提交保留给原会话核验。 */
  releaseFieldCreate(modelId: string, viewId: 'default' | 'modelFields' = 'default'): void {
    designSessionReleaseFieldCreate(this.fieldWorkspaceHost(), modelId, viewId)
  }

  private async validateFieldCreation(modelId: string, values: SparkData.DataRow): Promise<() => void> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignFieldCreation(this.commandGate(), modelId, values)
  }

  /** 含没有本地delta但仍待核验的字段提交，供页面关闭及切换保护。 */
  getUnresolvedFieldIds(modelId: string, viewId: 'default' | 'modelFields'): string[] {
    return designSessionGetUnresolvedFieldIds(this.fieldWorkspaceHost(), modelId, viewId)
  }

  /** 原字段视图中的新增也算待提交，即使尚未打开单行编辑器。 */
  hasPendingFieldEdits(): boolean {
    return designSessionHasPendingFieldEdits(this.fieldWorkspaceHost())
  }

  /** 当前模型原绑定视图的待删除或未决流程；记录数据仍仅在SparkData.DataView。 */
  getModelFieldRemovals(modelId: string, viewId = 'modelFields'): FieldRemoveHandle[] {
    return designSessionGetModelFieldRemovals(this.fieldWorkspaceHost(), modelId, viewId)
  }

  /** 计算字段删除复用原SparkData.DataView；恢复入口不依赖待删行仍存在。 */
  getFieldRemove(fieldId: string, fieldViewId: 'default' | 'modelFields' = 'default'): FieldRemoveHandle {
    return designSessionGetFieldRemove(this.fieldWorkspaceHost(), fieldId, fieldViewId)
  }

  private async validateFieldRemoval(row: SparkData.DataRow, views: readonly SparkData.DataView[], ownerKey: string): Promise<() => void> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignFieldRemoval(this.commandGate(), {row, views, ownerKey})
  }

  /** 维护正式模型的查询配置；模型身份和来源替换不在此入口改动。 */
  getModelEdit(modelId: string): ModelEditSession {
    return designSessionGetModelEdit(this.modelWorkspaceHost(), modelId)
  }

  /** 已有数组共用原定义批次；工作区显式绑定modelFields，独立完整目录调用使用default。 */
  getArrayEdit(modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): ArrayEditHandle {
    return designSessionGetArrayEdit(this.modelWorkspaceHost(), modelId, fieldViewId)
  }

  /** 关闭无草稿数组窗口时释放流程身份；未决提交保留供核验。 */
  releaseArrayEdit(modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): void {
    designSessionReleaseArrayEdit(this.modelWorkspaceHost(), modelId, fieldViewId)
  }

  private async validateArrayDefinition(change: ArrayDefinitionChange, views: readonly SparkData.DataView[]): Promise<() => void> {
    this.assertLive(); this.assertMetadataClean()
    return validateDesignArrayDefinition(this.commandGate(), change, views)
  }

  /** 字段集合或主键改变只核模型关联配置；不读取其他模型字段或关系目录。 */
  private async validateModelViewConfiguration(model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews = false): Promise<() => void> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignModelViewConfiguration(this.commandGate(), {model, ...(configuration === undefined ? {} : {configuration}), validateViews})
  }

  /** 保留没有本地delta但仍待核验的模型提交，供页面关闭保护。 */
  hasPendingModelEdits(): boolean {
    return designSessionHasPendingModelEdits(this.modelWorkspaceHost())
  }

  /** 维护注册名及本空间明确引用，原正式模型ID、来源和内部表键保持不变。 */
  getModelRename(modelId: string): ModelRenameHandle {
    return designSessionGetModelRename(this.modelWorkspaceHost(), modelId)
  }

  /** 离开模型节点时释放空的改名输入；未决操作继续由会话保留。 */
  releaseModelRename(modelId: string): void {
    designSessionReleaseModelRename(this.modelWorkspaceHost(), modelId)
  }

  private async prepareModelConfigurationChange(input: PrepareModelConfigurationChangeInput): Promise<ModelRenameFilePlan & Pick<SourceContractPlan, 'check' | 'viewChanges'>> {
    return prepareDesignModelConfigurationChange(this.commandGate(), input)
  }

  /** 删除当前模型及其正式从属定义，复用原元数据视图和文件依赖检查。 */
  getModelRemove(modelId: string): ModelRemoveHandle {
    return designSessionGetModelRemove(this.modelWorkspaceHost(), modelId)
  }

  /** 含预览和未决删除，避免模型行消失后丢失核验入口。 */
  hasPendingModelRemovals(): boolean {return designSessionHasPendingModelRemovals(this.modelWorkspaceHost())}

  private async validateModelRemoval(modelId: string, views: readonly SparkData.DataView[]): Promise<LowcodeDataSpaceModelRemovalFilePlan> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignModelRemoval(this.commandGate(), modelId, views)
  }


  /** 同一会话复用新模型创建状态；新增记录仍归原模型和字段视图。 */
  getModelCreate(): ModelCreateHandle {
    return designSessionGetModelCreate(this.modelWorkspaceHost())
  }

  /** 包括预览和没有本地delta的未决新增，避免关闭时丢失核验入口。 */
  hasPendingModelCreate(): boolean {return designSessionHasPendingModelCreate(this.modelWorkspaceHost())}

  /** 保留字段合同的来源替换或当前来源同步；共用正式来源读取与原SparkData.DataView保存。 */
  getModelSourceEdit(modelId: string): ModelSourceEditHandle {
    return designSessionGetModelSourceEdit(this.modelWorkspaceHost(), modelId)
  }

  /** 来源命令共享文件身份核对；模型列冲突由完整候选合同检查，不另按输出名校验。 */
  private async validateSourceConfiguration(): Promise<() => void> {
    this.assertOwner(); this.assertMetadataClean()
    return validateDesignSourceConfiguration(this.commandGate())
  }

  private async validateSourceTransition(modelId: string, model: Pick<DesignSessionFormalModel, 'sourceType' | 'sourceName'>): Promise<() => void> {
    return validateDesignSourceTransition(this.commandGate(), modelId, model)
  }

  private async validateSourceRemovals(modelId: string, ids: readonly string[], contract?: SourceContractChange): Promise<() => void> {
    return validateDesignSourceRemovals(this.commandGate(), {modelId, ids, ...(contract === undefined ? {} : {contract})})
  }

  /** 包含来源预览和未决提交，避免释放时丢失核验入口。 */
  hasPendingModelSourceEdits(): boolean {return designSessionHasPendingModelSourceEdits(this.modelWorkspaceHost())}

  /** 复制当前空间的模型调用资料和命名视图键；正式主键由原读取owner确认，不输出业务行或授权凭据。 */
  async readApiInfo(): Promise<string> {
    return designSessionReadApiInfo({
      assertOwner: () => this.assertOwner(),
      assertMetadataClean: () => this.assertMetadataClean(),
      targetId: this.targetId,
      metadataDataSet: this.metadataDataSet,
      getFile: () => this.#file,
      getInputParameterHost: () => this.#inputParameterHost,
      hasPendingModelEdits: () => this.hasPendingModelEdits(),
      hasPendingFieldEdits: () => this.hasPendingFieldEdits(),
      hasPendingSourceInputs: () => this.hasPendingSourceInputs(),
      hasPendingModelCreate: () => this.hasPendingModelCreate(),
      hasPendingModelSourceEdits: () => this.hasPendingModelSourceEdits(),
      hasPendingModelRemovals: () => this.hasPendingModelRemovals(),
      readModel: input => this.readModel(input),
    })
  }

  /** 检查当前声明编辑对参数引用的影响；不推断未来调用值，不保存或改写定义。 */
  inspectInputParameters(): InputParameterInspection {
    this.assertOwner()
    if (this.#file && !this.#definition && !this.#definitionError) {
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 参数引用定义投影已失效，请刷新')
    }
    const result = new LowcodeDataSpaceInputParameterReferences(this.metadataDataSet, this.targetId).inspect(this.#file?.value ?? null)
    if (this.#definitionError || this.#diagnostics.length > 0) {
      result.complete = false
      result.issues.push('目标定义未完整装配，引用检查仅覆盖当前可解析的配置')
    }
    return result
  }

  /** 当前文件投影的读取状态；保存后的unloaded不是装配失败，也不允许继续消费旧投影。 */
  get definitionStatus(): 'absent' | 'unloaded' | 'loading' | 'ready' | 'failed' {
    this.assertOwner()
    if (!this.#file) return 'absent'
    if (this.#definitionLoad) return 'loading'
    if (this.#definitionError) return 'failed'
    return this.#definition ? 'ready' : 'unloaded'
  }

  private readFunctionDefinition(): SparkData.DataSet | ScenarioViewConfig | null {
    this.assertOwner()
    this.#relationMetadata.assertClean()
    if (this.#file?.value.usesNativeResourceRelations) return this.#file.value
    const status = this.definitionStatus
    if (status === 'ready') this.assertProjectionClean()
    else if (this.#file) {
      if (this.metadataDataSet.getView('Base_DataModel_Relation')?.requestState !== SparkData.RequestState.Loaded) {
        throw new Error('模型关系配置尚未读取，上游字段候选暂不可用；请在模型输入参数区读取')
      }
      return this.#file.value
    }
    return this.definitionDataSet
  }

  get definitionDataSet(): SparkData.DataSet | null {
    this.assertOwner()
    if (this.#definitionError) throw this.#definitionError
    if (this.#file && !this.#definition) throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 定义投影已失效，请刷新')
    return this.#definition
  }

  /** 捕获当前模型正式字段或工作区的可执行查询草稿；其他视图/结构草稿仍由原保护拒绝。 */
  private captureModelFieldPreview(modelId: string) {
    return captureDesignModelFieldPreview(this.commandGate(), modelId)
  }

  private definitionReadGuard(options: DefinitionReadOptions = {}): () => void {
    return designDefinitionReadGuard(this.commandGate(), options)
  }

  private assertPreviewMetadataIdentity(input: NativeViewSelection): void {
    assertDesignPreviewMetadataIdentity(this.commandGate(), input)
  }

  private captureNewViewPreviewDraft(input: NativeViewSelection): Readonly<{id: string; signature: string; config: ScenarioViewConfig}> | undefined {
    return captureDesignNewViewPreviewDraft(this.commandGate(), input)
  }

  /** Shared synchronous eligibility check for the preview action; the actual open repeats this guard. */
  canOpenPreview(input: NativeViewSelection): boolean {
    try {
      const draft = this.captureNewViewPreviewDraft(input)
      const newViewDraft = draft ? {id: draft.id, signature: draft.signature} : undefined
      this.definitionReadGuard({allowMissingDefinition: true, metadataNames: ['Base_DataSet', 'Base_DataModel'], previewIdentity: input,
        ...(newViewDraft ? {newViewDraft} : {})})
      return true
    } catch {return false}
  }

  /** Load only the owner records required to prove a new view's model/space identity, then rerun the strict preview guard. */
  async preparePreviewEligibility(input: NativeViewSelection): Promise<boolean> {
    return prepareDesignPreviewEligibility(this.commandGate(), input)
  }

  /** 按已保存配置及所选模型范围重新装配命名预览；无需旧设计投影，仍拒绝未决元数据/文件草稿及过期身份。不查询或修改元数据视图中的业务行。 */
  async openPreview(input: NativeViewSelection): Promise<LowcodeDataSpaceQueryPreview> {
    return openDesignSessionPreview(this.commandGate(), input)
  }

  private subscribePreviewGuard(assertCurrent: () => void, listener: () => void): () => void {
    return subscribeDesignPreviewGuard(this.commandGate(), assertCurrent, listener)
  }

  /** 按正式模型及已保存初值创建预览SparkData.DataView；请求调整留在预览实例，不保存模型请求草稿。 */
  async openModelPreview(input: Pick<SessionSelection, 'modelId' | 'modelName'>): Promise<LowcodeDataSpaceQueryPreview> {
    return openDesignModelPreview(this.commandGate(), input)
  }

  /** Assembly failure leaves metadata and the file editable; it never represents a valid empty definition. */
  get definitionError(): Error | null {
    this.assertOwner()
    return this.#definitionError
  }

  /** 当次装配未能转换的来源诊断；原始元数据保留，不能把运行子集当完整定义。 */
  get definitionDiagnostics(): readonly string[] {
    this.assertOwner()
    if (this.#file && !this.#definition && !this.#definitionError) {
      throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 装配诊断已失效，请刷新')
    }
    return this.#diagnostics
  }

  private requireViewState(): PageDataSpaceViewState {
    const current = this.viewState
    if (!current) throw new Error('SCENARIO_VIEW_FILE_MISSING: 视图文件不存在')
    return current
  }

  /** 重读文件定义；延迟模式先交付元数据，画布读取端点，完整编辑工作区再调用loadDefinition。 */
  async refresh(options: SessionLoadOptions = {}): Promise<void> {
    this.assertLive()
    this.assertMetadataClean()
    this.attach(this.options.workspace.getScenarioViews(this.targetId))
    this.invalidate()
    const generation = this.#generation
    await this.#viewMetadata.reset()
    this.assertLive()
    if (generation !== this.#generation) throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 刷新已过期')
    this.assertMetadataClean()
    const file = this.options.workspace.getScenarioViews(this.targetId)
    this.attach(file)
    await this.#relationMetadata.reset(file)
    await this.#cascadeMetadata.reset()
    if (file && !options.deferDefinition) await this.loadDefinition()
  }

  /** 装配当前文件的目标结构；同代次在途调用合并，成功复用，失败可重试，不查询业务行或保存。 */
  async loadDefinition(): Promise<void> {
    this.assertOwner()
    if (this.#definitionLoad) return this.#definitionLoad
    if (!this.#file) return
    if (this.#definition) {this.assertProjectionClean(); return}
    this.assertMetadataClean()
    this.#definitionError = null
    const pending = this.assembleDefinition(this.#file)
    this.#definitionLoad = pending
    try {await pending} finally {if (this.#definitionLoad === pending) this.#definitionLoad = null}
  }

  private async assembleDefinition(file: ScenarioViewFile): Promise<void> {
    return designSessionAssembleDefinition({
      assertOwner: () => this.assertOwner(),
      assertMetadataClean: () => this.assertMetadataClean(),
      targetId: this.targetId,
      metadataDataSet: this.metadataDataSet,
      options: this.options,
      definitionResource: this.definitionResource,
      getFile: () => this.#file,
      getGeneration: () => this.#generation,
      setDefinitionError: value => { this.#definitionError = value },
      relationMetadata: this.#relationMetadata,
      viewMetadata: this.#viewMetadata,
      setDefinitionState: definitionState => {
        this.#projectionConfig = definitionState.projectionConfig
        this.#diagnostics = definitionState.diagnostics
        this.#definition = definitionState.definition
      },
    }, file)
  }

  /** 通过元空间正式只读视图查询参考布局；未加载与缺文件不同，读取期间定义变化则拒绝使用结果。 */
  async readReferenceLayout(): Promise<string | null> {
    return designSessionReadReferenceLayout({assertOwner: () => this.assertOwner(), targetId: this.targetId, metadataDataSet: this.metadataDataSet, getGeneration: () => this.#generation})
  }

  /** 将精确模型绑定及所属配置的删除记入原生SparkData.DataView；提交和取消仍由SparkData.DataSet/SparkData.DataView执行。 */
  async removeModelBinding(input: SessionBindingRemoval): Promise<PageDataSpaceViewState> {
    return designSessionRemoveModelBinding({
      assertOwner: () => this.assertOwner(),
      targetId: this.targetId,
      metadataDataSet: this.metadataDataSet,
      getFile: () => this.#file,
      getGeneration: () => this.#generation,
      viewMetadata: this.#viewMetadata,
      relationMetadata: this.#relationMetadata,
      cascadeMetadata: this.#cascadeMetadata,
      options: this.options,
      requireViewState: () => this.requireViewState(),
      assemble: assembleInput => this.options.assemble(assembleInput),
    }, input)
  }

  async previewRemoteViews(): Promise<string | null> {
    this.assertOwner()
    const result = await this.definitionSourceView().previewSource()
    this.assertOwner()
    return result.content
  }

  private definitionSourceView(): SparkData.DataView {
    const view = this.metadataDataSet.getView('DataViewDefinition', 'default')
    if (!view) throw new Error('SCENARIO_DEFINITION_IDENTITY: 文件定义视图缺失')
    return view
  }

  /** 接纳已展示且再次核对的远端文件，刷新定义编辑视图与画布端点；完整运行定义仍按工作区需要装配。 */
  async adoptViews(input: SessionAdopt): Promise<PageDataSpaceViewState | null> {
    return this.adoptDefinitionViews(input, true)
  }

  /** 结构命令先恢复文件查询，再迁移已确认的模型名称；中间态不装配旧名称的画布投影。 */
  private async adoptDefinitionViews(input: SessionAdopt, refreshGraph: boolean): Promise<PageDataSpaceViewState | null> {
    return designSessionAdoptDefinitionViews({
      assertOwner: () => this.assertOwner(),
      assertLive: () => this.assertLive(),
      targetId: this.targetId,
      metadataDataSet: this.metadataDataSet,
      getFile: () => this.#file,
      options: this.options,
      attach: file => this.attach(file),
      invalidate: options => this.invalidate(options),
      viewMetadata: this.#viewMetadata,
      relationMetadata: this.#relationMetadata,
      cascadeMetadata: this.#cascadeMetadata,
      loadGraphRelations: () => this.loadGraphRelations(),
      definitionSourceView: () => this.definitionSourceView(),
      getViewState: () => this.viewState,
    }, input, refreshGraph)
  }

  dispose(): void {
    const s = this
    designSessionDispose({
      getDisposed: () => s.#disposed,
      markDisposed: () => { s.#disposed = true },
      clearSaveCompletion: () => { s.#removeSaveCompletion?.(); s.#removeSaveCompletion = null },
      drainPreviewListeners: () => { for (const listener of [...s.#previewInvalidationListeners]) listener(); s.#previewInvalidationListeners.clear() },
      invalidate: () => s.invalidate(),
      clearUnsubscribe: () => { s.#unsubscribe?.(); s.#unsubscribe = null },
      clearFile: () => { s.#file = null },
      destroyMetadataDataSet: () => s.metadataDataSet.destroy(),
    })
  }
}
