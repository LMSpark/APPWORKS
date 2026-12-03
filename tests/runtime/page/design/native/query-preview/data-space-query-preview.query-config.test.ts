import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount} from '@vue/test-utils'
import {markRaw} from 'vue'
import VXETable from 'vxe-table'
import ElementPlus, {ElCheckbox, ElInputNumber, ElRadioGroup, ElSelect} from 'element-plus'
import {FieldCheckbox, FieldJson, FieldNumber, FieldRadio, FieldSelect, FieldText, RendererButton, RendererForm, RendererSection, RendererTable, Spark, JsonTreeEditor} from '@spark-appworks/spark-component'
import RendererFilter from '../../../../../../packages/spark-component/src/components/containers/zones/RendererFilter.vue'
import {isRecord} from '@spark-appworks/spark-utils'
import {RequestState} from '@spark-appworks/spark-data'
import DataSpaceQueryPreview from '@/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue'
import {dataSpacePageFixture} from '../data-space-page.fixture'
import {fixtures, wrappers, fixture, queries} from './data-space-query-preview.fixtures'

const originalStubs = config.global.stubs
beforeEach(() => vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}}))
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); fixtures.splice(0).forEach(f => f.dispose()); config.global.stubs = originalStubs; vi.unstubAllGlobals()})

