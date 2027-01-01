/**
 * @module app:views/features/data-platform/semi-structured/json-data/ui/json-data-script-host
 * 职责：在 JSON 目录和文件视图间编排新增、导入、保存及回读。
 * 边界：文件与目录分别确认，未知结果只核验原提交。
 * AI用途：登记前核对原行、提交正文和文件回读，目录重试不得重传已确认文件。
 */
import {buildDataViewKey, type DataRow, type DataView, settleViewSave} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {parseJsonDocument} from '@spark-appworks/spark-json-document'
import {assertCreatedJsonDocument} from '@/platform-adapters/resources/semi-structured/json-data/document-resource'
import {LowcodeJsonData} from '@/platform-adapters/resources/semi-structured/json-data/resource'
import {isRecord} from '@spark-appworks/spark-utils'

/** Opens the exact catalog record in the tool's existing scenario. */
export type JsonDataScriptHostOptions=Readonly<{
 /** 为本次页面提供独立视图的运行实例。 */
 runtime:PageRuntime
 /** 定位本次装配或读取的场景，区别于页面工具标识。 */
 scenarioId:string
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
 /** 在本次查询许可范围内能否进入编辑。 */
 editable?:boolean
}>
export function createJsonDataScriptHost({runtime,scenarioId,assertCurrent,editable=false}:JsonDataScriptHostOptions){
 let document:DataView|undefined
 let creating:string|undefined
 // 在文件派发前固定原文，未知结果核验和目录重试均不能从可变行重新取样。
 let submittedText:unknown
 let fileConfirmed:RegistrationSource|undefined
 let inputPending=false
 let pickingFile=false
 let imported=false
 const pendingReadbacks=new Set<string>()
 const verifyCatalog=(catalog:DataView,id:string)=>{
  assertCreatedJsonDocument(catalog,id)
  pendingReadbacks.delete(id)
 }
 const binding=(view:DataView,id:string)=>({
  visible:true,dataViewKey:buildDataViewKey(view.tableName,view.viewId,scenarioId),
  contextRowId:id,editable,loadError:view.loadingError?.message,
 })
 return {
  runtime,
  assertCurrent,
  get isDirty(){return inputPending||pickingFile||runtime.isDirty},
  async invoke(command:string,id:unknown,signal:AbortSignal){
   const assertActive=()=>{
    assertCurrent()
    if(signal.aborted||runtime.destroyed)throw new Error('JSON_DOCUMENT_STALE')
   }
   assertActive()
   if(command==='jsonData.setInputPending'||command==='jsonData.setPickingFile'){
    if(!editable||typeof id!=='boolean')throw new Error('JSON_DOCUMENT_REQUEST')
    if(command==='jsonData.setInputPending')inputPending=id
    else pickingFile=id
    return
   }
   const dataSet=runtime.getDataSet(scenarioId)
   if(!dataSet)throw new Error('JSON正式目录视图缺失')
   if(command==='jsonData.canEditCatalog')return editable
   const catalog=dataSet.getView(LowcodeJsonData.catalogMetaName)
   if(command==='jsonData.createDocument'||command==='jsonData.importDocument'){
    if(!editable||document!==undefined||runtime.isDirty||catalog?.addActionState()!=='enabled')throw new Error('JSON_CATALOG_REQUEST')
    let name='',content='{}'
    if(command==='jsonData.importDocument'){
     if(!isRecord(id)||typeof id['name']!=='string'||typeof id['content']!=='string')throw new Error('JSON_IMPORT_REQUEST')
     name=id['name']
     content=id['content']
     parseJsonDocument(content)
    }
    const key=crypto.randomUUID().replaceAll('-','').toUpperCase()
    const row=await catalog.addRowWithIdentity({field:'rowid',value:key},{name,description:name,path:''})
    assertActive()
    if(catalog.getPkKey(row)!==key||!catalog.dirtyTracking.isPendingCreate(key))throw new Error('JSON目录新增草稿缺失')
    creating=key
    imported=command==='jsonData.importDocument'
    fileConfirmed=undefined
    try{
     const view=LowcodeJsonData.openDocument(dataSet,key,{create:true})
     document=view
     await view.refresh()
     assertActive()
     if(view.loadingError)throw view.loadingError
     await view.addRow({content})
     assertActive()
     return {...binding(view,key),creating:true}
    }catch(error){
     assertActive()
     document?.dataTable?.destroyView(document.viewId)
     document=undefined
     creating=undefined
     catalog.discardPendingChanges([key])
     throw error
    }
   }
   if(command==='jsonData.reloadCatalog'){
    if(!editable||document||!catalog||catalog.mutating||catalog.hasUnconfirmedSave||catalog.hasEditingChanges()||catalog.dirtyTracking.hasPendingChanges())throw new Error('JSON_CATALOG_REQUEST')
    const readback=await catalog.requestRefresh({defer:false})
    assertActive()
    if(readback.refreshStatus!=='read')throw new Error(readback.message??'本次读取未完成',{cause:readback.error})
    for(const key of pendingReadbacks)verifyCatalog(catalog,key)
    return
   }
   if(command==='jsonData.saveCatalog'||command==='jsonData.cancelCatalog'){
    const view=dataSet.getView(LowcodeJsonData.catalogMetaName)
    if(!editable||document||!view||view.mutating)throw new Error('JSON_CATALOG_REQUEST')
    if(command==='jsonData.cancelCatalog'){
     if(view.hasUnconfirmedSave)throw new Error('请先核验原保存结果')
     view.discardPendingChanges()
    }else{
     const result=await settleViewSave(view)
     assertActive()
     if(result.followUpError)throw new Error(`目录已确认，后续处理失败：${result.followUpError.message}`,{cause:result.followUpError})
    }
    return
   }
   if(typeof id!=='string'||id.length===0||id.trim()!==id)throw new Error('JSON_DOCUMENT_REQUEST')
   if(command==='jsonData.closeDocument'){
    if(document?.queryContext['jsonId']!==id||inputPending||runtime.isDirty)throw new Error('请先处理当前修改')
    document.dataTable?.destroyView(document.viewId)
    document=undefined
    return
   }
   if(command==='jsonData.discardAndCloseDocument'){
    const view=document
    if(!editable||creating!==undefined||view?.queryContext['jsonId']!==id||view.mutating||view.hasUnconfirmedSave)throw new Error('JSON_DOCUMENT_REQUEST')
    view.discardPendingChanges([id])
    view.dataTable?.destroyView(view.viewId)
    document=undefined
    inputPending=false
    return {closed:true}
   }
   if(command==='jsonData.saveDocument'||command==='jsonData.cancelDocument'){
    const view=document
    if(!editable||view?.queryContext['jsonId']!==id||view.mutating||view.loadingError)throw new Error('JSON_DOCUMENT_REQUEST')
    if(command==='jsonData.cancelDocument'){
     if(view.hasUnconfirmedSave||fileConfirmed)throw new Error('请先核验原保存结果')
     view.discardPendingChanges()
     if(creating===id){
      catalog?.discardPendingChanges([id])
      view.dataTable?.destroyView(view.viewId)
      document=undefined
      creating=undefined
      return {closed:true}
     }
    }else{
     if(inputPending)throw new Error('请先处理当前正文输入')
     let registration:Readonly<DataRow>|undefined
     if(creating===id&&catalog&&!catalog.hasUnconfirmedSave){
      const draft=catalog.getEditingRow(id)
      if(!draft)throw new Error('JSON目录新增草稿缺失')
      const invalid=catalog.validator?.validate(draft).errors[0]
      if(invalid)throw new Error(invalid.message)
      registration={...draft}
     }
     if(!fileConfirmed){
      if(creating===id&&!view.hasUnconfirmedSave)submittedText=view.getEditingRow(id)?.['content']
      const result=await settleViewSave(view)
      assertActive()
      fileConfirmed=creating===id?{row:view.rows[0],submittedText}:undefined
      submittedText=undefined
      if(result.followUpError)throw new Error(`正文已确认，后续处理失败：${result.followUpError.message}`,{cause:result.followUpError})
      if(result.verified&&fileConfirmed)return
     }
     if(creating===id&&catalog){
      if(!catalog.hasUnconfirmedSave){
       if(!fileConfirmed)throw new Error('缺少文件确认结果')
       await verifyRegistrationSource(view,catalog,fileConfirmed)
       assertActive()
       // 只提交本次点击时验证过的目录字段。正文已确认，后改草稿留待再次确认。
       const current=catalog.getEditingRow(id)
       if(!registration||!current||Object.keys(registration).length!==Object.keys(current).length
        ||Object.entries(registration).some(([field,value])=>!Object.hasOwn(current,field)||!Object.is(current[field],value))){
        throw new Error('正文已保存，暂不能登记：目录草稿已变化，请核对后继续保存目录')
       }
      }
      const result=await settleViewSave(catalog,{id,operation:'create'})
      assertActive()
      view.dataTable?.destroyView(view.viewId)
      document=undefined
      creating=undefined
      fileConfirmed=undefined
      pendingReadbacks.add(id)
      if(result.followUpError)return {closed:true,directoryReadPending:true,readError:`正文和目录已保存，但后续处理失败。${result.followUpError.message}`}
      try{
       const readback=await catalog.requestRefresh({defer:false})
       assertActive()
       if(readback.refreshStatus!=='read')throw new Error(readback.message??'本次读取未完成',{cause:readback.error})
       verifyCatalog(catalog,id)
      }catch(error){
       assertActive()
       return {closed:true,directoryReadPending:true,
        readError:`正文和目录已保存，但目录回读失败。${error instanceof Error?error.message:String(error)}`}
      }
      if(imported)return {closed:true}
      const saved=LowcodeJsonData.openDocument(dataSet,id)
      document=saved
      await saved.refresh()
      assertActive()
      return {binding:binding(saved,id)}
     }
    }
    const row=view.rows.find(candidate=>view.getPkKey(candidate)===id)
    if(row)view.setCurrentRow(row)
    return
   }
   if(command!=='jsonData.openDocument'||!editable||inputPending||runtime.isDirty)throw new Error('JSON_DOCUMENT_REQUEST')
   if(catalog&&pendingReadbacks.has(id))assertCreatedJsonDocument(catalog,id)
   const next=LowcodeJsonData.openDocument(dataSet,id)
   if(document!==undefined&&document!==next)document.dataTable?.destroyView(document.viewId)
   document=next
   await next.refresh()
   assertActive()
   if(document!==next)throw new Error('JSON_DOCUMENT_STALE')
   return binding(next,id)
  },
 }
}


