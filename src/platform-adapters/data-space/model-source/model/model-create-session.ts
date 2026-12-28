/**
 * @module lowcode/data-space/model-source/model/model-create-session
 * 职责：从正式来源创建模型及所属字段，经原元数据 DataSet 按范围提交和核验（无独立命令类 FSM）。
 * 边界：只提交本次创建范围，来源定义与业务数据分离。
 * AI用途：选定来源后先核验输出和入参，再给候选分配注册名，未知回执按原提交恢复。
 */
import {queryContextIdentity, sameQueryReplacementValue, RequestState, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {assertReadSourceAvailable,prepareReadModel,type ModelReadSource} from './read-model-projection'
import type {PageDataSpaceModelSourceReader as SourceReader} from '../source-catalog'
import {LowcodeDataSpaceArrayDraft, type ArrayDefinition} from '../array/array-draft'
import {LowcodeDataSpaceModelForkDefinition,isModelForkBusinessMember,readModelForkRows} from './model-fork-definition'
import {DataSpaceDefinitionSave, matchesDefinitionValues, definitionTargetDraftSignature, verifyAndDiscardDataSpaceDefinitionCapture,
  verifyDataSpaceDefinitionCapture, type DataSpaceDefinitionCaptureBatch} from '../data-space-definition-save'

/** 模型创建可用的正式来源读取器，未提供时不能依赖来源查询。 */
export type ModelCreateSources = SourceReader | undefined
/** 来源候选的原始选择，供创建前按键复核。 */
type Source = Parameters<NonNullable<SourceReader>['prepare']>[0]
/** 已核验的正式来源及其模型、字段配置。 */
type Prepared = Awaited<ReturnType<NonNullable<SourceReader>['prepare']>>
/** 将拟用注册名与已核验来源匹配的创建候选。 */
type Candidate = {
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  name: string;
  /** 已经核对、可供下一步使用的变更内容。 */
  prepared: Prepared
  /** 目录回读用途要求先展示字段，再由设计者明确确认。 */
  readPurpose: string | null
}
/** 原视图中的暂存目标键和本次准备写入的值。 */
type Staged = {
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView;
  /** 在本次元数据查询中定位目标记录的键。 */
  id: string;
  /** 本次操作涉及的输入值集合。 */
  values: Readonly<Record<string, unknown>>;
  /** 保留操作开始时的状态供后续核验。 */
  snapshot: string
}
/** 跟踪候选预览、可提交、保存和未确认状态。 */
export type ModelCreateStatus = 'idle' | 'previewing' | 'ready' | 'saving' | 'unsubmitted' | 'unknown' | 'readback' | 'different'

/** 保留创建进度和复制时原模型到目标模型的身份映射。 */
export type ModelCreateFlow = {
  /** 已捕获的正式fork身份对应，确认与未知恢复共用，不承载第二份编辑定义。 */
  fork: {sourceModelId:string;modelId:string|null;fieldIds:Array<{from:string;to:string}>;confirmed:boolean}|null
  /** 区分当前编辑尝试所处的处理阶段。 */
  status: ModelCreateStatus
  /** 区分同一会话内不同轮次的操作。 */
  generation: number
  /** 准备本次来源或字段变更的预览。 */
  preview: Candidate | null
  /** 标记本次修改是否已经进入待保存范围。 */
  staged: Staged[]
  /** 本次提交前捕获的定义变更，供回读核验。 */
  capture: DataSpaceDefinitionCaptureBatch | null
  /** 保留提交前逐项计算的签名。 */
  captureSignatures: Array<{view: DataView; ids: string[]; signature: string}> | null
  /** 按回读记录生成用于比对的签名。 */
  readbackSignatures: Array<{view: DataView; ids: string[]; signature: string}> | null
  /** 标记本次创建是否仍有未确认的目标。 */
  unresolved: boolean
  /** 保留核验本次变更所需的目标与预期信息。 */
  verification: Array<{table: string; id: string; result: string}>
}

/** 创建前核对当前会话并通知原次提交已派发。 */
export type ModelCreateLifecycle = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void;
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
}>

/** 持有来源读取能力、目标元数据视图和创建状态。 */
export type ModelCreateHost = {
  /** 用于定位模型声明并保留原查询的模型视图。 */
  readonly models: DataView
  /** 字段声明所依据的数据来源。 */
  readonly fieldSource: DataView
  /** 本次设计引用的模型字段及其约束。 */
  fields: DataView | undefined
  /** 保留字段查询的原始上下文。 */
  fieldContext: string
  /** 保留模型查询的原始上下文。 */
  readonly modelContext: string
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 本次装配可选择的模型来源。 */
  readonly sources: ModelCreateSources
  /** 当前目录特有的回读输出，仅用于明确选择的表。 */
  readonly readSources: readonly ModelReadSource[]
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: ModelCreateFlow
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: ModelCreateLifecycle
}

