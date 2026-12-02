/**
 * @module app:lowcode/lowcode-page-files
 * 职责：工具文件、发布清单与项目工作区网关。
 * 边界：文件确认不等于发布；运行时仍核对当前请求 scope。
 */
import * as LowcodePlatform from '@/platform-adapters/api'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import { formatFileSnapshotName } from '@/platform-adapters/api/design/lowcode-file-identity'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { readPageToolFileText } from '@/platform-adapters/page-tool-file-operations'
import { parsePageToolPublicationManifest } from '@/platform-adapters/page-tool-publication'
import { resolveSystemScenarioResource } from '@/registries/system-scenario-registry'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject } from './data-space/lowcode-data-space-runtime'
import { readLowcodeApplications } from './lowcode-application-catalog'
import { lowcodeApi, lowcodeBlueprintRecords, lowcodeDesignFileUpload } from './lowcode-http'
import { readRepositoryScenarioText } from './resources/repository/scenarios/resource'
import { createRepositoryScenarioVersion, listRepositoryScenarioVersions, readRepositoryScenarioVersion, writeRepositoryScenarioToHost } from './resources/repository/scenarios/host-client'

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
    const results = await Promise.allSettled(commands.map(command => readPageToolFileText({
      ...command, dataSet, appId: execution.projectId, assertCurrent: execution.assertCurrent,
    })))
    execution.assertCurrent()
    return results.map(result => {
      if (result.status === 'rejected') throw result.reason
      return result.value
    })
  } finally {
    dataSet.destroy()
  }
}

export async function readLowcodePageFile(command: ProjectModel.PageFileReadCommand): Promise<string> {
  const [text] = await readLowcodePageFiles([command])
  if (text === undefined) throw new Error('PAGE_TOOL_FILE_MISSING: 未找到指定工具文件')
  return text
}

export async function resolveLowcodePagePublication(command: Readonly<{
  projectId: string
  pageId: string
  nodeId?: string
  scenarioIds: readonly string[]
}>): Promise<Readonly<{
  publicationRef: string
  manifest: Awaited<ReturnType<typeof parsePageToolPublicationManifest>>
  assertCurrent(): void
}> | undefined> {
  const execution = readLowcodeExecutionProject()
  if (execution.projectId !== command.projectId) {
    throw new Error('PAGE_PUBLICATION_SCOPE_STALE: 发布解析所属应用已失效')
  }
  execution.assertCurrent()
  if (!command.nodeId) return undefined
  const records = await lowcodeBlueprintRecords.readRecords(command.projectId)
  execution.assertCurrent()
  const record = records.find(item => item.nodeId === command.nodeId)
  if (record?.projectId !== command.projectId) {
    throw new Error('PAGE_PUBLICATION_POINTER_MISSING: 导航节点发布记录不存在')
  }
  const target = record.navigation?.target
  if (target === undefined || !target.startsWith('cfg:')
    || ProjectModel.parseConfigToolPageId(target) !== command.pageId) {
    throw new Error('PAGE_PUBLICATION_SCOPE_STALE: 导航工具绑定已改变')
  }
  const raw = record.source['VersionId'] ?? record.source['versionId']
  const versionId = typeof raw === 'string' ? raw.trim() : ''
  if (!versionId) throw new Error('PAGE_PUBLICATION_MANIFEST_MISSING: 导航发布缺少 manifest 指针')
  const versions = ProjectModel.parsePageToolPublicationVersions(versionId)
  if (versions.manifest === null) throw new Error('PAGE_PUBLICATION_MANIFEST_MISSING: 发布运行不接受旧三文件指针')
  if (versions.rule === null || versions.script === null || versions.style === null) {
    throw new Error('PAGE_PUBLICATION_POINTER_CONFLICT: manifest 发布指针缺少工具快照')
  }
  const io = createPageToolFilesIo(command.projectId)
  const text = await io.readVersion({
    appId: command.projectId, customPath: toolFilePath(command.projectId, command.pageId),
    fileName: 'publication-manifest.json', version: versions.manifest,
  })
  execution.assertCurrent()
  if (text === null) {
    throw new Error(`PAGE_PUBLICATION_MANIFEST_MISSING: ${ProjectModel.pageToolPublicationVersionedFileName('publication-manifest.json', versions)} 不存在`)
  }
  const manifest = await parsePageToolPublicationManifest(text)
  execution.assertCurrent()
  if (manifest.pageId !== command.pageId
    || manifest.scenarioIds.length !== command.scenarioIds.length
    || manifest.scenarioIds.some(id => !command.scenarioIds.includes(id))) {
    throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: manifest 与当前页面调用不一致')
  }
  for (const file of manifest.files) {
    const expectedVersion = file.fileName === 'rule.json' ? versions.rule
      : file.fileName === 'script.js' ? versions.script
        : versions.style
    if (expectedVersion !== file.version) {
      throw new Error(`PAGE_PUBLICATION_POINTER_CONFLICT: ${file.fileName} manifest 版本冲突`)
    }
  }
  return {publicationRef: versionId, manifest, assertCurrent: execution.assertCurrent}
}

