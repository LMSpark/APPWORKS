<!--
@module app:views/features/organization/organization-structure/ui/enterprise-department-tree
职责：从正式机构视图按已展开的父级读取层级，并交付原机构身份。
边界：使用宿主的执行项目、登记场景和本次读取许可，展开只读。
AI用途：按展开节点读取当前可见下级，选择后交付机构编号与档案键。
-->
<template>
  <RendererSection :bordered="false" :grid-columns="1" :grid-gap="12" :status="status"
    :error="error" :retryable="!loading && !!error" @retry="readTree">
    <RendererButton v-if="requested.size > 0" label="返回根层" :disabled="loading" @click="resetTree" />
    <RendererTree v-if="ready && !empty" :data-view-key="treeKey" node-key="rowid" :show-data-view-meta="false"
      :tree-props="treeProps" :on-node-click="selectDepartment">
      <template #default="{data}">
        <span data-tree-department-label>{{ departmentLabel(data) }}</span>
        <span v-if="canExpand(data)" @click.stop>
          <RendererButton label="展开下级" @click="expandDepartment(data)" />
        </span>
      </template>
    </RendererTree>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererSection, RendererTree, useSparkComponent} from '@spark-appworks/spark-component'
import {isRecord} from '@spark-appworks/spark-utils'
import {APPLICATION_CATALOG_PROJECT_ID, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'

type DepartmentIdentity = Readonly<{recordId: string; code: string}>
type ReadBranch = Readonly<{recordId: string; parent: string}>

const props = withDefaults(defineProps<{scenarioId: string; scopeProjectId?: string}>(), {
  scopeProjectId: APPLICATION_CATALOG_PROJECT_ID,
})
const emit = defineEmits<{select: [department: DepartmentIdentity, originalRow: DataRow]}>()
const {sparkConsume} = useSparkComponent({type: 'enterprise-department-tree'})
const runtime = sparkConsume(PAGE_RUNTIME)
const route = useRoute()
const root = '000000'
const fields = ['rowid', 'DepID', 'Prowid', 'DepName'] as const
const treeKey = buildDataViewKey('Base_DepartInfo', 'directoryTree', props.scenarioId)
const treeProps = {defaultExpandAll: true, expandOnClickNode: false, highlightCurrent: true}
const view = runtime?.resolveView(treeKey)
const originalContext = view?.queryContext
const previousValidation = view?.validateQueryResult
const requested = new Map<string, string>()
const ready = ref(false), loading = ref(false), empty = ref(false), error = ref('')
const status = computed(() => loading.value ? '正在读取机构树…' : ready.value && empty.value ? '当前没有可读的根机构' : '')
let active = true

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** 所有响应节点必须沿本次可读的原父链到达正式根，未知父项不提升为根。 */
function assertRooted(branches: ReadonlyMap<string, ReadBranch>): void {
  const connected = new Set([root])
  for (const code of branches.keys()) {
    const path = new Set<string>()
    let current = code
    while (!connected.has(current)) {
      const branch = branches.get(current)
      if (!branch || path.has(current)) throw Error('机构树存在不可读父级或循环关系')
      path.add(current)
      current = branch.parent
    }
    for (const seen of path) connected.add(seen)
  }
}

const validateTree: NonNullable<DataView['validateQueryResult']> = async result => {
  await previousValidation?.(result)
  if (!active || runtime?.destroyed) throw Error('机构树调用已失效')
  if (result.countReported !== true || result.total !== result.rows.length || result.nextPageAvailable === true) {
    throw Error('无法确认本次机构分支已读完整')
  }
  const branches = new Map<string, ReadBranch>()
  const keys = new Set<string>()
  for (const row of result.rows) {
    const [recordId, code, parent, name] = fields.map(field => row[field])
    if (!hasText(recordId) || !hasText(code) || !hasText(parent) || !hasText(name)
      || fields.some(field => result.readFieldAccess(row, field) !== 'visible') || result.rowKey(row) !== recordId
      || code === root || keys.has(recordId) || branches.has(code) || (parent !== root && !requested.has(parent))) {
      throw Error('机构树含不可核对的行键、父级或字段')
    }
    keys.add(recordId)
    branches.set(code, {recordId, parent})
  }
  for (const [code, recordId] of requested) {
    if (branches.get(code)?.recordId !== recordId) throw Error('已展开的原机构发生变化，请返回根层重开')
  }
  assertRooted(branches)
}

async function readTree(): Promise<void> {
  if (!active || loading.value) return
  ready.value = false
  error.value = ''
  if (!view || view.primaryKey !== 'rowid' || runtime?.destroyed || resolveExecutionProjectId(route.path) !== props.scopeProjectId) {
    error.value = '当前企业机构树缺少正式查询'
    return
  }
  loading.value = true
  try {
    view.queryContext = {...originalContext, directoryParentCodes: [root, ...requested.keys()]}
    const result = await view.requestRefresh({defer: false})
    if (!active || view.destroyed || runtime?.destroyed) return
    if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? Error('机构树读取未完成')
    view.captureReadResult()()
    empty.value = view.rows.length === 0
    ready.value = true
  } catch (cause) {
    if (active) error.value = `机构树读取失败：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {if (active) loading.value = false}
}

function departmentLabel(value: unknown): string {
  return isRecord(value) && hasText(value['DepName']) ? value['DepName'] : ''
}

function canExpand(value: unknown): boolean {
  return isRecord(value) && hasText(value['DepID']) && !requested.has(value['DepID'])
}

function originalDepartment(value: unknown): DepartmentIdentity & Readonly<{row: DataRow}> {
  if (!view || !ready.value || !isRecord(value)) throw Error('本次机构树已失效')
  const recordId = value['rowid'], code = value['DepID']
  if (!hasText(recordId) || !hasText(code)) throw Error('树节点缺少正式机构身份')
  const row = view.rows.find(item => view.getPkKey(item) === recordId)
  if (!row || row['DepID'] !== code) throw Error('树节点已离开本次查询范围')
  view.captureReadResult()()
  view.captureReadRow(row, fields)()
  return {recordId, code, row}
}

function expandDepartment(value: unknown): void {
  if (loading.value || !canExpand(value)) return
  try {
    const {code, recordId} = originalDepartment(value)
    requested.set(code, recordId)
    void readTree()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

function selectDepartment(value: unknown): void {
  try {
    const {recordId, code, row} = originalDepartment(value)
    emit('select', {recordId, code}, row)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

function resetTree(): void {
  if (loading.value) return
  requested.clear()
  void readTree()
}

if (view) view.validateQueryResult = validateTree
onMounted(readTree)
onBeforeUnmount(() => {
  active = false
  if (!view || view.destroyed || view.validateQueryResult !== validateTree) return
  view.validateQueryResult = previousValidation
  view.resetState()
  view.queryContext = originalContext ?? {}
})
</script>
