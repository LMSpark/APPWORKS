import { createTestPageRuntime } from '../../support/helpers/create-test-page-runtime'
/**
 * 零代码事件机制端到端测试
 *
 * 验证 action descriptor 从 rule.json 配置 → normalizeRuleEvents/normalizeOnProps 包装
 * → 容器 runControlledInteraction / 字段 useControlledFieldChange 全链路贯通。
 *
 * 测试范围：
 * 1. cancelDefault 机制：action descriptor 的 cancelDefault 通过执行器控制器传播取消容器/字段默认行为
 * 2. 数组折叠：多个 handler 折叠为单 async 函数，顺序执行，cancel 标志正确传播
 * 3. navigate 事件行插值：从事件参数行优先提取插值，回退到 currentRow
 * 4. 集成测试：RendererTable + action descriptor cancelDefault 全链路
 */

import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { SparkData } from '@spark-appworks/spark-data'
import type { DataRow } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { RendererTable } from '@spark-appworks/spark-component'
import { normalizeRuleEvents, normalizeOnProps } from '../../../packages/spark-component/src/page/binding/bind-normalize'
import { executeActionDescriptor } from '../../../packages/spark-component/src/page/actions/action-executor'
import type { ActionExecutionContext, ActionDescriptor } from '../../../packages/spark-component/src/page/actions/action-types'
import { createPageService, navigationFixture } from './zero-code-events.fixture'
import type { PageMessageType } from '@spark-appworks/spark-component'
import { mountWithPageDataSet } from '../../support/helpers/mount-with-page-dataset'

// ── 工具函数 ───────────────────────────────────────────────────────────────

function requireHandler(value: unknown): (...args: unknown[]) => unknown {
  if (typeof value === 'function') {
    return (...args: unknown[]) => Reflect.apply(value, undefined, args)
  }
  throw new Error('Expected normalized event handler')
}


function readRecordRows(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return []
  return value.map((item, index) => {
    if (isRecord(item)) return item
    throw new Error(`Expected table row object at index ${index}`)
  })
}

function createActionContext(overrides?: Partial<ActionExecutionContext>): ActionExecutionContext {
  const ds = SparkData.createDataSet({
    dataSetName: 'ZeroCodeDS',
    tables: {
      Users: {
        tableName: 'Users',
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows: [{ id: 1, name: 'Alice' }],
          },
        },
      },
    },
  })
  return {
    getDataSet: () => ds,
    resolveView: binding => createTestPageRuntime(ds).resolveView(binding) ?? null,
    getPageService: () => createPageService(),
    getRouter: () => null,
    ...overrides,
  }


}

function createInlineDataSet(tableName: string, rows: DataRow[]) {
  return SparkData.createDataSet({
    dataSetName: `ZC-${tableName}`,
    tables: {
      [tableName]: {
        tableName,
        columns: [
          { name: 'id', type: 'number', isPrimaryKey: true },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows,
          },
        },
      },
    },
  })
}

// ── Stubs ──────────────────────────────────────────────────────────────────

const ElTableStub = defineComponent({
  emits: ['row-click', 'selection-change', 'current-change'],
  props: {
    data: { type: Array, default: () => [] },
    rowKey: { type: [String, Function], default: undefined },
    treeProps: { type: Object, default: undefined },
  },
  setup(props, { slots, emit }) {
    return () => {
      const rows = readRecordRows(props.data)
      const firstRow = rows[0]
      return h('div', { class: 'el-table-stub' }, [
        h('button', {
          class: 'el-table-row-click-trigger',
          onClick: () => { if (firstRow) emit('row-click', firstRow) },
        }, 'row-click'),
        h('button', {
          class: 'el-table-selection-trigger',
          onClick: () => { emit('selection-change', firstRow ? [firstRow] : []) },
        }, 'selection-change'),
        slots['default']?.(),
      ])
    }
  },
})

const SparkColumnRendererStub = defineComponent({
  props: { config: Object },
  setup() { return () => h('div', 'col-stub') },
})

// ── Section 1: cancelDefault 控制器传播 ───────────────────────────────────

describe('cancelDefault — 控制器传播 + action descriptor', () => {
  it('normalizeRuleEvents: action descriptor with cancelDefault sets control.cancel = true', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'row-click': {
        action: 'show-message',
        message: 'clicked',
        messageType: 'info',
        cancelDefault: true,
      },
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)

    // 返回的是包装后的 async 闭包
    expect(typeof result['row-click']).toBe('function')

    // 模拟 runControlledInteraction 调用模式：handler(...args, control)
    const control = { cancel: false }
    const row = { id: 1, name: 'Alice' }
    await requireHandler(result['row-click'])(row, null, null, control)

    // cancelDefault 应通过执行器控制传播将 control.cancel 设为 true
    expect(control.cancel).toBe(true)
    // action 本身应被执行（showMessage 被调用）
    expect(pageService.showMessage).toHaveBeenCalledWith('clicked', 'info')
  })

  it('normalizeRuleEvents: action descriptor WITHOUT cancelDefault does not set control.cancel', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'click': { action: 'show-message', message: 'hello' },
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)
    const control = { cancel: false }
    await requireHandler(result['click'])(control)

    // 无 cancelDefault → cancel 保持 false
    expect(control.cancel).toBe(false)
    expect(pageService.showMessage).toHaveBeenCalledWith('hello', 'info')
  })

  it('normalizeOnProps: action descriptor with cancelDefault works on onXxx props', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const props: Record<string, unknown> = {
      onRowClick: {
        action: 'show-message',
        message: 'row clicked!',
        messageType: 'success',
        cancelDefault: true,
      },
      dataViewKey: 'Users@default',
      dataMember: 'rows',
    }

    normalizeOnProps(props, vi.fn(), actionCtx)

    // onRowClick 应被包装为闭包
    expect(typeof props['onRowClick']).toBe('function')
    // dataViewKey / dataMember 不应被动
    expect(props['dataViewKey']).toBe('Users@default')
    expect(props['dataMember']).toBe('rows')

    // 模拟 runControlledInteraction 调用模式
    const control = { cancel: false }
    await requireHandler(props['onRowClick'])({ id: 1 }, null, null, control)
    expect(control.cancel).toBe(true)
    expect(pageService.showMessage).toHaveBeenCalledWith('row clicked!', 'success')
  })

  it('cancelDefault works with FieldChangeControl (field event pattern)', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const props: Record<string, unknown> = {
      onChange: {
        action: 'show-message',
        message: 'value changed',
        cancelDefault: true,
      },
    }

    normalizeOnProps(props, vi.fn(), actionCtx)

    // 模拟 useControlledFieldChange 调用模式：handler(nextValue, prevValue, control)
    const control = { cancel: false }
    await requireHandler(props['onChange'])('new-val', 'old-val', control)
    expect(control.cancel).toBe(true)
    expect(pageService.showMessage).toHaveBeenCalledWith('value changed', 'info')
  })

  it('cancelDefault does NOT crash when no control arg exists', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'click': { action: 'show-message', message: 'ok', cancelDefault: true },
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)

    // 无控制对象调用 — 不应抛异常
    await requireHandler(result['click'])()
    expect(pageService.showMessage).toHaveBeenCalledWith('ok', 'info')
  })

  it('cancelDefault ignores non-control trailing args (e.g. Event)', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'click': { action: 'show-message', message: 'ok', cancelDefault: true },
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)

    // 最后一个参数是字符串，不是控制对象 → 不设 cancel
    await requireHandler(result['click'])('some-string')
    expect(pageService.showMessage).toHaveBeenCalled()
  })
})

// ── Section 2: 数组折叠 ──────────────────────────────────────────────────

