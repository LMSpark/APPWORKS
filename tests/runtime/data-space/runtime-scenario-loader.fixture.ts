import {vi} from 'vitest'
import type { RequestConfig } from '@spark-appworks/spark-utils'

const mocks = vi.hoisted(() => ({
  readRequestScope: vi.fn(),
  verifyNativeApplicationPlan: vi.fn(),
  activeApplication: vi.fn(),
  readCatalogScope: vi.fn(),
  readText: vi.fn(),
  readSpaceDefinition: vi.fn(),
  readModelBatch: vi.fn(),
  readRelations: vi.fn(),
  listFiles: vi.fn(),
  readTextFile: vi.fn(),
  request: vi.fn(),
  prepareRequest: vi.fn(),
}))

vi.mock('@/platform-adapters/page-delivery/file-transport', () => ({
  createPageToolFilesIo: () => ({list: async () => [], read: async () => null,
    upload: async () => {throw new Error('unexpected ProjectToolFile upload')},
    remove: async () => {throw new Error('unexpected ProjectToolFile remove')},
    restoreWorkingFile: async () => {throw new Error('unexpected ProjectToolFile restore')},
    listVersions: async () => [], uploadVersion: async () => {throw new Error('unexpected ProjectToolFile version upload')},
    readVersion: async () => null}),
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({ scenarioViews: { readText: mocks.readText } }),
}))
vi.mock('@/platform-adapters/application-access/blueprint-navigation-authorization', () => ({
  verifyLowcodeNativeApplicationPlan: mocks.verifyNativeApplicationPlan,
}))
vi.mock('@/platform-adapters/lowcode-http', async () => {
  const {DataSpaceRuntimeApi} = await import('@spark-appworks/spark-data')
  const {HttpClientBase} = await import('@spark-appworks/spark-utils')
  class NoRequest extends HttpClientBase {
    protected override async executeRequest(config: RequestConfig) {
      const response = await mocks.request(config)
      if (response) return response
      throw new Error('unexpected business request')
    }
  }
  const http = new NoRequest()
  http.interceptors.request.use({async onRequest(config) {await mocks.prepareRequest(); return config}})
  return {
  lowcodeApi: {
    application: {get: mocks.activeApplication},
    readRequestScope: mocks.readRequestScope,
    dataSpace: { design: { readSpaceDefinition: mocks.readSpaceDefinition,
      readModelBatch: mocks.readModelBatch, readRelations: mocks.readRelations },
      runtime: new DataSpaceRuntimeApi({http, readScope: mocks.readRequestScope}) },
    design: {listFiles: mocks.listFiles, readTextFile: mocks.readTextFile},
  },
  lowcodeHttp: http,
  readLowcodeCatalogRuntimeRequestScope: mocks.readCatalogScope,
  lowcodeDesignFileUpload: vi.fn(),
  }
})

export {mocks}
