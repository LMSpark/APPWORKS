/**
 * @module app:views/features/organization/master-directory/ui/organization-record-editor.props
 * 职责：声明组织记录编辑器的字段限制、提交提示和原入口参数。
 * 边界：编辑器只接收已登记字段与原记录引用，资格仍由当前查询提供。
 * AI用途：按原记录配置允许修改的字段及校验规则，保留入口有效性检查。
 */
/** 原组织记录编辑仅允许提交登记的变更字段。 */
export type OrganizationRecordEditField = Readonly<{
  name: string
  label: string
  placeholder: string
  control: 'text' | 'textarea'
  maxLength?: number
  showInList?: true
  normalize?: (value: unknown) => string | undefined
  invalidValueMessage?: string
}>

/** 各入口独立声明原模型、视图、主键和读回反馈。 */
export type OrganizationRecordEditorSpec = Readonly<{
  title: string
  recordName: string
  modelName: string
  viewId: string
  primaryKey: string
  fields: readonly OrganizationRecordEditField[]
  identifiers?: ReadonlyArray<Readonly<{name: string; label: string}>>
  saveLabel: string
  readbackLabel: string
  readbackFailure: string
  verifiedStatus?: string
  cancelLabel?: string
}>

/** 固定组织记录原视图、记录键、可修改字段规范和原入口检查。 */
export type OrganizationRecordEditorProps = Readonly<{
  dataViewKey: string
  recordId: string | number
  spec: OrganizationRecordEditorSpec
  /** 核对当前详情、原查询及其来源范围。 */
  assertEntry: () => void
}>