describe('数组折叠 — 多 handler 折叠为单函数', () => {
  it('normalizeRuleEvents: array of handlers collapses to single async function', async () => {
    const callFunc = vi.fn()
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'click': [
        'handleClick',
        { action: 'show-message', message: 'action-done' },
      ],
    }

    const result = normalizeRuleEvents(on, callFunc, actionCtx)

    expect(typeof result['click']).toBe('function')

    await requireHandler(result['click'])('arg1')

    // 1. string handler → callFunc
    expect(callFunc).toHaveBeenCalledWith('handleClick', 'arg1')
    // 2. action descriptor → showMessage
    expect(pageService.showMessage).toHaveBeenCalledWith('action-done', 'info')
  })

  it('array with cancelDefault descriptor cancels default for composited handler', async () => {
    const callFunc = vi.fn()
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'row-click': [
        'handleRowClick',
        { action: 'show-message', message: 'logged', cancelDefault: true },
      ],
    }

    const result = normalizeRuleEvents(on, callFunc, actionCtx)
    const control = { cancel: false }
    await requireHandler(result['row-click'])({ id: 1 }, null, null, control)

    // callFunc 先执行
    expect(callFunc).toHaveBeenCalledWith('handleRowClick', { id: 1 }, null, null, control)
    // action 执行
    expect(pageService.showMessage).toHaveBeenCalledWith('logged', 'info')
    // cancelDefault 控制传播生效
    expect(control.cancel).toBe(true)
  })

  it('normalizeOnProps: array in props.onXxx is collapsed', async () => {
    const callFunc = vi.fn()
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const props: Record<string, unknown> = {
      onSelectionChange: [
        'handleSelection',
        { action: 'show-message', message: 'selection logged' },
      ],
    }

    normalizeOnProps(props, callFunc, actionCtx)
    expect(typeof props['onSelectionChange']).toBe('function')

    await requireHandler(props['onSelectionChange'])([{ id: 1 }])

    expect(callFunc).toHaveBeenCalledWith('handleSelection', [{ id: 1 }])
    expect(pageService.showMessage).toHaveBeenCalledWith('selection logged', 'info')
  })

  it('array execution is sequential (each handler awaited before next)', async () => {
    const order: string[] = []
    const showMessage = vi.fn((_message: string, _type?: PageMessageType) => {
      order.push('action')
    })
    const actionCtx = createActionContext({
      getPageService: () => createPageService({
        showMessage,
      }),
    })

    const slowFn = async () => {
      await new Promise(r => setTimeout(r, 10))
      order.push('slow')
    }

    const on: Record<string, unknown> = {
      'click': [
        slowFn,
        { action: 'show-message', message: 'second' },
      ],
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)
    await requireHandler(result['click'])()

    // slow 先完成，然后 action
    expect(order).toEqual(['slow', 'action'])
  })
})

// ── Section 3: string handler 透传（脚本函数绑定）─────────────────────────

describe('string handler — callFunc 透传', () => {
  it('normalizeRuleEvents: string handler calls callFunc', async () => {
    const callFunc = vi.fn()

    const on: Record<string, unknown> = { 'click': 'handleClick' }
    const result = normalizeRuleEvents(on, callFunc)

    await requireHandler(result['click'])('a', 'b')
    expect(callFunc).toHaveBeenCalledWith('handleClick', 'a', 'b')
  })

  it('normalizeOnProps: string in onXxx calls callFunc', async () => {
    const callFunc = vi.fn()

    const props: Record<string, unknown> = { onRowClick: 'handleRowClick' }
    normalizeOnProps(props, callFunc)

    await requireHandler(props['onRowClick'])('row', 'col')
    expect(callFunc).toHaveBeenCalledWith('handleRowClick', 'row', 'col')
  })

  it('normalizeOnProps: non-onXxx keys are not touched', () => {
    const callFunc = vi.fn()

    const props: Record<string, unknown> = {
      dataViewKey: 'Users@default',
      dataMember: 'rows',
      label: '姓名',
      onRowClick: 'fn1',
    }

    normalizeOnProps(props, callFunc)

    expect(props['dataViewKey']).toBe('Users@default')
    expect(props['dataMember']).toBe('rows')
    expect(props['label']).toBe('姓名')
    expect(typeof props['onRowClick']).toBe('function')
  })
})

// ── Section 4: function 透传 ──────────────────────────────────────────────

describe('function handler — 直接透传', () => {
  it('normalizeRuleEvents: function handler passed through', () => {
    const fn = vi.fn()
    const result = normalizeRuleEvents({ 'click': fn }, vi.fn())
    expect(result['click']).toBe(fn)
  })

  it('normalizeOnProps: function in onXxx not re-wrapped', () => {
    const fn = vi.fn()
    const props: Record<string, unknown> = { onRowClick: fn }
    normalizeOnProps(props, vi.fn())
    expect(props['onRowClick']).toBe(fn)
  })
})

// ── Section 5: navigate 事件行插值 ────────────────────────────────────────

describe('navigate action — 事件行插值', () => {
  it.each(['confirm-router','router','query','value','release','path','cursor','stable','static'])(
    'only continues the original navigation after %s', async mode => {
      const {ds,view,router,ctx,service}=await navigationFixture('Bob')
      try {
        const replacement={push:vi.fn()}
        const row=view.rows[1]!
        const action={action:'navigate' as const,path:mode==='static'?'/list':'/user/{id}/{name}',
          then:{action:'show-message' as const,message:'done'}}
        let active=true
        ctx.isCurrent=()=>active
        if(mode==='static') ctx.getDataSource=()=>{throw Error('unexpected data lookup')}
        service.showConfirm=async()=>{
          if(mode==='confirm-router') ctx.getRouter=()=>replacement
          return true
        }
        router.push.mockImplementation(async()=>{
          if(mode==='router') ctx.getRouter=()=>replacement
          if(mode==='query') await view.loadFromServer()
          if(mode==='value') row['name']='other'
          if(mode==='release') active=false
          if(mode==='path') action.path='/other'
          if(mode==='cursor') view.setCurrentRowById(42)
        })
        await executeActionDescriptor({action:'confirm',message:'go',onConfirm:action},ctx,{eventArgs:[row]})
        expect(replacement.push).not.toHaveBeenCalled()
        if(mode==='confirm-router') expect(router.push).not.toHaveBeenCalled()
        else expect(router.push).toHaveBeenCalledExactlyOnceWith(mode==='static'?'/list':'/user/42/Bob')
        if(['cursor','stable','static'].includes(mode)) expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
      } finally {ds.destroy()}
    })

  it.each([
    {value:0,path:'/ticket/0'}, {value:false,path:'/ticket/false'}, {value:'A/B?#',path:'/ticket/A%2FB%3F%23'},
    {value:null}, {value:undefined}, {value:''}, {value:NaN}, {value:{id:1}}, {value:[1]}, {value:'..'},
  ])('routes only a scalar path parameter for $value', async input => {
    const {ds,view,router,ctx,service} = await navigationFixture(input.value)
    try {
      await executeActionDescriptor({action:'navigate',path:'/ticket/{name}',then:{action:'show-message',message:'done'}},
        ctx,{eventArgs:[view.rows[1]]})
    } finally { ds.destroy() }
    if ('path' in input) expect(router.push).toHaveBeenCalledExactlyOnceWith(input.path)
    else {
      expect(router.push).not.toHaveBeenCalled()
      expect(service.showMessage).not.toHaveBeenCalledWith('done','info')
    }
  })

  it.each(['_pk','lingma_sys_params.token','missing','bad-key'])('does not route unavailable field %s', async field => {
    const router = {push:vi.fn()}
    await executeActionDescriptor({action:'navigate',path:`/ticket/{${field}}`},createActionContext({getRouter:()=>router}),
      {eventArgs:[{_pk:'local',lingma_sys_params:{token:'internal'}}]})
    expect(router.push).not.toHaveBeenCalled()
  })

  it('stops the continuation when the router resolves a navigation failure', async () => {
    const service = createPageService()
    const router = {push:vi.fn(async()=>Error('cancelled'))}
    await executeActionDescriptor({action:'navigate',path:'/ticket',then:{action:'show-message',message:'done'}},
      createActionContext({getRouter:()=>router,getPageService:()=>service}))
    expect(router.push).toHaveBeenCalledOnce()
    expect(service.showMessage).not.toHaveBeenCalledWith('done','info')
  })

  it.each([null, undefined, false, 0, ''])('rejects explicit empty or scalar row %s on direct and confirmed navigation', async value => {
    const { ds, router, ctx, service, view } = await navigationFixture('Bob')
    try {
      const action = { action: 'navigate' as const, path: '/user/{id}' }
      const confirm = { action: 'confirm' as const, message: 'go', onConfirm: action }
      const events = normalizeRuleEvents({ 'row-click': confirm }, vi.fn(), ctx)
      await requireHandler(events['row-click'])(value, view.rows[1])
      await executeActionDescriptor(action, ctx, { eventArgs: [value], scope: { row: view.rows[1]! } })
      expect(service.showConfirm).toHaveBeenCalledOnce()
      expect(router.push).not.toHaveBeenCalled()
    } finally { ds.destroy() }
  })

  it('shares the original event context across handlers and captures again for a new event', async () => {
    const first = createPageService()
    const second = createPageService()
    const captureEvent = vi.fn()
      .mockReturnValueOnce(createActionContext({ getPageService: () => first }))
      .mockReturnValue(createActionContext({ getPageService: () => second }))
    const ctx = createActionContext({ captureEvent })
    const actions = ['one', 'two'].map(message => ({ action: 'show-message', message }))
    const events = normalizeRuleEvents({ click: actions }, vi.fn(), ctx)
    const click = requireHandler(events['click'])
    await click()
    expect(captureEvent).toHaveBeenCalledTimes(1)
    expect(first.showMessage).toHaveBeenCalledTimes(2)
    expect(second.showMessage).not.toHaveBeenCalled()
    await click()
    expect(captureEvent).toHaveBeenCalledTimes(2)
    expect(second.showMessage).toHaveBeenCalledTimes(2)
  })

  it('stops remaining handlers when the original page is released during an async handler', async () => {
    let current = true
    const service = createPageService()
    const captured = createActionContext({ isCurrent: () => current, getPageService: () => service })
    const ctx = createActionContext({ captureEvent: () => captured })
    const later = vi.fn()
    const events = normalizeRuleEvents({
      click: [async () => {
        await Promise.resolve()
        current = false
      }, { action: 'show-message', message: 'late' }, later],
    }, vi.fn(), ctx)
    await requireHandler(events['click'])()
    expect(service.showMessage).not.toHaveBeenCalled()
    expect(later).not.toHaveBeenCalled()
  })

  it.each(['event','current','scope','wrapper','copy','hidden','masked','unbound','wrong-view','changed','requery','switch','unrelated','cancel'])(
    'navigates with original readable fields across %s', async mode => {
      const {ds,view,router,ctx,service} = await navigationFixture('Bob',mode)
      try {
        const row = view.rows[1]!
        const eventArgs = ['current','scope','switch'].includes(mode) ? [] : [mode === 'copy' ? {...row} : row]
        if (mode === 'unbound' || mode === 'wrapper') delete ctx.getDataSource
        const action = {action:'navigate' as const,path:'/user/{id}/{name}',
          ...(mode === 'wrapper' ? {dataViewKey:'NAV@Users@default'} : mode === 'wrong-view' ? {dataViewKey:'other'} : {})}
        service.showConfirm = async () => {
          if (mode === 'changed') row['name'] = 'other'
          if (mode === 'requery') await view.loadFromServer()
          if (mode === 'switch' || mode === 'unrelated') view.setCurrentRowById(42)
          return mode !== 'cancel'
        }
        if (mode === 'wrapper') {
          const events = normalizeRuleEvents({'row-click':action},vi.fn(),ctx)
          await requireHandler(events['row-click'])(row,null,null)
        } else {
          await executeActionDescriptor({action:'confirm',message:'go',onConfirm:action,onCancel:action},ctx,
            {eventArgs,...(mode === 'scope' ? {scope:{row}} : {})})
        }
        if (mode === 'current') expect(router.push).toHaveBeenCalledExactlyOnceWith('/user/1/Charlie')
        else if (['event','scope','wrapper','unrelated','cancel'].includes(mode)) {
          expect(router.push).toHaveBeenCalledExactlyOnceWith('/user/42/Bob')
        } else expect(router.push).not.toHaveBeenCalled()
      } finally {ds.destroy()}
    })
})

