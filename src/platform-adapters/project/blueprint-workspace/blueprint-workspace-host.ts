/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-host
 * 职责：声明蓝图工作区协作者从主类 BlueprintWorkspaceDataView 取得共享入口的窄宿主合同。
 * 边界：只暴露具名读取入口与逐项写入入口；不暴露 `#private` 字段本身，也不提供通用 setter。
 *
 * 共享私有状态的写入各只有一个窄方法：advanceRevision、setTreeQueryLoaded、clearNodeId。
 * 原先经 `this.` 调用公开成员的路径（load、save、hasUnconfirmedSave 等）仍经宿主闭包调用该公开成员，覆盖与间谍保持有效。
 * AI用途：增加协作逻辑时按职责选择所需的宿主合同，保持工作区状态由原持有者维护。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import type {ProjectBlueprintTreeData} from '@spark-appworks/spark-project-model'

/** 所有协作者共用的宿主：身份、生命周期与当前查询状态。 */
export type BlueprintWorkspaceHost = Readonly<{
  /** 蓝图 owner 的唯一 DataView；构造后不再替换。 */
  view: DataView
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 构造时已校验的项目身份；构造后不变。 */
  projectId: string
  /** 读取 `#nodeId`。 */
  currentNodeId: () => string
  /** 读取 `#revision`。 */
  currentRevision: () => number
  /** 写入 `#revision`：自增并返回新代次，使旧查询结果失效。 */
  advanceRevision: () => number
  /** 读取 `#treeQueryLoaded`。 */
  isTreeQueryLoaded: () => boolean
  /** 写入 `#treeQueryLoaded`。 */
  setTreeQueryLoaded: (loaded: boolean) => void
  /** 核对当前工作区仍有效。 */
  assertUsable: () => void
  /** 检查原查询与当前目标是否可写。 */
  assertWritable: () => void
  /** 继续处理前核对目标仍属于原调用。 */
  assertTarget: (revision: number, nodeId: string) => void
  /** 使当前行指针与所选节点保持一致。 */
  synchronizeCurrentRow: () => void
  /** 核对原查询是否实际返回指定字段。 */
  hasOutput: (field: string) => boolean
  /** 对应公开 `isBusy`。 */
  isBusy: () => boolean
  /** 对应公开 `dirty`。 */
  isDirty: () => boolean
  /** 对应公开 `hasUnconfirmedSave`。 */
  hasUnconfirmedSave: () => boolean
  /** 对应公开 `treeProjection()`。 */
  treeProjection: () => ProjectBlueprintTreeData
}>
