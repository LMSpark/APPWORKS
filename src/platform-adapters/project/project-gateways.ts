/**
 * @module app:lowcode/project/project-gateways
 * 职责：装配项目工作区的蓝图、正式引用和场景文件与历史网关。
 */
import { formatFileSnapshotName } from '@/platform-adapters/api/design/lowcode-file-identity'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { resolveSystemScenarioResource } from '@/registries/system-scenario-registry'
import { readLowcodeApplications } from '../application-access/lowcode-application-catalog'
import { lowcodeApi, lowcodeDesignFileUpload } from '../lowcode-http'
import { readRepositoryScenarioText } from '../resources/repository/scenarios/resource'
import { createRepositoryScenarioVersion, listRepositoryScenarioVersions, readRepositoryScenarioVersion, writeRepositoryScenarioToHost } from '../resources/repository/scenarios/host-client'
import { readLowcodeProjectBlueprintEditorTree } from './blueprint-record-tree'
import { readScopedRuntimeFile } from './scoped-file-read'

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
