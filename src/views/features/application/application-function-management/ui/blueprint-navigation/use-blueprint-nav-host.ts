/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host
 * 职责：导航配置页签的导航宿主关系列表、新增/编辑对话框、删除确认与“数据空间设计”入口。
 * 边界：直接使用蓝图 DataSet 中 7AB 场景的 byNode 视图；必填、候选成员、资源类型回填与字段级联由场景 pagedata 声明，
 *   跨字段约束由场景装配注册的模型规则执行；原保存和精确回读共用当前 SPARK Data 单记录回执。
 * AI用途：页面与宿主对话框只消费本组合函数返回的状态与动作。
 */
import {computed, ref, shallowRef, watch, type Ref} from 'vue'
import {buildDataViewKey, type DataRow, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {isJsonObject, parseJsonValue, type JsonObject} from '@spark-appworks/spark-json-document'
import {hostParameterKey} from './blueprint-choice-keys'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import type {BlueprintTreeContext} from '../use-application-function-page'
import {readBlueprintCurrentText} from '../application-function-page-contract'
import {BlueprintNodeSave, createBlueprintNodeScope, useChoiceDiscards, useNodeChoices} from './blueprint-node-save'

const HOST_TABLE = 'Base_Navigation_DataRelation'
const HOST_VIEW = 'byNode'
/** 导航宿主关系行的原生主键，保留字符串或数值类型。 */
type Id = string | number

/** 页面向导航宿主提供的上下文。 */
export type BlueprintNavHostInput = Readonly<{
  /** 提供本次读取与编辑所需的蓝图树上下文。 */
  context: () => BlueprintTreeContext | undefined
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: Readonly<Ref<string>>
  /** 检查异步操作所属的页面调用是否仍然有效。 */
  isLive: (context: BlueprintTreeContext, nodeId: string) => boolean
  /** 导航配置页签处于激活状态。 */
  active: () => boolean
  /** 只复读当前宿主的参数处理方式，未取得候选时拒绝清空。 */
  refreshParameter: () => Promise<void>
  /** 向工作区展示本次处理结果。 */
  notice: Ref<string>
}>

/** 只解释正式文本列里的处理方式，保留属性名和原文档的其他属性。 */
function parameterDocument(raw: unknown): JsonObject {
  if (raw === undefined || raw === null || raw === '') return {}
  if (typeof raw === 'string') {
    try {
      const doc = parseJsonValue(raw)
      if (isJsonObject(doc) && (doc['type'] === undefined || typeof doc['type'] === 'string')
        && (doc['name'] === undefined || typeof doc['name'] === 'string')) return doc
    } catch (cause) {
      throw Error('参数处理方式不是有效的 JSON 文本', {cause})
    }
  }
  throw Error('参数处理方式必须是对象，方式和属性名须为文本')
}

/** 预检和重选只核当前原行。已应用编辑的差异仍以本次查询的快照为准。 */
function hostParameter(view: DataView, id: Id) {
  const row = view.currentRow
  if (!row || view.getPkKey(row) !== id) throw Error('原导航宿主已变化')
  const created = view.dirtyTracking.isPendingCreate(id)
  const patch = view.getEditingPatch(id)
  const raw = patch && Object.hasOwn(patch,'paramType') ? patch['paramType'] : row['paramType']
  const original = created ? undefined : (view.dirtyTracking.getOriginal(id) ?? row)['paramType']
  const access = created ? view.newRowFieldAccess('paramType') : view.fieldAccess(row,'paramType')
  const writable = access.write === 'allowed' && (created || access.read === 'visible' && view.editActionState(row) === 'enabled')
  return {row,raw,original,writable}
}

/** 导航宿主状态与动作。 */
export function useBlueprintNavHost(input: BlueprintNavHostInput) {
  const view = shallowRef<DataView>()
  const verifyType = useNodeChoices(view,[{field:'paramType',options:parameterOptions,read:raw=>parameterDocument(raw)['type']}])
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')
  const dialogError = ref('')
  const editingId = ref<Id>()
  const deleteId = ref<Id>()
  const designId = ref('')
  const revision = ref(0)
  let generation = 0
  const recordSave = new BlueprintNodeSave()
  const readbackPending = computed(() => {void revision.value; return recordSave.awaitingReadback})
  const {isCurrent, assertScope} = createBlueprintNodeScope(input, view, () => generation)

  const scenarioId = computed(() => view.value?.dataSet?.scenarioId ?? '')
  const viewKey = (tableName: string, viewId: string): DataViewKey | undefined => scenarioId.value ? buildDataViewKey(tableName, viewId, scenarioId.value) : undefined
  const listKey = computed(() => viewKey(HOST_TABLE, HOST_VIEW))
  const dataSetOptionKey = computed(() => viewKey('Base_DataSet', 'navHostDataSets'))
  const unknown = computed(() => {void revision.value; return view.value?.hasUnconfirmedSave === true})
  const created = computed(() => {
    void revision.value
    const id = editingId.value
    return id !== undefined && view.value?.dirtyTracking.isPendingCreate(id) === true
  })
  const canCreate = computed(() => {void revision.value; return view.value?.addActionState() === 'enabled'})

  function release(): void {
    const current = view.value
    view.value = undefined
    editingId.value = undefined
    deleteId.value = undefined
    if (!current || current.mutating || current.hasUnconfirmedSave || recordSave.pending?.view === current) return
    const ids = current.rows.map(row => current.getPkKey(row)).filter((id): id is Id => id !== undefined)
    if (ids.length) current.discardPendingChanges(ids)
  }

  async function reload(): Promise<void> {
    const current = ++generation
    release()
    error.value = ''
    dialogError.value = ''
    designId.value = ''
    const context = input.context(), nodeId = input.selectedNodeId.value
    if (!input.active() || !context || !nodeId) return
    loading.value = true
    try {
      const dataSet = context.owner.dataSet
      const target = dataSet.getView(HOST_TABLE, HOST_VIEW), dataSets = dataSet.getView('Base_DataSet', 'navHostDataSets')
      if (!target || !dataSets) throw new Error('蓝图运行时缺少导航宿主视图')
      const original = recordSave.pending
      if (original?.view === target || target.hasUnconfirmedSave || target.mutating) {
        if (target.queryContext['nodeId'] !== nodeId || original?.view === target && original.nodeId !== nodeId)
          throw Error('请返回原蓝图节点处理保存结果')
        if (current !== generation || !input.isLive(context, nodeId)) return
        view.value = target
        if (original?.view === target) {
          if (original.operation === 'delete') deleteId.value = original.id
          else editingId.value = original.id
        }
        return
      }
      target.queryContext = {nodeId}
      dataSets.queryContext = {applicationId: context.projectId}
      await Promise.all([target.refresh(), dataSets.refresh()])
      if (current !== generation || !input.isLive(context, nodeId)) return
      const failure = target.loadingError ?? dataSets.loadingError
      if (failure) throw failure
      view.value = target
    } catch (cause) {
      if (current === generation) error.value = `导航宿主不可用：${toErrorMessage(cause)}`
    } finally {
      if (current === generation) loading.value = false
      revision.value++
    }
  }

  watch(() => [input.active(), input.context()?.key, input.selectedNodeId.value], () => { void reload() }, {immediate: true})

  async function run(action: (target: DataView, assertCurrent: () => void) => void | Promise<void>, onError: Ref<string>): Promise<void> {
    const target = view.value
    if (!target || busy.value) return
    const key = input.selectedNodeId.value, epoch = generation
    busy.value = true
    onError.value = ''
    try {
      await action(target, () => assertScope(target, key, epoch))
    } catch (cause) {
      if (isCurrent(target, key, epoch)) onError.value = toErrorMessage(cause)
    } finally {
      busy.value = false
      revision.value++
    }
  }

  function showOriginal(target: DataView | undefined): boolean {
    const original = recordSave.pending
    if (!target || original?.view !== target || original.nodeId !== input.selectedNodeId.value) return false
    if (original.operation === 'delete') deleteId.value = original.id
    else editingId.value = original.id
    return true
  }

  async function openCreate(): Promise<void> {
    if (showOriginal(view.value)) return
    await run(async target => {
      const context = input.context()
      const hostName = context ? readBlueprintCurrentText(context.owner, 'FunName') || readBlueprintCurrentText(context.owner, 'name') : ''
      const values: Record<string, unknown> = {prowid: input.selectedNodeId.value}
      if (hostName && target.columns.some(column => column.name === 'pName') && target.newRowFieldAccess('pName').write === 'allowed') values['pName'] = hostName
      const id = target.getPkKey(await target.addRow(values))
      if (id === undefined || !target.setCurrentRowById(id)) throw new Error('导航宿主新增行未进入当前视图')
      editingId.value = id
    }, error)
  }

  async function openEdit(row: Readonly<DataRow>): Promise<void> {
    if (showOriginal(view.value)) return
    const id = view.value?.getPkKey(row)
    if (id === undefined) return
    await run(target => {
      if (target.editActionState(row) !== 'enabled') throw new Error('当前查询不允许编辑该导航宿主')
      if (!target.setCurrentRowById(id)) throw new Error('导航宿主行未进入当前视图')
      editingId.value = id
    }, error)
  }

  const canReselectParameter = computed(() => {
    void revision.value
    const target = view.value, id = editingId.value
    return !!target && id !== undefined && !recordSave.pending && !target.hasUnconfirmedSave &&
      target.columns.some(column => column.name === 'paramType') && !!target.currentRow &&
      target.getPkKey(target.currentRow) === id && hostParameter(target,id).writable
  })

  function parameterOptions(): DataView {
    const options = input.context()?.runtime.resolveView(hostParameterKey)
    if (!options) throw Error('缺少导航宿主处理方式字典')
    return options
  }

  function captureParameter(target: DataView, id: Id, assertCurrent: () => void) {
    const {row,raw,original,writable} = hostParameter(target,id)
    if (!writable) throw Error('当前查询不允许修改参数处理方式')
    const check = () => {
      assertCurrent()
      const now = hostParameter(target,id)
      if (editingId.value !== id || now.row !== row || now.raw !== raw || now.original !== original || !now.writable)
        throw Error('原导航宿主或参数处理方式已变化，请重新确认')
    }
    return {doc:parameterDocument(raw),original,check}
  }

  /** 先核本次候选与原文档，查询失败或编辑已变化时保留当前输入。 */
  async function reselectParameter(): Promise<void> {
    const id = editingId.value
    if (id === undefined || !canReselectParameter.value) return
    await run(async (target, assertCurrent) => {
      const {doc,check} = captureParameter(target,id,assertCurrent)
      await input.refreshParameter()
      check()
      delete doc['type']
      target.updateEditingValue(id,'paramType',JSON.stringify(doc))
    }, dialogError)
  }

  function verifyParameter(target: DataView, id: Id, assertCurrent: () => void) {
    if (!target.columns.some(column => column.name === 'paramType')) return undefined
    const {raw,original} = hostParameter(target,id)
    if (Object.is(raw,original)) return undefined
    const {doc,check} = captureParameter(target,id,assertCurrent)
    const value = doc['type']
    if (value === undefined || value === '') return undefined
    if (typeof value !== 'string') throw Error('参数处理方式必须为文本')
    if (parameterDocument(original)['type'] === value) return undefined
    return verifyType(id,check)
  }

  async function save(): Promise<void> {
    const id = editingId.value
    if (id === undefined) return
    await run(async (target, assertCurrent) => {
      const operation = recordSave.pending?.operation === 'create' || target.dirtyTracking.isPendingCreate(id) ? 'create' : 'update'
      const pending = recordSave.pending || target.hasUnconfirmedSave ? undefined : verifyParameter(target,id,assertCurrent)
      const choices = pending ? await pending : undefined
      const result = await recordSave.commit({view:target,id,operation,nodeId:input.selectedNodeId.value,scope:'host',choices,assertCurrent})
      assertCurrent()
      editingId.value = undefined
      input.notice.value = !result.submitted ? '本次未提交导航宿主变更'
        : result.warning ? `导航宿主已保存，${result.warning}`
        : operation === 'create' ? '新增导航宿主成功' : '修改导航宿主成功'
    }, dialogError)
  }

  function cancelEdit(value = false): void {
    const target = view.value, id = editingId.value
    if (value || busy.value || !target || id === undefined || target.hasUnconfirmedSave) return
    try {
      if (!recordSave.awaitingReadback && (target.hasEditingChanges(id) || target.dirtyTracking.hasPendingChanges(id))) target.discardPendingChanges([id])
      editingId.value = undefined
      dialogError.value = ''
    } catch (cause) {
      dialogError.value = toErrorMessage(cause)
    } finally {
      revision.value++
    }
  }

  function askRemove(row: Readonly<DataRow>): void {
    if (showOriginal(view.value)) return
    const id = view.value?.getPkKey(row)
    if (id === undefined || busy.value) return
    dialogError.value = ''
    deleteId.value = id
  }

  /** 仅在确认框显式点击“确定”时删除。 */
  async function confirmRemove(): Promise<void> {
    const id = deleteId.value
    if (id === undefined) return
    await run(async (target, assertCurrent) => {
      if (!recordSave.awaitingReadback && !target.hasUnconfirmedSave && !target.dirtyTracking.pendingDeleteIds.has(id)) {
        const row = target.rows.find(item => target.getPkKey(item) === id)
        if (!row || target.deleteActionState(row) !== 'enabled') throw new Error('当前查询不允许删除该导航宿主')
        await target.removeRow(id)
      }
      await recordSave.commit({view:target,id,operation:'delete',nodeId:input.selectedNodeId.value,scope:'host',choices:undefined,assertCurrent})
      assertCurrent()
      deleteId.value = undefined
      input.notice.value = '删除导航宿主成功'
    }, dialogError)
  }

  function cancelRemove(value = false): void {
    const target = view.value, id = deleteId.value
    if (value || busy.value || target?.hasUnconfirmedSave) return
    if (target && id !== undefined && target.dirtyTracking.pendingDeleteIds.has(id)) target.discardPendingChanges([id])
    deleteId.value = undefined
    dialogError.value = ''
    revision.value++
  }

  function openDesign(row: Readonly<DataRow>): void {
    const id = String(row['dataSetId'] ?? '').trim()
    if (id) designId.value = id
    else error.value = '该导航宿主未关联数据空间，不能设计'
  }

  const discards=useChoiceDiscards({
    view:()=>view.value,rowId:()=>editingId.value,fields:[{field:'paramType',path:['type']}],error:dialogError,
    available:()=>canReselectParameter.value&&!busy.value&&!recordSave.pending&&!!view.value&&
      isCurrent(view.value,input.selectedNodeId.value,generation),
    changed:()=>{revision.value++},
  })

  function dispose(): void {
    generation++
    release()
  }

  return {
    discards,
    view,
    listKey,
    dataSetOptionKey,
    loading,
    busy,
    error,
    dialogError,
    editingId,
    deleteId,
    designId,
    created,
    unknown,
    readbackPending,
    canCreate,
    canReselectParameter,
    reselectParameter,
    revision,
    openCreate,
    openEdit,
    save,
    cancelEdit,
    askRemove,
    confirmRemove,
    cancelRemove,
    openDesign,
    dispose,
  }
}
