import {flushPromises} from '@vue/test-utils'
import {describe, expect, expectTypeOf, it, vi} from 'vitest'
import type {DataSet} from '@spark-appworks/spark-data'
import {FieldText} from '@spark-appworks/spark-component'
import {prepareScenarioDefinitionSave, ProjectWorkspace, ScenarioDefinitionDocument} from '@spark-appworks/spark-project-model'
import {createRuntimeMock, fixtureText} from '../../../dev/use-dev-state-page-data-history.fixtures'
import {BLUEPRINT_DATA_SPACE_CATALOG_KEY} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {prepareNodeOptionViews} from '@/views/features/application/application-function-management/ui/use-application-function-node-data'
import {installFunctionPageLifecycle, TARGET, setup, requireDataViewKey} from './application-function-page-entry.fixtures'
import {fixtureState, sceneChoice} from './application-function-page-entry.mock-state'

vi.mock('@/services/sse-events', async importOriginal => ({
  ...await importOriginal<typeof import('@/services/sse-events')>(),
  onPageConfigChange: () => () => {},
}))
vi.mock('@/views/features/application/application-function-management/ui/use-application-function-page', async importOriginal => {
  const actual = await importOriginal<typeof import('@/views/features/application/application-function-management/ui/use-application-function-page')>()
  const {pageCapture} = await import('./application-function-page-entry.mock-state')
  return {...actual, useApplicationFunctionPage: () => {
    pageCapture.page = actual.useApplicationFunctionPage()
    return pageCapture.page
  }}
})
vi.mock('@/platform-adapters/resources/shared/ai-data-entry-host', async () => {
  const {aiRunner} = await import('./application-function-page-entry.mock-state')
  return {AiDataEntryHost: class {
    createDraftRunner() {return aiRunner}
  }}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-state/useDevState', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {useDevState: () => fixtureState.current,
    BLUEPRINT_NODE_STATUS_SCENARIO_ID: 'FB291E325272007AEED8921C28B93CFD',
    BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID: '0C70F74793F9E858B71E0DBDEC784D57',
    BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID: '88A4D51B01702C3856F4632E234BF34B',
    BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID: '07D264520034366B1DA25CEE5358E502'}
})
vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const actual = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...actual, useSystemPageDirtySource: vi.fn()}
})
// 共享的 dev-system 数据空间选择器与内容设计器另有专测；此处以替身复现其合同：暂存 conid 覆盖后发出 sceneChosen。
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/NodeDataSpaceBinding.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  const {sceneChoice} = await import('./application-function-page-entry.mock-state')
  return {default: define({
    name: 'NodeDataSpaceBinding',
    props: {state: {type: Object, required: true}},
    emits: ['sceneChosen'],
    setup(props, {emit}) {
      return () => render('button', {class: 'node-basic-info-stub', onClick: () => {
        const state = props.state
        const owner = state['blueprintWorkspaceDataView'].value
        owner.view.updateEditingValue(owner.nodeId, 'conid', sceneChoice.next)
        emit('sceneChosen', sceneChoice.next)
      }}, 'choose')
    },
  })}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/DataPlanningPane.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  return {default: define({name: 'DataPlanningPane', props: {state: {type: Object, required: true}, fieldAccess: {type: Object, required: true}},
    setup: () => () => render('div', {class: 'data-planning-pane-stub'})})}
})
vi.mock('@/platform-adapters/data-space/runtime', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {
    loadLowcodeRuntimeScenario: vi.fn(),
    readLowcodeExecutionProject: () => {
      const projectId = fixtureState.execution
      return {projectId, assertCurrent: () => {
        if (projectId !== fixtureState.execution) throw new Error('执行应用已切换')
      }}
    },
  }
})
installFunctionPageLifecycle()

