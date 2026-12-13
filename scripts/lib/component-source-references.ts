/**
 * @module scripts/lib/component-source-references
 * 职责：从 Vue 模板及脚本语法树定位组件调用，区分字面量与运行时选择。
 * 边界：只输出候选位置和成员名，不执行源码、不把未知选择归为命中。
 * AI用途：复核组件变更时按行回查别名、条件分支和动态输入。
 */
import ts from 'typescript'
import { parse, type SFCTemplateBlock } from 'vue/compiler-sfc'

type Location = {
  line: number
  kind: 'template' | 'node' | 'render' | 'conditional' | 'dynamic'
  members: string[]
}

type Query = { type: string; names: readonly string[] }

function key(node: ts.PropertyName): string {
  return ts.isIdentifier(node) || ts.isStringLiteralLike(node) ? node.text : ''
}

/** Vue 编译器提供原文件坐标，脚本片段则按其起始行修正。 */
export function componentSourceReferences(file: string, text: string, query: Query) {
  const names = new Set(query.names)
  const namespaces = new Set<string>()
  const locations: Location[] = []
  const matches = (name: string) => {
    const [prefix, member] = name.split('.')
    return names.has(name) || (prefix !== undefined && member !== undefined && namespaces.has(prefix) && names.has(member))
  }

  function classify(expression: ts.Expression): Location['kind'] | undefined {
    if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) return classify(expression.expression)
    if (ts.isStringLiteralLike(expression)) return expression.text === query.type ? 'node' : undefined
    if (ts.isConditionalExpression(expression)) {
      const branches = [classify(expression.whenTrue), classify(expression.whenFalse)]
      if (branches.some(branch => branch && branch !== 'dynamic')) return 'conditional'
      return branches.includes('dynamic') ? 'dynamic' : undefined
    }
    return matches(expression.getText()) ? 'render' : 'dynamic'
  }

  function script(source: string, start: number): void {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    for (const statement of tree.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)
        || statement.moduleSpecifier.text !== '@spark-appworks/spark-component' || statement.importClause?.isTypeOnly) continue
      const bindings = statement.importClause?.namedBindings
      if (!bindings) continue
      if (ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text)
      else for (const item of bindings.elements) {
        if (!item.isTypeOnly && names.has(item.propertyName?.text ?? item.name.text)) names.add(item.name.text)
      }
    }
    function visit(node: ts.Node): void {
      const line = () => start + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line
      if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer
        && namespaces.has(node.initializer.getText(tree))) {
        for (const item of node.name.elements) {
          if (item.propertyName && names.has(key(item.propertyName)) && ts.isIdentifier(item.name)) names.add(item.name.text)
        }
      }
      if (ts.isObjectLiteralExpression(node)) {
        const members = node.properties.flatMap(item => item.name ? [key(item.name)] : [])
        for (const prop of node.properties) {
          if (!ts.isPropertyAssignment(prop) || key(prop.name) !== 'type') continue
          const kind = classify(prop.initializer)
          if (!kind || (kind === 'dynamic' && !members.some(k => ['props', 'children', 'on'].includes(k)))) continue
          const props = node.properties.find(item => item.name && key(item.name) === 'props')
          const fields = props && ts.isPropertyAssignment(props) && ts.isObjectLiteralExpression(props.initializer)
            ? props.initializer.properties.flatMap(item => item.name ? [key(item.name)] : []) : []
          locations.push({ line: line(), kind, members: fields.filter(Boolean) })
        }
      }
      if (ts.isCallExpression(node) && ['h', 'createVNode'].includes(node.expression.getText(tree))) {
        const target = node.arguments[0]
        const kind = target && classify(target)
        if (kind) locations.push({ line: line(), kind, members: [] })
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
  }

  type TemplateChild = NonNullable<SFCTemplateBlock['ast']>['children'][number]
  function template(child: TemplateChild): void {
    if (child.type !== 1) return
    const line = child.loc.start.line
    const members = child.props.map(prop => prop.type === 6 ? prop.name : prop.arg?.loc.source ?? prop.name)
    if (matches(child.tag) || child.tag === query.type) locations.push({ line, kind: 'template', members })
    if (child.tag === 'component') {
      const selector = child.props.find(prop => prop.type === 6 ? prop.name === 'is' : prop.arg?.loc.source === 'is')
      if (selector?.type === 6) {
        if (selector.value?.content === query.type) locations.push({ line, kind: 'template', members })
      } else if (selector?.exp) {
        const tree = ts.createSourceFile(file, selector.exp.loc.source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
        const statement = tree.statements[0]
        const kind = statement && ts.isExpressionStatement(statement) ? classify(statement.expression) : 'dynamic'
        if (kind) locations.push({ line, kind, members })
      }
    }
    child.children.forEach(template)
  }

  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(text, { filename: file })
    if (errors.length) throw Error(`无法解析 Vue 文件 ${file}`)
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (block) script(block.content, block.loc.start.line)
    }
    descriptor.template?.ast?.children.forEach(template)
  } else script(text, 1)
  return locations.sort((a, b) => a.line - b.line)
}