/** 以目标空间及原数据集装配模型创建依赖。 */
export type ModelCreateHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 本次装配可选择的模型来源。 */
  sources: ModelCreateSources
  /** 未指定时保持通用来源的字段策略。 */
  readSources?: readonly ModelReadSource[]
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: ModelCreateLifecycle
  /** 宿主同一DataSet内的完整模型目录与所属字段查询模板；省略时沿用设计页正式视图。 */
  views?: Readonly<{models: string; fields: string}>
}>

export function createModelCreateHost(input: ModelCreateHostInput): ModelCreateHost {
  const {dataSet, targetId, sources, lifecycle} = input
  const models = dataSet.getView('Base_DataModel', input.views?.models ?? 'default')
  const fields = dataSet.getView('Base_DataModel_Field', input.views?.fields ?? 'modelInputFields')
  if (!models || !fields) throw new Error('缺少正式模型或所属字段视图配置 modelInputFields')
  const host: ModelCreateHost = {
    models, fieldSource: fields, fields: undefined, fieldContext: '', modelContext: queryContextIdentity(models.queryContext),
    dataSet, targetId, sources, readSources: input.readSources ?? [],
    flow: {fork:null,status: 'idle', generation: 0, preview: null, staged: [], capture: null, captureSignatures: null,
      readbackSignatures: null, unresolved: false, verification: []},
    lifecycle,
  }
  assertOwner(host)
  return host
}

function hasUnconfirmedDispatch(host: ModelCreateHost): boolean {
  return host.flow.staged.length > 0 && modelCreateViews(host).some(view => view.hasUnconfirmedSave)
}

function flowStatus(host: ModelCreateHost): ModelCreateStatus {
  const {flow} = host
  if (flow.status === 'saving') return 'saving'
  if (flow.status === 'readback' || flow.status === 'different') return flow.status
  if (flow.status === 'unknown' || hasUnconfirmedDispatch(host)) return 'unknown'
  return flow.status
}

function assertOwner(host: ModelCreateHost): void {
  host.lifecycle.assertCurrent()
  if (host.dataSet.destroyed) throw new Error('元数据会话已释放')
  for (const [index, view] of [host.models, host.fieldSource].entries()) {
    const name = index === 0 ? 'Base_DataModel' : 'Base_DataModel_Field'
    if (view.destroyed || host.dataSet.getView(name, view.viewId) !== view || view.dataTable?.modelBinding?.modelName !== name
      || index === 0 && (view.queryContext['dataSpaceId'] !== host.targetId
        || queryContextIdentity(view.queryContext) !== host.modelContext)) throw new Error('模型新增查询或目标已变化')
  }
  if (host.fields && (host.fields.destroyed || host.dataSet.getView(host.fields.tableName, host.fields.viewId) !== host.fields
    || queryContextIdentity(host.fields.queryContext) !== host.fieldContext)) throw new Error('新增字段查询范围已变化')
}

function modelCreateViews(host: ModelCreateHost): DataView[] {return host.fields ? [host.models, host.fields] : [host.models]}

function releaseFields(host: ModelCreateHost): void {
  if (host.fields && (host.fields.hasUnconfirmedSave || host.fields.hasEditingChanges() || host.fields.dirtyTracking.hasPendingChanges())) {
    throw new Error('新增字段视图仍有原始捕获或本地修改，不能释放')
  }
  host.fields?.dataTable?.destroyView(host.fields.viewId)
  host.fields = undefined; host.fieldContext = ''
}

async function loadFields(host: ModelCreateHost, modelId: string, members: readonly string[]): Promise<DataView> {
  const fields = host.fieldSource.createQueryView(`createModel:${modelId}`)
  host.fields = fields
  fields.queryContext = {...host.fieldSource.queryContext, dataSpaceId: host.targetId, modelId, modelIds: [modelId]}
  if (fields.queryConfig.fields) fields.queryConfig = {...fields.queryConfig, fields: [...new Set([...fields.queryConfig.fields, 'dataSetId', 'dataModelId', ...members])]}
  host.fieldContext = queryContextIdentity(fields.queryContext)
  await fields.refresh()
  assertOwner(host)
  if (fields.requestState !== RequestState.Loaded || fields.loadingError) throw new Error('新增模型所属字段查询失败')
  if (fields.total !== 0 || fields.rows.length) throw new Error('新模型身份已存在所属字段，不能继续新增')
  return fields
}

function assertAvailable(host: ModelCreateHost): void {
  assertOwner(host)
  if (!['idle', 'previewing', 'ready'].includes(flowStatus(host))) throw new Error('请先核验上次新增，不能重复提交')
}

