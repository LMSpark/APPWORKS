/**
 * 独立工程最小只读示例：不引用 AppWorks 宿主源码。
 * 正式身份、会话和网关只从环境变量读取，不写入本文件。
 */
import {createRequest} from '@spark-appworks/spark-utils'
import {
  DataSpaceRuntimeApi, resolveFormalOutputFields, resolveFormalTableResource,
} from '@spark-appworks/spark-data'
import {createDataSdk, openRuntimeSpace, readByKey, resolveRuntimeModel} from '@spark-appworks/spark-data-sdk'

function required(name: string): string {
  const value = process.env[name]
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value) throw new Error(`缺少环境变量 ${name}`)
  return value
}

const gateway = required('SPARK_GATEWAY_URL')
const token = required('SPARK_ACCESS_TOKEN')
const principalId = required('SPARK_PRINCIPAL_ID')
const tenantId = required('SPARK_TENANT_ID')
const designScenarioId = required('SPARK_DESIGN_SCENARIO_ID')
const dataSpaceId = required('SPARK_DATA_SPACE_ID')
const modelId = required('SPARK_MODEL_ID')
const metaName = required('SPARK_META_NAME')
const keyField = required('SPARK_KEY_FIELD')
const key = required('SPARK_ROW_KEY')
const scenarioId = required('SPARK_SCENARIO_ID')

const http = createRequest({timeout: 30_000, baseURL: gateway})
http.interceptors.request.use({
  onRequest(config) {
    return {...config, headers: {...config.headers, Authorization: `Bearer ${token}`}}
  },
})

const session = {generation: 1}
const sdk = createDataSdk({
  currentContext: () => ({principalId, tenantId, projectId: null, generation: session.generation}),
})
const api = new DataSpaceRuntimeApi({
  http,
  readScope: () => ({token, headers: {}}),
})

const model = await resolveRuntimeModel({
  api, designScenarioId, dataSpaceId, modelId, metaName,
  assertCurrent: () => {
    if (!token.trim()) throw new Error('会话已失效')
  },
})
const resource = resolveFormalTableResource(model)
const outputs = resolveFormalOutputFields(model)
if (!outputs.some(field => field.name === keyField && field.primaryKey)) {
  throw new Error('按键字段必须是正式输出主键')
}

const handle = openRuntimeSpace({
  sdk,
  config: {
    scenarioId,
    dataSetName: metaName,
    tables: {
      [metaName]: {
        tableName: metaName,
        resourceType: resource.resourceType,
        resourceId: resource.resourceId,
        modelBinding: {modelId: model.id, modelName: model.metaName},
        columns: outputs.map(field => ({name: field.name, type: field.type, isPrimaryKey: field.name === model.primaryKey})),
        views: {
          default: {},
          byKey: {pageSize: 2, queryConfig: {autoQuery: false, cacheType: 'none', allPages: true, maxRows: 2}},
        },
      },
    },
  },
  models: {[metaName]: model},
  port: {http, readScope: () => ({token, headers: {}})},
  assertAuthorized: () => {
    if (session.generation !== 1) throw new Error('执行域已失效')
  },
})

try {
  const view = handle.dataSet.getView(metaName, 'byKey')
  if (!view) throw new Error('缺少两行判重视图')
  const row = await readByKey({
    view, keyField, key,
    assertCurrent: handle.assertCurrent,
    project: (_view, current) => current[keyField],
  })
  console.info(row === null ? 'EMPTY' : 'FOUND')
} finally {
  handle.release()
}
