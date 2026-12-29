/**
 * @module @spark-appworks/spark-reference-data:dictionary/consumer
 * 职责：按本次正式查询提供字典输出列，复核采用的定义与标题，重新读取命名选项。
 * 边界：定义键与条目键分离。只收回本次已失效的候选，不替代保存时的服务端裁决。
 * AI用途：选择字段和正式采用前使用同一输出规则，重新使用候选时检查本次结果。
 */
import {buildDataViewKey,RequestState,withQueryView,
  type DataView,type DataRow,type DataViewKey} from '@spark-appworks/spark-data'
import {DictionarySchema} from './schema'

/** 消费者已选择的原定义及实际使用的输出，不包含条目或编辑对象。 */
type DictionarySelection = Readonly<{
  /** 正式定义主键。 */
  id: string
  /** 原定义所属应用，随本次选择核对，不推导数据权限。 */
  applicationId: string
  /** 选择时可读的定义名称，仅供核对。 */
  name: string
  /** 输出列的存储字段和本次确认的标题。 */
  outputs: readonly DictionaryOutput[]
}>

/** 以条目字段名定位输出，允许不同字段具有相同显示名。 */
type DictionaryOutput = Readonly<{
  /** 条目正式列名。 */
  value: string
  /** 原定义中可见的字段说明。 */
  label: string
}>

function complete(view:DataView): void {
  if (view.loadingError) throw view.loadingError
  if (view.requestState!==RequestState.Loaded || !view.isCompleteResult()) throw Error('字典查询结果未读全')
  view.captureReadResult()()
}

/** 核验命名视图的原类型过滤和唯一原值。标签可以重名，历史缺值不能推断已停用。 */
function readChoices(view: DataView) {
  const filter = view.filterExpression
  if (!filter || !('field' in filter) || filter.field !== 'typeid' || filter.operator !== 'eq' ||
    typeof filter.value !== 'string' || !filter.value.trim()) throw Error('字典选项缺少唯一类型键')
  const ids = new Set<string>()
  const choices = new Map<string | number, Readonly<{id: string, label: string, row: DataRow}>>()
  for (const row of view.rows) {
    const id = row['rowid']
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || view.getPkKey(row) !== id || ids.has(id)) {
      throw Error('字典条目正式键不唯一或与查询不符')
    }
    ids.add(id)
    if (['rowid','typeid','val','txt'].some(field => view.fieldAccess(row,field).read !== 'visible') ||
      row['typeid'] !== filter.value) throw Error('字典条目不可读或不属于当前类型')
    const value = row['val']
    if (!(typeof value === 'string' && value.trim() || typeof value === 'number' && Number.isFinite(value)) ||
      typeof row['txt'] !== 'string' || !row['txt'].trim() || choices.has(value)) throw Error('字典原值重复或选项不完整')
    choices.set(value,{id,label:row['txt'],row})
  }
  return {type:filter.value,ids,choices}
}

/** 业务字段的原生选值与当次命名视图。 */
type SelectedChoice = Readonly<{
  /** 消费方的原行键，与字典条目键分开。 */
  rowId: string | number
  /** 实际保存选值的业务字段。 */
  field: string
  /** 用户实际见到候选的视图。 */
  view: DataView
  /** 不做文本与数字互转。 */
  value: string | number
}>

/** 已选字典值在原类型下的核对结果。查不到不能推断删除、停用或权限撤回。 */
type ChoiceOutcome = Readonly<{
  /** 原业务行键，不返回字典行或凭据。 */
  rowId: string | number
  /** 同一行各选值独立确认。 */
  field: string
  /** 原样、不可见、原键改值、同值换键、原键改名。 */
  state: 'current' | 'missing' | 'recoded' | 'replaced' | 'renamed'
}>

/** 一次选用的提交守卫与原条目回读。只在原页面调用内有效。 */
export type DictionaryChoiceCheck = Readonly<{
  /** 提交前最后核对原选择器、选中行及本次编辑，失效时不派发。 */
  assertCurrent: () => void
  /** 提交后用当前业务执行域复读原条目，不再要求旧编辑行存在。读取失败交由原提交恢复。 */
  readback: (assertScope: () => void) => Promise<readonly ChoiceOutcome[]>
}>

/** 只保存本次选用的条目身份与原展示值，不把查询权限带到下一次读取。 */
type ChoiceReference = SelectedChoice & Readonly<{
  /** 条目正式行键。 */
  id: string
  /** 原视图限定的字典类型键。 */
  type: string
  /** 选用时可读的名称，不能用于反查原值。 */
  label: string
}>

