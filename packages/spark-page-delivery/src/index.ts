/**
 * @module @spark-appworks/spark-page-delivery:index
 * 职责：页面工具发布清单、快照核对与原次恢复。
 * 边界：保留原浏览器发布范围与互斥。发布清单不能替代正式授权，适配器仍负责原视图装配。
 * AI用途：按节点核对清单及整组快照。
 */
export {type PageToolPublicationFileSource, type PageToolPublicationScenarioSource, type PageToolPublicationCall, type PageToolPublicationManifest, createPageToolPublicationManifest, createPageToolDatasetPublicationManifest, parsePageToolPublicationManifest, PageToolPublication, withPageToolPublication, pendingPageToolPublication} from './page-tool-publication'
