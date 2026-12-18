/**
 * @module app:views/features/organization/master-directory/ui/hr-record-maintenance
 * 职责：声明部门排序、人员档案及任职维护的字段规则和回读条件。
 * 边界：不加载目录或派发保存，任职的人员、机构与岗位须保持原引用。
 * AI用途：根据原模型选择编辑规范，部门排序按整数文本校验并保留精度。
 */
/** 人力资源原档案入口的模型、字段及保存回读文案。 */
import type {OrganizationRecordEditorSpec} from './organization-record-editor.props'

/** 整数文本保留数据库 bigint 精度，沿用部门表单的 16 字符限制。 */
function normalizeDepartmentOrder(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : ''
  if (text.length > 16 || !/^[+-]?\d+$/u.test(text)) return undefined
  return BigInt(text).toString()
}

export const departmentOrderEditor: OrganizationRecordEditorSpec = {
  title: '调整部门排序', recordName: '原部门排序', modelName: 'Base_DepartInfo', viewId: 'byId', primaryKey: 'rowid',
  fields: [{name: 'DepCode', label: '部门排序', placeholder: '输入整数排序', control: 'text', maxLength: 16,
    showInList: true, normalize: normalizeDepartmentOrder, invalidValueMessage: '请输入有效的整数排序'}],
  saveLabel: '保存部门排序', readbackLabel: '核对部门排序', readbackFailure: '排序已保存，原部门回读未完成', cancelLabel: '取消',
}

/** 任职行键不变时人员、机构或岗位仍可能被替换；详情和回读都须匹配列表原关系。 */
export function appointmentIdentity(row: Readonly<Record<string, unknown>>): Record<string, string> {
  const conditions: Record<string, string> = {}
  for (const field of ['UserID', 'DepID', 'JobID']) {
    const value = row[field]
    if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw Error('任职缺少有效的人员、机构或岗位编号')
    conditions[field] = value
  }
  return conditions
}

export const appointmentRecordEditor = (viewId: string): OrganizationRecordEditorSpec => ({
  title: '任职详情', recordName: '原任职', modelName: 'Base_User_DJ', viewId, primaryKey: 'rowid',
  identifiers: [{name: 'UserName', label: '登记人员'}, {name: 'DepName', label: '登记机构'}, {name: 'JobName', label: '登记岗位'}],
  fields: [
    {name: 'JobRespon', label: '任职职责', placeholder: '填写任职职责', control: 'textarea', maxLength: 200, invalidValueMessage: '任职职责最多填写 200 个字符'},
    {name: 'Memo', label: '备注', placeholder: '填写任职备注', control: 'textarea', maxLength: 255, invalidValueMessage: '备注最多填写 255 个字符'},
  ],
  saveLabel: '保存任职', readbackLabel: '核对原任职', readbackFailure: '任职已保存，原记录回读未完成',
  verifiedStatus: '已保存并核对原任职',
})

/** 4119 的原档案 ID 用于资料维护，业务人员编号仍由任职读取消费。 */
export const personnelProfileEditor: OrganizationRecordEditorSpec = {
  title: '编辑人员资料', recordName: '原人员档案', modelName: 'Base_UserInfo', viewId: 'byId', primaryKey: 'ID',
  fields: [
    {name: 'Address', label: '通讯地址', placeholder: '填写通讯地址', control: 'textarea'},
    {name: 'memo', label: '档案备注', placeholder: '填写档案备注', control: 'textarea'},
  ],
  saveLabel: '保存人员资料', readbackLabel: '核对人员资料', readbackFailure: '人员资料已保存，原档案回读未完成', cancelLabel: '取消',
}
