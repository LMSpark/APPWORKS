/**
 * @module app:lowcode/page-delivery/page-tool-file-dataview
 * 职责：把工作文件和目录查询绑定到正式文件资源视图。
 * 边界：仅提供数据包文件适配，业务读写仍由原视图执行。
 * AI用途：检查同一页面的工作文件、历史文件与目录各自的绑定身份。
 */
import {bindFileDirectoryQueryAdapter, createFileResourceAdapterExecutor, getOrCreateFileResourceView, type DataSet, type DataView, type FileResourceTarget, type FileResourceTransport} from '@spark-appworks/spark-data'
import {PageTool, ProjectToolResource, pageToolPublicationVersionKey, parsePageToolPublicationVersions,
  type PageToolFileName, type ProjectWorkspace} from '@spark-appworks/spark-project-model'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { BlueprintOwnerLease } from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'
import {createPageToolFilesIo} from '@/platform-adapters/page-delivery/file-transport'
import {FileMutationNotDispatchedError, hasFileMutationMayHaveApplied, isFileMutationUnconfirmed, markFileMutationMayHaveApplied} from '@/platform-adapters/api/design/file-mutation-state'
import {formatFileSnapshotName} from '@/platform-adapters/api/design/lowcode-file-identity'

const TABLE='ProjectToolFile'
type PageFileIo=ReturnType<typeof createPageToolFilesIo>
class PageToolSnapshotNotAppliedError extends Error {}
/** A binding can outlive a workspace holder. Capture the holder separately for each file request. */
export type PageToolFileBindingScope=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
  /** 在异步文件操作前保留执行域与目标。 */
  captureOperationScope?:()=>()=>void
}>
/** 允许进入发布流程的工具文件名或独立发布清单名。 */
export type PagePublicationFileName=PageToolFileName|'publication-manifest.json'

/** 由应用、工具、basename 和版本标识同一个 FileResource 目标；空版本表示工作文件。 */
export function createPageFileResourceTarget(input:Readonly<{
  appId:string;pageId:string;fileName:string;versionId?:string
}>):FileResourceTarget{
  const {appId,pageId,fileName,versionId=''}=input
  return {key:JSON.stringify([appId,pageId,fileName,versionId]),fields:{pageId,fileName,versionId},
    ...(versionId===''?{historyScope:JSON.stringify([appId,pageId])}:{})}
}

