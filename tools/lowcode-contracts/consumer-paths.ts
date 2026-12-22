import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

/** 保留路径声明行。分派行只记录同一类中实际传入的常量。 */
type PathSite = {
  expression: string
  sourceLine: number
}

type Consumer = PathSite & {
  sourceFile: string
  scope: 'app-composition' | 'package' | 'test' | 'tooling'
  method?: string
  dispatches?: PathSite[]
}

function consumerScope(file: string): Consumer['scope'] {
  if (/(^|\/)(tests?|__tests__)\//.test(file) || /\.(test|spec)\.[^/]+$/.test(file)) return 'test'
  if (file.startsWith('src/')) return 'app-composition'
  if (file.startsWith('packages/')) return 'package'
  return 'tooling'
}

function isInstanceMethod(node: ts.Node): node is ts.MethodDeclaration {
  return ts.isMethodDeclaration(node) && !node.modifiers?.some(m => m.kind === ts.SyntaxKind.StaticKeyword)
}

/** 只追溯独占整段的私有方法形参。联合类型限值不能充当已调用的证据。 */
function dispatchSites(template: ts.TemplateExpression, lineOf: (node: ts.Node) => number): PathSite[] {
  const [span] = template.templateSpans
  if (!span || template.templateSpans.length !== 1 || !ts.isIdentifier(span.expression) ||
      !template.head.text.endsWith('/') || /[?#]/.test(template.head.text) || !/^(?:[/?#]|$)/.test(span.literal.text)) return []
  const method = ts.findAncestor(template, ts.isFunctionLike)
  if (!method || !isInstanceMethod(method) || !method.body || !ts.isIdentifier(method.name) ||
      !ts.isClassLike(method.parent) || !method.modifiers?.some(m => m.kind === ts.SyntaxKind.PrivateKeyword)) return []
  const name = method.name.text
  const suffix = span.literal.text
  const parameter = span.expression.text
  const index = method.parameters.findIndex(p => ts.isIdentifier(p.name) && p.name.text === parameter)
  const type = method.parameters[index]?.type
  if (!type || !ts.isUnionTypeNode(type)) return []
  const values = new Set<string>()
  for (const member of type.types) {
    if (!ts.isLiteralTypeNode(member) || !ts.isStringLiteral(member.literal) || !/^[\w.-]+$/.test(member.literal.text)) return []
    values.add(member.literal.text)
  }
  // 保守排除参数重赋值和同名遮蔽。
  let uses = 0
  function countUses(node: ts.Node): void {
    if (ts.isIdentifier(node) && node.text === parameter) uses++
    ts.forEachChild(node, countUses)
  }
  countUses(method.body)
  if (uses !== 1) return []
  const sites: PathSite[] = []
  function visit(node: ts.Node): void {
    if (ts.isClassLike(node) || (ts.isFunctionLike(node) && !ts.isArrowFunction(node))) return
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.kind === ts.SyntaxKind.ThisKeyword && node.expression.name.text === name) {
      const arg = node.arguments[index]
      if (arg && ts.isStringLiteralLike(arg) && values.has(arg.text) && !node.arguments.some(ts.isSpreadElement)) {
        sites.push({ expression: (template.head.text + arg.text + suffix).replace(/[?#].*$/s, ''), sourceLine: lineOf(node) })
      }
    }
    ts.forEachChild(node, visit)
  }
  for (const member of method.parent.members) {
    if (isInstanceMethod(member) && member.body) visit(member.body)
  }
  return sites
}

/** 只认同一请求对象中可见的显式方法。后续展开、计算属性或覆盖可能改变它。 */
function requestMethod(node: ts.Node): string | undefined {
  const field = node.parent
  if (!ts.isPropertyAssignment(field) || field.initializer !== node ||
      !/^(path|url)$/.test(field.name.getText()) || !ts.isObjectLiteralExpression(field.parent)) return
  let method: string | undefined
  let afterPath = false
  for (const entry of field.parent.properties) {
    if (entry === field) afterPath = true
    if (ts.isSpreadAssignment(entry) || ts.isComputedPropertyName(entry.name)) {
      if (afterPath) return
      method = undefined
    } else if (ts.isIdentifier(entry.name) || ts.isStringLiteral(entry.name)) {
      if (afterPath && entry !== field && entry.name.text === field.name.getText()) return
      if (entry.name.text !== 'method') continue
      method = ts.isPropertyAssignment(entry) && ts.isStringLiteralLike(entry.initializer)
        ? entry.initializer.text.toUpperCase() : undefined
    }
  }
  return method && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method) ? method : undefined
}

/** 用源文件语法保留模板片段，编码、对象和嵌套调用都只占一个插值位置。 */
export function scanConsumerPaths(sourceFile: string, source: string): Consumer[] {
  const consumers: Consumer[] = []
  if (!/\\?\/api\\?\//.test(source)) return consumers
  const scope = consumerScope(sourceFile)
  function scanScript(text: string, file: string, offset: number): void {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
    const lineOf = (node: ts.Node) => offset + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node)) return
      if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
        const value = ts.isTemplateExpression(node)
          ? node.head.text + node.templateSpans.map(span => '{dynamic}' + span.literal.text).join('')
          : node.text
        const expression = value.replace(/[?#].*$/s, '')
        if (/^\/api\/[^\s]+$/.test(expression)) {
          const consumer: Consumer = { expression, sourceFile, sourceLine: lineOf(node), scope }
          const method = requestMethod(node)
          if (method) consumer.method = method
          if (ts.isTemplateExpression(node)) {
            const sites = dispatchSites(node, lineOf)
            if (sites.length) consumer.dispatches = sites
          }
          consumers.push(consumer)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
  }
  if (sourceFile.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: sourceFile })
    if (errors.length) throw new Error(sourceFile + ' ' + errors.join('\n'))
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (block) scanScript(block.content, sourceFile + '.' + (block.lang ?? 'js'), block.loc.start.line - 1)
    }
  } else {
    scanScript(source, sourceFile, 0)
  }
  return consumers
}

/** 仅比对同形路径，保留同路径多方法和多控制器。静态常量与参数段不能互相推断。 */
export function pathShape(path: string): string {
  return path.split('/').map(segment => /^\{[\w.-]+\}$/.test(segment) ? '{}' : segment).join('/')
}
