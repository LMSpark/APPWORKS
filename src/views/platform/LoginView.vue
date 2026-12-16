<!--
@module app:views/platform/LoginView
职责：登录页宿主：装配登录公开场景的独立运行实例并提供给子组件；登录卡片只承载登录，注册账号与注册租户分层到右侧抽屉。
边界：认证经公开场景的命令视图提交，本页只新增命令行、读取回执并进入企业落点；不直接调用认证接口，不保存凭据。
AI用途：需要理解未登录时如何经 SPARK data 命令视图登录、注册时，用本模块定位宿主编排。
-->
<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="login-title">SPARK 应用工场</h1>
      <p class="login-subtitle">配置驱动，快速配系统</p>
      <p v-if="startupNotice" class="login-status" role="status">{{ startupNotice }}</p>
      <p v-if="loadError" class="login-error" role="alert">{{ loadError }}</p>
      <p v-else-if="!ready" class="login-status" role="status">正在准备登录…</p>
      <template v-else>
        <p v-if="catalogError" class="login-status" role="status">企业目录暂不可用（{{ catalogError }}），请直接输入企业英文简称。</p>
        <div v-if="retryLanding" class="login-links">
          <RendererButton label="重新进入企业" button-type="primary" :disabled="entering" @click="retryEntry" />
          <RendererButton label="返回首页" :disabled="entering" @click="goHome" />
        </div>
        <LoginForm v-else-if="loginId !== undefined" :key="loginId" :data-view-key="keys.login" :record-id="loginId" :rejection="loginRejection"
          v-bind="catalogError ? {} : {catalogKey: keys.catalog}" :disabled="entering" @finish="finishLogin" @rejected="rejectLogin" @leave="goHome" />
        <div v-if="!retryLanding" class="login-links">
          <RendererButton label="注册账号" :link="true" button-type="primary" :disabled="entering || (userId !== undefined && !userHidden)" @click="openUserRegistration" />
          <RendererButton label="注册租户" :link="true" button-type="primary" :disabled="entering || (tenantId !== undefined && !tenantHidden)" @click="openTenantRegistration" />
        </div>
      </template>
    </div>
    <UserRegistrationDrawer v-if="userId !== undefined" :minimized="userHidden" @minimize="userHidden = true" :key="userId" :data-view-key="keys.user" :record-id="userId" :rejection="userRejection"
      :code-data-view-key="keys.code" @finish="result => finishRegistration('user', result)" @rejected="rejectUserRegistration" />
    <TenantRegistrationDrawer v-if="tenantId !== undefined" :minimized="tenantHidden" @minimize="tenantHidden = true" :key="tenantId" :data-view-key="keys.tenant" :record-id="tenantId" :rejection="tenantRejection"
      :code-data-view-key="keys.code" @finish="result => finishRegistration('tenant', result)" @rejected="rejectTenantRegistration" />
  </div>
</template>

<script setup lang="ts">
import {inject, onBeforeUnmount, onMounted, ref} from 'vue'
import {useRouter} from 'vue-router'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, useSparkComponent, type DataViewRecordEditingFinish, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import {getPublicScenarioResource} from '@/registries/system-scenario-registry'
import {loadLowcodePublicScenario} from '@/platform-adapters/data-space/lowcode-public-scenario'
import {enterEnterpriseLanding} from '@/services/tenant/enterprise-landing'
import {LOGIN_STARTUP_NOTICE} from '@/services/tenant/enterprise-session-startup'
import LoginForm from './login/login-form.vue'
import UserRegistrationDrawer from './login/user-registration-drawer.vue'
import TenantRegistrationDrawer from './login/tenant-registration-drawer.vue'

