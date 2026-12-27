/**
 * @module app:platform-adapters/resources/structured-config/dimension-source/binding-readback
 * 职责：在提交前捕获来源绑定、映射与集合的原键和字段，确认回执后逐项回读。
 * 边界：要求原查询完整、子项归属一致，有活动台账结果时需核对实际生效版本。
 * AI用途：检查绑定保存时同时核对主行、映射、集合及其父项视图。
 */
import {DimensionSourceCollections, DimensionSourceMappings} from '@spark-appworks/spark-reference-data'
import type {DataView} from '@spark-appworks/spark-data'
import {assertSourceRow, captureSourceReadScope, captureSourceRow, readCompleteSourceView, type ExpectedSourceRow} from './source-readback'
import {formalBit, liveIds, type FieldKind, type Id} from './view-support'

/** 原绑定键、绑定及子项视图和可选台账检查，供提交前捕获与确认后核验。 */
type ReadbackInput = Readonly<{
  /** 按原提交的正式键、编码及定义版本再读本次新选择或启用的引用。 */
  readDefinitions: (()=>Promise<void>) | undefined
  /** 核对来源配置是否已进入对应台账。 */
  checkLedger: ((id: string, assertCurrent: () => void) => Promise<boolean>) | undefined
  /** 提交前参与校验的原绑定身份、版本和生效范围，回读时仍须一致。 */
  headerFields: readonly string[]
  /** 把目标记录与正式来源关联的绑定声明。 */
  binding: DataView;
    /** 定位原始绑定关系的标识。 */
    bindingId: Id;
    /** 来源字段与投影字段的对应关系。 */
    mapping: DataView;
    /** 当前读取的维度集合声明。 */
    collection: DataView;
    /** 用于恢复上下级关系的父集合索引。 */
    collectionParents: DataView
}>

const KINDS: Readonly<Partial<Record<string, FieldKind>>> = {
  status: 'bit', payload_version: 'integer', binding_version: 'integer', sort_no: 'integer', version_no: 'integer',
}

// 旧映射未指定必填标志时只接受原空值。显式的否与未指定不能互换。
function sameRequiredFlag(expected: unknown, actual: unknown): boolean {
  if (expected === null || expected === undefined) return Object.is(expected, actual)
  const flag = formalBit(expected)
  return flag !== undefined && flag === formalBit(actual)
}

function inspectChildren(view: DataView, expected: readonly ExpectedSourceRow[], bindingId: Id): void {
  if (view.rows.length !== expected.length) throw Error('回读的子项数与原来源绑定不一致')
  const byKey = new Map(view.rows.map(row => [view.getPkKey(row), row]))
  for (const child of expected) {
    const row = byKey.get(child.id)
    if (!row) throw Error('未能读回原来源绑定子项')
    view.captureReadRow(row, ['binding_id'])()
    if (String(row['binding_id']) !== String(bindingId)) throw Error('回读记录的绑定归属与本次提交不一致')
    assertSourceRow({view, row, expected: child, kinds: KINDS, compare: {required_flag: sameRequiredFlag}})
  }
}

/** 只保留原提交证明，回读过程中必须核对同一目标、字段与子项。 */
export function captureDimensionBindingReadback({binding, bindingId, headerFields, mapping, collection, collectionParents, checkLedger,readDefinitions}: ReadbackInput) {
  const header = captureSourceRow(binding, bindingId, headerFields)
  const mappings = liveIds(mapping).map(id => captureSourceRow(mapping, id, DimensionSourceMappings.fields))
  const collections = liveIds(collection).map(id => captureSourceRow(collection, id, DimensionSourceCollections.fields))
  const reads = [binding, mapping, collection, collectionParents].map(view => ({view, assertScope: captureSourceReadScope(view)}))
  return async (assertCurrent: () => void): Promise<void> => {
    const proofs: Array<() => void> = []
    for (const {view, assertScope} of reads) {
      proofs.push(await readCompleteSourceView(view, () => {assertCurrent(); assertScope()}))
    }
    if (checkLedger && await checkLedger(String(bindingId), assertCurrent)) {
      throw Error('台账已存在原绑定的活动结果，需核对引用与实际生效版本')
    }
    assertCurrent()
    await readDefinitions?.()
    assertCurrent()
    for (const prove of proofs) prove()
    const [row, duplicate] = binding.rows.filter(item => binding.getPkKey(item) === bindingId)
    if (!row || duplicate) throw Error('未能唯一读回原来源绑定')
    assertSourceRow({view: binding, row, expected: header, kinds: KINDS})
    inspectChildren(mapping, mappings, bindingId)
    inspectChildren(collection, collections, bindingId)
    // 编辑器接收绑定前按本次明细逐键核对父候选的显示字段和顺序。
  }
}