function assertClean(host: ModelCreateHost, allowOwned = false, forReadback = false): void {
  assertOwner(host)
  for (const view of modelCreateViews(host)) {
    const own = new Set(allowOwned ? host.flow.staged.filter(item => item.view === view).map(item => item.id) : [])
    if ((!forReadback && view.requestState !== RequestState.Loaded) || view.requestState === RequestState.Loading || view.mutating) throw new Error('模型或字段尚未完整读取或正在操作')
    if (view.hasEditingChanges() || view.dirtyTracking.dirtyRowIds.size || view.dirtyTracking.pendingDeleteIds.size
      || [...view.dirtyTracking.pendingCreateIds].some(id => !own.has(String(id)))) throw new Error('请先处理其他模型或字段草稿，不能覆盖')
    if (!allowOwned && !forReadback && view.total !== view.rows.length) throw new Error('模型或字段未完整读取')
    if (view.rows.some(row => row['dataSetId'] !== host.targetId || view.fieldAccess(row, 'dataSetId').read !== 'visible'
      && !host.flow.staged.some(item => item.view === view && item.id === view.getPkKey(row)))) throw new Error('模型或字段归属不可读或不属于目标空间')
    if (view === host.fields && view.rows.some(row => !Array.isArray(view.queryContext['modelIds']) || row['dataModelId'] !== view.queryContext['modelIds'][0]
      || view.fieldAccess(row, 'dataModelId').read !== 'visible'
      && !host.flow.staged.some(item => item.view === view && item.id === view.getPkKey(row)))) throw new Error('字段不属于当前新模型或归属不可读')
  }
}

function names(host: ModelCreateHost, ownedId?: string): Set<string> {
  const result = new Set<string>()
  for (const row of host.models.rows) {
    if (ownedId !== undefined && row['rowid'] === ownedId) continue
    if (host.models.fieldAccess(row, 'Name').read !== 'visible' || typeof row['Name'] !== 'string' || !row['Name'].trim()) throw new Error('无法完整核对现有模型注册名')
    result.add(row['Name'].trim())
  }
  return result
}

function validateName(host: ModelCreateHost, name: string, ownedId?: string): void {
  if (!name.trim() || name !== name.trim() || name.includes('@') || name.startsWith('#')) throw new Error('模型注册名不能为空、带首尾空白、包含 @ 或以 # 开头')
  if (host.flow.preview?.readPurpose) assertReadSourceAvailable(host.models,host.flow.preview.prepared.source.name,ownedId)
  if (names(host, ownedId).has(name)) throw new Error(`模型注册名“${name}”已存在，请修改`)
}

function uniqueName(host: ModelCreateHost, sourceName: string): string {
  const taken = names(host)
  let name = sourceName; let suffix = 1
  while (taken.has(name)) name = `${sourceName}（${suffix++}）`
  return name
}

export function modelCreateGetState(host: ModelCreateHost) {
  let nameError = ''
  if (host.flow.status === 'ready' && host.flow.preview) {
    try {validateName(host, host.flow.preview.name)} catch (error) {nameError = error instanceof Error ? error.message : String(error)}
  }
  const status = flowStatus(host)
  const batch = host.flow.capture
  return {status, pending: status !== 'idle', modelId: host.flow.staged.find(item => item.view === host.models)?.id ?? null,
    canAbandonNotApplied: status === 'different' && host.flow.capture?.resolution === 'not-applied',
    canDiscardLocalChanges: status === 'readback' && batch?.resolution === 'confirmed'
      && batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id))),
    preview: structuredClone(host.flow.preview), fork:structuredClone(host.flow.fork),nameError, verification: structuredClone(host.flow.verification)}
}

export function modelCreateSetName(host: ModelCreateHost, name: string): void {
  assertAvailable(host); assertClean(host)
  if (host.flow.status !== 'ready' || !host.flow.preview) throw new Error('请先预览来源')
  if (typeof name !== 'string') throw new Error('模型注册名必须是文本')
  host.flow.preview = {...host.flow.preview, name}
}

export async function modelCreatePreview(host: ModelCreateHost, source: Source): Promise<void> {
  assertAvailable(host); assertClean(host)
  if (!host.sources) throw new Error('模型来源读取能力不可用')
  const generation = ++host.flow.generation
  host.flow.status = 'previewing'; host.flow.preview = null;host.flow.fork=null
  try {
    const {prepared,readPurpose} = await prepareReadModel(host.sources, source, host)
    assertOwner(host)
    if (generation !== host.flow.generation) return
    assertClean(host)
    if (readPurpose) assertReadSourceAvailable(host.models,prepared.source.name)
    host.flow.preview = {name: uniqueName(host, prepared.source.name), prepared: structuredClone(prepared),readPurpose}
    host.flow.status = 'ready'
  } catch (error) {if (generation === host.flow.generation) host.flow.status = 'idle'; throw error}
}

export function modelCreateDiscard(host: ModelCreateHost): void {
  assertAvailable(host); host.flow.generation++; host.flow.preview = null; host.flow.status = 'idle'
}