/** 本浏览器记住的上次登录企业英文简称；非凭据。 */
const ENTERPRISE_KEY = 'spark_login_enterprise'
/** 首页经此键请求打开注册抽屉（register / register-tenant），读取后即清除。 */
const LOGIN_TAB_KEY = 'spark_login_tab'
const scenarioId = getPublicScenarioResource('platformLogin').scenarioId
const tables = {catalog: 'EnterpriseCatalog', login: 'LoginRequest', user: 'UserRegistrationRequest',
  tenant: 'EnterpriseRegistrationRequest', code: 'VerificationCodeRequest'} as const
const keys = {catalog: buildDataViewKey(tables.catalog, 'default', scenarioId), login: buildDataViewKey(tables.login, 'default', scenarioId),
  user: buildDataViewKey(tables.user, 'default', scenarioId), tenant: buildDataViewKey(tables.tenant, 'default', scenarioId),
  code: buildDataViewKey(tables.code, 'default', scenarioId)}

const router = useRouter()
const startupNotice = inject(LOGIN_STARTUP_NOTICE, null)?.()
const requestedTab = consumeRequestedTab()

/** 企业简称仅供表单预填，浏览器限制偏好存储时仍允许手选企业。 */
function rememberedEnterprise(): string {
  if (catalogError.value) return ''
  let saved: string | null
  try {saved = localStorage.getItem(ENTERPRISE_KEY)} catch {return ''}
  if (!saved) return ''
  const catalog = view(tables.catalog)
  const matches = catalog.rows.filter(row => catalog.fieldAccess(row, 'shortName').read === 'visible'
    && text(row, 'shortName') === saved)
  return matches.length === 1 ? saved : ''
}

/** 无法读取或消费一次性抽屉提示时，保留登录页的手动注册入口。 */
function consumeRequestedTab(): string | null {
  try {
    const tab = sessionStorage.getItem(LOGIN_TAB_KEY)
    if (tab) sessionStorage.removeItem(LOGIN_TAB_KEY)
    return tab
  } catch {return null}
}

const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'platform-login-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'platform-login-page')

const session = new NativePageRuntimeSession({provide: () => undefined, remove: () => sparkRemove(PAGE_RUNTIME)})
const ready = ref(false), loadError = ref(''), catalogError = ref(''), entering = ref(false)
const userHidden = ref(false), tenantHidden = ref(false)
const loginId = ref<string | number>(), userId = ref<string | number>(), tenantId = ref<string | number>()
const loginRejection = ref(''), userRejection = ref(''), tenantRejection = ref('')
let active = true

function assertCurrent(): void {
  if (!active) throw new Error('PLATFORM_LOGIN_STALE: 登录页已关闭')
}

function view(table: string): DataView {
  const found = session.runtime?.getDataSet(scenarioId)?.getView(table, 'default')
  if (!found) throw new Error(`登录场景缺少 ${table} 视图`)
  return found
}

function receipt(table: string, id: string | number | undefined): Readonly<DataRow> | undefined {
  if (id === undefined) return undefined
  const target = view(table)
  return target.rows.find(row => target.getPkKey(row) === id)
}

function text(row: Readonly<DataRow> | undefined, field: string): string {
  const value = row?.[field]
  return typeof value === 'string' ? value : ''
}

async function addCommand(table: string, initial: DataRow): Promise<string | number> {
  const target = view(table)
  const row = await target.addRow(initial)
  assertCurrent()
  const id = target.getPkKey(row)
  if (id === undefined) throw new Error(`${table} 命令未生成记录身份`)
  target.setCurrentRow(row)
  return id
}

/** 明确失败后原编辑身份已失效：放弃原待提交命令行，以保留的非凭据输入开新行；密码类字段须重新输入。 */
async function reopenCommand(table: string, id: string | number, kept: readonly string[]): Promise<string | number> {
  const target = view(table)
  const stale = receipt(table, id)
  const initial: DataRow = {}
  for (const field of kept) initial[field] = text(stale, field)
  target.discardPendingChanges([id])
  return addCommand(table, initial)
}

async function openLogin(initial: Readonly<{enterpriseName: string; account: string}>): Promise<void> {
  loginRejection.value = ''
  loginId.value = await addCommand(tables.login, {...initial, password: ''})
}

