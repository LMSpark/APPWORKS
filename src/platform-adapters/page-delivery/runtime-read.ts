/**
 * @module app:lowcode/page-delivery/runtime-read
 * 职责：在正式页面实例范围内读取工具文件与已发布证明。
 */
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimePageNavigationReceipt, RuntimePagePublicationResolution } from '@spark-appworks/spark-app'
import type {DataSet} from '@spark-appworks/spark-data'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject, readLowcodeSavedBlueprintNode } from '../data-space/lowcode-data-space-runtime'
import { lowcodeApi } from '../lowcode-http'
import {PublishedToolFileMissingError} from './page-tool-file-dataview'
import { readPageToolFileText } from './page-tool-file-operations'
import { parsePageToolPublicationManifest } from './page-tool-publication'
import { readConfigPageScenarioCall } from '../application-access/application-scope'
import { findBlueprintNavigationGrant, isBlueprintNodeInMaintenance, matchesConfigPageGrant } from '../application-access/blueprint-navigation-authorization'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'

export async function readLowcodePageFiles(commands: readonly ProjectModel.PageFileReadCommand[]): Promise<string[]> {
  const first = commands[0]
  if (!first) return []
  const execution = readLowcodeExecutionProject()
  if (commands.some(command => command.projectId !== execution.projectId
    || command.pageId !== first.pageId || command.versionId !== first.versionId)
    || new Set(commands.map(command => command.fileName)).size !== commands.length) {
    throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 批量读取必须属于同一应用、工具及版本')
  }
  const dataSet = await loadLowcodeRuntimeScenario({
    projectId: execution.projectId,
    scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY,
  })
  try {
    return await readBoundToolFiles(commands, {dataSet, execution})
  } finally {
    dataSet.destroy()
  }
}

type RuntimeExecution = ReturnType<typeof readLowcodeExecutionProject>
type RuntimeToolFiles = Readonly<{dataSet: DataSet; execution: RuntimeExecution}>

async function readBoundToolFiles(commands: readonly ProjectModel.PageFileReadCommand[], owner: RuntimeToolFiles): Promise<string[]> {
  const {dataSet, execution} = owner
  const results = await Promise.allSettled(commands.map(command => readPageToolFileText({
    ...command, dataSet, appId: execution.projectId, assertCurrent: execution.assertCurrent,
  })))
  execution.assertCurrent()
  return results.map(result => {
    if (result.status === 'rejected') throw result.reason
    return result.value
  })
}

/** 记录文件对象和登录代次，保留原导航指针供精确回读。 */
function capturePublicationManifestFile(versions: ReturnType<typeof ProjectModel.parsePageToolPublicationVersions>):
NonNullable<RuntimePagePublicationResolution['manifestFile']> {
  if (versions.manifest === null) throw new Error('PAGE_PUBLICATION_MANIFEST_MISSING: 缺少清单文件编号')
  return {version: versions.manifest, canonicalPublicationRef: ProjectModel.encodePageToolPublicationVersions(versions),
    authenticationIsCurrent: lowcodeApi.platform.captureAuthenticationScope()}
}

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
  unavailableForLanding?: true
  proof?: Pick<RuntimePageNavigationReceipt, 'publication' | 'files' | 'recheck'>
}>

function receipt(state: RuntimePageNavigationReceipt['state'], details: LowcodePageNavigationReceiptDetails): RuntimePageNavigationReceipt {
  const {proof, ...result} = details
  return {state, ...result, ...proof}
}

async function proofDigest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Resolves an authorized menu call, its immutable publication and every runtime file proof
 * into one receipt. Navigation keeps only blueprint identity; VersionId remains a server-side pointer.
 */
