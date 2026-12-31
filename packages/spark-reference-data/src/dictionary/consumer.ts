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

/** 字典条目只接受原查询明确限定的单个类型。 */
function choiceType(view: DataView): string {
  const filter = view.filterExpression
  if (!filter || !('field' in filter) || filter.field !== 'typeid' || filter.operator !== 'eq' ||
    typeof filter.value !== 'string' || !filter.value.trim() || filter.value.trim()!==filter.value) throw Error('字典选项缺少唯一类型键')
  return filter.value
}

/** 本次定义的可见归属与原始编码标记。空标记沿用原值，不从当前应用推断归属。 */
type ChoiceDefinition = Readonly<{
  /** 本次独立核验的模型来源，不携带定义行及查询凭据。 */
  source: DataView
  /** 定义的原应用，允许经授权引用其他应用的字典。 */
  applicationId: string
  /** 存量定义可明确返回空标记，缺列或受限时不可新选。 */
  code: '0' | '1' | null
}>

function sameDefinition(left:ChoiceDefinition,right:ChoiceDefinition):boolean {
  return left.source===right.source && left.applicationId===right.applicationId && left.code===right.code
}

const definitionIdentity=['AppId','lingma_sys_is_delete'] as const

/** 定义行存在时，区分不可读、内容不足和原归属下明确的逻辑删除。 */
type DefinitionIdentity =
  | Readonly<{state:'definitionRestricted'|'unread'}>
  | Readonly<{state:'definitionDeleted'|'active', applicationId:string}>

/** 仅可读的 AppId 和删除标记能证明本条定义的归属及删除状态。 */
function definitionOwner(view:DataView,row:DataRow):DefinitionIdentity {
  if(definitionIdentity.some(field=>view.fieldAccess(row,field).read!=='visible'))return {state:'definitionRestricted'}
  const owner:unknown=row['AppId'], deleted:unknown=row['lingma_sys_is_delete']
  if(typeof owner!=='string'||!owner.trim()||owner!==owner.trim())return {state:'unread'}
  if(deleted===1||deleted==='1')return {state:'definitionDeleted',applicationId:owner}
  if(deleted!==0&&deleted!=='0')return {state:'unread'}
  return {state:'active',applicationId:owner}
}

/** 单个定义的正式查询结果。只有当前有效定义可以继续查询候选。 */
type DefinitionResult =
  | Readonly<{state:'unread'|'definitionRestricted'}>
  | Readonly<{state:'definitionDeleted',applicationId:string}>
  | Readonly<{state:'available',definition:ChoiceDefinition}>

function resolveDefinitionRow(source:DataView,view:DataView,row:DataRow):DefinitionResult {
  const owner=definitionOwner(view,row)
  if(owner.state==='definitionDeleted')return {state:owner.state,applicationId:owner.applicationId}
  if(owner.state!=='active')return {state:owner.state}
  if(view.fieldAccess(row,'dictionaryType').read!=='visible')return {state:'definitionRestricted'}
  const code:unknown=row['dictionaryType']
  if(code!==null&&code!=='0'&&code!=='1')return {state:'unread'}
  return {state:'available',definition:Object.freeze({source,applicationId:owner.applicationId,code})}
}

/** 仅查本次命名视图需要的原定义，单个不可读的定义不影响其他候选。 */
async function readDefinitions(source: DataView, ids: ReadonlySet<string>) {
  if (source.destroyed || source.dataTable?.modelBinding?.modelName!=='_Base_DictType' || !ids.size) throw Error('缺少正式字典定义来源')
  return withQueryView(source,'selectedDefinitions',async view=>{
    view.filterExpression={field:'rowid',operator:'in',value:[...ids]}
    view.queryConfig={...source.queryConfig,fields:['rowid',...definitionIdentity,'dictionaryType'],allPages:true,cacheType:'none'}
    const response=await view.requestRefresh({defer:false})
    if (response.refreshStatus!=='read') throw view.loadingError ?? Error('字典定义读取失败')
    complete(view)
    const definitions=new Map<string,DefinitionResult>()
    for(const row of view.rows) {
      const id:unknown=row['rowid']
      if(view.fieldAccess(row,'rowid').read!=='visible'||typeof id!=='string'||view.getPkKey(row)!==id||!ids.has(id)||definitions.has(id)){
        throw Error('字典定义身份错误或重复')
      }
      definitions.set(id,resolveDefinitionRow(source,view,row))
    }
    return definitions
  })
}

