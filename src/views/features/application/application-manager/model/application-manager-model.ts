/**
 * @module app:views/features/application/application-manager/model/application-manager-model
 * 职责：在 0C70 正式视图分阶段办理应用主表、默认数据库关联、负责人及导航根的新增、编辑和删除。
 * 边界：值与待提交状态只在原 DataView，新增先确认主表再写依附记录，删除顺序相反，各阶段独立结算。
 * AI用途：核对原创建人和企业。负责人 RoleIdField 与 CategoryID 来自视图常驻范围，仅作数据值，不授予权限。
 */
import * as SparkData from '@spark-appworks/spark-data'
import type {DataRow, DataSet, DataSetSaveChangesOptions, DataSetSaveChangesViewResult,
  DataSetSaveChangesViewSelector, DataView} from '@spark-appworks/spark-data'
import type {DataViewEntityPickerProof} from '@spark-appworks/spark-component'
import {isRecord, toErrorMessage as failure} from '@spark-appworks/spark-utils'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import {STOPPED_APPLICATION_STATUS} from '@/platform-adapters/application-access/lowcode-application-catalog'
import {ApplicationDeletion, isOriginalStagedDelete, type StagedApplicationDelete} from './application-delete-settlement'
import {assertOwnerApplication, readApplicationOwnerRelation, refreshApplicationOwnerRelation, type ApplicationOwnerRelation} from './application-owner-relation'
import {applicationCreateMain, applicationFlags, confirmsApplicationCreate, creationMarkers,
  readCreatedApplicationMain, type ApplicationCreateMain} from './application-create-main'
import {prepareApplicationEdit, verifyApplicationEdit, type ApplicationEdit} from './application-edit-readback'
import {assertApplicationRecovery, pendingApplicationOwnerBatch} from './application-save-recovery'
import {ApplicationCreateCompanion, companionReceiptKey} from './application-create-companion'
import {databaseRelationValues, matchesDatabaseDraft, withApplicationDatabaseSelection} from './application-database-selection'
import {withApplicationOwnerAssignment, type ApplicationOwnerCandidates} from './application-owner-candidates'

export const APPLICATION_MANAGER_SCENARIO = '0C70F74793F9E858B71E0DBDEC784D57'
export const DATABASE_RELATIONS_SCENARIO = '93DF05182084B1F0E8DA7283E83BBE0C'
/** 参考页只允许删除“停用”状态（AppType=6）的应用。 */
export const APPLICATION_DELETABLE_STATUS = STOPPED_APPLICATION_STATUS
const MAIN = 'Base_AppSystemList', RELATION = 'Base_AppAndSource_Relation', OWNER = 'Base_MainBody_RoleUser', NAVIGATION = 'Base_NavigationInfo'
const initialFlags = Object.fromEntries(applicationFlags.map(field => [field, 0]))

/** 一次保存的结果；created 时 mainSaved 表示主表已确认、依附记录仍可在同一弹窗再次保存补写。 */
export type ApplicationManagerSaveOutcome = Readonly<{
  /** 标记本次保存涉及的目标是否均已处理成功。 */ success: boolean;
  /** 单独记录应用主体的保存是否已确认。 */ mainSaved: boolean;
  /** 向用户反馈本次提交及核验结论。 */ message: string
}>

export function readText(row: Readonly<DataRow> | null | undefined, field: string): string {
  const raw = row?.[field]
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}

function requireView(dataSet: DataSet, modelName: string, viewId = 'default'): DataView {
  const found = SparkData.resolveDataViewKey(SparkData.buildDataViewKey(modelName, viewId, APPLICATION_MANAGER_SCENARIO), dataSet)
  if (!found) throw new Error(`应用管理缺少正式视图 ${modelName}@${viewId}`)
  return found
}

function assertIdle(views: readonly DataView[]): void {
  if (views.some(view => view.hasUnconfirmedSave)) throw new Error('上一次保存结果尚未确认，请刷新页面核验后再操作')
  for (const view of views) if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) view.discardPendingChanges()
}

async function loadFor(view: DataView, appId: string): Promise<void> {
  view.queryContext = {...view.queryContext, appId}
  await view.refresh()
  if (view.loadingError) throw view.loadingError
}

const NUMERIC_TYPES = new Set(['number', 'int', 'integer', 'tinyint', 'smallint', 'bigint', 'decimal', 'float', 'double'])
/** 开关与数值常量按正式列类型写入：数值列写数字、布尔列写布尔，其余写数字字符串。 */
function typedNumber(view: DataView, field: string, value: number): number | boolean | string {
  const type = view.getColumn(field)?.type.toLowerCase() ?? ''
  if (NUMERIC_TYPES.has(type)) return value
  if (type === 'boolean' || type === 'bool') return value !== 0
  return String(value)
}
function typedNumbers(view: DataView, values: Readonly<Record<string, number>>): Record<string, number | boolean | string> {
  return Object.fromEntries(Object.entries(values).map(([field, value]) => [field, typedNumber(view, field, value)]))
}

function rowId(view: DataView, row: DataRow): string | number {
  const id = view.getPkKey(row)
  if (id === undefined || id === '') throw new Error(`${view.tableName} 新增记录缺少正式行身份`)
  return id
}

/** 与原查询 owner 生成新主键相同的 32 位大写十六进制；先定身份，主表与依附视图共用同一 appId 查询。 */
function newApplicationId(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase()
}

function formatNow(): string {
  const now = new Date(), pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

/** 新增主表时由会话提供创建人与企业身份，缺失即失败，不猜默认值。 */
function readCreatorSession(): Readonly<{userId: string; entId: string}> {
  const session = lowcodeApi.session.get()
  const userId = session?.identity.userId ?? ''
  if (userId.length === 0 || userId.trim() !== userId) throw new Error('当前会话用户身份无效，无法新增应用系统')
  let entId: string
  try {entId = requireCurrentEnterpriseId(session)} catch (cause) {
    throw new Error('创建用户或企业已变化，无法新增应用系统', {cause})
  }
  return {userId, entId}
}

/** 站点运行地址只接受规范化站点路径：以单个“/”开头，无反斜线、控制字符、查询、片段或点段，各段按 URI 编码规范化。 */
function normalizeApplicationWebPath(raw: string): string {
  const value = raw.trim()
  if (!value) throw new Error('请输入规范化站点运行路径')
  if (/[\u0000-\u001f\u007f\\?#]/.test(value) || !value.startsWith('/') || value.startsWith('//')) {
    throw new Error('站点运行地址必须是以“/”开头的站点路径，不含反斜线、查询或片段')
  }
  return value.split('/').map(segment => {
    if (!segment) return segment
    let decoded = segment
    try { decoded = decodeURIComponent(segment) } catch { decoded = segment }
    if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')) throw new Error('站点运行地址不得包含点段或反斜线')
    return encodeURIComponent(decoded)
  }).join('/')
}

/** 打开应用链接只消费已获准读取的 WebUrl，限 HTTP(S) 且不允许内嵌凭据。 */
export function resolveApplicationWebUrl(row: Readonly<DataRow>, view: DataView): string {
  if (!view.getColumn('WebUrl') || !Object.hasOwn(row, 'WebUrl') || view.fieldAccess(row, 'WebUrl').read !== 'visible') {
    throw new Error('WebUrl字段当前无可读权限')
  }
  const value = row['WebUrl']
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f]/.test(value.trim())) throw new Error('WebUrl为空或包含无效字符')
  const url = new URL(value.trim(), window.location.origin)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('WebUrl只允许HTTP(S)地址')
  if (url.username || url.password) throw new Error('WebUrl不允许内嵌凭据')
  return url.href
}