async function stageRow(host: ModelCreateHost, view: DataView, values: Readonly<Record<string, unknown>>): Promise<string> {
  const before = new Set(view.dirtyTracking.pendingCreateIds)
  try {await view.addRow({...values})} finally {
    const added = view.dirtyTracking.pendingCreateRows.filter(row => !before.has(view.getPkKey(row) ?? ''))
    const row = added[0]; const id = row && view.getPkKey(row)
    if (added.length === 1 && row && typeof id === 'string' && row['rowid'] === id && matchesDefinitionValues(row, values)) {
      host.flow.staged.push({view, id, values, snapshot: queryContextIdentity(row)})
    } else if (added.length) host.flow.unresolved = true
  }
  assertOwner(host)
  const staged = host.flow.staged.at(-1)
  if (staged?.view !== view || staged.values !== values) throw new Error('新增行未获得唯一正式身份')
  return staged.id
}

function discardOwned(host: ModelCreateHost): void {
  assertClean(host, true, true)
  if (host.flow.unresolved) throw new Error('新增暂存身份不唯一，保留当前草稿待处理')
  for (const item of host.flow.staged) {
    if (item.view.dirtyTracking.isPendingCreate(item.id)) {
      const row = item.view.rows.find(current => item.view.getPkKey(current) === item.id)
      if (!row || queryContextIdentity(row) !== item.snapshot) throw new Error('新增草稿被其他编辑改变，不能自动放弃')
    } else if (item.view.dirtyTracking.hasPendingChanges(item.id)) throw new Error('新增记录出现其他修改，不能覆盖')
  }
  for (const view of modelCreateViews(host)) view.discardPendingChanges(host.flow.staged.filter(item => item.view === view).map(item => item.id))
}

export async function modelCreateSave(host: ModelCreateHost): Promise<string> {
  assertAvailable(host); assertClean(host)
  const candidate = host.flow.preview
  if (!candidate || host.flow.status !== 'ready') throw new Error('请先预览来源')
  host.flow.fork=null
  return modelCreateSaveDefinition({host,name:candidate.name,prepare:async () => {
    if (!host.sources) throw new Error('模型来源读取能力不可用')
    const {prepared,readPurpose} = await prepareReadModel(host.sources, structuredClone(candidate.prepared.source), host)
    if (candidate.readPurpose) {
      assertClean(host)
      await host.models.loadFromServer({allPages:true,maxRows:50000})
      assertClean(host)
      if (!host.models.isCompleteResult() || host.models.loadingError) throw Error('无法核对目标空间已登记的模型')
    }
    if (readPurpose!==candidate.readPurpose || !sameQueryReplacementValue(prepared, candidate.prepared)) throw new Error('来源已变化，请重新预览')
    return candidate.prepared
  }})
}

export async function modelCreateCreateArray(host: ModelCreateHost, input: ArrayDefinition): Promise<string> {
  assertAvailable(host); assertClean(host)
  if (host.flow.preview || host.flow.status === 'previewing') throw new Error('请先取消当前来源预览')
  const prepared = LowcodeDataSpaceArrayDraft.prepare(input)
  host.flow.fork=null
  return modelCreateSaveDefinition({host,name:input.name,prepare:() => Promise.resolve(prepared)})
}

