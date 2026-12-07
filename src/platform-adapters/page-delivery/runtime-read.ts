/**
 * @module app:lowcode/page-delivery/runtime-read
 * 职责：在正式页面实例范围内读取工具文件与已发布证明。
 */
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimePagePublicationResolution } from '@spark-appworks/spark-app'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { loadLowcodeRuntimeScenario, readLowcodeExecutionProject, readLowcodeSavedBlueprintNode } from '../data-space/runtime'
import { lowcodeApi } from '../lowcode-http'
import { createPageToolFilesIo, toolFilePath } from './file-transport'
import { readPageToolFileText } from './page-tool-file-operations'
import { parsePageToolPublicationManifest, type PageToolPublicationManifest } from './page-tool-publication'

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

/** 记录文件对象和登录代次，保留原导航指针供精确回读。 */
export function capturePublicationManifestFile(versions: ReturnType<typeof ProjectModel.parsePageToolPublicationVersions>):
NonNullable<RuntimePagePublicationResolution['manifestFile']> {
  if (versions.manifest === null) throw new Error('PAGE_PUBLICATION_MANIFEST_MISSING: 缺少清单文件编号')
  return {version: versions.manifest, canonicalPublicationRef: ProjectModel.encodePageToolPublicationVersions(versions),
    authenticationIsCurrent: lowcodeApi.platform.captureAuthenticationScope()}
}

export async function resolveLowcodePagePublication(command: Readonly<{
  projectId: string
  pageId: string
  nodeId?: string
  scenarioIds: readonly string[]
}>): Promise<(RuntimePagePublicationResolution & Readonly<{manifest: PageToolPublicationManifest}>) | undefined> {
  const execution = readLowcodeExecutionProject()
  if (execution.projectId !== command.projectId) {
    throw new Error('PAGE_PUBLICATION_SCOPE_STALE: 发布解析所属应用已失效')
  }
  execution.assertCurrent()
  if (!command.nodeId) return undefined
  const record = await readLowcodeSavedBlueprintNode({
    projectId: command.projectId, nodeId: command.nodeId,
    assertCurrent: execution.assertCurrent, includePublication: true,
  })
  execution.assertCurrent()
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
  return {publicationRef: versionId, manifest, manifestFile: capturePublicationManifestFile(versions), assertCurrent: execution.assertCurrent}
}
