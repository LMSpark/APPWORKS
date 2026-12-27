/**
 * @module app:lowcode/resources/semi-structured/excel-import/mapping-references
 * 职责：仅对新增或改动的 Excel 字典或物理映射，在首次派发前核对原定义及两个输出。
 * 边界：读取本次页面的正式目录视图，不取业务行，不改草稿，不参与原次核验或删除。
 * AI用途：将已确认的引用组投影为参考数据包需要的原定义和输出，不从同名对象补键。
 */
import type {DataRow,DataSet,DataTableQueryReferenceChange,DataTableQuerySaveReferences,DataTableQuerySaveRuleGroup} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {DictionaryConsumer,PhysicalSource,type PhysicalSourceOrigin} from '@spark-appworks/spark-reference-data'
import {LowcodeDictionary} from '../../structured-config/dictionary/resource'

const referenceFields=['refDataid','refTable','refTableDesc','filterField','filterValue','textField','textFieldDesc','valueField','valueFieldDesc']

const fields=['isDict', ...referenceFields]

function text(value:unknown):string {
  if(typeof value!=='string'||!value.trim()||value!==value.trim())throw Error('映射缺少原定义或字段信息')
  return value
}

/** 仅保留本次点选的目录身份，随原编辑行释放。显示名和业务值始终取自原 DataView。 */
type PhysicalKeys = Readonly<{
  /** 选择时的来源空间。 */
  source: DataSet
  /** 原选择器所属宿主提供的来源解析，派发前仍须返回同一实例。 */
  resolveSource(id: string): DataSet | undefined
  /** 表与视图不能互换。 */
  kind: 'Table' | 'View'
  /** 选中时可见的物理视图版本，不能以派发前的新值覆盖。 */
  viewVersion:number|null
  /** 初次点选的应用及关系。重开旧引用时不猜应用。 */
  origin?: PhysicalSourceOrigin
  /** 旧引用本次打开时的正式关系集合。 */
  storedOrigins?: readonly PhysicalSourceOrigin[]
  /** 当前选定的库。 */
  databaseId: string
  /** 目标登记键。 */
  objectId: string
  /** 文本列登记键。 */
  textId: string
  /** 值列登记键。 */
  valueId: string
}>

/** 字典选择时捕获的原定义及所属应用，仅在当前编辑行上核验，不写入映射。 */
type DictionaryKeys = Readonly<{
  /** 明确区分字典定义与物理表、视图。 */
  kind: 'Dict'
  /** 本页已装配的字典空间。 */
  source: DataSet
  /** 选中定义的正式键。 */
  id: string
  /** 选择时读取的所属应用。 */
  applicationId: string
}>
const origins = new WeakMap<DataRow, PhysicalKeys | DictionaryKeys>()

/** 成组暂存成功后保留本次来源依据，改选覆盖，清空解除。 */
export function rememberMappingSource(row: DataRow, keys?: PhysicalKeys | DictionaryKeys): void {
  if (keys) origins.set(row, keys)
  else origins.delete(row)
}

/** 从本次捕获取映射值，不读取或修改选择器当前行。 */
async function verifyPhysical(change: DataTableQueryReferenceChange, dataSet: DataSet, getPage?: () => PageRuntime): Promise<void> {
  const values = change.values
  const page = getPage?.(), view = dataSet.getView('Base_ImportData_Field')
  const matches = view?.rows.filter(candidate => change.matchesKey(view.getPkKey(candidate)))
  const row = matches?.[0], keys = row && origins.get(row)
  if (!view || !row || !keys || keys.kind === 'Dict' || matches.length !== 1) throw Error('物理来源选择已失效，请重新选择')
  const {source, kind, databaseId, objectId, textId, valueId, origin} = keys
  const check = () => {
    if (dataSet.destroyed || view.destroyed || source.destroyed || !source.scenarioId
      || keys.resolveSource(source.scenarioId) !== source || origins.get(row) !== keys
      || getPage && (!page || page.destroyed || getPage() !== page || page.getDataSet(dataSet.scenarioId ?? '') !== dataSet
        || page.getDataSet(source.scenarioId) !== source)) throw Error('物理来源或设计实例已变化')
  }
  const parts = text(values['refTable']).split('@')
  const databaseName = parts[0], name = parts[1]
  if (!databaseName || !name || parts.length !== 2 || objectId !== values['refDataid']
    || values['filterField'] !== '' || values['filterValue'] !== '') throw Error('物理来源引用与原选择不一致')
  const fieldViewId = kind === 'Table' ? 'textFields' : 'viewTextFields'
  await PhysicalSource.verifyOutputs({source, kind, viewVersion:keys.viewVersion, databaseId, databaseName, name, id:objectId, fieldViewId,
    ...(origin ? {origin} : keys.storedOrigins ? {storedOrigins:keys.storedOrigins} : {}), check}, [
    {id:textId, name:text(values['textField']), title:text(values['textFieldDesc'])},
    {id:valueId, name:text(values['valueField']), title:text(values['valueFieldDesc'])},
  ], text(values['refTableDesc']))
  check()
}