export function isRootBlueprintParent(parentId: string): boolean {
  return parentId === '' || parentId === '0' || parentId === '000000'
}

export function sortBlueprintRecords(records: readonly ProjectModel.ProjectBlueprintRecord[]): ProjectModel.ProjectBlueprintRecord[] {
  return [...records].sort((left, right) => (left.navigation?.order ?? 0) - (right.navigation?.order ?? 0) || left.nodeId.localeCompare(right.nodeId))
}

function projectBlueprintRecordNode(
  record: ProjectModel.ProjectBlueprintRecord,
  childrenByParent: ReadonlyMap<string, readonly ProjectModel.ProjectBlueprintRecord[]>,
): ProjectModel.ProjectBlueprintTreeNodeData {
  const children = sortBlueprintRecords(childrenByParent.get(record.nodeId) ?? [])
    .map(child => projectBlueprintRecordNode(child, childrenByParent))
  return {
    nodeId: record.nodeId,
    parentNodeId: record.parentNodeId,
    projectId: record.projectId,
    kind: record.kind,
    capability: { ...record.capability },
    ...(record.navigation === undefined ? {} : { navigation: { ...record.navigation } }),
    ...(record.dataSpace === undefined ? {} : { dataSpace: { ...record.dataSpace, models: record.dataSpace.models.map(model => ({ ...model })) } }),
    ...(record.prototype === undefined ? {} : { prototype: { ...record.prototype } }),
    source: { ...record.source },
    children,
  }
}

async function readLowcodeProjectBlueprintEditorTree(projectId: string): Promise<ProjectModel.ProjectBlueprintTreeData> {
  const records = await lowcodeBlueprintRecords.readRecords(projectId)
  const recordIds = new Set(records.map(record => record.nodeId))
  const childrenByParent = new Map<string, ProjectModel.ProjectBlueprintRecord[]>()
  for (const record of records) {
    const siblings = childrenByParent.get(record.parentNodeId) ?? []
    siblings.push(record)
    childrenByParent.set(record.parentNodeId, siblings)
  }
  const roots = sortBlueprintRecords(records.filter(record => (
    isRootBlueprintParent(record.parentNodeId) || !recordIds.has(record.parentNodeId)
  ))).map(record => projectBlueprintRecordNode(record, childrenByParent))
  const root = roots[0]
  if (root === undefined) throw new Error(`项目蓝图缺少顶层节点：${projectId}`)
  if (roots.length > 1) {
    const activeApplication = lowcodeApi.application.get()?.application
    return {
      nodeId: `project-blueprint:${projectId}`,
      parentNodeId: '',
      projectId,
      kind: 'module',
      capability: { name: activeApplication?.id === projectId ? activeApplication.name : projectId },
      source: {},
      children: roots,
    }
  }
  return {
    ...root,
    children: root.children ?? [],
  }
}

