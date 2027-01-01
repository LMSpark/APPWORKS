/**
 * @module @spark-appworks/spark-page-delivery:page-tool-publication
 * 职责：在原浏览器跟踪工具文件、场景快照和发布指针的确认进度。
 * 边界：恢复记录含场景原文和摘要，不能替代正式文件回读、发布指针或本次数据授权。
 * AI用途：核对跨工作区重开时的原调用、场景修订、模型绑定证明与发布回执。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {parseRuntimeDataSetPlanFile as parseRuntimeDataSetPlan, type DataView} from '@spark-appworks/spark-data'
import {
  PAGE_TOOL_PUBLICATION_FILE_NAMES as fileNames,
  encodePageToolPublicationVersions,
  pageToolPublicationVersionKey,
  parsePageToolPublicationVersions,
  type PageToolPublicationFileName,
} from '@spark-appworks/spark-project-model'
import {isRecord, sha256} from '@spark-appworks/spark-utils'
import {formatFileSnapshotName} from '@spark-appworks/spark-files'

/** 一项发布步骤处于等待核验或已经确认的状态。 */
type Progress = 'pending' | 'confirmed'
/** 工具文件快照的原版本号、处理状态及可选内容摘要。 */
type Snapshot = Readonly<{
  /** 标识当前快照或声明的版本。 */
  version: number;
  /** 区分当前快照的写入与核验阶段。 */
  state: Progress;
  /** 用于核对原文件与发布快照的内容摘要。 */
  sha256?: string
}>
/** 按场景保留的原始文本、来源修订和内容摘要，用于恢复同一次发布。 */
type ScenarioSnapshot = Snapshot & Readonly<{
  /** 用于核对原文件与发布快照的内容摘要。 */
  sha256: string;
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string;
    /** 按目标文件读取或提交的正文。 */
    text: string
  }>
/** 恢复待确认快照时定位原调用、工具文件和场景视图并检查目标的输入。 */
type PublicationSnapshotRecovery = Readonly<{
  /** 绑定本次发布的页面与调用身份。 */
  call: string
  /** 仍待核对的发布草稿。 */
  draft?: Readonly<{digest: string; baseline: string}>
  /** 在原执行域解析工具文件视图。 */
  resolveFileView(fileName: PageToolPublicationFileName): DataView
  /** 按场景身份解析共享文件视图。 */
  resolveScenarioView(scenarioId: string): Promise<DataView>
  /** 继续处理前核对目标仍属于原调用。 */
  assertTarget(): void
}>
/** 一次发布的基线、内容摘要、场景和文件进度，以及待核验的指针回执。 */
export type PageToolPublicationIntent = {
  /** 绑定本次发布的页面与调用身份。 */
  call: string
  /** 用于匹配同一发布意图的内容摘要。 */
  digest: string
  /** 本次发布前需核对的原始版本。 */
  baseline: string
  /** 新发布写入调用证明。旧的在途快照继续使用原字节恢复。 */
  callProof?: true
  /** 新 Dataset 发布已实际核验的各场景模型来源与行键摘要。 */
  datasetModelBindings?: Readonly<Record<string, string>>
  /** 缺省表示既有绑定证明；版本 2 另外覆盖正式执行规则。 */
  datasetModelBindingVersion?: 2
  /** 首次写入前锁定 Dataset 原文发布格式，旧的在途快照沿用原格式。 */
  datasetPlanSnapshot?: true
  /** 页面三文件分别捕获的版本快照。 */
  snapshots: Partial<Record<PageToolPublicationFileName, Snapshot>>
  /** 按场景标识组织的独立发布快照。 */
  scenarioSnapshots: Record<string, ScenarioSnapshot>
  /** 原保存回执经过蓝图 owner 接纳后才登记来源；旧记录可能缺失此成员。 */
  pointer: {value: string; state: Progress; receiptSource?: 'original-save'} | null
}
/** 工具三文件中一项的文件名、正式版本和原始文本。 */
export type PageToolPublicationFileSource = Readonly<{
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: 'rule.json'|'script.js'|'style.css';
    /** 标识当前快照或声明的版本。 */
    version: number;
    /** 按目标文件读取或提交的正文。 */
    text: string
  }>
