/**
 * @module @spark-appworks/spark-batch:excel-import/input
 * 职责：按完整方案的正式键核对工作簿、目标、映射和规则，识别同名换件及非当前节点的改动。
 * 边界：只留本次核对摘要。模板路径不证明模板字节，内容相同不证明授权、文件格式或执行成功。
 * AI用途：对同一方案重新取得完整可读投影后比对，不使用当前页或编辑草稿。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {sha256} from '@spark-appworks/spark-utils'

/** 每次固定和复核均由调用方从原范围重新取得全部配置及用户本次选择的文件。 */
type Input = Readonly<{
  /** 待导入原件，绝不作为已上传的模板。 */
  file: File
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
}>

function key(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw Error('导入配置缺少有效身份、目标或字段名')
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
  const parts = new Map([
    ['方案', projection([scheme], 'rowid')],
    ['模板引用', JSON.stringify(templatePath)],
    ['配置节点', projection(nodes, 'rowid')],
    ['字段映射', projection(fields, 'rowid')],
    ['转换规则', projection(rules, 'id')],
  ])
  if (!('subtle' in crypto)) throw Error('当前浏览器环境不支持文件摘要，无法核对导入输入')
  const bytes = await file.arrayBuffer()
  if (bytes.byteLength !== file.size) throw Error('工作簿未读取完整')
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hashes = await Promise.all([...parts].map(async ([part, text]) => [part, await sha256(text)] as const))
  return new Map<string, string>([['工作簿', JSON.stringify([file.name, ...new Uint8Array(digest)])], ...hashes])
}

/** 本次导入输入的只读基准。复核不得推进基准，换版必须由用户明确重新固定。 */
export class ExcelImportInput {
  /** 仅供本实例再次核对，不对外提供持久化或执行凭据。 */
  readonly #parts: ReadonlyMap<string, string>

  /** 只接受核对通过且已完成摘要计算的输入。 */
  private constructor(parts: ReadonlyMap<string, string>) {
    this.#parts = parts
  }

  /** 用同一设计实例的文件及完整声明建立比较基准。 */
  static async capture(input: Input): Promise<ExcelImportInput> {
    return new ExcelImportInput(await fingerprints(input))
  }

  /** 返回发生变化的维度。缺失或越界时直接失败，不产生“无变化”结果。 */
  async compare(input: Input): Promise<string[]> {
    const current = await fingerprints(input)
    return [...this.#parts.keys()].filter(part => current.get(part) !== this.#parts.get(part))
  }
}
