import {describe, expect, it, vi} from 'vitest'
import {captureBlueprintReceipt} from '@spark-appworks/spark-project-model'
import {blueprintChoiceFields, navigationChoiceKeys} from '@/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-choice-keys'
import {DataSet, DataSpaceApiError, DataSpaceQueryContext, DataSpaceQueryTable, DataViewSaveNotAppliedError, type DataRow, type DataView} from '@spark-appworks/spark-data'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import * as bindingCatalog from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'

const PROJECT='APP-1'
const FIELDS=['rowid','SysId','prowid','FunOrderValue','name','FunName','funCode','conid','conType','NavigationUrl',
  'NavigationImageWxz','MobileUrl','NavigationType','ChildItemLocation','NavigationShowType','HorizontalAlignment',
  'IsShowAtNav','IsShowChildItem','BeginGroup','memo','htmlDesc','VersionId','DifficultyFactor','Manhour','Number','Sum','Total','personCharge','status']
type FixtureOptions=Readonly<{probeEditable?:readonly string[];hiddenFields?:readonly string[];editableByRow?:Readonly<Record<string,readonly string[]>>;outputFields?:readonly string[];
  omitTotal?:boolean;totalDelta?:number;orphan?:boolean;unknownFirstSave?:boolean;firstSaveRejection?:DataSpaceApiError;loseReceiptBeforeWrite?:boolean;
  verifyRejection?:boolean;allowAdd?:boolean;allowChild?:boolean;preparedOverride?:Readonly<DataRow>}>

function initialRows():DataRow[]{return [
  {rowid:'NAV-ROOT',SysId:PROJECT,prowid:'000000',FunOrderValue:0,name:'APP',FunName:'APP',funCode:'APP',conid:'',conType:'Model',NavigationUrl:''},
  {rowid:'NAV-GROUP',SysId:PROJECT,prowid:'NAV-ROOT',FunOrderValue:0,name:'Group',FunName:'Group',funCode:'GROUP',conid:'',conType:'Model',NavigationUrl:''},
  {rowid:'NAV-BOUND',SysId:PROJECT,prowid:'NAV-GROUP',FunOrderValue:0,name:'DataSetManage',FunName:'DataSpace',funCode:'DATA-SPACE-MANAGE',conid:'DATASET-1',conType:'Navitem',NavigationUrl:'vue:/features/data-platform/data-set-management/ui/data-set-list-page'},
  {rowid:'NAV-BOUND-2',SysId:PROJECT,prowid:'NAV-ROOT',FunOrderValue:1,name:'Service',FunName:'Service',funCode:'SERVICE',conid:'',conType:'Navitem',NavigationUrl:''},
  {rowid:'NAV-OTHER',SysId:PROJECT,prowid:'NAV-ROOT',FunOrderValue:2,name:'Other',FunName:'Other',funCode:'OTHER',conid:'',conType:'Navitem',NavigationUrl:''},
].map(row=>({...Object.fromEntries(FIELDS.map(field=>[field,field==='FunOrderValue'?0:''])),...row}))}

