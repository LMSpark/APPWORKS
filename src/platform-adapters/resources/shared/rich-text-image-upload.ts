/**
 * @module app:platform-adapters/resources/shared/rich-text-image-upload
 * 职责：向富文本编辑器提供绑定到宿主数据集的图片上传命令资源。
 * 边界：复用原上传资源及其回执核验，不另建文件接口，未知结果不得自动重发。
 * AI用途：接入上传时核对原命令和已确认的图片路径，正文是否仍可插入由编辑实例判断。
 */
export { RichTextImageUploadResource } from '@/platform-adapters/api'
