/**
 * @module @spark-appworks/spark-batch:excel-import/input
 * 职责：按完整方案的正式键核对工作簿、目标、映射和规则，识别同名换件及非当前节点的改动。
 * 边界：只留本次核对摘要。模板路径、最后修改时间和本地缓存都不能代替内容摘要，内容相同不证明授权、文件格式或执行成功。
 * AI用途：对同一方案重新取得完整可读投影后比对，不使用当前页或编辑草稿。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord, sha256} from '@spark-appworks/spark-utils'
import type {ExcelTargetScope} from './import-ledger'
import {freezeExcelSheets} from './snapshot'

/** 按方案执行须同时提供两项 JSON。即时配置只用原查询的配置，不支持任何运行参数。 */
export type ExcelImportRuntime = Readonly<{
  /** 原方案按编码取配置，不能混用即时模式。 */
  kind?:never
  /** 业务方案的参数对象 JSON。 */
  params:string
  /** 按目标分组的外部值 JSON。 */
  values:string
} | {
  /** 只发送经两次读取核对的工作表配置。 */
  kind:'snapshot'
  /** 即时端点不接收运行参数。 */
  params?:never
  /** 即时端点不接收外部值。 */
  values?:never
}>

function runtimeInput(input:unknown): ExcelImportRuntime {
  if (input===undefined) return {params:'{}',values:'{}'}
  if (!isRecord(input)) throw Error('运行参数结构无效')
  if ('kind' in input) {
    if (input['kind']!=='snapshot' || 'params' in input || 'values' in input) throw Error('即时配置不能携带运行参数或外部值')
    return {kind:'snapshot'}
  }
  const {params,values} = input
  if (typeof params!=='string'||typeof values!=='string') throw Error('运行参数与外部值缺少 JSON 文本')
  const root: unknown = JSON.parse(params)
  const groups: unknown = JSON.parse(values)
  if (!isRecord(root) || !isRecord(groups) || Object.values(groups).some(group => !isRecord(group))) {
    throw Error('运行参数须为对象，外部值须为二级对象')
  }
  return {params,values}
}

/** 每次固定和复核均由调用方从原范围重新取得全部配置及用户本次选择的文件。 */
type Input = Readonly<{
  /** 待导入原件，绝不作为已上传的模板。 */
  file: File
  /** 省略仅适用于无参数方案的本地试算。 */
  runtime?: ExcelImportRuntime
  /** 本次设计调用的正式方案键。 */
  schemeId: string
  /** 按原键独立查询的唯一方案。 */
  scheme: DataRow
  /** 含父键与正式目标的全部配置。 */
  nodes: readonly DataRow[]
  /** 覆盖上述节点的完整映射。 */
  fields: readonly DataRow[]
  /** 本方案的全部规则，含未启用项。 */
  rules: readonly DataRow[]
  /** 本次按已保存路径读到的模板内容 SHA-256。缺项、非小写十六进制或与原基准不同都不得固定或派发。 */
  templateDigest: string
}>

/** 已选业务视图在当前应用对应的物理库表。 */
type SchemeTarget=Pick<ExcelTargetScope,'db'|'table'> & Readonly<{
  /** 本人本次执行的应用键。 */
  projectId:string
}>

/** 正式派发还必须持有当前业务应用，不能把同一方案中的其他应用当作隐式授权。 */
type Submission = Input & Readonly<{
  /** 当前登录会话的应用键。 */
  projectId:string
  /** 本次确定的两类运行输入。 */
  runtime:ExcelImportRuntime
}>

function key(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw Error('导入配置缺少有效身份、目标或字段名')
  return value
}

/** 只接受本次读取得到的内容摘要，拒绝路径、时间和缓存冒充模板版本。 */
function contentDigest(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) throw Error('模板内容摘要缺失或无法核对')
  return value
}

/** 先按正式主键排序，再按列名比较原始标量。JSON 文本不重新编码，缺列不得折算为空值。 */
function projection(rows: readonly DataRow[], primary: string): string {
  const indexed = new Map<string, DataRow>()
  for (const row of rows) {
    const id = key(row[primary])
    if (indexed.has(id)) throw Error('导入配置存在重复主键')
    indexed.set(id, row)
  }
  const ordered = [...indexed].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  return JSON.stringify(ordered.map(([, row]) => {
    return Object.keys(row).sort().map(field => {
      const value = row[field]
      if (value !== null && typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value)) {
        throw Error('导入配置字段缺失或类型无法核对')
      }
      return [field, value]
    })
  }))
}

