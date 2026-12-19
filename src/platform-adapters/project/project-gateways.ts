/**
 * @module app:lowcode/project/project-gateways
 * 职责：装配项目工作区的蓝图、正式引用和场景文件与历史网关。
 * 边界：仅连接宿主能力，不替页面保存业务行。
 * AI用途：为项目工作区接入正式蓝图、引用和场景历史时在此装配网关。
 */
import { formatFileSnapshotName } from '@/platform-adapters/api/design/lowcode-file-identity'
import { FileMutationNotDispatchedError, hasFileMutationMayHaveApplied } from '@/platform-adapters/api/design/file-mutation-state'
import { LowcodeDesignFileUpload } from '@/platform-adapters/api'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { resolveSystemScenarioResource } from '@/registries/system-scenario-registry'
import { readLowcodeApplications } from '../application-access/lowcode-application-catalog'
import { lowcodeApi, lowcodeHttp } from '../lowcode-http'
import { readRepositoryScenarioText } from '../resources/repository/scenarios/resource'
import { createRepositoryScenarioVersion, listRepositoryScenarioVersions, readRepositoryScenarioVersion, writeRepositoryScenarioToHost } from '../resources/repository/scenarios/host-client'
import { readLowcodeProjectBlueprintEditorTree } from './blueprint-record-tree'
import { readScopedRuntimeFile } from './scoped-file-read'

/** 固定应用工作区的工具、场景、蓝图与引用 IO；运行时仍核对当前请求 scope。 */
export type LowcodeProjectGateways = Readonly<{
  /** 本次登记所持有的项目蓝图实例。 */
  blueprint: ProjectModel.ProjectBlueprintGateway
  /** 读取其他项目中可引用的页面摘要。 */
  projectReferences: ProjectModel.ProjectReferenceGateway
  /** 装配共享场景文件的读写能力。 */
  scenarioViews: NonNullable<ProjectModel.ProjectWorkspaceOptions['scenarioViews']>
}>

function scenarioViewPath(applicationId: string, scenarioId: string): string {
  if (/[/\\]/.test(applicationId) || applicationId === '.' || applicationId === '..') {
    throw new Error('applicationId 不是合法路径段')
  }
  const id = scenarioId.trim()
  if (!id || /[/\\]/.test(id) || id === '.' || id === '..') throw new Error('scenarioId 不是合法路径段')
  return `${applicationId}/SysForm/${id}`
}

async function readCurrent<T>(assertCurrent: () => void, read: () => Promise<T>): Promise<T> {
  assertCurrent()
  try {return await read()}
  finally {assertCurrent()}
}