export async function resolveLowcodePageNavigationReceipt(
  command: LowcodePageNavigationReceiptCommand,
  readFiles?: LowcodeReceiptFileReader,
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
  execution.assertCurrent()
  if (execution.projectId !== command.projectId) {
    throw new Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 发布解析所属应用已失效')
  }
  const record = await readLowcodeSavedBlueprintNode({projectId: command.projectId, nodeId: command.nodeId,
    assertCurrent: execution.assertCurrent, includePublication: true})
  execution.assertCurrent()
  if (record === undefined) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '导航节点没有匹配的蓝图记录'})
  }
  const authorization = await readNavigationAuthorizationDataView({
    applicationId: command.projectId,
    navigationRootId: active.navigationRootId,
    assertCurrent: execution.assertCurrent,
  })
  execution.assertCurrent()
  const authorizedNode = findBlueprintNavigationGrant(authorization.items, record.nodeId)
  if (!record.navigation?.publishInMenu || !authorizedNode) {
    return receipt('BLUEPRINT_ONLY', {assertCurrent: execution.assertCurrent, unavailableForLanding: true, reason: '蓝图节点未出现在正式授权菜单中'})
  }
  const target = record.navigation.target
  if (record.projectId !== command.projectId || target === undefined || !target.startsWith('cfg:')
    || ProjectModel.parseConfigToolPageId(target) !== command.pageId) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '授权菜单工具身份与页面调用不一致'})
  }
  const blueprintScenarioId = record.dataSpace?.scenarioId
  if (!blueprintScenarioId || !command.mainScenarioId) {
    return receipt('SCENARIO_MISSING', {assertCurrent: execution.assertCurrent, reason: '主场景身份缺失'})
  }
  if (!matchesConfigPageGrant(authorizedNode, target, blueprintScenarioId)) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '正式授权入口的工具或主场景与当前蓝图不一致'})
  }
  if (blueprintScenarioId !== command.mainScenarioId || !command.scenarioIds.includes(blueprintScenarioId)) {
    return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '蓝图主场景与页面调用场景不一致'})
  }
  if (isBlueprintNodeInMaintenance(record)) {
    return receipt('BLUEPRINT_ONLY', {assertCurrent: execution.assertCurrent, unavailableForLanding: true,
      reason: '配置页正在维护'})
  }
  const raw = record.source['VersionId'] ?? record.source['versionId']
  const versionId = typeof raw === 'string' ? raw.trim() : ''
  if (!versionId) return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent,
    ...(raw === undefined || raw === null || typeof raw === 'string' ? {unavailableForLanding: true} : {}),
    reason: '授权菜单没有可读的发布清单指针'})
  const versions = ProjectModel.parsePageToolPublicationVersions(versionId)
  if (versions.manifest === null || versions.rule === null || versions.script === null || versions.style === null) {
    const legacyOnly = versions.manifest === null && versions.rule !== null && versions.script !== null && versions.style !== null
    return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent,
      ...(legacyOnly ? {unavailableForLanding: true} : {}), reason: '当前导航发布仅有旧三文件指针或指针不完整'})
  }
  return resolveAuthorizedPublication({
    command, execution, navigationRootId: active.navigationRootId, target, blueprintScenarioId, raw, versionId, versions,
  }, readFiles)
}

type AuthorizedPublication = Readonly<{
  command: LowcodePageNavigationReceiptCommand
  execution: RuntimeExecution
  navigationRootId: string
  target: string
  blueprintScenarioId: string
  raw: unknown
  versionId: string
  versions: ReturnType<typeof ProjectModel.parsePageToolPublicationVersions>
}>

