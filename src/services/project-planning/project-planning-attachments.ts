/**
 * @module app:services/project-planning-attachments
 * 职责：识别 DOCX 策划附件并声明预期的上传输入和引用结果。
 * 边界：当前上传入口直接拒绝，尚缺写前镜像、原次日志、回读和补偿合同。
 * AI用途：核对附件引用所需字段，不能据文件识别成功认定模型已收到附件。
 */

export type ProjectPlanningAttachmentUploadResult = Readonly<{
  planningAttachmentRef: string
  originalFilename: string
  contentType?: string
  sizeBytes: number
  createdAt?: string
  updatedAt?: string
}>

/** 指定目标项目和本地文件的上传意图，当前入口拒绝派发。 */
export type UploadProjectPlanningAttachmentCommand = Readonly<{
  projectId: string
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
