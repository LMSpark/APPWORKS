import {createBlueprintRuntimeDataSet} from '../../dev/dev-state-page-file-closed-loop.fixtures'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createAppAgentWorkflowRuntimeBindings } from '@/services/ai/agent-workflow-bindings'
import { createAgentWorkflowDefinitionFromDesign } from '@/services/workflow-design-definition'
import { createScopedPlanningFacade, evaluateProjectPlanningToolGate, requirePlanningAttachments, resolveProjectPlanningDomainRoot, validPlanningAttachment } from '@/services/project-planning/project-planning-agent-workflow-binding'
import { captureBlueprintReceipt, ProjectWorkspace, type ProjectBlueprintReplacementPlan } from '@spark-appworks/spark-project-model'
import type { ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData } from '@spark-appworks/spark-project-model'
import { decodeProjectBlueprintRows } from '@spark-appworks/spark-project-model'

async function acceptReviewedChanges({commands}: Pick<ProjectBlueprintReplacementPlan, 'commands'>) {
  return {decisions:commands.map(command => ({command, decision:'accept' as const}))}
}

describe('projectPlanning formal node input', () => {
  it.each(['update', 'create', 'cancel', 'missing', 'stale', 'decline'])('原视图只提交逐项采纳的节点，新工作区重开核原键 %s', async mode => {
    const projectId = 'APP-A', editor = new ProjectWorkspace({projectId, blueprint:{}})
    const rows = createBlueprintRuntimeDataSet(projectId).snapshotRows()
    const createOwner = () => {
      const fixture = createBlueprintRuntimeDataSet(projectId, undefined, {sharedRows:rows,addAllowed:true,childAllowed:true})
      return {fixture, owner:new BlueprintWorkspaceDataView(fixture.dataSet, projectId, () => undefined)}
    }
    const {fixture, owner} = createOwner()
    await owner.loadProjectTree()
    const tree = owner.treeProjection()
    editor.project.replaceBlueprintTree(tree)
    editor.project.markBlueprintClean('root')
    const receipt = vi.fn(), begin = vi.fn(() => true)
    const binding = { getProjectPlanningEditor:() => editor, blueprintDataView:owner, onBlueprintReceipt:receipt,
      tryBeginDataViewBlueprintWrite:begin }
    const facade = resolveProjectPlanningDomainRoot(mode === 'missing' ? binding : {
      ...binding, reviewBlueprintChanges:async ({commands}) => {
        expect(commands.map(item => item.nodeId)).toEqual(['new-a','new-b','CHILD-A'])
        if (mode === 'cancel') return 'cancel'
        if (mode === 'stale') rows[1]!['memo'] = '人工版'
        return { decisions:commands.map(command => ({command,
          decision:(mode === 'create' ? command.nodeId === 'new-b' : mode !== 'decline' && command.kind === 'update') ? 'accept' : 'reject'})),
          confirm:async selected => {
            if (mode === 'stale') await owner.loadProjectTree()
            expect(selected).toHaveLength(1)
            return 'submit'
          } }
      },
    }, {moduleInstanceId:projectId})
    const child = tree.children[0]!
    const append = (nodeId:string,order:number) => ({
      nodeId, parentNodeId:tree.nodeId, projectId, kind:'page' as const, capability:{name:'新增'},
      navigation:{title:'新增',order,publishInMenu:false,showChildren:false,beginGroup:false}, source:{},
    })
    const pending = facade.replaceBlueprintChildren({children:[
      {...child,capability:{...child.capability,description:'新说明'}}, append('new-a',1), append('new-b',2),
    ]})
    if (mode !== 'create' && mode !== 'update') {
      await expect(pending).rejects.toThrow(mode === 'stale' ? '蓝图状态已变化' : '未采纳')
      expect(begin).not.toHaveBeenCalled()
      expect(receipt).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      return
    }
    await pending
    expect(fixture.readWriteCount()).toBe(1)
    const created = mode === 'create'
    expect(begin).toHaveBeenCalledWith(projectId, [expect.objectContaining({
      kind:mode,nodeId:created ? 'new-b' : 'CHILD-A',siblingIndex:created ? 1 : 0,
    })])
    expect(receipt).toHaveBeenCalledWith({projectId,state:'confirmed',source:'direct',
      createdNodeIds:created ? ['new-b'] : [],updatedNodeIds:created ? [] : ['CHILD-A']})
    const reopened = createOwner().owner
    await reopened.loadProjectTree()
    for (const current of [editor.project.blueprintTree, reopened.treeProjection()]) {
      expect(current.children.map(item => item.nodeId)).toEqual(created ? ['CHILD-A','new-b'] : ['CHILD-A'])
      expect(current.children[0]?.capability.description ?? '').toBe(created ? '' : '新说明')
      if (created) expect(current.children[1]?.navigation?.order).toBe(2)
    }
  })

  it.each(['模块修订','上下一起改','插入','同批','多个更新','纯排序','单行越位','双方无改序','拒改','拒增','拒排序','旧值变化','旧子页换父'])(
    '在已有模块下采纳与重开，精确核对提交范围 %s', async mode => {
      const projectId = 'APP-A', editor = new ProjectWorkspace({projectId, blueprint:{}})
      const rows = createBlueprintRuntimeDataSet(projectId).snapshotRows()
      const root = rows[0]!, page = rows[1]!
      const group = {...page,rowid:'GROUP',conType:root['conType'],name:'业务','FunName':'业务入口',memo:'旧说明',FunOrderValue:10}
      rows.splice(1,0,group,{...group,rowid:'NEXT',name:'其他',FunOrderValue:20})
      page['prowid']='GROUP'
      page['FunOrderValue']=10
      const open = () => {
        const fixture = createBlueprintRuntimeDataSet(projectId,undefined,{sharedRows:rows,addAllowed:true,
          childAllowed:mode!=='拒增',readonlyFields:mode==='拒改'?['memo']:mode==='拒排序'?['FunOrderValue']:[]})
        return {fixture,owner:new BlueprintWorkspaceDataView(fixture.dataSet,projectId,()=>undefined)}
      }
      const {owner,fixture}=open()
      await owner.loadProjectTree()
      const tree=owner.treeProjection(), [module, next]=tree.children
      if(!module?.navigation||!next?.navigation||!module.children?.[0]) throw Error('模块或原页面缺失')
      const child=module.children[0]
      const receipt=vi.fn(), begin=vi.fn(()=>true)
      const facade=resolveProjectPlanningDomainRoot({
        getProjectPlanningEditor:()=>editor,blueprintDataView:owner,onBlueprintReceipt:receipt,tryBeginDataViewBlueprintWrite:begin,
        reviewBlueprintChanges:async input=>{
          if(mode==='旧值变化') group.memo='他人已改'
          if(mode==='旧子页换父') page['prowid']='NEXT'
          return acceptReviewedChanges(input)
        },
      },{moduleInstanceId:projectId})
      const position=['纯排序','单行越位','拒排序','双方无改序'].includes(mode)
      const create=!position&&!['模块修订','上下一起改'].includes(mode)
      const edit=!position&&mode!=='插入'
      const editPage=['上下一起改','多个更新','旧子页换父'].includes(mode)
      const first={...module,capability:{...module.capability,...(edit?{description:'人工复核'}:{})},children:[
        ...(create?[{nodeId:'INSERT',parentNodeId:module.nodeId,projectId,kind:'page' as const,capability:{name:'首项'},
          navigation:{title:'首项',order:5,publishInMenu:false,showChildren:false,beginGroup:false},source:{}}]:[]),
        editPage?{...child,capability:{...child.capability,name:'已改'}}:child,
      ]}
      const target=position?[
        {...next,navigation:{...next.navigation,order:mode==='双方无改序'?20:5}},
        {...module,navigation:{...module.navigation,order:mode==='纯排序'?30:10}},
      ]:[first,next]
      const outcome=facade.replaceBlueprintChildren({children:target})
      if (['双方无改序','拒改','拒增','拒排序','旧值变化','旧子页换父'].includes(mode)) {
        const reason = mode==='双方无改序'?/兄弟顺序/:mode.startsWith('拒')?/不允许|权限/:/原值已变化|身份不可核验/
        await expect(outcome).rejects.toThrow(reason)
        expect(fixture.save).not.toHaveBeenCalled()
        expect(receipt).not.toHaveBeenCalled()
        expect(owner.hasPendingChildCreate).toBe(false)
        expect(owner.dirty).toBe(false)
        expect(rows).toHaveLength(4)
        if(mode==='旧值变化')expect(group.memo).toBe('他人已改')
        return
      }
      await outcome
      expect(fixture.readWriteCount()).toBe(1)
      expect(begin).toHaveBeenCalledOnce()
      const changed=position?(mode==='纯排序'?['GROUP','NEXT']:['NEXT']):editPage?['CHILD-A','GROUP']:edit?['GROUP']:[]
      const batch=fixture.save.mock.calls[0]?.[0]?.changes[0]?.changes
      expect(batch?.changed?.map(row=>row['rowid']).sort()??[]).toEqual(changed)
      expect(batch?.added?.map(row=>row['rowid'])??[]).toEqual(create?['INSERT']:[])
      expect(receipt).toHaveBeenCalledWith(expect.objectContaining({state:'confirmed',createdNodeIds:create?['INSERT']:[]}))
      const reopened=open().owner
      await reopened.loadProjectTree()
      for(const original of [editor.project.blueprintTree,reopened.treeProjection()]){
        expect(original.children.map(n=>n.nodeId)).toEqual(position?['NEXT','GROUP']:['GROUP','NEXT'])
        const current=original.children.find(n=>n.nodeId==='GROUP')
        expect(current?.capability.description).toBe(edit?'人工复核':'旧说明')
        expect(current?.navigation?.title).toBe('业务入口')
        expect(current?.children?.map(n=>n.nodeId)).toEqual(create?['INSERT','CHILD-A']:['CHILD-A'])
        expect(current?.children?.at(-1)?.capability.name).toBe(editPage?'已改':'Child')
      }
    },
  )

  it.each(['unchanged', 'parentChanged', 'dirty', 'foreign', 'duplicate', 'order', 'parent'])('checks mixed creates and updates before staging (%s)', async mode => {
    const projectId='APP-A'
    const existing={nodeId:'existing',parentNodeId:'root',projectId,kind:'page' as const,capability:{name:'Existing'},navigation:{order:0,title:'Existing',publishInMenu:false,showChildren:false,beginGroup:false},source:{rowid:'existing',SysId:projectId,prowid:'root',name:'Existing',memo:'',conType:'Navitem',FunOrderValue:'0'}}
    const root={nodeId:'root',parentNodeId:'',projectId,kind:'module' as const,capability:{name:'Root'},source:{},children:[existing]}
    const editor=new ProjectWorkspace({projectId,blueprint:{}})
    editor.project.replaceBlueprintTree(root);editor.project.markBlueprintClean('root')
    let readback:ProjectBlueprintTreeData=root
    const quota = vi.fn(() => true)
    const saveMixedNodes=vi.fn(async(creates:readonly {nodeId:string;parentNodeId:string;fields:Record<string,unknown>}[],_updates:readonly {nodeId:string;capability:{name:string;description?:string};source:Record<string,unknown>}[], review: {beforeStage: () => void; afterCreate: () => void})=>{
      if (mode === 'parentChanged') readback = {...root, capability: {name: 'New parent title'}}
      if (mode === 'dirty') owner.dirty = true
      review.beforeStage()
      review.afterCreate()
      const create=creates[0]!
      readback={...root,children:[{...existing,capability:{name:'Existing revised',description:'Updated memo'},source:{...existing.source,name:'Existing revised',memo:'Updated memo'}},
        ...(mode === 'duplicate' ? [existing] : []),
        {nodeId:create.nodeId,parentNodeId:create.parentNodeId,projectId,kind:'page',capability:{name:'Created'},navigation:{order:1,title:'Created',publishInMenu:false,showChildren:false,beginGroup:false},source:{...create.fields,rowid:create.nodeId,SysId:mode === 'foreign' ? 'APP-B' : projectId,prowid:create.parentNodeId}}]}
      if (mode === 'order') readback = {...readback, children:[...readback.children].reverse()}
      if (mode === 'parent') readback = {...readback, children:readback.children.map(node=>node.nodeId==='existing'?{...node,parentNodeId:create.nodeId}:node)}
    })
    const owner={projectId,hasTreeProjection:true,dirty:false,hasPendingChildCreate:false,hasUnconfirmedSave:false,hasPendingBlueprintCommand:false,
      treeProjection:()=>readback,hasOutput:()=>true,addAndUpdateChildNodes:saveMixedNodes}
    const facade=resolveProjectPlanningDomainRoot({getProjectPlanningEditor:()=>editor,reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never,tryBeginDataViewBlueprintWrite:quota},{moduleInstanceId:projectId} as never)
    const updated={...existing,capability:{name:'Existing revised',description:'Updated memo'}}
    const created={nodeId:'created',parentNodeId:'root',projectId,kind:'page' as const,capability:{name:'Created'},navigation:{order:1,title:'Created',publishInMenu:false,showChildren:false,beginGroup:false},source:{}}

    if (mode === 'foreign' || mode === 'duplicate' || mode === 'order' || mode === 'parent') {
      await expect(facade.replaceBlueprintChildren({children:[updated,created]})).rejects.toThrow(mode === 'duplicate' ? '回读节点身份' : mode === 'order' ? '回读树结构' : '回读来源身份不一致')
      expect(saveMixedNodes).toHaveBeenCalledOnce()
      expect(editor.project.blueprintTree.children[0]?.capability.name).toBe('Existing')
      return
    }
    if (mode !== 'unchanged') {
      await expect(facade.replaceBlueprintChildren({children:[updated,created]})).rejects.toThrow('蓝图状态已变化')
      expect(quota).not.toHaveBeenCalled()
      expect(readback.children).toHaveLength(1)
      return
    }
    const result=await Promise.resolve(facade.replaceBlueprintChildren({children:[updated,created]}))
    expect(quota).toHaveBeenCalledOnce()

    expect(saveMixedNodes).toHaveBeenCalledOnce()
    expect(saveMixedNodes.mock.calls[0]?.[0]).toMatchObject([{nodeId:'created',parentNodeId:'root'}])
    expect(saveMixedNodes.mock.calls[0]?.[1]).toHaveLength(1)
    expect(saveMixedNodes.mock.calls[0]?.[1][0]).toMatchObject({ expectedUpdate: { fields: { name: 'Existing revised', memo: 'Updated memo' } } })
    expect(result.children.map(node=>node.nodeId)).toEqual(['existing','created'])
    expect(result.children[0]?.source).toMatchObject({name:'Existing revised',memo:'Updated memo'})
  })

  it.each(['clean', 'dirty', 'wrongParent'])('rechecks a leaf move and sibling ordering after refresh (%s)', async mode => {
    const projectId='APP-A'
    const node=(nodeId:string,parentNodeId:string,kind:'module'|'page',order:number,children?:ProjectBlueprintTreeData['children'])=>({
      nodeId,parentNodeId,projectId,kind,capability:{name:nodeId},navigation:{title:nodeId,order,publishInMenu:false,showChildren:false,beginGroup:false},
      source:{rowid:nodeId,SysId:projectId,prowid:parentNodeId,FunOrderValue:String(order),name:nodeId,FunName:nodeId,conType:kind},...(children===undefined?{}:{children}),
    })
    const moving=node('moving','parent-a','page',0),sourceSibling=node('source-sibling','parent-a','page',1)
    const destinationSibling=node('destination-sibling','parent-b','page',0)
    const parentA=node('parent-a','root','module',0,[moving,sourceSibling]),parentB=node('parent-b','root','module',1,[destinationSibling])
    const root=node('root','','module',0,[parentA,parentB]) as ProjectBlueprintTreeData
    const editor=new ProjectWorkspace({projectId,blueprint:{}})
    editor.project.replaceBlueprintTree(root);editor.project.markBlueprintClean('root')
    const expectedMoving={...moving,parentNodeId:'parent-b',navigation:{...moving.navigation,order:0}}
    const expectedSourceSibling={...sourceSibling,navigation:{...sourceSibling.navigation,order:0}}
    const expectedDestinationSibling={...destinationSibling,navigation:{...destinationSibling.navigation,order:1}}
    const expectedTree={...root,children:[{...parentA,children:[expectedSourceSibling]},{...parentB,children:[expectedMoving,expectedDestinationSibling]}]}
    let readback=root as ProjectBlueprintTreeData
    const applyLeafMoveBatch=vi.fn(async(options:{beforeTree:ProjectBlueprintTreeData;commands:readonly {nodeId:string;parentNodeId:string;previousParentNodeId?:string;kind:string;siblingIndex:number;fields:Readonly<Record<string,unknown>>}[];expectedTree:ProjectBlueprintTreeData;beforeStage?:()=>boolean})=>{
      const {commands,expectedTree,beforeStage}=options
      readback = structuredClone(root)
      owner.dirty = mode === 'dirty'
      if(beforeStage&&!beforeStage())throw new Error('write quota denied')
      const byId=new Map(commands.map(command=>[command.nodeId,command.fields]))
      const apply=(current:ProjectBlueprintTreeNodeData):ProjectBlueprintTreeNodeData=>({...current,...(current.children===undefined?{}:{children:current.children.map(apply)}),...(byId.get(current.nodeId)===undefined?{}:{source:{...current.source,...byId.get(current.nodeId)}})})
      const applyRoot=(current:ProjectBlueprintTreeData):ProjectBlueprintTreeData=>apply(current) as ProjectBlueprintTreeData
      readback=applyRoot(expectedTree)
      if (mode === 'wrongParent') {
        const row = readback.children[1]?.children?.[0]
        if (!row) throw Error('缺少移动目标')
        row.source['prowid'] = 'unrelated'
      }
    })
    const owner={projectId,hasTreeProjection:true,dirty:false,hasPendingChildCreate:false,hasUnconfirmedSave:false,hasPendingBlueprintCommand:false,
      treeProjection:()=>readback,hasOutput:()=>true,applyLeafMoveBatch}
    const quota=vi.fn(()=>true)
    const facade=resolveProjectPlanningDomainRoot({getProjectPlanningEditor:()=>editor,reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never,tryBeginDataViewBlueprintWrite:quota},{moduleInstanceId:projectId} as never)

    if (mode === 'wrongParent') {
      await expect(facade.replaceBlueprintChildren({children:expectedTree.children})).rejects.toThrow('回读来源身份不一致')
      expect(applyLeafMoveBatch).toHaveBeenCalledOnce()
      return
    }
    if (mode === 'dirty') {
      await expect(facade.replaceBlueprintChildren({children:expectedTree.children})).rejects.toThrow('蓝图状态已变化')
      expect(quota).not.toHaveBeenCalled()
      expect(readback).toEqual(root)
      return
    }
    const result=await Promise.resolve(facade.replaceBlueprintChildren({children:expectedTree.children}))

    expect(applyLeafMoveBatch).toHaveBeenCalledOnce()
    const commands=applyLeafMoveBatch.mock.calls[0]?.[0].commands
    expect(commands?.map(command=>[command.kind,command.nodeId,Object.keys(command.fields)])).toEqual([
      ['reorder','source-sibling',['FunOrderValue']],['move','moving',['prowid']],['reorder','destination-sibling',['FunOrderValue']],
    ])
    expect(quota).toHaveBeenCalledOnce()
    expect(result.children[1]?.children?.map(child=>child.nodeId)).toEqual(['moving','destination-sibling'])
    expect(result.children[0]?.children?.[0]?.source['FunOrderValue']).toBe(0)
  })

  it.each(['clean', 'changed', 'wrongKey'])('checks two leaf updates before staging and verifies both readbacks (%s)', async mode => {
    const projectId='APP-A'
    const first={nodeId:'first',parentNodeId:'root',projectId,kind:'page' as const,capability:{name:'First'},source:{rowid:'first',SysId:projectId,prowid:'root',name:'First',memo:'',conType:'Navitem'}}
    const second={nodeId:'second',parentNodeId:'root',projectId,kind:'page' as const,capability:{name:'Second'},source:{rowid:'second',SysId:projectId,prowid:'root',name:'Second',memo:'',conType:'Navitem'}}
    const root={nodeId:'root',parentNodeId:'',projectId,kind:'module' as const,capability:{name:'Root'},source:{},children:[first,second]}
    const editor=new ProjectWorkspace({projectId,blueprint:{}})
    editor.project.replaceBlueprintTree(root);editor.project.markBlueprintClean('root')
    let readback=root
    const owner={projectId,hasTreeProjection:true,dirty:false,hasPendingChildCreate:false,hasUnconfirmedSave:false,hasPendingBlueprintCommand:false,
      treeProjection:()=>readback,hasOutput:()=>true,load:vi.fn(async()=>{}),
      updateNodeDataBatch:vi.fn((prepared:readonly {node:typeof first}[])=>{readback={...root,children:prepared.map(({node})=>({...node,source:{...node.source,name:node.capability.name,memo:String(('description' in node.capability?node.capability.description:undefined)??'')}}))}}),
      saveNodes:vi.fn(async()=>{}),preflightNodeDataBatch:vi.fn(async(updates:readonly typeof first[])=>updates.map((node,index)=>({nodeId:node.nodeId,key:node.nodeId,patch:{memo:`updated ${index+1}`},node})))}
    const facade=resolveProjectPlanningDomainRoot({getProjectPlanningEditor:()=>editor,reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never},{moduleInstanceId:projectId} as never)
    const requested=[{...first,capability:{name:'First revised',description:'one'}},{...second,capability:{name:'Second revised',description:'two'}}]
    if (mode === 'wrongKey') {
      owner.saveNodes.mockImplementationOnce(async () => {readback.children[1]!.source.rowid = 'first'})
      await expect(facade.replaceBlueprintChildren({children:requested})).rejects.toThrow('回读来源身份不一致')
      expect(owner.saveNodes).toHaveBeenCalledOnce()
      expect(editor.project.blueprintTree.children[1]?.capability.name).toBe('Second')
      return
    }
    if (mode === 'changed') {
      owner.preflightNodeDataBatch.mockImplementationOnce(async updates => {
        second.source.prowid = 'another-parent'
        return updates.map(node => ({nodeId: node.nodeId, key: node.nodeId, patch: {memo: 'updated'}, node}))
      })
      await expect(facade.replaceBlueprintChildren({children:requested})).rejects.toThrow('蓝图状态已变化')
      expect(owner.updateNodeDataBatch).not.toHaveBeenCalled()
      expect(owner.saveNodes).not.toHaveBeenCalled()
      return
    }
    const result=await Promise.resolve(facade.replaceBlueprintChildren({children:requested}))
    expect(owner.preflightNodeDataBatch).toHaveBeenCalledOnce()
    expect(owner.preflightNodeDataBatch.mock.calls[0]?.[0]).toMatchObject([
      { expectedUpdate: { name: 'First', fields: { name: 'First revised', memo: 'one' } } },
      { expectedUpdate: { name: 'Second', fields: { name: 'Second revised', memo: 'two' } } },
    ])
    expect(owner.updateNodeDataBatch).toHaveBeenCalledOnce()
    expect(owner.saveNodes).toHaveBeenCalledOnce()
    expect(result.children.map(node=>[node.nodeId,node.capability.name,node.source['memo']])).toEqual([['first','First revised','one'],['second','Second revised','two']])
  })

  it('keeps replaceBlueprintChildren in the formal action guide after async DataView adaptation', () => {
    const shard = JSON.parse(readFileSync('generated/dts-class-model/files/src/services/project-planning/project-planning-agent-workflow-binding.ts.json', 'utf8')) as {
      $defs?: Record<string, { properties?: Record<string, unknown>; $defs?: Record<string, unknown> }>
    }
    const facade = shard.$defs?.['ProjectPlanningBlueprintFacade']

    expect(facade?.properties).toHaveProperty('replaceBlueprintChildren')
    const model: unknown = JSON.parse(readFileSync('generated/dts-class-model/files/packages/spark-project-model/src/project/project-blueprint.ts.json', 'utf8'))
    expect(model).toMatchObject({$defs: {ProjectBlueprint: {$defs: {
      'method.replaceBlueprintChildren.params': {required: ['input']},
      'method.readBlueprintNodePlanningInput.params': {required: ['nodeId']},
    }}}})
    expect(model).not.toHaveProperty(['$defs', 'ProjectBlueprint', '$defs', 'method.completeProjectPlanning.params', 'required'])
  })

  it.each(['planned', 'unrelated'])('checks the added leaf against its source key %s', async sourceKey => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({
      projectId,
      blueprint: {},
    })
    editor.project.replaceBlueprintTree({
      nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {},
      children: [{ nodeId: 'existing', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Existing' }, source: {} }],
    })
    editor.project.markBlueprintClean('root')
    let readback = editor.project.blueprintTree
    const addChildNode = vi.fn(async (parentId: string, fields: Record<string, unknown>, target: {nodeId:string; beforeStage:()=>void}) => {
      target.beforeStage()
      const id = target.nodeId
      readback = { ...readback, children: [...readback.children, { nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Planned' }, source: { ...fields, rowid: sourceKey, prowid: parentId, SysId: projectId } }] }
      return id ?? 'owner-id'
    })
    const owner = {
      projectId,
      hasTreeProjection: true,
      dirty: false,
      treeProjection: () => readback,
      addChildNode,
      view: { queryColumns: [{ name: 'name' }, { name: 'conType' }, { name: 'FunName' }, { name: 'FunOrderValue' }] },
      hasOutput: (field: string) => ['name', 'conType', 'FunName', 'FunOrderValue', 'prowid'].includes(field),
    }
    let completionSnapshot: { projectId: string; result: ReturnType<NonNullable<Parameters<typeof resolveProjectPlanningDomainRoot>[0]['getDataViewCompletionResult']>> } | undefined
    const getCompletion = (id: string) => completionSnapshot?.projectId === id ? completionSnapshot.result : undefined
    const onCompletion = (id: string, result: NonNullable<ReturnType<typeof getCompletion>>) => { completionSnapshot = { projectId: id, result } }
    const binding = { getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never, getDataViewCompletionResult: getCompletion, onDataViewCompletionConfirmed: onCompletion }
    const planningRoot = resolveProjectPlanningDomainRoot(binding, { moduleInstanceId: projectId } as never)

    const pending = Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [
      ...readback.children,
      { nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Planned' }, source: {} },
    ] }))

    if (sourceKey !== 'planned') {
      await expect(pending).rejects.toThrow('回读来源身份不一致')
      expect(addChildNode).toHaveBeenCalledOnce()
      expect(completionSnapshot).toBeUndefined()
      return
    }
    const result = await pending
    expect(addChildNode).toHaveBeenCalledOnce()
    expect(addChildNode).toHaveBeenCalledWith('root', expect.objectContaining({ name: 'Planned', conType: 'Navitem' }), expect.objectContaining({nodeId:'planned', beforeStage:expect.any(Function)}))
    expect(result.children.map(child => child.nodeId)).toEqual(['existing', 'planned'])
    expect(editor.project.blueprintDirty).toBe(false)
    const agentCompleteFacade = resolveProjectPlanningDomainRoot(binding, { moduleInstanceId: projectId } as never)
    expect(agentCompleteFacade.completeProjectPlanning()).toMatchObject({ ok: true, completed: true })

    const nextRunFacade = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor }, { moduleInstanceId: projectId } as never)
    expect(nextRunFacade.completeProjectPlanning()).toMatchObject({ ok: false, code: 'PROJECT_PLANNING_BLUEPRINT_NOT_WRITTEN' })
    const otherProject = new ProjectWorkspace({ projectId: 'APP-B', blueprint: {} })
    otherProject.project.replaceBlueprintTree({ nodeId: 'root-b', parentNodeId: '', projectId: 'APP-B', kind: 'module', capability: { name: 'Root B' }, source: {}, children: [{ nodeId: 'b-node', parentNodeId: 'root-b', projectId: 'APP-B', kind: 'page', capability: { name: 'B' }, source: {} }] })
    otherProject.project.markBlueprintClean('root')
    const otherProjectFacade = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => otherProject, getDataViewCompletionResult: getCompletion }, { moduleInstanceId: 'APP-B' } as never)
    expect(otherProjectFacade.completeProjectPlanning()).toMatchObject({ ok: false, code: 'PROJECT_PLANNING_BLUEPRINT_NOT_WRITTEN' })
  })

  it.each(['draft','diff','later','unknown','clean'])('单节点采纳核原批准范围及回执，原批回执与现值分开通知 %s',async mode=>{
    const rows=createBlueprintRuntimeDataSet('APP-A').snapshotRows()
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{sharedRows:rows},mode==='unknown')
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'APP-A',()=>undefined)
    await owner.loadProjectTree()
    await owner.load('CHILD-A')
    const onConfirmed=vi.fn()
    const commands=[{kind:'update',nodeId:'CHILD-A',parentNodeId:'ROOT-A',fields:{memo:'采纳'}}] as const
    owner.view.updateEditingValue('CHILD-A','memo',mode==='diff'?'手改':'采纳')
    const receipt=captureBlueprintReceipt({projectId:'APP-A',view:owner.view,commands,receive:onConfirmed})
    const send=()=>owner.saveNodes(['CHILD-A'],{commands,receipt})
    const child=rows.find(row=>row['rowid']==='CHILD-A')!
    if(mode==='draft')child['memo']='并发修改'
    if(mode==='draft'||mode==='diff'){
      await expect(send()).rejects.toThrow(mode==='diff'?'采纳':'原值')
      if(mode==='draft'){
        await expect(owner.save()).rejects.toThrow('原值')
        await expect(owner.saveSelectedNode()).rejects.toThrow('原值')
      }
      expect(fixture.readWriteCount()).toBe(0)
      expect(owner.view.getEditingRow('CHILD-A')?.['memo']).toBe(mode==='diff'?'手改':'采纳')
      expect(onConfirmed).not.toHaveBeenCalled()
      return
    }
    const submit=owner.dataSet.saveChanges.bind(owner.dataSet)
    const dispatch=vi.spyOn(owner.dataSet,'saveChanges').mockImplementationOnce(async opts=>{
      const result=await submit(opts)
      if(mode==='later')child['memo']='他人值'
      return result
    })
    if(mode==='clean')await send()
    else{
      await expect(send()).rejects.toThrow()
      expect(onConfirmed).toHaveBeenCalledTimes(mode==='later'?1:0)
      const verify=owner.capturePendingBatchVerification()!
      if(mode==='later'){
        expect((await verify()).complete).toBe(false)
        expect(onConfirmed).toHaveBeenCalledOnce()
        child['memo']='采纳'
        expect((await verify()).complete).toBe(true)
        await expect(verify()).rejects.toThrow()
      }else expect((await verify()).receipt).toBe('unconfirmed')
    }
    expect(dispatch).toHaveBeenCalledOnce()
    expect(onConfirmed).toHaveBeenCalledTimes(mode==='unknown'?0:1)
  })


  it.each(['same','conflict','later','lost'])('策划工作区采纳一个叶节点经原 DataView 保存且只回告本请求 %s',async mode=>{
    const projectId='APP-A',editor=new ProjectWorkspace({projectId,blueprint:{}})
    const rows=createBlueprintRuntimeDataSet(projectId).snapshotRows()
    const fixture=createBlueprintRuntimeDataSet(projectId,undefined,{sharedRows:rows},mode==='lost')
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,projectId,()=>undefined)
    await owner.loadProjectTree()
    const tree=owner.treeProjection()
    editor.project.replaceBlueprintTree(tree)
    editor.project.markBlueprintClean('root')
    const confirmed=vi.fn(),child=rows.find(row=>row['rowid']==='CHILD-A')!
    const facade=resolveProjectPlanningDomainRoot({
      getProjectPlanningEditor:()=>editor,blueprintDataView:owner,onBlueprintReceipt:confirmed,
      reviewBlueprintChanges:async change=>{
        if(mode==='conflict')child['memo']='并发值'
        return acceptReviewedChanges(change)
      },
    },{moduleInstanceId:projectId})
    const target=tree.children[0]!
    const apply=()=>facade.replaceBlueprintChildren({children:[{...target,capability:{...target.capability,description:'新说明'}}]})
    const save=fixture.dataSet.saveChanges.bind(fixture.dataSet)
    const dispatch=vi.spyOn(fixture.dataSet,'saveChanges').mockImplementationOnce(async opts=>{
      const result=await save(opts)
      if(mode==='later')child['memo']='另一次修改'
      return result
    })
    if(mode==='later'||mode==='lost'){
      await expect(apply()).rejects.toThrow()
      if(mode==='later'){
        expect(confirmed).toHaveBeenCalledWith({projectId,state:'confirmed',source:'direct',createdNodeIds:[],updatedNodeIds:['CHILD-A']})
        expect(tree.children[0]?.capability.description).not.toBe('新说明')
      }else expect(confirmed).not.toHaveBeenCalled()
      const verify=owner.capturePendingBatchVerification()!
      expect((await verify()).receipt).toBe(mode==='later'?'accepted':'unconfirmed')
      expect(dispatch).toHaveBeenCalledOnce()
      expect(confirmed).toHaveBeenCalledTimes(mode==='later'?1:0)
      return
    }
    if(mode==='conflict')await expect(apply()).rejects.toThrow()
    else expect((await apply()).children[0]?.capability.description).toBe('新说明')
    expect(fixture.readWriteCount()).toBe(mode==='conflict'?0:1)
    expect(child['memo']).toBe(mode==='conflict'?'并发值':'新说明')
    expect(confirmed).toHaveBeenCalledTimes(mode==='conflict'?0:1)
  })

  it('commits one existing leaf description update through the original DataView owner', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [{ nodeId: 'existing', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Existing' }, source: {} }] })
    editor.project.markBlueprintClean('root')
    let current = { ...editor.project.blueprintTree, children: [{ ...editor.project.blueprintTree.children[0]!, source: { rowid: 'existing', SysId: projectId, prowid: 'root', name: 'Existing', memo: '', conType: 'Navitem' } }] }
    const updateNodeData = vi.fn()
    const saveNodes = vi.fn(async () => {
      current = { ...current, children: [{ ...current.children[0]!, capability: { ...current.children[0]!.capability, description: 'New description' }, source: { ...current.children[0]!.source, memo: 'New description' } }] }
    })
    const owner = { projectId, hasTreeProjection: true, dirty: false, treeProjection: () => current, load: vi.fn(async () => {}), updateNodeData, saveNodes, view: { queryColumns: [], captureReadResult: () => vi.fn() }, hasOutput: () => true }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)
    const changed = { ...current.children[0]!, capability: { ...current.children[0]!.capability, description: 'New description' } }

    const result = await Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [changed] }))

    expect(owner.load).toHaveBeenCalledWith('existing')
    expect(updateNodeData).toHaveBeenCalledWith(expect.objectContaining({ nodeId: 'existing', expectedUpdate: { name: 'Existing', memo: '', fields: { memo: 'New description' } }, capability: expect.objectContaining({ description: 'New description' }) }))
    expect(saveNodes).toHaveBeenCalledOnce()
    expect(result.children[0]?.capability.description).toBe('New description')
    expect(editor.project.blueprintDirty).toBe(false)
    await expect(planningRoot.replaceBlueprintChildren({ children: [{ ...changed, capability: { ...changed.capability, description: 'Second description' } }] })).rejects.toThrow(/one DataView command per AI run/iu)
    expect(saveNodes).toHaveBeenCalledOnce()
  })

  it('keeps an unknown single-leaf update on the original owner and rejects a second command', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [{ nodeId: 'existing', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Existing' }, source: {} }] })
    editor.project.markBlueprintClean('root')
    const current = { ...editor.project.blueprintTree, children: [{ ...editor.project.blueprintTree.children[0]!, source: { rowid: 'existing', SysId: projectId, prowid: 'root', name: 'Existing', memo: '', conType: 'Navitem' } }] }
    let staged = false
    const updateNodeData = vi.fn(() => { staged = true })
    const saveNodes = vi.fn(async () => { throw new Error('receipt unknown') })
    const owner = { projectId, hasTreeProjection: true, get dirty() { return staged }, get hasUnconfirmedSave() { return staged }, treeProjection: () => current, load: vi.fn(async () => {}), updateNodeData, saveNodes, view: { queryColumns: [], captureReadResult: () => vi.fn() }, hasOutput: () => true }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)
    const originalTree = editor.project.blueprintTree
    const changed = { ...current.children[0]!, capability: { ...current.children[0]!.capability, description: 'Unknown description' } }

    await expect(planningRoot.replaceBlueprintChildren({ children: [changed] })).rejects.toThrow(/未确认.*保留原 DataView command/iu)
    expect(editor.project.blueprintTree).toEqual(originalTree)
    await expect(planningRoot.replaceBlueprintChildren({ children: [changed] })).rejects.toThrow(/one DataView command per AI run/iu)
    expect(saveNodes).toHaveBeenCalledOnce()
  })

  it('rejects out-of-scope field changes and mixed move/create plans before calling the DataView owner', async()=>{
    const projectId='APP-A'
    const leaf={nodeId:'leaf',parentNodeId:'parent-a',projectId,kind:'page' as const,capability:{name:'Leaf'},source:{}}
    const parentA={nodeId:'parent-a',parentNodeId:'root',projectId,kind:'module' as const,capability:{name:'A'},source:{},children:[leaf]}
    const parentB={nodeId:'parent-b',parentNodeId:'root',projectId,kind:'module' as const,capability:{name:'B'},source:{},children:[]}
    const root={nodeId:'root',parentNodeId:'',projectId,kind:'module' as const,capability:{name:'Root'},source:{},children:[parentA,parentB]}
    const editor=new ProjectWorkspace({projectId,blueprint:{}})
    editor.project.replaceBlueprintTree(root);editor.project.markBlueprintClean('root')
    const load=vi.fn(),updateNodeData=vi.fn(),saveNodes=vi.fn(),applyLeafMoveBatch=vi.fn()
    const owner={projectId,hasTreeProjection:true,dirty:false,treeProjection:()=>root,load,updateNodeData,saveNodes,applyLeafMoveBatch,view:{queryColumns:[]},hasOutput:()=>true}
    const facade=resolveProjectPlanningDomainRoot({getProjectPlanningEditor:()=>editor,reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never},{moduleInstanceId:projectId} as never)
    const originalProjectTree=editor.project.blueprintTree

    await expect(facade.replaceBlueprintChildren({children:[{...parentA,capability:{name:'A',code:'extra'}},parentB]})).rejects.toThrow(/混合命令/iu)
    await expect(facade.replaceBlueprintChildren({children:[{...parentA,children:[{...leaf,projectId:'APP-B'}]},parentB]})).rejects.toThrow(/其他项目/iu)
    const moved={...leaf,parentNodeId:'parent-b'}
    const added={nodeId:'added',parentNodeId:'parent-b',projectId,kind:'page' as const,capability:{name:'Added'},navigation:{title:'Added',order:1,publishInMenu:false,showChildren:false,beginGroup:false},source:{}}
    await expect(facade.replaceBlueprintChildren({children:[{...parentA,children:[]},{...parentB,children:[moved,added]}]})).rejects.toThrow(/混合命令/iu)
    expect(load).not.toHaveBeenCalled();expect(updateNodeData).not.toHaveBeenCalled();expect(saveNodes).not.toHaveBeenCalled()
    expect(applyLeafMoveBatch).not.toHaveBeenCalled()
    expect(editor.project.blueprintTree).toEqual(originalProjectTree)
  })

  it('preflights every command in a mixed tree plan before the first DataView write', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [{ nodeId: 'existing', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Existing' }, source: {} }] })
    editor.project.markBlueprintClean('root')
    const current = editor.project.blueprintTree
    const addChildNode = vi.fn()
    const owner = { projectId, hasTreeProjection: true, dirty: false, treeProjection: () => current, addChildNode,
      view: { queryColumns: [] }, hasOutput: (field: string) => field !== 'memo' }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)
    const updated = { ...current.children[0]!, capability: { name: 'Existing', description: 'new description' } }
    const created = { nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page' as const, capability: { name: 'Planned' }, source: {} }

    await expect(planningRoot.replaceBlueprintChildren({ children: [updated, created] })).rejects.toThrow(/未正式输出.*memo/iu)
    expect(addChildNode).not.toHaveBeenCalled()
    expect(editor.project.blueprintDirty).toBe(false)
  })

  it('marks the AI run partial when a later plan is rejected after the first DataView command', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [] })
    editor.project.markBlueprintClean('root')
    let readback = editor.project.blueprintTree
    let completion: { projectId: string; result: { ok: boolean; completed?: boolean; code?: string } } | undefined
    const owner = {
      projectId, hasTreeProjection: true, dirty: false, treeProjection: () => readback,
      hasOutput: () => true,
      addChildNode: vi.fn(async (parentId: string, fields: Record<string, unknown>, target: {nodeId:string; beforeStage:()=>void}) => {
        target.beforeStage()
        const id = target.nodeId
        const record = decodeProjectBlueprintRows([{ ...fields, rowid: id, prowid: parentId, SysId: projectId }])[0]!
        readback = { ...readback, children: [...readback.children, {
          nodeId: record.nodeId, parentNodeId: record.parentNodeId, projectId: record.projectId, kind: record.kind,
          capability: record.capability, ...(record.navigation === undefined ? {} : { navigation: record.navigation }),
          ...(record.dataSpace === undefined ? {} : { dataSpace: record.dataSpace }),
          ...(record.prototype === undefined ? {} : { prototype: record.prototype }), source: record.source,
        }] }
        return id ?? ''
      }),
    }
    const planningRoot = resolveProjectPlanningDomainRoot({
      getProjectPlanningEditor: () => editor,
      reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never,
      getDataViewCompletionResult: (id) => completion?.projectId === id ? completion.result as never : undefined,
      onDataViewCompletionConfirmed: (id, result) => { completion = { projectId: id, result } },
      onRepeatedDataViewBlueprintWrite: (id) => {
        completion = { projectId: id, result: { ok: false, code: 'PROJECT_PLANNING_BLUEPRINT_PARTIAL' } }
      },
    }, { moduleInstanceId: projectId } as never)

    await Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [{
      nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Planned' }, source: {},
    }] }))
    await expect(planningRoot.replaceBlueprintChildren({ children: [{
      nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Renamed' }, source: {},
    }] })).rejects.toThrow(/one DataView command per AI run/iu)

    expect(owner.addChildNode).toHaveBeenCalledOnce()
    expect(planningRoot.completeProjectPlanning()).toMatchObject({ ok: false, code: 'PROJECT_PLANNING_BLUEPRINT_PARTIAL' })
  })

  it('rejects blueprint payloads that the formal NavigationInfo wire cannot preserve', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [] })
    editor.project.markBlueprintClean('root')
    let current = editor.project.blueprintTree
    const addChildNode = vi.fn(async (parentId: string, fields: Record<string, unknown>, id?: string) => {
      const record = decodeProjectBlueprintRows([{ ...fields, rowid: id, prowid: parentId, SysId: projectId }])[0]!
      current = { ...current, children: [...current.children, {
        nodeId: record.nodeId, parentNodeId: record.parentNodeId, projectId: record.projectId, kind: record.kind,
        capability: record.capability, ...(record.navigation === undefined ? {} : { navigation: record.navigation }),
        ...(record.dataSpace === undefined ? {} : { dataSpace: record.dataSpace }),
        ...(record.prototype === undefined ? {} : { prototype: record.prototype }), source: record.source,
      }] }
      return id ?? ''
    })
    const owner = { projectId, hasTreeProjection: true, dirty: false, treeProjection: () => current, addChildNode,
      view: { queryColumns: [] }, hasOutput: () => true }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)

    await expect(Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [{
      nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Planned' }, source: {},
      dataSpace: { scenarioId: 'SCENE-1', models: [{ metaName: 'Orders' }] },
    }] }))).rejects.toThrow(/models.*DataView|DataView.*models|不能持久化/iu)
    expect(addChildNode).not.toHaveBeenCalled()
    expect(planningRoot.completeProjectPlanning()).toMatchObject({ ok: false })
  })

  it('rejects non-empty source payloads before the DataView command starts', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: [] })
    editor.project.markBlueprintClean('root')
    const addChildNode = vi.fn(async (_parentId: string, _fields: Record<string, unknown>, id?: string) => id ?? '')
    const owner = { projectId, hasTreeProjection: true, dirty: false, treeProjection: () => editor.project.blueprintTree, addChildNode,
      view: { queryColumns: [] }, hasOutput: () => true }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)

    await expect(Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [{
      nodeId: 'planned', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Planned' }, source: { generatedBy: 'AI' },
    }] }))).rejects.toThrow(/wire.*不承接.*source/iu)
    expect(addChildNode).not.toHaveBeenCalled()
  })

  it('rejects duplicated existing node IDs instead of treating a missing node as unchanged', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({ projectId, blueprint: {} })
    const existing = [
      { nodeId: 'a', parentNodeId: 'root', projectId, kind: 'page' as const, capability: { name: 'A' }, source: {} },
      { nodeId: 'b', parentNodeId: 'root', projectId, kind: 'page' as const, capability: { name: 'B' }, source: {} },
    ]
    editor.project.replaceBlueprintTree({ nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {}, children: existing })
    editor.project.markBlueprintClean('root')
    const current = editor.project.blueprintTree
    const addChildNode = vi.fn()
    const owner = { projectId, hasTreeProjection: true, dirty: false, treeProjection: () => current, addChildNode, view: { queryColumns: [] }, hasOutput: () => true }
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor, reviewBlueprintChanges:acceptReviewedChanges, blueprintDataView:owner as never }, { moduleInstanceId: projectId } as never)

    await expect(Promise.resolve(planningRoot.replaceBlueprintChildren({ children: [
      existing[0]!, existing[0]!, { nodeId: 'c', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'C' }, source: {} },
    ] }))).rejects.toThrow(/重复.*nodeId|nodeId.*重复/iu)
    expect(addChildNode).not.toHaveBeenCalled()
  })

  it('blocks blueprint replacement before it can mutate the project tree', async () => {
    const projectId = 'APP-A'
    const editor = new ProjectWorkspace({
      projectId,
      blueprint: {},
    })
    editor.project.replaceBlueprintTree({
      nodeId: 'root', parentNodeId: '', projectId, kind: 'module', capability: { name: 'Root' }, source: {},
      children: [{ nodeId: 'existing', parentNodeId: 'root', projectId, kind: 'page', capability: { name: 'Existing' }, source: {} }],
    })
    editor.project.markBlueprintClean('root')
    const originalTree = editor.project.blueprintTree
    const planningRoot = resolveProjectPlanningDomainRoot({ getProjectPlanningEditor: () => editor }, { moduleInstanceId: projectId } as never)

    await expect(planningRoot.replaceBlueprintChildren({ children: [] })).rejects.toThrow(/DataView/iu)
    expect(Object.getPrototypeOf(planningRoot)).toBeNull()
    expect(Object.getOwnPropertyDescriptor(planningRoot, 'design')).toBeUndefined()
    expect(Object.getOwnPropertyDescriptor(planningRoot, 'session')).toBeUndefined()
    expect(Reflect.get(Object.getPrototypeOf(planningRoot) ?? {}, 'replaceBlueprintChildren')).toBeUndefined()
    const detachedTree = Object.getOwnPropertyDescriptor(planningRoot, 'blueprintTree')?.get?.call(planningRoot) as {
      children: unknown[]
    }
    expect(() => detachedTree.children.pop()).toThrow()
    expect(editor.project.blueprintTree).toEqual(originalTree)
    expect(editor.project.blueprintDirty).toBe(false)
  })

  it.each(['', ' orders ', 12, null])('rejects invalid planning scenario %s', scenarioId => {
    expect(() => createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '工单',
        blueprintNodes: [{nodeId: 'dispatch', title: '分派', kind: 'page', requirement: '分派工单', scenarioId}],
      },
    })).toThrow('场景引用无效')
  })

  it('preserves the selected scenario in the workflow prompt without inferring a data host', () => {
    const prompt = createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '工单',
        blueprintNodes: [{nodeId: 'dispatch', title: '分派', kind: 'page', requirement: '分派工单', scenarioId: 'orders'}],
      },
    })
    expect(prompt).toContain('dataSpace.scenarioId: orders')
    expect(prompt).toContain('不得据此推断数据宿主')
  })

  it('interpolates the formal kind and teaches the bounded single-batch sibling write contract', () => {
    const prompt = createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '订单与库存管理',
        blueprintNodes: [{ nodeId: 'orders', title: '订单', kind: 'page', requirement: '订单查询' }],
      },
    })
    expect(prompt).toContain('orders (page) 订单')
    expect(prompt).toContain('capability: { name:')
    expect(prompt).toContain('每次 AI run 最多发起一个 Base_NavigationInfo DataView/DataSet 保存批次')
    expect(prompt).toContain('既有模块和页面可同批更新 name/memo')
    expect(prompt).toContain('不允许新父子同批创建')
    expect(prompt).toContain('可单独调整同父排序')
    expect(prompt).toContain('node.navigation?.order')
    expect(prompt).toContain('parentNodeId,')
    expect(prompt).not.toContain('nodeId: "core-service"')
    expect(prompt).not.toContain('blueprintKind')
    expect(prompt).not.toContain('nodeKind')
  })

  it('rejects the retired planning fields instead of inferring kind', () => {
    expect(() => createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '需求',
        blueprintNodes: [{ nodeId: 'old', title: 'Old', blueprintKind: 'page', nodeKind: 'page', requirement: '需求' }],
      },
    })).toThrow('kind')
  })

  it('accepts an explicitly included node with an empty requirement', () => {
    const prompt = createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '项目需求',
        blueprintNodes: [{ nodeId: 'empty', title: '待策划', kind: 'module', requirement: '' }],
      },
    })
    expect(prompt).toContain('empty (module) 待策划')
  })

  it('routes ProjectBlueprint actions to the action guide', () => {
    expect(evaluateProjectPlanningToolGate({
      toolName: 'model_attribute_guide', args: { kind: 'ProjectBlueprint', attributeName: 'replaceBlueprintChildren' },
    })).toEqual(expect.objectContaining({ ok: false, fix: expect.stringContaining('kind: "ProjectBlueprint"') }))
  })

  it('keeps the saved planning definition equal to the design projection', () => {
    const base = 'config/agent-workflows/lmspark/homepage/agent.workflow.projectPlanning/'
    const design = JSON.parse(readFileSync(`${base}design.json`, 'utf8'))
    const definition = JSON.parse(readFileSync(`${base}definition.json`, 'utf8'))
    const projection = createAgentWorkflowDefinitionFromDesign(design, { publishedAt: definition.x_spark.publishedAt })
    expect(projection).toEqual(definition)
    expect(definition.workflow.runtimeBinding.inputContract.paramsSchema.properties.blueprintNodes.items.properties.scenarioId)
      .toEqual({type: 'string'})
    expect(definition.workflow.runtimeBinding.inputContract.paramsSchema.properties.blueprintNodes.items.required)
      .toEqual(['nodeId', 'title', 'kind', 'requirement'])
  })

  it.each(['异应用', '范围空格', '项目空格', '节点空格', '重复节点'])('策划任务身份不一致时拒绝生成提示词：%s', mode => {
    const node = {nodeId: mode === '节点空格' ? ' orders' : 'orders', title: '订单', kind: 'page', requirement: '订单查询'}
    const projectScopeKey = mode === '范围空格' ? 'APP-A ' : 'APP-A'
    const projectId = mode === '异应用' ? 'APP-B' : mode === '项目空格' ? ' APP-A' : 'APP-A'
    expect(() => createAppAgentWorkflowRuntimeBindings({}).systemPromptInterpolator({
      editorSource: 'projectPlanning', template: '', hints: [], input: {
        projectScopeKey, projectId, requirement: '订单管理',
        blueprintNodes: mode === '重复节点' ? [node, {...node, requirement: '另一份需求'}] : [node],
      },
    })).toThrow('策划任务身份')
  })

  it('策划任务身份必须对应本次已选应用和节点范围', () => {
    const editor = new ProjectWorkspace({projectId: 'APP-A', blueprint: {}})
    const input = {projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '登记', blueprintNodes: []}
    const bindings = createAppAgentWorkflowRuntimeBindings({projectPlanning: {
      scopedPlanning: createScopedPlanningFacade(editor.project, input), getProjectPlanningEditor: () => editor,
    }})
    const task = {editorSource: 'projectPlanning', template: '', hints: [], input}
    expect(bindings.systemPromptInterpolator(task)).toContain('登记')
    expect(() => bindings.systemPromptInterpolator({...task, input: {...input, projectScopeKey: 'APP-B', projectId: 'APP-B'}}))
      .toThrow('策划任务身份')
    expect(() => bindings.systemPromptInterpolator({...task, input: {...input, blueprintNodes: [
      {nodeId: 'other', title: '其他', kind: 'page', requirement: '未选需求'},
    ]}})).toThrow('策划任务身份')
  })
})

