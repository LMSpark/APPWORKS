import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/organization/master-directory/ui/organization-record-editor.props
 * 职责：声明组织记录编辑器的字段限制、提交提示和原入口参数。
 * 边界：编辑器只接收已登记字段与原记录引用，资格仍由当前查询提供。
 * AI用途：按原记录配置允许修改的字段及校验规则，保留入口有效性检查。
 */
/** 原组织记录编辑仅允许提交登记的变更字段。 */
export type OrganizationRecordEditField = Readonly<{
  /** 原始记录中读取或写入的字段名称。 */
  name: string
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
  /** 尚未输入内容时显示的提示。 */
  placeholder: string
  /** 按字段值选择的编辑控件。 */
  control: 'text' | 'textarea'
  /** 输入允许的最大字符数。 */
  maxLength?: number
  /** 控制该字段是否进入列表展示。 */
  showInList?: true
  /** 按字段要求整理输入值。 */
  normalize?: (value: unknown) => string | undefined
  /** 输入未满足约束时显示的原因。 */
  invalidValueMessage?: string
}>

/** 各入口独立声明原模型、视图、主键和读回反馈。 */
export type OrganizationRecordEditorSpec = Readonly<{
  /** 展示本次操作对象的标题。 */
  title: string
  /** 用于编辑和回读提示的对象名称。 */
  recordName: string
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
  /** 在目标表内精确定位命名视图。 */
  viewId: string
  /** 按记录合同定位目标的主键字段。 */
  primaryKey: string
  /** 限定当前配置或核验所涉及的字段。 */
  fields: readonly OrganizationRecordEditField[]
  /** 定位原组织记录需要保留的身份字段。 */
  identifiers?: ReadonlyArray<Readonly<{name: string; label: string}>>
  /** 确认保存时显示的动作文字。 */
  saveLabel: string
  /** 核对原提交时显示的提示。 */
  readbackLabel: string
  /** 已提交但未完成回读时展示的提示。 */
  readbackFailure: string
  /** 按原键核验成功后显示的状态。 */
  verifiedStatus?: string
  /** 放弃本地编辑的操作文字。 */
  cancelLabel?: string
}>

/** 固定组织记录原视图、记录键、可修改字段规范和原入口检查。 */
export type OrganizationRecordEditorProps = Readonly<{
  /** 在本次页面调用内定位已声明视图的绑定地址。 */
  dataViewKey: DataViewKey
  /** 当前编辑记录的正式标识。 */
  recordId: string | number
  /** 按业务对象声明的编辑与验证约束。 */
  spec: OrganizationRecordEditorSpec
  /** 核对当前详情、原查询及其来源范围。 */
  assertEntry: () => void
}>
