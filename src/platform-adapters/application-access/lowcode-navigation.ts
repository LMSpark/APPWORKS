/**
 * @module app:lowcode/application-access/lowcode-navigation
 * 职责：把正式蓝图记录与授权菜单装配为运行导航，并核对发布 proof。
 * 边界：授权结果只经 DataView；导航不直接读取 wire。
 */
import type * as LowcodePlatform from '@/platform-adapters/api'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimeNavigation, RuntimeNavigationItem, RuntimePageNavigationReceipt } from '@spark-appworks/spark-app'
import { NativePageRuntimeSession, SYSTEM_PAGE_NAVIGATION_ID_QUERY } from '@spark-appworks/spark-app'
import { parseDataViewKey } from '@spark-appworks/spark-data'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { parseQuery } from 'vue-router'
import { buildConfigPageNavigationPath, readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace-dataview'
import { parsePageToolPublicationManifest } from '@/platform-adapters/page-delivery/page-tool-publication'
import { getSystemScenarioResource } from '@/registries/system-scenario-registry'
import { getVuePageEntry, matchesLegacyVueTarget } from '@/registries/vue-page-registry'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject } from '../data-space/runtime'
import { readLowcodeApplicationById, readLowcodeNavigationRootId } from './lowcode-application-catalog'
import { lowcodeApi, lowcodeBlueprintRecords } from '../lowcode-http'
import { createPageToolFilesIo, toolFilePath } from '../page-delivery/file-transport'
import { isRootBlueprintParent, sortBlueprintRecords } from '../project/blueprint-record-tree'
import { capturePublicationManifestFile, readLowcodePageFiles } from '../page-delivery/runtime-read'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'
import type { LowcodeNavigationAuthorizationEvidence, LowcodeNavigationAuthorizationItem, LowcodeNavigationTargetKind } from '../resources/shared/navigation-authorization-wire'
import { applicationDesignItems, lowcodeEnterpriseNavigation, withApplicationDesign } from './system-navigation'

type LowcodePageNavigationReceiptCommand = Readonly<{
  projectId: string
  pageId: string
  nodeId: string
  mainScenarioId?: string
  scenarioIds: readonly string[]
  scenarioInputText?: string
}>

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
  return {state, ...result, ...proof}
}

function findAuthorization(
  items: readonly LowcodeNavigationAuthorizationItem[],
  nodeId: string,
): LowcodeNavigationAuthorizationItem | undefined {
  for (const item of items) {
    if (item.id === nodeId) return item
    const child = findAuthorization(item.children, nodeId)
    if (child) return child
  }
  return undefined
}

function matchesConfigPageGrant(item: LowcodeNavigationAuthorizationItem, target: string, scenarioId: string): boolean {
  return item.targetKind === 'cfg' && item.target === target && item.formKey === scenarioId
}

function rawPublicationPointer(record: ProjectModel.ProjectBlueprintRecord): unknown {
  return record.source['VersionId'] ?? record.source['versionId']
}

