/**
 * @module @spark-appworks/spark-app:navigation/runtime-navigation
 * 职责：描述应用壳读取的运行导航、节点上下文和各区域可见性。
 * 边界：只传递已解析的运行入口，导航可见性不能授予数据权限。
 * AI用途：排查多节点共用页面时，先核对节点 ID 和目标，再检查区域布局。
 */
import type {
  ContextItem,
  NavigationContextConfig,
  NavigationLinkTarget,
  NavigationPlacement,
  NavigationRootPlacement,
  PermissionMode,
  RuntimeNavigationItemKind,
} from '@spark-appworks/spark-utils'

export const SYSTEM_PAGE_NAVIGATION_ID_QUERY = '__sparkNavigationId'
/**
 * 应用壳唯一可消费的运行导航合同。
 *
 * 它只表达后端授权后可见的菜单、路由和动作，不是项目蓝图的持久化形状。
 */
export type RuntimeNavigationContextState = {
  config: NavigationContextConfig
  nodeId: string
  selected: string | number | null
  items: ContextItem[]
  loading: boolean
  error: string | null
}

/** 单个运行入口，包含展示、子项、路径或跨项目引用。隐藏与禁用状态只影响入口。 */
export type RuntimeNavigationItem = {
  id: string
  title: string
  description?: string
  icon?: string
  itemKind?: RuntimeNavigationItemKind
  childPlacement?: NavigationPlacement
  context?: string | readonly ContextItem[] | NavigationContextConfig
  order?: number
  hidden?: boolean
  disabled?: boolean
  dividerAfter?: boolean
  permissionMode?: PermissionMode
  children?: RuntimeNavigationItem[]
  path?: string
  blueprintScenarioId?: string
  tool?: Readonly<{ projectId: string; pageId: string }>
  linkTarget?: NavigationLinkTarget
  redirect?: string
  refId?: string
  refPath?: string
  refProjectId?: string
  refBroken?: boolean
}

/** 当前应用壳的导航根，组织入口、根布局与可选首页路径。 */
export type RuntimeNavigation = {
  id?: string
  projectId?: string
  title: string
  childPlacement: NavigationRootPlacement
  items: RuntimeNavigationItem[]
  homePath?: string
}

/** 按页头、侧栏、工具栏和用户菜单分组的入口集合，保留原节点身份。 */
export type RuntimeNavigationRegionItems = {
  header: RuntimeNavigationItem[]
  sidebar: RuntimeNavigationItem[]
  toolbar: RuntimeNavigationItem[]
  userMenu: RuntimeNavigationItem[]
}

/** 各导航区域的显示开关，仅控制区域展示，不改变入口授权结果。 */
export type RuntimeNavigationRegionVisibility = Readonly<{
  header: boolean
  sidebar: boolean
  toolbar: boolean
  userMenu: boolean
}>
