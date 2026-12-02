/**
 * @module app:lowcode/data-space/view-design/lowcode-data-space-relation-metadata
 * 职责：接入元数据空间的原生关系定义视图和只读画布端点。
 * 边界：旧关系只作为导入来源；编辑和保存完整本仓结构，不反向改写旧数据库记录。
 * AI用途：通过DataResourceRelationDefinition绑定编辑DataResourceRelation。
 */
import type {DataResourceRelation, DataSet, DataView} from '@spark-appworks/spark-data'
import * as SparkData from '@spark-appworks/spark-data'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {isRecord} from '@spark-appworks/spark-utils'
import {LowcodeModelRelationAdapter} from '../lowcode-model-relation-adapter'
import type {ScenarioViewFile} from '@spark-appworks/spark-project-model'
import type {ScenarioDefinitionResource} from '@spark-appworks/spark-project-model'
import type {DesignSessionCommandGate} from '../model-source/data-space-definition-save'

/** 接入原生关系定义视图；导入来源不限制原生关系结构编辑。 */
export class LowcodeDataSpaceRelationMetadata {
  /** 元数据表的稳定名称，不是后端注册模型。 */
  static readonly tableName = 'DataResourceRelationDefinition'
  readonly #view: DataView
  readonly #graph: DataView

  /** 使用正式元数据DataSet的定义视图，编辑与保存由原生数据链承接。 */
  constructor(dataSet: DataSet, private readonly resource: ScenarioDefinitionResource) {
    const table = dataSet.getTable(LowcodeDataSpaceRelationMetadata.tableName)
    const view = table?.getView('default')
    if (table?.resourceType !== 'file' || !view) throw new Error('DATA_SPACE_RELATION_METADATA_VIEW: 正式配置缺少文件关系定义视图')
    this.#view = view
    view.commitMode = 'staged'
    view.pk.setPrimaryKeyGenerator({strategy: 'uuid', fields: 'definitionKey'})
    this.#graph = table.getOrCreateView('graph')
  }

