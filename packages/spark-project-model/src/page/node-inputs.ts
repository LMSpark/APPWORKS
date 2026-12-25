/**
 * @module @spark-appworks/spark-project-model:page/node-inputs
 * 职责：按节点声明把本次 JSON 实参分到页面状态和指定视图。
 * AI用途：根据页面声明构造节点固定值、允许实参和默认值，区分页面状态与命名视图条件。
 * 边界：仅消费宿主已确认的声明，不解析 URL，不授予查询权限。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {isDataViewKey, parseDataViewKey, type DataViewKey, type DataViewQueryContext} from '@spark-appworks/spark-data'

/** 固定值由节点独占。未固定的参数允许调用方提供，缺失才考虑默认值。 */
type NodeInputRule = Readonly<{
  /** 允许的 JSON 类型，不将字符串转换成数字或布尔值。 */
  type:'string'|'number'|'boolean'|'array'|'object'
  /** 未提供实参、固定值和默认值时是否拒绝调用。 */
  required?:boolean
  /** 允许显式 null，传入 null 时不取默认值。 */
  nullable?:boolean
  /** 节点独占的值，拒绝调用方传入同名实参。 */
  fixed?:unknown
  /** 缺少实参时使用的类型匹配值，与固定值互斥。 */
  defaultValue?:unknown
  /** 场景、模型、视图三段完整键，省略时仅交给页面。 */
  viewKey?:DataViewKey
}>

/** 声明与调用实参分离，未指定视图的参数仅进入页面调用快照。 */
export type NodeInputs = Readonly<{
  /** 宿主依据节点及页面合同提供的具名输入规则。 */
  declarations:Readonly<Record<string,NodeInputRule>>
  /** 本次调用显式传入的参数，未声明的名称将被拒绝。 */
  args:DataViewQueryContext
}>

function isRule(rule:unknown):rule is NodeInputRule {
  return isRecord(rule)&&typeof rule['type']==='string'&&['string','number','boolean','array','object'].includes(rule['type'])
    &&Object.keys(rule).every(key=>['type','fixed','defaultValue','required','nullable','viewKey'].includes(key))
    &&['required','nullable'].every(key=>!Object.hasOwn(rule,key)||typeof rule[key]==='boolean')
    &&(!Object.hasOwn(rule,'viewKey')||typeof rule['viewKey']==='string'&&isDataViewKey(rule['viewKey']))
}

function accepts(rule:NodeInputRule,value:unknown):boolean {
  if(value===null)return rule.nullable===true
  if(rule.type==='array')return Array.isArray(value)
  if(rule.type==='object')return isRecord(value)&&!Array.isArray(value)
  return typeof value===rule.type
}

/** 校验声明目标，即使本次省略了该可选参数也不能引用未声明的空间。 */
export function inputScenario(key:DataViewKey, ids:readonly string[], source=''):string {
  const descriptor=parseDataViewKey(key)
  if(!descriptor?.scope || descriptor.crossPage || !ids.includes(descriptor.scope) || key.split('@').some(part=>part.trim()!==part)){
    throw new Error(`${source}viewInputs 必须使用已声明场景的完整视图键: ${key}`)
  }
  return descriptor.scope
}

/** 场景共用参数与视图专用参数均须在声明解析时检查重名。 */
type InputContexts = Readonly<{
  /** 可由多个视图共享的查询上下文。 */
  shared: Readonly<Record<string, DataViewQueryContext>> | undefined
  /** 按视图区分的查询上下文。 */
  views: Readonly<Partial<Record<DataViewKey, DataViewQueryContext>>> | undefined
}>

/** 仅对已深冻结的 JSON 快照执行，禁止未声明输入和重名覆盖。 */
export function resolveNodeInputs(input:unknown, ids:readonly string[], contexts:InputContexts) {
  if(!isRecord(input)||Object.keys(input).some(key=>key!=='declarations'&&key!=='args'))throw new Error('nodeInputs 必须是参数对象')
  const declarations=input['declarations'], args=input['args']
  if(!isRecord(declarations))throw new Error('nodeInputs.declarations 必须是声明对象')
  if(!isRecord(args))throw new Error('nodeInputs.args 必须是实参对象')
  for(const name of Object.keys(args)){
    if(!Object.hasOwn(declarations,name))throw new Error(`nodeInputs.args[${JSON.stringify(name)}] 未声明的实参`)
  }
  const page=new Map<string,unknown>()
  const targets=new Map<DataViewKey, DataViewQueryContext>()
  for(const [key,values] of Object.entries(contexts.views??{})){
    if(!isDataViewKey(key)||values===undefined)continue
    targets.set(key,values)
  }
  // 只核本次调用显式传入的查询条件，视图自身配置的默认条件仍由视图维护。
  const queryNames=new Set([...Object.values(contexts.shared??{}),...targets.values()].flatMap(values=>Object.keys(values)))
  for(const [name,rule] of Object.entries(declarations)){
    const field=JSON.stringify(name)
    const declaration=`nodeInputs.declarations[${field}]`
    const argument=`nodeInputs.args[${field}]`
    if(name.length===0||name.trim()!==name||!isRule(rule))throw new Error(`${declaration} 声明无效`)
    const fixed=Object.hasOwn(rule,'fixed'), provided=Object.hasOwn(args,name), fallback=Object.hasOwn(rule,'defaultValue')
    if(fixed&&fallback)throw new Error(`${declaration} 不能同时声明固定值和默认值`)
    if(fixed&&provided)throw new Error(`${argument} 不能覆盖节点固定值`)
    const expected=rule.nullable ? `${rule.type} 或 null` : rule.type
    if(fallback&&!accepts(rule,rule.defaultValue))throw new Error(`${declaration}.defaultValue 应为 ${expected}`)
    const key=rule.viewKey
    if(key!==undefined){
      const scope=inputScenario(key,ids,`${declaration}.viewKey `)
      if(Object.hasOwn(contexts.shared?.[scope]??{},name))throw new Error(`${declaration}.viewKey viewInputs 不能覆盖场景共用输入: ${key}`)
      if(Object.hasOwn(targets.get(key)??{},name))throw new Error(`${declaration}.viewKey 与已有 viewInputs 重名`)
      // 可选的是实参。仍需在该场景实际装配时解析声明的目标，不填入缺省字段。
      if(!targets.has(key))targets.set(key,Object.freeze({}))
    }else if(queryNames.has(name)){
      throw new Error(`${declaration} 页面专用参数不能同时作为场景或视图查询输入`)
    }
    if(!fixed&&!provided&&!fallback){
      if(rule.required)throw new Error(`${argument} 缺少必填参数`)
      continue
    }
    const value=fixed?rule.fixed:provided?args[name]:rule.defaultValue
    if(!accepts(rule,value))throw new Error(`${fixed?`${declaration}.fixed`:argument} 应为 ${expected}`)
    if(key===undefined)page.set(name,value)
    else targets.set(key,Object.freeze({...targets.get(key),[name]:value}))
  }
  return {page:Object.freeze(Object.fromEntries(page)),views:Object.freeze(Object.fromEntries(targets))}
}
