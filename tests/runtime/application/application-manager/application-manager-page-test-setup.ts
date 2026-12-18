import {afterEach, beforeEach, vi} from 'vitest'
import {config, type VueWrapper} from '@vue/test-utils'
import {ElMessage} from 'element-plus'
import {registerAllRenderers} from '@spark-appworks/spark-component'
import {createApplicationManagerPageHarness, settle, type ApplicationManagerEntryState} from './application-manager-page-harness'
import {api, resetApplicationManagerFixture} from './application-manager.fixture'
import {pagedata} from '../../page/api-provider/api-provider.fixture'

const confirmBox = vi.hoisted(() => vi.fn<(message: string, title: string) => Promise<string>>())
const pageUi = vi.hoisted(() => ({showMessage: vi.fn<(message: string, type?: string) => void>()}))
vi.mock('element-plus', async importOriginal => {
  const original = await importOriginal<typeof import('element-plus')>()
  return {...original, ElMessageBox: {...original.ElMessageBox, confirm: confirmBox}}
})
const pageMocks = vi.hoisted(() => ({submitDocument: vi.fn()}))
const defaultApp = vi.hoisted(() => {
  let recovery: 'receipt' | 'readback' | null = null
  const state = {id: '', writable: true, destroyed: 0,
    get recovery(): 'receipt' | 'readback' | null {return recovery},
    set recovery(value) {recovery = value},
    save: vi.fn(async (id: string | null, _expected?: string) => { state.id = id ?? '' }),
    verify: vi.fn(async () => {state.recovery = null; state.id = 'APP-1'}),
    checkExit: vi.fn(async (id: string) => {if (state.id === id) throw Error('请先清除或改设企业默认项目')})}
  return state
})
const entryState = vi.hoisted((): ApplicationManagerEntryState => ({selected:'APP', pendingActivation:null, dynamic:null}))

vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const original = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...original, getDynamicRouter: () => entryState.dynamic ?? original.getDynamicRouter(),
    getNavHomePath: () => entryState.dynamic?.getNavTree()?.homePath ?? original.getNavHomePath()}
})
const session = vi.hoisted(() => ({revision: 0, identity: {userId: 'USER-1', enterpriseId: 'ENT-1'}, enterprise: {id: 'ENT-1', shortName: 'ME'}}))

vi.mock('@/services/tenant/enterprise-landing', () => ({EnterpriseDefaultApplication: {load: async () => ({
  get applicationId() {return defaultApp.id},
  get writable() {return defaultApp.writable},
  get recoveryAction() {return defaultApp.recovery},
  get blocksDeparture() {return defaultApp.recovery === 'receipt'},
  save: (...args: Parameters<typeof defaultApp.save>) => defaultApp.save(...args),
  verifyOriginalSave: () => defaultApp.verify(),
  assertNotReferenced: (id: string) => defaultApp.checkExit(id),
  destroy: () => { defaultApp.destroyed++ },
})}}))

vi.mock('@/platform-adapters/resources/application/project-blueprint-document', () => ({
  submitBlueprintDocument: (...args: unknown[]) => pageMocks.submitDocument(...args),
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  hasLowcodeSession: () => true,
  lowcodeApi: {
    platform: {captureAuthenticationScope: () => {
      const revision = session.revision
      return () => session.revision === revision
    }, cancelPendingApplicationSelection() {}},
    readRequestScope: (...args: unknown[]) => api.service.readRequestScope(...args),
    session: {get: () => session, get revision() {return session.revision}},
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
  },
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('应用管理页不写场景文件')},
    uploadTextVersion: async () => {throw new Error('应用管理页不写场景版本')},
  },
  readLowcodePrincipal: () => ({applicationId: entryState.selected}),
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-entry', () => ({
  activateLowcodeApplication: async (project: string, signal: AbortSignal, beforeCommit: (target: {id: string; appType: string}) => void | Promise<void>) => {
    if (project === 'APP-1') await entryState.pendingActivation?.()
    signal.throwIfAborted()
    await beforeCommit({id: project, appType: '4'})
    entryState.selected = project
    return {assertCurrent() {if (entryState.selected !== project) throw new Error('原项目已失效')}}
  },
  enterLowcodeApplicationCatalog: () => {
    entryState.selected = null
    return {assertCurrent() {if (entryState.selected !== null) throw new Error('原目录已失效')}}
  },
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {
    readScope: () => 'scope',
    readText: async (id: string) => pagedata[id] ?? null,
    writeText: async () => {throw new Error('应用管理页不写场景文件')},
  }}),
}))

