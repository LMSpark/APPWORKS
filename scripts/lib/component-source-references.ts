/**
 * @module scripts/lib/component-source-references
 * 职责：从 Vue 模板及脚本语法树定位组件调用，区分字面量与运行时选择。
 * 边界：只输出候选位置和成员名，不执行源码、不把未知选择归为命中。
 * AI用途：复核组件变更时按行回查别名、条件分支和动态输入。
 */
import { supportsToolbarSlot } from '@spark-appworks/spark-component/runtime'
import { posix } from 'node:path'
import ts from 'typescript'
import { parse, type SFCTemplateBlock } from 'vue/compiler-sfc'

type Link = {source:string; member:string}
type ModuleLinks = {named:Map<string,Link>; stars:string[]; types:Set<string>; local:Set<string>}
type Origin = {typeOnly:true; file?:never; exportName?:never} | {file:string; exportName?:never} | {exportName:string; file?:never}

function moduleLinks(tree:ts.SourceFile): ModuleLinks {
  const imports=new Map<string,Link>()
  const named=new Map<string,Link>()
  const stars:string[]=[]
  const types=new Set<string>()
  const local=new Set<string>()
  for (const node of tree.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier) || node.importClause?.isTypeOnly) continue
    const source=node.moduleSpecifier.text
    const clause=node.importClause
    if (clause?.name) imports.set(clause.name.text,{source,member:'default'})
    const bindings=clause?.namedBindings
    if (bindings && ts.isNamedImports(bindings)) {
      for (const spec of bindings.elements) {
        if (!spec.isTypeOnly) imports.set(spec.name.text,{source,member:spec.propertyName?.text ?? spec.name.text})
      }
    }
  }
  for (const node of tree.statements) {
    if (ts.isExportAssignment(node) && !node.isExportEquals && ts.isIdentifier(node.expression)) {
      const link=imports.get(node.expression.text)
      if (link) named.set('default',link)
    }
    if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword)) {
      if (ts.isVariableStatement(node)) {
        for (const item of node.declarationList.declarations) if (ts.isIdentifier(item.name)) local.add(item.name.text)
      }
      if ((ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node)) && node.name) local.add(node.name.text)
    }
    if (!ts.isExportDeclaration(node)) continue
    const source=node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : undefined
    if (!node.exportClause && source && !node.isTypeOnly) stars.push(source)
    if (!node.exportClause || !ts.isNamedExports(node.exportClause)) continue
    for (const spec of node.exportClause.elements) {
      if (node.isTypeOnly || spec.isTypeOnly) {types.add(spec.name.text); continue}
      const member=spec.propertyName?.text ?? spec.name.text
      const link=source ? {source,member} : imports.get(member)
      if (link) named.set(spec.name.text,link)
      else local.add(spec.name.text)
    }
  }
  return {named,stars,types,local}
}

/** 具名转发优先。星号排除 default，不能从多个同名来源中猜选一个。 */
export function createComponentImportResolver(files: string[], read: (file: string) => string) {
  const known=new Set(files)
  const modules=new Map<string,ModuleLinks>()
  function trace(from:string, link:Link, visiting:Set<string>): Origin | undefined {
    const {source,member}=link
    if (source==='@spark-appworks/spark-component') return {exportName:member}
    if (!source.startsWith('.') && !source.startsWith('@/')) return undefined
    const path=source.startsWith('@/') ? posix.join('src',source.slice(2)) : posix.join(posix.dirname(from),source)
    if (path.endsWith('.vue')) return member==='default' && known.has(path) ? {file:path} : undefined
    const file=[path,path.replace(/\.js$/u,'.ts'),`${path}.ts`,`${path}.js`,`${path}/index.ts`,`${path}/index.js`].find(item=>known.has(item))
    if (!file) return undefined
    const identity=`${file}#${member}`
    if (visiting.has(identity)) return undefined
    const next=new Set(visiting).add(identity)
    let links=modules.get(file)
    if (!links) {
      links=moduleLinks(ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS))
      modules.set(file,links)
    }
    const explicit=links.named.get(member)
    if (explicit) return trace(file,explicit,next)
    if (links.local.has(member)) return undefined
    if (links.types.has(member)) return {typeOnly:true}
    if (member==='default') return undefined
    let result:Origin|undefined
    for (const star of links.stars) {
      const candidate=trace(file,{source:star,member},next)
      if (!candidate || (result && (result.file!==candidate.file || result.exportName!==candidate.exportName))) return undefined
      result=candidate
    }
    return result
  }
  return (from:string,source:string,member:string)=>trace(from,{source,member},new Set())
}

