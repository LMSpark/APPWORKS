import type { DataViewKey } from '@spark-appworks/spark-data'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {DataView, readDataViewKey, resolveDataViewKey, type DataSet} from '@spark-appworks/spark-data'
import {LowcodeDataSpaceModelRenameTools} from '../../../../../../../src/platform-adapters/data-space/model-source/rename/model-rename-tools'
import {createModelRenameHandle, createModelRenameHost} from '../../../../../../../src/platform-adapters/data-space/model-source/rename/model-rename-session'
import {createTestProjectToolFileExecutor, dataSpacePageFixture} from '../../data-space-page.fixture'

const fixtures: ReturnType<typeof dataSpacePageFixture>[] = []
afterEach(() => fixtures.splice(0).forEach(f => f.dispose()))
function fixture(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  const f = dataSpacePageFixture({allowModelRename: true, ...options}); fixtures.push(f); return f
}
const writes = (f: ReturnType<typeof fixture>) => f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
it('does not require unreadable aliases when no field-qualified reference needs resolving',async()=>{
 const f=fixture({overviewOnly:true,deferDefinition:true,hiddenFieldProperties:['AsName']}),session=await f.open('A'),operation=session.getModelRename('M1')
 operation.input.updateEditingValue('rename','name','Renamed')
 await expect(operation.preview()).resolves.toBeUndefined();expect(writes(f)).toHaveLength(0)
})
async function readToolFile(dataSet:DataSet,pageId:string,fileName:'rule.json'|'script.js'|'style.css'):Promise<string>{
  const source=dataSet.getView('ProjectToolFile','default')
  if(!source)throw new Error('formal ProjectToolFile DataView missing')
  const view=source.createQueryView(`test:${pageId}:${fileName}`)
  try{
    view.configure({queryContext:{pageId,fileName,versionId:''},commitMode:'staged',filterExpression:{logic:'and',filters:[]},fieldProjection:[],queryConfig:{allPages:true,maxRows:50000}})
    const loaded=await view.loadFromServer({singleFlight:false})
    const row=view.rows.find(item=>item['pageId']===pageId&&item['fileName']===fileName)
    if(!loaded.success||view.rows.length!==1||typeof row?.['text']!=='string')throw new Error(loaded.message??'formal file DataView query failed')
    return row['text']
  }finally{view.dataTable?.destroyView(view.viewId)}
}
function toolFixture(onRead?: (key: string) => void) {
  const files = new Map<string, string>(), saves: string[] = [], pages = ['ONE', 'TWO'], targets = new Map<string, string>(), versions = new Map<string, string>()
  let lose = '', denyRead = '', beforeSave: (() => void) | undefined
  for (const id of pages) {
    files.set(`${id}/rule.json`, JSON.stringify({type: 'r-table', props: {dataViewKey: 'A@Orders@shared' as DataViewKey}}))
    files.set(`${id}/script.js`, ''); files.set(`${id}/style.css`, '')
  }
  const f = fixture({projectToolFileExecutor:createTestProjectToolFileExecutor(files,saves,{beforeRead:key=>{onRead?.(key);if(denyRead===key)throw new Error('file unavailable')},beforeWrite:()=>beforeSave?.(),afterWrite:key=>{if(lose===key.split('/')[0]){lose='';throw new Error('tool receipt lost')}
      if(f?.workspaces[0]?.project.findPageTool(key.split('/')[0]??'')?.isDirty())throw new Error('本地编辑期间文件写入结果未知')},
    canWrite:target=>!f?.workspaces[0]?.project.findPageTool(String(target.fields['pageId']))?.isDirty(),
    snapshotFields:target=>{const page=f?.workspaces[0]?.project.findPageTool(String(target.fields['pageId'])),fileName=String(target.fields['fileName']);
      const localText=fileName==='rule.json'||fileName==='script.js'||fileName==='style.css'?page?.getFileText(fileName)??null:null
      return {localDirty:page?.isDirty()??false,localText}},
    onWriteConfirmed:(target,text,baseline)=>{const page=f?.workspaces[0]?.project.findPageTool(String(target.fields['pageId'])),fileName=String(target.fields['fileName']);
      if(fileName!=='rule.json'&&fileName!=='script.js'&&fileName!=='style.css')return
      if(page&&page.getFileText(fileName)===(baseline?.fields?.['localText']??null))page.hydrateFileText(fileName,text)}}), blueprintTreeProjection: () => ({
    nodeId: 'ROOT', parentNodeId: '', projectId: 'APP', kind: 'module', capability: {name: 'App'}, source: {},
    children: pages.map(id => ({nodeId: id, parentNodeId: 'ROOT', projectId: 'APP', kind: 'page', capability: {name: id},
      source: {VersionId: versions.get(id)}, navigation: {target: targets.get(id) ?? `cfg:${id}`, title: id, order: 0,
        publishInMenu: true, showChildren: true, beginGroup: false}})),
  })})
  return {f, files, saves, pages, targets, versions, lose(id: string) {lose = id}, deny(key: string) {denyRead = key}, onSave(run: () => void) {beforeSave = run}}
}

