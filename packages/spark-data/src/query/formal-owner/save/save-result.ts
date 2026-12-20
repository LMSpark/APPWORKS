/**
 * @module @spark-appworks/spark-data:query/formal-owner/save/save-result
 * 职责：按原保存计划拆解各模型的新增、修改和删除结果。
 * 边界：查询成功不能代替分项回执，字段失败和服务拒绝必须保留。
 * AI用途：定位正式结果中的失败字段和缺少确认的操作。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {DataSpaceApiError} from '../request/request-error'

/** 按表组织的原提交动作和行集合，用于核对分项回执。 */
export type DataSpaceSavePlan = ReadonlyArray<Readonly<{
  TableName: string
  CrudModel: Readonly<{Added: ReadonlyArray<Record<string, unknown>>; Changed: ReadonlyArray<Record<string, unknown>>; Deleted: ReadonlyArray<Record<string, unknown>>}>
}>>

/** 一个正式模型按动作拆分的新增、修改与删除回执行。 */
export type DataSpaceSaveReceipt = Readonly<{
  /** 服务识别的模型元数据名称。 */
  metaName: string
  /** 本批新增的行，按新增项单独核对。 */
  added: Array<Record<string, unknown>>
  /** 本批更新的行，核对时保留原行键。 */
  changed: Array<Record<string, unknown>>
  /** 本批显式删除的行，未加载的行不计入删除。 */
  deleted: Array<Record<string, unknown>>
}>

/** 正式结果缺少错误说明时的备用消息与错误消息判定策略。 */
type FormalSaveSuccessOptions = Readonly<{
  /** 服务未提供可用错误说明时采用的提示。 */
  fallback?: string
  /** 是否将服务返回的错误信息视为写入失败。 */
  treatErrorMessageAsFailure?: boolean
}>

function text(value: unknown, fallback = ''): string { return String(value ?? '').trim() || fallback }

const fieldFailureTargets = new Set(['删除失败字段', '更新失败字段', '新增失败字段'])
const saveActions = [
  { kind: 'added', field: 'Added', bucket: 'maplistadd' },
  { kind: 'changed', field: 'Changed', bucket: 'maplistedit' },
  { kind: 'deleted', field: 'Deleted', bucket: 'maplistdelete' },
] as const

/** 状态与动作只沿同一组 data/result 封包读取，不能进入资源桶再解释业务行字段。 */
function collectSaveEnvelopes(value: unknown, depth = 0): Array<Record<string, unknown>> {
  if (!isRecord(value)) return []
  if (depth > 6) throw new Error('保存回执封包层数超限，无法核对全部分项')
  const envelopes = [value]
  for (const [name, nested] of Object.entries(value)) {
    if (['data', 'result'].includes(name.toLowerCase())) envelopes.push(...collectSaveEnvelopes(nested, depth + 1))
  }
  return envelopes
}

/** 每种动作只有一份有序分段，大小写或所在封包不能决定哪份回执有效。 */
function findBuckets(envelopes: ReadonlyArray<Record<string, unknown>>, key: string): readonly unknown[] {
  let buckets: readonly unknown[] | undefined
  for (const envelope of envelopes) {
    for (const [name, value] of Object.entries(envelope)) {
      if (name.toLowerCase() !== key) continue
      if (buckets !== undefined) throw new Error(`保存回执 ${key} 资源桶重复，请核验原提交`)
      if (!Array.isArray(value)) throw new Error(`保存回执 ${key} 资源桶不是数组`)
      buckets = value
    }
  }
  return buckets ?? []
}

export function readDataSpaceSaveReceipt(response: unknown, groups: readonly DataSpaceSavePlan[]): DataSpaceSaveReceipt[] {
  const envelopes = checkedSaveEnvelopes(response, {})
  const receipts: DataSpaceSaveReceipt[] = groups.map(group => {
    const first = group[0]
    if (first === undefined || group.some(request => request.TableName !== first.TableName)) {
      throw new Error('保存请求模型分段身份无法确认')
    }
    return { metaName: first.TableName, added: [], changed: [], deleted: [] }
  })
  for (const action of saveActions) {
    const plan = groups.map(group => group.filter(request => request.CrudModel[action.field].length > 0))
    const expected = plan.reduce((count, group) => count + group.length, 0)
    const buckets = findBuckets(envelopes, action.bucket)
    const entries = buckets.flatMap(bucket => {
      if (!isRecord(bucket) || !Object.keys(bucket).length) throw new Error(`保存回执 ${action.kind} 资源桶格式无法确认`)
      return Object.entries(bucket).map(([name, rows]) => {
        if (!name.trim()) throw new Error(`保存回执 ${action.kind} 资源桶缺少身份`)
        if (!Array.isArray(rows)) throw new Error(`保存回执 ${action.kind} 资源桶行不是数组`)
        return { name, rows }
      })
    })
    // 未提交的动作可由服务按资源返回空行列表，只有实际行才超出原提交。
    if (expected === 0 && entries.every(entry => entry.rows.length === 0)) continue
    if (entries.length !== expected) {
      throw new Error(`保存回执 ${action.kind} 资源桶数量不一致：期望 ${expected}，实际 ${entries.length}`)
    }
    let offset = 0
    for (const [index, group] of plan.entries()) {
      const rows: Array<Record<string, unknown>> = []
      let internalName: string | undefined
      for (const request of group) {
        const entry = entries[offset++]
        if (entry === undefined) throw new Error(`保存回执 ${action.kind} 缺少资源桶`)
        if (internalName !== undefined && internalName !== entry.name) {
          throw new Error(`保存回执 ${action.kind} 的同一资源分段身份不一致`)
        }
        internalName = entry.name
        const count = request.CrudModel[action.field].length
        if (entry.rows.length !== count || !entry.rows.every(isRecord)) {
          throw new Error(`保存回执 ${action.kind} 分段行数或行格式不一致：期望 ${count}，实际 ${entry.rows.length}`)
        }
        rows.push(...entry.rows.map(row => structuredClone(row)))
      }
      const receipt = receipts[index]
      if (receipt === undefined) throw new Error('保存回执模型位置无法确认')
      receipt[action.kind].push(...rows)
    }
  }
  return receipts
}

