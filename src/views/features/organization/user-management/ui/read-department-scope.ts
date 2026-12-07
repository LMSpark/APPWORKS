/**
 * @module app:views/features/organization/user-management/ui/read-department-scope
 * 职责：按正式机构业务键核对本次可见父子范围。
 */
import type {DataView} from '@spark-appworks/spark-data'

const lookupFields = ['rowid', 'DepID', 'Prowid'] as const
const selectedFields = ['rowid', 'DepID'] as const

function isDepartmentCode(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim() !== '000000'
}

/** 固定本次机构候选和档案键。重复可见编号不能作为查询根。 */
export function captureSelectedDepartment(options: DataView, code: string) {
  const assertResult = options.captureReadResult()
  const matches = options.rows.filter(row => row['DepID'] === code && options.fieldAccess(row, 'DepID').read === 'visible')
  const row = matches[0]
  if (options.primaryKey !== 'rowid' || !isDepartmentCode(code) || matches.length !== 1 || !row) {
    throw Error('无法按原机构候选确认唯一机构')
  }
  const assertRow = options.captureReadRow(row, selectedFields)
  const key = options.getPkKey(row)
  if (typeof key !== 'string' || !key.trim() || key !== row['rowid']) throw Error('所选机构缺少正式档案键')
  return {code, key, assertCurrent() {assertResult(); assertRow()}}
}

type DepartmentScopeRead = Readonly<{
  selected: ReturnType<typeof captureSelectedDepartment>
  children: DataView
  includeChildren: boolean
  assertCurrent: () => void
}>

/** 逐层按父编号读取完整可见子项，人员查询只消费本次确认的机构编号。 */
export async function readDepartmentScope(input: DepartmentScopeRead): Promise<readonly string[]> {
  const {selected, children, includeChildren, assertCurrent} = input
  const codes = new Set([selected.code]), keys = new Set([selected.key])
  let parents = [selected.code]
  while (includeChildren && parents.length > 0) {
    assertCurrent()
    const parentCodes = new Set(parents)
    const rows = await children.queryOptionRows({fields: lookupFields, filter: {field: 'Prowid', operator: 'in', value: parents}})
    assertCurrent()
    parents = []
    for (const row of rows) {
      const code = row['DepID'], key = row['rowid'], parent = row['Prowid']
      if (!isDepartmentCode(code) || typeof key !== 'string' || !key.trim() || typeof parent !== 'string'
        || !parentCodes.has(parent) || codes.has(code) || keys.has(key)) throw Error('下级机构含越界、重复或循环关系')
      codes.add(code)
      keys.add(key)
      parents.push(code)
    }
  }
  return [...codes]
}
