<!--
@module app:views/features/integration/mp-open/ui/my-miniapp-relations
职责：以当前小程序的正式原账号键分别读取安装申请、渠道部署和生效运行绑定。
边界：每次打开有独立授权 PageRuntime，部署须同时核原账号渠道，缺少渠道时仅查申请和绑定；绑定视图只展示经正式权限读取的关系字段。
AI用途：查看或独立重开一个账号的关联结果，账套和渠道命令都不从结果推导。
-->
<template>
  <p v-if="loading" role="status">正在读取账号关联…</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <RendererButton v-if="error && !loading" label="重试" @click="loadCurrentRoute" />
  <template v-if="ready">
    <section v-for="relation in relations" :key="relation.key" :aria-label="relation.label">
      <h3>{{ relation.label }}</h3>
      <p v-if="relation.key===deploymentKey && !provider" role="alert">原账号渠道缺失或不可读，无法核对部署</p>
      <RendererTable v-else v-bind="relation.key===applicationKey && provider ? {actions} : {}" :data-view-key="relation.key" :children="relation.columns" :auto-columns="false" :show-data-view-meta="true" />
      <template v-if="relation.key===applicationKey">
        <p v-if="selectionError" role="alert">{{ selectionError }}</p>
        <section v-if="selected" :key="selected.epoch" aria-label="原申请部署">
          <h4>申请 {{ selected.key.applicationId }} 的部署</h4>
          <RendererButton label="关闭部署详情" @click="selected.close(false)" />
          <ApplicationDeployment v-if="provider" :provider="provider" :account-key="accountKey" :deployment-key="selected.key.deploymentId" />
        </section>
      </template>
    </section>
  </template>
</template>

<script setup lang="ts">
import {watch} from 'vue'
import {RendererButton, RendererTable, type RToolbarProps} from '@spark-appworks/spark-component'
import {useDirectorySelection} from './use-directory-selection'
import ApplicationDeployment from './application-deployment.vue'
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {bindMiniappQueryScope} from '@/platform-adapters/resources/integration/mp-open/miniapp-query-scope'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {readonlyTextFields} from '@/views/features/shared/record/readonly-text-fields'

const props=defineProps<{accountKey:string|number;provider:string|null}>()
const scenarioId='547CB8AD9613D81428C2280A8FC22819'
const applications='base_channel_miniapp_template_application'
const deployments='base_channel_miniapp_deployment'
const bindings='base_channel_account_application'
const applicationKey=buildDataViewKey(applications,'applications',scenarioId)
const deploymentKey=buildDataViewKey(deployments,'deployments',scenarioId)
const bindingKey=buildDataViewKey(bindings,'bindings',scenarioId)
const relations=[
  {label:'安装申请',key:applicationKey,columns:readonlyTextFields({id:'申请编号',status:'申请状态',user_version:'版本号',deployment_id:'部署编号'})},
  {label:'渠道部署',key:deploymentKey,columns:readonlyTextFields({id:'部署编号',status:'部署状态',user_version:'版本号',provider:'渠道'})},
  {label:'生效运行绑定',key:bindingKey,columns:readonlyTextFields({id:'绑定编号',usage_code:'用途',status:'状态'})},
]
const {session,ready,loading,error,loadCurrentRoute}=useFeaturePageRuntime({
  scenarioId,navigationId:scenarioId,modelName:applications,viewId:'applications',
  workingPlanRoute:'/features/integration/mp-open/ui/my-miniapp-page',componentType:'my-miniapp-relations',title:'小程序账号关联',
  optionViews:props.provider?[deploymentKey,bindingKey]:[bindingKey],independentInitialReads:true,
  prepareView(applicationView:DataView){
    const dataSet=applicationView.dataSet
    const deploy=dataSet?.getView(deployments,'deployments')
    const binding=dataSet?.getView(bindings,'bindings')
    if(!deploy || !binding) throw Error('当前账号关联视图未装配')
    const scope={channel_account_id:props.accountKey}
    bindMiniappQueryScope(applicationView,'账号关联',scope)
    if(props.provider)bindMiniappQueryScope(deploy,'账号关联',{...scope,provider:props.provider})
    bindMiniappQueryScope(binding,'账号关联',{...scope,usage_code:'RUNTIME',status:'ACTIVE'})
  },
})

type DeploymentReference=Readonly<{applicationId:string|number;deploymentId:string|number}>
const {selected,selectionError,select}=useDirectorySelection<DeploymentReference>('申请查询已变化，请重新选择原申请')
const actions:RToolbarProps={children:[{
  type:'r-button',props:{dataViewKey:applicationKey,label:'查看部署',link:true,onClick:openDeployment},
}]}
function validKey(value:unknown):value is string|number{
  return typeof value==='string'?value.trim().length>0:typeof value==='number'&&Number.isSafeInteger(value)
}
function openDeployment(row:DataRow):void{
  selected.value=null
  selectionError.value=''
  try{
    const source=ready.value?session.runtime?.resolveView(applicationKey):undefined
    if(!source||!props.provider)throw Error('申请视图或原账号渠道已失效')
    const assertRead=source.captureReadRow(row,['id','channel_account_id','deployment_id'])
    assertRead()
    const applicationId=row['id'],deploymentId=row['deployment_id']
    if(!validKey(applicationId)||row['channel_account_id']!==props.accountKey)throw Error('申请与当前账号不符')
    if(!validKey(deploymentId))throw Error('原申请缺少可用的部署编号')
    select({applicationId,deploymentId},source,assertRead)
  }catch(cause){selectionError.value=cause instanceof Error?cause.message:'无法读取原申请部署'}
}
watch(ready,value=>{if(!value){selected.value=null;selectionError.value=''}},{flush:'sync'})
</script>
