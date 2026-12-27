/**
 * @module @spark-appworks/spark-reference-data:dictionary/consumer
 * 职责：按本次正式查询提供字典输出列，复核采用的定义与标题，重新读取命名选项。
 * 边界：定义键与条目键分离。不按名称匹配、不改动选择器、不替代保存时的服务端裁决。
 * AI用途：选择字段和正式采用前使用同一输出规则，重新使用候选时检查本次结果。
 */
import {RequestState,withQueryView,type DataView,type DataRow} from '@spark-appworks/spark-data'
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
function assertDictionaryChoices(view: DataView): void {
  const filter = view.filterExpression
  if (!filter || !('field' in filter) || filter.field !== 'typeid' || filter.operator !== 'eq' ||
    typeof filter.value !== 'string' || !filter.value.trim()) throw Error('字典选项缺少唯一类型键')
  const seen = new Set<unknown>(), ids = new Set<string>()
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
      typeof row['txt'] !== 'string' || !row['txt'].trim() || seen.has(value)) throw Error('字典原值重复或选项不完整')
    seen.add(value)
  }
}

/** 业务字段的原生选值与当次命名视图。 */
type SelectedChoice = Readonly<{
  /** 用户实际见到候选的视图。 */
  view: DataView
  /** 不做文本与数字互转。 */
  value: unknown
}>

function selectedChoice(view: DataView, value: unknown) {
  if(view.dataTable?.modelBinding?.modelName !== '_Base_DictData')throw Error('字典选值缺少正式条目视图')
  complete(view)
  assertDictionaryChoices(view)
  const row = view.rows.find(item => Object.is(item['val'],value))
  if (!row) throw Error('原字典值已不可见或类型已变化，请重新选择')
  const check = view.captureReadRow(row,['rowid','typeid','val','txt'])
  check()
  return {id:row['rowid'],type:row['typeid'],label:row['txt'],check}
}

/** 字典选项与定义的读取约束。页面运行实例及执行域由调用方核对。 */
export class DictionaryConsumer {
  /** 每次选用都向原视图请求当前结果。单个来源失败时仍刷新其余来源，不留未触发的旧选项。 */
  static async refreshOptions(views:readonly DataView[], check:()=>void):Promise<void> {
    check()
    const results=await Promise.allSettled(views.map(async view=>{
      if(view.destroyed || view.dataTable?.modelBinding?.modelName!=='_Base_DictData') throw Error('字典选项缺少正式条目视图')
      await view.refresh()
      check()
      complete(view)
      assertDictionaryChoices(view)
      return view.captureReadResult()
    }))
    check()
    for(const result of results) {
      if(result.status==='rejected') throw result.reason
      result.value()
    }
  }

  /** 仅核本次采用的值。独立读原类型，保持原选择器和历史显示不变。 */
  static async verifyChoices(selections:readonly SelectedChoice[], check:()=>void):Promise<()=>void> {
    check()
    const targets = selections.map(({view,value}) => ({view,value,original:selectedChoice(view,value)}))
    for (const {view,value,original} of targets) {
      check()
      original.check()
      await withQueryView(view,'selectedChoice',async fresh=>{
        fresh.filterExpression = view.filterExpression
        fresh.queryConfig = {...view.queryConfig,allPages:true,cacheType:'none'}
        await fresh.refresh()
        check()
        const current = selectedChoice(fresh,value)
        if (current.id !== original.id || current.type !== original.type || current.label !== original.label) {
          throw Error('原字典条目或显示名称已变化，请重新选择')
        }
      })
    }
    const confirm = () => {
      check()
      for (const {original} of targets) original.check()
    }
    confirm()
    return confirm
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