function selectedChoice({view,value,rowId,field}: SelectedChoice) {
  if (typeof field!=='string' || !field.trim() || field.trim()!==field ||
    !(typeof rowId==='string' && rowId.trim() || typeof rowId==='number' && Number.isFinite(rowId))) {
    throw Error('字典选值缺少原业务行或字段')
  }
  if (view.destroyed || view.dataTable?.modelBinding?.modelName !== '_Base_DictData') throw Error('字典选值缺少正式条目视图')
  complete(view)
  const {type,choices} = readChoices(view)
  const choice = choices.get(value)
  if (!choice || !Object.is(choice.row['val'],value)) return undefined
  const {id,label,row} = choice
  const check = view.captureReadRow(row,['rowid','typeid','val','txt'])
  check()
  const reference: ChoiceReference = {view,value,id,type,label,rowId,field}
  return {reference,check}
}

function compareChoice(source: ChoiceSource, original: ChoiceReference): ChoiceOutcome['state'] {
  if (source.type!==original.type) throw Error('原字典选值类型已变化')
  const current = source.choices.get(original.value)
  if (!current || !Object.is(current.row['val'],original.value)) return source.ids.has(original.id) ? 'recoded' : 'missing'
  if (current.id!==original.id) return 'replaced'
  return current.label===original.label ? 'current' : 'renamed'
}

/** 单个正式类型的一次完整读取，原生值与条目身份分别核对。 */
type ChoiceSource = ReturnType<typeof readChoices>

/** 限定已展示的那一次查询。迟到的拒读不能清除刷新后的选项，已失效的查询也不续用。 */
function captureWithdrawal(view: DataView) {
  if (view.destroyed || view.requestState!==RequestState.Loaded) return undefined
  let current: () => void
  try { current=view.captureReadResult() } catch { return undefined }
  return () => {
    try { current() } catch { return }
    view.clearAll()
  }
}

/** 全部旧选项均须仍可按原生值、原键和名称识别。新增候选留给下次刷新。 */
function stillVisible(view: DataView, fresh: ChoiceSource): boolean {
  const previous=readChoices(view)
  if (previous.type!==fresh.type) return false
  for (const [value,item] of previous.choices) {
    const next=fresh.choices.get(value)
    if (next?.id!==item.id || next.label!==item.label || !Object.is(next.row['val'],value)) return false
  }
  return true
}

/** 同一命名视图只读一次。先完成本次各字段核对，再收回过时的候选，避免误伤同批核对。 */
async function compareChoices(references: readonly ChoiceReference[], assertScope: () => void): Promise<readonly ChoiceOutcome[]> {
  assertScope()
  const groups = new Map<DataView,ChoiceReference[]>()
  for (const item of references) {
    const group = groups.get(item.view)
    if (group) group.push(item)
    else groups.set(item.view,[item])
  }
  const results = new Map<ChoiceReference,ChoiceOutcome>()
  const withdraw = new Set<() => void>()
  try {
    for (const [view,items] of groups) {
      const first = items[0]
      if (!first || view.destroyed) throw Error('原字典视图已释放或缺少选值')
      const retire=captureWithdrawal(view)
      await withQueryView(view,'selectedChoice',async fresh=>{
        fresh.filterExpression = {field:'typeid',operator:'eq',value:first.type}
        fresh.queryConfig = {...view.queryConfig,allPages:true,cacheType:'none'}
        if (retire) withdraw.add(retire)
        const result = await fresh.requestRefresh({defer:false})
        // 改稿或切域终止本次选用，不能据此判定原来源已拒读。
        try { assertScope() } catch (cause) {
          if (retire) withdraw.delete(retire)
          throw cause
        }
        if (result.refreshStatus!=='read') throw fresh.loadingError ?? Error(result.message ?? '原字典选值读取失败')
        complete(fresh)
        const source = readChoices(fresh)
        if (retire && stillVisible(view,source)) withdraw.delete(retire)
        for (const item of items) {
          const {rowId,field} = item
          results.set(item,Object.freeze({rowId,field,state:compareChoice(source,item)}))
        }
      })
      assertScope()
    }
  } finally {
    for (const retire of withdraw) retire()
  }
  return Object.freeze(references.map(item=>{
    const outcome = results.get(item)
    if (!outcome) throw Error('原字典选值复核未完成')
    return outcome
  }))
}

