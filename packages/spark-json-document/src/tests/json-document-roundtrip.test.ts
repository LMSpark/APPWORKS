import {expect,it} from 'vitest'
import {
  applyAutoPopulatePatches,buildTreeModel,buildValueTree,exportJsonDocument,exportJsonValue,normalizeJsonDocument,parseJsonDocument,parseJsonValue,renameNodeKey,
  restoreJsonDocumentFromFlat,rootOf,serializeJsonDocument,updateNodeValue,type JsonTreeNode,
} from '../index'

const raw = '{"version":1,"title":"old","__proto__":{"enabled":false},"extras":[{"__proto__":0,"":null,"a.b":[],"0":{}}]}'

it('保留服务大整数原文，不改引号内数字、普通数字及精度拒绝规则',()=>{
  const input='{"id":9007199254740993,"n":7,"list":[-9007199254740993,"1234567890123456789",9007199254740992]}'
  const options={unsafeInteger:'string'} as const
  expect(()=>parseJsonValue(input)).toThrow(/精度/)
  expect(parseJsonValue(input,options)).toEqual({id:'9007199254740993',n:7,list:['-9007199254740993','1234567890123456789','9007199254740992']})
  for(const text of ['{"id":9007199254740993,"id":1}', '[0.10000000000000001]', '[09007199254740993]']){
    expect(()=>parseJsonValue(text,options)).toThrow()
  }
})

it('preserves unedited historical fields in tree and flattened document round trips',()=>{
  const model = buildTreeModel(parseJsonDocument(raw))
  const title = Array.from(model.values()).find(row=>row.segment==='title')!
  const changed = updateNodeValue(model,title.id,'new').model
  const root = rootOf(changed)
  const rows = Array.from(changed.values()).filter(row=>row.id!==root)
    .map(row=>row.parentId===root ? {...row,parentId:null} : row)
  const expected = JSON.parse(raw.replace('"old"','"new"'))
  expect(JSON.parse(serializeJsonDocument(exportJsonDocument(changed)))).toStrictEqual(expected)
  expect(restoreJsonDocumentFromFlat({rootType:'object',rows})).toStrictEqual(expected)
  expect(exportJsonDocument(model)).toStrictEqual(JSON.parse(raw))
})

it('only fills missing own fields and does not share inserted defaults between documents',()=>{
  const first = {version:1,options:{enabled:false,limit:0,note:null}}
  const second = {}
  const patch = {targetPath:[],entries:{version:2,options:{enabled:true,limit:10,note:'new',extra:[1]},toString:'label'}}
  expect(applyAutoPopulatePatches(first,[patch])).toBe(true)
  expect(first).toStrictEqual({version:1,options:{enabled:false,limit:0,note:null,extra:[1]},toString:'label'})
  patch.entries.options.extra.push(2)
  expect(applyAutoPopulatePatches(second,[patch])).toBe(true)
  patch.entries.options.extra.push(3)
  expect(first.options).toMatchObject({extra:[1]})
  expect(second).toMatchObject({options:{extra:[1,2]}})
  expect(applyAutoPopulatePatches(first,[patch])).toBe(false)
})

it('reserves a name only for an actual sibling',()=>{
  const model=buildTreeModel({name:'older',other:'newer'})
  const row=Array.from(model.values()).find(item=>item.segment==='name')!
  const renamed=renameNodeKey({model,uid:row.id,nextKeyInput:'constructor'}).model
  expect(exportJsonDocument(renamed)).toStrictEqual({constructor:'older',other:'newer'})
  const other=Array.from(renamed.values()).find(item=>item.segment==='other')!
  const unique=renameNodeKey({model:renamed,uid:other.id,nextKeyInput:'constructor'}).model
  expect(exportJsonDocument(unique)).toStrictEqual({constructor:'older',constructor1:'newer'})
})

it('rejects an incompatible default before applying any part of the patch set',()=>{
  const doc={version:1,options:{}}
  expect(()=>applyAutoPopulatePatches(doc,[
    {targetPath:[],entries:{label:'new'}},
    {targetPath:['options'],entries:{limit:Infinity}},
  ])).toThrow(/limit/)
  expect(doc).toStrictEqual({version:1,options:{}})
})

it('rejects ambiguous or unreachable rows instead of dropping historical content',()=>{
  const row={id:'a',parentId:null,type:'number',value:0,order:0,segment:'limit'} as const
  const restore=(next:Partial<JsonTreeNode>)=>restoreJsonDocumentFromFlat({
    rootType:'object',rows:[row,{...row,id:'b',order:1,...next}],
  })
  expect(()=>restore({})).toThrow(/limit/)
  expect(()=>restore({id:'a',segment:'other'})).toThrow(/duplicate.*a/)
  expect(()=>restore({parentId:'b',type:'object',value:null})).toThrow(/unreachable.*b/)
  expect(()=>restore({parentId:'a'})).toThrow(/parent.*a/)
  expect(restoreJsonDocumentFromFlat({rootType:'array',rows:[{...row,segment:0}]})).toStrictEqual([0])
})

it.each([Infinity,-Infinity,NaN])('rejects %s before construction or editing can turn it into null', value => {
  const model = buildTreeModel({limit:0})
  const limit = Array.from(model.values()).find(row=>row.segment==='limit')!
  expect(()=>buildTreeModel({limits:[value]})).toThrow(/finite/)
  expect(()=>updateNodeValue(model,limit.id,value)).toThrow(/finite/)
  expect(()=>updateNodeValue(model,limit.id,{values:[value]})).toThrow(/finite/)
  expect(exportJsonDocument(model)).toStrictEqual({limit:0})
})

