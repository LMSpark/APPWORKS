/**
 * @module app:lowcode/resources/semi-structured/excel-import/catalog/template-reference
 * 职责：从目录原行核对同版模板引用，单独提交该方案的路径解除并回读原件。
 * 边界：只查询本次可读的方案，未决只核原保存，绝不调用文件删除或补传。
 * AI用途：区分可见关联、已确认解除和待复核，不能据空集判定全局无人使用。
 */
import {settleViewSave,withQueryView,type BindReadonlyCommandQueryOptions,type DataSet,type DataView} from '@spark-appworks/spark-data'
import {FileReferences,type FileReferenceList} from '@spark-appworks/spark-files'
import {sha256} from '@spark-appworks/spark-utils'
import {LowcodeDesignApi} from '@/platform-adapters/api'
import {bindingFields,excelTemplateLocator,schemeBinding,sameBinding,type SchemeBinding} from './template-locator'

const fields=['rowid',...bindingFields,'templatePath'] as const
type Reader = Readonly<{
  /** 只准读取本次原方案的正式路径。 */
  references: Pick<FileReferences,'ownerId'> & Readonly<{fileKey:string}>
  /** 原方案与当前执行域须持续有效。 */
  check():void
}>
type Pending = {
  /** 已由用户核准的同版清单。 */
  references:FileReferences
  /** 原方案绑定，用于防止同键换绑。 */
  binding:SchemeBinding
  /** 保存回执确认后只读，不重复提交。 */
  confirmed:boolean
}
/** 模板发布与解除共享同一份正式编辑目标和本次装配的执行域。 */
type Context = Readonly<{
  /** 方案原目录。 */
  list:DataView
  /** 本次操作的方案精确读写视图。 */
  target:DataView
  /** 目录销毁、切域或另有草稿时拦截新操作。 */
  ready():void
  /** 文件读取使用同次装配的请求范围。 */
  transport:ConstructorParameters<typeof LowcodeDesignApi>[0]
}>
type State = Context & {
  busy:boolean
  reading?:Reader
  pending?:Pending
}
const states=new WeakMap<DataSet,State>()
function stateFor(ds:DataSet):State{
  const state=states.get(ds)
  if(!state||ds.destroyed)throw Error('模板关联入口未装配或已失效')
  state.ready()
  return state
}
function idle(view:DataView):boolean{
  return !view.hasUnconfirmedSave&&!view.mutating&&!view.hasEditingChanges()&&!view.dirtyTracking.hasPendingChanges()
}
function onlyPath(state:State,pending:Pending):void{
  const {target,list}=state,id=pending.references.ownerId
  const row=target.rows[0],draft=target.getEditingRow(id),changes=target.getDirtyChanges(id)
  state.ready()
  // 暂存时旧路径在原行，捕获后在 dirty change.from，原行此时已是 null。
  const pathChange=changes['templatePath']
  const original=pathChange?pathChange.from:row?.['templatePath']
  if(!idle(list)||!row||target.getPkKey(row)!==id||original!==pending.references.original.fileKey||pathChange&&pathChange.to!==null
    ||target.queryContext['importConfigId']!==id||target.dirtyTracking.pendingCreateIds.size||target.dirtyTracking.pendingDeleteIds.size
    ||Object.keys(changes).some(key=>key!=='templatePath')||(draft??row)['templatePath']!==null
    ||draft&&target.columns.some(col=>col.name!=='templatePath'&&!Object.is(row[col.name],draft[col.name])))throw Error('解除模板只允许清空原方案路径')
}

/** 与模板发布共用原模型的编辑视图和捕获规则，互斥提交。 */
export function registerTemplateReferences(ds:DataSet,context:Context){
  const state:State={...context,busy:false}
  states.set(ds,state)
  return {
    occupied:()=>state.busy||!!state.pending,
    validate:()=>{if(state.pending&&!state.pending.confirmed)onlyPath(state,state.pending)},
  }
}

