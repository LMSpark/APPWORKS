import {afterEach,expect,it} from 'vitest'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {DataSpaceRuntimeApi} from '../../../query/formal-owner/request/runtime-api'
import {DataSpaceQueryTable} from '../../../query/formal-owner/query/query-table'
import {DataSet} from '../../../dataset/dataset'
import {RequestState} from '../../../types'
import {withQueryView} from '../../../data-view/data-view-query-scope'
import {query} from '../../crud/validation/query-save.fixture'
import {collectDataSpaceQueryPages} from '../../../query/formal-owner/query/pagination'
const dataSets:DataSet[]=[]
afterEach(()=>dataSets.splice(0).forEach(dataSet=>dataSet.destroy()))
type Remote={rows:number;total:number;countReported:boolean;next?:boolean}
it.each([
  {value: false}, {value: true}, {value: ''}, {value: '  '}, {value: []}, {value: [1]},
  {value: '0x1'}, {value: '1e0'}, {value: -1}, {value: 0.5}, {value: '9007199254740992'},
])('does not accept $value as a reported count', ({value}) => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
  const result = table.applyResult({Result: {data: {Count: value, Items: []}}})
  expect(result.countReported).toBe(false)
  expect(result.total).toBe(0)
})

it.each([0, 1, '0', ' 12 '])('preserves reported decimal count %j', value => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
  const result = table.applyResult({Result: {data: {Items: [], PageInfo: {Total: value}}}})
  expect(result.countReported).toBe(true)
  expect(result.total).toBe(Number(value))
})

it.each([
  {hasNextPage: false, expected: false},
  {hasNextPage: true, expected: true},
  {hasNextPage: undefined, expected: undefined},
] as const)('reads hasNextPage only from the formal page container %j', ({hasNextPage, expected}) => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
  const data = {Items: [{rowid: 'ROW-1', hasNextPage: true}], Count: 1,
    ...(hasNextPage === undefined ? {} : {hasNextPage})}
  const result = table.applyResult({Result: {data, primaryKeyField: 'rowid'}})
  expect(result.nextPageAvailable).toBe(expected)
})

it('keeps a normal intermediate page and terminal page as one complete collection', async () => {
  const pages = [
    {rows: [{id: 'ROW-1'}], total: 2, nextPageAvailable: true},
    {rows: [{id: 'ROW-2'}], total: 2, nextPageAvailable: false},
  ]
  const result = await collectDataSpaceQueryPages(async ({index}) => {
    const page = pages[index - 1]
    if (!page) throw new RangeError('超出原查询范围')
    return page
  }, {
    pageSize: 1, maxRows: 2, key: row => row.id,
  })
  expect(result.rows.map(row => row.id)).toEqual(['ROW-1', 'ROW-2'])
  expect(result.total).toBe(2)
})

it('rejects a next page marker that contradicts the reported total', async () => {
  await expect(collectDataSpaceQueryPages(async () => ({
    rows: [{id: 'ROW-1'}], total: 1, nextPageAvailable: true,
  }), {pageSize: 1, maxRows: 1, key: row => row.id})).rejects.toThrow(/hasNextPage|total/)
})

