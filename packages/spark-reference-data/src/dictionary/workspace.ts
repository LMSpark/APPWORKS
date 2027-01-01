/**
 * @module @spark-appworks/spark-reference-data:dictionary/workspace
 * 职责：字典专题的定义/条目业务约束，复用正式DataSet的查询、编辑覆盖及批量提交。
 * 边界：不发送HTTP、不保存第二份行数据、不把字典查询授权转换为元记录维护授权。
 * AI用途：设计页绑定definition，独立数据页绑定entries并消费已保存标题，各自通过明确的保存方法提交。
 */
import {withQueryView, DataViewFilter, captureSaveReceiptCheck, pendingSaveIds, RequestState, type DataView, type DataSet, type DataRow} from '@spark-appworks/spark-data'
import {DictionarySchema} from './schema'

/** 仅在当前字典工作区提交前使用，类型调整覆盖原定义下全部条目。 */
type CodeReview = Readonly<{
  /** 本次提交涉及编码的原行及新增行。 */
  changedCodes: ReadonlySet<string | number>
  /** 设计端调整字段类型时只核原条目，不要求业务条目的编辑权。 */
  changingType: boolean
  /** 拟保存的定义或当前数据端关联的原定义。 */
  definition: DataRow
}>

/** 与既有字典创建合同一致的本地时间格式；由新增行创建时调用一次。 */
function formatCreationTime(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}

/** 已装配正式模型的字典维护输入；一个实例只维护一个确定的字典。 */
type DictionaryWorkspaceInput = Readonly<{
  /** 正式字典定义与条目模型装配出的运行空间。 */
  dataSet: DataSet
  /** 本次唯一字典资源身份。 */
  dictionaryId: string
  /** 设计页仅按需读取条目；数据页进入时读取完整条目视图。 */
  purpose: 'design' | 'data'
  /** 新建时仍先正式查询空目标，取得新增权限与保存基线。 */
  create?: boolean
  /** 按该视图的当前查询和列配置重新取得候选字段，仍须逐字段核写入权限。 */
  candidateFields: (view: DataView) => ReadonlyArray<Readonly<{name:string}>>
}>

/** 只保留条目读取时的定义来源和查询证明。显示排序不改变定义归属。 */
type EntryQuery = Readonly<{
  /** 分项确认后用原应用键核对重读结果，不从当前登录应用补值。 */
  applicationId: unknown
  /** 原条目范围是否在草稿变更行数前读全。 */
  complete: boolean
  /** 检查当时的定义查询及可读的所属应用。 */
  checkDefinition: () => void
  /** 编码查重和删除还须沿用原条目查询。 */
  checkEntries: () => void
}>

type DictionarySaveCapture = {view: DataView; ids: Array<string | number>; failure: Error | undefined}


/** 定义与条目共用原DataSet保存owner；失败后只能先重读核验，不自动重放。 */
export class DictionaryWorkspace {
  /** 方案设计定义视图；数据页只消费其已保存配置。 */
  readonly definition: DataView
  /** 业务条目视图；普通提交与设计定义隔离。 */
  readonly entries: DataView
  readonly #input: DictionaryWorkspaceInput
  readonly #purpose: DictionaryWorkspaceInput['purpose']
  #busy = false
  #unconfirmed: DictionarySaveCapture[] = []
  #entriesLoaded = false
  #entryQuery: EntryQuery | undefined
  #creating: boolean

  /** 接受正式模型装配的DataSet；业务过滤进入视图配置，分页重查也保留同一范围。 */
  constructor(input: DictionaryWorkspaceInput) {
    if (!input.dictionaryId.trim()) throw new Error('字典身份不能为空')
    const definition = input.dataSet.getView('_Base_DictType', 'default')
    const entries = input.dataSet.getView('_Base_DictData', 'default')
    if (!definition || !entries) throw new Error('字典维护空间缺少正式定义或条目视图')
    this.#input = Object.freeze({...input})
    this.#purpose = input.purpose
    this.#creating = input.create === true
    this.definition = definition
    this.entries = entries
    definition.queryContext = {rowid: input.dictionaryId}
    entries.queryContext = {rowid: input.dictionaryId}
    definition.configure({filterExpression: DataViewFilter.condition({field: 'rowid', operator: 'eq', value: input.dictionaryId}).toJSON(),
      queryConfig: {allPages: true}, commitMode: 'staged'})
    entries.configure({filterExpression: DataViewFilter.condition({field: 'typeid', operator: 'eq', value: input.dictionaryId}).toJSON(),
      queryConfig: {allPages: true}, sortExpression: [{field: 'ordIdx', direction: 'asc'}, {field: 'rowid', direction: 'asc'}],
      commitMode: 'staged', valueField: 'val', labelField: 'txt'})
  }