/** 原件读取只接受本实例在核对时固定的路径，不能通过查询参数指定任意文件。 */
export function bindTemplateContent(view:DataView):BindReadonlyCommandQueryOptions{
  const ds=view.dataSet
  if(!ds||view.tableName!=='TemplateContent'||view.viewId!=='default'||view.primaryKey!=='schemeId')throw Error('模板原件只读视图不符')
  const guard=()=>{
    if(view.destroyed||ds.getView('TemplateContent')!==view)throw Error('模板原件视图已失效')
    stateFor(ds)
  }
  const reader=()=>{
    const state=stateFor(ds),reading=state.reading
    if(!state.busy||!reading||view.queryContext['schemeId']!==reading.references.ownerId)throw Error('缺少原方案文件读取许可')
    reading.check()
    return reading
  }
  return {resource:{resourceType:'logical-view',resourceId:'excel:template-content'},derivedQueries:'bound-view-only',guard,
    captureQueryInputs:()=>{
      const captured=reader()
      return ()=>{if(reader()!==captured)throw Error('原件查询已变化')}
    },
    loadRows:async current=>{
      if(current!==view)throw Error('模板原件视图不符')
      const captured=reader(),{transport}=stateFor(ds)
      const location=excelTemplateLocator(captured.references.fileKey,transport.readScope().headers['tenant-id'])
      const bytes=await new LowcodeDesignApi(transport).readFileBytes(location)
      if(!bytes.byteLength)throw Error('模板原件为空')
      const digest=await sha256(bytes)
      if(reader()!==captured)throw Error('原件查询已变化')
      return [{schemeId:captured.references.ownerId,digest}]
    }}
}

async function readList(ds:DataSet,input:Reader):Promise<FileReferenceList>{
  const state=stateFor(ds),{references:{ownerId,fileKey},check}=input,content=ds.getView('TemplateContent')
  if(content?.dataTable?.resourceId!=='excel:template-content')throw Error('缺少原件核验视图')
  const readOwners=()=>withQueryView(state.list,'templateOwners',async probe=>{
    probe.filterExpression={field:'templatePath',operator:'eq',value:fileKey}
    probe.queryConfig={fields:['rowid','templatePath'],cacheType:'none',allPages:true}
    probe.sortExpression=[{field:'rowid',direction:'asc'}]
    const read=await probe.requestRefresh({defer:false})
    check()
    if(read.refreshStatus!=='read'||!probe.isCompleteResult())throw read.error??Error('未能完整读取当前可见模板引用')
    probe.captureReadResult()()
    return probe.rows.map(row=>{
      probe.captureReadRow(row,['rowid','templatePath'])()
      const key=probe.getPkKey(row)
      if(typeof key!=='string'||row['rowid']!==key||row['templatePath']!==fileKey)throw Error('模板关联与原路径不符')
      return key
    })
  })
  const before=await readOwners()
  check()
  state.reading=input
  try{
    content.queryContext={schemeId:ownerId}
    const result=await content.requestRefresh({defer:false})
    check()
    if(result.refreshStatus!=='read')throw result.error??Error('未能读取原模板')
    const rows=content.readSnapshot().rows,digest=rows[0]?.['digest']
    if(rows.length!==1||rows[0]?.['schemeId']!==ownerId||typeof digest!=='string')throw Error('模板摘要缺失')
    const ownerIds=await readOwners()
    check()
    if(before.length!==ownerIds.length||before.some((id,i)=>id!==ownerIds[i]))throw Error('读取原件期间可见模板关联已变化')
    return {fileKey,digest,ownerIds}
  }finally{delete state.reading}
}

async function exactRow(state:State,id:string){
  const view=state.target
  state.ready()
  if(!idle(view)||!idle(state.list))throw Error('请先核实待保存的方案')
  view.queryContext={importConfigId:id}
  const read=await view.requestRefresh({defer:false})
  state.ready()
  const row=view.rows[0]
  if(read.refreshStatus!=='read'||!view.isCompleteResult(1)||!row||view.getPkKey(row)!==id||row['rowid']!==id
    ||view.queryContext['importConfigId']!==id||!idle(view)||!idle(state.list))throw Error('原方案精确回读失败')
  const check=view.captureReadRow(row,fields)
  check()
  return {check,path:row['templatePath'],binding:schemeBinding(row),
    writable:()=>view.editActionState(row)==='enabled'&&view.fieldAccess(row,'templatePath').write==='allowed'}
}

