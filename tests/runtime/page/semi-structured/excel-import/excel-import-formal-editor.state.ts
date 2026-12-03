import type {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {ApiBackend} from '../../api-provider/api-provider.fixture'

/** 页面运行时、HTTP 夹具和脏源登记；由各测试文件的 mock 工厂与夹具共同读取，只在测试内部使用。 */
export const state = {http: undefined as unknown as ApiBackend, runtime: undefined as unknown as DataSpaceRuntimeApi, dirtySources: [] as Array<{isDirty: boolean}>}
export type ExcelInitializationProbe = {invoke?: (command: string, input: unknown) => Promise<void>}
export const initializationProbe: ExcelInitializationProbe = {}