/** 固定应用工作区的工具、场景、蓝图与引用 IO；运行时仍核对当前请求 scope。 */
export type LowcodeProjectGateways = Readonly<{
  blueprint: ProjectModel.ProjectBlueprintGateway
  projectReferences: ProjectModel.ProjectReferenceGateway
  scenarioViews: NonNullable<ProjectModel.ProjectWorkspaceOptions['scenarioViews']>
}>

function scenarioViewPath(applicationId: string, scenarioId: string): string {
  if (/[/\\]/.test(applicationId) || applicationId === '.' || applicationId === '..') {
    throw new Error('applicationId 不是合法路径段')
  }
  const id = scenarioId.trim()
  if (!id || /[/\\]/.test(id) || id === '.' || id === '..') throw new Error('scenarioId 不是合法路径段')
  if (lowcodeApi.readRequestScope().headers['X-AppId'] !== applicationId) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 工作区所属应用与当前请求应用不一致')
  }
  return `${applicationId}/SysForm/${id}`
}

export function toolFilePath(applicationId: string, pageId: string): string {
  const id = pageId.trim()
  for (const segment of [applicationId, id]) {
    if (!segment || /[/\\]/.test(segment) || segment === '.' || segment === '..') {
      throw new Error('工具文件路径不是合法路径段')
    }
  }
  if (lowcodeApi.readRequestScope().headers['X-AppId'] !== applicationId) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 工作区所属应用与当前请求应用不一致')
  }
  return `${applicationId}/${id}`
}

type ScopedRuntimeFileReadOptions = Readonly<{
  projectId: string
  staleMessage: string
  readText: () => Promise<string>
}>

async function readScopedRuntimeFile(options: ScopedRuntimeFileReadOptions): Promise<string | null> {
  const captured = lowcodeApi.readRequestScope()
  const assertCurrent = (): void => {
    const current = lowcodeApi.readRequestScope()
    if (current.token !== captured.token || current.headers['X-AppId'] !== options.projectId) {
      throw new Error(`SPARK_EXECUTION_SCOPE_STALE: ${options.staleMessage}`)
    }
  }
  assertCurrent()
  try {
    const text = await options.readText()
    assertCurrent()
    return text
  } catch (error) {
    assertCurrent()
    if (error instanceof LowcodePlatform.LowcodeApiError && error.code === 404) return null
    throw error
  }
}

