<!--
@module app:views/features/governance/navigation-permission/ui/navigation-permission-page
职责：按导航节点维护功能授权，并在节点绑定空间时打开数据空间授权。
边界：只消费本次页面实例的正式视图；角色、岗位和人员仅作为授权记录，不作为前端放行依据。
AI用途：核对导航树、授权草稿、原键保存和数据空间授权嵌入。
-->
<template>
  <RendererSection class="navigation-permission-page" title="导航权限配置" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取导航权限…' : reloadBlocked ? '请先处理原操作，再切换导航。' : ''"
    :error="error || message" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererButton v-if="reloadBlocked" label="切换到当前导航" :disabled="hasPending()" @click="loadCurrentRoute" />
    <template v-if="ready && host">
      <div class="navigation-permission-page__layout">
        <RendererTree :data-view-key="treeKey" node-key="rowid" :current-key="selectedNodeId || null"
          :show-data-view-meta="false" :tree-props="treeProps" :on-node-click="selectNode">
          <template #default="{data}">{{ nodeName(data) }}</template>
        </RendererTree>
        <div class="navigation-permission-page__main">
          <p v-if="!selectedNodeId" role="status">请先选择左侧导航节点</p>
          <template v-else>
            <p>{{ pathLabel }}</p>
            <RendererButton label="复制数据空间KEY" :disabled="!pageId" @click="copyPageId" />
            <RendererTabs v-model="activeTab">
              <RendererTabPane name="auth" label="授权" :index="0">
                <p>宿主用于指定角色所属对象，宿主字段按业务字段匹配。两者只能二选一；均未设置时该角色对所有项目生效。</p>
                <RendererButton label="新建" button-type="primary" :disabled="busy || unconfirmed || !pageId" @click="openEditor('add')" />
                <RendererButton label="编辑" :disabled="busy || unconfirmed || !currentAuthId" @click="openEditor('edit')" />
                <RendererButton label="删除" button-type="danger" :disabled="busy || unconfirmed || !currentAuthId" @click="removeAuth" />
                <RendererButton v-if="unconfirmed" label="核验原提交" :disabled="busy" @click="verifyOriginal" />
                <RendererButton v-else label="保存" button-type="primary" :disabled="busy || !dirty" @click="save" />
                <RendererButton label="取消" :disabled="busy || unconfirmed || !dirty" @click="cancelChanges" />
                <p v-if="!pageId" role="status">当前导航节点未绑定数据模型</p>
                <p v-else-if="!authRows.length" role="status">暂无授权数据</p>
                <table v-else class="navigation-permission-page__table">
                  <thead>
                    <tr>
                      <th>授权类型</th><th>授权对象</th><th>分类</th><th>宿主</th><th>宿主字段</th>
                      <th v-for="option in functionOptions" :key="optionId(option)">{{ optionName(option) }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in authRows" :key="row.rowid" :class="{'is-current': currentAuthId === row.rowid}"
                      @click="currentAuthId = row.rowid">
                      <td>{{ grantLabel(row.granttype) }}</td>
                      <td>{{ objectName(row) }}</td>
                      <td>{{ row.roleClassName || '-' }}</td>
                      <td>{{ row.masterName || '-' }}</td>
                      <td>{{ row.mastervaluefield || '-' }}</td>
                      <td v-for="option in functionOptions" :key="`${row.rowid}-${optionId(option)}`">
                        <input type="checkbox" :checked="row.selectedOptionIds.includes(optionId(option))"
                          :disabled="busy || unconfirmed" @click.stop
                          @change="toggleOption(row.rowid, optionId(option), $event)">
                      </td>
                    </tr>
                  </tbody>
                </table>
              </RendererTabPane>
              <RendererTabPane name="dataSpace" label="数据空间" :index="1" :disabled="!pageId">
                <DataSetAuthPage v-if="activeTab === 'dataSpace' && pageId" :key="pageId" :target-id="pageId" />
              </RendererTabPane>
            </RendererTabs>
          </template>
        </div>
      </div>
      <RendererDialog v-if="editor" :model-value="true" :title="editor.mode === 'add' ? '新建授权' : '编辑授权'" :width="640"
        :close-disabled="busy" @update:model-value="closeEditor">
        <label>授权类型
          <select :value="String(editor.draft.granttype)" :disabled="busy" @change="changeGrantType">
            <option value="0">角色</option>
            <option value="1">岗位</option>
            <option value="2">人员</option>
          </select>
        </label>
        <template v-if="editor.draft.granttype === 0">
          <label>取值
            <select :value="editor.draft.valueType" :disabled="busy" @change="changeRoleValueType">
              <option value="flowBus">按宿主字段</option>
              <option value="role">指定宿主</option>
            </select>
          </label>
          <label>角色分类
            <select :value="editor.draft.roleClassId" :disabled="busy" @change="changeCategory">
              <option value="">请选择</option>
              <option v-for="item in categories" :key="categoryId(item)" :value="categoryId(item)">{{ categoryName(item) }}</option>
            </select>
          </label>
          <label v-if="editor.draft.valueType === 'role'">宿主
            <select :value="editor.draft.masterId" :disabled="busy" @change="changeHost">
              <option value="">不指定</option>
              <option v-for="item in hosts" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </label>
          <p v-if="hostMessage" role="status">{{ hostMessage }}</p>
          <label v-if="editor.draft.valueType === 'flowBus'">宿主字段
            <select :value="editor.draft.mastervaluefield" :disabled="busy" @change="changeHostField">
              <option value="">不指定</option>
              <option v-for="item in fields" :key="fieldName(item)" :value="fieldName(item)">{{ fieldLabel(item) }}</option>
            </select>
          </label>
          <label>角色
            <select :value="editor.draft.QID" :disabled="busy" @change="changeRole">
              <option value="">请选择</option>
              <option v-for="item in roles" :key="roleId(item)" :value="roleId(item)">{{ roleName(item) }}</option>
            </select>
          </label>
        </template>
        <template v-else-if="editor.draft.granttype === 1">
          <label>取值
            <select :value="editor.draft.valueType" :disabled="busy" @change="changeJobValueType">
              <option value="dep">按机构</option>
              <option value="depRank">按机构级别</option>
              <option value="flowBus">按宿主字段</option>
            </select>
          </label>
          <label v-if="editor.draft.valueType === 'dep'">机构
            <select :value="editor.draft.masterId" :disabled="busy" @change="changeDepartment">
              <option value="">请选择</option>
              <option v-for="item in departments" :key="departmentId(item)" :value="departmentId(item)">{{ departmentName(item) }}</option>
            </select>
          </label>
          <label v-else>机构级别
            <select :value="editor.draft.roleClassId" :disabled="busy" @change="changeRank">
              <option value="">请选择</option>
              <option v-for="item in ranks" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label v-if="editor.draft.valueType === 'flowBus'">宿主字段
            <select :value="editor.draft.mastervaluefield" :disabled="busy" @change="changeHostField">
              <option value="">请选择</option>
              <option v-for="item in fields" :key="fieldName(item)" :value="fieldName(item)">{{ fieldLabel(item) }}</option>
            </select>
          </label>
          <label>岗位
            <select :value="editor.draft.QID" :disabled="busy" @change="changeJob">
              <option value="">所有岗位</option>
              <option v-for="item in jobs" :key="jobId(item)" :value="jobId(item)">{{ jobName(item) }}</option>
            </select>
          </label>
        </template>
        <template v-else>
          <label>人员
            <select multiple :value="editor.draft.QID.split(',').filter(Boolean)" :disabled="busy" @change="changePerson">
              <option v-for="item in people" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </label>
        </template>
        <template #footer>
          <RendererButton label="取消" :disabled="busy" @click="closeEditor" />
          <RendererButton label="确定" button-type="primary" :disabled="busy" @click="confirmEditor" />
        </template>
      </RendererDialog>
    </template>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, defineAsyncComponent, ref, shallowRef, watch} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate} from 'vue-router'