/** 仅接受直接返回 import 字面量的加载器，不执行工厂、展开项或计算属性。 */
function loaderPath(input:ts.Expression|undefined):string|undefined {
  if (!input) return undefined
  let loader:ts.Node=input
  if (ts.isObjectLiteralExpression(input)) {
    for (const prop of input.properties) {
      if (ts.isSpreadAssignment(prop) || ts.isComputedPropertyName(prop.name)) return undefined
      if (key(prop.name)==='loader') loader=ts.isPropertyAssignment(prop)?prop.initializer:prop
    }
  }
  if (!ts.isArrowFunction(loader) && !ts.isFunctionExpression(loader) && !ts.isMethodDeclaration(loader)) return undefined
  let body=loader.body
  if (body && ts.isBlock(body)) {
    const first=body.statements[0]
    if (body.statements.length!==1 || !first || !ts.isReturnStatement(first)) return undefined
    body=first.expression
  }
  const path=body && ts.isCallExpression(body) && body.expression.kind===ts.SyntaxKind.ImportKeyword ? body.arguments[0] : undefined
  return path && ts.isStringLiteralLike(path) ? path.text : undefined
}

type Location = {
  line: number
  kind: 'template' | 'node' | 'render' | 'conditional' | 'dynamic'
  members: string[]
}

type Query = {
  type: string
  names: readonly string[]
  resolveImport?: ReturnType<typeof createComponentImportResolver>
  onLocalTag?: (source: string, line: number) => void
}

function key(node: ts.PropertyName): string {
  return ts.isIdentifier(node) || ts.isStringLiteralLike(node) ? node.text : ''
}

