/**
 * @module app:services/project/enterprise-landing
 * 职责：按本企业 ent_config.defaultApplicationId 解析登录落点，并为应用目录提供设为/取消默认应用。
 * 边界：企业配置经入驻场景 tenantEnterprise 视图的 JSON 成员读写，只提交本企业行的 ent_config；
 *   默认应用须在当前可见应用目录中才进入；未设置、不可见或读取失败均提示后进入应用列表，不静默。
 * AI用途：追踪企业默认应用从配置读取到可见目录核对以及写入后的恢复。
 */
import {isNavigationFailure, NavigationFailureType, type Router} from 'vue-router'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {DataRow, DataSet, DataSetSaveJournal, DataView} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import { getFormalModelView } from '@/platform-adapters/data-space/catalog-dataview'
import { loadLowcodeEnterpriseCatalog } from '@/platform-adapters/tenant/enterprise-catalog'
import {saveEnterpriseConfiguration} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-dispatch'
import {assertDefaultApplicationTarget, configValueMatch, ENTERPRISE_DEFAULT_APPLICATION, readEnterpriseConfigRow} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback'
import { findLowcodeApplicationById, getDefaultApplicationStatusIssue } from '@/platform-adapters/application-access/lowcode-application-catalog'
import {APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {isCommittedApplicationPage, isCommittedCatalogPage} from '../../platform-adapters/project/project-shell'
import {captureEnterpriseLandingNavigation, replaceEnterpriseDefaultApplication} from '../project/navigation/project-navigation-guard'

/** 保留企业默认应用期望值，区分原批回执核验与已提交后的只读回查。 */
type DefaultApplicationRecovery =
  | Readonly<{
    /** 标记按原保存回执恢复的处理分支。 */
    kind: 'receipt'; batchId: string;
    /** 原提交期望的默认应用身份与匹配条件。 */
    desired: DefaultApplicationExpectation
  }>
  | Readonly<{
    /** 标记按原保存回执恢复的处理分支。 */
    kind: 'readback';
    /** 原提交期望的默认应用身份与匹配条件。 */
    desired: DefaultApplicationExpectation
  }>

/** 本企业默认应用配置；持有目录作用域 DataSet，使用后须 destroy。 */
export class EnterpriseDefaultApplication {
  private saving = false
  private recovery: DefaultApplicationRecovery | null = null

  /** 固定企业目录中的原配置行和视图，后续操作沿同一执行域复核。 */
  private constructor(
    private readonly dataSet: DataSet,
    private readonly view: DataView,
    private readonly recordId: string,
    private readonly assertCurrent: () => void,
  ) {}

  /** 按当前企业和登录人读取默认应用配置。 */
  static async load(assertCurrent: () => void): Promise<EnterpriseDefaultApplication> {
    const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
    const assertActive = (): void => {
      if (!authenticationIsCurrent()) throw new Error('企业配置所属登录会话已变化')
      assertCurrent()
    }
    assertActive()
    const enterpriseId = requireCurrentEnterpriseId(lowcodeApi.session.get())
    const dataSet = await loadLowcodeEnterpriseCatalog(assertActive)
    try {
      assertActive()
      const view = getFormalModelView(dataSet, 'Base_Enterprise_Info', 'tenantEnterprise')
      if (view.viewId !== 'tenantEnterprise') throw Error('本企业配置视图绑定错误')
      view.queryContext = {...view.queryContext, enterpriseId}
      const result = await view.requestRefresh({defer: false})
      assertActive()
      if (!result.success || result.refreshStatus !== 'read') throw new Error(result.message ?? '企业配置查询未完成')
      if (!readEnterpriseConfigRow(view, enterpriseId)) throw new Error('未读取到唯一的本企业配置记录')
      return new EnterpriseDefaultApplication(dataSet, view, enterpriseId, assertActive)
    } catch (error) {
      dataSet.destroy()
      throw error
    }
  }

  private get row(): DataRow {
    this.assertCurrent()
    const row = readEnterpriseConfigRow(this.view, this.recordId)
    if (!row) throw new Error('未读取到唯一的原企业配置记录')
    return row
  }

  /** 已保存的默认应用 ID。已读取的空配置返回空串，配置字段缺失或不可读时抛出错误。 */
  get applicationId(): string {
    const row = this.row
    const {field} = ENTERPRISE_DEFAULT_APPLICATION
    if (this.view.fieldAccess(row, field).read !== 'visible') throw new Error('无权读取企业配置')
    if (!Object.hasOwn(row, field) || row[field] === undefined) throw new Error('原企业查询缺少企业配置字段')
    const value = this.view.readFieldMember(row, ENTERPRISE_DEFAULT_APPLICATION)
    if (value === undefined || value === null || value === '') return ''
    if (typeof value !== 'string') throw new Error('企业默认应用配置格式无效')
    return value
  }

  /** 当前正式查询是否允许修改默认应用配置。 */
  get writable(): boolean {
    return this.view.fieldAccess(this.row, ENTERPRISE_DEFAULT_APPLICATION.field).write === 'allowed'
  }

  /** 原回执未知和已收到回执后的读取失败使用不同的续办动作。 */
  get recoveryAction(): DefaultApplicationRecovery['kind'] | null {
    try {this.assertCurrent()} catch {return null}
    return this.recovery?.kind ?? (this.view.hasUnconfirmedSave ? 'receipt' : null)
  }

  /** 同一会话内保护正在派发或回执未知的操作，避免释放原查询。 */
  get blocksDeparture(): boolean {
    try {this.assertCurrent()} catch {return false}
    return this.saving || this.recovery?.kind === 'receipt' || this.view.hasUnconfirmedSave
  }

  /** 回执核验与配置回读均限定在保存时的企业。 */
  private assertOriginalEnterprise(): void {
    this.assertCurrent()
    if (this.view.queryContext['enterpriseId'] !== this.recordId) throw Error('本企业配置查询目标已变化')
  }

  private async refreshApplicationId(): Promise<string> {
    this.assertOriginalEnterprise()
    const result = await this.view.requestRefresh({defer: false})
    this.assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? new Error(result.message ?? '企业配置读取未完成')
    return this.applicationId
  }

  /** 项目会话提交前用原企业视图确认自动落点仍是正式默认项目。 */
  async confirmLandingTarget(applicationId: string): Promise<void> {
    if (await this.refreshApplicationId() !== applicationId) {
      throw Error('企业默认项目已变更，请从应用列表重新选择')
    }
  }

  private assertWritableConfig(): void {
    this.assertCurrent()
    if (this.view.hasEditingChanges() || this.recoveryAction) throw Error('上一次企业配置尚未保存或确认')
    if (!this.writable) throw Error('无权修改企业配置')
  }

  /** 停用或删除前按本企业原键重新读取，保留原配置和未结算操作。 */
  async assertNotReferenced(applicationId: string): Promise<void> {
    const assertAvailable = () => {
      this.assertCurrent()
      if (this.saving || this.recoveryAction || this.view.hasEditingChanges()) throw Error('上一次企业默认项目配置尚未确认')
    }
    assertAvailable()
    const current = await this.refreshApplicationId()
    assertAvailable()
    if (current) assertDefaultApplicationTarget(current)
    if (current === applicationId) throw Error('该应用仍是本企业默认项目，请先清除或改设企业默认项目')
  }

  /** 按办理时所见旧值重新读取同一企业，并在新快照上只编辑默认项目成员。 */
  async save(applicationId: string | null, expectedApplicationId?: string): Promise<void> {
    if (this.saving) throw new Error('本企业默认项目正在保存')
    this.assertWritableConfig()
    const expected = expectedApplicationId ?? this.applicationId
    this.saving = true
    try {
      const currentApplicationId = await this.refreshApplicationId()
      if (currentApplicationId !== expected) throw Error('默认项目已变化，请按当前配置重新办理')
      const assertConfig = this.view.captureReadResult()
      if (applicationId !== null) {
        assertDefaultApplicationTarget(applicationId)
        const candidate = await findLowcodeApplicationById(applicationId, this.assertCurrent)
        this.assertCurrent()
        if (candidate?.id !== applicationId) throw Error('目标项目不再位于当前可见应用目录')
        const issue = getDefaultApplicationStatusIssue(candidate)
        if (issue) throw Error(issue.setting)
      }
      assertConfig()
      if (this.applicationId !== expected) throw Error('默认项目已变化，请按当前配置重新办理')
      this.assertWritableConfig()
      const id = applicationId ?? ''
      if (currentApplicationId === id) return
      this.view.updateEditingMember(this.recordId, {...ENTERPRISE_DEFAULT_APPLICATION, value: applicationId ?? undefined})
      const {field} = ENTERPRISE_DEFAULT_APPLICATION
      const submitted = this.view.getEditingPatch(this.recordId)?.[field]
      if (typeof submitted !== 'string') throw Error('未取得默认应用的企业配置修改')
      const desired = {id, matches: configValueMatch(field, submitted)}
      try {
        await saveEnterpriseConfiguration(this.view, this.assertCurrent,
          () => this.dataSet.saveRecord(this.view, this.recordId, {discardNotApplied: true}))
      } catch (cause) {
        if (this.view.hasUnconfirmedSave) {
          const journal = this.dataSet.saveJournal
          if (journal.batchId && this.originalJournalRow(journal)?.state === 'unknown') {
            this.recovery = {kind: 'receipt', batchId: journal.batchId, desired}
          }
        }
        throw cause
      }
      this.assertCurrent()
      this.recovery = {kind: 'readback', desired}
      await this.readBackOriginalApplication(desired)
    } finally {this.saving = false}
  }

  private originalJournalRow(journal: DataSetSaveJournal): DataSetSaveJournal['views'][number] | undefined {
    const item = journal.views[0]
    if (journal.views.length === 1 && item?.owner === 'database' && item.tableName === this.view.tableName && item.viewId === this.view.viewId
      && item.ids.length === 1 && item.ids[0] === this.recordId) return item
    return undefined
  }

  /** 通过原记录核验待确认的保存，或仅重读已确认保存的企业配置。 */
  async verifyOriginalSave(): Promise<void> {
    this.assertCurrent()
    if (this.saving) throw Error('本企业默认项目正在办理')
    const recovery = this.recovery
    if (!recovery) throw Error('当前实例缺少可核验的原默认项目批次')
    this.saving = true
    try {
      if (recovery.kind === 'receipt') {
        this.assertOriginalEnterprise()
        const result = await this.dataSet.verifySaveJournalAndRead({batchId: recovery.batchId,
          receiptViews: [this.view], readbackViews: [], requireOriginalReceipt: true, discardNotApplied: true})
        this.assertOriginalEnterprise()
        const original = this.originalJournalRow(result.journal)
        if (result.journal.batchId !== recovery.batchId || !original) {
          throw new Error('原默认项目提交仍未确认，回执与原批次或企业不符')
        }
        if (result.settlement === 'not-applied' && original.state === 'not-applied' && original.confirmedCount === 0) {
          this.recovery = null
          throw new Error(result.cleanupError ? '原默认项目提交未应用，原草稿已保留' : '原默认项目提交未应用',
            {cause: result.cleanupError ?? result.releaseError})
        }
        if (result.settlement !== 'confirmed' || !result.journal.completed || !original.completed
          || original.state !== 'applied' || original.confirmedCount !== 1) {
          throw new Error('原默认项目提交仍未确认，请继续只读核验', {cause: result.verificationError})
        }
        this.recovery = {kind: 'readback', desired: recovery.desired}
      }
      await this.readBackOriginalApplication(recovery.desired)
    } finally {this.saving = false}
  }

  private async readBackOriginalApplication(desired: DefaultApplicationExpectation): Promise<void> {
    let matches: boolean
    try {
      const applicationId = await this.refreshApplicationId()
      matches = applicationId === desired.id && desired.matches(this.row[ENTERPRISE_DEFAULT_APPLICATION.field])
    } catch (cause) {
      throw new Error('默认应用已提交，但回读失败，请刷新核对', {cause})
    }
    this.recovery = null
    if (!matches) throw Error('默认应用已提交，但回读结果与提交不一致，请按当前配置核对')
  }

  /** 释放该次企业默认应用查询与编辑资源。 */
  destroy(): void {
    this.dataSet.destroy()
  }
}

/** 默认应用成员随整个企业配置字段提交，原次回读也须核对随写的其它配置。 */
type DefaultApplicationExpectation = Readonly<{
  /** 预期应在独立回读中匹配的应用标识。 */
  id: string;
  /** 按正式配置值匹配本次提交的默认应用。 */
  matches: ReturnType<typeof configValueMatch>
}>

type EnterpriseLanding = Readonly<{applicationId: string; config: EnterpriseDefaultApplication} | {level: 'info' | 'warning'; message: string}>

async function resolveEnterpriseLanding(config: EnterpriseDefaultApplication, assertCurrent: () => void): Promise<EnterpriseLanding> {
  const applicationId = config.applicationId
  if (!applicationId) return {level: 'info', message: '企业未设置默认应用'}
  assertDefaultApplicationTarget(applicationId)
  const application = await findLowcodeApplicationById(applicationId, assertCurrent)
  if (!application) return {level: 'warning', message: '企业默认应用不在当前可见应用中'}
  const issue = getDefaultApplicationStatusIssue(application)
  return issue ? {level: 'warning', message: issue.landing} : {applicationId, config}
}

/** 进入默认应用或目录。原页导航未完成时返回重试前须复核的上下文检查，不重复认证。 */
export async function enterEnterpriseLanding(input: Readonly<{
  router: Pick<Router, 'replace' | 'currentRoute'>
  ui: Pick<PageServiceCapability, 'showMessage'>
}>): Promise<void | (() => boolean)> {
  const {router, ui} = input
  const source = router.currentRoute.value
  const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
  const navigationIsCurrent = captureEnterpriseLandingNavigation(router)
  const isCurrent = (): boolean => router.currentRoute.value === source && authenticationIsCurrent() && navigationIsCurrent()
  const assertCurrent = () => {
    if (!isCurrent()) throw new Error('企业默认应用读取已失效')
  }
  let config: EnterpriseDefaultApplication | undefined
  try {
    let landing: EnterpriseLanding
    try {
      config = await EnterpriseDefaultApplication.load(assertCurrent)
      landing = await resolveEnterpriseLanding(config, assertCurrent)
    } catch (error) {
      landing = {level: 'warning', message: `企业默认应用读取失败：${error instanceof Error ? error.message : String(error)}`}
    }
    if (!isCurrent()) return
    if ('applicationId' in landing) {
      const {applicationId, config: original} = landing
      try {
        const failure = await replaceEnterpriseDefaultApplication(router, applicationId, () => original.confirmLandingTarget(applicationId))
        if (!failure && isCommittedApplicationPage(router.currentRoute.value, applicationId)) return
        if (!isCurrent()) return
        ui.showMessage('企业默认应用导航未完成', 'warning')
      } catch (error) {
        if (!isCurrent()) return
        ui.showMessage(`企业默认应用进入失败：${error instanceof Error ? error.message : String(error)}`, 'warning')
      }
      return isCurrent
    }
    const path = buildApplicationPath({projectId: APPLICATION_CATALOG_PROJECT_ID}, '/app-list')
    const catalogIsCurrent = captureEnterpriseLandingNavigation(router, 'catalog-replace')
    let failure
    try {
      failure = await router.replace(path)
    } catch (cause) {
      if (authenticationIsCurrent() && catalogIsCurrent() && router.currentRoute.value === source) throw cause
      return
    }
    const current = router.currentRoute.value
    if (!authenticationIsCurrent() || !catalogIsCurrent() || (current !== source && current.path !== path)) return
    if (!failure && current.path === path && isCommittedCatalogPage(current)) {
      ui.showMessage(`${landing.message}，已进入应用列表`, landing.level)
    } else if (!isNavigationFailure(failure, NavigationFailureType.cancelled)) {
      ui.showMessage(`${landing.message}，应用列表导航未完成`, 'warning')
      if (current === source) return () => router.currentRoute.value === source && authenticationIsCurrent() && catalogIsCurrent()
    }
  } finally {
    config?.destroy()
  }
}
