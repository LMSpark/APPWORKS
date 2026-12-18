<!--
@module app:views/features/integration/mp-open/ui/application-deployment
职责：按申请的部署引用、账号键和原账号渠道在独立授权实例中精确回读。
边界：不借当前部署列表的分页或权限，不由部署状态推断运行绑定。
AI用途：用原申请的部署引用核对账号与渠道，独立验证部署记录。
-->
<template>
  <p v-if="loading" role="status">正在核对原申请部署…</p>
  <p v-if="error || proofError" role="alert">{{ error || proofError }}</p>
  <RendererButton v-if="(error || proofError) && !loading" label="重试" @click="loadCurrentRoute" />
  <RendererForm v-if="ready && !proofError" :data-view-key="viewKey" :children="fields" :auto-columns="false"
    :show-data-view-meta="false" />
</template>
<script setup lang="ts">
import {ref,watch} from 'vue'
import {RendererButton,RendererForm} from '@spark-appworks/spark-component'
import {bindMiniappQueryScope} from '@/platform-adapters/resources/integration/mp-open/miniapp-query-scope'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {readonlyTextFields} from '@/views/features/shared/record/readonly-text-fields'

const props=defineProps<{accountKey:string|number;provider:string;deploymentKey:string|number}>()
const fields=readonlyTextFields({id:'部署编号',channel_account_id:'账号编号',status:'部署状态',user_version:'版本号',provider:'渠道'})
const scenarioId='547CB8AD9613D81428C2280A8FC22819'
const proofError=ref('')
const {viewKey,session,ready,loading,error,loadCurrentRoute}=useFeaturePageRuntime({
  scenarioId,navigationId:scenarioId,modelName:'base_channel_miniapp_deployment',viewId:'deployments',
  workingPlanRoute:'/features/integration/mp-open/ui/my-miniapp-page',componentType:'application-deployment',title:'原申请部署',
  prepareView(view){
    view.page=1
    view.pageSize=2
    bindMiniappQueryScope(view,'原申请部署',{channel_account_id:props.accountKey,provider:props.provider,id:props.deploymentKey})
  },
})
watch(ready,(value,_,onCleanup)=>{
  proofError.value=''
  if(!value)return
  const source=session.runtime?.resolveView(viewKey.value)
  if(!source){proofError.value='原申请部署视图已失效';return}
  const verify=()=>{
    const row=source.rows[0]
    try{
      if(!row||!source.isCompleteResult(1))throw Error('未能按原申请确认唯一部署')
      source.captureReadRow(row,['id','channel_account_id','provider'])()
      if(source.currentRow!==row)source.setCurrentRow(row)
      proofError.value=''
    }catch(cause){proofError.value=cause instanceof Error?cause.message:'原申请部署待核对'}
  }
  const events=['requestStateChanged','rowsChanged','cleared','configChanged'] as const
  for(const event of events)source.events.on(event,verify)
  onCleanup(()=>{for(const event of events)source.events.off(event,verify)})
  verify()
},{flush:'sync'})
</script>
