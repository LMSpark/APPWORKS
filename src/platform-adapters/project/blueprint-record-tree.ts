/**
 * @module app:lowcode/project/blueprint-record-tree
 * 职责：从正式蓝图记录投影工作区树，并复用根与排序规则。
 */
import type * as ProjectModel from '@spark-appworks/spark-project-model'
import { lowcodeApi, lowcodeBlueprintRecords } from '../lowcode-http'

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

export async function readLowcodeProjectBlueprintEditorTree(projectId: string): Promise<ProjectModel.ProjectBlueprintTreeData> {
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
