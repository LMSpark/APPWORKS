/**
 * @module app:lowcode/resources/database/server/resource
 * 职责：根据正式空间装配服务器目录、服务器注册和连接测试视图。
 * 边界：目录模型与命令资源独立，装配和后续请求均受原执行范围限制。
 * AI用途：定位服务器管理入口时核对场景、正式模型和命令绑定是否齐备。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import { DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {lowcodeHttp} from '../../../lowcode-http'
import {LowcodeDataSpaceAssembler} from '../../../data-space/assembler'
import {attachServerConnectionTestViews, attachServerRegisterView} from '../dataset-extensions'
import {applyDatabaseServerCatalogMetadata, DATABASE_SERVER_REGISTER_COLUMNS} from './catalog-metadata'
import {type DatabaseCatalogLoadOptions, readDatabaseCatalogScope, resolveDatabaseCatalogDataSpaceId} from '../catalog/scenario'

export const DATABASE_SERVER_MODEL = 'Base_serverInfo'
export const DATABASE_CONNECTION_TEST_INPUT_TABLE = 'DatabaseConnectionTestInput'
export const DATABASE_CONNECTION_TEST_RESULT_TABLE = 'DatabaseConnectionTestResult'
export const DATABASE_SERVER_REGISTER_TABLE = 'DatabaseServerRegister'

/** 服务器目录专题：装配 DataSet 并 bind runtime query/save owner 到 DataView；页面只消费 spark-data。 */
export class LowcodeDatabaseServer {
  /** 按当前执行域装载可读取的资源目录。 */
  public static async loadCatalog(scenarioId: string, options: DatabaseCatalogLoadOptions = {}): Promise<DataSet> {
    if (!scenarioId.trim()) throw new Error('服务器管理入口缺少导航绑定的数据空间 ID（Base_DataSet.rowid）')
    const {dataSpace, runtime, assertCurrent} = readDatabaseCatalogScope()
    const dataSpaceId = await resolveDatabaseCatalogDataSpaceId({dataSpace, preferredScenarioId: scenarioId, metaNames: [DATABASE_SERVER_MODEL], options, assertCurrent})
    const input = {designScenarioId: DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId, assertCurrent}
    const [space, model] = await Promise.all([
      dataSpace.design.readSpaceDefinition(input),
      dataSpace.design.readModel({...input, metaName: DATABASE_SERVER_MODEL}),
    ])
    assertCurrent()
    const config = new ScenarioViewConfig(dataSpaceId, JSON.stringify({
      scenarioId: dataSpaceId,
      tables: {
        [DATABASE_SERVER_MODEL]: {
          modelBinding: {modelId: model.id, modelName: model.metaName},
          views: {default: {
            autoLoad: false,
            autoCurrentFirst: false,
            autoSelectFirst: false,
            commitMode: 'staged',
            queryConfig: {allPages: true},
            sortExpression: [{field: model.primaryKey, direction: 'asc'}],
          }, registrationVerify: {
            autoLoad: false,
            autoCurrentFirst: false,
            autoSelectFirst: false,
            commitMode: 'staged',
            queryConfig: {allPages: true},
            sortExpression: [{field: model.primaryKey, direction: 'asc'}],
          }},
        },
      },
      resourceRelations: [],
      viewCascades: [],
    }))
    const {dataSet} = new LowcodeDataSpaceAssembler(runtime, lowcodeHttp).assemble({config, space, models: [model], relations: []})
    try {
      applyDatabaseServerCatalogMetadata(dataSet)
      attachServerConnectionTestViews({
        dataSet,
        http: lowcodeHttp,
        assertScope: assertCurrent,
        tables: {
          commandInput: DATABASE_CONNECTION_TEST_INPUT_TABLE,
          testResult: DATABASE_CONNECTION_TEST_RESULT_TABLE,
        },
      })
      attachServerRegisterView({
        dataSet,
        http: lowcodeHttp,
        assertScope: assertCurrent,
        register: DATABASE_SERVER_REGISTER_TABLE,
        catalog: DATABASE_SERVER_MODEL,
        columns: DATABASE_SERVER_REGISTER_COLUMNS,
      })
      const view = dataSet.getView(DATABASE_SERVER_MODEL, 'default')
      if (!view) throw new Error('服务器目录视图缺失')
      await view.refresh()
      assertCurrent()
      if (view.loadingError) throw view.loadingError
      return dataSet
    } catch (error) {
      dataSet.destroy()
      throw error
    }
  }
}
