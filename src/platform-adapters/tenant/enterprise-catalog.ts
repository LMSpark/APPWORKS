/**
 * @module app:lowcode/tenant/enterprise-catalog
 * 职责：在无应用的认证目录中装配企业配置正式模型。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {loadCatalogDataSet} from '../data-space/catalog-dataview'

/** 目录作用域装配入驻场景的企业模型视图；企业配置读写不依赖当前应用。调用方负责释放。 */
export async function loadLowcodeEnterpriseCatalog(assertCallerCurrent: () => void): Promise<DataSet> {
  return loadCatalogDataSet('Base_Enterprise_Info', 'enterpriseRegistration', assertCallerCurrent)
}
