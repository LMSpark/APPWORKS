/**
 * @module app:services/project-planning-attachments
 * 职责：识别 DOCX 策划附件并声明预期的上传输入和引用结果。
 * 边界：当前上传入口直接拒绝，尚缺写前镜像、原次日志、回读和补偿合同。
 * AI用途：核对附件引用所需字段，不能据文件识别成功认定模型已收到附件。
 */

/** 约定上传完成后应返回的策划附件引用与文件信息，当前上传入口尚未开放。 */
export type ProjectPlanningAttachmentUploadResult = Readonly<{
  /** 关联策划输入与原附件的引用。 */
  planningAttachmentRef: string
  /** 上传前的附件名称。 */
  originalFilename: string
  /** 描述附件媒体类型的声明。 */
  contentType?: string
  /** 以字节计量的附件大小。 */
  sizeBytes: number
  /** 附件记录建立的时间。 */
  createdAt?: string
  /** 附件最近变更时间。 */
  updatedAt?: string
}>

/** 指定目标项目和本地文件的上传意图，当前入口拒绝派发。 */
export type UploadProjectPlanningAttachmentCommand = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 本次实际提交的策划附件。 */
  file: File
}>

export function isProjectPlanningDocumentFile(file: File): boolean {
  return file.name.trim().toLowerCase().endsWith('.docx')
}

export function uploadProjectPlanningAttachment(
  command: UploadProjectPlanningAttachmentCommand,
): Promise<ProjectPlanningAttachmentUploadResult> {
  void command
  return Promise.reject(new Error('lowcode 文件上传接口不满足写前镜像、journal、readback 与补偿门禁'))
}
