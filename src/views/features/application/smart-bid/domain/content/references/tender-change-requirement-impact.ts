/**
 * @module app:views/features/application/smart-bid/domain/content/references/tender-change-requirement-impact
 * 职责：动作23正文侧，按精确旧版挂接追查受招标变更影响的责任章。
 * 边界：只追踪受影响的原挂接，责任人另行决定如何处置。
 * AI用途：按旧要求版本定位受影响章节，区分新增、变更和撤回。
 */
import type {BaselineRequirementMember} from './baseline-requirement-members'
import type {RevisionRequirementPin} from './revision-requirement-pins'

/** 要求选版变化前后的对应成员，允许单侧新增或撤下。 */
type RequirementChange =
 | Readonly<{
   /** 用于对比的上一份已知记录。 */
   previous:BaselineRequirementMember;
   /** 作为差异比较基准的当前生效内容。 */
   current:BaselineRequirementMember|null
 }>
 | Readonly<{
   /** 用于对比的上一份已知记录。 */
   previous:null;
   /** 作为差异比较基准的当前生效内容。 */
   current:BaselineRequirementMember
 }>

/** 提供原要求变更集合及其来源有效性检查。 */
type RequirementChangeEvidence = Readonly<{
 /** 按目标列出的内容改动明细。 */
 changes:readonly RequirementChange[]
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
/** 限定原修订与章节挂接清单的可复核依据。 */
type ChapterPinEvidence = Readonly<{
 /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
 revisionId:string
 /** 本次操作明确锁定的引用及版本。 */
 pins:readonly RevisionRequirementPin[]
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>

/** 从已核验的变更和原正文挂接形成候选影响，处置仍由原成果责任人登记。 */
export function traceTenderChangeChapterPins(changeEvidence:RequirementChangeEvidence,revision:ChapterPinEvidence){
 const assertCurrent=()=>{changeEvidence.assertCurrent();revision.assertCurrent()}
 assertCurrent()
 const pinsByVersion=new Map<string,RevisionRequirementPin[]>()
 const key=({lineageId,version}:BaselineRequirementMember)=>JSON.stringify([lineageId,version])
 for(const pin of revision.pins){
  const identity=key(pin)
  const pins=pinsByVersion.get(identity)??[]
  pins.push(Object.freeze({...pin}))
  pinsByVersion.set(identity,pins)
 }
 const items=changeEvidence.changes.map(({previous,current})=>{
  const actualPins=Object.freeze(previous ? pinsByVersion.get(key(previous))??[] : [])
  return Object.freeze({
   previous:previous&&Object.freeze({...previous}),
   current:current&&Object.freeze({...current}),
   actualPins,
   state:previous===null?'NEW_OBLIGATION' as const:actualPins.length?'PIN_CONFIRMED' as const:'REFERENCE_UNVERIFIED' as const,
  })
 })
 assertCurrent()
 return Object.freeze({revisionId:revision.revisionId,items:Object.freeze(items),assertCurrent})
}
