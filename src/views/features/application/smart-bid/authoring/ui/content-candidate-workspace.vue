<!--
@module app:views/features/application/smart-bid/authoring/ui/content-candidate-workspace
职责：通过标准组件只读呈现已核候选的原修订及节点视图。
边界：通过原候选绑定读取固定事实和要求及三版比对，不写入候选或采用；原证明失效即撤下内容。
AI用途：正文宿主读取候选后传入同次绑定；采用须另完成完整比对、预演与权威提交。
-->
<template>
  <RendererSection title="候选内容" :error="state.error" :status="state.error ? '' : '待比对与预演'" :grid-columns="1">
    <RendererForm v-if="state.revisionKey && state.revisionRowId !== undefined" :data-view-key="state.revisionKey" :context-row-id="state.revisionRowId" :auto-columns="false" :children="revisionFields" />
    <RendererButton v-if="state.revisionKey" :data-view-key="state.revisionKey" label="比对三版" :disabled="comparisonLoading" :on-click="() => compareVersions()" />
    <RendererSection v-if="comparisonError && !state.error" title="三版比对失败" :error="comparisonError" />
    <RendererSection v-if="comparisonState" title="三版比对结果" :status="comparisonState.status">
      <RendererSection v-if="comparisonState.added.length" :title="`新增节点：${comparisonState.added.join('、')}`" />
      <RendererSection v-if="comparisonState.conflicts.length" :title="`冲突节点：${comparisonState.conflicts.join('、')}`" />
      <RendererSection v-for="deletion in comparisonState.referencedDeletions" :key="deletion.nodeId"
        :title="`待删节点 ${deletion.nodeId} 仍被引用：${deletion.referencedBy.join('、')}`" />
      <RendererSection v-if="comparisonState.orderConflicts.length" :title="`顺序冲突所在父节点：${comparisonState.orderConflicts.join('、')}`" />
      <RendererSection v-if="comparisonState.responseConflicts.length" :title="`冲突分工：${comparisonState.responseConflicts.join('、')}`" />
      <RendererSection v-for="issue in comparisonState.scopeIssues" :key="issue.text" :title="issue.text" />
      <RendererButton v-if="comparisonState.undeclared && state.revisionKey" :data-view-key="state.revisionKey"
        label="确认这些新增节点并重新比对" :disabled="comparisonLoading" :on-click="comparisonState.confirmAdditions" />
    </RendererSection>
    <RendererTree v-if="state.nodesKey" :data-view-key="state.nodesKey" node-key="nodeId" :tree-props="treeProps" :children="nodeFields" />
    <RendererSection v-else-if="!state.error" title="本候选尚无正文节点" />
    <RendererSection v-if="state.nodesKey" title="节点详情" :status="state.selectedNode ? '' : '选择节点查看原稿与数据引用'">
      <RendererForm v-if="state.selectedNode" :data-view-key="state.nodesKey" context-data-member="currentRow" :auto-columns="false" :children="detailFields" />
      <RendererButton v-for="reference in references" :key="reference.label" :data-view-key="state.nodesKey" :label="reference.label" :disabled="referenceLoading" :on-click="reference.read" />
      <RendererButton v-if="nodeTextAction" :data-view-key="state.nodesKey" label="对照当前稿原文"
        :disabled="nodeTextLoading" :on-click="nodeTextAction" />
      <RendererSection v-if="nodeTextState" title="节点原文对照" :grid-columns="2" :error="nodeTextState.error ?? ''">
        <RendererForm v-if="nodeTextState.candidate" :data-view-key="nodeTextState.candidate.key"
          :context-row-id="nodeTextState.candidate.rowId" :auto-columns="false" :children="nodeTextState.candidate.fields" />
        <RendererForm v-if="nodeTextState.head" :data-view-key="nodeTextState.head.key"
          :context-row-id="nodeTextState.head.rowId" :auto-columns="false" :children="nodeTextState.head.fields" />
        <RendererButton v-for="action in textActions" :key="action.label" :data-view-key="state.nodesKey" :label="action.label"
          :disabled="textPreviewLoading" :on-click="action.run" />
        <RendererSection v-if="textPreviewState" title="句段预演" :status="textPreviewState.status ?? ''" :error="textPreviewState.error ?? ''">
          <RendererSection v-if="textPreviewState.before !== undefined" class="preview-original-text" title="改前正文" :status="textPreviewState.before" />
          <RendererSection v-if="textPreviewState.after !== undefined" class="preview-original-text" title="改后正文" :status="textPreviewState.after" />
        </RendererSection>
      </RendererSection>
    </RendererSection>
    <RendererSection v-if="referenceError" :title="referenceError.title" :error="referenceError.message" />
    <RendererSection v-if="referenceState" :title="referenceState.title" status="本次用途许可待核">
      <RendererForm :data-view-key="referenceState.key" :context-row-id="referenceState.rowId" :auto-columns="false" :children="referenceState.fields" />
      <RendererSection v-if="referenceState.source" title="核定招标来源">
        <RendererForm :data-view-key="referenceState.source.key" :context-row-id="referenceState.source.rowId" :auto-columns="false" :children="sourceFields" />
      </RendererSection>
    </RendererSection>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed,onBeforeUnmount,ref,shallowRef,toRaw,watch} from 'vue'
