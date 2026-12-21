/**
 * @module @spark-appworks/spark-batch:excel-import/transform/definition
 * 职责：描述正式Excel转换规则及新建时的类型专属配置，不查询或保存数据。
 * 边界：默认仅用于显式新建/切型，普通编辑保留原字段及未知扩展；不转换旧值。
 * AI用途：新建转换规则时按类型生成初值，编辑时保留已有扩展。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {parseJsonDocument} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'

/** 正式服务支持的13类规则。 */
export const EXCEL_TRANSFORM_RULE_TYPES = ['TRIM','REPLACE','CONVERT','EXPLODE','LOOKUP','COMPUTE','DEFAULT','OVERRIDE','VALIDATE','FILTER','DEDUPLICATE','UNPIVOT','PIVOT'] as const
/** 正式规则类型，不含兼容别名。 */
export type ExcelTransformRuleType = typeof EXCEL_TRANSFORM_RULE_TYPES[number]
/** 会改变行结构的规则，父配置不能使用。 */
export const EXCEL_TRANSFORM_ROW_SHAPES = ['EXPLODE','FILTER','DEDUPLICATE','UNPIVOT','PIVOT'] as const
/** 预览错误策略；正式导入仍按服务端整体回滚，不能由此推导逐行继续。 */
export const EXCEL_TRANSFORM_ERROR_POLICIES = ['FAIL_ROW','SKIP_ROW','KEEP_RAW','USE_NULL'] as const
/** 按正式服务的枚举判定规则取规范值，仅供分支比较，不改写原字段。 */
export function excelTransformEnumValue(value: unknown): string {return typeof value==='string'?value.trim().toUpperCase():''}
const sourceTypes = new Set(['TRIM','REPLACE','CONVERT','EXPLODE','LOOKUP'])
const targetTypes = new Set([...sourceTypes,'COMPUTE','DEFAULT','OVERRIDE'])

/** 表单、切型、单行校验和批次依赖必须消费相同的字段和方向约束。 */
export function excelTransformPolicy(type: string) {
  return {
    source: sourceTypes.has(type),
    target: targetTypes.has(type),
    condition: type !== 'PIVOT' && type !== 'DEDUPLICATE',
    exportable: type === 'PIVOT' || type === 'UNPIVOT',
  }
}

/** 正式规则以 1 或数据库空值启用。缺失原行和缺列都不能当空值。 */
export function isExcelTransformRuleActive(row: Readonly<DataRow> | undefined): boolean {
  return row !== undefined && (row['enabled'] === null || row['enabled'] === 1)
}

function parseTransformConfig(raw: unknown) {
  if (raw !== null && typeof raw !== 'string') throw Error('config_json必须是正式JSON文本')
  let config: unknown
  try { config = raw?.trim() ? parseJsonDocument(raw) : {} }
  catch (cause) { throw Error('config_json不是有效JSON对象文本', {cause}) }
  if (!isRecord(config)) throw Error('config_json必须是对象')
  const scope = excelTransformEnumValue(config['executionScope'] ?? 'IMPORT')
  return {config, scope: scope === 'IMPORT' || scope === 'EXPORT' || scope === 'BOTH' ? scope : undefined}
}

/** 读取原配置。已存空值沿执行器的空对象语义，不能用它绕过启用时的显式配置要求。 */
export function readExcelTransformConfig(raw: unknown) {
  const {config, scope} = parseTransformConfig(raw)
  if (scope === undefined) throw Error('executionScope不是支持的选项')
  return {config, scope}
}

/**
 * 只为查询输入选择方向。未提交的行沿用本次重读的原对象，同键的新对象必须严格校验。
 * 原行的未知方向不提供字段。完整前后集合仍须交给引用校验，损坏或重键的 JSON 始终拒绝。
 */
export function selectExcelTransformInputs(before: ReadonlyArray<Readonly<DataRow>>, after: ReadonlyArray<Readonly<DataRow>>) {
  const original = new Set(before)
  let needsImport = false
  const exportRules: Array<Readonly<DataRow>> = []
  for (const row of after) {
    if (!isExcelTransformRuleActive(row)) continue
    const raw = row['config_json']
    const {scope} = original.has(row) ? parseTransformConfig(raw) : readExcelTransformConfig(raw)
    if (scope === 'IMPORT' || scope === 'BOTH') needsImport = true
    if (scope === 'EXPORT' || scope === 'BOTH') exportRules.push(row)
  }
  return {needsImport, exportRules}
}

/** 只为显式切型构造差异。两个行列转换类型之间保留原合法导出方向的拼写。 */
export function excelTransformTypePatch(next: string, previous: unknown, raw: unknown): Record<string, unknown> {
  const policy = excelTransformPolicy(next), config = createExcelTransformConfig(next)
  if (policy.exportable && excelTransformPolicy(excelTransformEnumValue(previous)).exportable) {
    const old = readExcelTransformConfig(raw)
    if (old.scope !== 'IMPORT') config['executionScope'] = old.config['executionScope']
  }
  return {
    rule_type: next, config_json: JSON.stringify(config),
    ...(!policy.source ? {source_field:''} : {}),
    ...(!policy.target ? {target_field:''} : {}),
    ...(!policy.condition ? {condition_json:''} : {}),
  }
}

/** 为显式新建或切换类型创建独立配置；待填项由同模型保存规则校验，不猜业务字段。 */
export function createExcelTransformConfig(type: string): Record<string, unknown> {
 let config: Record<string, unknown>
 switch(type){
  case 'TRIM': config={}; break
  case 'REPLACE': config={search:'',replacement:'',regex:false};break
  case 'CONVERT': config={targetType:'STRING'};break
  case 'EXPLODE': config={delimiterRegex:'[,，;；、\\n]+',trim:true,ignoreEmpty:true,distinct:true,maxItems:50,emptyPolicy:'KEEP_NULL'};break
  case 'LOOKUP': config={mapping:{},missingPolicy:'ERROR'};break
  case 'COMPUTE': config={expression:{op:'MULTIPLY',args:[{field:''},{field:''}]},writePolicy:'ALWAYS_OVERRIDE'};break
  case 'DEFAULT': case 'OVERRIDE': config={value:''};break
  case 'VALIDATE': config={requiredFields:[]};break
  case 'FILTER': config={expression:{op:'GT',args:[{field:''},{const:0}]}};break
  case 'DEDUPLICATE': config={fields:[],duplicatePolicy:'KEEP_FIRST'};break
  case 'UNPIVOT': config={columns:[{sourceField:'',key:''}],keyTargetField:'',valueTargetField:'',sourceFieldPolicy:'REMOVE',nullPolicy:'SKIP',maxItems:12};break
  case 'PIVOT': config={groupFields:[],keyField:'',valueField:'',columns:{},unknownKeyPolicy:'ERROR',duplicateCellPolicy:'ERROR'};break
  default: throw new Error('不支持的转换规则类型')
 }
 return {executionScope:'IMPORT',...config}
}