// ── Section 6: action descriptor then 链式 ────────────────────────────────

describe('action descriptor — then 链式执行', () => {
  it('executes then chain after primary action', async () => {
    const pageService = createPageService()
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const on: Record<string, unknown> = {
      'click': {
        action: 'show-message',
        message: 'first',
        messageType: 'info',
        then: {
          action: 'show-message',
          message: 'second',
          messageType: 'success',
        },
      },
    }

    const result = normalizeRuleEvents(on, vi.fn(), actionCtx)
    await requireHandler(result['click'])()

    expect(pageService.showMessage).toHaveBeenCalledTimes(2)
    expect(pageService.showMessage).toHaveBeenNthCalledWith(1, 'first', 'info')
    expect(pageService.showMessage).toHaveBeenNthCalledWith(2, 'second', 'success')
  })

  it('runs only the cancel branch when confirmation is declined', async () => {
    const service = createPageService({ showConfirm: vi.fn(async () => false) })
    await executeActionDescriptor({
      action: 'confirm',
      message: 'Proceed?',
      onCancel: { action: 'show-message', message: 'cancelled' },
      then: { action: 'show-message', message: 'confirmed-only' },
    }, createActionContext({ getPageService: () => service }))

    expect(service.showMessage).toHaveBeenCalledExactlyOnceWith('cancelled', 'info')
  })

  it('stops the parent continuation when a confirmed child is cancelled', async () => {
    const showConfirm = vi.fn(async () => true).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const service = createPageService({ showConfirm })
    await executeActionDescriptor({
      action: 'confirm',
      message: 'Parent?',
      onConfirm: {
        action: 'confirm',
        message: 'Child?',
        then: { action: 'show-message', message: 'child completed' },
      },
      then: { action: 'show-message', message: 'parent completed' },
    }, createActionContext({ getPageService: () => service }))

    expect(showConfirm).toHaveBeenCalledTimes(2)
    expect(service.showMessage).not.toHaveBeenCalled()
  })

  it.each([false, true])('delete confirmation %s gates the continuation', async confirmed => {
    const ds = createInlineDataSet('Users', [{ id: 1, name: 'Alice' }])
    try {
      const view = ds.getView('Users', 'default')
      const row = view?.rows[0]
      if (!view || !row) throw new Error('Expected original view and row')
      view.selection.setCurrentRow(row)
      vi.spyOn(view, 'deleteActionState').mockReturnValue('enabled')
      const remove = vi.spyOn(view, 'removeRow')
      const service = createPageService({ showConfirm: vi.fn(async () => confirmed) })
      const ctx = createActionContext({ getDataSource: () => view, getPageService: () => service })

      await executeActionDescriptor({
        action: 'delete',
        target: 'current',
        then: { action: 'show-message', message: 'confirmed-only' },
      }, ctx)

      expect(service.showConfirm).toHaveBeenCalledOnce()
      expect(remove).toHaveBeenCalledTimes(confirmed ? 1 : 0)
      expect(view.rows.map(item => item['id'])).toEqual(confirmed ? [] : [1])
      const messages = vi.mocked(service.showMessage).mock.calls.map(([message]) => message)
      expect(messages.includes('confirmed-only')).toBe(confirmed)
    } finally {
      ds.destroy()
    }
  })

  it('propagates control through then chain', async () => {
    const control = { cancel: false }
    const actionCtx = createActionContext({ getPageService: () => createPageService() })

    const desc: ActionDescriptor = {
      action: 'show-message',
      message: 'first',
      then: {
        action: 'show-message',
        message: 'second',
        cancelDefault: true,
      },
    }

    await executeActionDescriptor(desc, actionCtx, { eventArgs: ['evt'], control })

    expect(control.cancel).toBe(true)
  })

  it('propagates control through confirm onConfirm branch', async () => {
    const control = { cancel: false }
    const pageService = createPageService({ showConfirm: vi.fn(async () => true) })
    const actionCtx = createActionContext({ getPageService: () => pageService })

    const desc: ActionDescriptor = {
      action: 'confirm',
      message: '确认执行？',
      onConfirm: {
        action: 'show-message',
        message: 'confirmed',
        cancelDefault: true,
      },
    }

    await executeActionDescriptor(desc, actionCtx, { eventArgs: ['evt'], control })

    expect(control.cancel).toBe(true)
    expect(pageService.showMessage).toHaveBeenCalledWith('confirmed', 'info')
  })
})

// ── Section 7: 集成测试 — RendererTable + cancelDefault ──────────────────

