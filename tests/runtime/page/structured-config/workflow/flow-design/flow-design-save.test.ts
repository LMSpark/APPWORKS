import {describe,expect,it,vi} from 'vitest'
import {fixture,storage} from './flow-design-data.fixture'
import {saveFlowDesignInfo,addFlowDesignNode,addFlowDesignEdge,removeFlowDesignGraphSelection,stageFlowDesignGraph,cancelFlowDesignChanges,prepareFlowDesignViews,WorkflowFlowModelManager} from '@/platform-adapters/resources/system/workflow/manage'

describe('flow design saves through its original data workspace',()=>{
 it.each(['WFM_FLOW_NODE','WFM_NODE_REALATION'])('never uploads a graph when the receipt replaces an explicit %s key',async table=>{
  const {runtime,http}=await fixture()
  const command={runtime,flowModelId:'FM-1'}
  const created=await addFlowDesignNode({...command,layoutOverride:{}})
  await addFlowDesignEdge({...command,parentId:'N1',childId:created.nodeId,layoutOverride:created.layoutOverride})
  const push=http.saves.push.bind(http.saves)
  vi.spyOn(http.saves,'push').mockImplementation((...items)=>{
   for(const item of items)if(item.table===table)item.added[0]!['rowid']='REPLACED'
   return push(...items)
  })
  await expect(saveFlowDesignInfo(command)).rejects.toThrow()
  expect(http.saves.find(item=>item.table===table)?.added[0]?.['rowid']).toBe('REPLACED')
  expect(storage.writes).toBe(0)
 })

 it('allows an independent form edit without rewriting an empty design file',async()=>{
  storage.text=''
  const {runtime,forms,http}=await fixture()
  forms.updateEditingValue('WF1','FormName','Only form')
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).resolves.toEqual({complete:true})
  expect(http.saves).toMatchObject([{table:'WFM_WORKFORM'}])
  expect(storage.writes).toBe(0)
 })

 it.each([
  '', '   ', '{}', '{"nodes":{},"edges":[]}', '{"nodes":[null],"edges":[]}',
  '{"nodes":[{"id":" N1 ","x":42,"y":33}],"edges":[]}',
  '{"nodes":[{"id":"N1","x":1,"y":1},{"id":"N1","x":2,"y":2}],"edges":[]}',
  '{"nodes":[{"x":22,"y":11}],"edges":[]}',
  '{"nodes":[],"edges":[{"id":"E1"},{"id":"E1"}]}',
  '{"nodes":[],"edges":[{"id":"E1","sourceNodeId":"N2","targetNodeId":"N1"}]}',
 ])('does not replace ambiguous stored graph data %s',async text=>{
  storage.text=text
  const {runtime,http,nodes}=await fixture(false,false)
  http.records['WFM_FLOW_NODE']!.push({rowid:'N2',FLOWID:'FM-1',TITLE:'End',TYPEID:11})
  http.records['WFM_NODE_REALATION']!.push({rowid:'E1',FLOWID:'FM-1',UpNodeID:'N1',NextNodeID:'N2'})
  const prepared=await prepareFlowDesignViews(runtime,'FM-1')
  expect(prepared.graphLayout.nodePositions['N1']).toEqual({x:120,y:80})
  nodes.updateEditingValue('N1','TITLE','Keep draft')
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).rejects.toThrow('原文件')
  expect(http.saves).toEqual([])
  expect(storage.text).toBe(text)
  expect(storage.writes).toBe(0)
  expect(nodes.getEditingRow('N1')?.['TITLE']).toBe('Keep draft')
 })

 it('preserves legacy paths and custom fields for the exact original edge',async()=>{
  const edge={id:'E1',custom:'keep',pointsList:[{x:1,y:2},{x:3,y:4}]}
  storage.text=JSON.stringify(JSON.stringify({nodes:[],edges:[edge]}))
  const {runtime,http,nodes}=await fixture(false,false)
  http.records['WFM_FLOW_NODE']!.push({rowid:'N2',FLOWID:'FM-1',TITLE:'End',TYPEID:11})
  http.records['WFM_NODE_REALATION']!.push({rowid:'E1',FLOWID:'FM-1',UpNodeID:'N1',NextNodeID:'N2'})
  await prepareFlowDesignViews(runtime,'FM-1')
  nodes.updateEditingValue('N1','TITLE','Changed')
  await saveFlowDesignInfo({runtime,flowModelId:'FM-1'})
  expect(JSON.parse(storage.text).edges).toEqual([expect.objectContaining({...edge,sourceNodeId:'N1',targetNodeId:'N2'})])
 })

 it.each(['update','delete','hidden','owner'])('verifies original form fields and deletion without replay (%s)',async issue=>{
  const {runtime,forms,http}=await fixture()
  const original={...http.records['WFM_WORKFORM']![0]!}
  if(issue==='delete')await forms.removeRow('WF1')
  else forms.updateEditingValue('WF1','FormName','Confirmed')
  const retainReadback=vi.fn()
  await saveFlowDesignInfo({runtime,flowModelId:'FM-1',retainReadback})
  const verify=retainReadback.mock.calls[0]![0]
  const saved=structuredClone(http.records['WFM_WORKFORM']!)
  if(issue==='delete')http.records['WFM_WORKFORM']!.push(original)
  if(issue==='update')http.records['WFM_WORKFORM']![0]!['FormName']='Replaced'
  if(issue==='hidden')http.hiddenFields['WFM_WORKFORM']=['FormName']
  if(issue==='owner')http.records['WFM_WORKFORM']![0]!['FlowID']='FM-2'
  await expect(verify(()=>undefined)).rejects.toThrow()
  http.records['WFM_WORKFORM']=saved
  delete http.hiddenFields['WFM_WORKFORM']
  await expect(verify(()=>undefined)).resolves.toBeUndefined()
  expect(http.reads.at(-1)?.data).toMatchObject({Table:[{Filter:{Field:'rowid',Operator:'in',ValueFun:{Value:['WF1']}}}]})
  expect(http.saves).toHaveLength(1)
  expect(storage.writes).toBe(0)
 })

 it('uses the assigned form identity even when a different record takes the submitted key',async()=>{
  const {runtime,ds,forms,http}=await fixture()
  await forms.addRowWithIdentity({field:'rowid',value:'TEMP'},{FlowID:'FM-1',FORMID:'FORM2',FormName:'New'})
  const register=ds.setSaveCompletionHandler.bind(ds)
  vi.spyOn(ds,'setSaveCompletionHandler').mockImplementationOnce((handler,recovered)=>{
   return register(async (result,options)=>{
    const receipt=result.data!.viewResults[0]!
    receipt.createdIdentities=[{submittedId:'TEMP',savedId:'OFFICIAL'}]
    http.records['WFM_WORKFORM']!.push({...http.records['WFM_WORKFORM']![1]!,rowid:'OFFICIAL'})
    await handler!(result,options)
    receipt.createdIdentities=[]
   },recovered)
  })
  const retainReadback=vi.fn()
  await saveFlowDesignInfo({runtime,flowModelId:'FM-1',retainReadback})
  await retainReadback.mock.calls[0]![0](()=>undefined)
  expect(http.reads.at(-1)?.data).toMatchObject({Table:[{Filter:{Field:'rowid',ValueFun:{Value:['OFFICIAL']}}}]})
  expect(http.saves).toHaveLength(1)
 })

 it('saves a deletion from the original flow without retaining a dangling file node',async()=>{
  const {runtime,http}=await fixture(true)
  const command={runtime,flowModelId:'FM-1'}
  await removeFlowDesignGraphSelection({...command,selection:{kind:'node',id:'N1'},layoutOverride:{}})
  await expect(saveFlowDesignInfo(command)).resolves.toEqual({complete:true})
  expect(http.records['WFM_FLOW_NODE']).toMatchObject([{rowid:'OTHER',FLOWID:'FM-2'}])
  expect(JSON.parse(storage.text)).toMatchObject({nodes:[],edges:[]})
  expect(storage.writes).toBe(1)
 })

 it('rejects a changed graph projection after staging without writing the previous title',async()=>{
  const {runtime,ds,http,nodes}=await fixture()
  nodes.updateEditingValue('N1','TITLE','Design')
  const document=ds.getView('FlowDesignDocument','document-FM-1')!
  const assertCurrent=()=>{
   if(document.hasEditingChanges()&&nodes.getEditingRow('N1')?.['TITLE']==='Design')nodes.updateEditingValue('N1','TITLE','Later')
  }
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1',assertCurrent})).rejects.toThrow('图定义已变化')
  expect(http.saves).toEqual([])
  expect(storage.writes).toBe(0)
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).resolves.toEqual({complete:true})
  expect(JSON.parse(storage.text).nodes[0].properties.title).toBe('Later')
  expect(http.records['WFM_FLOW_NODE']![0]!['TITLE']).toBe('Later')
 })

 it.each(['model','node','edge','source','target','deleted node'])('rejects %s drafts outside the opened flow before either phase',async change=>{
  const {runtime,ds,http,nodes,forms}=await fixture(true,false)
  http.records['WFM_FLOW_NODE']!.push({rowid:'N2',FLOWID:'FM-1',TITLE:'End',TYPEID:11})
  http.records['WFM_NODE_REALATION']!.push({rowid:'E1',FLOWID:'FM-1',UpNodeID:'N1',NextNodeID:'N2'})
  await prepareFlowDesignViews(runtime,'FM-1')
  const command={runtime,flowModelId:'FM-1'},edges=ds.getView('WFM_NODE_REALATION')!
  forms.updateEditingValue('WF1','FormName','Keep draft')
  if(change==='model')ds.getView('WFM_FLOW_MODLE')!.updateEditingValue('FM-1','sysid','OTHER')
  if(change==='node')nodes.updateEditingValue('N1','FLOWID','FM-2')
  if(change==='edge')edges.updateEditingValue('E1','FLOWID','FM-2')
  if(change==='source')edges.updateEditingValue('E1','UpNodeID','OTHER')
  if(change==='target')edges.updateEditingValue('E1','NextNodeID','OTHER')
  if(change==='deleted node')await nodes.removeRow('N2')
  await expect(saveFlowDesignInfo(command)).rejects.toThrow(/FLOW_DESIGN_(TARGET|WORKSPACE)|流程连线端点不属于当前流程/)
  expect(http.saves).toEqual([])
  expect(storage.writes).toBe(0)
  expect(forms.getEditingRow('WF1')?.['FormName']).toBe('Keep draft')
  cancelFlowDesignChanges(command)
  expect(nodes.rows).toHaveLength(2)
  expect(edges.rows[0]).toMatchObject({FLOWID:'FM-1',UpNodeID:'N1',NextNodeID:'N2'})
 })

 it('rechecks the graph after staging and before any database or file write',async()=>{
  const {runtime,ds,http,nodes}=await fixture(true)
  nodes.updateEditingValue('N1','TITLE','Design')
  const document=ds.getView('FlowDesignDocument','document-FM-1')!
  const assertCurrent=()=>{
   if(document.hasEditingChanges()&&nodes.getEditingRow('N1')?.['FLOWID']==='FM-1')nodes.updateEditingValue('N1','FLOWID','FM-2')
  }
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1',assertCurrent})).rejects.toThrow('图记录不属于目标流程')
  expect(http.saves).toEqual([])
  expect(storage.writes).toBe(0)
  nodes.updateEditingValue('N1','FLOWID','FM-1')
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).resolves.toEqual({complete:true})
  expect(http.saves).toHaveLength(1)
  expect(storage.writes).toBe(1)
 })

 it('persists a newly connected node and form through the same DataSet and rereads their graph',async()=>{
  const {runtime,ds,http,nodes,forms}=await fixture()
  const command={runtime,flowModelId:'FM-1'}
  const created=await addFlowDesignNode({...command,layoutOverride:{},x:300,y:200})
  const connected=await addFlowDesignEdge({...command,parentId:'N1',childId:created.nodeId,layoutOverride:created.layoutOverride})
  await forms.addRowWithIdentity({field:'rowid',value:'WF2'},{FlowID:'FM-1',FORMID:'FORM2',FormName:'Second form'})
  await stageFlowDesignGraph({...command,layoutOverride:connected.layoutOverride})
  expect(http.saves).toHaveLength(0)
  expect((await saveFlowDesignInfo(command)).complete).toBe(true)
  expect(http.records['WFM_FLOW_NODE']).toEqual(expect.arrayContaining([expect.objectContaining({rowid:created.nodeId,FLOWID:'FM-1'})]))
  expect(http.records['WFM_NODE_REALATION']).toEqual([expect.objectContaining({rowid:connected.edgeId,UpNodeID:'N1',NextNodeID:created.nodeId})])
  expect(http.records['WFM_WORKFORM']).toEqual(expect.arrayContaining([expect.objectContaining({rowid:'WF2',FORMID:'FORM2'})]))
  const graph=JSON.parse(storage.text)
  expect(graph.nodes).toEqual(expect.arrayContaining([expect.objectContaining({id:created.nodeId,x:300,y:200})]))
  expect(graph.edges).toEqual(expect.arrayContaining([expect.objectContaining({id:connected.edgeId})]))
  await Promise.all([nodes.refresh(),forms.refresh(),ds.getView('WFM_NODE_REALATION')!.refresh()])
  expect(nodes.rows.some(row=>row['rowid']===created.nodeId)).toBe(true)
  expect(forms.rows.some(row=>row['rowid']==='WF2')).toBe(true)
  expect(storage.writes).toBe(1)
 })
 it('uses current new-row access for model creation when no row is current and rejects stale query access',async()=>{
  const {ds}=await fixture(),model=ds.getView('WFM_FLOW_MODLE')!,manager=new WorkflowFlowModelManager(model)
  model.setCurrentRow(null)
  expect(model.newRowFieldAccess('TITLE').write).toBe('allowed')
  expect(model.fieldAccess(null,'TITLE').write).toBe('denied')
  expect(manager.canAdd()).toBe(true)
  model.queryContext={rowid:'OTHER'}
  expect(manager.canAdd()).toBe(false)
 })

 it('saves a model through its bound DataView without committing another workspace draft',async()=>{
  const {ds,http,nodes}=await fixture()
  const model=ds.getView('WFM_FLOW_MODLE')!
  model.updateEditingValue('FM-1','TITLE','Model edit');nodes.updateEditingValue('N1','TITLE','Unrelated node draft')
  const manager=new WorkflowFlowModelManager(model)
  manager.beginEdit(model.rows[0]!);await manager.saveCurrent()
  expect(http.records['WFM_FLOW_MODLE']![0]!['TITLE']).toBe('Model edit')
  expect(http.records['WFM_FLOW_NODE']![0]!['TITLE']).toBe('Start')
  expect(nodes.getEditingRow('N1')?.['TITLE']).toBe('Unrelated node draft')
 })
 it('loads only the selected flow and stages node creation until explicit save',async()=>{
  const {runtime,ds,http,nodes}=await fixture(true)
  expect(ds.getView('WFM_FLOW_MODLE')!.rows.map(row=>row['rowid'])).toEqual(['FM-1'])
  expect(nodes.rows.map(row=>row['rowid'])).toEqual(['N1'])
  const created=await addFlowDesignNode({runtime,flowModelId:'FM-1',layoutOverride:{}})
  expect(http.saves).toHaveLength(0);expect(nodes.dirtyTracking.isPendingCreate(created.nodeId)).toBe(true)
  nodes.discardPendingChanges([created.nodeId]);expect(nodes.rows.map(row=>row['rowid'])).toEqual(['N1'])
 })
 it('tracks graph deletion so cancelling restores the original formal node',async()=>{
  const {runtime,http,nodes}=await fixture()
  await removeFlowDesignGraphSelection({runtime,flowModelId:'FM-1',selection:{kind:'node',id:'N1'},layoutOverride:{}})
  expect(nodes.dirtyTracking.isPendingDelete('N1')).toBe(true)
  nodes.discardPendingChanges();expect(nodes.rows.map(row=>row['rowid'])).toEqual(['N1']);expect(http.saves).toHaveLength(0)
 })
 it('saves the last form deletion once and preserves unrelated workspace edits',async()=>{
  const {runtime,ds,http,nodes,forms}=await fixture()
  const apps=ds.getView('Base_AppSystemList')!;await apps.refresh();apps.updateEditingValue('APP','AppDesc','Unrelated draft')
  nodes.updateEditingValue('N1','TITLE','Changed');await forms.removeRow('WF1')
  await saveFlowDesignInfo({runtime,flowModelId:'FM-1'})
  expect(http.records['WFM_WORKFORM']).toEqual([])
  expect(http.records['WFM_FLOW_NODE']![0]!['TITLE']).toBe('Changed')
  expect(http.records['Base_AppSystemList']![0]!['AppDesc']).toBe('Original')
  expect(apps.getEditingRow('APP')?.['AppDesc']).toBe('Unrelated draft')
  expect(storage.posts).toEqual([])
  expect(JSON.parse(storage.text)).toMatchObject({viewport:{zoom:2},nodes:[{id:'N1',custom:'preserve'}]})
 })
 it('does not save a form workspace that was freshly queried for a different flow',async()=>{
  const {runtime,http,forms}=await fixture()
  http.records['WFM_WORKFORM']!.push({rowid:'WF2',FlowID:'FM-2',FORMID:'OTHER',FormName:'Other'})
  forms.queryContext={...forms.queryContext,FLOWID:'FM-2'};await forms.refresh();forms.updateEditingValue('WF2','FormName','Other draft')
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).rejects.toThrow()
  expect(http.saves).toHaveLength(0);expect(http.records['WFM_WORKFORM']![1]!['FormName']).toBe('Other')
 })
 it('checks every original query before discarding any workspace draft',async()=>{
  const {runtime,ds,forms}=await fixture()
  await stageFlowDesignGraph({runtime,flowModelId:'FM-1',layoutOverride:{nodePositions:{N1:{x:50,y:60}}}})
  forms.updateEditingValue('WF1','FormName','Draft');forms.queryContext={...forms.queryContext,FLOWID:'FM-2'}
  expect(()=>cancelFlowDesignChanges({runtime,flowModelId:'FM-1'})).toThrow()
  expect(ds.getView('FlowDesignDocument','document-FM-1')!.hasEditingChanges()).toBe(true)
 })
 it('does not copy an unreadable node title into the design file during another field edit',async()=>{
  const {runtime,http,nodes}=await fixture(false,false)
  http.records['WFM_FLOW_NODE']![0]!['TITLE']='Hidden title';http.hiddenFields['WFM_FLOW_NODE']=['TITLE']
  await prepareFlowDesignViews(runtime,'FM-1');nodes.updateEditingValue('N1','MEMO','Updated')
  await saveFlowDesignInfo({runtime,flowModelId:'FM-1'})
  expect(storage.text).not.toContain('Hidden title');expect(http.records['WFM_FLOW_NODE']![0]!['TITLE']).toBe('Hidden title')
 })
 it('keeps same-file derived views in the same draft and adoption boundary',async()=>{
  const {runtime,ds}=await fixture()
  await stageFlowDesignGraph({runtime,flowModelId:'FM-1',layoutOverride:{nodePositions:{N1:{x:50,y:60}}}})
  const document=ds.getView('FlowDesignDocument','document-FM-1')!,other=document.createQueryView('second-document')
  await other.refresh();const snapshot=await other.previewSource()
  await expect(other.adoptSource(snapshot)).rejects.toThrow()
  expect(document.hasEditingChanges()).toBe(true)
 })
 it('verifies the original unknown file write without uploading again',async()=>{
  const {runtime,ds,http}=await fixture();ds.getView('WFM_FLOW_NODE')!.updateEditingValue('N1','TITLE','Changed')
  storage.loseReceipt=true
  await expect(saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).rejects.toThrow()
  expect(storage.writes).toBe(1)
  expect(http.saves).toHaveLength(1)
  expect(ds.saveJournal.views).toEqual(expect.arrayContaining([
   expect.objectContaining({tableName:'WFM_FLOW_NODE',state:'applied',ids:['N1']}),
   expect.objectContaining({tableName:'FlowDesignDocument',state:'unknown'}),
  ]))
  ds.getView('WFM_FLOW_NODE')!.updateEditingValue('N1','TITLE','Later')
  const recovered=await saveFlowDesignInfo({runtime,flowModelId:'FM-1'})
  expect(recovered.complete).toBe(false)
  expect(http.saves).toHaveLength(1)
  expect(ds.getView('WFM_FLOW_NODE')!.getEditingRow('N1')?.['TITLE']).toBe('Later')
  expect(storage.writes).toBe(1);expect(storage.posts).toEqual([])
  const saved=await saveFlowDesignInfo({runtime,flowModelId:'FM-1'});expect(saved.complete).toBe(true);expect(storage.writes).toBe(2)
 })

 it('keeps the designed file undispatched while the database receipt remains unknown',async()=>{
  const {runtime,ds,http,nodes}=await fixture()
  const command={runtime,flowModelId:'FM-1'}
  nodes.updateEditingValue('N1','TITLE','Changed before connection loss')
  http.failAfterWrite=true
  await expect(saveFlowDesignInfo(command)).rejects.toThrow()
  const original=ds.saveJournal.batchId
  expect(storage.writes).toBe(0)
  expect(http.saves).toHaveLength(1)
  expect(http.records['WFM_FLOW_NODE']![0]?.['TITLE']).toBe('Changed before connection loss')
  const readsBefore=http.reads.length
  await expect(saveFlowDesignInfo(command)).rejects.toThrow('仍缺少原请求终态')
  expect(ds.saveJournal).toMatchObject({batchId:original,currentRecoverableAction:'verify-original-receipt'})
  expect(http.reads.slice(readsBefore)).toMatchObject([{table:'WFM_FLOW_NODE', data:{Table:[{
   Filter:{Field:'rowid',Operator:'in',ValueFun:{Type:'GetConstValue',Value:['N1']}},
  }]}}])
  expect(storage.writes).toBe(0)
  expect(http.saves).toHaveLength(1)
 })

 it('keeps both drafts after a database refusal and submits again only on explicit save',async()=>{
  const {runtime,ds,http,nodes}=await fixture()
  const command={runtime,flowModelId:'FM-1'}
  nodes.updateEditingValue('N1','TITLE','Changed after explicit retry')
  http.rejectNextSave=true
  await expect(saveFlowDesignInfo(command)).rejects.toThrow()
  expect(storage.writes).toBe(0)
  expect(http.saves).toHaveLength(0)
  expect(nodes.getEditingRow('N1')?.['TITLE']).toBe('Changed after explicit retry')
  const document=ds.getView('FlowDesignDocument','document-FM-1')!
  expect(document.hasEditingChanges()||document.dirtyTracking.hasPendingChanges()).toBe(true)
  await expect(saveFlowDesignInfo(command)).resolves.toEqual({complete:true})
  expect(http.saves).toHaveLength(1)
  expect(storage.writes).toBe(1)
 })
})