/** 行身份可读时返回应用 ID，否则为空串。 */
export function readApplicationId(row: Readonly<DataRow> | null | undefined, view: DataView | null | undefined): string {
  if (!row || !view?.getColumn('rowid') || !Object.hasOwn(row, 'rowid') || view.fieldAccess(row, 'rowid').read !== 'visible') return ''
  return readText(row, 'rowid')
}

/** 提供应用管理数据集与同一运行环境的负责人候选读取入口。 */
type ApplicationManagerSource = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */ dataSet: DataSet;
    /** 提供可被选作应用负责人的人员记录。 */ ownerCandidates: ApplicationOwnerCandidates
  }>
type ApplicationManagerRecordState = ApplicationManagerSource & Readonly<{
  appId: string; created: boolean; ownerId?: string | number; originalOwner?: ApplicationOwnerRelation
  checkDefaultReference?: ApplicationDefaultReferenceCheck
}>
/** 按应用原键核对企业默认应用引用，供停用等操作判断能否继续。 */
type ApplicationDefaultReferenceCheck = (appId: string) => Promise<void>
type OwnerChange = Readonly<{relation: ApplicationOwnerRelation; personKey: string | number; added: boolean}>
type OwnerSaveIntent = Readonly<{change?: OwnerChange; assertCurrent: () => void; assertCandidate?: () => void}>
type PlannedApplicationStop = Readonly<{checkDefaultReference: () => Promise<void>; assertCurrent: () => void}>
type OwnerWrite = Readonly<OwnerChange & {batchId: string}>
type ConfirmedOwnerWrite = Readonly<{added: boolean; id: string | number | undefined; person: unknown; personKey: string | number}>
type CreateMainWrite = Readonly<{batchId: string; expected: ApplicationCreateMain}>

type DatabaseSelection = Readonly<{proof: DataViewEntityPickerProof; values: Readonly<Partial<DataRow>>}>

/**
 * 一次新增或编辑弹窗的记录编排；业务值写在原视图，本对象保存行身份及保存核验所需的原读取证明。
 * 新增：先定 appId，各视图以 appId 查询建立原查询身份；主表按该身份新增，依附视图新增时由常驻范围给出归属默认值。
 * 负责人视图当前行指向本记录的负责人行，表单中的负责人字段经该视图当前行读写。
 */
export class ApplicationManagerRecord {
  /** 当前调用装配的空间实例，按表和视图定位数据。 */ readonly dataSet: DataSet
  /** 明确指定请求关联的应用身份，独立于企业身份。 */ readonly appId: string
  /** 标记当前应用是否为新建项。 */ readonly created: boolean
  private ownerRecordId: string | number | undefined
  private relationId: string | number | undefined
  private databaseSelection: DatabaseSelection | undefined
  private rootAdded = false
  private mainConfirmed = false
  private pendingCreateMain: CreateMainWrite | undefined
  private confirmedCreateMain: ApplicationCreateMain | undefined
  private verifiedCreateMain: ApplicationCreateMain | undefined
  private missingCreateMainIdentity = false
  private creationCompanionsAccepted = false
  private creationCompanionTargets: DataSetSaveChangesViewSelector[] = []
  private databaseCreate: ApplicationCreateCompanion | undefined
  private rootCreate: ApplicationCreateCompanion | undefined
  private pendingRuntimeEdit: ApplicationEdit & {batchId: string} | undefined
  private confirmedRuntimeEdit: ApplicationEdit & {readyForReadback: boolean} | undefined
  private originalOwner: ApplicationOwnerRelation | undefined
  private pendingOwner: OwnerWrite | undefined
  private confirmedOwner: ConfirmedOwnerWrite | undefined
  private readonly ownerCandidates: ApplicationOwnerCandidates
  /** 手工选定后，草稿不得自行改指另一人员。初始显示不代表用户已选。 */
  private selectedOwnerId: string | number | undefined
  private ownerDisplay: Awaited<ReturnType<ApplicationOwnerCandidates['read']>> | undefined
  private readonly checkDefaultReference: ApplicationDefaultReferenceCheck | undefined

  /** 新增记录限原创建用户和企业使用，已观察到的切换不能通过切回恢复。 */
  private readonly assertCreator: (() => void) | undefined

  /** 绑定当前应用的各个正式视图，创建时保留原人员和企业的有效性检查。 */
  private constructor(state: ApplicationManagerRecordState, assertCreator?: () => void) {
    this.assertCreator = assertCreator
    this.ownerCandidates = state.ownerCandidates
    this.dataSet = state.dataSet
    this.appId = state.appId
    this.created = state.created
    this.ownerRecordId = state.ownerId
    this.originalOwner = state.originalOwner
    this.checkDefaultReference = state.checkDefaultReference
  }

  /** 承载应用主体信息的原始记录。 */ get main(): DataView { return requireView(this.dataSet, MAIN, 'form') }
  /** 定位当前负责人记录的正式标识。 */ get ownerId(): string | number | undefined { return this.ownerRecordId }
  /** 应用与负责人的关联记录。 */ get relation(): DataView { return requireView(this.dataSet, RELATION) }
  /** 关联记录指向的负责人。 */ get owner(): DataView { return requireView(this.dataSet, OWNER) }
  /** 当前编辑对象的根记录。 */ get root(): DataView { return requireView(this.dataSet, NAVIGATION) }

  private get saveViews(): DataView[] {
    return this.created ? [this.main, this.relation, this.owner, this.root] : [this.main, this.owner]
  }

  /** 当前弹窗原提交仍有待核回执，关闭会丢失本次办理入口。 */
  get hasUnconfirmedSave(): boolean { return this.saveViews.some(view => view.hasUnconfirmedSave) }

  /** 已接纳原写回执，独立读取仍待核。再次核验只读当前正式应用键。 */
  get runtimeEditReadback(): string | undefined {
    if (!this.confirmedRuntimeEdit?.readyForReadback) return undefined
    return this.confirmedRuntimeEdit.label
  }
  /** 负责人回执已接纳，原关系和人员仍可单独只读复核。 */
  get needsOwnerReadback(): boolean { return this.confirmedOwner !== undefined }
  /** 只读核验新建主记录时保留三项待办及后来编辑。 */
  get needsCreationReadback(): boolean { return this.mainConfirmed && !this.verifiedCreateMain }
  /** 依附提交已结算，通过原回执的正式键独立读取默认数据库与导航根。 */
  get needsCompanionReadback(): boolean {
    return this.creationCompanionsAccepted && (this.databaseCreate?.needsReadback === true || this.rootCreate?.needsReadback === true)
  }
  /** 默认数据库原提交待结算或已确认时，保留原选择供核验。 */
  get canChooseCreationDatabase(): boolean { return this.created && !this.hasUnconfirmedSave && !this.databaseCreate?.accepted }

