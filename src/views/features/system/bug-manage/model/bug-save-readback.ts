/**
 * @module app:views/features/system/bug-manage/model/bug-save-readback
 * 职责：用独立查询核对原问题的处理人、状态和本次实际修改。
 * 边界：只读原模型，不改变列表或重发写入。
 * AI用途：区分保存回执、缺行、字段不可读和现态差异。
 */
import {withQueryView, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 只保留本次核对所需的标量，不持有处理人选项或行权限。 */
export type BugReadback = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView;
    /** 用于操作及回读本次原记录的正式行键。 */
    id: string | number;
    /** 按原行键回读本次缺陷修改。 */
    read: (assertOwner: () => void) => Promise<void>
  }>

/** 保存时固定问题键、查询范围及提交值。弹窗和目录分别提供当次存活检查。 */
export function captureBugReadback(view: DataView, target: DataRow, sameScope: () => boolean): BugReadback {
  const id = view.getPkKey(target)
  if (id === undefined || target['rowid'] !== id) throw Error('原 BUG 缺少正式问题键')
  const fields = [...new Set(['rowid','CompleteUserID','CompleteUserName','State',...Object.keys(view.getDirtyChanges(id))])]
  const expected = fields.map(field => ({field, value: target[field]}))
  const context = {...view.queryContext}
  const read: BugReadback['read'] = async assertOwner => {
    const assertCurrent = () => {
      assertOwner()
      if (!sameScope()) throw Error('原 BUG 查询范围已变化')
    }
    assertCurrent()
    await withQueryView(view, 'bugSaveReadback', async probe => {
      probe.queryContext = {...context}
      probe.queryConfig = {...probe.queryConfig, cacheType: 'none', fields}
      probe.filterExpression = {field: 'rowid', operator: 'eq', value: id}
      delete probe.sortExpression
      probe.page = 1
      probe.pageSize = 1
      const result = await probe.requestRefresh({defer: false}).catch(() => undefined)
      assertCurrent()
      if (!result?.success || result.refreshStatus !== 'read') throw Error('原 BUG 读取失败')
      const row = probe.rows[0]
      if (!row || !probe.isCompleteResult(1) || row['rowid'] !== id || probe.getPkKey(row) !== id) {
        throw Error('未读到原 BUG 的唯一记录')
      }
      try { probe.captureReadRow(row, fields)() } catch { throw Error('原 BUG 回读字段不可读') }
      if (expected.some(({field,value}) => !Object.hasOwn(row,field) || !Object.is(row[field],value))) {
        throw Error('原 BUG 回读与本次提交不一致')
      }
    })
    assertCurrent()
  }
  return {view, id, read}
}
