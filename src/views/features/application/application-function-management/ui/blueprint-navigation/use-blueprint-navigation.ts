/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-navigation
 * 职责：项目蓝图页“导航配置”页签：导航属性字典候选视图的键与读取状态、模块节点判定。
 * 边界：字段直接绑定 owner 的 Base_NavigationInfo DataView，经页面“保存蓝图修改”统一保存；导航地址规范由场景列规则在保存时校验；
 *   跳转方式、显示方式、子项位置与水平对齐读取同一 PageRuntime 的正式字典视图；不自动保存。
 * AI用途：调整导航配置页签时在此维护候选视图，不另建导航草稿、候选常量或直调接口。
 */
import {computed, ref, shallowRef, watch, type Ref} from 'vue'
import type {DataViewKey} from '@spark-appworks/spark-data'
import type {DictionaryOptionReader} from '@spark-appworks/spark-reference-data'
import {blueprintChoiceKeys,hostParameterKey,navigationChoiceKeys} from './blueprint-choice-keys'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import type {BlueprintTreeContext} from '../use-application-function-page'
import {readBlueprintCurrentText} from '../application-function-page-contract'

/** 页面向导航配置提供的上下文与字典读取能力。 */
export type BlueprintNavigationInput = Readonly<{
  /** 当前有效蓝图树上下文。 */
  context: () => BlueprintTreeContext | undefined
  /** 当前选中节点身份。 */
  selectedNodeId: Readonly<Ref<string>>
  /** 导航配置页签处于激活状态。 */
  active: () => boolean
  /** 外部 DataView 修改计数，用于重新计算当前值派生的状态。 */
  revision: Readonly<Ref<number>>
  /** 读取导航相关的正式字典视图。 */
  loadDictionaries: (keys:readonly DataViewKey[]) => Promise<ReadonlyMap<DataViewKey,DictionaryOptionReader>>
}>

/** 导航配置页签状态。 */
export function useBlueprintNavigation(input: BlueprintNavigationInput) {
  const dictionaryError = ref('')
  const options = shallowRef<ReadonlyMap<DataViewKey,DictionaryOptionReader>>(new Map())
  const dictionaryLoading = ref(false)
  let dictionaryRequest = 0
  const {NavigationType:openModeOptionsKey,NavigationShowType:showTypeOptionsKey,
    ChildItemLocation:placementOptionsKey,HorizontalAlignment:alignmentOptionsKey} = navigationChoiceKeys

  const isModule = computed(() => {
    void input.revision.value
    const owner = input.context()?.owner
    return !!owner && owner.nodeId === input.selectedNodeId.value && readBlueprintCurrentText(owner, 'conType') === 'Model'
  })

  // 独立核验可能收回正在显示的候选。三个编辑入口都要在原视图清空时立即停止选用。
  const optionRevision=ref(0)
  watch(options,(loaded,_,cleanup)=>{
    const runtime=input.context()?.runtime
    if (!runtime) return
    const changed=()=>{optionRevision.value++}
    for (const [key,read] of loaded) {
      if (read().kind!=='ready') continue
      const view=runtime.resolveView(key)
      if (!view) continue
      view.events.on('cleared',changed)
      cleanup(()=>view.events.off('cleared',changed))
    }
  },{flush:'sync'})

  function optionState(key:DataViewKey) {
    void optionRevision.value
    return options.value.get(key)?.()
  }

  function canChoose(key:DataViewKey):boolean {
    return optionState(key)?.kind==='ready'
  }

  function issue(key:DataViewKey):string {
    const state = optionState(key)
    if (!state) return ''
    if (state.kind==='unavailable') return state.message
    return state.kind==='empty'?'当前没有可选条目':''
  }
  async function load(keys:readonly DataViewKey[]):Promise<void> {
    const request = ++dictionaryRequest
    const next = new Map(options.value)
    for (const key of keys) next.delete(key)
    options.value = next
    dictionaryError.value = ''
    dictionaryLoading.value = input.active() && input.context() !== undefined
    if (!dictionaryLoading.value) return
    try {
      const loaded = await input.loadDictionaries(keys)
      if (request !== dictionaryRequest) return
      options.value = new Map([...next,...loaded])
    } catch (cause) {
      if (request === dictionaryRequest) {
        options.value = new Map()
        dictionaryError.value = `导航字典读取失败：${toErrorMessage(cause)}`
      }
    } finally {
      if (request === dictionaryRequest) dictionaryLoading.value = false
    }
  }
  function refreshOptions():Promise<void> {
    return load(blueprintChoiceKeys)
  }
  /** 对话框只刷新本项，避免影响其他未提交的选值。 */
  async function refreshParameter():Promise<void> {
    if (dictionaryLoading.value) throw Error('正在读取字典选项')
    await load([hostParameterKey])
    if (!canChoose(hostParameterKey)) throw Error(dictionaryError.value || issue(hostParameterKey) || '处理方式查询已失效')
  }
  watch([input.active, () => input.context()?.runtime.instanceId, input.selectedNodeId],refreshOptions,{immediate:true})

  return {
    refreshOptions,
    dictionaryLoading,
    canChoose,
    issue,
    refreshParameter,
    dictionaryError,
    openModeOptionsKey,
    showTypeOptionsKey,
    placementOptionsKey,
    alignmentOptionsKey,
    isModule,
  }
}
