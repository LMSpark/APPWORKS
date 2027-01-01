import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, markRaw, ref} from 'vue'
import ElementPlus, {ElMessageBox} from 'element-plus'
import {PageTool, type PageRuntime} from '@spark-appworks/spark-project-model'
import {FieldCheckbox, PAGE_SERVICE, RendererButton, RendererDialog, Spark, SparkComponentRenderer, SparkPageRenderer, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import ReportCreateDialog from '@/views/features/integration/report/ui/report-create-dialog.vue'
import {createReportRuntime, readPersistedReport} from './report.fixture'
import {createTestPageService} from '../../../support/helpers/page-service-host'

import rule from '@/views/features/integration/report/ui/tool/rule.json?raw'

import script from '@/views/features/integration/report/ui/tool/script.js?raw'
import style from '@/views/features/integration/report/ui/tool/style.css?raw'
import type {SparkNode} from '@spark-appworks/spark-data'

const scenario = 'FB291E325272007AEED8921C28B93CFD'
const infoKey = `${scenario}@Base_ReportInfo@default`
const reportKey = `${scenario}@Base_Report@default`
const appKey = `${scenario}@Base_AppSystemList@default`
const wrappers: VueWrapper[] = []
const runtimes: PageRuntime[] = []

async function respondToConfirmation(label: string): Promise<void> {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box__btns button')).reverse()
    .find(item => item.textContent?.trim() === label)
  if (!button) throw new Error(`确认框按钮不存在: ${label}`)
  button.click()
  await flushPromises()
}

beforeEach(() => {
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open() {
  const tool = new PageTool({pageId: 'report-create-test'})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  const {http, dataSet, runtime, info, report, apps} = await createReportRuntime(scenario, undefined, tool)
  runtimes.push(runtime)
  await info.addRowWithIdentity({field: 'rowid', value: 'I'}, {RptName: '测试报表', modid: 'APP', modname: '应用', version_id: 'V'})
  await report.addRowWithIdentity({field: 'rowid', value: 'V'}, {RptID: 'I', Version: '0', State: '1', isMerg: '0', isDashboards: '0'})
  const closed = vi.fn(), boundInfoId = ref('I')
  let dialog: InstanceType<typeof ReportCreateDialog> | null = null
  const host = {runtime, assertCurrent() {}, invoke(command: string) {
    if (command !== 'reports.connect') return undefined
    return {
      components: {create: ReportCreateDialog},
      capture: (kind: string) => kind === 'create' ? {
        key: 'fixture', infoKey, reportKey, appKey, infoId: boundInfoId.value, reportId: 'V', onClose: closed,
        bind: (target: InstanceType<typeof ReportCreateDialog> | null) => {dialog = target},
        invoke: (action: string) => dialog?.invoke(action),
      } : undefined,
    }
  }}
  const Host = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'report-create-test'})
    sparkProvide(PAGE_SERVICE, createTestPageService())
    return () => h(SparkPageRenderer, {
      pageRuntime: markRaw(runtime), host, autoLoad: false,
      routeSnapshot: {path: '/test', fullPath: '/test', name: null, params: {}, query: {}, hash: ''},
    }, {content: ({children}: {children: SparkNode[]}) => {
      const configuration = children.find(node => node.type === 'RenderReportCreate')
      if (!configuration) throw Error('缺少报表创建工具')
      return h(SparkComponentRenderer, {config: configuration})
    }})
  }})
  const wrapper = mount(Host, {attachTo: document.body, global: {plugins: [ElementPlus, Spark.createPlugin()], stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}}})
  wrappers.push(wrapper)
  await flushPromises()
  const button = (label: string) => {
    const found = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!found) throw new Error(`按钮不存在: ${label}`)
    return found
  }
  const click = async (label: string) => {
    await button(label).get('button').trigger('click')
    await flushPromises()
  }
  return {http, dataSet, runtime, info, report, apps, wrapper, closed, button, click, boundInfoId}
}

