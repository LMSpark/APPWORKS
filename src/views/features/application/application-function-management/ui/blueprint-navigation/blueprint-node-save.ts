/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save
 * 职责：绑定原蓝图节点的单记录回执与当前 DataView 的独立回读。
 * 边界：数据和权限均来自原 SPARK Data，切走节点保留原操作，重试回读不派发。
 * AI用途：导航宿主和桌面配置共用本模块校验原记录及真实回读。
 */
import {DictionaryChoiceDraft, type DictionaryChoiceField,type DictionaryChoiceCheck} from '@spark-appworks/spark-reference-data'
import type {DataFieldMemberRef,DataRow,DataView} from '@spark-appworks/spark-data'
import {computed,ref,watch,type Ref} from 'vue'
import type {BlueprintTreeContext} from '../use-application-function-page'

/** 当前正式模型的标量记录主键。 */
type RecordKey=string|number
/** 一次明确的蓝图关联记录提交或只读恢复输入。 */
type SaveIntent=Readonly<{
 /** 当前正式场景下的原保存视图。 */
 view:DataView
 /** 捕获提交时的正式蓝图节点。 */
 nodeId:string
 /** 本次 DataView 提交所选行键。 */
 id:RecordKey
 /** 原保存所执行的新建、修改或删除。 */
 operation:'create'|'update'|'delete'
 /** 与本次正式读回查询的范围一致。 */
 scope:'host'|'desktop'
 /** 首次写入核过的字典引用。删除、无新选值及恢复时显式不传新引用。 */
 choices:DictionaryChoiceCheck|undefined
 /** 检查原视图、节点和页面调用是否仍可消费结果。 */
 assertCurrent:()=>void
}>
type OriginalSave={
 intent:SaveIntent
 expected:Readonly<Partial<DataRow>>
 batchId?:string
 formalId:unknown
 readback?:Readonly<{savedId:RecordKey|undefined}>
}

/** 保存本身是否发生与引用复查的提示分开，复查失败仍走原记录恢复。 */
type SaveOutcome = Readonly<{
 /** 仅无变更时为 false。 */
 submitted: boolean
 /** 已提交后原引用发生变化时的业务提示。 */
 warning: string
}>

const choiceLabels = new Map([
 ['NavigationType','跳转方式'],['NavigationShowType','显示方式'],['ChildItemLocation','子项位置'],
 ['HorizontalAlignment','水平对齐'],['paramType','处理方式'],['AppPopupMode','弹出方式'],
 ['AppType','分类'],['IconStyle','图标风格'],
])

/** 只展示本笔的字段与差异，不把已失效的字典键、值或标签带回页面。 */
export function choiceWarning(report: Awaited<ReturnType<DictionaryChoiceCheck['readback']>> | undefined): string {
 if (!report) return ''
 const results = report.items
 const messages = {
  unread:'原字典选项未读全，请重试回读',
  definitionMissing:'本次未查到原字典定义，无法确认当前可用性',
  definitionDeleted:'原字典定义已删除，不能继续选用',
  definitionRestricted:'原字典定义字段不可读，无法确认当前可用性',
  definitionChanged:'原字典定义归属或编码类型已变化，请重新核对选值',
  missing:'原字典值已不可见，无法确认当前可用性',
  replaced:'原字典条目已变化（同值换键），请重新核对选值',
  renamed:'原字典条目已变化（名称修改），请重新核对选值',
  recoded:'原字典条目已变化（编码修改），请重新核对选值',
 }
 const rows = new Map<string|number,number>()
 for (const {rowId} of results) if (!rows.has(rowId)) rows.set(rowId,rows.size+1)
 return results.flatMap(({rowId,field,state})=>{
  if (state==='current') return []
  const prefix = rows.size>1 ? `第${rows.get(rowId)}条选用记录的` : ''
  return [`${prefix}${choiceLabels.get(field) ?? '选值字段'}，${messages[state]}`]
 }).join('。')
}

/** 每个入口只交出当前编辑行和允许撤回的字段。授权与草稿版本由 DataView 再核。 */
type ChoiceDiscardInput=Readonly<{
  /** 当前工作区已装配的业务视图。 */
  view:()=>DataView|undefined
  /** 页面当前选中的原业务键。 */
  rowId:()=>RecordKey|undefined
  /** 仅行内字典字段。组合列只撤回指定的成员。 */
  fields:ReadonlyArray<string|DataFieldMemberRef>
  /** 已离开入口、开始保存或保留原回执时禁止改动。 */
  available:()=>boolean
  /** 当前页或当前对话框的操作结果。 */
  error:Ref<string>
  /** 通知外层重算保存能力，不发起请求。 */
  changed:()=>void
}>