describe('集成测试 — RendererTable cancelDefault 全链路', () => {
  it('action descriptor as onRowClick cancels setCurrentRow via cancelDefault', async () => {
    const ds = createInlineDataSet('Users', [
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
    ])
    const view = ds.getView('Users', 'default')!
    const observed: string[] = []

    // 直接传 已包装的 action descriptor 闭包（模拟 normalizeOnProps 输出）
    const showMessage = vi.fn((_message: string, _type?: PageMessageType) => {
      observed.push('msg')
    })
    const pageService = createPageService({
      showMessage,
    })
    const actionCtx = createActionContext({
      getDataSet: () => ds,
    resolveView: binding => createTestPageRuntime(ds).resolveView(binding) ?? null,
      getPageService: () => pageService,
    })

    // 使用 normalizeOnProps 包装 action descriptor
    const nodeProps: Record<string, unknown> = {
      dataViewKey: 'Users@default',
      onRowClick: {
        action: 'show-message',
        message: 'clicked-row',
        cancelDefault: true,
      },
    }
    normalizeOnProps(nodeProps, vi.fn(), actionCtx)

    const wrapper = mountWithPageDataSet(RendererTable, {
      dataSet: ds,
      props: nodeProps,
      global: {
        stubs: {
          'el-table': ElTableStub,
          'el-table-column': { template: '<div />' },
          SparkComponentRenderer: SparkColumnRendererStub,
        },
      },
    })

    await nextTick()
    await flushPromises()

    // 点击行
    await wrapper.find('.el-table-row-click-trigger').trigger('click')
    await nextTick()
    await flushPromises()

    // action 应执行（showMessage 被调用）
    expect(pageService.showMessage).toHaveBeenCalledWith('clicked-row', 'info')
    // cancelDefault 生效 → currentRow 不应被设置
    expect(view.currentRow).toBeNull()
  })

  it('action descriptor as onSelectionChange cancels setSelectedRows via cancelDefault', async () => {
    const ds = createInlineDataSet('Users', [
      { id: 1, name: 'Alice' },
    ])
    const view = ds.getView('Users', 'default')!

    const pageService = createPageService()
    const actionCtx = createActionContext({
      getDataSet: () => ds,
    resolveView: binding => createTestPageRuntime(ds).resolveView(binding) ?? null,
      getPageService: () => pageService,
    })

    const nodeProps: Record<string, unknown> = {
      dataViewKey: 'Users@default',
      onSelectionChange: {
        action: 'show-message',
        message: 'selection-changed',
        cancelDefault: true,
      },
    }
    normalizeOnProps(nodeProps, vi.fn(), actionCtx)

    const wrapper = mountWithPageDataSet(RendererTable, {
      dataSet: ds,
      props: nodeProps,
      global: {
        stubs: {
          'el-table': ElTableStub,
          'el-table-column': { template: '<div />' },
          SparkComponentRenderer: SparkColumnRendererStub,
        },
      },
    })

    await nextTick()
    await flushPromises()

    await wrapper.find('.el-table-selection-trigger').trigger('click')
    await nextTick()
    await flushPromises()

    expect(pageService.showMessage).toHaveBeenCalledWith('selection-changed', 'info')
    // cancelDefault → selectedRows 不应被设置
    expect(view.selectedRows).toEqual([])
  })

  it('action descriptor WITHOUT cancelDefault allows default setCurrentRow', async () => {
    const ds = createInlineDataSet('Users', [
      { id: 1, name: 'Alice' },
    ])
    const view = ds.getView('Users', 'default')!

    const pageService = createPageService()
    const actionCtx = createActionContext({
      getDataSet: () => ds,
    resolveView: binding => createTestPageRuntime(ds).resolveView(binding) ?? null,
      getPageService: () => pageService,
    })

    const nodeProps: Record<string, unknown> = {
      dataViewKey: 'Users@default',
      onRowClick: {
        action: 'show-message',
        message: 'clicked',
        // 无 cancelDefault
      },
    }
    normalizeOnProps(nodeProps, vi.fn(), actionCtx)

    const wrapper = mountWithPageDataSet(RendererTable, {
      dataSet: ds,
      props: nodeProps,
      global: {
        stubs: {
          'el-table': ElTableStub,
          'el-table-column': { template: '<div />' },
          SparkComponentRenderer: SparkColumnRendererStub,
        },
      },
    })

    await nextTick()
    await flushPromises()

    await wrapper.find('.el-table-row-click-trigger').trigger('click')
    await nextTick()
    await flushPromises()

    // action 执行
    expect(pageService.showMessage).toHaveBeenCalledWith('clicked', 'info')
    // 无 cancelDefault → 默认行为应执行 → currentRow 被设置
    expect(view.currentRow).toMatchObject({ id: 1, name: 'Alice' })
  })
})


