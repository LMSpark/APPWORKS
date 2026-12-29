/**
 * @module app:lowcode/application-access/lowcode-navigation
 * 职责：把正式蓝图记录与授权菜单装配为运行导航，并核对发布 proof。
 * 边界：授权结果只经 DataView；导航不直接读取 wire。
 * AI用途：核对授权节点、页面文件发布证明和首页候选各自的来源与有效期。
 */
import type * as LowcodePlatform from '@/platform-adapters/api'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimeNavigation, RuntimeNavigationItem, RuntimePageNavigationReceipt } from '@spark-appworks/spark-app'
import { NativePageRuntimeSession, SYSTEM_PAGE_NAVIGATION_ID_QUERY } from '@spark-appworks/spark-app'
import { parseDataViewKey } from '@spark-appworks/spark-data'
import * as ProjectModel from '@spark-appworks/spark-project-model'

import { buildConfigPageNavigationPath, parseConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { parsePageToolPublicationManifest } from '@spark-appworks/spark-page-delivery'
import { hasVueNavigationIdentity, isBlueprintVueResource, matchesLegacyVueTarget, readVuePageTargetScope } from '@/registries/vue-page-registry'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject, readLowcodeSavedBlueprintNode } from '../data-space/runtime'
import { readLowcodeApplicationById, readLowcodeNavigationRootId } from './lowcode-application-catalog'
import { lowcodeApi } from '../lowcode-http'
import { sha256 } from '@spark-appworks/spark-utils'
import { createPageToolFilesIo, toolFilePath } from '../page-delivery/file-transport'
import { BLUEPRINT_NODE_FIELDS, projectBlueprintNodeRows, readSavedBlueprintNodeView } from '../project/blueprint-node-read'
import { sortBlueprintRecords } from '../project/blueprint-record-tree'
import { capturePublicationManifestFile, readLowcodePageFiles } from '../page-delivery/runtime-read'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'
import type { LowcodeNavigationAuthorizationEvidence, LowcodeNavigationAuthorizationItem, LowcodeNavigationTargetKind } from '../resources/shared/navigation-authorization-wire'
import { applicationDesignItems, lowcodeEnterpriseNavigation, withApplicationDesign } from './system-navigation'
import { findAvailableBlueprintEntryGrant, indexBlueprintNavigationGrants, isBlueprintNodeInMaintenance, isVuePageNode, matchesConfigPageGrant, matchesDirectPageMode, matchesVuePageGrant } from './blueprint-navigation-authorization'

/** 核验指定应用、节点、页面和场景输入所需的导航回执参数。 */
type LowcodePageNavigationReceiptCommand = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string
  /** 允许本次页面调用采用短绑定的主场景。 */
  mainScenarioId?: string
  /** 调用明确声明的场景集合。 */
  scenarioIds: readonly string[]
  /** 随本次入口传入的场景参数原文。 */
  scenarioInputText?: string
}>

/** 按页面文件读取命令顺序返回正文的函数。 */
type LowcodeReceiptFileReader = (
  commands: readonly ProjectModel.PageFileReadCommand[],
) => Promise<string[]>

type LowcodePageNavigationReceiptDetails = Readonly<{
  assertCurrent: () => void
  reason: string
  cause?: unknown
  unavailableForLanding?: true
  proof?: Pick<RuntimePageNavigationReceipt, 'publication' | 'files' | 'recheck'>
}>

function receipt(state: RuntimePageNavigationReceipt['state'], details: LowcodePageNavigationReceiptDetails): RuntimePageNavigationReceipt {
  const {proof, ...result} = details
  return Object.freeze({state, ...result, ...proof})
}

const conflictingPointer = Symbol('conflicting publication pointers')

function rawPublicationPointer(record: ProjectModel.ProjectBlueprintRecord): unknown {
  const {source} = record
  if ('VersionId' in source && 'versionId' in source && source['VersionId'] !== source['versionId']) {
    return conflictingPointer
  }
  return source['VersionId'] ?? source['versionId']
}

/** 旧多场景发布只有规则已验证局部绑定时，现有写入链才能证明首项原来是主场景。 */
function legacyRuleRequiresMainScenario(pageId: string, rule: string): boolean {
  const tool = new ProjectModel.PageTool({pageId})
  tool.hydrateFileText('rule.json', rule)
  return [...tool.getNodeTree().collectDataViewKeys()].some(key => {
    const descriptor = parseDataViewKey(key)
    return descriptor !== null && descriptor.scope === undefined
  })
}

