/**
 * @module app:lowcode/resources/semi-structured/json-data/document-resource
 * 职责：把正式JSON目录定位的原文件接入已声明的文件资源DataView。
 * 边界：正文、草稿、冲突及未知回执由公共文件适配器持有，不创建第二份表或提交入口。
 * AI用途：用目录记录的正式身份打开文档，沿原视图核对保存结果。
 */
import {FileMutationNotDispatchedError,isDocumentMutationUnknown} from '@/platform-adapters/api/design/file-mutation-state'
import {createFileResourceAdapterExecutor,type DataColumn,type DataSet,type DataView,type FileResourceTarget} from '@spark-appworks/spark-data'
import { LowcodeApiError, type LowcodeDesignApi, type LowcodeDesignFileUpload } from '@/platform-adapters/api'
import {parseJsonDocument} from '@spark-appworks/spark-json-document'
export const JSON_DOCUMENT_TABLE='JsonDocumentFile'
export const JSON_DOCUMENT_RESOURCE_ID='json-data:document-file'
export const JSON_DOCUMENT_COLUMNS:readonly DataColumn[]=Object.freeze([{name:'jsonId',type:'string',isPrimaryKey:true},{name:'fileName',type:'string'},{name:'content',type:'string'}])
export const JSON_DOCUMENT_VIEWS=Object.freeze({default:Object.freeze({autoLoad:false,autoCurrentFirst:true,commitMode:'staged',queryContext:Object.freeze({jsonId:'',create:false})})})
export const JSON_DOCUMENT_QUERY_PARAMETERS=Object.freeze({default:Object.freeze([{name:'jsonId',type:'string',label:'JSON目录ID',required:true},{name:'create',type:'boolean',label:'创建自身ID文件'}])})
/** JSON 正文的读取、工作稿与版本上传能力，执行前核对当前范围。 */
type DocumentTransport=Readonly<{
  /** 本次资源执行所依赖的正式服务适配器。 */
  api:Pick<LowcodeDesignApi,'readTextFile'>;
  /** 将本次已选文件交给正式上传能力。 */
  fileUpload:Pick<LowcodeDesignFileUpload,'uploadWorkingText'|'uploadTextVersion'>;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent():void
}>
/** 同一数据集中的正式目录视图、目标 JSON 标识及可选新建意图。 */
type OpenOptions=Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet;
    /** 用于选择目标资源的目录上下文。 */
    catalog:DataView;
    /** 定位结构化文档的正式标识。 */
    jsonId:string;
    /** 控制本次是否进入新建文档流程。 */
    create?:boolean
  }>