/** 每个来源独立交付。完整空集不等于查询失败，失败时只能按原业务字段权限读已有值。 */
export type DictionaryOptionState =
  | Readonly<{
    /** 本次读取通过。空集不提供新候选。 */
    kind: 'ready' | 'empty'
  }>
  | Readonly<{
    /** 无法使用此来源的候选，包含旧查询仍留有数据的情况。 */
    kind: 'unavailable'
    /** 用于说明不可用原因，不携带条目内容。 */
    message: string
  }>

/** 对应原实例中的命名视图。复用前重核身份和查询代次，不复制字典行。 */
export type DictionaryOptionReader = () => DictionaryOptionState

/** 一次读取的所有选择器共用执行域，选项和失败只归各自的完整绑定键。 */
type OptionRequest = Readonly<{
  /** 同一场景、正式模型和视图只能请求一次。 */
  keys: readonly DataViewKey[]
  /** 由当前 PageRuntime 解析，缺失时只停该字段。 */
  resolve: (key: DataViewKey) => DataView | undefined
  /** 切换项目或工作区后整个批次不能再供选用。 */
  assertCurrent: () => void
}>

function unavailable(cause:unknown):DictionaryOptionState {
  return {kind:'unavailable',message:cause instanceof Error && cause.message ? cause.message : '字典选项读取失败'}
}

async function readOptions(key:DataViewKey, input:OptionRequest):Promise<DictionaryOptionReader> {
  let withdraw: (()=>void) | undefined
  try {
    const view = input.resolve(key)
    if (!view || view.destroyed || view.dataTable?.modelBinding?.modelName!=='_Base_DictData' ||
      !view.dataSet?.scenarioId || buildDataViewKey('_Base_DictData',view.viewId,view.dataSet.scenarioId)!==key) {
      throw Error('缺少原场景的正式字典选项视图')
    }
    withdraw=captureWithdrawal(view)
    const result=await view.requestRefresh({defer:false})
    if (result.refreshStatus!=='read') throw view.loadingError ?? Error(result.message ?? '未读到本次字典选项')
    withdraw=captureWithdrawal(view)
    complete(view)
    readChoices(view)
    const current=view.captureReadResult()
    return () => {
      try {
        input.assertCurrent()
        if (input.resolve(key)!==view) throw Error('字典选项视图已更换')
        if (view.requestState===RequestState.Idle) throw Error('原字典选项已失效，请刷新字典选项')
        current()
        return {kind:view.rows.length ? 'ready' : 'empty'}
      } catch (cause) {return unavailable(cause)}
    }
  } catch (cause) {
    withdraw?.()
    const failure=unavailable(cause)
    return () => failure
  }
}

/** 字典选项与定义的读取约束。页面运行实例及执行域由调用方核对。 */
export class DictionaryConsumer {
  /** 所有来源均发起本次读取。单项失败不遮蔽其他项，切域则拒绝交付整批。 */
  static async refreshOptions(input:OptionRequest):Promise<ReadonlyMap<DataViewKey,DictionaryOptionReader>> {
    input.assertCurrent()
    const keys=[...input.keys]
    if (!keys.length || keys.length!==new Set(keys).size) throw Error('字典选项绑定键为空或重复')
    const items=await Promise.all(keys.map(async key=>[key,await readOptions(key,input)] as const))
    input.assertCurrent()
    return new Map(items)
  }

  /** 从选用当时的正式行提取标识。返回值不携带原行和查询权限。 */
  static captureChoice(selection: SelectedChoice): ChoiceReference {
    const original = selectedChoice(selection)
    if (!original) throw Error('原字典值已不可见或类型已变化，请重新选择')
    return Object.freeze(original.reference)
  }

  /** 只核选用时已确认的原条目。刷新后同值换键或改名也须重选。 */
  static async verifyChoices(selections: readonly ChoiceReference[], check: () => void): Promise<DictionaryChoiceCheck> {
    check()
    if (!selections.length) throw Error('字典选用范围为空')
    const rows = new Map<string | number,Set<string>>()
    const targets = selections.map(selection => {
      const fields = rows.get(selection.rowId) ?? new Set<string>()
      if (fields.has(selection.field)) throw Error('字典选用业务行字段重复')
      fields.add(selection.field)
      rows.set(selection.rowId,fields)
      const original = selectedChoice(selection)
      if (!original) throw Error('原字典值已不可见或类型已变化，请重新选择')
      const {id,type,label} = original.reference
      if (selection.id!==id || selection.type!==type || selection.label!==label) {
        throw Error('原字典条目或显示名称已变化，请重新选择')
      }
      return original
    })
    const assertCurrent = () => {
      check()
      for (const original of targets) original.check()
    }
    const references = targets.map(target => target.reference)
    const state = await compareChoices(references,assertCurrent)
    if (state.some(item=>item.state==='missing')) throw Error('原字典值已不可见或类型已变化，请重新选择')
    if (state.some(item=>item.state!=='current')) throw Error('原字典条目或显示名称已变化，请重新选择')
    // 同一来源的其他可选项也可能在核验时被收回。新提交须使用仍有效的选择器。
    if (targets.some(({reference})=>reference.view.requestState===RequestState.Idle)) throw Error('字典选项范围已变化，请刷新后重新确认')
    return {assertCurrent,readback: assertScope => compareChoices(references,assertScope)}
  }