/** 发布时按场景取得的原文及其版本来源。 */
export type PageToolPublicationScenarioSource = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 标识当前快照或声明的版本。 */
  version: number
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
  /** 按目标文件读取或提交的正文。 */
  text: string
}>
/** 第一版发布清单保存的场景文件定位、摘要与原文。 */
export type PageToolPublicationPagedataSnapshot = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 标识当前快照或声明的版本。 */
  version: number
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: string
  /** 用于核对原文件与发布快照的内容摘要。 */
  sha256: string
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
  /** 按目标文件读取或提交的正文。 */
  text: string
}>
/** 核对数据集模型绑定的摘要与证明格式版本。 */
type DatasetModelBindingProof = Readonly<{
  /** 核验正式模型绑定内容的摘要。 */
  modelBindingSha256?: string
  /** 决定绑定证明覆盖范围的协议版本。 */
  modelBindingVersion?: 2
}>
/** 数据集计划的来源修订、内容摘要及模型绑定证明，第三版同时固化原文。 */
export type PageToolPublicationDatasetSnapshot = DatasetModelBindingProof & Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: string
  /** 用于核对原文件与发布快照的内容摘要。 */
  sha256: string
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
  /** 第三版清单固定发布时的 Plan 原文，第二版仅引用工作文件。 */
  text?: string
}>
/** 独立版本的调用证明。清单摘要同时绑定此证明及场景清单。 */
export type PageToolPublicationCall = Readonly<{
  /** 标识当前快照或声明的版本。 */
  version: 1
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string
  /** 允许本次页面调用采用短绑定的主场景。 */
  mainScenarioId: string | null
  /** 核对发布与原导航定义是否一致的摘要。 */
  navigationSha256: string
}>
/** 各清单版本共享的页面、场景、调用证明、来源修订和工具文件版本摘要。 */
type PageToolPublicationManifestCommon = Readonly<{
  /** 标识页面工具发布清单采用的格式。 */
  format: 'spark-page-tool-publication'
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 调用明确声明的场景集合。 */
  scenarioIds: readonly string[]
  /** 绑定本次发布的页面与调用身份。 */
  call?: PageToolPublicationCall
  /** 核对装载内容与来源记录是否处于同一修订。 */
  sourceRevision: string
  /** 规则、脚本与样式对应的版本信息。 */
  files: ReadonlyArray<Readonly<{fileName: PageToolPublicationFileSource['fileName']; version: number; sha256: string}>>
}>
/** 按格式版本区分早期场景文件与后续数据集计划的发布清单。 */
export type PageToolPublicationManifest = PageToolPublicationManifestCommon & Readonly<
  {
    /** 决定读取哪种场景快照的清单版本。 */
    schemaVersion: 1;
    /** 按场景登记的共享配置文件快照。 */
    pagedata: readonly PageToolPublicationPagedataSnapshot[];
    /** 按场景登记的数据集运行方案快照。 */
    dataset?: never
  }
  | {
    /** 决定读取哪种场景快照的清单版本。 */
    schemaVersion: 2 | 3;
    /** 按场景登记的数据集运行方案快照。 */
    dataset: readonly PageToolPublicationDatasetSnapshot[];
    /** 按场景登记的共享配置文件快照。 */
    pagedata?: never
  }
>
const active = new Set<string>()
const validState = (value: unknown): value is Progress => value === 'pending' || value === 'confirmed'
const MANIFEST_FILE = 'publication-manifest.json' as const
const TOOL_FILES = ['rule.json', 'script.js', 'style.css'] as const
const digestPattern = /^[a-f0-9]{64}$/
const isDigest = (value: unknown): value is string => typeof value === 'string' && digestPattern.test(value)
const identity = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value === value.trim()

function readDatasetModelBinding(hash: unknown, version: unknown): DatasetModelBindingProof {
  if (hash !== undefined && (typeof hash !== 'string' || !digestPattern.test(hash))) {
    throw Error('发布 manifest Dataset 模型绑定摘要无效')
  }
  if (version !== undefined && (version !== 2 || hash === undefined)) throw Error('发布 manifest Dataset 模型绑定证明版本无效')
  return {...(hash === undefined ? {} : {modelBindingSha256: hash}),
    ...(version === undefined ? {} : {modelBindingVersion: version})}
}

function validateDatasetModelBindings(dataset: readonly PageToolPublicationDatasetSnapshot[]): void {
  const covered = dataset.filter(item => item.modelBindingSha256 !== undefined).length
  if (covered !== 0 && covered !== dataset.length) throw Error('发布 manifest Dataset 模型绑定证明不完整')
  if (new Set(dataset.map(item => item.modelBindingVersion)).size > 1) throw Error('发布 manifest Dataset 模型绑定证明版本不一致')
}

function assertDatasetPlanSnapshot(dataset: readonly PageToolPublicationDatasetSnapshot[], call: PageToolPublicationCall | undefined): void {
  if (!call || !dataset.length || dataset.some(item => item.text === undefined || item.modelBindingVersion !== 2)) {
    throw Error('发布 manifest 缺少 Dataset 原文、正式执行证明或原蓝图调用证明')
  }
}

/** 活动文件 owner 若仍持有原尝试，以原编号和文件名核该次实际状态。 */
async function verifyLiveSnapshotAttempt(fileView: DataView, original: Readonly<{version: number; fileName: string}>,
  assertTarget: () => void): Promise<boolean> {
  const status = fileView.getSourceHistoryStatus()
  if (status.version !== original.version || status.fileName !== original.fileName) return false
  if (status.state === 'confirmed') return true
  if (status.state === 'unknown') {
    const verified = await fileView.verifySourceHistoryAttempt()
    assertTarget()
    if (verified.state === 'confirmed' && verified.version === original.version && verified.fileName === original.fileName) return true
  }
  throw new Error(`${original.fileName} 原文件回执仍待核验`)
}

function publicationCall(value: unknown, scenarioIds: readonly string[]): PageToolPublicationCall | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value) || value['version'] !== 1 || !identity(value['projectId']) || !identity(value['nodeId'])
    || (value['mainScenarioId'] !== null && (!identity(value['mainScenarioId']) || value['mainScenarioId'] !== scenarioIds[0]))
    || typeof value['navigationSha256'] !== 'string' || !digestPattern.test(value['navigationSha256'])) {
    throw Error('发布 manifest 原蓝图调用证明无效')
  }
  return Object.freeze({version: 1, projectId: value['projectId'], nodeId: value['nodeId'],
    mainScenarioId: value['mainScenarioId'], navigationSha256: value['navigationSha256']})
}

