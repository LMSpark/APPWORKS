import { describe, expect, it, vi } from 'vitest'

import {
  createAiApiScriptContext,
  executeAiApiAction,
  executeAiNativeScript,
} from '../../agent/native-runtime'
import { paramsSchema, type JsonParams } from '@spark-appworks/spark-json-document'
import type { AiApiObjectMetadata } from '../../class-model'

type ScriptCallableForTest = (...args: readonly unknown[]) => unknown

it('reports an awaited result API rejection without an unhandled cache branch', async () => {
  const childApi: AiApiObjectMetadata = {kind: 'child-result', name: 'Child', description: 'Result child', actions: [{
    name: 'read', methodName: 'read', description: 'Read child', takesContext: false, paramsSchema: paramsSchema({}),
  }]}
  const api: AiApiObjectMetadata = {kind: 'failing-root', name: 'Root', description: 'Root with failing action', actions: [{
    name: 'open', methodName: 'open', description: 'Open child', takesContext: false,
    paramsSchema: paramsSchema({}), resultApis: [{resultPath: [], api: childApi}],
  }]}
  const result = await executeAiNativeScript({
    instance: {open: async () => {throw new Error('option query failed')}},
    metadata: {schemaVersion: 1, rootApi: api}, script: 'await this.open(); return true;',
  })
  expect(result).toMatchObject({ok: false, checks: expect.arrayContaining([
    expect.objectContaining({message: expect.stringContaining('option query failed')}),
  ])})
  await new Promise(resolve => setTimeout(resolve, 0))
})

const configPageApi: AiApiObjectMetadata = {
  kind: 'config-page',
  name: 'Config Page',
  description: 'test',
  actions: [
    {
      name: 'setFileText',
      methodName: 'setFileText',
      description: 'write file',
      paramsSchema: paramsSchema({
        name: { type: 'string' },
        text: { type: 'string' },
      }, ['name', 'text']),
      takesContext: false,
    },
    {
      name: 'getFileText',
      methodName: 'getFileText',
      description: 'read file',
      paramsSchema: paramsSchema({
        name: { type: 'string' },
      }, ['name']),
      takesContext: false,
    },
    {
      name: 'editDataSet',
      methodName: 'editDataSet',
      description: 'mutate dataset',
      paramsSchema: paramsSchema({ run: true }, ['run']),
      takesContext: false,
      resultApis: [{
        resultPath: [],
        api: {
          kind: 'dataset',
          name: 'DataSet',
          description: 'dataset',
          actions: [{
            name: 'createTable',
            methodName: 'createTable',
            description: 'create table',
            paramsSchema: paramsSchema({
              options: {
                type: 'object',
                properties: {
                  tableName: { type: 'string' },
                  columns: { type: 'array' },
                },
                required: ['tableName', 'columns'],
              },
            }, ['options']),
            takesContext: false,
          }],
        },
      }],
    },
  ],
}

const projectApi: AiApiObjectMetadata = {
  kind: 'project',
  name: 'Project',
  description: 'test',
  actions: [{
    name: 'openPageDesign',
    methodName: 'openPageDesign',
    description: 'open page',
    paramsSchema: paramsSchema({ pageId: { type: 'string' } }, ['pageId']),
    takesContext: false,
    resultApis: [{ resultPath: [], api: configPageApi }],
  }],
}