export function isSafePageToolFileBasename(value:unknown):value is string{
  return typeof value==='string'&&value.length>0&&value===value.trim()
    &&value!=='.'&&value!=='..'&&!/[\\/\u0000-\u001f\u007f]/.test(value)
}
export function isValidPageToolFilePageId(value:unknown):value is string{
  return typeof value==='string'&&value.length>0&&value===value.trim()&&
    !/[\\/%\u0000-\u001f\u007f?#]/.test(value)
}
function pageFileResourceIdentity(resource:FileResourceTarget):{pageId:string;fileName:string}{
  const pageId=resource.fields['pageId'],fileName=resource.fields['fileName']
  if(!isValidPageToolFilePageId(pageId)||!isSafePageToolFileBasename(fileName))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 来源文件身份无效')
  return {pageId,fileName}
}
function isPageToolFileName(value:unknown):value is PageToolFileName{
  return value==='rule.json'||value==='script.js'||value==='style.css'
}
function isPublicationFileName(value:unknown):value is PagePublicationFileName{
  return isPageToolFileName(value)||value==='publication-manifest.json'
}
/** Bind one fully identified page/file query to the formal file table in its DataSet. */
export function createPageFileResourceView(input:Readonly<{
  dataSet:DataSet
  appId:string
  pageId:string
  fileName:PageToolFileName
  versionId?:string
  workspace?:ProjectWorkspace
  rejectLocalDirty?:boolean
}>&PageToolFileBindingScope):DataView{
  return createPageFileView({...input,io:createPageToolFilesIo(input.appId),allowDirectoryEntry:false})
}

/** Bind the generated publication manifest through the same formal file DataView owner. */
export function createPagePublicationManifestFileView(input:Readonly<{
  dataSet:DataSet
  appId:string
  pageId:string
  workspace?:ProjectWorkspace
}>&PageToolFileBindingScope):DataView{
  return createPageFileView({...input,fileName:'publication-manifest.json',io:createPageToolFilesIo(input.appId),
    allowDirectoryEntry:false,allowPublicationManifest:true})
}

/** Creates the same FileResource executor for declared ProjectToolFile tables and named query clones. */
export function createPageToolFileResourceExecutor(input:Readonly<{
  appId:string
  workspace:ProjectWorkspace
  assertCurrent:()=>void
  readOnly?:boolean
}>):Parameters<DataView['bindQueryExecutor']>[0]{
  const io=createPageToolFilesIo(input.appId),transport=createPageFileTransport({appId:input.appId,io,assertCurrent:input.assertCurrent,workspace:input.workspace,rejectLocalDirty:true,requireExisting:true})
  return createFileResourceAdapterExecutor({resourceId:ProjectToolResource.resources.ProjectToolFile,contentField:'text',
    target:view=>{
      const appId=view.queryContext['appId']??input.appId,pageId=view.queryContext['pageId'],fileName=view.queryContext['fileName'],versionId=view.queryContext['versionId']??''
      if(appId!==input.appId||!isValidPageToolFilePageId(pageId)||!isPageToolFileName(fileName)
        ||typeof versionId!=='string'||versionId!==''&&!versionId.trim())throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 查询需绑定应用、工具、文件和发布版本')
      return createPageFileResourceTarget({appId,pageId,fileName,versionId})
    },
    canWrite:target=>input.readOnly!==true&&target.fields['versionId']===''&&isPageToolFileName(target.fields['fileName'])
      &&!input.workspace.project.findPageTool(String(target.fields['pageId']))?.isDirty(),
    canCreate:()=>false,
    canDelete:()=>false,
    transport,
    assertCurrent:()=>{input.assertCurrent();if(input.workspace.project.projectId!==input.appId)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 应用已改变')},
  })
}

/** Bind one safe basename from a complete directory listing for deletion through the same FileResource. */
export function createPageFileDirectoryEntryView(input:Readonly<{
  dataSet:DataSet
  appId:string
  pageId:string
  fileName:string
}>&PageToolFileBindingScope):DataView{
  if(!isSafePageToolFileBasename(input.fileName))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 目录文件名无效')
  return createPageFileView({...input,io:createPageToolFilesIo(input.appId),allowDirectoryEntry:true})
}

/** Bind the complete basename listing on the formal ProjectToolFile table. */
export function createPageFileDirectoryView(input:Readonly<{
  dataSet:DataSet
  appId:string
  pageId:string
}>&PageToolFileBindingScope):DataView{
  const {dataSet,appId,pageId,assertCurrent}=input,io=createPageToolFilesIo(input.appId)
  const table=assertProjectToolFileTable(dataSet)
  if(!isValidPageToolFilePageId(pageId))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 页面身份无效')
  const view=table.getOrCreateView(`directory-${encodeURIComponent(pageId)}`)
  view.queryContext={...view.queryContext,appId,pageId,customPath:`${appId}/${pageId}`}
  bindFileDirectoryQueryAdapter(view,{resourceId:ProjectToolResource.resources.ProjectToolFile,
    target:current=>{
      const targetAppId=String(current.queryContext['appId']??''),targetPageId=String(current.queryContext['pageId']??''),customPath=String(current.queryContext['customPath']??'')
      if(targetAppId!==appId||targetPageId!==pageId||customPath!==`${appId}/${pageId}`)throw new Error('PAGE_TOOL_FILE_DIRECTORY_SCOPE: 目录目标身份无效')
      return {key:JSON.stringify([targetAppId,targetPageId]),fields:{appId:targetAppId,pageId:targetPageId}}
    },
    list:async target=>{
      const assertOperation=captureFileOperation(input)
      const names=await io.list(String(target.fields['appId']),String(target.fields['pageId']))
      assertOperation()
      return names
    },assertCurrent})
  return view
}

const FILE_OWNER_NOT_READY = 'PAGE_TOOL_FILE_VIEW_SCOPE: 当前 DataSet 未就绪'
const FILE_OWNER_FORMAL_NOT_READY = 'PAGE_TOOL_FILE_VIEW_SCOPE: 当前正式 DataSet 未就绪'
const FILE_VIEW_ROW_MISSING = 'PAGE_TOOL_FILE_VIEW_ROW: 当前文件 DataView 尚未按目标身份加载'

/** 原页面中待处理的工具文件名称和待核对内容。 */
export type PendingPageToolFileTarget = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: PageToolFileName
  /** 按目标文件读取或提交的正文。 */
  text: unknown
}>

function requireBlueprintFileOwner(
  lease: BlueprintOwnerLease | undefined,
  blueprint: BlueprintWorkspaceDataView | undefined,
  message: string,
): { lease: BlueprintOwnerLease; blueprint: BlueprintWorkspaceDataView } {
  if (!lease || !blueprint || lease.blueprint !== blueprint) throw new Error(message)
  return { lease, blueprint }
}

/** 按当前蓝图 owner 打开一个工作文件 DataView。owner 与 DataView 不是同一条时失败。 */
export function openBlueprintPageFileView(input: Readonly<{
  lease: BlueprintOwnerLease | undefined
  blueprint: BlueprintWorkspaceDataView | undefined
  pageId: string
  fileName: PageToolFileName
}>): DataView {
  const owner = requireBlueprintFileOwner(input.lease, input.blueprint, FILE_OWNER_NOT_READY)
  return createPageFileResourceView({
    dataSet: owner.blueprint.dataSet,
    appId: owner.blueprint.projectId,
    pageId: input.pageId,
    fileName: input.fileName,
    workspace: owner.lease.workspace,
    ...BlueprintWorkspaceDataView.ownerLeasePageFileScope(owner.lease),
  })
}

/** 只定位已加载的原文件 DataView，不重新绑定。 */
export function loadedBlueprintPageFileView(input: Readonly<{
  lease: BlueprintOwnerLease | undefined
  blueprint: BlueprintWorkspaceDataView | undefined
  pageId: string
  fileName: PageToolFileName
  assertCurrent: (lease: BlueprintOwnerLease) => void
}>): DataView {
  const owner = requireBlueprintFileOwner(input.lease, input.blueprint, FILE_OWNER_NOT_READY)
  input.assertCurrent(owner.lease)
  const view = owner.blueprint.dataSet.getView(TABLE, pageFileResourceViewId(input.pageId, input.fileName))
  if (!view || view.destroyed) throw new Error(FILE_VIEW_ROW_MISSING)
  return view
}

/** 文件创建、删除和补偿使用的当次租约 scope。 */
export function blueprintPageFileOperationScope(input: Readonly<{
  lease: BlueprintOwnerLease | undefined
  blueprint: BlueprintWorkspaceDataView | undefined
  pageId: string
}>): Readonly<{
  dataSet: DataSet
  appId: string
  pageId: string
  assertCurrent: () => void
  viewScope: PageToolFileBindingScope
}> {
  const owner = requireBlueprintFileOwner(input.lease, input.blueprint, FILE_OWNER_FORMAL_NOT_READY)
  return {
    dataSet: owner.blueprint.dataSet,
    appId: owner.blueprint.projectId,
    pageId: input.pageId,
    assertCurrent: BlueprintWorkspaceDataView.captureOwnerLeaseOperation(owner.lease),
    viewScope: BlueprintWorkspaceDataView.ownerLeasePageFileScope(owner.lease),
  }
}

/** 扫描正式 ProjectToolFile 上待提交或未确认的工作文件。default 视图不计入。 */
export function pendingPageToolFileTargets(dataSet: DataSet | undefined): PendingPageToolFileTarget[] {
  const table = dataSet?.getTable(TABLE)
  if (!table) return []
  const targets = table.viewList.flatMap(view => view.viewId === 'default' ? [] : view.rows.flatMap(row => {
    const id = view.getPkKey(row)
    const pageId = row['pageId']
    const fileName = row['fileName']
    if (id === undefined || typeof pageId !== 'string' || !pageId || !isPageToolFileName(fileName)) return []
    const edited = view.getEditingRow(id) ?? row
    return view.hasUnconfirmedSave || view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)
      ? [{ view, pageId, fileName, text: edited['text'] }]
      : []
  }))
  return [...new Map(targets.map(target => [`${target.pageId}/${target.fileName}`, target])).values()]
}

