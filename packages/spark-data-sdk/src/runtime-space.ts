import {
  DataSpaceRuntimeApi, resolveFormalTableResource, type DataSetMetadata, type FormalModelDescriptor,
} from '@spark-appworks/spark-data'
import type { DataSdk, DataSpaceHandle } from './index.js'

/** 宿主提供当前请求域与原生传输。每次派发、接收及保存查证均使用同一实例的权限守卫。 */
export type RuntimeExecutionPort = Readonly<ConstructorParameters<typeof DataSpaceRuntimeApi>[0]>

/** 已核准的场景及逐表模型。宿主必须复核原模型版本、当前人的许可与执行域。 */
export type OpenRuntimeSpace = Readonly<{
  sdk: DataSdk
  config: DataSetMetadata
  models: Readonly<Record<string, FormalModelDescriptor>>
  port: RuntimeExecutionPort
  assertAuthorized: () => void
  /** 装配完成后的附加查询检查，例如发布代次或原调用仍有效。失败时释放本实例。 */
  queryGuard?: () => void
  /** 数据库表绑定完成后的受控挂接。不得另开保存入口或替换原查询守卫。 */
  attach?: (handle: DataSpaceHandle) => void
}>

/** 仅装配数据库表。原生 owner 持有原查询、保存及未知结果，不向宿主暴露第二保存入口。 */
export function openRuntimeSpace(input: OpenRuntimeSpace): DataSpaceHandle {
  const {sdk, config, models, port, assertAuthorized, queryGuard, attach} = input
  const tables = Object.entries(config.tables)
  if (!config.scenarioId?.trim() || !tables.length || tables.length !== Object.keys(models).length) {
    throw new Error('正式场景与模型清单不完整')
  }
  const handle = sdk.openDataSpace(config)
  function assertCurrent(): void {
    try {
      handle.assertCurrent()
      assertAuthorized()
      queryGuard?.()
      handle.assertCurrent()
    } catch (error) {
      handle.release()
      throw error
    }
  }
  try {
    assertCurrent()
    const owner = new DataSpaceRuntimeApi({http: port.http, readScope() {
      assertCurrent()
      const scope = port.readScope()
      assertCurrent()
      return scope
    }})
    for (const [name, metadata] of tables) {
      const model = models[name]
      const table = handle.dataSet.getTable(name)
      if (!table || !Object.hasOwn(models, name) || !model?.id.trim() || !model.metaName.trim()) {
        throw new Error('缺少正式表模型')
      }
      const resource = resolveFormalTableResource(model)
      if (resource.resourceType !== 'database-table' || metadata.resourceType !== resource.resourceType
        || metadata.resourceId !== resource.resourceId || Object.hasOwn(metadata, 'rows')) {
        throw new Error('正式表来源不匹配')
      }
      owner.bindModelTable(table, model)
    }
    const opened = {...handle, assertCurrent}
    handle.dataSet.bindFormalQueryGuard(assertCurrent)
    attach?.(opened)
    assertCurrent()
    return opened
  } catch (error) {
    handle.release()
    throw error
  }
}
