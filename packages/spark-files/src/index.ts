/**
 * @module @spark-appworks/spark-files:index
 * 职责：提供文件原次上传与确认合同。
 * 边界：传输由命令适配注入，路径登记和发布另行确认。
 * AI用途：由已装配的命令保存原件和回执，消费核验后的结果。
 */
export {FileUploadAttempt, FileUploadUnconfirmed} from './upload-attempt'
export {fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, isFileBasename, parseFileSnapshotVersion} from './snapshot'

export {verifyRegisteredFile, type RegisteredFile} from './registered-file'

export {FileReferences, type FileReferenceList} from './file-references'