async function rejectLogin(reason: string): Promise<void> {
  const id = loginId.value
  if (!active || id === undefined) return
  try {
    loginId.value = await reopenCommand(tables.login, id, ['enterpriseName', 'account'])
    loginRejection.value = reason
  } catch (cause) {if (active) pageService.showMessage(toErrorMessage(cause), 'error')}
}

async function rejectUserRegistration(reason: string): Promise<void> {
  const id = userId.value
  if (!active || id === undefined) return
  try {
    userId.value = await reopenCommand(tables.user, id, ['enterpriseName', 'account', 'displayName', 'sex', 'channel', 'contact'])
    userRejection.value = reason
  } catch (cause) {if (active) pageService.showMessage(toErrorMessage(cause), 'error')}
}

async function rejectTenantRegistration(reason: string): Promise<void> {
  const id = tenantId.value
  if (!active || id === undefined) return
  try {
    tenantId.value = await reopenCommand(tables.tenant, id,
      ['domainKey', 'englishName', 'chineseName', 'chineseShortName', 'administratorAccount', 'channel', 'verificationAccount'])
    tenantRejection.value = reason
  } catch (cause) {if (active) pageService.showMessage(toErrorMessage(cause), 'error')}
}

async function load(): Promise<void> {
  try {
    const current = session.acquire({pageId: 'platform-login', scenarioIds: [scenarioId],
      loadScenario: id => loadLowcodePublicScenario({name: 'platformLogin', scenarioId: id, assertCurrent})})
    await current.load()
    assertCurrent()
    await Promise.all([tables.login, tables.user, tables.tenant, tables.code].map(name => view(name).refresh()))
    assertCurrent()
    const catalog = view(tables.catalog)
    try {
      await catalog.refresh()
      if (catalog.loadingError) throw catalog.loadingError
    } catch (cause) {catalogError.value = toErrorMessage(cause)}
    assertCurrent()
    sparkProvide(PAGE_RUNTIME, current)
    await openLogin({enterpriseName: rememberedEnterprise(), account: ''})
    ready.value = true
    if (requestedTab === 'register') await openUserRegistration()
    else if (requestedTab === 'register-tenant') await openTenantRegistration()
  } catch (cause) {
    if (active) loadError.value = toErrorMessage(cause)
  }
}

const retryLanding = ref<() => boolean>()

async function retryEntry(): Promise<void> {
  if (!active || entering.value || !retryLanding.value) return
  if (!retryLanding.value()) {
    pageService.showMessage('企业入口已变化，请重新登录', 'warning')
    await openLogin({enterpriseName: '', account: ''})
    retryLanding.value = undefined
    return
  }
  await enter()
}

async function enter(identity?: Readonly<{enterpriseName: string; account: string}>): Promise<void> {
  entering.value = true
  try {
    if (identity) {
      try {localStorage.setItem(ENTERPRISE_KEY, identity.enterpriseName)} catch { /* 偏好写入失败不影响已确认的登录。 */ }
    }
    if (!active) return
    const retry = await enterEnterpriseLanding({router, ui: pageService})
    if (active && retry) retryLanding.value = retry
  } catch (cause) {
    // 应用范围切换会卸载本页，失败只能经全局提示呈现，不得因本页已关闭而吞掉。
    pageService.showMessage(toErrorMessage(cause), 'error')
    if (active) {
      await openLogin(identity ?? {enterpriseName: '', account: ''})
      retryLanding.value = undefined
    }
  } finally {
    if (active) entering.value = false
  }
}

async function finishLogin(result: DataViewRecordEditingFinish): Promise<void> {
  if (!active || result !== 'saved') return
  const row = receipt(tables.login, loginId.value)
  const identity = {enterpriseName: text(row, 'enterpriseName'), account: text(row, 'account')}
  if (text(row, 'outcome') !== 'signed-in' || !identity.enterpriseName) {
    pageService.showMessage('登录已返回，但回执不可读；请重新登录', 'error')
    await openLogin(identity)
    return
  }
  await enter(identity)
}

