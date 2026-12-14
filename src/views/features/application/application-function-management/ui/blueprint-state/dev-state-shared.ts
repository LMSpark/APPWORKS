import type * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import { getSystemScenarioResource } from '@/registries/system-scenario-registry'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { ProjectWorkspaceScope } from '@/platform-adapters/project/project-shell'
import type { BlueprintOwnerLease } from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'
import type { PageFileBatchCheck } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import type { PageToolFileCreation } from '@/platform-adapters/page-delivery/page-tool-file-operations'

export const PAGE_FILE_TABLE = 'ProjectToolFile'

export const DATA_SPACE_CATALOG_SCENARIO_ID = getSystemScenarioResource('dataSpaceCatalog').scenarioId

/** 蓝图节点阶段字典与用户目录所在空间；在蓝图运行实例中声明为按需装配。 */
export const BLUEPRINT_NODE_STATUS_SCENARIO_ID = 'FB291E325272007AEED8921C28B93CFD'
/** 蓝图节点负责人候选的应用成员关系空间；在蓝图运行实例中声明为按需装配。 */
export const BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID = '0C70F74793F9E858B71E0DBDEC784D57'
/** 维度来源绑定与映射所在的仓库内置空间；用户应用不持有其配置文件，按需从仓库配置装配。 */
export const BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID = getSystemScenarioResource('dimensionDesign').scenarioId
/** 正式维度结果台账空间；维度来源保存前核验受保护字段引用，按需从仓库配置装配。 */
export const BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID = getSystemScenarioResource('dimensionLedger').scenarioId
export const BLUEPRINT_REPOSITORY_SCENARIOS = new Map([
  [BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID, getSystemScenarioResource('dimensionDesign')],
  [BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID, getSystemScenarioResource('dimensionLedger')],
])
export const BLUEPRINT_OPTION_SCENARIO_IDS: readonly string[] = [
  BLUEPRINT_NODE_STATUS_SCENARIO_ID,
  BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID,
  BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID,
  BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID,
]

/** Status Message 的语义模型。 */
export type StatusMessage = {
  /** 展示文本。 */
  text: string
  /** 类型标识。 */
  type: 'success' | 'warning' | 'error' | 'info'
  /** time 字段。 */
  time: string
}

/** Dev Context Config 的配置结构。 */
export type DevContextConfig = {
  /** 占位提示文本。 */
  placeholder: string
  /** default Value 字段。 */
  defaultValue: string
  /** param Name 名称。 */
  paramName: string
}

/** DataView-backed page areas register the same dirty/save owner with the 蓝图 shell. */
export type ExternalDataViewSession = Readonly<{
  isDirty: () => boolean
  hasUnconfirmedSave?: () => boolean
  save: (fileBatch?: PageFileBatchCheck) => Promise<void>
  prepareContextChange?: () => () => void
  moveBlueprintNode?: (nodeId: string, parentId: string | null, index: number) => Promise<void>
  moveBlueprintNodeRelative?: (command: Readonly<{ nodeId: string; targetNodeId: string; position: 'before' | 'after' | 'inner' }>) => Promise<void>
  treeProjection?: () => ProjectBlueprintDomain.ProjectBlueprintTreeData
  hasTreeProjection?: () => boolean
  childCreateActionState?: (parentNodeId: string) => 'enabled' | 'hidden' | 'disabled' | 'unknown'
}>

export type PendingPageBindingCreate = {
  kind: 'binding'
  pageId: string
  parentId: string
  nodeId: string
  projectId: string
  title: string
  icon: string
  fileCreation: PageToolFileCreation
  stage: 'files' | 'blueprint' | 'submitting' | 'verify' | 'rejected' | 'compensate' | 'done'
}
export type PendingChildPageCreate = {
  kind: 'child'
  pageId: string
  parentId: string
  nodeId: string
  projectId: string
  childInput: Record<string, unknown>
  fileCreation: PageToolFileCreation
  stage: 'files' | 'blueprint' | 'compensate' | 'done'
}
export type PendingPageOperation = PendingPageBindingCreate | PendingChildPageCreate
export type PendingMountedPageDelete = {
  pageId: string
  customPath: string
  nodeId: string
  projectId: string
  parentNodeId: string
  title: string
  stage: 'blueprint' | 'files'
}

/** 停放在租约上的页面文件绑定。取得租约的工作区写入，续接的工作区读回。 */
export class BlueprintLeaseAttachment {
  pendingMountedPageDelete: PendingMountedPageDelete | undefined = undefined
  pendingPageBindingCreate: PendingPageOperation | undefined = undefined
}

export function createLiveTargetProxy<T extends object>(readTarget: () => T): T {
  const initial = readTarget()
  return new Proxy(initial, {
    get(_target, property) {
      const target = readTarget()
      const value: unknown = Reflect.get(target, property, target)
      if (typeof value !== 'function') return value
      const boundValue: unknown = value.bind(target)
      return boundValue
    },
    set(_target, property, value) {
      return Reflect.set(readTarget(), property, value)
    },
    deleteProperty(_target, property) {
      return Reflect.deleteProperty(readTarget(), property)
    },
    has(_target, property) {
      return property in readTarget()
    },
    ownKeys() {
      return Reflect.ownKeys(readTarget())
    },
    getOwnPropertyDescriptor(_target, property) {
      const descriptor = Reflect.getOwnPropertyDescriptor(readTarget(), property)
      if (!descriptor) return undefined
      return { ...descriptor, configurable: true }
    },
  })
}

export function blueprintLeaseAttachment(lease: BlueprintOwnerLease): BlueprintLeaseAttachment {
  if (!(lease.attachment instanceof BlueprintLeaseAttachment)) throw new Error('DEV_SYSTEM_OWNER_IDENTITY: parked owner 不属于当前项目或运行时')
  return lease.attachment
}

export function captureOwnerBundleOperation(bundle: BlueprintOwnerLease): () => void {
  return BlueprintWorkspaceDataView.captureOwnerLeaseOperation(bundle)
}

export function devSystemOwnerKey(scope: ProjectWorkspaceScope): string {
  return scope.projectId
}