/**
 * @module app:lowcode/resources/structured-config/logic-view/output/publication-plan
 * 职责：依据当前正式来源核对普通单根输出，生成发布字段值。
 * 边界：不读取或保存数据，不持有草稿；不将未核实的层次/计算结果伪装为平面字段。
 * AI用途：按正式来源编译单根输出，遇到无法确认的计算或层次结构时停止登记。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {empty, text} from '@/platform-adapters/resources/wire-value-shared'
import {LowcodeDataSpaceSourceCatalog,type PageDataSpaceModelSourcePrepared} from '../../../../data-space/model-source/source-catalog'

/** 正式Base_TblField的可发布成员；身份与所属viewId由原DataView承接。 */
export type LogicViewOutputField=Readonly<{
  /** 作为查询输出键的字段名称。 */
  enname:string;
  /** 面向使用者显示的字段中文名。 */
  cnname:string;
  /** 说明当前声明的业务用途。 */
  description:string;
  /** 声明逻辑视图输出值的类型。 */
  DataType:string;
  /** 标明输出字段是否参与主键。 */
  IsPKey:number
}>
function flag(value:unknown,required=false):boolean{
 if(required&&(value===undefined||value===null||value===''))throw Error('输出标记必须明确声明0或1')
 if(value===1||value==='1'||value===true)return true
 if(value===undefined||value===null||value===0||value==='0'||value===false||value==='')return false
 throw Error('输出字段标记不是明确的0或1')
}
/** 仅接受已核实的单根普通表、字典、接口或JSON；发布前须以当次来源reader重新准备source。 */
export function compileLogicViewOutputFields(input:Readonly<{design:unknown;source:PageDataSpaceModelSourcePrepared}>):readonly LogicViewOutputField[]{
 const {design,source}=input
 if(!Array.isArray(design)||design.length!==1||!isRecord(design[0]))throw Error('输出发布尚未确认多根或非节点数组形态')
 const node=design[0]
 if(node['OutputType']!=='Table'||!Array.isArray(node['ChildTables'])||node['ChildTables'].length)throw Error('输出发布尚未确认层次、导航或子表形态')
 if(!['table','dict','interface','json'].includes(source.source.type))throw Error('输出发布来源类型未确认')
 const spec=LowcodeDataSpaceSourceCatalog.config(source.source.type),identity=spec.dbid?source.source.dbid:spec.providerId?source.source.providerId:source.source.id
 if(node['Type']!==source.model.Type||source.model.Type!==spec.label||source.model.MetaName!==source.source.name
  ||text(node['MetaName'])!==source.source.name||source.model.DbId!==identity||text(node['DbId'])!==identity
  ||!text(source.source.id)||!text(identity)||spec.dbid&&!text(source.source.databaseName))throw Error('输出发布来源身份不一致')
 if(!Array.isArray(node['Fields']))throw Error('输出字段数组缺失')
 const formal=new Map<string,typeof source.fields[number]>()
 for(const field of source.fields){if(field.type!=='dataModel')continue
  const name=field.Name.trim();if(!name||formal.has(name.toLowerCase())||!field.FieldType.trim())throw Error('正式来源字段身份或类型未确认')
  formal.set(name.toLowerCase(),field)
 }
 const primary=[...formal.values()].filter(field=>field.IsPKey===1),names=new Set<string>(),result:LogicViewOutputField[]=[]
 for(const field of node['Fields']){
  if(!isRecord(field))throw Error('输出字段不是对象')
  if(flag(field['Group'])||flag(field['DISTINCT']))throw Error('输出发布尚未确认聚合或去重形态')
  if(!flag(field['IsOutput'],true))continue
  if(typeof field['AsName']==='string'&&field['AsName']!==''&&!field['AsName'].trim())throw Error('输出字段别名不能为空白')
  const name=text(field['Name']),alias=text(field['AsName'])||name,original=formal.get(name.toLowerCase()),type=text(field['FieldType'])
  if(!name||!alias||names.has(alias.toLowerCase()))throw Error('输出字段名称缺失或重复')
  if(!original||!type||type!==original.FieldType.trim())throw Error('输出字段类型与正式来源不一致')
  if(!empty(field['ValueFun'])||!empty(field['Expression'])||!empty(field['Value']))throw Error('输出发布尚未确认计算字段的结果类型')
  const isPrimary=flag(field['IsPKey'])
  if(isPrimary&&(result.some(output=>output.IsPKey===1)||primary.length!==1||original.IsPKey!==1||text(node['PrimaryKeyFields'])!==original.Name))throw Error('输出主键尚未由正式单表唯一身份确认')
  names.add(alias.toLowerCase())
  const description=text(field['Description'])||text(field['description'])
  result.push(Object.freeze({enname:alias,cnname:description,description,DataType:type,IsPKey:isPrimary?1:0}))
 }
 if(!result.length)throw Error('空输出不能视作零列；正式查询的默认投影尚未确认')
 return Object.freeze(result)
}