function fixture(){
 const dataSet=DataSet.fromJson({scenarioId:'SPACE',tables:{Rows:{resourceType:'complete-test',resourceId:'complete-test',columns:[{name:'name',type:'string'}],views:{default:{pageSize:5}}}}});dataSets.push(dataSet)
 const view=dataSet.getView('Rows')!
 let remote:Remote={rows:0,total:0,countReported:true}
 let beforeRead: (() => Promise<void>) | undefined
 view.bindQueryExecutor({executeQuery:async()=>{
  const prepare = beforeRead
  beforeRead = undefined
  await prepare?.()
  const result={rows:Array.from({length:remote.rows},(_,index)=>({name:`row-${index}`})),total:remote.total,countReported:remote.countReported,
   resultPrimaryKey:'',assertIdentity:()=>undefined,rowKey:()=>undefined,
   fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),
   readFieldAccess:()=> 'visible' as const,addActionState:()=> 'hidden' as const,editActionState:()=> 'hidden' as const,
   deleteActionState:()=> 'hidden' as const,createChildActionState:()=> 'hidden' as const,viewActionState:()=> 'enabled' as const}
  if(remote.next!==undefined)Object.defineProperty(result,'nextPageAvailable',{value:remote.next,enumerable:true})
  return result
 }},{resource:{resourceType:'complete-test',resourceId:'complete-test'}})
 return {
  dataSet, view, table: dataSet.tables['Rows']!, remote: (value: Remote) => {remote = value},
  beforeNextRead: (prepare: () => Promise<void>) => {beforeRead = prepare},
 }
}
it.each([
 [{rows:0,total:0,countReported:true},undefined,true],
 [{rows:2,total:2,countReported:true,next:false},undefined,true],
 [{rows:2,total:2,countReported:true},2,true],
 [{rows:2,total:2,countReported:true},1,false],
 [{rows:2,total:2,countReported:false},undefined,false],
 [{rows:2,total:3,countReported:true},undefined,false],
 [{rows:2,total:2,countReported:true,next:true},undefined,false],
] as const)('checks reported count and pagination for a loaded result %j expect %s',async(remote,expected,complete)=>{
 const f=fixture();expect(f.view.isCompleteResult()).toBe(false)
 f.remote(remote);await f.view.refresh()
 expect(f.view.isCompleteResult(expected)).toBe(complete)
 if (expected === undefined) expect(f.view.isCompleteEditScope()).toBe(complete)
})

it('requires a fresh result after the query input changes', async () => {
 const {view} = fixture()
 await view.refresh()
 expect(view.isCompleteResult(0)).toBe(true)

 view.queryContext = {target: 'another-record'}
 expect(view.isCompleteResult(0)).toBe(false)
 expect(view.isCompleteEditScope()).toBe(false)

 await view.refresh()
 expect(view.isCompleteResult(0)).toBe(true)
})

it('rejects the previous result while a same-input refresh is in flight', async () => {
 const {view, beforeNextRead} = fixture()
 await view.refresh()
 expect(view.isCompleteResult(0)).toBe(true)

 let finishRead = (): void => undefined
 const started = new Promise<void>(resolve => {
  beforeNextRead(() => new Promise<void>(finish => {
   finishRead = finish
   resolve()
  }))
 })
 const refreshing = view.refresh()
 await started
 try {
  expect(view.isCompleteResult(0)).toBe(false)
  expect(view.isCompleteEditScope()).toBe(false)
 } finally {
  finishRead()
  await refreshing
 }
 expect(view.isCompleteResult(0)).toBe(true)
})

it('rejects the previous result after a failed refresh and accepts a successful retry', async () => {
 const {view, beforeNextRead} = fixture()
 await view.refresh()
 expect(view.isCompleteResult(0)).toBe(true)

 beforeNextRead(async () => {throw Error('query temporarily unavailable')})
 await expect(view.requestRefresh({defer: false})).resolves.toMatchObject({success: false})
 expect(view.isCompleteResult(0)).toBe(false)
 expect(view.isCompleteEditScope()).toBe(false)

 await view.refresh()
 expect(view.isCompleteResult(0)).toBe(true)
})

it('releases the one-off query view after success and failure without touching the source view',async()=>{
 const f=fixture();f.remote({rows:1,total:1,countReported:true});await f.view.refresh()
 const before=Object.keys(f.table.views)
 let probeId=''
 const read=await withQueryView(f.view,'probe',async probe=>{
  probeId=probe.viewId;expect(probeId).toMatch(/^probe_/u);expect(f.table.getView(probeId)).toBe(probe)
  await probe.refresh();return probe.isCompleteResult(1)
 })
 expect(read).toBe(true);expect(f.table.getView(probeId)).toBeUndefined();expect(Object.keys(f.table.views)).toEqual(before)
 await expect(withQueryView(f.view,'probe',probe=>{probeId=probe.viewId;throw Error('consumer failed')})).rejects.toThrow('consumer failed')
 expect(f.table.getView(probeId)).toBeUndefined();expect(Object.keys(f.table.views)).toEqual(before)
 expect(f.view.rows).toHaveLength(1)
})
it.each(['',' ','a@b'])('rejects invalid one-off query view name %j',async name=>{
 const f=fixture()
 await expect(withQueryView(f.view,name,()=>true)).rejects.toThrow('DATA_VIEW_QUERY_IDENTITY')
})