it.each(['missing', 'otherApp', 'otherModule', 'revoked', 'current'])('rechecks planning tools without changing the blueprint %s', mode => {
  const editor = new ProjectWorkspace({projectId:'APP-A', blueprint:{}})
  const revision = editor.project.revision
  let current = true
  const check = vi.fn(() => { if (!current) throw Error('策划工作区已失效') })
  const gate = createAppAgentWorkflowRuntimeBindings({projectPlanning:{
    getProjectPlanningEditor: () => editor,
    ...(mode === 'missing' ? {} : {assertPlanningInput: check}),
  }}).gateExecutor
  const invoke = (toolName:string) => gate?.({
    editorSource:'projectPlanning', rules:[{kind:'projectPlanningToolGate'}],
    options:{moduleId:mode === 'otherModule' ? 'pageDesign' : 'projectPlanning',
      moduleInstanceId:mode === 'otherApp' ? 'APP-B' : 'APP-A', instanceId:'run', toolName, args:{}},
  })
  try {
    if (mode === 'revoked') {
      expect(invoke('model_query')?.ok).toBe(true)
      current = false
    }
    for (const tool of ['model_query', 'model_action_guide', 'model_script']) {
      expect(invoke(tool)?.ok).toBe(mode === 'current')
    }
    expect(editor.project.revision).toBe(revision)
  } finally { editor.dispose() }
})

