/**
 * @module app:lowcode/resources/structured-config/dictionary/resource
 * 职责：字典专题系统页的正式DataSet装配入口。
 * 边界：保留数据库模型真源，视图来自应用内场景配置；读写由原runtime owner执行。
 * AI用途：原路径列表绑定导航场景，设置/条目共用已有字典数据编辑场景。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {DataViewFilter, type DataSet, type DataView} from '@spark-appworks/spark-data'
import type {AiDataEntryAdapter} from '@spark-appworks/spark-ai/agent'
import {isRecord} from '@spark-appworks/spark-utils'
import { DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
import type { DictionaryWorkspace } from '@spark-appworks/spark-reference-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {AiDataEntryHost} from '@/platform-adapters/resources/shared/ai-data-entry-host'
import {lowcodeApi, lowcodeHttp} from '../../../lowcode-http'
import {LowcodeDataSpaceAssembler} from '../../../data-space/assembler'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import catalogViewsSource from '../../../../../config/pages/data-platform/data-dictionary/catalog-views.json?raw'

const CATALOG_SCENARIO_TOKEN = '__SCENARIO__'

type CatalogModelIdentity = Readonly<{id: string; metaName: string}>

function catalogDocument(source: string): Record<string, unknown> {
  let parsed: unknown
  try {parsed = parseJsonValue(source)} catch {throw new Error('字典目录配置不是JSON')}
  if (!isRecord(parsed) || parsed['scenarioId'] !== CATALOG_SCENARIO_TOKEN || !isRecord(parsed['tables'])) {
    throw new Error('字典目录配置场景占位无效')
  }
  return parsed
}

function catalogTables(source: string): Record<string, unknown> {
  const tables = catalogDocument(source)['tables']
  if (!isRecord(tables)) throw new Error('字典目录配置缺少表')
  return tables
}

type CatalogScenarioTextInput = Readonly<{
  scenarioId: string
  models: readonly CatalogModelIdentity[]
  source: string
  tableNames?: readonly string[]
}>

function catalogScenarioText(input: CatalogScenarioTextInput): string {
  const {scenarioId, models, source} = input
  const tables = catalogTables(source)
  const selected = input.tableNames ?? Object.keys(tables)
  const nextTables: Record<string, unknown> = {}
  for (const tableName of selected) {
    const table = tables[tableName]
    if (!isRecord(table)) throw new Error(`字典目录配置缺少表 ${tableName}`)
    const binding = table['modelBinding']
    if (!isRecord(binding) || binding['modelName'] !== tableName) throw new Error(`字典目录配置模型名称不匹配: ${tableName}`)
    const model = models.find(item => item.metaName === tableName)
    if (!model) throw new Error(`正式模型缺失: ${tableName}`)
    nextTables[tableName] = {...table, modelBinding: {modelId: model.id, modelName: tableName}}
  }
  return JSON.stringify({...catalogDocument(source), scenarioId, tables: nextTables}).replaceAll(`${CATALOG_SCENARIO_TOKEN}@`, `${scenarioId}@`)
}

/** 组合根负责scope，页面和专题对象不接触请求凭据。 */
export class LowcodeDictionary {
  /** 设置与条目已有正式空间的身份，来自已核对的场景配置。 */
  static readonly editorScenarioId = getSystemScenarioResource('dataDictionary').scenarioId

  /** 为精确字典条目视图装配最窄领域适配；正式轮次与租户Agent由通用应用Host负责。 */
  static createAiDataEntryHost(dataSet: DataSet, workspace: DictionaryWorkspace): AiDataEntryHost {
    if (dataSet.getView(workspace.entries.tableName, workspace.entries.viewId) !== workspace.entries) {
      throw new Error('字典AI录入目标不属于当前DataSet')
    }
    const adapter: AiDataEntryAdapter = {
      readContext: (target: DataView) => {
        this.assertDictionaryTarget(target, workspace)
        const definitionId = workspace.definition.rows[0]?.['rowid']
        const definition = typeof definitionId === 'string' ? workspace.definition.getEditingRow(definitionId) : undefined
        if (!definition || workspace.definition.fieldAccess(workspace.definition.rows[0] ?? null, 'dictionaryType').read !== 'visible') {
          throw new Error('字典编码类型不可读，不能生成候选')
        }
        const dictionaryType = definition['dictionaryType']
        if (dictionaryType !== '0' && dictionaryType !== '1') throw new Error('字典编码类型缺失或无效')
        return {dictionaryType, labels: Object.fromEntries(['val', 'txt', 'exVal_1', 'exVal_2', 'exVal_3', 'exVal_4']
          .map(name => [name, workspace.fieldLabel(name)]))}
      },
      validateBatch: (target: DataView, rows) => {
        this.assertDictionaryTarget(target, workspace)
        const reason = workspace.entryAppendError(rows)
        if (reason) throw new Error(reason)
      },
      appendBatch: (target: DataView, rows) => {
        this.assertDictionaryTarget(target, workspace)
        return workspace.appendEntries(rows)
      },
    }
    return new AiDataEntryHost({dataSet, adapterForView: target => {
      this.assertDictionaryTarget(target, workspace)
      return adapter
    }})
  }