function stableManifestSource(input: Readonly<{
  pageId: string
  scenarioIds: readonly string[]
  call?: PageToolPublicationCall
  files: PageToolPublicationManifest['files']
  pagedata?: readonly PageToolPublicationPagedataSnapshot[]
  dataset?: readonly PageToolPublicationDatasetSnapshot[]
}>): string {
  return JSON.stringify({
    pageId: input.pageId,
    scenarioIds: [...input.scenarioIds],
    ...(input.call === undefined ? {} : {call: input.call}),
    files: input.files.map(file => ({fileName: file.fileName, version: file.version, sha256: file.sha256})),
    ...(input.pagedata === undefined ? {} : {pagedata: input.pagedata.map(item => ({
      scenarioId: item.scenarioId, version: item.version, fileName: item.fileName,
      sha256: item.sha256, sourceRevision: item.sourceRevision, text: item.text,
    }))}),
    ...(input.dataset === undefined ? {} : {dataset: input.dataset.map(item => ({
      scenarioId: item.scenarioId, fileName: item.fileName,
      sha256: item.sha256, sourceRevision: item.sourceRevision,
      ...(item.modelBindingSha256 === undefined ? {} : {modelBindingSha256: item.modelBindingSha256}),
      ...(item.modelBindingVersion === undefined ? {} : {modelBindingVersion: item.modelBindingVersion}),
      ...(item.text === undefined ? {} : {text: item.text}),
    }))}),
  })
}

/** 所有清单格式在首次异步摘要前取齐三文件，避免后续编辑混入原发布。 */
async function publicationFiles(sources: readonly PageToolPublicationFileSource[]): Promise<PageToolPublicationManifest['files']> {
  const files = sources.map(file => ({...file}))
  const names = new Set<string>()
  for (const file of files) {
    if (!TOOL_FILES.some(name => name === file.fileName) || names.has(file.fileName)
      || !Number.isSafeInteger(file.version) || file.version < 1 || typeof file.text !== 'string') {
      throw Error('发布 manifest 工具快照无效')
    }
    names.add(file.fileName)
  }
  if (files.length !== TOOL_FILES.length) throw Error('发布 manifest 工具快照不完整')
  files.sort((left, right) => TOOL_FILES.indexOf(left.fileName) - TOOL_FILES.indexOf(right.fileName))
  return Promise.all(files.map(async file => ({
    fileName: file.fileName, version: file.version, sha256: await sha256(file.text),
  })))
}

/** 发布端与重开端都只交接已核对的只读快照，所有条目仅含标量。 */
function freezeManifest(manifest: PageToolPublicationManifest): PageToolPublicationManifest {
  Object.freeze(manifest.scenarioIds)
  const scenes = manifest.pagedata ?? manifest.dataset
  for (const file of manifest.files) Object.freeze(file)
  for (const scene of scenes) Object.freeze(scene)
  Object.freeze(manifest.files)
  Object.freeze(scenes)
  return Object.freeze(manifest)
}

/** 摘要只证明字节一致。第一版共享场景在归档、清单生成和重开时均须与原调用一致。 */
function assertPagedataDefinition(scenarioId: string, text: string): void {
  let definition: unknown
  try { definition = parseJsonValue(text) }
  catch (cause) { throw Error(`发布 manifest pagedata 场景定义无效：${scenarioId}`, {cause}) }
  if (!isRecord(definition) || definition['scenarioId'] !== scenarioId || !isRecord(definition['tables'])) {
    throw Error(`发布 manifest pagedata 场景定义无效：${scenarioId}`)
  }
}

/** Builds the immutable fourth-file payload from owner-confirmed file and scenario snapshots. */
export async function createPageToolPublicationManifest(input: Readonly<{
  pageId: string
  files: readonly PageToolPublicationFileSource[]
  pagedata: readonly PageToolPublicationScenarioSource[]
  call?: PageToolPublicationCall
}>): Promise<PageToolPublicationManifest> {
  const {pageId, call: originalCall} = input
  if (!identity(pageId)) throw Error('发布 manifest 缺少有效 pageId')
  const sources = input.pagedata.map(source => ({...source}))
  const call = publicationCall(originalCall, sources.map(source => source.scenarioId))
  const files = await publicationFiles(input.files)
  const scenarioIds: string[] = [], scenarios = new Set<string>()
  const pagedata: PageToolPublicationPagedataSnapshot[] = []
  for (const source of sources) {
    if (typeof source.text !== 'string' || !identity(source.scenarioId) || scenarios.has(source.scenarioId)
      || !Number.isSafeInteger(source.version) || source.version < 0 || !identity(source.sourceRevision)) {
      throw Error('发布 manifest 场景快照无效')
    }
    assertPagedataDefinition(source.scenarioId, source.text)
    scenarios.add(source.scenarioId)
    scenarioIds.push(source.scenarioId)
    pagedata.push(Object.freeze({
      scenarioId: source.scenarioId, version: source.version, fileName: formatFileSnapshotName(source.version, 'pagedata.json'),
      sourceRevision: source.sourceRevision, sha256: await sha256(source.text), text: source.text,
    }))
  }
  const stable = [...pagedata].sort((left, right) => left.scenarioId.localeCompare(right.scenarioId))
  const manifest = {
    pageId, scenarioIds, ...(call === undefined ? {} : {call}),
    files, pagedata: stable,
  }
  const sourceRevision = await sha256(stableManifestSource(manifest))
  return freezeManifest({...manifest, format: 'spark-page-tool-publication' as const, schemaVersion: 1 as const, sourceRevision})
}

