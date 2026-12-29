import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {computed,shallowRef,ref} from 'vue'
import {blueprintChoiceKeys} from '@/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-choice-keys'
import {refreshNavigationOptions} from '@/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime'
import {describe, expect, it, vi} from 'vitest'
import {ScenarioViewConfig,PageRuntime} from '@spark-appworks/spark-project-model'

import {DataSet,buildDataViewKey} from '@spark-appworks/spark-data'
import {fixture} from '@/platform-adapters/api/platform/resources/structured-config/dictionary/tests/workspace.fixture'

const pagedata = JSON.parse(readFileSync(resolve(process.cwd(), 'config/pages/data-platform/data-dictionary/pagedata.json'), 'utf8')) as {
  scenarioId: string
  tables: Record<string, {views: Record<string, {valueField?: string; labelField?: string; filterExpression?: unknown; queryConfig?: {fields?: string[]}}> }>
}

describe('blueprint navigation dictionary options', () => {
  it('declares isolated, read-only option views with exact dictionary type filters', () => {
    expect(() => new ScenarioViewConfig(pagedata.scenarioId, JSON.stringify(pagedata))).not.toThrow()
    const table = pagedata.tables['_Base_DictData']!
    const showType=table.views['NavigationShowType_Content']!
    const alignment=table.views['Navigationposition']!
    expect(pagedata.scenarioId).toBe('69B79AB779DF4C12A5595DACDF3283F1')
    expect(showType).toMatchObject({valueField: 'val', labelField: 'txt', queryConfig: {fields: ['rowid', 'typeid', 'val', 'txt', 'ordIdx']}})
    expect(alignment).toMatchObject({valueField: 'val', labelField: 'txt', queryConfig: {fields: ['rowid', 'typeid', 'val', 'txt', 'ordIdx']}})
    expect(JSON.stringify(showType.filterExpression)).toContain('6AC2214E0E68E3D0C642A23F7224B666')
    expect(JSON.stringify(alignment.filterExpression)).toContain('5BFAFA09FE5D58B02F9994D6712B7098')
    expect(showType.filterExpression).not.toEqual(alignment.filterExpression)
  })
})

it('queries every navigation option view in maintained order with a stable entry key', async () => {
  const {dataSet, models, runtime, http} = fixture()
  dataSet.destroy()
  const model = models.find(item => item.metaName === '_Base_DictData')!
  const table = pagedata.tables[model.metaName]!
  const consumer = DataSet.fromJson({scenarioId: pagedata.scenarioId, tables: {
    [model.metaName]: {...table, modelBinding: {modelId: model.id, modelName: model.metaName},
      columns: model.fields.map(field => ({name: field.name, type: field.type, isPrimaryKey: field.primaryKey}))},
  }})
  try {
    const options = Object.keys(table.views).filter(key => key !== 'default')
    expect(options).toHaveLength(8)
    for (const key of options) {
      const view = consumer.getView(model.metaName, key)!
      runtime.bindModelView(view, model)
      const filter = view.filterExpression
      const typeid = filter && 'value' in filter ? filter.value : undefined
      expect(typeid).toEqual(expect.any(String))
      http.records[model.metaName] = [
        {rowid: 'B', typeid, ordIdx: 2, val: '2', txt: '同名'},
        {rowid: 'C', typeid, ordIdx: 1, val: '0', txt: '首项'},
        {rowid: 'A', typeid, ordIdx: 2, val: '1', txt: '同名'},
      ]
      await view.refresh()
      expect(view.loadingError).toBeNull()
      expect(JSON.stringify(http.reads.at(-1)?.data)).toContain(String(typeid))
      expect(view.rows.map(row => [row['rowid'], row['val'], row['txt']]), key).toEqual([
        ['C', '0', '首项'], ['A', '1', '同名'], ['B', '2', '同名'],
      ])
    }
  } finally { consumer.destroy() }
})

