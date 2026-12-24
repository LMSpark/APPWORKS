/**
 * @module @spark-appworks/spark-component:components/containers/layout/action/RendererButton/RendererButton.props
 * 职责：定义 RendererButton（r-button）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 container/layout-container 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 renderer button 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { DataViewKey } from '@spark-appworks/spark-data'
import type { SparkNodeProps } from '../../../../shared-types'
import type { ActionDescriptor, BuiltinActionName, HostCommandAction } from '../../../../../page/actions'

/** 声明按钮触发的动作和目标视图，可指定权限检查项、行标识字段及附加数据。 */
export type RButtonProps = SparkNodeProps & {
  /** 自定义业务点击回调；普通命令接收点击事件，集合行项动作在匹配所属DataView时接收原行作为首参，失效行不调用回调。显式绑定其它视图不采用外层行；无DataView的局部行项保留原行。 */
  onClick?: (...args: unknown[]) => unknown

  /**
   * 自定义业务动作所需的数据操作权限，读取绑定DataView的当次查询结果。
   * 省略时由内置action推导；不执行动作、不扩大授权。edit/delete/create-child按当前组件行作用域核验。
   * 批量保存或跨视图业务命令仍须由原责任方核对全部目标，不能用单行edit替代。
   */
  permAction?: 'create' | 'edit' | 'delete' | 'create-child'

  /** 业务禁用条件，与当次数据权限和内置动作状态共同生效；false不能覆盖权限拒绝。 */
  disabled?: boolean

  /**
   * CRUD 或页面动作名，由宿主内置 action runner 接管执行。
   * 新建申请、提交新单据等“创建一条新记录”的按钮优先使用 append-row，并用 dataViewKey 指向目标列表/待处理视图。
   * append-row/prompt-append 会读取按钮当前作用域行、appendPayload、inheritFields 和 inheritFieldMap。
   */
  action?: BuiltinActionName

  /**
   * 目标 DataViewKey；不写时使用按钮所在容器提供的数据视图。
   * append-row/patch/delete/refresh 等动作会优先作用于这个 DataView。
   * 完整格式：scenarioId@modelName@viewId（数据空间ID@模型名称@视图名称），由本次 PageRuntime 解析。
   */
  dataViewKey?: DataViewKey | undefined

  /**
   * 目标行主键字段名。
   * @default "id"
   */
  idField?: string

  /**
   * append-row/prompt-append 新行初始字段值。
   * 适合写入固定状态，例如 {"status":"pending"}。
   * @default {}
   */
  appendPayload?: Record<string, unknown>

  /**
   * append-row/prompt-append 从当前作用域行复制到新行的字段名。
   * 表单提交到待处理列表时，用它把 currentRow 中的申请人、日期、事由等字段复制到目标视图。
   * @default []
   */
  inheritFields?: string[]

  /**
   * append-row/prompt-append 从当前作用域行复制并重命名的字段映射。
   * key 是源字段，value 是新行目标字段。
   * @default {}
   */
  inheritFieldMap?: Record<string, string>

  /**
   * 新增成功后是否将新行设为目标视图 currentRow。
   * @default false
   */
  setCurrentRowOnSuccess?: boolean

  /**
   * patch-row/patch-current/patch-selected 的静态更新字段。
   * 用于批量写入固定值，例如 {"status":"approved"}。
   * @default {}
   */
  patch?: Record<string, unknown>

  /**
   * prompt/patch/set-field 使用的单字段名。
   * field/value 成对出现时，只更新一个字段。
   */
  field?: string

  /**
   * patch/set-field 使用的单字段值。
   * 与 field 配合使用。
   */
  value?: unknown

  /**
   * 当前内置动作成功后的链式动作。
   * 例如 append-row 成功后再 patch-current 清空草稿表单。
   */
  then?: ActionDescriptor

  /**
   * 操作成功后的提示文案。
   * @default ""
   */
  successMessage?: string

  /** 当前页面宿主已登记的命令名。命令就绪仍须由宿主和业务执行方核验。 */
  command?: string
  /** 传给 host-command 的静态值或输入声明。{$route:"key",parse:"json",optional:true} 仅允许省略不存在的键。 */
  input?: unknown
  /** 在原命令结果上按路径调用的方法。页面失效或方法不存在时停止交接。 */
  resultMethod?: HostCommandAction['resultMethod']
  /** 按声明顺序解析的结果方法参数，与命令输入共用本次路由、页面和行上下文。 */
  methodArgs?: HostCommandAction['methodArgs']
  /** 命令派发前收集输入，message 必填，title 可选。取消时不派发，确认值由 {$prompt:true} 引用。 */
  prompt?: HostCommandAction['prompt']
  /** host-command 结果可选写入的完整 DataViewKey。 */
  resultDataViewKey?: DataViewKey | undefined
  /** host-command 结果写入 DataView 前读取的点号路径。 */
  resultPath?: string
  /** host-command 成功后以只读 Alert 展示 JSON；值为空时不展示结果。 */
  resultAlertTitle?: string
  /** resultAlertTitle 展示的结果点号路径。 */
  resultAlertPath?: string

  /**
   * 操作失败后的提示文案。
   * @default ""
   */
  failureMessage?: string

  /**
   * 数据源为空或目标行不存在时的提示文案。
   * @default ""
   */
  emptyMessage?: string

  /**
   * 运行时异常时的提示文案。
   * @default ""
   */
  errorMessage?: string

  /**
   * 表单校验失败时的提示文案。
   * @default ""
   */
  validateMessage?: string

  /**
   * 操作前确认文案；空字符串表示跳过确认。
   * @default ""
   */
  confirmMessage?: string

  /**
   * 操作前确认标题。
   * @default ""
   */
  confirmTitle?: string

  /**
   * 操作前确认类型。
   * 由 UI 消息组件解释，常见值为 warning、info、success、error。
   * @default "warning"
   */
  confirmType?: string

  /**
   * 静默模式；成功/失败提示不展示。
   * @default false
   */
  silent?: boolean

  /**
   * 当前行字段值匹配此对象时禁用按钮。
   * 常用于 status 等字段控制操作可用性。
   * @default {}
   */
  disabledWhenRow?: Record<string, unknown>

  /** 所列查询键均须有非空单值，重复参数不能确定目标。键列表为空时不限制。 */
  routeQueryRequired?: string[]
  /** 所列查询键至少一项有非空单值，重复参数不计入。未配置时不限制。 */
  routeQueryAny?: string[]
  /** 仅在路由查询不含所列任一键时显示。显式空值也算存在，适用于区分新办与原请求回查。 */
  routeQueryAbsent?: string[]
  /** 路由查询中的指定键必须严格匹配，显示前不做类型转换。 */
  routeQueryMatches?: Record<string, unknown>

  /**
   * 样式模板名。
   * 常见值如 primary、toolbar-danger、icon-add。
   */
  template?: string

  /**
   * 按钮文本。
   * @default ""
   */
  label?: string

  /**
   * 按钮类型。
   * 传给底层按钮组件的视觉类型。
   */
  buttonType?: string

  /**
   * 按钮尺寸。
   * Element Plus 按钮尺寸只允许 default、small、large。
   * @default "default"
   */
  buttonSize?: string

  /**
   * 是否朴素按钮。
   * @default false
   */
  plain?: boolean

  /**
   * 是否文本按钮。
   * @default false
   */
  text?: boolean

  /**
   * 文本按钮是否显示背景。
   * @default false
   */
  bg?: boolean

  /**
   * 是否链接风格。
   * @default false
   */
  link?: boolean

  /**
   * 是否圆角。
   * @default false
   */
  round?: boolean

  /**
   * 是否圆形按钮。
   * @default false
   */
  circle?: boolean

  /**
   * 是否加载中。
   * @default false
   */
  loading?: boolean

  /**
   * 图标名称。
   * 使用当前图标注册表中的图标名。
   */
  icon?: string

  /**
   * 中文按钮文案是否自动插空格。
   * @default false
   */
  autoInsertSpace?: boolean

  /**
   * 自定义颜色。
   * 传给底层按钮组件的颜色值。
   */
  color?: string

  /**
   * 是否使用深色主题。
   * @default false
   */
  dark?: boolean
}