/** 从后端确认的独立 Plan 生成发布证明。新发布保留原文，恢复原提交时采用当时的格式。 */
export async function createPageToolDatasetPublicationManifest(input: Readonly<{
  pageId: string
  files: readonly PageToolPublicationFileSource[]
  dataset: ReadonlyArray<DatasetModelBindingProof & Readonly<{scenarioId: string; sourceRevision: string; text: string}>>
  call?: PageToolPublicationCall
  snapshotPlan?: true
}>): Promise<PageToolPublicationManifest> {
  const {pageId, call: originalCall, snapshotPlan} = input
  if (!identity(pageId)) throw Error('发布 manifest 缺少有效 pageId')
  const sources = input.dataset.map(source => ({...source}))
  const call = publicationCall(originalCall, sources.map(source => source.scenarioId))
  const files = await publicationFiles(input.files)
  const scenarioIds: string[] = [], dataset: PageToolPublicationDatasetSnapshot[] = [], seen = new Set<string>()
  for (const source of sources) {
    if (typeof source.text !== 'string' || !identity(source.scenarioId) || !identity(source.sourceRevision) || seen.has(source.scenarioId)) {
      throw Error('发布 manifest Dataset proof 身份无效')
    }
    const plan = parseRuntimeDataSetPlan(source.text, source.scenarioId)
    if (snapshotPlan && plan.contentHash !== source.sourceRevision) throw Error('发布 manifest Dataset contentHash 不一致')
    seen.add(source.scenarioId)
    scenarioIds.push(source.scenarioId)
    dataset.push(Object.freeze({scenarioId: source.scenarioId, fileName: `${source.scenarioId}.dataset.json`,
      sha256: await sha256(source.text), sourceRevision: source.sourceRevision,
      ...readDatasetModelBinding(source.modelBindingSha256, source.modelBindingVersion),
      ...(snapshotPlan ? {text: source.text} : {})}))
  }
  validateDatasetModelBindings(dataset)
  const stable = [...dataset].sort((left, right) => left.scenarioId.localeCompare(right.scenarioId))
  if (snapshotPlan) assertDatasetPlanSnapshot(dataset, call)
  const manifest = {pageId, scenarioIds, ...(call === undefined ? {} : {call}), files, dataset: stable}
  const sourceRevision = await sha256(stableManifestSource(manifest))
  return freezeManifest({...manifest, format: 'spark-page-tool-publication', schemaVersion: snapshotPlan ? 3 : 2, sourceRevision})
}

/** Parses and verifies the complete manifest contract without accepting additional ambiguity. */
export async function parsePageToolPublicationManifest(text: string): Promise<PageToolPublicationManifest> {
  const value: unknown = parseJsonValue(text)
  if (!isRecord(value) || value['format'] !== 'spark-page-tool-publication'
    || (value['schemaVersion'] !== 1 && value['schemaVersion'] !== 2 && value['schemaVersion'] !== 3)
    || !identity(value['pageId']) || !isDigest(value['sourceRevision'])
    || !Array.isArray(value['scenarioIds']) || !Array.isArray(value['files'])) {
    throw Error('发布 manifest 格式无效')
  }
  const scenarioIds = value['scenarioIds']
  if (scenarioIds.some(id => !identity(id)) || new Set(scenarioIds).size !== scenarioIds.length) {
    throw Error('发布 manifest 场景集合无效')
  }
  const call = publicationCall(value['call'], scenarioIds)
  const scope = call === undefined ? {} : {call}
  const rawFiles = value['files']
  const files: Array<PageToolPublicationManifest['files'][number]> = []
  for (const item of rawFiles) {
    const fileName = isRecord(item) ? TOOL_FILES.find(name => name === item['fileName']) : undefined
    if (fileName === undefined || !isRecord(item)
      || typeof item['version'] !== 'number' || !Number.isSafeInteger(item['version']) || item['version'] < 1
      || !isDigest(item['sha256']) || files.some(file => file.fileName === item['fileName'])) {
      throw Error('发布 manifest 工具快照无效')
    }
    files.push({fileName,
      version: item['version'], sha256: item['sha256']})
  }
  if (files.length !== TOOL_FILES.length) throw Error('发布 manifest 工具快照不完整')
  if (value['schemaVersion'] === 1) {
    if (!Array.isArray(value['pagedata']) || value['dataset'] !== undefined) throw Error('发布 manifest pagedata 快照无效')
    const pagedata: PageToolPublicationPagedataSnapshot[] = []
    for (const item of value['pagedata']) {
      if (!isRecord(item) || !identity(item['scenarioId']) || typeof item['version'] !== 'number'
        || !Number.isSafeInteger(item['version']) || item['version'] < 0
        || item['fileName'] !== formatFileSnapshotName(item['version'], 'pagedata.json')
        || !isDigest(item['sha256']) || !identity(item['sourceRevision']) || typeof item['text'] !== 'string'
        || pagedata.some(snapshot => snapshot.scenarioId === item['scenarioId']) || !scenarioIds.includes(item['scenarioId'])) {
        throw Error('发布 manifest pagedata 快照无效')
      }
      if (await sha256(item['text']) !== item['sha256']) throw Error('发布 manifest pagedata sha256 不一致')
      assertPagedataDefinition(item['scenarioId'], item['text'])
      pagedata.push({
        scenarioId: item['scenarioId'], version: item['version'], fileName: String(item['fileName']),
        sha256: item['sha256'], sourceRevision: item['sourceRevision'], text: item['text'],
      })
    }
    if (pagedata.length !== scenarioIds.length) throw Error('发布 manifest pagedata 快照不完整')
    const parsed: PageToolPublicationManifest = {
      format: 'spark-page-tool-publication', schemaVersion: 1, pageId: value['pageId'], scenarioIds, ...scope,
      sourceRevision: value['sourceRevision'], files, pagedata,
    }
    if (await sha256(stableManifestSource(parsed)) !== parsed.sourceRevision) throw Error('发布 manifest sourceRevision 不一致')
    return freezeManifest(parsed)
  }
  if (!Array.isArray(value['dataset']) || value['pagedata'] !== undefined) throw Error('发布 manifest Dataset proof 无效')
  const dataset: PageToolPublicationDatasetSnapshot[] = []
  for (const item of value['dataset']) {
    if (!isRecord(item) || !identity(item['scenarioId']) || item['fileName'] !== `${item['scenarioId']}.dataset.json`
      || !isDigest(item['sha256']) || !identity(item['sourceRevision'])
      || dataset.some(snapshot => snapshot.scenarioId === item['scenarioId']) || !scenarioIds.includes(item['scenarioId'])) {
      throw Error('发布 manifest Dataset proof 无效')
    }
    const planText = item['text']
    if (value['schemaVersion'] === 3) {
      if (typeof planText !== 'string' || await sha256(planText) !== item['sha256']) {
        throw Error('发布 manifest Dataset 原文 sha256 不一致')
      }
      if (parseRuntimeDataSetPlan(planText, item['scenarioId']).contentHash !== item['sourceRevision']) {
        throw Error('发布 manifest Dataset contentHash 不一致')
      }
    } else if (planText !== undefined) throw Error('发布 manifest 第二版 Dataset proof 不含原文')
    dataset.push(Object.freeze({scenarioId: item['scenarioId'], fileName: String(item['fileName']),
      sha256: item['sha256'], sourceRevision: item['sourceRevision'],
      ...readDatasetModelBinding(item['modelBindingSha256'], item['modelBindingVersion']),
      ...(planText === undefined ? {} : {text: planText})}))
  }
  if (dataset.length !== scenarioIds.length) throw Error('发布 manifest Dataset proof 不完整')
  validateDatasetModelBindings(dataset)
  if (value['schemaVersion'] === 3) assertDatasetPlanSnapshot(dataset, call)
  const parsed: PageToolPublicationManifest = {
    format: 'spark-page-tool-publication', schemaVersion: value['schemaVersion'], pageId: value['pageId'], scenarioIds, ...scope,
    sourceRevision: value['sourceRevision'], files, dataset,
  }
  if (await sha256(stableManifestSource(parsed)) !== parsed.sourceRevision) throw Error('发布 manifest sourceRevision 不一致')
  return freezeManifest(parsed)
}

