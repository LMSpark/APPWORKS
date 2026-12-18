import {expect} from 'vitest'
import {type DataSet, DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {DATA_SPACE_DESIGN_FORM_KEY, type DataSpaceDesignApi} from '@/platform-adapters/api'
import {ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '../../../../src/platform-adapters/data-space/assembler'
import {LowcodeDataSpaceViewDesign} from '../../../../src/platform-adapters/data-space/view-design/view-design'
import {withDefinitionResources, createConfirmedMetadataFixture} from '../view-design/definition-resource.fixture'

type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
export const targetId = 'SPACE'
const legacyLayout = JSON.stringify({graphVersion: 1,
  nodes: [{id: 'ParentModel', x: -25, y: 40}, {id: 'ChildModel', x: 200, y: 60}], edges: []})
export const initial = JSON.stringify({scenarioId: targetId, tables: {
  Parents: {modelBinding: {modelId: 'ParentModel', modelName: 'ParentModel'},
    views: {default: {}, shared: {pageSize: 10}}},
  Children: {modelBinding: {modelId: 'ChildModel', modelName: 'ChildModel'},
    views: {default: {}, shared: {pageSize: 15}}},
}, viewCascades: []})

async function formalTargetMetadata(id: string): Promise<DataSet> {
  return createConfirmedMetadataFixture(id, {}, DATA_SPACE_DESIGN_FORM_KEY)
}

export function model(id: string): FormalModel {
  return {id, name: id, metaName: id, sourceName: id, sourceId: 'DB', sourceType: 'table',
    primaryKey: 'id', businessMain: false, raw: {}, fields: [{id: `${id}-id`, modelId: id,
      name: 'id', canonicalName: 'id', type: 'string', primaryKey: true, description: '',
      output: true, computed: false, order: 0, orderType: '', raw: {}}]}
}

class QueryHttp extends HttpClientBase {
  protected override async executeRequest(_config: RequestConfig): Promise<HttpResponse<unknown>> {
    throw new Error('definition projection must not query rows')
  }
}

export function fixture(text: string | null = initial) {
  const stored = new Map<string, string>()
  if (text !== null) stored.set(targetId, text)
  let scope = 'SCOPE'
  let assembleGate: Promise<void> | null = null
  let metadataGate: Promise<void> | null = null
  let metadataFailure: Error | null = null
  let metadataCalls = 0
  let candidateReady: (() => void) | null = null
  let writes = 0
  let failAfterWrite = false
  let assemblyFailure: Error | null = null
  let readGate: Promise<void> | null = null
  let readReady: (() => void) | null = null
  let models = [model('ParentModel'), model('ChildModel')]
  let readLayout = (): Promise<string | null> => Promise.resolve(legacyLayout)
  const openOwner = () => {
    const workspace = new ProjectWorkspace({projectId: 'APP',
      blueprint: {},
      scenarioViews: {readScope: () => scope,
        readText: async scenarioId => {readReady?.(); await readGate; return stored.get(scenarioId) ?? null},
        writeText: async (scenarioId, value) => {
          writes++
          stored.set(scenarioId, value)
          if (failAfterWrite) {failAfterWrite = false; throw new Error('response lost after write')}
        }},
    })
    const http = new QueryHttp()
    const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: scope, headers: {}})})
    const assembler = new LowcodeDataSpaceAssembler(runtime, http)
    const produced: DataSet[] = []
    const metadata: DataSet[] = []
    let assemblyCalls = 0
    const service = new LowcodeDataSpaceViewDesign({workspace,
      readLegacyLayout: async id => {
        if (id !== targetId) throw new Error('wrong layout target')
        return readLayout()
      },
      assertScope: () => {if (scope !== 'SCOPE') throw new Error('STALE_SCOPE')},
      loadMetadata: withDefinitionResources(async id => {
        metadataCalls++
        expect(id).toBe(targetId)
        await metadataGate
        if (metadataFailure) throw metadataFailure
        const dataSet = await formalTargetMetadata(id)
        metadata.push(dataSet)
        return dataSet
      }),
      readModel: async input => {
        const found = models.find(candidate => candidate.id === input.modelId)
        if (!found) throw new Error('formal model missing')
        return found
      },
      assemble: async ({scenarioId: id, config}) => {
        assemblyCalls++
        if (id !== config.scenarioId) throw new Error('wrong target')
        if (assemblyFailure) {
          const failure = assemblyFailure
          candidateReady?.()
          await assembleGate
          throw failure
        }
        const result = assembler.assemble({config, space: {dataSpaceId: id, name: '正式空间名称'}, models, relations: []})
        produced.push(result.dataSet)
        candidateReady?.()
        await assembleGate
        return result
      },
    })
    return {workspace, service, produced, metadata, get assemblyCalls() {return assemblyCalls}}
  }
  return {stored, openOwner, get metadataCalls() {return metadataCalls}, setScope: (value: string) => {scope = value},
    holdMetadata: (gate: Promise<void> | null) => {metadataGate = gate},
    setMetadataFailure: (failure: Error | null) => {metadataFailure = failure},
    setLayoutReader: (reader: () => Promise<string | null>) => {readLayout = reader},
    setAssemblyFailure: (failure: Error | null) => {assemblyFailure = failure},
    setModels: (next: FormalModel[]) => {models = next},
    setRemote: (value: string | null) => {if (value === null) stored.delete(targetId); else stored.set(targetId, value)},
    holdRead: (gate: Promise<void> | null) => {readGate = gate; return new Promise<void>(resolve => {readReady = resolve})},
    failNextWrite: () => {failAfterWrite = true}, get writes() {return writes},
    holdAssembly: (gate: Promise<void> | null) => {
      assembleGate = gate
      return new Promise<void>(resolve => {candidateReady = resolve})
    }}
}