  /** 需要核归属的选择器在查询前显式追加所属应用。共享场景的其他使用者不依赖此列。 */
  static includeApplicationId(view: DataView): void {
    if (view.destroyed || view.dataTable?.modelBinding?.modelName !== '_Base_DictType') throw Error('字典定义来源已失效')
    const fields = view.queryConfig.fields
    if (!fields?.length || fields.includes('AppId')) return
    view.queryConfig = {...view.queryConfig, fields:[...fields,'AppId']}
  }

  /** 仅接受原查询可读、正式归属明确的字典定义，不从当前应用补值。 */
  static applicationId(view:DataView,row:DataRow): string {
    const owner = row['AppId']
    if (view.dataTable?.modelBinding?.modelName !== '_Base_DictType' || view.fieldAccess(row,'AppId').read !== 'visible'
      || typeof owner !== 'string' || !owner.trim() || owner !== owner.trim()) throw Error('字典所属应用不可读或缺失')
    view.captureReadRow(row,['rowid','AppId'])()
    return owner
  }

  /** 只列出可读的基础输出和有标题的扩展输出。基础列未命名时沿用字典合同的默认标签。 */
  static fieldOptions(view:DataView,row:DataRow):DictionaryOutput[] {
    return DictionarySchema.fields.flatMap(field=>{
      if(view.fieldAccess(row,field.titleField).read!=='visible')return []
      const raw:unknown=row[field.titleField]
      const label=typeof raw==='string'?raw.trim():''
      if(!label && field.name!=='val' && field.name!=='txt')return []
      return [{value:field.name,label:label||field.defaultLabel}]
    })
  }

  /** 用原定义键一次重读所需标题，逐一核对输出，不查询业务条目。 */
  static async verifyDefinitions(source:DataView, selections:readonly DictionarySelection[], check:()=>void):Promise<void> {
    check()
    if(source.destroyed || source.dataTable?.modelBinding?.modelName!=='_Base_DictType') throw Error('字典定义来源已失效')
    const ids=new Set<string>(), columns=new Set(['rowid','AppId','TypeName'])
    for(const selection of selections){
      if(!selection.id.trim() || !selection.outputs.length)throw Error('字典引用不完整')
      ids.add(selection.id)
      for(const output of selection.outputs){
        const field=DictionarySchema.fields.find(item=>item.name===output.value)
        if(!field)throw Error('字典输出字段不存在')
        columns.add(field.titleField)
      }
    }
    if(!ids.size)throw Error('字典引用缺少原定义')
    await withQueryView(source,'dictionaryReferences',async view=>{
      view.filterExpression={field:'rowid',operator:'in',value:[...ids]}
      view.queryConfig={fields:[...columns],allPages:true,cacheType:'none'}
      view.sortExpression=[]
      await view.refresh()
      check()
      complete(view)
      const rows=new Map<string,DataRow>()
      for(const row of view.rows){
        const id:unknown=row['rowid']
        if(view.fieldAccess(row,'rowid').read!=='visible'||typeof id!=='string'||!ids.has(id)||view.getPkKey(row)!==id||rows.has(id)){
          throw Error('字典定义身份错误或重复')
        }
        rows.set(id,row)
      }
      for(const selection of selections){
        const row=rows.get(selection.id)
        if(!row||view.fieldAccess(row,'TypeName').read!=='visible'||typeof row['TypeName']!=='string'||row['TypeName'].trim()!==selection.name){
          throw Error('原字典定义已变化或不可读，请重新选择')
        }
        if (this.applicationId(view,row) !== selection.applicationId) throw Error('字典所属应用已变化，请重新选择')
        const options=this.fieldOptions(view,row)
        for(const output of selection.outputs){
          const field=DictionarySchema.fields.find(item=>item.name===output.value)
          if(!field || row[field.titleField]===undefined || !options.some(item=>item.value===output.value && item.label===output.label)){
            throw Error('原字典输出已变化或不可读，请重新选择')
          }
        }
      }
    })
    check()
  }
}
