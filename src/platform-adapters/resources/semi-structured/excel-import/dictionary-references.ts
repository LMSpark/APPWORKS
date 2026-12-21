/**
 * @module app:lowcode/resources/semi-structured/excel-import/dictionary-references
 * 职责：仅对新增或改动的 Excel 字典映射，在首次派发前核对原定义及两个输出。
 * 边界：读取本次页面的字典定义视图，不取条目，不改草稿，不参与原次核验或删除。
 * AI用途：将已确认的引用组投影为字典包需要的原定义和输出，不从同名对象补键。
 */
import type {DataSet,DataTableQuerySaveReferences,DataTableQuerySaveRuleGroup} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {DictionaryConsumer} from '@spark-appworks/spark-reference-data'
import {LowcodeDictionary} from '../../structured-config/dictionary/resource'

const fields=['isDict','refDataid','refTable','refTableDesc','filterField','filterValue','textField','textFieldDesc','valueField','valueFieldDesc']

function text(value:unknown):string {
  if(typeof value!=='string'||!value.trim()||value!==value.trim())throw Error('字典映射缺少原定义或字段信息')
  return value
}

/** 只校验拟提交的引用。历史空引用可能未投影旧标题，不能由旧值补齐新引用。 */
export function excelDictionaryRule(dataSet:DataSet,getPage?:()=>PageRuntime):DataTableQuerySaveRuleGroup {
  const references:DataTableQuerySaveReferences={
    fields,triggerFields:fields,operations:['create','update'],includeOriginalValues:false,
    async validate({changes}){
      const selections=changes.flatMap(({values})=>{
        if(values['isDict']!==1 && values['isDict']!=='1'){
          if(values['refTable']==='_Base_DictData')throw Error('字典引用类型与来源不一致')
          return []
        }
        const id=text(values['refDataid'])
        if(values['refTable']!=='_Base_DictData'||values['filterField']!=='typeid'||values['filterValue']!==id){
          throw Error('字典引用的原定义与过滤范围不一致')
        }
        return [{id,name:text(values['refTableDesc']),outputs:[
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
        if(page.destroyed||dataSet.destroyed||source.destroyed||view.destroyed||getPage?.()!==page
          ||page.getDataSet(dataSet.scenarioId??'')!==dataSet||page.getDataSet(scenarioId)!==source
          ||source.getView('_Base_DictType','excelStoredReference')!==view)throw Error('字典引用来源或设计实例已变化')
      }
      await DictionaryConsumer.verifyDefinitions(view,selections,check)
    },
  }
  return {fields,validate:()=>undefined,references}
}