async function proofDigest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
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
  command: LowcodePageNavigationReceiptCommand,
  readFiles: LowcodeReceiptFileReader = readLowcodePageFiles,
): Promise<RuntimePageNavigationReceipt> {
  if (!lowcodeApi.session.isAuthenticated()) {
    return receipt('AUTH_MISSING', {assertCurrent: () => {
      if (lowcodeApi.session.isAuthenticated()) {
        throw new Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原导航调用缺少认证上下文')
      }
    }, reason: '当前会话未通过认证'})
  }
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
    if (lowcodeApi.application.get()?.navigationRootId !== navigationRootId) {
      throw Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原导航根已失效')
    }
  }
  const readRecord = () => lowcodeBlueprintRecords.readRecord(command.projectId, command.nodeId)
  const readAuthorization = () => readNavigationAuthorizationDataView({applicationId: command.projectId, navigationRootId, assertCurrent})
  assertCurrent()
  const record = await readRecord()
  assertCurrent()
  if (record === undefined) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '导航节点没有匹配的蓝图记录'})
  }
  const authorization = await readAuthorization()
  assertCurrent()
  const authorizedNode = findAuthorization(authorization.items, record.nodeId)
  if (!record.navigation?.publishInMenu || !authorizedNode || record.capability.deliveryStatus?.toLowerCase() === 'maintenance') {
    return receipt('BLUEPRINT_ONLY', {assertCurrent, unavailableForLanding:true, reason: '当前蓝图节点没有可用的正式授权入口'})
  }
  const target = record.navigation.target
  if (record.projectId !== command.projectId || target === undefined || !target.startsWith('cfg:')
    || ProjectModel.parseConfigToolPageId(target) !== command.pageId || authorizedNode.target !== target) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '授权菜单工具身份与页面调用不一致'})
  }
  const blueprintScenarioId = record.dataSpace?.scenarioId
  if (!blueprintScenarioId || !command.mainScenarioId) {
    return receipt('SCENARIO_MISSING', {assertCurrent, reason: '主场景身份缺失'})
  }
  if (!matchesConfigPageGrant(authorizedNode, target, blueprintScenarioId)) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '正式授权入口的工具或主场景与当前蓝图不一致'})
  }
  const declaration = readConfigPageScenarioCall(target, blueprintScenarioId)
  if (blueprintScenarioId !== command.mainScenarioId || declaration.scenarioIds.length !== command.scenarioIds.length
    || declaration.scenarioIds.some(id => !command.scenarioIds.includes(id)) || declaration.inputText !== command.scenarioInputText) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '正式蓝图的场景声明或静态入参与调用不一致'})
  }
  const raw = rawPublicationPointer(record)
  const versionId = typeof raw === 'string' ? raw.trim() : ''
  if (raw === undefined || raw === null || (typeof raw === 'string' && !versionId)) {
    return receipt('MANIFEST_MISSING', {assertCurrent, unavailableForLanding:true, reason: '授权菜单没有发布清单指针'})
  }
  const versions = ProjectModel.parsePageToolPublicationVersions(versionId)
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
  const publishedMain = publishedCall ? publishedCall.mainScenarioId : manifest.scenarioIds[0]
  if (publishedMain !== blueprintScenarioId) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '发布清单的主场景与当前蓝图不一致'})
  }
  if (publishedCall) {
    const navigationSha256 = await proofDigest(target)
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
    texts = await readFiles(fileCommands)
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
    if (await proofDigest(text) !== proof.sha256) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: `${fileName} 发布 proof 冲突`})
    }
    files.push({fileName, version: proof.version, text})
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
    const currentGrant = findAuthorization(currentAuthorization.items, command.nodeId)
    if (!currentRecord?.navigation?.publishInMenu || !currentGrant || currentRecord.capability.deliveryStatus?.toLowerCase() === 'maintenance') {
      return receipt('BLUEPRINT_ONLY', {assertCurrent, unavailableForLanding: true, reason: '打开页面期间，原页面入口已撤下或失去授权'})
    }
    if (currentRecord.projectId !== command.projectId || currentRecord.nodeId !== command.nodeId
      || currentRecord.navigation.target !== target || currentRecord.dataSpace?.scenarioId !== blueprintScenarioId
      || rawPublicationPointer(currentRecord) !== raw || !matchesConfigPageGrant(currentGrant, target, blueprintScenarioId)) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent, reason: '打开页面期间，原节点指针、场景声明或个人授权已改变'})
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
      publication: {publicationRef: versionId, manifest, manifestFile: capturePublicationManifestFile(versions), assertCurrent},
      files, recheck,
    },
  })
}

/** 正式蓝图记录和后端授权证据，按节点身份投影宿主导航。 */
export type LowcodeRuntimeNavigationAssemblyInput = Readonly<{
  applicationName: string
  projectId: string
  navigationRootId: string
  records: readonly ProjectModel.ProjectBlueprintRecord[]
  authorization: LowcodeNavigationAuthorizationEvidence
}>

type RuntimeTargetProjection = Readonly<{
  targetKind: LowcodeNavigationTargetKind
  path?: string
  linkTarget?: 'new-tab'
}>

function flattenAuthorizationItems(
  items: readonly LowcodeNavigationAuthorizationItem[],
  target: Map<string, LowcodeNavigationAuthorizationItem>,
): void {
  for (const item of items) {
    target.set(item.id, item)
    flattenAuthorizationItems(item.children, target)
  }
}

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