import {useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {buildDataViewKey, type DataRow} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {NavigationPermissionHost} from './navigation-permission-host'
import {
  resolveAuthObjectName, type NavigationAuthDraft, type NavigationGrantType,
} from './navigation-permission-grants'

const SCENARIO_ID = '3074BAF05FB59C2E0CB879C126A49989'
const PERSON_SCENARIO_ID = '4138A7C47ECB96EA85CA61A8A8B7191F'
const DataSetAuthPage = defineAsyncComponent(() => import('@/views/features/data-platform/data-set-management/ui/data-set-auth-page.vue'))
const {PAGE_RUNTIME, RendererSection, RendererButton, RendererTree, RendererTabs, RendererTabPane, RendererDialog,
  useSparkComponent, consumeRequiredPageService} = SparkComponent
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'navigation-permission-page'})
consumeRequiredPageService(sparkConsume, 'navigation-permission-page')
const {session, ready, loading, error, reloadBlocked, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId: SCENARIO_ID, modelName: 'Base_NavigationInfo', componentType: 'navigation-permission-page',
  title: '导航权限配置', peerScenarioIds: [PERSON_SCENARIO_ID],
  optionViews: [
    buildDataViewKey('View_UserDJAndDepCSR', 'navigationPeople', PERSON_SCENARIO_ID),
    buildDataViewKey('View_NoJobUsers', 'navigationPeople', PERSON_SCENARIO_ID),
  ],
  preserveRuntime: () => hasPending(),
})
const host = shallowRef<NavigationPermissionHost>()
const busy = ref(false), message = ref(''), revision = ref(0)
const selectedNodeId = ref(''), currentAuthId = ref(''), activeTab = ref('auth')
const editor = ref<{mode: 'add' | 'edit'; draft: NavigationAuthDraft}>()
const treeKey = buildDataViewKey('Base_NavigationInfo', 'default', SCENARIO_ID)
const treeProps = {defaultExpandAll: true, expandOnClickNode: false, highlightCurrent: true}
const dirty = computed(() => {revision.value; return host.value?.hasPending() === true})
const unconfirmed = computed(() => {revision.value; return host.value?.unconfirmed() === true})
const pageId = computed(() => {revision.value; return host.value?.pageId() ?? ''})
const authRows = computed(() => {revision.value; return host.value?.authRows() ?? []})
const functionOptions = computed(() => {revision.value; return host.value?.functionOptions() ?? []})
const categories = computed(() => {revision.value; return host.value?.categories() ?? []})
const roles = computed(() => {revision.value; return host.value?.roles() ?? []})
const departments = computed(() => {revision.value; return host.value?.departments() ?? []})
const ranks = computed(() => {revision.value; return host.value?.ranks() ?? []})
const fields = computed(() => {revision.value; return host.value?.fields() ?? []})
const people = computed(() => {revision.value; return host.value?.people() ?? []})
const hosts = computed(() => {revision.value; return host.value?.hosts() ?? []})
const hostMessage = computed(() => {revision.value; return host.value?.hostMessage() ?? ''})
const jobs = computed(() => {
  revision.value
  const draft = editor.value?.draft
  return draft && host.value ? host.value.jobsFor(draft) : []
})
const pathLabel = computed(() => {
  revision.value
  const current = host.value
  if (!current || !selectedNodeId.value) return ''
  const names: string[] = []
  const seen = new Set<string>()
  let node = current.node(selectedNodeId.value)
  while (node && !seen.has(text(node, 'rowid'))) {
    names.unshift(text(node, 'FunName') || text(node, 'rowid'))
    seen.add(text(node, 'rowid'))
    node = current.node(text(node, 'prowid'))
  }
  return names.join(' / ')
})
const text = (row: DataRow | undefined, field: string) => {
  const value = row?.[field]
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}
const nodeName = (row: DataRow) => text(row, 'FunName') || text(row, 'rowid')
const optionId = (row: DataRow) => text(row, 'rowid')
const optionName = (row: DataRow) => text(row, 'Nodetext') || optionId(row)
const categoryId = (row: DataRow) => text(row, 'rowid')
const categoryName = (row: DataRow) => text(row, 'ClassName') || categoryId(row)
const roleId = (row: DataRow) => text(row, 'rowid')
const roleName = (row: DataRow) => text(row, 'RoleName') || roleId(row)
const departmentId = (row: DataRow) => text(row, 'DepID')
const departmentName = (row: DataRow) => text(row, 'zwSCR') || text(row, 'DepName') || departmentId(row)
const jobId = (row: DataRow) => text(row, 'ID') || text(row, 'rowid')
const jobName = (row: DataRow) => text(row, 'JobName') || jobId(row)
const fieldName = (row: DataRow) => text(row, 'Name')
const fieldLabel = (row: DataRow) => text(row, 'description') || fieldName(row)
const grantLabel = (granttype: NavigationGrantType) => granttype === 1 ? '岗位' : granttype === 2 ? '人员' : '角色'
const objectName = (row: NavigationAuthDraft) => resolveAuthObjectName(row)
const selectValue = (event: Event) => event.target instanceof HTMLSelectElement ? event.target.value : ''
const selectedValues = (event: Event) => event.target instanceof HTMLSelectElement
  ? [...event.target.selectedOptions].map(item => item.value).filter(Boolean) : []
