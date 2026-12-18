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
 | Readonly<{previous:BaselineRequirementMember;current:BaselineRequirementMember|null}>
 | Readonly<{previous:null;current:BaselineRequirementMember}>

/** 提供原要求变更集合及其来源有效性检查。 */
type RequirementChangeEvidence = Readonly<{
 changes:readonly RequirementChange[]
 assertCurrent:()=>void
}>
/** 限定原修订与章节挂接清单的可复核依据。 */
type ChapterPinEvidence = Readonly<{
 revisionId:string
 pins:readonly RevisionRequirementPin[]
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
