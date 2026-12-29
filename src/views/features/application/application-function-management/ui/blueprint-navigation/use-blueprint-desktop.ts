/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-desktop
 * 职责：导航配置页签的“+桌面 / 取消桌面显示”：读取当前节点的桌面记录（主键即节点 id），新增对话框与取消确认。
 * 边界：直接使用蓝图 DataSet 中 7AB 场景声明的 Base_Desktop_System@byNode；默认值只写入新行可写的字段；
 *   原保存和精确回读共用当前 SPARK Data 单记录回执。
 * AI用途：页面与对话框只消费本组合函数返回的状态与动作。
 */
import {computed, ref, shallowRef, watch, type Ref} from 'vue'
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import type {DictionaryChoiceCheck} from '@spark-appworks/spark-reference-data'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import type {BlueprintTreeContext} from '../use-application-function-page'
import {readBlueprintCurrentText} from '../application-function-page-contract'
import {BlueprintNodeSave, createBlueprintNodeScope, useChoiceDiscards, useNodeChoices} from './blueprint-node-save'
import {blueprintChoiceFields, desktopChoiceKeys} from './blueprint-choice-keys'

const DESKTOP_TABLE = 'Base_Desktop_System'
const DESKTOP_VIEW = 'byNode'

/** 页面向桌面显示提供的上下文。 */
export type BlueprintDesktopInput = Readonly<{
  /** 提供本次读取与编辑所需的蓝图树上下文。 */
  context: () => BlueprintTreeContext | undefined
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: Readonly<Ref<string>>
  /** 检查异步操作所属的页面调用是否仍然有效。 */
  isLive: (context: BlueprintTreeContext, nodeId: string) => boolean
  /** 导航配置页签处于激活状态。 */
  active: () => boolean
  /** 向工作区展示本次处理结果。 */
  notice: Ref<string>
}>

