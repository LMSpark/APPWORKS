/**
 * @module app:services/tenant/enterprise-landing
 * 职责：按本企业 ent_config.defaultApplicationId 解析登录落点，并为应用目录提供设为/取消默认应用。
 * 边界：企业配置经入驻场景 tenantEnterprise 视图的 JSON 成员读写，只提交本企业行的 ent_config；
 *   默认应用须在当前可见应用目录中才进入；未设置、不可见或读取失败均提示后进入应用列表，不静默。
 */
import {isNavigationFailure, NavigationFailureType, type Router} from 'vue-router'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {DataRow, DataSet, DataView} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import { getFormalModelView } from '@/platform-adapters/data-space/catalog-dataview'
import { loadLowcodeEnterpriseCatalog } from '@/platform-adapters/tenant/enterprise-catalog'
import { findLowcodeApplicationById, STOPPED_APPLICATION_STATUS } from '@/platform-adapters/application-access/lowcode-application-catalog'
import {APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath, buildApplicationRootPath} from '@/platform-adapters/application-access/application-scope'
import {isCommittedApplicationPage} from '../../platform-adapters/project/project-shell'

const DEFAULT_APPLICATION = {field: 'ent_config', path: ['defaultApplicationId']} as const

function readSingleEnterpriseRow(view: DataView, enterpriseId: string): DataRow | undefined {
  const row = view.rows[0]
  if (!row || view.countReported !== true || view.total !== 1 || view.rows.length !== 1 || view.nextPageAvailable === true
    || view.fieldAccess(row, 'rowid').read !== 'visible' || row['rowid'] !== enterpriseId || view.getPkKey(row) !== enterpriseId) {
    return undefined
  }
  return row
}

/** 本企业默认应用配置；持有目录作用域 DataSet，使用后须 destroy。 */
export class EnterpriseDefaultApplication {
  private saving = false

  private constructor(
    private readonly dataSet: DataSet,
    private readonly view: DataView,
    private readonly recordId: string,
    private readonly assertCurrent: () => void,
  ) {}

  static async load(assertCurrent: () => void): Promise<EnterpriseDefaultApplication> {
    const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
    const assertActive = (): void => {
      if (!authenticationIsCurrent()) throw new Error('企业配置所属登录会话已变化')
      assertCurrent()
    }
    assertActive()
    const session = lowcodeApi.session.get()
    const enterpriseId = session?.enterprise.id?.trim()
    if (!enterpriseId) throw new Error('当前会话缺少企业主键')
    const identityEnterpriseId = session?.identity.enterpriseId?.trim()
    if (identityEnterpriseId && identityEnterpriseId !== enterpriseId) throw new Error('登录人与当前企业身份不一致')
    const dataSet = await loadLowcodeEnterpriseCatalog(assertActive)
    try {
      assertActive()
      const view = getFormalModelView(dataSet, 'Base_Enterprise_Info', 'tenantEnterprise')
      view.queryContext = {...view.queryContext, enterpriseId}
      const result = await view.requestRefresh({defer: false})
      assertActive()
      if (!result.success || result.refreshStatus !== 'read') throw result.error ?? new Error(result.message ?? '企业配置查询未完成')
      if (!readSingleEnterpriseRow(view, enterpriseId)) throw new Error('未读取到唯一的本企业配置记录')
      return new EnterpriseDefaultApplication(dataSet, view, enterpriseId, assertActive)
    } catch (error) {
      dataSet.destroy()
      throw error
    }
  }

  private get row(): DataRow {
    this.assertCurrent()
    const row = readSingleEnterpriseRow(this.view, this.recordId)
    if (!row) throw new Error('未读取到唯一的原企业配置记录')
    return row
  }

  /** 已保存的默认应用 ID；未设置时为空串。 */
  get applicationId(): string {
    const row = this.row
    if (this.view.fieldAccess(row, 'ent_config').read !== 'visible') throw new Error('无权读取企业配置')
    const value = this.view.readFieldMember(row, DEFAULT_APPLICATION)
    if (value === undefined || value === null || value === '') return ''
    if (typeof value !== 'string') throw new Error('企业默认应用配置格式无效')
    return value.trim()
  }

  get writable(): boolean {
    return this.view.fieldAccess(this.row, 'ent_config').write === 'allowed'
  }

  private assertWritableConfig(): void {
    if (!this.writable) throw new Error('无权修改企业配置')
    if (this.view.hasEditingChanges() || this.view.hasUnconfirmedSave) throw new Error('上一次企业配置尚未保存或确认')
  }

  private async refreshApplicationId(): Promise<string> {
    this.assertCurrent()
    const result = await this.view.requestRefresh({defer: false})
    this.assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? new Error(result.message ?? '企业配置读取未完成')
    return this.applicationId
  }

