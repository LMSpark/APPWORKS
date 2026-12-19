/**
 * @module app:views/features/application/smart-bid/authority/published-enterprise-owner
 * 职责：从当前低码认证会话取得已发布企业页的企业身份。
 * 边界：必须有企业主键，人员所属企业若存在须一致，外部绑定不能覆盖会话。
 * AI用途：编制和审定共用原企业核验，企业变化或人员归属冲突后停止使用旧证明。
 */
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'

/** 固定发布页原企业主键及其持续核验入口，企业归属不能替代个人许可。 */
export type PublishedEnterpriseBinding=Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 企业身份只能来自本次认证会话；发布导航及后续绑定不得从 URL 覆盖。 */
export function readPublishedEnterpriseOwner(assertCurrent:()=>void):PublishedEnterpriseBinding{
 function currentEnterprise(){
  try{return requireCurrentEnterpriseId(lowcodeApi.session.get())}catch{return undefined}
 }
 const enterpriseId=currentEnterprise()
 if(!identity(enterpriseId))throw Error('BID_AUTHORITY_ENTERPRISE_OWNER_REQUIRED')
 return Object.freeze({enterpriseId,assertCurrent:()=>{
  assertCurrent()
  const current=currentEnterprise()
  if(current!==enterpriseId)
   throw Error('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
 }})
}

/** 有额外企业宿主时仍须与当前认证企业一致，随后合并两方失效证明。 */
export function verifyPublishedEnterpriseOwner(assertCurrent:()=>void,binding?:PublishedEnterpriseBinding)
:PublishedEnterpriseBinding{
 const owner=readPublishedEnterpriseOwner(assertCurrent)
 const assertBinding=()=>{
  if(!binding)return
  binding.assertCurrent()
  if(binding.enterpriseId!==owner.enterpriseId)throw Error('BID_AUTHORITY_ENTERPRISE_OWNER_CONFLICT')
 }
 assertBinding()
 return Object.freeze({enterpriseId:owner.enterpriseId,assertCurrent:()=>{
  owner.assertCurrent()
  assertBinding()
 }})
}