describe('formal model registration rename', () => {
  it('renames the parent registration and its child PId in one native batch and reopens the hierarchy', async () => {
    const f = fixture(); f.setModelValues({PId: 'Orders'}, 'A', 'M2')
    const operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview(); await operation.save()
    expect(writes(f)).toHaveLength(1)
    expect(JSON.stringify(writes(f)[0]?.data)).toContain('"PId":"SalesOrders"')
    const fresh = await f.open('A'), models = fresh.metadataDataSet.getView('Base_DataModel')!
    expect(models.rows.find(row => row['rowid'] === 'M1')).toMatchObject({Name: 'SalesOrders', MetaName: 'OrderSource'})
    expect(models.rows.find(row => row['rowid'] === 'M2')).toMatchObject({PId: 'SalesOrders'})
    expect(operation.getState().pending).toBe(false)
  })

  it('rejects a parent rename before writing when the child PId is not writable', async () => {
    const f = fixture(); f.setModelValues({PId: 'Orders'}, 'A', 'M2'); f.denyModelField('PId')
    const operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await expect(async () => {await operation.preview(); await operation.save()}).rejects.toThrow(/不可写|PId/)
    expect(writes(f)).toHaveLength(0)
    expect(f.modelRow()).toMatchObject({Name: 'Orders'})
    expect(f.modelRow('M2')).toMatchObject({PId: 'Orders'})
  })

  it('does not adopt editing started in a tool command DataView during submission as part of the rename', async () => {
    const t = toolFixture(), session = await t.f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    t.onSave(() => {
      const view = session.metadataDataSet.getTable('ProjectToolFile')!.viewList.find(item => item.hasEditingChanges() || item.dirtyTracking.hasPendingChanges())!
      view.updateEditingValue(view.getPkKey(view.rows[0]!)!, 'text', '{"type":"r-text","props":{"label":"external edit"}}')
    })
    await expect(operation.save()).rejects.toThrow()
    t.onSave(() => {})
    await expect(operation.verify()).rejects.toThrow(/其他编辑/)
    expect(t.saves).toEqual(['ONE/rule.json']); expect(writes(t.f)).toHaveLength(1)
    const view = session.metadataDataSet.getTable('ProjectToolFile')!.viewList.find(item => item.hasEditingChanges())!
    expect(view.getEditingRow(view.getPkKey(view.rows[0]!)!)?.['text']).toContain('external edit')
  })
  it('queries tool inventory and files through formal DataViews and saves only the captured tool file views', async () => {
    const t = toolFixture(), session = await t.f.open('A'), operation = session.getModelRename('M1')
    const queries = vi.spyOn(DataView.prototype, 'loadFromServer'), saves = vi.spyOn(session.metadataDataSet, 'saveChanges')
    try {
      operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
      await operation.preview()
      expect(queries.mock.contexts.map(view => (view as DataView).tableName)).toContain('ProjectToolCatalog')
      expect(queries.mock.contexts.map(view => (view as DataView).tableName)).toContain('ProjectToolFile')
      expect(t.saves).toEqual([])
      await operation.save()
      expect(saves.mock.calls.filter(([options]) => options?.views?.some(view => view.tableName === 'ProjectToolFile'))).toHaveLength(2)
      expect(t.saves).toEqual(['ONE/rule.json', 'TWO/rule.json'])
      expect(session.metadataDataSet.getTable('ProjectToolFile')?.viewList.map(view => view.viewId)).toEqual(['default'])
    } finally {queries.mockRestore(); saves.mockRestore()}
  })
  it.each([false, true])('saves a renamed model binding through a native definition DataView (lost=%s)', async lost => {
    const f = fixture({overviewOnly: true}), session = await f.open('A', {deferDefinition: true})
    const data = session.metadataDataSet, operation = session.getModelRename('M1')
    const native = data.saveChanges.bind(data), captured: unknown[] = []
    vi.spyOn(data, 'saveChanges').mockImplementation(async options => {
      for (const selected of options?.views ?? []) if (selected.tableName === 'DataTableBindingDefinition') {
        const view = data.getView(selected.tableName, selected.viewId)!
        const row = view.rows.find(value => value['tableName'] === 'OrdersAlias')!, id = view.getPkKey(row)
        if (id === undefined) throw new Error('binding identity missing')
        captured.push(view.getEditingRow(id)?.['configuration'])
      }
      return native(options)
    })
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    if (lost) {f.loseNextFileResponse(); await expect(operation.save()).rejects.toThrow(); expect(await operation.verify()).toBe(true)}
    else await operation.save()
    expect(captured).toHaveLength(lost ? 2 : 1)
    expect(captured[0]).toMatchObject({modelBinding: {modelId: 'M1', modelName: 'SalesOrders'}})
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    const fresh = await f.open('A')
    expect(fresh.definitionDataSet?.getView('OrdersAlias', 'shared')?.pageSize).toBe(12)
    expect(fresh.metadataDataSet.getView('Base_DataModel')?.rows.find(row => row['rowid'] === 'M1')?.['Name']).toBe('SalesOrders')
    expect(data.getTable('DataTableBindingDefinition')?.viewList.some(view => view.viewId.startsWith('modelDefinition:'))).toBe(false)
  })

  it('rejects a changed dependency filter before it can hide a new reference', async () => {
    const f = fixture({overviewOnly: true}), session = await f.open('A', {deferDefinition: true}), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.created.set('Base_DataModel_Field', [{rowid: 'LATE', dataSetId: 'A', dataModelId: 'M2', Name: 'input', type: 'inputParams',
      ValueFun: JSON.stringify({Type: 'GetRefData', RefTableName: 'Orders', RefFieldName: 'rowid', FkFieldName: 'rowid'})}])
    session.metadataDataSet.getView('Base_DataModel_Field', 'modelrename:M1:expressions')!.filterExpression = {field: 'rowid', operator: 'eq', value: 'NO-MATCH'}
    await expect(operation.save()).rejects.toThrow(/查询|变化/)
    expect(writes(f)).toHaveLength(0)
  })

  it.each(['field', 'filter'])('reads the explicitly referenced model to preserve a dotted local field in a %s function', async location => {
    const value = {Type: 'GetRefData', RefTableName: 'Customers', RefFieldName: 'Orders.rowid', FkFieldName: 'rowid'}
    const raw = JSON.stringify(value), filter = JSON.stringify({Type: 'cond', Field: 'rowid', Operator: 'equal', ValueFun: value})
    const f = fixture({overviewOnly: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1},
      {rowid: 'F2', dataModelId: 'M1', Name: 'argument', type: 'inputParams', ValueFun: location === 'field' ? raw : ''},
      {rowid: 'F3', dataModelId: 'M2', Name: 'Orders.rowid', type: 'dataModel'},
    ]})
    if (location === 'filter') f.setModelValues({Filter: filter})
    const session = await f.open('A', {deferDefinition: true}), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview()
    expect(operation.getState().changes).toEqual([{table: 'Base_DataModel', id: 'M1', property: 'Name', before: 'Orders', after: 'SalesOrders'}])
    await operation.save()
    const reopened = await f.open('A', {deferDefinition: true})
    await reopened.loadMetadataViews(['Base_DataModel_Field'])
    if (location === 'field') expect(reopened.metadataDataSet.getView('Base_DataModel_Field')!.rows.find(row => row['rowid'] === 'F2')?.['ValueFun']).toBe(raw)
    else expect(f.modelRow().Filter).toBe(filter)
  })

  it.each([false, true])('renames from overview through scoped command views and reopens both named views (lost=%s)', async lost => {
    const f = fixture({overviewOnly: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1},
      {rowid: 'F2', dataModelId: 'M1', Name: 'parentId', type: 'dataModel', IsOutput: 1},
      {rowid: 'F3', dataModelId: 'M2', Name: 'unrelated', type: 'dataModel'},
    ]})
    const session = await f.open('A', {deferDefinition: true}), data = session.metadataDataSet
    const fields = data.getView('Base_DataModel_Field')!, relations = data.getView('Base_DataModel_Relation')!
    const initial = [fields.requestState, relations.requestState]
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview(); operation.cancel()
    expect(writes(f)).toHaveLength(0)
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview()
    if (lost) {
      f.loseNextResponse()
      await expect(operation.save()).rejects.toThrow()
      await expect(operation.save()).rejects.toThrow(/预览/)
      expect(await operation.verify()).toBe(true)
      expect(operation.getState()).toMatchObject({status: 'idle', pending: false})
      expect(writes(f)).toHaveLength(1)
      expect(f.fileWrites).toHaveLength(1)
      expect([fields.requestState, relations.requestState]).toEqual(initial)
    }
    if (!lost) await operation.save()
    expect(writes(f)).toHaveLength(1)
    expect([fields.requestState, relations.requestState]).toEqual(initial)
    const commandFields = Object.values(fields.dataTable!.views).filter(view => view.rows.length)
    expect(commandFields.length).toBeGreaterThan(0)
    expect(commandFields.flatMap(view => view.rows).every(row => row['dataModelId'] === 'M1')).toBe(true)
    const reopened = await f.open('A')
    expect(resolveDataViewKey('A@SalesOrders@default', reopened.definitionDataSet!)).toBeDefined()
    expect(resolveDataViewKey('A@SalesOrders@shared', reopened.definitionDataSet!)).toBeDefined()
    expect(resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)).toBeUndefined()
    await reopened.loadMetadataViews(['Base_DataModel_Field'])
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')?.rows.find(row => row['rowid'] === 'F3')?.['Name']).toBe('unrelated')
  })

  it.each([
    {sourceName: 'Orders', writableReference: true},
    {sourceName: 'Orders', writableReference: false},
    {sourceName: 'OrderSource', writableReference: true},
    {sourceName: 'OrderSource', writableReference: false},
  ])('preserves physical output references when renaming a registered model: %j', async ({sourceName, writableReference}) => {
    const reference = ' { "Type": "GetRefData", "RefTableName": "Orders", "RefFieldName": "rowid", "FkFieldName": "rowid", "Extra": false } '
    const f = fixture({allowRelationEdit: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, FieldType: 'string'},
      {rowid: 'F2', dataModelId: 'M2', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, FieldType: 'string'},
      {rowid: 'F3', dataModelId: 'M2', Name: 'orderId', type: 'dataModel', IsPKey: 0, IsOutput: 1, FieldType: 'string', ValueFun: reference},
    ]})
    f.setModelValues({MetaName: sourceName})
    if (!writableReference) f.denyFieldProperty('ValueFun')
    const session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview()
    expect(operation.getState().changes).toEqual([{table: 'Base_DataModel', id: 'M1', property: 'Name', before: 'Orders', after: 'SalesOrders'}])
    operation.cancel()
    expect(writes(f)).toHaveLength(0)
    expect(session.metadataDataSet.getView('Base_DataModel_Field')?.rows.find(row => row['rowid'] === 'F3')?.['ValueFun']).toBe(reference)
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview(); await operation.save()
    expect(writes(f)).toHaveLength(1)
    expect(JSON.stringify(writes(f)[0]?.data)).not.toContain('ValueFun')
    expect(operation.getState().pending).toBe(false)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel')?.rows.find(row => row['rowid'] === 'M1')).toMatchObject({Name: 'SalesOrders', MetaName: sourceName})
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')?.rows.find(row => row['rowid'] === 'F3')?.['ValueFun']).toBe(reference)
    expect(resolveDataViewKey('A@SalesOrders@shared', reopened.definitionDataSet!)).toBeDefined()
    expect(resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)).toBeUndefined()
  })

  it('refuses to guess the semantics of an unreadable field kind before renaming a reference', async () => {
    const f = fixture({hiddenFieldProperties: ['type'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'},
      {rowid: 'F2', dataModelId: 'M2', Name: 'orderId', type: 'dataModel', ValueFun: '{"Type":"GetRefData","RefTableName":"Orders","RefFieldName":"rowid","FkFieldName":"rowid"}'},
    ]})
    const operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await expect(operation.preview()).rejects.toThrow(/type.*不可读/)
    expect(writes(f)).toHaveLength(0)
  })

  it('preserves desensitization rule IDs matching the old model name through rename and reopening', async () => {
    const f = fixture({allowRelationEdit: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, Expression: 'Orders'},
      {rowid: 'F2', dataModelId: 'M1', Name: 'parentId', type: 'dataModel', IsOutput: 1},
      {rowid: 'F3', dataModelId: 'M2', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, Expression: '  Orders.rowid  '},
    ]})
    const operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview(); await operation.save()
    const reopened = await f.open('A'), fields = reopened.metadataDataSet.getView('Base_DataModel_Field')!
    expect(fields.rows.find(row => row['rowid'] === 'F1')).toHaveProperty('Expression', 'Orders')
    expect(fields.rows.find(row => row['rowid'] === 'F3')).toHaveProperty('Expression', '  Orders.rowid  ')
    expect(reopened.metadataDataSet.getView('Base_DataModel')?.rows.find(row => row['rowid'] === 'M1')).toHaveProperty('Name', 'SalesOrders')
    expect(writes(f)).toHaveLength(1)
  })

  it('uses the formal name as the input baseline and restores it on cancel and confirmed save', async () => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    expect(operation.input.getEditingRow('rename')?.['name']).toBe('Orders')
    expect(operation.getState().pending).toBe(false)
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    expect(operation.getState().pending).toBe(true)
    operation.cancel()
    expect(operation.input.getEditingRow('rename')?.['name']).toBe('Orders')
    expect(operation.getState().pending).toBe(false)
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview(); await operation.save()
    expect(operation.input.getEditingRow('rename')?.['name']).toBe('SalesOrders')
    expect(operation.getState().pending).toBe(false)
    expect(writes(f)).toHaveLength(1)
  })

  it.each([true, false])('checks published tool snapshots before allowing the DB rename (affected=%s)', async affected => {
    const t = toolFixture(), version = 'rule=3;script=2;style=1'; t.versions.set('ONE', version)
    t.files.set(`ONE/${version}/rule.json`, JSON.stringify({type: 'r-table', props: {dataViewKey: affected ? 'A@Orders@shared' : 'B@Orders@shared'}}))
    t.files.set(`ONE/${version}/script.js`, '')
    const operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    if (affected) await expect(operation.preview()).rejects.toThrow(/发布/)
    else {await operation.preview(); await operation.save(); expect(writes(t.f)).toHaveLength(1)}
    expect(t.versions.get('ONE')).toBe(version)
    expect(t.files.get(`ONE/${version}/rule.json`)).toContain(affected ? 'A@Orders@shared' : 'B@Orders@shared')
    if (affected) expect(writes(t.f)).toHaveLength(0)
  })

  it.each(['working','script','published','unreadable','late','other'])('checks page references before removing a binding in %s', async mode => {
    const t = toolFixture(), version = 'rule=3;script=2;style=1'
    const rule = (scope: string) => JSON.stringify({type:'r-button',props:{on:{click:{action:'refresh',dataViewKey:`${scope}@Orders@shared`}}}})
    for (const id of t.pages) t.files.set(`${id}/rule.json`, rule('B'))
    if (mode === 'working') t.files.set('ONE/rule.json',rule('A'))
    if (mode === 'script') t.files.set('ONE/script.js','const source = "A@Orders@shared"')
    if (mode === 'published') {
      t.versions.set('ONE',version)
      t.files.set(`ONE/${version}/rule.json`,rule('A'))
      t.files.set(`ONE/${version}/script.js`,'')
    }
    if (mode === 'unreadable') t.deny('ONE/script.js')
    const session = await t.f.open('A')
    const bindings = session.metadataDataSet.getView('DataTableBindingDefinition')!
    const original = session.viewState!.text
    const pending = session.removeModelBinding({tableName:'OrdersAlias',modelId:'M1',modelName:'Orders',expectedText:original})
    try {
      if (mode === 'late') {
        await pending
        t.files.set('ONE/rule.json',rule('A'))
        await expect(session.metadataDataSet.saveChanges()).rejects.toThrow(/工具/)
      } else if (mode === 'other') await pending
      else await expect(pending).rejects.toThrow(/工具|file unavailable/)
      expect(bindings.rows.some(row => row['tableName'] === 'OrdersAlias')).toBe(mode !== 'other' && mode !== 'late')
      expect(t.f.stored.get('A')).toBe(original)
      expect(t.saves).toEqual([])
      expect(writes(t.f)).toHaveLength(0)
    } finally {session.dispose()}
  })

  it.each(['working','published'])('tracks nested event view dependencies in %s rules', async mode => {
    const t = toolFixture(), version = 'rule=3;script=2;style=1'
    const key = 'A@Orders@shared', other = 'B@Orders@shared'
    const command = {action:'host-command',command:'ticket.read',resultDataViewKey:key,input:{dataViewKey:key}}
    const branch = {action:'confirm',message:'go',onConfirm:command,onCancel:{action:'refresh',dataViewKey:other}}
    const rule = {type:'r-button',props:{on:{click:['handler',branch]},onChange:{action:'refresh',dataViewKey:key}}}
    const file = mode === 'published' ? `ONE/${version}/rule.json` : 'ONE/rule.json'
    if (mode === 'published') {
      t.versions.set('ONE',version)
      t.files.set(`ONE/${version}/script.js`,'')
      rule.props.onChange.dataViewKey = other
    }
    t.files.set(file,JSON.stringify(rule))
    const operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename','name','SalesOrders')
    if (mode === 'published') {
      await expect(operation.preview()).rejects.toThrow(/发布/)
      expect(writes(t.f)).toHaveLength(0)
      expect(t.files.get(file)).toBe(JSON.stringify(rule))
      expect(t.saves).toEqual([])
    } else {
      await operation.preview()
      await operation.save()
      const next = 'A@SalesOrders@shared'
      expect(JSON.parse(t.files.get(file)!)).toEqual({type:'r-button',props:{
        on:{click:['handler',{...branch,onConfirm:{...command,resultDataViewKey:next}}]},
        onChange:{action:'refresh',dataViewKey:next},
      }})
    }
  })

  it('uses the formal delivery surface so a business page delivered as Vue is not loaded as tool files', async () => {
    const t = toolFixture(); t.pages.push('NATIVE'); t.targets.set('NATIVE', 'vue:features/example/ui/page')
    const operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    expect(operation.getState().tools).toEqual(['ONE', 'TWO']); operation.cancel()
    expect(writes(t.f)).toHaveLength(0); expect(t.saves).toEqual([])
  })

  it('locks the operation before asynchronous tool checks to prevent duplicate DB dispatch', async () => {
    const t = toolFixture(), operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const first = operation.save()
    await expect(operation.save()).rejects.toThrow(/预览|核验/)
    await first
    expect(writes(t.f)).toHaveLength(1)
  })

  it('diagnoses tool inventory added during file saving instead of reporting a complete rename', async () => {
    const t = toolFixture(), operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    t.onSave(() => {if (!t.pages.includes('LATE')) t.pages.push('LATE')})
    await expect(operation.save()).rejects.toThrow(/清单/)
    expect(operation.getState().status).toBe('configuration'); expect(writes(t.f)).toHaveLength(1)
  })

  it('accepts a genuinely empty rule file without treating it as a broken tool', async () => {
    const t = toolFixture(); t.files.set('ONE/rule.json', '')
    const operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview(); await operation.save()
    expect(t.files.get('ONE/rule.json')).toBe(''); expect(t.saves).toEqual(['TWO/rule.json'])
  })

  it('recovers a partial tool save and lost reply without replaying confirmed files or DB', async () => {
    const t = toolFixture(), operation = (await t.f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    t.lose('ONE'); await expect(operation.save()).rejects.toThrow('tool receipt lost')
    expect(operation.getState().status).toBe('configuration'); expect(t.saves).toEqual(['ONE/rule.json'])
    expect(await operation.verify()).toBe(true)
    expect(t.saves).toEqual(['ONE/rule.json', 'TWO/rule.json']); expect(writes(t.f)).toHaveLength(1)
    for (const id of t.pages) expect(JSON.parse(t.files.get(`${id}/rule.json`)!).props.dataViewKey).toBe('A@SalesOrders@shared')
  })

  it('preserves concurrent remote properties when explicitly reconciling a loaded clean tool', async () => {
    const t = toolFixture(), session = await t.f.open('A'), workspace = t.f.workspaces[0]!
    const loaded = workspace.project.openPageDesign('ONE'),baseline=await readToolFile(session.metadataDataSet,'ONE','rule.json')
    loaded.hydrateFileText('rule.json',baseline);loaded.markLoaded();workspace.project.setActivePage('ONE')
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const release = t.f.holdModelResponse(), saving = operation.save()
    await new Promise(resolve => setTimeout(resolve, 0))
    t.files.set('ONE/rule.json', JSON.stringify({type: 'r-table', props: {dataViewKey: 'A@Orders@shared' as DataViewKey, label: 'Concurrent'}})); release()
    await expect(saving).rejects.toThrow(/远端/)
    expect(await operation.verify()).toBe(true)
    expect(JSON.parse(t.files.get('ONE/rule.json')!).props).toEqual({dataViewKey: 'A@SalesOrders@shared' as DataViewKey, label: 'Concurrent'})
    expect(loaded.rule.children[0]?.props?.['label']).toBe('Concurrent'); expect(loaded.isDirty()).toBe(false)
    expect(writes(t.f)).toHaveLength(1)
  })

  it.each(['script', 'missing', 'dirty', 'inventory'])('rejects unverified tool scope before DB dispatch (%s)', async kind => {
    const t = toolFixture(), session = await t.f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    if (kind === 'script') t.files.set('ONE/script.js', 'const model = "Orders";')
    if (kind === 'missing') t.deny('TWO/rule.json')
    if (kind === 'dirty') {
      const workspace=t.f.workspaces[0]!,page=workspace.project.openPageDesign('ONE')
      workspace.project.setActivePage('ONE');page.markLoaded()
      const source=session.metadataDataSet.getView('ProjectToolFile','default')!,view=source.createQueryView('dirty-test:ONE:rule.json')
      view.configure({queryContext:{appId:'APP',pageId:'ONE',fileName:'rule.json',versionId:''},commitMode:'staged',
        filterExpression:{logic:'and',filters:[]},fieldProjection:[],queryConfig:{allPages:true,maxRows:50000}})
      const loaded=await view.loadFromServer({singleFlight:false})
      expect(loaded.success).toBe(true)
      page.bindFileDataView('rule.json',view)
      page.setFileText('rule.json','{"type":"r-text"}')
    }
    if (kind === 'inventory') {await operation.preview(); t.pages.pop(); await expect(operation.save()).rejects.toThrow(/清单/)}
    else await expect(operation.preview()).rejects.toThrow()
    expect(t.saves).toEqual([]); expect(writes(t.f)).toHaveLength(0)
    operation.cancel()
  })

  it('preserves local editing started during a file write and resumes after the edit is resolved', async () => {
    const t = toolFixture(), session = await t.f.open('A'), workspace=t.f.workspaces[0]!,page=workspace.project.openPageDesign('ONE')
    page.hydrateFileText('rule.json',await readToolFile(session.metadataDataSet,'ONE','rule.json'));page.markLoaded();workspace.project.setActivePage('ONE')
    const operation = session.getModelRename('M1'); operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const fileSource=session.metadataDataSet.getView('ProjectToolFile','default')!
    const fileView=fileSource.createQueryView('manual:ONE:rule.json')
    fileView.configure({queryContext:{appId:'APP',pageId:'ONE',fileName:'rule.json',versionId:''},commitMode:'staged',
      filterExpression:{logic:'and',filters:[]},fieldProjection:[],queryConfig:{allPages:true,maxRows:50000}})
    const loaded=await fileView.loadFromServer({singleFlight:false})
    expect(loaded.success).toBe(true)
    page.bindFileDataView('rule.json',fileView)
    t.onSave(() => {page.setFileText('rule.json', '{"type":"r-text","props":{"label":"Local draft"}}')})
    await expect(operation.save()).rejects.toThrow(/本地编辑/)
    expect(page.rule.children[0]?.props?.['label']).toBe('Local draft')
    expect(await operation.verify().catch(() => false)).toBe(false)
    expect(t.saves).toEqual(['ONE/rule.json']); expect(writes(t.f)).toHaveLength(1)
    t.onSave(() => {}); fileView.discardPendingChanges()
    expect(await operation.verify()).toBe(true)
    expect(t.saves).toEqual(['ONE/rule.json', 'TWO/rule.json'])
  })

  it('migrates mounted tool bindings through file owners and reopens the same business view', async () => {
    const rule = {type: 'r-table', props: {dataViewKey: 'A@Orders@shared' as DataViewKey, label: 'A@Orders@shared',
      filter: {dataViewKey: '#A@Orders@shared' as DataViewKey}, additionalNodeSources: [{dataViewKey: 'A@Orders@shared' as DataViewKey, labelField: 'Name'}, {dataViewKey: 'B@Orders@shared' as DataViewKey}], toolbar: {children: [{type: 'r-button', props: {dataViewKey: 'A@Orders@default' as DataViewKey, then: {action: 'refresh', dataViewKey: 'A@Orders@shared' as DataViewKey}}}]}},
      children: [{type: 'r-select', props: {optionDataViewKey: 'A@Orders@shared', dataViewKey: 'B@Orders@shared' as DataViewKey}},
        {type: 'r-text', props: {dataViewKey: 'OrdersAlias@shared' as DataViewKey, modelValue: {dataViewKey: 'A@Orders@shared' as DataViewKey}}}]}
    const files = new Map([['TOOL/rule.json', JSON.stringify(rule)], ['TOOL/script.js', ''], ['TOOL/style.css', '.Orders { color: red; }']])
    const saved: string[] = []
    const f = fixture({businessRows: {SalesOrders: [{rowid: 'O1', parentId: null}]},
      projectToolFileExecutor:createTestProjectToolFileExecutor(files,saved),
      blueprintTreeProjection: () => ({nodeId: 'ROOT', parentNodeId: '', projectId: 'APP', kind: 'module', capability: {name: 'App'}, source: {}, children: [
        {nodeId: 'PAGE', parentNodeId: 'ROOT', projectId: 'APP', kind: 'page', capability: {name: 'Orders tool'}, source: {}, navigation: {target: 'cfg:TOOL', title: 'Orders tool', order: 0, publishInMenu: true, showChildren: true, beginGroup: false}},
      ]})})
    const session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview(); await operation.save()
    const persisted = JSON.parse(files.get('TOOL/rule.json')!)
    expect(persisted.props.dataViewKey).toBe('A@SalesOrders@shared')
    expect(persisted.props.filter.dataViewKey).toBe('A@SalesOrders@shared')
    expect(persisted.props.additionalNodeSources).toEqual([{dataViewKey: 'A@SalesOrders@shared' as DataViewKey, labelField: 'Name'}, {dataViewKey: 'B@Orders@shared' as DataViewKey}])
    expect(persisted.props.toolbar.children[0].props.dataViewKey).toBe('A@SalesOrders@default')
    expect(persisted.props.toolbar.children[0].props.then.dataViewKey).toBe('A@SalesOrders@shared')
    expect(persisted.children[0].props).toEqual({optionDataViewKey: 'A@SalesOrders@shared', dataViewKey: 'B@Orders@shared' as DataViewKey})
    expect(persisted.children[1].props).toEqual(rule.children[1]!.props)
    expect(persisted.props.label).toBe('A@Orders@shared')
    expect(saved).toEqual(['TOOL/rule.json']); expect(writes(f)).toHaveLength(1)
    const reopened = await f.open('A'),text=await readToolFile(reopened.metadataDataSet,'TOOL','rule.json'),definition=JSON.parse(text) as {props?:{dataViewKey?:string}}
    const view = resolveDataViewKey(readDataViewKey(definition.props?.dataViewKey), reopened.definitionDataSet!)!
    await view.refresh(); expect(view.rows).toMatchObject([{rowid: 'O1'}])
    expect(f.workspaces[0]!.getActivePageTool()).toBeNull()
  })

  it.each([false, true])('resolves overlapping dotted model names by formal field identity (ambiguous=%s)', async ambiguous => {
    const f = fixture({sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: ambiguous ? 'History.rowid' : 'rowid', type: 'dataModel'},
      {rowid: 'F2', dataModelId: 'M2', Name: 'rowid', type: 'dataModel'},
    ]})
    f.setModelValues({Name: 'Orders.History'}, 'A', 'M2')
    f.setModelValues({Filter: JSON.stringify({Type: 'cond', Field: 'Orders.History.rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 1}})})
    const operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    if (ambiguous) await expect(operation.preview()).rejects.toThrow(/不唯一/)
    else {await operation.preview(); expect(operation.getState().changes).toHaveLength(1)}
    expect(writes(f)).toHaveLength(0)
  })

  it('rewrites structured model and field references but preserves constants, parameters and physical relation qualifiers', async () => {
    const expression = JSON.stringify({Type: 'cond', Field: 'Orders.rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: {Type: 'GetTableField', Field: 'Orders.rowid'}}})
    const fieldFunction = JSON.stringify({Type: 'GetRefData', RefTableName: 'Orders', RefFieldName: 'rowid', FkFieldName: 'customerId', Extra: false})
    const parameter = ' { "Type": "GetInputParam", "ParamName": "Orders" } '
    const physical = JSON.stringify({Type: 'cond', Field: 'CustomerSource.rowid', Operator: 'equal', ValueFun: {Type: 'GetTableField', Field: 'OrderSource.rowid'}})
    const f = fixture({allowRelationEdit: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, FieldType: 'string', ValueFun: ''},
      {rowid: 'F2', dataModelId: 'M2', Name: 'lookup', type: 'inputParams', ValueFun: fieldFunction},
      {rowid: 'F3', dataModelId: 'M2', Name: 'input', type: 'inputParams', ValueFun: parameter},
    ], relationRows: [{rowid: 'R', parentModId: 'M1', childModId: 'M2', parentTable: 'OrderSource', childTable: 'CustomerSource', filter: physical}]})
    f.setModelValues({Filter: expression}, 'A', 'M2')
    const session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    expect(operation.getState().changes.map(change => `${change.table}:${change.id}:${change.property}`)).toEqual([
      'Base_DataModel:M1:Name', 'Base_DataModel:M2:Filter', 'Base_DataModel_Field:F2:ValueFun',
    ])
    await operation.save()
    expect(JSON.parse(String(f.modelRow('M2').Filter))).toMatchObject({Field: 'SalesOrders.rowid', ValueFun: {Value: {Field: 'Orders.rowid'}}})
    expect(session.metadataDataSet.getView('Base_DataModel_Field')!.rows).toHaveLength(0)
    await session.loadMetadataViews(['Base_DataModel_Field'])
    const fields = session.metadataDataSet.getView('Base_DataModel_Field')!.rows
    expect(JSON.parse(String(fields.find(row => row['rowid'] === 'F2')?.['ValueFun'])).RefTableName).toBe('SalesOrders')
    expect(fields.find(row => row['rowid'] === 'F3')?.['ValueFun']).toBe(parameter)
    expect(session.metadataDataSet.getView('Base_DataModel_Relation')!.rows[0]?.['filter']).toBe(physical)
    expect(writes(f)).toHaveLength(1)
  })

  it('keeps partial DB results unresolved and does not update the file or replay writes', async () => {
    const f = fixture({omitModelProperties: ['Name']}), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    await expect(operation.save()).rejects.toThrow(/回读/)
    expect(await operation.verify()).toBe(false)
    expect(operation.getState().status).toBe('different')
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(1)
    expect(operation.getState().pending).toBe(true); expect(operation.getState().tables.length).toBeGreaterThan(0)
    expect(f.modelRow().Name).toBe('Orders')
  })

  it('blocks abandon when unchanged database rows cannot prove the original rename failed', async () => {
    const f = fixture({omitModelWrite: true}), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse()
    await expect(operation.save()).rejects.toThrow()
    expect(session.metadataDataSet.getView('Base_DataModel')!.hasUnconfirmedSave).toBe(true)
    expect(f.modelRow().Name).toBe('Orders')
    await expect(operation.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(operation.getState()).toMatchObject({status: 'unknown', pending: true, canAbandonNotApplied: false})
    expect(() => operation.abandonNotApplied()).toThrow()
    expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  })

  it('keeps an unrelated source-input owner tracked when an unknown rename cannot be abandoned', async () => {
    const f = fixture({sourceInput: true, omitModelWrite: true}), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    await expect(operation.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    const owner = session.getSourceInput('F2')
    const stagedValue = '{"Type":"GetConstValue","Value":"sibling draft"}'
    owner.stage(stagedValue)
    const fields = session.metadataDataSet.getView('Base_DataModel_Field')!
    expect(fields.getEditingRow('F2')?.['ValueFun']).toBe(stagedValue)
    expect(session.hasPendingSourceInputs()).toBe(true)

    expect(() => operation.abandonNotApplied()).toThrow('只有原SPARK批次确认未执行')

    const trackedBeforeReacquiringOwner = session.hasPendingSourceInputs()
    const reacquiredOwner = session.getSourceInput('F2')
    expect({
      rename: operation.getState(),
      sameOwner: reacquiredOwner === owner,
      sessionPending: trackedBeforeReacquiringOwner,
      ownerPending: owner.getState().pending,
      draft: fields.getEditingRow('F2')?.['ValueFun'],
      databaseWrites: writes(f).length,
      fileWrites: f.fileWrites.length,
    }).toMatchObject({
      rename: {status: 'unknown', pending: true, canAbandonNotApplied: false},
      sameOwner: true,
      sessionPending: true,
      ownerPending: true,
      draft: stagedValue,
      databaseWrites: 1,
      fileWrites: 0,
    })
  })

  it('keeps a later edit without declaring an unknown rename not applied', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    f.setModelValues({Name: 'Orders'})
    await expect(operation.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    const model = session.metadataDataSet.getView('Base_DataModel')!
    model.updateEditingValue('M1', 'Description', 'later intent')
    await expect(operation.verify()).rejects.toThrow()
    expect(model.getEditingRow('M1')?.['Description']).toBe('later intent')
    expect(() => operation.abandonNotApplied()).toThrow(/意图未变化/)
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('requires an explicit discardLocalChanges action for a confirmed batch with an applied native delta', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextFileResponse(); await expect(operation.save()).rejects.toThrow()
    expect(operation.getState().status).toBe('configuration')
    const model = session.metadataDataSet.getView('Base_DataModel')!
    model.updateEditingValue('M1', 'Description', 'explicitly discard this delta')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    await expect(operation.verify()).rejects.toThrow(/后续本地修改/)
    expect(model.rows.find(row => row['rowid'] === 'M1')?.['Description']).toBe('explicitly discard this delta')
    const verify = operation.verify as unknown as (options?: {discardLocalChanges?: boolean}) => Promise<boolean>
    await expect(verify({discardLocalChanges: true})).resolves.toBe(true)
    expect(model.rows.find(row => row['rowid'] === 'M1')?.['Description']).not.toBe('explicitly discard this delta')
    expect(operation.getState().pending).toBe(false)
    expect(writes(f)).toHaveLength(1)
  })

  it('preserves edits entered after the explicit discard click during domain readback', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextFileResponse(); await expect(operation.save()).rejects.toThrow()
    const model = session.metadataDataSet.getView('Base_DataModel')!
    model.updateEditingValue('M1', 'Description', 'discard at click')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    const load = model.loadFromServer.bind(model)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    let started!: () => void
    const loadStarted = new Promise<void>(resolve => {started = resolve})
    vi.spyOn(model, 'loadFromServer').mockImplementationOnce(async (...args) => {started(); await gate; return await load(...args)})
    const verify = operation.verify as unknown as (options?: {discardLocalChanges?: boolean}) => Promise<boolean>
    const recovering = verify({discardLocalChanges: true})
    await loadStarted
    model.updateEditingValue('M1', 'Description', 'keep after click')
    release()
    await expect(recovering).rejects.toThrow()
    expect(model.getEditingRow('M1')?.['Description']).toBe('keep after click')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('preserves edits entered after the explicit discard click during native receipt recovery', async () => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet, operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    const save = data.saveChanges.bind(data), recovery = vi.spyOn(data, 'saveChanges').mockImplementation(async options => {
      if (options?.views?.some(view => view.tableName === 'Base_DataModel')) {
        data.getView('Base_DataModel')!.updateEditingValue('M1', 'Description', 'keep after native click')
      }
      return save(options)
    })
    const verify = operation.verify as unknown as (options?: {discardLocalChanges?: boolean}) => Promise<boolean>
    await expect(verify({discardLocalChanges: true})).rejects.toThrow()
    recovery.mockRestore()
    expect(data.getView('Base_DataModel')!.getEditingRow('M1')?.['Description']).toBe('keep after native click')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('preserves edits entered after the explicit discard click during file completion', async () => {
    const t = toolFixture(), session = await t.f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    t.lose('ONE'); await expect(operation.save()).rejects.toThrow()
    const model = session.metadataDataSet.getView('Base_DataModel')!
    model.updateEditingValue('M1', 'Description', 'discard at click')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    t.onSave(() => model.updateEditingValue('M1', 'Description', 'keep after file click'))
    const verify = operation.verify as unknown as (options?: {discardLocalChanges?: boolean}) => Promise<boolean>
    await expect(verify({discardLocalChanges: true})).rejects.toThrow()
    t.onSave(() => {})
    expect(model.getEditingRow('M1')?.['Description']).toBe('keep after file click')
    expect(operation.getState().pending).toBe(true)
    expect(writes(t.f)).toHaveLength(1); expect(t.saves).toEqual(['ONE/rule.json', 'TWO/rule.json'])
  })

  it('preflights every original target before discarding any local changes when one target is busy', async () => {
    const fieldFunction = JSON.stringify({Type: 'GetRefData', RefTableName: 'Orders', RefFieldName: 'rowid', FkFieldName: 'customerId'})
    const f = fixture({allowRelationEdit: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', IsPKey: 1, IsOutput: 1, FieldType: 'string', ValueFun: ''},
      {rowid: 'F2', dataModelId: 'M2', Name: 'lookup', type: 'inputParams', ValueFun: fieldFunction},
    ]})
    f.setModelValues({Filter: JSON.stringify({Type: 'cond', Field: 'Orders.rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 1}})}, 'A', 'M2')
    const session = await f.open('A'), data = session.metadataDataSet, operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const fieldChange = operation.getState().changes.find(change => change.table === 'Base_DataModel_Field' && change.id === 'F2')
    expect(fieldChange).toBeDefined()
    f.loseNextFileResponse(); await expect(operation.save()).rejects.toThrow()
    const model = data.getView('Base_DataModel')!
    const fields = operation.targetViews.find(view => view.tableName === 'Base_DataModel_Field' && view.rows.some(row => view.getPkKey(row) === fieldChange?.id))
    expect(fields).toBeDefined()
    if (!fields || !fieldChange) throw new Error('field rename target was not captured by the native view')
    expect(fields.viewId).toBe('modelrename:M1')
    model.updateEditingValue('M1', 'Description', 'preserve model delta')
    fields.updateEditingValue('F2', 'ValueFun', 'preserve field delta')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    expect((await fields.applyEditingRows(['F2'])).success).toBe(true)
    Object.defineProperty(fields, 'mutating', {configurable: true, value: true})
    const verify = operation.verify as unknown as (options?: {discardLocalChanges?: boolean}) => Promise<boolean>
    await expect(verify({discardLocalChanges: true})).rejects.toThrow(/正忙/)
    delete (fields as unknown as {mutating?: boolean}).mutating
    expect(model.rows.find(row => row['rowid'] === 'M1')?.['Description']).toBe('preserve model delta')
    expect(fields.rows.find(row => row['rowid'] === 'F2')?.['ValueFun']).toBe('preserve field delta')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('does not invoke abandon on a sibling model view during rename recovery', async () => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const sibling = data.getView('Base_DataSet')!
    const abandon = vi.spyOn(sibling, 'abandonUnconfirmedSave')
    f.loseNextResponse()
    await expect(operation.save()).rejects.toThrow()
    sibling.updateEditingValue('A', 'inputParams', '[]')
    f.loseNextResponse()
    await expect(data.saveChanges({views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['A']}]})).rejects.toThrow()
    expect(sibling.hasUnconfirmedSave).toBe(true)
    expect(await operation.verify()).toBe(true)
    expect(abandon).not.toHaveBeenCalled()
    expect(sibling.hasUnconfirmedSave).toBe(true)
    expect(writes(f).filter(request => JSON.stringify(request.data).includes('"TableName":"Base_DataModel"'))).toHaveLength(1)
    await expect(data.saveChanges({views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['A']}]})).resolves.toMatchObject({success: true})
    expect(sibling.hasUnconfirmedSave).toBe(false)
  })

  it.each(['context', 'instance'] as const)('keeps an unknown batch unresolved when its original query %s changes', async change => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    const original = data.getView('Base_DataModel')!
    if (change === 'context') original.queryContext = {...original.queryContext, dataSpaceId: 'OTHER'}
    else {
      const table = original.dataTable!
      table.destroyView(original.viewId)
      table.addView(original.viewId)
    }
    await expect(operation.verify()).rejects.toThrow(/视图或查询上下文/)
    expect(operation.getState().status).toBe('unknown')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it.each(['incomplete', 'duplicate', 'malformed'] as const)('retains original intent and refuses to replay after a %s native receipt', async receiptShape => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const save = data.saveChanges.bind(data), dispatch = vi.spyOn(data, 'saveChanges').mockImplementation(async options => {
      const result = await save(options)
      if (options?.views?.some(view => view.tableName === 'Base_DataModel')) {
        const viewResults = receiptShape === 'incomplete' ? result.data!.viewResults.slice(1)
          : receiptShape === 'duplicate' ? [...result.data!.viewResults, ...result.data!.viewResults.slice(0, 1)]
            : [null] as never
        return {...result, data: {...result.data!, viewResults}}
      }
      return result
    })
    await expect(operation.save()).rejects.toThrow()
    await expect(operation.verify()).rejects.toThrow(/回执无效/)
    expect(operation.getState().pending).toBe(true)
    expect(operation.getState().tables.length).toBeGreaterThan(0)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    dispatch.mockRestore()
  })

  it('refuses to infer a rename outcome when its original capture is missing', async () => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet
    const host = createModelRenameHost({dataSet: data, targetId: 'A', modelId: 'M1', lifecycle: {
      assertCurrent: () => {}, onDispatch: () => {}, completed: () => {},
      prepareFile: async () => ({tables: [], tools: [], references: [], assertCurrent: async () => {}, complete: async () => {}}),
    }})
    const operation = createModelRenameHandle(host)
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    host.flow.capture = null
    await expect(operation.verify()).rejects.toThrow(/缺少模型改名原始SPARK捕获/)
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('clears only locally staged rename deltas after a predispatch apply failure', async () => {
    const f = fixture()
    f.setModelValues({Filter: JSON.stringify({Type: 'cond', Field: 'Orders.rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 1}})}, 'A', 'M2')
    const session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    expect(operation.getState().changes.map(change => change.id)).toContain('M2')
    const nativeApply = DataView.prototype.applyEditingRows
    let applications = 0
    const apply = vi.spyOn(DataView.prototype, 'applyEditingRows').mockImplementation(async function(this: DataView, ids: Parameters<DataView['applyEditingRows']>[0]) {
      if (++applications === 2) throw new Error('staging fault before dispatch')
      return await nativeApply.call(this, ids)
    })
    await expect(operation.save()).rejects.toThrow('staging fault before dispatch')
    apply.mockRestore()
    expect(operation.getState().status).toBe('ready')
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    for (const name of ['Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation']) {
      const view = session.metadataDataSet.getView(name)
      if (view) {expect(view.editingRows).toEqual([]); expect(view.dirtyTracking.dirtyRowIds.size).toBe(0)}
    }
  })

  it('keeps a late applied edit made during original receipt recovery', async () => {
    const f = fixture(), session = await f.open('A'), data = session.metadataDataSet
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.loseNextResponse(); await expect(operation.save()).rejects.toThrow()
    const save = data.saveChanges.bind(data), recovery = vi.spyOn(data, 'saveChanges').mockImplementation(async options => {
      if (options?.views?.some(view => view.tableName === 'Base_DataModel')) {
        const target = data.getView('Base_DataModel')!
        target.updateEditingValue('M1', 'Description', 'late applied after click')
        expect((await target.applyEditingRows(['M1'])).success).toBe(true)
      }
      return save(options)
    })
    await expect(operation.verify()).rejects.toThrow('原定义核验期间出现新字段编辑；修改已保留，请重新核验')
    recovery.mockRestore()
    const model = data.getView('Base_DataModel')!
    expect(model.getEditingRow('M1')?.['Description'] ?? model.rows.find(row => row['rowid'] === 'M1')?.['Description']).toBe('late applied after click')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('keeps a late applied target edit during domain readback and does not enter file completion', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const model = session.metadataDataSet.getView('Base_DataModel')!
    const releaseSave = f.holdModelResponse(), saving = operation.save()
    await vi.waitFor(() => expect(writes(f)).toHaveLength(1))
    const load = model.loadFromServer.bind(model)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    let started!: () => void
    const loadStarted = new Promise<void>(resolve => {started = resolve})
    vi.spyOn(model, 'loadFromServer').mockImplementationOnce(async (...args) => {started(); await gate; return await load(...args)})
    releaseSave()
    await loadStarted
    model.updateEditingValue('M1', 'Description', 'late domain edit')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    release()
    await expect(saving).rejects.toThrow()
    expect(model.rows.find(row => row['rowid'] === 'M1')?.['Description']).toBe('late domain edit')
    expect(operation.getState().pending).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('blocks file completion and preserves a target overlay started during tool saving', async () => {
    const t = toolFixture(), session = await t.f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const model = session.metadataDataSet.getView('Base_DataModel')!
    t.onSave(() => model.updateEditingValue('M1', 'Description', 'late tool-stage edit'))
    await expect(operation.save()).rejects.toThrow(/注册名未确认|定义视图出现草稿/)
    expect(model.getEditingRow('M1')?.['Description']).toBe('late tool-stage edit')
    expect(t.f.modelRow().description).toBe('')
    expect(operation.getState().pending).toBe(true)
    expect(writes(t.f)).toHaveLength(1)
  })

  it('reports a concurrent new old-name reference on readback instead of declaring a completed rename', async () => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const release = f.holdModelResponse(), saving = operation.save()
    await new Promise(resolve => setTimeout(resolve, 0))
    f.created.set('Base_DataModel_Field', [{rowid: 'LATE', dataSetId: 'A', dataModelId: 'M2', Name: 'late', type: 'inputParams',
      ValueFun: JSON.stringify({Type: 'GetTableField', Field: 'Orders.rowid'})}])
    release()
    await expect(saving).rejects.toThrow(/回读/)
    expect(await operation.verify()).toBe(false)
    expect(operation.getState().verification.some(item => item.id === 'LATE')).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(operation.getState().pending).toBe(true); expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('reconciles a concurrently changed scene after DB confirmation and preserves its unrelated edits', async () => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    const release = f.holdModelResponse(), saving = operation.save()
    await new Promise(resolve => setTimeout(resolve, 0))
    const remote = JSON.parse(f.stored.get('A')!)
    remote.tables.CustomersAlias.views.shared.pageSize = 71
    f.stored.set('A', JSON.stringify(remote)); release()
    await expect(saving).rejects.toThrow(/远端/)
    expect(operation.getState().status).toBe('configuration')
    expect(await operation.verify()).toBe(true)
    expect(JSON.parse(f.stored.get('A')!).tables.CustomersAlias.views.shared.pageSize).toBe(71)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('rejects stale definitions, opaque old-name expressions and wrong scene bindings before writing', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    f.setModelValues({description: 'Concurrent edit'})
    await session.metadataDataSet.getView('Base_DataModel')!.refresh()
    await expect(operation.save()).rejects.toThrow(/变化/)
    f.setModelValues({RequestComplete: 'use(Orders)'})
    await session.metadataDataSet.getView('Base_DataModel')!.refresh()
    await expect(operation.preview()).rejects.toThrow(/可靠改写/)
    expect(writes(f)).toHaveLength(0)
    const mismatch = fixture()
    mismatch.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {X: {modelBinding: {modelId: 'M1', modelName: 'Wrong'}, views: {default: {}}}}}))
    const other = (await mismatch.open('A')).getModelRename('M1')
    other.input.updateEditingValue('rename', 'name', 'New')
    await expect(other.preview()).rejects.toThrow(/身份/)
    expect(writes(mismatch)).toHaveLength(0)
  })

  it('saves Name and scene bindings while preserving model, source, internal table and named view identities', async () => {
    const f = fixture({businessRows: {SalesOrders: [{rowid: 'O1', parentId: null}]}}), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview()
    expect(operation.getState().changes).toContainEqual(expect.objectContaining({table: 'Base_DataModel', id: 'M1', property: 'Name', before: 'Orders', after: 'SalesOrders'}))
    expect(writes(f)).toHaveLength(0)
    await operation.save()
    expect(writes(f)).toHaveLength(1)
    expect(f.modelRow()).toMatchObject({rowid: 'M1', Name: 'SalesOrders', MetaName: 'OrderSource'})
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias).toMatchObject({modelBinding: {modelId: 'M1', modelName: 'SalesOrders'}, views: {shared: {pageSize: 12}}})
    expect(operation.getState().pending).toBe(false)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getTable('OrdersAlias')?.modelBinding?.modelName).toBe('SalesOrders')
    const consumingView = resolveDataViewKey('A@SalesOrders@shared', reopened.definitionDataSet!)!
    expect(consumingView.viewId).toBe('shared')
    await consumingView.refresh()
    expect(consumingView.rows).toMatchObject([{rowid: 'O1', parentId: null}])
    expect(consumingView.fieldAccess(consumingView.rows[0]!, 'rowid').read).toBe('visible')
    expect(resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)).toBeUndefined()
  })

  it.each(['', ' Orders ', 'Customers', 'Bad@Name', '#Bad'])('rejects invalid or occupied registration %s before any write', async name => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', name)
    await expect(operation.preview()).rejects.toThrow(/注册名/)
    expect(writes(f)).toHaveLength(0)
  })

  it('does not use local input permissions as authority to change formal Name', async () => {
    const f = fixture(), session = await f.open('A'), operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders')
    await operation.preview()
    f.denyModelField('Name')
    await session.metadataDataSet.getView('Base_DataModel')!.refresh()
    await expect(operation.save()).rejects.toThrow()
    expect(writes(f)).toHaveLength(0)
  })

  it.each(['database', 'file'])('handles a lost %s reply without replaying the database change', async kind => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview()
    if (kind === 'database') f.loseNextResponse(); else f.loseNextFileResponse()
    await expect(operation.save()).rejects.toThrow()
    expect(operation.getState().pending).toBe(true)
    if (kind === 'database') {
      expect(await operation.verify()).toBe(true)
      expect(operation.getState().pending).toBe(false)
      expect(writes(f)).toHaveLength(1)
      expect(f.fileWrites).toHaveLength(1)
      expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.modelBinding.modelName).toBe('SalesOrders')
      return
    }
    await operation.verify()
    expect(operation.getState().pending).toBe(false)
    expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(1)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.modelBinding.modelName).toBe('SalesOrders')
  })

  it('cancels only local input and preview; no formal row or file changes', async () => {
    const f = fixture(), operation = (await f.open('A')).getModelRename('M1')
    operation.input.updateEditingValue('rename', 'name', 'SalesOrders'); await operation.preview(); operation.cancel()
    expect(operation.getState().pending).toBe(false)
    expect(f.modelRow().Name).toBe('Orders'); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })
})

it.each(['working','published','rename','other'])('tracks editor sources in dialog footers during %s', async mode => {
  const t = toolFixture(), version = 'rule=3;script=2;style=1'
  const rule = (binding: string) => JSON.stringify({type:'r-dialog',props:{footer:{children:[
    {type:'r-filter-expression',props:{columnDataViewKey:binding,inputParameterDataViewKey:binding}},
    {type:'r-value-function',props:{publicParameterDataViewKey:binding,inputParameterDataViewKey:'B@Orders@shared'}},
  ]}}})
  for (const id of t.pages) t.files.set(`${id}/rule.json`,rule('B@Orders@shared'))
  const file = mode === 'published' ? `ONE/${version}/rule.json` : 'ONE/rule.json'
  if (mode === 'published') {
    t.versions.set('ONE',version)
    t.files.set(`ONE/${version}/script.js`,'')
  }
  if (mode !== 'other') t.files.set(file,rule('A@Orders@shared'))
  const session = await t.f.open('A')
  try {
    if (mode === 'rename') {
      const operation = session.getModelRename('M1')
      operation.input.updateEditingValue('rename','name','SalesOrders')
      await operation.preview()
      await operation.save()
      const fresh = await t.f.open('A')
      try {
        const saved = await readToolFile(fresh.metadataDataSet,'ONE','rule.json')
        expect(JSON.parse(saved)).toEqual(JSON.parse(rule('A@SalesOrders@shared')))
        expect(t.saves).toEqual(['ONE/rule.json'])
      } finally {fresh.dispose()}
      return
    }
    const remove = session.removeModelBinding({tableName:'OrdersAlias',modelId:'M1',modelName:'Orders',expectedText:session.viewState!.text})
    if (mode === 'other') await remove
    else await expect(remove).rejects.toThrow(/columnDataViewKey/)
    expect(t.saves).toEqual([])
    expect(writes(t.f)).toHaveLength(0)
  } finally {session.dispose()}
})

it.each(['remove','rename'])('blocks %s when a popover still consumes an unmigrated model', async mode => {
  const t = toolFixture()
  for (const id of t.pages) t.files.set(`${id}/rule.json`,JSON.stringify({type:'r-popover',props:{
    contentChildren:[{type:'r-table',props:{dataViewKey:'A@Orders@shared' as DataViewKey}}],
  }}))
  const session = await t.f.open('A')
  try {
    if (mode === 'remove') {
      await expect(session.removeModelBinding({tableName:'OrdersAlias',modelId:'M1',modelName:'Orders',expectedText:session.viewState!.text})).rejects.toThrow(/仍引用/)
    } else {
      const operation = session.getModelRename('M1')
      operation.input.updateEditingValue('rename','name','SalesOrders')
      await expect(operation.preview()).rejects.toThrow(/仍引用/)
    }
    expect(writes(t.f)).toHaveLength(0)
    expect(t.saves).toEqual([])
  } finally {session.dispose()}
})

it.each(['ProjectToolCatalog','ProjectToolFile'])('rejects incomplete %s before removing or renaming a model', async name => {
  const t = toolFixture()
  for (const id of t.pages) t.files.set(`${id}/rule.json`,JSON.stringify({type:'r-table',props:{dataViewKey:'B@Orders@shared' as DataViewKey}}))
  const session = await t.f.open('A')
  const original = DataView.prototype.loadFromServer
  const reads = vi.spyOn(DataView.prototype,'loadFromServer').mockImplementation(async function(this: DataView, options) {
    const result = await original.call(this, options)
    if (this.tableName === name) vi.spyOn(this,'nextPageAvailable','get').mockReturnValue(true)
    return result
  })
  try {
    await expect(session.removeModelBinding({tableName:'OrdersAlias',modelId:'M1',modelName:'Orders',expectedText:session.viewState!.text})).rejects.toThrow('工具资源未完整读取')
    const operation = session.getModelRename('M1')
    operation.input.updateEditingValue('rename','name','SalesOrders')
    await expect(operation.preview()).rejects.toThrow('工具资源未完整读取')
    expect(writes(t.f)).toHaveLength(0)
    expect(t.saves).toEqual([])
  } finally {reads.mockRestore(); session.dispose()}
})

it.each(['preview','before-save','readback'])('rejects a catalog change during the last file read in %s', async phase => {
  let armed = false, reads = 0
  const t = toolFixture(key => {
    if (!armed || key !== 'TWO/script.js' || ++reads !== (phase === 'readback' ? 2 : 1)) return
    armed = false
    if (phase === 'before-save') t.pages.push('THREE')
    else t.versions.set('ONE','rule=3;script=2;style=1')
  })
  for (const id of t.pages) t.files.set(`${id}/rule.json`, JSON.stringify({type:'r-table',props:{dataViewKey:'B@Orders@shared' as DataViewKey}}))
  const session = await t.f.open('A')
  const prepare = () => LowcodeDataSpaceModelRenameTools.prepare({
    dataSet: session.metadataDataSet, targetId: 'A', before: 'Orders', after: 'SalesOrders', assertLive: () => {},
  })
  const plan = phase === 'preview' ? undefined : await prepare()
  armed = true
  await expect(!plan ? prepare() : phase === 'before-save' ? plan.assertCurrent() : plan.complete(false)).rejects.toThrow(/清单或发布指针已变化/)
  expect(armed).toBe(false)
  expect(writes(t.f)).toHaveLength(0)
  expect(t.saves).toEqual([])
})
