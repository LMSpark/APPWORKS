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

export type OrganizationRecordEditorProps = Readonly<{
  dataViewKey: string
  recordId: string | number
  spec: OrganizationRecordEditorSpec
  /** 核对当前详情、原查询及其来源范围。 */
  assertEntry: () => void
}>