const {default: ApplicationManagerPage} = await import('@/views/features/application/application-manager/ui/application-manager-page.vue')
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
export let http: ReturnType<typeof resetApplicationManagerFixture>
beforeEach(() => {
  http = resetApplicationManagerFixture()
  Object.assign(defaultApp, {id: '', writable: true, destroyed: 0, recovery: null})
  defaultApp.save.mockClear()
  defaultApp.verify.mockClear()
  defaultApp.checkExit.mockClear()
  confirmBox.mockReset().mockResolvedValue('confirm')
  pageMocks.submitDocument.mockReset()
  pageUi.showMessage.mockClear()
  pageMocks.submitDocument.mockResolvedValue({
    projectId: 'APP-1', kind: 'requirements-specification', status: 'submitted',
    coverage: 'legacy-menu-scope', message: '提交回执格式未知；文档生成状态未知',
  })
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

export function buttons(label: string): HTMLButtonElement[] {
  return [...document.body.querySelectorAll('button')].filter(item => item.textContent?.trim() === label)
}
export function button(label: string, index = 0): HTMLButtonElement {
  const found = buttons(label)[index]
  if (!found) throw new Error(`按钮不存在: ${label}`)
  return found
}
export async function click(label: string, index = 0): Promise<void> {
  button(label, index).click()
  await settle()
}
/** 列表行内按钮按行序出现；index 为该标签在可见行中的序号。 */
export function rowButtonFor(wrapper: VueWrapper, rowText: string, label: string): HTMLButtonElement {
  const row = wrapper.findAll('.el-table__body tr').find(item => item.text().includes(rowText))
  const found = row?.findAll('button').find(item => item.text().trim() === label)
  if (!found) throw new Error(`行 ${rowText} 缺少按钮 ${label}`)
  return found.element
}
export const bodyText = () => document.body.textContent ?? ''
export const inputValues = () => [...document.body.querySelectorAll<HTMLInputElement>('.el-dialog input')].map(input => input.value)

export function databasePicker(): HTMLElement {
  const dialog = [...document.body.querySelectorAll<HTMLElement>('.el-dialog')]
    .find(item => item.querySelector('.renderer-dialog-title')?.textContent?.trim() === '选择数据库')
  if (!dialog) throw new Error('未打开数据库选择器')
  return dialog
}
export async function pickDatabase(label: string, action = '确定'): Promise<void> {
  const row = [...databasePicker().querySelectorAll('.el-table__body tr')].find(item => item.textContent?.includes(label))
  const confirm = [...row?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === action)
  if (!confirm) throw new Error(`数据库候选缺少 ${label} 或 ${action} 入口`)
  confirm.click()
  await settle()
}

function clearEntry() {
  entryState.selected = 'APP'
  entryState.pendingActivation = null
  entryState.dynamic = null
}

afterEach(clearEntry)

export const {open, setupEntry} = createApplicationManagerPageHarness({
  ApplicationManagerPage, wrappers, entryState, clearEntry,
  showMessage: (message, type = 'info') => {pageUi.showMessage(message, type); ElMessage({message, type})},
  showConfirm: async (message, title) => confirmBox(message, title ?? '确认').then(() => true, () => false),
})

export async function fillCreate(view: Awaited<ReturnType<typeof open>>['view']): Promise<void> {
  await click('新增')
  const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
  const appId = String(main.rows[0]?.['rowid'] ?? '')
  for (const [field, value] of [['AppName', 'n'], ['AppDesc', 'd'], ['WebUrl', '/n']]) main.updateEditingValue(appId, field!, value)
  owner.updateEditingValue(owner.getPkKey(owner.currentRow!)!, 'UserIdField', 'USER-1')
  await click('选择')
  await pickDatabase('server 1')
}

export {confirmBox, defaultApp, entryState, pageMocks, pageUi, session}

export async function pickReference(label: string): Promise<void> {
  const row = [...document.body.querySelectorAll('.el-dialog .el-table__body tr')].find(item => item.textContent?.includes(label))
  const confirm = [...row?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '确定')
  if (!confirm) throw new Error(`候选缺少 ${label}`)
  confirm.click()
  await settle()
}