  /** 为新增应用建立草稿。 */ static async openCreate(source: ApplicationManagerSource, appType: string): Promise<ApplicationManagerRecord> {
    const {dataSet} = source
    const main = requireView(dataSet, MAIN, 'form'), relation = requireView(dataSet, RELATION)
    const owner = requireView(dataSet, OWNER), root = requireView(dataSet, NAVIGATION)
    assertIdle([main, relation, owner, root])
    const {userId, entId} = readCreatorSession(), appId = newApplicationId()
    const loginRevision = lowcodeApi.session.revision
    let expired = false
    const assertCreator = () => {
      if (lowcodeApi.session.revision !== loginRevision) throw Error('创建会话已变化，请重新打开应用管理核对原记录')
      if (!expired) {
        expired = true
        const current = readCreatorSession()
        expired = current.userId !== userId || current.entId !== entId
      }
      if (expired) throw Error('创建用户或企业已变化，请关闭并重新打开应用管理')
    }
    await Promise.all([loadFor(main, appId), loadFor(relation, appId), loadFor(owner, appId), loadFor(root, appId)])
    assertCreator()
    if (readApplicationOwnerRelation(owner, appId)) throw Error('新应用键已存在负责人关系')
    for (const [view, label] of [[main, '主记录'], [relation, '默认数据库关系'], [root, '导航根']] as const) {
      view.captureReadResult()()
      if (!view.isCompleteResult()) throw Error(`新应用键查询未读全，请重新核对${label}`)
      if (view.rows.length) throw Error(`新应用键已存在${label}，请重新核对`)
    }
    if (main.addActionState() !== 'enabled') throw new Error('当前无新增应用系统的权限')
    await main.addRowWithIdentity({field: 'rowid', value: appId}, {AppType: appType, CreateUser: userId, EntId: entId,
      ...typedNumbers(main, {...creationMarkers, ...initialFlags})})
    try {
      assertCreator()
      if (owner.addActionState() !== 'enabled') throw new Error('当前无新增负责人关系的权限')
      const ownerId = rowId(owner, await owner.addRow({sysId: appId}))
      owner.setCurrentRowById(ownerId)
      assertCreator()
      return new ApplicationManagerRecord({...source, appId, created: true, ownerId}, assertCreator)
    } catch (cause) {
      for (const view of [owner, main]) if (view.dirtyTracking.hasPendingChanges() && !view.hasUnconfirmedSave) view.discardPendingChanges()
      throw cause
    }
  }

  /** 按所选应用的原查询进入编辑。 */ static async openEdit(source: ApplicationManagerSource, appId: string, checkDefaultReference: ApplicationDefaultReferenceCheck): Promise<ApplicationManagerRecord> {
    const {dataSet} = source
    const main = requireView(dataSet, MAIN, 'form'), relation = requireView(dataSet, RELATION), owner = requireView(dataSet, OWNER)
    assertIdle([main, relation, owner])
    await Promise.all([loadFor(main, appId), loadFor(relation, appId), loadFor(owner, appId)])
    const row = main.rows.find(item => String(main.getPkKey(item)) === appId)
    if (!row) throw new Error('未读取到该应用系统，请刷新列表')
    if (main.editActionState(row) !== 'enabled') throw new Error('当前无编辑该应用系统的权限')
    const originalOwner = readApplicationOwnerRelation(owner, appId)
    let ownerId = originalOwner?.id
    if (ownerId === undefined && owner.addActionState() === 'enabled') ownerId = rowId(owner, await owner.addRow({sysId: appId}))
    if (ownerId !== undefined) owner.setCurrentRowById(ownerId)
    const record = new ApplicationManagerRecord({...source, appId, created: false, checkDefaultReference, ...(ownerId === undefined ? {} : {ownerId}),
      ...(originalOwner === undefined ? {} : {originalOwner})})
    await record.readOwnerDisplay()
    return record
  }

  private get ownerPerson(): unknown {
    const row = this.ownerId === undefined ? undefined : this.owner.getEditingRow(this.ownerId)
    return row && this.owner.fieldAccess(row, 'UserIdField').read === 'visible' ? row['UserIdField'] : undefined
  }

  /** 汇总当前关联负责人的展示信息。 */ get ownerSummary(): string {
    const display = this.ownerDisplay
    try {
      if (!display || !Object.is(this.ownerPerson, display.id)) return ''
      display.assertCurrent()
      return display.label
    } catch { return '' }
  }

  /** 核对当前查询能否调整负责人。 */ get canChooseOwner(): boolean {
    const id = this.ownerId, owner = this.owner
    if (id === undefined || this.hasUnconfirmedSave || this.needsOwnerReadback) return false
    const row = owner.getEditingRow(id)
    if (!row) return false
    try {
      const {read, write} = owner.fieldAccess(row, 'UserIdField')
      return read === 'visible' && write === 'allowed'
    } catch { return false }
  }

  private async readOwnerDisplay(): Promise<void> {
    const id = this.ownerPerson
    if (id === undefined || id === null || id === '') return
    try {
      this.ownerDisplay = await this.ownerCandidates.read(id)
    } catch {
      this.ownerDisplay = undefined
    }
  }

  private requireEditableOwnerId(): string | number {
    const id = this.ownerId
    if (id === undefined || !this.canChooseOwner) throw Error('当前无权选择负责人')
    return id
  }

  /** 新增时绑定同一份草稿，补办时绑定已确认主记录，编辑时绑定原查询。 */
  private captureApplicationTarget(): () => boolean {
    const main = this.main, id = this.appId, confirmed = this.confirmedCreateMain
    const draft = main.dirtyTracking.getPendingCreateSnapshot(id)
    const check = this.created ? undefined : main.captureReadResult()
    return () => {
      if (main.destroyed || this.main !== main || main.queryContext['appId'] !== id || this.confirmedCreateMain !== confirmed) return false
      if (this.created) return confirmed !== undefined || (draft !== undefined && main.dirtyTracking.getPendingCreateSnapshot(id) === draft)
      check?.()
      return true
    }
  }

  /** 固定打开时的负责人关系和原值，不能在确认时重新认领已变化的目标。 */
  captureOwnerTarget(): () => boolean {
    const application = this.captureApplicationTarget(), owner = this.owner, id = this.requireEditableOwnerId()
    const original = owner.captureReadResult(), person = this.ownerPerson
    const draft = owner.dirtyTracking.getPendingCreateSnapshot(id)
    return () => {
      original()
      return application() && this.owner === owner && this.ownerId === id && this.canChooseOwner
        && owner.queryContext['appId'] === this.appId && owner.dirtyTracking.getPendingCreateSnapshot(id) === draft
        && Object.is(this.ownerPerson, person)
    }
  }

  /** 从本次候选中选择负责人。 */ async chooseOwner(row: Readonly<DataRow>, isCurrent: () => boolean): Promise<void> {
    if (!isCurrent()) throw Error('原负责人办理目标已变化，请重开选择')
    const id = this.requireEditableOwnerId(), owner = this.owner
    const candidate = await this.ownerCandidates.choose(row)
    if (!isCurrent()) throw Error('原负责人办理目标已变化，请重开选择')
    owner.updateEditingValue(id, 'UserIdField', candidate.id)
    this.selectedOwnerId = candidate.id
    this.ownerDisplay = candidate
  }

  /** 默认数据库关联的当前（编辑覆盖）行；编辑时只读展示原关联。 */
  get defaultDatabase(): Readonly<DataRow> | undefined {
    if (this.relationId !== undefined) return this.relation.getEditingRow(this.relationId) ?? undefined
    return this.created ? undefined : this.relation.rows[0]
  }

  /** 展示应用所关联的数据库范围。 */ get databaseSummary(): string {
    const row = this.defaultDatabase, name = readText(row, 'conName'), remark = readText(row, 'cnName')
    return name && remark ? `${name} / ${remark}` : name
  }

