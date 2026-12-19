/**
 * @module @spark-appworks/spark-component:components/containers/filter/expression/FilterExpressionEditor/FilterExpressionEditor.props
 * 职责：完整过滤编辑器的输入和可保留不完整状态的草稿。边界：正式树解析与校验归 DataViewFilter；AI用途：可用此入口理解编辑与应用的区别。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { reactive } from 'vue'
import { isRecord } from '@spark-appworks/spark-utils'
import {
  DataViewFilter, getDataViewFilterFieldOperators, getDataViewFilterFunctionDefinitions, isUnaryDataViewFilterOperator,
} from '@spark-appworks/spark-data'
import type * as Data from '@spark-appworks/spark-data'

/** 完整过滤编辑输入；默认递归条件树，辅助JSON树/文本复用仓内编辑器并编辑同一表达式。字段与函数上下文用于校验，应用错误由父级查询 owner 回传。 */
export type FilterExpressionEditorProps = {
  /** 默认dialog确认后应用；inline条件树有效修改立即提交，未完成输入保留为草稿。JSON仍显式应用；取消恢复已接受条件，整行撤销由DataView负责。 */
  display?: 'dialog' | 'inline'
  /** 弹窗入口的摘要样式；box为输入框，inline为参考页的行内文本链接。与display编辑模式不同。 */
  displayMode?: 'box' | 'inline'
  /** 空条件入口提示；省略或undefined为“空”，显式空字符串保留。 */
  placeholder?: string | undefined
  /** 条件编辑窗口标题；省略或undefined为“过滤设置”，不改变过滤定义。 */
  title?: string | undefined
  /** 是否显示快捷清空入口；默认true，false不禁止通过条件树编辑得到空条件，也不改变数据权限。 */
  clearable?: boolean | undefined
  /** 常规窗口宽度；默认980px，数值按像素处理，字符串接受CSS宽度；全屏时忽略。 */
  dialogWidth?: string | number | undefined
  /** 视口宽度小于等于该像素值时自动全屏；默认900，0或负数禁用；仅作用于过滤窗口。 */
  autoFullscreenBelow?: number | undefined
  /** 未应用草稿或编辑弹窗存在时为true；接受应用、取消及释放后为false，不表示已保存。 */
  onEditingChange?: (editing: boolean) => void
  /** 由调用方绑定的过滤表达式树。 */
  modelValue?: Data.DataViewFilterTree | undefined
  /** 字段名称是条件身份，label用于显示；排除isComputed框架列及computeExpression本地计算列，树和JSON应用共用此查询字段目录。type选择常量输入类型。 */
  columns: readonly Data.DataColumn[]
  /** 消费端支持的运算符子集，与字段类型规则取交集；省略沿用字段默认值，空数组不允许条件应用。原不支持的条件保留并诊断，JSON和条件树共用校验。 */
  allowedOperators?: readonly Data.DataViewFilterOperator[]
  /** 为取值函数提供字段和参数候选。 */
  functionContext?: Data.DataViewFilterFunctionContext
  /** 限制条件组可嵌套的层数。 */
  maxDepth?: number
  /** 限制草稿可包含的条件数量。 */
  maxRules?: number
  /** 禁止用户在当前交互中修改或选择。 */
  disabled?: boolean
  /** 可浏览完整条件树和JSON，但不得修改、清空或应用；不会通知存在待提交编辑。disabled仍禁止打开。 */
  readonly?: boolean
  /** 表达式通过本地编辑后应用失败的原因。 */
  applyError?: string | null | undefined
}

/** 条件编辑草稿；内部 id 定位节点，valueText 原样保留尚未合法的 JSON。 */
export type FilterExpressionEditorCondition = {
  /** 编辑草稿内定位单条条件的标识。 */
  id: number
  /** 区分记录或条件在当前结构中的类别。 */
  kind: 'condition'
  /** 当前条件要比较的字段名。 */
  field: string
  /** 按字段类型选择的比较规则。 */
  operator: Data.DataViewFilterOperator
  /** 未输入与显式空字符串不同；文本保留无效 JSON 草稿。 */
  valueText: string
}
/** AND/OR 分组草稿；区分原有空组与尚未补全的新组。 */
export type FilterExpressionEditorGroup = {
  /** 编辑草稿内定位嵌套条件组的标识。 */
  id: number
  /** 区分记录或条件在当前结构中的类别。 */
  kind: 'group'
  /** 声明组内条件满足全部或任一。 */
  logic: 'and' | 'or'
  /** 保留编辑顺序的子组和比较条件。 */
  children: FilterExpressionEditorNode[]
  /** 只允许已存在的空分组原样保存，新空分组须补全或显式删除。 */
  existing: boolean
}
/** 递归编辑节点，由条件或分组组成，不能直接提交为正式过滤树。 */
export type FilterExpressionEditorNode = FilterExpressionEditorCondition | FilterExpressionEditorGroup
/** 草稿检查结果；仅成功分支提供可应用的正式树，失败分支保留路径诊断。 */
type FilterExpressionEditorCheck = {
  /** 检查是否通过当前表达式约束。 */
  ok: true; tree: Data.DataViewFilterTree }
  | {
    /** 检查是否通过当前表达式约束。 */
    ok: false; issues: readonly Data.DataViewFilterIssue[] }

