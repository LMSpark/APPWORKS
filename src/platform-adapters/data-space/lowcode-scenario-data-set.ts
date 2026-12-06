/**
 * @module app:lowcode/data-space/lowcode-scenario-data-set
 * 职责：将已声明的场景与正式数据空间、模型及关系装配成独立 DataSet。
 * 边界：调用方提供本次执行域和资源绑定，并负责释放装配结果。
 */
import {DATA_SPACE_DESIGN_FORM_KEY, type DataSpaceApi} from '@/platform-adapters/api'
import type {DataSet} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {lowcodeApi, lowcodeHttp} from '../lowcode-http'
import {registerApiModelRules, type ApiModelRuleHost} from '../resources/integration/api-management/model-rules'
import {registerNavigationHostModelRules} from '../resources/system/navigation-host/model-rules'
import {registerBlueprintNavigationModelRules} from '../resources/system/project-blueprint/model-rules'
import {registerDimensionSourceModelRules} from '../resources/structured-config/dimension-source/model-rules'
import {LowcodeDataSpaceAssembler, resolveLowcodeCommandBinding, type LowcodeDataSpaceAssembly} from './lowcode-data-space-assembler'
import {LowcodeModelRelationAdapter} from './lowcode-model-relation-adapter'

/** 场景装配命令；配置身份必须匹配 scenarioId，可指定正式设计场景并检查调用是否仍有效。 */
export type LoadScenarioDataSetInput = Readonly<{
 scenarioId: string
 designScenarioId?: string
 config: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['config']
 /** 可选运行范围的模型表键；先核完整关系依赖，再读取所需模型详情，不更改正式配置或业务数据。 */
 modelScope?: string
 /** 按配置表键注入已存在的文件查询/保存owner；文件声明本身不产生存储或访问能力。 */
 fileExecutors?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['fileExecutors']
 /** 显式非模型投影的只读绑定工厂。 */
 projectionBindings?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['projectionBindings']
 /** 宿主按声明的 command resourceId 提供工厂，页面不构造 owner。 */
 commandBindings?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['commandBindings']
 /** 按正式modelId选择首次绑定适配模式。 */
 modelAdapters?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['modelAdapters']
 /** 活动数据空间设计会话持有的元数据DataSet；正式定义读取复用其中相应模型的查询owner。 */
 metadataDataSet?: DataSet
 assertCurrent?: () => void
 /** 本次原页面宿主，仅供明确跨空间引用校验按需访问；不会在装配时读取。 */
 getPage?: ApiModelRuleHost['getPage']
 /** 请求作用域对应的数据空间入口；省略时为当前选中应用。 */
 dataSpace?: DataSpaceApi
}>

