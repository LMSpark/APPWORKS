/**
 * @module lowcode/data-space/model-source/source/model-source-design-validation
 * 职责：检查来源配置、迁移和移除对设计会话的影响。
 * 边界：验证配置与变更条件，不代替模型命令提交。
 * AI用途：设计保存前按来源变更类型选择校验，移除来源时检查仍存的依赖。
 */
import * as SparkData from '@spark-appworks/spark-data'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceModelDependencies} from '../model/model-dependencies'
import {LowcodeDataSpaceFieldOutput} from '../field/field-output'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import {LowcodeDataSpaceFieldRemoveReferences} from '../removal/field-remove-references'
import type {DesignSessionCommandGate} from '../data-space-definition-save'
import type {SourceContractChange} from './model-source-edit-session-types'

export async function validateDesignSourceConfiguration(gate: DesignSessionCommandGate) {
    gate.assertOwner(); gate.assertMetadataClean()
    const file = gate.file, text = file?.getText() ?? null, revision = file?.revision
    const assertCurrent = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      if (gate.file !== file || file?.isDirty || file?.revision !== revision || (file?.getText() ?? null) !== text) throw new Error('视图配置已变化，请先处理配置再重新预览来源')
    }
    assertCurrent()
    const remote = await gate.previewRemoteViews()
    assertCurrent()
    if (remote !== text) throw new Error('远端视图配置已变化，请刷新后重新预览来源')
    return assertCurrent
}

export async function validateDesignSourceTransition(gate: DesignSessionCommandGate, modelId: string, model: Pick<Awaited<ReturnType<DataSpaceDesignApi['readModel']>>, 'sourceType' | 'sourceName'>) {
    const check = await gate.validateSourceConfiguration()
    const original = gate.metadataDataSet.getView('Base_DataModel', 'default')?.rows.find(row => row['rowid'] === modelId)
    if (!original || typeof original['Name'] !== 'string' || typeof original['Type'] !== 'string' || typeof original['MetaName'] !== 'string') throw new Error('来源切换缺少正式模型身份')
    const from = DataSpaceDesignApi.resolveTableResource({sourceType: original['Type'], sourceName: original['MetaName']})
    const to = DataSpaceDesignApi.resolveTableResource(model)
    const tables = gate.file?.value.toJSON()['tables']
    if (isRecord(tables)) for (const [name, table] of Object.entries(tables)) {
      if (!isRecord(table) || !isRecord(table['modelBinding']) || table['modelBinding']['modelId'] !== modelId) continue
      if (table['modelBinding']['modelName'] !== original['Name'] || !isRecord(table['views'])) throw new Error(`${name}的模型绑定已失效`)
      const requests = SparkData.FormalTableRequestConfig.parse(table, `tables.${name}`)
      if (from.resourceType !== to.resourceType && Object.keys(requests.endpoints).length) throw new Error(`${name}.api含显式请求端点，须先确认新来源的查询和提交合同`)
      for (const [viewId, view] of Object.entries(table['views'])) {
        if (!isRecord(view)) throw new Error(`${name}@${viewId}不是有效视图定义`)
        const query = SparkData.DataViewQuery.parse(view['queryConfig'] ?? {})
        const fields = Array.isArray(view['fieldProjection']) ? view['fieldProjection'].filter(isRecord)
          .filter(field => field['output'] === true && (!query.fields || query.fields.includes(String(field['viewField'])))) : []
        try {
          DataSpaceRuntimeApi.validateResourceQuery(model, {sourceInputMode: query.sourceInputMode, outputType: query.outputType,
            tree: query.tree !== undefined || view['treeConfig'] !== undefined,
            aggregate: fields.some(field => typeof field['group'] === 'number' && field['group'] > 0
              || typeof field['valueFunction'] === 'string' && !!field['valueFunction'].trim())})
        } catch (error) {throw new Error(`${name}@${viewId}：${error instanceof Error ? error.message : String(error)}`)}
      }
    }
    check()
    return check
}