import type {DataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {PAGE_RUNTIME,RendererButton,RendererForm,RendererSection,RendererTree,useSparkComponent} from '@spark-appworks/spark-component'
import type {ContentCandidateBinding} from '../model/content-candidate-reader'
import {isRecord} from '@spark-appworks/spark-utils'
import {validateContentReference} from '@/views/features/application/smart-bid/domain/content-reference'
import type {ContentScopeViolation} from '@/views/features/application/smart-bid/domain/content/content-scoped-preview'
import {supportsContentTextValue} from '@/views/features/application/smart-bid/domain/content/content-text-span'

const props=defineProps<{runtime:PageRuntime;binding:ContentCandidateBinding}>()
const {sparkProvide,sparkRemove}=useSparkComponent({type:'content-candidate-workspace'})
const revision=ref(0)
const comparisonLoading=ref(false),comparisonError=ref('')
const comparison=shallowRef<Awaited<ReturnType<ContentCandidateBinding['previewScope']>>>()
const scopeIssueText:Record<ContentScopeViolation['code'],(item:ContentScopeViolation)=>string>={
 NODE_OUTSIDE_SCOPE:item=>`节点 ${item.ownerId} 超出候选范围`,
 STRUCTURE_PARENT_OUTSIDE_SCOPE:item=>`节点 ${item.ownerId} 的父节点 ${item.relatedId} 超出结构调整范围`,
 ADDITION_OUTSIDE_SCOPE:item=>`新增节点 ${item.ownerId} 超出候选范围`,
 UNDECLARED_ADDITION:item=>`新增节点 ${item.ownerId} 待确认`,
 UNEXPECTED_ADDITION_DECLARATION:item=>`节点 ${item.ownerId} 不属于本版新增`,
 RESPONSE_OUTSIDE_SCOPE:item=>`作答分工 ${item.ownerId} 超出候选范围`,
 RESPONSE_BASIS_MISMATCH:item=>`作答分工 ${item.ownerId} 的响应版本与固定基准不一致`,
 RESPONSE_ID_REUSE:item=>`作答分工 ${item.ownerId} 重用了响应版本 ${item.relatedId}`,
}
const comparisonState=computed(()=>{
 revision.value
 const result=comparison.value
 if(!result)return undefined
 try{result.assertCurrent()}catch{return undefined}
 const undeclared=result.violations.filter(item=>item.code==='UNDECLARED_ADDITION').length
 const scopeIssues=result.violations.filter(item=>item.code!=='UNDECLARED_ADDITION').map(item=>({text:scopeIssueText[item.code](item)}))
 const conflicts=result.comparison.nodes.flatMap(item=>item.nodeId!==null&&item.conflicts.length?[item.nodeId]:[])
 const referencedDeletions=result.comparison.nodes.flatMap(({nodeId,deletionReferenceCheck,referencedBy})=>
  nodeId!==null&&deletionReferenceCheck==='REFERENCED'?[{nodeId,referencedBy}]:[])
 const orderConflicts=result.comparison.siblings.filter(item=>item.status==='CONFLICT').map(item=>item.parentId)
 const responseConflicts=result.responseComparison.filter(item=>item.delta==='DIVERGED').map(item=>item.assignmentId)
 const added=result.addedNodeIds
 const status=[`${result.changedNodeIds.length} 个候选节点变化`,`${conflicts.length} 个节点冲突`,`${orderConflicts.length} 处顺序冲突`,`${responseConflicts.length} 个响应冲突`,
  ...(added.length?[undeclared?`${undeclared} 个新增节点待确认`:`${added.length} 个新增节点已确认用于本次比对`]:[]),
  '待复核采用依据'].join('，')
 const confirmAdditions=async()=>{
  if(!undeclared||comparison.value!==result)return
  try{result.assertCurrent()}catch{return}
  await compareVersions(added)
 }
 return {status,added,undeclared,conflicts,referencedDeletions,orderConflicts,responseConflicts,scopeIssues,confirmAdditions}
})
let nodeSelectionVersion=0
type TextOffsets=Readonly<{start:number;end:number}>
type TextSide='candidate'|'head'
type TextOperation='replace'|'insert'|'delete'
type NodeTextTarget={key:DataViewKey;rowId:string|number;fields:ReturnType<typeof nodeTextFields>}
type NodeTextState={candidate?:NodeTextTarget;head?:NodeTextTarget;error?:string;assertCurrent:()=>void;
 previewChange?:(operation:TextOperation,target:TextOffsets,source?:TextOffsets)=>Promise<Readonly<{before:string;after:string;scopeCheckPassed:boolean;assertCurrent:()=>void}>>}
const nodeTextLoading=ref(false),nodeText=shallowRef<NodeTextState>()
const textSelections=shallowRef<Partial<Record<TextSide,TextOffsets>>>({})
const textPreviewLoading=ref(false)
const textPreview=shallowRef<{before?:string;after?:string;status?:string;error?:string;assertCurrent:()=>void}>()
const nodeTextState=computed(()=>{
 revision.value
 try{nodeText.value?.assertCurrent();return nodeText.value}catch{return undefined}
})
const textPreviewState=computed(()=>{
 revision.value
 try{textPreview.value?.assertCurrent();return textPreview.value}catch{return undefined}
})
function nodeTextFields(label:string,onTextSelection:(selection:TextOffsets)=>void){
 return [{type:'r-textarea',props:{field:'payload',valuePath:['value'],valueFormat:'native',label,readonly:true,rows:6,onTextSelection}}]
}
const textActions=computed(()=>{
 const context=nodeTextState.value,source=textSelections.value.candidate,target=textSelections.value.head
 const preview=context?.previewChange
 if(!context||!preview||!target)return []
 const run=(operation:TextOperation)=>async()=>{
  if(textPreviewLoading.value||nodeTextState.value!==context||textSelections.value.candidate!==source||textSelections.value.head!==target)return
  textPreviewLoading.value=true;textPreview.value=undefined
  try{
   const result=await preview(operation,target,source)
   if(nodeTextState.value!==context||textSelections.value.candidate!==source||textSelections.value.head!==target)return
   textPreview.value={before:result.before,after:result.after,
    status:result.scopeCheckPassed?'待复核改后句意及采用依据':'所选位置超出候选范围',assertCurrent:result.assertCurrent}
  }catch(cause){
   if(nodeTextState.value===context&&textSelections.value.candidate===source&&textSelections.value.head===target)
    textPreview.value={error:cause instanceof Error?cause.message:String(cause),assertCurrent:context.assertCurrent}
  }finally{textPreviewLoading.value=false}
 }
 const actions:Array<{label:string;run:()=>Promise<void>}>=[]
 if(target.start!==target.end)actions.push({label:'预演删除当前稿选区',run:run('delete')})
 if(source&&source.start!==source.end)actions.push(target.start===target.end
  ?{label:'预演插入选中片段',run:run('insert')}:{label:'预演替换选中片段',run:run('replace')})
 return actions
})
const referenceLoading=ref(false)
type ReferenceKind='事实'|'要求'
const referenceFailure=shallowRef<{title:string;message:string;assertSelected:()=>void}>()
const referenceError=computed(()=>{
 revision.value
 try{referenceFailure.value?.assertSelected();return referenceFailure.value}catch{return undefined}
})
type ReferenceResult={key:DataViewKey;sourceDataViewKey?:DataViewKey;assertCurrent:()=>void}
const referenceResult=shallowRef<ReferenceResult & {kind:ReferenceKind;assertSelected:()=>void}>()
let active=true
let unsubscribe:(()=>void)|undefined
const treeProps={defaultExpandAll:true,expandOnClickNode:false,draggable:false}
const revisionFields=[{type:'r-text',props:{field:'id',label:'候选修订',readonly:true}},
 {type:'r-text',props:{field:'baselineId',label:'编制基线',readonly:true}}]
const nodeFields=[{type:'r-text',props:{field:'nodeId',label:'内容标识',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['type'],valueFormat:'native',label:'类型',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['value'],valueFormat:'native',label:'原稿内容',readonly:true}}]
const detailFields=[{type:'r-text',props:{field:'payload',valuePath:['nodeId'],valueFormat:'native',label:'节点标识',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['parentId'],valueFormat:'native',label:'父节点',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['index'],valueFormat:'native',label:'同级顺序',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['type'],valueFormat:'native',label:'节点类型',readonly:true}},
 {type:'r-text',props:{field:'payload',valuePath:['value'],valueFormat:'native',label:'原稿正文',readonly:true}},
 {type:'r-json',props:{field:'payload',valuePath:['class'],valueFormat:'native',mode:'tree',label:'节点分类',readonly:true}},
 {type:'r-json',props:{field:'payload',valuePath:['data'],valueFormat:'native',mode:'tree',label:'节点数据',readonly:true}}]
const factFields=[...['key','version','kind','unit','status'].map(field=>({type:'r-text',props:{field,label:field,readonly:true}})),
 ...['value','sourceIds','claimId','scopeRef','decisionRefs','dependencyRefs','promiseTerms','sourceRecord'].map(field=>({type:'r-json',props:{field,valueFormat:'native',mode:'tree',label:field,readonly:true}}))]
const requirementFields=[
 ...['lineageId','version','kind','text','status'].map(field=>({type:'r-text',props:{field,label:field,readonly:true}})),
 ...['score','sourceRecord','sourceSpan','supportingSpans','checks','constraint','applicability'].map(field=>({type:'r-json',props:{field,valueFormat:'native',mode:'tree',label:field,readonly:true}}))]
const sourceFields=[
 ...['runId','type','ordinal','recordVersion','recordHash','parseQuality','confirmStatus'].map(field=>({type:'r-text',props:{field,label:field,readonly:true}})),
 ...['payload','sourceSpan'].map(field=>({type:'r-json',props:{field,valueFormat:'native',mode:'tree',label:field,readonly:true}}))]
const references=computed(()=>{
 revision.value
 if(!state.value.nodesKey||state.value.error)return []
 const runtime=toRaw(props.runtime),binding=toRaw(props.binding),view=runtime.resolveView(state.value.nodesKey),row=view?.currentRow,payload=row?.['payload']
 if(!view||!row)return []
 if(!isRecord(payload)||!isRecord(payload['data']))return []
 const assertRow=view.captureReadRow(row,['id','nodeId','payload'])
 const selectionVersion=nodeSelectionVersion
 const assertOrigin=()=>{
  if(!active||toRaw(props.runtime)!==runtime||toRaw(props.binding)!==binding||view.currentRow!==row||nodeSelectionVersion!==selectionVersion)throw Error('节点引用已失效')
  binding.assertCurrent();assertRow()
 }
 const actions=Object.entries(payload['data']).flatMap(([name,value])=>isRecord(value)&&value['type']==='fact'
  &&typeof value['factId']==='string'&&validateContentReference(value).length===0?[{label:`读取事实：${name}`,read:()=>readReference('事实',assertOrigin,async assertSelected=>{
   const result=await binding.readFixedFact({factId:String(value['factId'])},assertSelected)
   return {...result,key:result.factDataViewKey}
  })}]:[])
 const manifest=runtime.resolveView(binding.snapshot.dataViewKey)?.rows[0]?.['manifest']
 const pins=isRecord(manifest)?manifest['requirementPins']:null
 if(Array.isArray(pins))for(const pin of pins){
  if(!isRecord(pin)||typeof pin['chapterId']!=='string'||pin['chapterId']!==row['nodeId']||
   typeof pin['lineageId']!=='string'||typeof pin['version']!=='string')continue
  const {chapterId,lineageId,version}=pin
  actions.push({label:`读取要求：${lineageId} / ${version}`,read:()=>readReference('要求',assertOrigin,async assertSelected=>{
   const result=await binding.readFixedRequirement({chapterId,lineageId,version},assertSelected)
   return {...result,key:result.requirementDataViewKey}
  })})
 }
 return actions
})
const referenceState=computed(()=>{
 revision.value
 try{
  if(!active||state.value.error||!referenceResult.value)return null
  referenceResult.value.assertSelected();referenceResult.value.assertCurrent()
  const {key,kind,sourceDataViewKey}=referenceResult.value
  const target=readFormTarget(key)
  if(!target)return null
  const source=sourceDataViewKey?readFormTarget(sourceDataViewKey):undefined
  return {...target,source,title:`固定${kind}原记录`,fields:kind==='事实'?factFields:requirementFields}
 }catch{return null}
})
function readFormTarget(key:DataViewKey){
 const view=toRaw(props.runtime).resolveView(key),row=view?.rows[0],rowId=row?view?.getPkKey(row):undefined
 return rowId===undefined?undefined:{key,rowId}
}
const referenceFailureMessages=new Map([
 ['CONTENT_TENDER_RECORD_UNAVAILABLE','固定版本的招标来源无法读取或未通过核定，请核对原核定记录。'],
 ['BASELINE_TENDER_RECORD_MISSING','编制基线缺少对应版本的招标来源，请核对基线。'],
 ['BASELINE_REQUIREMENT_MEMBER_MISSING','该要求版本未纳入编制基线，请核对章节挂接。'],
])
async function readReference(kind:ReferenceKind,assertOrigin:()=>void,
 read:(assertSelected:()=>void)=>Promise<ReferenceResult>):Promise<void>{
 if(referenceLoading.value)return
 try{assertOrigin()}catch{return}
 const binding=toRaw(props.binding),runtime=toRaw(props.runtime),key=state.value.nodesKey,view=key?runtime.resolveView(key):undefined,row=view?.currentRow
 if(!view||!row)return
 const assertRow=view.captureReadRow(row,['id','nodeId','payload'])
 const assertSelected=()=>{
  assertOrigin()
  if(!active||toRaw(props.binding)!==binding||toRaw(props.runtime)!==runtime||view.currentRow!==row)throw Error('节点读取上下文已变化')
  binding.assertCurrent();assertRow()
 }
 referenceLoading.value=true;referenceFailure.value=undefined;referenceResult.value=undefined
 try{
  assertSelected()
  const result=await read(assertSelected);assertSelected();result.assertCurrent()
  referenceResult.value={kind,...result,assertSelected}
 }catch(cause){
  if(active&&toRaw(props.binding)===binding&&toRaw(props.runtime)===runtime){
   const message=cause instanceof Error?cause.message:String(cause)
   referenceFailure.value={title:`${kind}读取失败`,message:referenceFailureMessages.get(message)??message,assertSelected}
  }
 }
 finally{referenceLoading.value=false}
}
const state=computed<{revisionKey?:DataViewKey;revisionRowId?:string|number;nodesKey?:DataViewKey;selectedNode?:boolean;error:string}>(()=>{
 revision.value
 try{
  const binding=toRaw(props.binding),runtime=toRaw(props.runtime)
  binding.assertCurrent()
  const keys=[binding.revisions.candidateDataViewKey,binding.snapshot.dataViewKey,...(binding.nodes.dataViewKey?[binding.nodes.dataViewKey]:[])]
  if(keys.some(key=>!runtime.resolveView(key)||runtime.resolveView(key)!==binding.runtime.resolveView(key)))throw Error('候选运行实例不匹配')
  const candidate=runtime.resolveView(binding.revisions.candidateDataViewKey),row=candidate?.rows[0]
  const revisionRowId=row?candidate?.getPkKey(row):undefined
  if(revisionRowId===undefined)throw Error('候选修订身份不可用')
  return {revisionKey:binding.revisions.candidateDataViewKey,revisionRowId,
   ...(binding.nodes.dataViewKey?{nodesKey:binding.nodes.dataViewKey,selectedNode:runtime.resolveView(binding.nodes.dataViewKey)?.currentRow!==null}:{}),error:''}
 }catch(cause){
  const message=cause instanceof Error?cause.message:String(cause)
  return {error:message==='候选运行实例不匹配'?message:'候选读取已失效，请重新读取'}
 }
})
const nodeTextAction=computed(()=>{
 revision.value
 const binding=toRaw(props.binding),runtime=toRaw(props.runtime),key=state.value.nodesKey
 if(!key||!binding.revisions.headDataViewKey)return undefined
 const view=runtime.resolveView(key),selected=view?.currentRow,payload=selected?.['payload'],nodeId=selected?.['nodeId']
 if(!view||!selected||typeof nodeId!=='string'||!isRecord(payload)||!supportsContentTextValue(payload['type'])||typeof payload['value']!=='string')return undefined
 const selectionVersion=nodeSelectionVersion,assertRow=view.captureReadRow(selected,['id','nodeId','payload'])
 const assertSelected=()=>{
  if(!active||toRaw(props.runtime)!==runtime||toRaw(props.binding)!==binding||nodeSelectionVersion!==selectionVersion||view.currentRow!==selected)
   throw Error('节点原文已失效')
  binding.assertCurrent();assertRow()
 }
 return async()=>{
  if(nodeTextLoading.value)return
  try{assertSelected()}catch{return}
  nodeTextLoading.value=true;nodeText.value=undefined;textSelections.value={};textPreview.value=undefined
  try{
   const versions=await binding.readPreviewVersions(assertSelected)
   const headKey=versions.head?.nodes.dataViewKey,headView=headKey?runtime.resolveView(headKey):undefined
   const headRow=headView?.rows.find(member=>member['nodeId']===nodeId)
   const headPayload=headRow?.['payload']
   const candidateId=view.getPkKey(selected),headId=headRow?headView?.getPkKey(headRow):undefined
   versions.assertCurrent()
   if(candidateId===undefined||!headKey||headId===undefined)throw Error('当前稿没有同一节点的原文')
   if(!isRecord(headPayload)||headPayload['type']!==payload['type']||typeof headPayload['value']!=='string')
    throw Error('当前稿的节点类型或正文与候选节点不匹配')
   const select=(side:TextSide)=>(offsets:TextOffsets)=>{
    if(nodeText.value?.assertCurrent!==versions.assertCurrent)return
    try{versions.assertCurrent()}catch{return}
    const previous=textSelections.value[side]
    if(previous?.start===offsets.start&&previous.end===offsets.end)return
    textSelections.value={...textSelections.value,[side]:offsets};textPreview.value=undefined
   }
   nodeText.value={
    candidate:{key,rowId:candidateId,fields:nodeTextFields('候选稿原文',select('candidate'))},
    head:{key:headKey,rowId:headId,fields:nodeTextFields('当前稿原文',select('head'))},
    assertCurrent:versions.assertCurrent,
    previewChange:async(operation,target,source)=>{
     const targetCoordinates={nodeId,path:'/value',...target}
     if(operation!=='delete'&&!source)throw Error('请选择候选稿片段')
     const result=await versions.previewNodeTextChange(operation==='delete'?{operation,target:targetCoordinates}:
      {operation,target:targetCoordinates,source:{nodeId,path:'/value',...source!}})
     const patch=result.textPreview.patches[0]
     if(!patch)throw Error('没有可显示的句段预演')
     return {before:patch.before,after:patch.after,scopeCheckPassed:result.nodeScopePreview.scopeCheckPassed,assertCurrent:result.assertCurrent}
    },
   }
  }catch(cause){
   if(active&&toRaw(props.binding)===binding&&toRaw(props.runtime)===runtime)
    nodeText.value={error:cause instanceof Error?cause.message:String(cause),assertCurrent:assertSelected}
  }finally{nodeTextLoading.value=false}
 }
})
async function compareVersions(declaredAddedNodeIds:readonly string[]=[]):Promise<void>{
 if(comparisonLoading.value||state.value.error)return
 const binding=toRaw(props.binding),runtime=toRaw(props.runtime)
 const isCurrent=()=>active&&toRaw(props.runtime)===runtime&&toRaw(props.binding)===binding
 const assertCurrent=()=>{if(!isCurrent())throw Error('候选比对上下文已变化')}
 comparisonLoading.value=true;comparisonError.value='';comparison.value=undefined
 try{
  const result=await binding.previewScope({declaredAddedNodeIds},assertCurrent)
  result.assertCurrent()
  comparison.value=result
 }catch(cause){
  if(isCurrent())comparisonError.value=cause instanceof Error?cause.message:String(cause)
 }finally{comparisonLoading.value=false}
}
watch(()=>[props.runtime,props.binding] as const,()=>{
 referenceResult.value=undefined;referenceFailure.value=undefined
 comparison.value=undefined;comparisonError.value=''
 nodeText.value=undefined
 textSelections.value={};textPreview.value=undefined
 unsubscribe?.();unsubscribe=undefined;sparkRemove(PAGE_RUNTIME)
 const runtime=toRaw(props.runtime)
 sparkProvide(PAGE_RUNTIME,runtime)
 const view=runtime.resolveView(props.binding.revisions.candidateDataViewKey)
 const nodesKey=props.binding.nodes.dataViewKey,nodes=nodesKey?runtime.resolveView(nodesKey):undefined
 const changed=()=>{revision.value++}
 unsubscribe=view?.dataSet?.onAnyViewChange({currentRowChanged:(tableName,viewId)=>{
  if(nodes&&view.dataSet?.getView(tableName,viewId)===nodes)nodeSelectionVersion++
  changed()
 },rowsChanged:changed,editingChanged:changed,requestStateChanged:changed,configChanged:changed,mutatingChanged:changed})
 revision.value++
},{immediate:true})
onBeforeUnmount(()=>{active=false;unsubscribe?.();sparkRemove(PAGE_RUNTIME)})
</script>

<style scoped>
.preview-original-text :deep(.renderer-section-status) {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