function decode(raw: string): PageToolPublicationIntent {
  const value: unknown = parseJsonValue(raw)
  if (!isRecord(value) || typeof value['call'] !== 'string' || !/^[a-f0-9]{64}$/.test(value['call'])
    || typeof value['digest'] !== 'string' || !/^[a-f0-9]{64}$/.test(value['digest'])
    || typeof value['baseline'] !== 'string' || !isRecord(value['snapshots'])) throw Error('发布恢复记录不可读')
  const snapshots: PageToolPublicationIntent['snapshots'] = {}
  for (const [name, item] of Object.entries(value['snapshots'])) {
    const file = fileNames.find(candidate => name === candidate)
    if (!file || !isRecord(item) || typeof item['version'] !== 'number' || !Number.isSafeInteger(item['version'])
      || item['version'] <= 0 || !validState(item['state'])) throw Error('发布快照恢复定位无效')
    const hash = item['sha256']
    if (hash !== undefined && (typeof hash !== 'string' || !digestPattern.test(hash))) throw Error('原工具快照摘要无效')
    snapshots[file] = {version: item['version'], state: item['state'], ...(hash === undefined ? {} : {sha256: hash})}
  }
  const scenarioSnapshots: PageToolPublicationIntent['scenarioSnapshots'] = {}
  const rawScenarios = value['scenarioSnapshots']
  if (rawScenarios !== undefined) {
    if (!isRecord(rawScenarios)) throw Error('发布场景快照恢复定位无效')
    for (const [scenarioId, item] of Object.entries(rawScenarios)) {
      if (!identity(scenarioId) || !isRecord(item) || typeof item['version'] !== 'number' || !Number.isSafeInteger(item['version'])
        || item['version'] < 0 || !validState(item['state']) || !isDigest(item['sha256'])
        || !identity(item['sourceRevision']) || typeof item['text'] !== 'string') throw Error('发布场景快照恢复定位无效')
      scenarioSnapshots[scenarioId] = {
        version: item['version'], state: item['state'], sha256: item['sha256'],
        sourceRevision: item['sourceRevision'], text: item['text'],
      }
    }
  }
  const bindings = value['datasetModelBindings']
  const scenes = Object.values(scenarioSnapshots)
  if (bindings !== undefined && scenes.length) throw Error('发布恢复记录混用了 Dataset 和场景文件来源')
  if (value['callProof'] !== undefined && value['callProof'] !== true) throw Error('发布调用证明恢复标记无效')
  let pointer: PageToolPublicationIntent['pointer'] = null
  const saved = value['pointer']
  if (saved !== null) {
    if (!isRecord(saved)) throw Error('发布指针恢复定位无效')
    const {value: pointerValue, state, receiptSource} = saved
    if (typeof pointerValue !== 'string' || !validState(state)) {
      throw Error('发布指针恢复定位无效')
    }
    if (receiptSource !== undefined && (receiptSource !== 'original-save' || state !== 'confirmed')) {
      throw Error('发布指针恢复记录的回执来源无效')
    }
    const parsed = parsePageToolPublicationVersions(pointerValue)
    // 旧三文件指针不携带清单或场景证明。有场景的发布须先确认整组快照。
    if (scenes.some(scene => scene.state !== 'confirmed')
      || (parsed.manifest === null && (snapshots[MANIFEST_FILE] || scenes.length || bindings !== undefined))) {
      throw Error('发布指针恢复记录与快照组不一致')
    }
    const required = parsed.manifest === null
      ? fileNames.filter(file => file !== MANIFEST_FILE)
      : fileNames
    if (!required.every(file => snapshots[file]?.state === 'confirmed')
      || encodePageToolPublicationVersions(parsed) !== pointerValue) throw Error('发布指针恢复定位无效')
    for (const file of required) {
      if (snapshots[file]?.version !== parsed[pageToolPublicationVersionKey(file)]) throw Error('发布指针恢复定位无效')
    }
    pointer = {value: pointerValue, state, ...(receiptSource === undefined ? {} : {receiptSource})}
  }
  if (bindings !== undefined && (!isRecord(bindings) || Object.keys(bindings).length === 0
    || Object.entries(bindings).some(([key, hash]) => !identity(key) || typeof hash !== 'string' || !digestPattern.test(hash)))) {
    throw Error('发布 Dataset 模型绑定恢复定位无效')
  }
  const datasetModelBindings = bindings === undefined ? undefined
    : Object.fromEntries(Object.entries(bindings).map(([key, hash]) => [key, String(hash)]))
  const datasetModelBindingVersion = value['datasetModelBindingVersion']
  if (datasetModelBindingVersion !== undefined && (datasetModelBindingVersion !== 2 || datasetModelBindings === undefined)) {
    throw Error('发布 Dataset 模型绑定恢复版本无效')
  }
  const datasetPlanSnapshot = value['datasetPlanSnapshot']
  if (datasetPlanSnapshot !== undefined && (datasetPlanSnapshot !== true || datasetModelBindingVersion !== 2 || value['callProof'] !== true)) {
    throw Error('发布 Dataset 原文恢复定位无效')
  }
  return {call: value['call'], digest: value['digest'], baseline: value['baseline'], snapshots, scenarioSnapshots, pointer,
    ...(value['callProof'] === true ? {callProof: true} : {}),
    ...(datasetModelBindings === undefined ? {} : {datasetModelBindings}),
    ...(datasetModelBindingVersion === undefined ? {} : {datasetModelBindingVersion}),
    ...(datasetPlanSnapshot === undefined ? {} : {datasetPlanSnapshot})}
}

