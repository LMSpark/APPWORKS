/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-binding-preflight
 * 职责：现有蓝图节点改绑前确认正式原数据空间。
 * 边界：复用原蓝图 DataView 的只读查询能力，不改主视图或草稿。服务端条件写入仍由正式保存合同负责。
 * AI用途：改绑或解绑前对照原正式绑定与目标值，重试时保留首次捕获的来源。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 原蓝图视图用于定位变更行的字符串或数字键。 */
type NodeKey = string | number
/** 节点绑定的场景标识，空绑定用 null 表示。 */
type DataSpaceBinding = string | null
/** 同一节点改绑前的正式来源与本次目标绑定。 */
type BindingChange = Readonly<{
  /** 变更前绑定的原场景。 */
  previous: DataSpaceBinding;
  /** 本次希望绑定的目标场景。 */
  desired: DataSpaceBinding
}>
/**
 * 按原节点键索引改绑差异，供提交前逐行复核。
 * @property entries 逐项访问绑定键和对应变更。
 * @property forEach 按登记顺序处理每项绑定变化。
 * @property get 按键查找指定的绑定变化。
 * @property has 检查指定绑定是否在变更集中。
 * @property keys 迭代本次变化涉及的绑定键。
 * @property size 本次涉及的不同绑定数量。
 * @property values 迭代本批原始绑定和目标绑定的差异。
 */
type BindingChanges = ReadonlyMap<NodeKey, BindingChange>
const BINDING_FIELDS = ['rowid', 'SysId', 'conid'] as const

/** 同时看编辑覆盖与已暂存的差异，保留明确失败后重试所需的原绑定。 */
export function captureBlueprintBindingChanges(view: DataView, ids: readonly NodeKey[]): BindingChanges {
  const changes = new Map<NodeKey, BindingChange>()
  for (const id of ids) {
    if (view.dirtyTracking.isPendingCreate(id) || view.dirtyTracking.isPendingDelete(id)) continue
    const staged = view.dirtyTracking.isDirty(id) ? view.getDirtyChanges(id)['conid'] : undefined
    const editing = view.getEditingPatch(id)
    const hasEditing = editing !== undefined && Object.hasOwn(editing, 'conid')
    if (!staged && !hasEditing) continue
    const row = view.rows.find(item => view.getPkKey(item) === id)
    if (!row || view.fieldAccess(row, 'conid').read !== 'visible') throw Error('原蓝图节点的数据空间绑定不可读')
    const previous = staged ? staged.from : row['conid']
    const desired = hasEditing ? editing['conid'] : staged?.to
    if ((previous !== null && typeof previous !== 'string') || (desired !== null && typeof desired !== 'string')) {
      throw Error('原蓝图节点的数据空间绑定值无效')
    }
    if (!Object.is(previous, desired)) changes.set(id, {previous, desired})
  }
  return changes
}

/** 异步读取或应用编辑覆盖后，仍只允许原先核验过的改绑值派发。 */
export function assertBlueprintBindingChanges(view: DataView, ids: readonly NodeKey[], expected: BindingChanges): void {
  const current = captureBlueprintBindingChanges(view, ids)
  if (current.size !== expected.size || [...expected].some(([id, binding]) => {
    const actual = current.get(id)
    return !actual || !Object.is(actual.previous, binding.previous) || !Object.is(actual.desired, binding.desired)
  })) throw Error('待保存的数据空间绑定已变化，请重新核对后保存')
}

/** 按当前项目和原节点正式键批量读旧绑定。任一结果不明即停止首次派发。 */
export async function readOriginalBlueprintBindings(
  source: DataView, input: Readonly<{projectId: string; changes: BindingChanges; assertCurrent: () => void}>,
): Promise<void> {
  const {projectId, changes, assertCurrent} = input
  await withQueryView(source, 'blueprintBindingReadback', async probe => {
    probe.queryContext = {...source.queryContext, projectId}
    probe.filterExpression = {logic: 'and', filters: [
      {field: 'SysId', operator: 'eq', value: projectId},
      {field: 'rowid', operator: 'in', value: [...changes.keys()]},
    ]}
    probe.queryConfig = {...probe.queryConfig, fields: [...BINDING_FIELDS], cacheType: 'none', allPages: true,
      distinct: false, maxRows: changes.size + 1}
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '原数据空间绑定读取未完成')
    if (!probe.isCompleteResult(changes.size)) {
      throw Error('未读取到完整唯一的原数据空间绑定')
    }
    const remaining = new Map(changes)
    for (const row of probe.rows) {
      probe.captureReadRow(row, BINDING_FIELDS)()
      const id = probe.getPkKey(row), binding = id === undefined ? undefined : remaining.get(id)
      if (!binding || id === undefined || row['rowid'] !== id || row['SysId'] !== projectId) throw Error('原数据空间绑定的节点身份不匹配')
      if (!Object.is(row['conid'], binding.previous)) throw Error('原数据空间绑定已变化，请重新读取蓝图节点后办理')
      remaining.delete(id)
    }
  })
}