function checkScope(input: Input): void {
  const {schemeId, scheme, nodes, fields, rules} = input
  if (scheme['rowid'] !== key(schemeId) || !nodes.length) throw Error('方案身份不符或尚无配置节点')
  const parents = new Map<string, string>()
  for (const row of nodes) {
    const id = key(row['rowid'])
    if (id === schemeId || row['schemeid'] !== schemeId) throw Error('配置节点超出本方案')
    key(row['relatedappid'])
    key(row['table'])
    parents.set(id, key(row['pid']))
  }
  const mapped = new Set<string>()
  for (const row of fields) {
    const id = key(row['configid'])
    if (!parents.has(id)) throw Error('字段映射不属于本方案节点')
    key(row['name'])
    mapped.add(id)
  }
  const rooted = new Set([schemeId])
  for (const id of parents.keys()) {
    if (!mapped.has(id)) throw Error('存在未配置字段映射的节点')
    const path = new Set<string>()
    let current = id
    while (!rooted.has(current)) {
      const parent = parents.get(current)
      if (path.has(current) || !parent) throw Error('配置节点父级缺失或循环引用')
      path.add(current)
      current = parent
    }
    for (const item of path) rooted.add(item)
  }
  for (const row of rules) {
    if (row['scheme_id'] !== schemeId || !parents.has(key(row['config_id']))) throw Error('转换规则不属于本方案节点')
  }
}

/** 只记录摘要，避免在页面保留工作簿字节、映射数据或隐含的查询凭据。 */
async function fingerprints(input: Input): Promise<ReadonlyMap<string, string>> {
  checkScope(input)
  const {file, nodes, fields, rules} = input
  if (!/\.xlsx?$/i.test(file.name) || !file.size) throw Error('请选择非空的 .xls 或 .xlsx 工作簿')
  const {templatePath, ...scheme} = input.scheme
  key(templatePath)
  const templateDigest = contentDigest(input.templateDigest)
  const runtime=runtimeInput(input.runtime)
  const parts = new Map([
    ['方案', projection([scheme], 'rowid')],
    ['模板引用', JSON.stringify(templatePath)],
    ['模板内容', templateDigest],
    ['配置节点', projection(nodes, 'rowid')],
    ['字段映射', projection(fields, 'rowid')],
    ['转换规则', projection(rules, 'id')],
    ['运行参数与外部值', runtime.kind==='snapshot'?freezeExcelSheets(input):JSON.stringify(runtime)],
  ])
  if (!('subtle' in crypto)) throw Error('当前浏览器环境不支持文件摘要，无法核对导入输入')
  const bytes = await file.arrayBuffer()
  if (bytes.byteLength !== file.size) throw Error('工作簿未读取完整')
  const digest = await sha256(new Uint8Array(bytes))
  const hashes = await Promise.all([...parts].map(async ([part, text]) => [part, await sha256(text)] as const))
  return new Map<string, string>([['工作簿', JSON.stringify([file.name, digest])], ...hashes])
}

/** 本次导入输入的只读基准。复核不得推进基准，换版必须由用户明确重新固定。 */
export class ExcelImportInput {
  /** 仅供本实例再次核对，不对外提供持久化或执行凭据。 */
  readonly #parts: ReadonlyMap<string, string>
  /** 仅保留本次原方案节点中的应用和库表身份，不缓存原业务行。 */
  readonly #targets: ReadonlySet<string>

  /** 只接受核对通过且已完成摘要计算的输入。 */
  private constructor(parts: ReadonlyMap<string, string>,targets:ReadonlySet<string>) {
    this.#parts = parts
    this.#targets = targets
  }

  /** 用同一设计实例的文件及完整声明建立比较基准。 */
  static async capture(input: Input): Promise<ExcelImportInput> {
    const targets=new Set(input.nodes.map(node=>JSON.stringify([key(node['relatedappid']),key(node['table'])])))
    return new ExcelImportInput(await fingerprints(input),targets)
  }

  /** 指定的业务目标必须出现在已核输入中。目标归属不能只靠文件名、同名表或可读的日志号。 */
  assertTarget(source:SchemeTarget):void {
    const physical=`${key(source.db)}@${key(source.table)}`
    if (source.db.includes('@')||source.table.includes('@')||
      !this.#targets.has(JSON.stringify([key(source.projectId),physical]))) throw Error('目标应用或库表不在原方案中')
  }

  /** 对原次所有有序输入摘要再做一次摘要。仅用于本地交接核对，不代替服务版本或许可。 */
  async digest():Promise<string> {
    return sha256(JSON.stringify([...this.#parts]))
  }

  /** 只为已明确提供运行输入的原次请求准备传输，异步核对期间不再读取可变调用参数。 */
  async prepareImport(input: Submission) {
    const projectId = key(input.projectId)
    if (input.nodes.some(node=>node['relatedappid'] !== projectId)) throw Error('配置节点不属于当前导入应用')
    if (!isRecord(input.runtime)) throw Error('缺少明确运行参数')
    const original = {...input, runtime:runtimeInput(input.runtime)}
    const common={file:original.file,encodingId:original.schemeId}
    const prepared=original.runtime.kind==='snapshot'
      ? Object.freeze({...common,kind:'snapshot',sheetConfigs:freezeExcelSheets(original)} as const)
      : Object.freeze({...common,...original.runtime})
    const changes = await this.compare(original)
    if (changes.length) throw Error(`导入输入已变化，未派发：${changes.join('、')}`)
    return prepared
  }

  /** 返回发生变化的维度。缺失或越界时直接失败，不产生“无变化”结果。 */
  async compare(input: Input): Promise<string[]> {
    const current = await fingerprints(input)
    return [...this.#parts.keys()].filter(part => current.get(part) !== this.#parts.get(part))
  }
}