function locate(catalog:DataView,jsonId:string){
 if(jsonId.length===0||jsonId.trim()!==jsonId||catalog.dataSet?.destroyed||catalog.tableName!=='Base_JsonData')throw new Error('JSON_DOCUMENT_TARGET: 目录实例身份不匹配')
 const rows=catalog.rows.filter(row=>catalog.getPkKey(row)===jsonId),row=rows[0]
 if(!row||rows.length!==1||catalog.fieldAccess(row,'rowid').read!=='visible'||catalog.fieldAccess(row,'path').read!=='visible')throw new Error('JSON_DOCUMENT_TARGET: 当前正式目录未返回唯一可读目标')
 if(!catalog.dirtyTracking.isPendingCreate(jsonId))catalog.captureReadRow(row,['rowid','path'])()
 const path=row['path']
 if(path!==null&&path!==undefined&&typeof path!=='string')throw new Error('JSON_DOCUMENT_TARGET: 文件路径不是文本')
 const name=typeof path==='string'&&path.trim()?path.slice(path.lastIndexOf('/')+1):`${jsonId}.json`
 if(name.length===0||name.trim()!==name||name==='.'||name==='..'||/[\\/\u0000-\u001f\u007f]/.test(name))throw new Error('JSON_DOCUMENT_TARGET: 文件名无效')
 return {fileName:name,catalogPath:path}
}
function assertCreate(catalog:DataView,id:string,fileName:string):void{
 if(!catalog.dirtyTracking.isPendingCreate(id)||catalog.addActionState()!=='enabled'||fileName!==`${id}.json`)throw new Error('JSON_DOCUMENT_CREATE: 仅本次正式目录待新增行可创建自身ID文件')
}
/** 从正式声明的默认视图派生独立目标，不动态添加表或重新绑定executor。 */
export function openJsonDocumentView({dataSet,catalog,jsonId,create=false}:OpenOptions):DataView{
 if(catalog.dataSet!==dataSet)throw new Error('JSON_DOCUMENT_TARGET: 目录实例身份不匹配')
 const {fileName,catalogPath}=locate(catalog,jsonId)
 if(create)assertCreate(catalog,jsonId,fileName)
 const table=dataSet.getTable(JSON_DOCUMENT_TABLE),source=table?.getView('default')
 if(!source||table?.resourceType!=='file'||table.resourceId!==JSON_DOCUMENT_RESOURCE_ID)throw new Error('JSON_DOCUMENT_DECLARATION: 正式场景未声明JSON文件资源')
 const existing=table.getView(`document-${jsonId}`)
 if(existing){if(existing.queryContext['create']!==create)throw new Error('JSON_DOCUMENT_TARGET: 文档视图目标不可改绑');assertOpenedDocument(existing,jsonId,catalogPath);return existing}
 const view=source.createQueryView(`document-${jsonId}`)
 openedDocuments.set(view,{jsonId,create,catalogPath});view.queryContext={jsonId,create}
 return view
}
/** 首次装配注入传输，每个目标仅保存目录身份与创建阶段证据，不保存正文副本。 */
export function createJsonDocumentExecutor(options:DocumentTransport):Parameters<DataView['bindQueryExecutor']>[0]{
 let dataSet:DataSet|undefined
 const catalogs=new Map<string,DataView>(),creationAllowed=new Set<string>(),creationAttempts=new Set<string>()
 const context=(target:FileResourceTarget)=>{options.assertCurrent();const catalog=catalogs.get(target.key);if(!catalog||catalog.dataSet!==dataSet||locate(catalog,target.key).catalogPath!==target.fields['catalogPath'])throw new Error('JSON_DOCUMENT_TARGET: 正式目录的文件定位已变化，请重开');return catalog}
 const pendingCreate=(target:FileResourceTarget)=>{const catalog=context(target);return creationAllowed.has(target.key)&&catalog.dirtyTracking.isPendingCreate(target.key)&&catalog.addActionState()==='enabled'}
 return createFileResourceAdapterExecutor({resourceId:JSON_DOCUMENT_RESOURCE_ID,contentField:'content',
  target:view=>{
   options.assertCurrent();const id=view.queryContext['jsonId'],catalog=view.dataSet?.getView('Base_JsonData')
   if(typeof id!=='string'||!catalog||dataSet&&dataSet!==view.dataSet)throw new Error('JSON_DOCUMENT_TARGET: 目录实例身份不匹配')
   dataSet=view.dataSet;const {fileName,catalogPath}=locate(catalog,id);assertOpenedDocument(view,id,catalogPath)
   if(!catalogs.has(id)&&view.queryContext['create']===true){assertCreate(catalog,id,fileName);creationAllowed.add(id)}
   catalogs.set(id,catalog)
   return {key:id,fields:{jsonId:id,fileName,catalogPath}}
  },
  assertCurrent:target=>{if(target)context(target);else options.assertCurrent()},canCreate:pendingCreate,canDelete:()=>false,
  canWrite:target=>{const catalog=context(target),row=catalog.rows.find(candidate=>catalog.getPkKey(candidate)===target.key);return pendingCreate(target)||!!row&&catalog.editActionState(row)==='enabled'},
  transport:{
   read:async target=>{
    context(target)
    try{
     const text=await options.api.readTextFile({appType:'jsondatapath',customPath:'',fileName:String(target.fields['fileName'])})
     context(target)
     const creating=pendingCreate(target)
     if(creating&&!creationAttempts.has(target.key))throw new Error('JSON_DOCUMENT_CREATE_CONFLICT: 待新增目录的文件名已被占用')
     if(!text.trim())throw new Error('JSON 文件正文为空，请核实原文件')
     // 新件核验不能接受损坏正文。已登记文件保留原文，供标准字段按权限显式修复。
     if(creating){
      try{parseJsonDocument(text)}
      catch(cause){throw new Error('JSON 文件正文格式无效，请核实原文件是否为完整的对象或数组',{cause})}
     }
     return {text,revision:null}
    }catch(error){
     context(target)
     if(pendingCreate(target)&&error instanceof LowcodeApiError&&error.code===404)return null
     throw error
    }
   },
   write:async({target,text,baseline})=>{
    try{
     context(target)
     parseJsonDocument(text)
     if(baseline!==null&&pendingCreate(target))throw new Error('JSON_DOCUMENT_CREATE_CONFLICT: 新增目录确认前不能覆盖文件')
    }catch(error){throw new FileMutationNotDispatchedError(error)}
    // 首次请求和回退请求都须在异步拦截后核对原目录行及本次写入许可。
    const catalog=context(target)
    const row=catalog.rows.find(item=>catalog.getPkKey(item)===target.key)
    const assertReady=()=>{
     if(!row||context(target)!==catalog||!catalog.rows.includes(row))throw new Error('JSON_DOCUMENT_TARGET: 原目录行已变化')
     if(baseline===null){
      if(!pendingCreate(target))throw new Error('JSON_DOCUMENT_CREATE: 新增许可已失效')
     }else if(catalog.dirtyTracking.isPendingCreate(target.key)||catalog.editActionState(row)!=='enabled'){
      throw new Error('JSON_DOCUMENT_TARGET: 原目录编辑许可已失效')
     }
    }
    const command={appType:'jsondatapath' as const,customPath:'',fileName:String(target.fields['fileName']),text,assertReady}
    if(baseline===null){
     try{await options.fileUpload.uploadTextVersion(command)}
     catch(error){
      if(isDocumentMutationUnknown(error))creationAttempts.add(target.key)
      throw error
     }
     creationAttempts.add(target.key)
    }else await options.fileUpload.uploadWorkingText(command)
    context(target)
   },
   isUnknown:isDocumentMutationUnknown,
  },
 })
}

/** 新增只写自身 ID 文件。后置目录必须仍指向该文件，不能拿同键替代文件接续编辑。 */
export function assertCreatedJsonDocument(catalog:DataView,id:string):void{
 if(catalog.dirtyTracking.isPendingCreate(id)||locate(catalog,id).catalogPath!==''){
  throw new Error('JSON_DOCUMENT_TARGET: 新增目录未指向原文件，请核实登记')
 }
}

/** 首次查询可能延后，命名视图必须沿用打开时的目录键、原路径与创建意图。 */
const openedDocuments=new WeakMap<DataView,Readonly<{jsonId:string;create:boolean;catalogPath:string|null|undefined}>>()
function assertOpenedDocument(view:DataView,id:string,path:string|null|undefined):void{
 const opened=openedDocuments.get(view)
 if(opened?.jsonId!==id||opened.catalogPath!==path||view.queryContext['jsonId']!==id||view.queryContext['create']!==opened.create){
  throw new Error('JSON_DOCUMENT_TARGET: 文档视图目标不可改绑')
 }
}
