/**
 * @module lowcode/data-space/view-design/session/design-session-api-info
 * 职责：读取目标数据空间的接口说明。
 * 边界：先核对元数据与待办编辑，不把草稿当作已发布接口。
 * AI用途：查询接口信息前确认输入参数和模型修改已处理。
 */
import * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { inputParameterGetState } from '../../input-parameters/input-parameter-session'
import type { DesignSessionFormalModel, PageDataSpaceViewModelInput } from '../view-design-types'
import type { DesignSessionState } from './design-session-state'

/** 提供接口信息读取前所需的原域与待提交编辑检查。 */
export type DesignSessionApiInfoHost = Readonly<{
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 继续设计操作前检查尚未处理的元数据变更。 */
  assertMetadataClean(): void
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 检查模型是否仍有待处理的修改。 */
  hasPendingModelEdits(): boolean
  /** 检查字段编辑是否尚未结束。 */
  hasPendingFieldEdits(): boolean
  /** 检查来源输入是否仍有未确认变更。 */
  hasPendingSourceInputs(): boolean
  /** 检查是否仍有模型创建等待确认。 */
  hasPendingModelCreate(): boolean
  /** 检查是否仍有模型来源编辑尚未确认。 */
  hasPendingModelSourceEdits(): boolean
  /** 检查是否仍有模型删除等待处理。 */
  hasPendingModelRemovals(): boolean
  /** 按正式标识定位当前模型记录。 */
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
}>

export async function designSessionReadApiInfo(host: DesignSessionApiInfoHost): Promise<string> {
  const snapshot = (): string => {
    host.assertOwner(); host.assertMetadataClean()
    const spaceView = host.metadataDataSet.getView('Base_DataSet', 'default')
    const parameterHost = host.state.inputParameterHost
    const parameters = parameterHost ? inputParameterGetState(parameterHost) : undefined
    if (host.hasPendingModelEdits() || host.hasPendingFieldEdits() || host.hasPendingSourceInputs()
      || spaceView?.hasUnconfirmedSave
      || host.metadataDataSet.getTable('Base_DataModel_Field')?.viewList.some(view => view.mutating || view.hasUnconfirmedSave
        || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
      || host.hasPendingModelCreate() || host.hasPendingModelSourceEdits() || host.hasPendingModelRemovals()
      || parameters && (parameters.pending || parameters.status !== 'idle')
      || host.state.file?.isDirty || (host.state.file?.saveStatus ?? 'idle') !== 'idle') throw new Error('请先处理未提交修改或待核验操作，再复制 API 信息')
    return JSON.stringify(['Base_DataSet', 'Base_DataModel'].map(name => {
      const view = host.metadataDataSet.getView(name, 'default')
      if (!view || view.destroyed || view.requestState !== SparkData.RequestState.Loaded || view.mutating || view.rows.length !== view.total
        || view.queryContext['dataSpaceId'] !== host.targetId || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) {
        throw new Error('复制 API 所需的正式元数据尚未完整确认')
      }
      const keys = name === 'Base_DataSet' ? ['rowid'] : ['rowid', 'dataSetId', 'Name', 'MetaName', 'Type']
      const owner = name === 'Base_DataSet' ? 'rowid' : 'dataSetId'
      if (name === 'Base_DataSet' && view.rows.length !== 1
        || view.rows.some(row => row[owner] !== host.targetId || keys.some(key => view.fieldAccess(row, key).read !== 'visible'))) {
        throw new Error('复制 API 所需的模型身份或归属不可读')
      }
      return [view.queryContext, view.rows]
    }))
  }
  const baseline = snapshot(), file = host.state.file, revision = file?.revision
  const modelView = host.metadataDataSet.getView('Base_DataModel', 'default')
  if (!modelView) throw new Error('复制 API 所需的正式模型视图不存在')
  const identities = modelView.rows.map(row => {
    const modelId = row['rowid'], modelName = row['Name'], type = row['Type']
    if (typeof modelId !== 'string' || !modelId || typeof modelName !== 'string' || !modelName.trim() || typeof type !== 'string') throw new Error('正式模型身份不完整')
    return {modelId, modelName, type}
  })
  if (new Set(identities.map(item => item.modelId)).size !== identities.length
    || new Set(identities.map(item => item.modelName)).size !== identities.length) throw new Error('正式模型身份或注册名重复')
  const settled = await Promise.allSettled(identities.map(item => host.readModel({scenarioId: host.targetId, ...item})))
  if (snapshot() !== baseline || host.state.file !== file || file?.revision !== revision) throw new Error('API 信息读取期间定义已变化，请重试')
  const tables = file?.value.toJSON()['tables']
  const models = identities.map((identity, index) => {
    const result = settled[index]
    if (!result || result.status === 'rejected') throw result?.reason ?? new Error('正式模型读取未完成')
    const model = result.value
    if (model.id !== identity.modelId || model.metaName !== identity.modelName) throw new Error('正式模型读取身份不一致')
    const dataViewKeys: string[] = []
    let bound = false
    if (isRecord(tables)) for (const table of Object.values(tables)) {
      if (!isRecord(table) || !isRecord(table['modelBinding']) || table['modelBinding']['modelId'] !== model.id) continue
      if (bound) throw new Error('命名视图的模型绑定不唯一')
      bound = true
      if (table['modelBinding']['modelName'] !== model.metaName || !isRecord(table['views'])) throw new Error('命名视图的模型绑定已失效')
      for (const viewId of Object.keys(table['views'])) dataViewKeys.push(SparkData.buildDataViewKey(model.metaName, viewId, host.targetId))
    }
    return {...identity, primaryKey: model.primaryKey, dataViewKeys}
  })
  return `const DataSetId = ${JSON.stringify(host.targetId)};\nconst DataModels = ${JSON.stringify(models, null, 2)};`
}