/**
 * Resolves an authorized menu call, its immutable publication and every runtime file proof
 * into one receipt. Navigation keeps only blueprint identity; VersionId remains a server-side pointer.
 */
export async function resolveLowcodePageNavigationReceipt(
  input: LowcodePageNavigationReceiptCommand,
  readFiles: LowcodeReceiptFileReader = readLowcodePageFiles,
): Promise<RuntimePageNavigationReceipt> {
  if (!lowcodeApi.session.isAuthenticated()) {
    return receipt('AUTH_MISSING', {assertCurrent: () => {
      if (lowcodeApi.session.isAuthenticated()) {
        throw new Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原导航调用缺少认证上下文')
      }
    }, reason: '当前会话未通过认证'})
  }
  // 清单、三文件与装配后复核只使用原调用。调用方复用对象切换同页节点时，原证明立即失效。
  const command = {...input, scenarioIds: [...input.scenarioIds]}
  const active = lowcodeApi.application.get()
  if (active?.application.id !== command.projectId) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent: () => {
      if (lowcodeApi.application.get()?.application.id === command.projectId) {
        throw new Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原应用调用身份已变化')
      }
    }, reason: '页面调用应用与当前执行应用不一致'})
  }
  const execution = readLowcodeExecutionProject()
  if (execution.projectId !== command.projectId) {
    throw new Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 发布解析所属应用已失效')
  }
  const navigationRootId = active.navigationRootId
  const assertCurrent = () => {
    execution.assertCurrent()
    if (input.projectId !== command.projectId || input.nodeId !== command.nodeId || input.pageId !== command.pageId
      || input.mainScenarioId !== command.mainScenarioId || input.scenarioInputText !== command.scenarioInputText
      || input.scenarioIds.length !== command.scenarioIds.length || command.scenarioIds.some((id, index) => input.scenarioIds[index] !== id)) {
      throw Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原蓝图调用或场景参数已变化')
    }
    if (lowcodeApi.application.get()?.navigationRootId !== navigationRootId) {
      throw Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原导航根已失效')
    }
  }
  const readRecord = () => readLowcodeSavedBlueprintNode({
    projectId: command.projectId, nodeId: command.nodeId, assertCurrent, includePublication: true,
  })
  const readAuthorization = () => readNavigationAuthorizationDataView({applicationId: command.projectId, navigationRootId, assertCurrent})
  assertCurrent()
  const record = await readRecord()
  assertCurrent()
  if (record === undefined) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '导航节点没有匹配的蓝图记录'})
  }
  const authorization = await readAuthorization()
  assertCurrent()
  const authorizedNode = findAvailableBlueprintEntryGrant(record, authorization.items, record.nodeId)
  if (!authorizedNode) {
    return receipt('BLUEPRINT_ONLY', {assertCurrent, unavailableForLanding:true, reason: '当前蓝图节点没有可用的正式授权入口'})
  }
  const target = record.navigation?.target
  const openMode = record.navigation?.openMode
  if (record.projectId !== command.projectId || target === undefined || !target.startsWith('cfg:')
    || ProjectModel.parseConfigToolPageId(target) !== command.pageId || authorizedNode.target !== target) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '授权菜单工具身份与页面调用不一致'})
  }
  const blueprintScenarioId = record.dataSpace?.scenarioId
  const withoutMain = record.dataSpace === undefined && command.mainScenarioId === undefined
  if (!withoutMain && (!blueprintScenarioId || !command.mainScenarioId)) {
    return receipt('SCENARIO_MISSING', {assertCurrent, reason: '主场景身份缺失'})
  }
  if (!matchesPageCall(record, authorizedNode, target)) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '正式授权入口的工具、打开方式或主场景与当前蓝图不一致'})
  }
  const declaration = readRuntimeDeclaration(target, blueprintScenarioId)
  if (!declaration) return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '正式蓝图的场景声明无效'})
  if (withoutMain && !declaration.scenarioIds.length
    && (command.scenarioIds.length || command.scenarioInputText !== undefined || declaration.inputText !== undefined)) {
    return receipt('SCENARIO_MISSING', {assertCurrent, reason: '静态页面未声明业务场景'})
  }
  if (blueprintScenarioId !== command.mainScenarioId || declaration.scenarioIds.length !== command.scenarioIds.length
    || declaration.scenarioIds.some(id => !command.scenarioIds.includes(id)) || declaration.inputText !== command.scenarioInputText) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '正式蓝图的场景声明或静态入参与调用不一致'})
  }
  const raw = rawPublicationPointer(record)
  if (raw === conflictingPointer) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '蓝图节点发布指针字段不一致'})
  }
  const versionId = typeof raw === 'string' ? raw.trim() : ''
  if (raw === undefined || raw === null || (typeof raw === 'string' && !versionId)) {
    return receipt('MANIFEST_MISSING', {assertCurrent, unavailableForLanding:true, reason: '授权菜单没有发布清单指针'})
  }
  if (typeof raw !== 'string') {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '蓝图节点发布指针必须为文本'})
  }
  let versions: ReturnType<typeof ProjectModel.parsePageToolPublicationVersions>
  try {
    versions = ProjectModel.parsePageToolPublicationVersions(versionId)
  } catch (cause) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, cause, reason: '蓝图节点发布指针格式无效'})
  }
  if (versions.manifest === null || versions.rule === null || versions.script === null || versions.style === null) {
    const legacy = versions.manifest === null && versions.rule !== null && versions.script !== null && versions.style !== null
    return receipt('MANIFEST_MISSING', {assertCurrent,
      ...(legacy ? {unavailableForLanding:true} : {}), reason: '当前导航发布仅有旧三文件指针或指针不完整'})
  }
  const io = createPageToolFilesIo(command.projectId)
  let manifestText: string | null
  try {
    manifestText = await io.readVersion({
      appId: command.projectId, customPath: toolFilePath(command.projectId, command.pageId),
      fileName: 'publication-manifest.json', version: versions.manifest,
    })
  } catch (cause) {
    assertCurrent()
    return receipt('MANIFEST_MISSING', {assertCurrent, cause, reason: '发布清单不可读'})
  }
  assertCurrent()
  if (manifestText === null) {
    return receipt('MANIFEST_MISSING', {assertCurrent, reason: '发布清单文件不存在'})
  }
  let manifest: Awaited<ReturnType<typeof parsePageToolPublicationManifest>>
  try {
    manifest = await parsePageToolPublicationManifest(manifestText)
  } catch (cause) {
    assertCurrent()
    return receipt('MANIFEST_MISSING', {assertCurrent, cause, reason: '发布清单格式或内置 proof 不可读'})
  }
  assertCurrent()
  if (manifest.pageId !== command.pageId) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '发布清单工具身份冲突'})
  }
  if (manifest.scenarioIds.length !== command.scenarioIds.length
    || manifest.scenarioIds.some(id => !command.scenarioIds.includes(id))) {
    const missing = command.scenarioIds.some(id => !manifest.scenarioIds.includes(id))
    return receipt(missing ? 'SCENARIO_MISSING' : 'IDENTITY_CONFLICT', {
      assertCurrent, reason: '发布清单场景集合与调用不一致',
    })
  }
  const publishedCall = manifest.call
  if (!publishedCall && declaration.inputText !== undefined) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '旧发布缺少原节点固定场景参数的证明，请按当前蓝图重新发布'})
  }
  const publishedMain = publishedCall ? publishedCall.mainScenarioId : manifest.scenarioIds[0]
  if (withoutMain ? publishedCall?.mainScenarioId !== null : publishedMain !== blueprintScenarioId) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '发布清单的主场景与当前蓝图不一致'})
  }
  if (publishedCall) {
    const navigationSha256 = await sha256(target)
    assertCurrent()
    if (publishedCall.projectId !== command.projectId || publishedCall.nodeId !== command.nodeId
      || publishedCall.navigationSha256 !== navigationSha256) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '发布清单的项目、节点或场景声明与当前蓝图不一致'})
    }
  }
  const expectedVersions = { 'rule.json': versions.rule, 'script.js': versions.script, 'style.css': versions.style } as const
  if (manifest.files.some(file => expectedVersions[file.fileName] !== file.version)) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '发布清单文件版本与蓝图指针冲突'})
  }
  const fileCommands = ProjectModel.PAGE_TOOL_FILE_NAMES.map(fileName => ({
    projectId: command.projectId, pageId: command.pageId, fileName, versionId,
  }))
  let texts: string[]
  try {
    texts = [...await readFiles(fileCommands)]
  } catch (cause) {
    assertCurrent()
    return receipt('MANIFEST_MISSING', {assertCurrent, cause, reason: '发布工具文件不可读'})
  }
  assertCurrent()
  if (texts.length !== fileCommands.length) {
    return receipt('MANIFEST_MISSING', {assertCurrent, reason: '发布工具文件 proof 不完整'})
  }
  const files: Array<NonNullable<RuntimePageNavigationReceipt['files']>[number]> = []
  for (const [index, fileName] of ProjectModel.PAGE_TOOL_FILE_NAMES.entries()) {
    const text = texts[index]
    const proof = manifest.files.find(file => file.fileName === fileName)
    if (text === undefined || proof === undefined) {
      return receipt('MANIFEST_MISSING', {assertCurrent, reason: `${fileName} 发布 proof 不完整`})
    }
    if (await sha256(text) !== proof.sha256) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: `${fileName} 发布 proof 冲突`})
    }
    files.push(Object.freeze({fileName, version: proof.version, text}))
  }
  assertCurrent()
  const rule = files.find(file => file.fileName === 'rule.json')
  if (!publishedCall && manifest.scenarioIds.length > 1 && (!rule || !legacyRuleRequiresMainScenario(command.pageId, rule.text))) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '旧发布缺少可核验的主场景证明，请重新发布或核对原蓝图调用'})
  }
  const recheck = async (): Promise<RuntimePageNavigationReceipt | undefined> => {
    assertCurrent()
    const [currentRecord, currentAuthorization] = await Promise.all([readRecord(), readAuthorization()])
    assertCurrent()
    const currentGrant = findAvailableBlueprintEntryGrant(currentRecord, currentAuthorization.items, command.nodeId)
    if (!currentRecord || !currentGrant) {
      return receipt('BLUEPRINT_ONLY', {assertCurrent, unavailableForLanding: true, reason: '打开页面期间，原页面入口已撤下或失去授权'})
    }
    if (currentRecord.projectId !== command.projectId || currentRecord.nodeId !== command.nodeId
      || currentRecord.navigation?.target !== target || currentRecord.navigation.openMode !== openMode || currentRecord.dataSpace?.scenarioId !== blueprintScenarioId
      || rawPublicationPointer(currentRecord) !== raw || !matchesPageCall(currentRecord, currentGrant, target)) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '打开页面期间，原节点指针、打开方式、场景声明或个人授权已改变'})
    }
    return undefined
  }
  const invalid = await recheck()
  assertCurrent()
  if (invalid) return invalid
  return receipt('READY', {
    assertCurrent,
    reason: '导航发布四文件 proof 已确认',
    proof: {
      publication: Object.freeze({publicationRef: versionId, manifest,
        manifestFile: Object.freeze(capturePublicationManifestFile(versions)), assertCurrent}),
      files: Object.freeze(files), recheck,
    },
  })
}