/** 从同实例正式定义隔离模型，不伪造来源reader；自引用迁移与原改名共用纯投影。 */
export async function modelCreateFork(host:ModelCreateHost,request:Readonly<{modelId:string;name:string;fields:DataView}>):Promise<string>{
  assertAvailable(host);assertClean(host)
  if(host.flow.preview||host.flow.status==='previewing')throw Error('请先取消当前来源预览')
  const generation=++host.flow.generation;host.flow.status='previewing';host.flow.fork=null
  try{
  const input = {...request}
  const fields=input.fields,context=queryContextIdentity([fields.queryContext,fields.filterExpression,fields.queryConfig]),modelContext=queryContextIdentity([host.models.queryContext,host.models.filterExpression,host.models.queryConfig])
  const guard=()=>{
    assertOwner(host)
    if(host.flow.generation!==generation||fields.dataSet!==host.dataSet||fields.dataTable!==host.fieldSource.dataTable||host.dataSet.getView(fields.tableName,fields.viewId)!==fields||fields.destroyed||fields.hasUnconfirmedSave||fields.hasEditingChanges()||fields.dirtyTracking.hasPendingChanges()||fields.mutating
      ||queryContextIdentity([fields.queryContext,fields.filterExpression,fields.queryConfig])!==context||queryContextIdentity([host.models.queryContext,host.models.filterExpression,host.models.queryConfig])!==modelContext
      ||fields.queryContext['dataSpaceId']!==host.targetId||queryContextIdentity(fields.queryContext['modelIds'])!==queryContextIdentity([input.modelId])||queryContextIdentity(fields.filterExpression)!==queryContextIdentity(host.fieldSource.filterExpression))throw Error('原模型fork字段视图、归属或查询已变化')
  }
  guard();await host.models.refresh();guard()
  if (!host.models.isCompleteResult()) throw Error('正式fork定义未完整读取')
  const assertModels = host.models.captureReadResult()
  await fields.refresh();guard();assertModels();assertClean(host)
  if (!fields.isCompleteResult()) throw Error('正式fork定义未完整读取')
  const assertFields = fields.captureReadResult()
  const readable=(view:DataView)=>{
    const owned=new Set(host.flow.staged.filter(item=>item.view===view&&view.dirtyTracking.isPendingCreate(item.id)).map(item=>item.id)),rows=view.rows.filter(row=>!owned.has(String(view.getPkKey(row))))
    if(view.requestState!==RequestState.Loaded||view.loadingError||rows.length!==view.total)throw Error('正式fork定义未完整读取')
    const members=view.columns.map(column=>column.name).filter(key=>isModelForkBusinessMember(key)||['rowid','dataSetId','dataModelId'].includes(key))
    if(view.queryConfig.fields&&members.some(key=>!view.queryConfig.fields?.includes(key)))throw Error('正式fork投影缺少声明业务成员，不能用默认值复制')
    for(const row of rows)for(const key of members)if(view.fieldAccess(row,key).read!=='visible')throw Error(`正式fork定义不可读: ${view.tableName}.${key}`)
    return readModelForkRows(view).filter(row=>!owned.has(String(row[view.primaryKey])))
  }
  const catalogue=readable(host.models),sourceFields=readable(fields),model=catalogue.find(row=>row['rowid']===input.modelId)
  if(!model)throw Error('原正式模型不存在')
  const prepared=LowcodeDataSpaceModelForkDefinition.prepare({dataSpaceId:host.targetId,modelId:input.modelId,name:input.name,models:catalogue,model,fields:sourceFields})
  const proof=queryContextIdentity([catalogue,sourceFields])
  const assertPrepared=()=>{guard();assertModels();assertFields();const current=readable(host.models).filter(row=>row['rowid']!==host.flow.fork?.modelId);if(queryContextIdentity([current,readable(fields)])!==proof)throw Error('原模型fork依赖已变化，未派发旧定义')}
  host.flow.fork={sourceModelId:input.modelId,modelId:null,fieldIds:[],confirmed:false}
  return await modelCreateSaveDefinition({host,name:input.name,prepare:()=>Promise.resolve(prepared),options:{sourceFieldIds:prepared.sourceFieldIds,assertPrepared}})
  }catch(cause){if(host.flow.generation===generation&&flowStatus(host)==='previewing'){host.flow.status='idle';host.flow.fork=null}throw cause}
}

async function modelCreateSaveDefinition(parameters:Readonly<{host:ModelCreateHost;name:string;prepare:() => Promise<{model: Readonly<Record<string, unknown>>; fields: ReadonlyArray<Readonly<Record<string, unknown>>>}>;options?:Readonly<{sourceFieldIds?:readonly string[];assertPrepared?():void}>|undefined}>): Promise<string> {
 const {host,name,prepare,options={}}=parameters

  validateName(host, name)
  host.flow.status = 'saving'; host.flow.staged = []; host.flow.captureSignatures = null
  host.flow.readbackSignatures = null; host.flow.unresolved = false
  try {
    const prepared = await prepare()
    options.assertPrepared?.()
    assertClean(host)
    validateName(host, name)
    if (host.models.addActionState() !== 'enabled') throw new Error('当前查询不允许新增模型或字段')
    const modelId = await stageRow(host, host.models, {dataSetId: host.targetId, Name: name, ...prepared.model})
    if(host.flow.fork)host.flow.fork.modelId=modelId
    const fields = await loadFields(host, modelId, prepared.fields.flatMap(field => Object.keys(field)))
    if (prepared.fields.length && fields.addActionState() !== 'enabled') throw new Error('当前查询不允许新增模型或字段')
    let fieldIndex=0
    for (const field of prepared.fields) {
      assertClean(host, true)
      const id=await stageRow(host, fields, {dataSetId: host.targetId, dataModelId: modelId, ...field}),from=options.sourceFieldIds?.[fieldIndex++]
      if(host.flow.fork&&from)host.flow.fork.fieldIds.push({from,to:id})
    }
    assertClean(host, true)
    validateName(host, name, modelId)
    if (host.models.addActionState() !== 'enabled' || prepared.fields.length && fields.addActionState() !== 'enabled'
      || host.flow.staged.some(item => !item.view.dirtyTracking.isPendingCreate(item.id)
        || queryContextIdentity(item.view.rows.find(row => item.view.getPkKey(row) === item.id)) !== item.snapshot)) throw new Error('提交前新增权限或草稿已变化')
    const targets = () => modelCreateViews(host).map(view => ({tableName: view.tableName, viewId: view.viewId,
      ids: host.flow.staged.filter(item => item.view === view).map(item => item.id)})).filter(view => view.ids.length)
    const part = {
      dataSet: host.dataSet, targetId: host.targetId, modelId,
      prepare: () => Promise.resolve().then(() => {assertOwner(host); assertClean(host, true); assertStaged(host);options.assertPrepared?.()}),
      apply: async () => {},
      check: () => {assertOwner(host); assertClean(host, true); assertStaged(host);options.assertPrepared?.()},
      targets,
      dispatched: (capture: DataSpaceDefinitionCaptureBatch) => {
        host.flow.capture = capture
        host.flow.captureSignatures = capture.targets.map(target => ({view: target.view, ids: [...target.ids],
          signature: definitionTargetDraftSignature(target.view, target.ids)}))
        host.lifecycle.onDispatch()
      },
      confirm: async () => {
        assertOwner(host)
        if (!await modelCreateReadback(host)) {host.flow.status = 'different'; throw new Error('新增回读与预览不一致，请核验正式结果')}
      },
      settled: () => modelCreateFinish(host),
      failed: (stage: 'preparing' | 'applying' | 'dispatched' | 'confirmed') => {
        if (stage === 'dispatched' || stage === 'confirmed') {
          const confirmed = stage === 'confirmed' || host.flow.capture?.resolution === 'confirmed'
          host.flow.status = confirmed ? modelCreateReadbackFailureStatus(host) : 'unknown'
          return
        }
        host.flow.status = 'unsubmitted'
      },
    }
    await DataSpaceDefinitionSave.run([part])
    assertOwner(host)
    return modelId
  } catch (error) {
    const capture = host.flow.capture
    if (capture === null) {
      host.flow.status = 'unsubmitted'
      try {discardOwned(host); host.flow.staged = []; releaseFields(host); host.flow.status = 'ready'} catch { /* 保留不明归属或已改变的草稿。 */ }
    } else if (capture.resolution === 'confirmed') {
      host.flow.status = modelCreateReadbackFailureStatus(host)
    } else {
      host.flow.status = hasUnconfirmedDispatch(host) ? 'unknown' : 'readback'
    }
    throw error
  }
}