/** 一次全部保存仅覆盖开始时的文件查询和工作稿。后改正文留给下次明确保存。 */
export type PageFileBatchCheck = (view: DataView) => boolean

export function capturePendingPageFiles(dataSet: DataSet | undefined): PageFileBatchCheck {
  const checks = new Map<DataView, () => boolean>()
  for (const { view, pageId, fileName, text } of pendingPageToolFileTargets(dataSet)) {
    const row = view.currentRow
    const id = row && view.getPkKey(row)
    if (!row || id === null || id === undefined || row['pageId'] !== pageId || row['fileName'] !== fileName || view.rows.length !== 1) {
      throw new Error('PAGE_TOOL_FILE_SAVE_ROW: 无法唯一定位本轮文件')
    }
    const assertQuery = view.captureReadResult()
    const recovering = view.hasUnconfirmedSave
    checks.set(view, () => {
      assertQuery()
      if (view.currentRow !== row || view.rows.length !== 1 || view.getPkKey(row) !== id ||
        row['pageId'] !== pageId || row['fileName'] !== fileName || view.hasUnconfirmedSave !== recovering) {
        throw new Error('PAGE_TOOL_FILE_SAVE_STALE: 本轮文件查询或提交状态已变化')
      }
      return Object.is((view.getEditingRow(id) ?? row)['text'], text)
    })
  }
  return view => checks.get(view)?.() ?? false
}