  /** 是否有本地编辑或结果待核验；宿主以此阻止误关和目标切换。 */
  get pending(): boolean {
    return this.requiresVerification || [this.definition, this.entries].some(view => view.hasEditingChanges()
      || view.dirtyTracking.hasPendingChanges())
  }
  /** 提交回执不确定时，禁用再次保存并提供显式重读入口。 */
  get requiresVerification(): boolean { return this.#unconfirmed.length > 0 }
  /** 删除后重新查询，定义和条目均不再返回；宿主结束本次维护实例。 */
  get removed(): boolean { return false }

  /** 首次读取；显式重读先核验未知提交，只有无未知提交时才丢弃本地修改。 */
  load(discard = false): Promise<void> {
    return this.reload(discard)
  }

  private async reload(discard: boolean, confirmed?: EntryQuery): Promise<void> {
    if (this.#busy || this.pending && !discard) throw new Error('请先保存或明确放弃字典修改')
    this.#busy = true
    try {
      const recoveryViews = this.#entriesLoaded ? [this.entries, this.definition] : [this.definition]
      if (!this.requiresVerification) this.#unconfirmed = recoveryViews.filter(view => view.hasUnconfirmedSave)
        .map(view => ({view, ids: pendingSaveIds(view), failure: view.mutatingError ?? undefined}))
      if (this.#unconfirmed.length) {
        if (this.#unconfirmed.some(({view, ids, failure}) => !failure || !view.hasUnconfirmedSaveFor(ids, failure))) {
          throw new Error('字典提交结果缺少可核验的原捕获，不能安全重读')
        }
        const entriesSubmitted = this.#unconfirmed.some(item => item.view === this.entries)
        const resolution = await this.#input.dataSet.resolveUnconfirmedSaves(this.#unconfirmed.map(item => item.view))
        this.#unconfirmed = this.#unconfirmed.filter(capture => {
          const result = resolution.views.find(item => item.tableName === capture.view.tableName && item.viewId === capture.view.viewId)
          if (result?.state === 'unknown' && result.error && capture.view.hasUnconfirmedSaveFor(capture.ids, result.error)) {
            capture.failure = result.error
          }
          return !result || result.state === 'unknown'
        })
        if (this.requiresVerification) {
          throw resolution.views.find(view => view.state === 'unknown')?.error ?? new Error('字典原提交仍未能核验')
        }
        const notApplied = resolution.views.find(view => view.state === 'not-applied')
        if (notApplied) throw notApplied.error ?? new Error('字典原提交未执行，原草稿保留')
        this.#creating = false
        if (this.pending) throw new Error('原提交已确认，仍有随后发生的编辑，请保留并处理')
        if (entriesSubmitted) confirmed = this.#entryQuery
      } else if (discard) {
        for (const view of recoveryViews) if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) view.discardPendingChanges()
      }
      confirmed?.checkDefinition()
      const result = await this.definition.loadFromServer({singleFlight: false})
      if (!result.success) throw new Error(result.message ?? '字典定义读取失败')
      if (!this.#creating || this.definition.rows.length > 0) this.assertScope()
      if (confirmed && this.definition.rows[0]?.['AppId'] !== confirmed.applicationId) {
        throw new Error('字典所属应用已变化，请重新核对定义和条目')
      }
      if (this.#purpose === 'data' || this.#creating || this.#entriesLoaded) {
        await this.loadEntries(this.#purpose === 'design' || this.#creating)
      }
      if (this.#creating && this.definition.rows.length === 0) {
        if (this.entries.rows.length > 0) throw new Error('新字典身份下已有条目，不能继续创建')
        if (this.definition.addActionState() !== 'enabled') throw new Error('当前查询不允许新建字典')
        await this.definition.addRowWithIdentity({field: 'rowid', value: this.#input.dictionaryId}, {AppId: '',
          TypeName: '', dictionaryType: '0', val: '编码', txt: '显示文本', crttime: formatCreationTime()})
      }
      this.assertScope()
      this.definition.setCurrentRow(this.definition.rows[0] ?? null)
    } catch (cause) {
      if (!confirmed) throw cause
      throw new Error(`字典条目提交已确认，原工作区回读失败，请勿重复提交。${cause instanceof Error ? cause.message : String(cause)}`, {cause})
    } finally { this.#busy = false }
  }

  /** 原查询权限控制新增；类型归属固定为本次字典，不由页面传入。 */
  async addEntry(): Promise<void> {
    this.assertEditable()
    if (this.#creating) throw new Error('请先保存字典设计，再进入数据维护')
    this.requireEntryDefinition()
    if (this.entries.addActionState() !== 'enabled') throw new Error('当前查询不允许新增字典条目')
    const values = {typeid: this.#input.dictionaryId, val: '', txt: '', crttime: formatCreationTime(), ordIdx: 0}
    this.assertNewEntryWritable(values, new Set(['ordIdx']))
    const row = await this.entries.addRow(values)
    if (!('rowid' in row) || typeof row['rowid'] !== 'string') throw new Error('新增字典条目没有正式身份')
    this.entries.setCurrentRowById(row['rowid'])
  }

  /**
   * 只读核候选批次能否沿当前查询和字典定义写入原条目DataView，不查询或修改任何状态。
   * @param values 仅包含当前正式输出列中显式允许AI新增的字段。
   * @returns 当前批次可写时为undefined；否则为拒绝原因。
   */
  entryAppendError(values: ReadonlyArray<Readonly<Record<string, unknown>>>): string | undefined {
    try { this.prepareEntryAppend(values); return undefined }
    catch (error) { return error instanceof Error ? error.message : String(error) }
  }

  /**
   * 全批预检后将候选暂存到原 entries DataView；持久化仍由 saveData/原取消处理。
   * @param values 仅包含当前正式输出列中显式允许AI新增的字段；字典归属、创建时间及缺省排序由领域补入。
   * @throws 任一候选、当前查询、字段权限或正式列规则不合格时，拒绝整批且不新增行。
   */
  async appendEntries(values: ReadonlyArray<Readonly<Record<string, unknown>>>): Promise<void> {
    const prepared = this.prepareEntryAppend(values)
    if (prepared.length === 0) return
    this.#busy = true
    let added = 0
    try {
      for (const candidate of prepared) {
        this.assertEntryAppendContext()
        const row = await this.entries.addRow(candidate)
        added++
        this.assertEntryAppendContext()
        const id = this.entries.getPkKey(row)
        if (id === undefined) throw new Error('候选条目新增后缺少正式身份')
        if (added === 1) this.entries.setCurrentRowById(id)
      }
    } catch (error) {
      if (added > 0) throw new Error(`候选条目部分已加入原草稿，请在原条目处理：${error instanceof Error ? error.message : String(error)}`)
      throw error
    } finally {
      this.#busy = false
    }
  }

  /** 删除先进入DataView暂存态；正式提交仍由统一批量保存校验每条权限。 */
  async removeEntry(id: string | number): Promise<void> {
    this.assertEditable()
    if (!this.canRemoveEntry(id)) throw new Error('当前查询不允许删除该字典条目')
    if (this.entries.dirtyTracking.pendingCreateIds.has(id)) {
      this.entries.discardPendingChanges([id])
      return
    }
    await this.entries.removeRow(id)
  }

  /**
   * 条目移除的呈现及执行共用判断；取消本实例新增草稿不借用服务端删除权限。
   * @param id 本次条目视图中的主键。
   * @returns 当前可移除该条目或取消其新增草稿时为true。
   */
  canRemoveEntry(id: string | number): boolean {
    if (this.#busy || this.requiresVerification) return false
    const row = this.entries.rows.find(item => this.entries.getPkKey(item) === id)
    if (!row) return false
    if (this.entries.dirtyTracking.pendingCreateIds.has(id)) return true
    try {
      this.assertEntryQuery()
      this.entries.captureReadRow(row, ['typeid'])()
      this.assertEntry(row)
      return this.entries.deleteActionState(row) === 'enabled'
    } catch {return false}
  }

  /** 仅提交设计定义；数据更改不能混入设计保存。删除资源另按完整性规则提交。 */
  async saveDesign(): Promise<void> { await this.save(this.definition) }

  /** 仅提交业务条目，消费已保存的设计；不能顺带保存标题或新建设计。 */
  async saveData(): Promise<void> {
    if (this.#creating) throw new Error('请先保存字典设计，再维护业务数据')
    await this.save(this.entries)
  }

  /** 本次已加载条目的显示顺序是否可通过原条目视图暂存。 */
  get canApplyDisplayedOrder(): boolean { return (this.displayedOrderTargets()?.length ?? 0) > 0 }

  /** 按调用时已显示的条目顺序更新 ordIdx 编辑覆盖；普通保存仍由 DataSet/DataView 提交。 */
  applyDisplayedOrder(): Promise<void> {
    try {
      const targets = this.displayedOrderTargets()
      if (!targets) throw new Error('当前字典条目不满足设置排序条件')
      for (const {id, order} of targets) this.entries.updateEditingValue(id, 'ordIdx', order)
      return Promise.resolve()
    } catch (error) {
      return Promise.reject(error)
    }
  }

  /** 显示可用性与执行共用的无副作用检查；不查询、不修改或保存数据。 */
  private displayedOrderTargets(): Array<{id: string | number; order: number}> | undefined {
    try {
      if (this.#busy || this.requiresVerification || this.#creating
        || this.#input.dataSet.destroyed || this.definition.destroyed || this.entries.destroyed
        || this.definition.hasUnconfirmedSave || this.entries.hasUnconfirmedSave
        || this.definition.mutating || this.entries.mutating
        || this.definition.refreshPending || this.entries.refreshPending
        || this.definition.requestState !== RequestState.Loaded || this.entries.requestState !== RequestState.Loaded
        || this.definition.loadingError || this.entries.loadingError
        || this.definition.hasEditingChanges() || this.definition.dirtyTracking.hasPendingChanges()) return undefined

      this.assertScope()
      this.requireEntryDefinition()
      if (this.entries.rows.length === 0) return []
      const column = this.entries.getColumn('ordIdx')
      if (!column || column.isPrimaryKey === true || this.entries.effectivePkFields.includes('ordIdx')
        || column.isComputed === true || column.computeExpression !== undefined) return undefined
      const validator = this.entries.validator
      if (!validator) return undefined

      const ids = new Set<string | number>(), targets: Array<{id: string | number; order: number}> = []
      for (const [index, row] of this.entries.rows.entries()) {
        const id = this.entries.getPkKey(row)
        if (id === undefined || typeof id === 'number' && !Number.isFinite(id)
          || typeof id === 'string' && !id.trim() || ids.has(id)) return undefined
        ids.add(id)
        this.assertEntry(row)
        const access = this.entries.fieldAccess(row, 'ordIdx')
        if (access.read !== 'visible' || access.write !== 'allowed') return undefined
        const isCreate = this.entries.dirtyTracking.pendingCreateIds.has(id)
        if (isCreate) {
          if (this.entries.addActionState() !== 'enabled') return undefined
        }
        const order = index + 1
        if (!Number.isSafeInteger(order) || !validator.validateColumns({...row, ordIdx: order}, new Set(['ordIdx'])).valid) return undefined
        targets.push({id, order})
      }
      return targets
    } catch {
      return undefined
    }
  }

  private async save(target: DataView): Promise<void> {
    if (this.#busy || this.requiresVerification) throw new Error('字典提交或结果核验尚未结束')
    const entryQuery = target === this.entries ? this.requireEntryDefinition() : undefined
    if (target === this.entries && target.dirtyTracking.pendingDeleteIds.size) this.assertEntryQuery()
    const other = target === this.definition ? this.entries : this.definition
    if (other.hasEditingChanges() || other.dirtyTracking.hasPendingChanges()) throw new Error('设计配置与业务数据必须分别维护和保存，请先取消另一类修改')
    const row = this.definition.getEditingRow(this.#input.dictionaryId)
    if (!row) throw new Error('字典定义已失效')
    const saveScope = () => ({views:[{tableName:target.tableName, viewId:target.viewId, ids:pendingSaveIds(target)}]})
    const definitionChanges = this.changedFields(this.definition, this.#input.dictionaryId)
    const changingType = target === this.definition && !!definitionChanges?.includes('dictionaryType')
    const original = changingType ? this.#input.dataSet.captureSaveTarget(saveScope()) : undefined
    if (changingType && !this.#entriesLoaded) {
      this.#busy = true
      try {
        await this.loadEntries(true)
        this.assertScope()
      } finally { this.#busy = false }
    }
    if (changingType) {
      if (!original?.(saveScope()) || this.entries.hasEditingChanges() || this.entries.dirtyTracking.hasPendingChanges()) {
        throw Error('读取条目期间字典草稿已变化，请重新确认')
      }
      this.assertEntriesComplete()
    }
    this.assertScope()
    for (const view of [this.definition, this.entries]) this.assertChangesAllowed(view)
    if (definitionChanges?.includes('AppId')) throw new Error('字典所属应用不可修改')
    if (this.#creating && (typeof row['AppId'] !== 'string' || !row['AppId'].trim())) {
      throw new Error('新建字典必须选择所属应用')
    }
    DictionarySchema.validateDefinition(row, definitionChanges)
    const changedCodes = new Set<string | number>()
    for (const entry of this.entries.rows) {
      const id = this.entries.getPkKey(entry)
      if (id === undefined) throw new Error('字典条目缺少主键')
      const edited = this.entries.getEditingRow(id)
      const fields = this.changedFields(this.entries, id)
      if (fields && definitionChanges?.includes('dictionaryType')) {
        if (this.entries.fieldAccess(entry, 'val').read !== 'visible') throw new Error('条目编码不可读，无法核验编码类型变更')
        fields.push('val')
      }
      if ((!fields || fields.includes('val')) && (!this.definition.getColumn('dictionaryType')
        || row['dictionaryType'] !== '0' && row['dictionaryType'] !== '1' || this.definition.fieldAccess(row, 'dictionaryType').read !== 'visible')) {
        throw new Error('字典编码类型缺失或不可读，无法核验条目编码')
      }
      if (edited) DictionarySchema.validateEntry(edited, row, fields)
      if (!fields || fields.includes('val')) changedCodes.add(id)
    }
    if (changedCodes.size) this.entryCodes(row['dictionaryType'], changedCodes)
    if (changedCodes.size || changingType || target.dirtyTracking.pendingDeleteIds.size) {
      const matches = original ?? this.#input.dataSet.captureSaveTarget(saveScope())
      const guard = () => {
        this.assertEntryQuery()
        if (!matches(saveScope()) || other.hasEditingChanges() || other.dirtyTracking.hasPendingChanges()) {
          throw Error('核验期间字典草稿已变化，请重新确认')
        }
      }
      this.#busy = true
      try {
        await this.reviewCodes({changedCodes, changingType, definition:row}, guard)
        guard()
        this.assertScope()
        this.assertChangesAllowed(target)
      } finally {this.#busy = false}
    }
    if (this.#purpose === 'design') this.#entriesLoaded = false
    const confirmed = await this.commit(target)
    if (this.pending) throw new Error('本次提交已确认，仍有随后发生的编辑，请保留并处理')
    await this.reload(false, confirmed ? entryQuery : undefined)
  }

  /** 限定原定义和原类型的独立读取，不覆盖编辑视图、原查询凭据或待提交范围。 */
  private async readCodeScope(fresh: DataView, definition: boolean): Promise<void> {
    const id = this.#input.dictionaryId
    const fields = definition ? ['rowid','AppId','dictionaryType'] : ['rowid','typeid','val']
    fresh.queryContext = {rowid:id}
    fresh.filterExpression = {field:definition ? 'rowid' : 'typeid',operator:'eq',value:id}
    fresh.sortExpression = []
    fresh.queryConfig = {fields,allPages:true,cacheType:'none'}
    const result = await fresh.requestRefresh({defer:false})
    if (result.refreshStatus !== 'read' || !fresh.isCompleteResult()) {
      throw fresh.loadingError ?? Error('字典编码复核未完整读取，请重新核对')
    }
    fresh.captureReadResult()()
    for (const row of fresh.rows) {
      if (fresh.getPkKey(row) !== row['rowid'] || fields.some(field => fresh.fieldAccess(row,field).read !== 'visible')) {
        throw Error('字典编码复核缺少正式行键或可读字段')
      }
      fresh.captureReadRow(row,fields)()
    }
  }

  /** 派发前独立核对同类型编码和暂存删除的原行、删除许可。最终并发裁决归服务端。 */
  private async reviewCodes(input: CodeReview, guard: () => void): Promise<void> {
    const {dictionaryId} = this.#input
    const {changedCodes,changingType,definition} = input
    const type = definition['dictionaryType']
    const previous = this.definition.getDirtyChanges(dictionaryId)['dictionaryType']
    const originalType = previous ? previous.from : this.definition.rows[0]?.['dictionaryType']
    guard()
    await withQueryView(this.definition,'dictionaryTypeReview',async fresh => {
      await this.readCodeScope(fresh,true)
      guard()
      const row = fresh.rows[0]
      if (!row || fresh.rows.length !== 1 || row['rowid'] !== dictionaryId || row['AppId'] !== definition['AppId']
        || row['dictionaryType'] !== originalType) throw Error('字典所属应用或编码类型已变化，请重新读取')
      if (changingType && fresh.fieldAccess(row,'dictionaryType').write !== 'allowed') throw Error('当前查询不允许修改编码类型')
    })
    guard()
    await withQueryView(this.entries,'dictionaryValueReview',async fresh => {
      await this.readCodeScope(fresh,false)
      guard()
      const tracking = this.entries.dirtyTracking
      if (tracking.pendingCreateIds.size && (fresh.addActionState() !== 'enabled'
        || fresh.newRowFieldAccess('val').write !== 'allowed')) throw Error('当前查询不允许新增条目编码')
      const remaining = new Set([...changedCodes,...tracking.pendingDeleteIds])
      const occupied = new Set<string | number>(), seen = new Set<string | number>()
      const originals = new Map(this.entries.rows.map(row => [this.entries.getPkKey(row),row]))
      for (const row of fresh.rows) {
        const id = fresh.getPkKey(row)
        if (id === undefined || seen.has(id) || row['typeid'] !== dictionaryId || tracking.isPendingCreate(id)) {
          throw Error('字典条目身份或类型已变化，请重新读取')
        }
        seen.add(id)
        if (remaining.delete(id)) {
          const deleted = tracking.pendingDeleteIds.has(id)
          const before = deleted ? tracking.getPendingDeleteSnapshot(id) : originals.get(id)
          const staged = this.entries.getDirtyChanges(id)['val']
          if (!before || !Object.is(row['val'],staged ? staged.from : before['val'])) throw Error('原条目编码已变化，请重新读取')
          if (deleted ? fresh.deleteActionState(row) !== 'enabled' : !changingType && fresh.fieldAccess(row,'val').write !== 'allowed') {
            throw Error('当前查询不允许修改或移除原条目编码')
          }
        } else {
          const key = DictionarySchema.comparisonKey(row['val'],type)
          if (key !== undefined) occupied.add(key)
        }
      }
      if (changingType && seen.size !== changedCodes.size || [...remaining].some(id => !tracking.isPendingCreate(id))) {
        throw Error('原字典条目范围已变化，请重新读取')
      }
      for (const id of changedCodes) {
        const value = this.entries.getEditingRow(id)?.['val']
        const key = DictionarySchema.comparisonKey(value,type)
        if (key === undefined || occupied.has(key)) throw Error('字典条目编码重复或不可用，请重新核对')
      }
    })
  }

  /** 删除前核实领域实际持久引用及定义、条目结果合同；当前尚未闭合。 */
  get canRemoveDefinition(): boolean { return false }

  /** 实际持久引用和删除结果合同未核实时，拒绝删除且不暂存变更。 */
  removeDefinition(): Promise<void> {
    return Promise.reject(new Error('整字典删除的持久引用及定义、条目结果合同尚未核实，暂不允许删除字典资源。'))
  }

  private async commit(target: DataView): Promise<boolean> {
    const ids = pendingSaveIds(target)
    const check = captureSaveReceiptCheck([{view: target, ids}])
    this.#busy = true
    try {
      const saved = await this.#input.dataSet.saveChanges({views: [{tableName: target.tableName, viewId: target.viewId, ids}]})
      if (!saved.success) throw new Error(saved.message ?? '字典保存未完整确认')
      if (!check(saved.data)) {
        throw new Error('字典保存分项与原提交范围不一致，请核验原提交')
      }
      if (!ids.length) return false
      this.#creating = false
      if (saved.data?.followUpError) throw new Error(`字典提交已确认，后续处理失败，请勿重复提交。${saved.data.followUpError.message}`)
      return true
    } catch (error) {
      if (target.hasUnconfirmedSave) {
        const originalIds = ids.filter(id => target.dirtyTracking.hasPendingChanges(id))
        this.#unconfirmed = [{view: target, ids: originalIds, failure: error instanceof Error ? error : undefined}]
      }
      throw error
    } finally { this.#busy = false }
  }

  private async loadEntries(requireComplete: boolean): Promise<void> {
    this.#entryQuery = undefined
    const definition = this.definition.rows[0]
    const checkDefinition = definition ? this.definition.captureReadRow(definition, ['AppId']) : this.definition.captureReadResult()
    const result = await this.entries.loadFromServer({singleFlight: false})
    checkDefinition()
    if (!result.success) throw new Error(result.message ?? '字典条目读取失败')
    if (requireComplete) this.assertEntriesComplete()
    // 在新增和移除草稿改变行数前捕获完整性，只对这次正式查询有效。
    const checkEntries = this.entries.captureReadResult()
    this.#entryQuery = {
      complete: this.entries.isCompleteResult(),
      applicationId: definition?.['AppId'], checkDefinition, checkEntries,
    }
    this.#entriesLoaded = true
  }

  /** 页面按此状态停用失效操作。重新读取须由当前工作区发起，不能只替换定义。 */
  get entryDefinitionCurrent(): boolean {
    try { this.requireEntryDefinition(); return true } catch { return false }
  }

  private requireEntryDefinition(): EntryQuery {
    if (!this.#entryQuery) throw new Error('字典条目查询已失效，请重新读取')
    this.#entryQuery.checkDefinition()
    return this.#entryQuery
  }

  /** 条目暂存移除后行已退出显示，正式提交仍须核原定义与原条目查询。 */
  private assertEntryQuery(): void {
    this.requireEntryDefinition().checkEntries()
  }

  private assertEntriesComplete(): void {
    if (!this.entries.isCompleteResult()) {
      throw new Error('字典条目未完整读取，不能核验新建身份或编码类型')
    }
  }

  /** 按当次字段权限取标题；没有标题时保留字段，禁止据此裁剪扩展数据。 */
  fieldLabel(name: string): string {
    const field = DictionarySchema.fields.find(item => item.name === name)
    if (!field) throw new Error(`未知字典业务字段 ${name}`)
    if (this.#purpose === 'data' && !this.entryDefinitionCurrent) return field.defaultLabel
    const row = this.definition.getEditingRow(this.#input.dictionaryId)
    if (!row || this.definition.fieldAccess(row, field.titleField).read !== 'visible') return field.defaultLabel
    const label = row[field.titleField]
    return typeof label === 'string' && label.trim() ? label : field.defaultLabel
  }

  private assertEditable(): void {
    if (this.#busy || this.requiresVerification) throw new Error('字典提交或结果核验尚未结束')
    this.assertScope()
  }

  private prepareEntryAppend(values: ReadonlyArray<Readonly<Record<string, unknown>>>): Array<Record<string, unknown>> {
    if (!Array.isArray(values)) throw new Error('候选条目必须是数组')
    if (values.length === 0) return []
    this.assertEntryAppendContext()
    if (this.#busy || this.requiresVerification) throw new Error('字典提交或结果核验尚未结束')
    if (this.#creating) throw new Error('当前字典状态不允许新增条目')
    if (this.definition.hasEditingChanges() || this.definition.dirtyTracking.hasPendingChanges()) {
      throw new Error('字典定义有未保存修改，不能确认候选条目')
    }
    if (this.entries.addActionState() !== 'enabled') throw new Error('当前查询不允许新增字典条目')
    const validator = this.entries.validator
    if (!validator) throw new Error('字典条目缺少正式列校验器')
    const aiFields = new Set(this.#input.candidateFields(this.entries).map(field => field.name))
    const schemaFields = new Set(DictionarySchema.fields.map(field => field.name))
    const output: Array<Record<string, unknown>> = []
    const definition = this.definition.getEditingRow(this.#input.dictionaryId)
    if (!definition) throw new Error('字典定义已失效')
    let reserveCode: ((value: unknown) => void) | undefined
    for (const value of values) {
      if (!isPlainRecord(value)) {
        throw new Error('候选条目必须是普通对象')
      }
      const keys = Reflect.ownKeys(value)
      const stringKeys = keys.filter((key): key is string => typeof key === 'string')
      if (stringKeys.length !== keys.length || stringKeys.some(key => !aiFields.has(key))) throw new Error('候选条目包含未启用字段、身份字段或非输出字段')
      const candidate = Object.fromEntries(stringKeys.map(key => [key, value[key]]))
      const normalized: Record<string, unknown> = {}
      for (const field of stringKeys) {
        const fieldValue = candidate[field]
        if (fieldValue === undefined) continue
        if (schemaFields.has(field)) {
          if (field === 'val' && typeof fieldValue === 'number' && !Number.isFinite(fieldValue)) throw new Error('字典条目编码必须是有限数值')
          if (field !== 'val' && fieldValue !== null && typeof fieldValue !== 'string') throw new Error(`字典字段 ${field} 必须是文本或null`)
        }
        normalized[field] = fieldValue
      }
      if (Object.hasOwn(normalized, 'val')) {
        if (!reserveCode) {
          const definitionRow = this.definition.rows.find(row => row['rowid'] === this.#input.dictionaryId) ?? null
          if (this.definition.fieldAccess(definitionRow, 'dictionaryType').read !== 'visible'
            || definition['dictionaryType'] !== '0' && definition['dictionaryType'] !== '1') {
            throw new Error('字典编码类型不可读或无效，不能确认候选')
          }
          reserveCode = this.entryCodes(definition['dictionaryType'])
        }
        reserveCode(normalized['val'])
      }
      const suppliedSchemaFields = stringKeys.filter(field => schemaFields.has(field))
      DictionarySchema.validateEntry(normalized, definition, suppliedSchemaFields)
      const actualWrite: Record<string, unknown> = {...normalized, typeid: this.#input.dictionaryId, crttime: formatCreationTime()}
      if (!Object.hasOwn(actualWrite, 'ordIdx')) actualWrite['ordIdx'] = 0
      this.assertNewEntryWritable(actualWrite, new Set(Object.keys(actualWrite)))
      output.push(actualWrite)
    }
    this.assertEntryAppendContext()
    return output
  }

  /** 按最终编辑值比较。未改编码的历史行只占位，不因存量重复阻断独立维护。 */
  private entryCodes(dictionaryType: unknown, changed?: ReadonlySet<string | number>): (value: unknown) => void {
    if (!this.#entryQuery?.complete) throw new Error('字典条目未完整读取，不能核验编码重复')
    this.assertEntryQuery()
    if (!this.entries.readSnapshot().fields.includes('val')) throw new Error('条目编码不可读，不能核验重复')
    const seen = new Set<string | number>(), pending: unknown[] = []
    const reserve = (value: unknown, rejectDuplicate = true): void => {
      const code = DictionarySchema.comparisonKey(value, dictionaryType)
      if (code === undefined) return
      if (rejectDuplicate && seen.has(code)) throw new Error(`字典条目编码重复: ${String(value)}`)
      seen.add(code)
    }
    for (const row of this.entries.rows) {
      const id = this.entries.getPkKey(row)
      if (id === undefined) throw new Error('字典条目缺少主键')
      if (this.entries.fieldAccess(row, 'val').read !== 'visible') throw new Error('条目编码不可读，不能核验重复')
      const value = (this.entries.getEditingRow(id) ?? row)['val']
      if (changed?.has(id)) pending.push(value)
      else reserve(value, false)
    }
    for (const value of pending) reserve(value)
    return reserve
  }

  private assertEntryAppendContext(): void {
    if (this.#input.dataSet.destroyed || this.definition.destroyed || this.entries.destroyed) throw new Error('字典DataSet已销毁')
    if (this.definition.hasUnconfirmedSave || this.entries.hasUnconfirmedSave) throw new Error('字典提交结果待核验，不能确认候选')
    if (this.definition.mutating || this.entries.mutating || this.definition.refreshPending || this.entries.refreshPending) {
      throw new Error('字典查询或提交仍在进行，不能确认候选')
    }
    if (this.definition.requestState !== RequestState.Loaded || this.entries.requestState !== RequestState.Loaded
      || this.definition.loadingError || this.entries.loadingError) throw new Error('字典定义或条目查询尚未有效完成')
    this.assertScope()
    this.requireEntryDefinition()
    this.definition.readSnapshot()
    this.entries.readSnapshot()
  }
  private assertNewEntryWritable(values: Readonly<Record<string, unknown>>, fields: ReadonlySet<string>): void {
    for (const field of fields) {
      if (this.entries.newRowFieldAccess(field).write !== 'allowed') throw new Error(`当前查询不允许新增字段 ${field}`)
    }
    const validation = this.entries.validator?.validateColumns(values, fields)
    if (!validation) throw new Error('字典条目缺少正式列校验器')
    if (!validation.valid) throw new Error(validation.errors[0]?.message ?? '字典条目不符合正式列规则')
  }
  private assertScope(): void {
    const row = this.definition.rows[0]
    if (this.definition.rows.length !== 1 || row?.['rowid'] !== this.#input.dictionaryId) {
      throw new Error('字典来源身份不存在或不唯一')
    }
    if (!Object.hasOwn(row, 'AppId') || this.definition.fieldAccess(row, 'AppId').read !== 'visible') {
      throw new Error('字典所属应用不可读或缺少正式字段')
    }
    for (const entry of this.entries.rows) this.assertEntry(entry)
  }
  private assertEntry(row: DataRow): void {
    if (this.entries.fieldAccess(row, 'typeid').read !== 'visible' || row['typeid'] !== this.#input.dictionaryId) {
      throw new Error('字典条目归属不一致或不可读')
    }
  }

  private assertChangesAllowed(view: DataView): void {
    if (view.dirtyTracking.pendingCreateIds.size && view.addActionState() !== 'enabled') throw new Error('当前查询不允许新增')
    for (const row of view.rows) {
      const id = view.getPkKey(row)
      if (id === undefined || view.dirtyTracking.pendingCreateIds.has(id)) continue
      const fields = new Set([...Object.keys(view.getEditingPatch(id) ?? {}), ...Object.keys(view.getDirtyChanges(id))])
      for (const field of fields) {
        if (view.fieldAccess(row, field).write !== 'allowed') throw new Error(`当前查询不允许修改字段 ${field}`)
      }
    }
  }

  private changedFields(view: DataView, id: string | number): string[] | undefined {
    return view.dirtyTracking.pendingCreateIds.has(id) ? undefined
      : [...new Set([...Object.keys(view.getEditingPatch(id) ?? {}), ...Object.keys(view.getDirtyChanges(id))])]
  }
}