describe('host command result views', () => {
  it.each(['stable','cursor','query','command','argument','page','result','result-query','late-query','late-result'])(
    'preserves the confirmed work order command and result target (%s)',async mode=>{
      const {ds,view,ctx,service}=await navigationFixture('Bob')
      const first=createInlineDataSet('Result',[])
      const second=createInlineDataSet('Result',[])
      let output=first.getView('Result','default')!
      let inputs:Readonly<{mode:string}>=Object.freeze({mode:'assign'})
      const action={action:'host-command' as const,command:'ticket.assign',resultDataViewKey:'Result@default',
        input:{id:{$rowKey:true},owner:'A',mode:{$pageInput:'mode'}}}
      service.showConfirm=async()=>{
        if(mode==='cursor')view.setCurrentRow(view.rows[0]!)
        if(mode==='query')view.queryContext={status:'closed'}
        if(mode==='command')action.command='ticket.cancel'
        if(mode==='argument')action.input.owner='B'
        if(mode==='page')inputs=Object.freeze({mode:'other'})
        if(mode==='result')output=second.getView('Result','default')!
        if(mode==='result-query')output.queryContext={status:'closed'}
        return true
      }
      const invokeHostCommand=vi.fn(async()=>{
        if(mode==='late-query')view.queryContext={status:'closed'}
        if(mode==='late-result')output.queryContext={status:'closed'}
        return {id:42,name:'assigned'}
      })
      try{
        view.setCurrentRow(view.rows[1]!)
        await executeActionDescriptor({action:'confirm',message:'确认分派',onConfirm:action},
          {...ctx,invokeHostCommand,getPageInputs:()=>inputs,resolveView:()=>output},{scope:{row:view.rows[1]!}})
        const valid=mode==='stable'||mode==='cursor'
        if(valid||mode.startsWith('late-'))expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.assign',{id:42,owner:'A',mode:'assign'})
        else expect(invokeHostCommand).not.toHaveBeenCalled()
        expect(first.getView('Result','default')!.rows).toHaveLength(valid?1:0)
        expect(second.getView('Result','default')!.rows).toHaveLength(0)
      }finally{ds.destroy();first.destroy();second.destroy()}
    })

  it.each(['stable','hidden','masked','changed','late','missing','unselected','prompt','omitted','null'])(
    'keeps host command field arguments on the original readable query across %s', async mode => {
      const value = mode === 'null' ? null : 'Bob'
      const {ds,view,ctx,service} = await navigationFixture(value,mode)
      try {
        const row = view.rows[1]!
        const apply = vi.fn()
        const invokeHostCommand = vi.fn(async () => {
          if (mode === 'late') row['name'] = 'changed'
          return {apply}
        })
        service.showConfirm = async () => {
          if (mode === 'changed') row['name'] = 'changed'
          return true
        }
        service.showPrompt = async () => {row['name'] = 'changed'; return 'yes'}
        const command = {action:'host-command' as const,command:'ticket.assign',
          input:{fields:[{$row:mode === 'missing' ? 'absent' : 'name'}]},resultMethod:'apply',
          methodArgs:[{$row:'name'}],...(mode === 'prompt' ? {prompt:{message:'confirm'}} : {})}
        await executeActionDescriptor({action:'confirm',message:'go',onConfirm:command,
          ...(mode === 'unselected' ? {onCancel:{action:'host-command' as const,command:'other',input:{$row:'absent'}}} : {})},
        {...ctx,invokeHostCommand},{scope:{row}})
        if (['stable','unselected','null','late'].includes(mode)) {
          expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.assign',{fields:[value]})
        } else expect(invokeHostCommand).not.toHaveBeenCalled()
        if (['stable','unselected','null'].includes(mode)) expect(apply).toHaveBeenCalledExactlyOnceWith(value)
        else expect(apply).not.toHaveBeenCalled()
      } finally {ds.destroy()}
    })

  it.each(['replace', 'key', 'view', 'scope', 'current'])('checks the triggering row across confirmation: %s', async change => {
    const rows = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]
    const original = createInlineDataSet('Ticket', rows).getView('Ticket', 'default')!
    let view = original
    const row = view.rows[0]!
    const scope = { row }
    const invokeHostCommand = vi.fn(async () => ({}))
    const showMessage = vi.fn()
    const ctx = createActionContext({
      invokeHostCommand, getDataSource: () => view,
      getPageService: () => createPageService({
        showMessage, showConfirm: async () => {
          if (change === 'replace') view.replaceRows(rows.map(item => ({ ...item })))
          if (change === 'key') row['id'] = 9
          if (change === 'view') view = createInlineDataSet('Ticket', rows).getView('Ticket', 'default')!
          if (change === 'scope') scope.row = view.rows[1]!
          if (change === 'current') view.setCurrentRow(view.rows[1]!)
          return true
        },
      }),
    })
    await executeActionDescriptor({ action: 'confirm', message: '确认', onConfirm: {
      action: 'host-command', command: 'ticket.assign', input: { key: { $rowKey: true } },
    } }, ctx, { scope })
    if (change === 'current') expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.assign', { key: 1 })
    else {
      expect(invokeHostCommand).not.toHaveBeenCalled()
      expect(showMessage).toHaveBeenCalledWith(expect.stringContaining('原行已失效'), 'error')
    }
  })

  it('does not invoke the result method on a replaced row', async () => {
    const view = createInlineDataSet('History', [{ id: 1, name: 'A' }]).getView('History', 'default')!
    const row = view.rows[0]!
    const readVersion = vi.fn()
    const invokeHostCommand = vi.fn(async () => {
      view.replaceRows([{ id: 1, name: 'B' }])
      return { readVersion }
    })
    await executeActionDescriptor({
      action: 'host-command', command: 'bid.resources.readHistory', resultMethod: 'readVersion',
      methodArgs: [{ $rowKey: true }, { $row: true }],
    }, createActionContext({ invokeHostCommand, getDataSource: () => view }), { scope: { row } })
    expect(invokeHostCommand).toHaveBeenCalledOnce()
    expect(readVersion).not.toHaveBeenCalled()
  })

  it.each([true, false])('checks route array values across nested confirmations, changed=%s', async changed => {
    const query = { ids: ['A', 'B'] }
    const invokeHostCommand = vi.fn(async () => ({}))
    const ctx = createActionContext({
      invokeHostCommand, getRouteQuery: () => query,
      getPageService: () => createPageService({
        showConfirm: async () => {
          if (changed) query.ids[0] = 'C'
          else query.ids = [...query.ids]
          return true
        },
      }),
    })
    await executeActionDescriptor({ action: 'confirm', message: '确认', onConfirm: {
      action: 'confirm', message: '继续', then: {
        action: 'host-command', command: 'ticket.assign', input: { ids: { $route: 'ids' } },
      },
    } }, ctx)
    if (changed) expect(invokeHostCommand).not.toHaveBeenCalled()
    else expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.assign', { ids: ['A', 'B'] })
  })

  it.each(['onConfirm', 'onCancel', 'then'] as const)('guards route targets in confirm.%s', async branch => {
    const query = { target: 'A' }
    const invokeHostCommand = vi.fn(async () => ({}))
    const showMessage = vi.fn()
    const ctx = createActionContext({
      invokeHostCommand, getRouteQuery: () => query,
      getPageService: () => createPageService({
        showMessage, showConfirm: async () => { query.target = 'B'; return branch !== 'onCancel' },
      }),
    })
    const command: ActionDescriptor = {
      action: 'host-command', command: 'ticket.assign', input: { target: { $route: 'target' } },
    }
    await executeActionDescriptor({ action: 'confirm', message: '确认', [branch]: command }, ctx)
    expect(invokeHostCommand).not.toHaveBeenCalled()
    expect(showMessage).toHaveBeenCalledWith(expect.stringContaining('路由输入已失效'), 'error')
  })

  it('allows an unrelated route change during confirmation', async () => {
    const query = { target: 'A', tab: '1' }
    const invokeHostCommand = vi.fn(async () => ({}))
    const ctx = createActionContext({
      invokeHostCommand, getRouteQuery: () => query,
      getPageService: () => createPageService({
        showConfirm: async () => { query.tab = '2'; return true },
      }),
    })
    await executeActionDescriptor({ action: 'confirm', message: '确认', onConfirm: {
      action: 'host-command', command: 'ticket.assign', input: { target: { $route: 'target' } },
    } }, ctx)
    expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.assign', { target: 'A' })
  })

  it('blocks dispatch when the target changes during the prompt', async () => {
    const showMessage = vi.fn()
    const query = { target: 'A' }
    const invokeHostCommand = vi.fn(async () => ({}))
    const ctx = createActionContext({
      invokeHostCommand, getRouteQuery: () => query,
      getPageService: () => createPageService({
        showMessage, showPrompt: async () => { query.target = 'B'; return 'confirmed' },
      }),
    })
    await executeActionDescriptor({
      action: 'host-command', command: 'ticket.assign', prompt: { message: '确认' },
      input: { target: { $route: 'target' } },
    }, ctx)
    expect(showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('路由输入已失效'), 'error')
    expect(invokeHostCommand).not.toHaveBeenCalled()
  })

  it('executes a configured host command with route-derived input', async () => {
    const assertCurrent = vi.fn()
    const invokeHostCommand = vi.fn(async () => ({assertCurrent}))
    const showMessage = vi.fn()
    const ctx=createActionContext({
      invokeHostCommand,getRouteQuery:()=>({selectionRef:'SEL'}),
      getPageService:()=>createPageService({showMessage}),
    })

    const descriptor:ActionDescriptor={action:'host-command',command:'bid.submit',
      input:{selectionRef:{$route:'selectionRef'}},successMessage:'已提交'}
    await executeActionDescriptor(descriptor,ctx)
    expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('bid.submit',{selectionRef:'SEL'})
    expect(assertCurrent).toHaveBeenCalledOnce()
    expect(showMessage).toHaveBeenCalledExactlyOnceWith('已提交','success')
  })

    it('projects a host command result into a bound result DataView', async()=>{
     const dataSet=SparkData.createDataSet({dataSetName:'HostResult',tables:{CommandResult:{
      tableName:'CommandResult',columns:[{name:'name',type:'string'}],views:{default:{rows:[]}},
     }}})
     const view=dataSet.getView('CommandResult','default')
     if(!view)throw Error('TEST_HOST_RESULT_VIEW_REQUIRED')
     const replaceRows=vi.spyOn(view,'replaceRows')
     const ctx=createActionContext({resolveView:binding=>binding==='S@CommandResult@default'?view:null,
      invokeHostCommand:async()=>({record:{name:'A'},assertCurrent:()=>{}})})
     await executeActionDescriptor({action:'host-command',command:'bid.read',
      resultDataViewKey:'S@CommandResult@default',resultPath:'record'},ctx)
     expect(replaceRows).toHaveBeenCalledExactlyOnceWith([{name:'A'}])
     expect(view.rows).toEqual([{name:'A'}])
    })

  it('does not invoke the command if its declared result view is unavailable', async () => {
    const command = vi.fn(async () => ({name: 'Result'}))
    const showMessage = vi.fn()
    const ctx = createActionContext({resolveView: () => null, invokeHostCommand: command,
      getPageService: () => createPageService({showMessage})})
    await executeActionDescriptor({
      action: 'host-command', command: 'fixture.read', resultDataViewKey: 'Result@default',
    }, ctx)
    expect(showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('结果 DataView 未就绪'), 'error')
    expect(command).not.toHaveBeenCalled()
  })

  it('does not project a delayed result into a replacement view', async () => {
    const original = createInlineDataSet('Result', [])
    const replacement = createInlineDataSet('Result', [{id: 2, name: 'Existing'}])
    const originalView = original.getView('Result', 'default')
    const replacementView = replacement.getView('Result', 'default')
    if (originalView === undefined || replacementView === undefined) throw Error('missing test result view')
    let current = originalView
    let settle: (result: DataRow) => void = () => undefined
    const invokeHostCommand = vi.fn(() => new Promise<DataRow>(resolve => {settle = resolve}))
    const showMessage = vi.fn()
    const ctx = createActionContext({resolveView: () => current, invokeHostCommand,
      getPageService: () => createPageService({showMessage})})
    const pending = executeActionDescriptor({
      action: 'host-command', command: 'fixture.read', resultDataViewKey: 'Result@default',
    }, ctx)
    await vi.waitFor(() => expect(invokeHostCommand).toHaveBeenCalledOnce())
    current = replacementView
    settle({id: 1, name: 'Stale'})
    await pending
    expect(showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('结果 DataView 未就绪'), 'error')
    expect(originalView.rows).toEqual([])
    expect(replacementView.rows).toMatchObject([{id: 2, name: 'Existing'}])
  })
})

