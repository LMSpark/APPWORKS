/**
 * @module app:lowcode/data-space/model-source/rename/model-rename-tools
 * 职责：经正式工具资源视图核查静态绑定，由DataSet保存改名差异。
 * 边界：不改导航、不改脚本，不将未挂载工具或原生Vue视为已扫描。
 * AI用途：模型注册名变更的工具引用预览及分步恢复。
 */
import {buildDataViewKey, parseDataViewKey, SparkNodeTree, type DataSet, type DataView, type DataRow} from '@spark-appworks/spark-data'
import {ProjectToolResource} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import type {ModelNameChange} from './model-rename-references'

/** 约束工具引用核对所用的空间和元数据实例。 */
export type ModelRenameToolsScopeInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 本次改写前用于校验的值。 */
  before: string
  /** 应用本次改写后预期的值。 */
  after: string
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive: () => void
  /** 需要核对输出及下游引用的字段名集合。 */
  fieldNames: ReadonlyMap<string, string>
}>

/** 指定改名前后名称和字段范围，读取工具时复核原工作区。 */
export type ModelRenameToolsPrepareInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 本次改写前用于校验的值。 */
  before: string
  /** 应用本次改写后预期的值。 */
  after: string
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive: () => void
  /** 需要核对输出及下游引用的字段名集合。 */
  fieldNames?: ReadonlyMap<string, string>
}>

type ModelRenameToolsFileRowInput = Readonly<{view: DataView; pageId: string; fileName: string; versionId?: string}>

type RulePropsWalkInput = Readonly<{value: Record<string, unknown>; path: string; inherited?: string | null; documentChildren?: boolean; componentType?: string}>

/** 本次改名的工具工作文件计划；只保存正式声明的静态完整绑定。 */
export class LowcodeDataSpaceModelRenameTools {
  private readonly dataSet: DataSet
  private readonly targetId: string
  private readonly before: string
  private readonly after: string
  private readonly assertLive: () => void
  private readonly fieldNames: ReadonlyMap<string, string>
  /** 已确认的静态属性变更，供原预览DataView显示。 */
  readonly changes: ModelNameChange[] = []
  /** 本次完整读取的蓝图工具身份，不代表整个服务端工具库。 */
  readonly pageIds: string[] = []
  readonly #files = new Map<string, {rule: string; script: string; next: string}>()
  #catalog: Array<{pageId: string; versions: string[]}> = []
  readonly #writes = new Map<string, {view: DataView; next: string; signature: string}>()

  /** 固定空间、新旧注册名及同时变化的输出名；字段映射不用于字符串全局替换。 */
  private constructor(scope: ModelRenameToolsScopeInput) {
    this.dataSet = scope.dataSet
    this.targetId = scope.targetId
    this.before = scope.before
    this.after = scope.after
    this.assertLive = scope.assertLive
    this.fieldNames = scope.fieldNames
  }