it.each(['项目需求', '项目附件', '节点需求', '节点附件', '场景', '标题', '类型', '遗漏节点'])('提示词不可替换同一任务的%s', mode => {
  const editor = new ProjectWorkspace({projectId: 'APP-A', blueprint: {}})
  const node = {nodeId: 'orders', title: '登记', kind: 'page', requirement: '登记工单', scenarioId: 'desk', planningAttachmentRef: 'order.docx'}
  const input = {projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '工单', planningAttachmentRef: 'work.docx', blueprintNodes: [node]}
  const binding = {getProjectPlanningEditor: () => editor, planningInput: input}
  const bindings = createAppAgentWorkflowRuntimeBindings({projectPlanning: binding})
  const task = {editorSource: 'projectPlanning', template: '', hints: [], input}
  const changed = {...input, blueprintNodes: [{...node}]}
  const leaf = changed.blueprintNodes[0]!
  if (mode === '项目需求') changed.requirement = '另一份需求'
  if (mode === '项目附件') changed.planningAttachmentRef = 'other.docx'
  if (mode === '节点需求') leaf.requirement = '直接分派'
  if (mode === '节点附件') leaf.planningAttachmentRef = 'other.docx'
  if (mode === '场景') leaf.scenarioId = 'another'
  if (mode === '标题') leaf.title = '分派'
  if (mode === '类型') leaf.kind = 'module'
  if (mode === '遗漏节点') changed.blueprintNodes = []
  try {
    expect(bindings.systemPromptInterpolator(task)).toContain('登记工单')
    expect(() => bindings.systemPromptInterpolator({...task, input: changed})).toThrow('本轮策划材料')
    editor.project.replaceBlueprintTree({
      projectId: input.projectId, nodeId: 'root', parentNodeId: '', kind: 'module', capability: {name: '工单'}, source: {},
      children: [{projectId: input.projectId, parentNodeId: 'root', nodeId: node.nodeId, kind: 'page',
        capability: {name: node.title, description: node.requirement}, dataSpace: {scenarioId: node.scenarioId, models: []},
        source: {planningAttachmentRef: node.planningAttachmentRef}}],
    })
    const scopedPlanning = createScopedPlanningFacade(editor.project, input)
    const scoped = createAppAgentWorkflowRuntimeBindings({projectPlanning: {scopedPlanning, getProjectPlanningEditor: () => editor}})
    expect(scoped.systemPromptInterpolator(task)).toContain('登记工单')
    expect(scoped.systemPromptInterpolator(task)).not.toContain('revisePlanningNodes')
    const revise = createAppAgentWorkflowRuntimeBindings({projectPlanning: {
      ...binding, scopedPlanning: createScopedPlanningFacade(editor.project, input, 'revise'),
    }})
    expect(revise.systemPromptInterpolator(task)).toContain('return await this.revisePlanningNodes')
    expect(revise.systemPromptInterpolator(task)).not.toContain('replaceBlueprintChildren')
    expect(() => revise.systemPromptInterpolator({...task, input: changed})).toThrow()
    const mismatch = mode === '遗漏节点' ? '策划任务身份' : '本轮策划材料'
    expect(() => scoped.systemPromptInterpolator({...task, input: changed})).toThrow(mismatch)
    const replaced = createAppAgentWorkflowRuntimeBindings({projectPlanning: {...binding, scopedPlanning, planningInput: changed}})
    expect(() => replaced.systemPromptInterpolator({...task, input: changed})).toThrow(mismatch)
  } finally {editor.dispose()}
})