describe('host command node inputs', () => {
  it.each(['missing', 'toString', ''])('rejects invalid method inputs before dispatch: %s', async key => {
    const invokeHostCommand = vi.fn(async () => ({}))
    const inputs = Object.freeze({})
    await executeActionDescriptor({
      action: 'host-command', command: 'ticket.open', resultMethod: 'select',
      methodArgs: [{ $pageInput: key }],
    }, createActionContext({ invokeHostCommand, getPageInputs: () => inputs, getRouteQuery: () => ({ [key]: 'alias' }) }))
    expect(invokeHostCommand).not.toHaveBeenCalled()
  })

  it('keeps explicit null, zero and false through the result method', async () => {
    const select = vi.fn()
    const inputs = Object.freeze({ first: null, second: 0, third: false })
    await executeActionDescriptor({
      action: 'host-command', command: 'ticket.open', resultMethod: 'select',
      methodArgs: Object.keys(inputs).map(key => ({ $pageInput: key })),
    }, createActionContext({ invokeHostCommand: async () => ({ select }), getPageInputs: () => inputs }))
    expect(select).toHaveBeenCalledExactlyOnceWith(null, 0, false)
  })

  it('drops a delayed result method when the original page has retired', async () => {
    const select = vi.fn()
    let retired = false
    const inputs = Object.freeze({ mode: 'pending' })
    await executeActionDescriptor({
      action: 'host-command', command: 'ticket.open', resultMethod: 'select', methodArgs: [{ $pageInput: 'mode' }],
    }, createActionContext({
      invokeHostCommand: async () => { retired = true; return { select } },
      getPageInputs: () => {
        if (retired) throw Error('PAGE_RUNTIME_STALE')
        return inputs
      },
    }))
    expect(retired).toBe(true)
    expect(select).not.toHaveBeenCalled()
  })
})

describe('confirmed set-field targets', () => {
  it.each(['current', 'replace', 'view', 'key', 'field', 'value', 'cancel', 'then', 'nested', 'stable', 'unrelated'])(
    'keeps the original assignment target across %s', async change => {
      const rows = [{id:0,name:'A'}, {id:1,name:'B'}]
      const first = createInlineDataSet('Ticket', rows)
      const second = createInlineDataSet('Ticket', rows)
      try {
        const original = first.getView('Ticket', 'default')!
        const other = second.getView('Ticket', 'default')!
        const edit = vi.fn(async () => true)
        for (const view of [original, other]) {
          view.setCurrentRow(view.rows[0]!)
          vi.spyOn(view, 'editRowById').mockImplementation(edit)
          const access = view.fieldAccess.bind(view)
          vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => ({...access(row, field), write:'allowed' as const}))
        }
        let active = original
        const explicit = ['replace','view','nested','unrelated'].includes(change)
        const assign = {action:'set-field' as const, field:'name', value:'changed',
          ...(explicit ? {dataViewKey:'S@Ticket@default'} : {}),
          then:{action:'show-message' as const, message:'done'}}
        const service = createPageService({showConfirm:vi.fn(async () => {
          if (change === 'view') active = other
          if (change === 'replace') {
            original.replaceRows([{id:0,name:'new'}])
            original.setCurrentRow(original.rows[0]!)
          }
          if (change === 'key') original.rows[0]!['id'] = 9
          if (change === 'field') assign.field = 'other'
          if (change === 'value') assign.value = 'unconfirmed'
          if (change === 'unrelated') other.setCurrentRow(other.rows[1]!)
          if (['current','cancel','then','nested'].includes(change)) original.setCurrentRow(original.rows[1]!)
          return change !== 'cancel'
        })})
        const ctx = createActionContext({getPageService:()=>service, getDataSource:()=>explicit ? other : active,
          resolveView:()=>active})
        const branch = change === 'cancel' ? {onCancel:assign} : change === 'then' ? {then:assign}
          : change === 'nested' ? {onConfirm:{action:'confirm' as const,message:'再次确认',onConfirm:assign}}
            : {onConfirm:assign}
        await executeActionDescriptor({action:'confirm',message:'确认',...branch},ctx)
        if (change === 'stable' || change === 'unrelated') {
          expect(edit).toHaveBeenCalledExactlyOnceWith(0,{name:'changed'},expect.any(Function))
          expect(service.showMessage).toHaveBeenCalledWith('done', expect.anything())
        } else {
          expect(edit).not.toHaveBeenCalled()
          expect(service.showMessage).toHaveBeenCalledWith(expect.stringContaining('赋值目标已失效'), 'error')
          expect(service.showMessage).not.toHaveBeenCalledWith('done', expect.anything())
        }
      } finally {first.destroy();second.destroy()}
    })
})

describe('patch delivery targets', () => {
  it.each(['outer','direct','batch','stable'])('preserves confirmed field values across %s',async mode=>{
    const ds=createInlineDataSet('Ticket',[{id:0,name:'A'},{id:1,name:'B'}])
    try {
      const view=ds.getView('Ticket','default')!
      view.setCurrentRow(view.rows[1]!)
      view.setSelectedRows([...view.rows])
      const scope={row:view.rows[0]!}
      const value={codes:[0,1]}
      const edit=vi.spyOn(view,'editRowById').mockImplementation(async()=>{
        if(mode==='batch') value.codes[0]=9
        return true
      })
      vi.spyOn(view,'editActionState').mockReturnValue('enabled')
      const access=view.fieldAccess.bind(view)
      vi.spyOn(view,'fieldAccess').mockImplementation((row,field)=>({...access(row,field),write:'allowed' as const}))
      const patch={action:'patch' as const,target:mode==='batch'?'selected' as const:'scope' as const,
        patch:{name:value},...(mode==='outer'?{}:{confirmMessage:'确认修改'}),
        then:{action:'show-message' as const,message:'done'}}
      const service=createPageService({showConfirm:vi.fn(async()=>{
        if(mode==='outer'||mode==='direct') value.codes[0]=9
        return true
      })})
      const ctx=createActionContext({getPageService:()=>service,getDataSource:()=>view})
      await executeActionDescriptor(mode==='outer'?{action:'confirm',message:'确认',onConfirm:patch}:patch,ctx,{scope})
      expect(edit).toHaveBeenCalledTimes(mode==='stable'||mode==='batch'?1:0)
      if(mode==='stable'||mode==='batch') expect(edit).toHaveBeenCalledWith(0,{name:{codes:[0,1]}},expect.any(Function))
      if(mode!=='stable') expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
    } finally {ds.destroy()}
  })

  it.each(['current','replace','scope','field','key','denied','wrong-id','outer','cancel','confirmed','stable','batch','batch-change','late-key'])(
    'rechecks the original patch after %s', async change => {
      const ds = createInlineDataSet('Ticket', [{id:0,name:'A',other:1},{id:1,name:'B',other:0}])
      try {
        const view = ds.getView('Ticket', 'default')!
        const scope = {row:view.rows[0]!}
        view.setCurrentRow(scope.row)
        const batch = change.startsWith('batch')
        if (batch) view.setSelectedRows([...view.rows])
        const edit = vi.spyOn(view,'editRowById').mockImplementation(async () => {
          if (change === 'late-key') scope.row['id'] = 9
          if (change === 'batch-change') view.setSelectedRows([])
          return true
        })
        let writable = true
        vi.spyOn(view,'editActionState').mockReturnValue('enabled')
        const access = view.fieldAccess.bind(view)
        vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field),
          read:'masked' as const, write:writable ? 'allowed' as const : 'denied' as const}))
        const prompt = {field:'name'}
        const target = batch ? 'selected' as const : ['scope','stable'].includes(change) ? 'scope' as const : 'current' as const
        const decorated = ['cancel','confirmed'].includes(change)
        const patch = {action:'patch' as const,target,
          ...(change === 'wrong-id' ? {idField:'other'} : {}),
          ...(decorated ? {confirmMessage:'确认修改'} : {}),
          ...(batch || decorated || change === 'outer' ? {patch:{name:'new'}} : {prompt}),
          then:{action:'show-message' as const,message:'done'}}
        const service = createPageService({
          showPrompt:vi.fn(async () => {
            if (change === 'stable' || change === 'current') view.setCurrentRow(view.rows[1]!)
            if (change === 'scope') scope.row = view.rows[1]!
            if (change === 'replace') view.replaceRows([{id:0,name:'replacement'}])
            if (change === 'field') prompt.field = 'other'
            if (change === 'key') scope.row['id'] = 1
            if (change === 'denied') writable = false
            return 'new'
          }),
          showConfirm:vi.fn(async () => {
            if (change === 'outer' || change === 'confirmed') view.setCurrentRow(view.rows[1]!)
            return change !== 'cancel'
          }),
        })
        const ctx = createActionContext({getPageService:()=>service,getDataSource:()=>view})
        await executeActionDescriptor(change === 'outer' ? {action:'confirm',message:'确认',onConfirm:patch} : patch,ctx,{scope})
        if (decorated) expect(service.showConfirm).toHaveBeenCalledOnce()
        if (change === 'stable') expect(service.showPrompt).toHaveBeenCalledWith(expect.anything(), expect.anything(), {defaultValue:''})
        if (change === 'batch-change' || change === 'late-key') expect(service.showMessage).not.toHaveBeenCalled()
        if (batch || change === 'stable' || change === 'late-key') expect(edit).toHaveBeenNthCalledWith(1,0,{name:'new'},expect.any(Function))
        if (change === 'batch') expect(edit).toHaveBeenNthCalledWith(2,1,{name:'new'},expect.any(Function))
        expect(edit).toHaveBeenCalledTimes(change === 'batch' ? 2 : batch || change === 'stable' || change === 'late-key' ? 1 : 0)
        if (['batch','stable'].includes(change)) expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
      } finally {ds.destroy()}
    })
})