/** 工作 Plan 必须绑定当前应用正式蓝图与同一次授权菜单中的原生节点。 */
export async function verifyLowcodeNativeApplicationPlan(command: Readonly<{
  projectId: string
  nodeId: string
  routePath: string
  scenarioId: string
  assertCurrent: () => void
}>): Promise<void> {
  command.assertCurrent()
  const active = lowcodeApi.application.get()
  if (active?.application.id !== command.projectId || !active.navigationRootId) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 当前应用没有正式导航根')
  }
  const records = await lowcodeBlueprintRecords.readRecords(command.projectId)
  command.assertCurrent()
  const leaves = records.filter(record => record.nodeId === command.nodeId)
  const leaf = leaves.length === 1 ? leaves[0] : undefined
  const target = `vue:${command.routePath}`
  if (leaf?.projectId !== command.projectId || leaf.dataSpace?.scenarioId !== command.scenarioId
    || leaf.navigation?.publishInMenu !== true || leaf.navigation.target !== target) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 原生入口与正式应用蓝图不一致')
  }
  const authorization = await readNavigationAuthorizationDataView({
    applicationId: command.projectId, navigationRootId: active.navigationRootId, assertCurrent: command.assertCurrent,
  })
  command.assertCurrent()
  const granted = findAuthorization(authorization.items, command.nodeId)
  if (lowcodeApi.application.get()?.navigationRootId !== active.navigationRootId || granted?.targetKind !== 'vue'
    || granted.target !== target || granted.formKey !== command.scenarioId) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 当前人缺少本入口和主场景的正式授权')
  }
}

function buildRuntimeNavigationItem(
  record: ProjectModel.ProjectBlueprintRecord,
  childrenByParent: ReadonlyMap<string, readonly ProjectModel.ProjectBlueprintRecord[]>,
): RuntimeNavigationItem {
  const children = sortBlueprintRecords(childrenByParent.get(record.nodeId) ?? [])
    .map(child => buildRuntimeNavigationItem(child, childrenByParent))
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
    ...(target.path === undefined ? {} : { path: target.path }),
    ...(record.dataSpace?.scenarioId === undefined ? {} : { blueprintScenarioId: record.dataSpace.scenarioId }),
    ...(configPage ? { tool: {
      projectId: record.projectId, pageId: ProjectModel.parseConfigToolPageId(navigationTarget),
    } } : {}),
    ...(target.linkTarget === undefined ? {} : { linkTarget: target.linkTarget }),
    ...(record.navigation?.icon === undefined ? {} : { icon: record.navigation.icon }),
    order: (record.navigation?.order ?? 0),
    disabled: (record.capability.deliveryStatus ?? '').toLowerCase() === 'maintenance',
    children,
  }
}