export async function validateDesignSourceRemovals(gate: DesignSessionCommandGate, command: {
  modelId: string
  ids: readonly string[]
  contract?: SourceContractChange
}) {
  const {modelId, ids, contract} = command
    const check = await gate.validateSourceConfiguration()
    let dependencies = gate.sourceRemovalDependencies.get(modelId)
    if (!dependencies) {
      const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
      if (!models) throw new Error('来源字段删除缺少模型目录视图')
      dependencies = new LowcodeDataSpaceModelDependencies({
        dataSet: gate.metadataDataSet, targetId: gate.targetId, modelId, operation: 'sourceRemoval',
        assertCurrent: () => gate.assertLive(), editing: {view: models, id: modelId},
      })
      gate.sourceRemovalDependencies.set(modelId, dependencies)
    }
    await dependencies.load(true); check()
    const [models, fields] = dependencies.views
    const model = models.rows.find(row => row['rowid'] === modelId)
    if (!model || typeof model['Name'] !== 'string') throw new Error('同步字段所属模型不可确认')
    const snapshot = () => JSON.stringify(dependencies.views.map(view => view.rows))
    const baseline = snapshot()
    // 资源主键已经改变时，原注册定义未必还能按最新资源装配；按同批已核验合同对照正式元数据。
    const originalFields = fields.rows.filter(row => row['dataModelId'] === modelId && row['type'] === 'dataModel')
    const previous = contract?.previous()
    const formal = contract ? previous ? DataSpaceDesignApi.projectModel(model, originalFields,
      ['数据库表', '表', 'table'].includes(previous.sourceType) ? previous.fields.find(field => field.primaryKey)?.name ?? '' : '') : null
      : await gate.readModel({scenarioId: gate.targetId, modelId, modelName: model['Name']})
    if (contract) {
      const signature = (value: SourceContractChange['after']) => JSON.stringify([value.id, value.metaName, value.sourceName, value.sourceId, value.sourceType,
        value.primaryKey, value.raw['PrimaryKeyFields'], value.fields.map(({raw: _raw, ...field}) => field).sort((a, b) => a.id.localeCompare(b.id))])
      if (previous ? !formal || signature(formal) !== signature(previous) : originalFields.length > 0) throw new Error('同步删除的原字段合同已变化')
      if (contract.after.id !== modelId || contract.after.metaName !== model['Name']) throw new Error('来源变更的模型身份已变化')
    }
    check()
    if (snapshot() !== baseline || formal && (formal.id !== modelId || formal.metaName !== model['Name'] || formal.sourceName !== model['MetaName'])) throw new Error('同步字段正式定义已变化')
    for (const modelRow of models.rows) for (const key of ['addApi', 'updateApi', 'deleteApi', 'items']) {
      if (models.columns.some(column => column.name === key) && models.fieldAccess(modelRow, key).read !== 'visible') throw new Error(`${key}不可读，无法核验字段依赖`)
      const value = modelRow[key]
      if (value !== undefined && value !== null && value !== '') throw new Error(`${String(modelRow['Name'])}.${key}的字段引用尚未完整核验，请先处理再同步删除`)
    }
    for (const id of ids) {
      const rows = fields.rows.filter(row => row['rowid'] === id), row = rows[0]
      if (rows.length !== 1 || row?.['dataModelId'] !== modelId || !['dataModel', 'inputParams'].includes(String(row['type'])) || row['FieldType'] === '计算字段') throw new Error('同步删除字段身份不可确认')
      if (row['type'] === 'dataModel') {
        if (!formal) throw new Error('缺少待删除字段的原模型合同')
        const input = {model: formal, original: row, patch: {}, operation: 'remove' as const,
          config: gate.file?.value ?? null, metadata: gate.metadataDataSet, targetId: gate.targetId, definitionViews: dependencies.views}
        if (contract) LowcodeDataSpaceFieldOutput.validateReferences(input)
        else LowcodeDataSpaceFieldOutput.validate(input)
      }
      LowcodeDataSpaceFieldRemoveReferences.validate(dependencies.views, row, contract
        ? {primaryKeyReplacement: String(contract.after.raw['PrimaryKeyFields'] ?? '')} : {})
    }
    return () => {
      check(); dependencies.assertOwner()
      if (snapshot() !== baseline || dependencies.views.some(view => view.mutating || view.requestState !== SparkData.RequestState.Loaded
        || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('同步删除的依赖已变化，请重新预览')
    }
}