/** 按原浏览器存储键跟踪发布步骤，重开后对照原调用和正式回读恢复。 */
export class PageToolPublication {
  private raw: string | null

  /** 读取此存储键对应的原始发布记录，供后续并发变化检查。 */
  constructor(private readonly storage: Storage, private readonly key: string) {
    this.raw = storage.getItem(key)
  }

  /** 指针有正式回执后只需原调用与蓝图行，工作文件可已进入下一次编辑。 */
  confirmedPointer(call: string): string | undefined {
    const previous = this.raw === null ? null : decode(this.raw)
    if (!previous?.pointer) return undefined
    if (previous.pointer.state === 'pending') throw Error('原发布指针已尝试提交，尚无权威回执，请在原工作区核验')
    if (previous.call !== call) throw Error('原发布指针所属调用已变化')
    if (previous.pointer.receiptSource !== 'original-save') throw Error('旧发布恢复记录缺少原保存回执来源，请按原请求核验')
    return previous.pointer.value
  }

  /** 按页面与场景范围打开发布上下文。 */
  open(call: string, digest: string, baseline: string): PageToolPublicationIntent {
    const previous = this.raw === null ? null : decode(this.raw)
    if (previous?.pointer) throw Error('请先核验原发布指针')
    if (previous?.call === call && previous.digest === digest && previous.baseline === baseline) return previous
    if (previous && [...Object.values(previous.snapshots), ...Object.values(previous.scenarioSnapshots)].some(snapshot => snapshot.state === 'pending')) {
      throw Error('原发布仍待核验，调用、内容或发布基线已经变化')
    }
    return {call, digest, baseline, callProof: true, snapshots: {}, scenarioSnapshots: {}, pointer: null}
  }

  /** 只核验原编号的快照。普通发布在原草稿匹配时仍沿原意图续办。 */
  async verifyPendingSnapshots(recovery: PublicationSnapshotRecovery): Promise<Readonly<{files: number; scenarios: number}>> {
    const {call, draft, resolveFileView, resolveScenarioView, assertTarget} = recovery
    const previous = this.raw === null ? null : decode(this.raw)
    if (!previous || previous.pointer || (draft && previous.call === call && previous.digest === draft.digest && previous.baseline === draft.baseline)) {
      return {files: 0, scenarios: 0}
    }
    const pendingFiles = fileNames.flatMap(fileName => {
      const snapshot = previous.snapshots[fileName]
      return snapshot?.state === 'pending' ? [{fileName, snapshot}] : []
    })
    const pendingScenarios = Object.entries(previous.scenarioSnapshots).filter(([, snapshot]) => snapshot.state === 'pending')
    if ((pendingFiles.length || pendingScenarios.length) && previous.call !== call) throw Error('原发布快照待核验，页面工具调用已经变化')
    for (const {fileName, snapshot} of pendingFiles) {
      assertTarget()
      if (snapshot.sha256 === undefined) throw Error(`${fileName} 原发布仍待核验，旧记录需要原工作稿`)
      await this.confirmToolSnapshot({intent: previous, fileView: resolveFileView(fileName), fileName,
        snapshot, expectedHash: snapshot.sha256, assertTarget})
    }
    for (const [scenarioId, snapshot] of pendingScenarios) {
      assertTarget()
      const fileView = await resolveScenarioView(scenarioId)
      assertTarget()
      await this.scenarioSnapshot({
        intent: previous, scenarioId, fileView, text: snapshot.text, sourceRevision: snapshot.sourceRevision,
        assertTarget,
        onAttempt: () => { throw Error('原场景快照核验禁止创建新版本') },
      })
    }
    return {files: pendingFiles.length, scenarios: pendingScenarios.length}
  }