function* runtimePages(items: readonly RuntimeNavigationItem[]): Iterable<RuntimeNavigationItem> {
  for (const item of items) {
    if (item.disabled) continue
    if ((item.itemKind === 'page' || item.itemKind === 'system-page') && item.path !== undefined) {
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
  const query = queryIndex < 0 ? {} : parseQuery(routeTarget.slice(queryIndex + 1))
  if (Object.prototype.hasOwnProperty.call(query, SYSTEM_PAGE_NAVIGATION_ID_QUERY)) {
    throw new Error(`系统页面 landing target 使用保留身份参数：${item.id}`)
  }
  const separator = queryIndex < 0 ? '?' : '&'
  return `${routeTarget}${separator}${encodeURIComponent(SYSTEM_PAGE_NAVIGATION_ID_QUERY)}=${encodeURIComponent(item.id)}${hash}`
}

export type BusinessHomeCandidate = Readonly<{nodeId: string; path: string}>
const businessHomeNodes = new WeakMap<RuntimeNavigation, readonly RuntimeNavigationItem[]>()

/** 登录自动落点只消费该次正式导航中的授权业务候选，保持原菜单顺序。 */
export function* readLowcodeBusinessHomeCandidates(navigation: RuntimeNavigation): Iterable<BusinessHomeCandidate> {
  for (const item of businessHomeNodes.get(navigation) ?? []) {
    yield {nodeId:item.id, path:systemPageLandingPath(item)}
  }
}

/** 依赖正式场景的配置页和组织原生页，个人入口须匹配当前蓝图的目标与主场景。 */
function matchesBlueprintEntryAuthorization(
  record: ProjectModel.ProjectBlueprintRecord,
  granted: LowcodeNavigationAuthorizationItem,
): boolean {
  const target = record.navigation?.target
  const scenarioId = record.dataSpace?.scenarioId
  if (target?.startsWith('cfg:') || granted.targetKind === 'cfg') {
    return target?.startsWith('cfg:') === true && scenarioId !== undefined
      && matchesConfigPageGrant(granted, target, scenarioId)
  }
  const legacy = matchesLegacyVueTarget({target, projectId: record.projectId, nodeId: record.nodeId, scenarioId})
  if (legacy !== undefined) {
    return legacy && granted.targetKind === 'vue' && granted.target === target && granted.formKey === scenarioId
  }
  if (!target?.startsWith('vue:')) return true
  const path = runtimeTargetProjection(record).path?.split(/[?#]/, 1)[0]
  const entry = path ? getVuePageEntry(path) : undefined
  if (entry?.scope !== 'enterprise' || entry.dataSpaceId !== getSystemScenarioResource('organizationStructure').scenarioId) return true
  return granted.targetKind === 'vue' && granted.target === target
    && scenarioId !== undefined && granted.formKey === scenarioId
}

/** 将 lowcode 记录和后端授权证据直接装配为应用壳唯一运行导航合同。 */
export function assembleLowcodeRuntimeNavigation(
  input: LowcodeRuntimeNavigationAssemblyInput,
): RuntimeNavigation {
  const authorizationById = new Map<string, LowcodeNavigationAuthorizationItem>()
  flattenAuthorizationItems(input.authorization.items, authorizationById)
  const candidates = input.records.filter(record => {
    const granted = authorizationById.get(record.nodeId)
    return record.projectId === input.projectId && record.navigation?.publishInMenu && granted !== undefined
      && matchesBlueprintEntryAuthorization(record, granted)
  })
  const candidateIds = new Set(candidates.map(record => record.nodeId))
  const childrenByParent = new Map<string, ProjectModel.ProjectBlueprintRecord[]>()
  for (const record of candidates) {
    const siblings = childrenByParent.get(record.parentNodeId) ?? []
    siblings.push(record)
    childrenByParent.set(record.parentNodeId, siblings)
  }
  const businessChildren = sortBlueprintRecords(
    candidates.filter(record => !candidateIds.has(record.parentNodeId)),
  ).map(record => buildRuntimeNavigationItem(record, childrenByParent))
  return applicationNavigation(input, businessChildren)
}

/** 系统设计页来自正式页面登记；业务菜单必须由授权后的投影传入。 */
function applicationNavigation(
  input: Pick<LowcodeRuntimeNavigationAssemblyInput, 'applicationName' | 'projectId' | 'navigationRootId'>,
  businessChildren: readonly RuntimeNavigationItem[],
): RuntimeNavigation {
  const navigationItems = withApplicationDesign(businessChildren)
  const candidates = Array.from(runtimePages(businessChildren))
  const [home] = candidates.length === 0 ? runtimePages(applicationDesignItems(navigationItems)) : candidates
  const homePath = home && systemPageLandingPath(home)
  const navigation: RuntimeNavigation = {
    id: input.navigationRootId,
    projectId: input.projectId,
    title: input.applicationName,
    childPlacement: 'header',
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
    let owner: BlueprintWorkspaceDataView | undefined
    try {
      await readWithinExecutionScope(runtime.load())
      assertExecutionScope()
      const dataSet = runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
      if (!dataSet) throw new Error('启动导航运行时缺少正式蓝图 DataSet')
      owner = new BlueprintWorkspaceDataView(dataSet, application.id, assertExecutionScope)
      const records = await readWithinExecutionScope(owner.loadProjectRecords())
      const identity = {applicationName: application.name, projectId: application.id, navigationRootId}
      const root = records.find(record => record.nodeId === navigationRootId)
      // 新应用只有无目标的容器根和未发布节点时，尚无业务菜单可授权。
      // 缺少正式根、根本身有目标或有已发布子项仍走原授权查询，不将读取错误解释为空应用。
      const rootTarget = root?.source['NavigationUrl']
      const designOnly = root?.kind === 'module' && isRootBlueprintParent(root.parentNodeId)
        && typeof rootTarget === 'string' && rootTarget.trim() === '' && records.every(record => {
          if (record.nodeId === navigationRootId) return true
          // source 已由原查询权限过滤；只接受正式未发布值，缺字段或未知值不推断为空菜单。
          const flag = record.source['IsShowAtNav']
          return flag === false || flag === 0 || flag === '0'
        })
      assertExecutionScope()
      if (designOnly) return applicationNavigation(identity, [])
      const authorization = await readWithinExecutionScope(readNavigationAuthorizationDataView({applicationId: application.id,
        navigationRootId, assertCurrent: assertExecutionScope}))
      assertExecutionScope()
      return assembleLowcodeRuntimeNavigation({
        ...identity, records, authorization,
      })
    } finally {
      owner?.dispose()
      runtimeSession.dispose()
    }
  } catch (error) {
    assertExecutionScope()
    throw error
  }
}
