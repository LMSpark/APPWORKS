/**
 * @module app:views/features/application/smart-bid/domain/content/draft/content-draft-save-request
 * 职责：固定一次个人草稿保存的原版本、基准修订和拟写内容摘要。
 * 边界：只封装保存输入，不写入、不推进版本或采用修订。
 * AI用途：按原草稿版本和基准修订封装保存输入，分别核对请求摘要与正文摘要。
 */
import {validateContentDraftPayload} from '../../content-draft-save-rule'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 权威保存消费原请求；构造载荷本身不提交或推进草稿版本。 */
export async function prepareContentDraftSaveRequest(input:Readonly<{
 projectId:string;draftId:string;baseRevisionId:string|null;expectedDraftVersion:string|null
 requestKey:string;draft:unknown;assertCurrent:()=>void
}>){
 input.assertCurrent()
 const {projectId,draftId,baseRevisionId,expectedDraftVersion,requestKey}=input
 if(![projectId,draftId,requestKey].every(identity)||
  [baseRevisionId,expectedDraftVersion].some(value=>value!==null&&!identity(value)))throw Error('CONTENT_DRAFT_SAVE_SCOPE')
 const draft=canonicalSnapshotValue(input.draft)
 const snapshot:unknown=JSON.parse(draft)
 validateContentDraftPayload({projectId,draft:snapshot})
 const envelope=canonicalSnapshotValue({projectId,draftId,baseRevisionId,expectedDraftVersion,requestKey,draft:snapshot})
 const [requestDigest,contentDigest]=await Promise.all([
  hashCanonicalSnapshotText(`["spark-bid.draft-save/1",${envelope}]`),hashCanonicalSnapshotText(draft),
 ])
 input.assertCurrent()
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 定位本次编辑所用草稿，独立于已发布修订。 */
     draftId,
     /** 派生该草稿所依据的原修订。 */
     baseRevisionId,
     /** 提交前需要仍然匹配的原草稿版本。 */
     expectedDraftVersion,
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey,
  /** 保留原请求的结构化内容，供核验使用。 */
  requestJson:envelope,
    /** 用于确认核验对象与原请求内容一致的摘要。 */
    requestDigest,
      /** 核对待采纳内容与预览是否一致的摘要。 */
      contentDigest,
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent:()=>input.assertCurrent()})
}