  /** 选择期间固定原新增草稿或已确认的主记录。依附记录补办时主表可以已结束暂存。 */
  captureDatabaseTarget(): () => boolean {
    const application = this.captureApplicationTarget(), relation = this.relation
    const relationId = this.relationId, selection = this.databaseSelection
    const previous = relationId === undefined ? undefined : relation.dirtyTracking.getPendingCreateSnapshot(relationId)
    return () => {
      if (!application() || relation.destroyed || this.relation !== relation || !this.canChooseCreationDatabase
        || relation.queryContext['appId'] !== this.appId || this.relationId !== relationId || this.databaseSelection !== selection) return false
      return relationId === undefined || Boolean(previous && relation.dirtyTracking.getPendingCreateSnapshot(relationId) === previous
        && selection && matchesDatabaseDraft(relation.getEditingRow(relationId), selection.values))
    }
  }

  /** 新增时把所选数据库写入同一待新增关联行（isRef=0、type、sysid 由常驻范围给出）。 */
  async chooseDatabase(database: Readonly<DataRow>, proof: DataViewEntityPickerProof, isCurrent: () => boolean): Promise<void> {
    if (!this.canChooseCreationDatabase) throw new Error('编辑时默认数据库不可修改')
    const assertSelection = () => {
      if (!isCurrent()) throw Error('原应用或数据库关联已变化，请重开选择')
      proof.assertCurrent()
    }
    assertSelection()
    const values = databaseRelationValues(database)
    const relation = this.relation
    if (this.relationId === undefined) {
      if (relation.addActionState() !== 'enabled') throw new Error('当前无新增数据库关联的权限')
      const id = rowId(relation, await relation.addRow(values))
      try { assertSelection() } catch (cause) {
        if (!relation.destroyed && relation.dirtyTracking.isPendingCreate(id)
          && matchesDatabaseDraft(relation.getEditingRow(id), values)) relation.discardPendingChanges([id])
        throw cause
      }
      this.relationId = id
    } else {
      for (const [field, value] of Object.entries(values)) relation.updateEditingValue(this.relationId, field, value)
    }
    // 选择器只提供数据库资料，默认库关系的范围由原应用和正式场景确定。
    this.databaseSelection = {proof, values: {...values, sysid: this.appId, type: 'database', isRef: 0}}
  }

  private async verifyDatabaseSelection(): Promise<() => void> {
    const selection = this.databaseSelection, id = this.relationId, relation = this.relation
    if (!selection || id === undefined) throw new Error('请重新选择默认数据库')
    const assertCurrent = () => {
      if (this.databaseSelection !== selection || this.relationId !== id || relation.destroyed
        || relation.queryContext['appId'] !== this.appId || !relation.dirtyTracking.isPendingCreate(id)
        || !matchesDatabaseDraft(relation.getEditingRow(id), selection.values)) throw new Error('原默认数据库草稿已变化')
      selection.proof.assertCurrent()
    }
    assertCurrent()
    await selection.proof.verify()
    assertCurrent()
    return assertCurrent
  }

  /** 原批次只剩负责人时，主记录的新草稿不参加本次校验和提交。 */
  private ownerRetryBatch(): string | undefined {
    if (this.created && !this.creationCompanionsAccepted) return undefined
    return pendingApplicationOwnerBatch(this.dataSet.saveJournal, this.owner, this.ownerId)
  }

  private validate(ownerOnly: boolean): string {
    const main = this.main, row = main.getEditingRow(this.appId)
    const resumeCompanions = ownerOnly || (this.created && this.mainConfirmed && !this.creationCompanionsAccepted)
    if (!resumeCompanions && !readText(row, 'AppName')) return '请输入应用系统名称'
    if (!resumeCompanions && !readText(row, 'AppDesc')) return '请输入应用系统简称'
    if (this.ownerId === undefined || !readText(this.owner.getEditingRow(this.ownerId), 'UserIdField')) return '请选择负责人'
    if (!resumeCompanions && !readText(row, 'AppType')) return '请选择应用系统状态'
    if (this.canChooseCreationDatabase && !readText(this.defaultDatabase, 'conid')) return '请选择默认数据库'
    if (resumeCompanions) return ''
    const creating = this.created && !this.mainConfirmed
    const raw = row?.['WebUrl']
    if (creating || Object.hasOwn(main.getEditingPatch(this.appId) ?? {}, 'WebUrl')) {
      if (typeof raw !== 'string') return '站点运行地址必须是文本'
      const normalized = !creating && raw === '' ? '' : normalizeApplicationWebPath(raw)
      if (normalized !== raw) main.updateEditingValue(this.appId, 'WebUrl', normalized)
    }
    for (const field of applicationFlags) {
      const value = row?.[field]
      if (typeof value === 'boolean') main.updateEditingValue(this.appId, field, typedNumber(main, field, value ? 1 : 0))
    }
    return ''
  }

  /** 从已核验主记录计算初始值。重试沿用原草稿，派发时仍按登记值核对。 */
  private async stageNavigationRoot(): Promise<Readonly<DataRow>> {
    const original = this.verifiedCreateMain, root = this.root
    if (!original) throw Error('应用主记录未按原键确认，无法建立导航根')
    const title = original.AppDesc.trim()
    const values = {
      FunName: title, caption: title, NavCsrName: title, name: original.AppName.trim(), memo: original.Memo.trim() || title,
      modid: this.appId, funCode: this.appId, FromId: this.appId, conid: '', conType: 'Model', NavigationUrl: '', MobileUrl: '',
      ...typedNumbers(root, {IsShowAtNav: 1, NavigationOrderValue: 0, NavigationShowType: 0, NavigationType: 0}),
    }
    if (!this.rootAdded) {
      if (root.addActionState() !== 'enabled') throw Error('当前无新增导航根的权限')
      await root.addRowWithIdentity({field: 'rowid', value: this.appId}, {...values})
      this.rootAdded = true
    }
    return values
  }

  /** 只读本次实际提交的应用字段。地址和状态同批维护时共享一次原键查询。 */
  private async verifyRuntimeEdit(confirmation: ApplicationEdit & {readyForReadback: boolean}): Promise<ApplicationManagerSaveOutcome> {
    confirmation.readyForReadback = true
    const label = confirmation.label === '运行地址' ? '站点运行地址' : confirmation.label
    try {
      await verifyApplicationEdit(this.main, this.appId, {against: 'submitted', edit: confirmation})
      this.confirmedRuntimeEdit = undefined
      const remaining = this.saveViews.some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
      return {success: !remaining, mainSaved: true, message: remaining ? `${label}已确认，仍有未提交修改` : '保存成功'}
    } catch (cause) {
      return {success: false, mainSaved: true, message: `应用已保存，${label}回读未确认：${failure(cause)}`}
    }
  }