describe('报表新增的双记录提交', () => {
  it('从版本规则操作合并与看板，只改变原初始版本草稿', async () => {
    const f = await open()
    const fields = f.wrapper.findAllComponents(FieldCheckbox)
    const dashboards = fields.find(field => field.props('field') === 'isDashboards')
    const merged = fields.find(field => field.props('field') === 'isMerg')
    if (!dashboards || !merged) throw new Error('新增规则缺少初始版本字段')
    await dashboards.get('input').setValue(true)
    expect(f.report.getEditingRow('V')?.['isDashboards']).toBe('1')
    await merged.get('input').setValue(true)
    await flushPromises()
    expect(f.report.getEditingRow('V')).toMatchObject({isMerg: '1', isDashboards: '0'})
    expect(dashboards.props('readonly')).toBe(true)
    expect(f.info.getEditingRow('I')?.['isDashboards']).toBeUndefined()
    expect(f.http.saves).toHaveLength(0)
  })

  it('取消未提交的新增只丢弃两条本地记录', async () => {
    const f = await open()
    await f.click('取消')
    expect(f.closed).toHaveBeenCalledOnce()
    expect(f.info.rows).toHaveLength(0)
    expect(f.report.rows).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  })

  it('回执中断后即使双记录可读也保持原批次待核验，且不会重发新增', async () => {
    const f = await open()
    f.http.beforeSave = vi.fn()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => {
      expect(f.info.hasUnconfirmedSave).toBe(true)
      expect(f.report.hasUnconfirmedSave).toBe(true)
    })
    expect(f.http.saves).toHaveLength(2)
    expect(f.wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    f.wrapper.getComponent(RendererDialog).vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    f.report.updateEditingValue('V', 'Version', '核验前的新版本名')
    const save = vi.spyOn(f.dataSet, 'saveChanges')
    await f.click('核验原保存结果')
    expect(save).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('仍缺少原请求终态')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.report.getEditingPatch('V')).toMatchObject({Version: '核验前的新版本名'})
    const persisted = await readPersistedReport(scenario, f.http)
    expect(f.http.saves).toHaveLength(2)
    expect(f.http.beforeSave).toHaveBeenCalledOnce()
    expect(persisted.info.rows).toMatchObject([{rowid: 'I', version_id: 'V'}])
    expect(persisted.versions.rows).toMatchObject([{rowid: 'V', RptID: 'I', Version: '0'}])
  })

  it('明确拒绝后仍可取消，不向服务端写入', async () => {
    const f = await open()
    f.http.rejectNextSave = true
    await f.click('确定')
    expect(f.info.hasUnconfirmedSave).toBe(false)
    expect(f.report.hasUnconfirmedSave).toBe(false)
    expect(f.closed).not.toHaveBeenCalled()
    await f.click('取消')
    expect(f.closed).toHaveBeenCalledOnce()
    expect(f.info.rows).toHaveLength(0)
    expect(f.report.rows).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  })

  it('新增已派发但未收到回执，独立重开为空时仍锁定两条原草稿', async () => {
    const f = await open()
    f.http.beforeSave = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error('派发后连接中断'))
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    expect(f.http.saves).toHaveLength(0)
    await f.click('核验原保存结果')
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '确定')).toBe(false)
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.http.saves).toHaveLength(0)
    await f.click('核验原保存结果')
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.closed).not.toHaveBeenCalled()
    const persisted = await readPersistedReport(scenario, f.http)
    expect(persisted.info).toMatchObject({rows: [], total: 0})
    expect(persisted.versions).toMatchObject({rows: [], total: 0})
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.beforeSave).toHaveBeenCalledOnce()
    expect(f.http.saves).toHaveLength(0)
  })

  it('部分生效的原批次保持待核验，不允许关闭或重发', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    f.http.records['Base_Report'] = []
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.closed).not.toHaveBeenCalled()
    const persisted = await readPersistedReport(scenario, f.http)
    expect(persisted.info.rows).toMatchObject([{rowid: 'I', version_id: 'V'}])
    expect(persisted.versions).toMatchObject({rows: [], total: 0})
    expect(f.http.saves).toHaveLength(2)
  })

  it('放弃核验需要明确确认，并保留服务端可能已生效的记录', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    f.http.records['Base_Report'] = []
    await f.click('核验原保存结果')
    await f.click('放弃核验并返回')
    await respondToConfirmation('继续核验')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    await f.click('放弃核验并返回')
    await respondToConfirmation('放弃核验')
    expect(f.closed).toHaveBeenCalledWith('abandoned')
    expect(f.info.hasUnconfirmedSave).toBe(false)
    expect(f.report.hasUnconfirmedSave).toBe(false)
    expect(f.info.rows).toHaveLength(0)
    expect(f.report.rows).toHaveLength(0)
    expect(f.http.records['Base_ReportInfo']).toMatchObject([{rowid: 'I'}])
    expect(f.http.records['Base_Report']).toHaveLength(0)
    expect(f.http.saves).toHaveLength(2)
  })

  it('原提交后出现其他编辑时不放弃捕获或丢弃新修改', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    f.report.updateEditingValue('V', 'Version', '后来修改')
    await f.click('放弃核验并返回')
    await respondToConfirmation('放弃核验')
    expect(document.body.textContent).toContain('还有其他待处理修改')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.report.getEditingRow('V')?.['Version']).toBe('后来修改')
    expect(f.http.saves).toHaveLength(2)
  })

  it('确认期间原记录身份变化时保留原捕获和两条本地记录', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    await f.click('放弃核验并返回')
    f.boundInfoId.value = 'OTHER'
    await flushPromises()
    await respondToConfirmation('放弃核验')
    expect(document.body.textContent).toContain('原提交身份已变化')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.saves).toHaveLength(2)
  })

  it('来源不支持放弃时保留原捕获和本地新增', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    vi.spyOn(f.info, 'abandonUnconfirmedSave').mockReturnValueOnce(false)
    await f.click('放弃核验并返回')
    await respondToConfirmation('放弃核验')
    expect(document.body.textContent).toContain('原来源不支持放弃核验')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.report.hasUnconfirmedSave).toBe(true)
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.saves).toHaveLength(2)
  })

  it('放弃过程中断且原核验状态已改变时保留草稿并禁止重发', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    vi.spyOn(f.report, 'abandonUnconfirmedSave').mockReturnValueOnce(false)
    await f.click('放弃核验并返回')
    await respondToConfirmation('放弃核验')
    expect(document.body.textContent).toContain('原核验状态已改变')
    expect(document.body.textContent).toContain('报表ID I、版本ID V')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.button('确定').props('disabled')).toBe(true)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(2)
  })

  it('确认框异常时明确显示错误而不是当成取消', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasUnconfirmedSave).toBe(true))
    vi.spyOn(ElMessageBox, 'confirm').mockRejectedValueOnce(new Error('确认框不可用'))
    await f.click('放弃核验并返回')
    expect(document.body.textContent).toContain('确认框不可用')
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('不接管其他入口的未知提交，也不丢弃本窗草稿', async () => {
    const f = await open()
    f.http.failAfterWrite = true
    await expect(f.dataSet.saveChanges({views: [{tableName: f.info.tableName, viewId: f.info.viewId, ids: ['I']}]})).rejects.toThrow()
    await flushPromises()
    expect(f.info.hasUnconfirmedSave).toBe(true)
    expect(f.button('确定').props('disabled')).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(document.body.textContent).toContain('其他操作的待核验提交')
    f.wrapper.getComponent(RendererDialog).vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.saves).toHaveLength(1)
  })

  it('新增已确认但权限回读失败时只重读权限，不重做新增', async () => {
    const f = await open()
    let blocked = true
    f.http.beforeDefinitionRead = async () => {if (blocked) throw new Error('权限回读中断')}
    await f.click('确定')
    await vi.waitFor(() => expect(f.info.hasPendingSavedRowPermissions).toBe(true))
    expect(f.http.saves).toHaveLength(2)
    expect(f.closed).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('尚需回读')
    blocked = false
    await f.click('回读已保存权限')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledOnce())
    expect(f.info.hasPendingSavedRowPermissions).toBe(false)
    expect(f.report.hasPendingSavedRowPermissions).toBe(false)
    expect(f.http.saves).toHaveLength(2)
  })

  it('没有双视图新增回执时不将剩余草稿报告为成功', async () => {
    const f = await open()
    vi.spyOn(f.dataSet, 'saveChanges').mockResolvedValueOnce({success: true, data: {
      viewCount: 0, appliedEditingRows: 0, failedEditingRows: 0, createdCount: 0, savedCount: 0, deletedCount: 0,
      failedCount: 0, failedViews: [], viewResults: [],
    }})
    await f.click('确定')
    expect(f.closed).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('待保存或缺少确认回执')
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
  })

  it.each([true, false])('已确认一条时保留回执，用户显式继续提交另一条（汇总成功=%s）', async success => {
    const f = await open()
    vi.spyOn(f.dataSet,'prepareSaveJournal').mockImplementation(()=>f.dataSet.saveJournal)
    const save = f.dataSet.saveChanges.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(async () => {
      const partial = await save({views: [{tableName: f.info.tableName, viewId: f.info.viewId, ids: ['I']}]})
      if (!partial.success) throw partial.error ?? new Error('首条记录未保存')
      const message = '另一条尚未提交'
      return success ? {...partial, success: true, message} : {...partial, success: false, message}
    })
    await f.click('确定')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.http.saves.map(item => item.table)).toEqual(['Base_ReportInfo'])
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    await f.click('保存剩余记录')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledOnce())
    expect(f.http.saves.map(item => item.table)).toEqual(['Base_ReportInfo', 'Base_Report'])
  })

  it('宿主记录身份变化后不操作旧草稿，也不提交新目标', async () => {
    const f = await open()
    f.boundInfoId.value = 'OTHER'
    await flushPromises()
    expect(document.body.textContent).toContain('原报表编辑身份已变化')
    expect(f.button('确定').props('disabled')).toBe(true)
    f.wrapper.getComponent(RendererDialog).vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.saves).toHaveLength(0)
  })

  it('应用名称回填失败时展示错误并保留两个草稿', async () => {
    const f = await open()
    f.info.updateEditingValue('I', 'modname', '旧名称')
    vi.spyOn(f.info, 'updateEditingValue').mockImplementation(() => {throw new Error('应用名称不可修改')})
    await f.click('确定')
    expect(document.body.textContent).toContain('应用名称不可修改')
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.info.dirtyTracking.isPendingCreate('I')).toBe(true)
    expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
    expect(f.http.saves).toHaveLength(0)
  })
})

