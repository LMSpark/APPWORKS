/**
 * @module app:lowcode/tenant/enterprise-catalog
 * 职责：在认证目录中装配企业配置的正式查询模型。
 * 边界：无应用目录不借用业务应用身份，配置读取仍受本次查询约束。
 * AI用途：核对企业配置从目录进入当前工作区的正式来源。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {loadCatalogDataSet} from '../data-space/catalog-dataview'

/** 目录作用域装配入驻场景的企业模型视图；企业配置读写不依赖当前应用。调用方负责释放。 */
export async function loadLowcodeEnterpriseCatalog(assertCallerCurrent: () => void): Promise<DataSet> {
  return loadCatalogDataSet('Base_Enterprise_Info', 'enterpriseRegistration', assertCallerCurrent)
}