export function createLowcodeProjectGateways(projectId: string): LowcodeProjectGateways {
  const normalizedProjectId = projectId.trim()
  if (!normalizedProjectId) throw new Error('projectId 不能为空')
  // The workspace follows the signed-in session. A request also follows its own login intent and application selection.
  const workspaceSession = lowcodeApi.readAuthenticatedRequestScope().token
  const stale = (target: string) => new Error(`SPARK_EXECUTION_SCOPE_STALE: ${target}所属工作区的认证或应用已改变`)
  const assertWorkspaceSession = (authenticationIsCurrent: () => boolean, target: string) => {
    if (!authenticationIsCurrent() || lowcodeApi.readAuthenticatedRequestScope().token !== workspaceSession) throw stale(target)
  }
  const captureOperation = (target: string) => {
    const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
    const requireScope = () => {
      assertWorkspaceSession(authenticationIsCurrent, target)
      const scope = lowcodeApi.readRequestScope()
      if (scope.headers['X-AppId'] !== normalizedProjectId) throw stale(target)
      return scope
    }
    const captured = requireScope()
    const readScope = () => {
      const scope = requireScope()
      if (scope.token !== captured.token) throw stale(target)
      return scope
    }
    return {scope:captured.token, readScope, assertCurrent:() => {readScope()}}
  }
  const submissionJournal = typeof window === 'undefined' ? undefined : (() => {
    const current = () => {
      captureOperation('场景恢复记录')
      const session = lowcodeApi.session.get()
      if (!session) throw new Error('SCENARIO_SUBMISSION_OWNER: 恢复记录缺少当前认证身份')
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
      readScope: () => {
        // Cache inspection may observe the new application to release the old projection. IO checks the bound application separately.
        assertWorkspaceSession(lowcodeApi.platform.captureAuthenticationScope(), '场景文件')
        return lowcodeApi.readRequestScope().token
      },
      readText: async scenarioId => {
        const {assertCurrent} = captureOperation('场景文件读取')
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) return readCurrent(assertCurrent, () => readRepositoryScenarioText(resource, assertCurrent))
        const customPath = scenarioViewPath(normalizedProjectId, scenarioId)
        const locator={appType:'designfile',customPath,fileName:'pagedata.json'} as const
        return readCurrent(assertCurrent, () => readScopedRuntimeFile({
          projectId: normalizedProjectId, staleMessage: '场景文件读取身份已失效',
          readText: () => lowcodeApi.design.readTextFile(locator),
        }))
      },
      writeText: async (scenarioId, text, expectedText) => {
        const {readScope, assertCurrent} = captureOperation('场景文件保存')
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) {
            throw new ProjectModel.ScenarioViewWriteNotAppliedError(resource.resourceId,
              'REPOSITORY_SCENARIO_READ_ONLY', '仓内系统场景只允许开发宿主保存')
          }
          if (typeof expectedText !== 'string') {
            throw new ProjectModel.ScenarioViewWriteNotAppliedError(resource.resourceId,
              'REPOSITORY_SCENARIO_BASELINE_MISSING', '仓内系统场景保存缺少已捕获的原文基线')
          }
          await writeRepositoryScenarioToHost(resource, text, expectedText)
          assertCurrent()
          return
        }
        const upload = new LowcodeDesignFileUpload({http:lowcodeHttp, readScope})
        await upload.uploadWorkingText({
          customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: 'pagedata.json', text, assertReady:assertCurrent,
        })
        assertCurrent()
      },
      listVersions: async scenarioId => {
        const {assertCurrent} = captureOperation('场景历史列表')
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new Error('BUILTIN_SCENARIO_HISTORY_UNAVAILABLE: 构建态不提供仓内场景历史')
          return [...await readCurrent(assertCurrent, () => listRepositoryScenarioVersions(resource))]
        }
        return [...await readCurrent(assertCurrent, () => lowcodeApi.design.listFileVersions({
          appType: 'designfile', customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: 'pagedata.json',
        }))]
      },
      readVersion: async (scenarioId, version) => {
        if (!Number.isSafeInteger(version) || version < 0) throw new Error('版本号必须为非负安全整数')
        const {assertCurrent} = captureOperation('场景历史版本读取')
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new Error('BUILTIN_SCENARIO_HISTORY_UNAVAILABLE: 构建态不提供仓内场景历史')
          return readCurrent(assertCurrent, () => readRepositoryScenarioVersion(resource, version))
        }
        const bytes = await readCurrent(assertCurrent, () => lowcodeApi.design.readFileBytes({appType:'designfile',
          customPath: scenarioViewPath(normalizedProjectId, scenarioId), fileName: formatFileSnapshotName(version, 'pagedata.json')}))
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
      },
      createVersion: async ({scenarioId, version, text, onAttempt, assertCurrent, assertDispatchCurrent}) => {
        const operation = captureOperation('场景历史创建')
        const assertAttemptCurrent = () => {
          operation.assertCurrent()
          assertCurrent?.()
        }
        const assertReady = () => {
          assertAttemptCurrent()
          assertDispatchCurrent?.()
        }
        assertAttemptCurrent()
        new ProjectModel.ScenarioViewConfig(scenarioId, text)
        const customPath = scenarioViewPath(normalizedProjectId, scenarioId)
        const {scope} = operation
        const resource = resolveSystemScenarioResource(scenarioId)
        if (resource) {
          if (!import.meta.env.DEV) throw new ProjectModel.ScenarioViewVersionNotAppliedError(resource.resourceId,
            scope, version, '构建态不提供仓内场景历史')
          const working = await readCurrent(assertAttemptCurrent, () => readRepositoryScenarioText(resource, assertAttemptCurrent))
          if (working !== text) throw new Error('SCENARIO_VIEW_CONFLICT: 仓内场景配置已改变')
          await createRepositoryScenarioVersion({resource, scope, version, text, expectedText:working, onAttempt: attempt => {
            onAttempt(attempt)
            try {assertReady()} catch (error) {
              throw new ProjectModel.ScenarioViewVersionNotAppliedError(resource.resourceId, scope, version,
                error instanceof Error ? error.message : String(error))
            }
          }})
          assertAttemptCurrent()
          return {version, fileName: formatFileSnapshotName(version, 'pagedata.json'), lastModified: null}
        }
        const workingLocator = {appType:'designfile', customPath, fileName:'pagedata.json'}
        const versions = await readCurrent(assertAttemptCurrent, () => lowcodeApi.design.listFileVersions(workingLocator))
        if (versions.some(item => item.version === version
          || item.fileName === formatFileSnapshotName(version, 'pagedata.json'))) {
          throw new ProjectModel.ScenarioViewVersionNotAppliedError(`scenario:${scenarioId}`, scope, version,
            `场景快照编号 ${version} 已存在`)
        }
        const working = await readCurrent(assertAttemptCurrent, () => lowcodeApi.design.readTextFile(workingLocator))
        if (working !== text) throw new Error('SCENARIO_VIEW_CONFLICT: 远端场景配置已改变')
        const fileName = formatFileSnapshotName(version, 'pagedata.json')
        const resourceId = `scenario:${scenarioId}`
        onAttempt({scenarioId, resourceId, scope, version, fileName, text})
        assertAttemptCurrent()
        const upload = new LowcodeDesignFileUpload({http:lowcodeHttp, readScope:operation.readScope})
        try {await upload.uploadTextVersion({customPath, fileName, text, assertReady})} catch (error) {
          if (error instanceof FileMutationNotDispatchedError && !hasFileMutationMayHaveApplied(error)) {
            throw new ProjectModel.ScenarioViewVersionNotAppliedError(resourceId, scope, version, error.message)
          }
          throw error
        }
        const actual = await readCurrent(assertAttemptCurrent, () => lowcodeApi.design.listFileVersions(workingLocator))
        const summary = actual.find(item => item.fileName === fileName && item.version === version)
        if (summary === undefined) throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 已上传快照未出现在实际列表')
        const bytes = await readCurrent(assertAttemptCurrent, () => lowcodeApi.design.readFileBytes({...workingLocator, fileName}))
        if (new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes) !== text) {
          throw new Error('SCENARIO_VIEW_VERSION_UNCONFIRMED: 已上传快照原文回读不一致')
        }
        return summary
      },
    },
    blueprint: {},
    projectReferences: {
      listProjects: async () => {
        const {assertCurrent} = captureOperation('项目引用目录')
        const applications = await readCurrent(assertCurrent, () => readLowcodeApplications(assertCurrent))
        return applications.map(application => ({
          projectId: application.id,
          name: application.name,
          icon: '',
          description: application.description ?? '',
        }))
      },
      loadProjectBlueprint: async targetProjectId => {
        const {assertCurrent} = captureOperation('引用项目蓝图')
        return readCurrent(assertCurrent, () => readLowcodeProjectBlueprintEditorTree(targetProjectId))
      },
    },
  }
}