describe('createAiApiScriptContext', () => {
  it('coalesces mutator callback into { run } for nested config-page actions', async () => {
    const editDataSet = vi.fn(async (run: (tool: { tag: string }) => void) => {
      run({ tag: 'dataset' })
    })
    const rawPage = { editDataSet }
    const openPageDesign = vi.fn(() => rawPage)
    const project = { openPageDesign }
    const ctx = { segments: [] as const }
    const scriptContext = createAiApiScriptContext({ instance: project, api: projectApi, ctx })
    const openPage = readScriptContextCallable(scriptContext, 'openPageDesign')
    const page = await openPage({ pageId: 'leave-page' })
    expect(page).not.toBe(rawPage)
    const editDataSetOnPage = readScriptObjectCallable(page, 'editDataSet')
    const mutator = vi.fn()
    await editDataSetOnPage(mutator)
    expect(openPageDesign).toHaveBeenCalledWith('leave-page')
    expect(editDataSet).toHaveBeenCalledOnce()
    expect(typeof editDataSet.mock.calls[0]?.[0]).toBe('function')
    expect(mutator).toHaveBeenCalledWith({ tag: 'dataset' })
  })

  it('wraps native object and positional arguments to generated paramsSchema names', async () => {
    const createTable = vi.fn()
    const editDataSet = vi.fn(async (run: (tool: { createTable: typeof createTable }) => void) => {
      run({ createTable })
    })
    const setFileText = vi.fn()
    const getFileText = vi.fn(() => 'export default {}')
    const rawPage = { editDataSet, setFileText, getFileText }
    const project = { openPageDesign: vi.fn(() => rawPage) }
    const scriptContext = createAiApiScriptContext({
      instance: project,
      api: projectApi,
      ctx: { segments: [] },
    })
    const openPage = readScriptContextCallable(scriptContext, 'openPageDesign')
    const page = await openPage({ pageId: 'orders-page' })

    await readScriptObjectCallable(page, 'editDataSet')(async (ds: { createTable: ScriptCallableForTest }) => {
      ds.createTable({
        tableName: 'orders',
        columns: [],
      })
    })
    readScriptObjectCallable(page, 'setFileText')('script.js', 'export default {}')
    const script = readScriptObjectCallable(page, 'getFileText')('script.js')

    expect(createTable).toHaveBeenCalledWith({
      tableName: 'orders',
      columns: [],
    })
    expect(setFileText).toHaveBeenCalledWith('script.js', 'export default {}')
    expect(getFileText).toHaveBeenCalledWith('script.js')
    expect(script).toBe('export default {}')
  })

  it('rejects mistaken createTable args passed to editDataSet via script proxy', async () => {
    const editDataSet = vi.fn(async () => undefined)
    const rawPage = { editDataSet }
    const scriptContext = createAiApiScriptContext({
      instance: { openPageDesign: vi.fn(() => rawPage) },
      api: projectApi,
      ctx: { segments: [] },
    })
    const openPage = readScriptContextCallable(scriptContext, 'openPageDesign')
    const page = await openPage({ pageId: 'leave-page' })
    await expect(async () => readScriptObjectCallable(page, 'editDataSet')({
      tableName: 'LeaveRequest',
      columns: [],
    })).rejects.toThrow()
    expect(editDataSet).not.toHaveBeenCalled()
  })
})

describe('executeAiApiAction', () => {
  it('accepts direct callback when paramsSchema requires run', async () => {
    const editDataSet = vi.fn(async () => undefined)
    const action = readConfigPageAction('editDataSet')
    const result = await executeAiApiAction({
      target: { editDataSet },
      action,
      args: () => undefined,
      ctx: { segments: [] },
    })
    expect(result.ok).toBe(true)
    expect(editDataSet).toHaveBeenCalledOnce()
  })

  it('unwraps { run } object for mutator methods', async () => {
    const editDataSet = vi.fn(async () => undefined)
    const action = readConfigPageAction('editDataSet')
    const mutator = vi.fn()
    const result = await executeAiApiAction({
      target: { editDataSet },
      action,
      args: testJsonParams({ run: mutator }),
      ctx: { segments: [] },
    })
    expect(result.ok).toBe(true)
    expect(editDataSet).toHaveBeenCalledWith(mutator)
  })

  it('rejects non-function run before calling mutator method', async () => {
    const editDataSet = vi.fn(async () => undefined)
    const action = readConfigPageAction('editDataSet')
    const result = await executeAiApiAction({
      target: { editDataSet },
      action,
      args: testJsonParams({ run: { tableName: 'LeaveRequest' } }),
      ctx: { segments: [] },
    })
    expect(result.ok).toBe(false)
    expect(editDataSet).not.toHaveBeenCalled()
  })
})

