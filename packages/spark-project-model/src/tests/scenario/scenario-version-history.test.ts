import {expect, it, vi} from 'vitest'
import {ProjectWorkspace, type ScenarioViewVersionCreateCommand} from '../../project/project-workspace'

it('keeps a scene receipt unknown when two entries claim its number, then verifies the original without resending', async () => {
  const command = {scenarioId:'SCENE'}
  const text = JSON.stringify({...command, tables:{}})
  const entry = {version:1, fileName:'1__pagedata.json', lastModified:null}
  const conflict = [entry, {...entry, fileName:'1__other.json'}]
  const listVersions = vi.fn(async () => [entry])
    .mockResolvedValueOnce(conflict).mockResolvedValueOnce([]).mockResolvedValueOnce(conflict)
  const readVersion = vi.fn(async () => text)
  const createVersion = vi.fn(async ({onAttempt}: ScenarioViewVersionCreateCommand) => {
    onAttempt({...command, version:1, fileName:'1__pagedata.json', resourceId:'scene', scope:'original', text})
    throw new Error('receipt lost')
  })
  const workspace = new ProjectWorkspace({projectId:'APP', blueprint:{}, scenarioViews:{
    readScope:() => 'original', readText:async () => text, writeText:async () => {throw new Error('unexpected write')},
    listVersions, readVersion, createVersion,
  }})
  await workspace.loadScenarioViews(command)
  await expect(workspace.listScenarioVersions(command)).rejects.toThrow(/快照/)
  await expect(workspace.createScenarioVersion(command)).rejects.toThrow('receipt lost')
  await expect(workspace.verifyScenarioVersionAttempt(command)).resolves.toMatchObject({state:'unknown',version:1})
  expect(readVersion).not.toHaveBeenCalled()
  await expect(workspace.verifyScenarioVersionAttempt(command)).resolves.toMatchObject({state:'confirmed',version:1})
  expect(readVersion).toHaveBeenCalledExactlyOnceWith('SCENE',1)
  expect(createVersion).toHaveBeenCalledTimes(1)
})