it('reads the current choices on re-entry and never treats a rejected refresh as valid old choices', async () => {
  const {dataSet, models, runtime, http} = fixture()
  dataSet.destroy()
  const model = models.find(item => item.metaName === '_Base_DictData')!
  const table = pagedata.tables[model.metaName]!
  const definition=models.find(item=>item.metaName==='_Base_DictType')!
  const definitions=pagedata.tables[definition.metaName]!
  const data = DataSet.fromJson({scenarioId:pagedata.scenarioId, tables:{
    [definition.metaName]:{...definitions,modelBinding:{modelId:definition.id,modelName:definition.metaName},
      columns:definition.fields.map(field=>({name:field.name,type:field.type,isPrimaryKey:field.primaryKey}))},
    [model.metaName]:{...table, modelBinding:{modelId:model.id,modelName:model.metaName},
      columns:model.fields.map(field=>({name:field.name,type:field.type,isPrimaryKey:field.primaryKey}))},
  }})
  const page = new PageRuntime({pageId:'navigation',scenarioIds:[pagedata.scenarioId],loadScenario:async () => data})
  try {
    const types=data.getView(definition.metaName,'optionDefinitions')!
    runtime.bindModelView(types,definition)
    const typeIds:string[]=[]
    for (const id of Object.keys(table.views).filter(id => id !== 'default')) {
      const view=data.getView(model.metaName,id)!
      runtime.bindModelView(view,model)
      const filter=view.filterExpression
      if(!filter || !('value' in filter) || typeof filter.value!=='string') throw Error('缺少原类型')
      typeIds.push(filter.value)
    }
    http.records[definition.metaName]=typeIds.map(rowid=>({rowid,AppId:'SHARED',dictionaryType:null,lingma_sys_is_delete:0}))
    await page.load()
    const context = {blueprintPageRuntime:shallowRef(page),projectId:computed(()=>'APP'),blueprintWorkspaceLoadRevision:ref(1)}
    const mode=buildDataViewKey(model.metaName,'NavigationType',pagedata.scenarioId)
    const desktop=buildDataViewKey(model.metaName,'DesktopStyle',pagedata.scenarioId)
    const load = () => refreshNavigationOptions(context,blueprintChoiceKeys)
    const first = data.getView(model.metaName,'NavigationType')!
    const filter = first.filterExpression
    const typeid = filter && 'value' in filter ? filter.value : undefined
    const entry = {rowid:'E', typeid, ordIdx:1, val:'0', txt:'旧选项'}
    // 同时刷新八个视图，每个请求只取得自己过滤的原类型。
    http.filterRows = (request,rows) => JSON.stringify(request.data).includes(String(typeid)) ? [...rows] : []
    http.records[model.metaName] = [entry]
    const before=await load()
    const reads=http.reads.filter(request=>JSON.stringify(request.data).includes('_Base_DictType'))
    expect(reads).toHaveLength(1)
    expect(reads[0]?.data).toMatchObject({Table:[{Filter:{Field:'rowid',Operator:'in',ValueFun:{Value:expect.arrayContaining(typeIds)}}}]})
    expect(types.rows).toHaveLength(0)
    expect(before.size).toBe(8)
    expect(before.get(mode)?.().kind).toBe('ready')
    expect(before.get(desktop)?.().kind).toBe('empty')
    expect(first.rows[0]?.['txt']).toBe('旧选项')
    http.records[model.metaName] = [entry,{...entry,rowid:'F',txt:'同值不同名'}]
    const duplicate=await load()
    expect(duplicate.get(mode)?.()).toMatchObject({kind:'unavailable',message:expect.stringContaining('字典原值重复')})
    expect(duplicate.get(desktop)?.().kind).toBe('empty')
    expect(before.get(mode)?.().kind).toBe('unavailable')
    http.records[model.metaName] = [{...entry,txt:'新选项'}]
    await load()
    expect(first.rows[0]?.['txt']).toBe('新选项')
    expect(first.rows[0]?.['val']).toBe('0')
    const failure = vi.spyOn(first,'requestRefresh').mockRejectedValueOnce(new Error('读取被拒绝'))
    const rejected=await load()
    expect(rejected.get(mode)?.()).toEqual({kind:'unavailable',message:'读取被拒绝'})
    expect(rejected.get(desktop)?.().kind).toBe('empty')
    failure.mockRestore()
    http.records[model.metaName] = []
    const empty=await load()
    expect(first.rows).toHaveLength(0)
    expect(empty.get(mode)?.().kind).toBe('empty')
    context.blueprintWorkspaceLoadRevision.value++
    expect(empty.get(mode)?.().kind).toBe('unavailable')
  } finally {page.dispose()}
})