function assertStaged(host: ModelCreateHost): void {
  if (host.flow.unresolved || !host.flow.staged.length) throw new Error('新增身份未完整确认，不能派发')
  const expected = modelCreateViews(host).flatMap(view => host.flow.staged.filter(item => item.view === view).map(item => item.id))
  for (const item of host.flow.staged) {
    if (host.dataSet.getView(item.view.tableName, item.view.viewId) !== item.view || item.view.destroyed
      || item.view.hasUnconfirmedSave || item.view.mutating || item.view.requestState === RequestState.Loading
      || queryContextIdentity(item.view.queryContext) !== (item.view === host.models ? host.modelContext : host.fieldContext)) {
      throw new Error('模型新增原视图或查询范围已变化，不能派发')
    }
    const row = item.view.rows.find(current => item.view.getPkKey(current) === item.id)
    if (!row || !item.view.dirtyTracking.isPendingCreate(item.id) || queryContextIdentity(row) !== item.snapshot
      || !matchesDefinitionValues(row, item.values) || item.view.addActionState() !== 'enabled') throw new Error('模型或字段新增草稿/权限已变化')
  }
  if (new Set(expected).size !== expected.length) throw new Error('模型新增身份重复，不能派发')
}

function modelCreateReadbackFailureStatus(host: ModelCreateHost): 'different' | 'readback' {
  return host.flow.verification.some(item => item.result !== '已一致') ? 'different' : 'readback'
}

async function modelCreateReadback(host: ModelCreateHost): Promise<boolean> {
  const batch = host.flow.capture
  if (batch?.resolution !== 'confirmed') throw new Error('新增原DataSet批次尚未取得完整正式回执')
  assertCaptureOwner(host, batch)
  if (host.flow.readbackSignatures?.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
    throw new Error('新增领域回读开始前原目标已有后续修改；保留修改，请重新处理')
  }
  host.flow.readbackSignatures ??= batch.targets.map(target => ({view: target.view, ids: [...target.ids],
    signature: definitionTargetDraftSignature(target.view, target.ids)}))
  const edited = new Set<DataView>(), listeners = new Map<DataView, (event: unknown) => void>()
  for (const view of new Set(batch.targets.map(target => target.view))) {
    const listener = () => edited.add(view)
    view.events.on('editingFieldChanged', listener); listeners.set(view, listener)
  }
  const assertReadbackUnchanged = () => {
    assertCaptureOwner(host, batch)
    const changed = host.flow.readbackSignatures?.some(item => edited.has(item.view)
      || definitionTargetDraftSignature(item.view, item.ids) !== item.signature)
    if (changed) throw new Error('新增领域回读期间出现后续修改；已保留修改，请重新核验')
  }
  try {
    assertClean(host, false, true)
    const reads: Array<() => void> = []
    for (const view of modelCreateViews(host)) {
      if (view === host.fields) await view.refresh()
      else await view.loadFromServer({allPages: true, maxRows: 50000})
      assertReadbackUnchanged()
      if (!view.isCompleteResult() || view.loadingError) throw new Error('新增模型或字段回读失败')
      reads.push(view.captureReadResult())
      assertClean(host, false, true)
    }
    assertReadbackUnchanged()
    assertClean(host)
    for (const assertCurrent of reads) assertCurrent()
    if (host.flow.preview?.readPurpose) assertReadSourceAvailable(host.models,host.flow.preview.prepared.source.name,
      host.flow.staged.find(item=>item.view===host.models)?.id)
  host.flow.verification = host.flow.staged.map(item => {
    const rows = item.view.rows.filter(row => item.view.getPkKey(row) === item.id)
    const row = rows[0]
    const result = !row ? '未读取到此记录' : rows.length !== 1 || row['rowid'] !== item.id ? '身份不唯一'
      : Object.keys(item.values).some(key => item.view.fieldAccess(row, key).read !== 'visible') ? '字段不可读，无法确认'
        : matchesDefinitionValues(row, item.values) ? '已一致' : '字段值与预览不同'
    return {table: item.view.tableName, id: item.id, result}
  })
  const confirmed=host.flow.verification.every(item => item.result === '已一致')
  if(confirmed&&host.flow.fork)host.flow.fork.confirmed=true
  return confirmed
  } finally {listeners.forEach((listener, view) => view.events.off('editingFieldChanged', listener))}
}