/** 清单和工具版本由当前已授权调用的同一正式文件 DataSet 读取。 */
async function resolveAuthorizedPublication(
  input: AuthorizedPublication,
  readFiles?: LowcodeReceiptFileReader,
): Promise<RuntimePageNavigationReceipt> {
  const {command, execution, navigationRootId, target, blueprintScenarioId, raw, versionId, versions} = input
  let dataSet: DataSet
  try {
    dataSet = await loadLowcodeRuntimeScenario({
      projectId: execution.projectId, scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY,
    })
  } catch {
    execution.assertCurrent()
    return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent, reason: '正式发布文件数据空间不可用'})
  }
  try {
    let manifestText: string
    try {
      manifestText = await readPageToolFileText({
        dataSet, appId: command.projectId, pageId: command.pageId, fileName: 'publication-manifest.json', versionId,
        assertCurrent: execution.assertCurrent,
      })
    } catch (cause) {
      execution.assertCurrent()
      return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent,
        reason: cause instanceof PublishedToolFileMissingError ? '发布清单文件不存在' : '发布清单不可读'})
    }
    let manifest: Awaited<ReturnType<typeof parsePageToolPublicationManifest>>
    try {
      manifest = await parsePageToolPublicationManifest(manifestText)
    } catch {
      execution.assertCurrent()
      return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent, reason: '发布清单格式或内置 proof 不可读'})
    }
    execution.assertCurrent()
    if (manifest.pageId !== command.pageId) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '发布清单工具身份冲突'})
    }
    if (manifest.scenarioIds.length !== command.scenarioIds.length
      || manifest.scenarioIds.some(id => !command.scenarioIds.includes(id))) {
      const missing = command.scenarioIds.some(id => !manifest.scenarioIds.includes(id))
      return receipt(missing ? 'SCENARIO_MISSING' : 'IDENTITY_CONFLICT', {
        assertCurrent: execution.assertCurrent, reason: '发布清单场景集合与调用不一致',
      })
    }
    if (manifest.call) {
      const call = manifest.call
      if (call.mainScenarioId !== blueprintScenarioId) {
        return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '发布清单的主场景与当前蓝图不一致'})
      }
      const declaration = readConfigPageScenarioCall(target, blueprintScenarioId)
      if (declaration.scenarioIds.length !== command.scenarioIds.length
        || declaration.scenarioIds.some(id => !command.scenarioIds.includes(id))
        || declaration.inputText !== command.scenarioInputText) {
        return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '正式蓝图的场景声明或静态入参与调用不一致'})
      }
      const navigationSha256 = await proofDigest(target)
      execution.assertCurrent()
      if (call.projectId !== command.projectId || call.nodeId !== command.nodeId || call.navigationSha256 !== navigationSha256) {
        return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '发布清单的项目、节点或导航声明与当前蓝图不一致'})
      }
    }
    const expectedVersions = { 'rule.json': versions.rule, 'script.js': versions.script, 'style.css': versions.style } as const
    if (manifest.files.some(file => expectedVersions[file.fileName] !== file.version)) {
      return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: '发布清单文件版本与蓝图指针冲突'})
    }
    const fileCommands = ProjectModel.PAGE_TOOL_FILE_NAMES.map(fileName => ({
      projectId: command.projectId, pageId: command.pageId, fileName, versionId,
    }))
    let texts: string[]
    try {
      texts = await (readFiles ? readFiles(fileCommands) : readBoundToolFiles(fileCommands, {dataSet, execution}))
    } catch {
      execution.assertCurrent()
      return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent, reason: '发布工具文件不可读'})
    }
    execution.assertCurrent()
    if (texts.length !== fileCommands.length) {
      return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent, reason: '发布工具文件 proof 不完整'})
    }
    const files: Array<NonNullable<RuntimePageNavigationReceipt['files']>[number]> = []
    for (const [index, fileName] of ProjectModel.PAGE_TOOL_FILE_NAMES.entries()) {
      const text = texts[index]
      const proof = manifest.files.find(file => file.fileName === fileName)
      if (text === undefined || proof === undefined) {
        return receipt('MANIFEST_MISSING', {assertCurrent: execution.assertCurrent, reason: `${fileName} 发布 proof 不完整`})
      }
      if (await proofDigest(text) !== proof.sha256) {
        return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent, reason: `${fileName} 发布 proof 冲突`})
      }
      files.push({fileName, version: proof.version, text})
    }
    execution.assertCurrent()
    const recheck = async (): Promise<RuntimePageNavigationReceipt | undefined> => {
      execution.assertCurrent()
      const [currentRecord, currentAuthorization] = await Promise.all([
        readLowcodeSavedBlueprintNode({projectId: command.projectId, nodeId: command.nodeId,
          assertCurrent: execution.assertCurrent, includePublication: true}),
        readNavigationAuthorizationDataView({applicationId: command.projectId,
          navigationRootId, assertCurrent: execution.assertCurrent}),
      ])
      execution.assertCurrent()
      if (lowcodeApi.application.get()?.navigationRootId !== navigationRootId) {
        throw Error('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE: 原导航根已失效')
      }
      const grant = findBlueprintNavigationGrant(currentAuthorization.items, command.nodeId)
      if (!currentRecord?.navigation?.publishInMenu || !grant || isBlueprintNodeInMaintenance(currentRecord)) {
        return receipt('BLUEPRINT_ONLY', {assertCurrent: execution.assertCurrent, unavailableForLanding: true,
          reason: '打开页面期间，原页面入口已撤下或失去授权'})
      }
      const currentPointer = currentRecord.source['VersionId'] ?? currentRecord.source['versionId']
      if (currentRecord.projectId !== command.projectId || currentRecord.nodeId !== command.nodeId
        || currentRecord.navigation.target !== target || currentRecord.dataSpace?.scenarioId !== blueprintScenarioId
        || currentPointer !== raw || !matchesConfigPageGrant(grant, target, blueprintScenarioId)) {
        return receipt('IDENTITY_CONFLICT', {assertCurrent: execution.assertCurrent,
          reason: '打开页面期间，原节点指针、场景声明或个人授权已改变'})
      }
      return undefined
    }
    return receipt('READY', {
      assertCurrent: execution.assertCurrent,
      reason: '导航发布四文件 proof 已确认',
      proof: {
        publication: {publicationRef: versionId, manifest, manifestFile: capturePublicationManifestFile(versions), assertCurrent: execution.assertCurrent},
        files, recheck,
      },
    })
  } finally {
    dataSet.destroy()
  }
}