  /** 从正式远端蓝图读取去重工具及规则/脚本；任何读取失败或未解析旧名脚本均拒绝预览。 */
  static async prepare(input: ModelRenameToolsPrepareInput): Promise<LowcodeDataSpaceModelRenameTools> {
    const fieldNames = input.fieldNames ?? new Map()
    const plan = new LowcodeDataSpaceModelRenameTools({dataSet: input.dataSet, targetId: input.targetId, before: input.before, after: input.after, assertLive: input.assertLive, fieldNames})
    plan.#catalog = await plan.inventory()
    plan.pageIds.push(...plan.#catalog.map(item => item.pageId))
    await plan.checkPublished()
    for (const pageId of plan.pageIds) {
      const rule = await plan.readFile(pageId, 'rule.json')
      const script = await plan.readFile(pageId, 'script.js')
      plan.assertScript(pageId, script)
      const parsed = plan.patch(pageId, rule)
      plan.changes.push(...parsed.changes)
      plan.#files.set(pageId, {rule, script, next: parsed.text})
    }
    await plan.assertCatalog()
    return plan
  }

  /** 解绑只检查工作文件和发布指针指向的文件，不生成或提交页面改写。 */
  static async assertUnreferenced(input: Pick<ModelRenameToolsScopeInput,'dataSet'|'targetId'|'before'|'assertLive'>): Promise<void> {
    const tools = new LowcodeDataSpaceModelRenameTools({...input, after: input.before, fieldNames: new Map()})
    const catalog = await tools.inventory()
    for (const {pageId, versions} of catalog) {
      for (const version of ['', ...versions]) {
        const rule = await tools.readFile(pageId, 'rule.json', version)
        const script = await tools.readFile(pageId, 'script.js', version)
        if (script.includes(input.before)) throw new Error(`工具 ${pageId} ${version || '工作文件'} 脚本可能引用 ${input.before}，请先核对`)
        tools.patch(pageId, rule, true)
      }
    }
    if (JSON.stringify(await tools.inventory()) !== JSON.stringify(catalog)) throw new Error('工具清单或发布指针已变化，请重新确认解绑')
  }

  private async inventory(): Promise<Array<{pageId: string; versions: string[]}>> {
    const view = await this.query('ProjectToolCatalog', {})
    try {return view.rows.map(row => {
      const versions: unknown = row['versions']
      if (typeof row['pageId'] !== 'string' || !Array.isArray(versions) || versions.some(item => typeof item !== 'string')) throw new Error('工具清单返回身份无效')
      return {pageId: row['pageId'], versions: versions.map(item => String(item))}
    })} finally {view.dataTable?.destroyView(view.viewId)}
  }

  private async query(name: keyof typeof ProjectToolResource.resources, context: Record<string, unknown>): Promise<DataView> {
    this.assertLive()
    const source = this.dataSet.getView(name, 'default')
    const resourceType = name === 'ProjectToolCatalog' ? ProjectToolResource.catalogResource.resourceType : 'file'
    if (!source || source.dataTable?.resourceType !== resourceType || source.dataTable.resourceId !== ProjectToolResource.resources[name]) throw new Error(`正式元空间缺少工具资源 ${name}，请升级配置`)
    const view = source.createQueryView(`modelRenameTool:${crypto.randomUUID()}`)
    try {
      view.configure({queryContext: context, commitMode: 'staged', filterExpression: {logic: 'and', filters: []}, fieldProjection: [], queryConfig: {allPages: true, maxRows: 50000}})
      const loaded = await view.loadFromServer({singleFlight: false}); this.assertLive()
      if (!loaded.success || view.nextPageAvailable === true || view.total !== view.rows.length) throw new Error(loaded.message ?? '工具资源未完整读取')
      for (const row of view.rows) for (const field of Object.keys(row).filter(key => key !== '_pk')) {
        if (view.fieldAccess(row, field).read !== 'visible') throw new Error('工具依赖字段不可读')
      }
      return view
    } catch (cause) {view.dataTable?.destroyView(view.viewId); throw cause}
  }

  private async readFile(pageId: string, fileName: string, versionId = ''): Promise<string> {
    const view = await this.query('ProjectToolFile', {pageId, fileName, versionId})
    try {
      const row = this.fileRow({view, pageId, fileName, versionId})
      const text = row['text']
      if (typeof text !== 'string') throw new Error('工具文件正文无效')
      return text
    } finally {view.dataTable?.destroyView(view.viewId)}
  }

  private fileRow(input: ModelRenameToolsFileRowInput): DataRow {
    const versionId = input.versionId ?? ''
    const row = input.view.rows[0]
    if (input.view.rows.length !== 1 || row?.['pageId'] !== input.pageId || row['fileName'] !== input.fileName || row['versionId'] !== versionId || typeof row['text'] !== 'string') throw new Error('工具文件查询身份不一致')
    if (!versionId && row['localDirty'] === true) throw new Error(`工具 ${input.pageId} 有本地编辑，请先处理`)
    return row
  }

  private signature(view: DataView): string {
    return JSON.stringify([view.queryContext, view.filterExpression, view.rows.map(row => {
      const key = view.getPkKey(row)
      if (key === undefined) throw new Error('工具文件缺少查询主键')
      return view.getEditingRow(key) ?? row
    })])
  }

  private async writeFile(pageId: string, expected: string, next: string): Promise<void> {
    let pending = this.#writes.get(pageId)
    if (pending && (pending.view.destroyed || this.signature(pending.view) !== pending.signature)) throw new Error('工具命令视图已被其他编辑改变，不能覆盖')
    if (pending && pending.next !== next) {
      // 显式协调已经核对远端和全部引用，才允许用新基线重建本命令的编辑。
      pending.view.discardPendingChanges(); pending.view.dataTable?.destroyView(pending.view.viewId)
      this.#writes.delete(pageId); pending = undefined
    }
    if (!pending) {
      const view = await this.query('ProjectToolFile', {pageId, fileName: 'rule.json', versionId: ''})
      try {
        const row = this.fileRow({view, pageId, fileName: 'rule.json'}), text = row['text']
        if (text !== expected && text !== next) throw new Error(`工具 ${pageId} 远端原文已变化`)
        if (text === next) {view.dataTable?.destroyView(view.viewId); return}
        const key = view.getPkKey(row)
        if (key === undefined) throw new Error('工具文件缺少查询主键')
        view.updateEditingValue(key, 'text', next)
        pending = {view, next, signature: this.signature(view)}; this.#writes.set(pageId, pending)
      } catch (cause) {view.dataTable?.destroyView(view.viewId); throw cause}
    }
    const {view} = pending
    const result = await this.dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId}]})
    this.assertLive()
    if (!result.success) throw new Error(result.message ?? '工具文件保存未确认')
    if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw new Error('工具文件仍有未确认修改')
    this.#writes.delete(pageId); view.dataTable?.destroyView(view.viewId)
  }

  private async checkPublished(): Promise<void> {
    for (const {pageId, versions} of this.#catalog) for (const version of versions) {
      const rule = await this.readFile(pageId, 'rule.json', version)
      const script = await this.readFile(pageId, 'script.js', version)
      if (this.patch(pageId, rule).changes.length || this.scriptReferences(script)) {
        throw new Error(`工具 ${pageId} 的发布快照 ${version} 仍引用旧注册名，须先处理发布依赖；未修改快照或发布指针`)
      }
    }
  }

  private assertScript(pageId: string, script: string): void {
    if (this.scriptReferences(script)) throw new Error(`工具 ${pageId}/script.js 含旧注册名或字段，须先核对脚本引用；不会自动替换`)
  }

  private scriptReferences(script:string):boolean {
    return this.before!==this.after&&script.includes(this.before)||[...this.fieldNames.keys()].some(name=>script.includes(name))
  }

  private patch(pageId: string, text: string, checkRemoval = false): {text: string; changes: ModelNameChange[]} {
    if (!text.trim()) return {text, changes: []}
    const tree = SparkNodeTree.fromRuleJson(text)
    const root: unknown = JSON.parse(text), changes: ModelNameChange[] = []
    // null表示JSON文档内部字段上下文；不能继承外层正式模型的字段身份。
    const props = (walk: RulePropsWalkInput): void => {
      const {value, path, inherited, documentChildren = false} = walk
      const own=value['dataViewKey'],context=typeof own==='string'?own:inherited,currentBinding=context?parseDataViewKey(context):undefined
      if(context!==null&&this.fieldNames.size&&typeof value['field']==='string'&&this.fieldNames.has(value['field'])&&!currentBinding?.scope)throw new Error(`工具 ${pageId} 的 ${path}.field 缺少可确认的完整视图绑定，须先核查`)
      if(this.fieldNames.size&&currentBinding?.scope===this.targetId&&currentBinding.tableName===this.before){
        for(const key of ['field','valueField','labelField']){
          const original=value[key]
          const next=Array.isArray(original)?original.map((name:unknown)=>typeof name==='string'?this.fieldNames.get(name)??name:name)
            :typeof original==='string'?this.fieldNames.get(original)??original:original
          if(JSON.stringify(next)!==JSON.stringify(original)){
            changes.push({table:'rule.json',id:pageId,property:`${path}.${key}`,before:JSON.stringify(original),after:JSON.stringify(next)});value[key]=next
          }
        }
        for(const [key,item]of Object.entries(value))if(!['field','valueField','labelField'].includes(key)&&key.endsWith('Field')&&typeof item==='string'&&this.fieldNames.has(item))throw new Error(`工具 ${pageId} 的 ${path}.${key} 须先确认字段绑定归属`)
      }
      const keys = ['dataViewKey', 'optionDataViewKey', 'edgeDataViewKey', 'additionalEdgeDataViewKey', 'resultDataViewKey']
      if (walk.componentType === 'r-filter-expression') keys.push('columnDataViewKey', 'inputParameterDataViewKey')
      if (walk.componentType === 'r-value-function') keys.push('publicParameterDataViewKey', 'inputParameterDataViewKey')
      for (const key of keys) {
        const original = value[key]
        if (typeof original !== 'string') continue
        const binding = parseDataViewKey(original)
        if (checkRemoval && binding?.tableName === this.before && (!binding.scope || binding.scope === this.targetId)) {
          throw new Error(`工具 ${pageId} 的 ${path}.${key} 仍引用 ${original}，请先迁移引用`)
        }
        if (this.before !== this.after && binding?.scope === this.targetId && binding.tableName === this.before) {
          const after = buildDataViewKey(this.after, binding.viewId, this.targetId)
          changes.push({table: 'rule.json', id: pageId, property: `${path}.${key}`, before: original, after}); value[key] = after
        }
      }
      if (Array.isArray(value['additionalNodeSources'])) value['additionalNodeSources'].forEach((source, index) => {
        if (isRecord(source)) props({value: source, path: `${path}.additionalNodeSources[${index}]`})
      })
      for (const key of ['toolbar', 'actions', 'filter', 'footer', 'tail']) if (isRecord(value[key])) props({value: value[key], path: `${path}.${key}`, ...(context !== undefined ? { inherited: context } : {})})
      if(isRecord(value['header'])){
        if(isRecord(value['header']['props']))nodes([value['header']],`${path}.header`,context)
        else props({value: value['header'], path: `${path}.header`, ...(context !== undefined ? { inherited: context } : {})})
      }
      // 与页面事件归一化一致，只进入声明式动作，命令 input 和业务常量保持原样。
      const event = (handler: unknown, address: string): void => {
        const action = (item: unknown, location: string): void => {
          if (isRecord(item) && typeof item['action'] === 'string') {
            props({value: item, path: location, ...(context !== undefined ? {inherited: context} : {})})
          }
        }
        if (Array.isArray(handler)) handler.forEach((item, index) => action(item, `${address}[${index}]`))
        else action(handler, address)
      }
      for (const [name, handler] of Object.entries(value)) {
        if (name === 'on' && isRecord(handler)) {
          for (const [key, item] of Object.entries(handler)) event(item, `${path}.on.${key}`)
        } else if (name === 'then' || name.startsWith('on')) event(handler, `${path}.${name}`)
      }
      if (Array.isArray(value['children'])) nodes(value['children'], `${path}.children`,documentChildren?null:context)
    }
    const nodes = (values: unknown[], path: string, inherited?: string|null): void => values.forEach((value, index) => {
      if (!isRecord(value) || typeof value['type'] !== 'string') return
      const address = `${path}[${index}]`
      const own=isRecord(value['props'])?value['props']['dataViewKey']:undefined,context=typeof own==='string'?own:inherited
      if (isRecord(value['props'])) {
        props({value: value['props'], componentType: value['type'], path: `${address}.props`, ...(inherited !== undefined ? { inherited } : {}), documentChildren: value['type'] === 'r-json'})
        // Mention的options是数据绑定配置；其他字段的options可能是普通业务数组。
        if (value['type'] === 'r-mention' && isRecord(value['props']['options'])) props({value: value['props']['options'], path: `${address}.props.options`})
      }
      if (Array.isArray(value['children'])) nodes(value['children'], `${address}.children`,value['type']==='r-json'?null:context)
    })
    nodes(Array.isArray(root) ? root : [root], '$')
    // 用运行时遍历器复核迁移后的规则。未能定位并改写的依赖必须先由设计人处理。
    if (checkRemoval || this.before !== this.after) {
      const candidate = changes.length ? SparkNodeTree.fromRuleJson(JSON.stringify(root)) : tree
      for (const key of candidate.collectDataViewKeys()) {
        const binding = parseDataViewKey(key)
        if (binding?.tableName === this.before && (!binding.scope || binding.scope === this.targetId)) {
          throw new Error(`工具 ${pageId} 仍引用 ${key}，请先迁移引用`)
        }
      }
    }
    return {text: changes.length ? `${JSON.stringify(root, null, 2)}\n` : text, changes}
  }

  // 逐个异步读取工具期间也可能新增页面或发布版本，交付检查结果前再核对一次。
  private async assertCatalog(afterCommit = false): Promise<void> {
    if (JSON.stringify(await this.inventory()) !== JSON.stringify(this.#catalog)) {
      throw new Error(afterCommit ? '蓝图工具清单或发布指针已变化，改名文件尚未全部确认' : '蓝图工具清单或发布指针已变化，请重新预览改名')
    }
  }

  /** 数据库派发前核对完整清单及读取基线，不覆盖本地工具草稿。 */
  async assertCurrent(): Promise<void> {
    await this.assertCatalog()
    await this.checkPublished()
    for (const [id, file] of this.#files) {
      const rule = await this.readFile(id, 'rule.json')
      const script = await this.readFile(id, 'script.js')
      if (rule !== file.rule || script !== file.script) throw new Error(`工具 ${id} 已变化，请重新预览改名`)
    }
    await this.assertCatalog()
  }

  /** 数据库确认后逐工具核验及保存；丢回执按目标原文确认，已完成文件不重写。 */
  async complete(reconcile: boolean): Promise<void> {
    await this.assertCatalog(true)
    for (const [id, file] of this.#files) {
      const script = await this.readFile(id, 'script.js'); this.assertScript(id, script)
      let expected = file.rule, next = file.next
      if (reconcile && this.fieldNames.size) {
        const remote = await this.readFile(id, 'rule.json')
        if(remote!==file.rule&&remote!==file.next)throw new Error(`工具 ${id} 在字段改名期间已变化，须核查冲突；不会重复替换`)
        expected=remote
      } else if (reconcile) {
        const remote = await this.readFile(id, 'rule.json')
        const parsed = this.patch(id, remote)
        const known = this.changes.filter(change => change.id === id)
        if (parsed.changes.some(change => !known.some(original => original.property === change.property && original.before === change.before))) {
          throw new Error(`工具 ${id} 新增旧名引用，须先核对；未自动补写`)
        }
        expected = remote; next = parsed.text
      }
      if (file.rule !== file.next || expected !== next) await this.writeFile(id, expected, next)
      else {
        const remote = await this.readFile(id, 'rule.json')
        if (this.fieldNames.size ? remote!==file.next : this.patch(id, remote).changes.length>0) throw new Error(`工具 ${id} 出现未预览的旧名引用`)
      }
    }
    await this.assertCatalog(true)
    await this.checkPublished()
    for (const id of this.pageIds) {
      const rule = await this.readFile(id, 'rule.json')
      const script = await this.readFile(id, 'script.js'); this.assertScript(id, script)
      if (this.fieldNames.size ? rule!==this.#files.get(id)?.next : this.patch(id, rule).changes.length>0) throw new Error(`工具 ${id} 回读仍有旧名引用，未自动补写`)
    }
    await this.assertCatalog(true)
  }
}