it('removes the query view registration when its DataSet is disposed first', async () => {
 const {dataSet, view, table} = fixture()
 let viewId = ''
 await expect(withQueryView(view, 'probe', probe => {
  viewId = probe.viewId
  dataSet.destroy()
  expect(probe.destroyed).toBe(true)
  throw Error('DataSet disposed')
 })).rejects.toThrow('DataSet disposed')
 expect(Object.keys(table.views)).not.toContain(viewId)
 expect(table.getView(view.viewId)).toBe(view)
})

it('keeps the replacement when a query view is removed and its name reused', async () => {
 const {view, table} = fixture()
 const replacement = await withQueryView(view, 'probe', probe => {
  table.destroyView(probe.viewId)
  return table.addView(probe.viewId)
 })
 expect(table.getView(replacement.viewId)).toBe(replacement)
 expect(replacement.destroyed).toBe(false)
})

it('rejects an explicit resource before reducing its identity to a formal model name', () => {
  const model = {scenarioId: 'SPACE', metaName: 'Rows'}
  const other = {...model, resource: {resourceType: 'service-query', resourceId: 'A'}}
  expect(() => new DataSpaceQueryTable(other)).toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  expect(new DataSpaceQueryTable(model).identity).toEqual(model)
})

it.each([
  {Code: [200]}, {code: 0, Code: 403}, {Type: 'success', type: 'error'},
  {Success: true, success: false}, {Status: null}, {success: 'false'},
])('rejects failed or malformed status %j before exposing result rows', status => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
  const page = {Items: [{id: 'K'}], Count: 1}
  expect(() => table.applyResult({...status, Result: {data: page}})).toThrow(/查询/)
  expect(() => table.applyResult({Code: 200, Result: {Data: {...status, ...page}}})).toThrow(/查询/)
  expect(() => table.applyResult({Result: {data: {Code: 0, data: {...status, ...page}}}})).toThrow(/查询/)
})

it('keeps status-like business fields inside rows and accepts equivalent success aliases', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
  const single = {rowid: 'K', Type: 'material', success: false}
  expect(table.applyResult({Result: {primaryKeyField: 'rowid', data: single}}).rows).toEqual([single])
  const row = {Code: 403, Status: 'closed', Type: 'error', success: false}
  expect(table.applyResult({Code: 0, status: '200', Type: null, Result: {data: {Items: [row]}}}).rows).toEqual([row])
})

it.each([true, false, undefined, null, 'false', 'true', '0', 1, 0, {}, [true]].map(raw => ({raw})))(
  'only takes explicit table add permission from the query envelope %j', ({raw}) => {
    const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Rows'})
    const snapshot = table.applyResult({Result: {primaryKeyField: 'id', allowAdd: raw,
      data: {Items: [{id: 'K', allowAdd: true}], Count: 1}}})
    expect(snapshot.allowAdd).toBe(raw === true)
    expect(snapshot.rows).toEqual([{id: 'K', allowAdd: true}])
  })

/** 实际模型绑定与 DataView 加载，区分数据库总数与逻辑视图的本页数量。 */
class PageHttp extends HttpClientBase {
  constructor(private readonly reply: Readonly<{Count: number; hasNextPage: boolean | null}>) {super()}
  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    if (request.url !== '/api/DataOperation/GetData') throw Error('未声明的查询入口')
    const row = {id: 'K', Total: 9, hasNextPage: true, lingma_sys_params: {r: [], e: []}}
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'id', allowAdd: false, data: {...this.reply, Items: [row]},
    }}}
  }
}

type PageCase = Readonly<{
  sourceType: '视图' | '表' | '数据库视图'
  page: number
  count: number
  more: boolean | null
}>

function sourcePage(input: PageCase) {
  const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {
    Items: {modelBinding: {modelId: 'M', modelName: 'Items'}, columns: [
      {name: 'id', type: 'string', isPrimaryKey: true},
    ], views: {default: {pageSize: 1}}},
  }})
  dataSets.push(dataSet)
  const view = dataSet.getView('Items')
  if (!view) throw Error('缺少正式查询视图')
  const http = new PageHttp({Count: input.count, hasNextPage: input.more})
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {}})})
  runtime.bindModelView(view, {
    id: 'M', metaName: 'Items', name: 'Items', sourceType: input.sourceType, sourceName: 'Items', sourceId: 'S',
    primaryKey: 'id', businessMain: false, raw: {}, fields: [{
      id: 'F', modelId: 'M', name: 'id', canonicalName: 'id', primaryKey: true, type: 'varchar', computed: false,
      output: true, order: 0, orderType: '', description: '正式键', raw: {},
    }],
  })
  return {view, load: (allPages = false) => view.loadFromServer({page: input.page, pageSize: 1, allPages})}
}

