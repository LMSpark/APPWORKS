/**
 * @module lowcode/data-space/view-design/view-design-helpers
 * 职责：提供只读文件执行器、投影配置与目标校验。
 * 边界：只读适配不提供文件写入路径。
 * AI用途：装配预览资源时检查正式目标和视图名称。
 */
import * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { PageDataSpaceViewState } from './view-design-types'

/** 绑定到数据视图的查询执行器，供只读文件预览复用。 */
type DataViewExecutor=Parameters<SparkData.DataView['bindQueryExecutor']>[0]
export function readOnlyFileExecutor(executor:DataViewExecutor):DataViewExecutor{
  const source=executor.source
  return {
    ...executor,
    executeQuery:async(view,params)=>{
      const result=await executor.executeQuery(view,params)
      return {...result,
        fieldAccess:(key,field)=>{const access=result.fieldAccess(key,field);return {...access,write:'denied' as const,
          component:access.read==='invisible'?'hidden' as const:'readonly' as const,writeMode:'readonly' as const}},
        addActionState:()=> 'disabled' as const,editActionState:()=> 'disabled' as const,
        deleteActionState:()=> 'disabled' as const,createChildActionState:()=> 'disabled' as const}
    },
    save:()=>Promise.reject(new Error('SCENARIO_VIEW_PREVIEW_READ_ONLY: 预览不提交工具文件')),
    ...(source?{source:{...source,
      adopt:()=>Promise.reject(new Error('SCENARIO_VIEW_PREVIEW_READ_ONLY: 预览不采用工具文件')),
      ...(source.history?{history:{...source.history,create:()=>Promise.reject(new Error('SCENARIO_VIEW_PREVIEW_READ_ONLY: 预览不创建工具快照'))}}:{})}}:{})
  }
}

export function projectionConfig(dataSet: SparkData.DataSet): string {
  const config = dataSet.toJson()
  for (const table of Object.values(config.tables)) {
    for (const view of Object.values(table.views)) delete view.rows
  }
  return JSON.stringify(config)
}

/** 设计会话交付前仍须持有原目录查询。同键重查也不能接替本次打开所依据的结果。 */
export function captureFormalTarget(dataSet: SparkData.DataSet, targetId: string, assertCurrent: () => void): () => void {
  assertCurrent()
  const view = dataSet.getView('Base_DataSet', 'default')
  const invalid = () => new Error('DATA_SPACE_DESIGN_TARGET_UNCONFIRMED: 目标数据空间未由正式Base_DataSet唯一确认')
  if (!view) throw invalid()
  const row = view.rows[0]
  const check = () => {
    assertCurrent()
    if (dataSet.destroyed || view.destroyed || dataSet.getView('Base_DataSet', 'default') !== view
      || view.requestState !== SparkData.RequestState.Loaded || view.rows.length !== 1 || view.total !== 1
      || view.queryContext['dataSpaceId'] !== targetId || !row || view.rows[0] !== row
      || view.fieldAccess(row, 'rowid').read !== 'visible' || row['rowid'] !== targetId) {
      throw invalid()
    }
  }
  check()
  const assertResult = view.captureReadResult()
  return () => {
    check()
    assertResult()
  }
}

export function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} 配置无效`)
  return value
}

export function viewName(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`${label} 无效`)
  const name = value.trim()
  if (!name || name.includes('@') || name.startsWith('#')) throw new Error(`${label} 身份非法`)
  return name
}

export function state(file: ScenarioViewFile): PageDataSpaceViewState {
  return { scenarioId: file.scenarioId, text: file.getText(), config: file.value.toJSON(),
    persisted: file.isPersisted, dirty: file.isDirty, revision: file.revision,
    saveStatus: file.saveStatus, submittedText: file.submittedText }
}
