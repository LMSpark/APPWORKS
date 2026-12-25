/**
 * @module @spark-appworks/spark-component:components/fields/actions/useSelectorFieldActions
 * 职责：根据页面实体选择能力和字段编辑状态组织选择器操作。
 * 边界：候选选择由页面服务执行，操作模式不授予写入权限。
 * AI用途：核对只读和编辑状态下可选的实体操作。
 */
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import type {
  PageSelectorOption,
  PageSelectEntitiesOptions,
  PageServiceCapability,
} from '../../internal'
import { useFieldActionMode } from './useFieldActionMode'

/** 为选择器操作提供所在页面的服务和当前字段可编辑状态。 */
type UseSelectorFieldActionsOptions = {
    /** 本次页面为选择器提供的交互服务。 */
pageService: PageServiceCapability | null
    /** 当前字段是否允许写回选择结果。 */
isEditable: ComputedRef<boolean>}

export function useSelectorFieldActions(options: UseSelectorFieldActionsOptions) {
  const { pageService, isEditable } = options
  const { actionMode, chooseByMode } = useFieldActionMode({ isEditable })

  const hasSelectorCapability = computed(() => typeof pageService?.selectEntities === 'function')
  const primaryAction = chooseByMode<'select' | 'view'>('select', 'view')

  async function selectEntities(selectorOptions: PageSelectEntitiesOptions): Promise<PageSelectorOption[] | null> {
    if (typeof pageService?.selectEntities !== 'function') {
      throw new Error('PAGE_SERVICE_REQUIRED: 缺少实体选择服务，操作已阻止')
    }
    return await pageService.selectEntities(selectorOptions)
  }

  return {
    actionMode,
    hasSelectorCapability,
    primaryAction,
    selectEntities,
  }
}
