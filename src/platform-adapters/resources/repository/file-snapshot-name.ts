/**
 * @module app:platform-adapters/resources/repository/file-snapshot-name
 * 职责：向页面提供设计文件快照的统一命名函数。
 * 边界：复用设计 API 的版本号和精确文件名校验，快照名本身不能证明版本已经发布。
 * AI用途：核对历史文件时用原文件名与非负安全整数版本号生成同一快照名。
 */
export { formatFileSnapshotName } from '@/platform-adapters/api/design/lowcode-file-identity'