function assertProjectFilePath(applicationId:string,customPath:string):string {
  const normalized=customPath.trim(),segments=normalized.split('/')
  if(normalized!==customPath||segments[0]!==applicationId||segments.length<2||/[\\%\u0000-\u001f\u007f?#]/.test(normalized)
    ||segments.some(segment=>segment.length===0||segment.trim()!==segment||segment==='.'||segment==='..'))throw new Error('文件快照路径必须属于当前应用')
  if(lowcodeApi.readRequestScope().headers['X-AppId']!==applicationId)throw new Error('SPARK_EXECUTION_SCOPE_STALE: 文件快照所属应用已失效')
  return normalized
}

export function createLowcodeProjectGateways(projectId: string): LowcodeProjectGateways {
  const normalizedProjectId = projectId.trim()
  if (!normalizedProjectId) throw new Error('projectId 不能为空')
  const executionScope = lowcodeApi.readRequestScope()
  const assertExecutionScope = (): void => {
    const current = lowcodeApi.readRequestScope()
    if (current.token !== executionScope.token || current.headers['X-AppId'] !== normalizedProjectId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: 场景历史创建执行身份已失效')
    }

  }
  const captureScenarioReadScope = (): (() => void) => {
    const captured = lowcodeApi.readRequestScope()
    const assertCurrent = (): void => {
      const current = lowcodeApi.readRequestScope()
      if (current.token !== captured.token || current.headers['X-AppId'] !== normalizedProjectId) {
        throw new Error('SPARK_EXECUTION_SCOPE_STALE: 场景历史读取身份已失效')
      }
    }
    assertCurrent()
    return assertCurrent
  }
  const submissionJournal = typeof window === 'undefined' ? undefined : (() => {
    const current = () => {
      const session = lowcodeApi.session.get()
      if (!session || lowcodeApi.readRequestScope().headers['X-AppId'] !== normalizedProjectId) throw new Error('SCENARIO_SUBMISSION_OWNER: 恢复记录缺少当前认证身份')
      return ProjectModel.createScenarioSubmissionJournal(window.localStorage,
        JSON.stringify([session.enterprise.id, session.enterprise.shortName, session.identity.userId, normalizedProjectId]))
    }
    return {
      read: (scenarioId: string) => current().read(scenarioId),
      begin: (scenarioId: string, text: string, baseline: string | null) => current().begin(scenarioId, text, baseline),
      settle: (capture: ProjectModel.ScenarioSubmissionCapture, outcome: 'confirmed' | 'not-applied') => current().settle(capture, outcome),
    }
  })()
  return {
    scenarioViews: {
      ...(submissionJournal ? {submissionJournal} : {}),
      readScope: () => lowcodeApi.readRequestScope().token,
      readText: async scenarioId => {
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
            const scope = lowcodeApi.readRequestScope()
            const assertCurrent = (): void => {
              const current = lowcodeApi.readRequestScope()
              if (current.token !== scope.token || current.headers['X-AppId'] !== normalizedProjectId) {
                throw new Error('SPARK_EXECUTION_SCOPE_STALE: 仓内场景读取身份已失效')
              }
            }
            assertCurrent()
            const text = await readRepositoryScenarioText(resource, assertCurrent)
            assertCurrent()
            return text
        }
        const customPath = scenarioViewPath(normalizedProjectId, scenarioId)
        const locator={appType:'designfile',customPath,fileName:'pagedata.json'} as const
        return await readScopedRuntimeFile({
          projectId: normalizedProjectId, staleMessage: '场景文件读取身份已失效',
          readText: () => lowcodeApi.design.readTextFile(locator),
        })
      },
      writeText: async (scenarioId, text, expectedText) => {
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          const currentScope = lowcodeApi.readRequestScope()
          if (currentScope.token !== executionScope.token || currentScope.headers['X-AppId'] !== normalizedProjectId) {
            throw new Error('SPARK_EXECUTION_SCOPE_STALE: 仓内场景保存执行身份已失效')
          }
          if (!import.meta.env.DEV) {
            throw new ProjectModel.ScenarioViewWriteNotAppliedError(resource.resourceId,
              'REPOSITORY_SCENARIO_READ_ONLY', '仓内系统场景只允许开发宿主保存')
          }
          if (typeof expectedText !== 'string') {
            throw new ProjectModel.ScenarioViewWriteNotAppliedError(resource.resourceId,
              'REPOSITORY_SCENARIO_BASELINE_MISSING', '仓内系统场景保存缺少已捕获的原文基线')
          }
          await writeRepositoryScenarioToHost(resource, text, expectedText)
          return
        }
        await lowcodeDesignFileUpload.uploadWorkingText({
          customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: 'pagedata.json', text,
        })
      },
      listVersions: async scenarioId => {
        const assertCurrent = captureScenarioReadScope()
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new Error('BUILTIN_SCENARIO_HISTORY_UNAVAILABLE: 构建态不提供仓内场景历史')
          const versions = [...await listRepositoryScenarioVersions(resource)]
          assertCurrent()
          return versions
        }
        const versions = [...await lowcodeApi.design.listFileVersions({
          appType: 'designfile', customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: 'pagedata.json',
        })]
        assertCurrent()
        return versions
      },
      readVersion: async (scenarioId, version) => {
        if (!Number.isSafeInteger(version) || version < 0) throw new Error('版本号必须为非负安全整数')
        const assertCurrent = captureScenarioReadScope()
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new Error('BUILTIN_SCENARIO_HISTORY_UNAVAILABLE: 构建态不提供仓内场景历史')
          const text = await readRepositoryScenarioVersion(resource, version)
          assertCurrent()
          return text
        }
        const bytes = await lowcodeApi.design.readFileBytes({ appType: 'designfile',
          customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: formatFileSnapshotName(version, 'pagedata.json') })
        assertCurrent()
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
      },
      createVersion: async ({scenarioId, version, text, onAttempt, assertCurrent}) => {
        assertExecutionScope()
        assertCurrent?.()
        new ProjectModel.ScenarioViewConfig(scenarioId, text)
        const customPath = scenarioViewPath(normalizedProjectId, scenarioId)
        const requestScope = lowcodeApi.readRequestScope()
        const scope = requestScope.token
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new ProjectModel.ScenarioViewVersionNotAppliedError(resource.resourceId,
            scope, version, '构建态不提供仓内场景历史')
          if (requestScope.headers['X-AppId'] !== normalizedProjectId) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 仓内场景历史所属应用已失效')
          assertExecutionScope()
          if (scope !== executionScope.token) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 仓内场景历史执行身份已失效')
          const working = await readRepositoryScenarioText(resource, assertCurrent ?? (() => undefined))
          assertExecutionScope()
          assertCurrent?.()
          if (working !== text) throw new Error('SCENARIO_VIEW_CONFLICT: 仓内场景配置已改变')
          assertExecutionScope()
          await createRepositoryScenarioVersion({resource, scope, version, text, expectedText: working, onAttempt})
          assertExecutionScope()
          assertCurrent?.()
          return {version, fileName: formatFileSnapshotName(version, 'pagedata.json'), lastModified: null}
        }
        assertExecutionScope()
        const versions = await lowcodeApi.design.listFileVersions({ appType: 'designfile', customPath, fileName: 'pagedata.json' })
        assertExecutionScope()
        assertCurrent?.()
        if (versions.some(item => item.version === version
          || item.fileName === formatFileSnapshotName(version, 'pagedata.json'))) {
          throw new ProjectModel.ScenarioViewVersionNotAppliedError(`scenario:${scenarioId}`, scope, version,
            `场景快照编号 ${version} 已存在`)
        }
        assertExecutionScope()
        const working = await lowcodeApi.design.readTextFile({ appType: 'designfile', customPath, fileName: 'pagedata.json' })
        assertExecutionScope()
        assertCurrent?.()
        if (working !== text) throw new Error('SCENARIO_VIEW_CONFLICT: 远端场景配置已改变')
        const fileName = formatFileSnapshotName(version, 'pagedata.json')
        onAttempt({scenarioId, resourceId: `scenario:${scenarioId}`, scope, version, fileName, text})
        assertExecutionScope()
        assertCurrent?.()
        await lowcodeDesignFileUpload.uploadTextVersion({ customPath, fileName, text })
        assertExecutionScope()
        assertCurrent?.()
        const actual = await lowcodeApi.design.listFileVersions({ appType: 'designfile',
          customPath, fileName: 'pagedata.json' })
        assertExecutionScope()
        assertCurrent?.()
        const summary = actual.find(item => item.fileName === fileName && item.version === version)
        if (summary === undefined) throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 已上传快照未出现在实际列表')
        const bytes = await lowcodeApi.design.readFileBytes({appType: 'designfile', customPath, fileName})
        assertExecutionScope()
        assertCurrent?.()
        if (new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes) !== text) {
          throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 已上传快照原文回读不一致')
        }
        return summary
      },
    },
    blueprint: {},
    projectReferences: {
      listProjects: async () => {
        const scope = lowcodeApi.readRequestScope()
        const assertCurrent = (): void => {
          let currentScope: ReturnType<typeof lowcodeApi.readRequestScope>
          try {currentScope = lowcodeApi.readRequestScope()}
          catch {throw new Error('SPARK_EXECUTION_SCOPE_STALE: 项目引用目录所属工作区已失效')}
          if (currentScope.token !== scope.token || currentScope.headers['X-AppId'] !== normalizedProjectId) {
            throw new Error('SPARK_EXECUTION_SCOPE_STALE: 项目引用目录所属工作区已失效')
          }
        }
        if (scope.headers['X-AppId'] !== normalizedProjectId) {
          throw new Error('SPARK_EXECUTION_SCOPE_STALE: 项目引用目录所属工作区与请求应用不一致')
        }
        try {
          assertCurrent()
          const applications = await readLowcodeApplications(assertCurrent)
          assertCurrent()
          return applications.map((application) => ({
            projectId: application.id,
            name: application.name,
            icon: '',
            description: application.description ?? '',
          }))
        } catch (error) {
          assertCurrent()
          throw error
        }
      },
      loadProjectBlueprint: readLowcodeProjectBlueprintEditorTree,
    },
  }
}