  /** 按已捕获的发布意图写入目标内容。 */
  write(intent: PageToolPublicationIntent): void {
    if (this.storage.getItem(this.key) !== this.raw) throw Error('发布恢复记录已变化')
    const next = JSON.stringify(intent)
    this.storage.setItem(this.key, next)
    if (this.storage.getItem(this.key) !== next) throw Error('发布恢复定位未保存')
    this.raw = next
  }

  private async confirmToolSnapshot(input: Readonly<{intent: PageToolPublicationIntent; fileView: DataView; fileName: PageToolPublicationFileName;
    snapshot: Snapshot; expectedHash: string; assertTarget(): void}>): Promise<void> {
    const {intent, fileView, fileName, snapshot, expectedHash, assertTarget} = input
    const versionName = formatFileSnapshotName(snapshot.version, fileName)
    if (snapshot.state === 'pending') {
      const versions = await fileView.listSourceVersions()
      assertTarget()
      if (!versions.some(item => item.version === snapshot.version && item.label === versionName)) {
        throw new Error(`${versionName} 原快照仍待核验`)
      }
    }
    if (await sha256(await fileView.previewSourceVersion(snapshot.version)) !== expectedHash) {
      throw new Error(`${fileName} 原快照与本次发布内容不符`)
    }
    assertTarget()
    const acknowledge = await verifyLiveSnapshotAttempt(fileView, {version: snapshot.version, fileName: versionName}, assertTarget)
    assertTarget()
    if (snapshot.state === 'pending') {
      intent.snapshots[fileName] = {...snapshot, state: 'confirmed', sha256: expectedHash}
      this.write(intent)
    }
    if (acknowledge) fileView.acknowledgeSourceHistoryAttempt()
  }

  /** 核对原版本或追加并记录新版本；后续工作区只沿原文件 DataView 读取。 */
  async snapshot(input: Readonly<{intent: PageToolPublicationIntent; fileView: DataView; fileName: PageToolPublicationFileName; text: string;
    assertTarget(): void; onAttempt(name: string): void}>): Promise<number> {
    const {intent, fileView, fileName, text, assertTarget} = input
    const hash = await sha256(text)
    assertTarget()
    const snapshot = intent.snapshots[fileName]
    if (snapshot) {
      if (snapshot.sha256 !== undefined && snapshot.sha256 !== hash) throw new Error(`${fileName} 原快照与本次发布内容不符`)
      await this.confirmToolSnapshot({...input, snapshot, expectedHash: hash})
      return snapshot.version
    }
    let capturedVersion: number | undefined
    const history = await fileView.createSourceVersion(attempt => {
      assertTarget()
      if (typeof attempt.version !== 'number' || !Number.isSafeInteger(attempt.version) || attempt.version < 1
        || attempt.fileName !== formatFileSnapshotName(attempt.version, fileName)) throw new Error('原快照版本身份无效')
      capturedVersion = attempt.version
      intent.snapshots[fileName] = {version: attempt.version, state: 'pending', sha256: hash}
      this.write(intent)
      input.onAttempt(attempt.fileName)
    }, assertTarget).catch(error => {
      if (capturedVersion !== undefined) {
        const status = fileView.getSourceHistoryStatus()
        if (status.state === 'not-applied' && status.version === capturedVersion
          && status.fileName === formatFileSnapshotName(capturedVersion, fileName)) {
          Reflect.deleteProperty(intent.snapshots, fileName)
          this.write(intent)
        }
      }
      throw error
    })
    if (history.state !== 'confirmed' || typeof history.version !== 'number' || !Number.isSafeInteger(history.version) || history.version < 1
      || history.fileName !== formatFileSnapshotName(history.version, fileName)
      || (capturedVersion !== undefined && capturedVersion !== history.version)) {
      throw new Error(`${fileName} 文件 DataView 未确认快照回执`)
    }
    // 恢复已有版本时不会触发新建回调，补读文件前仍须核对原发布目标。
    assertTarget()
    if (capturedVersion === undefined && await fileView.previewSourceVersion(history.version) !== text) {
      throw new Error(`${fileName} 待读取的原快照不属于本次内容`)
    }
    assertTarget()
    intent.snapshots[fileName] = {version: history.version, state: 'confirmed', sha256: hash}
    this.write(intent)
    fileView.acknowledgeSourceHistoryAttempt()
    return history.version
  }