function assertCaptureOwner(host: ModelCreateHost, batch: DataSpaceDefinitionCaptureBatch): void {
  assertOwner(host)
  for (const target of batch.targets) {
    if (host.dataSet.getView(target.tableName, target.viewId) !== target.view || target.view.destroyed
      || queryContextIdentity(target.view.queryContext) !== target.queryContext) throw new Error('新增原保存目标视图或查询范围已变化；未知结果仍保留')
    if (target.view.mutating || target.view.requestState === RequestState.Loading) throw new Error('新增原保存目标仍在操作；未修改本地状态')
  }
}

function modelCreateFinish(host: ModelCreateHost): void {
  releaseFields(host); host.flow.status = 'idle'; host.flow.staged = []; host.flow.capture = null; host.flow.captureSignatures = null
  host.flow.readbackSignatures = null; host.flow.preview = null
  host.flow.verification = []; host.flow.unresolved = false
}

export async function modelCreateVerify(host: ModelCreateHost): Promise<Readonly<{confirmed: boolean; modelId: string | null}>> {
  assertOwner(host)
  const recovery = flowStatus(host)
  if (!['unknown', 'readback', 'unsubmitted', 'different'].includes(recovery)) throw new Error('没有可核验的新增或请求仍在进行')
  const batch = host.flow.capture
  if (!batch) {
    if (recovery !== 'unsubmitted') throw new Error('缺少模型新增原SPARK捕获；不能根据数据读回来认定或清理本次创建')
    discardOwned(host)
    host.flow.staged = []; releaseFields(host); host.flow.status = 'ready'; return {confirmed: false, modelId: null}
  }
  assertCaptureOwner(host, batch)
  const modelId = host.flow.staged.find(item => item.view === host.models)?.id ?? null
  if (!modelId) throw new Error('缺少原模型新增身份，未知结果仍保留')
  if (batch.resolution === 'not-applied' && host.flow.captureSignatures?.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
    throw new Error('原新增批次已确认未生效，但原目标草稿已变化；保留修改，不能放弃原意图')
  }
  const before = host.flow.captureSignatures
  if (batch.resolution !== 'confirmed' && batch.resolution !== 'not-applied' && batch.targets.some(target => target.view.hasUnconfirmedSave)
    && (!before || before.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature))) {
    throw new Error('原新增目标草稿在核验前已变化；保留修改，不能重新签发原批次')
  }
  host.flow.status = 'saving'
  try {
    if (batch.resolution !== 'confirmed' && batch.resolution !== 'not-applied') {
      const outcome = await verifyDataSpaceDefinitionCapture(host.dataSet, batch, false)
      assertCaptureOwner(host, batch)
      if (outcome === 'not-applied') {
        if (host.flow.captureSignatures?.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
          throw new Error('原新增核验期间目标草稿已变化；保留修改，不能放弃原意图')
        }
        host.flow.status = 'different'
        host.flow.verification = [{table: host.models.tableName, id: modelId, result: '原模型及字段批次已确认未生效；须明确放弃本次创建意图'}]
        return {confirmed: false, modelId: null}
      }
      if (outcome !== 'confirmed' && outcome !== 'already-confirmed') throw new Error('原模型新增批次尚未取得完整SPARK回执')
    }
    if (batch.resolution === 'not-applied') {
      host.flow.status = 'different'
      host.flow.verification = [{table: host.models.tableName, id: modelId, result: '原模型及字段批次已确认未生效；须明确放弃本次创建意图'}]
      return {confirmed: false, modelId: null}
    }
    const laterChanges = batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))
    if (laterChanges) {host.flow.status = 'readback'; throw new Error('原新增批次已确认，但目标仍有本地后续修改；保留修改后再核验')}
    const confirmed = await modelCreateReadback(host)
    if (confirmed) {modelCreateFinish(host); return {confirmed: true, modelId}}
    host.flow.status = 'different'
    return {confirmed: false, modelId}
  } catch (error) {
    if (host.flow.status !== 'different') host.flow.status = batch.resolution === 'confirmed' ? 'readback'
      : batch.targets.some(target => target.view.hasUnconfirmedSave) ? 'unknown' : 'readback'
    throw error
  }
}

