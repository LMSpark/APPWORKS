/**
 * @module lowcode/data-space/model-source/model/read-model-projection
 * 职责：从用户选中的正式表投影当前目录需要的输出。
 * 边界：复用原来源读取器，不创建或修改业务表及权限。
 * AI用途：预览和提交前复用同一组字段和登记身份。
 */
import {resolveFormalReadProjection,type FormalReadProjection,type DataSet,type DataView} from '@spark-appworks/spark-data'
import {LowcodeDataSpaceSourceCatalog,type PageDataSpaceModelSource,type PageDataSpaceModelSourceReader} from '../source-catalog'

/** 仅由目标目录的宿主提供，明确告知操作者输出用途。 */
export type ModelReadSource = FormalReadProjection & Readonly<{
  /** 预览时显示的业务用途。 */
  label:string
}>

/** 在已完整读取的目标空间内核唯一性，允许本次新增的原键参加回读。 */
export function assertReadSourceAvailable(models:DataView, name:string, ownedId?:string):void {
  for (const row of models.rows) {
    if (ownedId && models.getPkKey(row)===ownedId && row['rowid']===ownedId) continue
    const meta=row['MetaName']
    if (models.fieldAccess(row,'MetaName').read!=='visible' || typeof meta!=='string') throw Error('无法核对已登记的模型来源')
    if (meta.trim().toLowerCase()===name.toLowerCase()) throw Error('此来源已登记，请核对现有模型，不能重复创建')
  }
}

/** 根据正式来源成员键复核同名原生列，保留源类型，排除额外内部字段。 */
export async function prepareReadModel(reader:PageDataSpaceModelSourceReader, source:PageDataSpaceModelSource,
  scope:Readonly<{dataSet:DataSet;readSources:readonly ModelReadSource[]}>) {
  const contract=source.type==='table' ? scope.readSources.find(item=>item.sourceName.toLowerCase()===source.name.trim().toLowerCase()) : undefined
  if (contract===undefined) return {prepared:await reader.prepare(source,scope.dataSet),readPurpose:null}
  const prepared=await reader.prepare(source,scope.dataSet,{includeMemberKeys:true})
  const {model,memberKeys,fields,source:actual}=prepared
  if (actual.type!=='table' || !source.id.trim() || actual.id!==source.id || actual.name!==source.name
    || !source.dbid.trim() || !source.databaseName.trim() || actual.dbid!==source.dbid || actual.databaseName!==source.databaseName
    || model.Type!==LowcodeDataSpaceSourceCatalog.config('table').label || model.MetaName!==actual.name
    || model.DbId!==actual.dbid || model.DbName!==actual.databaseName) throw Error('回读来源或所属数据库已变化')
  if (memberKeys?.length!==fields.length) throw Error('来源字段身份不完整')
  const ids=new Map(memberKeys.map(([kind,name,id])=>{
    if (kind!=='dataModel') throw Error('回读来源含非原生列')
    return [name,id] as const
  }))
  const columns=fields.map(field=>{
    const id=ids.get(field.Name)
    if (!id || field.type!=='dataModel' || field.AsName || field.ValueFun || field.Expression
      || ![0,1].includes(field.IsPKey)) throw Error('回读来源缺少原生字段或主键登记')
    return {id,name:field.Name,type:field.FieldType,primaryKey:field.IsPKey===1,field}
  })
  const selected=resolveFormalReadProjection(contract,{sourceName:actual.name,columns})
  return {readPurpose:contract.label,prepared:{...prepared,
    fields:selected.map(({field})=>({...field,IsOutput:1})),
    memberKeys:selected.map(({name,id})=>['dataModel',name,id] as const),
  }}
}
