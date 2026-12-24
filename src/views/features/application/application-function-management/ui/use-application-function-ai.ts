import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/application-function-management/ui/use-application-function-ai
 * 职责：协调项目蓝图的 AI 生成、预览与确认，候选、表单预览及逐项结果仅存于当前工作区的命名视图。
 * 边界：AI 草稿须经严格协议校验，候选身份、保存回执与未知结果续办归 BlueprintWorkspaceDataView。
 * AI用途：取消或切换节点与上下文后丢弃迟到结果，结果未知时只按原候选身份核验，不能重新生成节点。
 */
import {computed, onScopeDispose, ref, shallowRef, watch, type Ref} from 'vue'
import {buildDataViewKey, ensureDataSetStaticInputTable, type DataRow, type DataSet, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import type {BlueprintModuleCreateCandidate, BlueprintModuleCommand} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type {BlueprintTreeContext} from './use-application-function-page'
import {
  BLUEPRINT_AI_FORM_LABELS, BLUEPRINT_AI_REJECTED, blueprintAiDraftFields, blueprintConTypeToAiKind, buildBlueprintFormAiPrompt,
  buildBlueprintTreeAiPrompt, parseBlueprintAiForm, parseBlueprintAiRows, readBlueprintCurrentText, type BlueprintAiDraft,
} from './application-function-page-contract'

type TreeAiPreviewMeta = Readonly<{kind:'tree'; requirement:string; requirementRevision:number; candidateIds:readonly string[]; contextKey:string; parentNodeId:string|null; parentLabel:string; sourceCurrent:()=>boolean; renewQuery:()=>void}>
type FormAiPreviewMeta = Readonly<{kind:'form'; contextKey:string; nodeId:string; sourceCurrent:()=>boolean; candidatesCurrent:(view:DataView)=>boolean}>
type AiViewResource = Readonly<{
  context:BlueprintTreeContext
  dataSet:DataSet
  candidateTableName:string
  resultTableName:string
  candidate:DataView
  result:DataView
  candidateViewKey:DataViewKey
  resultViewKey:DataViewKey
}>
type ResultStatus='已拒绝'|'待写入'|'写入中'|'已写入'|'失败'|'结果未知'|'待回读'

const textColumn = (field:string,label:string,minWidth:number):SparkNode =>
  ({type:'r-text',props:{field,label,readonly:true,minWidth,sortable:false,showOverflowTooltip:true}})
export const BLUEPRINT_AI_RESULT_COLUMNS:readonly SparkNode[]=Object.freeze([
  textColumn('candidateOrder','序号',70),textColumn('candidateLabel','AI 建议标识',160),textColumn('submittedLabel','提交标识',160),textColumn('status','进度',100),
  textColumn('message','说明',360),
])

/** 页面向 AI 流程提供的上下文与正式 owner 入口。 */
export type ApplicationFunctionAiInput = Readonly<{
  /** 提供本次读取与编辑所需的蓝图树上下文。 */
  context:()=>BlueprintTreeContext|undefined
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId:Readonly<Ref<string>>
  /** 检查异步操作所属的页面调用是否仍然有效。 */
  isLive:(context:BlueprintTreeContext,nodeId:string)=>boolean
  /** 显示本次编辑的应用名称。 */
  applicationLabel:()=>string
  /** 建立当前任务所需的执行器。 */
  createRunner:(context:BlueprintTreeContext)=>Readonly<{run:(message:string,signal?:AbortSignal)=>Promise<string>}>
  /** 提交精确候选 DataView 行构成的证明，并返回确认后的正式节点 ID。 */
  createNode:(candidate:BlueprintModuleCommand)=>Promise<string>
  /** 展开选定节点的下级内容。 */
  expand:(nodeId:string)=>void
  /** 通知外部工作区当前编辑已变化。 */
  notifyChanged:()=>void
  /** 读取本次命令的实际输入。 */
  readInput:(field:string)=>string
  /** 清除当前工具的临时输入。 */
  resetInput:(field:string)=>void
  /** 最近一次处理失败的原因。 */
  error:Ref<string>
  /** 向工作区展示本次处理结果。 */
  notice:Ref<string>
}>

function appendCandidate(view:DataView,candidate:Readonly<Record<string,unknown>>):void{view.appendRow({...candidate})}

function readCandidateDraft(row:DataRow):BlueprintAiDraft{
  const draft={
    navigationTitle:row['navigationTitle'],
    capabilityName:row['capabilityName'],
    description:row['description'],
    kind:row['kind'],
    deliveryStatus:row['deliveryStatus'],
  }
  return parseBlueprintAiForm(JSON.stringify(draft))
}

function readTreeCandidate(row:DataRow,parentNodeId:string|null):BlueprintModuleCreateCandidate{
  const candidateId=String(row['candidateId']??'')
  const rowParent=String(row['parentNodeId']??'').trim()
  const expectedParent=parentNodeId??''
  if(rowParent!==expectedParent)throw new Error('蓝图 AI 候选 DataView 行的父节点与当前预览不一致')
  return {candidateId,parentNodeId:rowParent||null,fields:blueprintAiDraftFields(readCandidateDraft(row))}
}

export function useApplicationFunctionAi(input:ApplicationFunctionAiInput){
  const treeAiOpen=ref(false)
  const treeAiRequirement=computed(()=>input.readInput('requirement'))
  // 只跟踪本次需求的实际变化。改回相同文本也不能复用旧草案的确认依据。
  let requirementRevision=0
  watch(treeAiRequirement,()=>{
    requirementRevision++
    if(pendingCandidateId.value)receiptOnly.value=true
  },{flush:'sync'})
  const treeAiPreview=shallowRef<TreeAiPreviewMeta>()
  const formAiPreview=shallowRef<FormAiPreviewMeta>()
  const retainedFields=ref(new Set<keyof BlueprintAiDraft>())
  function toggleFormField(field:keyof BlueprintAiDraft):void{
    if(!formAiPreview.value)return
    if(!retainedFields.value.delete(field))retainedFields.value.add(field)
  }
  const treeAiConfirming=ref(false)
  const aiGenerating=ref(false)
  const aiCandidateViewKey=ref<DataViewKey | undefined>()
  const aiResultViewKey=ref<DataViewKey | undefined>()
  const viewRevision=ref(0)
  let revision=0
  let controller:AbortController|undefined
  let resources:AiViewResource|undefined

  const treeAiCandidateRows=computed(()=>{void viewRevision.value;return treeAiPreview.value?resources?.candidate.rows??[]:[]})
  const formAiPreviewItems=computed(()=>{void viewRevision.value;return formAiPreview.value?resources?.candidate.rows??[]:[]})
  // 按原顺序跳过拒绝项，只有 owner 返回原候选键才计入已确认。
  // 按候选顺序保留本批实际发出的值，已写入项不再从可变编辑行重建。
  const submitted:BlueprintAiDraft[]=[]
  const confirmedIds=ref(new Set<string>())
  const rejectedIds=ref(new Set<string>())
  const pendingCandidateId=ref<string>()
  let suspended:TreeAiPreviewMeta|undefined
  const receiptOnly=ref(false)
  const treeAiCreated=computed(()=>confirmedIds.value.size)
  const nextCandidate=computed(()=>treeAiPreview.value?.candidateIds.find(id=>!confirmedIds.value.has(id)&&!rejectedIds.value.has(id)))

  function toggleCandidate(id:string):void{
    const preview=treeAiPreview.value
    if(!preview||!preview.candidateIds.includes(id)||treeAiConfirming.value||pendingCandidateId.value
      ||receiptOnly.value||confirmedIds.value.has(id))return
    if(rejectedIds.value.delete(id))setResult(id,'待写入')
    else{
      rejectedIds.value.add(id)
      setResult(id,'已拒绝','本次不写入')
    }
  }

  const refreshReview=()=>{viewRevision.value++}
  // 候选原行保留 AI 建议。编辑按候选键读取，原次核验和已写入项只比较当时提交的值。
  const treeAiChanges=computed(()=>{
    void viewRevision.value
    const view=resources?.candidate
    if(!view||!treeAiPreview.value)return []
    return treeAiPreview.value.candidateIds.map((id,index)=>{
      const row=view.rows[index]
      if(row?.['candidateId']!==id)return []
      const locked=confirmedIds.value.has(id)||pendingCandidateId.value===id
      const draft=locked?submitted[index]:view.getEditingRow(id)
      if(!draft)return []
      return BLUEPRINT_AI_FORM_LABELS.flatMap(([field,label])=>{
        const before=String(row[field]??''),after=String(draft[field]??'')
        return before===after?[]:[{field,label,before,after}]
      })
    })
  })

  function nodeLabel(context:BlueprintTreeContext,nodeId:string):string{
    const owner=context.owner
    if(owner.nodeId!==nodeId)return nodeId
    return readBlueprintCurrentText(owner,'FunName')||readBlueprintCurrentText(owner,'name')||nodeId
  }

  function clearViews():void{
    suspended=undefined
    receiptOnly.value=false
    submitted.length=0
    confirmedIds.value.clear()
    rejectedIds.value.clear()
    retainedFields.value.clear()
    pendingCandidateId.value=undefined
    const current=resources
    if(!current)return
    if(!current.candidate.destroyed&&current.context.owner.dataSet.getView(current.candidateTableName,'default')===current.candidate){
      current.candidate.discardEditingRows()
      current.candidate.replaceRows([])
    }
    if(!current.result.destroyed&&current.context.owner.dataSet.getView(current.resultTableName,'default')===current.result)current.result.replaceRows([])
    viewRevision.value++
  }

  function invalidate():void{
    revision++
    controller?.abort()
    controller=undefined
    aiGenerating.value=false
    clearViews()
    treeAiPreview.value=undefined
    formAiPreview.value=undefined
  }

  /** 作废请求与全部预览；确认写入中的候选在当前 owner 请求完成后停止。 */
  function resetAi():void{invalidate();treeAiOpen.value=false}

  function cancelAi():void{
    if(suspended)return
    if(treeAiPreview.value&&(treeAiConfirming.value||pendingCandidateId.value)){
      suspended=treeAiPreview.value
      receiptOnly.value=true
      treeAiPreview.value=undefined
      return
    }
    resetAi()
  }

  function releaseResources():void{
    const current=resources
    resources=undefined
    aiCandidateViewKey.value=undefined
    aiResultViewKey.value=undefined
    if(!current)return
    current.candidate.events.off('editingFieldChanged',refreshReview)
    current.candidate.events.off('editingDiscarded',refreshReview)
    if(!current.dataSet.destroyed){
      if(current.dataSet.getView(current.candidateTableName,'default')===current.candidate)current.dataSet.removeTable(current.candidateTableName)
      if(current.dataSet.getView(current.resultTableName,'default')===current.result)current.dataSet.removeTable(current.resultTableName)
    }
  }

  function mountResources(context:BlueprintTreeContext):void{
    const dataSet=context.owner.dataSet
    const suffix=crypto.randomUUID().replaceAll('-','')
    const candidateTableName=`BlueprintAiCandidate${suffix}`
    const resultTableName=`BlueprintAiResult${suffix}`
    for(const tableName of [candidateTableName,resultTableName])if(dataSet.getTable(tableName))throw new Error('蓝图 AI 临时视图名称冲突')
    ensureDataSetStaticInputTable(dataSet,candidateTableName,[
      {name:'candidateId',primary:true},{name:'candidateOrder',type:'number'},{name:'candidateLabel'},{name:'navigationTitle'},
      {name:'capabilityName'},{name:'description'},{name:'kind'},{name:'deliveryStatus'},{name:'parentNodeId'},
      {name:'field'},{name:'label'},{name:'originalValue'},{name:'suggestedValue'},{name:'value'},
    ])
    ensureDataSetStaticInputTable(dataSet,resultTableName,[
      {name:'candidateId',primary:true},{name:'candidateOrder',type:'number'},{name:'candidateLabel'},{name:'submittedLabel'},{name:'status'},{name:'message'},
    ])
    const candidate=dataSet.getView(candidateTableName,'default')
    const result=dataSet.getView(resultTableName,'default')
    if(!candidate||!result)throw new Error('蓝图 AI 候选或结果 DataView 未装配')
    const candidateViewKey=buildDataViewKey(candidateTableName,'default',dataSet.scenarioId)
    const resultViewKey=buildDataViewKey(resultTableName,'default',dataSet.scenarioId)
    if(context.runtime.resolveView(candidateViewKey)!==candidate||context.runtime.resolveView(resultViewKey)!==result)throw new Error('蓝图 AI 临时 DataView 不属于当前运行时')
    resources={context,dataSet,candidateTableName,resultTableName,candidate,result,candidateViewKey,resultViewKey}
    candidate.events.on('editingFieldChanged',refreshReview)
    candidate.events.on('editingDiscarded',refreshReview)
    aiCandidateViewKey.value=candidateViewKey
    aiResultViewKey.value=resultViewKey
    viewRevision.value++
  }

  watch(()=>input.context()?.key,()=>{
    invalidate()
    releaseResources()
    const context=input.context()
    if(!context)return
    try{mountResources(context)}
    catch(cause){input.error.value=cause instanceof Error?cause.message:String(cause)}
  },{immediate:true,flush:'sync'})

  async function generate(context:BlueprintTreeContext,nodeId:string,prompt:string):Promise<string|undefined>{
    if(treeAiConfirming.value||pendingCandidateId.value){
      input.error.value='请先核验原 AI 候选，再生成新草案'
      return undefined
    }
    invalidate()
    const request=revision
    const current=new AbortController()
    controller=current
    aiGenerating.value=true
    try{
      const text=await input.createRunner(context).run(prompt,current.signal)
      return request===revision&&input.isLive(context,nodeId)?text:undefined
    }catch(cause){
      if(request===revision&&input.isLive(context,nodeId))input.error.value=`AI生成失败：${toErrorMessage(cause)}`
      return undefined
    }finally{
      if(request===revision){aiGenerating.value=false;controller=undefined}
    }
  }

  function openTreeAi():void{
    if(!input.context()||treeAiConfirming.value)return
    if(suspended){
      treeAiPreview.value=suspended
      suspended=undefined
      return
    }
    if(pendingCandidateId.value)return
    resetAi()
    input.resetInput('requirement')
    treeAiOpen.value=true
  }

  async function generateTreeAi():Promise<void>{
    const context=input.context()
    const requirement=treeAiRequirement.value
    const originalRevision=requirementRevision
    if(!context||!requirement.trim()||aiGenerating.value)return
    const nodeId=input.selectedNodeId.value
    const parentLabel=nodeId?nodeLabel(context,nodeId):''
    let prompt:string
    const applicationLabel=input.applicationLabel()
    let assertRead:()=>void
    const renewQuery=()=>{assertRead=context.owner.view.captureReadResult()}
    const sourceCurrent=():boolean=>{
      try{
        assertRead()
        return input.context()?.owner===context.owner&&input.applicationLabel()===applicationLabel
          &&requirementRevision===originalRevision&&input.readInput('requirement')===requirement&&(!nodeId||nodeLabel(context,nodeId)===parentLabel)
      }catch{return false}
    }
    try{
      renewQuery()
      prompt=buildBlueprintTreeAiPrompt({applicationLabel,parentLabel,requirement})
    }
    catch(cause){input.error.value=toErrorMessage(cause);return}
    const text=await generate(context,nodeId,prompt)
    if(text===undefined)return
    try{
      if(!sourceCurrent()){
        input.error.value='需求或父节点已变化，请重新生成蓝图草案'
        return
      }
      const parsed=parseBlueprintAiRows(text)
      const current=resources
      if(current?.context.key!==context.key)throw new Error('AI 候选 DataView 已失效')
      current.candidate.replaceRows([])
      current.result.replaceRows([])
      current.candidate.commitMode='staged'
      const candidateIds:string[]=[]
      for(const [index,draft] of parsed.entries()){
        const candidateId=context.owner.createModuleCandidateId()
        candidateIds.push(candidateId)
        appendCandidate(current.candidate,{candidateId,candidateOrder:index+1,candidateLabel:draft.capabilityName,
          ...draft,parentNodeId:nodeId})
        appendCandidate(current.result,{candidateId,candidateOrder:index+1,candidateLabel:draft.capabilityName,
          status:'待写入',message:''})
      }
      treeAiPreview.value={kind:'tree',requirement,requirementRevision:originalRevision,candidateIds:Object.freeze(candidateIds),contextKey:context.key,parentNodeId:nodeId||null,
        parentLabel:parentLabel||applicationLabel||'应用根层',sourceCurrent,renewQuery}
      treeAiOpen.value=false
      viewRevision.value++
      input.error.value=''
    }catch(cause){
      clearViews()
      treeAiPreview.value=undefined
      input.error.value=`${BLUEPRINT_AI_REJECTED}：${toErrorMessage(cause)}`
    }
  }

  function setResult(candidateId:string,status:ResultStatus,message=''):void{
    if(resources?.result.updateRowById(candidateId,{status,message})===true)viewRevision.value++
  }

  /** 逐项沿原候选确认；失败项保留在结果 DataView，再次确认只续办该身份。 */
  async function confirmTreeAi():Promise<void>{
    const preview=treeAiPreview.value
    const context=input.context()
    const current=resources
    if(!preview||!context||!current||treeAiConfirming.value)return
    if(current.context.key!==context.key||context.key!==preview.contextKey||(input.selectedNodeId.value||null)!==preview.parentNodeId){
      resetAi()
      input.error.value='蓝图上下文或选中节点已变化，AI 草案未写入'
      return
    }
    const request=revision
    treeAiConfirming.value=true
    try{
      const ids=preview.candidateIds
      const matchesBatch=()=>[current.candidate,current.result].every(view=>view.rows.length===ids.length
        &&ids.every((id,index)=>id.length>0&&view.rows[index]?.['candidateId']===id))
      if(pendingCandidateId.value&&(preview.requirementRevision!==requirementRevision||!matchesBatch()))receiptOnly.value=true
      if(receiptOnly.value){
        const candidateId=pendingCandidateId.value
        if(!candidateId||!input.isLive(context,preview.parentNodeId??''))return
        try{
          const id=await input.createNode({verifyOnly:true,candidateId,parentNodeId:preview.parentNodeId})
          if(request!==revision)return
          if(id!==candidateId)throw new Error('核验结果与原候选身份不符')
          resetAi()
          if(preview.requirementRevision!==requirementRevision)treeAiOpen.value=true
          input.notice.value='原候选已确认，剩余节点未提交'
          input.error.value=''
        }catch(cause){
          if(request===revision)input.error.value=toErrorMessage(cause)
        }
        return
      }
      if(!matchesBatch()||new Set(ids).size!==ids.length){
        input.error.value='蓝图候选与结果行不完整或顺序已变化，请重新核对'
        return
      }
      const acceptedCount=ids.length-rejectedIds.value.size
      // 确认前允许编辑。异步保存期间的修改须由用户再次确认。
      const readRow=(row:DataRow)=>current.candidate.getEditingRow(String(row['candidateId']))??row
      const confirmed=current.candidate.rows.map(row=>({...readRow(row)}))
      const validateBatch=()=>{
        try{
          const rows=confirmed.flatMap((row,index)=>{
            const id=ids[index]
            if(!id||row['candidateId']!==id)throw new Error('候选身份已变化，请重新核对')
            if(rejectedIds.value.has(id))return []
            return [confirmedIds.value.has(id)?submitted[index]:readCandidateDraft(row)]
          })
          parseBlueprintAiRows(JSON.stringify({rows}))
          return true
        }catch(cause){
          input.error.value=toErrorMessage(cause)
          return false
        }
      }
      let validated=false
      for(const [index,candidate] of confirmed.entries()){
        const candidateId=ids[index]
        const progress=current.result.rows[index]
        if(!candidateId||!progress||!matchesBatch()){
          input.error.value='蓝图候选或结果行已变化，请重新核对'
          return
        }
        if(rejectedIds.value.has(candidateId))continue
        if(confirmedIds.value.has(candidateId)){
          if(progress['status']!=='已写入')setResult(candidateId,'已写入',`正式节点 ${candidateId}`)
          continue
        }
        // 已发但未知的原次仍交给 owner 核验，后续新写入必须重新核对生成依据。
        const verifying=pendingCandidateId.value===candidateId&&(context.owner.hasUnconfirmedSave
          ||context.owner.hasPendingRootCreate||context.owner.hasPendingChildCreate)
        if(!verifying&&!preview.sourceCurrent()){
          input.error.value=`蓝图查询、需求或父节点已变化，已写入 ${treeAiCreated.value} 项，请重新生成剩余草案`
          return
        }
        if(!verifying&&!validated){
          if(!validateBatch())return
          validated=true
        }
        try{
          const proof=readTreeCandidate(candidate,preview.parentNodeId)
          const live=current.candidate.rows[index]
          if(!live||proof.candidateId!==candidateId||JSON.stringify(readTreeCandidate(readRow(live),preview.parentNodeId))!==JSON.stringify(proof)){
            throw new Error('蓝图候选已修改，请重新确认')
          }
          // 只在发起新提交时更新显示标识。核验原次不得借用当前草案的名称。
          if(pendingCandidateId.value===candidateId)setResult(candidateId,context.owner.rootReadbackPending?'待回读':'结果未知','正在核验原提交')
          else{
            submitted[index]=readCandidateDraft(candidate)
            if(current.result.updateRowById(candidateId,{submittedLabel:proof.fields['name'],status:'写入中',message:''}))viewRevision.value++
          }
          const nodeId=await input.createNode(proof)
          if(request!==revision)return
          if(nodeId!==candidateId)throw new Error('正式节点与原候选身份不一致')
          pendingCandidateId.value=undefined
          confirmedIds.value.add(candidateId)
          setResult(candidateId,'已写入',`正式节点 ${nodeId}`)
        }catch(cause){
          if(request!==revision)return
          const unknown=context.owner.hasUnconfirmedSave||context.owner.hasPendingRootCreate||context.owner.hasPendingChildCreate
          if(suspended===preview&&!unknown){
            resetAi()
            input.error.value=toErrorMessage(cause)
            return
          }
          pendingCandidateId.value=unknown?candidateId:undefined
          if(unknown&&preview.requirementRevision!==requirementRevision)receiptOnly.value=true
          if(context.owner.rootReadbackPending){
            setResult(candidateId,'待回读',toErrorMessage(cause))
            input.error.value=`AI 草案第 ${candidate['candidateOrder']} 项已保存，回读未完成。请再次确认以重读原候选。${toErrorMessage(cause)}`
            return
          }
          setResult(candidateId,unknown?'结果未知':'失败',toErrorMessage(cause))
          input.error.value=unknown
            ?`AI 草案已写入 ${treeAiCreated.value}/${acceptedCount} 个节点，第 ${candidate['candidateOrder']} 项结果未知：${toErrorMessage(cause)}；请再次确认核验原候选`
            :`AI 草案已写入 ${treeAiCreated.value}/${acceptedCount} 个节点，其余未写入：${toErrorMessage(cause)}；可再次确认继续`
          return
        }
        if(suspended===preview){
          resetAi()
          input.notice.value='原候选已确认，剩余节点未提交'
          input.error.value=''
          return
        }
        if(!input.isLive(context,preview.parentNodeId??'')){
          input.error.value=`蓝图上下文已变化，AI 草案已写入 ${treeAiCreated.value}/${acceptedCount} 个节点后停止`
          return
        }
        // 创建成功后 owner 会重读蓝图。只更新查询凭据，保留原需求和父节点依据。
        if(treeAiCreated.value<acceptedCount){
          try{preview.renewQuery()}catch{input.error.value='蓝图查询已失效，请重新生成剩余草案';return}
        }
      }
      if(!matchesBatch()||treeAiCreated.value!==acceptedCount){
        input.error.value='蓝图候选写入结果不完整，请核对原提交'
        return
      }
      if(acceptedCount && preview.parentNodeId!==null)input.expand(preview.parentNodeId)
      const rejected=rejectedIds.value.size?`，已拒绝 ${rejectedIds.value.size} 项`:''
      input.notice.value=`已写入 ${acceptedCount} 个下一级蓝图节点${rejected}`
      input.error.value=''
      clearViews()
      treeAiPreview.value=undefined
    }finally{treeAiConfirming.value=false}
  }

  async function generateFormAi():Promise<void>{
    const context=input.context()
    const nodeId=input.selectedNodeId.value
    if(!context||!nodeId||aiGenerating.value)return
    const owner=context.owner
    const read=(field:string)=>readBlueprintCurrentText(owner,field)
    const sourceRow=owner.view.currentRow
    const sourceFields=['FunName','name','conType','status','memo']
    const source=sourceFields.map(field=>read(field))
    const applicationLabel=input.applicationLabel()
    let assertRead:()=>void
    try{assertRead=owner.view.captureReadResult()}
    catch{input.error.value='蓝图查询已失效，请重新读取';return}
    // 候选行允许人工修改；只复核生成所依据的原查询与表单输入。
    const sourceCurrent=():boolean=>{
      try{
        assertRead()
        return !!sourceRow&&input.context()?.owner===owner&&owner.view.currentRow===sourceRow
          &&input.applicationLabel()===applicationLabel&&sourceFields.every((field,index)=>read(field)===source[index])
      }catch{return false}
    }
    const original:BlueprintAiDraft={
      navigationTitle:read('FunName'),capabilityName:read('name'),kind:blueprintConTypeToAiKind(read('conType')),
      deliveryStatus:read('status'),description:read('memo'),
    }
    const prompt=buildBlueprintFormAiPrompt({applicationLabel,nodeLabel:nodeLabel(context,nodeId),current:original})
    const text=await generate(context,nodeId,prompt)
    if(text===undefined)return
    try{
      if(!sourceCurrent()){input.error.value='蓝图表单已变化，请重新生成候选';return}
      const draft=parseBlueprintAiForm(text)
      const current=resources
      if(current?.context.key!==context.key)throw new Error('AI 回填 DataView 已失效')
      current.candidate.replaceRows([])
      current.result.replaceRows([])
      current.candidate.commitMode='staged'
      for(const [index,[field,label]] of BLUEPRINT_AI_FORM_LABELS.entries()){
        appendCandidate(current.candidate,{candidateId:`FORM:${nodeId}:${field}`,candidateOrder:index+1,candidateLabel:label,
          field,label,originalValue:original[field],suggestedValue:draft[field],value:draft[field]})
      }
      retainedFields.value.clear()
      // 审查只允许调整拟采用值，按字段身份和对照值核验，允许按键更新产生新行对象。
      const candidateView=current.candidate
      const candidatesCurrent=(view:DataView)=>view===candidateView&&view.rows.length===BLUEPRINT_AI_FORM_LABELS.length&&
        BLUEPRINT_AI_FORM_LABELS.every(([field,label],index)=>{
          const row=view.rows.find(item=>item['field']===field)
          const id=`FORM:${nodeId}:${field}`
          if(!row)return false
          const matches=(item:DataRow)=>item['field']===field&&item['candidateId']===id&&
            item['candidateOrder']===index+1&&item['candidateLabel']===label&&item['label']===label&&
            item['originalValue']===original[field]&&item['suggestedValue']===draft[field]
          return matches(row)&&matches(view.getEditingRow(id)??row)
        })
      formAiPreview.value={kind:'form',contextKey:context.key,nodeId,sourceCurrent,candidatesCurrent}
      viewRevision.value++
      input.error.value=''
    }catch(cause){
      clearViews()
      formAiPreview.value=undefined
      input.error.value=`${BLUEPRINT_AI_REJECTED}：${toErrorMessage(cause)}`
    }
  }

  /** 字段通知可同步触发其他编辑。只恢复仍为本次写入值的字段，不撤整行。 */
  function applyFormFields(context:BlueprintTreeContext,preview:FormAiPreviewMeta,fields:Array<[string,string]>):void{
    const {owner}=context
    const view=owner.view,row=view.currentRow
    const key=row&&view.getPkKey(row)
    if(key===null||key===undefined||String(key)!==preview.nodeId||!preview.sourceCurrent())throw new Error('原表单已变化')
    const assertRead=view.captureReadResult()
    const original=view.getEditingRow(key)
    if(!original)throw new Error('原表单行不可用')
    const expected=new Map(fields.map(([field])=>[field,original[field]]))
    const verify=()=>{
      assertRead()
      const live=view.getEditingRow(key)
      if(!input.isLive(context,preview.nodeId)||view.currentRow!==row||!live
        ||fields.some(([field])=>!Object.is(live[field],expected.get(field))))throw new Error('回填期间表单已变化')
    }
    const edits:Array<{field:string;value:string;checkpoint:ReturnType<DataView['createEditingCheckpoint']>}>=[]
    try{
      verify()
      for(const [field,value] of fields){
        const checkpoint=view.createEditingCheckpoint(key,[field])
        edits.push({field,value,checkpoint})
        expected.set(field,value)
        owner.update(field,value)
        verify()
      }
    }catch(cause){
      const failures:string[]=[]
      for(const {field,value,checkpoint} of edits.reverse()){
        try{
          if(Object.is(view.getEditingRow(key)?.[field],value))checkpoint.restore()
        }catch(error){failures.push(toErrorMessage(error))}
      }
      if(failures.length)throw new Error(`${toErrorMessage(cause)}，未能完整恢复原编辑，请核对：${failures.join('、')}`)
      throw cause
    }finally{
      for(const {checkpoint} of edits)checkpoint.release()
    }
  }

  /** 回填仅写入预览对应原节点的 DataView 编辑覆盖；不保存。 */
  function confirmFormAi():void{
    const preview=formAiPreview.value
    const context=input.context()
    formAiPreview.value=undefined
    if(!preview||!context)return
    if(!input.isLive(context,preview.nodeId)||context.key!==preview.contextKey){
      clearViews()
      input.error.value='蓝图上下文或选中节点已变化，AI 回填未写入'
      return
    }
    const owner=context.owner
    const current=resources
    if(current?.context.key!==context.key){
      input.error.value='AI 回填候选 DataView 已失效'
      return
    }
    if(!preview.sourceCurrent()){
      clearViews()
      input.error.value='蓝图表单已变化，请重新生成候选'
      return
    }
    if(!preview.candidatesCurrent(current.candidate)){
      clearViews()
      input.error.value='AI 回填候选或原始对照已变化，请重新生成候选'
      return
    }
    const values:Record<string,unknown>={}
    for(const [field] of BLUEPRINT_AI_FORM_LABELS){
      const matches=current.candidate.rows.filter(row=>row['field']===field)
      if(matches.length!==1||String(matches[0]?.['candidateId']??'')!==`FORM:${preview.nodeId}:${field}`){
        clearViews()
        input.error.value=`AI 回填候选 DataView 字段 ${field} 身份不唯一`
        return
      }
      const row=current.candidate.getEditingRow(`FORM:${preview.nodeId}:${field}`)??matches[0]
      // 未选字段仅用原建议校验五字段协议，不把建议或旧快照写回原表单。
      values[field]=retainedFields.value.has(field)?matches[0]?.['suggestedValue']:row?.['value']
    }
    let draft:BlueprintAiDraft
    try{draft=parseBlueprintAiForm(JSON.stringify(values))}
    catch(cause){
      formAiPreview.value=preview
      input.error.value=`拟回填值无效：${toErrorMessage(cause)}`
      return
    }
    const fields=Object.entries(blueprintAiDraftFields(draft,retainedFields.value))
    if(!fields.length){
      clearViews()
      input.error.value=''
      input.notice.value='已保留全部原值，表单未修改'
      return
    }
    const denied=fields.find(([field])=>!owner.canWrite(field))
    if(denied){clearViews();input.error.value=`当前 DataView 不允许写入字段 ${denied[0]}，AI 回填未写入`;return}
    try{
      applyFormFields(context,preview,fields)
      input.error.value=''
      input.notice.value='AI内容已回填到表单'
    }catch(cause){input.error.value=`AI 回填失败：${toErrorMessage(cause)}`}
    finally{clearViews();input.notifyChanged()}
  }

  watch(()=>[input.selectedNodeId.value,input.context()?.key],()=>resetAi())
  onScopeDispose(()=>{resetAi();releaseResources()})

  return {
    confirmedIds,rejectedIds,nextCandidate,toggleCandidate,receiptOnly,treeAiOpen,treeAiRequirement,treeAiPreview,treeAiCandidateRows,treeAiChanges,treeAiCreated,treeAiConfirming,formAiPreview,formAiPreviewItems,aiGenerating,
    aiCandidateViewKey,aiResultViewKey,pendingCandidateId,formFields:BLUEPRINT_AI_FORM_LABELS,
    retainedFields,toggleFormField,resultColumns:BLUEPRINT_AI_RESULT_COLUMNS,openTreeAi,generateTreeAi,confirmTreeAi,generateFormAi,confirmFormAi,cancelAi,
  }
}