// 抽屉渲染前也可能再次触发打开。同一页面中两种登记分别占用自己的命令视图。
const openingRegistration = new Set<string>()

async function openUserRegistration(): Promise<void> {
  if (entering.value) return
  if (userId.value !== undefined) {userHidden.value = false; return}
  if (openingRegistration.has(tables.user)) return
  openingRegistration.add(tables.user)
  try {
    userRejection.value = ''
    userId.value = await addCommand(tables.user, {enterpriseName: rememberedEnterprise(), account: '', displayName: '',
      sex: 'F', channel: 'EMAIL', contact: '', verificationCode: '', password: '', confirmPassword: ''})
  } catch (cause) {if (active) pageService.showMessage(toErrorMessage(cause), 'error')}
  finally {openingRegistration.delete(tables.user)}
}

async function openTenantRegistration(): Promise<void> {
  if (entering.value) return
  if (tenantId.value !== undefined) {tenantHidden.value = false; return}
  if (openingRegistration.has(tables.tenant)) return
  openingRegistration.add(tables.tenant)
  try {
    tenantRejection.value = ''
    tenantId.value = await addCommand(tables.tenant, {domainKey: '', englishName: '', chineseName: '', chineseShortName: '',
      administratorAccount: 'admin', administratorPassword: '', channel: 'MOBILE', verificationAccount: '', verificationCode: ''})
  } catch (cause) {if (active) pageService.showMessage(toErrorMessage(cause), 'error')}
  finally {openingRegistration.delete(tables.tenant)}
}

async function finishRegistration(kind: 'user' | 'tenant', result: DataViewRecordEditingFinish): Promise<void> {
  const id = kind === 'user' ? userId.value : tenantId.value
  if (kind === 'user') userId.value = undefined
  else tenantId.value = undefined
  if (!active || result !== 'saved') return
  const row = receipt(kind === 'user' ? tables.user : tables.tenant, id)
  const identity = kind === 'user'
    ? {enterpriseName: text(row, 'enterpriseName'), account: text(row, 'account')}
    : {enterpriseName: text(row, 'domainKey'), account: text(row, 'administratorAccount')}
  const outcome = text(row, 'outcome')
  if (outcome === 'signed-in') {await enter(identity); return}
  if (outcome === 'registered') {
    const notice = kind === 'tenant'
      ? '已收到租户注册回执，自动登录未完成。企业开通状态请向平台核实。'
      : '已收到账号注册回执，自动登录未完成。'
    pageService.showMessage(`${notice}${text(row, 'message')}`, 'warning')
    return
  }
  pageService.showMessage('注册回执不可读，请联系平台核对原申请，避免重复提交', 'error')
}

function goHome(): void {
  void router.replace('/')
}

onMounted(load)
onBeforeUnmount(() => {active = false; session.dispose()})
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.login-card {
  width: 420px;
  padding: 40px 36px 28px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

.login-title {
  text-align: center;
  font-size: 28px;
  font-weight: 700;
  color: #303133;
  margin: 0 0 4px;
}

.login-subtitle {
  text-align: center;
  font-size: 14px;
  color: #909399;
  margin: 0 0 24px;
}

.login-status {
  margin: 0 0 12px;
  color: #909399;
  font-size: 13px;
}

.login-links {
  display: flex;
  justify-content: space-between;
  margin-top: 16px;
}

.login-error {
  margin-top: 12px;
  padding: 8px 12px;
  background: #fef0f0;
  border: 1px solid #fde2e2;
  border-radius: 4px;
  color: #f56c6c;
  font-size: 13px;
  text-align: center;
}

html.dark .login-page {
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
}

html.dark .login-card {
  background: #1d1e1f;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

html.dark .login-title {
  color: #e5eaf3;
}
</style>
