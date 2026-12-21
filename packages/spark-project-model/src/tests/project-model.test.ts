import { describe, expect, it, vi } from 'vitest'
import type { ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData } from '../blueprint/project-blueprint-node'
import { ProjectBlueprintNode } from '../blueprint/project-blueprint-node'
import { ProjectWorkspace } from '@spark-appworks/spark-project-model'
import * as ProjectBlueprintApi from '@spark-appworks/spark-project-model'

describe('ProjectBlueprint', () => {
  function createRoot(children: ProjectBlueprintTreeNodeData[]): ProjectBlueprintTreeData { return {nodeId:'homepage_root',parentNodeId:'',projectId:'crm',kind:'module',capability:{name:'CRM'},navigation:{title:'CRM',order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{},children} }

  function createWorkspace(): ProjectWorkspace {
    return new ProjectWorkspace({
      projectId: 'crm',
      blueprint: {},
    })
  }

  it('只为实际生效的项目策划材料变化发出修订，恢复原值不复用原版本', () => {
    const {project} = createWorkspace()
    project.replaceProjectInfo({description: '登记'})
    project.replaceBlueprintTree(createRoot([]))
    project.markBlueprintClean()
    const revision = project.revision
    const material = project.planningMaterialRevision
    const changed = vi.fn()
    project.subscribe(changed)
    project.replaceProjectInfo({description: '登记', name: '工单'})
    expect(changed).not.toHaveBeenCalled()
    project.replaceProjectInfo({description: '办理'})
    project.replaceProjectInfo({description: '登记'})
    expect(project.revision).toBe(revision + 2)
    expect(project.planningMaterialRevision).toBe(material + 2)
    expect(changed).toHaveBeenCalledTimes(2)
    expect(project.blueprintDirty).toBe(false)
    project.replaceBlueprintTree({...createRoot([]), capability: {name: '工单', description: '根需求'},
      source: {planningAttachmentRef: 'root.docx'}})
    changed.mockClear()
    project.replaceProjectInfo({description: '备用', planningAttachmentRef: 'fallback.docx'})
    expect(project.readProjectPlanningInput()).toEqual({requirement: '根需求', planningAttachmentRef: 'root.docx'})
    expect(changed).not.toHaveBeenCalled()
    expect(project.planningMaterialRevision).toBe(material + 2)
  })

  it('调用变更只失效目标审查，路径材料变更同时失效子页审查', () => {
    const {project} = createWorkspace()
    const original = node('orders')
    const models = [{metaName: 'Order'}, {metaName: 'Line'}, {metaName: 'Line'}]
    original.dataSpace = {scenarioId: 'sales', models}
    project.replaceBlueprintTree(createRoot([original]))
    const target = project.findNodeById('orders')!
    const matches = target.captureInvocation()
    const page = target.capturePlanningSource('target')
    const ancestor = target.capturePlanningSource('ancestor')
    const reordered = {...original, dataSpace: {scenarioId: 'sales', models: [...models].reverse()}}
    target.rebindBlueprintNode(reordered, target.pid, [])
    expect(page()).toBe(true)
    expect(matches(reordered)).toBe(true)
    const fewer = {...original, dataSpace: {scenarioId: 'sales', models: models.slice(0, 2)}}
    target.applyBlueprintPatch(fewer)
    expect(matches(fewer)).toBe(false)
    target.applyBlueprintPatch(original)
    expect(page()).toBe(false)
    expect(ancestor()).toBe(true)
    expect(matches(target.toNodeData())).toBe(true)
    const fresh = target.capturePlanningSource('target')
    target.rebindBlueprintNode(original, 'other', [])
    target.rebindBlueprintNode(original, original.parentNodeId, [])
    expect(fresh()).toBe(false)
    expect(ancestor()).toBe(false)
  })

  it('按节点交付各自的逻辑场景，策划材料不带物理模型与原记录', () => {
    const {project} = createWorkspace()
    const ids = ['orders', 'dispatch']
    project.replaceBlueprintTree(createRoot(ids.map(nodeId => ({
      nodeId, projectId: 'crm', parentNodeId: 'homepage_root', kind: 'page', capability: {name: '工单'},
      dataSpace: {scenarioId: `${nodeId}-space`, models: [{metaName: 'private-table'}]},
      source: {memo: 'private-row'},
    }))))
    const inputs = project.readBlueprintPlanningInputs()
    expect(inputs.map(node => node.scenarioId)).toEqual([undefined, 'orders-space', 'dispatch-space'])
    expect(project.readBlueprintNodePlanningInput('orders')).toEqual(inputs[1])
    expect(JSON.stringify(inputs)).not.toMatch(/private-table|private-row/)
  })

  it('does not expose a ProjectWorkspace-owned page file loading path',()=>{
    expect(ProjectWorkspace.prototype).not.toHaveProperty('selectPage')
    expect(ProjectWorkspace.prototype).not.toHaveProperty('loadPageTool')
    expect(ProjectWorkspace.prototype).not.toHaveProperty('ensureActivePageFilesLoaded')
    expect(ProjectWorkspace.prototype).not.toHaveProperty('loadPageFile')
  })

  it('constructs a ProjectBlueprint root distinct from nodes and tools',()=>{ const workspace=createWorkspace(); expect(workspace.project).toBeInstanceOf(ProjectBlueprintApi.ProjectBlueprint); expect(workspace.project.openPageDesign('orders')).not.toBeInstanceOf(ProjectBlueprintNode) })
  it('does not expose raw blueprint gateway loading from ProjectWorkspace', () => {
    const workspace = createWorkspace()
    expect({
      loadBlueprint: Reflect.get(workspace, 'loadBlueprint'),
      previewBlueprintRemote: Reflect.get(workspace, 'previewBlueprintRemote'),
      probeLink: typeof Reflect.get(workspace, 'probeLink'),
    }).toEqual({ loadBlueprint: undefined, previewBlueprintRemote: undefined, probeLink: 'function' })
  })
  it('retains the platform probeLink command', async () => {
    const probeLink = vi.fn(async () => ({ embeddable: true, reason: 'allowed' }))
    const workspace = new ProjectWorkspace({ projectId: 'crm', blueprint: { probeLink } })
    await expect(workspace.probeLink('https://example.test')).resolves.toEqual({ embeddable: true, reason: 'allowed' })
    expect(probeLink).toHaveBeenCalledWith('https://example.test')
  })
  it('keeps one shared read-only tool projection and distinct formal node identities across reloads',()=>{const workspace=createWorkspace();const a=node('a'),b=node('b');a.navigation!.target='cfg:shared';b.navigation!.target='cfg:shared';a.dataSpace={scenarioId:'s-a',models:[]};b.dataSpace={scenarioId:'s-b',models:[]};workspace.project.replaceBlueprintTree(createRoot([a,b]));const first=workspace.project.findNodeById('a');const tool=workspace.project.openPageDesign('shared');tool.hydrateFileText('script.js','projection');workspace.project.replaceBlueprintTree(createRoot([a,b]));expect(workspace.project.findNodeById('a')).toBe(first);expect(workspace.project.findNodeById('b')?.toNodeData().dataSpace?.scenarioId).toBe('s-b');expect(workspace.project.openPageDesign('shared')).toBe(tool);expect(tool.script.text).toBe('projection');expect(tool.script.isDirty).toBe(false)})
  it.each(['cfg:APP/tool', 'cfg:orders?mode=preview', 'cfg:../orders', 'cfg:%2forders'])('does not resolve a non-single-segment config tool target: %s',target=>{const item=node('a');item.navigation!.target=target;expect(ProjectBlueprintApi.resolvePageNodePageId(item)).toBe('')})
  it('preserves four groups and keeps ability name separate from menu title',()=>{const workspace=createWorkspace();const item=node('a');item.navigation!.title='菜单';item.prototype={htmlDescription:'原型'};item.dataSpace={scenarioId:'scene',models:[{metaName:'Orders'}]};workspace.project.replaceBlueprintTree(createRoot([item]));const model=workspace.project.findNodeById('a')!;expect(model.name).toBe('a');expect(model.title).toBe('菜单');const snap=model.toNodeData();snap.capability.name='changed';expect(model.name).toBe('a');expect(model.toNodeData()).toMatchObject({nodeId:'a',kind:'page',prototype:{htmlDescription:'原型'},dataSpace:{scenarioId:'scene'}});expect(model.toNodeData()).not.toHaveProperty('title')})
  it('edits grouped navigation without changing capability or scenario',()=>{const workspace=createWorkspace();const item=node('a');item.dataSpace={scenarioId:'scene',models:[]};workspace.project.replaceBlueprintTree(createRoot([item]));workspace.project.selectNode('a');const draft=workspace.project.beginBlueprintDraft();draft.node.navigation!.title='new menu';workspace.project.applyBlueprintNodeEdit(draft);expect(workspace.project.findNodeById('a')?.toNodeData()).toMatchObject({capability:{name:'a'},navigation:{title:'new menu'},dataSpace:{scenarioId:'scene'}});expect(workspace.project.blueprintDirty).toBe(true)})
  it.each(['module','page','embedded','service','content'] as const)('completes formal planning kind %s',kind=>{const workspace=createWorkspace();workspace.project.replaceBlueprintTree(createRoot([]));workspace.project.replaceBlueprintChildren([{...node('a'),kind}]);expect(workspace.project.completeProjectPlanning()).toMatchObject({ok:true,blueprintKinds:[kind]})})
  it('rejects unresolved planning kind and duplicate node identities',()=>{const workspace=createWorkspace();workspace.project.replaceBlueprintTree(createRoot([]));workspace.project.replaceBlueprintChildren([{...node('a'),kind:'unknown'}]);expect(workspace.project.completeProjectPlanning()).toMatchObject({ok:false,code:'PROJECT_PLANNING_BLUEPRINT_KIND_UNRESOLVED'});expect(()=>workspace.project.replaceBlueprintTree(createRoot([node('a'),node('a')]))).toThrow('重复')})
  it('同页多节点必须先明确入口，已加载的只读投影不能作为 AI 工作文件',()=>{
    const editor=createWorkspace()
    const first=node('first'),second=node('second')
    first.navigation!.target=second.navigation!.target='cfg:orders'
    editor.project.replaceBlueprintTree(createRoot([first,second]))
    editor.project.openPageDesign('orders')
    editor.project.setActivePage('orders')
    expect(editor.checkPageDesignEntry()).not.toBe(true)
    editor.project.markPageLoadedChanged('orders',true)
    expect(editor.checkPageDesignEntry()).not.toBe(true)
    editor.project.selectNode('second')
    expect(editor.checkPageDesignEntry()).toBe(true)
    expect(editor.checkPageDesignScenario()).toBe(true)
    expect(editor.checkPageDesignScenario('missing')).toBe('当前工作区未装配场景网关')
    expect(editor.completePageDesign()).not.toBe(true)
  })
  it('uses only three tool files',()=>{expect(ProjectBlueprintApi.PAGE_TOOL_FILE_NAMES).toEqual(['rule.json','script.js','style.css']);const tool=createWorkspace().project.openPageDesign('orders');expect(tool).not.toHaveProperty('dataSet');expect(tool).not.toHaveProperty('toNodeData')})
})
function node(id:string):ProjectBlueprintTreeNodeData { return {nodeId:id,parentNodeId:'homepage_root',projectId:'crm',kind:'page',capability:{name:id,description:'需求'},navigation:{title:id,target:`cfg:${id}`,order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{}} }

it.each(['cfg:orders','/__page/orders','vue:orders'])('keeps unresolved %s out of page discovery',async target=>{
  const {buildProjectPageSummaries,resolveProjectPageSurface}=await import('../blueprint/project-blueprint-tree')
  const draft=node('draft'), hidden=node('orders')
  draft.kind='unknown'
  draft.navigation={...draft.navigation!,target}
  hidden.navigation={...hidden.navigation!,publishInMenu:false}
  draft.children=[hidden]
  hidden.parentNodeId=draft.nodeId
  expect(resolveProjectPageSurface(draft)).toBe('none')
  expect(ProjectBlueprintApi.resolvePageNodePageId(draft)).toBe('')
  expect(ProjectBlueprintApi.findPageNodeByPageId([draft],'orders')).toBe(hidden)
  expect(buildProjectPageSummaries([draft]).map(item=>item.nodeId)).toEqual(['orders'])
})
