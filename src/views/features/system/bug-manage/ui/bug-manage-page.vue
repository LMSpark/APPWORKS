<!--
@module app:views/features/system/bug-manage/ui/bug-manage-page
职责：恢复BUG列表、按简述查询、分页及单条BUG详情编辑。
边界：列表、选项与编辑均绑定同一PageRuntime的正式DataView；处理时间字段在正式模型中缺失，不以其他字段替代。
AI用途：迁移系统运维BUG管理时，核对导航身份、选项视图及处理人姓名同步。
-->
<template>
  <RendererSection title="BUG管理" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取BUG列表…' : ''" :error="error" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <p v-if="feedback" role="status">{{ feedback }}</p>
    <div v-for="task in pendingReads.values()" :key="task.id">
      待核对记录 {{ task.sequence }} · 保存已确认。仅本页保留回读入口，离开前请完成核对。
      <RendererButton label="继续回读" :disabled="!!editing || !!reading" @click="resume(task)" />
    </div>
    <SparkPageRenderer v-if="runtime && host" :page-runtime="runtime" :route-snapshot="routeSnapshot" :host="host" :auto-load="false" />
    <BugDetailDialog v-if="ready && editing" :key="editing.epoch" :data-view-key="viewKey" :record-id="editing.id"
      :system-key="systemKey" :type-key="typeKey" :state-key="stateKey" :user-key="userKey" @defer-read="remember" @close="finishDetail" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, ref, shallowReactive, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {PageTool} from '@spark-appworks/spark-project-model'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {RendererButton, RendererSection, SparkPageRenderer, type DataViewRecordEditingFinish} from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import BugDetailDialog from './bug-detail-dialog.vue'
import type {BugReadback} from '../model/bug-save-readback'
import {requireBugTarget} from '../model/bug-handler-assignment'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

const scenarioId = '5B54AEBD5BD1BBC72710D4022589A404'
const tool = new PageTool({pageId: scenarioId})
tool.hydrateFileText('rule.json', rule)
tool.hydrateFileText('script.js', script)
tool.hydrateFileText('style.css', style)
tool.markLoaded()
const {viewKey, session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId, modelName: 'Base_Bug_Info', componentType: 'bug-manage-page', title: 'BUG管理',
  tool,
  optionModels: ['Base_AppSystemList', 'FkType_Zd', 'bug_State', 'Base_UserInfo'],
})
const systemKey = buildDataViewKey('Base_AppSystemList', 'default', scenarioId)
const typeKey = buildDataViewKey('FkType_Zd', 'default', scenarioId)
const stateKey = buildDataViewKey('bug_State', 'default', scenarioId)
const userKey = buildDataViewKey('Base_UserInfo', 'default', scenarioId)
const editing = ref<{id: string | number; epoch: number}>()
let epoch = 0
const runtime = computed(() => ready.value ? session.runtime : undefined)
type PendingRead = BugReadback & Readonly<{sequence: number}>
let sequence = 0
const pendingReads = shallowReactive(new Map<string | number, PendingRead>())
const reading = shallowRef<BugReadback>()
const feedback = ref('')
watch(runtime, () => {
  editing.value = undefined
  pendingReads.clear()
  reading.value = undefined
  feedback.value = ''
}, {flush: 'sync'})

const reopenHint = '如需再次打开，请先点击列表“查询”，再选择该条详情。'
function finishDetail(result: DataViewRecordEditingFinish | 'recovered'): void {
  editing.value = undefined
  if (result === 'saved') feedback.value = '原 BUG 回读一致。' + reopenHint
  if (result === 'recovered') feedback.value = '刚才的 BUG 已核对原提交字段现态，未取得原保存回执。请勿重复提交。' + reopenHint
}

function remember(task: BugReadback): void {
  if (editing.value?.id === task.id && runtime.value?.resolveView(viewKey.value) === task.view) pendingReads.set(task.id, {...task, sequence: ++sequence})
}

async function resume(task: PendingRead): Promise<void> {
  const source = runtime.value
  if (!source || reading.value || editing.value || pendingReads.get(task.id) !== task) return
  const current = () => runtime.value === source && session.isCurrent(source) && reading.value === task
    && pendingReads.get(task.id) === task && source.resolveView(viewKey.value) === task.view
  reading.value = task
  feedback.value = '正在回读原 BUG'
  try {
    await task.read(() => {if (!current()) throw Error('原 BUG 执行域已变化')})
    if (!current()) return
    pendingReads.delete(task.id)
    feedback.value = `第 ${task.sequence} 条原 BUG 回读一致。${reopenHint}`
  } catch (cause) {
    if (current()) feedback.value = `待核对记录 ${task.sequence} · ${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (reading.value === task) reading.value = undefined
  }
}
const route = useRoute()
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
const host = computed(() => {
  const current = runtime.value
  if (!current) return undefined
  const assertCurrent = () => {
    if (!session.isCurrent(current)) throw new Error('BUG目录运行实例已失效')
  }
  return {runtime: current, assertCurrent, invoke(command: string, input: unknown) {
    assertCurrent()
    if (command === 'bugs.connect') return {detailDisabled: () => !!editing.value || !!reading.value}
    if (command !== 'bugs.detail' || editing.value || reading.value) return
    const view = current.resolveView(viewKey.value)
    const row = view?.rows.find(candidate => candidate === input)
    try {
      if (!view || !row) throw Error('原查询行已变化')
      view.captureReadResult()()
      const id = view.getPkKey(row)
      if (id === undefined || requireBugTarget(view, id) !== row) throw Error('原问题已变化')
      feedback.value = ''
      const pending = pendingReads.get(id)
      if (pending) {
        feedback.value = `本条 BUG 已确认保存，请继续回读待核对记录 ${pending.sequence}。`
        return
      }
      // 暂存会替换查询行。快照按原生键索引，只保存参与变更比较的字段。
      if (view.dirtyTracking.isDirty(id)) {
        if (!view.dirtyTracking.getOriginal(id)) throw Error('暂存问题键已变化')
      } else view.captureReadRow(row, ['rowid'])()
      error.value = ''
      editing.value = {id, epoch: ++epoch}
    } catch {
      error.value = 'BUG 记录已变化或身份不可读，请重新查询'
    }
    return undefined
  }}
})
</script>