const inputChecked = (event: Event) => event.target instanceof HTMLInputElement && event.target.checked
const hasPending = () => host.value?.hasPending() === true || busy.value
useSystemPageDirtySource({get isDirty() {return hasPending()}})
onBeforeRouteLeave(() => !hasPending())
onBeforeRouteUpdate(() => !hasPending())

watch(() => session.runtime, runtime => {
  if (runtime) sparkProvide(PAGE_RUNTIME, runtime)
  else sparkRemove(PAGE_RUNTIME)
}, {immediate: true})

watch(ready, async value => {
  host.value = undefined
  selectedNodeId.value = ''
  currentAuthId.value = ''
  if (!value || !session.runtime) return
  try {
    const next = new NavigationPermissionHost(session.runtime)
    await next.load()
    host.value = next
    revision.value++
  } catch (cause) {
    message.value = cause instanceof Error ? cause.message : String(cause)
  }
})

async function run(operation: (current: NavigationPermissionHost) => Promise<void> | void): Promise<void> {
  const current = host.value
  if (!current || busy.value) return
  busy.value = true; message.value = ''
  try {await operation(current); revision.value++}
  catch (cause) {message.value = cause instanceof Error ? cause.message : String(cause)}
  finally {busy.value = false}
}

function selectNode(data: DataRow): void {
  const rowid = text(data, 'rowid')
  if (!rowid || rowid === selectedNodeId.value) return
  if (hasPending() && !window.confirm('当前授权页存在未保存修改，切换节点将丢失这些更改，是否继续？')) return
  void run(async current => {
    if (current.hasPending()) await current.cancelAuthChanges()
    await current.selectNode(rowid)
    selectedNodeId.value = rowid
    currentAuthId.value = current.authRows()[0]?.rowid ?? ''
    if (!current.pageId() && activeTab.value === 'dataSpace') activeTab.value = 'auth'
  })
}