/** 目录登记使用原文件行及首次派发的正文快照。 */
type RegistrationSource=Readonly<{
 /** 文件确认时的原行，缺失时禁止继续登记。 */
 row:DataRow|undefined
 /** 派发时捕获的正文，登记前须核实为文本且与原行和文件一致。 */
 submittedText:unknown
}>

/** 目录登记前只读核对本次已确认的正文，不接纳后来的同名文件。 */
async function verifyRegistrationSource(view:DataView,catalog:DataView,{row,submittedText}:RegistrationSource):Promise<void>{
 try{
  const check=()=>{
   const id=row&&view.getPkKey(row)
   if(!row||typeof id!=='string'||view.queryContext['jsonId']!==id||view.rows.length!==1||view.rows[0]!==row
    ||view.fieldAccess(row,'content').read!=='visible'||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()
    ||!catalog.dirtyTracking.isPendingCreate(id)||catalog.getEditingRow(id)?.['path']!==''){
    throw new Error('原文件或目录草稿已改变')
   }
   return row['content']
  }
  if(typeof submittedText!=='string'||check()!==submittedText)throw new Error('原文件正文已变化')
  const current=await view.previewSource()
  if(check()!==submittedText||current.content!==submittedText)throw new Error('原文件正文已变化')
 }catch(cause){
  throw new Error(`正文已保存，暂不能登记：${cause instanceof Error?cause.message:String(cause)}`,{cause})
 }
}
