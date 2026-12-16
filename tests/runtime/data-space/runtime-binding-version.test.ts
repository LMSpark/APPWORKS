import {mocks} from './runtime-scenario-loader.fixture'
import {it, expect, vi} from 'vitest'
import {buildRuntimeDataSetPlan} from '@spark-appworks/spark-data'
import {sha256 as hash} from '@/platform-adapters/sha256-shared'
import {assembleLowcodeRuntimeDataSetPlan, loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'

const scope = (token: string, appId: string) => ({ token, headers: { 'X-AppId': appId } })

it.each([undefined, 1, 3, '2', null])('checks the binding revision before using a legacy digest (%s)', async version => {
  vi.clearAllMocks()
  const scenarioId = 'ORDERS', projectId = 'APP'
  const plan = buildRuntimeDataSetPlan({scenarioId,space:{rowid:scenarioId,Name:scenarioId},
    models:[],fields:[],relations:[],scenarioConfig:{scenarioId,tables:{},schemaVersion:2,resourceRelations:[]}})
  const text = JSON.stringify(plan)
  const expectedSha256 = await hash(JSON.stringify(['spark-runtime-plan-model-binding-v1',scenarioId,[]]))
  const dataset = {scenarioId,fileName:'ORDERS.dataset.json',sourceRevision:plan.contentHash,sha256:await hash(text),modelBindingSha256:expectedSha256}
  const modelBinding = {expectedSha256}
  if (version !== undefined) {
    Object.assign(dataset,{modelBindingVersion:version})
    Object.assign(modelBinding,{version})
  }
  mocks.readRequestScope.mockReturnValue(scope('published-token',projectId))
  mocks.readTextFile.mockResolvedValue(text)
  mocks.readSpaceDefinition.mockResolvedValue({dataSpaceId:scenarioId,name:scenarioId})
  mocks.readModelBatch.mockResolvedValue([])
  const load = () => loadLowcodeRuntimeScenario({projectId,scenarioId,dataset,
    source:{mode:'published',sourceRevision:'manifest-proof',publicationRef:'r=1;s=1;t=1;m=1',scenarioIds:[scenarioId]}})
  const assemble = () => assembleLowcodeRuntimeDataSetPlan({projectId,scenarioId,text,modelBinding,assertCurrent(){}})
  for (const open of [load,assemble]) {
    if (version === undefined) (await open()).destroy()
    else await expect(open().then(result=>result.destroy())).rejects.toThrow(/PAGE_PUBLICATION_/)
  }
  if (version !== undefined) {
    expect(mocks.readTextFile).not.toHaveBeenCalled()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
    expect(mocks.readModelBatch).not.toHaveBeenCalled()
  }
})