  private async captureOwnerSaveIntent(): Promise<OwnerSaveIntent> {
    const owner = this.owner, id = this.ownerId
    const hasChange = () => id !== undefined && (owner.hasEditingChanges(id) || owner.dirtyTracking.hasPendingChanges(id))
    const changed = hasChange()
    const person = id === undefined ? undefined : owner.getEditingRow(id)?.['UserIdField']
    if (this.selectedOwnerId !== undefined && !Object.is(person, this.selectedOwnerId)) {
      throw Error('本次负责人选择已变化，请重新选择人员')
    }
    const added = id !== undefined && owner.dirtyTracking.isPendingCreate(id)
    const assertOriginal = changed ? owner.captureReadResult() : undefined
    const assertCurrent = () => {
      assertOriginal?.()
      if (changed && id !== undefined) assertOwnerApplication(owner, id, this.appId)
      if (this.ownerId !== id || hasChange() !== changed || (changed && id !== undefined
        && (!Object.is(person, owner.getEditingRow(id)?.['UserIdField']) || owner.dirtyTracking.isPendingCreate(id) !== added))) {
        throw Error('本次负责人选择已变化，请核对后再保存')
      }
    }
    if (!changed || id === undefined) return {assertCurrent}
    assertCurrent()
    const current = await refreshApplicationOwnerRelation({owner, appId: this.appId, requireWrite: true})
    assertCurrent()
    if (current?.id !== this.originalOwner?.id || !Object.is(current?.person, this.originalOwner?.person)) {
      throw Error('原负责人关系已变化，请重新打开后核对')
    }
    if ((!added && current?.id !== id) || (added && current)) {
      throw Error('本次负责人选择已变化，请核对后再保存')
    }
    const candidate = await this.ownerCandidates.read(person, this.ownerDisplay)
    assertCurrent()
    this.ownerDisplay = candidate
    return {change: {relation: {id, person}, personKey: candidate.personKey, added}, assertCurrent, assertCandidate: candidate.assertCurrent}
  }

  private acceptOwnerReceipt(write: OwnerWrite, receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>): void {
    const journal = this.dataSet.saveJournal, owner = this.owner, id = write.relation.id
    if (journal.batchId !== write.batchId) throw Error('原负责人保存批次已变化')
    const target = journal.views.find(item => item.tableName === owner.tableName && item.viewId === owner.viewId
      && item.ids.length === 1 && item.ids[0] === id)
    this.pendingOwner = target?.state === 'unknown' ? write : undefined
    if (target?.state !== 'applied') return
    const savedId = companionReceiptKey({journal, receipts, view: owner, submittedId: id, added: write.added})
    if (savedId !== undefined) this.ownerRecordId = savedId
    this.confirmedOwner = {added: write.added, id: savedId, person: write.relation.person, personKey: write.personKey}
  }

  private async dispatchSave(phases: readonly DataSetSaveChangesOptions[], intent: OwnerSaveIntent, creatingCompanions = false) {
    this.assertCreator?.()
    const {change, assertCandidate} = intent
    if (!creatingCompanions) assertCreationUnchanged(this.main, this.appId)
    if (!change && !creatingCompanions) return this.dataSet.saveChangesInPhases(phases)
    const {batchId} = this.dataSet.prepareSaveJournalPhases(phases)
    if (!batchId) throw Error('未能取得原保存批次')
    let receipts: DataSetSaveChangesViewResult[] = []
    let completed = false
    const release = creatingCompanions ? this.dataSet.setSaveCompletionHandler(()=>{}, result => {receipts = result.viewResults}) : undefined
    try {
      const save = () => this.dataSet.saveChangesInPhases(phases)
      const result = await (assertCandidate ? withApplicationOwnerAssignment(this.owner, assertCandidate, save) : save())
      receipts = result.results.flatMap(item => item.data?.viewResults ?? [])
      completed = result.success
      return result
    } finally {
      release?.()
      if (creatingCompanions) this.settleCreationCompanions(batchId, receipts)
      if (change) {
        this.acceptOwnerReceipt({...change, batchId}, receipts)
        if (completed && !this.confirmedOwner) this.confirmedOwner = {added: change.added, id: undefined, person: change.relation.person, personKey: change.personKey}
      }
      if (creatingCompanions && !completed && phases.length === 1 && phases[0]) {
        // 仅释放三项均在派发前被拒的原批次，保留各视图草稿供更正。
        const journal = this.dataSet.saveJournal
        if (journal.batchId === batchId && !journal.phases[0]?.dispatched && journal.views.length === 3
          && journal.views.every(item => item.state === 'not-applied' && item.originalError instanceof SparkData.DataSetSavePreflightError)) {
          this.dataSet.cancelPreparedSaveJournal(phases[0], batchId)
        }
      }
    }
  }

  private async verifyConfirmedSave(message: string): Promise<ApplicationManagerSaveOutcome> {
    const confirmation = this.confirmedOwner
    if (confirmation) {
      try {
        if (confirmation.id === undefined) throw Error('回执缺少原负责人的正式关系键')
        const current = await refreshApplicationOwnerRelation({owner: this.owner, appId: this.appId, requireSystem: confirmation.added})
        if (current?.id !== confirmation.id || !Object.is(current.person, confirmation.person)) {
          throw Error('原负责人关系或人员与本次提交不一致')
        }
        // 关系只保存业务编号，核验时须确认仍指向提交时的人员档案。
        const candidate = await this.ownerCandidates.read(current.person)
        candidate.assertCurrent()
        if (!Object.is(candidate.personKey, confirmation.personKey)) throw Error('负责人引用已改指，无法确认原人员')
        this.ownerDisplay = candidate
        this.originalOwner = current
        this.confirmedOwner = undefined
      } catch (cause) {
        return {success: false, mainSaved: true, message: `负责人写入已确认，原关系回读未确认：${failure(cause)}`}
      }
    }
    if (this.created && !this.creationCompanionsAccepted) {
      return {success: false, mainSaved: true, message: '原应用主记录已确认，仍有依附记录待确认'}
    }
    if (this.needsCompanionReadback) {
      try {
        await this.databaseCreate?.verify(this.appId)
        this.relationId = this.databaseCreate?.confirmedId
        await this.rootCreate?.verify(this.appId)
      } catch (cause) {return {success: false, mainSaved: true, message: failure(cause)}}
    }
    if (this.confirmedRuntimeEdit) return this.verifyRuntimeEdit(this.confirmedRuntimeEdit)
    if (this.saveViews.some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) {
      return {success: false, mainSaved: true, message: '原提交已确认，仍有未提交的修改，可继续保存'}
    }
    return {success: true, mainSaved: true, message}
  }

  private acceptCreateMain(write: CreateMainWrite, receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>): void {
    const journal = this.dataSet.saveJournal, main = this.main
    if (journal.batchId !== write.batchId) throw Error('原应用主记录批次已变化')
    this.pendingCreateMain = undefined
    if (!confirmsApplicationCreate({main, appId: this.appId, journal, receipts})) {
      this.missingCreateMainIdentity = journal.views.some(view => view.tableName === main.tableName && view.viewId === main.viewId
        && view.state === 'applied' && view.ids.length === 1 && view.ids[0] === this.appId)
      throw Error('应用主记录缺少原键新增回执')
    }
    this.mainConfirmed = true
    this.confirmedCreateMain = write.expected
  }

  private async confirmCreatedMain(): Promise<void> {
    this.verifiedCreateMain = undefined // 上次回读不能证明本次补办时的归属和状态。
    const expected = this.confirmedCreateMain
    if (!expected) throw Error('缺少已确认的应用主记录回执')
    this.assertCreator?.()
    const verified = await readCreatedApplicationMain({main: this.main, appId: this.appId, expected})
    this.assertCreator?.()
    this.verifiedCreateMain = verified
  }

