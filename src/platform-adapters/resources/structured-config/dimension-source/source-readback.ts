/**
 * @module app:platform-adapters/resources/structured-config/dimension-source/source-readback
 * 职责：按提交前的查询范围、正式行键和已捕获字段核对维度来源配置。
 * 边界：只比较本次有权确认的字段，独立引用查询保留原浏览视图。
 * AI用途：检查回读时复核查询输入与结果有效性，再按字段类型比较原值。
 */
import {DimensionSourceBindings, type DimensionSourceSavedBinding} from '@spark-appworks/spark-reference-data'
import {dimensionSourceContract} from './source-contracts'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'
import {changed, formalBit, refreshView, type DimensionSourceTarget, type FieldKind, type Id} from './view-support'

/** 原正式行键与本次回读需要逐项核对的字段值。 */
export type ExpectedSourceRow = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: Id;
  /** 当前模型或来源声明涉及的字段集合。 */
  fields: ReadonlyArray<readonly [string, unknown]>
}>

function integer(value: unknown): number {
  return typeof value === 'number' || (typeof value === 'string' && /^-?\d+$/u.test(value)) ? Number(value) : Number.NaN
}

function matches(kind: FieldKind | undefined, expected: unknown, actual: unknown): boolean {
  if (kind === 'bit') {
    const value = formalBit(expected)
    return value !== undefined && formalBit(actual) === value
  }
  if (Object.is(expected, actual)) return true
  const parsed = integer(expected)
  return kind === 'integer' && Number.isSafeInteger(parsed) && integer(actual) === parsed
}

/** 保存前捕获本行实际变更及业务方声明的身份字段，不捕获保存凭据。 */
export function captureSourceRow(view: DataView, id: Id, scopeFields: readonly string[] = []): ExpectedSourceRow {
  const row = view.getEditingRow(id)
  if (!row) throw Error('来源配置缺少原待提交记录')
  const draft = !changed(view, id) ? {} : view.dirtyTracking.isPendingCreate(id) ? row
    : {...view.getDirtyChanges(id), ...view.getEditingPatch(id)}
  const fields = [...new Set([...scopeFields, ...Object.keys(draft)])].flatMap(field =>
    field === view.primaryKey || field === '_pk' || field.startsWith('lingma_sys_') || !view.getColumn(field)
      ? [] : [[field, structuredClone(row[field])] as const])
  return {id, fields}
}

/** 本次回读只允许使用提交前的视图及查询输入。 */
export function captureSourceReadScope(view: DataView): () => void {
  const table = view.dataTable, dataSet = view.dataSet
  const inputs = () => JSON.stringify([view.queryContext, view.scopeFilter, view.filterExpression, view.queryConfig,
    view.sortExpression, view.fieldProjection])
  const original = inputs()
  return () => {
    if (view.destroyed || view.dataTable !== table || view.dataSet !== dataSet || inputs() !== original) {
      throw Error('来源配置的原回读范围已变化')
    }
  }
}

/** 按原查询刷新，并返回可在读取相关视图后再次校验的证明。 */
export async function readCompleteSourceView(view: DataView, assertRead: () => void): Promise<() => void> {
  assertRead()
  await refreshView(view, assertRead)
  const assertResult = view.captureReadResult()
  if (!view.isCompleteResult()) {
    throw Error('来源配置原查询未返回完整结果')
  }
  return () => {assertRead(); assertResult()}
}

/** 独立引用查询所需的模板视图、查询上下文、当前范围检查及失败提示。 */
type ReferenceRead = Readonly<{
  /** 解析引用时采用的输入模板。 */
  template: DataView;
    /** 保留原始查询结果与访问约束的上下文。 */
    queryContext: DataView['queryContext'];
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent: () => void;
      /** 原始读取或核验失败的依据。 */
      failure: string
}>

/** 在同一 PageRuntime 所属表上独立执行维度引用查询，只消费本次查询的结果。 */
export async function readDimensionReference<T>({template, queryContext, assertCurrent, failure}: ReferenceRead,
  consume: (view: DataView) => T,
): Promise<T> {
  assertCurrent()
  return await withQueryView(template, 'dimensionReference', async probe => {
    probe.queryContext = queryContext
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none'}
    const assertScope = captureSourceReadScope(probe)
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    assertScope()
    if (!result.success || result.refreshStatus !== 'read') {
      const cause = result.error ?? probe.loadingError
      throw Error(cause ? `${failure}：${cause.message}` : failure, {cause})
    }
    probe.captureReadResult()()
    return consume(probe)
  })
}

/** 两个下游编辑器共用的原始绑定标识与本次蓝图执行域。 */
type BindingInput = Readonly<{
  /** 当前节点及数据空间，失效后停止读取。 */
  target: DimensionSourceTarget
  /** 本次从已确认主窗接收的原绑定。 */
  binding: DimensionSourceSavedBinding
}>

/** 按原绑定从同一张正式表独立重查。子编辑器不刷新、替换或写入主窗的视图。 */
export async function verifySourceBinding(view: DataView, input: BindingInput, consumer: 'event' | 'policy'): Promise<void> {
  const {target, binding} = input
  await readDimensionReference({template: view, queryContext: {bindingId: binding.id},
    assertCurrent: target.assertCurrent, failure: '维度来源绑定复核失败'}, probe => {
    DimensionSourceBindings.verify(probe, binding, {...target, consumer})
    if (binding.sourceKind === 'platform-event') {
      const contract = dimensionSourceContract(binding.contractId)
      if (contract.eventCode !== binding.eventCode || contract.payloadVersion !== binding.payloadVersion) {
        throw Error('来源绑定与平台注册事件合同不一致')
      }
    }
  })
  target.assertCurrent()
}

/** 将正式回读行与原期望按字段类型比对，允许指定字段使用专用比较方法。 */
type SourceRowInspection = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView;
    /** 保存原查询身份的目标记录。 */
    row: DataRow;
    /** 核验当前来源记录时应匹配的内容。 */
    expected: ExpectedSourceRow;
    /** 本次检查接受的来源类型。 */
    kinds: Readonly<Partial<Record<string, FieldKind>>>
  /** 按正式字段比较实际记录与目标值。 */
  compare?: Readonly<Partial<Record<string, (expected: unknown, actual: unknown) => boolean>>>
}>

/** 只比较本次正式读取允许确认的字段，并要求原行键。 */
export function assertSourceRow({view, row, expected, kinds, compare}: SourceRowInspection): void {
  const key = view.primaryKey
  view.captureReadRow(row, [...new Set([key, ...expected.fields.map(([name]) => name)])])()
  if (row[key] !== expected.id) throw Error('回读记录的正式键与本次提交不一致')
  const field = expected.fields.find(([name, value]) => {
    const compareField = compare?.[name]
    return !(compareField ? compareField(value, row[name]) : matches(kinds[name], value, row[name]))
  })
  if (field) throw Error(`回读字段与本次提交不一致：${field[0]}`)
}