describe('delete delivery targets', () => {
  it.each(['current','replace','scope','view','key','wrong-id','outer','denied','stable','batch','batch-change','batch-denied','batch-partial'])(
    'preserves original delete targets across %s', async change => {
      const ds = createInlineDataSet('Ticket', [{id:0,name:'private-A',other:1},{id:1,name:'private-B',other:0}])
      try {
        const view = ds.getView('Ticket', 'default')!
        const scope = {row:view.rows[0]!}
        view.setCurrentRow(scope.row)
        const batch = change.startsWith('batch')
        if (batch) view.setSelectedRows([...view.rows])
        let active = true
        let permitted = true
        vi.spyOn(view,'deleteActionState').mockImplementation(() => permitted ? 'enabled' : 'disabled')
        const access = view.fieldAccess.bind(view)
        vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field), read:'masked' as const}))
        const remove = view.removeRow.bind(view)
        const spy = vi.spyOn(view,'removeRow').mockImplementation(async id => {
          if (change === 'batch-partial' && id === 0) return false
          const result = await remove(id)
          if (change === 'batch-change') view.setSelectedRows([])
          if (change === 'batch-denied') permitted = false
          return result
        })
        const service = createPageService({showConfirm:vi.fn(async () => {
          if (['current','stable','outer'].includes(change)) view.setCurrentRow(view.rows[1]!)
          if (change === 'scope') scope.row = view.rows[1]!
          if (change === 'replace') {
            view.replaceRows([{id:0,name:'new'}])
            view.setCurrentRow(view.rows[0]!)
          }
          if (change === 'key') scope.row['id'] = 1
          if (change === 'denied') permitted = false
          if (change === 'view') active = false
          return true
        })})
        const ctx = createActionContext({getPageService:()=>service,getDataSource:()=>view,
          resolveView:key=>active && key === 'S@Ticket@default' ? view : null})
        const target = batch ? 'selected' as const : ['scope','stable'].includes(change) ? 'scope' as const : 'current' as const
        const action = {action:'delete' as const,target,...(change === 'wrong-id' ? {idField:'other'} : {}),
          ...(change === 'view' || batch ? {dataViewKey:'S@Ticket@default'} : {}),
          then:{action:'show-message' as const,message:'done'}}
        await executeActionDescriptor(change === 'outer' ? {action:'confirm',message:'确认',onConfirm:action} : action,ctx,{scope})
        expect(spy.mock.calls.map(([id]) => id)).toEqual(['batch','batch-partial'].includes(change) ? [0,1] : batch || change === 'stable' ? [0] : [])
        expect(view.rows.map(row=>row['id'])).toEqual(change === 'batch' ? [] : change === 'batch-partial' ? [0] : batch || change === 'stable' ? [1]
          : change === 'replace' ? [0] : change === 'key' ? [1,1] : [0,1])
        if (change === 'stable' || change === 'batch') expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
        if (change === 'batch-change') expect(service.showMessage).not.toHaveBeenCalled()
        else if (batch && change !== 'batch') expect(service.showMessage).toHaveBeenCalledWith(expect.stringContaining('1/2'), 'warning')
        expect(JSON.stringify(vi.mocked(service.showConfirm).mock.calls)).not.toContain('private-')
        expect(JSON.stringify(vi.mocked(service.showMessage).mock.calls)).not.toContain('private-')
      } finally {ds.destroy()}
    })
})

describe('tree move targets', () => {
  it.each(['root','zero','missing','masked','null-field','no-scope','no-current','wrong-id','self','current',
    'parent','position','scope','denied','cancel','stable','outer','unrelated','same-key'])('preserves move identity for %s', async change => {
    const ds = createInlineDataSet('Nodes', [{id:0,name:'parent'},{id:1,name:'child',destination:0},{id:2,name:'other'}])
    try {
      const view = ds.getView('Nodes','default')!
      const child = view.rows[1]!
      const scope = {row:child}
      view.setCurrentRow(view.rows[0]!)
      const move = vi.spyOn(view,'moveTreeNode').mockResolvedValue(child)
      let permitted = true
      vi.spyOn(view,'editActionState').mockImplementation(() => permitted ? 'enabled' : 'disabled')
      const access = view.fieldAccess.bind(view)
      vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field),
        read:change === 'masked' ? 'masked' as const : 'visible' as const}))
      const fromField = ['missing','masked','null-field','parent','outer','stable'].includes(change)
      const action = {action:'move' as const, target:change === 'no-scope' ? 'current' as const : 'scope' as const,
        index:0,confirmMessage:'移动节点',then:{action:'show-message' as const,message:'done'},
        ...(fromField ? {targetParentSource:'field' as const,targetParentField:'destination'} : {}),
        ...(change === 'root' ? {newParentId:null} : {}),
        ...(change === 'zero' || change === 'unrelated' ? {newParentId:0} : {}),
        ...(change === 'no-scope' ? {targetParentSource:'scope' as const} : {}),
        ...(change === 'wrong-id' ? {idField:'destination'} : {}),
        ...(change === 'self' ? {newParentId:1} : {})}
      if (change === 'missing') delete child['destination']
      if (change === 'null-field') child['destination'] = null
      if (change === 'no-current') view.setCurrentRow(null)
      const service = createPageService({showConfirm:vi.fn(async () => {
        if (change === 'scope') scope.row = view.rows[2]!
        if (change === 'position') action.index = 1
        if (change === 'same-key') view.updateRowById(0,{name:'replaced'})
        if (change === 'current' || change === 'unrelated') view.setCurrentRow(view.rows[2]!)
        if (change === 'parent' || change === 'outer') child['destination'] = 2
        if (change === 'denied') permitted = false
        return change !== 'cancel'
      })})
      const ctx = createActionContext({getDataSource:()=>view,getPageService:()=>service})
      await executeActionDescriptor(change === 'outer' ? {action:'confirm',message:'确认',onConfirm:action} : action,
        ctx,change === 'no-scope' ? {} : {scope})
      if (['root','zero','stable','unrelated'].includes(change)) {
        expect(service.showConfirm).toHaveBeenCalledOnce()
        expect(move).toHaveBeenCalledExactlyOnceWith(1,change === 'root' ? null : 0,0)
        expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
      } else {
        expect(move).not.toHaveBeenCalled()
        expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
      }
    } finally {ds.destroy()}
  })
})

