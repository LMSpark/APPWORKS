/**
 * @module app:views/features/system/data-recovery/ui/recovery-business-readback
 * 职责：登记确认后按原业务键独立回读当前表全部数据中的同一行。
 * 边界：不改写恢复登记，不把登记状态当作业务行已恢复或已重新删除。
 * AI用途：区分已确认存在、已确认不存在、主键当前不可读、结果不完整和查询失败。
 */
import {withQueryView, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 本次业务回读固定的原键、表库范围和期望可见性。 */
export type BusinessRowProof = Readonly<{
  /** 原软删除行或登记上的业务主键。 */
  dataId: string | number
  /** 恢复当时所选物理表名。 */
  tableName: string
  /** 恢复当时所选数据库标识。 */
  dbId: string
  /** 恢复后原键须仍可见；撤销后原键须离开全部数据。 */
  expect: 'present' | 'absent'
}>

function validIdentity(raw: unknown): raw is string | number {
  if (typeof raw === 'number') return Number.isFinite(raw)
  return typeof raw === 'string' && raw.length > 0 && raw.trim() === raw
}

function sameBusinessKey(left: unknown, right: unknown): boolean {
  if (!validIdentity(left) || !validIdentity(right)) return false
  return left === right || String(left) === String(right)
}

function readablePrimaryKey(probe: DataView, row: DataRow, field: string): boolean {
  return probe.fieldAccess(row, field).read === 'visible'
    && validIdentity(probe.getPkKey(row)) && validIdentity(row[field])
}

/** 独立查询全部数据，不沿用当前标签页已加载的行。 */
export function businessRowReader(business: DataView, proof: BusinessRowProof) {
  if (business.tableName !== '获取表数据' || !validIdentity(proof.dataId)
    || proof.tableName.length === 0 || proof.tableName.trim() !== proof.tableName
    || proof.dbId.length === 0 || proof.dbId.trim() !== proof.dbId) {
    throw new Error('原业务行回读缺少正式表、库或业务键')
  }
  const {dataId, tableName, dbId, expect} = proof
  return async (assertCurrent: () => void): Promise<void> => {
    assertCurrent()
    await withQueryView(business, 'recoveryBusinessRow', async probe => {
      probe.queryContext = {...business.queryContext, TbName: tableName, DbId: dbId}
      probe.queryConfig = {...probe.queryConfig, cacheType: 'none'}
      probe.filterExpression = undefined
      delete probe.sortExpression
      const result = await probe.requestRefresh({defer: false})
      assertCurrent()
      if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error('原业务行读取失败')
      if (!probe.isCompleteResult()) throw Error('原业务行读取未完成')
      const [field] = probe.effectivePkFields
      if (!field || probe.effectivePkFields.length !== 1) throw Error('原业务行缺少单列正式主键')
      if (probe.rows.some(row => !readablePrimaryKey(probe, row, field))) {
        throw Error('原业务行主键当前不可读，无法核验')
      }
      const matches = probe.rows.filter(row => sameBusinessKey(probe.getPkKey(row), dataId)
        && sameBusinessKey(row[field], dataId))
      switch (expect) {
        case 'present': {
          const row = matches[0]
          if (matches.length !== 1 || !row) throw Error('未读到原业务行的唯一记录')
          probe.captureReadRow(row, [field])()
          return
        }
        case 'absent':
          if (matches.length !== 0) throw Error('原业务行仍出现在全部数据中')
          return
        default: {
          const exhaustive: never = expect
          throw Error(`原业务行回读期望无效：${String(exhaustive)}`)
        }
      }
    })
  }
}
