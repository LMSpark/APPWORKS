<!--
@module app:views/platform/login/verification-code-button
职责：在注册抽屉内经发送验证码命令视图提交一次发送请求；成功后 60 秒倒计时禁用，明确失败可立即重发。
边界：每次发送新增一行命令并只保存该行；失败的待提交行随即放弃，不复制或保留注册输入。
AI用途：核对验证码单次发送范围、倒计时起点与失败恢复。
-->
<template>
  <RendererButton :data-view-key="dataViewKey" :label="label" :disabled="disabled || sending || remaining > 0" @click="send" />
</template>
<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {PAGE_RUNTIME, RendererButton, useSparkComponent, consumeRequiredPageService} from '@spark-appworks/spark-component'

/** 账号注册传加入企业。企业入驻的发码主体由宿主确定，页面不传候选企业。 */
type CodeRequest = Readonly<{channel: string; account: string}> & (
  | Readonly<{scene: 'REGISTER'; enterpriseName: string}>
  | Readonly<{scene: 'REGISTER_ENT'; enterpriseName?: never}>
)

/** 申请简称仅供识别填写对象变化，不能随发码命令传给平台。 */
const props = defineProps<{dataViewKey: DataViewKey; request: CodeRequest; applicantShortName?: string; disabled?: boolean}>()
const {sparkConsume} = useSparkComponent({type: 'verification-code-button'})
const pageService = consumeRequiredPageService(sparkConsume, 'verification-code-button')

const sending = ref(false), remaining = ref(0)
let timer: ReturnType<typeof setInterval> | undefined, active = true
const label = computed(() => remaining.value > 0 ? `${remaining.value} 秒后重发` : '发送验证码')

// 父表单重绘会创建新请求对象，只按实际发送目标换代。改回原值也不能恢复旧点击。
let revision = 0
watch([() => props.dataViewKey, () => props.applicantShortName, () => props.request.enterpriseName, () => props.request.channel,
  () => props.request.account, () => props.request.scene], () => {revision++}, {flush: 'sync'})

async function send(): Promise<void> {
  const original = revision
  const view = sparkConsume(PAGE_RUNTIME)?.resolveView(props.dataViewKey), dataSet = view?.dataSet
  if (!active || props.disabled || !view || !dataSet || sending.value || remaining.value > 0) return
  sending.value = true
  let id: string | number | undefined
  try {
    id = view.getPkKey(await view.addRow({...props.request}))
    if (id === undefined) throw new Error('发送验证码命令未生成记录身份')
    if (!active || props.disabled || original !== revision || view.destroyed || sparkConsume(PAGE_RUNTIME)?.resolveView(props.dataViewKey) !== view) {
      if (!view.destroyed && view.dirtyTracking.isPendingCreate(id)) view.discardPendingChanges([id])
      return
    }
    await dataSet.saveRecord(view, id)
    if (!active) return
    if (original === revision) pageService.showMessage('验证码已发送', 'success')
    else pageService.showMessage('验证码已发往原验证账号，请核对当前注册信息。', 'warning')
    remaining.value = 60
    timer = setInterval(() => {
      remaining.value -= 1
      if (remaining.value <= 0) {clearInterval(timer); timer = undefined}
    }, 1000)
  } catch (cause) {
    if (id !== undefined && !view.destroyed && view.dirtyTracking.isPendingCreate(id)) view.discardPendingChanges([id])
    if (!active) return
    if (original !== revision) pageService.showMessage('原验证账号的验证码发送失败，请核对当前注册信息。', 'warning')
    else pageService.showMessage(cause instanceof Error ? cause.message : String(cause), 'error')
  } finally {
    if (active) sending.value = false
  }
}

onBeforeUnmount(() => {active = false; if (timer) clearInterval(timer)})
</script>