describe('confirmed local clear', () => {
  it.each(['stable','cursor','replace','rebind','outer','cancel','nested','released','key','denied'])('checks list identity after %s', async change => {
    const first = createInlineDataSet('Ticket', [{id:0,name:'A'},{id:1,name:'B'}])
    const second = createInlineDataSet('Ticket', [{id:0,name:'other'}])
    try {
      const original = first.getView('Ticket', 'default')!, other = second.getView('Ticket', 'default')!
      let active = original, live = true, permitted = true
      for (const view of [original,other]) vi.spyOn(view,'deleteActionState').mockImplementation(() => permitted ? 'enabled' : 'disabled')
      const outer = ['outer','cancel','nested'].includes(change)
      const clear = {action:'clear-rows' as const, dataViewKey:'S@Ticket@default', ...(outer ? {confirmMessage:''} : {}),
        then:{action:'show-message' as const, message:'done'}}
      const service = createPageService({showConfirm:vi.fn(async () => {
        if (change === 'cursor') original.setCurrentRow(original.rows[1]!)
        if (change === 'released') live = false
        if (change === 'denied') permitted = false
        if (change === 'rebind' || outer) active = other
        if (change === 'replace') original.replaceRows([{id:0,name:'new'},{id:1,name:'B'}])
        if (change === 'key') original.rows[0]!['id'] = 9
        return change !== 'cancel'
      })})
      const ctx = createActionContext({getPageService:()=>service, resolveView:()=>active, isCurrent:()=>live})
      const branch = change === 'cancel' ? {onCancel:clear}
        : change === 'nested' ? {onConfirm:{action:'confirm' as const,message:'again',onConfirm:clear}} : {onConfirm:clear}
      await executeActionDescriptor(outer ? {action:'confirm',message:'clear?',...branch} : clear,ctx)
      expect(service.showConfirm).toHaveBeenCalled()
      const valid = change === 'stable' || change === 'cursor'
      expect(original.rows).toHaveLength(valid ? 0 : 2)
      expect(other.rows).toHaveLength(1)
      if (valid) expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
      else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
    } finally {first.destroy();second.destroy()}
  })
})

describe('host command return lifetime',()=>{
  it.each(['stable','prompt','command','method','alert','route','binding'])('checks the original call after %s',async phase=>{
    const data = createInlineDataSet('Result',[])
    const view = data.getView('Result','default')!
    let active = true, route = 'A', bound = true
    const select = vi.fn(async()=>{
      if (phase === 'method') active = false
      return {id:1,name:'original'}
    })
    const invokeHostCommand = vi.fn(async()=>{
      if (phase === 'command') active = false
      return {select}
    })
    const service = createPageService({
      showPrompt:vi.fn(async()=>{if (phase === 'prompt') active=false;return 'ok'}),
      showAlert:vi.fn(async()=>{
        if (phase === 'alert') active=false
        if (phase === 'route') route='B'
        if (phase === 'binding') bound=false
      }),
    })
    try {
      await executeActionDescriptor({
        action:'host-command',command:'ticket.open',input:{key:{$route:'id'}},prompt:{message:'open?'},
        resultMethod:'select',resultDataViewKey:'Result@default',resultAlertTitle:'result',
        successMessage:'success',then:{action:'show-message',message:'next'},
      },createActionContext({isCurrent:()=>active,resolveView:()=>bound?view:null,invokeHostCommand,
        getPageService:()=>service,getRouteQuery:()=>({id:route})}))
      expect(invokeHostCommand).toHaveBeenCalledTimes(phase==='prompt'?0:1)
      expect(select).toHaveBeenCalledTimes(['prompt','command'].includes(phase)?0:1)
      const received = !['prompt','command','method'].includes(phase)
      expect(view.rows).toHaveLength(received?1:0)
      expect(service.showAlert).toHaveBeenCalledTimes(received?1:0)
      if (phase==='stable') {
        expect(service.showMessage).toHaveBeenCalledWith('success','success')
        expect(service.showMessage).toHaveBeenCalledWith('next',expect.anything())
      } else {
        expect(service.showMessage).not.toHaveBeenCalledWith('success','success')
        expect(service.showMessage).not.toHaveBeenCalledWith('next',expect.anything())
        if(!active) expect(service.showMessage).not.toHaveBeenCalled()
      }
    } finally {data.destroy()}
  })
})

it.each(['stable','replace','key','denied','outer','append'])('rechecks loaded children before clearing after %s', async change => {
  const data = createInlineDataSet('Ticket', [{id:0,name:'root'}])
  try {
    const view = data.getView('Ticket','default')!
    const child = {id:1,name:'child'}
    const children = [child]
    view.rows[0]!['children'] = children
    let denied = false
    vi.spyOn(view,'deleteActionState').mockImplementation(row => denied && row === child ? 'disabled' : 'enabled')
    const service = createPageService({showConfirm:vi.fn(async () => {
      if (change === 'replace' || change === 'outer') children[0] = {...child}
      if (change === 'key') child.id = 2
      if (change === 'denied') denied = true
      if (change === 'append') children.push({id:2,name:'new'})
      return true
    })})
    const clear = {action:'clear-rows' as const,dataViewKey:'S@Ticket@default',
      ...(change === 'outer' ? {confirmMessage:''} : {}),then:{action:'show-message' as const,message:'done'}}
    await executeActionDescriptor(change === 'outer' ? {action:'confirm',message:'clear?',onConfirm:clear} : clear,
      createActionContext({getPageService:()=>service,resolveView:()=>view}))
    expect(service.showConfirm).toHaveBeenCalledOnce()
    expect(view.rows).toHaveLength(change === 'stable' ? 0 : 1)
    if (change !== 'stable') expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
  } finally {data.destroy()}
})

it.each(['original','draft','outer','batch','stable'])('checks the ticket field again before dispatch (%s)',async mode=>{
  const ds = createInlineDataSet('Ticket',[{id:0,name:'A'},{id:1,name:'B'}])
  try {
    const view = ds.getView('Ticket','default')!, row = view.rows[0]!
    view.setCurrentRow(view.rows[1]!)
    view.setSelectedRows([...view.rows])
    const access = view.fieldAccess.bind(view)
    vi.spyOn(view,'fieldAccess').mockImplementation((record,field)=>({...access(record,field),
      read:'visible' as const,write:'allowed' as const}))
    vi.spyOn(view,'editActionState').mockReturnValue('enabled')
    if(mode==='stable')view.updateEditingValue(0,'name','draft A')
    const edit = vi.spyOn(view,'editRowById').mockImplementation(async()=>{
      if(mode==='batch')view.updateEditingValue(1,'name','draft B')
      return true
    })
    const service = createPageService({
      showPrompt:vi.fn(async()=>{
        if(mode==='original')row['name']='changed'
        if(mode==='draft')view.updateEditingValue(0,'name','changed')
        return 'new'
      }),
      showConfirm:async()=>{view.updateEditingValue(0,'name','changed');return true},
    })
    const ctx = createActionContext({getPageService:()=>service,getDataSource:()=>view})
    const patch = {action:'patch' as const,target:'scope' as const,prompt:{field:'name'}}
    await executeActionDescriptor(mode==='batch'?{action:'patch',target:'selected',patch:{name:'new'}}
      :mode==='outer'?{action:'confirm',message:'确认',onConfirm:patch}:patch,ctx,{scope:{row}})
    if(mode==='outer')expect(service.showPrompt).not.toHaveBeenCalled()
    if(mode==='stable')expect(service.showPrompt).toHaveBeenCalledWith(expect.anything(),expect.anything(),{defaultValue:'draft A'})
    expect(edit).toHaveBeenCalledTimes(mode==='stable'||mode==='batch'?1:0)
    if(edit.mock.calls.length)expect(edit).toHaveBeenCalledWith(0,{name:'new'},expect.any(Function))
    if(mode==='batch')expect(view.getEditingRow(1)?.['name']).toBe('draft B')
  } finally {ds.destroy()}
})