/** 编辑草稿只负责交互及不完整状态；公开树校验始终由 DataViewFilter 执行。 */
export class FilterExpressionEditorDraft {
  /** 条件摘要与条件行共用同一运算符文案。 */
  static readonly operatorLabels: Readonly<Record<Data.DataViewFilterOperator, string>> = {
    eq: '等于', ne: '不等于', gt: '大于', gte: '大于等于', lt: '小于', lte: '小于等于',
    'is-null': '为空', 'is-not-null': '不为空', contains: '包含', 'not-contains': '不包含',
    'starts-with': '以…开始', 'not-starts-with': '不以…开始', 'ends-with': '以…结束', 'not-ends-with': '不以…结束',
    in: '在列表中', 'not-in': '不在列表中', 'is-empty': '为空字符串', 'is-not-empty': '不为空字符串',
  }

  /** 参考组件的递归摘要；括号保留组关系，字段标题不替换字段身份，不执行表达式。 */
  static summarize(input: Readonly<{
    tree: Data.DataViewFilterTree | undefined
    columns: readonly Data.DataColumn[]
    context?: Data.DataViewFilterFunctionContext
    root?: boolean
  }>): string {
    const {tree, columns, context = {}, root = true} = input
    if (!tree) return ''
    if ('logic' in tree) {
      const parts = tree.filters.map(child => this.summarize({tree: child, columns, context, root: false}))
      const content = parts.join(tree.logic === 'and' ? ' 并且 ' : ' 或者 ')
      return root || parts.length <= 1 ? content : `（${content}）`
    }
    const label = columns.find(column => column.name === tree.field)?.label
    const field = label === '' ? tree.field : label ?? tree.field
    const condition = `${field} ${this.operatorLabels[tree.operator]}`
    return isUnaryDataViewFilterOperator(tree.operator) ? condition : `${condition} ${this.summarizeValue(tree.value, context)}`
  }

  /** 条件行与摘要共用函数说明，密码成员始终不进入显示文本。 */
  static summarizeValue(value: Data.DataViewFilterJsonValue | undefined, context: Data.DataViewFilterFunctionContext = {}): string {
    if (value === undefined) return ''
    if (!isRecord(value) || typeof value['Type'] !== 'string') return JSON.stringify(value)
    const definition = getDataViewFilterFunctionDefinitions(context).find(item => item.type === value['Type'])
    const detail = definition?.fields.filter(item => item.control !== 'password' && item.key in value)
      .map(item => `${item.label}：${JSON.stringify(value[item.key])}`).join('，')
    return `${definition?.label ?? value['Type']}${detail ? `（${detail}）` : ''}`
  }

  /** 所有编辑条件所属的顶层分组。 */
  readonly root: FilterExpressionEditorGroup
  private sequence = 0
  private readonly syntheticRoot: boolean
  private readonly originalFunctions = new Set<string>()

  /** 查询条件只选择来源字段；框架标识与读取后计算的值不作为查询输入，旧条件保留原文并由校验诊断。 */
  static fields(columns: readonly Data.DataColumn[],allowedOperators?:readonly Data.DataViewFilterOperator[]): ReadonlyArray<Data.DataViewFilterField & Pick<Data.DataColumn, 'label'>> {
    return DataViewFilter.fields(columns).map(field=>allowedOperators===undefined?field:{...field,operators:getDataViewFilterFieldOperators(field).filter(operator=>allowedOperators.includes(operator))})
  }

  /** 从已有正式树创建独立草稿；缺失树或单条件用临时根组承接编辑。 */
  constructor(tree?: Data.DataViewFilterTree) {
    this.syntheticRoot = tree === undefined || 'field' in tree
    const node = tree === undefined ? undefined : this.read(tree)
    const root: FilterExpressionEditorGroup = node?.kind === 'group' ? node : {
      id: ++this.sequence, kind: 'group', logic: 'and', children: node ? [node] : [], existing: false,
    }
    this.root = reactive(root)
  }