  private static assertDictionaryTarget(target: DataView, workspace: DictionaryWorkspace): void {
    if (target !== workspace.entries || target.tableName !== '_Base_DictData' || target.viewId !== 'default') {
      throw new Error('字典AI适配器目标不匹配')
    }
    if (!workspace.entryDefinitionCurrent) throw new Error('字典定义已变化，请重新读取定义和条目')
  }

  /** 按导航正式场景装配目录。缺省读取正式目录配置；传入文本只用于证明装配消费该文档。 */
  static async loadCatalog(scenarioId: string, configText = catalogViewsSource): Promise<DataSet> {
    const {assertCurrent} = this.scope()
    const input = {designScenarioId: DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId: scenarioId, assertCurrent}
    const metaNames = Object.keys(catalogTables(configText))
    const [space, ...models] = await Promise.all([
      lowcodeApi.dataSpace.design.readSpaceDefinition(input),
      ...metaNames.map(metaName => lowcodeApi.dataSpace.design.readModel({...input, metaName})),
    ])
    assertCurrent()
    const config = new ScenarioViewConfig(scenarioId, catalogScenarioText({scenarioId, models, source: configText}))
    const {dataSet} = new LowcodeDataSpaceAssembler(lowcodeApi.dataSpace.runtime, lowcodeHttp).assemble({config, space, models, relations: []})
    try {
      const view = dataSet.getView('_Base_DictType', 'default')
      if (!view) throw new Error('字典目录视图缺失')
      const results = await Promise.allSettled(models.map(async model => {
        const target = dataSet.getView(model.metaName, 'default')
        if (!target) throw new Error(`字典目录视图缺失: ${model.metaName}`)
        await target.refresh()
        if (target.loadingError) throw target.loadingError
      }))
      assertCurrent()
      for (const result of results) if (result.status === 'rejected') throw result.reason
      return dataSet
    } catch (error) {dataSet.destroy(); throw error}
  }

  /** 装配字典定义/条目运行空间；目标身份只由调用方的dictionaryId确定。 */
  static async loadEditor(): Promise<Readonly<{dataSet: DataSet}>> {
    const {assertCurrent, applicationId} = this.scope()
    const dataSet = await loadLowcodeRuntimeScenario({projectId: applicationId, scenarioId: this.editorScenarioId})
    try {assertCurrent(); return {dataSet}}
    catch (error) {dataSet.destroy(); throw error}
  }

  /** 独立装配正式应用选项DataSet；页面运行时拥有并销毁它，不借用目录或编辑器实例。 */
  static async loadApplicationOptions(scenarioId: string): Promise<DataSet> {
    if (!scenarioId.trim()) throw new Error('字典新建缺少正式应用选项场景')
    const {assertCurrent} = this.scope()
    const input = {designScenarioId: DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId: scenarioId, assertCurrent}
    const [space, model] = await Promise.all([
      lowcodeApi.dataSpace.design.readSpaceDefinition(input),
      lowcodeApi.dataSpace.design.readModel({...input, metaName: 'Base_AppSystemList'}),
    ])
    assertCurrent()
    for (const name of ['rowid', 'AppDesc']) if (!model.fields.some(field => field.name === name)) {
      throw new Error(`正式应用模型缺少选项字段 ${name}`)
    }
    const config = new ScenarioViewConfig(scenarioId, catalogScenarioText({scenarioId, models: [model],
      source: catalogViewsSource, tableNames: ['Base_AppSystemList']}))
    const {dataSet} = new LowcodeDataSpaceAssembler(lowcodeApi.dataSpace.runtime, lowcodeHttp).assemble({config, space, models: [model], relations: []})
    try {
      const view = dataSet.getView('Base_AppSystemList', 'default')
      if (!view) throw new Error('正式应用选项视图缺失')
      await view.refresh()
      assertCurrent()
      if (view.loadingError) throw view.loadingError
      return dataSet
    } catch (error) {dataSet.destroy(); throw error}
  }

  /** 读取完整字段标题定义；来源可跨应用共享，范围和权限由正式查询判定。调用方负责销毁返回的DataSet。 */
  static async loadDefinition(dictionaryId: string): Promise<DataSet> {
    if (!dictionaryId.trim()) throw new Error('字典来源身份不能为空')
    const {assertCurrent} = this.scope()
    const {dataSet} = await this.loadEditor()
    try {
      const view = dataSet.getView('_Base_DictType', 'default')
      if (!view) throw new Error('字典定义视图缺失')
      view.queryContext = {rowid: dictionaryId}
      view.filterExpression = DataViewFilter.condition({field: 'rowid', operator: 'eq', value: dictionaryId}).toJSON()
      const result = await view.loadFromServer()
      assertCurrent()
      if (!result.success) throw new Error(result.message ?? '字典定义读取失败')
      if (view.rows.length !== 1 || view.total !== 1) throw new Error('字典来源身份不存在或不唯一')
      return dataSet
    } catch (error) {dataSet.destroy(); throw error}
  }

  private static scope(): Readonly<{applicationId: string; assertCurrent: () => void}> {
    const scope = lowcodeApi.readRequestScope()
    const appId = scope.headers['X-AppId']
    if (!appId) throw new Error('请先选择应用')
    return {applicationId: appId, assertCurrent: () => {
      const current = lowcodeApi.readRequestScope()
      if (current.token !== scope.token || current.headers['X-AppId'] !== appId) throw new Error('字典请求所属应用或登录身份已变化')
    }}
  }
}