/** 只校验拟提交的引用。历史空引用可能未投影旧标题，不能由旧值补齐新引用。 */
export function excelMappingRule(dataSet:DataSet,getPage?:()=>PageRuntime):DataTableQuerySaveRuleGroup {
  const references:DataTableQuerySaveReferences={
    fields,triggerFields:fields,operations:['create','update'],includeOriginalValues:false,
    async validate({changes}){
      for(const change of changes){
        const values=change.values
        if(values['isDict']===1 || values['isDict']==='1') continue
        if(referenceFields.every(field=>values[field]===null || values[field]===undefined || values[field]==='')) continue
        if((values['isDict']!==0 && values['isDict']!=='0') || values['refTable']==='_Base_DictData')throw Error('引用类型与来源不一致')
        await verifyPhysical(change,dataSet,getPage)
      }
      const guards: Array<(source:DataSet) => void> = []
      const selections=changes.flatMap(change=>{
        const values = change.values
        if(values['isDict']!==1 && values['isDict']!=='1')return []
        const id=text(values['refDataid'])
        if(values['refTable']!=='_Base_DictData'||values['filterField']!=='typeid'||values['filterValue']!==id){
          throw Error('字典引用的原定义与过滤范围不一致')
        }
        const mapping = dataSet.getView('Base_ImportData_Field')
        const matches = mapping?.rows.filter(row => change.matchesKey(mapping.getPkKey(row)))
        const row = matches?.[0], keys = row && origins.get(row)
        if (!mapping || !row || matches.length !== 1 || keys?.kind !== 'Dict' || keys.id !== id) throw Error('字典选择已失效，请重新选择')
        guards.push(source => {
          if (keys.source !== source || mapping.destroyed || dataSet.getView('Base_ImportData_Field') !== mapping
            || origins.get(row) !== keys || !mapping.rows.includes(row) || !change.matchesKey(mapping.getPkKey(row))) throw Error('字典选择或原映射已变化')
        })
        return [{id,applicationId:keys.applicationId,name:text(values['refTableDesc']),outputs:[
          {value:text(values['textField']),label:text(values['textFieldDesc'])},
          {value:text(values['valueField']),label:text(values['valueFieldDesc'])},
        ]}]
      })
      if(!selections.length)return
      const page=getPage?.(),scenarioId=LowcodeDictionary.editorScenarioId
      if(!page || !dataSet.scenarioId)throw Error('字典引用缺少原设计实例')
      const source=page.getDataSet(scenarioId)
      const view=source?.getView('_Base_DictType','excelStoredReference')
      if(!source||!view)throw Error('字典引用缺少本次选择的正式定义视图')
      const check=()=>{
        for (const guard of guards) guard(source)
        if(page.destroyed||dataSet.destroyed||source.destroyed||view.destroyed||getPage?.()!==page
          ||page.getDataSet(dataSet.scenarioId??'')!==dataSet||page.getDataSet(scenarioId)!==source
          ||source.getView('_Base_DictType','excelStoredReference')!==view)throw Error('字典引用来源或设计实例已变化')
      }
      await DictionaryConsumer.verifyDefinitions(view,selections,check)
    },
  }
  return {fields,validate:()=>undefined,references}
}