describe('executeAiNativeScript', () => {
  it('runs script directly from DTS ClassModel without AiAgentHost', async () => {
    const createTable = vi.fn()
    const editDataSet = vi.fn(async (run: (tool: { createTable: typeof createTable }) => void) => {
      run({ createTable })
    })
    const rawPage = {
      editDataSet,
      getFileText: vi.fn((name: string) => name === 'script.js' ? 'export default {}' : '{}'),
    }
    const project = { openPageDesign: vi.fn(() => rawPage) }

    const result = await executeAiNativeScript({
      instance: project,
      metadata: { schemaVersion: 1, rootApi: projectApi },
      script: [
        'const page = await this.openPageDesign({ pageId: "orders-page" })',
        'await page.editDataSet(async (ds) => {',
        '  ds.createTable({ tableName: "orders", columns: [] })',
        '})',
        'return { script: page.getFileText("script.js") }',
      ].join('\n'),
    })

    expect(result.ok).toBe(true)
    expect(project.openPageDesign).toHaveBeenCalledWith('orders-page')
    expect(createTable).toHaveBeenCalledWith({
      tableName: 'orders',
      columns: [],
    })
    expect(result.data).toEqual({ script: 'export default {}' })
  })

  it('uses generated schemaDefs while validating nested native API calls', async () => {
    const metadataWithSchemaRef = {
      schemaVersion: 1,
      rootApi: {
        ...projectApi,
        actions: [{
          ...projectApi.actions[0]!,
          resultApis: [{
            resultPath: [],
            api: {
              ...configPageApi,
              actions: [{
                ...configPageApi.actions[2]!,
                resultApis: [{
                  resultPath: [],
                  api: {
                    kind: 'dataset',
                    name: 'DataSet',
                    description: 'dataset',
                    actions: [{
                      name: 'createTable',
                      methodName: 'createTable',
                      description: 'create table',
                      paramsSchema: paramsSchema({
                        options: { $ref: '#/$defs/TableOptions' },
                      }, ['options']),
                      takesContext: false,
                    }],
                  },
                }],
              }],
            },
          }],
        }],
      },
    } as const
    const createTable = vi.fn()
    const editDataSet = vi.fn(async (run: (tool: { createTable: typeof createTable }) => void) => {
      run({ createTable })
    })
    const project = { openPageDesign: vi.fn(() => ({ editDataSet })) }

    const result = await executeAiNativeScript({
      instance: project,
      metadata: metadataWithSchemaRef,
      schemaDefs: {
        TableOptions: {
          type: 'object',
          properties: {
            tableName: { type: 'string' },
            columns: { type: 'array' },
          },
          required: ['tableName', 'columns'],
          additionalProperties: false,
        },
      },
      script: [
        'const page = await this.openPageDesign({ pageId: "orders-page" })',
        'await page.editDataSet(async (ds) => ds.createTable({ tableName: "orders", columns: [] }))',
        'return { ok: true }',
      ].join('\n'),
    })

    expect(result.ok).toBe(true)
    expect(createTable).toHaveBeenCalledWith({
      tableName: 'orders',
      columns: [],
    })
  })
})

function readConfigPageAction(name: string) {
  const action = configPageApi.actions.find(candidate => candidate.name === name)
  if (action === undefined) throw new Error(`missing test action ${name}`)
  return action
}

function readScriptContextCallable(
  context: Readonly<Record<string, unknown>>,
  name: string,
): ScriptCallableForTest {
  const fn = context[name]
  if (!isScriptCallable(fn)) {
    throw new Error(`${name} is not callable in script context`)
  }
  return fn
}

function readScriptObjectCallable(value: unknown, name: string): ScriptCallableForTest {
  if (!isRecord(value)) {
    throw new Error('expected script proxy object')
  }
  return readScriptContextCallable(value, name)
}