/** 原候选已撤回或同值换键时仍能单独放弃改选。只给出字段名，不展示旧字典内容。 */
export function useChoiceDiscards(input:ChoiceDiscardInput){
  const revision=ref(0)
  watch(input.view,(view,_,cleanup)=>{
    if(!view)return
    const invalidate=()=>{revision.value++}
    for(const event of ['editingChanged','rowsChanged','currentRowChanged','cleared','requestStateChanged','mutatingChanged'] as const){
      view.events.on(event,invalidate)
      cleanup(()=>view.events.off(event,invalidate))
    }
  },{immediate:true,flush:'sync'})
  return computed(()=>{
    const epoch=revision.value, view=input.view(), id=input.rowId()
    if(!view||id===undefined)return []
    const live=()=>epoch===revision.value&&input.available()&&input.view()===view&&!view.destroyed&&
      input.rowId()===id&&view.currentRow!==null&&view.getPkKey(view.currentRow)===id
    if(!live())return []
    return input.fields.flatMap(target=>{
      const field=typeof target==='string'?target:target.field
      const label=choiceLabels.get(field)
      if(!label)return []
      let undo:(()=>void)|undefined
      try{undo=view.captureFieldDiscard(id,target)}catch{return []}
      if(!undo)return []
      const revert=undo
      return [{field,label:`撤回${label}改选`,run(){
        if(!live())return
        try{
          revert()
          input.error.value=''
          input.changed()
        }catch{input.error.value='原字段或草稿已变化，请重新核对'}
      }}]
    })
  })
}

/** 同一编辑器只跟踪本次调用捕获的回执；新查询和原草稿仍由 SPARK Data 管理。 */
export class BlueprintNodeSave{
 #original:OriginalSave|undefined