describe('native complete query preview', () => {
  it('starts from saved model filter and output mode, then preserves edits through paging without saving definitions', async () => {
    const f = fixture(); f.setModelValues({OutputType:'Join', Filter:JSON.stringify({Type:'cond',Field:'rowid',Operator:'equal',ValueFun:{Type:'GetConstValue',Value:'R2'}})})
    const session=await f.open('A'), opened=vi.spyOn(session,'openModelPreview'), before=f.stored.get('A')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',filter:{autoQuery:false}},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openModelPreview>>=await opened.mock.results[0]?.value
    expect(w.find('[role="alert"]').exists(),w.text()).toBe(false)
    expect(w.text()).not.toContain('沿用模型默认')
    expect(queries(f)).toHaveLength(0)
    await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    expect(queries(f).at(-1)?.data).toMatchObject({Table:[{OutputType:'Join',Filter:{Field:'rowid',ValueFun:{Value:'R2'}}}]})
    expect(preview.view.rows.map(row=>row['rowid'])).toEqual(['R2'])
    expect(w.findAllComponents(FieldCheckbox)).toHaveLength(0)
    await preview.view.executeFilter({field:'rowid',operator:'eq',value:'R3'});await preview.view.setPage(2)
    expect(queries(f).at(-1)?.data).toMatchObject({Table:[{OutputType:'Join',Filter:{ValueFun:{Value:'R3'}}}],PageParam:{index:2}})
    expect(f.stored.get('A')).toBe(before);expect(f.fileWrites).toEqual([])
  })
  it.each(['child','parent'])('initializes saved tree fields with %s node semantics and uses the same config for later queries',async mode=>{
    const f=fixture();f.setModelValues({OutputType:'SelfRefData',parentField:'parentId',selfType:mode,topValue:'ROOT'})
    const session=await f.open('A'),opened=vi.spyOn(session,'openModelPreview')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',filter:{autoQuery:false}},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openModelPreview>>=await opened.mock.results[0]?.value
    const node=w.findAllComponents(FieldText).find(field=>field.props('field')==='nodeId')
    expect(node,'tree node input missing').toBeDefined()
    expect((node!.get('input').element as HTMLInputElement).value).toBe(mode==='parent'?'':'ROOT')
    if(mode==='parent'){
      await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
      expect(queries(f)).toHaveLength(0)
      await node!.get('input').setValue('R2');await flushPromises()
    }
    await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    expect(w.find('[role="alert"]').exists(),w.text()).toBe(false)
    expect(queries(f).at(-1)?.data).toMatchObject({Table:[{OutputType:'SelfRefData'}],keyField:'rowid',parentField:'parentId',type:mode,nodeid:mode==='parent'?'R2':'ROOT'})
    await preview.view.setSort([{field:'rowid',direction:'asc'}])
    expect(queries(f).at(-1)?.data).toMatchObject({type:mode,nodeid:mode==='parent'?'R2':'ROOT'})
    expect(queries(f).at(-1)?.data).not.toHaveProperty('PageParam');expect(f.fileWrites).toEqual([])
  })
  it('renders scalar output fields as bound standard children while retaining structured results in the JSON topic',async()=>{
    const f=dataSpacePageFixture({sourceFields:[
      {rowid:'K',dataModelId:'M1',Name:'rowid',AsName:'id',type:'dataModel',FieldType:'string',IsPKey:1,IsOutput:1,description:'编号'},
      {rowid:'J',dataModelId:'M1',Name:'detail',type:'dataModel',FieldType:'json',IsOutput:1},
      {rowid:'N',dataModelId:'M1',Name:'name',type:'dataModel',FieldType:'string',IsOutput:1,description:'标题'},
    ],businessRows:{Orders:[{id:'R1',name:'one',detail:{enabled:false}}]}});fixtures.push(f)
    const session=await f.open('A'),w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders'},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises();await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    const table=w.getComponent(RendererTable)
    expect(table.props('autoColumns')).toBe(false)
    expect(table.findAllComponents(FieldText).map(field=>[field.props('field'),field.props('label')])).toEqual([['id','编号'],['name','标题']])
    expect(w.findAllComponents(FieldJson).find(field => field.props('dataMember') === 'rows')!.getComponent(JsonTreeEditor).props('modelValue')).toContain('enabled')
    expect(f.fileWrites).toEqual([])
  })
  it('does not substitute an empty filter when saved model filter permission is hidden',async()=>{
    const f=dataSpacePageFixture({hiddenModelProperties:['Filter']});fixtures.push(f)
    const session=await f.open('A'),w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders'},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('Filter')
    expect(queries(f)).toHaveLength(0);expect(w.find('[data-action="run-query-preview"]').exists()).toBe(false)
  })
  it('maps saved resource field references to native aliases and emits the original SPARK field after query binding',async()=>{
    const f=dataSpacePageFixture({sourceFields:[
      {rowid:'K',dataModelId:'M1',Name:'rowid',AsName:'id',type:'dataModel',FieldType:'string',IsPKey:1,IsOutput:1},
      {rowid:'P',dataModelId:'M1',Name:'parentId',AsName:'parentKey',type:'dataModel',FieldType:'string',IsOutput:1},
    ],businessRows:{Orders:[{rowid:'R1',id:'R1',parentId:'ROOT',parentKey:'ROOT'}]}});fixtures.push(f)
    f.setModelValues({OutputType:'SelfRefData',parentField:'parentId',selfType:'child',topValue:'ROOT',Filter:JSON.stringify({Type:'cond',Field:'Orders.rowid',Operator:'equal',ValueFun:{Type:'GetConstValue',Value:'R1'}})})
    const session=await f.open('A'),opened=vi.spyOn(session,'openModelPreview')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',filter:{autoQuery:false}},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises();await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openModelPreview>>=await opened.mock.results[0]?.value
    expect(w.find('[role="alert"]').exists(),w.text()).toBe(false)
    expect(preview.view.filterExpression).toMatchObject({field:'id'})
    expect(preview.view.queryConfig.tree).toMatchObject({keyField:'id',parentField:'parentKey'})
    expect(queries(f).at(-1)?.data).toMatchObject({keyField:'rowid',parentField:'parentId',Table:[{Filter:{Field:'rowid'}}]})
    expect(preview.view.rows[0]).toMatchObject({id:'R1',parentKey:'ROOT'})
  })
  it('leaves named-view filtering and output configuration independent of model defaults',async()=>{
    const f=fixture();f.setModelValues({OutputType:'SelfRefData',Filter:'invalid model filter',selfType:'parent',topValue:'ROOT'})
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{filterExpression:{field:'rowid',operator:'eq',value:'R3'},queryConfig:{outputType:'Table'},pageSize:2}}}}}))
    const session=await f.open('A'),opened=vi.spyOn(session,'openPreview')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',tableName:'OrdersAlias',viewId:'shared'},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises();await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openPreview>>=await opened.mock.results[0]?.value
    expect(w.find('[role="alert"]').exists(),w.text()).toBe(false)
    expect(preview.view.rows.map(row=>row['rowid'])).toEqual(['R3'])
    expect(queries(f).at(-1)?.data).toMatchObject({PageParam:{size:2},Table:[{OutputType:'Table',Filter:{ValueFun:{Value:'R3'}}}]})
  })
  it.each([true,false])('restores source test properties through a bound object value with autoQuery=%s',async autoQuery=>{
    const f=dataSpacePageFixture({sourceInput:true,businessRows:{Orders:[{rowid:'R1',parentId:''}]}});fixtures.push(f)
    const session=await f.open('A'), opened=vi.spyOn(session,'openModelPreview'), before=f.stored.get('A')
    const originalMapping=f.sourceValue('A')
    const stubs={...config.global.stubs};for(const name of ['el-table','el-table-column']) delete stubs[name];config.global.stubs=stubs
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',filter:{autoQuery}},
      global:{plugins:[ElementPlus,VXETable,Spark.createPlugin()]}})
    wrappers.push(w);await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openModelPreview>>=await opened.mock.results[0]?.value
    expect(w.find('[role="alert"]').exists(),w.text()).toBe(false)
    const input=w.get('[data-json-property="customerArg"]')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(w.text()).toContain('测试值');expect(w.findComponent(RendererFilter).exists()).toBe(false)
    expect(queries(f)).toHaveLength(0)
    await input.setValue('false');await flushPromises()
    if(!autoQuery){expect(queries(f)).toHaveLength(0);await w.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()}
    expect(preview.view.queryContext['customerArg']).toBe(false)
    expect(preview.view.queryConfig.sourceInputMode).toBe('direct')
    expect(preview.view.requestState).toBe(RequestState.Loaded)
    await preview.view.setPage(2);await flushPromises()
    for(const request of queries(f)) expect((request.data as {Table:{inputParams:unknown[]}[]}).Table[0]?.inputParams).toContainEqual({Name:'customerArg',Value:false})
    expect(f.fileWrites).toEqual([]);expect(f.stored.get('A')).toBe(before);expect(f.sourceValue('A')).toBe(originalMapping)
    for(const table of Object.values(session.metadataDataSet.tables)) for(const view of Object.values(table.views)) expect(view.hasEditingChanges()).toBe(false)
    w.unmount();expect(preview.disposed).toBe(true)
  })
  it('refuses source tests when formal parameter names are not readable',async()=>{
    const f=dataSpacePageFixture({sourceInput:true,hiddenFieldProperties:['Name']});fixtures.push(f)
    const session=await f.open('A')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders'},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('来源测试参数名称不可读')
    expect(w.find('[data-json-property]').exists()).toBe(false);expect(queries(f)).toHaveLength(0);expect(f.fileWrites).toEqual([])
  })
  it('keeps a named interface view on its configured mapped-input semantics',async()=>{
    const f=dataSpacePageFixture({sourceInput:true,businessRows:{Orders:[{rowid:'R1',parentId:''}]}});fixtures.push(f)
    const session=await f.open('A'),opened=vi.spyOn(session,'openPreview')
    const w=mount(DataSpaceQueryPreview,{props:{session:markRaw(session),modelId:'M1',modelName:'Orders',tableName:'OrdersAlias',viewId:'shared',filter:{autoQuery:false}},global:{plugins:[ElementPlus,VXETable]}})
    wrappers.push(w);await flushPromises()
    const preview:Awaited<ReturnType<typeof session.openPreview>>=await opened.mock.results[0]?.value
    expect(w.findAllComponents(FieldJson).find(field => field.props('field') === 'context')?.props('schema')).toMatchObject({properties:{customer:{description:'客户'}}})
    expect(w.findAllComponents(FieldText).some(field=>field.props('field')==='context')).toBe(true)
    expect(preview.view.queryConfig.sourceInputMode).toBeUndefined();expect(queries(f)).toHaveLength(0)
  })
  it('runs direct source-input tests through the preview DataView without persisting or rewriting source bindings', async () => {
    const f = dataSpacePageFixture({sourceInput: true, businessRows: {Orders: [{rowid: 'R1', parentId: ''}]}})
    fixtures.push(f)
    const session = await f.open('A'), preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    const before = f.stored.get('A')
    try {
      await preview.query({context: {customerArg: false}, queryConfig: {sourceInputMode: 'direct'}, pageSize: 1})
      await preview.view.setPage(2)
      expect(queries(f)).toHaveLength(2)
      for (const request of queries(f)) {
        const data = request.data as {Table: {inputParams: {Name: string; Value: unknown}[]}[]}
        expect(data.Table[0]?.inputParams).toContainEqual({Name: 'customerArg', Value: false})
        expect(JSON.stringify(data)).not.toContain('sourceInputMode')
      }
      expect(preview.view.queryConfig.sourceInputMode).toBe('direct')
      for (const table of Object.values(session.metadataDataSet.tables)) for (const view of Object.values(table.views)) {
        expect(view.hasEditingChanges()).toBe(false)
        expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
      }
      expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(before)
    } finally {preview.dispose()}
  })
  it.each([false, true])('uses the JSON collection query without inventing node inputs, retaining explicit tree config: %s', async explicitTree => {
    const nodes = [{id: 'enabled', pid: null, name: 'enabled', type: 'boolean', haschild: false, value: false}]
    const f = dataSpacePageFixture({formalProjection: true, formalPrimaryKey: 'id',
      sourceFields: ['id', 'pid', 'name', 'type', 'haschild', 'value'].map((Name, index) => ({
        rowid: `F${index}`, dataModelId: 'M1', Name, type: 'dataModel', IsPKey: Name === 'id' ? 1 : 0, IsOutput: 1, FieldType: 'string',
      })), businessRows: {Orders: nodes}})
    fixtures.push(f)
    f.setModelValues({Type: 'JSON'})
    const queryConfig = {outputType: 'SelfRefData', ...(explicitTree ? {tree: {keyField: 'id', parentField: 'pid', nodeId: 'enabled'}} : {})}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {queryConfig}},
    }}}))
    const session = await f.open('A'), opened = vi.spyOn(session, 'openPreview')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'shared'}, global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    const preview: Awaited<ReturnType<typeof session.openPreview>> = await opened.mock.results[0]?.value
    expect(w.find('[role="alert"]').exists(), w.text()).toBe(false)
    expect(preview.view.dataTable!.resourceType).toBe('json')
    expect(w.findAllComponents(FieldText).some(c => c.props('field') === 'nodeId')).toBe(explicitTree)
    expect(w.findAllComponents(FieldSelect).some(c => c.props('field') === 'keyField')).toBe(explicitTree)
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(w.find('[role="alert"]').exists(), w.text()).toBe(false)
    expect(preview.view.rows).toMatchObject(nodes)
    expect(w.getComponent(RendererTable).props('dataViewKey')).toBe(preview.dataViewKey)
    expect(w.find('.renderer-table-pagination').exists()).toBe(false)
    expect(preview.view.queryConfig.tree).toEqual(queryConfig.tree)
    expect(queries(f).at(-1)?.data).not.toHaveProperty('PageParam')
    if (!explicitTree) expect(queries(f).at(-1)?.data).not.toHaveProperty('nodeid')
    expect(f.fileWrites).toEqual([])
    w.unmount(); expect(preview.disposed).toBe(true)
  })

  it('uses the standard filter autoQuery property for manual multi-parent inputs before any result exists', async () => {
    const f = fixture(), session = await f.open('A')
    const opened = vi.spyOn(session, 'openModelPreview')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders', filter: {autoQuery: false}},
      global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    expect(w.findComponent(RendererFilter).exists()).toBe(true)
    const preview = await opened.mock.results[0]?.value
    const change = async (size: number) => {
      const number = w.findAllComponents(FieldNumber).find(c => c.props('field') === 'pageSize')!.getComponent(ElInputNumber)
      await number.get('input').setValue(String(size))
      await number.get('input').trigger('blur')
      await flushPromises()
      expect(number.get('input').element).toHaveProperty('value', String(size))
      await w.findAllComponents(FieldText).find(c => c.props('field') === 'context')!.get('input').setValue('{"active":false}')
      await flushPromises()
    }
    await change(1)
    expect(queries(f)).toHaveLength(0)
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(preview!.view.queryContext).toMatchObject({active: false})
    expect(preview!.view.pageSize).toBe(1)
    const count = queries(f).length
    await change(2)
    expect(queries(f)).toHaveLength(count)
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(preview!.view.pageSize).toBe(2)
    expect(preview!.view.queryConfig.autoQuery).toBe(false)
    expect(JSON.stringify(queries(f))).not.toContain('autoQuery')
    expect(f.fileWrites).toEqual([])
    w.unmount()
    expect(preview!.disposed).toBe(true)
  })

  it('restores the three preview regions and changes result presentation without another query or persistence', async () => {
    const f = fixture(), session = await f.open('A')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders'}, global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    const forms = w.findAllComponents(RendererForm)
    expect(forms).toHaveLength(1)
    expect(w.findAllComponents(RendererSection).map(section => section.props('title'))).toEqual([
      '预览条件：', '调用参数与查询设置', '输出结果', '结果数据',
    ])
    expect(w.getComponent(RendererFilter).props('expressionDisplay')).toBe('inline')
    expect(w.findAllComponents(FieldNumber).some(field => field.props('field') === 'maxRows')).toBe(false)
    expect(queries(f)).toHaveLength(0)
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    const resultJson = w.findAllComponents(FieldJson).find(field => field.props('dataMember') === 'rows')!
    expect(resultJson.props('dataViewKey')).toBe(w.getComponent(RendererTable).props('dataViewKey'))
    expect(w.getComponent(RendererTable).props('maxHeight')).toBe(280)
    const json = () => JSON.parse(resultJson.getComponent(JsonTreeEditor).props('modelValue')!)
    expect(json()).toHaveLength(3)
    const count = queries(f).length
    w.findAllComponents(FieldRadio).find(c => c.props('field') === 'resultMode')!.getComponent(ElRadioGroup).vm.$emit('update:modelValue', 'full')
    await flushPromises()
    expect(json()).toMatchObject({total: 3, page: 1, pageSize: 10, rows: [{rowid: 'R1'}, {rowid: 'R2'}, {rowid: 'R3'}]})
    expect(queries(f)).toHaveLength(count); expect(f.fileWrites).toEqual([])
  })
  it('binds query mode and tree inputs, retains unapplied values and reuses the query config after every interaction', async () => {
    const f = fixture(), session = await f.open('A'), before = f.stored.get('A')
    const opened = vi.spyOn(session, 'openModelPreview')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders'}, global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    const preview: Awaited<ReturnType<typeof session.openModelPreview>> = await opened.mock.results[0]?.value
    if (!preview) throw new Error('preview instance missing')
    const choose = async (field: string, value: string) => {
      if (field === 'outputType') {
        w.findAllComponents(FieldRadio).find(c => c.props('field') === field)!.getComponent(ElRadioGroup).vm.$emit('update:modelValue', value)
        await flushPromises(); return
      }
      const select = w.findAllComponents(FieldSelect).find(c => c.props('field') === field)
      expect(select, `standard bound ${field} selector missing`).toBeDefined()
      select!.getComponent(ElSelect).vm.$emit('update:modelValue', value)
      await flushPromises()
    }
    const run = async () => {await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()}
    w.findAllComponents(FieldNumber).find(c => c.props('field') === 'pageSize')!.getComponent(ElInputNumber).vm.$emit('update:modelValue', 1)
    await flushPromises()
    await choose('outputType', 'SelfRefData')
    expect(w.findAllComponents(FieldNumber).some(c => c.props('field') === 'pageSize')).toBe(false)
    expect(w.findAllComponents(FieldCheckbox)).toHaveLength(0)
    await choose('keyField', 'rowid')
    await choose('parentField', 'parentId')
    await choose('treeMode', 'parent')
    const node = w.findAllComponents(FieldText).find(c => c.props('field') === 'nodeId')!
    await node.get('input').setValue('R2')
    await flushPromises()
    expect(queries(f).length).toBeGreaterThan(0)
    await run()
    expect(w.find('[role="alert"]').exists(), w.text()).toBe(false)
    expect(preview.view.rows).toHaveLength(3)
    expect(w.find('.renderer-table-pagination').exists()).toBe(false)
    expect(w.find('[data-testid="data-view-meta"]').text()).not.toContain('第 1 页')
    expect(preview.view.queryConfig).toEqual({outputType: 'SelfRefData',
      tree: {keyField: 'rowid', parentField: 'parentId', nodeId: 'R2', mode: 'parent'}})
    await preview.view.setSort([{field: 'rowid', direction: 'asc'}])
    await preview.view.setPage(2)
    await preview.view.executeFilter({field: 'rowid', operator: 'eq', value: 'R2'})
    for (const request of queries(f).filter(r => isRecord(r.data) && r.data['nodeid'] === 'R2')) {
      expect(request.data).toMatchObject({Table: [{OutputType: 'SelfRefData'}],
        keyField: 'rowid', parentField: 'parentId', nodeid: 'R2', type: 'parent'})
      expect(request.data).not.toHaveProperty('PageParam')
    }
    expect(preview.view.rows.map(row => row['rowid'])).toEqual(['R2'])
    await choose('outputType', 'Table')
    expect(w.findAllComponents(FieldText).some(c => c.props('field') === 'nodeId')).toBe(false)
    expect(preview.view.queryConfig.outputType).toBe('Table')
    expect(w.findAllComponents(FieldNumber).find(c => c.props('field') === 'pageSize')!.getComponent(ElInputNumber).props('modelValue')).toBe(1)
    await run()
    expect(preview.view.queryConfig).toEqual({outputType: 'Table', allPages: false})
    expect(queries(f).at(-1)?.data).not.toHaveProperty('nodeid')
    await choose('outputType', 'SelfRefData')
    expect(w.findAllComponents(FieldText).find(c => c.props('field') === 'nodeId')!.get('input').element.value).toBe('R2')
    for (const mode of ['Join', 'HierarchyData', 'Navigation', '']) {
      await choose('outputType', mode); await run()
      expect(preview.view.queryConfig.outputType).toBe(mode || undefined)
      expect(queries(f).at(-1)?.data).not.toHaveProperty('nodeid')
      if (mode) expect(queries(f).at(-1)?.data).toMatchObject({Table: [{OutputType: mode}]})
    }
    expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(before)
    expect(f.requests.some(r => /save|delete|update|insert/i.test(r.url ?? ''))).toBe(false)
    w.unmount()
    expect(preview.disposed).toBe(true)
  })

  it.each([true, false])('initializes a named-view tree configuration (explicit mode: %s) and rejects incomplete input without changing the active query', async explicitMode => {
    const f = fixture()
    const queryConfig = {fields: ['rowid', 'parentId'], ...(explicitMode ? {outputType: 'SelfRefData'} : {}), tree: {keyField: 'rowid', parentField: 'parentId', nodeId: 'root', mode: 'child'}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {queryConfig}},
    }}}))
    const session = await f.open('A'), opened = vi.spyOn(session, 'openPreview')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'shared'}, global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    const preview: Awaited<ReturnType<typeof session.openPreview>> = await opened.mock.results[0]?.value
    const node = w.findAllComponents(FieldText).find(c => c.props('field') === 'nodeId')
    expect(node, 'bound tree node input missing').toBeDefined()
    expect(node!.get('input').element.value).toBe('root')
    await node!.get('input').setValue('')
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('nodeId')
    expect(queries(f)).toHaveLength(0)
    expect(preview.view.queryConfig).toEqual(queryConfig)
    expect(node!.get('input').element.value).toBe('')
    await node!.get('input').setValue('root')
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(preview.view.queryConfig.fields).toEqual(['rowid', 'parentId'])
    expect(f.fileWrites).toEqual([])
  })

  it.each([false, true])('assembles a persisted named-view query mode and keeps it through standard interactions (native: %s)', async native => {
    const f = fixture()
    const queryConfig = {outputType: 'SelfRefData', tree: {keyField: 'rowid', parentField: 'parentId', nodeId: 'root', mode: 'child'}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', ...(native ? {schemaVersion: 2, resourceRelations: []} : {}), tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {queryConfig}},
    }, ...(native ? {CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}}}} : {})}}))
    const session = await f.open('A')
    const preview = await session.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'shared'})
    expect(preview.view.queryConfig).toEqual(queryConfig)
    const start = queries(f).length
    await preview.query({context: {}, pageSize: 1})
    await preview.view.setSort([{field: 'rowid', direction: 'asc'}])
    await preview.view.setPage(2)
    await preview.view.executeFilter({field: 'rowid', operator: 'eq', value: 'R2'})
    expect(preview.view.rows.map(row => row['rowid'])).toEqual(['R2'])
    expect(preview.view.deleteActionState(preview.view.rows[0]!)).not.toBe('enabled')
    expect(preview.view.rows[0]).not.toHaveProperty('lingma_sys_params')
    for (const request of queries(f).slice(start)) {
      expect(request.data).toMatchObject({Table: [{OutputType: 'SelfRefData'}], keyField: 'rowid', parentField: 'parentId', nodeid: 'root', type: 'child'})
    }
    expect(f.fileWrites).toEqual([])
    preview.dispose()
  })

  it('applies and clears the shared filter through the bound preview view and formal query owner', async () => {
    const stubs = {...config.global.stubs}
    delete stubs['SparkComponentRenderer']; delete stubs['spark-component-renderer']
    config.global.stubs = stubs
    const registry = Spark.createRegistry()
    registry.register({type: 'r-filter', component: RendererFilter})
    const f = fixture(), session = await f.open('A'), before = f.stored.get('A')
    const w = mount(DataSpaceQueryPreview, {attachTo: document.body, props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders'},
      global: {plugins: [ElementPlus, VXETable, Spark.createPlugin({registry})], stubs: {JsonTreeEditor: true}}})
    wrappers.push(w); await flushPromises()
    await w.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    expect(w.find('[data-action="open"]').exists()).toBe(false)
    const body = new DOMWrapper(document.body), start = queries(f).length
    await body.get('[data-action="json"]').trigger('click')
    w.getComponent(JsonTreeEditor).vm.$emit('update:modelValue', JSON.stringify({field: 'rowid', operator: 'eq', value: 'R2'})); await flushPromises()
    await body.get('[data-action="apply"]').trigger('click'); await flushPromises()
    expect(queries(f)).toHaveLength(start + 1)
    expect(JSON.stringify(queries(f).at(-1)?.data)).toContain('R2')
    expect(w.find('.renderer-table-pagination').exists()).toBe(true)
    await body.get('[data-action="clear"]').trigger('click'); await flushPromises()
    expect(queries(f)).toHaveLength(start + 2)
    expect(JSON.stringify(queries(f).at(-1)?.data)).not.toContain('R2')
    expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(before)
    expect(f.requests.some(r => /save|delete|update|insert/i.test(r.url ?? ''))).toBe(false)
  })

  it('switches paged/complete/paged reads through the same formal view without saving metadata', async () => {
    const f = fixture(), session = await f.open('A')
    const before = f.stored.get('A')
    const preview = await session.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'shared'})
    preview.view.filterExpression = {field: 'rowid', operator: 'ne', value: 'EXCLUDED'}
    await preview.query({context: {enabled: false, ids: [0, 'A']}, pageSize: 1})
    expect(preview.view.rows).toHaveLength(1)
    expect(preview.view.total).toBe(3)
    const start = queries(f).length
    await preview.query({context: {enabled: false, ids: [0, 'A']}, pageSize: 1, queryConfig: {allPages: true, maxRows: 3}})
    expect(preview.view.rows.map(row => row['rowid'])).toEqual(['R1', 'R2', 'R3'])
    const complete = queries(f).slice(start)
    expect(complete.map(r => isRecord(r.data) ? r.data['PageParam'] : undefined)).toEqual([1, 2, 3].map(index => ({index, size: 1})))
    const tables = complete.map(r => isRecord(r.data) ? r.data['Table'] : undefined)
    expect(tables[1]).toEqual(tables[0]); expect(tables[2]).toEqual(tables[0])
    expect(JSON.stringify(tables[0])).toContain('EXCLUDED')
    expect(preview.view.queryContext).toEqual({enabled: false, ids: [0, 'A']})
    expect(preview.view.fieldAccess(preview.view.rows[0]!, 'rowid').write).toBe('denied')
    await preview.view.setSort([{field: 'rowid', direction: 'asc'}])
    expect(preview.view.rows).toHaveLength(3)
    await preview.view.executeFilter({field: 'rowid', operator: 'eq', value: 'R2'})
    expect(preview.view.rows).toHaveLength(1)
    await preview.view.executeFilter(undefined)
    expect(preview.view.rows).toHaveLength(3)
    await preview.query({context: {}, pageSize: 1, queryConfig: {}})
    expect(preview.view.rows).toHaveLength(1)
    expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(before)
    preview.dispose()
  })

  it('rejects a complete collection exceeding the limit and can retry with a larger explicit limit', async () => {
    const f = fixture(), session = await f.open('A')
    const preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    await expect(preview.query({context: {}, pageSize: 1, queryConfig: {allPages: true, maxRows: 2}})).rejects.toThrow()
    expect(preview.view.rows).toEqual([])
    expect(() => preview.snapshot()).toThrow('尚未取得有效查询结果')
    expect(queries(f)).toHaveLength(1)
    await preview.query({context: {}, pageSize: 2, queryConfig: {allPages: true, maxRows: 3}})
    expect(preview.view.rows).toHaveLength(3)
    expect(f.fileWrites).toEqual([])
    preview.dispose()
  })

  it.each([{pageSize: 1001}, {queryConfig: {allPages: 'true'}}, {queryConfig: {maxRows: 0}},
    {queryConfig: {outputType: 'SelfRefData', tree: {keyField: 'missing', parentField: 'parentId', nodeId: 'root'}}},
  ])('preserves the prior result and parameters when input is invalid: %j', async options => {
    const f = fixture(), session = await f.open('A')
    const preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    await preview.query({context: {retained: 'A'}, pageSize: 1})
    const rows = preview.view.rows, count = queries(f).length
    await expect(Reflect.apply(preview.query, preview, [{context: {retained: 'B'}, ...options}])).rejects.toThrow()
    expect(preview.view.rows).toBe(rows)
    expect(preview.view.queryContext).toEqual({retained: 'A'})
    expect(queries(f)).toHaveLength(count)
    preview.dispose()
  })

  it('binds the complete-read switch to standard input DataView and hides paging only for its completed result', async () => {
    const f = fixture(), session = await f.open('A')
    const w = mount(DataSpaceQueryPreview, {props: {session: markRaw(session), modelId: 'M1', modelName: 'Orders'}, global: {plugins: [ElementPlus, VXETable]}})
    wrappers.push(w); await flushPromises()
    expect(w.find('[role="alert"]').exists(), w.text()).toBe(false)
    const control = w.findAllComponents(FieldCheckbox).find(c => c.props('field') === 'allPages')
    expect(control).toBeDefined()
    const pageSize = w.findAllComponents(FieldNumber).find(c => c.props('field') === 'pageSize')!.getComponent(ElInputNumber)
    await pageSize.get('input').setValue('100')
    await pageSize.get('input').trigger('blur')
    await flushPromises()
    await control!.getComponent(ElCheckbox).get('input').setValue(true)
    await flushPromises()
    await w.findAllComponents(RendererButton).find(c => c.attributes('data-action') === 'run-query-preview')!.get('button').trigger('click')
    await flushPromises()
    expect(w.find('.renderer-table-pagination').exists()).toBe(false)
    await new Promise(resolve => setTimeout(resolve, 40))
    await flushPromises()
    expect(pageSize.get('input').element).toHaveProperty('value', '100')
    w.getComponent(RendererTable).getComponent({name: 'GlobalElTableStub'}).vm.$emit('sort-change', {prop: 'rowid', order: 'ascending'})
    await flushPromises()
    expect(w.find('.renderer-table-pagination').exists()).toBe(false)
    await w.findAllComponents(RendererButton).find(c => c.attributes('data-action') === 'run-query-preview')!.get('button').trigger('click')
    await flushPromises()
    expect(w.find('.renderer-table-pagination').exists()).toBe(false)
    await control!.getComponent(ElCheckbox).get('input').setValue(false)
    await flushPromises()
    expect(w.find('.renderer-table-pagination').exists()).toBe(true)
    await w.findAllComponents(RendererButton).find(c => c.attributes('data-action') === 'run-query-preview')!.get('button').trigger('click')
    await flushPromises()
    expect(w.find('.renderer-table-pagination').exists()).toBe(true)
    expect(f.fileWrites).toEqual([])
  })
})
