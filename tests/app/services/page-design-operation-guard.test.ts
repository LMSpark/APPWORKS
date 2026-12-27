import { describe, expect, it, vi } from 'vitest'
import { ProjectWorkspace } from '@spark-appworks/spark-project-model'
import { bindFileResourceAdapter, DataSet } from '@spark-appworks/spark-data'
import fileConfig from '../../../config/pages/application/project-blueprint/pagedata.json'
import { guardPageDesignEditor } from '@/services/page-design/page-design-operation-guard'

function createEditor(): ProjectWorkspace {
  const editor = new ProjectWorkspace({
    projectId: 'demo',
    blueprint: {},
  })
  editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId: 'demo', kind: 'module', capability: { name: 'Root' }, source: {}, children: [] })
  return editor
}

describe('guardPageDesignEditor', () => {
  it('keeps direct persistence outside the editor and its script facade', () => {
    const editor = createEditor()
    const guarded = guardPageDesignEditor(editor, {blueprint: true})
    for (const name of [
      'loadBlueprint', 'previewBlueprintRemote', 'addBlueprintNode', 'deleteNode', 'moveMountedPage',
      'saveProjectLayout', 'saveSelectedBlueprintNode', 'savePageFile', 'saveDirtyPageFiles', 'saveAll',
      'createRemotePageVersion', 'listRemotePageVersions', 'restoreRemotePageVersion', 'deleteRemotePageVersion',
      'restoreScenarioVersion',
    ]) {
      expect(name in editor || name in guarded, name).toBe(false)
    }
  })

  it('always denies raw scenario storage even without an operation restriction', () => {
    const editor = createEditor()
    const guarded = guardPageDesignEditor(editor, undefined)
    expect(guarded.project.projectId).toBe('demo')
    expect(() => guarded.getScenarioViews('S')).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
    expect(() => guarded.loadScenarioViews({scenarioId: 'S'})).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
    expect(() => guarded.saveDirtyScenarioDefinitions()).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
    expect(() => guarded.prepareDirtyScenarioSave()).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
    expect(() => guarded.dispose()).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
  })

  it.each([
    {file: 'script.js', allowed: 'style.css', limits: {script: false}},
    {file: 'style.css', allowed: 'script.js', limits: {style: false}},
    {file: 'rule.json', allowed: 'script.js', limits: {nodeTree: false}},
  ] as const)('uses the same operation domain for tool and project access to $file', ({file, allowed, limits}) => {
    const editor = createEditor()
    const original = editor.project.openPageDesign('orders')
    original.hydrateFileText(file, file === 'rule.json' ? '[]' : 'original')
    original.hydrateFileText(allowed, 'unchanged')
    const {project} = guardPageDesignEditor(editor, limits)
    const page = project.openPageDesign('orders')
    expect(() => page.getFileText(file)).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    expect(() => project.readPageFileText(file, 'orders')).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    expect(() => page.setFileText(file, 'draft')).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    expect(() => project.writePageFile({pageId: 'orders', fileName: file, text: 'draft'})).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    expect(project.readPageFileText(allowed, 'orders')).toBe('unchanged')
    expect(() => page.setFileText(allowed, 'draft')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')
    expect(page.getFileText(allowed)).toBe('unchanged')
    expect(() => page.hydrateFileText(allowed, 'replacement')).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
  })

  it('把已捕获的旧运行作用域应用到先前取得的编辑器代理',()=>{
    const editor=createEditor()
    let current=true
    const guarded=guardPageDesignEditor(editor,undefined,()=>{if(!current)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI run owner lease changed')})
    const page=guarded.project.openPageDesign('orders')
    current=false
    expect(()=>page.setFileText('script.js','stale edit')).toThrow('PAGE_TOOL_FILE_VIEW_STALE')
  })

  it.each([true, false])('only stages the edited rule in a current run (current=%s)', async current => {
    const editor = createEditor()
    const page = editor.project.openPageDesign('orders')
    const config = fileConfig.tables.ProjectToolFile
    const dataSet = DataSet.fromJson({scenarioId: fileConfig.scenarioId, tables: {ProjectToolFile: config}})
    const view = dataSet.getView('ProjectToolFile')!
    const fields = {pageId: 'orders', fileName: 'rule.json', versionId: ''}
    view.queryContext = {appId: 'demo', ...fields}
    const write = vi.fn(async () => {})
    bindFileResourceAdapter(view, {
      resourceId: config.resourceId, contentField: 'text', target: () => ({key: 'file', fields}),
      transport: {read: async () => ({text: '[]', revision: '1'}), write, remove: async () => {}, isUnknown: () => false},
    })
    try {
      await view.refresh()
      page.bindFileDataView('rule.json', view)
      let active = true
      const guarded = guardPageDesignEditor(editor, {nodeTree: true}, () => {
        if (!active) throw Error('PAGE_TOOL_FILE_VIEW_STALE')
      })
      const editing = guarded.project.openPageDesign('orders').editNodeTree(async tree => {
        tree.replaceRoot({type: 'spark-page', id: 'spark-page-root', children: [{type: 'r-text', id: 'line'}]})
        await Promise.resolve()
        active = current
      })
      if (current) {
        await editing
        expect(page.getFileText('rule.json')).toContain('"line"')
      } else {
        await expect(editing).rejects.toThrow('PAGE_TOOL_FILE_VIEW_STALE')
        expect(page.getFileText('rule.json')).toBe('[]')
      }
      expect(view.hasEditingChanges()).toBe(current)
      expect(write).not.toHaveBeenCalled()
    } finally {
      dataSet.destroy()
      editor.dispose()
    }
  })

  it('blocks nodeTree access and scenario loading when their domains are closed', async () => {
    const guarded = guardPageDesignEditor(createEditor(), { nodeTree: false, dataSet: false })
    const page = guarded.project.openPageDesign('orders')
    expect(() => page.nodeTree).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    await expect(Promise.resolve().then(() => guarded.loadScenarioDefinitions({ scenarioId: 'S' }))).rejects.toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
  })

  it('blocks blueprint mutation and keeps private-field methods working through the facade', () => {
    const guarded = guardPageDesignEditor(createEditor(), { blueprint: false })
    expect(() => guarded.project.replaceBlueprintChildren([])).toThrow('PAGE_DESIGN_OPERATION_FORBIDDEN')
    expect(guarded.project.projectId).toBe('demo')
    expect(guarded.project.readPlanningProjection()).toEqual([])
  })
})