/** 各命名视图分别跟随自己的查询代次，局部刷新不替换其他选项的来源。 */
const optionDefinitions=new WeakMap<DataView,()=>ChoiceDefinition>()

/** 核验命名视图的原类型过滤和唯一原值。标签可以重名，历史缺值不能推断已停用。 */
function readChoices(view: DataView, code: ChoiceDefinition['code']) {
  const type=choiceType(view)
  const ids = new Set<string>()
  // 单选严格区分数字和文本。两项同为文本时，沿用字典维护的字符或数值查重口径。
  const textCodes = new Set<string | number>()
  const choices = new Map<string | number, Readonly<{id: string, label: string, row: DataRow}>>()
  for (const row of view.rows) {
    const id = row['rowid']
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || view.getPkKey(row) !== id || ids.has(id)) {
      throw Error('字典条目正式键不唯一或与查询不符')
    }
    ids.add(id)
    if (['rowid','typeid','val','txt'].some(field => view.fieldAccess(row,field).read !== 'visible') ||
      row['typeid'] !== type) throw Error('字典条目不可读或不属于当前类型')
    const value = row['val']
    if (!(typeof value === 'string' && value.trim() || typeof value === 'number' && Number.isFinite(value)) ||
      typeof row['txt'] !== 'string' || !row['txt'].trim() || choices.has(value)) throw Error('字典原值重复或选项不完整')
    if (typeof value === 'string') {
      const key = DictionarySchema.comparisonKey(value, code)
      if (key === undefined || textCodes.has(key)) throw Error('字典条目编码重复或无效，请核对原定义')
      textCodes.add(key)
    }
    choices.set(value,{id,label:row['txt'],row})
  }
  return {type,ids,choices,code}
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
  /** 定义不可用或变更与单条选项的差异分开报告。 */
  state: 'unread' | 'definitionMissing' | 'definitionDeleted' | 'definitionRestricted' | 'definitionChanged' | 'current' | 'missing' | 'recoded' | 'replaced' | 'renamed'
}>

/** 本次复查按原选用顺序交付。读取完整只代表每个字段有确定结论。 */
type ChoiceReadback = Readonly<{
  /** 任一来源未读全时必须保留原回执，后续只允许重读。 */
  complete: boolean
  /** unread 表示本次无法判定，不能按不可见、停用或撤销解释。 */
  items: readonly ChoiceOutcome[]
}>

/** 一次选用的提交守卫与原条目回读。只在原页面调用内有效。 */
export type DictionaryChoiceCheck = Readonly<{
  /** 提交前最后核对原选择器、选中行及本次编辑，失效时不派发。 */
  assertCurrent: () => void
  /** 提交后用当前业务执行域复读原条目，不再要求旧编辑行存在。读取失败交由原提交恢复。 */
  readback: (assertScope: () => void) => Promise<ChoiceReadback>
}>

/** 只保存本次选用的条目身份与原展示值，不把查询权限带到下一次读取。 */
type ChoiceReference = SelectedChoice & Readonly<{
  /** 条目正式行键。 */
  id: string
  /** 选用时独立读取的原归属及编码类型。 */
  definition: ChoiceDefinition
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
  const readDefinition=optionDefinitions.get(view)
  if(!readDefinition) throw Error('未读取本次字典定义，请刷新字典选项')
  const definition=readDefinition()
  const {type,choices} = readChoices(view, definition.code)
  const choice = choices.get(value)
  if (!choice || !Object.is(choice.row['val'],value)) return undefined
  const {id,label,row} = choice
  const checkRow = view.captureReadRow(row,['rowid','typeid','val','txt'])
  const check=()=>{
    if (optionDefinitions.get(view)!==readDefinition) throw Error('原字典定义查询已更换，请重新确认')
    readDefinition()
    checkRow()
  }
  check()
  const reference: ChoiceReference = {view,value,id,type,label,rowId,field,definition}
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
  const previous=readChoices(view,fresh.code)
  if (previous.type!==fresh.type) return false
  for (const [value,item] of previous.choices) {
    const next=fresh.choices.get(value)
    if (next?.id!==item.id || next.label!==item.label || !Object.is(next.row['val'],value)) return false
  }
  return true
}

