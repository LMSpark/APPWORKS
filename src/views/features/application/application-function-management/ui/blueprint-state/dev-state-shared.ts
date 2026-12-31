/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-shared
 * 职责：汇集蓝图场景登记、工作区代理和租约中暂存的页面操作。
 * 边界：未完成的创建或删除按原项目、节点和文件阶段续办。
 * AI用途：区分已有节点挂载和新增子页，先核对原阶段再决定能否继续。
 */
import { ref } from 'vue'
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

/** 蓝图工作区向用户展示的一条带类型和时间的操作反馈。 */
export type StatusMessage = {
  /** 展示文本。 */
  text: string
  /** 类型标识。 */
  type: 'success' | 'warning' | 'error' | 'info'
  /** 开发工作台展示这条状态消息的时间。 */
  time: string
}

/** 每个工作区独立维护最近八十条操作反馈，最新一条始终在首位。 */
export function createWorkspaceStatus() {
  const statusMessages = ref<StatusMessage[]>([])
  function addStatus(text: string, type: StatusMessage['type'] = 'info'): void {
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
    statusMessages.value.unshift({ text, type, time })
    if (statusMessages.value.length > 80) {
      statusMessages.value = statusMessages.value.slice(0, 80)
    }
  }
  return { statusMessages, addStatus }
}

/** 指定开发上下文的参数名、输入占位提示和默认值。 */
export type DevContextConfig = {
  /** 占位提示文本。 */
  placeholder: string
  /** 未传入上下文参数时采用的配置值。 */
  defaultValue: string
  /** 读取开发上下文参数时使用的名称。 */
  paramName: string
}

/** DataView-backed page areas register the same dirty/save owner with the 蓝图 shell. */
export type ExternalDataViewSession = Readonly<{
  /** 核对当前内容是否偏离已确认的基线。 */
  isDirty: () => boolean
  /** 检查当前是否还有结果未知的写入。 */
  hasUnconfirmedSave?: () => boolean
  /** 提交当前范围已捕获的编辑内容。 */
  save: (fileBatch?: PageFileBatchCheck) => Promise<void>
  /** 切换工作区前检查草稿和未决请求。 */
  prepareContextChange?: () => () => void
  /** 将蓝图节点移到指定父级与位置。 */
  moveBlueprintNode?: (nodeId: string, parentId: string | null, index: number) => Promise<void>
  /** 按目标节点的相对位置调整层级或顺序。 */
  moveBlueprintNodeRelative?: (command: Readonly<{ nodeId: string; targetNodeId: string; position: 'before' | 'after' | 'inner' }>) => Promise<void>
  /** 从原查询投影的蓝图树数据。 */
  treeProjection?: () => ProjectBlueprintDomain.ProjectBlueprintTreeData
  /** 核对当前结果是否包含构树所需信息。 */
  hasTreeProjection?: () => boolean
  /** 依据原父行的查询许可判断新增子项是否可用。 */
  childCreateActionState?: (parentNodeId: string) => 'enabled' | 'hidden' | 'disabled' | 'unknown'
}>

/** 记录为已有节点创建工具时的目标、文件创建进度和待核验的绑定阶段。 */
export type PendingPageBindingCreate = {
  /** 区分待处理的蓝图节点或创建步骤。 */
  kind: 'binding'
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 定位新增或移动操作的目标父节点。 */
  parentId: string
  /** 在应用蓝图中定位目标节点。 */
  nodeId: string
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 当前节点的展示标题。 */
  title: string
  /** 节点导航使用的图标。 */
  icon: string
  /** 跟踪新页面工具所需文件的创建结果。 */
  fileCreation: PageToolFileCreation
  /** 标明本次子页建档进行到哪一步。 */
  stage: 'files' | 'blueprint' | 'submitting' | 'verify' | 'rejected' | 'compensate' | 'done'
}
/** 记录新子页的父节点、子节点输入及文件创建与补偿阶段。 */
export type PendingChildPageCreate = {
  /** 区分待处理的蓝图节点或创建步骤。 */
  kind: 'child'
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 定位新增或移动操作的目标父节点。 */
  parentId: string
  /** 在应用蓝图中定位目标节点。 */
  nodeId: string
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 创建子节点时捕获的原输入。 */
  childInput: Record<string, unknown>
  /** 跟踪新页面工具所需文件的创建结果。 */
  fileCreation: PageToolFileCreation
  /** 标明本次子页建档进行到哪一步。 */
  stage: 'files' | 'blueprint' | 'compensate' | 'done'
}
/** 按创建方式区分原节点绑定与新增子页，续办时保留各自的阶段。 */
export type PendingPageOperation = PendingPageBindingCreate | PendingChildPageCreate
/** 保存待删除挂载页的原路径、父节点和目标，区分蓝图移除与文件清理。 */
export type PendingMountedPageDelete = {
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 工具文件相对应用资源目录的位置。 */
  customPath: string
  /** 在应用蓝图中定位目标节点。 */
  nodeId: string
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 标识所属树结构中的直接父级。 */
  parentNodeId: string
  /** 当前节点的展示标题。 */
  title: string
  /** 标明本次子页建档进行到哪一步。 */
  stage: 'blueprint' | 'files'
}

/** 停放在租约上的页面文件绑定。取得租约的工作区写入，续接的工作区读回。 */
export class BlueprintLeaseAttachment {
  /** 尚待核验的已挂载页面删除记录。 */
  pendingMountedPageDelete: PendingMountedPageDelete | undefined = undefined
  /** 保留尚待确认的页面绑定创建尝试。 */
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