function assertFieldDiagnostics(envelope: Record<string, unknown>): void {
  if (!['Code', 'code', 'Type', 'type'].some(key => Object.hasOwn(envelope, key))
    || !Object.hasOwn(envelope, 'Extras')) return
  const extras: unknown = envelope['Extras']
  if (typeof extras === 'string' && !extras.trim()) return
  if (!Array.isArray(extras)) throw new Error('保存回执 Extras 诊断格式无法确认')
  const failures: string[] = []
  for (const [index, value] of extras.entries()) {
    if (!isRecord(value)) throw new Error(`保存回执 Extras 第 ${index + 1} 项诊断格式无法确认`)
    const target = value['target']
    if (typeof target !== 'string' || !fieldFailureTargets.has(target)) {
      throw new Error(`保存回执 Extras 包含未知字段诊断 target：${text(target, '缺失')}`)
    }
    const messages: unknown = value['message']
    if (!Array.isArray(messages)) throw new Error(`保存回执 Extras ${target} 的 message 必须为数组`)
    for (const [messageIndex, message] of messages.entries()) {
      if (!isRecord(message)) {
        throw new Error(`保存回执 Extras ${target} 第 ${messageIndex + 1} 条失败详情格式无法确认`)
      }
      const entries = Object.entries(message)
      if (!entries.length) throw new Error(`保存回执 Extras ${target} 第 ${messageIndex + 1} 条失败详情缺少字段与原因`)
      for (const [field, reason] of entries) {
        if (!field.trim() || (reason !== null && reason !== undefined && typeof reason !== 'string')) {
          throw new Error(`保存回执 Extras ${target} 第 ${messageIndex + 1} 条失败详情格式无法确认`)
        }
        failures.push(`${target}：${field}：${text(reason, '未提供失败原因')}`)
      }
    }
  }
  if (failures.length) throw new Error(`保存失败：${failures.join('；')}`)
}

/** 同层状态别名必须一致。格式错误或相互矛盾时，不能凭其中一个值认定成功或明确拒绝。 */
function checkSaveStatus(item: Record<string, unknown>, message: string): boolean {
  const ambiguous = '保存回执状态冲突或格式无效，请核验原提交'
  const codes = new Set<string>()
  for (const key of ['Code', 'code', 'Status', 'status']) {
    if (!Object.hasOwn(item, key)) continue
    const value = item[key]
    if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) throw Error(ambiguous)
    const code = String(value).toLowerCase()
    codes.add(['0', '200', 'success'].includes(code) ? 'success' : code)
  }
  const outcomes = new Set<boolean>()
  for (const key of ['Success', 'success']) {
    if (!Object.hasOwn(item, key)) continue
    const value = item[key]
    if (typeof value !== 'boolean') throw Error(ambiguous)
    outcomes.add(value)
  }
  for (const key of ['Type', 'type']) {
    const value = item[key]
    if (value === null || value === undefined) continue
    if (typeof value !== 'string') throw Error(ambiguous)
    if (value.trim()) outcomes.add(['success', 'ok'].includes(value.trim().toLowerCase()))
  }
  const [code] = codes
  if (codes.size > 1 || outcomes.size > 1 || code !== undefined && code !== 'success' && outcomes.has(true)) {
    throw Error(ambiguous)
  }
  if (code !== undefined && code !== 'success') {
    const numeric = Number(code)
    throw new DataSpaceApiError(Number.isFinite(numeric) ? numeric : 0, message)
  }
  return !outcomes.has(false)
}

function checkedSaveEnvelopes(response: unknown, options: FormalSaveSuccessOptions): Array<Record<string, unknown>> {
  const envelopes = collectSaveEnvelopes(response)
  const fallback = options.fallback === '' ? '保存失败' : options.fallback ?? '保存失败'
  const candidates = envelopes.flatMap(item => [item['Message'], item['message'], item['msg'], item['error']])
  const message = candidates.map(value => text(value)).find(value => value) ?? fallback
  const statuses = envelopes.map(item => checkSaveStatus(item, message))
  const outer = envelopes[0]
  if (outer) assertFieldDiagnostics(isRecord(outer['data']) ? outer['data'] : outer)
  if (statuses.includes(false)) throw Error(message)
  if (options.treatErrorMessageAsFailure !== false && message !== fallback
    && /(异常|错误|失败|incorrect|error|exception)/i.test(message)) throw new Error(message)
  return envelopes
}

export function assertDataSpaceSaveSuccess(response: unknown, options: FormalSaveSuccessOptions = {}): void {
  checkedSaveEnvelopes(response, options)
}