/** 独立读取一个命名来源。只交出字段差异，不让临时查询行或凭据离开视图。 */
async function compareSource(first: ChoiceReference, items: readonly ChoiceReference[]) {
  const {view,type,definition}=first
  return withQueryView(view,'selectedChoice',async fresh=>{
    fresh.filterExpression = {field:'typeid',operator:'eq',value:type}
    fresh.queryConfig = {...view.queryConfig,allPages:true,cacheType:'none'}
    const result = await fresh.requestRefresh({defer:false})
    if (result.refreshStatus!=='read') throw fresh.loadingError ?? Error('原字典选值读取失败')
    complete(fresh)
    const source = readChoices(fresh,definition.code)
    const states = items.map(item=>compareChoice(source,item))
    return {states,visible:stillVisible(view,source)}
  })
}

/** 各命名视图分别核对。单项拒读仍查其他来源，切域和改稿则中止整批。 */
async function compareChoices(references: readonly ChoiceReference[], assertScope: () => void, assertSelection?: () => void): Promise<ChoiceReadback> {
  assertScope()
  assertSelection?.()
  const groups = new Map<DataView,ChoiceReference[]>()
  for (const item of references) {
    const group = groups.get(item.view)
    if (group) group.push(item)
    else groups.set(item.view,[item])
  }
  const results = new Map<ChoiceReference,ChoiceOutcome['state']>()
  const withdraw = new Set<() => void>()
  const definitionView=references[0]?.definition.source
  if(!definitionView || references.some(item=>item.definition.source!==definitionView)) throw Error('原字典定义来源不一致')
  const retirements=new Map([...groups.keys()].map(view=>[view,captureWithdrawal(view)] as const))
  const definitions=await readDefinitions(definitionView,new Set(references.map(item=>item.type))).catch(()=>undefined)
  assertScope()
  try {
    // 一次查询已核到所有定义。即使期间改稿，也先登记其中每个失效来源，再决定是否继续查条目。
    const pending=[]
    for (const [view,items] of groups) {
      const first = items[0]
      if (!first || view.destroyed) throw Error('原字典视图已释放或缺少选值')
      const retire=retirements.get(view)
      const entry=definitions?.get(first.type)
      const current=entry?.state==='available'?entry.definition:undefined
      if(!current || !sameDefinition(first.definition,current)){
        if(retire && (!current || !matchesDisplayedDefinition(view,current))) withdraw.add(retire)
        const state = !definitions?'unread':!entry?'definitionMissing':
          entry.state==='available'||(entry.state==='definitionDeleted'&&entry.applicationId!==first.definition.applicationId)
            ?'definitionChanged':entry.state
        for(const item of items) results.set(item,state)
        continue
      }
      pending.push({first,items,retire})
    }
    assertSelection?.()
    for(const {first,items,retire} of pending){
      const compared=await compareSource(first,items).catch(()=>undefined)
      assertScope()
      if (retire && !compared?.visible) withdraw.add(retire)
      // 改稿应中止保存和后续查询，不能让本次已拒读或换键的旧选项继续可选。
      assertSelection?.()
      items.forEach((item,index)=>results.set(item,compared?.states[index] ?? 'unread'))
    }
  } finally {
    if(withdraw.size)assertScope()
    for (const retire of withdraw) retire()
  }
  const items=Object.freeze(references.map(item=>{
    const state = results.get(item)
    if (!state) throw Error('原字典选值复核未完成')
    return Object.freeze({rowId:item.rowId,field:item.field,state})
  }))
  return Object.freeze({complete:items.every(item=>item.state!=='unread'),items})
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
  /** 同场景的正式定义视图，按本次选择器的类型键合并查询。 */
  definitionKey: DataViewKey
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

function matchesDisplayedDefinition(view:DataView,current:ChoiceDefinition):boolean {
  try {
    const previous=optionDefinitions.get(view)?.()
    return !!previous && sameDefinition(previous,current)
  } catch { return false }
}

function resolveOption(input:OptionRequest,key:DataViewKey,model:'_Base_DictType'|'_Base_DictData'):DataView {
  const view=input.resolve(key)
  if(!view || view.destroyed || view.dataTable?.modelBinding?.modelName!==model ||
    !view.dataSet?.scenarioId || buildDataViewKey(model,view.viewId,view.dataSet.scenarioId)!==key){
    throw Error('缺少原场景的正式字典视图')
  }
  return view
}

/** 同步收集各字段的类型键，再共用一次异步定义查询。 */
function prepareOption(key:DataViewKey,input:OptionRequest,ids:Set<string>) {
  const view=resolveOption(input,key,'_Base_DictData')
  const type=choiceType(view)
  ids.add(type)
  const pending=():never=>{throw Error('字典定义尚未读到，请刷新字典选项')}
  optionDefinitions.set(view,pending)
  let withdraw=captureWithdrawal(view)
  return async (batch:Promise<ReadonlyMap<string,DefinitionResult>>):Promise<DictionaryOptionReader>=>{
   try {
    const entry=(await batch).get(type)
    input.assertCurrent()
    if(entry?.state==='definitionDeleted')throw Error('字典定义已删除，不能新选')
    if(entry?.state==='definitionRestricted')throw Error('字典定义字段不可读，不能新选')
    if(entry?.state==='unread')throw Error('字典定义未读全，请刷新字典选项')
    const definition=entry?.state==='available'?entry.definition:undefined
    if(!definition || definition.source.dataSet!==view.dataSet) throw Error('原字典定义不可用，请刷新字典选项')
    if(optionDefinitions.get(view)!==pending || input.resolve(key)!==view || choiceType(view)!==type) throw Error('字典选项视图已更换')
    const result=await view.requestRefresh({defer:false})
    if (result.refreshStatus!=='read') throw view.loadingError ?? Error(result.message ?? '未读到本次字典选项')
    if(optionDefinitions.get(view)!==pending) throw Error('字典选项视图已更换')
    withdraw=captureWithdrawal(view)
    complete(view)
    if(readChoices(view,definition.code).type!==type) throw Error('字典选项类型已更换')
    const current=view.captureReadResult()
    const read=()=>{
      input.assertCurrent()
      if (input.resolve(key)!==view || input.resolve(input.definitionKey)!==definition.source || definition.source.destroyed ||
        optionDefinitions.get(view)!==read || choiceType(view)!==type) throw Error('字典选项视图已更换')
      if (view.requestState===RequestState.Idle) throw Error('原字典选项已失效，请刷新字典选项')
      current()
      return definition
    }
    optionDefinitions.set(view,read)
    return () => {
      try {
        read()
        return {kind:view.rows.length ? 'ready' : 'empty'}
      } catch (cause) {return unavailable(cause)}
    }
   } catch (cause) {
    if(optionDefinitions.get(view)===pending) withdraw?.()
    const failure=unavailable(cause)
    return () => failure
   }
  }
}

/** 字典选项与定义的读取约束。页面运行实例及执行域由调用方核对。 */
export class DictionaryConsumer {
  /** 所有来源均发起本次读取。单项失败不遮蔽其他项，切域则拒绝交付整批。 */
  static async refreshOptions(input:OptionRequest):Promise<ReadonlyMap<DataViewKey,DictionaryOptionReader>> {
    input.assertCurrent()
    const keys=[...input.keys]
    if (!keys.length || keys.length!==new Set(keys).size) throw Error('字典选项绑定键为空或重复')
    const ids=new Set<string>()
    const plans=keys.map(key=>{
      try {return {key,run:prepareOption(key,input,ids)}}
      catch(cause){return {key,run:()=>()=>unavailable(cause)}}
    })
    const load=async()=>{
      if(!ids.size) return new Map<string,DefinitionResult>()
      return readDefinitions(resolveOption(input,input.definitionKey,'_Base_DictType'),ids)
    }
    const batch=load()
    const items=await Promise.all(plans.map(async ({key,run})=>[key,await run(batch)] as const))
    input.assertCurrent()
    return new Map(items)
  }

  /** 从选用当时的正式行提取标识。返回值不携带原行和查询权限。 */
  static captureChoice(selection: SelectedChoice): ChoiceReference {
    const original = selectedChoice(selection)
    if (!original) throw Error('原字典值已不可见或类型已变化，请重新选择')
    return Object.freeze(original.reference)
  }

  /** 执行域守卫约束查询和撤下候选。草稿守卫仅约束本次提交，改稿不能掩盖已失效的原选项。 */
  static async verifyChoices(selections: readonly ChoiceReference[], assertScope: () => void, assertDraft?: () => void): Promise<DictionaryChoiceCheck> {
    assertScope()
    if (!selections.length) throw Error('字典选用范围为空')
    const rows = new Map<string | number,Set<string>>()
    const targets = selections.map(selection => {
      const fields = rows.get(selection.rowId) ?? new Set<string>()
      if (fields.has(selection.field)) throw Error('字典选用业务行字段重复')
      fields.add(selection.field)
      rows.set(selection.rowId,fields)
      const original = selectedChoice(selection)
      if (!original) throw Error('原字典值已不可见或类型已变化，请重新选择')
      const {id,type,label,definition} = original.reference
      if(!sameDefinition(selection.definition,definition)) throw Error('原字典定义已变化，请重新选择')
      if (selection.id!==id || selection.type!==type || selection.label!==label) {
        throw Error('原字典条目或显示名称已变化，请重新选择')
      }
      return original
    })
    const assertSelection = () => {
      assertDraft?.()
      for (const original of targets) original.check()
    }
    const assertCurrent = () => {
      assertScope()
      assertSelection()
    }
    const references = targets.map(target => target.reference)
    const {complete:allRead,items:state} = await compareChoices(references,assertScope,assertSelection)
    if (!allRead) throw Error('原字典选项未读全或编码冲突，请刷新后重新确认')
    if (state.some(item=>item.state==='definitionDeleted')) throw Error('原字典定义已删除，请撤回改选')
    if (state.some(item=>item.state==='definitionRestricted')) throw Error('原字典定义字段不可读，请撤回改选或重新核对权限')
    if (state.some(item=>item.state==='definitionMissing' || item.state==='definitionChanged')) throw Error('原字典定义已变化或不可用，请刷新后重新选择')
    if (state.some(item=>item.state==='missing')) throw Error('原字典值已不可见或类型已变化，请重新选择')
    if (state.some(item=>item.state!=='current')) throw Error('原字典条目或显示名称已变化，请重新选择')
    // 同一来源的其他可选项也可能在核验时被收回。新提交须使用仍有效的选择器。
    if (targets.some(({reference})=>reference.view.requestState===RequestState.Idle)) throw Error('字典选项范围已变化，请刷新后重新确认')
    return {assertCurrent,readback: guard => compareChoices(references,guard)}
  }

  /** 仅在需要选用定义的视图追加归属和删除标记，不改变其他共享场景的投影。 */
  static includeDefinitionIdentity(view: DataView): void {
    if (view.destroyed || view.dataTable?.modelBinding?.modelName !== '_Base_DictType') throw Error('字典定义来源已失效')
    const fields = view.queryConfig.fields
    if (!fields?.length) return
    const missing=definitionIdentity.filter(field=>!fields.includes(field))
    if(missing.length) view.queryConfig = {...view.queryConfig, fields:[...fields,...missing]}
  }

  /** 仅接受原查询可读、正式归属明确且未删除的字典定义，不从当前应用补值。 */
  static applicationId(view:DataView,row:DataRow): string {
    const owner=definitionOwner(view,row)
    if(view.dataTable?.modelBinding?.modelName!=='_Base_DictType' || owner.state!=='active') throw Error('字典定义不可用或所属应用不可读')
    // 删除标记只在本次定义读取中核对，不能作为可捕获的业务字段或保存凭据。
    view.captureReadRow(row,['rowid','AppId'])()
    return owner.applicationId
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
    const ids=new Set<string>(), columns=new Set(['rowid',...definitionIdentity,'TypeName'])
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