export async function modelCreateAbandonNotApplied(host: ModelCreateHost): Promise<void> {
  const batch = host.flow.capture
  const signatures = host.flow.captureSignatures
  if (host.flow.status !== 'different' || batch?.resolution !== 'not-applied' || !signatures
    || signatures.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
    throw new Error('只有原模型新增批次确认未生效且原目标意图未变化时，才能放弃本次创建')
  }
  assertCaptureOwner(host, batch)
  if (batch.targets.some(target => target.view.hasUnconfirmedSave)) throw new Error('原模型新增批次仍有未决捕获；未放弃任何创建意图')
  await verifyAndDiscardDataSpaceDefinitionCapture(host.dataSet, batch, {discardLocalChanges: true, acceptCurrentOnInvalidReceipt: false})
  assertCaptureOwner(host, batch)
  for (const target of batch.targets) target.view.discardEditingRows([...target.ids])
  if (batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))) {
    throw new Error('放弃原模型新增意图后仍有目标修改；保留恢复状态')
  }
  modelCreateFinish(host)
}

export async function modelCreateDiscardLocalChanges(host: ModelCreateHost): Promise<string> {
  const batch = host.flow.capture
  const state = modelCreateGetState(host)
  const modelId = state.modelId ?? undefined
  if (!state.canDiscardLocalChanges || batch?.resolution !== 'confirmed' || !modelId) {
    throw new Error('只有数据库完整确认后原模型/字段目标存在后续本地修改时，才能明确放弃这些修改并继续核验')
  }
  // Preflight all captured views and identities before synchronously discarding any target.
  assertCaptureOwner(host, batch)
  if (batch.targets.some(target => target.view.hasUnconfirmedSave)) throw new Error('原模型新增批次仍有未决捕获；未放弃任何后续修改')
  for (const target of batch.targets) {
    for (const id of target.ids) {
      if (target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)) continue
      // A target may already have been refreshed after the confirmed write; it remains an exact identity.
      if (!target.view.rows.some(row => target.view.getPkKey(row) === id)) throw new Error('原模型新增目标身份已变化；未放弃任何后续修改')
    }
  }
  for (const target of batch.targets) target.view.discardPendingChanges([...target.ids])
  batch.discarded = true
  host.flow.readbackSignatures = null
  host.flow.status = 'readback'
  const result = await modelCreateVerify(host)
  if (!result.confirmed || result.modelId !== modelId) throw new Error('本地后续修改已明确放弃，但模型与字段正式回读仍未完整确认')
  return modelId
}

/** 提供预览、创建、复制和按原身份核验的会话入口。 */
export type ModelCreateHandle = {
  /** fork身份与字段对应可从getState读取；失败后沿同一verify恢复，不重复创建。 */
  fork(input:Readonly<{modelId:string;name:string;fields:DataView}>):Promise<string>
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof modelCreateGetState>
  /** 更新草稿中的名称并保留原身份。 */
  setName(name: string): void
  /** 准备本次来源或字段变更的预览。 */
  preview(source: Source): Promise<void>
  /** 放弃当前尚未提交的本地修改。 */
  discard(): void
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<string>
  /** 按当前声明建立数组字段编辑。 */
  createArray(input: ArrayDefinition): Promise<string>
  /** 核对原提交是否生效，避免重复写入。 */
  verify(): Promise<Readonly<{confirmed: boolean; modelId: string | null}>>
  /** 确认原写入未生效后结束该次尝试。 */
  abandonNotApplied(): Promise<void>
  /** 撤回本次未提交的本地修改。 */
  discardLocalChanges(): Promise<string>
}

export function createModelCreateHandle(host: ModelCreateHost): ModelCreateHandle {
  return {
    fork:input=>modelCreateFork(host,input),
    getState: () => modelCreateGetState(host),
    setName: name => modelCreateSetName(host, name),
    preview: source => modelCreatePreview(host, source),
    discard: () => modelCreateDiscard(host),
    save: () => modelCreateSave(host),
    createArray: input => modelCreateCreateArray(host, input),
    verify: () => modelCreateVerify(host),
    abandonNotApplied: () => modelCreateAbandonNotApplied(host),
    discardLocalChanges: () => modelCreateDiscardLocalChanges(host),
  }
}