  private async createApplicationMain(): Promise<void> {
    this.assertCreator?.()
    const main = this.main, appId = this.appId
    if (this.missingCreateMainIdentity || !main.dirtyTracking.isPendingCreate(appId)) throw Error('应用主记录缺少可提交的原新增记录')
    main.updateEditingValue(appId, 'CreateTime', formatNow())
    const row = main.getEditingRow(appId)
    if (Object.entries(creationMarkers).some(([field, value]) => row?.[field] !== typedNumber(main, field, value))
      || applicationFlags.some(field => ![0, 1].some(value => row?.[field] === typedNumber(main, field, value)))) {
      throw Error('应用登记标记或开关不符合原列约定')
    }
    const expected = applicationCreateMain(row)
    const creator = readCreatorSession()
    if (expected.EntId !== creator.entId || expected.CreateUser !== creator.userId) throw Error('应用创建归属不可更改')
    const phases = [{views: [{tableName: main.tableName, viewId: main.viewId, ids: [appId]}]}]
    const {batchId} = this.dataSet.prepareSaveJournalPhases(phases)
    if (!batchId) throw Error('未能取得应用主记录批次')
    const write = {batchId, expected}
    try {
      const result = await this.dataSet.saveChangesInPhases(phases)
      if (!result.success) throw result.results[0]?.error ?? Error(result.results[0]?.message ?? '应用主记录新增未确认')
      this.acceptCreateMain(write, result.results.flatMap(item => item.data?.viewResults ?? []))
    } finally {if (main.hasUnconfirmedSave) this.pendingCreateMain = write}
  }

  private settleCreationCompanions(batchId: string, receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>): void {
    if (!this.created || this.creationCompanionsAccepted || this.creationCompanionTargets.length !== 3) return
    const journal = this.dataSet.saveJournal
    if (journal.batchId !== batchId) throw Error('原开通关联批次已变化')
    this.databaseCreate?.accept(journal, receipts)
    this.rootCreate?.accept(journal, receipts)
    this.creationCompanionsAccepted = this.creationCompanionTargets.every(target => journal.views.some(view =>
      view.tableName === target.tableName && view.viewId === target.viewId && view.state === 'applied'
      && view.ids.length === 1 && view.ids[0] === target.ids?.[0]))
  }

  private needsDefaultExitCheck(): boolean {
    if (this.created || readText(this.main.getEditingRow(this.appId), 'AppType') !== STOPPED_APPLICATION_STATUS) return false
    const main = this.main
    const baseline = main.dirtyTracking.getOriginal(this.appId) ?? main.rows.find(row => main.getPkKey(row) === this.appId)
    return readText(baseline, 'AppType') !== STOPPED_APPLICATION_STATUS
  }

  private capturePlannedStop(): PlannedApplicationStop | undefined {
    if (!this.needsDefaultExitCheck()) return undefined
    const main = this.main, row = main.rows.find(item => main.getPkKey(item) === this.appId)
    const checkDefaultReference = this.checkDefaultReference
    if (!row || !checkDefaultReference || main.fieldAccess(row, 'AppType').read !== 'visible') {
      throw Error('无法确认原应用状态或本企业默认项目')
    }
    const assertOriginal = main.captureReadRow(row, ['rowid'])
    const assertCurrent = () => {
      assertOriginal()
      if (!this.needsDefaultExitCheck() || main.fieldAccess(row, 'AppType').read !== 'visible') {
        throw Error('待提交的停用状态已变化，请重新保存')
      }
    }
    return {checkDefaultReference: () => checkDefaultReference(this.appId), assertCurrent}
  }

