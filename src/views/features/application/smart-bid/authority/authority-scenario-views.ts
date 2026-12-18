/**
 * @module app:views/features/application/smart-bid/authority/authority-scenario-views
 * 职责：按已登记模型组装企业委托、资料原版和用途决定的命名视图。
 * 边界：只配置查询用途和字段，不授予企业资料或代表权限。
 * AI用途：区分代表委托登记、资料原版、版本历史与使用决定所需的命名视图。
 */
import {authorityGrantRegistrationView} from './authority-grant-registration-reader'
import {resourceUseRegistrationView} from './resource-use-registration-reader'
import {resourceVersionHistoryView,resourceVersionReadView} from './resource-version-reader'

/** 主键和字段定义由正式模型登记提供。 */
export function authorityScenarioViews(primaryKeys:Readonly<Record<'AuthorityGrant'|'ResourceVersion'|'ResourceUseDecision',string>>){
 return {
  AuthorityGrant:{originalRegistration:authorityGrantRegistrationView(primaryKeys.AuthorityGrant)},
  ResourceVersion:{
   originalVersion:resourceVersionReadView(primaryKeys.ResourceVersion),
   versionHistory:resourceVersionHistoryView(primaryKeys.ResourceVersion),
  },
  ResourceUseDecision:{originalRegistration:resourceUseRegistrationView(primaryKeys.ResourceUseDecision)},
 }
}
