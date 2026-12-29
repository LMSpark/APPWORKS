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
  /** 决定导航上下文选项的来源与传参方式。 */
  config: NavigationContextConfig
  /** 在所属蓝图或系统登记中定位入口节点。 */
  nodeId: string
  /** 当前选中的上下文值。 */
  selected: string | number | null
  /** 当前导航节点可选择的上下文项。 */
  items: ContextItem[]
  /** 标记上下文候选是否仍在装载。 */
  loading: boolean
  /** 上下文读取失败时保留的错误信息。 */
  error: string | null
}

/** 单个运行入口，包含展示、子项、路径或跨项目引用。隐藏与禁用状态只影响入口。 */
export type RuntimeNavigationItem = {
  /** 用于匹配导航节点的稳定标识。 */
  id: string
  /** 应用壳展示入口或页面时使用的标题。 */
  title: string
  /** 向用户解释该入口的用途。 */
  description?: string
  /** 应用壳展示时使用的图标。 */
  icon?: string
  /** 区分导航目录、页面或其他入口。 */
  itemKind?: RuntimeNavigationItemKind
  /** 下级导航在应用壳中的布局位置。 */
  childPlacement?: NavigationPlacement
  /** 节点声明的上下文来源或候选项。 */
  context?: string | readonly ContextItem[] | NavigationContextConfig
  /** 同级导航项的排序值。 */
  order?: number
  /** 控制入口在菜单中的可见性，不据此推断权限。 */
  hidden?: boolean
  /** 标记入口在当前界面是否禁用。 */
  disabled?: boolean
  /** 是否在该项之后显示分隔线。 */
  dividerAfter?: boolean
  /** 用于确定入口如何消费正式权限结果。 */
  permissionMode?: PermissionMode
  /** 按导航层级组织的直接子项。 */
  children?: RuntimeNavigationItem[]
  /** 页面在所属执行域内的路由路径。 */
  path?: string
  /** 由本人正式菜单和蓝图共同产生。此标记仅选择复核路径，不授予权限。 */
  blueprintEntry?: true
  /** 蓝图节点所关联的场景标识。 */
  blueprintScenarioId?: string
  /** 显式指定配置工具所属应用与页面标识。 */
  tool?: Readonly<{ projectId: string; pageId: string }>
  /** 链接在应用壳或浏览器中的打开方式。 */
  linkTarget?: NavigationLinkTarget
  /** 命中导航项后转向的路由目标。 */
  redirect?: string
  /** 引用的原始导航节点标识。 */
  refId?: string
  /** 引用目标在原导航中的路径。 */
  refPath?: string
  /** 被引用入口所属的应用标识。 */
  refProjectId?: string
  /** 标明原导航引用已无法解析。 */
  refBroken?: boolean
}

/** 当前应用壳的导航根，组织入口、根布局与可选首页路径。 */
export type RuntimeNavigation = {
  /** 标识本组运行时导航。 */
  id?: string
  /** 本次路由或页面实际所属的应用标识。 */
  projectId?: string
  /** 应用壳展示入口或页面时使用的标题。 */
  title: string
  /** 下级导航在应用壳中的布局位置。 */
  childPlacement: NavigationRootPlacement
  /** 已投影到运行时的导航入口集合。 */
  items: RuntimeNavigationItem[]
  /** 进入该应用时使用的首页路径。 */
  homePath?: string
}

/** 按页头、侧栏、工具栏和用户菜单分组的入口集合，保留原节点身份。 */
export type RuntimeNavigationRegionItems = {
  /** 顶部区域承载的导航项。 */
  header: RuntimeNavigationItem[]
  /** 侧栏中的层级导航项。 */
  sidebar: RuntimeNavigationItem[]
  /** 工具栏可用的入口集合。 */
  toolbar: RuntimeNavigationItem[]
  /** 用户菜单中的入口集合。 */
  userMenu: RuntimeNavigationItem[]
}

/** 各导航区域的显示开关，仅控制区域展示，不改变入口授权结果。 */
export type RuntimeNavigationRegionVisibility = Readonly<{
  /** 是否展示顶部导航区。 */
  header: boolean
  /** 是否显示侧栏。 */
  sidebar: boolean
  /** 是否显示页面工具栏。 */
  toolbar: boolean
  /** 是否开放用户菜单的显示区域。 */
  userMenu: boolean
}>