describe('projectPlanning attachment reference contract', () => {
  const node = (planningAttachmentRef: unknown): ProjectBlueprintTreeNodeData => ({
    projectId: 'APP-A', nodeId: 'document', parentNodeId: 'root', kind: 'page', capability: {name: '文档'},
    source: planningAttachmentRef === undefined ? {} : {planningAttachmentRef},
  })
  const tree = (child: ProjectBlueprintTreeNodeData): ProjectBlueprintTreeData => ({
    projectId: 'APP-A', nodeId: 'root', parentNodeId: '', kind: 'module', capability: {name: '项目'}, source: {}, children: [child],
  })

  it('accepts a readable existing reference and rejects blank or non-string references', () => {
    const existing = tree(node('planning.docx'))
    expect(requirePlanningAttachments(existing)).toBe(existing)
    expect(validPlanningAttachment(node('planning.docx'))).toBe(true)
    for (const value of [' \t', 7, {fileName: 'planning.docx'}]) {
      expect(validPlanningAttachment(node(value))).toBe(false)
      expect(() => requirePlanningAttachments(tree(node(value)))).toThrow('策划附件引用无效')
    }
  })

  it('does not carry a non-empty reference into a newly created node', () => {
    expect(validPlanningAttachment(node(' \t'), true)).toBe(true)
    expect(validPlanningAttachment(node('planning.docx'), true)).toBe(false)
  })
})