async function copyPageId(): Promise<void> {
  if (!pageId.value) return
  await navigator.clipboard.writeText(pageId.value)
}

function openEditor(mode: 'add' | 'edit'): void {
  const current = host.value
  if (!current?.pageId()) {message.value = '请先选择已绑定数据模型的导航节点'; return}
  const row = current.authRows().find(item => item.rowid === currentAuthId.value)
  if (mode === 'edit' && !row) {message.value = '请先选中要编辑的授权行'; return}
  const draft = mode === 'edit' && row ? {...row, selectedOptionIds: [...row.selectedOptionIds]} : current.createDraft(0)
  editor.value = {mode, draft}
  void run(async hostCurrent => {await prepareEditor(hostCurrent)})
}

async function prepareEditor(current: NavigationPermissionHost): Promise<void> {
  const draft = editor.value?.draft
  if (!draft) return
  if (draft.granttype === 0) {
    const category = current.categories().find(item => text(item, 'rowid') === draft.roleClassId)
    if (draft.roleClassId) await current.loadRoles(draft.roleClassId)
    await current.loadHosts(category)
    return
  }
  if (draft.granttype === 1) {
    await current.loadJobs(draft)
    return
  }
  await current.loadPeople()
}

function closeEditor(): void {
  editor.value = undefined
}

function changeGrantType(event: Event): void {
  const current = host.value
  const value = selectValue(event)
  const granttype: NavigationGrantType = value === '1' ? 1 : value === '2' ? 2 : 0
  if (!current || !editor.value) return
  editor.value = {mode: editor.value.mode, draft: current.createDraft(granttype)}
  void run(async hostCurrent => {await prepareEditor(hostCurrent)})
}

function changeRoleValueType(event: Event): void {
  const draft = editor.value?.draft
  if (!draft) return
  draft.valueType = selectValue(event) === 'role' ? 'role' : 'flowBus'
  draft.masterId = ''; draft.masterName = ''; draft.mastervaluefield = ''; draft.QID = ''; draft.QName = ''
  void run(async current => {await prepareEditor(current)})
}