/** Storage transport used only by the spark-data ProjectToolFile DataView adapter. */
export function createPageToolFilesIo(projectId:string){
  const appId=projectId.trim()
  return {
    list:async(app:string,page:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const folderPath=toolFilePath(appId,page)
      try {
        return (await lowcodeApi.design.listFiles({appType:'designfile',folderPath})).map(file=>file.name)
      } catch (error) {
        // 新工具首次写入前目录尚未生成。只接纳服务明确返回的目录不存在。
        if(error instanceof LowcodePlatform.LowcodeApiError && error.code===1003
          && /^(?:\[1003\]\s*)?文件夹路径不存在$/.test(error.message)) return []
        throw error
      }
    },
    read:async(app:string,page:string,name:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      if(name.length===0||name!==name.trim()||name==='.'||name==='..'||/[\\/\u0000-\u001f\u007f]/.test(name))throw new Error('FILE_SCOPE: 文件名无效')
      const customPath=toolFilePath(appId,page),locator={appType:'designfile',customPath,fileName:name} as const
      return await readScopedRuntimeFile({
        projectId: appId, staleMessage: '工具文件请求所属应用已失效',
        readText: () => lowcodeApi.design.readTextFile(locator),
      })
    },
    upload:async(command:Readonly<{appId:string;pageId:string;fileName:string;text:string;replace?:true}>)=>{
      if(command.appId!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const file = {customPath:toolFilePath(appId,command.pageId),fileName:command.fileName,text:command.text}
      if(command.replace) await lowcodeDesignFileUpload.uploadWorkingText(file)
      else await lowcodeDesignFileUpload.uploadTextVersion(file)
    },
    restoreWorkingFile:async(command:Readonly<{appId:string;pageId:string;fileName:string;text:string}>)=>{
      if(command.appId!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const file={customPath:toolFilePath(appId,command.pageId),fileName:command.fileName,text:command.text}
      await lowcodeDesignFileUpload.uploadWorkingText(file)
    },
    listVersions:async({appId:app,customPath,fileName}:{appId:string;customPath:string;fileName:string})=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      return [...await lowcodeApi.design.listFileVersions({appType:'designfile',customPath:assertProjectFilePath(appId,customPath),fileName})]
    },
    uploadVersion:async({appId:app,customPath,fileName,version,text}:{appId:string;customPath:string;fileName:string;version:number;text:string})=>{
      if(app!==appId||!Number.isSafeInteger(version)||version<1)throw new Error('FILE_SCOPE: 快照应用或版本号无效')
      await lowcodeDesignFileUpload.uploadTextVersion({customPath:assertProjectFilePath(appId,customPath),
        fileName:formatFileSnapshotName(version,fileName),text})
    },
    readVersion:async({appId:app,customPath,fileName,version}:{appId:string;customPath:string;fileName:string;version:number}):Promise<string|null>=>{
      if(app!==appId||!Number.isSafeInteger(version)||version<0)throw new Error('FILE_SCOPE: 快照应用或版本号无效')
      const path=assertProjectFilePath(appId,customPath)
      const versionedName=formatFileSnapshotName(version,fileName)
      const locator={appType:'designfile',customPath:path,fileName:versionedName} as const
      return await readScopedRuntimeFile({
        projectId: appId,
        staleMessage: '文件快照所属应用已失效',
        readText:async()=>{
          const bytes=await lowcodeApi.design.readFileBytes(locator)
          return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
        },
      })
    },
    remove:async(app:string,page:string,name:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      await lowcodeApi.design.removeFile({appType:'designfile',customPath:toolFilePath(appId,page),fileName:name})
    },
  }
}
