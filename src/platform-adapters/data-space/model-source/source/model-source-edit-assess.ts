/**
 * @module lowcode/data-space/model-source/source/model-source-edit-assess
 * 职责：评估来源替换和同步所需的字段、模型及关系调整。
 * 边界：只制定变更内容，提交与恢复由原会话负责。
 * AI用途：预览改绑时区分同名字段、待增字段与需显式迁移的关系，逐项检查输入目标。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {DataSpaceDesignApi} from '@/platform-adapters/api'
import {LowcodeDataSpaceRelationMigration} from '../migration/relation-migration'
import {LowcodeDataSpaceModelMigration} from '../model/model-migration'
import {LowcodeDataSpaceFieldMigration} from '../migration/field-migration'
import {LowcodeDataSpaceFilterMigration} from '../migration/filter-migration'
import {LowcodeDataSpaceFieldRemoveReferences} from '../removal/field-remove-references'
import {LowcodeDataSpaceSourceCatalog} from '../source-catalog'
import {sourceInputReadParameters, sourceInputValidateValue} from './source-input-session'
import {
  SOURCE_KEYS,
  type ModelSourceEditAssessFieldContractInput,
  type ModelSourceEditHost,
  type ModelSourceEditPrepared,
  type ModelSourceEditPreview,
  type SourceContractChange,
  type SourceInputTargetChange,
} from './model-source-edit-session-types'
import {modelSourceEditCurrent} from './model-source-edit-host-helpers'

export function modelSourceEditInputTargetContract(host:ModelSourceEditHost,preview:ModelSourceEditPreview):SourceInputTargetChange{
  const policy=host.lifecycle.inputTarget
  if(!policy)throw Error('当前不是操作目标来源')
  const model=modelSourceEditCurrent(host),before=host.fields.rows.filter(row=>row['dataModelId']===host.modelId)
  const fields:SourceInputTargetChange['after']['fields']=[...before.filter(row=>!preview.removals.some(item=>item.id===row['rowid'])).map(row=>{
    const id=String(row['rowid']),choice=preview.fieldChoices.find(item=>item.id===id)
    const values:DataRow={...row,...choice?{Name:choice.sourceName}:{},...preview.contractChanges.find(item=>item.id===id)?.patch}
    if(values['type']!=='inputParams')throw Error('操作目标必须明确移除旧输出字段，再承接真实输入字段')
    return {id,sourceName:String(values['Name']),values}
  }),...modelSourceEditSourceAdditions(host,preview).map(field=>({sourceName:field.Name,values:{...field,dataSetId:host.targetId,dataModelId:host.modelId}}))]
  const names=fields.map(field=>field.sourceName.toLowerCase().replace(/^row_id$/u,'rowid'))
  if(new Set(names).size!==names.length)throw Error('操作目标字段存在名称或服务别名歧义')
  const primary=DataSpaceDesignApi.resolveSourcePrimaryKey(preview.prepared.fields.map(field=>({name:field.Name,primaryKey:field.IsPKey===1})))
  const filter=model['Filter']
  if(filter!==null&&filter!==undefined&&typeof filter!=='string')throw Error('操作目标过滤定义不是正式文本')
  const oldFilter=filter??''
  const nextFilter=preview.clearFilter?'':oldFilter?LowcodeDataSpaceFilterMigration.rewrite(oldFilter,value=>{
    const matches=before.filter(row=>row['Name']===value),old=matches[0]
    if(matches.length!==1||!old)throw Error(`操作目标过滤字段不能唯一定位: ${String(value)}`)
    const next=fields.find(field=>field.id===old['rowid'])
    if(!next)throw Error(`操作目标条件仍引用待删除字段: ${String(value)}；请重映射或明确清空旧条件`)
    return next.sourceName
  },value=>value):oldFilter
  preview.modelChanges=preview.modelChanges.filter(change=>!['Filter','requestType','PrimaryKeyFields'].includes(change.property))
  if(nextFilter!==oldFilter)preview.modelChanges.push({property:'Filter',before:oldFilter,after:nextFilter})
  if(model['requestType']!==policy.requestType)preview.modelChanges.push({property:'requestType',before:String(model['requestType']),after:policy.requestType})
  if(typeof model['PrimaryKeyFields']==='string'&&model['PrimaryKeyFields']&&model['PrimaryKeyFields']!==primary)preview.modelChanges.push({property:'PrimaryKeyFields',before:model['PrimaryKeyFields'],after:primary})
  const mappings=preview.fieldChoices.filter(choice=>choice.name!==choice.sourceName).map(choice=>({id:choice.id,name:choice.sourceName}))
  const updates=LowcodeDataSpaceFieldRemoveReferences.prepareRenames({views:[host.models,host.fields,host.relations],modelId:host.modelId,mappings,primaryReplacement:primary,fieldPurpose:'inputParams',modelFilterChange:{before:oldFilter,after:nextFilter}})
  preview.expressionChanges=updates.filter(change=>change.table==='Base_DataModel').map(change=>({...change,name:String(host.models.rows.find(row=>row['rowid']===change.id)?.['Name'])}))
  preview.relationChanges=updates.filter(change=>change.table==='Base_DataModel_Relation').map(change=>({id:change.id,before:change.before,after:change.after}))
  preview.fieldExpressionChanges=updates.filter(change=>change.table==='Base_DataModel_Field').map(change=>{
    const field=host.fields.rows.find(row=>row['rowid']===change.id)
    if(field?.['dataModelId']!==host.modelId)throw Error('其他模型的输入取值引用需先明确迁移，不能夹带进本目标来源修改')
    return {id:change.id,name:String(field['Name']),before:change.before,after:change.after}
  })
  const nextModel={...model,...Object.fromEntries(SOURCE_KEYS.map(key=>[key,preview.prepared.model[key]])),...Object.fromEntries(preview.modelChanges.map(change=>[change.property,change.after]))}
  return {modelId:host.modelId,sourcePrimaryKey:primary,before:{model:{...model},fields:before.map(row=>({...row}))},after:{model:nextModel,fields}}
}

function modelSourceEditAssessInputTarget(host:ModelSourceEditHost,prepared:ModelSourceEditPrepared):ModelSourceEditPreview{
  const row=modelSourceEditCurrent(host)
  const preview:ModelSourceEditPreview={operation:'replace',inputTarget:true,clearFilter:host.flow.clearFilter,name:String(row['Name']),prepared:structuredClone(prepared),
    differences:[],problems:[],fieldChoices:[],additions:[],removals:[],removalChoices:[],inputChoices:[],inputParams:[],parameterWarning:'',contractChanges:[],viewChanges:[],relationChanges:[],modelChanges:[],expressionChanges:[],fieldExpressionChanges:[]}
  if(SOURCE_KEYS.some(key=>row[key]!==prepared.model[key])){
    const endpoints=new Set([host.modelId])
    for(const relation of host.relations.rows){
      const parent=relation['parentModId'],child=relation['childModId']
      if(parent===host.modelId||child===host.modelId){endpoints.add(String(parent));endpoints.add(String(child))}
    }
    const configured=(value:unknown)=>value!==undefined&&value!==null&&value!==''
    for(const model of host.models.rows){
      if(host.models.fieldAccess(model,'PId').read!=='visible')throw Error('模型PId不可读，不能核验来源结构引用')
      if(!endpoints.has(String(model['rowid']))&&model['PId']!==row['Name'])continue
      for(const key of ['JoinType','JoinFilter','PId','ForeignKeyFields','RequestComplete','items','addApi','updateApi','deleteApi']){
        if(host.models.fieldAccess(model,key).read!=='visible')throw Error(`模型${String(model['Name'])}.${key}不可读，不能核验来源结构引用`)
        if(configured(model[key]))preview.problems.push(`${String(model['Name'])}.${key}含已有结构或执行配置，须先明确迁移后再更换操作目标`)
      }
    }
  }
  const used=new Set<string>()
  for(const item of host.fields.rows.filter(field=>field['dataModelId']===host.modelId)){
    const id=String(item['rowid']),name=String(item['Name']),type=item['type'],sourceName=host.flow.mappings.get(id)??name
    const source=type==='inputParams'?prepared.fields.find(field=>field.Name===sourceName):undefined
    if(!source){
      preview.removalChoices.push({id,name,removed:host.flow.removals.has(id)})
      if(host.flow.removals.has(id)){preview.removals.push({id,name,type:String(type)});preview.differences.push({name,result:'明确删除旧目标字段；保留其他引用检查'});continue}
      preview.problems.push(`${name}：新目标没有同用途字段，请明确映射或移除`)
    }else{
      if(used.has(sourceName))preview.problems.push(`${name}：同一目标字段不能映射多次`)
      used.add(sourceName)
      if(String(item['FieldType']).toLowerCase()!==source.FieldType.toLowerCase()&&item['ValueFun']!==null&&item['ValueFun']!==undefined&&item['ValueFun']!=='')preview.problems.push(`${name}：类型变化前请先明确清空旧值函数`)
      modelSourceEditAssessFieldContract({host,row:item,source,preview})
    }
    preview.fieldChoices.push({id,name,outputName:name,sourceName,candidates:prepared.fields.map(field=>field.Name)})
    preview.differences.push({name,result:'保留原输入记录及明确配置的值函数'})
  }
  for(const field of prepared.fields)if(!used.has(field.Name)){
    preview.additions.push({sourceName:field.Name,included:true})
    preview.differences.push({name:field.Name,result:'新增操作输入字段，值函数留空，另行显式配置'})
  }
  try{modelSourceEditInputTargetContract(host,preview)}catch(error){preview.problems.push(error instanceof Error?error.message:String(error))}
  return preview
}

export function modelSourceEditAssess(host: ModelSourceEditHost, prepared: ModelSourceEditPrepared) {
  if(host.lifecycle.inputTarget)return modelSourceEditAssessInputTarget(host,prepared)
  const row = modelSourceEditCurrent(host), problems: string[] = [], differences: ModelSourceEditPreview['differences'] = [], fieldChoices: ModelSourceEditPreview['fieldChoices'] = [], additions: ModelSourceEditPreview['additions'] = []
  const removals: ModelSourceEditPreview['removals'] = [], removalChoices: ModelSourceEditPreview['removalChoices'] = [], inputChoices: ModelSourceEditPreview['inputChoices'] = [], contractChanges: ModelSourceEditPreview['contractChanges'] = []
  if (typeof row['Name'] !== 'string' || !row['Name'].trim()) throw new Error('模型注册名无效')
  if (LowcodeDataSpaceSourceCatalog.config(prepared.source.type).label !== prepared.model.Type) problems.push('来源类型与正式读取结果不一致')
  for (const key of ['RequestComplete', 'items', 'addApi', 'updateApi', 'deleteApi']) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') problems.push(`${key}含已有配置，须先确认来源引用迁移`)
  }
  const fields = host.fields.rows.filter(item => item['dataModelId'] === host.modelId)
  const keys = new Set<string>()
  const sourceKeys = new Set<string>()
  for (const item of prepared.fields) {
    const key = JSON.stringify([item.type, item.Name])
    if (sourceKeys.has(key)) problems.push(`来源字段不唯一：${item.Name}`)
    sourceKeys.add(key)
  }
  const used = new Set<string>()
  for (const item of fields) {
    const name = String(item['Name']), type = item['type'], key = JSON.stringify([type, item['Name']])
    const computed = type === 'dataModel' && item['FieldType'] === '计算字段'
    const removable = !computed && ['dataModel', 'inputParams'].includes(String(type)) && new Set<unknown>([0, 1, '0', '1', false, true]).has(item['IsPKey'])
      && typeof item['rowid'] === 'string' && !!item['rowid'] && host.fields.getPkKey(item) === item['rowid']
      && typeof item['Name'] === 'string' && !!item['Name'].trim()
      && !prepared.fields.some(next => next.type === type && next.Name === name)
    if (removable) removalChoices.push({id: String(item['rowid']), name, removed: host.flow.removals.has(String(item['rowid']))})
    if (removable && host.flow.removals.has(String(item['rowid']))) {
      if (keys.has(key)) problems.push(`${name}：模型字段名称与用途不唯一`)
      keys.add(key); removals.push({id: String(item['rowid']), name, type: String(type)})
      differences.push({name, result: '明确移除旧字段定义；提交前核验引用与权限'})
      continue
    }
    const sourceName = host.flow.mappings.get(String(item['rowid'])) ?? name
    const candidates = prepared.fields.filter(next => next.type === type && next.Name === sourceName)
    const next = candidates[0]
    let result = '保留原记录、输出别名和配置'
    if (keys.has(key)) result = '模型字段名称与用途不唯一'
    else if (computed) {
      if (typeof item['rowid'] !== 'string' || !item['rowid'] || host.fields.getPkKey(item) !== item['rowid']
        || typeof item['Name'] !== 'string' || !item['Name'].trim()) result = '计算字段身份或名称无效'
      else if (candidates.length) result = '来源字段与保留的计算字段重名'
    }
    else if (!['dataModel', 'inputParams'].includes(String(type)) || item['FieldType'] === '计算字段') result = '派生或处理字段须先确认来源引用'
    else if (candidates.length !== 1 || !next) result = '来源字段缺失或不唯一'
    else if (!new Set<unknown>([0, 1, '0', '1', false, true]).has(item['IsPKey'])) result = '原字段主键标记无效'
    else if (type === 'inputParams' && (item['FieldType'] !== next.FieldType || Number(item['IsPKey']) !== next.IsPKey)) result = '来源入参类型或主键合同变化，须先明确取值转换'
    else if (type === 'dataModel') modelSourceEditAssessFieldContract({host, row: item, source: next, preview: {contractChanges, problems}})
    const sourceKey = JSON.stringify([type, sourceName])
    if (sourceName !== name && type === 'dataModel') {
      const configured = (value: unknown) => value !== undefined && value !== null && value !== ''
      if (host.models.rows.some(model => model['rowid'] !== host.modelId
          && ['RequestComplete'].some(property => configured(model[property])))) problems.push(`${name}：存在未解析的跨模型表达式，须先确认来源字段引用`)
    }
    if (!computed) {
      if (used.has(sourceKey)) result = '同一来源字段不能映射到多个记录'
      used.add(sourceKey)
    }
    const outputName = typeof item['AsName'] === 'string' && item['AsName'].trim() ? item['AsName'].trim() : name.trim()
    if (['dataModel', 'inputParams'].includes(String(type)) && item['FieldType'] !== '计算字段') fieldChoices.push({id: String(item['rowid']), name, outputName, sourceName,
      candidates: prepared.fields.filter(candidate => candidate.type === type && (type === 'dataModel'
        || candidate.FieldType === item['FieldType'] && candidate.IsPKey === Number(item['IsPKey']))).map(candidate => candidate.Name)})
    keys.add(key); differences.push({name, result})
    if (result !== '保留原记录、输出别名和配置') problems.push(`${name}：${result}`)
    else if (computed) differences[differences.length - 1] = {name, result: '保留计算字段及配置；取值引用按原合同核验'}
    else if (sourceName !== name) differences[differences.length - 1] = {name, result: `来源改为 ${sourceName}；保留记录ID及输出名 ${outputName}`}
  }
  for (const item of prepared.fields) if (!used.has(JSON.stringify([item.type, item.Name]))) {
    const included = host.flow.included.has(item.Name)
    if (item.type === 'inputParams') {
      modelSourceEditAssessInput(host, item.Name, {inputChoices, differences, problems})
      continue
    }
    const result = item.IsPKey === 1 ? included ? '引入主键并参与输出' : '来源新增主键，须明确引入或映射' : included ? '引入为输出字段' : '来源新增字段，未引入模型'
    differences.push({name: item.Name, result})
    if (item.IsPKey === 1 && !included) problems.push(`${item.Name}：${result}`)
    additions.push({sourceName: item.Name, included})
  }
  const modelChanges: ModelSourceEditPreview['modelChanges'] = []
  if (fieldChoices.some(choice => choice.name !== choice.sourceName && fields.some(item => item['rowid'] === choice.id && item['type'] === 'dataModel'))) {
    // 来源字段配置与结果输出名不同；hasChildField/topValue均不作为字段引用。
    for (const property of ['parentField', 'PrimaryKeyFields']) {
      const before = row[property]
      if (before === undefined || before === null || before === '') continue
      if (typeof before !== 'string') {problems.push(`${property}字段引用不是文本，原值保留`); continue}
      const tokens = property === 'PrimaryKeyFields' ? before.split(',') : [before]
      const names = new Set<string>()
      const after = tokens.map(token => {
        const name = token.trim(), matches = fields.filter(item => item['type'] === 'dataModel' && item['Name'] === name)
        const current = matches[0]
        if (!name || names.has(name) || matches.length !== 1 || !current) {
          problems.push(`${property}字段引用未唯一解析：${name || '空字段'}`); return token
        }
        names.add(name)
        const choice = fieldChoices.find(item => item.id === current['rowid'])
        return choice && choice.name !== choice.sourceName ? token.slice(0, token.indexOf(name)) + choice.sourceName + token.slice(token.indexOf(name) + name.length) : token
      }).join(property === 'PrimaryKeyFields' ? ',' : '')
      if (after !== before) modelChanges.push({property, before, after})
    }
  }
  const mappings = fieldChoices.filter(choice => choice.name !== choice.sourceName && fields.some(field => field['rowid'] === choice.id && field['type'] === 'dataModel'))
    .map(choice => ({modelId: host.modelId, name: choice.name, sourceName: choice.sourceName}))
  let expressionChanges: ModelSourceEditPreview['expressionChanges'] = [], relationChanges: ModelSourceEditPreview['relationChanges'] = []
  let fieldExpressionChanges: ModelSourceEditPreview['fieldExpressionChanges'] = []
  try {
    fieldExpressionChanges = LowcodeDataSpaceFieldMigration.prepare({modelId: host.modelId,
      models: host.models.rows.map(model => model['rowid'] === host.modelId ? {...model, Type: prepared.model.Type} : model),
      fields: host.fields.rows.filter(field => !removals.some(item => item.id === field['rowid'])), mappings})
  } catch (error) {problems.push(error instanceof Error ? error.message : String(error))}
  try {
    expressionChanges = LowcodeDataSpaceModelMigration.prepare({modelId: host.modelId,
      models: host.models.rows, fields: host.fields.rows, mappings,
      nextModel: Object.fromEntries(SOURCE_KEYS.map(key => [key, prepared.model[key]]))})
  } catch (error) {problems.push(error instanceof Error ? error.message : String(error))}
  try {
    relationChanges = LowcodeDataSpaceRelationMigration.prepare({relations: host.relations.rows, models: host.models.rows, fields: host.fields.rows,
      mappings})
  } catch (error) {problems.push(error instanceof Error ? error.message : String(error))}
  const preview: ModelSourceEditPreview = {operation: 'replace', removals, removalChoices, inputChoices, inputParams: [], parameterWarning: '', contractChanges, viewChanges: host.flow.contractPlan?.viewChanges ?? [], name: row['Name'], prepared: structuredClone(prepared), differences, problems, fieldChoices, additions, relationChanges, modelChanges, expressionChanges, fieldExpressionChanges}
  if (modelSourceEditNeedsSourceContract(host, preview)) {
    try {modelSourceEditProjectSourceModel(host, preview)} catch (error) {preview.problems.push(error instanceof Error ? error.message : String(error))}
  }
  modelSourceEditReadInputParameters(host, preview)
  return preview
}

function modelSourceEditAssessFieldContract(input: ModelSourceEditAssessFieldContractInput) {
  const {host, row, source, preview} = input
  const patch: Record<string, unknown> = {}
  if (typeof row['FieldType'] !== 'string' || row['FieldType'].toLowerCase() !== source.FieldType.toLowerCase()) patch['FieldType'] = source.FieldType
  if (Number(row['IsPKey']) !== source.IsPKey) patch['IsPKey'] = source.IsPKey
  if (!Object.keys(patch).length) return undefined
  if (!host.lifecycle.inputTarget && source.IsPKey === 1 && Number(row['IsOutput']) !== 1) patch['IsOutput'] = 1
  const accepted = host.flow.acceptedContracts.has(String(row['rowid'])), name = String(row['Name'])
  preview.contractChanges.push({id: String(row['rowid']), name,
    before: `类型 ${String(row['FieldType'])}；主键 ${String(row['IsPKey'])}`,
    after: `类型 ${source.FieldType}；主键 ${source.IsPKey}${patch['IsOutput'] === 1 ? '；参与输出' : ''}`, accepted, patch})
  const result = `来源类型或主键合同已变化，${accepted ? '已确认迁移' : '请先处理'}（类型 ${String(row['FieldType'])} → ${source.FieldType}；主键 ${String(row['IsPKey'])} → ${source.IsPKey}）`
  if (!accepted) preview.problems.push(`${name}：${result}`)
  return result
}

function modelSourceEditAssessInput(host: ModelSourceEditHost, sourceName: string, preview: Pick<ModelSourceEditPreview, 'inputChoices' | 'differences' | 'problems'>) {
  const value = host.flow.inputs.get(sourceName) ?? ''
  preview.inputChoices.push({sourceName, value})
  try {
    if (!value) throw new Error('新增来源入参须明确配置空间参数引用或JSON常量')
    modelSourceEditValidateInput(host, sourceName, value)
    preview.differences.push({name: sourceName, result: '新增来源入参；使用明确配置的取值'})
  } catch (error) {
    const result = error instanceof Error ? error.message : String(error)
    preview.differences.push({name: sourceName, result}); preview.problems.push(`${sourceName}：${result}`)
  }
}

function modelSourceEditReadInputParameters(host: ModelSourceEditHost, preview: ModelSourceEditPreview) {
  if (preview.inputChoices.length) try {preview.inputParams = host.lifecycle.inputParameters?.read() ?? sourceInputReadParameters(host.dataSet, host.targetId)}
  catch (error) {preview.parameterWarning = error instanceof Error ? error.message : String(error)}
}

export function modelSourceEditValidateInput(host: ModelSourceEditHost, name: string, value: string): void {
  if (host.lifecycle.inputParameters) host.lifecycle.inputParameters.validate({name, value})
  else sourceInputValidateValue({dataSet: host.dataSet, targetId: host.targetId, name, value})
}

export function modelSourceEditAssessSynchronization(host: ModelSourceEditHost, prepared: ModelSourceEditPrepared) {
  const model = modelSourceEditCurrent(host), fields = host.fields.rows.filter(row => row['dataModelId'] === host.modelId)
  const preview: ModelSourceEditPreview = {operation: 'synchronize', name: String(model['Name']), prepared: structuredClone(prepared),
    differences: [], problems: [], fieldChoices: [], additions: [], removals: [], removalChoices: [], inputChoices: [], inputParams: [], parameterWarning: '', contractChanges: [], viewChanges: host.flow.contractPlan?.viewChanges ?? [], relationChanges: [], modelChanges: [], expressionChanges: [], fieldExpressionChanges: []}
  const key = (row: DataRow) => JSON.stringify([row['type'], row['Name']])
  if (new Set(fields.map(key)).size !== fields.length || new Set(prepared.fields.map(key)).size !== prepared.fields.length) {
    preview.problems.push('字段名称与用途不唯一，不能同步')
  }
  for (const row of fields) {
    const name = String(row['Name']), source = prepared.fields.find(item => key(item) === key(row))
    if (!['dataModel', 'inputParams'].includes(String(row['type'])) || row['FieldType'] === '计算字段') {
      if (source) preview.problems.push(`${name}：来源字段与保留的派生字段重名`)
      preview.differences.push({name, result: '保留派生字段及配置'}); continue
    }
    if (source) {
      const result = modelSourceEditAssessFieldContract({host, row, source, preview}) ?? '保留原记录、输出和全部配置'
      preview.differences.push({name, result})
    } else {
      preview.removals.push({id: String(row['rowid']), name, type: String(row['type'])})
      preview.differences.push({name, result: '来源已不存在，确认后删除此字段定义'})
    }
  }
  for (const row of prepared.fields) if (!fields.some(item => key(item) === key(row))) {
    preview.additions.push({sourceName: row.Name, included: true})
    if (row.type === 'inputParams') modelSourceEditAssessInput(host, row.Name, preview)
    else preview.differences.push({name: row.Name, result: `新增来源字段；${row.IsPKey === 1 ? '作为主键并参与输出' : row.IsOutput === 1 ? '参与输出' : '不输出'}`})
  }
  if (modelSourceEditNeedsSourceContract(host, preview)) {
    try {modelSourceEditProjectSourceModel(host, preview)} catch (error) {preview.problems.push(error instanceof Error ? error.message : String(error))}
  }
  modelSourceEditReadInputParameters(host, preview)
  return preview
}

export function modelSourceEditNeedsSourceContract(host: ModelSourceEditHost, preview: ModelSourceEditPreview) {
  return preview.operation === 'replace' || preview.contractChanges.length > 0
    || modelSourceEditSourceAdditions(host, preview).some(row => row.type === 'dataModel')
    || preview.removals.some(item => item.type === 'dataModel')
}

export function modelSourceEditSourceAdditions(host: ModelSourceEditHost, preview: ModelSourceEditPreview) {
  if(host.lifecycle.inputTarget)return preview.prepared.fields.filter(field=>!preview.fieldChoices.some(choice=>choice.sourceName===field.Name))
  return preview.prepared.fields.filter(field => preview.operation === 'synchronize'
    ? !host.fields.rows.some(item => item['dataModelId'] === host.modelId && item['type'] === field.type && item['Name'] === field.Name)
    : field.type === 'dataModel' ? preview.additions.some(item => item.sourceName === field.Name && item.included)
      : preview.inputChoices.some(item => item.sourceName === field.Name))
}

export function modelSourceEditProjectSourceModel(host: ModelSourceEditHost, preview: ModelSourceEditPreview) {
  const model = modelSourceEditCurrent(host), fields = host.fields.rows.filter(row => row['dataModelId'] === host.modelId && row['type'] === 'dataModel')
  // 候选标识只用于完整定义校验；真正新增行由原DataView分配身份，不将此标识写入配置或数据库。
  const finalFields: DataRow[] = [...fields.filter(row => !preview.removals.some(item => item.id === row['rowid'])).map(row => {
    const choice = preview.fieldChoices.find(item => item.id === row['rowid']), expression = preview.fieldExpressionChanges.find(item => item.id === row['rowid'])
    return {...row, ...choice && choice.sourceName !== choice.name ? {Name: choice.sourceName,
      AsName: typeof row['AsName'] === 'string' && row['AsName'].trim() ? row['AsName'] : choice.outputName} : {},
      ...preview.contractChanges.find(change => change.id === row['rowid'])?.patch, ...expression ? {ValueFun: expression.after} : {}}
  }), ...modelSourceEditSourceAdditions(host, preview).filter(row => row.type === 'dataModel').map((row, index) => ({...row, rowid: `new:${index}`, dataModelId: host.modelId,
    IsOutput: row.IsPKey === 1 || preview.operation === 'replace' ? 1 : row.IsOutput}))]
  const sourceKey = preview.prepared.source.type === 'table' ? DataSpaceDesignApi.resolveSourcePrimaryKey(
    preview.prepared.fields.filter(row => row.type === 'dataModel').map(row => ({name: row.Name, primaryKey: Number(row.IsPKey) === 1}))) : ''
  const keys = finalFields.filter(row => Number(row['IsPKey']) === 1 && (!sourceKey || row['Name'] === sourceKey))
  if (keys.length > 1) throw new Error('来源存在多个主键，须先明确唯一主键合同')
  const key = String(keys[0]?.['Name'] ?? ''), declared = model['PrimaryKeyFields']
  // 旧声明仅用于迁移差异；无效旧来源仍可修复，完整旧投影继续按previous()需要才核验。
  const oldKeys = fields.filter(row => Number(row['IsPKey']) === 1 && (!['数据库表', '表', 'table'].includes(String(model['Type']))
    || String(row['Name']).toLowerCase() !== 'lingma_sys_ent'))
  const changingKey = oldKeys.length !== keys.length || oldKeys.some(row => row['rowid'] !== keys[0]?.['rowid'])
  if (changingKey && fields.length > 0 && declared !== undefined && declared !== null && declared !== '') {
    if (typeof declared !== 'string' || fields.filter(row => Number(row['IsPKey']) === 1 && (row['Name'] === declared || row['AsName'] === declared)).length !== 1) throw new Error('原主键声明不能唯一对应旧来源键，请先核查')
    preview.modelChanges = preview.modelChanges.filter(change => change.property !== 'PrimaryKeyFields')
    if (declared !== key) preview.modelChanges.push({property: 'PrimaryKeyFields', before: declared, after: key})
  }
  const raw = {...model, ...preview.operation === 'replace' ? Object.fromEntries(SOURCE_KEYS.map(property => [property, preview.prepared.model[property]])) : {},
    ...Object.fromEntries([...preview.modelChanges, ...preview.expressionChanges.filter(change => change.id === host.modelId)].map(change => [change.property, change.after]))}
  const candidate = DataSpaceDesignApi.projectModel(raw, finalFields,
    sourceKey ? {kind:'source',name:sourceKey} : {kind:'model'})
  DataSpaceDesignApi.resolveFields(candidate)
  return candidate
}

export function modelSourceEditProjectSourceContract(host: ModelSourceEditHost, preview: ModelSourceEditPreview): SourceContractChange {
  const model = {...modelSourceEditCurrent(host)}, fields = host.fields.rows
    .filter(row => row['dataModelId'] === host.modelId && row['type'] === 'dataModel').map(row => ({...row}))
  return {previous: () => fields.length ? DataSpaceDesignApi.projectModel(model, fields, ['数据库表', '表', 'table'].includes(String(model['Type']))
    ? {kind:'source',name:DataSpaceDesignApi.resolveSourcePrimaryKey(fields.map(row => ({name: String(row['Name'] ?? ''), primaryKey: Number(row['IsPKey']) === 1}))) } : {kind:'model'}) : null, after: modelSourceEditProjectSourceModel(host, preview)}
}