it.each([1, 2])('逻辑视图第 %s 页的 Count 不是总数', async page => {
  const {view, load} = sourcePage({sourceType: '视图', page, count: 1, more: page === 1})
  await load()
  expect(view.rows).toHaveLength(1)
  expect.soft(view.isCompleteResult(1)).toBe(false)
  expect.soft(view.countReported).toBe(false)
  expect.soft(view.nextPageAvailable).toBe(page === 1)
})

it.each(['表', '数据库视图'] as const)('%s 使用服务总数核对首尾页', async sourceType => {
  for (const page of [1, 2]) {
    const {view, load} = sourcePage({sourceType, page, count: 2, more: page === 1})
    await load()
    expect(view.total).toBe(2)
    expect(view.countReported).toBe(true)
    expect(view.isCompleteResult(1)).toBe(false)
  }
  const conflict = sourcePage({sourceType, page: 1, count: 1, more: true})
  await expect(conflict.load()).rejects.toThrow()
  expect(conflict.view.isCompleteResult(1)).toBe(false)
})

it('全量读取不能将仍有下一页的单页视作完整结果', async () => {
  const {view, load} = sourcePage({sourceType: '视图', page: 1, count: 1, more: true})
  await expect(load(true)).rejects.toThrow()
  expect(view.isCompleteResult(1)).toBe(false)
})

it('直出业务行中的 Total 和 hasNextPage 不参与分页判定', () => {
  const row = {id: 'K', Total: 1, hasNextPage: true}
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const result = table.applyResult({Result: {primaryKeyField: 'id', data: row}})
  expect(result.rows).toEqual([row])
  expect(result.countReported).toBe(false)
})

it.each(['表', '数据库视图'] as const)('%s 第二页不能以没有下一页标志的错误总数确认唯一', async sourceType => {
  const valid = sourcePage({sourceType, page: 2, count: 2, more: null})
  await valid.load()
  expect(valid.view.countReported).toBe(true)
  expect(valid.view.isCompleteResult(1)).toBe(false)
  const invalid = sourcePage({sourceType, page: 2, count: 1, more: null})
  await expect(invalid.load()).rejects.toThrow()
  expect(invalid.view.isCompleteResult(1)).toBe(false)
})

it('逻辑视图第二页漏传下一页标志不得签发唯一证明', async () => {
  const slice = sourcePage({sourceType: '视图', page: 2, count: 1, more: null})
  await expect(slice.load()).rejects.toThrow()
  expect(slice.view.isCompleteResult(1)).toBe(false)
})

it.each([
  {Code: 200, PageInfo: {Total: 2}},
  {Code: 200, Count: 'bad'},
])('读取嵌套外壳时保留分页约束 %j', metadata => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const page = {Items: [{id: 'K'}], Count: 1}
  expect(() => table.applyResult({Result: {data: {...metadata, data: page}}})).toThrow()
  expect(() => table.applyResult({...metadata, Result: {data: page}})).toThrow()
})

it.each([
  {Count: 1, Total: 2}, {Count: 1, PageInfo: {Total: 'bad'}},
  {Count: 1, hasNextPage: 'false'}, {Count: 1, hasNextPage: false, Page: {hasNextPage: true}},
])('拒绝相互矛盾或格式无效的分页凭据 %j', meta => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  expect(() => table.applyResult({Result: {data: {...meta, Items: [{id: 'K'}]}}})).toThrow()
})

it('业务行中的类型和总数不能被解析成控制字段', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const row = {id: 'K', Type: 'business', Total: 8, hasNextPage: true, success: false}
  const result = table.applyResult({Result: {primaryKeyField: 'id', data: row}})
  expect(result.rows).toEqual([row])
  expect(result.countReported).toBe(false)
})