  /** Creates or verifies the existing ScenarioViewFile/DataView owner's immutable pagedata snapshot. */
  async scenarioSnapshot(input: Readonly<{
    intent: PageToolPublicationIntent
    scenarioId: string
    fileView: DataView
    text: string
    sourceRevision: string
    assertTarget(): void
    onAttempt(name: string): void
  }>): Promise<PageToolPublicationScenarioSource> {
    const {intent, scenarioId, fileView, text, sourceRevision, assertTarget} = input
    if (!identity(scenarioId) || !identity(sourceRevision)) throw Error('场景发布快照身份无效')
    let snapshot = intent.scenarioSnapshots[scenarioId]
    if (snapshot) {
      if (snapshot.text !== text || snapshot.sourceRevision !== sourceRevision || snapshot.sha256 !== await sha256(text)) {
        throw Error(`${scenarioId} 原场景快照与本次发布内容不符`)
      }
      assertTarget()
      const versionName = formatFileSnapshotName(snapshot.version, 'pagedata.json')
      if (snapshot.state === 'pending') {
        const versions = await fileView.listSourceVersions()
        assertTarget()
        if (!versions.some(item => item.version === snapshot?.version && item.label === versionName)) {
          throw new Error(`${scenarioId}/${versionName} 原快照仍待核验`)
        }
      }
      if (await fileView.previewSourceVersion(snapshot.version) !== text) throw new Error(`${scenarioId} 原快照与本次发布内容不符`)
      assertTarget()
      const acknowledge = await verifyLiveSnapshotAttempt(fileView, {version: snapshot.version, fileName: versionName}, assertTarget)
      assertTarget()
      if (snapshot.state === 'pending') {
        snapshot = {...snapshot, state: 'confirmed'}
        intent.scenarioSnapshots[scenarioId] = snapshot
        this.write(intent)
      }
      if (acknowledge) fileView.acknowledgeSourceHistoryAttempt()
    } else {
      assertPagedataDefinition(scenarioId, text)
      const shaValue = await sha256(text)
      assertTarget()
      let capturedVersion: number | undefined
      const history = await fileView.createSourceVersion(attempt => {
        assertTarget()
        if (typeof attempt.version !== 'number' || !Number.isSafeInteger(attempt.version) || attempt.version < 0
          || attempt.fileName !== formatFileSnapshotName(attempt.version, 'pagedata.json')) throw new Error('场景原快照版本身份无效')
        capturedVersion = attempt.version
        intent.scenarioSnapshots[scenarioId] = {version: attempt.version, state: 'pending',
          sha256: shaValue, sourceRevision, text}
        this.write(intent)
        input.onAttempt(attempt.fileName)
      }, assertTarget).catch(error => {
        if (capturedVersion !== undefined) {
          const status = fileView.getSourceHistoryStatus()
          if (status.state === 'not-applied' && status.version === capturedVersion
            && status.fileName === formatFileSnapshotName(capturedVersion, 'pagedata.json')) {
            Reflect.deleteProperty(intent.scenarioSnapshots, scenarioId)
            this.write(intent)
          }
        }
        throw error
      })
      if (history.state !== 'confirmed' || typeof history.version !== 'number' || !Number.isSafeInteger(history.version)
        || history.version < 0 || history.fileName !== formatFileSnapshotName(history.version, 'pagedata.json')
        || (capturedVersion !== undefined && capturedVersion !== history.version)) {
        throw new Error(`${scenarioId} 场景 DataView 未确认快照回执`)
      }
      assertTarget()
      if (capturedVersion === undefined && await fileView.previewSourceVersion(history.version) !== text) {
        throw new Error(`${scenarioId} 待读取的原场景快照不属于本次内容`)
      }
      assertTarget()
      snapshot = {version: history.version, state: 'confirmed', sha256: shaValue, sourceRevision, text}
      intent.scenarioSnapshots[scenarioId] = snapshot
      this.write(intent)
      fileView.acknowledgeSourceHistoryAttempt()
    }
    return {scenarioId, version: snapshot.version, sourceRevision, text}
  }

  /** 核对整组发布结果并结束本次尝试。 */
  finish(): void {
    if (this.storage.getItem(this.key) !== this.raw) throw Error('发布恢复记录已变化')
    this.storage.removeItem(this.key)
  }

  /** 原工作区的回读重试也取得同一节点的发布锁，核对期间不能接管新意图。 */
  async resume(run: () => Promise<void>): Promise<void> {
    await withPublicationLock(this.key, async storage => {
      if (storage !== this.storage || storage.getItem(this.key) !== this.raw) throw Error('原发布恢复定位已变化')
      await run()
    })
  }
}

/** 支持 Web Locks 的浏览器跨标签页互斥；其他宿主只在当前标签页保存续办定位。 */
export async function withPageToolPublication(owner: readonly string[], run: (journal: PageToolPublication) => Promise<void>): Promise<void> {
  const key = publicationKey(owner)
  await withPublicationLock(key, storage => run(new PageToolPublication(storage, key)))
}

function publicationKey(owner: readonly string[]): string {
  if (owner.length !== 5 || Array.from(owner).some(part => typeof part !== 'string' || !part.trim())) throw Error('发布恢复定位缺少租户、用户、应用或节点身份')
  return JSON.stringify(['spark:page-tool-publication:v1', ...owner])
}

function publicationLocks(): LockManager | undefined {
  return 'locks' in navigator && typeof navigator.locks.request === 'function' ? navigator.locks : undefined
}

/** 仅用于显示核验入口。读取或结算原尝试须重新取得同一发布锁。 */
export function pendingPageToolPublication(owner: readonly string[]): 'pointer' | 'snapshots' | 'invalid' | undefined {
  const raw = (publicationLocks() ? window.localStorage : window.sessionStorage).getItem(publicationKey(owner))
  if (raw === null) return undefined
  let previous: PageToolPublicationIntent
  // 展示核验入口，具体失败原因由持锁的原记录读取返回。
  try { previous = decode(raw) } catch { return 'invalid' }
  if (previous.pointer) return 'pointer'
  return [...Object.values(previous.snapshots), ...Object.values(previous.scenarioSnapshots)]
    .some(snapshot => snapshot.state === 'pending') ? 'snapshots' : undefined
}

async function withPublicationLock(key: string, run: (storage: Storage) => Promise<void>): Promise<void> {
  if (active.has(key)) throw Error('同一节点正在发布')
  active.add(key)
  try {
    const locks = publicationLocks()
    if (locks) {
      await locks.request(key, {ifAvailable: true}, async lock => {
        if (!lock) throw Error('另一标签页正在发布此节点')
        await run(window.localStorage)
      })
    } else {
      await run(window.sessionStorage)
    }
  } finally { active.delete(key) }
}
