import {expect, it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {ProjectWorkspace} from '../../project/project-workspace'
import {ScenarioDefinitionResource} from '../../scenario/scenario-definition-resource'
import {ScenarioDefinitionRecords} from '../../scenario/scenario-definition-records'

function fixture() {
  const files = new Map<string, string>()
  const writes: string[] = []
  let scope = 'first'
  const workspace = new ProjectWorkspace({
    projectId: 'APP', blueprint: {},
    scenarioViews: {
      readScope: () => scope,
      readText: async scenarioId => files.get(scenarioId) ?? null,
      writeText: async (id, text) => {writes.push(id); files.set(id, text)},
    },
    scenarioDefinitions: async (owner, scenarioId, assertCurrent) => {
      const resourceId = ScenarioDefinitionRecords.resources.DataViewDefinition
      const keys = ['dataSetId', 'tableName', 'viewId'].map(name => ({name, type: 'string', isPrimaryKey: true}))
      const dataSet = DataSet.fromJson({scenarioId: 'META', tables: {DataViewDefinition: {
        resourceType: 'file', resourceId, views: {default: {commitMode: 'staged'}},
        columns: [...keys, {name: 'dataModelId', type: 'string'}, {name: 'dataModelName', type: 'string'}, {name: 'pageSize', type: 'number'}],
      }}})
      const view = dataSet.getView('DataViewDefinition')!
      view.queryContext = {dataSpaceId: scenarioId}
      view.bindQueryExecutor(new ScenarioDefinitionResource({
        workspace: owner, metadataScenarioId: 'META', targetScenarioId: scenarioId, assertCurrent, validate: async () => {},
      }), {resource: {resourceType: 'file', resourceId}})
      return dataSet
    },
  })
  async function edit(scenarioId: string) {
    files.set(scenarioId, JSON.stringify({scenarioId, tables: {Orders: {
      modelBinding: {modelId: 'orders', modelName: 'Orders'}, views: {default: {pageSize: 10}},
    }}}))
    const dataSet = await workspace.loadScenarioDefinitions({scenarioId})
    const view = dataSet.getView('DataViewDefinition')!
    await view.refresh()
    const key = view.getPkKey(view.rows[0]!)!
    view.updateEditingValue(key, 'pageSize', 20)
    return {dataSet, view, key}
  }
  return {workspace, edit, files, writes, switchScope: () => {scope = 'next'}}
}

it.each(['changed', 'retyped', 'followUp', 'scope', 'stable'])('工作区按各场景的原提交范围派发 %s', async mode => {
  const f = fixture()
  try {
    const a = await f.edit('A'), b = await f.edit('B')
    a.dataSet.setSaveCompletionHandler(() => {
      if (mode === 'changed') b.view.updateEditingValue(b.key, 'pageSize', 87)
      if (mode === 'retyped') {
        b.view.discardPendingChanges()
        b.view.updateEditingValue(b.key, 'pageSize', 20)
      }
      if (mode === 'followUp') throw Error('readback failed')
      if (mode === 'scope') f.switchScope()
    })
    const pending = f.workspace.saveDirtyScenarioDefinitions()
    if (mode === 'stable') await pending
    else if (mode === 'scope') await expect(pending).rejects.toThrow('STALE')
    else if (mode === 'followUp') await expect(pending).rejects.toThrow('已确认，后续处理失败')
    else await expect(pending).rejects.toThrow('SCENARIO_DEFINITION_CHANGED')
    expect(f.writes).toEqual(mode === 'stable' ? ['A', 'B'] : ['A'])
    if (mode === 'scope') return
    expect(f.workspace.dirtyScenarioIds).toEqual(mode === 'stable' ? [] : ['B'])
    await f.workspace.saveDirtyScenarioDefinitions()
    expect(f.writes).toEqual(['A', 'B'])
    expect(JSON.parse(f.files.get('B')!).tables.Orders.views.default.pageSize).toBe(mode === 'changed' ? 87 : 20)
  } finally { f.workspace.dispose() }
})

it('保存范围不包含后来加载的场景，已用的提交不能再次发起', async () => {
  const f = fixture()
  try {
    await f.edit('A')
    const submit = f.workspace.prepareDirtyScenarioSave()
    await f.edit('B')
    expect(f.writes).toEqual([])
    await submit()
    await expect(submit()).rejects.toThrow('SCENARIO_DEFINITION_USED')
    expect(f.writes).toEqual(['A'])
    expect(f.workspace.dirtyScenarioIds).toEqual(['B'])
  } finally { f.workspace.dispose() }
})

it('上一场景落盘后宿主切换，旧操作不能继续写后一个场景', async () => {
  const f = fixture()
  try {
    const a = await f.edit('A')
    await f.edit('B')
    let current = true
    a.dataSet.setSaveCompletionHandler(() => {current = false})
    const submit = f.workspace.prepareDirtyScenarioSave(() => {if (!current) throw Error('workspace changed')})
    await expect(submit()).rejects.toThrow('workspace changed')
    expect(f.writes).toEqual(['A'])
    expect(f.workspace.dirtyScenarioIds).toEqual(['B'])
  } finally { f.workspace.dispose() }
})

it('元数据视图改指其他目标后不再纳入原场景，工作区继续保护该草稿', async () => {
  const f = fixture()
  try {
    const {view, dataSet} = await f.edit('A')
    const submit = f.workspace.prepareDirtyScenarioSave()
    view.queryContext = {dataSpaceId: 'OTHER'}
    expect(f.workspace.hasPendingScenarioChanges).toBe(true)
    expect(f.workspace.dirtyScenarioIds).toEqual([])
    await expect(submit()).rejects.toThrow(/原视图已失效|SCENARIO_DEFINITION_CHANGED/)
    expect(dataSet.saveJournal.batchId).toBeNull()
    expect(f.writes).toEqual([])
    expect(view.hasEditingChanges()).toBe(true)
  } finally {f.workspace.dispose()}
})

it('按完整场景文件确认视图范围，只接纳原查询内的新增草稿', async () => {
  const f = fixture()
  try {
    const {view} = await f.edit('A')
    view.discardPendingChanges()
    expect(view.isCompleteResult(1)).toBe(true)
    await view.addRow({tableName: 'Orders', dataModelId: 'orders', dataModelName: 'Orders', viewId: 'summary', pageSize: 5})
    expect(view.isCompleteResult()).toBe(false)
    expect(view.isCompleteEditScope()).toBe(true)
    expect(f.writes).toEqual([])
    await f.workspace.saveDirtyScenarioDefinitions()
    expect(f.writes).toEqual(['A'])
    view.configure({pageSize: 1, queryConfig: {allPages: false}})
    await view.refresh()
    expect(view.rows).toHaveLength(1)
    expect(view.total).toBe(2)
    expect(view.countReported).toBe(true)
    expect(view.isCompleteEditScope()).toBe(false)
    view.configure({queryConfig: {allPages: true}})
    await view.refresh()
    expect(view.isCompleteResult(2)).toBe(true)
  } finally { f.workspace.dispose() }
})

it('场景文件缺失时不能用占位空集证明正式定义已经读全', async () => {
  const f = fixture()
  try {
    const dataSet = await f.workspace.loadScenarioDefinitions({scenarioId: 'MISSING'})
    const view = dataSet.getView('DataViewDefinition')!
    await view.refresh()
    expect(view.rows).toHaveLength(0)
    expect(view.isCompleteResult(0)).toBe(false)
    expect(view.isCompleteEditScope()).toBe(false)
    expect(f.writes).toEqual([])
  } finally { f.workspace.dispose() }
})

it('单页保存时保留的新增行不能补成完整文件结果', async () => {
  const f = fixture()
  try {
    const {view} = await f.edit('A')
    view.discardPendingChanges()
    view.configure({pageSize: 1, queryConfig: {allPages: false}})
    await view.refresh()
    expect(view.isCompleteResult(1)).toBe(true)
    await view.addRow({tableName: 'Orders', dataModelId: 'orders', dataModelName: 'Orders', viewId: 'other', pageSize: 5})
    await f.workspace.saveDirtyScenarioDefinitions()
    expect(f.writes).toEqual(['A'])
    expect(view.isCompleteEditScope()).toBe(false)
    expect(view.isCompleteResult()).toBe(false)
  } finally { f.workspace.dispose() }
})