  /** 分别处理应用主体及关联修改的提交结果。 */ async save(): Promise<ApplicationManagerSaveOutcome> {
    try { this.assertCreator?.() } catch (cause) {
      return {success: false, mainSaved: this.mainConfirmed, message: failure(cause)}
    }
    const pending = this.saveViews.filter(view => view.hasUnconfirmedSave)
    if (pending.length) {
      try {
        const edit = this.pendingRuntimeEdit
        const ownerWrite = this.pendingOwner
        const createMain = this.pendingCreateMain
        const original = this.dataSet.saveJournal
        const batchId = createMain?.batchId ?? edit?.batchId ?? ownerWrite?.batchId ?? original.batchId
        if (!batchId || original.batchId !== batchId) throw Error('原保存批次或办理对象已变化')
        const result = await this.dataSet.verifySaveJournalAndRead({batchId, receiptViews: pending, readbackViews: []})
        assertApplicationRecovery(original, result.journal, this.dataSet.saveJournal)
        if (ownerWrite) this.acceptOwnerReceipt(ownerWrite, result.confirmedViewResults ?? [])
        if (this.databaseCreate) this.settleCreationCompanions(batchId, result.confirmedViewResults ?? [])
        if (this.hasUnconfirmedSave || result.settlement === 'unknown') throw result.verificationError ?? new Error('原提交仍待核验')
        const main = this.main
        const confirmed = result.journal.views.some(view => view.tableName === main.tableName && view.viewId === main.viewId
          && view.state === 'applied' && view.ids.length === 1 && view.ids[0] === this.appId)
        if (createMain) {
          this.acceptCreateMain(createMain, result.confirmedViewResults ?? [])
          await this.confirmCreatedMain()
          return {success: false, mainSaved: true, message: '原应用主记录已确认，仍有依附记录待提交，可继续保存'}
        }
        if (edit) {
          this.pendingRuntimeEdit = undefined
          if (!confirmed) return {success: false, mainSaved: false, message: '原应用修改未获确认'}
          if (companionReceiptKey({journal: result.journal, receipts: result.confirmedViewResults ?? [], view: main,
            submittedId: this.appId, added: false}) !== this.appId) return this.rejectRuntimeReceipt(edit)
          this.confirmedRuntimeEdit = {label: edit.label, changes: edit.changes, readyForReadback: false}
        }
        if (ownerWrite && !this.confirmedOwner) return {success: false, mainSaved: confirmed, message: '原负责人提交未获确认'}
        const incomplete = result.settlement === 'partial'
        const remaining = incomplete || this.saveViews.some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
        if (this.confirmedOwner || this.needsCompanionReadback || (!incomplete && this.confirmedRuntimeEdit)) return this.verifyConfirmedSave('原提交已确认')
        if (this.created && !this.creationCompanionsAccepted) {
          return {success: false, mainSaved: this.mainConfirmed, message: '原提交已核验，仍有依附记录待确认'}
        }
        return {success: !remaining, mainSaved: this.created ? this.mainConfirmed : this.confirmedRuntimeEdit !== undefined || !remaining,
          message: remaining ? '原提交已确认，仍有未提交的修改，可继续保存' : '原提交已确认'}
      } catch (cause) {
        return {success: false, mainSaved: this.mainConfirmed, message: `原提交核验：${failure(cause)}`}
      }
    }
    if (this.invalidRuntimeReceipt) return this.rejectRuntimeReceipt()
    if (this.needsCreationReadback) {
      try {
        await this.confirmCreatedMain()
        return {success: false, mainSaved: true, message: '原应用主记录已回读，仍有依附记录待提交，可继续保存'}
      } catch (cause) {
        return {success: false, mainSaved: true, message: `应用主记录回读未确认：${failure(cause)}`}
      }
    }
    // 负责人未办完时可单独补办。若主表又有新修改，先核对上次已写入的应用字段。
    if (this.needsOwnerReadback || this.needsCompanionReadback || this.runtimeEditReadback
      || (this.confirmedRuntimeEdit && this.main.hasEditingChanges(this.appId))) {
      return this.verifyConfirmedSave(this.created ? '新增成功' : '保存成功')
    }
    let problem = ''
    const ownerBatch = this.ownerRetryBatch()
    try { problem = this.validate(ownerBatch !== undefined) } catch (cause) { problem = failure(cause) }
    if (problem) return {success: false, mainSaved: this.mainConfirmed, message: problem}
    const main = this.main, owner = this.owner
    const ownerTarget = this.ownerId === undefined ? [] : [{tableName: owner.tableName, viewId: owner.viewId, ids: [this.ownerId]}]
    const mainTarget = {tableName: main.tableName, viewId: main.viewId, ids: [this.appId]}
    try {
      if (!this.created || this.creationCompanionsAccepted) {
        const stop = ownerBatch ? undefined : this.capturePlannedStop()
        const ownerIntent = await this.captureOwnerSaveIntent()
        if (stop) {
          stop.assertCurrent()
          await stop.checkDefaultReference()
        }
        const checkedEdit = ownerBatch ? undefined : await prepareApplicationEdit(main, this.appId)
        if (stop) stop.assertCurrent()
        else if (!ownerBatch && this.needsDefaultExitCheck()) throw Error('待提交的停用状态已变化，请重新保存')
        ownerIntent.assertCurrent()
        // 等待负责人或默认应用核对期间也可能产生新的主表草稿。
        if (this.confirmedRuntimeEdit && main.hasEditingChanges(this.appId)) return this.verifyRuntimeEdit(this.confirmedRuntimeEdit)
        if (ownerBatch && (ownerBatch !== this.ownerRetryBatch() || !ownerIntent.change)) {
          throw Error('原负责人批次或草稿已变化，请重新核对')
        }
        const edit = checkedEdit?.()
        const save = this.dispatchSave([{views: [mainTarget, ...ownerTarget]}], ownerIntent)
        const batchId = this.dataSet.saveJournal.batchId
        const result = await save.finally(() => {
          if (main.hasUnconfirmedSave && batchId && edit) {
            this.pendingRuntimeEdit = {batchId, ...edit}
          }
        })
        if (edit) {
          const journal = this.dataSet.saveJournal
          const receipts = result.results.flatMap(item => item.data?.viewResults ?? [])
          if (batchId && journal.batchId === batchId && companionReceiptKey({journal, receipts, view: main, submittedId: this.appId, added: false}) === this.appId) {
            this.confirmedRuntimeEdit = {...edit, readyForReadback: false}
          } else if (result.success) return this.rejectRuntimeReceipt(edit)
        }
        if (result.success) return this.verifyConfirmedSave('保存成功')
        const failureDetail = result.results.at(-1)?.error?.message ?? result.results.at(-1)?.message ?? '请刷新核验'
        const mainSaved = this.confirmedRuntimeEdit !== undefined
        const message = mainSaved ? '应用已保存，负责人修改未确认' : '保存未确认'
        return {success: false, mainSaved, message: `${message}：${failureDetail}`}
      }
      if (!this.mainConfirmed) {
        const initialOwner = await this.captureOwnerSaveIntent()
        const assertDatabase = await this.verifyDatabaseSelection()
        initialOwner.assertCurrent()
        initialOwner.assertCandidate?.()
        await withApplicationDatabaseSelection(main, assertDatabase, () => this.createApplicationMain())
      }
      try { await this.confirmCreatedMain() } catch (cause) {
        return {success: false, mainSaved: true, message: `应用主记录回读未确认：${failure(cause)}`}
      }
      const ownerIntent = await this.captureOwnerSaveIntent()
      const navigation = await this.stageNavigationRoot()
      const assertDatabase = this.databaseCreate?.accepted ? undefined : await this.verifyDatabaseSelection()
      ownerIntent.assertCurrent()
      const relation = this.relation, root = this.root, relationId = this.relationId
      if (relationId === undefined) throw Error('缺少原默认数据库关联')
      if (!this.databaseCreate?.accepted) this.databaseCreate = new ApplicationCreateCompanion(relation, relationId, 'database')
      if (!this.rootCreate?.accepted) this.rootCreate = new ApplicationCreateCompanion(root, this.appId, {navigation})
      this.creationCompanionTargets = [{tableName: relation.tableName, viewId: relation.viewId, ids: [relationId]},
        ...ownerTarget, {tableName: root.tableName, viewId: root.viewId, ids: [this.appId]}]
      const dispatch = () => this.dispatchSave([{views: this.creationCompanionTargets}], ownerIntent, true)
      const result = await (assertDatabase ? withApplicationDatabaseSelection(relation, assertDatabase, dispatch) : dispatch())
      if (result.success) return this.verifyConfirmedSave('新增成功')
      const reason = result.results.at(-1)?.error?.message ?? '结果未确认，请刷新核验'
      return this.mainConfirmed
        ? {success: false, mainSaved: true, message: `应用系统已创建，默认数据库、负责人或导航根未写入：${reason}；可再次保存补写`}
        : {success: false, mainSaved: false, message: `新增未完成：${reason}`}
    } catch (cause) {
      if (!this.created || !this.mainConfirmed) return {success: false, mainSaved: this.mainConfirmed, message: failure(cause)}
      const unknown = [this.relation, owner, this.root].some(view => view.hasUnconfirmedSave)
      return {success: false, mainSaved: true, message: unknown
        ? `应用系统已创建，默认数据库、负责人或导航根保存结果未确认：${failure(cause)}；请核验原提交`
        : `应用系统已创建，默认数据库、负责人或导航根未写入：${failure(cause)}；可再次保存补写`}
    }
  }

  // 已结算但回执矛盾时，空保存不能替代本次应用字段更新证明或继续修改租户门户。
  private invalidRuntimeReceipt = ''
  private rejectRuntimeReceipt(edit?: ApplicationEdit): ApplicationManagerSaveOutcome {
    if (edit) this.invalidRuntimeReceipt = edit.label
    return {success: false, mainSaved: false, message: `${this.invalidRuntimeReceipt}没有原应用保存回执，请关闭后重新核对`}
  }

  /** 放弃本窗未提交的修改；已确认的主表不回滚，未确认保存原样保留由原保存入口核验。 */
  cancel(): void {
    const views = [this.relation, this.owner, this.root, this.main]
    if (this.hasUnconfirmedSave || this.saveViews.some(view => view.mutating)) throw new Error('原提交尚未完成，当前记录需保留')
    if (!this.created) {
      this.main.discardEditingRows([this.appId])
      if (this.ownerId !== undefined) this.owner.discardPendingChanges([this.ownerId])
      return
    }
    for (const view of views.slice(0, 3)) if (view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges()) view.discardPendingChanges()
    if (this.mainConfirmed) this.main.discardEditingRows([this.appId])
    else this.main.discardPendingChanges([this.appId])
  }
}

/**
 * 删除停用应用：项目蓝图下仍有节点则拒绝；先删负责人关系、全部数据库关联和导航根，再删主表。
 * 返回原批次，供同一实例独立核验与回读；分阶段提交不提供事务。
 */