function isScriptCallable(value: unknown): value is ScriptCallableForTest {
  return typeof value === 'function'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function testJsonParams(record: Record<string, unknown>): JsonParams {
  return isJsonParams(record) ? record : {}
}

function isJsonParams(value: unknown): value is JsonParams {
  return isRecord(value)
}

it('keeps native action definitions scoped to the current document and reports missing references', async () => {
  const apply = vi.fn()
  const action = {name:'apply',methodName:'apply',takesContext:false,description:'Apply',
    paramsSchema:{$id:'https://schema.example.invalid/Apply',...paramsSchema({limit:{$ref:'#/$defs/Limit'}},['limit'])}}
  const invoke = (type?:'number'|'boolean') => executeAiApiAction({
    target:{apply},action,args:{limit:0},ctx:{segments:[]},
    validateOptions:type ? {schemaDefs:{Limit:{type}}} : {},
  })
  expect((await invoke('number')).ok).toBe(true)
  const mismatch = await invoke('boolean')
  expect(mismatch.ok).toBe(false)
  expect(mismatch.checks?.[0]?.message).toContain('$.limit')
  const missing = await invoke()
  expect(missing.ok).toBe(false)
  expect(missing.checks?.[0]?.message).toContain('$.properties.limit.$ref')
  expect(apply).toHaveBeenCalledOnce()
})

it('locates an invalid nested configuration before dispatching a corrected native action', async () => {
  const apply = vi.fn()
  const action = {name:'apply',methodName:'apply',description:'Apply',takesContext:false,
    paramsSchema:paramsSchema({rows:{type:'array',items:{type:'object',properties:{
      '0':{type:'object',properties:{'limit.value':{type:'number'}},required:['limit.value']},
      enabled:{type:'boolean'},note:{type:['null','string']},
    },required:['0','enabled','note']}}},['rows'])}
  const invoke = (limit:number|boolean) => executeAiApiAction({
    target:{apply},action,ctx:{segments:[]},args:{rows:[{'0':{'limit.value':limit},enabled:false,note:null}]},
  })
  const invalid = await invoke(false)
  expect(invalid.ok).toBe(false)
  expect(invalid.checks?.[0]?.message).toContain('$.rows[0]["0"]["limit.value"]')
  expect(apply).not.toHaveBeenCalled()
  expect((await invoke(0)).ok).toBe(true)
  expect(apply).toHaveBeenCalledOnce()
  expect(apply).toHaveBeenCalledWith([{'0':{'limit.value':0},enabled:false,note:null}])
})

it('dispatches only values accepted by the current anonymous action declaration', async () => {
  const apply = vi.fn()
  const action = {name:'apply',methodName:'apply',description:'Apply',takesContext:false,
    paramsSchema:paramsSchema({limit:{type:'number'}},['limit'])}
  const invoke = (limit:number|boolean) => executeAiApiAction({target:{apply},action,args:{limit},ctx:{segments:[]}})
  expect((await invoke(0)).ok).toBe(true)
  Object.assign(action.paramsSchema,{properties:{limit:{type:'boolean'}}})
  expect((await invoke(0)).ok).toBe(false)
  expect((await invoke(false)).ok).toBe(true)
  Object.assign(action.paramsSchema,{properties:{limit:{$ref:'#/$defs/Missing'}}})
  const missing = await invoke(false)
  expect(missing.ok).toBe(false)
  expect(missing.checks?.[0]?.message).toContain('$.properties.limit.$ref')
  expect(apply.mock.calls).toEqual([[0],[false]])
})

it('blocks non-finite action arguments before dispatch and preserves explicit null and zero', async () => {
  const apply = vi.fn()
  const action = {name:'apply',methodName:'apply',description:'Apply',takesContext:false,
    paramsSchema:paramsSchema({limits:{type:'array',items:{type:['number','null']}}},['limits'])}
  const invoke = (value:number|null) => executeAiApiAction({target:{apply},action,args:{limits:[0,value]},ctx:{segments:[]}})
  for (const value of [NaN,Infinity,-Infinity]) {
    const result = await invoke(value)
    expect(result.ok).toBe(false)
    expect(result.checks?.[0]?.message).toContain('$.limits[1]')
  }
  expect(apply).not.toHaveBeenCalled()
  expect((await invoke(null)).ok).toBe(true)
  expect(apply).toHaveBeenCalledExactlyOnceWith([0,null])
})

it.each([true,false])('projects only supplied JSON fields when the name matches a built-in (required=%s)', async required => {
  const apply = vi.fn()
  const key = 'constructor'
  const action = {name:'apply',methodName:'apply',description:'Apply',takesContext:false,
    paramsSchema:paramsSchema({limit:{type:'number'},[key]:true},required ? ['limit',key] : ['limit'])}
  const invoke = (args:JsonParams) => executeAiApiAction({target:{apply},action,args,ctx:{segments:[]}})
  const omitted = await invoke({limit:0})
  if (required) {
    expect(omitted.ok).toBe(false)
    expect(omitted.checks?.[0]?.message).toContain('$.constructor')
    expect(apply).not.toHaveBeenCalled()
  } else {
    expect(omitted.ok).toBe(true)
    expect(apply).toHaveBeenCalledExactlyOnceWith(0,undefined)
  }
  for (const value of [false,null,0]) {
    expect((await invoke({limit:0,[key]:value})).ok).toBe(true)
    expect(apply).toHaveBeenLastCalledWith(0,value)
  }
})

it('requires the callback to belong to the supplied action arguments', async () => {
  const apply = vi.fn()
  const action = {name:'apply',methodName:'apply',description:'Apply',takesContext:false,
    paramsSchema:paramsSchema({run:true})}
  const callback = vi.fn()
  const args = Object.setPrototypeOf({}, {run:callback})
  const result = await executeAiApiAction({target:{apply},action,args,ctx:{segments:[]}})
  expect(result.ok).toBe(false)
  expect(apply).not.toHaveBeenCalled()
})

it('keeps native callbacks out of JSON values while validating every sibling before invocation', async () => {
  const apply = vi.fn()
  const run = vi.fn()
  const invoke = (args:Record<string, unknown>, callback = true) => executeAiApiAction({
    target:{apply}, ctx:{segments:[]}, args:testJsonParams(args),
    action:{name:'apply',methodName:'apply',description:'Apply',takesContext:false,
      paramsSchema:paramsSchema({run:callback ? true : {type:'number'}, value:true}, ['run'])},
  })
  expect((await invoke({run},false)).ok).toBe(false)
  for (const value of [Infinity, {nested:run}, [1,undefined,2]]) {
    const result = await invoke({run,value})
    expect(result.ok).toBe(false)
    expect(result.checks?.[0]?.message).toContain('$.value')
  }
  expect(apply).not.toHaveBeenCalled()
  expect((await invoke({run,value:0})).ok).toBe(true)
  expect(apply).toHaveBeenCalledExactlyOnceWith(run)
})

it('dispatches exactly the values checked for a native action, including nested data', async () => {
  const apply = vi.fn()
  const action = {name:'apply', methodName:'apply', description:'save file', takesContext:false,
    paramsSchema:paramsSchema({file:{type:'string'}, data:{type:'object', properties:{limit:{type:'number'}}}},['file','data'])}
  let names = 0, limits = 0
  const args = {get file(){return ++names === 1 ? 'rule' : 'other'}, data: {get limit(){return ++limits === 1 ? 0 : Infinity}}}
  const result = await executeAiApiAction({target:{apply}, action, args, ctx:{segments:[]}})
  expect(result.ok).toBe(true)
  expect(apply).toHaveBeenCalledExactlyOnceWith('rule',{limit:0})
  expect([names,limits]).toEqual([1,1])
})

it('captures parameters before an asynchronous child API becomes available', async () => {
  const apply = vi.fn()
  const child: AiApiObjectMetadata = {kind:'child', name:'Child', description:'Draft', actions:[{
    name:'apply',methodName:'apply',takesContext:false,description:'Change',
    paramsSchema:paramsSchema({patch:{type:'object',properties:{rows:{type:'array',items:{type:'number'}}}}}, ['patch']),
  }]}
  const api: AiApiObjectMetadata = {kind:'root',name:'Root',description:'Editor',actions:[{
    name:'open',methodName:'open',takesContext:false,description:'Open',paramsSchema:paramsSchema({}),
    resultApis:[{resultPath:[],api:child}],
  }]}
  const context = createAiApiScriptContext({instance:{open:async()=>({apply})},api,ctx:{segments:[]}})
  const target = readScriptContextCallable(context,'open')()
  const input = {rows:[1]}
  const pending = readScriptObjectCallable(target,'apply')(input)
  input.rows[0] = 9
  await pending
  expect(apply).toHaveBeenCalledExactlyOnceWith({rows:[1]})
})

it('delivers scalar and nested path results without adopting the parent API', async () => {
  const getFileText = vi.fn((name: string) => name)
  const page = {id:'orders', enabled:false, count:0, getFileText}
  const metadata = {schemaVersion:1,rootApi:{...projectApi,actions:[...projectApi.actions,{
    name:'summary',methodName:'summary',description:'Page summary',takesContext:false,
    paramsSchema:paramsSchema({}),resultApis:[{resultPath:['details','page'],api:configPageApi}],
  }]}} as const
  const instance = {openPageDesign:async () => page, summary:async () => ({id:'summary',details:{page, note:null}})}
  const result = await executeAiNativeScript({instance,metadata,script:`
    const id = await this.openPageDesign('orders').id
    const enabled = await this.openPageDesign('orders').enabled
    const count = await this.openPageDesign('orders').count
    const info = await this.summary()
    return [id, enabled, count, info.id, info.details.note === null, await this.summary().id,
      await this.summary().details.page.getFileText('script.js')]
  `})
  expect(result).toMatchObject({ok:true, data:['orders',false,0,'summary',true,'summary','script.js']})
  expect(getFileText).toHaveBeenCalledExactlyOnceWith('script.js')
})