export function hasPendingPageFileViews(dataSet: DataSet): boolean {
  return pendingPageToolFileTargets(dataSet).length > 0
}

export function hasUnconfirmedPageFileViews(dataSet: DataSet): boolean {
  return dataSet.getTable(TABLE)?.viewList.some(view => view.viewId !== 'default' && view.hasUnconfirmedSave) === true
}

/** 标准工作文件的固定 basename 可直接区分。额外目录条目用独立前缀与转义分隔符区分。 */
export function pageFileResourceViewId(pageId:string,fileName:string):string{
  return isPublicationFileName(fileName)
    ? `page-${encodeURIComponent(pageId)}-${encodeURIComponent(fileName)}`
    : directoryEntryViewId(pageId,fileName)
}

function directoryEntryViewId(pageId:string,fileName:string):string{
  return `file-entry:${encodeURIComponent(pageId)}:${encodeURIComponent(fileName)}`
}

function createPageFileView(input:Readonly<{
  dataSet:DataSet
  appId:string
  pageId:string
  fileName:string
  io:PageFileIo
  versionId?:string
  allowDirectoryEntry:boolean
  workspace?:ProjectWorkspace
  rejectLocalDirty?:boolean
  allowPublicationManifest?:boolean
}>&PageToolFileBindingScope):DataView{
  const {dataSet,appId,pageId,io,assertCurrent}=input,resourceFileName=input.fileName
  const isAllowedFile=(value:unknown)=>input.allowDirectoryEntry||isPageToolFileName(value)
    ||input.allowPublicationManifest===true&&value==='publication-manifest.json'
  if(!isSafePageToolFileBasename(resourceFileName)||!isAllowedFile(resourceFileName))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 文件名无效')
  if(!isValidPageToolFilePageId(pageId))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 页面身份无效')
  const formalTable=assertProjectToolFileTable(dataSet)
  const target=(view:DataView)=>{
    const targetAppId=view.queryContext['appId']??appId,targetPageId=String(view.queryContext['pageId']??''),fileName=view.queryContext['fileName']
    if(targetAppId!==appId)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 应用身份与绑定资源不一致')
    if(!isValidPageToolFilePageId(targetPageId)||!isSafePageToolFileBasename(fileName)||!isAllowedFile(fileName))throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 查询需绑定页面和文件')
    const versionId=view.queryContext['versionId']??''
    if(typeof versionId!=='string'||versionId!==''&&!versionId.trim())throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 发布目标无效')
    return createPageFileResourceTarget({appId:targetAppId,pageId:targetPageId,fileName,versionId})
  }
  const transport=createPageFileTransport({appId,io,assertCurrent,
    ...(input.captureOperationScope?{captureOperationScope:input.captureOperationScope}:{}),
    ...(input.workspace?{workspace:input.workspace}:{}),history:!input.allowDirectoryEntry})
  const versionId = input.versionId ?? ''
  const workingViewId = input.allowDirectoryEntry
    ? directoryEntryViewId(pageId,resourceFileName)
    : pageFileResourceViewId(pageId,resourceFileName)
  const viewId = versionId ? `${workingViewId}:${encodeURIComponent(versionId)}` : workingViewId
  const view=getOrCreateFileResourceView({dataSet,tableName:TABLE,viewId,resourceId:ProjectToolResource.resources.ProjectToolFile,
    columns:formalTable.columns,contentField:'text',queryContext:{appId,pageId,fileName:resourceFileName,versionId},target,transport,assertCurrent,
    ...(versionId ? {canCreate:()=>false,canWrite:()=>false,canDelete:()=>false} : {}),
    ...(input.allowDirectoryEntry?{canCreate:()=>false}:{}),
    ...(input.rejectLocalDirty?{canWrite:resource=>resource.fields['versionId']===''&&(!isPageToolFileName(resource.fields['fileName'])||!input.workspace?.project.findPageTool(String(resource.fields['pageId']))?.isDirty())}:{}),
    ...(input.allowDirectoryEntry?{canWrite:()=>false,canDelete:()=>true}:{})})
  return view
}