/** 桌面显示状态与动作。 */
export function useBlueprintDesktop(input: BlueprintDesktopInput) {
  const view = shallowRef<DataView>()
  const verifyDesktop = useNodeChoices(view,blueprintChoiceFields(desktopChoiceKeys,key=>input.context()?.runtime.resolveView(key)))
  const nodeId = ref('')
  const loading = ref(false)
  const busy = ref(false)
  const unavailable = ref('')
  const dialogOpen = ref(false)
  const confirmOpen = ref(false)
  const dialogError = ref('')
  const revision = ref(0)
  let generation = 0
  const recordSave = new BlueprintNodeSave()
  const readbackPending = computed(() => {void revision.value; return recordSave.awaitingReadback})
  const {isCurrent, assertScope} = createBlueprintNodeScope(input, view, () => generation)

  const viewKey = computed(() => {
    const scenarioId = view.value?.dataSet?.scenarioId
    return scenarioId ? buildDataViewKey(DESKTOP_TABLE, DESKTOP_VIEW, scenarioId) : undefined
  })
  const exists = computed(() => {
    void revision.value
    const target = view.value
    return !!target && target.rows.some(row => row['rowid'] === nodeId.value && !target.dirtyTracking.isPendingCreate(nodeId.value))
  })
  const unknown = computed(() => {void revision.value; return view.value?.hasUnconfirmedSave === true})

  function release(): void {
    const current = view.value, id = nodeId.value
    view.value = undefined
    if (!current || current.mutating || current.hasUnconfirmedSave || recordSave.pending?.view === current || !id) return
    if (current.hasEditingChanges(id) || current.dirtyTracking.hasPendingChanges(id)) current.discardPendingChanges([id])
  }

  async function reload(): Promise<void> {
    const current = ++generation
    release()
    dialogOpen.value = false
    confirmOpen.value = false
    dialogError.value = ''
    unavailable.value = ''
    const context = input.context(), id = input.selectedNodeId.value
    nodeId.value = id
    if (!input.active() || !context || !id) return
    loading.value = true
    try {
      const target = context.owner.dataSet.getView(DESKTOP_TABLE, DESKTOP_VIEW)
      if (!target) throw new Error('蓝图运行时缺少桌面视图')
      const original = recordSave.pending
      if (original?.view === target || target.hasUnconfirmedSave || target.mutating) {
        if (target.queryContext['nodeId'] !== id || original?.view === target && original.nodeId !== id)
          throw Error('请返回原蓝图节点处理保存结果')
        if (current !== generation || !input.isLive(context, id)) return
        view.value = target
        if (original?.view === target) {
          if (original.operation === 'delete') confirmOpen.value = true
          else dialogOpen.value = true
        }
        return
      }
      target.queryContext = {nodeId: id}
      await target.refresh()
      if (current !== generation || !input.isLive(context, id)) return
      if (target.loadingError) throw target.loadingError
      view.value = target
    } catch (cause) {
      if (current === generation) unavailable.value = `桌面显示不可用：${toErrorMessage(cause)}`
    } finally {
      if (current === generation) loading.value = false
      revision.value++
    }
  }

  watch(() => [input.active(), input.context()?.key, input.selectedNodeId.value], () => { void reload() }, {immediate: true})

  /** “+桌面”打开新增对话框；“取消桌面显示”打开确认框。 */
  async function toggle(): Promise<void> {
    const target = view.value, context = input.context()
    if (!target || !context || busy.value) return
    dialogError.value = ''
    const original = recordSave.pending
    if (original?.view === target && original.nodeId === nodeId.value) {
      if (original.operation === 'delete') confirmOpen.value = true
      else dialogOpen.value = true
      return
    }
    if (exists.value) { confirmOpen.value = true; return }
    try {
      if (target.addActionState() !== 'enabled') throw new Error('当前查询不允许新增桌面记录')
      const read = (field: string) => readBlueprintCurrentText(context.owner, field)
      const order = Number(read('FunOrderValue'))
      const defaults: Record<string, unknown> = {
        AppName: read('FunName') || read('name'),
        ShortCNName: read('FunName') || read('name'),
        AppOrdidx: Number.isInteger(order) && order >= 1 ? order : 1,
        AppUrl: read('NavigationUrl'),
        MobileUrl: read('MobileUrl'),
        AppSmallIconUrl: read('NavigationImageWxz'),
        IsDesktopShow: 1,
        IsReqLogin: 0,
      }
      const values = Object.fromEntries(Object.entries(defaults).filter(([field, value]) => value !== ''
        && target.columns.some(column => column.name === field) && target.newRowFieldAccess(field).write === 'allowed'))
      await target.addRowWithIdentity({field: 'rowid', value: nodeId.value}, values)
      if (!target.setCurrentRowById(nodeId.value)) throw new Error('桌面新增行未进入当前视图')
      dialogOpen.value = true
    } catch (cause) {
      unavailable.value = toErrorMessage(cause)
    } finally {
      revision.value++
    }
  }

  async function run(action: (target: DataView, assertCurrent: () => void) => Promise<void>): Promise<void> {
    const target = view.value
    if (!target || busy.value) return
    const key = nodeId.value, epoch = generation
    busy.value = true
    dialogError.value = ''
    try {
      await action(target, () => assertScope(target, key, epoch))
    } catch (cause) {
      if (isCurrent(target, key, epoch)) dialogError.value = toErrorMessage(cause)
    } finally {
      busy.value = false
      revision.value++
    }
  }

  async function saveCreate(): Promise<void> {
    await run(async (target, assertCurrent) => {
      const id = nodeId.value
      let choices: DictionaryChoiceCheck | undefined
      if (!recordSave.pending && !target.hasUnconfirmedSave) {
        const check = verifyDesktop(id,assertCurrent)
        if (check) choices = await check
      }
      const result = await recordSave.commit({view:target,id,operation:'create',nodeId:id,scope:'desktop',choices,assertCurrent})
      assertCurrent()
      dialogOpen.value = false
      input.notice.value = result.warning ? `桌面显示已保存，${result.warning}` : '桌面显示保存成功'
    })
  }

  function cancelCreate(value = false): void {
    const target = view.value, id = nodeId.value
    if (value || !target || busy.value || target.hasUnconfirmedSave) return
    if (!recordSave.awaitingReadback && (target.dirtyTracking.isPendingCreate(id) || target.hasEditingChanges(id))) target.discardPendingChanges([id])
    dialogOpen.value = false
    dialogError.value = ''
    revision.value++
  }

  /** 仅在确认框显式点击“确定”时执行取消桌面显示。 */
  async function confirmRemove(): Promise<void> {
    await run(async (target, assertCurrent) => {
      const id = nodeId.value
      if (!recordSave.awaitingReadback && !target.hasUnconfirmedSave && !target.dirtyTracking.pendingDeleteIds.has(id)) {
        const row = target.rows.find(item => item['rowid'] === id)
        if (!row || target.deleteActionState(row) !== 'enabled') throw new Error('当前查询不允许删除桌面记录')
        await target.removeRow(id)
      }
      await recordSave.commit({view:target,id,operation:'delete',nodeId:id,scope:'desktop',choices:undefined,assertCurrent})
      assertCurrent()
      confirmOpen.value = false
      input.notice.value = '取消桌面显示成功'
    })
  }

  function cancelRemove(value = false): void {
    const target = view.value, id = nodeId.value
    if (value || busy.value || target?.hasUnconfirmedSave) return
    if (target?.dirtyTracking.pendingDeleteIds.has(id)) target.discardPendingChanges([id])
    confirmOpen.value = false
    dialogError.value = ''
    revision.value++
  }

  const discards=useChoiceDiscards({
    view:()=>view.value,rowId:()=>nodeId.value,fields:Object.keys(desktopChoiceKeys),error:dialogError,
    available:()=>dialogOpen.value&&!busy.value&&!recordSave.pending&&!!view.value&&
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
    viewKey,
    exists,
    unknown,
    readbackPending,
    loading,
    busy,
    unavailable,
    dialogOpen,
    confirmOpen,
    dialogError,
    toggle,
    saveCreate,
    cancelCreate,
    confirmRemove,
    cancelRemove,
    dispose,
  }
}