it.each([' APP', 'APP '])('应用引用 %j 不得借用相近键的名称提交报表和版本', async id => {
  const f = await open()
  f.info.updateEditingValue('I', 'modid', id)
  f.info.updateEditingValue('I', 'modname', '原草稿')
  await f.click('确定')
  expect(f.http.saves).toHaveLength(0)
  expect(f.info.getEditingRow('I')).toMatchObject({modid: id, modname: '原草稿'})
  expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
  f.info.updateEditingValue('I', 'modid', 'APP')
  await f.click('确定')
  await vi.waitFor(() => expect(f.http.saves).toHaveLength(2))
  expect(f.http.records['Base_ReportInfo']).toMatchObject([{rowid: 'I', modid: 'APP', modname: '应用'}])
})

it.each(['隐藏', '空白', '范围收窄'])('应用名称或目录%s时不覆盖原报表头，恢复后再提交', async mode => {
  const f = await open()
  const table = 'Base_AppSystemList'
  const app = f.http.records[table]![0]!
  f.info.updateEditingValue('I', 'modname', '原草稿')
  if (mode === '隐藏') f.http.hiddenFields[table] = ['AppDesc']
  if (mode === '空白') app['AppDesc'] = ' '
  if (mode === '范围收窄') f.apps.filterExpression = {field: 'rowid', operator: 'eq', value: 'APP'}
  await f.apps.refresh()
  await f.click('确定')
  expect(f.http.saves).toHaveLength(0)
  expect(f.info.getEditingRow('I')?.['modname']).toBe('原草稿')
  expect(f.report.dirtyTracking.isPendingCreate('V')).toBe(true)
  f.apps.filterExpression = undefined
  delete f.http.hiddenFields[table]
  app['AppDesc'] = '应用'
  await f.apps.refresh()
  await f.click('确定')
  await vi.waitFor(() => expect(f.http.saves).toHaveLength(2))
  expect(f.http.records['Base_ReportInfo']).toMatchObject([{rowid: 'I', modname: '应用'}])
})
