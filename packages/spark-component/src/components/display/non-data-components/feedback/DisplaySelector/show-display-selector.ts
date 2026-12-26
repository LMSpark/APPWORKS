/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplaySelector/show-display-selector
 * 职责：由标准选择组件持有默认实体选择框，供页面服务默认路径调用。
 * 边界：只打开选择框并返回确认、取消或中止结果，不处理宿主 selectEntities，也不把失败收成取消。
 * AI用途：排查默认实体选择是否仍绕过标准组件直调 window.prompt 时，用本模块确认唯一封装点。
 */
import { createApp, reactive } from 'vue'
import ElementPlus from 'element-plus'
import type { PageSelectorOption, PageSelectEntitiesOptions } from '../../../../../runtime/app-services.js'
import DisplaySelectorHost from './DisplaySelectorHost.vue'

/** 打开标准选择框的输入。可选字段允许显式 undefined，便于页面组件透传 props。 */
export type DisplaySelectorOpenOptions = {
  signal?: AbortSignal | undefined
  title?: string | undefined
  entityName?: string | undefined
  placeholder?: string | undefined
  multiple?: boolean | undefined
  searchable?: boolean | undefined
  confirmText?: string | undefined
  cancelText?: string | undefined
  emptyText?: string | undefined
  currentValue?: PageSelectEntitiesOptions['currentValue'] | undefined
  options?: PageSelectorOption[] | undefined
}

type DisplaySelectorResult = PageSelectorOption[] | null

type DisplaySelectorState = {
  requestId: number
  visible: boolean
  title: string
  placeholder: string
  multiple: boolean
  searchable: boolean
  confirmText: string
  cancelText: string
  emptyText: string
  searchKeyword: string
  selectionStatus: string
  options: PageSelectorOption[]
  selectedValues: string[]
}

/** 按页面选项值合同统一整理初始键。 */
export function normalizePageSelectorKeys(value: PageSelectEntitiesOptions['currentValue'] | undefined): string[] {
  if (Array.isArray(value)) return value.map(item => String(item))
  if (typeof value === 'string') {
    if (!value.trim()) return []
    return value.split(',').map(item => item.trim()).filter(Boolean)
  }
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)]
  return []
}

/** 标准选择框的当前展示状态。 */
export const displaySelectorState = reactive<DisplaySelectorState>({
  requestId: 0,
  visible: false,
  title: '',
  placeholder: '请输入关键字',
  multiple: false,
  searchable: true,
  confirmText: '确定',
  cancelText: '取消',
  emptyText: '暂无可选项',
  searchKeyword: '',
  selectionStatus: '',
  options: [],
  selectedValues: [],
})

let selectorResolver: ((result: DisplaySelectorResult) => void) | null = null
let hostMounted = false

function resolveSelector(result: DisplaySelectorResult): void {
  const resolver = selectorResolver
  selectorResolver = null
  displaySelectorState.visible = false
  displaySelectorState.searchKeyword = ''
  displaySelectorState.selectionStatus = ''
  displaySelectorState.options = []
  displaySelectorState.selectedValues = []
  if (resolver !== null) resolver(result)
}

function ensureSelectorHost(): void {
  if (hostMounted) return
  const mountPoint = document.createElement('div')
  mountPoint.className = 'r-selector-host'
  document.body.appendChild(mountPoint)
  const app = createApp(DisplaySelectorHost)
  app.use(ElementPlus)
  app.mount(mountPoint)
  hostMounted = true
}

/** 确认当前选择。原值无法核对时只提示，不结束本次选择。 */
export function confirmDisplaySelector(): void {
  const selected: PageSelectorOption[] = []
  for (const value of displaySelectorState.selectedValues) {
    const option = displaySelectorState.options.find(candidate => String(candidate.value) === value)
    if (!option) {
      displaySelectorState.selectionStatus = '原选择中有当前候选无法核对的项。请核对原值后再确认。'
      return
    }
    selected.push(option)
  }
  resolveSelector(displaySelectorState.multiple ? selected : selected.slice(0, 1))
}

/** 取消本次选择。 */
export function cancelDisplaySelector(): void {
  resolveSelector(null)
}

/** 关闭原选择框。过渡动画或取消信号可能晚于新请求。 */
export function closeDisplaySelector(requestId = displaySelectorState.requestId): void {
  if (requestId === displaySelectorState.requestId) resolveSelector(null)
}

/** 切换多选项。 */
export function toggleDisplaySelectorOption(option: PageSelectorOption, checked: boolean): void {
  if (option.disabled === true) return
  displaySelectorState.selectionStatus = ''
  const key = String(option.value)
  if (checked) {
    if (!displaySelectorState.selectedValues.includes(key)) {
      displaySelectorState.selectedValues = [...displaySelectorState.selectedValues, key]
    }
    return
  }
  displaySelectorState.selectedValues = displaySelectorState.selectedValues.filter(value => value !== key)
}

/** 选定单选项。 */
export function selectDisplaySelectorOption(option: PageSelectorOption): void {
  if (option.disabled === true) return
  displaySelectorState.selectionStatus = ''
  displaySelectorState.selectedValues = [String(option.value)]
}

/** 更新搜索关键字。 */
export function setDisplaySelectorSearchKeyword(value: string): void {
  displaySelectorState.searchKeyword = value
}

/** 打开标准实体选择框。取消、关闭或中止返回 null，确认空选择返回空数组。 */
export async function openDisplaySelector(options: DisplaySelectorOpenOptions): Promise<DisplaySelectorResult> {
  const signal = options.signal
  if (signal?.aborted) return null
  ensureSelectorHost()
  resolveSelector(null)
  const requestId = ++displaySelectorState.requestId

  displaySelectorState.title = options.title ?? `选择${options.entityName ?? '项目'}`
  displaySelectorState.placeholder = options.placeholder ?? '请输入关键字'
  displaySelectorState.multiple = options.multiple === true
  displaySelectorState.searchable = options.searchable !== false
  displaySelectorState.confirmText = options.confirmText ?? '确定'
  displaySelectorState.cancelText = options.cancelText ?? '取消'
  displaySelectorState.emptyText = options.emptyText ?? '暂无可选项'
  displaySelectorState.searchKeyword = ''
  displaySelectorState.selectionStatus = ''
  displaySelectorState.options = options.options?.slice() ?? []
  displaySelectorState.selectedValues = normalizePageSelectorKeys(options.currentValue)

  return await new Promise<DisplaySelectorResult>((resolve) => {
    const abort = () => closeDisplaySelector(requestId)
    selectorResolver = (result) => {
      signal?.removeEventListener('abort', abort)
      resolve(result)
    }
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) abort()
    else displaySelectorState.visible = true
  })
}