async function verifyDetached(ds:DataSet,pending:Pending):Promise<void>{
  const state=stateFor(ds),{references, binding}=pending,id=references.ownerId
  try{
    const before=await exactRow(state,id)
    if(!sameBinding(before.binding,binding)||before.path!==null)throw Error('原方案未清空模板或已换绑')
    references.verify(await readList(ds,{references:{ownerId:id,fileKey:references.original.fileKey},check:before.check}),'detached')
    const after=await exactRow(state,id)
    if(!sameBinding(after.binding,binding)||after.path!==null)throw Error('核验期间原方案已变化')
    delete state.pending
  }catch(cause){throw new Error('解除保存已确认，原方案、原件或其他可见引用尚未核实',{cause})}
}
async function settle(ds:DataSet,pending:Pending):Promise<void>{
  const state=stateFor(ds),{target}=state,id=pending.references.ownerId
  if(!pending.confirmed){
    try{
      const result=await settleViewSave(target,{operation:'update',id,requireOriginalReceipt:true})
      pending.confirmed=true
      if(result.followUpError)throw new Error('解除已确认，请复核原件和关联',{cause:result.followUpError})
    }catch(error){
      if(!pending.confirmed&&!target.hasUnconfirmedSave){
        if(target.hasEditingChanges()||target.dirtyTracking.hasPendingChanges()){
          onlyPath(state,pending)
          target.discardPendingChanges([id])
        }
        delete state.pending
      }
      throw error
    }
  }
  await verifyDetached(ds,pending)
}

/** 仅暴露原操作阶段，页面不能传入替代目标或文件名。 */
export function pendingTemplateDetach(ds:DataSet){
  const pending=states.get(ds)?.pending
  return pending?{id:pending.references.ownerId,confirmed:pending.confirmed}:undefined
}

/** 未知只核原保存，回执已确认后只复核文件与方案，不重复写入。 */
export async function verifyTemplateDetach(ds:DataSet):Promise<void>{
  const state=stateFor(ds),pending=state.pending
  if(state.busy||!pending||!pending.confirmed&&!state.target.hasUnconfirmedSave)throw Error('缺少可核验的原解除操作')
  state.busy=true
  try{await settle(ds,pending)}finally{state.busy=false}
}

/** 已取得保存回执后可明确结束复核，不宣称其他引用一致，不保留写入意图。 */
export function leaveTemplateVerification(ds:DataSet):void{
  const state=stateFor(ds)
  if(state.busy||!state.pending?.confirmed||!idle(state.target))throw Error('未确认的模板解除不能结束')
  delete state.pending
}

/** 目录先呈现本次可见清单。确认前后各自精确查询，只允许单次解除选中的原业务行。 */
export async function inspectTemplateReferences(ds:DataSet,id:string){
  const state=stateFor(ds),{list,target}=state,row=list.rows.find(item=>list.getPkKey(item)===id)
  if(state.pending||state.busy||row?.['rowid']!==id)throw Error('请先完成原方案核验')
  const selected=list.captureReadRow(row,['rowid','templatePath','coding','dataSetId'])
  selected()
  const fileKey=row['templatePath']
  if(typeof fileKey!=='string'||!fileKey)throw Error('原方案没有可核对的模板路径')
  const check=()=>{state.ready();selected();if(!idle(list)||!idle(target))throw Error('原方案已有待处理修改')}
  const scan=async()=>{
    check()
    const before=await exactRow(state,id)
    if(before.path!==fileKey||!Object.is(before.binding.coding,row['coding'])||!Object.is(before.binding.dataSetId,row['dataSetId']))throw Error('模板或原方案绑定已变化')
    const current=await readList(ds,{references:{ownerId:id,fileKey},check:()=>{check();before.check()}})
    const after=await exactRow(state,id)
    check()
    if(after.path!==fileKey||!sameBinding(after.binding,before.binding))throw Error('模板核对期间原方案已变化')
    return {current,after}
  }
  state.busy=true
  try{
    const {current,after}=await scan()
    const references=new FileReferences(current,id)
    if(!after.writable())return {references,status:'readonly'} as const
    let used=false
    return {references,status:'linked',async detach(){
      check();after.check()
      if(state.pending||state.busy||used)throw Error('原解除操作不可重复')
      used=true
      state.busy=true
      try{
        const fresh=await scan()
        references.verify(fresh.current,'linked')
        fresh.after.check()
        if(!sameBinding(fresh.after.binding,after.binding)||!fresh.after.writable())throw Error('原方案已变化或模板不可写')
        const pending={references,binding:after.binding,confirmed:false}
        target.updateEditingValue(id,'templatePath',null)
        onlyPath(state,pending)
        state.pending=pending
        await settle(ds,pending)
      }finally{state.busy=false}
    }} as const
  }finally{state.busy=false}
}
