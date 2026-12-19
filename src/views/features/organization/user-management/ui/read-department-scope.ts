/**
 * @module app:views/features/organization/user-management/ui/read-department-scope
 * 职责：按正式机构业务键核对本次可见父子范围。
 * 边界：只核对当前人可见的原机构候选与下级查询，不授予任职读取资格。
 * AI用途：将下级编号与完整候选中的唯一档案键比对，遇到重号或换档停止任职查询。
 */
import type {DataView} from '@spark-appworks/spark-data'

const lookupFields = ['rowid', 'DepID', 'Prowid'] as const
const selectedFields = ['rowid', 'DepID'] as const

function isDepartmentCode(value: unknown): value is string {
  return isDepartmentKey(value) && value !== '000000'
}

function isDepartmentKey(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
}

/** 固定本次机构候选和档案键。重复可见编号不能作为查询根。 */
export function captureSelectedDepartment(options: DataView, code: string) {
  const assertResult = options.captureReadResult()
  const filter = options.filterExpression
  if (options.primaryKey !== 'rowid' || options.scopeFilter || !filter || !('field' in filter)
    || filter.field !== 'DepID' || filter.operator !== 'is-not-empty' || !options.isCompleteResult()) {
    throw Error('机构候选未按登记范围完整读取')
  }
  // 任职查询只接收编号。逐层查询看不到其他分支的同号记录，须与本次全体可见候选交叉核对。
  const keys = new Map<string, string | undefined>()
  for (const item of options.rows) {
    if (options.fieldAccess(item, 'DepID').read !== 'visible') continue
    const candidate = item['DepID']
    if (!isDepartmentCode(candidate)) continue
    const recordId = options.fieldAccess(item, 'rowid').read === 'visible' ? options.getPkKey(item) : undefined
    keys.set(candidate, !keys.has(candidate) && isDepartmentKey(recordId) && recordId === item['rowid'] ? recordId : undefined)
  }
  const key = keys.get(code)
  const row = key === undefined ? undefined : options.rows.find(item => options.fieldAccess(item, 'rowid').read === 'visible' && options.getPkKey(item) === key)
  if (!key || row?.['DepID'] !== code) throw Error('无法按原机构候选确认唯一机构')
  const assertRow = options.captureReadRow(row, selectedFields)
  return {
    code, key,
    assertCurrent() {assertResult(); assertRow()},
    matchesChild(childCode: string, recordId: string) {return keys.get(childCode) === recordId},
  }
}

/** 任职查询的机构根、下级查询视图、是否展开下级及本次选择有效性检查。 */
type DepartmentScopeRead = Readonly<{
  /** 本次读取指定的部门。 */
  selected: ReturnType<typeof captureSelectedDepartment>
  /** 当前目标下需要一并核对的下级记录。 */
  children: DataView
  /** 是否同时读取所选部门下级。 */
  includeChildren: boolean
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 逐层按父编号读取完整可见子项，人员查询只消费本次确认的机构编号。 */
export async function readDepartmentScope(input: DepartmentScopeRead): Promise<readonly string[]> {
  const {selected, children, includeChildren, assertCurrent} = input
  const codes = new Set([selected.code]), keys = new Set([selected.key])
  let parents = [selected.code]
  while (includeChildren && parents.length > 0) {
    assertCurrent()
    if (children.filterExpression || children.scopeFilter) throw Error('下级机构查询范围已改变，请重新加载')
    const parentCodes = new Set(parents)
    const rows = await children.queryOptionRows({fields: lookupFields, filter: {field: 'Prowid', operator: 'in', value: parents}})
    assertCurrent()
    parents = []
    for (const row of rows) {
      const code = row['DepID'], key = row['rowid'], parent = row['Prowid']
      if (!isDepartmentCode(code) || !isDepartmentKey(key) || !selected.matchesChild(code, key) || typeof parent !== 'string'
        || !parentCodes.has(parent) || codes.has(code) || keys.has(key)) throw Error('下级机构含越界、重复或循环关系')
      codes.add(code)
      keys.add(key)
      parents.push(code)
    }
  }
  return [...codes]
}
