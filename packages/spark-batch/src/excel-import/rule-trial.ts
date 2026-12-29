/**
 * @module @spark-appworks/spark-batch:excel-import/rule-trial
 * 职责：按原方案选取节点的明细导入规则，并对账只读试算的输入、输出和错误位置。
 * 边界：仅试算版式解析的原明细，不模拟正式导入的引用替换、父键注入、过滤和保存。
 * AI用途：区分解析明细序号与工作表物理行，不在摘要中泄露单元格或服务错误原文。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {readSheetLayout} from './layout/definition'
import {worksheetRows} from './source-position'
import {readExcelTransformConfig} from './transform/definition'

/** 独立重读并通过原输入比对的方案和规则。 */
type RuleSelection = Readonly<{
  /** 方案主档，只有明确启用才允许试算。 */
  scheme: Readonly<DataRow>
  /** 原配置节点键。 */
  node: string
  /** 版式解析使用的零基工作表序号。 */
  sheet: number
  /** 同一方案的全部已保存规则。 */
  rules: ReadonlyArray<Readonly<DataRow>>
}>

/** 仅传服务正式规则字段，剔除说明、视图字段和原查询内部标记。 */
function selectRules({scheme, node, rules}: RuleSelection) {
  if (scheme['transform_enabled'] !== 1) throw Error('请先在方案中启用并保存转换规则')
  const orders = new Set<number>(), ids = new Set<string>()
  const selected = []
  for (const row of rules) {
    if (row['config_id'] !== node || row['enabled'] === 0 || row['enabled'] === null) continue
    if (row['scheme_id'] !== scheme['rowid'] || row['enabled'] !== 1) throw Error('转换规则归属或启用状态不明确')
    if (readExcelTransformConfig(row['config_json']).scope === 'EXPORT') continue
    const id = row['id'], order = row['sort_order'] ?? 0
    if (typeof id !== 'string' || !id.trim() || id.trim() !== id || ids.has(id)
      || typeof order !== 'number' || !Number.isSafeInteger(order) || orders.has(order)) throw Error('请先明确导入规则的唯一标识和执行顺序')
    ids.add(id)
    orders.add(order)
    selected.push({id, sort_order:order, scheme_id:row['scheme_id'], config_id:node, enabled:1,
      rule_name:row['rule_name'], rule_type:row['rule_type'], phase:row['phase'], source_field:row['source_field'],
      target_field:row['target_field'], condition_json:row['condition_json'], config_json:row['config_json'], on_error:row['on_error']})
  }
  if (!selected.length) throw Error('当前节点没有已启用的导入规则')
  return selected.sort((a,b) => a.sort_order - b.sort_order)
}

/** 固定规则顺序，解析后只接受原版式的唯一明细表。每次显式试算创建一次。 */
export function prepareExcelRuleTrial(input: RuleSelection, layout: string) {
  const rules = selectRules(input)
  const part=readSheetLayout(layout,input.sheet)
  if(!part||!Number.isSafeInteger(input.sheet)||input.sheet<0)throw Error('缺少试算工作表')
  const detail = part.detailTable['id']
  if (typeof detail !== 'string' || !detail.trim()) throw Error('版式缺少明细表标识')
  return (parsed: unknown) => {
    const lists = isRecord(parsed) && parsed['truncated'] === false ? parsed['tableLists'] : undefined
    const rows = isRecord(lists) && Object.keys(lists).length === 1 && Object.hasOwn(lists,detail) ? lists[detail] : undefined
    if (!Array.isArray(rows) || !rows.length || !rows.every(isRecord)) throw Error('请核对原版式明细表，截断或无明细不能试算')
    if (rows.length > 2000) throw Error('试算最多支持 2000 条明细，不能拆批或截取部分试算')
    const origin:TrialOrigin={size:rows.length,sheet:input.sheet,rows:worksheetRows(part,parsed,{sheet:input.sheet, supplement:null}),rules:new Set(rules.map(rule=>rule.id))}
    return {data:{rules, rows}, summarize: (value: unknown) => summarize(value,origin)}
  }
}

/** 试算的一条可公开诊断，不携带原值或服务错误原文。 */
type ExcelRuleIssue = Readonly<{
  /** 当前工作表的一基序号。 */
  sheetNumber:number
  /** 可逐格核对时才提供物理行。 */
  worksheetRow:number|null
  /** 服务跟踪的输入明细序号，经过合并时只代表报告指向的输入。 */
  sourceRow:number
  /** 原方案中实际参与试算的规则键。 */
  ruleId:string
}>

/** 固定试算时的输入范围及其可证实的位置。 */
type TrialOrigin = Readonly<{
  /** 服务端输入明细数。 */
  size:number
  /** 零基工作表序号。 */
  sheet:number
  /** 逐格核对后的一基行号。 */
  rows:readonly number[]|null
  /** 仅限已发送的规则标识。 */
  rules:ReadonlySet<string>
}>

/** 错误中的 sourceRow 为进入转换器的明细序号。界面摘要限十二条，结果视图接收全部位置。 */
function summarize(value: unknown, origin:TrialOrigin) {
  const {size,rows,rules,sheet}=origin
  if (!isRecord(value) || value['sourceRowCount'] !== size || !Array.isArray(value['rows'])
    || value['outputRowCount'] !== value['rows'].length || !value['rows'].every(isRecord)
    || !Array.isArray(value['errors'])) throw Error('试算输入或输出数量与明细不符')
  const issues: ExcelRuleIssue[] = []
  for (const error of value['errors']) {
    if (!isRecord(error)) throw Error('试算错误明细无效')
    const row = error['sourceRow'], id = error['ruleId']
    if (typeof row !== 'number' || !Number.isSafeInteger(row) || row < 1 || row > size
      || typeof id !== 'string' || !rules.has(id)) throw Error('试算问题未指向原明细与规则')
    issues.push(Object.freeze({sheetNumber:sheet+1,worksheetRow:rows?.[row-1]??null,sourceRow:row,ruleId:id}))
  }
  const count = issues.length
  const brief=issues.slice(0,12).map(issue=>
    `明细 #${issue.sourceRow} / 规则 ${issue.ruleId} / ${issue.worksheetRow===null?'原行待核':`工作表第 ${issue.worksheetRow} 行`}`)
  const locations = count ? `（${brief.join('、')}${count > 12 ? '…' : ''}）` : ''
  return Object.freeze({
    warning: count > 0 || !value['rows'].length,
    issues:Object.freeze(issues),
    summary: `原明细试算 ${rules.size} 条规则，输入 ${size} 条，输出 ${value['rows'].length} 条，问题 ${count} 项${locations}`,
  })
}