/** 场景视图文件与正式模型的唯一运行装配入口；请求 owner 提供应用及租户身份。 */
export async function loadScenarioDataSet(input: LoadScenarioDataSetInput): Promise<LowcodeDataSpaceAssembly> {
 const scenarioId = input.scenarioId.trim()
 if (!scenarioId || input.config.scenarioId !== scenarioId) throw new Error('场景视图配置身份不一致')
 const designScenarioId = input.designScenarioId ?? DATA_SPACE_DESIGN_FORM_KEY
 const dataSpace = input.dataSpace ?? lowcodeApi.dataSpace
 input.assertCurrent?.()
 const formalInput = {designScenarioId, dataSpaceId: scenarioId, ...(input.assertCurrent ? {assertCurrent: input.assertCurrent} : {})}
 let config = input.config
 const preflightTables = config.toJSON()['tables']
 if (isRecord(preflightTables)) for (const [tableName, table] of Object.entries(preflightTables)) {
  if (input.modelScope !== undefined && input.modelScope !== tableName) continue
  if (isRecord(table) && table['resourceType'] === 'logical-view' && !Object.hasOwn(table,'modelBinding')
   && typeof Object.getOwnPropertyDescriptor(input.projectionBindings ?? {}, tableName)?.value !== 'function') {
   throw new Error(`SCENARIO_PROJECTION_BINDING: ${tableName} 缺少显式只读投影工厂`)
  }
 }
 let inherited: Awaited<ReturnType<DataSpaceApi['design']['readRelations']>> | undefined
 if (input.modelScope !== undefined) {
  const configuredTables = config.toJSON()['tables']
  if (!isRecord(configuredTables) || !Object.hasOwn(configuredTables, input.modelScope)) throw new Error(`场景模型表不存在: ${input.modelScope}`)
  if (config.usesNativeResourceRelations) config = config.selectModelScope(input.modelScope)
  else {
   inherited = await dataSpace.design.readRelations(formalInput, input.metadataDataSet)
   input.assertCurrent?.()
   const bindings = new Map<string, {id: string; name: string}>()
   for (const [key, table] of Object.entries(configuredTables)) {
    if (isRecord(table) && (table['resourceType'] === 'file'||table['resourceType'] === 'command'||table['resourceType'] === 'logical-view'&&!Object.hasOwn(table,'modelBinding'))) continue
    const binding = isRecord(table) ? table['modelBinding'] : undefined
    if (!isRecord(binding) || typeof binding['modelId'] !== 'string' || typeof binding['modelName'] !== 'string') throw new Error('场景模型绑定不完整')
    bindings.set(key, {id: binding['modelId'], name: binding['modelName']})
   }
   config = config.selectModelScope(input.modelScope, new LowcodeModelRelationAdapter().scopeDependencies(inherited, bindings))
  }
 }
 const tables = config.toJSON()['tables']
 if (!isRecord(tables)) throw new Error('场景视图缺少 tables')
 const names = new Set<string>()
 for (const [tableName, table] of Object.entries(tables)) {
  if (isRecord(table) && table['resourceType'] === 'logical-view' && !Object.hasOwn(table,'modelBinding')) {
   if (typeof Object.getOwnPropertyDescriptor(input.projectionBindings ?? {}, tableName)?.value !== 'function') throw new Error(`SCENARIO_PROJECTION_BINDING: ${tableName} 缺少显式只读投影工厂`)
   continue
  }
  if(isRecord(table)&&table['resourceType']==='command'){
   if(!resolveLowcodeCommandBinding(input.commandBindings, table['resourceId']))throw new Error(`SCENARIO_COMMAND_BINDING: ${tableName} 缺少命令资源绑定`)
   continue
  }
  if (isRecord(table) && table['resourceType'] === 'file') {
   const executor = input.fileExecutors && Object.hasOwn(input.fileExecutors, tableName) ? input.fileExecutors[tableName] : undefined
   if (!executor || typeof executor.executeQuery !== 'function') throw new Error(`SCENARIO_FILE_OWNER: ${tableName} 缺少文件查询owner`)
   continue
  }
  if (!isRecord(table) || !isRecord(table['modelBinding']) || typeof table['modelBinding']['modelName'] !== 'string') throw new Error('场景模型绑定不完整')
  names.add(table['modelBinding']['modelName'])
 }
 const [space, models, relations] = await Promise.all([
  dataSpace.design.readSpaceDefinition(formalInput, input.metadataDataSet),
  names.size ? dataSpace.design.readModelBatch({...formalInput, metaNames: [...names]}, input.metadataDataSet) : Promise.resolve([]),
  config.usesNativeResourceRelations ? Promise.resolve([]) : inherited !== undefined ? Promise.resolve(inherited) : dataSpace.design.readRelations(formalInput, input.metadataDataSet),
 ])
 input.assertCurrent?.()
 const result=new LowcodeDataSpaceAssembler(dataSpace.runtime, lowcodeHttp).assemble({config, space, models, relations,
  ...(input.fileExecutors ? {fileExecutors: input.fileExecutors} : {}),
  ...(input.projectionBindings ? {projectionBindings: input.projectionBindings} : {}),
  ...(input.commandBindings?{commandBindings:input.commandBindings}:{}),
  ...(input.modelAdapters?{modelAdapters:input.modelAdapters}:{})})
 try{
  registerApiModelRules(result.dataSet,{...(input.getPage?{getPage:input.getPage}:{}),...(input.assertCurrent?{assertCurrent:input.assertCurrent}:{})})
  registerNavigationHostModelRules(result.dataSet)
  registerBlueprintNavigationModelRules(result.dataSet)
  registerDimensionSourceModelRules(result.dataSet)
  return result
 }
 catch(error){result.dataSet.destroy();throw error}
}