it('正式单页只按完整且只读的原查询范围解码', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const result = {Result: {data: {Items: [{id: 'K'}], Count: 1, hasNextPage: false}}}
  const response = table.applyResult(result, {page: {index: 1, size: 1}, mode: 'single'})
  expect(response.countReported).toBe(true)
  if (false) {
    // @ts-expect-error 缺少原页码，不能核对偏移量
    table.applyResult(result, {page: {size: 1}, mode: 'single'})
    // @ts-expect-error 页大小不能从字符串推断
    table.applyResult(result, {page: {index: 1, size: '1'}, mode: 'all'})
    // @ts-expect-error 全量和单页只能选一个
    table.applyResult(result, {page: {index: 1, size: 1}, mode: ['all', 'single']})
    // @ts-expect-error 回执不能自行补齐总数
    response.countReported = true
  }
})

it('外壳仍有后页时只保留续页事实，不签发总数', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const page = {Items: [{id: 'K'}], Count: 1}
  const meta = {Code: 200, hasNextPage: true}
  for (const result of [{Result: {data: {...meta, data: page}}}, {...meta, Result: {data: page}}]) {
    expect(table.applyResult(result)).toMatchObject({countReported: false, nextPageAvailable: true})
  }
})

it('明确还有下一页但缺总数时不能签发完整集', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  expect(() => table.applyResult({Result: {data: {Items: [{id: 'K'}], hasNextPage: true}}})).toThrow()
})

it('未传页码时允许部分末页，不凭行数反推首末页相同', () => {
  const table = new DataSpaceQueryTable({scenarioId: 'SPACE', metaName: 'Items'})
  const result = table.applyResult({Result: {data: {Items: [{id: 'K'}], Count: 2, hasNextPage: false}}})
  expect(result.countReported).toBe(true)
  expect(result.total).toBe(2)
  expect(result.rows).toHaveLength(1)
})

function draftScope(reported: number) {
 const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {
  Items: {modelBinding: {modelId: 'I', modelName: 'Items'}, columns: [
   {name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'},
  ], views: {default: {commitMode: 'staged'}}},
 }})
 dataSets.push(dataSet)
 const view = dataSet.getView('Items')!
 view.bindQueryExecutor({
  executeQuery: async () => ({...query('Items', [{id: '1', title: 'stored'}]), countReported: true, total: reported}),
  save: async () => { throw Error('unexpected save') },
 })
 return view
}

it('does not allow an added draft to fill the gap in a partial original query', async () => {
 const view = draftScope(2)
 await view.refresh()
 expect(view.rows).toHaveLength(1)
 expect(view.isCompleteResult()).toBe(false)
 await view.addRow({title: 'unsaved'})
 expect(view.rows).toHaveLength(2)
 expect(view.total).toBe(2)
 expect(view.isCompleteResult()).toBe(false)
 expect(view.isCompleteEditScope()).toBe(false)
 expect(view.isCompleteEditScope('query-or-local')).toBe(false)
 expect(view.captureReadRow(view.rows[0]!, ['title'])).not.toThrow()
})

it('keeps a complete edit scope distinct from an original result even for a replacement at equal count', async () => {
 const view = draftScope(1)
 await view.refresh()
 expect(view.isCompleteResult(1)).toBe(true)
 await view.removeRow('1')
 expect(view.rows).toHaveLength(0)
 expect(view.isCompleteEditScope()).toBe(true)
 expect(view.isCompleteResult()).toBe(false)
 await view.addRow({title: 'replacement'})
 expect(view.rows).toHaveLength(1)
 expect(view.isCompleteEditScope()).toBe(true)
 expect(view.isCompleteResult(1)).toBe(false)
 view.discardPendingChanges()
 expect(view.isCompleteResult(1)).toBe(true)
 await view.addRow({title: 'another'})
 expect(view.isCompleteEditScope()).toBe(true)
 expect(view.isCompleteResult()).toBe(false)
})

it('requires explicit local configuration for graph projection and never treats it as a server result', () => {
 const dataSet = DataSet.fromJson({scenarioId: 'LOCAL', tables: {
  Graph: {resourceType: 'static-data', columns: [{name: 'name', type: 'string'}], views: {default: {rows: [{name: 'A'}]}}},
 }})
 dataSets.push(dataSet)
 const view = dataSet.getView('Graph')!
 view.requestState = RequestState.Loaded
 view.total = 1
 expect(view.isCompleteResult()).toBe(false)
 expect(view.isCompleteEditScope()).toBe(false)
 expect(view.isCompleteEditScope('query-or-local')).toBe(true)
 view.total = 2
 expect(view.isCompleteEditScope('query-or-local')).toBe(false)
})