it.each([null,false,'0',Infinity,NaN])('rejects incompatible numeric rows in both document formats (%s)', value => {
  const model = new Map(buildTreeModel({limit:0}))
  const limit = Array.from(model.values()).find(row=>row.segment==='limit')!
  const invalid = {...limit,value}
  model.set(limit.id,invalid)
  expect(()=>exportJsonDocument(model)).toThrow(limit.id)
  expect(()=>restoreJsonDocumentFromFlat({rootType:'object',rows:[{...invalid,parentId:null}]})).toThrow(limit.id)
})

it.each(['duplicate','second-root','missing-parent','cycle','scalar-parent','wrong-id'])('refuses lossy tree export (%s)', mode => {
  const original = buildTreeModel({version:1,items:[0,false,null]})
  const model = new Map(original)
  const root = rootOf(model)
  const version = [...model.values()].find(row=>row.segment==='version')
  if (!version) throw new Error('missing original version')
  const id = 'legacy-row'
  const parentId = mode==='second-root' ? null : mode==='missing-parent' ? 'absent' :
    mode==='cycle' ? id : mode==='scalar-parent' ? version.id : root
  model.set(id,{...version,id:mode==='wrong-id' ? version.id : id,parentId,
    segment:mode==='duplicate' ? 'version' : 'extra',order:3,value:2})
  expect(()=>exportJsonDocument(model)).toThrow(/legacy-row|absent|scalar parent/)
  expect(exportJsonDocument(original)).toStrictEqual({version:1,items:[0,false,null]})
})

it('keeps a scalar root only when it is the entire tree',()=>{
  const model = new Map(buildValueTree(false))
  expect(exportJsonValue(model)).toBe(false)
  model.set('legacy-child',{id:'legacy-child',parentId:rootOf(model),segment:'old',value:0,type:'number',order:0})
  expect(()=>exportJsonValue(model)).toThrow(/legacy-child|scalar parent/)
})

it.each([Infinity, -Infinity, NaN])('refuses to serialize %s as a valid null and reports the exact field', value => {
  const source = {'a.b': [{limit: value, enabled: false}]}
  expect(() => serializeJsonDocument(source)).toThrow('$["a.b"][0].limit')
  expect(source['a.b'][0]?.limit).toBe(value)
  expect(() => parseJsonDocument('{"a.b":[{"limit":1e400}]}')).toThrow('$["a.b"][0].limit')
})

it('数值溢出先报告无效字段路径，长编号选项只作用于有限整数', () => {
  const raw = '{"id":9007199254740993,"args":[1e999]}'
  expect(() => parseJsonValue(raw)).toThrow('JSON 值无效，位置 $.args[0]')
  expect(() => parseJsonValue(raw, {unsafeInteger:'string'})).toThrow('JSON 值无效，位置 $.args[0]')
})

it('serializes the checked values once and never fills an array hole with null', () => {
  const missing = new Array<number>(2)
  missing[0] = 0
  expect(() => serializeJsonDocument({limits: missing})).toThrow('$.limits[1]')
  let reads = 0
  const doc = {get limits() {return [++reads === 1 ? 0 : Infinity, false, null]}}
  expect(serializeJsonDocument(doc)).toBe('{\n  "limits": [\n    0,\n    false,\n    null\n  ]\n}\n')
  expect(reads).toBe(1)
})

it.each(['9007199254740993','0.1234567890123456789','-1e-500'])('refuses to silently rewrite the number %s', rawNumber => {
  expect(() => parseJsonDocument(`{"ref":${rawNumber}}`)).toThrow('精度')
  expect(() => parseJsonValue(rawNumber)).toThrow('精度')
})

it('retains numeric-looking strings, exact exponents and decimal padding', () => {
  const input = String.raw`{"code":"\"9007199254740993","n":[1.2300,0.000,1.23e2,1e-7,1e+21,9007199254740992]}`
  expect(parseJsonDocument(input)).toEqual({code:'"9007199254740993',n:[1.23,0,123,1e-7,1e21,9007199254740992]})
})

it('rejects native dates and maps before they can replace a stored member with an empty object', () => {
  expect(() => normalizeJsonDocument({policy:[new Date(0)]})).toThrow('$.policy[0]')
  expect(() => normalizeJsonDocument({policy:new Map()})).toThrow('$.policy')
})

it.each([
  '{"active":false,"active":true}',
  '[{"limits":{"":0,"":0}}]',
  '{"old":[{"id":1}],"\\u006fld"\n :null}',
  '{"\\uD83D\\uDE00":false,"😀":true}',
  '{"a\\"b":null,"a\\u0022b":0}',
])('refuses duplicate fields at their second source position in %s', text => {
  const offset = text.lastIndexOf(',"') + 1
  for (const parse of [parseJsonDocument,parseJsonValue]) {
    expect(() => parse(text)).toThrow(`字段重复，字符偏移 ${offset}`)
  }
})

it('scopes names to one object and ignores punctuation and field-like content in strings', () => {
  const original = {id:0,items:[{id:1},{id:2}],note:'} "id": "id": {',Id:3,'a\\b':4}
  expect(parseJsonDocument(JSON.stringify(original))).toStrictEqual(original)
})