  /** 用户显式新增时取当前可用字段及其首个合法运算符；不修写已存在条件。 */
  addCondition(group: FilterExpressionEditorGroup, fields: readonly Data.DataViewFilterField[]): void {
    const field=fields.find(item=>getDataViewFilterFieldOperators(item).length>0)
    group.children.push({ id: ++this.sequence, kind: 'condition', field: field?.name??'', operator: field?getDataViewFilterFieldOperators(field)[0]??'eq':'eq', valueText: '' })
  }

  /** 新增子组包含一条待填条件，使用同一字段目录并计入条件数上限。 */
  addGroup(group: FilterExpressionEditorGroup, fields: readonly Data.DataViewFilterField[]): void {
    const child:FilterExpressionEditorGroup={ id: ++this.sequence, kind: 'group', logic: 'and', children: [], existing: false }
    this.addCondition(child,fields);group.children.push(child)
  }

  /** 递归统计草稿中的比较条件数。 */
  countRules(node: FilterExpressionEditorNode = this.root): number {
    return node.kind === 'condition' ? 1 : node.children.reduce((sum, child) => sum + this.countRules(child), 0)
  }

  /** 校验草稿的字段引用与分组约束。 */
  check(context: Data.DataViewFilterValidationContext): FilterExpressionEditorCheck {
    const issues: Data.DataViewFilterIssue[] = []
    const source = this.write(this.root, '$', issues)
    if (issues.length > 0) return { ok: false, issues }
    const checked = this.checkInput(source, context)
    if (!checked.ok) return checked
    const tree = checked.tree
    return this.syntheticRoot && 'logic' in tree && tree.logic === 'and' && tree.filters.length === 1 && tree.filters[0]
      ? { ok: true, tree: tree.filters[0] } : { ok: true, tree }
  }

  /** 检查输入能否作为有效过滤条件。 */
  checkInput(source: unknown, context: Data.DataViewFilterValidationContext): FilterExpressionEditorCheck {
    const parsed = DataViewFilter.parse(source)
    if (!parsed.ok) return parsed
    const { valueFunctions, ...treeContext } = context
    const issues = [...parsed.value.validate(treeContext)]
    const available = valueFunctions ? getDataViewFilterFunctionDefinitions(valueFunctions) : []
    const visit = (node: Data.DataViewFilterTree, path: string): void => {
      if ('logic' in node) { node.filters.forEach((child, index) => visit(child, `${path}.filters[${index}]`)); return }
      const value = node.value
      if (valueFunctions === undefined || value === null || typeof value !== 'object' || Array.isArray(value) || !('Type' in value)) return
      if (!available.some(item => item.type === value['Type']) && this.originalFunctions.has(JSON.stringify(value))) return
      issues.push(...DataViewFilter.condition(node).validate({ fields: context.fields, valueFunctions })
        .filter(issue => issue.path.startsWith('$.value'))
        .map(issue => ({ ...issue, path: path + issue.path.slice(1) })))
    }
    const tree = parsed.value.toJSON()
    visit(tree, '$')
    return issues.length > 0 ? { ok: false, issues } : { ok: true, tree }
  }

  private read(tree: Data.DataViewFilterTree): FilterExpressionEditorNode {
    const id = ++this.sequence
    if ('field' in tree && tree.value !== null && typeof tree.value === 'object' && !Array.isArray(tree.value) && 'Type' in tree.value) this.originalFunctions.add(JSON.stringify(tree.value))
    return 'field' in tree ? {
      id, kind: 'condition', field: tree.field, operator: tree.operator,
      valueText: tree.value === undefined ? '' : JSON.stringify(tree.value),
    } : {
      id, kind: 'group', logic: tree.logic, children: tree.filters.map(child => this.read(child)), existing: true,
    }
  }

  private write(node: FilterExpressionEditorNode, path: string, issues: Data.DataViewFilterIssue[]): unknown {
    if (node.kind === 'group') {
      if (!node.existing && node.children.length === 0) issues.push({ code: 'invalid-node', path, message: '新分组尚未添加条件；清空过滤请使用“清空”' })
      return { logic: node.logic, filters: node.children.map((child, index) => this.write(child, `${path}.filters[${index}]`, issues)) }
    }
    if (isUnaryDataViewFilterOperator(node.operator)) return { field: node.field, operator: node.operator }
    if (node.valueText === '') return { field: node.field, operator: node.operator }
    try {
      const value: unknown = parseJsonValue(node.valueText)
      return { field: node.field, operator: node.operator, value }
    } catch {
      issues.push({ code: 'invalid-json', path: `${path}.value`, message: '条件值不是有效 JSON' })
      return { field: node.field, operator: node.operator }
    }
  }
}
