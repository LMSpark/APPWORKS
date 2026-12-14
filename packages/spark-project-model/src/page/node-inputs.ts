/**
 * @module @spark-appworks/spark-project-model:page/node-inputs
 * 职责：按节点声明把本次 JSON 实参分到页面状态和指定视图。
 * AI用途：根据页面声明构造节点固定值、允许实参和默认值，区分页面状态与命名视图条件。
 * 边界：仅消费宿主已确认的声明，不解析 URL，不授予查询权限。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {parseDataViewKey, type DataViewQueryContext} from '@spark-appworks/spark-data'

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
  viewKey?:string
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
    &&(!Object.hasOwn(rule,'viewKey')||typeof rule['viewKey']==='string')
}

function accepts(rule:NodeInputRule,value:unknown):boolean {
  if(value===null)return rule.nullable===true
  if(rule.type==='array')return Array.isArray(value)
  if(rule.type==='object')return isRecord(value)&&!Array.isArray(value)
  return typeof value===rule.type
}

/** 校验声明目标，即使本次省略了该可选参数也不能引用未声明的空间。 */
export function inputScenario(key:string, ids:readonly string[]):string {
  const descriptor=parseDataViewKey(key)
  if(!descriptor?.scope || descriptor.crossPage || !ids.includes(descriptor.scope) || key.split('@').some(part=>part.trim()!==part)){
    throw new Error(`viewInputs 必须使用已声明场景的完整视图键: ${key}`)
  }
  return descriptor.scope
}

/** 场景共用参数与视图专用参数均须在声明解析时检查重名。 */
type InputContexts = Readonly<{
  shared: Readonly<Record<string, DataViewQueryContext>> | undefined
  views: Readonly<Record<string, DataViewQueryContext>> | undefined
}>

/** 仅对已深冻结的 JSON 快照执行，禁止未声明输入和重名覆盖。 */
export function resolveNodeInputs(input:unknown, ids:readonly string[], contexts:InputContexts) {
  if(!isRecord(input)||Object.keys(input).some(key=>key!=='declarations'&&key!=='args'))throw new Error('nodeInputs 必须是参数对象')
  const declarations=input['declarations'], args=input['args']
  if(!isRecord(declarations)||!isRecord(args)||Object.keys(args).some(name=>!Object.hasOwn(declarations,name))){
    throw new Error('nodeInputs 缺少声明或包含未声明的实参')
  }
  const page=new Map<string,unknown>()
  const targets=new Map(Object.entries(contexts.views??{}))
  for(const [name,rule] of Object.entries(declarations)){
    const invalid=()=>new Error(`nodeInputs 声明或取值无效: ${name}`)
    if(name.length===0||name.trim()!==name||!isRule(rule))throw invalid()
    const fixed=Object.hasOwn(rule,'fixed'), provided=Object.hasOwn(args,name), fallback=Object.hasOwn(rule,'defaultValue')
    if((fixed&&(provided||fallback))||(fallback&&!accepts(rule,rule.defaultValue)))throw invalid()
    const key=rule.viewKey
    if(key!==undefined){
      const scope=inputScenario(key,ids)
      if(Object.hasOwn(contexts.shared?.[scope]??{},name))throw new Error(`viewInputs 不能覆盖场景共用输入: ${key}`)
      if(Object.hasOwn(targets.get(key)??{},name))throw invalid()
      // 可选的是实参。仍需在该场景实际装配时解析声明的目标，不填入缺省字段。
      if(!targets.has(key))targets.set(key,Object.freeze({}))
    }
    if(!fixed&&!provided&&!fallback){
      if(rule.required)throw invalid()
      continue
    }
    const value=fixed?rule.fixed:provided?args[name]:rule.defaultValue
    if(!accepts(rule,value))throw invalid()
    if(key===undefined)page.set(name,value)
    else targets.set(key,Object.freeze({...targets.get(key),[name]:value}))
  }
  return {page:Object.freeze(Object.fromEntries(page)),views:Object.freeze(Object.fromEntries(targets))}
}