describe('application function page entry', () => {
  it('designs the execution application confirmed by the formal catalog without requiring a node', async () => {
    const {page, state} = await setup()
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
    expect(page.treeContext.value?.projectId).toBe(TARGET)
    expect(page.selectedNodeId.value).toBe('')
    expect(vi.mocked(loadLowcodeRuntimeScenario).mock.calls.every(([command]) => command.projectId === TARGET)).toBe(true)
  })

  it('ignores a legacy sysid query instead of designing another application', async () => {
    const {page, state} = await setup({sysid: 'ANOTHER-APP'})
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
  })

  it('uses the resolved formal navigation identity when an unambiguous route has no marker', async () => {
    const {page, state} = await setup({__sparkNavigationId: undefined})
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
  })

  it('rejects a query marker that disagrees with the resolved formal navigation identity', async () => {
    const {page, state} = await setup({__sparkNavigationId: 'FORGED-NAVIGATION'})
    expect(page.error.value).toContain('不匹配')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(vi.mocked(loadLowcodeRuntimeScenario)).not.toHaveBeenCalled()
  })

  it('honors deep-link location and tab without changing route identity on local selection', async () => {
    const {page, router} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(page.activeTab.value).toBe('dataSpace')
    expect(page.selectedNodeId.value).toBe('NODE-1')
    const original = router.currentRoute.value.fullPath
    page.selectTab('basic')
    page.onNodeClick({rowid: 'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    expect(router.currentRoute.value.fullPath).toBe(original)
  })

  it('loads the tree lazily by parent and locates a deep nodeId through its parent chain', async () => {
    const {page, owner, view} = await setup()
    expect(page.error.value).toBe('')
    expect(owner.isLazyTree).toBe(true)
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3'])
    expect(owner.childrenLoaded('NODE-1')).toBe(true)
    expect(owner.childrenLoaded('NODE-2')).toBe(true)
    expect(owner.childrenLoaded('NODE-3')).toBe(false)
    page.onNodeExpand({rowid: 'NODE-2'})
    await flushPromises()
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    expect(page.expandedKeys.value).toContain('NODE-2')
  })

  it('prepares stage and member-scoped person options as deferred spaces of the same PageRuntime', async () => {
    const {page, state, wrapper} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    expect(page.optionsReady.value).toBe(true)
    expect(page.peopleAvailable.value).toBe(true)
    expect(page.optionsError.value).toBe('')
    const runtime = state.blueprintPageRuntime.value
    expect(runtime.getDataSet('0C70F74793F9E858B71E0DBDEC784D57')?.getView('Base_MainBody_RoleUser')?.queryContext['appId']).toBe(TARGET)
    expect(runtime.resolveView(page.statusOptionViewKey)?.rows.map(row => row['val'])).toEqual(['0', '1'])
    expect(runtime.resolveView(page.personOptionViewKey)?.rows.map(row => row['rowid']).sort()).toEqual(['USER-1', 'USER-2'])
    const keys = wrapper.findAllComponents({name: 'FieldSelect'}).map(field => field.props('optionDataViewKey'))
    expect(keys).toEqual(expect.arrayContaining([page.statusOptionViewKey, page.personOptionViewKey]))
  })

  it('reports an application without members instead of offering the unfiltered user directory', async () => {
    const {page, state} = await setup({nodeId: 'NODE-1'}, [], undefined, '')
    expect(page.optionsReady.value).toBe(true)
    expect(page.peopleAvailable.value).toBe(false)
    expect(page.optionsError.value).toContain('尚无成员')
    expect(state.blueprintPageRuntime.value.resolveView(page.personOptionViewKey)?.rows).toEqual([])
  })

  it.each(['invisible', 'masked'] as const)('distinguishes unreadable members from an empty list and restores person choices after a fresh read: %s', async read => {
    const {page, state, wrapper} = await setup({nodeId: 'NODE-1'})
    const runtime = state.blueprintPageRuntime.value
    const members = runtime.getDataSet('0C70F74793F9E858B71E0DBDEC784D57')?.getView('Base_MainBody_RoleUser')
    const users = runtime.resolveView(page.personOptionViewKey)
    if (!members || !users) throw Error('缺少成员或用户目录正式视图')
    const access = members.fieldAccess.bind(members)
    const revoked = vi.spyOn(members, 'fieldAccess').mockImplementation((row, field) => field === 'UserIdField'
      ? {...access(row, field), read} : access(row, field))
    const query = vi.spyOn(users, 'refresh')
    expect(page.peopleAvailable.value).toBe(true)
    await page.loadTarget()
    await vi.waitFor(() => expect(page.optionsError.value).not.toBe(''))
    expect(query).not.toHaveBeenCalled()
    expect(page.peopleAvailable.value).toBe(false)
    expect(page.optionsError.value).not.toContain('尚无成员')
    expect(page.optionsError.value).toContain('不可读')
    expect(page.optionsReady.value).toBe(true)
    const keys = () => wrapper.findAllComponents({name: 'FieldSelect'}).map(field => field.props('optionDataViewKey'))
    expect(keys()).not.toContain(page.personOptionViewKey)
    expect(keys()).toContain(page.statusOptionViewKey)
    revoked.mockRestore()
    await page.loadTarget()
    await vi.waitFor(() => expect(page.peopleAvailable.value).toBe(true))
    expect(query).toHaveBeenCalledOnce()
    expect(page.optionsError.value).toBe('')
  })

  it('rejects stale person options when the member query is replaced during directory refresh', async () => {
    const {page, state} = await setup({nodeId: 'NODE-1'})
    const runtime = state.blueprintPageRuntime.value
    const members = runtime.getDataSet('0C70F74793F9E858B71E0DBDEC784D57')?.getView('Base_MainBody_RoleUser')
    const users = runtime.resolveView(page.personOptionViewKey)
    if (!members || !users) throw Error('缺少成员或用户目录正式视图')
    const refreshMembers = members.refresh.bind(members)
    const refreshUsers = users.refresh.bind(users)
    vi.spyOn(users, 'refresh').mockImplementation(async () => {
      await refreshMembers()
      return refreshUsers()
    })

    await page.loadTarget()
    await vi.waitFor(() => expect(page.optionsError.value).toContain('负责人候选读取失败'))
    expect(page.optionsReady.value).toBe(false)
    expect(page.peopleAvailable.value).toBe(false)
  })

  it('locates a node outside the loaded layers and expands its ancestors', async () => {
    const {page, owner, view} = await setup({nodeId: 'NODE-4', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(page.activeTab.value).toBe('dataSpace')
    expect(page.selectedNodeId.value).toBe('NODE-4')
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(page.expandedKeys.value).toEqual(expect.arrayContaining(['NODE-1', 'NODE-2', 'NODE-3']))
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
  })

  it('saves the stage online alone and refuses it while other basic fields are pending', async () => {
    const {page, view, rows, save} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    view.updateEditingValue('NODE-1', 'status', '1')
    await page.onStageChange()
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['status']).toBe('1')
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
    view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    view.updateEditingValue('NODE-1', 'status', '2')
    await page.onStageChange()
    expect(save).toHaveBeenCalledTimes(1)
    expect(page.error.value).toContain('阶段只能单独在线保存')
  })

  it('creates root, sibling and child modules at the parent derived from the selected node', async () => {
    const {page, state} = await setup({nodeId: 'NODE-2'})
    expect(page.error.value).toBe('')
    page.addSiblingNode(); await flushPromises()
    page.addChildNode(); await flushPromises()
    page.addRootNode(); await flushPromises()
    expect(state.addBlueprintModuleNode.mock.calls.map(([parent]) => parent)).toEqual(['NODE-1', 'NODE-2', null])
  })

  it('stages a lazy-tree drop from fresh rows and keeps expanded parents loaded after the structural reload', async () => {
    const {page, owner, view} = await setup()
    page.onNodeExpand({rowid: 'NODE-2'})
    await flushPromises()
    await owner.moveNodeRelative({nodeId: 'NODE-3', targetNodeId: 'NODE-1', position: 'after'})
    expect(owner.dirty).toBe(true)
    expect(view.getEditingRow('NODE-3')?.['prowid']).toBe('000000')
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(owner.childrenLoaded('NODE-2')).toBe(true)
    owner.cancel()
    expect(owner.dirty).toBe(false)
  })

  it('keeps a lazily appended row whose parent is not loaded out of the root layer', async () => {
    const {owner, rows, view} = await setup()
    rows.push({rowid: 'NODE-ORPHAN', SysId: TARGET, prowid: 'NODE-GONE', FunOrderValue: 0, name: 'Orphan', FunName: 'Orphan', conType: 'Model', funCode: 'ORPHAN', memo: '', NavigationUrl: ''})
    await expect(owner.locateNode('NODE-ORPHAN')).rejects.toThrow('未读取到蓝图父节点')
    expect(view.rows.some(row => row['rowid'] === 'NODE-ORPHAN')).toBe(true)
    const tree = owner.treeProjection()
    expect(tree.nodeId).toBe('NODE-1')
    expect(JSON.stringify(tree)).not.toContain('NODE-ORPHAN')
  })

  it('appends a moved node under another parent without renumbering the published sibling', async () => {
    fixtureState.patchRows = rows => {rows[1]!['FunOrderValue'] = 10}
    const {owner, view} = await setup()
    await owner.moveNodeRelative({nodeId:'NODE-3', targetNodeId:'NODE-2', position:'after'})
    expect(view.getEditingPatch('NODE-2')).toBeUndefined()
    expect(view.getEditingPatch('NODE-3')).toEqual({prowid:'NODE-1', FunOrderValue:11})
  })

  it('queues a structural refresh behind an in-flight lazy expand so expanded children survive', async () => {
    fixtureState.createChild = 'enabled'
    const {owner, view} = await setup()
    const order: string[] = []
    const append = view.appendQueryRows.bind(view)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const appendSpy = vi.spyOn(view, 'appendQueryRows').mockImplementationOnce(async options => {
      order.push('expand-start'); await gate; const result = await append(options); order.push('expand-end'); return result
    })
    const refresh = view.refresh.bind(view)
    const refreshSpy = vi.spyOn(view, 'refresh').mockImplementation(async () => {order.push('refresh'); return refresh()})
    const expanding = owner.loadChildren('NODE-3')
    await flushPromises()
    const adding = owner.addChildNode('NODE-1', {FunName: 'Added', name: 'Added', conType: 'Model', FunOrderValue: 9})
    await flushPromises()
    expect(order).toEqual(['expand-start'])
    release()
    await expanding
    await adding
    expect(order.indexOf('refresh')).toBeGreaterThan(order.indexOf('expand-end'))
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    appendSpy.mockRestore(); refreshSpy.mockRestore()
  })

  it.each([
    {name: 'missing', rows: []},
    {name: 'another application', rows: [{rowid: 'ANOTHER-APP', AppName: 'Other'}]},
    {name: 'padded application key', rows: [{rowid: ` ${TARGET} `, AppName: 'Other'}]},
    {name: 'ambiguous', rows: [{rowid: TARGET, AppName: 'A'}, {rowid: TARGET, AppName: 'B'}]},
  ])('refuses to design when the catalog does not confirm exactly the execution application: $name', async ({rows}) => {
    fixtureState.applications = rows
    const {page, state} = await setup()
    expect(page.error.value).toContain('未确认蓝图目标')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(page.treeContext.value).toBeUndefined()
  })

  it('工作区切换期间目录同键重查后不再装配原蓝图', async () => {
    const {page, state} = await setup({}, [], async dataSet => {
      const current = fixtureState.current
      if (!current || typeof current !== 'object' || !('openEditingProject' in current)
        || !vi.isMockFunction(current.openEditingProject)) throw Error('缺少工作区切换入口')
      current.openEditingProject.mockImplementationOnce(async () => {
        await dataSet.getView('Base_AppSystemList')!.refresh()
        return true
      })
    })
    expect(state.openEditingProject).toHaveBeenCalledOnce()
    expect(state.loadBlueprintWorkspaceDataView).not.toHaveBeenCalled()
    expect(page.treeContext.value).toBeUndefined()
    expect(page.error.value).toContain('应用目录已变化')
  })

  it('refuses a catalog application whose identity cannot be read', async () => {
    const {page, state} = await setup({}, ['rowid'])
    expect(page.error.value).toContain('不可读')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(page.treeContext.value).toBeUndefined()
  })

  it('reports an invalid node without exposing the previous blueprint runtime', async () => {
    const {page} = await setup({nodeId: 'NODE-MISSING'})
    expect(page.error.value).toContain('未找到')
    expect(page.treeContext.value).toBeUndefined()
  })

  it('disposes late candidate runtimes after the execution application changes and never opens their target', async () => {
    let lateDataSet: DataSet | undefined
    const {page, state} = await setup({}, [], async dataSet => {
      lateDataSet = dataSet
      await Promise.resolve()
      fixtureState.execution = 'ANOTHER-EXECUTION'
    })
    expect(page.error.value).toContain('执行应用已切换')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(lateDataSet?.destroyed).toBe(true)
    expect(page.treeContext.value).toBeUndefined()
  })

  it.each(['先编辑节点', '先编辑场景'])('场景草稿原位处理后恢复原节点的保存与取消入口（%s）', async order => {
    fixtureState.patchRows = rows => {rows[0]!['conid'] = 'scene'}
    const {state, page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1'})
    const runtime = await createRuntimeMock(() => vi.importActual('@/platform-adapters/data-space/runtime'))
    let source = fixtureText(10)
    const workspace = new ProjectWorkspace({projectId: TARGET, blueprint: {},
      scenarioViews: {readScope: () => TARGET, readText: async () => source, writeText: async (_id, text) => {source = text}},
      scenarioDefinitions: runtime.loadLowcodeScenarioDefinitions})
    state.editor = workspace
    const scenarioId = state.persistedDataSpaceId.value
    const document = await ScenarioDefinitionDocument.open(await workspace.loadScenarioDefinitions({scenarioId}), scenarioId)
    const name = wrapper.findAllComponents(FieldText).find(field => field.props('dataField') === 'FunName' && field.find('input').exists())
    if (!name) throw Error('缺少导航名称字段')
    const controls = () => [page.canSaveChanges.value, page.canCancelChanges.value, page.canSaveName.value]
    const editNode = async () => {
      await name.get('input').setValue('待确认的名称')
      await flushPromises()
    }
    try {
      if (order === '先编辑节点') {
        await editNode()
        expect(controls()).toEqual([true, true, true])
      }
      await document.setText(fixtureText(30))
      state.scenarioDefinitionRevision.value++
      if (order === '先编辑场景') await editNode()
      await flushPromises()
      expect(workspace.hasPendingScenarioChanges).toBe(true)
      expect(controls()).toEqual([false, false, false])
      expect(wrapper.text()).toContain('场景元数据有修改或提交待核验')
      expect(wrapper.text()).not.toContain('保存蓝图修改')
      expect(wrapper.text()).not.toContain('取消修改')
      expect(await page.saveBlueprintChanges()).toBe(false)
      expect(save).not.toHaveBeenCalled()
      expect(view.getEditingPatch('NODE-1')).toEqual({FunName: '待确认的名称'})
      page.cancelBlueprintChanges()
      expect(view.getEditingPatch('NODE-1')).toEqual({FunName: '待确认的名称'})
      if (order === '先编辑节点') expect(await document.undo()).toBe(true)
      else {
        const submit = prepareScenarioDefinitionSave({dataSet: document.dataSet, scenarioId, views: document.viewSelectors})
        expect(await submit()).toMatchObject({state: 'confirmed'})
        expect(JSON.parse(source)).toEqual(JSON.parse(fixtureText(30)))
      }
      state.scenarioDefinitionRevision.value++
      await flushPromises()
      expect(workspace.hasPendingScenarioChanges).toBe(false)
      expect(controls()).toEqual([true, true, true])
      expect(page.blueprintSaveHint.value).toBeUndefined()
      expect(wrapper.text()).not.toContain('场景元数据有修改或提交待核验')
      expect(wrapper.text()).toContain('保存蓝图修改')
      expect(wrapper.text()).toContain('取消修改')
      if (order === '先编辑节点') {
        page.cancelBlueprintChanges()
        expect(view.hasEditingChanges('NODE-1')).toBe(false)
        expect(save).not.toHaveBeenCalled()
      } else {
        await page.saveNodeName()
        expect(save).toHaveBeenCalledOnce()
        expect(rows[0]).toMatchObject({FunName: '待确认的名称', conid: scenarioId})
        expect(view.currentRow?.['FunName']).toBe('待确认的名称')
      }
    } finally {
      document.dispose()
      workspace.dispose()
    }
  })

  it.each(['场景草稿', '工具文件', '应用期间新改场景'])('原型不能在蓝图保存受阻时先替换或清洗正文（%s）', async reason => {
    const {state, page, owner, view, rows, save, versionSave, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const prototype = page.prototype
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    const block = (value: boolean) => {
      if (reason === '工具文件') state.hasAnyFileDirty.value = value
      else {
        state.editor.hasPendingScenarioChanges = value
        state.scenarioDefinitionRevision.value++
      }
    }
    expect(prototype.canApplyVersion.value).toBe(true)
    if (reason === '应用期间新改场景') {
      const update = owner.update.bind(owner)
      vi.spyOn(owner, 'update').mockImplementationOnce((field, value) => {
        update(field, value)
        block(true)
      })
    } else block(true)
    await prototype.applySelectedVersion()
    expect(save).not.toHaveBeenCalled()
    expect(view.getEditingPatch('NODE-1')).toBeUndefined()
    expect(prototype.canApplyVersion.value).toBe(false)
    expect(prototype.canPreviewVersion.value).toBe(true)
    expect(page.error.value).toContain(reason === '工具文件' ? '文件修改' : '场景')
    block(false)
    expect(prototype.canApplyVersion.value).toBe(true)
    await prototype.applySelectedVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(rows[0]?.['htmlDesc']).toContain('v1')
    save.mockClear()
    block(true)
    const draft = '<p>人工草稿<script>demo()</script></p>'
    view.updateEditingValue('NODE-1', 'htmlDesc', draft)
    state.notifyExternalDataViewChanged()
    expect(prototype.canSavePrototype.value).toBe(false)
    expect(prototype.canCreateVersion.value).toBe(false)
    expect(await prototype.savePrototype()).toBe(false)
    expect(view.getEditingRow('NODE-1')?.['htmlDesc']).toBe(draft)
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
    block(false)
    expect(prototype.canSavePrototype.value).toBe(true)
    expect(await prototype.savePrototype()).toBe(true)
    expect(save).toHaveBeenCalledOnce()
    expect(rows[0]?.['htmlDesc']).toContain('人工草稿')
    expect(rows[0]?.['htmlDesc']).not.toContain('script')
  })

  it('原型弹窗打开后有场景修改时保留人工正文，处理后再保存版本', async () => {
    const {state, page, view, save, versionSave, versionRows} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const draft = '<p>已核正文<script>demo()</script></p>'
    view.updateEditingValue('NODE-1', 'htmlDesc', draft)
    state.notifyExternalDataViewChanged()
    page.prototype.beginCreateVersion()
    expect(page.prototype.versionDialogOpen.value).toBe(true)
    const input = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.inputViewKey.value))
    input?.updateEditingValue(page.inputRowId, 'versionDescription', '原版描述')
    page.touchInput()
    state.editor.hasPendingScenarioChanges = true
    state.scenarioDefinitionRevision.value++
    await page.prototype.confirmCreateVersion()
    expect(page.error.value).toContain('场景')
    expect(page.prototype.versionDialogOpen.value).toBe(true)
    expect(view.getEditingRow('NODE-1')?.['htmlDesc']).toBe(draft)
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
    state.editor.hasPendingScenarioChanges = false
    state.scenarioDefinitionRevision.value++
    await page.prototype.confirmCreateVersion()
    expect(page.error.value).toBe('')
    expect(save).toHaveBeenCalledOnce()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.at(-1)).toMatchObject({prowid: 'NODE-1', desc: '<p>已核正文</p>'})
  })

  it('binds real fields to the owner runtime and only persists an explicit save; cancel restores the query baseline', async () => {
    const {page, state, owner, view, rows, save, wrapper, router, path} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    const nameField = wrapper.findAllComponents(FieldText).find(field => field.props('dataField') === 'name')
    if (!nameField) throw new Error('native page name field did not bind')
    await nameField.get('input').setValue('Draft')
    await flushPromises()
    vi.useFakeTimers()
    try {await vi.advanceTimersByTimeAsync(1_600)}
    finally {vi.useRealTimers()}
    expect(view.getEditingRow('NODE-1')?.['name']).toBe('Draft')
    expect(rows[0]?.['name']).toBe('Root')
    expect(save).not.toHaveBeenCalled()
    expect(page.canCancelChanges.value).toBe(true)
    await router.push({path, query: {...router.currentRoute.value.query, nodeId: 'NODE-2'}})
    expect(router.currentRoute.value.query['nodeId']).toBe('NODE-1')
    page.cancelBlueprintChanges()
    await flushPromises()
    expect(nameField.get('input').element.value).toBe('Root')
    expect(state.hasAnyDirty.value).toBe(false)
    await nameField.get('input').setValue('Saved')
    await flushPromises()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const originalSave = owner.save.bind(owner)
    const ownerSave = vi.spyOn(owner, 'save').mockImplementationOnce(async () => {await gate; await originalSave()})
    const saving = page.saveBlueprintChanges()
    expect(state.blueprintSaving.value).toBe(true)
    expect(page.canCancelChanges.value).toBe(false)
    await page.saveBlueprintChanges()
    expect(ownerSave).toHaveBeenCalledTimes(1)
    release()
    await saving
    expect(state.blueprintSaving.value).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['name']).toBe('Saved')
    expect(view.currentRow?.['name']).toBe('Saved')
    expect(state.hasAnyDirty.value).toBe(false)
  })
})

describe('application function page data space', () => {
  async function bound() {
    fixtureState.patchRows = rows => {
      rows.push({...rows[3], rowid: 'NODE-5', prowid: 'NODE-4', FunName: '', name: 'Deep cap', NavigationUrl: '/s', conid: 'SPACE-A'})
      rows[0]!['conid'] = 'SPACE-OTHER'
      rows[1]!['conid'] = 'SPACE-A'
      rows[1]!['NavigationUrl'] = '/g'
    }
    // 选中 NODE-2 只装载 NODE-1、NODE-2 的子层；NODE-4 及其子 NODE-5 需由影响范围查询按 conid 与父链增量读取。
    const ctx = await setup({nodeId: 'NODE-2', blueprintTab: 'dataSpace'})
    await flushPromises()
    return ctx
  }

  it('旧选择事件不能触发另一份数据空间草稿的保存', async () => {
    const {page, view, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    view.updateEditingValue('NODE-1', 'conid', 'SPACE-B')
    await page.dataSpace.bindDataSpace('SPACE-A')
    expect(save).not.toHaveBeenCalled()
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-B')
    expect(page.error.value).toContain('数据空间选择已变化')
  })

  it('saves a chosen data space alone and verifies the formal readback', async () => {
    const {page, wrapper, rows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(wrapper.find('.node-basic-info-stub').exists()).toBe(true)
    const catalog = state.blueprintPageRuntime.value.resolveView(BLUEPRINT_DATA_SPACE_CATALOG_KEY)
    if (!catalog) throw Error('missing original scene catalog')
    catalog.filterExpression = {field: 'rowid', operator: 'eq', value: 'SPACE-B'}
    await catalog.refresh()
    const originalRow = catalog.rows[0]
    if (!originalRow || originalRow['rowid'] !== 'SPACE-B') throw Error('catalog fixture filter not applied')
    catalog.setCurrentRow(originalRow)
    sceneChoice.next = 'SPACE-A'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(page.error.value).toBe('')
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['conid']).toBe('SPACE-A')
    expect(catalog.currentRow).toBe(originalRow)
    expect(catalog.filterExpression).toEqual({field: 'rowid', operator: 'eq', value: 'SPACE-B'})
    expect(state.persistedDataSpaceId.value).toBe('SPACE-A')
    expect(page.notice.value).toBe('数据空间绑定已保存')
    expect(page.dataSpace.canOpenDesign.value).toBe(true)
    page.dataSpace.openDesign()
    await flushPromises()
    expect(wrapper.find('.data-planning-pane-stub').exists()).toBe(true)
  })

  it('keeps the binding staged while other fields are pending and fences impact and design until saved', async () => {
    const {page, wrapper, view, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    sceneChoice.next = 'SPACE-B'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(save).not.toHaveBeenCalled()
    expect(page.notice.value).toContain('已暂存')
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.dataSpace.canOpenDesign.value).toBe(false)
    expect(page.dataSpace.canQueryImpact.value).toBe(false)
    page.dataSpace.openDesign()
    expect(page.error.value).toContain('尚未保存回读')
  })

  it.each(['removed-after-selection', 'missing-name', 'duplicate-key'] as const)(
    'preserves a combined edit when the chosen data space is no longer a complete directory candidate (%s)', async mode => {
    const {page, wrapper, view, rows, spaceCatalogRows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const candidate = spaceCatalogRows.find(row => row.rowid === 'SPACE-A')
    if (!candidate) throw Error('missing initial catalog candidate')
    view.updateEditingValue('NODE-1', 'memo', 'keep this draft')
    sceneChoice.next = candidate.rowid
    await wrapper.get('.node-basic-info-stub').trigger('click')
    if (mode === 'removed-after-selection') spaceCatalogRows.splice(spaceCatalogRows.indexOf(candidate), 1)
    if (mode === 'missing-name') candidate.Name = ''
    if (mode === 'duplicate-key') spaceCatalogRows.push({...candidate})

    await page.saveBlueprintChanges()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingPatch('NODE-1')).toMatchObject({conid: 'SPACE-A', memo: 'keep this draft'})
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.error.value).not.toBe('')
  })

  it.each(['selection', 'combined-save', 'already-staged'] as const)(
    'preserves the local data space choice when another workspace has changed the formal node binding (%s)', async mode => {
    fixtureState.patchRows = rows => {rows[0]!['conid'] = 'SPACE-OLD'}
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    if (mode === 'combined-save') view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    if (mode === 'already-staged') {
      view.updateEditingValue('NODE-1', 'conid', 'SPACE-NEW')
      expect((await view.applyEditingRows(['NODE-1'])).success).toBe(true)
    }
    rows[0]!['conid'] = 'SPACE-OTHER-WORKSPACE'

    if (mode === 'already-staged') await page.saveBlueprintChanges()
    else {
      sceneChoice.next = 'SPACE-NEW'
      await wrapper.get('.node-basic-info-stub').trigger('click')
      if (mode === 'combined-save') await page.saveBlueprintChanges()
    }
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('SPACE-OTHER-WORKSPACE')
    expect(page.error.value).toContain('原数据空间绑定已变化')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-NEW')
    if (mode === 'combined-save') expect(view.getEditingRow('NODE-1')?.['memo']).toBe('draft memo')
  })

  it('does not submit a later data space choice using the pending check for an earlier draft', async () => {
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const createQueryView = view.createQueryView.bind(view)
    let entered = false
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    vi.spyOn(view, 'createQueryView').mockImplementationOnce(name => {
      const probe = createQueryView(name)
      const refresh = probe.requestRefresh.bind(probe)
      vi.spyOn(probe, 'requestRefresh').mockImplementationOnce(async options => {
        entered = true
        await gate
        return refresh(options)
      })
      return probe
    })
    sceneChoice.next = 'SPACE-FIRST'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    try {
      await vi.waitFor(() => expect(entered).toBe(true))
      view.updateEditingValue('NODE-1', 'conid', 'SPACE-LATER')
    } finally {release()}
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-LATER')
    expect(page.error.value).toContain('待保存的数据空间绑定已变化')
  })

  it('does not bind a data space when the formal node read returns duplicate identities', async () => {
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    rows.push({...rows[0]})
    sceneChoice.next = 'SPACE-NEW'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(page.error.value).not.toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-NEW')
  })

  it('多节点修改只取回原回执，旧核验动作不得确认下一批同键修改',async()=>{
    fixtureState.loseNavigationReply=true
    const {owner,view,rows,save}=await setup({nodeId:'NODE-1',blueprintTab:'dataSpace'})
    const ids=['NODE-2','NODE-1']
    for(const id of ids)view.updateEditingValue(id,'memo',`甲${id}`)
    await expect(owner.saveNodes(ids)).rejects.toThrow()
    const verify=owner.capturePendingBatchVerification()!
    const result=await verify()
    expect(result.complete).toBe(true)
    expect(result.items.map(item=>item.nodeId)).toEqual(ids)
    expect(save).toHaveBeenCalledOnce()
    for(const id of ids)view.updateEditingValue(id,'memo',`乙${id}`)
    vi.spyOn(view,'refresh').mockRejectedValueOnce(Error('回读断开'))
    await expect(owner.saveNodes(ids)).rejects.toThrow('回读断开')
    await expect(verify()).rejects.toThrow('原蓝图批次已变化')
    expect(owner.hasPendingBlueprintCommand).toBe(true)
    await owner.save()
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(rows.slice(0,2).map(row=>row['memo'])).toEqual(['乙NODE-1','乙NODE-2'])
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('requires each original binding before submitting a multi-node rewrite', async () => {
    const {owner, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    view.updateEditingValue('NODE-1', 'conid', 'SPACE-A')
    view.updateEditingValue('NODE-2', 'conid', 'SPACE-B')
    rows[1]!['conid'] = 'SPACE-B'

    await expect(owner.saveNodes(['NODE-1', 'NODE-2'])).rejects.toThrow('原数据空间绑定已变化')

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-A')
    expect(view.getEditingRow('NODE-2')?.['conid']).toBe('SPACE-B')
    rows[1]!['conid'] = ''
    await owner.saveNodes(['NODE-1', 'NODE-2'])
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows.slice(0, 2).map(item => item['conid'])).toEqual(['SPACE-A', 'SPACE-B'])
  })

  it('reports a readback mismatch instead of claiming the binding was saved', async () => {
    const {page, wrapper, save, rows, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const actual = save.getMockImplementation()
    if (!actual) throw new Error('fixture save missing')
    // 服务端规范化为不同的数据空间：正式回读与所选值不一致，不得报告保存成功。
    save.mockImplementationOnce(async command => actual({...command, changes: command.changes.map(change => ({...change,
      changes: {...change.changes, changed: (change.changes.changed ?? []).map(patch => ({...patch, conid: 'SPACE-X'}))}}))}))
    sceneChoice.next = 'SPACE-A'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(rows[0]?.['conid']).toBe('SPACE-X')
    expect(page.notice.value).not.toBe('数据空间绑定已保存')
    expect(page.error.value).toContain('conid 保存后读回不一致')
    expect(state.persistedDataSpaceId.value).toBe('')
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.dataSpace.canOpenDesign.value).toBe(false)
  })

  it('lists every node bound to the saved space with its full path through the lazy DataView', async () => {
    const {page, state, owner, view} = await bound()
    expect(state.persistedDataSpaceId.value).toBe('SPACE-A')
    expect(view.rows.some(row => row['rowid'] === 'NODE-4' || row['rowid'] === 'NODE-5')).toBe(false)
    await page.dataSpace.openImpact()
    expect(page.error.value).toBe('')
    expect(page.dataSpace.impactError.value).toBe('')
    expect(page.dataSpace.impactTitle.value).toBe(`应用 ${TARGET} · 数据空间 SPACE-A`)
    const impact = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.dataSpace.impactViewKey.value))
    expect(impact?.dataTable?.resourceType).toBe('static-data')
    expect(impact?.rows.map(row => ({nodeId: row['nodeId'], path: row['path'], navigationTarget: row['navigationTarget']}))).toEqual([
      {nodeId: 'NODE-2', path: 'Root / Child', navigationTarget: '/g'},
      {nodeId: 'NODE-5', path: 'Root / Child / Grandchild / Leaf / Deep cap', navigationTarget: '/s'},
    ])
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    expect(owner.childrenLoaded('NODE-4')).toBe(true)
    expect(view.rows.filter(row => row['rowid'] === 'NODE-5')).toHaveLength(1)
  })

  it('fails the impact query when a bound candidate hides conid', async () => {
    const {page, view} = await bound()
    const original = view.fieldAccess.bind(view)
    vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => row?.['rowid'] === 'NODE-5' && field === 'conid'
      ? {...original(row, field), read: 'invisible'} : original(row, field))
    await page.dataSpace.openImpact()
    expect(page.dataSpace.impactError.value).toContain('conid 不可读')
  })

  it('drops a late impact result after the selected node changes', async () => {
    const {page, owner} = await bound()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const original = owner.readDataSpaceImpact.bind(owner)
    vi.spyOn(owner, 'readDataSpaceImpact').mockImplementationOnce(async id => {await gate; return original(id)})
    const pending = page.dataSpace.openImpact()
    expect(page.dataSpace.impactOpen.value).toBe(true)
    page.onNodeClick({rowid: 'NODE-1'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-1')
    expect(page.dataSpace.impactOpen.value).toBe(false)
    release()
    await pending
    expect(page.dataSpace.impactOpen.value).toBe(false)
    expect(page.dataSpace.impactError.value).toBe('')
    expect(page.dataSpace.impactLoading.value).toBe(false)
  })
})

it('requires the original runtime, project and guard and distinguishes every person option outcome', () => {
  type Input = Parameters<typeof prepareNodeOptionViews>[0]
  type Result = Awaited<ReturnType<typeof prepareNodeOptionViews>>
  expectTypeOf<Omit<Input, 'runtime'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input, 'projectId'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input, 'assertCurrent'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input, 'projectId'> & {projectId: number}>().not.toExtend<Input>()
  expectTypeOf<Result['status']>().toEqualTypeOf<'available' | 'empty' | 'unreadable'>()
  expectTypeOf<{status: 'unknown'}>().not.toExtend<Result>()
  expectTypeOf<{available: string; empty: string}>().not.toExtend<Record<Result['status'], string>>()
})
