/**
 * @module @spark-appworks/spark-component:components/fields/options/useInputParameterFunctionContext
 * 职责：值函数与过滤定义编辑器共用输入参数视图目录，消费原选项视图读取权限。
 * 边界：只组合编辑候选，不执行函数、不授予写权限，也不创建另一份业务数据。
 * AI用途：核对参数目录的重复值、禁用状态和视图读取结果。
 */
import {computed} from 'vue'
import type {DataViewFilterFunctionContext, DataViewKey} from '@spark-appworks/spark-data'
import {useFieldOptions} from './useFieldOptions'

/** 可选的输入参数视图键与已有函数上下文。按当前视图可读范围补充候选。 */
type Input=Readonly<{
  /** 解析函数输入参数所使用的视图地址。 */
  inputParameterDataViewKey?: DataViewKey | undefined
  /** 为取值函数提供字段和参数候选。 */
  functionContext?:DataViewFilterFunctionContext|undefined
}>
/** 精确值去重，已绑定视图的标题及禁用状态优先；未声明视图时保持原显式目录。 */
export function useInputParameterFunctionContext(props:Input){
 const options=useFieldOptions({get optionDataViewKey(){return props.inputParameterDataViewKey}})
 return computed<DataViewFilterFunctionContext>(()=>{
  if(props.inputParameterDataViewKey===undefined)return props.functionContext??{}
  type Option=NonNullable<DataViewFilterFunctionContext['inputParams']>[number]
  const inputs=new Map<Option['value'],Option>()
  for(const {value,label,disabled} of options.flatOptions.value)inputs.set(value,{value,label,...(disabled===true?{disabled:true}:{})})
  for(const option of props.functionContext?.inputParams??[])if(!inputs.has(option.value))inputs.set(option.value,option)
  return {...props.functionContext,inputParams:[...inputs.values()]}
 })
}
