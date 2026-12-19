/**
 * @module app:lowcode/page-delivery/file-transport
 * 职责：为已选项目提供工具文件的读取、写入和版本传输。
 * 边界：传输受项目和路径范围限制，快照版本号不能代替发布指针。
 * AI用途：核对目标应用、文件名、版本及传输前检查。
 */
import { LowcodeApiError } from '@/platform-adapters/api'
import { formatFileSnapshotName } from '@/platform-adapters/api/design/lowcode-file-identity'
import { lowcodeApi, lowcodeDesignFileUpload } from '../lowcode-http'
import { readScopedRuntimeFile } from '../project/scoped-file-read'

/** 指定应用、文件路径、版本与原文的快照请求，可在传输前复核来源。 */
type PageToolVersionUpload = Readonly<{
  /** 明确指定请求关联的应用身份，独立于企业身份。 */
  appId: string;
    /** 本次文件资源的自定义位置。 */
    customPath: string;
    /** 在目标资源或版本内定位文件的名称。 */
    fileName: string;
      /** 标识当前快照或声明的版本。 */
      version: number;
      /** 按目标文件读取或提交的正文。 */
      text: string
  /** 上传前确认目标与本次调用仍一致。 */
  assertReady?: () => void
}>

export function toolFilePath(applicationId: string, pageId: string): string {
  const id = pageId.trim()
  for (const segment of [applicationId, id]) {
    if (!segment || /[/\\]/.test(segment) || segment === '.' || segment === '..') {
      throw new Error('工具文件路径不是合法路径段')
    }
  }
  if (lowcodeApi.readRequestScope().headers['X-AppId'] !== applicationId) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 工作区所属应用与当前请求应用不一致')
  }
  return `${applicationId}/${id}`
}

function assertProjectFilePath(applicationId:string,customPath:string):string {
  const normalized=customPath.trim(),segments=normalized.split('/')
  if(normalized!==customPath||segments[0]!==applicationId||segments.length<2||/[\\%\u0000-\u001f\u007f?#]/.test(normalized)
    ||segments.some(segment=>segment.length===0||segment.trim()!==segment||segment==='.'||segment==='..'))throw new Error('文件快照路径必须属于当前应用')
  if(lowcodeApi.readRequestScope().headers['X-AppId']!==applicationId)throw new Error('SPARK_EXECUTION_SCOPE_STALE: 文件快照所属应用已失效')
  return normalized
}

export function createPageToolFilesIo(projectId:string){
  const appId=projectId.trim()
  return {
    list:async(app:string,page:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const folderPath=toolFilePath(appId,page)
      try {
        return (await lowcodeApi.design.listFiles({appType:'designfile',folderPath})).map(file=>file.name)
      } catch (error) {
        // 新工具首次写入前目录尚未生成。只接纳服务明确返回的目录不存在。
        if(error instanceof LowcodeApiError && error.code===1003
          && /^(?:\[1003\]\s*)?文件夹路径不存在$/.test(error.message)) return []
        throw error
      }
    },
    read:async(app:string,page:string,name:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      if(name.length===0||name!==name.trim()||name==='.'||name==='..'||/[\\/\u0000-\u001f\u007f]/.test(name))throw new Error('FILE_SCOPE: 文件名无效')
      const customPath=toolFilePath(appId,page),locator={appType:'designfile',customPath,fileName:name} as const
      return await readScopedRuntimeFile({
        projectId: appId, staleMessage: '工具文件请求所属应用已失效',
        readText: () => lowcodeApi.design.readTextFile(locator),
      })
    },
    upload:async(command:Readonly<{appId:string;pageId:string;fileName:string;text:string;replace?:true}>)=>{
      if(command.appId!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const file = {customPath:toolFilePath(appId,command.pageId),fileName:command.fileName,text:command.text}
      if(command.replace) await lowcodeDesignFileUpload.uploadWorkingText(file)
      else await lowcodeDesignFileUpload.uploadTextVersion(file)
    },
    restoreWorkingFile:async(command:Readonly<{appId:string;pageId:string;fileName:string;text:string}>)=>{
      if(command.appId!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      const file={customPath:toolFilePath(appId,command.pageId),fileName:command.fileName,text:command.text}
      await lowcodeDesignFileUpload.uploadWorkingText(file)
    },
    listVersions:async({appId:app,customPath,fileName}:{appId:string;customPath:string;fileName:string})=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      return [...await lowcodeApi.design.listFileVersions({appType:'designfile',customPath:assertProjectFilePath(appId,customPath),fileName})]
    },
    uploadVersion:async({appId:app,customPath,fileName,version,text,assertReady}:PageToolVersionUpload)=>{
      if(app!==appId||!Number.isSafeInteger(version)||version<1)throw new Error('FILE_SCOPE: 快照应用或版本号无效')
      await lowcodeDesignFileUpload.uploadTextVersion({customPath:assertProjectFilePath(appId,customPath),
        fileName:formatFileSnapshotName(version,fileName),text,...(assertReady ? {assertReady} : {})})
    },
    readVersion:async({appId:app,customPath,fileName,version}:{appId:string;customPath:string;fileName:string;version:number}):Promise<string|null>=>{
      if(app!==appId||!Number.isSafeInteger(version)||version<0)throw new Error('FILE_SCOPE: 快照应用或版本号无效')
      const path=assertProjectFilePath(appId,customPath)
      const versionedName=formatFileSnapshotName(version,fileName)
      const locator={appType:'designfile',customPath:path,fileName:versionedName} as const
      return await readScopedRuntimeFile({
        projectId: appId,
        staleMessage: '文件快照所属应用已失效',
        readText:async()=>{
          const bytes=await lowcodeApi.design.readFileBytes(locator)
          return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
        },
      })
    },
    remove:async(app:string,page:string,name:string)=>{
      if(app!==appId)throw new Error('FILE_SCOPE: appId 不匹配')
      await lowcodeApi.design.removeFile({appType:'designfile',customPath:toolFilePath(appId,page),fileName:name})
    },
  }
}