function changeJobValueType(event: Event): void {
  const draft = editor.value?.draft
  const value = selectValue(event)
  if (!draft) return
  draft.valueType = value === 'depRank' || value === 'flowBus' ? value : 'dep'
  draft.QID = ''; draft.QName = ''; draft.masterId = ''; draft.masterName = ''; draft.mastervaluefield = ''
  draft.roleClassId = ''; draft.roleClassName = ''
  void run(async current => {await prepareEditor(current)})
}

function changeCategory(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.roleClassId = selectValue(event)
  draft.roleClassName = text(current.categories().find(item => text(item, 'rowid') === draft.roleClassId), 'ClassName')
  draft.QID = ''; draft.QName = ''; draft.masterId = ''; draft.masterName = ''
  void run(async hostCurrent => {await prepareEditor(hostCurrent)})
}

function changeHost(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.masterId = selectValue(event)
  draft.masterName = current.hosts().find(item => item.id === draft.masterId)?.name ?? ''
  draft.QID = ''; draft.QName = ''
}

function changeHostField(event: Event): void {
  const draft = editor.value?.draft
  if (!draft) return
  draft.mastervaluefield = selectValue(event)
}

function changeRole(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.QID = selectValue(event)
  draft.QName = text(current.roles().find(item => text(item, 'rowid') === draft.QID), 'RoleName')
}

function changeDepartment(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.masterId = selectValue(event)
  const department = current.departments().find(item => text(item, 'DepID') === draft.masterId)
  draft.masterName = department ? departmentName(department) : ''
  draft.roleClassId = text(department, 'DepLevelCode')
  draft.roleClassName = text(department, 'DepLevel')
  draft.QID = ''; draft.QName = ''
  void run(async hostCurrent => {await hostCurrent.loadJobs(draft)})
}

function changeRank(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.roleClassId = selectValue(event)
  draft.roleClassName = current.ranks().find(item => item.value === draft.roleClassId)?.label ?? ''
  draft.QID = ''; draft.QName = ''
  void run(async hostCurrent => {await hostCurrent.loadJobs(draft)})
}

function changeJob(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  draft.QID = selectValue(event)
  draft.QName = draft.QID ? text(current.jobsFor(draft).find(item => jobId(item) === draft.QID), 'JobName') : '所有岗位'
}

function changePerson(event: Event): void {
  const draft = editor.value?.draft
  const current = host.value
  if (!draft || !current) return
  const selected = selectedValues(event)
  draft.QID = selected.join(',')
  draft.QName = selected.map(id => current.people().find(item => item.id === id)?.name ?? id).join(',')
}

function confirmEditor(): void {
  const currentEditor = editor.value
  if (!currentEditor) return
  void run(async current => {
    if (currentEditor.mode === 'edit') current.updateAuth(currentEditor.draft.rowid, currentEditor.draft)
    else {
      const created = await current.createAuth(currentEditor.draft)
      currentAuthId.value = text(created, 'rowid')
    }
    editor.value = undefined
  })
}

function removeAuth(): void {
  if (!currentAuthId.value) return
  void run(current => {
    current.deleteAuth(currentAuthId.value)
    currentAuthId.value = current.authRows()[0]?.rowid ?? ''
  })
}

function toggleOption(rowid: string, option: string, event: Event): void {
  const checked = inputChecked(event)
  void run(current => {
    const row = current.authRows().find(item => item.rowid === rowid)
    if (!row) throw new Error('原导航授权不可读')
    const selected = new Set(row.selectedOptionIds)
    if (checked) selected.add(option)
    else selected.delete(option)
    current.updateAuthOptions(rowid, [...selected])
  })
}

function save(): void {
  void run(async current => {await current.save()})
}
function verifyOriginal(): void {
  void run(async current => {await current.verifyOriginal()})
}
function cancelChanges(): void {
  void run(async current => {await current.cancelAuthChanges()})
}
</script>

<style scoped>
.navigation-permission-page__layout {display: grid; grid-template-columns: 280px 1fr; gap: 16px}
.navigation-permission-page__table {width: 100%; border-collapse: collapse}
.navigation-permission-page__table th, .navigation-permission-page__table td {border: 1px solid #ddd; padding: 6px}
.navigation-permission-page__table tr.is-current {background: #f3f7ff}
.navigation-permission-page label {display: flex; gap: 8px; align-items: center; margin: 8px 0}
</style>
