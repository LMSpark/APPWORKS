/**
 * @module app:lowcode/page-delivery/runtime-read
 * 职责：在正式页面实例内读取工具文件及发布证明。
 * 边界：只使用本次调用的正式来源，读取发布证明不能代替数据访问许可。
 * AI用途：排查页面版本、场景引用和工具文件不一致的原因。
 */
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimePagePublicationResolution } from '@spark-appworks/spark-app'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject } from '../data-space/runtime'
import { lowcodeApi } from '../lowcode-http'
import { readPageToolFileText } from './page-tool-file-operations'

export async function readLowcodePageFiles(input: readonly ProjectModel.PageFileReadCommand[]): Promise<string[]> {
  // 场景装配会让出执行权，校验和派发必须沿用同一组文件身份及原顺序。
  const commands = input.map(({projectId, pageId, fileName, versionId}) => ({
    projectId, pageId, fileName, ...(versionId === undefined ? {} : {versionId}),
  }))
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

/** 记录文件对象和登录代次，保留原导航指针供精确回读。 */
export function capturePublicationManifestFile(versions: ReturnType<typeof ProjectModel.parsePageToolPublicationVersions>):
NonNullable<RuntimePagePublicationResolution['manifestFile']> {
  if (versions.manifest === null) throw new Error('PAGE_PUBLICATION_MANIFEST_MISSING: 缺少清单文件编号')
  return {version: versions.manifest, canonicalPublicationRef: ProjectModel.encodePageToolPublicationVersions(versions),
    authenticationIsCurrent: lowcodeApi.platform.captureAuthenticationScope()}
}