/** Vue 编译器提供原文件坐标，脚本片段则按其起始行修正。 */
export function componentSourceReferences(file: string, text: string, query: Query) {
  const names = new Set(query.names)
  const localTags = new Map<string, string>()
  const namespaces = new Set<string>()
  const loaders = new Set<string>()
  const unknown = new Set<string>()
  const bindings = new Map<string, {source:string; member:string}>()
  const asynchronous = new Set<string>()
  function bind(local:string,source:string,member:string) {
    bindings.set(local,{source,member})
    if (source === 'vue' && member === 'defineAsyncComponent') loaders.add(local)
  }
  function resolveTag(name:string) {
    const entry = bindings.get(name)
    if (!entry) return
    const target = query.resolveImport?.(file,entry.source,entry.member)
    if (target?.file) localTags.set(name,target.file)
    else if (target?.exportName && query.names.includes(target.exportName)) names.add(name)
    else if (asynchronous.has(name) || (!target && (entry.source.startsWith('.') || entry.source.startsWith('@/')))) unknown.add(name)
  }
  const locations: Location[] = []
  const matches = (name: string) => {
    const [prefix, member, nested] = name.split('.')
    return names.has(name) || (nested === undefined && prefix !== undefined && member !== undefined && namespaces.has(prefix) && names.has(member))
  }

  // 绑定的值可能为空。只报告声明区域，不把动态内容当作已装载组件。
  function projectedBindings(tag: string, members: string[]): string[] {
    if (query.type !== 'r-toolbar' && query.type !== 'r-filter') return []
    const entry = bindings.get(tag)
    const [prefix, member, nested] = tag.split('.')
    const name = entry ? entry.source === '@spark-appworks/spark-component' ? entry.member
      : query.resolveImport?.(file, entry.source, entry.member)?.exportName
      : prefix && namespaces.has(prefix) && !nested ? member : undefined
    if (name === 'FieldJson') return projectedSlots('r-json', members)
    if (!name?.startsWith('Renderer')) return []
    const host = name.replace(/^Renderer/u, 'r').replace(/[A-Z]/gu, letter => `-${letter.toLowerCase()}`)
    return projectedSlots(host, members)
  }

  function projectedSlots(host: string, members: string[]): string[] {
    if (query.type === 'r-filter') return host === 'r-table'
      ? members.filter(slot => slot === 'filter' || slot === 'bind') : []
    if (query.type !== 'r-toolbar') return []
    // JSON 的运行模式及区域内容由消费者复核。
    if (host === 'r-json') return members.filter(slot => slot === 'toolbar' || slot === 'bind')
    return members.filter(slot => supportsToolbarSlot(host, slot === 'bind' ? 'toolbar' : slot))
  }

  function classify(expression: ts.Expression): Location['kind'] | undefined {
    if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) return classify(expression.expression)
    if (ts.isStringLiteralLike(expression)) return expression.text === query.type ? 'node' : undefined
    if (ts.isConditionalExpression(expression)) {
      const branches = [classify(expression.whenTrue), classify(expression.whenFalse)]
      if (branches.some(branch => branch && branch !== 'dynamic')) return 'conditional'
      return branches.includes('dynamic') ? 'dynamic' : undefined
    }
    resolveTag(expression.getText())
    return matches(expression.getText()) ? 'render' : 'dynamic'
  }

  function script(content: string, start: number): void {
    const tree = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    for (const statement of tree.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)
        || statement.importClause?.isTypeOnly) continue
      const source = statement.moduleSpecifier.text
      const local = statement.importClause?.name
      if (local) bind(local.text,source,'default')
      const imported = statement.importClause?.namedBindings
      if (!imported) continue
      if (ts.isNamespaceImport(imported)) {
        if (source === '@spark-appworks/spark-component') namespaces.add(imported.name.text)
      } else for (const item of imported.elements) {
        if (item.isTypeOnly) continue
        const member = item.propertyName?.text ?? item.name.text
        bind(item.name.text,source,member)
        if (source === '@spark-appworks/spark-component' && query.names.includes(member)) names.add(item.name.text)
      }
    }
    // Only top-level constant bindings are visible to the template without evaluating application code.
    for (const statement of tree.statements) {
      if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isObjectBindingPattern(declaration.name) && declaration.initializer && namespaces.has(declaration.initializer.getText(tree))) {
          for (const item of declaration.name.elements) {
            if (!ts.isIdentifier(item.name) || item.dotDotDotToken) continue
            bind(item.name.text, '@spark-appworks/spark-component', item.propertyName ? key(item.propertyName) : item.name.text)
          }
        }
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue
        const target = declaration.initializer.getText(tree)
        const init = declaration.initializer
        if (ts.isCallExpression(init) && loaders.has(init.expression.getText(tree))) {
          asynchronous.add(declaration.name.text)
          const path = loaderPath(init.arguments[0])
          if (path) bind(declaration.name.text,path,'default')
          else unknown.add(declaration.name.text)
          continue
        }
        const [prefix, member, nested] = target.split('.')
        if (prefix && member && !nested && namespaces.has(prefix)) bind(declaration.name.text, '@spark-appworks/spark-component', member)
        const imported = bindings.get(target)
        if (imported) bindings.set(declaration.name.text,imported)
        if (asynchronous.has(target)) asynchronous.add(declaration.name.text)
        if (unknown.has(target)) unknown.add(declaration.name.text)
        const source = localTags.get(target)
        if (source) localTags.set(declaration.name.text, source)
        else if (matches(target)) names.add(declaration.name.text)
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
          // 脚本声明的容器也会生成隐式子组件。只提取属性名，展开与动态键留给运行时复核。
          let host = prop.initializer
          while (ts.isParenthesizedExpression(host) || ts.isAsExpression(host) || ts.isSatisfiesExpression(host)) host = host.expression
          if (ts.isStringLiteralLike(host) && (query.type === 'r-filter' || query.type === 'r-toolbar')) {
            const keys = node.properties.flatMap(item => {
              if (!item.name || ts.isComputedPropertyName(item.name)) return ['bind']
              if (key(item.name) !== 'props') return []
              if (!ts.isPropertyAssignment(item) || !ts.isObjectLiteralExpression(item.initializer)) return ['bind']
              return item.initializer.properties.map(field => !field.name || ts.isComputedPropertyName(field.name) ? 'bind' : key(field.name))
            })
            const slots = projectedSlots(host.text, [...new Set(keys)])
            if (slots.length) locations.push({line: line(), kind: 'dynamic', members: slots})
          }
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
        const via = target && localTags.get(target.getText(tree))
        if (via) query.onLocalTag?.(via,line())
        else if (kind) {
          const props = node.arguments[1]
          const keys = props && ts.isObjectLiteralExpression(props)
            ? props.properties.map(item => item.name ? key(item.name) : 'bind') : props ? ['bind'] : []
          locations.push({line: line(), kind, members: projectedBindings(target.getText(tree), keys)})
        }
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
    const pascal = child.tag.replace(/(?:^|-)([a-z])/gu, (_, letter: string) => letter.toUpperCase())
    resolveTag(child.tag)
    resolveTag(pascal)
    const source = localTags.get(child.tag) ?? localTags.get(pascal)
    if (source) query.onLocalTag?.(source, line)
    else if (unknown.has(child.tag) || unknown.has(pascal)) locations.push({line,kind:'dynamic',members})
    else if (matches(child.tag) || (child.tag.includes('-') && names.has(pascal)) || child.tag === query.type) {
      locations.push({ line, kind: 'template', members })
    }
    else if (query.type === 'r-toolbar' || query.type === 'r-filter') {
      const slots = child.props.flatMap(prop => prop.type === 7 && prop.name === 'bind'
        ? [prop.arg?.type === 4 && prop.arg.isStatic ? prop.arg.content : 'bind'] : [])
      const areas = projectedBindings(child.tag.includes('-') ? pascal : child.tag, slots)
      if (areas.length) locations.push({line, kind: 'dynamic', members: areas})
    }
    if (child.tag === 'component') {
      const selector = child.props.find(prop => prop.type === 6 ? prop.name === 'is' : prop.arg?.loc.source === 'is')
      if (selector?.type === 6) {
        if (selector.value?.content === query.type) locations.push({ line, kind: 'template', members })
      } else if (selector?.exp) {
        const tree = ts.createSourceFile(file, selector.exp.loc.source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
        const statement = tree.statements[0]
        const kind = statement && ts.isExpressionStatement(statement) ? classify(statement.expression) : 'dynamic'
        const via = localTags.get(selector.exp.loc.source.trim())
        if (via) query.onLocalTag?.(via,line)
        else if (kind) locations.push({ line, kind, members })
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
