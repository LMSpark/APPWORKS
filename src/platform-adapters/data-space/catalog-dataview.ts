/**
 * @module app:lowcode/data-space/catalog-dataview
 * 职责：在正式认证目录范围装配指定的模型及命名 DataView。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {lowcodeApi, lowcodeCatalogDataSpace, lowcodeHttp} from '../lowcode-http'
import {readRepositoryScenarioText} from '../resources/repository/scenarios/resource'
import {LowcodeDataSpaceAssembler} from './lowcode-data-space-assembler'
import {LowcodeModelRelationAdapter} from './lowcode-model-relation-adapter'

/** 锁定目录读取所用的认证会话，复核调用方发起的当前导航意图。 */
export function captureAuthenticatedScope(assertCallerCurrent: () => void): () => void {
  assertCallerCurrent()
  const scope = lowcodeApi.readAuthenticatedRequestScope()
  const assertCurrent = (): void => {
    let currentToken: string
    try {currentToken = lowcodeApi.readAuthenticatedRequestScope().token}
    catch {throw new Error('SPARK_EXECUTION_SCOPE_STALE: 目录 DataView 所属登录会话已变化')}
    if (currentToken !== scope.token) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 目录 DataView 所属登录会话已变化')
    assertCallerCurrent()
  }
  assertCurrent()
  return assertCurrent
}

/** Load a model's declared view from a system catalog scenario through the shared assembler. */
export async function loadCatalogDataSet(modelName: string, scenarioName: 'dataSpaceCatalog' | 'projectBlueprint' | 'enterpriseRegistration', assertCallerCurrent: () => void): Promise<DataSet> {
  const assertCurrent = captureAuthenticatedScope(assertCallerCurrent)
  const resource = getSystemScenarioResource(scenarioName)
  const text = await readRepositoryScenarioText(resource, assertCurrent)
  const sourceConfig = new ScenarioViewConfig(resource.scenarioId, text)
  const api = lowcodeCatalogDataSpace
  const input = {designScenarioId: getSystemScenarioResource('dataSpaceDesign').scenarioId,
    dataSpaceId: resource.scenarioId, assertCurrent}
  try {
    const relations = await api.design.readRelations(input)
    assertCurrent()
    const tables = sourceConfig.toJSON()['tables']
    if (!isRecord(tables)) throw new Error('目录场景缺少正式模型绑定')
    const bindings = new Map<string, {id: string; name: string}>()
    for (const [tableName, table] of Object.entries(tables)) {
      if (!isRecord(table) || !isRecord(table['modelBinding']) || typeof table['modelBinding']['modelId'] !== 'string'
        || typeof table['modelBinding']['modelName'] !== 'string') continue
      bindings.set(tableName, {id: table['modelBinding']['modelId'], name: table['modelBinding']['modelName']})
    }
    const targets = [...bindings].filter(([, binding]) => binding.name === modelName)
    if (targets.length !== 1) throw new Error(`目录场景正式模型绑定不唯一：${modelName}`)
    const targetTableKey = targets[0]?.[0]
    if (!targetTableKey) throw new Error(`目录场景没有正式模型绑定：${modelName}`)
    const scopedConfig = sourceConfig.selectModelScope(targetTableKey,
      new LowcodeModelRelationAdapter().scopeDependencies(relations, bindings))
    const scopedTables = scopedConfig.toJSON()['tables']
    if (!isRecord(scopedTables)) throw new Error('目录 DataView 范围缺少正式模型')
    const modelNames = [...new Set(Object.values(scopedTables).flatMap(table => isRecord(table)
      && isRecord(table['modelBinding']) && typeof table['modelBinding']['modelName'] === 'string'
      ? [table['modelBinding']['modelName']] : []))]
    const [space, models] = await Promise.all([
      api.design.readSpaceDefinition(input),
      api.design.readModelBatch({...input, metaNames: modelNames}),
    ])
    assertCurrent()
    const assembly = new LowcodeDataSpaceAssembler(api.runtime, lowcodeHttp)
      .assemble({config: scopedConfig, space, models, relations})
    try {
      assertCurrent()
      if (assembly.diagnostics.length) throw new Error(`目录 DataView 装配不完整：${assembly.diagnostics.join('；')}`)
      return assembly.dataSet
    } catch (error) {
      assembly.dataSet.destroy()
      throw error
    }
  } catch (error) {
    assertCurrent()
    throw error
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function getFormalModelView(dataSet: DataSet, modelName: string, viewId: string): DataView {
  const tableMatches = Object.entries(dataSet.tables).filter(([, table]) => table.modelBinding?.modelName === modelName)
  if (tableMatches.length !== 1) throw new Error(`正式模型名称绑定不唯一：${modelName}`)
  const tableKey = tableMatches[0]?.[0]
  if (!tableKey) throw new Error(`正式模型名称未绑定：${modelName}`)
  const view = dataSet.getView(tableKey, viewId)
  if (view?.primaryKey !== 'rowid') {
    throw new Error(`目录场景缺少正式 DataView：${modelName}@${viewId}`)
  }
  if (view.dataTable?.modelBinding?.modelName !== modelName) {
    throw new Error(`正式 DataView 模型身份不匹配：${modelName}@${viewId}`)
  }
  return view
}
