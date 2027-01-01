import { DataSet, type DataSetMetadata } from '@spark-appworks/spark-data'

/** 宿主提供的本人执行域。目录不附加应用身份，代次在会话变化时递增。 */
export type DataSdkContext = Readonly<{
  principalId: string
  tenantId: string
  projectId: string | null
  generation: number
}>

/** 读取当下身份，不保存凭据。失去会话时返回 null。 */
export type CreateDataSdkOptions = Readonly<{ currentContext: () => DataSdkContext | null }>

/** 原生实例由调用方释放。执行端口在派发及结果接收前均须复核身份。 */
export type DataSpaceHandle = Readonly<{
  context: DataSdkContext
  dataSet: DataSet
  assertCurrent: () => void
  release: () => void
}>

/** 仅接受已经解析的模型，不承担正式模型发现或推导业务权限。 */
export type DataSdk = Readonly<{ openDataSpace: (config: DataSetMetadata) => DataSpaceHandle }>

/** 每次打开独立拥有一个原生数据集，失效后不能重新启用旧实例。 */
export function createDataSdk({ currentContext }: CreateDataSdkOptions): DataSdk {
  return {
    openDataSpace(config) {
      const current = currentContext()
      if (!current?.principalId.trim() || !current.tenantId.trim()
        || (current.projectId !== null && !current.projectId.trim())
        || !Number.isSafeInteger(current.generation) || current.generation < 0) {
        throw new Error('缺少有效执行域')
      }
      const {principalId, tenantId, projectId, generation} = current
      const context = Object.freeze({principalId, tenantId, projectId, generation})
      const dataSet = DataSet.fromJson(config)
      let released = false
      function release(): void {
        if (released) return
        released = true
        dataSet.destroy()
      }
      function assertCurrent(): void {
        if (released) throw new Error('数据空间已释放')
        try {
          const latest = currentContext()
          if (latest?.generation !== generation || latest.principalId !== principalId
            || latest.tenantId !== tenantId || latest.projectId !== projectId) {
            throw new Error('数据空间执行域已失效')
          }
        } catch (error) {
          release()
          throw error
        }
      }
      assertCurrent()
      return {context, dataSet, assertCurrent, release}
    },
  }
}

export { resolveRuntimeModel, type RuntimeModelRequest } from './runtime-model.js'
export { openRuntimeSpace, type OpenRuntimeSpace, type RuntimeExecutionPort } from './runtime-space.js'
export { readByKey, type ReadByKeyOptions } from './read-by-key.js'