export async function deleteApplication(dataSet: DataSet, row: Readonly<DataRow>, options: Readonly<{
  assertCallerCurrent: () => void; checkDefaultReference: ApplicationDefaultReferenceCheck
}>): Promise<ApplicationDeletion> {
  const list = requireView(dataSet, MAIN), appId = readApplicationId(row, list)
  if (!appId) throw new Error('应用系统缺少可读的身份')
  if (readText(row, 'AppType') !== APPLICATION_DELETABLE_STATUS) throw new Error('仅“停用”状态的应用系统可删除')
  if (list.deleteActionState(row) !== 'enabled') throw new Error('当前无删除该应用系统的权限')
  const assertOriginal = list.captureReadRow(row, ['rowid', 'AppType']), login = lowcodeApi.session.get()
  const assertOwner = () => {
    if (!login || lowcodeApi.session.get() !== login) throw new Error('当前登录会话已变化，请重新选择应用')
  }
  const assertCurrent = () => {
    assertOwner()
    options.assertCallerCurrent()
    assertOriginal()
  }
  const main = requireView(dataSet, MAIN, 'form'), children = requireView(dataSet, NAVIGATION, 'children')
  const cleanup = requireView(dataSet, RELATION, 'cleanup'), owner = requireView(dataSet, OWNER), root = requireView(dataSet, NAVIGATION)
  const writeViews = [main, cleanup, owner, root]
  assertCurrent()
  assertDeleteViewsIdle(writeViews)
  const proofs = await Promise.all([...writeViews, children].map(view => readApplicationDeleteView(view, appId)))
  const assertReadSet = () => {
    assertCurrent()
    for (const proof of proofs) proof()
  }
  assertReadSet()
  assertDeleteViewsIdle(writeViews)
  if (children.rows.length > 0 || children.total > 0) throw new Error('该应用的项目蓝图下仍有节点，不能删除')
  assertDeleteCount(children, '项目蓝图子节点')
  const [target] = main.rows
  assertDeleteCount(main, '应用主记录')
  if (main.rows.length !== 1 || !target || readApplicationId(target, main) !== appId
    || main.fieldAccess(target, 'AppType').read !== 'visible' || readText(target, 'AppType') !== APPLICATION_DELETABLE_STATUS) {
    throw new Error('应用系统状态已变化或不可删除，请刷新列表')
  }
  if (root.rows.length > 1 || owner.rows.length > 1) throw new Error('应用导航根或负责人关系不唯一，请核对后再删除')
  const companions = [owner, cleanup, root].map(view => prepareApplicationDeleteRows(view, appId))
  const primary = prepareApplicationDeleteRows(main, appId)
  const targets = [...companions, primary].filter(item => item.rows.length > 0).map(({view, rows}) => ({
    view, ids: rows.map(item => item.id), context: JSON.stringify(view.queryContext), scope: JSON.stringify(view.scopeFilter),
  }))
  const selectors = targets.map(({view, ids}) => ({tableName: view.tableName, viewId: view.viewId, ids}))
  const phases = [...(selectors.length > 1 ? [{views: selectors.slice(0, -1)}] : []), {views: selectors.slice(-1)}]
  await options.checkDefaultReference(appId)
  assertReadSet()
  assertDeleteViewsIdle(writeViews)
  const staged: StagedApplicationDelete[] = []
  try {
    for (const {view, rows} of [...companions, primary]) for (const item of rows) {
      assertReadSet()
      item.assertOriginal()
      if (view.deleteActionState(item.row) !== 'enabled' || view.commitMode !== 'staged') throw new Error('原记录的删除许可或暂存方式已变化')
      const removal = view.removeRow(item.id)
      const snapshot = view.dirtyTracking.getPendingDeleteSnapshot(item.id)
      if (snapshot) staged.push({view, id: item.id, snapshot})
      if (await removal !== true || !snapshot) throw new Error('应用原记录未进入当前删除批次')
    }
    assertReadSet()
    if (staged.some(item => !isOriginalStagedDelete(item))) throw new Error('原删除草稿已变化，请刷新后重新办理')
    const {batchId} = dataSet.prepareSaveJournalPhases(phases)
    if (!batchId) throw new Error('原应用删除缺少正式批次')
    const [settlement] = await Promise.allSettled([dataSet.saveChangesInPhases(phases)])
    const reason = settlement.status === 'rejected' ? failure(settlement.reason)
      : settlement.value.results.at(-1)?.error?.message ?? dataSet.saveJournal.originalError?.message ?? ''
    return new ApplicationDeletion({dataSet, batchId, appId, main, targets, staged, assertOwner, reason})
  } catch (cause) {
    for (const item of staged) if (isOriginalStagedDelete(item) && !item.view.hasUnconfirmedSave) item.view.discardPendingChanges([item.id])
    throw cause
  }
}

/** 删除不能替别人撤销同一实例尚在办理的编辑或核验。 */
function assertDeleteViewsIdle(views: readonly DataView[]): void {
  if (views.some(view => view.mutating || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) {
    throw new Error('存在其他待处理修改或原保存待核验，请先完成原办理')
  }
  if (views.some(view => view.commitMode !== 'staged')) throw new Error('应用删除需要正式暂存视图')
}

async function readApplicationDeleteView(view: DataView, appId: string): Promise<() => void> {
  view.queryContext = {...view.queryContext, appId}
  const result = await view.requestRefresh({defer: false})
  if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? new Error(`${view.tableName} 正式删除检查读取未完成`)
  return view.captureReadResult()
}

function assertDeleteCount(view: DataView, label: string): void {
  if (!view.isCompleteResult()) {
    throw new Error(`未能确认${label}已读全`)
  }
}

/** 只核正式范围中的等值条件，负责人类型等常量从本次 DataView 场景取得。 */
function prepareApplicationDeleteRows(view: DataView, appId: string) {
  assertDeleteCount(view, `${view.tableName} 关联记录`)
  const scope = view.scopeFilter
  if (!scope || ('logic' in scope && scope.logic !== 'and')) throw new Error('应用删除视图缺少正式作用范围')
  const conditions = 'logic' in scope ? scope.filters : [scope]
  const expected = new Map<string, string>()
  let hasApplicationKey = false
  for (const condition of conditions) {
    if ('logic' in condition || condition.operator !== 'eq') throw new Error('应用删除视图的正式范围无效')
    const value = condition.value
    if (isRecord(value) && value['Type'] === 'GetInputParam' && value['ParamName'] === 'appId') {
      expected.set(condition.field, appId)
      hasApplicationKey = true
    } else if (typeof value === 'string' || typeof value === 'number') expected.set(condition.field, String(value))
    else throw new Error('应用删除视图包含无法核对的正式范围')
  }
  if (!hasApplicationKey) throw new Error('应用删除视图缺少原应用键范围')
  const additionalFields = view.tableName === MAIN ? ['AppType'] : view.tableName === OWNER ? ['sysId'] : []
  const fields = [...new Set([view.primaryKey, ...expected.keys(), ...additionalFields])]
  const unique = new Set<string>()
  const rows = view.rows.map(row => {
    const id = view.getPkKey(row)
    if (id === undefined || id === '' || unique.has(String(id)) || [...expected].some(([field, value]) => readText(row, field) !== value)) {
      throw new Error('关联记录与原应用查询范围不一致')
    }
    const assertOriginal = view.captureReadRow(row, fields)
    const ownerApplication = view.tableName === OWNER ? readText(row, 'sysId') : ''
    if (ownerApplication && ownerApplication !== appId) throw new Error('负责人关系与原应用查询范围不一致')
    if (view.deleteActionState(row) !== 'enabled') throw new Error(`当前无删除 ${view.tableName} 记录的权限`)
    unique.add(String(id))
    return {id, row, assertOriginal}
  })
  return {view, rows}
}

/** 应用维护只允许改业务字段，创建企业和创建人不随使用或负责人变更。 */
function assertCreationUnchanged(main: DataView, appId: string): void {
  const staged = main.getEditingPatch(appId) ?? {}
  const changes = main.getDirtyChanges(appId)
  if (['EntId', 'CreateUser'].some(field => Object.hasOwn(staged, field) || Object.hasOwn(changes, field))) {
    throw Error('应用创建归属不可更改')
  }
}
