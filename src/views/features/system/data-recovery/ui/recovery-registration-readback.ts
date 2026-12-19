/**
 * @module app:views/features/system/data-recovery/ui/recovery-registration-readback
 * 职责：独立核对恢复登记的正式键、范围、原业务键及状态。
 * 边界：不继承已恢复列表的状态过滤，不以登记替代实际业务结果。
 * AI用途：定位撤销后列表缺行、原键改指与后置只读接续。
 */
import {withQueryView, type DataView, type DataSetSaveChangesViewResult} from '@spark-appworks/spark-data'

/** 只捕获该次登记的标量字段，新增与撤销分别按回执映射和原登记键定位。 */
export type RegistrationProof = Readonly<{
  /** 用于操作及回读本次原记录的正式行键。 */
  id: string | number
  /** 保留原登记查询的身份和访问范围。 */
  context: DataView['queryContext']
  /** 限定当前配置或核验所涉及的字段。 */
  fields: Readonly<{sys_id: unknown; db_id: unknown; table_id: unknown; data_id: unknown; status: 0 | 1}>
}>

/** 本次回读仅能使用原视图对应的唯一回执。 */
export function registrationReader(target: DataView, proof: RegistrationProof, receipt?: Readonly<DataSetSaveChangesViewResult>) {
  const mappings = receipt?.createdIdentities
  const id = proof.fields.status === 1 ? proof.id
    : mappings?.length === 1 && mappings[0]?.submittedId === proof.id ? mappings[0].savedId : undefined
  if (receipt?.tableName !== target.tableName || receipt.viewId !== target.viewId
    || id === undefined || (typeof id === 'number' ? !Number.isFinite(id) : id.length === 0 || id.trim() !== id)) return undefined
  const {context, fields: expected} = proof
  return async (assertCurrent: () => void): Promise<void> => {
    assertCurrent()
    await withQueryView(target, 'recoveryRegistration', async probe => {
      const fields = ['rowid', ...Object.keys(expected)]
      probe.queryContext = {...context}
      probe.filterExpression = {field: 'rowid', operator: 'eq', value: id}
      probe.queryConfig = {...probe.queryConfig, fields, cacheType: 'none'}
      probe.page = 1
      probe.pageSize = 1
      const result = await probe.requestRefresh({defer: false})
      assertCurrent()
      if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error('原登记读取失败')
      const row = probe.rows[0]
      if (!row || !probe.isCompleteResult(1) || row['rowid'] !== id || probe.getPkKey(row) !== id) {
        throw Error('未读到原登记的唯一记录')
      }
      probe.captureReadRow(row, fields)()
      if (Object.entries(expected).some(([key, value]) => !Object.hasOwn(row, key) || row[key] !== value)) {
        throw Error('原登记范围、业务键或状态不符')
      }
    })
  }
}
