<!--
@module @spark-appworks/spark-component:components/containers/data-views/RendererForm/RendererForm
职责：实现 RendererForm（r-form）的 Vue 渲染入口，把配置 props、数据上下文和事件桥接成用户可见的组件界面。
边界：负责 table-level/data-view-container 的视图组合与事件转发，不定义跨组件数据模型，也不替代 zero-code 行为 API。
AI用途：需要理解 renderer form 的实际渲染结构、slot/toolbar/状态呈现或事件触发点时，优先查看本模块。
-->
<template>
  <div :key="dataScopeKey" :class="['renderer-form-layout', `renderer-form-layout--${toolbarPositionValue}`]">
    <div v-if="toolbarConfig" :class="['renderer-form-toolbar', toolbarClassValue]">
      <SparkComponentRenderer :config="toolbarConfig" />
    </div>

    <DataViewMetaBar
      :rows="dataState.rows.value"
      :columns="dataState.columns.value"
      :selected-rows="dataState.selectedRows.value"
      :total="dataState.total.value"
      :count-reported="dataState.countReported.value"
      :query-unavailable="dataState.queryUnavailable.value"
      :paginated="dataState.paginated.value"
      :page="dataState.page.value"
      :page-size="dataState.pageSize.value"
      :request-state="dataState.requestState.value"
      :mutating="dataState.mutating.value"
      :loading-error="dataState.loadingError.value"
      :mutating-error="dataState.mutatingError.value"
      :aggregate-result="dataState.aggregateResult.value"
      :aggregate-error="dataState.aggregateError.value"
      :selection-aggregate-result="dataState.selectionAggregateResult.value"
      :show-data-view-meta="props.showDataViewMeta !== false"
      :show-aggregate-summary="props.showAggregateSummary !== false"
      :show-selection-summary="props.showSelectionSummary !== false"
    />

    <el-form :key="formGeneration" ref="nativeFormRef" class="renderer-form-main" :model="formModel" :label-width="labelWidth" v-bind="formPropsValue" @submit.prevent @keydown.enter="handleEnter">
        <div class="renderer-form-grid" :style="gridStyle">
          <div
            v-for="(child, index) in gridChildren"
            :key="nodeId(child) ?? `r-form-child-${index}`"
            class="renderer-form-grid-item"
            :style="getChildGridStyle(child)"
          >
            <RendererHostScope :row="formModel">
              <SparkComponentRenderer :config="child" />
            </RendererHostScope>
          </div>
          <RendererHostScope :row="formModel">
            <slot v-bind="getDefaultScope()" />
          </RendererHostScope>
        </div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
/**
 * @description 数据表单容器，通过 CONTEXT_DATA 能力向子组件暴露表单数据。
 * @category container
 * @binding dataViewKey-driven
 * @notes children 内放 r-* 字段组件用于编辑 currentRow
 * @notes 工具栏通过结构化 `toolbar` 区域声明
 */
/**
 * RendererForm - 表单容器组件
 */
import { computed, onBeforeUnmount, provide, ref, watch } from 'vue'
import type { FormInstance } from 'element-plus'
import { FORM_ACTION_API } from './types'
import { resolveDataViewRow, resolveReactiveRow } from '../../support/scope/row-mirror-sync'
import { nodeId } from '@spark-appworks/spark-data'
import {
  SparkComponentRenderer,
} from '../../../internal'
import type { RFormProps } from './RendererForm.props'
import {
  useFormDetailContainer,
} from '../../runtime/container-form-detail'
import { createRendererFormZeroCode } from './zero-code'
import RendererHostScope from '../../support/scope/RendererHostScope.vue'
import DataViewMetaBar from '../DataViewMetaBar.vue'
import { useContainerToolbar } from '../../runtime/container-ui'

const props = withDefaults(defineProps<RFormProps>(), {
  type: 'r-form',
  labelWidth: '100px',
  gridColumns: 24,
  gridGap: 0,
  gridAutoRows: 'minmax(32px, auto)',
})

// 表单校验只读本次行镜像。原生实例的重建和引用由容器管理，透传配置不能替换它们。
const formPropsValue = computed(() => {
  const forwarded = {...props.formProps}
  for (const key of ['model', 'key', 'ref', 'ref_for', 'ref_key']) delete forwarded[key]
  return forwarded
})

/** 单行文本输入中回车（非输入法组合、非下拉选择输入）时发出，不提交数据；提交由监听方经 DataView 执行。 */
const emit = defineEmits<{ submit: [] }>()

function handleEnter(event: KeyboardEvent): void {
  const target = event.target
  if (event.isComposing || !(target instanceof HTMLInputElement) || target.closest('.el-select') !== null) return
  if (['button', 'checkbox', 'radio', 'submit', 'reset', 'file'].includes(target.type)) return
  emit('submit')
}

const {toolbarConfig, toolbarPositionValue, toolbarClassValue} = useContainerToolbar({toolbarNode: () => props.toolbar})

const {
  registerApi,
  logger,
  resolvedView,
  dataState,
  dataScopeKey,
  contextData: formModel,
  gridChildren,
  gridStyle,
  getChildGridStyle,
  getDefaultScope,
} = useFormDetailContainer(
  props,
  'r-form',
)

// 保留已挂载的控件和提交动作。只有尚未结束的原生校验可能把迟到结果写回新行。
const formGeneration = ref(0)
const nativeFormRef = ref<FormInstance>()
watch(() => resolveReactiveRow(formModel), () => {
  const form = nativeFormRef.value
  if (form?.fields?.some(field => field.validateState === 'validating')) formGeneration.value++
  else form?.clearValidate?.()
}, {flush: 'sync'})
const {
  formApi,
} = createRendererFormZeroCode({
  props,
  resolvedView,
  formModel,
  nativeFormRef,
  logger,
})

let active = true
onBeforeUnmount(() => { active = false })
provide(FORM_ACTION_API, {
  ...formApi,
  getCurrentRow: () => active ? resolveDataViewRow(resolvedView.value, formModel) : null,
  validate: async () => {
    const native = formApi.getNativeForm()
    if (!active || !native || !await formApi.validate()) return false
    return active && native === formApi.getNativeForm()
  },
})
registerApi(formApi)

</script>

<style scoped>
.renderer-form-layout {
  display: flex;
  gap: 12px;
  width: 100%;
}

.renderer-form-layout--top,
.renderer-form-layout--bottom {
  flex-direction: column;
}

.renderer-form-layout--bottom {
  flex-direction: column-reverse;
}

.renderer-form-layout--right {
  flex-direction: row-reverse;
}

.renderer-form-main {
  min-width: 0;
  flex: 1;
}

.renderer-form-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.renderer-form-layout--left .renderer-form-toolbar,
.renderer-form-layout--right .renderer-form-toolbar {
  flex-direction: column;
  align-items: stretch;
}

.renderer-form-grid-item {
  min-width: 0;
}
</style>

