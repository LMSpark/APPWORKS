<!--
@module app:views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry
职责：从申请方本次获准读取的应用关系进入正式业务首页。
边界：进入前独立回读原关系，以原可读主键发起导航，目录、个人导航及发布装配均由项目守卫核对。
AI用途：只从当前企业获准读取的有效申请进入，导航提交前复核原会话。
-->
<template>
  <RendererButton v-if="entry" label="进入应用" :disabled="opening" @click="enter" />
  <p v-if="error" role="alert">{{ error }}</p>
</template>

<script setup lang="ts">
import {onActivated, onBeforeUnmount, onDeactivated, ref} from 'vue'
import {isNavigationFailure, NavigationFailureType, useRouter} from 'vue-router'
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, useSparkComponent} from '@spark-appworks/spark-component'
import {isCommittedApplicationPage} from '@/platform-adapters/project/project-shell'
import {pushApplicationBusinessHome} from '@/services/project/navigation/project-navigation-guard'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {APP_AUTH_SCENARIOS, AppAuthRelationInvalidated, readAppAuthRelation, readAppAuthSession} from '../model/enterprise-app-auth-application-model'

const props = defineProps<{view: DataView; authenticationIsCurrent: () => boolean}>()
const emit = defineEmits<{inactive: [message: string]}>()
const router = useRouter()
const {sparkConsume} = useSparkComponent({type: 'app-auth-application-entry'})
const opening = ref(false), error = ref('')
let active = true, activation = 0

function captureEntry(view: DataView) {
  const login = props.authenticationIsCurrent
  if (!login()) throw Error('原申请的会话范围已失效')
  const row = view.currentRow
  if (!row || view.primaryKey !== 'id' || view.dataTable?.modelBinding?.modelName !== 'enterprise_app_auth'
    || view.getDataSet()?.scenarioId !== APP_AUTH_SCENARIOS.myRequests
    || (view.viewId !== 'byId' && view.viewId !== 'bySubmittedId')) throw Error('缺少正式申请关系')
  const runtime = sparkConsume(PAGE_RUNTIME)
  const key = buildDataViewKey('enterprise_app_auth', view.viewId, APP_AUTH_SCENARIOS.myRequests)
  const assertBinding = () => {
    if (!runtime || runtime.destroyed || sparkConsume(PAGE_RUNTIME) !== runtime || runtime.resolveView(key) !== view) {
      throw Error('原申请读取已失效，请重新核对关系')
    }
  }
  assertBinding()
  const assertRow = view.captureReadRow(row, ['id', 'enterprise_id', 'ent_shortname', 'request_type', 'auth_status', 'app_id', 'source_ent'])
  const current = readAppAuthSession(), appId = row['app_id'], id = row['id'], source = row['source_ent']
  if (row['enterprise_id'] !== current.enterpriseId || row['ent_shortname'] !== current.entShortName || row['request_type'] !== 'REQUEST' || row['auth_status'] !== 'ACTIVE'
    || !isAppAuthRelationId(id) || view.getPkKey(row) !== id || !isAppAuthTextKey(appId) || !isAppAuthTextKey(source)) throw Error('当前申请关系无法定位可进入的应用')
  const {enterpriseId, entShortName} = current
  const query = {
    queryContext: {enterpriseId, entShortName, recordId: id},
    target: {id, fields: {enterprise_id: enterpriseId, ent_shortname: entShortName, request_type: 'REQUEST', app_id: appId, source_ent: source}},
  }
  return {appId, query, assertCurrent() {
    if (!login() || login !== props.authenticationIsCurrent) throw Error('原申请的会话范围已失效')
    if (!active || props.view !== view || view.currentRow !== row) throw Error('原申请读取已失效')
    assertBinding()
    const session = readAppAuthSession()
    if (session.enterpriseId !== current.enterpriseId || session.entShortName !== current.entShortName || session.userId !== current.userId) throw Error('原申请会话已失效')
    assertRow()
  }}
}

// 入口只消费父页核验后展示的那次读取，重新核对由父页重建入口。
const entry = (() => {
  try {return captureEntry(props.view)} catch {return undefined}
})()

async function enter(): Promise<void> {
  if (!entry || !active || opening.value) return
  const originalActivation = activation
  opening.value = true
  error.value = ''
  try {
    const assertSourceCurrent = () => {
      if (activation !== originalActivation) throw Error('原申请读取已失效')
      try {entry.assertCurrent()} catch (cause) {
        emit('inactive', cause instanceof Error ? cause.message : '原申请读取已失效')
        throw cause
      }
    }
    // 先拦截已失效的入口，目录加载后在原会话仍有效时再次核对。
    const verifyRelation = async () => {
      assertSourceCurrent()
      const status = await readAppAuthRelation(props.view, entry.query, read => read.status).catch((cause: unknown) => {
        if (cause instanceof AppAuthRelationInvalidated) {
          assertSourceCurrent()
          emit('inactive', '无法核对原申请关系，请重新查看申请结果')
        }
        throw cause
      })
      assertSourceCurrent()
      if (status !== 'ACTIVE') {
        const message = '原申请关系当前未生效，请重新查看申请结果'
        emit('inactive', message)
        throw Error(message)
      }
    }
    await verifyRelation()
    const failure = await pushApplicationBusinessHome(router, entry.appId, {assertSourceCurrent, verifyRelation})
    if (!active || activation !== originalActivation || isNavigationFailure(failure, NavigationFailureType.cancelled)) return
    if (failure || !isCommittedApplicationPage(router.currentRoute.value, entry.appId)) {
      throw Error('未打开当前用户获准的应用业务首页')
    }
  } catch (cause) {
    if (active && activation === originalActivation) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {if (activation === originalActivation) opening.value = false}
}

// 缓存重返仍是同一行，但此前点击发起的核验和导航已失效。
function leaveEntry(): void {
  active = false
  activation++
  opening.value = false
  error.value = ''
}
onDeactivated(leaveEntry)
onBeforeUnmount(leaveEntry)
onActivated(() => {active = true})
</script>