  /** 按同一正式企业键复核旧值和保存结果，只提交该行 ent_config 的默认项目成员。 */
  async save(applicationId: string | null): Promise<void> {
    if (this.saving) throw new Error('本企业默认项目正在保存')
    this.assertWritableConfig()
    const expectedApplicationId = this.applicationId
    this.saving = true
    try {
      if (applicationId !== null) {
        const candidate = await findLowcodeApplicationById(applicationId, this.assertCurrent)
        this.assertCurrent()
        if (!candidate) throw new Error('目标项目不再位于当前可见应用目录')
        if (candidate.appType === undefined) throw new Error('无法确认目标应用的系统状态')
        if (candidate.appType === STOPPED_APPLICATION_STATUS) throw new Error('停用的应用不能设为企业默认项目')
      }
      const currentApplicationId = await this.refreshApplicationId()
      if (currentApplicationId !== expectedApplicationId) throw new Error('默认项目已变化，请按当前配置重新办理')
      this.assertWritableConfig()
      const desired = applicationId ?? ''
      if (currentApplicationId === desired) return
      this.view.updateEditingMember(this.recordId, {...DEFAULT_APPLICATION, value: applicationId ?? undefined})
      try {
        await this.dataSet.saveRecord(this.view, this.recordId)
      } catch (error) {
        if (!this.view.hasUnconfirmedSaveFor([this.recordId])) this.view.discardPendingChanges([this.recordId])
        throw error
      }
      await this.readBackOriginalApplication(desired)
    } finally {
      this.saving = false
    }
  }

  private async readBackOriginalApplication(desired: string): Promise<void> {
    let savedApplicationId: string
    try {
      savedApplicationId = await this.refreshApplicationId()
    } catch (cause) {
      throw new Error('默认应用已提交，但回读失败，请刷新核对', {cause})
    }
    if (savedApplicationId !== desired) {
      throw new Error('默认应用已提交，但回读结果与提交不一致，请刷新核对')
    }
  }

  destroy(): void {
    this.dataSet.destroy()
  }
}

type EnterpriseLanding = Readonly<{applicationId: string} | {level: 'info' | 'warning'; message: string}>

async function resolveEnterpriseLanding(assertCurrent: () => void): Promise<EnterpriseLanding> {
  let config: EnterpriseDefaultApplication
  try {
    config = await EnterpriseDefaultApplication.load(assertCurrent)
  } catch (error) {
    return {level: 'warning', message: `企业默认应用读取失败：${error instanceof Error ? error.message : String(error)}，已进入应用列表`}
  }
  try {
    const applicationId = config.applicationId
    if (!applicationId) return {level: 'info', message: '企业未设置默认应用，已进入应用列表'}
    const application = await findLowcodeApplicationById(applicationId, assertCurrent)
    if (!application) {
      return {level: 'warning', message: '企业默认应用不在当前可见应用中，已进入应用列表'}
    }
    if (application.appType === STOPPED_APPLICATION_STATUS) {
      return {level: 'warning', message: '企业默认应用已停用，已进入应用列表'}
    }
    return {applicationId}
  } catch (error) {
    return {level: 'warning', message: `企业默认应用读取失败：${error instanceof Error ? error.message : String(error)}，已进入应用列表`}
  } finally {
    config.destroy()
  }
}

/** 登录后的统一落点：进入企业默认应用首页，否则提示原因并进入应用列表。 */
export async function enterEnterpriseLanding(input: Readonly<{
  router: Pick<Router, 'replace' | 'currentRoute'>
  ui: Pick<PageServiceCapability, 'showMessage'>
}>): Promise<void> {
  const {router, ui} = input
  const source = router.currentRoute.value
  const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
  const isCurrent = (): boolean => router.currentRoute.value === source && authenticationIsCurrent()
  const landing = await resolveEnterpriseLanding(() => {
    if (!isCurrent()) throw new Error('企业默认应用读取已失效')
  })
  if (!isCurrent()) return
  if ('applicationId' in landing) {
    try {
      const failure = await router.replace(buildApplicationRootPath({projectId: landing.applicationId}))
      if (!failure && isCommittedApplicationPage(router.currentRoute.value, landing.applicationId)) return
      if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
      if (!isCurrent()) return
      ui.showMessage('企业默认应用导航未完成，正在进入应用列表', 'warning')
    } catch (error) {
      if (!isCurrent()) return
      ui.showMessage(`企业默认应用进入失败：${error instanceof Error ? error.message : String(error)}，正在进入应用列表`, 'warning')
    }
  } else {
    ui.showMessage(landing.message, landing.level)
  }
  await router.replace(buildApplicationPath({projectId: APPLICATION_CATALOG_PROJECT_ID}, '/app-list'))
}