 /** 原回执已确认且正式回读仍未完成时为真。 */
 get awaitingReadback():boolean{return this.#original?.readback!==undefined}
 /** 当前实例尚须结算的原操作，供切回节点时恢复原按钮。 */
 get pending():SaveIntent|undefined{return this.#original?.intent}

 /**
  * 提交单条原记录，或仅核验并读取已发出的那次提交。
  * @param intent 从当前正式 DataView 捕获的原节点、行键、操作与实例校验。
  * @returns 已确认且精确回读，或修改意图无任何待提交值。
  */
 async commit(intent:SaveIntent):Promise<SaveOutcome>{
  const {view,id,nodeId,operation,scope,assertCurrent}=intent
  const dataSet=view.dataSet
  if(!dataSet)throw Error('缺少原保存 DataSet')
  assertCurrent()
  let original=this.#original
  if(original&&(original.intent.view!==view||original.intent.id!==id||original.intent.operation!==operation
   ||original.intent.nodeId!==nodeId))throw Error('请先处理原节点的保存结果')
  if(!original){
   if(view.hasUnconfirmedSave)throw Error('请通过原操作核验保存结果')
   if(operation==='update'&&!view.hasEditingChanges(id)&&!view.dirtyTracking.hasPendingChanges(id))return {submitted:false,warning:''}
   const source=view.rows.find(row=>view.getPkKey(row)===id)??view.dirtyTracking.getPendingDeleteSnapshot(id)
   const formalId=view.effectivePkFields.length===1?source?.[view.primaryKey]:undefined
   const initial=operation==='create'&&source?Object.fromEntries(view.columns.flatMap(({name})=>
    name!==view.primaryKey&&Object.hasOwn(source,name)&&source[name]!==undefined&&view.newRowFieldAccess(name).write==='allowed'
     ?[[name,source[name]]]:[])):{}
   const diff=source?Object.fromEntries(Object.entries(view.dirtyTracking.getDiff(id,source)).map(([field,change])=>[field,change.to])):{}
   const expected:Partial<DataRow>=operation==='delete'?{}:structuredClone({...initial,...diff,...view.getEditingPatch(id)})
   intent.choices?.assertCurrent()
   original={intent,formalId,expected}
   this.#original=original
   const priorBatch=dataSet.saveJournal.batchId
   const submission=dataSet.saveRecord(view,id)
   const batchId=dataSet.saveJournal.batchId
   if(batchId&&batchId!==priorBatch)original.batchId=batchId
   try{
    const receipt=await submission
    const entries=receipt.viewResults[0]?.createdIdentities?.filter(item=>item.submittedId===id)??[]
    const entry=entries[0]
    const createdKey=entries.length===1&&entry&&(scope==='host'||entry.savedId===id)?entry.savedId:undefined
    original.readback={savedId:operation==='create'?createdKey:id}
    if(receipt.followUpError)throw Error(`保存已确认，后续处理失败：${receipt.followUpError.message}`)
   }catch(cause){
    if(original.readback)throw cause
    const journal=dataSet.saveJournal
    const target=journal.views.find(item=>item.tableName===view.tableName&&item.viewId===view.viewId
     &&item.ids.length===1&&item.ids[0]===id&&item.state==='unknown')
    if(!original.batchId||journal.batchId!==original.batchId||!target)this.#original=undefined
    throw cause
   }
  }else if(!original.readback){
   const batchId=original.batchId,journal=dataSet.saveJournal
   const target=journal.views.find(item=>item.tableName===view.tableName&&item.viewId===view.viewId
    &&item.ids.length===1&&item.ids[0]===id&&item.state==='unknown')
   if(!batchId||journal.batchId!==batchId||target?.owner!=='database')throw Error('原保存批次或数据库目标已变化')
   const result=await dataSet.verifySaveJournalAndRead({batchId,receiptViews:[view],readbackViews:[]})
   if(result.settlement==='not-applied'){
    dataSet.releaseSettledSaveJournal(batchId)
    this.#original=undefined
    throw Error('原保存明确未生效，已保留草稿，请显式重试')
   }
   if(result.settlement!=='confirmed')throw result.journal.originalError??Error('原保存仍未确认')
   // 正式数据库 owner 核验用原捕获键精确查询；改键且丢回执时只会保留未知。
   original.readback={savedId:original.formalId===id?id:undefined}
  }
  try{
   assertCurrent()
   if(original.readback.savedId===undefined)throw Error('原新增回执未提供正式保存键')
   const readback=await view.requestRefresh({defer:false})
   assertCurrent()
   if(!readback.success||readback.refreshStatus!=='read')throw Error(readback.message??'原视图没有完成本次读取')
   const stillRead=view.captureReadResult()
   verifyReadback(original,original.readback.savedId)
   const report=await original.intent.choices?.readback(assertCurrent)
   assertCurrent()
   stillRead()
   const warning=choiceWarning(report)
   if(report && !report.complete)throw Error(warning)
   if(this.#original===original)this.#original=undefined
   return {submitted:true,warning}
  }catch(cause){
   throw Error(`保存已确认，回读未完成：${cause instanceof Error?cause.message:String(cause)}`,{cause})
  }
 }
}

function verifyReadback(original:OriginalSave,savedId:RecordKey):void{
 const {view,nodeId,scope,operation}=original.intent
 const readResult=view.captureReadResult()
 if(!view.isCompleteResult())
  throw Error('原节点查询结果不完整')
 const keys=new Set<RecordKey>()
 for(const row of view.rows){
  const key=view.getPkKey(row)
  const fields=scope==='host'?[view.primaryKey,'prowid']:[view.primaryKey]
  view.captureReadRow(row,fields)()
  if(key===undefined||row[view.primaryKey]!==key||keys.has(key)||(scope==='host'?row['prowid']!==nodeId:key!==nodeId))
   throw Error('原节点回读身份不唯一或超出范围')
  keys.add(key)
 }
 const row=view.rows.find(item=>view.getPkKey(item)===savedId)
 if(operation==='delete'){
  if(row)throw Error('删除后仍读取到原记录')
 }else{
  if(!row)throw Error('未读取到原保存记录')
  const fields=Object.keys(original.expected).filter(field=>field!==view.primaryKey)
  if(fields.length){
   view.captureReadRow(row,fields)()
   if(fields.some(field=>!Object.hasOwn(row,field)||!Object.is(original.expected[field],row[field])))throw Error('原保存字段回读值不一致')
  }
 }
 readResult()
}

/** 对话框只接收当前 DataView 的字段事件。待核回执仍由原记录持有。 */
export function useNodeChoices(view:Readonly<Ref<DataView|undefined>>, fields:readonly DictionaryChoiceField[]) {
  let draft: DictionaryChoiceDraft | undefined
  watch(view,(target,_,cleanup)=>{
    if (!target) return
    const bound = new DictionaryChoiceDraft(target,fields)
    draft=bound
    cleanup(()=>{bound.dispose();draft=undefined})
  },{flush:'sync',immediate:true})
  return (id:RecordKey, guard:()=>void) => {
    if (!draft) throw Error('原字典编辑窗口已失效')
    return draft.verify([id],guard)
  }
}

/** 提供树上下文、选中节点和存活检查，限定单条节点提交后的原目标回读。 */
type BlueprintNodeScopeInput = Readonly<{
  /** 提供本次读取与编辑所需的蓝图树上下文。 */
  context: () => BlueprintTreeContext | undefined
  /** 标识当前入口是否仍处于活动状态。 */
  active: () => boolean
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: Readonly<Ref<string>>
  /** 检查异步操作所属的页面调用是否仍然有效。 */
  isLive: (context: BlueprintTreeContext, nodeId: string) => boolean
}>

/** 保存与错误呈现分别核当前页签的视图、节点、代次及蓝图执行域。 */
export function createBlueprintNodeScope(input: BlueprintNodeScopeInput, view: Readonly<Ref<DataView | undefined>>, generation: () => number) {
  function isCurrent(target: DataView, key: string, epoch: number): boolean {
    const context = input.context()
    return !!context && input.active() && epoch === generation() && view.value === target
      && target.dataSet === context.owner.dataSet && key === input.selectedNodeId.value
      && target.queryContext['nodeId'] === key && input.isLive(context, key)
  }
  function assertScope(target: DataView, key: string, epoch: number): void {
    if (!isCurrent(target, key, epoch)) throw Error('原蓝图节点保存目标已变化')
  }
  return {isCurrent, assertScope}
}