function captureFileOperation(scope:PageToolFileBindingScope):()=>void{
  const assertOperation=scope.captureOperationScope?.()??scope.assertCurrent
  assertOperation()
  return assertOperation
}

function createPageFileTransport(input:Readonly<{appId:string;io:PageFileIo;workspace?:ProjectWorkspace;history?:boolean;rejectLocalDirty?:boolean;requireExisting?:boolean}>&PageToolFileBindingScope):FileResourceTransport{
  const {appId,io,workspace}=input
  const history:NonNullable<FileResourceTransport['history']>={
    isDefiniteRejection: error => error instanceof PageToolSnapshotNotAppliedError,
    list:async resource=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=knownPageFileResourceIdentity(resource)
      const versions=await io.listVersions({appId,customPath:`${appId}/${filePage}`,fileName})
      assertCurrent()
      return versions.map(item=>({version:item.version,fileName:item.fileName,lastModified:item.lastModified}))},
    preview:async(resource,version)=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=knownPageFileResourceIdentity(resource),numeric=Number(version)
      if(!Number.isSafeInteger(numeric)||numeric<0)throw new Error('FILE_RESOURCE_VERSION: 版本号无效')
      const text=await io.readVersion({appId,customPath:`${appId}/${filePage}`,fileName,version:numeric})
      assertCurrent()
      if(text===null)throw new Error('FILE_RESOURCE_VERSION_MISSING: 历史文件不存在')
      return text},
    create:async(resource,text,onAttempt)=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=knownPageFileResourceIdentity(resource),customPath=`${appId}/${filePage}`
      const versions=await io.listVersions({appId,customPath,fileName});assertCurrent()
      const version=Math.max(0,...versions.map(item=>item.version))+1,versionedFileName=formatFileSnapshotName(version,fileName)
      if(!Number.isSafeInteger(version)||version<1||versions.some(item=>item.version===version&&item.fileName===versionedFileName))throw new Error('FILE_RESOURCE_VERSION: 快照版本无效或冲突')
      onAttempt({version,fileName:versionedFileName});assertCurrent()
      try {
        await io.uploadVersion({appId,customPath,fileName,version,text,assertReady: () => {
          assertCurrent()
          onAttempt.assertDispatchCurrent()
        }})
      } catch (error) {
        if (error instanceof FileMutationNotDispatchedError && !hasFileMutationMayHaveApplied(error)) {
          throw new PageToolSnapshotNotAppliedError(error.message, {cause:error})
        }
        throw error
      }
      assertCurrent();const [after,readback]=await Promise.all([io.listVersions({appId,customPath,fileName}),io.readVersion({appId,customPath,fileName,version})]);assertCurrent()
      if(!after.some(item=>item.version===version&&item.fileName===versionedFileName)||readback!==text)throw new Error(`FILE_RESOURCE_VERSION_UNCONFIRMED: ${versionedFileName} 目录或原文回读不一致`)},
    verify:async(resource,attempt,text)=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=knownPageFileResourceIdentity(resource),customPath=`${appId}/${filePage}`,version=Number(attempt.version)
      if(!Number.isSafeInteger(version)||version<1||attempt.fileName!==formatFileSnapshotName(version,fileName))return false
      const [versions,readback]=await Promise.all([io.listVersions({appId,customPath,fileName}),io.readVersion({appId,customPath,fileName,version})])
      assertCurrent()
      return versions.some(item=>item.version===version&&item.fileName===attempt.fileName)&&readback===text},
  }
  return {
    read:async resource=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=pageFileResourceIdentity(resource),versionId=resource.fields['versionId']
      let text:string|null
      if(typeof versionId==='string'&&versionId){
        if(!isPublicationFileName(fileName))throw new Error('PAGE_TOOL_FILE_VERSION_SCOPE: 只有发布文件具有发布快照')
        const versions=parsePageToolPublicationVersions(versionId)
        const key=pageToolPublicationVersionKey(fileName),version=versions[key]
        if(version===null)throw new Error(`发布指针缺少 ${fileName}`)
        const customPath = `${appId}/${filePage}`
        text = await io.readVersion({appId, customPath, fileName, version})
        assertCurrent()
        if (text === null) throw new Error(`FILE_RESOURCE_VERSION_MISSING: 发布快照 ${customPath}/${formatFileSnapshotName(version,fileName)} 不存在`)
      } else {
        text = await io.read(appId, filePage, fileName)
        assertCurrent()
        if (text === null && input.requireExisting) throw new Error(`FILE_RESOURCE_MISSING: 工具文件 ${filePage}/${fileName} 不存在`)
      }
      const page=workspace?.project.findPageTool(filePage)
      const localDirty=page?.isDirty()??false
      let localText:string|null=null
      if(page&&isPageToolFileName(fileName))try{localText=page.getFileText(fileName)}catch(error){
        if(!(error instanceof Error)||!error.message.startsWith('PAGE_TOOL_FILE_FIELD_HIDDEN:'))throw error
        // Text is optional projection metadata; hidden text is never copied into the resource row.
      }
      return text===null?null:{text,revision:typeof versionId==='string'&&versionId?versionId:'0',
        fields:{localDirty,localText}}},
    write:async({target:resource,text,baseline})=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=pageFileResourceIdentity(resource)
      if(!isPublicationFileName(fileName)||resource.fields['versionId']!=='')throw new Error('PAGE_TOOL_FILE_WRITE_SCOPE: 只有工作发布文件允许写入')
      if(fileName==='rule.json')new PageTool({pageId:filePage}).hydrateFileText(fileName,text)
      const toolFileName=isPageToolFileName(fileName)?fileName:undefined
      const page=workspace?.project.findPageTool(filePage),localText=toolFileName===undefined?null:page?.getFileText(toolFileName)
      const localDirty=toolFileName!==undefined&&page?.getDirtyFileNames().includes(toolFileName)===true
      if(input.rejectLocalDirty&&localDirty)throw new Error('PAGE_TOOL_CONFLICT: 工具文件有本地编辑')
      await io.upload({appId,pageId:filePage,fileName,text,...(baseline === null ? {} : {replace:true as const})})
      try{assertCurrent()}catch(error){throw markFileMutationMayHaveApplied(error)}
      if(input.rejectLocalDirty&&toolFileName!==undefined
        &&(workspace?.project.findPageTool(filePage)!==page||page?.getFileText(toolFileName)!==localText
        ||page?.getDirtyFileNames().includes(toolFileName)))throw markFileMutationMayHaveApplied(new Error('PAGE_TOOL_CONFLICT: 工具文件保存期间本地内容已变化'))},
    retryEquivalentWrite:async({target:resource,text,baseline:_baseline})=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=pageFileResourceIdentity(resource)
      if(!isPageToolFileName(fileName)||resource.fields['versionId']!=='')throw new Error('PAGE_TOOL_FILE_RETRY_SCOPE: 仅工作文件替换允许同内容补偿')
      const page=workspace?.project.findPageTool(filePage),localText=page?.getFileText(fileName)
      const localDirty=page?.getDirtyFileNames().includes(fileName)===true
      if(input.rejectLocalDirty&&localDirty)throw new Error('PAGE_TOOL_CONFLICT: 工具文件有本地编辑')
      await io.upload({appId,pageId:filePage,fileName,text,replace:true})
      try{assertCurrent()}catch(error){throw markFileMutationMayHaveApplied(error)}
      if(input.rejectLocalDirty&&(workspace?.project.findPageTool(filePage)!==page||page?.getFileText(fileName)!==localText
        ||page?.getDirtyFileNames().includes(fileName)))throw markFileMutationMayHaveApplied(new Error('PAGE_TOOL_CONFLICT: 工具文件补偿期间本地内容已变化'))},
    remove:async({target:resource})=>{
      const assertCurrent=captureFileOperation(input),{pageId:filePage,fileName}=pageFileResourceIdentity(resource)
      await io.remove(appId,filePage,fileName)
      try{assertCurrent()}catch(error){throw markFileMutationMayHaveApplied(error)}},
    onWriteConfirmed:(resource,text,baseline)=>{const {pageId:filePage,fileName}=pageFileResourceIdentity(resource)
      if(!isPageToolFileName(fileName)||resource.fields['versionId']!=='')return
      const page=workspace?.project.findPageTool(filePage),previousLocal=baseline?.fields?.['localText']
      if(page&&typeof previousLocal==='string'&&page.getFileText(fileName)===previousLocal)page.hydrateFileText(fileName,text)
      workspace?.notifyPageFileChanged(filePage,fileName)},
    isUnknown:isFileMutationUnconfirmed,
    ...(input.history===false?{}:{history}),
  }
}

function assertProjectToolFileTable(dataSet:DataSet){
  const table=dataSet.getTable(TABLE)
  if(table?.resourceType!=='file'||table.resourceId!==ProjectToolResource.resources.ProjectToolFile||table.modelBinding!==undefined
    ||!table.columns.some(column=>column.name==='fileKey'&&column.isPrimaryKey)||!table.columns.some(column=>column.name==='text')){
    throw new Error('PAGE_TOOL_FILE_MAPPING: 正式 ProjectToolFile 映射缺失或无效')
  }
  return table
}
function knownPageFileResourceIdentity(resource:FileResourceTarget):{pageId:string;fileName:PagePublicationFileName}{
  const {pageId,fileName}=pageFileResourceIdentity(resource)
  if(!isPublicationFileName(fileName))throw new Error('PAGE_TOOL_FILE_HISTORY_SCOPE: 只有发布文件具有版本历史')
  return {pageId,fileName}
}