function createFixture(options:FixtureOptions={}){
  const rows=initialRows(),hidden=new Set(options.hiddenFields??[]),output=new Set(options.outputFields??FIELDS),editable=options.editableByRow??{}
  if(options.orphan)rows.push({rowid:'NAV-ORPHAN',SysId:PROJECT,prowid:'NAV-MISSING',FunOrderValue:9,name:'Orphan',FunName:'Orphan',funCode:'ORPHAN',conType:'Navitem',NavigationUrl:''})
  const dataSet=DataSet.fromJson({scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,tables:{Base_NavigationInfo:{
    modelBinding:{modelId:`${LOWCODE_APPLICATION_CATALOG_FORM_KEY}p000`,modelName:'Base_NavigationInfo'},
    columns:FIELDS.map(name=>({name,type:name==='FunOrderValue'?'number':'string',isPrimaryKey:name==='rowid'})),
    views:{default:{autoLoad:false,fields:[...output],treeConfig:{idField:'rowid',parentIdField:'prowid',textField:'FunName',rootParentValue:'000000'}},
      savedProjectNodes:{autoLoad:false,filterExpression:{field:'SysId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},queryConfig:{allPages:true,maxRows:50000}}},
  }}})
  const view=dataSet.getView('Base_NavigationInfo','default')!
  const saveRequests:Array<Readonly<{ids:readonly string[];patches:readonly DataRow[]}>>=[]
  const verificationIds:string[][]=[]
  let queryCount=0,saveAttempts=0,writeCount=0,unknownPending=false,unknownFirstSave=options.unknownFirstSave===true
  let pendingSavedRowIds:readonly unknown[]=[]
  let nextQueryGate:Readonly<{started:()=>void;wait:Promise<void>}>&{release:()=>void}|undefined
  const result=(selected:readonly DataRow[])=>({
    rows:selected,total:options.omitTotal?0:selected.length+(options.totalDelta??0),countReported:!options.omitTotal,resultPrimaryKey:'rowid',
    rowKey:(row:Readonly<DataRow>)=>row['rowid'],
    assertIdentity:(identity:{scenarioId:string;metaName:string})=>{
      if(identity.scenarioId!==LOWCODE_APPLICATION_CATALOG_FORM_KEY||identity.metaName!=='Base_NavigationInfo')throw new Error('blueprint query identity mismatch')
    },
    fieldAccess:(key:unknown,field:string)=>{
      const row=selected.find(candidate=>candidate['rowid']===key)
      const readable=Boolean(row&&output.has(field)&&Object.hasOwn(row,field)&&!hidden.has(field))
      const canWrite=readable&&((editable[String(key)]??['prowid','FunOrderValue']).includes(field))
      return {read:readable?'visible' as const:'invisible' as const,write:canWrite?'allowed' as const:'denied' as const,
        component:readable?(canWrite?'editable' as const:'readonly' as const):'hidden' as const,required:false,
        writeMode:canWrite?'editable' as const:'readonly' as const}
    },
    readFieldAccess:(row:Readonly<DataRow>,field:string)=>output.has(field)&&Object.hasOwn(row,field)&&!hidden.has(field)?'visible' as const:'invisible' as const,
    addActionState:()=> options.allowAdd===true?'enabled' as const:'disabled' as const,editActionState:()=> 'enabled' as const,deleteActionState:()=> 'disabled' as const,
    createChildActionState:()=> options.allowChild===true?'enabled' as const:'hidden' as const,viewActionState:()=> 'enabled' as const,
    prepareNewRow:(input:DataRow)=>({...input,rowid:crypto.randomUUID()}),
    prepareNewRowWithIdentity:(input:DataRow,identity:Readonly<{field:string;value:string|number}>)=>({...input,...options.preparedOverride,[identity.field]:identity.value}),
    newRowFieldAccess:(field:string)=>({
      read:output.has(field)&&!hidden.has(field)?'visible' as const:'invisible' as const,
      write:options.allowAdd===true&&field!=='rowid'&&output.has(field)&&!hidden.has(field)?'allowed' as const:'denied' as const,
      required:false,
    }),
    ...(pendingSavedRowIds.length?{hasPendingSavedRowPermissions:true,pendingSavedRowIds}:{}),
  })
  const executor:Parameters<DataView['bindQueryExecutor']>[0]={
    queryColumns:target=>target.columns,
    executeQuery:async(_target,params)=>{
      queryCount++
      if(nextQueryGate){const gate=nextQueryGate;nextQueryGate=undefined;gate.started();await gate.wait}
      const matches=(row:DataRow,filter:unknown):boolean=>{
        if(!filter||typeof filter!=='object')return true
        const condition=filter as Record<string,unknown>
        if(Array.isArray(condition['filters']))return condition['filters'].every(item=>matches(row,item))
        if(condition['logic']==='and'&&Array.isArray(condition['conditions']))return condition['conditions'].every(item=>matches(row,item))
        const raw=condition['value'],field=condition['field']
        const param=raw&&typeof raw==='object'&&(raw as Record<string,unknown>)['Type']==='GetInputParam'?String((raw as Record<string,unknown>)['ParamName']):undefined
        const value=param===undefined?raw:params.context?.[param]
        if(typeof field==='string'&&condition['operator']==='in'&&Array.isArray(value))return value.map(String).includes(String(row[field]??''))
        return typeof field!=='string'||String(row[field]??'')===String(value??'')
      }
      const selected = rows.filter(row=>row['SysId']===PROJECT&&matches(row,params.filter))
      if (options.probeEditable && _target.viewId.startsWith('blueprintUpdateReadback_')) {
        const table = new DataSpaceQueryTable({scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY, metaName:'Base_NavigationInfo'})
        const items = selected.map(row => ({...row, lingma_sys_params:{
          r:[], h:[], m:[], d:false, e:row['rowid'] === 'NAV-OTHER' ? options.probeEditable : editable[String(row['rowid'])],
        }}))
        return new DataSpaceQueryContext({identity:table.identity, scope:PROJECT, readScope:()=>PROJECT,
          snapshot:table.applyResult({Result:{primaryKeyField:'rowid',allowAdd:false,data:{Items:items,Count:items.length}}})})
      }
      return result(selected)
    },
    save:async command=>{
      saveAttempts++
      if(saveAttempts===1&&options.firstSaveRejection)throw options.firstSaveRejection
      if(saveAttempts===1&&options.loseReceiptBeforeWrite){
        unknownPending=true
        throw new Error('publication transport interrupted')
      }
      const added=command.changes[0]?.changes.added??[]
      const changes=command.changes[0]?.changes.changed??[]
      const ids=[...added,...changes].map(row=>String(row['rowid']??''))
      if(unknownPending){
        verificationIds.push(ids)
        const verified=[...added,...changes].every(patch=>{
          const stored=rows.find(row=>row['rowid']===patch['rowid']&&row['SysId']===PROJECT)
          return stored&&Object.entries(patch).every(([field,value])=>Object.is(stored[field],value))
        })
        if(!verified)throw new Error('SPARK_SAVE_UNVERIFIABLE: 原移动补丁状态不完整')
        unknownPending=false
        return command.changes.map(change=>{const changed=change.changes.changed??[];return {metaName:change.identity.metaName,changed,added:change.changes.added??[],deleted:[],
          changedFields:changed.map(row=>Object.keys(row)),context:result(rows.filter(row=>row['SysId']===PROJECT))}})
      }
      const patches=[...added,...changes].map(patch=>({...patch}))
      saveRequests.push({ids,patches});writeCount++
      for(const patch of added)rows.push({...patch})
      for(const patch of changes){const stored=rows.find(row=>row['rowid']===patch['rowid']&&row['SysId']===PROJECT);if(stored)Object.assign(stored,patch)}
      if(unknownFirstSave){unknownFirstSave=false;unknownPending=true;throw Object.assign(new Error('transport timeout after apply'),{name:'RequestError'})}
      pendingSavedRowIds=added.map(row=>row['rowid'])
      return command.changes.map(change=>{const changed=change.changes.changed??[],created=change.changes.added??[];return {metaName:change.identity.metaName,changed,added:created,deleted:[],
        changedFields:changed.map(row=>Object.keys(row)),context:result(rows.filter(row=>row['SysId']===PROJECT))}})
    },
    refreshSavedRowPermissions:async()=>{
      pendingSavedRowIds=[]
      return result(rows.filter(row=>row['SysId']===PROJECT))
    },
    ...(options.verifyRejection?{async verifyPendingSave(command){
      if(!unknownPending)throw Error('原批尚无证明')
      verificationIds.push(command.changes.flatMap(({changes})=>[...changes.added??[],...changes.changed??[]].map(row=>String(row['rowid']))))
      unknownPending=false
      throw new DataViewSaveNotAppliedError(command.changes,'原批拒绝')
    }}:{}),
    hasUnconfirmedSave:()=>unknownPending,
  }
  view.bindQueryExecutor(executor)
  dataSet.getView('Base_NavigationInfo','savedProjectNodes')!.bindQueryExecutor(executor)
  const owner=new BlueprintWorkspaceDataView(dataSet,PROJECT,()=>undefined)
  return {dataSet,view,owner,rows,saveRequests,verificationIds,queryCount:()=>queryCount,saveAttempts:()=>saveAttempts,writeCount:()=>writeCount,
    holdNextQuery(){let started!:()=>void,release!:()=>void;const startedPromise=new Promise<void>(resolve=>{started=resolve}),wait=new Promise<void>(resolve=>{release=resolve});
      nextQueryGate={started,wait,release};return {started:startedPromise,release}},
  }
}

function findNode(node:{nodeId:string;children?:readonly any[]},id:string):any{return node.nodeId===id?node:node.children?.map(child=>findNode(child,id)).find(Boolean)}
function withPosition(node:any,parentNodeId:string,order:number):any{return {...node,parentNodeId,navigation:{...(node.navigation??{title:node.capability.name,order,publishInMenu:false,showChildren:false,beginGroup:false}),order}}}

it('keeps the original publication receipt unknown when another workspace writes the same pointer',async()=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId']},loseReceiptBeforeWrite:true})
  const {owner}=fixture
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  const version='r=1;s=1;t=1;m=1'
  await owner.load('NAV-BOUND')
  owner.update('VersionId',version)
  await expect(owner.saveSelectedNode(progress)).rejects.toThrow('publication transport interrupted')
  const storedRow=fixture.rows.find(row=>row['rowid']==='NAV-BOUND')!
  expect(storedRow['VersionId']).toBe('')
  storedRow['VersionId']=version

  await expect(owner.saveSelectedNode(progress)).rejects.toThrow('发布指针原提交缺少权威保存回执')
  await expect(owner.save()).rejects.toThrow('发布指针原提交缺少权威保存回执')
  expect(()=>owner.cancel()).toThrow('保存结果未确认，不能取消')
  expect(progress.beforeSubmit).toHaveBeenCalledOnce()
  expect(progress.accepted).not.toHaveBeenCalled()
  expect(progress.rejected).not.toHaveBeenCalled()
  expect(owner.hasPendingBlueprintCommand).toBe(true)
  expect(fixture.saveAttempts()).toBe(1)
  expect(fixture.verificationIds).toEqual([])
})

it('settles a formally rejected publication pointer and preserves a later explicit save',async()=>{
  const refusal=new DataSpaceApiError(409,'publication pointer request rejected')
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId']},firstSaveRejection:refusal})
  const {owner}=fixture
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  await owner.load('NAV-BOUND')
  owner.update('VersionId','r=1;s=1;t=1;m=1')
  await expect(owner.saveSelectedNode(progress)).rejects.toBe(refusal)
  expect(progress.beforeSubmit).toHaveBeenCalledOnce()
  expect(progress.rejected).toHaveBeenCalledOnce()
  expect(progress.accepted).not.toHaveBeenCalled()
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  expect(fixture.saveAttempts()).toBe(1)
  expect(fixture.writeCount()).toBe(0)
  owner.cancel()
  expect(owner.value('VersionId')).toBe('')
  owner.update('VersionId','r=2;s=2;t=2;m=2')
  await owner.saveSelectedNode(progress)
  expect(progress.accepted).toHaveBeenCalledOnce()
  expect(fixture.saveRequests).toEqual([{ids:['NAV-BOUND'],patches:[expect.objectContaining({VersionId:'r=2;s=2;t=2;m=2'})]}])
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  expect(owner.value('VersionId')).toBe('r=2;s=2;t=2;m=2')
})

describe('BlueprintWorkspaceDataView direct DataSet contract',()=>{
  it('invalidates planning inputs even when a reload returns the same tree', async () => {
    const { owner } = createFixture({})
    const first = await owner.loadProjectTree()
    const revision = owner.queryRevision
    expect(await owner.loadProjectTree()).toEqual(first)
    expect(owner.queryRevision).toBeGreaterThan(revision)
    owner.dispose()
    expect(() => owner.queryRevision).toThrow('已释放')
  })

  it.each(['NavigationUrl', 'MobileUrl'])('rejects a foreign-scope child before staging an entire blueprint batch (%s)', async field => {
    const fixture = createFixture({allowChild: true, editableByRow: {'NAV-ROOT': ['SysId', 'prowid', 'name', 'NavigationUrl', 'MobileUrl', 'FunOrderValue']}})
    await fixture.owner.loadProjectTree()
    const children = [
      {nodeId: 'NEW-1', fields: {name: '有效节点', FunOrderValue: 0, NavigationUrl: 'cfg:child-tool'}},
      {nodeId: 'NEW-2', fields: {name: '无效节点', FunOrderValue: 1, [field]: 'vue:/login'}},
    ]
    await expect(fixture.owner.addChildNodes('NAV-ROOT', children)).rejects.toThrow('蓝图导航地址不属于应用作用域')
    expect(fixture.saveAttempts()).toBe(0)
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.owner.hasPendingBlueprintCommand).toBe(false)

    await expect(fixture.owner.addChildNodes('NAV-ROOT', children.map(child => ({
      ...child, fields: {...child.fields, [field]: 'cfg:child-tool'},
    })))).resolves.toEqual(['NEW-1', 'NEW-2'])
    expect(fixture.saveRequests).toHaveLength(1)
  })

  it('rejects a child with duplicate companion scenarios before staging siblings', async () => {
    const fixture = createFixture({allowChild:true, editableByRow:{'NAV-ROOT':['SysId','prowid','name','NavigationUrl','conid','FunOrderValue']}})
    await fixture.owner.loadProjectTree()
    await expect(fixture.owner.addChildNodes('NAV-ROOT', [
      {nodeId:'NEW-1',fields:{name:'登记',FunOrderValue:0,NavigationUrl:'cfg:create'}},
      {nodeId:'NEW-2',fields:{name:'查询',FunOrderValue:1,NavigationUrl:'cfg:list?additionalScenarioIds=ORDERS&additionalScenarioIds=ORDERS'}},
    ])).rejects.toThrow('附加场景为空、重复')
    expect(fixture.saveAttempts()).toBe(0)
    expect(fixture.owner.dirty).toBe(false)
  })

  it('keeps numeric order and converts only the navigation flags declared as text', async () => {
    const fixture = createFixture({allowChild:true, editableByRow:{
      'NAV-ROOT':['SysId','prowid','name','FunOrderValue','IsShowAtNav','IsShowChildItem','BeginGroup'],
    }})
    await fixture.owner.loadProjectTree()
    const input = {name:'工单', FunOrderValue:0, IsShowAtNav:0, IsShowChildItem:1, BeginGroup:0}
    expect(fixture.owner.preflightChildNode('NAV-ROOT',input)).toMatchObject({
      FunOrderValue:0, IsShowAtNav:'0', IsShowChildItem:'1', BeginGroup:'0',
    })
    expect(input.IsShowChildItem).toBe(1)
    expect(fixture.saveAttempts()).toBe(0)
  })

  it.each([null,'','  '])('does not accept an owner-prepared empty value in place of numeric zero (%s)',async value=>{
    const fixture=createFixture({allowChild:true,editableByRow:{'NAV-ROOT':['SysId','prowid','name','FunOrderValue']},preparedOverride:{FunOrderValue:value}})
    await fixture.owner.loadProjectTree()
    await expect(fixture.owner.addChildNodes('NAV-ROOT',[
      {nodeId:'NEW-1',fields:{name:'one',FunOrderValue:0}},
      {nodeId:'NEW-2',fields:{name:'two',FunOrderValue:0}},
    ])).rejects.toThrow('owner 未准备身份匹配')
    expect(fixture.saveRequests).toHaveLength(0)
    expect(fixture.owner.dirty).toBe(false)
  })

  it('preserves numeric-string comparison while retaining DataView numeric validation',async()=>{
    const fixture=createFixture({allowChild:true,editableByRow:{'NAV-ROOT':['SysId','prowid','name','FunOrderValue']},preparedOverride:{FunOrderValue:'0'}})
    await fixture.owner.loadProjectTree()
    await expect(fixture.owner.addChildNodes('NAV-ROOT',[
      {nodeId:'NEW-1',fields:{name:'one',FunOrderValue:0}},
      {nodeId:'NEW-2',fields:{name:'two',FunOrderValue:0}},
    ])).rejects.toThrow('DATA_VIEW_SAVE_VALIDATION')
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it.each(['valid', 'refresh', 'human', 'copy', 'other', 'repeat', 'mixed'])('binds batch staging to one original query (%s)', async mode => {
    const options = { allowChild: true, editableByRow: {
      'NAV-ROOT': ['SysId', 'prowid', 'name', 'NavigationUrl', 'FunOrderValue'],
      'NAV-BOUND': ['name'], 'NAV-BOUND-2': ['name'],
    } }
    const fixture = createFixture(options)
    const { owner, view } = fixture
    await owner.loadProjectTree()
    const updates = []
    for (const id of ['NAV-BOUND', 'NAV-BOUND-2']) {
      await owner.load(id)
      const node = owner.nodeData()
      updates.push({ ...node, capability: { ...node.capability, name: `${id}-planned` } })
    }
    if (mode === 'mixed') {
      const child = { nodeId: 'NEW-1', parentNodeId: 'NAV-ROOT', fields: { name: '工单', NavigationUrl: 'cfg:orders', FunOrderValue: 3 } }
      await owner.addAndUpdateChildNodes([child], updates)
      expect(fixture.saveRequests).toHaveLength(1)
      expect(fixture.saveRequests[0]?.ids).toEqual(expect.arrayContaining(['NEW-1', 'NAV-BOUND', 'NAV-BOUND-2']))
      return
    }
    const prepared = await owner.preflightNodeDataBatch(updates)
    if (mode === 'refresh') await owner.loadProjectTree()
    if (mode === 'human') view.updateEditingValue('NAV-BOUND-2', 'name', 'later edit')
    if (mode === 'valid' || mode === 'repeat') {
      owner.updateNodeDataBatch(prepared)
      expect(view.getEditingPatch('NAV-BOUND')).toMatchObject({ name: 'NAV-BOUND-planned' })
      if (mode === 'repeat') expect(() => owner.updateNodeDataBatch(prepared)).toThrow('预检')
    } else {
      const target = mode === 'other' ? createFixture(options) : fixture
      if (target !== fixture) await target.owner.loadProjectTree()
      expect(() => target.owner.updateNodeDataBatch(mode === 'copy' ? [...prepared] : prepared)).toThrow()
      expect(target.view.hasEditingChanges('NAV-BOUND')).toBe(false)
      if (mode === 'human') expect(view.getEditingPatch('NAV-BOUND-2')).toMatchObject({ name: 'later edit' })
    }
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it.each(['valid', 'changed', 'extra', 'missing', 'wrong'])('checks planned fields before staging (%s)', async change => {
    const fixture = createFixture({ editableByRow: { 'NAV-BOUND': ['name', 'funCode'] } })
    await fixture.owner.load('NAV-BOUND')
    const before = fixture.owner.nodeData()
    const next = {
      ...before,
      capability: { ...before.capability, name: 'Revised', ...(change === 'extra' ? { code: 'OTHER' } : {}) },
      expectedUpdate: {
        name: change === 'changed' ? 'Older' : 'DataSetManage', memo: '',
        fields: { name: change === 'wrong' ? 'Different' : 'Revised', ...(change === 'missing' ? { memo: 'new' } : {}) },
      },
    }
    if (change === 'valid') expect(fixture.owner.preflightNodeData(next)).toEqual({ name: 'Revised' })
    else expect(() => fixture.owner.updateNodeData(next)).toThrow('蓝图更新计划已过期')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('distinguishes unset navigation modes from explicit zero values',async()=>{
    const fixture=createFixture({editableByRow:{'NAV-BOUND':['NavigationType','NavigationShowType']}})
    await fixture.owner.load('NAV-BOUND')
    const before=fixture.owner.nodeData()
    expect(before.navigation).toBeDefined()
    const patch=fixture.owner.preflightNodeData({...before,navigation:{...before.navigation!,openMode:'embedded'}})
    expect(patch).toEqual({NavigationType:'0'})
    const displayPatch=fixture.owner.preflightNodeData({...before,navigation:{...before.navigation!,displayMode:'0'}})
    expect(displayPatch).toEqual({NavigationShowType:'0'})
  })

  it('requires parent row child permission even when table add is enabled',async()=>{
    const fixture=createFixture({allowAdd:true})
    await fixture.owner.loadProjectTree()
    expect(fixture.view.addActionState()).toBe('enabled')
    expect(fixture.owner.childCreateActionState('NAV-ROOT')).toBe('hidden')
    await expect(fixture.owner.addModuleNode('NAV-ROOT')).rejects.toThrow('当前查询不允许在该父节点下新增子节点')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.rows).toHaveLength(5)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('keeps currentRow aligned with selected identity and clears its edit overlay on cancel',async()=>{
    const fixture=createFixture()
    await fixture.owner.load('NAV-BOUND')
    expect(fixture.view.currentRow).toBe(fixture.owner.row)
    expect(fixture.view.currentRow?.['rowid']).toBe('NAV-BOUND')
    fixture.owner.update('prowid','TEMP')
    expect(fixture.view.getEditingRow('NAV-BOUND')?.['prowid']).toBe('TEMP')
    fixture.owner.cancel()
    expect(fixture.view.getEditingRow('NAV-BOUND')?.['prowid']).not.toBe('TEMP')
    await fixture.owner.load('NAV-GROUP')
    expect(fixture.view.currentRow).toBe(fixture.owner.row)
    expect(fixture.view.currentRow?.['rowid']).toBe('NAV-GROUP')
    fixture.owner.update('prowid','TEMP')
    fixture.owner.cancel()
    expect(fixture.view.getEditingRow('NAV-GROUP')?.['prowid']).not.toBe('TEMP')
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('keeps selected-row read and write decisions from the DataView permission result',async()=>{
    const fixture=createFixture({editableByRow:{'NAV-BOUND':['prowid']},hiddenFields:['HorizontalAlignment']})
    await fixture.owner.load('NAV-BOUND')
    expect(fixture.owner.canRead('prowid')).toBe(true)
    expect(fixture.owner.canWrite('prowid')).toBe(true)
    expect(fixture.owner.canRead('HorizontalAlignment')).toBe(false)
    expect(fixture.owner.canWrite('HorizontalAlignment')).toBe(false)
    expect(()=>fixture.owner.update('HorizontalAlignment','Center')).toThrow('当前查询权限不允许写入')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('preflights every affected sibling and rejects descendant cycles without partial edits',async()=>{
    const fixture=createFixture({editableByRow:{'NAV-BOUND':['prowid','FunOrderValue'],'NAV-GROUP':['FunOrderValue'],'NAV-BOUND-2':[],'NAV-OTHER':['FunOrderValue']}})
    await expect(fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)).rejects.toThrow('权限拒绝移动行 NAV-BOUND-2')
    expect(fixture.view.editingRows).toEqual([])
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
    await expect(fixture.owner.moveNode('NAV-GROUP','NAV-BOUND',0)).rejects.toThrow('自身后代')
    expect(fixture.view.editingRows).toEqual([])
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it.each(['prowid','FunOrderValue'])('rejects a tree move when the DataView hides %s',async field=>{
    const fixture=createFixture({hiddenFields:[field]})
    await expect(fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)).rejects.toThrow('不可读取完整树结构')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('stages a permitted move, cancels without saving, then saves exact affected ids and reads them back',async()=>{
    const fixture=createFixture()
    await fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)
    expect(fixture.owner.dirty).toBe(true)
    expect(fixture.owner.treeProjection().children[0]?.nodeId).toBe('NAV-BOUND')
    expect(fixture.saveRequests).toHaveLength(0)
    fixture.owner.cancel()
    expect(fixture.owner.dirty).toBe(false)
    expect(findNode(fixture.owner.treeProjection(),'NAV-BOUND')?.parentNodeId).toBe('NAV-GROUP')
    await fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)
    await fixture.owner.save()
    expect(fixture.saveRequests).toHaveLength(1)
    expect([...fixture.saveRequests[0]?.ids??[]].sort()).toEqual(['NAV-BOUND','NAV-BOUND-2','NAV-GROUP','NAV-OTHER'])
    expect(fixture.rows.find(row=>row['rowid']==='NAV-ROOT')?.['prowid']).toBe('000000')
    expect(fixture.rows.find(row=>row['rowid']==='NAV-BOUND')?.['prowid']).toBe('NAV-ROOT')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.owner.treeProjection().children.map(node=>node.nodeId)).toContain('NAV-BOUND')
  })

  it.each([true,false])('移动和排序共用一次采纳，拒绝时撤销原批 %s',async reject=>{
    const fixture=createFixture(reject?{firstSaveRejection:new DataSpaceApiError(409,'拒绝')}:undefined)
    const before=await fixture.owner.loadProjectTree(),group=findNode(before,'NAV-GROUP'),bound=findNode(before,'NAV-BOUND'),bound2=findNode(before,'NAV-BOUND-2'),other=findNode(before,'NAV-OTHER')
    const expected={...before,children:[{...group,children:[withPosition(bound2,'NAV-GROUP',0)]},withPosition(other,'NAV-ROOT',1),withPosition(bound,'NAV-ROOT',2)]}
    const commands=[
      {kind:'move' as const,nodeId:'NAV-BOUND',previousParentNodeId:'NAV-GROUP',parentNodeId:'NAV-ROOT',depth:1,siblingIndex:2,fields:{prowid:'NAV-ROOT',FunOrderValue:2}},
      {kind:'move' as const,nodeId:'NAV-BOUND-2',previousParentNodeId:'NAV-ROOT',parentNodeId:'NAV-GROUP',depth:2,siblingIndex:0,fields:{prowid:'NAV-GROUP',FunOrderValue:0}},
      {kind:'reorder' as const,nodeId:'NAV-OTHER',previousParentNodeId:'NAV-ROOT',parentNodeId:'NAV-ROOT',depth:1,siblingIndex:1,fields:{FunOrderValue:1}},
    ]
    const receive=vi.fn()
    const receipt=captureBlueprintReceipt({projectId:PROJECT,view:fixture.view,commands,receive})
    const operation=fixture.owner.applyLeafMoveBatch({beforeTree:before,commands,expectedTree:expected,receipt})
    if(reject){
      await expect(operation).rejects.toThrow()
      expect(receive).toHaveBeenCalledExactlyOnceWith({projectId:PROJECT,state:'not-applied',source:'direct',rejectedNodeIds:commands.map(item=>item.nodeId)})
      expect(fixture.writeCount()).toBe(0)
      expect(fixture.owner.dirty).toBe(false)
      expect(fixture.owner.hasPendingBlueprintCommand).toBe(false)
      expect(findNode(fixture.owner.treeProjection(),'NAV-BOUND')?.parentNodeId).toBe('NAV-GROUP')
      return
    }
    await operation
    expect(receive).toHaveBeenCalledWith({projectId:PROJECT,state:'confirmed',source:'direct',createdNodeIds:[],updatedNodeIds:commands.map(item=>item.nodeId)})
    expect(fixture.saveRequests).toHaveLength(1)
    expect([...fixture.saveRequests[0]?.ids??[]].sort()).toEqual(['NAV-BOUND','NAV-BOUND-2','NAV-OTHER'])
    expect(findNode(fixture.owner.treeProjection(),'NAV-BOUND-2')?.parentNodeId).toBe('NAV-GROUP')
    expect(fixture.owner.dirty).toBe(false)
  })

  it.each(['ordinary','planning'])('移动回执丢失只核原始多行，不重发 %s',async mode=>{
    const fixture=createFixture({unknownFirstSave:true})
    const before=await fixture.owner.loadProjectTree(),group=findNode(before,'NAV-GROUP'),bound=findNode(before,'NAV-BOUND'),bound2=findNode(before,'NAV-BOUND-2'),other=findNode(before,'NAV-OTHER')
    const expected={...before,children:[{...group,children:[withPosition(bound2,'NAV-GROUP',0)]},withPosition(other,'NAV-ROOT',1),withPosition(bound,'NAV-ROOT',2)]}
    const commands=[
      {kind:'move' as const,nodeId:'NAV-BOUND',previousParentNodeId:'NAV-GROUP',parentNodeId:'NAV-ROOT',depth:1,siblingIndex:2,fields:{prowid:'NAV-ROOT',FunOrderValue:2}},
      {kind:'move' as const,nodeId:'NAV-BOUND-2',previousParentNodeId:'NAV-ROOT',parentNodeId:'NAV-GROUP',depth:2,siblingIndex:0,fields:{prowid:'NAV-GROUP',FunOrderValue:0}},
      {kind:'reorder' as const,nodeId:'NAV-OTHER',previousParentNodeId:'NAV-ROOT',parentNodeId:'NAV-ROOT',depth:1,siblingIndex:1,fields:{FunOrderValue:1}},
    ]
    const receive=vi.fn()
    const receipt=mode==='planning'?captureBlueprintReceipt({projectId:PROJECT,view:fixture.view,commands,receive}):undefined
    await expect(fixture.owner.applyLeafMoveBatch({beforeTree:before,commands,expectedTree:expected,receipt})).rejects.toThrow('transport timeout after apply')
    expect(fixture.owner.hasPendingBlueprintCommand).toBe(true)
    const originalIds=['NAV-BOUND','NAV-BOUND-2','NAV-OTHER']
    expect([...fixture.saveRequests[0]?.ids??[]].sort()).toEqual(originalIds)
    expect(()=>fixture.owner.cancel()).toThrow('不能取消')
    if(mode==='planning'){
      await expect(fixture.owner.save()).rejects.toThrow('待核验')
      expect(receive).not.toHaveBeenCalled()
      expect(fixture.verificationIds).toEqual([])
      expect(fixture.writeCount()).toBe(1)
      return
    }
    await fixture.owner.save()
    expect(fixture.saveRequests).toHaveLength(1)
    expect(fixture.verificationIds).toEqual([originalIds])
    expect(fixture.saveAttempts()).toBe(2)
    expect(fixture.writeCount()).toBe(1)
    expect(fixture.owner.hasPendingBlueprintCommand).toBe(false)
    expect(fixture.owner.dirty).toBe(false)
  })

  it('fences an old selected-row query when a newer selection arrives',async()=>{
    const fixture=createFixture(),gate=fixture.holdNextQuery()
    const oldLoad=fixture.owner.load('NAV-BOUND')
    await gate.started
    const newLoad=fixture.owner.load('NAV-GROUP')
    gate.release()
    await expect(oldLoad).rejects.toThrow('结果已过期')
    await newLoad
    expect(fixture.owner.nodeId).toBe('NAV-GROUP')
    expect(fixture.owner.row?.['rowid']).toBe('NAV-GROUP')
  })

  it('fails closed when a returned tree row references a missing parent',async()=>{
    const fixture=createFixture({orphan:true})
    await expect(fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)).rejects.toThrow('父节点闭包缺失')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('keeps stored orphan rows readable as top-level nodes for tree and navigation consumers',async()=>{
    const fixture=createFixture({orphan:true})
    const tree=await fixture.owner.loadProjectTree()
    expect(tree.children.map(node=>node.nodeId)).toContain('NAV-ORPHAN')
    const records=await fixture.owner.loadProjectRecords()
    expect(records.find(record=>record.nodeId==='NAV-ORPHAN')?.parentNodeId).toBe('NAV-MISSING')
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('maps the synthetic root target to the formal root parent identity',async()=>{
    const fixture=createFixture()
    await fixture.owner.moveNode('NAV-BOUND','project-blueprint:APP-1',0)
    expect(fixture.view.getEditingRow('NAV-BOUND')?.['prowid']).toBe('000000')
    expect(fixture.owner.treeProjection().children.map(node=>node.nodeId)).toContain('NAV-BOUND')
  })

  it('rejects a tree move when the DataView total differs from returned rows',async()=>{
    const fixture=createFixture({totalDelta:1})
    await expect(fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)).rejects.toThrow('总数与行数不一致')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('rejects a tree move when the backend omits the total',async()=>{
    const fixture=createFixture({omitTotal:true})
    await expect(fixture.owner.moveNode('NAV-BOUND','NAV-ROOT',0)).rejects.toThrow('总数与行数不一致或未确认')
    expect(fixture.owner.dirty).toBe(false)
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('retains an authorized funCode in the tree projection',async()=>{
    const fixture=createFixture({outputFields:FIELDS})
    const tree=await fixture.owner.loadProjectTree()
    expect(fixture.owner.hasOutput('funCode')).toBe(true)
    expect(findNode(tree,'NAV-BOUND')?.capability.code).toBe('DATA-SPACE-MANAGE')
  })

  it('reads full-tree data-space impact with title fallback, visible navigation target and path ordering',async()=>{
    const fixture=createFixture()
    fixture.rows.find(row=>row['rowid']==='NAV-BOUND-2')!['conid']='DATASET-1'
    fixture.rows.find(row=>row['rowid']==='NAV-BOUND-2')!['FunName']=''
    await fixture.owner.loadProjectTree()
    const impact=await fixture.owner.readDataSpaceImpact(' DATASET-1 ')
    expect(impact).toEqual([
      {nodeId:'NAV-BOUND',path:'APP / Group / DataSpace',navigationTarget:'vue:/features/data-platform/data-set-management/ui/data-set-list-page'},
      {nodeId:'NAV-BOUND-2',path:'APP / Service',navigationTarget:''},
    ])
    expect(await fixture.owner.readDataSpaceImpact('NOT-BOUND')).toEqual([])
    expect(fixture.saveRequests).toHaveLength(0)
  })

  it('refuses data-space impact when conid is hidden, before the tree loads, or a bound row is an orphan',async()=>{
    const unloaded=createFixture()
    await expect(unloaded.owner.readDataSpaceImpact('DATASET-1')).rejects.toThrow('尚未加载项目树')
    await expect(unloaded.owner.readDataSpaceImpact(' ')).rejects.toThrow('需要正式数据空间身份')
    const hidden=createFixture({hiddenFields:['conid']})
    await hidden.owner.loadProjectTree()
    await expect(hidden.owner.readDataSpaceImpact('DATASET-1')).rejects.toThrow('conid 不可读')
    const orphan=createFixture({orphan:true})
    orphan.rows.find(row=>row['rowid']==='NAV-ORPHAN')!['conid']='DATASET-1'
    await orphan.owner.loadProjectTree()
    await expect(orphan.owner.readDataSpaceImpact('DATASET-1')).rejects.toThrow('未读取到蓝图父节点：NAV-MISSING')
  })

  it('keeps original move ids fenced through unknown save and rejects a stale project scope',async()=>{
    let current=true
    const fixture=createFixture({unknownFirstSave:true})
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,PROJECT,()=>{if(!current)throw new Error('scope switched')})
    await owner.moveNode('NAV-BOUND','NAV-ROOT',0)
    await expect(owner.save()).rejects.toThrow('transport timeout after apply')
    expect(owner.hasUnconfirmedSave).toBe(true)
    expect(()=>owner.cancel()).toThrow('不能取消')
    await owner.save()
    expect(fixture.saveRequests[0]?.ids).toContain('NAV-BOUND')
    expect(fixture.writeCount()).toBe(1)
    current=false
    await expect(owner.moveNode('NAV-BOUND','NAV-ROOT',1)).rejects.toThrow('scope switched')
    expect(fixture.writeCount()).toBe(1)
  })
})

describe('BlueprintWorkspaceDataView saved-node read',()=>{
  it.each(['rowid','SysId','prowid'])('rejects hidden tree identity %s before projecting saved nodes',async field=>{
    const fixture=createFixture({hiddenFields:[field]})
    await expect(fixture.owner.readSavedProjectNodes(['name'],()=>undefined)).rejects.toThrow()
  })

  it('rejects a replaced input after the saved-node read',async()=>{
    const fixture=createFixture()
    const view=fixture.view.dataSet!.getView(fixture.view.tableName,'savedProjectNodes')!
    await expect(fixture.owner.readSavedProjectNodes(['name'],()=>{
      view.queryContext={projectId:'OTHER'}
    })).rejects.toThrow('DATA_VIEW_READ_RESULT')
  })

  it('reads every saved project node through the declared savedProjectNodes view and rejects an incomplete read',async()=>{
    const fixture=createFixture({hiddenFields:['NavigationUrl']})
    await fixture.owner.load('NAV-BOUND')
    const before=fixture.view.rows.length
    const nodes=await fixture.owner.readSavedProjectNodes(['name','NavigationUrl','hasChild'],()=>undefined)
    expect(nodes.map(node=>node.row['rowid']).sort()).toEqual(['NAV-BOUND','NAV-BOUND-2','NAV-GROUP','NAV-OTHER','NAV-ROOT'])
    expect(nodes.every(node=>node.hidden.includes('NavigationUrl')&&node.hidden.includes('hasChild')&&!node.hidden.includes('name'))).toBe(true)
    expect(nodes[0]?.row).not.toHaveProperty('NavigationUrl')
    expect(nodes[0]?.row).not.toHaveProperty('memo')
    expect(fixture.view.rows.length).toBe(before)
    expect(fixture.view.currentRow?.['rowid']).toBe('NAV-BOUND')

    const incomplete=createFixture({totalDelta:1})
    await expect(incomplete.owner.readSavedProjectNodes(['name'],()=>undefined)).rejects.toThrow('蓝图节点读取不完整')
  })
})

it('releases only the staged pointer when publication stops before dispatch',async()=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId','memo']}})
  const {owner}=fixture
  await owner.load('NAV-BOUND')
  owner.update('VersionId','r=1;s=1;t=1;m=1')
  const progress={accepted:vi.fn(),rejected:vi.fn(),beforeSubmit(){
    owner.update('memo','later human edit')
    throw new Error('publication interrupted')
  }}
  await expect(owner.saveSelectedNode(progress)).rejects.toThrow('publication interrupted')
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.value('memo')).toBe('later human edit')
  expect(owner.value('VersionId')).toBe('')
  expect(fixture.view.getDirtyChanges('NAV-BOUND')).not.toHaveProperty('VersionId')
  await owner.save()
  expect(fixture.saveRequests).toEqual([{ids:['NAV-BOUND'],patches:[expect.objectContaining({memo:'later human edit',VersionId:''})]}])
})

it.each(['memo','replacement'])('rechecks the publication patch after waiting for pending reads (%s)',async mode=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId','memo']}})
  const {owner}=fixture
  await owner.load('NAV-BOUND')
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  owner.update('VersionId','r=1;s=1;t=1;m=1')
  const pending=owner.saveSelectedNode(progress)
  owner.update('memo','later edit')
  if(mode==='replacement')owner.update('VersionId','r=2;s=2;t=2;m=2')
  await expect(pending).rejects.toThrow('发布指针编辑已变化')
  expect(progress.beforeSubmit).not.toHaveBeenCalled()
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.value('VersionId')).toBe(mode==='replacement'?'r=2;s=2;t=2;m=2':'')
  expect(fixture.view.getEditingPatch('NAV-BOUND')?.['memo']).toBe('later edit')
  expect(fixture.view.dirtyTracking.hasPendingChanges('NAV-BOUND')).toBe(false)
})

it('releases the original overlay when pointer write access ends before staging',async()=>{
  const {owner,view,saveAttempts}=createFixture({editableByRow:{'NAV-BOUND':['VersionId']}})
  await owner.load('NAV-BOUND')
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  owner.update('VersionId','r=1;s=1;t=1;m=1')
  const pending=owner.saveSelectedNode(progress)
  const access=view.fieldAccess.bind(view)
  vi.spyOn(view,'fieldAccess').mockImplementation((row,field)=>field==='VersionId'
    ? {...access(row,field),write:'denied'} : access(row,field))
  await expect(pending).rejects.toThrow('当前查询不再允许写入')
  expect(progress.beforeSubmit).not.toHaveBeenCalled()
  expect(saveAttempts()).toBe(0)
  expect(view.hasEditingChanges('NAV-BOUND')).toBe(false)
  expect(view.dirtyTracking.hasPendingChanges('NAV-BOUND')).toBe(false)
})

it.each(['NAV-GROUP','NAV-BOUND'])('drops only the original pointer after a refused selection of %s',async target=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId','memo']}})
  const {owner}=fixture
  await owner.load('NAV-BOUND')
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  owner.update('VersionId','r=1;s=1;t=1;m=1')
  const pending=owner.saveSelectedNode(progress)
  owner.update('memo','keep this edit')
  await expect(owner.load(target)).rejects.toThrow('有未保存修改')
  await expect(pending).rejects.toThrow('结果已过期')
  expect(progress.beforeSubmit).not.toHaveBeenCalled()
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.value('VersionId')).toBe('')
  expect(owner.value('memo')).toBe('keep this edit')
  await owner.save()
  expect(fixture.saveRequests[0]?.patches[0]).toMatchObject({VersionId:'',memo:'keep this edit'})
})

it('does not release an identical pointer from a fresh same-key query',async()=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId']}})
  const {owner}=fixture
  await owner.load('NAV-BOUND')
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  const version='r=1;s=1;t=1;m=1'
  owner.update('VersionId',version)
  const {BlueprintWorkspaceTreeLoader}=await import('@/platform-adapters/project/blueprint-workspace/blueprint-workspace-tree-loader')
  const idle=vi.spyOn(BlueprintWorkspaceTreeLoader.prototype,'lazyIdle').mockImplementationOnce(async()=>{
    owner.cancel()
    await owner.load('NAV-BOUND')
    owner.update('VersionId',version)
  })
  try {
    await expect(owner.saveSelectedNode(progress)).rejects.toThrow('原正式查询结果已失效')
  } finally {idle.mockRestore()}
  expect(owner.value('VersionId')).toBe(version)
  expect(fixture.saveAttempts()).toBe(0)
})

it.each(['overlay','staged','concurrent'])('keeps the publication pointer out of ordinary saves (%s)',async mode=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId']}})
  const {owner,view}=fixture
  await owner.load('NAV-BOUND')
  const version='r=1;s=1;t=1;m=1'
  owner.update('VersionId',version)
  if(mode==='staged')await view.applyEditingRows(['NAV-BOUND'])
  const ordinary=mode==='overlay'?owner.saveSelectedNode():owner.save()
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  const publication=mode==='concurrent'?owner.saveSelectedNode(progress):undefined
  const [result]=await Promise.allSettled([ordinary,publication])
  expect(result).toMatchObject({status:'rejected',reason:expect.objectContaining({message:expect.stringContaining('发布指针只能通过正式发布提交')})})
  if(publication){
    await publication
    expect(progress.beforeSubmit).toHaveBeenCalledOnce()
    expect(progress.accepted).toHaveBeenCalledOnce()
    expect(fixture.saveAttempts()).toBe(1)
  }else{
    expect(fixture.saveAttempts()).toBe(0)
    expect(owner.value('VersionId')).toBe(version)
    owner.cancel()
    expect(owner.value('VersionId')).toBe('')
  }
})

it('creates unpublished children without importing another publication pointer',async()=>{
  const fixture=createFixture({allowChild:true,editableByRow:{'NAV-ROOT':['SysId','prowid','name','NavigationUrl','FunOrderValue','VersionId']}})
  await fixture.owner.loadProjectTree()
  const fields={name:'工单',NavigationUrl:'cfg:orders',FunOrderValue:0,VersionId:''}
  const children=[{nodeId:'NEW-1',fields},{nodeId:'NEW-2',fields:{...fields,FunOrderValue:1,VersionId:'r=1;s=1;t=1;m=1'}}]
  await expect(fixture.owner.addChildNodes('NAV-ROOT',children)).rejects.toThrow('新增节点不能携带发布指针')
  expect(fixture.saveAttempts()).toBe(0)
  expect(fixture.owner.dirty).toBe(false)
  await expect(fixture.owner.addChildNodes('NAV-ROOT',children.map(child=>({
    ...child,fields:{...child.fields,VersionId:''},
  })))).resolves.toEqual(['NEW-1','NEW-2'])
  expect(fixture.saveAttempts()).toBe(1)
})

it.each(['single', 'siblings', 'parents', 'mixed', 'last'])('cancels %s after row preparation without dispatch', async mode => {
  const fields = ['SysId','prowid','name','NavigationUrl','FunOrderValue']
  const fixture = createFixture({allowChild:true, editableByRow:{'NAV-ROOT':fields,'NAV-GROUP':fields,'NAV-OTHER':['memo']}})
  const {owner,view} = fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const leaf = owner.nodeData()
  const child = {nodeId:'NEW-1', parentNodeId:'NAV-ROOT', fields:{name:'工单',NavigationUrl:'cfg:orders',FunOrderValue:3}}
  const other = {...child, nodeId:'NEW-2', parentNodeId:'NAV-GROUP'}
  const stage = vi.spyOn(view,'addChildRow')
  const review = {
    beforeStage: vi.fn(() => true),
    afterCreate: vi.fn(() => {
      if (mode === 'last' && stage.mock.calls.length === 1) return
      if (mode === 'mixed') view.updateEditingValue('NAV-OTHER','memo','人工保留')
      throw Error('本次策划已取消')
    }),
  }
  const command = mode === 'single'
    ? owner.addChildNode(child.parentNodeId, child.fields, {nodeId:child.nodeId, ...review})
    : mode === 'mixed' ? owner.addAndUpdateChildNodes([child],[{...leaf, capability:{...leaf.capability,description:'AI'}}], review)
      : mode === 'siblings' ? owner.addChildNodes(child.parentNodeId,[child, other],review)
        : owner.addChildNodesAcrossParents([child, other],review)
  await expect(command).rejects.toThrow('本次策划已取消')
  expect(review.beforeStage).toHaveBeenCalledOnce()
  expect(stage).toHaveBeenCalledTimes(mode === 'last' ? 2 : 1)
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  for (const id of ['NEW-1','NEW-2']) {
    expect(view.dirtyTracking.hasPendingChanges(id)).toBe(false)
    expect(view.rows.some(row => row['rowid'] === id)).toBe(false)
  }
  if (mode === 'mixed') expect(view.getEditingPatch('NAV-OTHER')).toEqual({memo:'人工保留'})
  else expect(owner.dirty).toBe(false)
})

it.each(['single', 'siblings', 'parents'])('rechecks approval before preparing any %s children', async mode => {
  const fields = ['SysId','prowid','name','NavigationUrl','FunOrderValue','conid']
  const fixture = createFixture({allowChild:true, editableByRow:{'NAV-ROOT':fields,'NAV-GROUP':fields}})
  const {view, dataSet} = fixture
  const owner = BlueprintWorkspaceDataView.forEditing(dataSet, PROJECT, {
    assertCurrent: () => undefined, dataSpaceCatalog: () => view, navigationChoices:blueprintChoiceFields(navigationChoiceKeys,()=>undefined),
  })
  await owner.loadProjectTree()
  const child = {nodeId:'NEW-1', parentNodeId:'NAV-ROOT', fields:{conid:'SCENE-A',name:'工单',NavigationUrl:'cfg:orders',FunOrderValue:3}}
  const other = {...child, nodeId:'NEW-2', parentNodeId:'NAV-GROUP'}
  const beforeStage = vi.fn(() => { throw new Error('采纳已失效') })
  const review = {beforeStage, afterCreate: vi.fn()}
  const stage = vi.spyOn(view, 'addChildRow')
  const verify = vi.spyOn(bindingCatalog, 'verifyBlueprintBindingCandidates').mockImplementationOnce(async (_, ids) => {
    expect([...ids]).toEqual(['SCENE-A'])
    await Promise.resolve()
    expect(beforeStage).not.toHaveBeenCalled()
    expect(stage).not.toHaveBeenCalled()
  })
  try {
    const command = mode === 'single'
      ? owner.addChildNode(child.parentNodeId, child.fields, {nodeId:child.nodeId, ...review})
      : mode === 'siblings' ? owner.addChildNodes(child.parentNodeId, [child, other], review)
        : owner.addChildNodesAcrossParents([child, other], review)
    await expect(command).rejects.toThrow('采纳已失效')
    expect(verify).toHaveBeenCalledOnce()
  } finally { verify.mockRestore() }
  expect(beforeStage).toHaveBeenCalledOnce()
  expect(stage).not.toHaveBeenCalled()
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.dirty).toBe(false)
})

it.each(['single','batch','mixed'])('rejects a pointer added by row preparation before %s dispatch',async mode=>{
  const fixture=createFixture({allowChild:true,editableByRow:{
    'NAV-ROOT':['SysId','prowid','name','NavigationUrl','FunOrderValue','VersionId'],'NAV-OTHER':['memo'],
  },preparedOverride:{VersionId:'r=1;s=1;t=1;m=1'}})
  const {owner}=fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const leaf=owner.nodeData()
  const child={nodeId:'NEW-1',parentNodeId:'NAV-ROOT',fields:{name:'工单',NavigationUrl:'cfg:orders',FunOrderValue:3}}
  const command=mode==='mixed'
    ? owner.addAndUpdateChildNodes([child],[{...leaf,capability:{...leaf.capability,description:'new memo'}}])
    : mode==='batch'?owner.addChildNodes('NAV-ROOT',[child,{...child,nodeId:'NEW-2'}]):owner.addChildNode('NAV-ROOT',child.fields,child.nodeId)
  await expect(command).rejects.toThrow('新增节点不能携带发布指针')
  expect(fixture.saveAttempts()).toBe(0)
  expect(owner.dirty).toBe(false)
  expect(fixture.view.rows.some(row=>row['rowid']===child.nodeId)).toBe(false)
  expect(fixture.view.hasEditingChanges('NAV-OTHER')).toBe(false)
})

const updateAccessCases = ['ordinary','mixed','mixed-later'].flatMap(path =>
  (path === 'mixed-later' ? ['row','field'] : ['row','field','allowed']).map(access => ({path, access})))

it.each(updateAccessCases)('独立预检核当前行和实际更新字段的写权 $path $access', async ({path, access}) => {
  const fixture = createFixture({allowChild:true, editableByRow:{
    'NAV-ROOT':['SysId','prowid','name','FunOrderValue'], 'NAV-OTHER':['memo','name'],
    'NAV-BOUND':['name'], 'NAV-BOUND-2':['memo'],
  }, probeEditable:access === 'row' ? [] : access === 'field' ? ['name'] : ['memo']})
  const {owner, dataSet, view} = fixture
  try {
    await owner.loadProjectTree()
    await owner.load('NAV-OTHER')
    const leaf = owner.nodeData()
    const child = {nodeId:'NEW-1',parentNodeId:'NAV-ROOT',fields:{name:'工单',FunOrderValue:3}}
    const save = vi.spyOn(dataSet, 'saveChanges')
    if (path === 'ordinary') {
      view.updateEditingValue('NAV-BOUND','name','新名称')
      view.updateEditingValue('NAV-OTHER','memo','新说明')
    }
    const gate = path === 'mixed-later' ? fixture.holdNextQuery() : undefined
    const pending = path === 'ordinary' ? owner.save()
      : owner.addAndUpdateChildNodes([child],[{...leaf,capability:{...leaf.capability,description:'新说明'}}])
    if (gate) {
      await gate.started
      view.updateEditingValue('NAV-BOUND-2','memo','后到草稿')
      gate.release()
    }
    if (access === 'allowed') {
      await pending
      expect(save).toHaveBeenCalledOnce()
      expect(fixture.writeCount()).toBe(1)
      expect(fixture.rows.find(row => row['rowid'] === 'NAV-OTHER')?.['memo']).toBe('新说明')
      return
    }
    const result = await Promise.allSettled([pending])
    expect(save).not.toHaveBeenCalled()
    expect(result[0]).toMatchObject({status:'rejected', reason:expect.objectContaining({message:expect.stringMatching(/NAV-OTHER.*权限/)})})
    expect(fixture.saveAttempts()).toBe(0)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(view.dirtyTracking.isPendingCreate('NEW-1')).toBe(false)
    expect(view.rows.some(row => row['rowid'] === 'NEW-1')).toBe(false)
    if (path === 'ordinary') {
      expect(view.getEditingPatch('NAV-BOUND')).toEqual({name:'新名称'})
      expect(view.getEditingPatch('NAV-OTHER')).toEqual({memo:'新说明'})
    } else expect(view.hasEditingChanges('NAV-OTHER')).toBe(false)
    if (gate) expect(view.getEditingPatch('NAV-BOUND-2')).toEqual({memo:'后到草稿'})
  } finally {dataSet.destroy()}
})

it.each(['memo','name','failure'])('preserves a later human edit during mixed preparation (%s)',async mode=>{
  const fixture=createFixture({allowChild:true,editableByRow:{
    'NAV-ROOT':['SysId','prowid','name','NavigationUrl','FunOrderValue'],'NAV-OTHER':['memo','name'],
  }})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const leaf=owner.nodeData()
  const child={nodeId:'NEW-1',parentNodeId:'NAV-ROOT',fields:{name:'工单',NavigationUrl:'cfg:orders',FunOrderValue:3}}
  const add=view.addChildRow.bind(view)
  const field=mode==='name'?'name':'memo'
  vi.spyOn(view,'addChildRow').mockImplementationOnce(async input=>{
    const row=await add(input)
    view.updateEditingValue('NAV-OTHER',field,'later human edit')
    if(mode==='failure')throw Error('fixture interrupted')
    return row
  })
  const command=owner.addAndUpdateChildNodes([child],[{...leaf,capability:{...leaf.capability,description:'batch memo'}}])
  await expect(command).rejects.toThrow(mode==='failure'?'fixture interrupted':'混合更新目标已有其他修改')
  expect(fixture.saveAttempts()).toBe(0)
  expect(view.getEditingPatch('NAV-OTHER')).toEqual({[field]:'later human edit'})
  expect(view.rows.some(row=>row['rowid']===child.nodeId)).toBe(false)
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  await owner.save()
  expect(fixture.saveRequests[0]?.patches[0]).toMatchObject({[field]:'later human edit'})
})

it.each(['create','mixed'].flatMap(mode=>['name','memo','VersionId'].map(field=>({mode,field}))))(
  'stops $mode before dispatch when the first prepared child changes $field',async({mode,field})=>{
    const fixture=createFixture({allowChild:true,editableByRow:{
      'NAV-ROOT':['SysId','prowid','name','FunOrderValue','memo','VersionId'],'NAV-OTHER':['memo'],
    }})
    const {owner,view}=fixture
    await owner.loadProjectTree()
    await owner.load('NAV-OTHER')
    const leaf=owner.nodeData()
    const children=['NEW-1','NEW-2'].map((nodeId,index)=>({nodeId,parentNodeId:'NAV-ROOT',fields:{name:nodeId,FunOrderValue:index+3}}))
    const add=view.addChildRow.bind(view)
    vi.spyOn(view,'addChildRow').mockImplementation(async input=>{
      const result=await add(input)
      if(view.rows.some(row=>row['rowid']==='NEW-2')){
        if(field==='memo')view.updateEditingValue('NEW-1',field,'unexpected')
        else view.updateRowById('NEW-1',{[field]:'unexpected'})
      }
      return result
    })
    const command=mode==='mixed'
      ?owner.addAndUpdateChildNodes(children,[{...leaf,capability:{...leaf.capability,description:'batch memo'}}])
      :owner.addChildNodesAcrossParents(children)
    await expect(command).rejects.toThrow('新增行在批次准备期间已变化')
    expect(fixture.saveAttempts()).toBe(0)
    expect(owner.dirty).toBe(false)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(view.rows.some(row=>String(row['rowid']).startsWith('NEW-'))).toBe(false)
  })

it.each(['single','batch','mixed'].flatMap(mode=>
  (mode==='mixed'?['parent','field','edit','memo']:['parent','field']).map(loss=>({mode,loss}))))(
  'rechecks $loss permission after $mode child preparation',async({mode,loss})=>{
    const fixture=createFixture({allowChild:true,editableByRow:{
      'NAV-ROOT':['SysId','prowid','name','FunOrderValue'],'NAV-OTHER':['memo'],
    }})
    const {owner,view}=fixture
    await owner.loadProjectTree()
    await owner.load('NAV-OTHER')
    const leaf=owner.nodeData()
    const children=['NEW-1','NEW-2'].map((nodeId,index)=>({nodeId,parentNodeId:'NAV-ROOT',fields:{name:nodeId,FunOrderValue:index+3}}))
    const add=view.addChildRow.bind(view)
    const access=view.fieldAccess.bind(view)
    vi.spyOn(view,'addChildRow').mockImplementation(async input=>{
      const result=await add(input)
      if(mode==='single'||view.rows.some(row=>row['rowid']==='NEW-2')){
        if(loss==='parent')vi.spyOn(view,'createChildActionState').mockReturnValue('hidden')
        else if(loss==='edit')vi.spyOn(view,'editActionState').mockReturnValue('disabled')
        else vi.spyOn(view,'fieldAccess').mockImplementation((row,field)=>
          (loss==='field'?row?.['rowid']==='NAV-ROOT'&&field==='name':row?.['rowid']==='NAV-OTHER'&&field==='memo')
            ? {...access(row,field),write:'denied'} : access(row,field))
      }
      return result
    })
    const command=mode==='mixed'
      ?owner.addAndUpdateChildNodes(children,[{...leaf,capability:{...leaf.capability,description:'batch memo'}}])
      :mode==='batch'?owner.addChildNodesAcrossParents(children):owner.addChildNode('NAV-ROOT',children[0]!.fields,'NEW-1')
    await expect(command).rejects.toThrow('派发前权限已变化')
    expect(fixture.saveAttempts()).toBe(0)
    expect(owner.dirty).toBe(false)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(view.rows.some(row=>String(row['rowid']).startsWith('NEW-'))).toBe(false)
  })

it.each(['single','batch','mixed'])('preserves a same-key draft from a replacement query during %s creation',async mode=>{
  const fixture=createFixture({allowChild:true,editableByRow:{
    'NAV-ROOT':['SysId','prowid','name','FunOrderValue'],'NAV-OTHER':['memo'],
  }})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const leaf=owner.nodeData()
  const children=['NEW-1','NEW-2'].map((nodeId,index)=>({nodeId,parentNodeId:'NAV-ROOT',fields:{name:nodeId,FunOrderValue:index+3}}))
  const add=view.addChildRow.bind(view)
  vi.spyOn(view,'addChildRow').mockImplementationOnce(async input=>{
    const original=await add(input)
    view.discardPendingChanges(['NEW-1'])
    await view.refresh()
    const parentRow=view.rows.find(row=>row['rowid']==='NAV-ROOT')!
    await add({...input,parentRow,data:{...input.data,name:'fresh draft'}})
    return original
  })
  const command=mode==='mixed'
    ?owner.addAndUpdateChildNodes(children,[{...leaf,capability:{...leaf.capability,description:'batch memo'}}])
    :mode==='batch'?owner.addChildNodesAcrossParents(children):owner.addChildNode('NAV-ROOT',children[0]!.fields,'NEW-1')
  await expect(command).rejects.toThrow('原正式查询结果已失效')
  expect(fixture.saveAttempts()).toBe(0)
  expect(view.rows.find(row=>row['rowid']==='NEW-1')?.['name']).toBe('fresh draft')
  expect(view.dirtyTracking.isPendingCreate('NEW-1')).toBe(true)
  expect(view.rows.some(row=>row['rowid']==='NEW-2')).toBe(false)
  expect(view.hasEditingChanges('NAV-OTHER')).toBe(false)
  expect(owner.hasPendingBlueprintCommand).toBe(false)
})

it.each(['single','batch','mixed'].flatMap(mode=>['failure','occupied','replacement'].filter(event=>mode!=='single'||event!=='occupied').map(event=>({mode,event}))))(
  'cleans only owned creations after $event in a $mode command',async({mode,event})=>{
    const fixture=createFixture({allowChild:true,editableByRow:{
      'NAV-ROOT':['SysId','prowid','name','FunOrderValue'],'NAV-OTHER':['memo'],
    }})
    const {owner,view}=fixture
    await owner.loadProjectTree()
    await owner.load('NAV-OTHER')
    const leaf=owner.nodeData()
    const children=['NEW-1','NEW-2'].map((nodeId,index)=>({nodeId,parentNodeId:'NAV-ROOT',fields:{name:nodeId,FunOrderValue:index+3}}))
    const add=view.addChildRow.bind(view)
    vi.spyOn(view,'addChildRow').mockImplementationOnce(async input=>{
      const row=await add(input)
      if(event==='failure')throw Error('interrupted after staging')
      if(event==='replacement')await view.removeRow('NEW-1')
      await add({...input,identity:{field:'rowid',value:event==='occupied'?'NEW-2':'NEW-1'},data:{...input.data,name:'independent'}})
      return row
    })
    const command=mode==='mixed'
      ?owner.addAndUpdateChildNodes(children,[{...leaf,capability:{...leaf.capability,description:'batch memo'}}])
      :mode==='single'?owner.addChildNode('NAV-ROOT',children[0]!.fields,'NEW-1'):owner.addChildNodesAcrossParents(children)
    await expect(command).rejects.toThrow()
    expect(fixture.saveAttempts()).toBe(0)
    const remaining=view.rows.filter(row=>String(row['rowid']).startsWith('NEW-'))
    expect(remaining.map(row=>row['name'])).toEqual(event==='failure'?[]:['independent'])
    expect(view.dirtyTracking.pendingCreateIds.size).toBe(remaining.length)
    expect(view.hasEditingChanges('NAV-OTHER')).toBe(false)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
  })

it('blocks ordinary save until a failed single child rollback is explicitly cancelled',async()=>{
  const fixture=createFixture({allowChild:true,editableByRow:{'NAV-ROOT':['SysId','prowid','name']}})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  const add=view.addChildRow.bind(view)
  vi.spyOn(view,'addChildRow').mockImplementationOnce(async input=>{
    await add(input)
    throw Error('interrupted after staging')
  })
  vi.spyOn(view,'removeRow').mockResolvedValueOnce(false)
  await expect(owner.addChildNode('NAV-ROOT',{name:'child'},'NEW-1')).rejects.toThrow('子节点暂存回滚未确认')
  expect(owner.hasPendingBlueprintCommand).toBe(true)
  await expect(owner.save()).rejects.toThrow('保存已阻断')
  expect(fixture.saveAttempts()).toBe(0)
  owner.cancel()
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  expect(owner.dirty).toBe(false)
})

it.each(['version','name','permission','replacement','failure','manual'])('rejects root staging drift: %s',async event=>{
  const fixture=createFixture({allowAdd:true,preparedOverride:event==='version'?{VersionId:'LIVE'}:event==='name'?{name:'changed'}:{}})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  const add=view.addRowWithIdentity.bind(view)
  vi.spyOn(view,'addRowWithIdentity').mockImplementationOnce(async(identity,input)=>{
    const row=await add(identity,input)
    if(event==='failure')throw Error('staging failed')
    if(event==='permission')vi.spyOn(view,'addActionState').mockReturnValue('disabled')
    if(event==='replacement'){
      await view.removeRow(identity.value)
      await add(identity,{...input,name:'independent'})
    }
    return row
  })
  const manual=view.addRow.bind(view)
  vi.spyOn(view,'addRow').mockImplementationOnce(async input=>{
    await manual(input)
    throw Error('manual staging failed')
  })
  await expect(owner.addRootModule({name:'planned'},event==='manual'?undefined:'NEW-ROOT')).rejects.toThrow()
  expect(fixture.saveAttempts()).toBe(0)
  expect([...view.dirtyTracking.pendingCreateIds]).toEqual(event==='replacement'?['NEW-ROOT']:[])
  if(event==='replacement')expect(view.rows.find(row=>row['rowid']==='NEW-ROOT')?.['name']).toBe('independent')
  expect(owner.hasPendingBlueprintCommand).toBe(false)
})

it.each(['refused','unknown','readback'])('recovers the original root receipt: %s',async event=>{
  const refusal=new DataSpaceApiError(409,'root rejected')
  const fixture=createFixture({allowAdd:true,unknownFirstSave:event==='unknown',...(event==='refused'?{firstSaveRejection:refusal}:{})})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  const create=()=>owner.addRootModule({name:'planned'},'NEW-ROOT')
  if(event==='readback')vi.spyOn(view,'refresh').mockRejectedValueOnce(Error('refresh failed'))
  await expect(create()).rejects.toThrow()
  if(event==='refused'){
    expect(owner.hasPendingRootCreate).toBe(false)
    expect(view.dirtyTracking.pendingCreateIds.size).toBe(0)
  }else{
    expect(owner.hasPendingRootCreate).toBe(true)
    await expect(owner.addRootModule({name:'other'},'OTHER')).rejects.toThrow()
    await expect(owner.addRootModule({name:'other'},'NEW-ROOT')).rejects.toThrow('候选字段')
    if(event==='readback')expect(()=>owner.cancel()).toThrow('回读未完成')
    expect(fixture.writeCount()).toBe(1)
  }
  await expect(create()).resolves.toBe('NEW-ROOT')
  expect(owner.hasPendingBlueprintCommand).toBe(false)
  expect(fixture.writeCount()).toBe(1)
  expect(fixture.verificationIds).toEqual(event==='unknown'?[['NEW-ROOT']]:[])
  expect(fixture.rows.filter(row=>row['rowid']==='NEW-ROOT')).toHaveLength(1)
})

it.each(['summary', 'fraction', 'success'])('拒绝不一致的蓝图发布回执 %s',async mode=>{
  const fixture=createFixture({editableByRow:{'NAV-BOUND':['VersionId']}})
  const {owner,dataSet}=fixture
  const progress={beforeSubmit:vi.fn(),accepted:vi.fn(),rejected:vi.fn()}
  try {
    await owner.load('NAV-BOUND')
    owner.update('VersionId','r=2;s=2;t=2;m=2')
    const save=dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(async options=>{
      const result=await save(options)
      const batch=result.data!
      if(mode==='summary')batch.appliedEditingRows=batch.viewResults[0]!.appliedEditingRows===0?1:0
      if(mode==='fraction')batch.appliedEditingRows=batch.viewResults[0]!.appliedEditingRows=0.5
      if(mode==='success')Reflect.set(result,'success','false')
      return result
    })
    await expect(owner.saveSelectedNode(progress)).rejects.toThrow('回执计数不完整')
    expect(progress.accepted).not.toHaveBeenCalled()
    expect(fixture.writeCount()).toBe(1)
  } finally {dataSet.destroy()}
})

it.each([true,false])('既有节点采纳未应用后不留待核或可重发差异，迟回 %s',async late=>{
  const fixture=createFixture({editableByRow:{'NAV-OTHER':['memo']},...(late?{loseReceiptBeforeWrite:true,verifyRejection:true}:{firstSaveRejection:new DataSpaceApiError(409,'拒绝')})})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const commands=[{kind:'update',nodeId:'NAV-OTHER',parentNodeId:'NAV-ROOT',fields:{memo:'新说明'}}] as const
  const receive=vi.fn()
  const receipt=captureBlueprintReceipt({projectId:PROJECT,view,commands,receive})
  view.updateEditingValue('NAV-OTHER','memo','新说明')
  await expect(owner.saveNodes(['NAV-OTHER'],{commands,receipt})).rejects.toThrow()
  if(late)await expect(owner.capturePendingBatchVerification()!()).rejects.toThrow('未应用')
  expect(fixture.verificationIds).toEqual(late?[['NAV-OTHER']]:[])
  expect(receive).toHaveBeenCalledExactlyOnceWith({projectId:PROJECT,state:'not-applied',source:late?'verified':'direct',rejectedNodeIds:['NAV-OTHER']})
  expect(fixture.writeCount()).toBe(0)
  expect(owner.dirty).toBe(false)
  expect(owner.hasPendingBlueprintCommand).toBe(false)
})

it.each(['direct','verified','later'])('原新增批明确未应用只回告原决定，不再派发 %s',async source=>{
  const fixture=createFixture({allowChild:true,editableByRow:{'NAV-ROOT':['SysId','prowid','name','FunOrderValue']},
    ...(source==='direct'?{firstSaveRejection:new DataSpaceApiError(409,'拒绝')}:{loseReceiptBeforeWrite:true,verifyRejection:true})})
  const {owner,view}=fixture
  await owner.loadProjectTree()
  const receive=vi.fn()
  const nodeId='NEW-1'
  const receipt=captureBlueprintReceipt({projectId:PROJECT,view,commands:[{kind:'create',nodeId}],receive})
  await expect(owner.addChildNode('NAV-ROOT',{name:'新增一',FunOrderValue:3},{nodeId,receipt,beforeStage:vi.fn(),afterCreate:vi.fn()})).rejects.toThrow()
  if(source!=='direct'){
    if(source==='later')view.updateEditingValue(nodeId,'name','人工修改')
    expect(receive).not.toHaveBeenCalled()
    const verify=owner.capturePendingBatchVerification()!
    await expect(verify()).rejects.toThrow('未应用')
    await expect(verify()).rejects.toThrow()
  }
  expect(receive).toHaveBeenCalledExactlyOnceWith({projectId:PROJECT,source:source==='later'?'verified':source,state:'not-applied',rejectedNodeIds:[nodeId]})
  if(source==='later'){
    expect(view.getEditingRow(nodeId)?.['name']).toBe('人工修改')
    await expect(owner.save()).rejects.toThrow()
  }else{
    expect(owner.dirty).toBe(false)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(view.rows.some(row=>row['rowid']===nodeId)).toBe(false)
  }
  expect(fixture.verificationIds).toEqual(source==='direct'?[]:[[nodeId]])
  expect(fixture.saveAttempts()).toBe(1)
  expect(fixture.writeCount()).toBe(0)
  expect(owner.capturePendingBatchVerification()).toBeUndefined()
})

it.each(['single','siblings','parents','mixed','lost','lostSingle'])('采纳新增后按原请求区分服务回执和整树回读 %s',async mode=>{
  const single=mode==='single'||mode==='lostSingle'
  const fields=['SysId','prowid','name','FunOrderValue']
  const fixture=createFixture({allowChild:true,unknownFirstSave:mode.startsWith('lost'),editableByRow:{'NAV-ROOT':fields,'NAV-GROUP':fields,'NAV-OTHER':['memo']}})
  const {owner,dataSet}=fixture
  await owner.loadProjectTree()
  await owner.load('NAV-OTHER')
  const leaf=owner.nodeData()
  const child={nodeId:'NEW-1',parentNodeId:'NAV-ROOT',fields:{name:'新增一',FunOrderValue:3}}
  const second={nodeId:'NEW-2',parentNodeId:mode==='siblings'?'NAV-ROOT':'NAV-GROUP',fields:{name:'新增二',FunOrderValue:4}}
  const createdNodeIds=single||mode==='mixed'?['NEW-1']:['NEW-1','NEW-2']
  const updatedNodeIds=mode==='mixed'?['NAV-OTHER']:[]
  const commands=[...createdNodeIds.map(nodeId=>({kind:'create' as const,nodeId})),...updatedNodeIds.map(nodeId=>({kind:'update' as const,nodeId}))]
  const receive=vi.fn()
  const receipt=captureBlueprintReceipt({projectId:PROJECT,view:fixture.view,commands,receive})
  const review={beforeStage:vi.fn(),afterCreate:vi.fn(),receipt}
  const save=dataSet.saveChanges.bind(dataSet)
  const revise=(name:string)=>{
    const index=fixture.rows.findIndex(row=>row['rowid']==='NEW-1')
    if(index<0)throw Error('未找到原新增')
    fixture.rows[index]={...fixture.rows[index],name}
  }
  const writes=vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(async input=>{
    const result=await save(input)
    revise('后到变更')
    return result
  })
  const command=single?owner.addChildNode('NAV-ROOT',child.fields,{nodeId:child.nodeId,...review})
    :mode==='mixed'?owner.addAndUpdateChildNodes([child],[{...leaf,capability:{...leaf.capability,description:'新说明'}}],review)
      :mode==='siblings'?owner.addChildNodes('NAV-ROOT',[child,second],review):owner.addChildNodesAcrossParents([child,second],review)
  await expect(command).rejects.toThrow()
  expect(writes).toHaveBeenCalledOnce()
  if(mode.startsWith('lost')){
    const verify=owner.capturePendingBatchVerification()!
    await expect(verify()).rejects.toThrow('待核验')
    expect(receive).not.toHaveBeenCalled()
    expect(fixture.verificationIds).toEqual([])
  }else{
    expect(receive).toHaveBeenCalledWith({projectId:PROJECT,state:'confirmed',source:'direct',createdNodeIds,updatedNodeIds})
    revise('新增一')
    expect((await owner.capturePendingBatchVerification()!()).complete).toBe(true)
    expect(receive).toHaveBeenCalledOnce()
  }
  expect(writes).toHaveBeenCalledOnce()
})