/** 正式蓝图记录和后端授权证据，按节点身份投影宿主导航。 */
export type LowcodeRuntimeNavigationAssemblyInput = Readonly<{
  /** 当前应用在导航中的显示名称。 */
  applicationName: string
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 解析业务入口所依据的根节点标识。 */
  navigationRootId: string
  /** 本次用于投影导航的蓝图记录。 */
  records: readonly ProjectModel.ProjectBlueprintRecord[]
  /** 当前人正式入口查询返回的授权节点。 */
  authorization: LowcodeNavigationAuthorizationEvidence
}>

type RuntimeTargetProjection = Readonly<{
  targetKind: LowcodeNavigationTargetKind
  path?: string
  linkTarget?: 'new-tab'
}>

function runtimeTargetProjection(
  record: ProjectModel.ProjectBlueprintRecord,
): RuntimeTargetProjection {
  const target = (record.navigation?.target ?? '')
  if (target.startsWith('cfg:')) {
    if (!ProjectModel.parseConfigToolPageId(target)) throw new Error(`蓝图节点 ${record.nodeId} 的配置工具目标无效：${target}`)
    return { targetKind: 'route', path: buildConfigPageNavigationPath(record.nodeId, record.dataSpace?.scenarioId, target) }
  }
  const targetKind: LowcodeNavigationTargetKind = !target
    ? 'empty'
    : target.startsWith('vue:')
      ? 'vue'
      : /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)
        ? 'external'
        : 'route'
  if (targetKind === 'vue') {
    const routeTarget = target.slice(4).replace(/^\/+/, '')
    const resource = routeTarget.replace(/[?#].*$/, '')
    if (!resource || resource.endsWith('.vue') || resource.includes('\\') || resource.includes('//')) {
      throw new Error(`蓝图节点 ${record.nodeId} 的 Vue 目标无效：${target}`)
    }
    return {
      targetKind,
      path: `/${routeTarget}`,
    }
  }
  if (targetKind === 'route') {
    const path = target
    return {
      targetKind,
      path: path.startsWith('/') ? path : `/${path}`,
    }
  }
  if (targetKind === 'external') return { targetKind, path: target, linkTarget: 'new-tab' }
  return { targetKind }
}

/** 按正式父键排列候选，另存只影响菜单显示的节点标识。 */
type NavigationProjection = Readonly<{
  childrenByParent: ReadonlyMap<string, readonly ProjectModel.ProjectBlueprintRecord[]>
  paused: ReadonlySet<string>
  hidden: ReadonlySet<string>
}>

/** BeginGroup 属于下一项，分隔线属于上一项。只在最终可见的同级任务间放置。 */
function buildRuntimeNavigationItems(records: readonly ProjectModel.ProjectBlueprintRecord[], tree: NavigationProjection): RuntimeNavigationItem[] {
  let previous: RuntimeNavigationItem | undefined
  return sortBlueprintRecords(records).map(record => {
    const item = buildRuntimeNavigationItem(record, tree)
    if (!item.hidden) {
      if (previous && record.navigation?.beginGroup) previous.dividerAfter = true
      previous = item
    }
    return item
  })
}

function buildRuntimeNavigationItem(record: ProjectModel.ProjectBlueprintRecord, tree: NavigationProjection): RuntimeNavigationItem {
  const children = buildRuntimeNavigationItems(tree.childrenByParent.get(record.nodeId) ?? [], tree)
  const placement = record.navigation?.placement
  const target = runtimeTargetProjection(record)
  const navigationTarget = record.navigation?.target
  const configPage = navigationTarget?.startsWith('cfg:') === true
  const itemKind: RuntimeNavigationItem['itemKind'] = target.targetKind === 'vue'
    ? 'system-page'
    : children.length > 0 && !configPage
      ? 'module'
      : target.targetKind === 'external'
        ? 'link'
        : target.targetKind === 'empty'
          ? 'system-action'
          : 'page'
  return {
    id: record.nodeId,
    title: (record.navigation?.title ?? record.capability.name),
    description: (record.capability.description ?? ''),
    itemKind,
    ...(itemKind === 'system-page' ? {blueprintEntry: true} : {}),
    ...(tree.hidden.has(record.nodeId) || (itemKind === 'module' && children.every(child => child.hidden)) ? {hidden: true} : {}),
    ...(placement === 'top' ? {childPlacement: 'header'} : placement === 'left' ? {childPlacement: 'sidebar'}
      : placement === 'parent' ? {childPlacement: 'parent'} : {}),
    ...(target.path === undefined ? {} : { path: target.path }),
    ...(record.dataSpace?.scenarioId === undefined ? {} : { blueprintScenarioId: record.dataSpace.scenarioId }),
    ...(configPage ? { tool: {
      projectId: record.projectId, pageId: ProjectModel.parseConfigToolPageId(navigationTarget),
    } } : {}),
    ...(target.linkTarget === 'new-tab' || ((itemKind === 'page' || itemKind === 'system-page') && record.navigation?.openMode === 'new-window')
      ? {linkTarget: 'new-tab'} : {}),
    ...(record.navigation?.icon === undefined ? {} : { icon: record.navigation.icon }),
    order: (record.navigation?.order ?? 0),
    disabled: tree.paused.has(record.nodeId),
    children,
  }
}

function* runtimePages(items: readonly RuntimeNavigationItem[]): Iterable<RuntimeNavigationItem> {
  for (const item of items) {
    if (item.disabled || item.hidden) continue
    if ((item.itemKind === 'page' || item.itemKind === 'system-page') && item.path !== undefined && item.linkTarget !== 'new-tab') {
      yield item
    }
    yield* runtimePages(item.children ?? [])
  }
}

function systemPageLandingPath(item: RuntimeNavigationItem): string {
  const path = item.path
  if (path === undefined || item.itemKind !== 'system-page') return path ?? ''
  const hashIndex = path.indexOf('#')
  const routeTarget = path.slice(0, hashIndex < 0 ? undefined : hashIndex)
  const hash = path.slice(hashIndex < 0 ? path.length : hashIndex)
  const queryIndex = routeTarget.indexOf('?')
  // 非蓝图的系统入口也不能自带宿主身份。
  if (hasVueNavigationIdentity(routeTarget)) {
    throw new Error(`系统页面 landing target 使用保留身份参数：${item.id}`)
  }
  const separator = queryIndex < 0 ? '?' : '&'
  return `${routeTarget}${separator}${encodeURIComponent(SYSTEM_PAGE_NAVIGATION_ID_QUERY)}=${encodeURIComponent(item.id)}${hash}`
}

/** 以授权节点标识和可寻址路径表示的业务首页候选。 */
export type BusinessHomeCandidate = Readonly<{
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string;
  /** 进入候选首页时使用的应用内路径。 */
  path: string
}>
const businessHomeNodes = new WeakMap<RuntimeNavigation, readonly RuntimeNavigationItem[]>()

/** 登录自动落点只消费该次正式导航中的授权业务候选，保持原菜单顺序。 */
export function* readLowcodeBusinessHomeCandidates(navigation: RuntimeNavigation): Iterable<BusinessHomeCandidate> {
  for (const item of businessHomeNodes.get(navigation) ?? []) {
    yield {nodeId:item.id, path:systemPageLandingPath(item)}
  }
}

/** 应用业务入口消费当前人的授权。原生、配置入口核对完整目标和正式主场景。 */
function matchesBlueprintEntryAuthorization(
  record: ProjectModel.ProjectBlueprintRecord,
  granted: LowcodeNavigationAuthorizationItem,
): boolean {
  const target = record.navigation?.target
  const scenarioId = record.dataSpace?.scenarioId
  if (target?.startsWith('cfg:') || granted.targetKind === 'cfg') {
    if (!target || !ProjectModel.parseConfigToolPageId(target) || !matchesPageCall(record, granted, target)) return false
    if (record.dataSpace !== undefined && !scenarioId) return false
    const call = readRuntimeDeclaration(target, scenarioId)
    return call !== undefined && (call.scenarioIds.length > 0 || call.inputText === undefined)
  }
  if ((granted.targetKind === 'vue' || granted.targetKind === 'route') && !matchesDirectPageMode(record, granted)) return false
  const pageScope = target === undefined ? undefined : readVuePageTargetScope(target)
  if (pageScope !== undefined && pageScope !== 'app') {
    // 机构和人员的原目录也由已保存的项目蓝图调用，应用入口仍须匹配当前人的正式授权。
    if (pageScope !== 'enterprise' || !target?.startsWith('vue:')) return false
    const [path] = runtimeTargetProjection(record).path?.split(/[?#]/, 1) ?? []
    if (!path || !isBlueprintVueResource(path)) return false
  }
  if (matchesLegacyVueTarget({target, projectId: record.projectId, nodeId: record.nodeId, scenarioId}) === false) return false
  if (target?.startsWith('vue:')) return !hasVueNavigationIdentity(target) && isVuePageNode(record) && matchesVuePageGrant(granted, target, scenarioId)
  const {targetKind} = runtimeTargetProjection(record)
  return granted.targetKind === targetKind && granted.target === (target ?? '')
    && (targetKind !== 'route' || (isLocalPageNode(record) && granted.formKey === (scenarioId ?? null)))
}

/** 将 lowcode 记录和后端授权证据直接装配为应用壳唯一运行导航合同。 */
export function assembleLowcodeRuntimeNavigation(
  input: LowcodeRuntimeNavigationAssemblyInput,
): RuntimeNavigation {
  const records = input.records.filter(record => record.projectId === input.projectId)
  const {grants, paused} = indexBlueprintNavigationGrants(input.authorization.items, records)
  const candidates = records.filter(record => {
    const granted = grants.get(record.nodeId)
    return record.navigation?.publishInMenu && granted !== undefined
      && matchesBlueprintEntryAuthorization(record, granted)
  })
  const {roots, hidden, root} = businessNavigationRoots(input, candidates)
  const childrenByParent = new Map<string, ProjectModel.ProjectBlueprintRecord[]>()
  for (const record of candidates) {
    const siblings = childrenByParent.get(record.parentNodeId) ?? []
    siblings.push(record)
    childrenByParent.set(record.parentNodeId, siblings)
  }
  return applicationNavigation({...input, records}, buildRuntimeNavigationItems(roots, {childrenByParent, hidden, paused}), root)
}

/** 系统设计页来自正式页面登记；业务菜单必须由授权后的投影传入。 */
function applicationNavigation(
  input: Omit<LowcodeRuntimeNavigationAssemblyInput, 'authorization'>,
  businessChildren: readonly RuntimeNavigationItem[],
  root: ProjectModel.ProjectBlueprintRecord | undefined,
): RuntimeNavigation {
  // 保留当前应用的全部内部节点身份，防止撤权后由系统设计菜单补回入口。
  const navigationItems = withApplicationDesign(businessChildren, input.records
    .filter(node => node.navigation?.openMode === 'embedded' || node.navigation?.openMode === 'modal')
    .map(node => node.nodeId))
  const candidates = Array.from(runtimePages(businessChildren))
  const [home] = candidates.length === 0 ? runtimePages(applicationDesignItems(navigationItems)) : candidates
  const homePath = home && systemPageLandingPath(home)
  const navigation: RuntimeNavigation = {
    id: input.navigationRootId,
    projectId: input.projectId,
    title: input.applicationName,
    childPlacement: root?.kind === 'module' && ProjectModel.isRootBlueprintParent(root.parentNodeId)
      && root.navigation?.placement === 'left' ? 'sidebar' : 'header',
    ...(homePath === undefined ? {} : { homePath }),
    items: navigationItems,
  }
  businessHomeNodes.set(navigation, candidates)
  return navigation
}

export async function readLowcodeRuntimeNavigation(projectId?: string): Promise<RuntimeNavigation> {
  const explicitProjectId = projectId?.trim()
  const activeContext = lowcodeApi.application.get()
  if (!explicitProjectId && activeContext === null) return lowcodeEnterpriseNavigation()
  const executionScope = lowcodeApi.readRequestScope()
  const executionScopeToken = executionScope.token
  const executionProjectId = executionScope.headers['X-AppId']
  if (!executionProjectId) throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: lowcode 启动导航缺少请求应用身份')
  const assertExecutionScope = (): void => {
    let currentScopeToken: string
    try {
      currentScopeToken = lowcodeApi.readRequestScope().token
    } catch {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: lowcode 导航读取期间执行身份或应用上下文已变化')
    }
    if (!lowcodeApi.session.isAuthenticated()
      || currentScopeToken !== executionScopeToken
      || lowcodeApi.readRequestScope().headers['X-AppId'] !== executionProjectId
      || lowcodeApi.application.get()?.navigationRootId !== activeContext?.navigationRootId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: lowcode 导航读取期间执行身份或应用上下文已变化')
    }
  }
  const readWithinExecutionScope = async <T>(request: Promise<T>): Promise<T> => {
    try {
      const result = await request
      assertExecutionScope()
      return result
    } catch (error) {
      assertExecutionScope()
      throw error
    }
  }
  let application: Pick<LowcodePlatform.LowcodeApplication, 'id' | 'name'>
  let navigationRootId: string
  try {
    if (explicitProjectId && activeContext?.application.id !== explicitProjectId) {
      application = await readWithinExecutionScope(readLowcodeApplicationById(explicitProjectId, assertExecutionScope))
      navigationRootId = await readWithinExecutionScope(readLowcodeNavigationRootId(application.id, assertExecutionScope))
      assertExecutionScope()
    } else if (activeContext !== null) {
      application = activeContext.application
      navigationRootId = activeContext.navigationRootId
    } else {
      throw new Error('缺少 lowcode 应用上下文')
    }
    const runtimeSession = new NativePageRuntimeSession()
    const runtime = runtimeSession.acquire({
      pageId: 'lowcode-runtime-navigation',
      scenarioIds: [LOWCODE_APPLICATION_CATALOG_FORM_KEY],
      mainScenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY,
      targetId: application.id,
      loadScenario: scenarioId => {
        assertExecutionScope()
        return loadLowcodeRuntimeScenario({projectId: executionProjectId, scenarioId})
      },
    })
    try {
      await readWithinExecutionScope(runtime.load())
      assertExecutionScope()
      const dataSet = runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
      if (!dataSet) throw new Error('启动导航运行时缺少正式蓝图 DataSet')
      const view = await readWithinExecutionScope(readSavedBlueprintNodeView(dataSet, {
        projectId: application.id, assertCurrent: assertExecutionScope, fields: BLUEPRINT_NODE_FIELDS,
      }))
      const outputFields = new Set(view.queryColumns.map(column => column.name))
      const records = projectBlueprintNodeRows({view, projectId: application.id, hasOutput: field => outputFields.has(field)})
      const identity = {applicationName: application.name, projectId: application.id, navigationRootId}
      const root = records.find(record => record.nodeId === navigationRootId)
      // 新应用只有无目标的容器根和未发布节点时，尚无业务菜单可授权。
      // 缺少正式根、根本身有目标或有已发布子项仍走原授权查询，不将读取错误解释为空应用。
      const rootTarget = root?.source['NavigationUrl']
      const designOnly = root?.kind === 'module' && ProjectModel.isRootBlueprintParent(root.parentNodeId)
        && typeof rootTarget === 'string' && rootTarget.trim() === '' && records.every(record => {
          if (record.nodeId === navigationRootId) return true
          // source 已由原查询权限过滤；只接受正式未发布值，缺字段或未知值不推断为空菜单。
          const flag = record.source['IsShowAtNav']
          return flag === false || flag === 0 || flag === '0'
        })
      assertExecutionScope()
      if (designOnly) return applicationNavigation({...identity, records}, [], root)
      const authorization = await readWithinExecutionScope(readNavigationAuthorizationDataView({applicationId: application.id,
        navigationRootId, assertCurrent: assertExecutionScope}))
      assertExecutionScope()
      return assembleLowcodeRuntimeNavigation({
        ...identity, records, authorization,
      })
    } finally {
      runtimeSession.dispose()
    }
  } catch (error) {
    assertExecutionScope()
    throw error
  }
}

/** 运行时只隔离当前节点的声明错误，授权查询与正式文件读取错误仍由各自入口处理。 */
function readRuntimeDeclaration(target: string, mainScenarioId?: string) {
  try {
    return parseConfigPageScenarioCall(target, mainScenarioId)
  } catch {
    return undefined
  }
}

/** 维护状态阻止注册，显示设置只影响菜单和自动落点。 */
type NavigationBranch = Readonly<{paused: boolean; hidden: boolean}>

/** 先按同一应用的原层级核对祖先。中间节点未投影时，提升的入口也不能丢失维护或展示约束。 */
function businessNavigationRoots(input: LowcodeRuntimeNavigationAssemblyInput, candidates: readonly ProjectModel.ProjectBlueprintRecord[]) {
  const candidateIds = new Set(candidates.map(record => record.nodeId))
  const records = new Map(input.records.filter(record => record.projectId === input.projectId).map(record => [record.nodeId, record]))
  const branches = new Map<string, NavigationBranch>()
  const hidden = new Set<string>()
  const roots = candidates.filter(record => {
    const ancestors = new Map<string, ProjectModel.ProjectBlueprintRecord>()
    let id = record.parentNodeId
    while (!ProjectModel.isRootBlueprintParent(id) && !branches.has(id)) {
      const parent = records.get(id)
      if (!parent) break
      if (ancestors.has(id)) {
        branches.set(id, {paused: true, hidden: true})
        break
      }
      ancestors.set(id, parent)
      id = parent.parentNodeId
    }
    let state = branches.get(id) ?? {paused: false, hidden: false}
    for (const parent of [...ancestors.values()].reverse()) {
      // 旧查询未返回该字段时，解码的 false 不能当作用户明确关闭子项。
      const flag = parent.source['IsShowChildItem'] ?? parent.source['isShowChildItem']
      state = {
        paused: state.paused || isBlueprintNodeInMaintenance(parent),
        hidden: state.hidden || (parent.navigation?.showChildren === false && (flag === false || flag === 0 || flag === '0')),
      }
      branches.set(parent.nodeId, state)
    }
    if (state.hidden) hidden.add(record.nodeId)
    return !candidateIds.has(record.parentNodeId) && !state.paused
  })
  const root = records.get(input.navigationRootId)
  return {roots, hidden, root}
}

/** 菜单、首次打开及装配复核都按正式节点种类判断，残留的 cfg 地址不能创建页面调用。 */
function matchesPageCall(record: ProjectModel.ProjectBlueprintRecord, grant: LowcodeNavigationAuthorizationItem, target: string): boolean {
  return record.kind !== 'unknown' && ProjectModel.projectNodeDeliveryKind(record) === 'page' &&
    matchesDirectPageMode(record, grant) && matchesConfigPageGrant(grant, target, record.dataSpace?.scenarioId)
}

/** 普通本地地址也可能残留在已改种类的节点上，只有正式页面交付类型可注册为页面路由。 */
function isLocalPageNode(record: ProjectModel.ProjectBlueprintRecord): boolean {
  if (record.kind === 'unknown') return false
  const delivery = ProjectModel.projectNodeDeliveryKind(record)
  return delivery === 'page' || delivery === 'system-page'
}
