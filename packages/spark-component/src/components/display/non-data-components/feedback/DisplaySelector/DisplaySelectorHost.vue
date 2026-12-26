<!--
@module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplaySelector/DisplaySelectorHost
职责：渲染标准实体选择框，把当前选择状态交给用户确认、取消或关闭。
边界：只服务默认选择封装，不处理宿主 selectEntities，也不读取 DataView。
AI用途：需要理解默认实体选择框如何展示候选、搜索和确认时，优先查看本模块。
-->
<template>
  <el-dialog
    :key="displaySelectorState.requestId"
    :model-value="displaySelectorState.visible"
    :title="displaySelectorState.title"
    width="640px"
    append-to-body
    destroy-on-close
    class="r-selector"
    @close="closeSelectorRequest"
  >
    <div class="r-selector-body">
      <el-input
        v-if="displaySelectorState.searchable"
        :model-value="displaySelectorState.searchKeyword"
        :placeholder="displaySelectorState.placeholder"
        class="r-selector-search"
        @update:model-value="handleSearchKeywordUpdate"
      />

      <div v-if="filteredSelectorOptions.length > 0" class="r-selector-list">
        <template v-if="displaySelectorState.multiple">
          <label
            v-for="option in filteredSelectorOptions"
            :key="String(option.value)"
            class="r-selector-option"
            :class="{ 'is-disabled': option.disabled === true }"
          >
            <input
              type="checkbox"
              :value="String(option.value)"
              :checked="displaySelectorState.selectedValues.includes(String(option.value))"
              :disabled="option.disabled === true"
              @change="handleSelectorCheckboxChange(option, $event)"
            />
            <span class="r-selector-texts">
              <span class="r-selector-label">{{ option.label }}</span>
              <span v-if="option.description" class="r-selector-description">{{ option.description }}</span>
            </span>
          </label>
        </template>

        <template v-else>
          <label
            v-for="option in filteredSelectorOptions"
            :key="String(option.value)"
            class="r-selector-option"
            :class="{ 'is-disabled': option.disabled === true }"
          >
            <input
              type="radio"
              name="r-selector-single"
              :value="String(option.value)"
              :checked="displaySelectorState.selectedValues[0] === String(option.value)"
              :disabled="option.disabled === true"
              @change="selectDisplaySelectorOption(option)"
            />
            <span class="r-selector-texts">
              <span class="r-selector-label">{{ option.label }}</span>
              <span v-if="option.description" class="r-selector-description">{{ option.description }}</span>
            </span>
          </label>
        </template>
      </div>

      <div v-else class="r-selector-empty">{{ displaySelectorState.emptyText }}</div>
      <p v-if="displaySelectorState.selectionStatus" class="r-selector-status" role="status">
        {{ displaySelectorState.selectionStatus }}
      </p>
    </div>

    <template #footer>
      <div class="r-selector-footer">
        <el-button @click="cancelDisplaySelector">
          {{ displaySelectorState.cancelText }}
        </el-button>
        <el-button type="primary" @click="confirmDisplaySelector">
          {{ displaySelectorState.confirmText }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSelectorOption } from '../../../../../runtime/app-services.js'
import {
  cancelDisplaySelector,
  closeDisplaySelector,
  confirmDisplaySelector,
  displaySelectorState,
  selectDisplaySelectorOption,
  setDisplaySelectorSearchKeyword,
  toggleDisplaySelectorOption,
} from './show-display-selector'

const filteredSelectorOptions = computed(() => {
  const keyword = displaySelectorState.searchKeyword.trim().toLowerCase()
  if (!keyword) return displaySelectorState.options
  return displaySelectorState.options.filter((option) => {
    const label = option.label.toLowerCase()
    const description = option.description?.toLowerCase() ?? ''
    const value = String(option.value).toLowerCase()
    return label.includes(keyword) || description.includes(keyword) || value.includes(keyword)
  })
})

const closeSelectorRequest = computed(() => {
  const requestId = displaySelectorState.requestId
  return () => closeDisplaySelector(requestId)
})

function handleSearchKeywordUpdate(value: string | number): void {
  setDisplaySelectorSearchKeyword(String(value))
}

function handleSelectorCheckboxChange(option: PageSelectorOption, event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) {
    throw new Error('Display selector checkbox change event target must be an HTMLInputElement')
  }
  toggleDisplaySelectorOption(option, event.target.checked)
}
</script>

<style scoped>
.r-selector-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.r-selector-search {
  width: 100%;
}

.r-selector-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 360px;
  overflow: auto;
}

.r-selector-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  cursor: pointer;
}

.r-selector-option.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.r-selector-texts {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.r-selector-label {
  color: #303133;
  font-weight: 500;
}

.r-selector-description {
  color: #909399;
  font-size: 12px;
}

.r-selector-empty {
  padding: 32px 0;
  color: #909399;
  text-align: center;
}

.r-selector-status {
  margin: 0;
  color: var(--el-color-warning-dark-2);
}

.r-selector-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