  /** 拒绝工作区刷新覆盖尚未保存的关系编辑。 */
  assertClean(): void { this.#view.assertResultReplacementAllowed() }

  /**
   * 投影只读画布端点，不补造过滤表达式，也不改变完整关系编辑基线。
   * @param file 当前正式文件owner；null清除失效显示。
   * @param endpoints 已按文件及正式模型身份核定的关系端点；行键与完整关系定义一致。
   */
  async resetGraph(file: ScenarioViewFile | null, endpoints: ReadonlyArray<Pick<DataResourceRelation, 'relationId' | 'sourceRelationId' | 'parentTable' | 'childTable'>>): Promise<void> {
    if (!file) {this.#graph.clearAll(); return}
    this.resource.useRelationEndpoints(file, endpoints)
    await this.#graph.refresh()
    if (this.#graph.loadingError) throw this.#graph.loadingError
  }

  /** 从同一文件与当次装配关系重建；未解析的文件来源引用仍保留，允许显式修复。 */
  async reset(file: ScenarioViewFile | null, resolved?: readonly DataResourceRelation[]): Promise<void> {
    const revision = file?.revision, text = file?.getText()
    const assertCurrent = (): void => {
      if (file && (file.revision !== revision || file.getText() !== text)) {
        throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 关系读取期间视图配置已改变')
      }
    }
    await this.#view.refresh()
    if (this.#view.loadingError) throw this.#view.loadingError
    assertCurrent()
    await this.resetGraph(file, resolved ?? (file?.value.usesNativeResourceRelations ? file.value.resolveResourceRelationEndpoints([]) : []))
    assertCurrent()
  }
}

type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>

function viewName(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`${label} 无效`)
  const name = value.trim()
  if (!name || name.includes('@') || name.startsWith('#')) throw new Error(`${label} 身份非法`)
  return name
}

export function designRelationDefinitionSnapshot(gate: DesignSessionCommandGate) {
    return JSON.stringify([gate.generation, gate.file?.getText(),
      new LowcodeModelRelationAdapter().readMetadataRelations(gate.metadataDataSet, gate.targetId)])
}

export async function loadDesignRelationDefinitions(gate: DesignSessionCommandGate) {
    gate.assertOwner()
    const file = gate.file, text = file?.getText(), generation = gate.generation
    if (file?.value.usesNativeResourceRelations) {
      gate.viewMetadata.assertClean(); gate.cascadeMetadata.assertClean()
      if (gate.definition) gate.assertProjectionClean()
      return
    }
    if (!file) return
    const adapter = new LowcodeModelRelationAdapter()
    const sourceView = gate.metadataDataSet.getView('Base_DataModel_Relation', 'default')
    if (gate.relationDefinitionKey && sourceView?.requestState === SparkData.RequestState.Loaded && gate.relationDefinitionKey === gate.relationDefinitionSnapshot()) {
      gate.viewMetadata.assertClean(); gate.cascadeMetadata.assertClean()
      if (gate.definition) gate.assertProjectionClean()
      return // 同一已完整转换的工作区允许继续编辑，不能重查覆盖刚创建或修改的关系草稿。
    }
    gate.assertMetadataClean()
    if (gate.definition) gate.assertProjectionClean()
    const readVersion = ++gate.relationDefinitionReadVersion
    gate.relationDefinitionKey = null
    gate.definitionResource.useResolvedRelations(file, undefined)
    const loaded = sourceView?.requestState === SparkData.RequestState.Loaded
    await gate.metadata.load(['Base_DataModel_Relation'])
    adapter.readMetadataRelations(gate.metadataDataSet, gate.targetId)
    // 已展示的目录可能查询过子集；完整转换须显式按正式空间范围重新查询，不能把子集当空/全量。
    if (loaded) {
      const filter = sourceView.filterExpression
      if (!filter) throw new Error('旧关系来源缺少目标空间范围过滤')
      const result = await sourceView.loadFromServer({allPages: true, filter})
      if (!result.success) throw new Error('旧关系来源重新查询失败')
      await gate.metadata.load(['Base_DataModel_Relation'])
    }
    const sources = adapter.readMetadataRelations(gate.metadataDataSet, gate.targetId), sourceText = JSON.stringify(sources)
    const check = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      if (gate.relationDefinitionReadVersion !== readVersion || gate.file !== file || file.getText() !== text || gate.generation !== generation
        || JSON.stringify(adapter.readMetadataRelations(gate.metadataDataSet, gate.targetId)) !== sourceText) {
        throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 关系工作区读取已过期')
      }
    }
    check()
    const tables = file.value.toJSON()['tables']
    if (!isRecord(tables)) throw new Error('关系工作区缺少模型绑定')
    const identities = new Map<string, Pick<FormalModel, 'id' | 'name'>>()
    for (const [key, table] of Object.entries(tables)) {
      if (isRecord(table) && table['resourceType'] === 'file') continue
      const binding = isRecord(table) ? table['modelBinding'] : undefined
      if (!isRecord(binding)) throw new Error('关系工作区模型绑定不完整')
      identities.set(key, {id: viewName(binding['modelId'], '模型ID'), name: viewName(binding['modelName'], '模型名称')})
    }
    const needed = new Set(adapter.scopeDependencies(sources, identities).flatMap(relation =>
      [relation.parentTable, relation.childTable, ...relation.referencedTables]).filter(key => identities.has(key)))
    await Promise.all([...needed].map(key => gate.readModelColumns(key)))
    check()
    const models = new Map<string, FormalModel>()
    for (const key of needed) {
      const model = gate.modelFieldReads.get(key)?.model
      if (!model) throw new Error(`关系工作区正式模型未读取: ${key}`)
      models.set(key, model)
    }
    const converted = adapter.adapt(sources, models), resolvedIds = new Set(converted.resourceRelations.map(relation => relation.sourceRelationId))
    const diagnostics = [...converted.diagnostics, ...sources.filter(source => !resolvedIds.has(source.sourceRelationId))
      .map(source => `旧关系未完整转换: ${source.sourceRelationId}`)]
    gate.diagnostics = Object.freeze(diagnostics)
    let resolved: SparkData.DataResourceRelation[]
    try {resolved = file.value.resolveResourceRelations(converted.resourceRelations)}
    catch (cause) {
      gate.definitionError = cause instanceof Error ? cause : new Error(String(cause))
      await gate.relationMetadata.reset(file)
      check()
      return
    }
    if (diagnostics.length) throw new Error(`SCENARIO_DEFINITION_INCOMPLETE: ${diagnostics.join('；')}`)
    gate.definitionResource.useResolvedRelations(file, resolved)
    try {
      await gate.relationMetadata.reset(file, resolved)
      check()
      gate.relationDefinitionKey = gate.relationDefinitionSnapshot()
    } catch (cause) {
      if (!gate.disposed && gate.relationDefinitionReadVersion === readVersion && generation === gate.generation
        && gate.file === file && file.getText() === text) gate.definitionResource.useResolvedRelations(file, undefined)
      throw cause
    }
}

export async function loadDesignGraphRelations(gate: DesignSessionCommandGate) {
    gate.assertOwner()
    const file = gate.file, generation = gate.generation
    const text = file?.getText()
    const assertCurrent = (): void => {
      gate.assertOwner()
      if (generation !== gate.generation || gate.file !== file || file?.getText() !== text) throw new Error('画布关系读取已过期')
    }
    if (!file) {await gate.relationMetadata.resetGraph(null, []); assertCurrent(); return}
    try {
      if (!file.value.usesNativeResourceRelations) await gate.metadata.load(['Base_DataModel_Relation'])
      assertCurrent()
      const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
      if (models?.requestState !== SparkData.RequestState.Loaded || models.total !== models.rows.length
        || models.queryContext['dataSpaceId'] !== gate.targetId || models.dataTable?.modelBinding?.modelName !== 'Base_DataModel') throw new Error('画布模型未完整读取')
      const tables = file.value.toJSON()['tables'], bindings = new Map<string, Pick<FormalModel, 'id'>>()
      if (!isRecord(tables)) throw new Error('画布缺少表配置')
      for (const [tableName, table] of Object.entries(tables)) {
        // 文件表的身份与字段由已解析配置声明，不存在后端Base_DataModel记录。
        if (isRecord(table) && table['resourceType'] === 'file') continue
        const binding = isRecord(table) ? table['modelBinding'] : undefined
        const rows = isRecord(binding) ? models.rows.filter(row => row['rowid'] === binding['modelId']) : []
        const row = rows[0]
        if (!isRecord(binding) || typeof binding['modelId'] !== 'string' || !row || rows.length !== 1 || row['Name'] !== binding['modelName']
          || row['dataSetId'] !== gate.targetId || ['rowid', 'dataSetId', 'Name'].some(field => models.fieldAccess(row, field).read !== 'visible')) throw new Error('画布模型身份不可确认')
        bindings.set(tableName, {id: binding['modelId']})
      }
      const adapter = new LowcodeModelRelationAdapter()
      await gate.relationMetadata.resetGraph(file, file.value.resolveResourceRelationEndpoints(file.value.usesNativeResourceRelations
        ? [] : adapter.endpoints(adapter.readMetadataEndpoints(gate.metadataDataSet, gate.targetId), bindings)))
      assertCurrent()
    } catch (cause) {
      if (!gate.metadataDataSet.destroyed && generation === gate.generation && gate.file === file) await gate.relationMetadata.resetGraph(null, [])
      throw cause
    }
}
