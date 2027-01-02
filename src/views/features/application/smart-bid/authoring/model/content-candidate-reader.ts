/**
 * @module app:views/features/application/smart-bid/authoring/model/content-candidate-reader
 * 职责：在原正文运行实例串联候选修订、同版清单及完整节点成员。
 * 边界：仅返回原视图绑定与证明；不缓存载荷、不采用、不冒充完整业务闭包或三版预演。
 * AI用途：候选内容先核固定依据一致，再交后续业务检查；JSON内容与模板引用分别核对。
 */
import {buildDataViewKey,type DataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../authority/original-registration-view'
import {assertRevisionTemplateBindings,readCalculationTableTemplateRefs,readContentDocumentScope,readRevisionTemplateBindings,type RevisionTemplateRef} from '@/views/features/application/smart-bid/domain/content/revision-template-bindings'
import {resolveTemplateContentRules} from '@/views/features/application/smart-bid/domain/content/references/template-content-rules'
import {resolveCalculationTableGenerator} from '@/views/features/application/smart-bid/domain/content/references/calculation-table-generator'
import {assertRevisionResponseAnchors} from '@/views/features/application/smart-bid/domain/content/references/revision-response-anchors'
import type {readReviewedResponseForCandidate} from '@/views/features/application/smart-bid/domain/content/references/response/response-review'
import {prepareBidVolumePlan,verifyBidVolumePlanPlacement} from '@/views/features/application/smart-bid/domain/content/references/response/bid-volume-plan'
import {readBaselineSubmissionObligations} from '../../followup/submission-obligation-reader'
import {readRegisteredOriginalForm} from '../../response/model/original-form-reader'
import {isRecord} from '@spark-appworks/spark-utils'
import {canonicalSnapshotValue} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {assertRevisionResponseText,readIndependentResponseFactOccurrences,type IndependentResponseFactTarget} from '@/views/features/application/smart-bid/domain/content/references/revision-response-text'
import {hasCompleteSingleContentResult,readContentRevisionBasis,readContentRevisions,type ContentRevisionReadHost,type ContentRevisionSelection,type ContentRevisionReadBinding} from './content-revision-reader'
import {assertContentNodeVersionPayload} from './content-node-version-reader'
import {assertRevisionManifest,readContentSnapshotIndex,type ContentSnapshotIndexBinding,type ContentSnapshotRole} from './hashes/content-snapshot-reader'
import {readContentSnapshotNodes,type ContentSnapshotNodesBinding} from './content-snapshot-nodes'
import {verifyReadableRevisionRoot} from './hashes/content-revision-root-reader'
import {readContentBaselineFact,readContentBaselineRequirement,readContentBaselineRequirementPins,readContentBaselineTenderRecord,readContentReviewBaseline,type ContentBaselineFactBinding,type ContentBaselineRequirementPinsBinding} from './content-baseline-reader'
import {assessBaselineRequirementPins} from '@/views/features/application/smart-bid/domain/content/references/baseline-requirement-members'
import type {RevisionRequirementPin} from '@/views/features/application/smart-bid/domain/content/references/revision-requirement-pins'
import {snapshotReferenceFields,snapshotReferenceIdentity,snapshotReferenceRecord,visitSnapshotReferences} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readTenderRecordReference} from '@/views/features/application/smart-bid/domain/content/references/baseline-tender-records'
import {readContentTenderRecord} from './content-tender-record-reader'
import {previewScopedRevisionChanges,type ScopedContentPreviewInput} from '@/views/features/application/smart-bid/domain/content/content-scoped-preview'
import {readEffectiveFactDependencies,readEffectiveFactsFromBaseline} from './hashes/effective-fact-reader'
import {hashCalculationInputs,hashCalculationInputSet} from '@/views/features/application/smart-bid/domain/content/calculation/calculation-inputs-hash'
import {hashRequirementBindings} from '@/views/features/application/smart-bid/domain/content/hashes/requirement-binding-hash'
import {hashQualificationReviews} from '@/views/features/application/smart-bid/domain/content/hashes/qualification-review-hash'
import {hashContentRules} from '@/views/features/application/smart-bid/domain/content/hashes/content-rules-hash'
import {hashScopedResponses,type ScopedResponseTarget} from '@/views/features/application/smart-bid/domain/content/hashes/content-root-sections'
import {hashContentEffective,hashEffectiveResponseDependencies} from '@/views/features/application/smart-bid/domain/content/hashes/content-effective-hash'
import {readContentSupplementalDisplayPositions} from '@/views/features/application/smart-bid/domain/content/content-node-links'
import {resolveContentTargetScope} from '@/views/features/application/smart-bid/domain/content/content-target-scope'
import {readEffectiveRequirementVersions} from './content-requirement-reader'
import {projectFactDisplayOccurrences,projectResponseFactDisplayOccurrences} from '@/views/features/application/smart-bid/domain/content/hashes/fact-display-occurrences'
import {expandBuiltInCalculationTable,readBuiltInCalculationGenerator} from '@/views/features/application/smart-bid/domain/content/calculation/calculation-table-registry'
import {ATTACHMENT_INDEX_GENERATOR} from '@/views/features/application/smart-bid/domain/content/calculation/attachment-index-generator'
import {ComputedQueryRoot,computedGetTool} from '@/views/features/application/smart-bid/domain/content/calculation/computed-query-tool'
import {previewContentTextSnapshot,type ContentResponseTextSnapshot,type ContentTextSnapshotPreview} from '@/views/features/application/smart-bid/domain/content/content-text-snapshot-preview'
import {captureContentTextSpan,type ContentTextSelection,type VerifiedContentTextSpan} from '@/views/features/application/smart-bid/domain/content/content-text-span'

/** 原候选及同版清单已证明基线身份；冻结和用途许可仍不在读取层推断。 */
export type ContentCandidateFactBinding=Omit<ContentBaselineFactBinding,'requiresRevisionMatchCheck'>&Readonly<{
  /** 要求核对所选记录仍属于目标修订。 */
  requiresRevisionMatchCheck:false
}>
/** 候选固定基线的挂接诊断；要求原记录及准用另核。 */
export type ContentCandidateRequirementPinsBinding=Omit<ContentBaselineRequirementPinsBinding,'requiresRevisionMatchCheck'>&Readonly<{
  /** 要求核对所选记录仍属于目标修订。 */
  requiresRevisionMatchCheck:false
}>
/** 候选章节、固定基线和原要求记录已匹配；用途另核。 */
export type ContentCandidateRequirementBinding=Omit<Awaited<ReturnType<typeof readContentBaselineRequirement>>,'requiresRevisionMatchCheck'>&Readonly<{
  /** 要求核对所选记录仍属于目标修订。 */
  requiresRevisionMatchCheck:false
}>
/** 将一版清单索引和同版节点集合配对，供正文预演定位内容。 */
type PreviewVersion=Readonly<{
  /** 冻结本次计算或比较所依据的内容。 */
  snapshot:ContentSnapshotIndexBinding;
  /** 当前范围内纳入处理的内容节点。 */
  nodes:ContentSnapshotNodesBinding
}>
/** 固定计算模板的引用、分类和有效性复核入口。 */
type FixedCalculationTemplate=RevisionTemplateRef&Readonly<{
  /** 限定当前对象适用的内容类别。 */
  classes:unknown;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按指定模板引用读取同版计算依据，不按名称选用最新版。 */
type ReadFixedCalculationTemplate=(ref:RevisionTemplateRef)=>Promise<FixedCalculationTemplate>
/** 在固定模板上附加默认交付标记与规则限制，供子树审查。 */
type FixedRulesTemplate=FixedCalculationTemplate&Readonly<{
  /** 未另行指定时采用的交付物定义。 */
  defaultDeliverable:boolean;
  /** 限制当前内容可用范围的条件。 */
  restrictions:unknown
}>
/** 按原模板引用异步取得规则及有效性证明。 */
type ReadFixedRulesTemplate=(ref:RevisionTemplateRef)=>Promise<FixedRulesTemplate>
/** 提供固定模板、可选生成器和计算输入的有效性复核入口。 */
type CalculationSources=Readonly<{
 /** 按指定版本读取内容模板。 */
 readTemplate:ReadFixedCalculationTemplate
 /** 读取当前计算所绑定的生成器声明。 */
 readGenerator?:(key:string)=>Readonly<{key:string;version:string;assertCurrent:()=>void}>|undefined
 /** 产出结果前核对原始输入与版本仍一致。 */
 assertInputsCurrent:()=>void
}>
/**
 * 内置计算表展开结果，供核对表格中实际生成的内容。
 * @property nodeId 对应原内容树中需要展开的计算表节点。
 * @property generatorKey 回查本表采用的内置生成器。
 * @property generatorVersion 复算时必须匹配的生成器版本。
 * @property inputHash 用来判别原计算输入是否仍然一致的摘要。
 * @property data 展开后用于检查表头和单元格的计算结果。
 * @property presentationNode 用于预览本次计算结果的内容节点。
 */
type ComputedTable=ReturnType<typeof expandBuiltInCalculationTable>
/**
 * 合并有效事实依赖及正文和独立答复中各次显示位置的引用。
 * @property displayHashes 比较同一事实在正文与独立应答中的展示内容。
 * @property factDependencyHash 识别本次核查所依赖的事实集合是否变化。
 * @property fixedVersions 本次正文实际引用的固定事实版本。
 * @property requiresUseCheck 要求在采纳时按当前用途再次核对事实。
 */
type EffectiveFactsWithDisplays=Awaited<ReturnType<typeof readEffectiveFactDependencies>>&
 ReturnType<typeof projectFactDisplayOccurrences>&Readonly<{
 /** 按应答项保留展示位置的引用。 */
 responseDisplayRefs:ReturnType<typeof projectResponseFactDisplayOccurrences>
}>
type ReviewBaseline=Awaited<ReturnType<typeof readContentReviewBaseline>>
/** 以明确的节点和独立答复限定本次审查范围。 */
type ReviewScope=Readonly<{
  /** 限定操作涉及的节点标识集合。 */
  nodeIds:readonly string[];
    /** 本次修订中与要求匹配的应答内容。 */
    responses:readonly ScopedResponseTarget[]
  }>
/** 要求绑定摘要只证明对应关系，仍须核实本次使用资格。 */
type RequirementBindingDigest=Readonly<{
  /** 核对应答与原要求绑定关系的摘要。 */
  requirementBindingHash:string;
  /** 要求按本次用途重新核验可用性，历史通过记录不能代替。 */
  requiresUseCheck:true;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 保存事实、要求和答复三类依赖摘要及联合有效性检查。 */
type ReviewDependencies=Readonly<{
 /** 作为本次投标内容依据的事实集合。 */
 facts:EffectiveFactsWithDisplays;
   /** 本次需逐项应答的原始要求。 */
   requirements:RequirementBindingDigest;
   /** 核对应答所引用内容是否发生变化的摘要。 */
   responseDependencyHash:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 为选中子树提供规则模板、资格、显示引用与计算表等补充来源。 */
type SubtreeReviewSources=Readonly<{
 /** 提供内容前核对消费方仍属于原应用与目标。 */
 assertConsumer?:()=>void
 /** 按指定版本读取内容模板。 */
 readTemplate:ReadFixedRulesTemplate
 /** 读取当前基线内相关的补充材料。 */
 readSupplement:(nodeIds:readonly string[])=>Promise<Readonly<{
  qualificationIds:readonly string[];displayRefs:unknown;calculations:ReadonlyArray<Readonly<{
   table:ComputedTable;assertCurrent:()=>void
  }>>;assertCurrent:()=>void
 }>>
}>
/** 联合核对基版、当前头与候选版，缺少的版本显式保留为空。 */
type PreviewVersions=Readonly<{
  /** 保留本次判断所依据的原版本与范围。 */
  basis:PreviewVersion|null;
  /** 比较时取得的当前生效内容版本。 */
  head:PreviewVersion|null;
  /** 待与当前版本逐项对照的候选内容。 */
  candidate:PreviewVersion;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 预演声明新增节点时可同时指定分册去向与原表模板版本。 */
type PreviewScopeInput=Pick<ScopedContentPreviewInput,'declaredAddedNodeIds'>&Readonly<{
 /** 声明内容应归入的目标分册。 */
 volumeDestinations?:Parameters<typeof prepareBidVolumePlan>[0]['destinations']
 /** 原始表单要求使用的模板。 */
 originalFormTemplate?:Readonly<{documentId:string;templateRef:string;templateVersion:string}>
}>
/** 保留范围预演结果及适用的分册或原表依据，使用前复核来源。 */
type CandidateScopePreview=Readonly<ReturnType<typeof previewScopedRevisionChanges>&{
 /** 记录分册安排与原依据的核对结果。 */
 volumeBasisCheck?:ReturnType<ContentCandidateBinding['verifyVolumePlan']>['basisCheck']
 /** 记录原表单模板及版本的核对结果。 */
 originalFormBasisCheck?:Readonly<{owner:'DocumentTemplate';scopeRef:Readonly<{projectId:string;baselineId:string;documentId:string}>
  scopeVersion:string;recordRefs:unknown}>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
/** 在候选或当前头的指定节点内按路径、区间和模式选择文本。 */
type CandidateNodeSelection=Pick<ContentTextSelection,'path'|'start'|'end'|'mode'>&Readonly<{
  /** 区分当前正式版本和待采纳候选版本。 */
  role:'candidate'|'head';
  /** 在当前内容树的指定修订中定位节点。 */
  nodeId:string
}>
/** 标识节点内文本路径及起止位置，具体版本由本次预演指定。 */
type NodeTextCoordinates=Omit<CandidateNodeSelection,'role'|'mode'>
/** 删除仅指定当前头的目标区间，插入或替换还须从候选版指定来源文本。 */
type NodeTextChange=Readonly<{
  /** 决定如何将本段变化应用到原正文。 */
  operation:'delete';
  /** 本次操作需按原始身份精确匹配的对象。 */
  target:NodeTextCoordinates
}>
 |Readonly<{
   /** 决定如何将本段变化应用到原正文。 */
   operation:'insert'|'replace';source:NodeTextCoordinates;
   /** 本次操作需按原始身份精确匹配的对象。 */
   target:NodeTextCoordinates
 }>
/** 将正文预演结果与本次版本有效性证明一起交给使用方。 */
type TextPreviewBinding=Readonly<ContentTextSnapshotPreview&{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 已核实的文本范围，引用前须复核原版本及选区。 */
type TextSelectionBinding=Readonly<VerifiedContentTextSpan&{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按声明的编码合同核验单版可读修订内容根所得的证明。 */
type RevisionRootProof=Awaited<ReturnType<typeof verifyReadableRevisionRoot>>
/** 按三版分别保留根证明和联合复核入口，缺失的版本不得借用其他版。 */
type PreviewRootProofs=Readonly<{
  /** 待与当前版本逐项对照的候选内容。 */
  candidate:RevisionRootProof;
  /** 保留本次判断所依据的原版本与范围。 */
  basis:RevisionRootProof|null;
  /** 比较时取得的当前生效内容版本。 */
  head:RevisionRootProof|null;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 在同组版本上提供文本选区、插入、替换和删除预演以及内容根校验。 */
type PreviewVersionSession=PreviewVersions&Readonly<{
 /** 供采纳前逐字核对的候选正文。 */
 previewText:(changes:unknown)=>Promise<TextPreviewBinding>
 /** 记录本次修改指向的节点及原文范围。 */
 captureNodeTextSelection:(input:CandidateNodeSelection)=>Promise<TextSelectionBinding>
 /** 在应用前比较所选范围的正文变化。 */
 previewNodeTextChange:(change:NodeTextChange)=>Promise<TextPreviewBinding>
 /** 逐个核对参与比较的内容树根摘要。 */
 verifyRootHashes:(contract:string)=>Promise<PreviewRootProofs>
}>


/** 候选链保留各原视图证明；其它业务分组、当前依据、rootHash和采用必须继续核验。 */
export type ContentCandidateBinding=Readonly<{
 /** 在当前页面调用内解析场景和视图的运行实例。 */
 runtime:ContentRevisionReadHost['runtime']
 /** 按原始引用读取锁定版本的事实。 */
 readFixedFact:(selection:Readonly<{factId:string;version?:number}>,assertConsumer?:()=>void)=>Promise<ContentCandidateFactBinding>
 /** 按节点范围解析本次可用的事实。 */
 readNodeEffectiveFacts:(nodeIds:readonly string[],assertConsumer?:()=>void)=>Promise<EffectiveFactsWithDisplays>
 /** 为节点本轮计算的实际输入生成摘要。 */
 hashNodeCalculationInputs:(nodeIds:readonly string[],tables:unknown,sources:CalculationSources)=>
  Promise<Awaited<ReturnType<typeof hashCalculationInputs>>&Readonly<{assertCurrent:()=>void}>>
 /** 读取计算表依赖的指定模板。 */
 readCalculationTemplates:(nodeIds:readonly string[])=>ReturnType<typeof readCalculationTableTemplateRefs>
 /** 展开本次交付涉及的附件索引。 */
 expandAttachmentIndex:(nodeId:string,source:Readonly<{entries:unknown;assertCurrent:()=>void}>,readTemplate:ReadFixedCalculationTemplate)=>
  Promise<Readonly<{
   table:ComputedTable;calculationInputsHash:string;assertCurrent:()=>void
   readComputed:(target:Readonly<{nodeId:string;inputHash:string}>)=>ComputedTable
   computedGet:(input:unknown)=>Readonly<{nodeId:string;inputHash:string;data:ComputedTable['data']}>
   computedGetTool:typeof computedGetTool
   createComputedQueryRoot:(assertAllowed:()=>void)=>ComputedQueryRoot
  }>>
 /** 按登记键与版本解析所需计算能力。 */
 resolveCalculationGenerators:(nodeIds:readonly string[],readTemplate:ReadFixedCalculationTemplate)=>Promise<Readonly<{
  tables:ReadonlyArray<Readonly<{nodeId:string;generatorKey:string}>>;assertCurrent:()=>void
 }>>
 /** 按本次用途读取仍有效的事实依据。 */
 readEffectiveFacts:(scope:ReviewScope,assertConsumer?:()=>void)=>Promise<EffectiveFactsWithDisplays>
 /** 查找锁定要求的缺失和版本不符项。 */
 readRequirementPinIssues:(assertConsumer?:()=>void,nodeIds?:readonly string[])=>Promise<ContentCandidateRequirementPinsBinding>
 /** 读取用于比较要求绑定的摘要。 */
 readRequirementBindingHash:(nodeIds:readonly string[],assertConsumer?:()=>void)=>Promise<RequirementBindingDigest>
 /** 读取本轮采用的内容规则摘要。 */
 readContentRulesHash:(nodeIds:readonly string[],readTemplate:ReadFixedRulesTemplate)=>
  Promise<Readonly<{contentRulesHash:string;assertCurrent:()=>void}>>
 /** 读取资格条件及其依据的核验摘要。 */
 readQualificationHash:(reviewIds:readonly string[],assertConsumer?:()=>void)=>Promise<Readonly<{
  qualificationHash:string;requiresUseCheck:true;assertCurrent:()=>void
 }>>
 /** 读取本次复核所依赖的版本与对象。 */
 readReviewDependencies:(scope:ReviewScope,assertConsumer?:()=>void)=>Promise<ReviewDependencies>
 /** 收集目标子树引用的复核依据。 */
 readSubtreeReviewDependencies:(nodeId:string,responses:readonly ScopedResponseTarget[],assertConsumer?:()=>void)=>
  Promise<ReviewDependencies&Readonly<{subtreeHash:string;nodeIds:readonly string[]}>>
 /** 读取目标子树生效内容的摘要。 */
 readSubtreeEffectiveHash:(nodeId:string,responses:readonly ScopedResponseTarget[],sources:SubtreeReviewSources)=>
  Promise<Readonly<{effectiveHash:string;requiresUseCheck:true;assertCurrent:()=>void}>>
 /** 按锁定的要求版本读取原文。 */
 readFixedRequirement:(pin:RevisionRequirementPin,assertConsumer?:()=>void)=>Promise<ContentCandidateRequirementBinding>
 /** 核对应答是否仍对应已审查的内容。 */
 verifyReviewedResponse:(responseId:string,reviewed:Awaited<ReturnType<typeof readReviewedResponseForCandidate>>)=>
  Readonly<{responseId:string;reviewHash:string;reviewRecord:Awaited<ReturnType<typeof readReviewedResponseForCandidate>>['reviewRecord'];assertCurrent:()=>void}>
 /** 核查分册目标和所引用内容。 */
 verifyVolumePlan:(plan:Parameters<typeof verifyBidVolumePlanPlacement>[0])=>
  ReturnType<typeof verifyBidVolumePlanPlacement>&Readonly<{basisCheck:Readonly<{
   owner:string;scopeRef:Readonly<{projectId:string;baselineId:string;candidateRevisionId:string}>
   scopeVersion:string;recordRefs:Parameters<typeof verifyBidVolumePlanPlacement>[0]['destinations']
  }>}>
 /** 对照指定基线重新核验分册规划。 */
 verifyVolumePlanFromBaseline:(destinations:Parameters<typeof prepareBidVolumePlan>[0]['destinations'])=>
  Promise<ReturnType<ContentCandidateBinding['verifyVolumePlan']>>
 /** 按锁定版本读取招标记录。 */
 readFixedTenderRecord:(reference:unknown,assertConsumer?:()=>void)=>ReturnType<typeof readContentTenderRecord>
 /** 读取本次预览明确引用的版本集合。 */
 readPreviewVersions:(assertConsumer?:()=>void)=>Promise<PreviewVersionSession>
 /** 核对目标内容树与原根摘要是否相符。 */
 verifyRootHash:(contract:string)=>ReturnType<typeof verifyReadableRevisionRoot>
 /** 限定本次预览与确认覆盖的节点和应答。 */
 previewScope:(input:PreviewScopeInput,assertConsumer?:()=>void)=>Promise<CandidateScopePreview>
 /** 供采纳前逐字核对的候选正文。 */
 previewText:(changes:unknown,assertConsumer?:()=>void)=>Promise<TextPreviewBinding>
 /** 记录本次修改指向的节点及原文范围。 */
 captureNodeTextSelection:(input:CandidateNodeSelection,assertConsumer?:()=>void)=>Promise<TextSelectionBinding>
 /** 本次要比较的修订集合。 */
 revisions:ContentRevisionReadBinding;
   /** 冻结本次计算或比较所依据的内容。 */
   snapshot:ContentSnapshotIndexBinding;
   /** 当前范围内纳入处理的内容节点。 */
   nodes:ContentSnapshotNodesBinding
 /** 标记修订身份是否已经核对。 */
 revisionMatchVerified:true;
   /** 模板引用及其版本是否已经确认。 */
   templateBindingsVerified:true;
   /** 原要求和当前应答的绑定是否已核验。 */
   requirementBindingsVerified:true;
   /** 应答在目标内容中的引用位置是否有效。 */
   responseAnchorsVerified:true;
   /** 当前应答正文是否与核验内容一致。 */
   responseTextVerified:true
 /** 要求逐项核对应答引用是否仍可定位。 */
 requiresResponseReferenceChecks:true;
   /** 要求核验引用所指向的实际应答内容。 */
   requiresResponsePayloadChecks:true;
   /** 要求检查模板资源及其适用版本。 */
   requiresTemplateResourceChecks:true;
   /** 要求核对应答所依据的具体要求版本。 */
   requiresRequirementVersionChecks:true;
   /** 要求按业务章节范围核对内容归属。 */
   requiresBusinessSectionChecks:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 预演改写上游前先核预演及原表下游视图，避免宿主重读候选换走在途对象。 */
export function assertCandidatePreviewRefreshable(host:ContentRevisionReadHost,input:Pick<PreviewScopeInput,'volumeDestinations'|'originalFormTemplate'>){
 const laterPreviewViews=[
  ['ContentRevision','selectedBasis','CONTENT_REVISION_STALE'],
  ['RevisionSnapshot','selectedBasisSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['RevisionSnapshot','selectedHeadSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['ContentNodeVersion','basisSnapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
  ['ContentNodeVersion','headSnapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
 ] as const
 for(const [model,viewName,stale] of laterPreviewViews){
  const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 if(input.volumeDestinations!==undefined){
  const later=host.runtime.resolveView(buildDataViewKey('SubmissionObligation','originalBaselineObligations',host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,'BID_SUBMISSION_OBLIGATION_SCOPE')
 }
 if(input.originalFormTemplate!==undefined){
  const formLaterViews=[
   ['DocumentTemplate','originalFormMapping','ORIGINAL_REGISTRATION_VIEW_REQUIRED'],
   ['Baseline','selectedBaseline','BID_ORIGINAL_FORM_RECORD'],
   ['TenderRecord','selectedTenderRecord','BID_ORIGINAL_FORM_RECORD'],
  ] as const
  for(const [model,viewName,stale] of formLaterViews){
   const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
   if(later)assertRegistrationViewRefreshable(later,stale)
  }
 }
}

/** 只装配候选；头/基准须另用正式角色视图，不能覆盖本次单个快照视图后沿用旧证明。 */
export async function readCandidateContent(host:ContentRevisionReadHost,selection:ContentRevisionSelection):Promise<ContentCandidateBinding>{
 const {candidateRevisionId,expectedHead}=selection
 const laterViews=[
  ['RevisionSnapshot','selectedSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['ContentNodeVersion','snapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
 ] as const
 for(const [model,viewName,stale] of laterViews){
  const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 const revisions=await readContentRevisions(host,{candidateRevisionId,expectedHead})
 const candidate=host.runtime.resolveView(revisions.candidateDataViewKey)
 if(!candidate||!hasCompleteSingleContentResult(candidate))throw Error('CONTENT_CANDIDATE_NOT_UNIQUE')
 const row=candidate.rows[0]
 if(!row)throw Error('CONTENT_CANDIDATE_UNAVAILABLE')
 const assertResult=candidate.captureReadResult()
 const assertRow=candidate.captureReadRow(row,['id','projectId','status','snapshotHash','baselineId','stageRef','templateRefs'])
 const assertCandidate=()=>{host.assertCurrent();revisions.assertCurrent();assertResult();assertRow()}
 assertCandidate()
 const snapshotHash=row['snapshotHash']
 if(typeof snapshotHash!=='string')throw Error('CONTENT_CANDIDATE_SNAPSHOT_REQUIRED')
 const snapshot=await readContentSnapshotIndex(host,{snapshotHash})
 assertCandidate();snapshot.assertCurrent()
 const snapshotView=host.runtime.resolveView(snapshot.dataViewKey),manifest=snapshotView?.rows[0]?.['manifest']
 // 同一规范编码保留精确引用身份；临时比较值不是另一份可编辑或保存的业务真源。
 assertRevisionManifest(manifest,row)
 const nodes=await readContentSnapshotNodes(host,snapshot)
 const assertCurrent=()=>{assertCandidate();snapshot.assertCurrent();nodes.assertCurrent()}
 assertCurrent()
 const payloads=(nodes.dataViewKey?host.runtime.resolveView(nodes.dataViewKey)?.rows:[])?.map(member=>{
  const nodeId=member['nodeId'],payload=member['payload']
  if(typeof nodeId!=='string')throw Error('CONTENT_CANDIDATE_NODE_REQUIRED')
  assertContentNodeVersionPayload(payload,nodeId)
  return payload
 })
 if(!payloads)throw Error('CONTENT_CANDIDATE_NODE_REQUIRED')
 const templateRefs:unknown=Object.getOwnPropertyDescriptor(manifest,'templateRefs')?.value
 assertRevisionTemplateBindings(templateRefs,payloads)
 const requirementPins:unknown=Object.getOwnPropertyDescriptor(manifest,'requirementPins')?.value
 const responses:unknown=Object.getOwnPropertyDescriptor(manifest,'responses')?.value
 assertRevisionResponseAnchors(responses,requirementPins,payloads)
 assertRevisionResponseText(responses,payloads.map(payload=>payload.nodeId))
 assertCurrent()
 const verifyVolumePlan:ContentCandidateBinding['verifyVolumePlan']=plan=>{
  assertCurrent()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const proof=verifyBidVolumePlanPlacement(plan,{projectId:host.projectId,baselineId,nodes:payloads,assertCurrent})
  const basisCheck=Object.freeze({owner:'BidVolume',
   scopeRef:Object.freeze({projectId:host.projectId,baselineId,candidateRevisionId}),scopeVersion:snapshotHash,
   recordRefs:plan.destinations})
  return Object.freeze({...proof,basisCheck})
 }
 const verifyVolumePlanFromBaseline:ContentCandidateBinding['verifyVolumePlanFromBaseline']=async destinations=>{
  assertCurrent()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const submitted=structuredClone(destinations)
  const volumeSelection=canonicalSnapshotValue(submitted)
  const assertSelection=()=>{
   assertCurrent()
   if(canonicalSnapshotValue(destinations)!==volumeSelection)throw Error('BID_VOLUME_PLAN_STALE')
  }
  const source=await readBaselineSubmissionObligations({...host,assertCurrent:assertSelection},baselineId)
  const plan=prepareBidVolumePlan({projectId:host.projectId,baselineId,destinations:submitted},source)
  const proof=verifyVolumePlan(plan)
  const sourceRefs=new Map(source.obligations.map(item=>[item.obligationRef,item.sourceRef]))
  const recordRefs=plan.destinations.map(destination=>Object.freeze({...destination,sourceRef:sourceRefs.get(destination.obligationRef)}))
  return Object.freeze({...proof,basisCheck:Object.freeze({...proof.basisCheck,recordRefs:Object.freeze(recordRefs)})})
 }
 const verifyReviewedResponse:ContentCandidateBinding['verifyReviewedResponse']=(responseId,reviewed)=>{
  const assertProof=()=>{assertCurrent();reviewed.assertCurrent()}
  assertProof()
  const error='CONTENT_CANDIDATE_REVIEWED_RESPONSE'
  const {response}=reviewed
  if(!snapshotReferenceIdentity(responseId)||response.projectId!==host.projectId||response.baselineId!==row['baselineId'])throw Error(error)
  const matched:string[]=[]
  visitSnapshotReferences(responses,value=>{
   const item=snapshotReferenceRecord(value,error)
   if(item['id']!==responseId)return
   if(item['assignmentId']!==response.assignmentId||item['lineageId']!==response.lineageId||
    item['version']!==response.version||(item['deviation']??null)!==reviewed.reviewRecord.deviation)throw Error(error)
   const body=Object.hasOwn(item,'chapterId')?{chapterId:item['chapterId'],anchorNodeId:item['anchorNodeId']}:
    {statement:item['statement'],data:item['data']}
   if(canonicalSnapshotValue(body)!==canonicalSnapshotValue(response.body))throw Error(error)
   matched.push(responseId)
  },error)
  if(matched.length!==1)throw Error(error)
  if('chapterId' in response.body){
   const {anchorNodeId}=response.body
   const verifiedAnchor=reviewed.reviewedPositions.find(position=>position.positionRef===anchorNodeId&&position.verified)
   const anchorView=nodes.dataViewKey?host.runtime.resolveView(nodes.dataViewKey):undefined
   const anchor=anchorView?.rows.find(item=>item['nodeId']===anchorNodeId)
   if(!verifiedAnchor||!anchorView||anchor?.['nodeHash']!==verifiedAnchor.contentHash)throw Error(error)
   const assertAnchor=anchorView.captureReadRow(anchor,['nodeId','nodeHash'])
   assertAnchor()
   return Object.freeze({responseId,reviewHash:reviewed.reviewHash,reviewRecord:reviewed.reviewRecord,
    assertCurrent:()=>{assertProof();assertAnchor()}})
  }
  return Object.freeze({responseId,reviewHash:reviewed.reviewHash,reviewRecord:reviewed.reviewRecord,assertCurrent:assertProof})
 }
 const verifiedExpansions=new WeakSet<object>()
 const readCalculationTemplates=(nodeIds:readonly string[])=>{
  assertCurrent()
  return readCalculationTableTemplateRefs(templateRefs,payloads,nodes.readCalculationTableIds(nodeIds))
 }
 const readContentRulesHash:ContentCandidateBinding['readContentRulesHash']=async(nodeIds,readTemplate)=>{
  assertCurrent()
  const scope=readContentDocumentScope(payloads,nodeIds)
  const bindings=readRevisionTemplateBindings(templateRefs,payloads),templates=new Map<string,FixedRulesTemplate>()
  for(const documentId of new Set(scope.map(item=>item.documentId))){
   const ref=bindings.get(documentId)
   if(!ref)throw Error('CONTENT_RULES_TEMPLATE_REQUIRED')
   const template=await readTemplate(ref)
   assertCurrent()
   if(template.documentId!==ref.documentId||template.key!==ref.key||template.version!==ref.version||template.hash!==ref.hash)
    throw Error('CONTENT_RULES_TEMPLATE_MISMATCH')
   template.assertCurrent()
   templates.set(documentId,template)
  }
  const assertRules=()=>{assertCurrent();for(const template of templates.values())template.assertCurrent()}
  assertRules()
  const byNode=new Map(payloads.map(node=>[node.nodeId,node]))
  const rules=scope.map(item=>{
   const source=templates.get(item.documentId)
   if(!source)throw Error('CONTENT_RULES_TEMPLATE_REQUIRED')
   return {...item,...resolveTemplateContentRules(byNode.get(item.nodeId),source.classes,source.defaultDeliverable)}
  })
  const documents=[...templates].map(([documentId,template])=>({documentId,restrictions:template.restrictions}))
  const contentRulesHash=await hashContentRules({scope,nodes:rules,documents})
  assertRules()
  return Object.freeze({contentRulesHash,assertCurrent:assertRules})
 }
 const resolveCalculationGenerators:ContentCandidateBinding['resolveCalculationGenerators']=async(nodeIds,readTemplate)=>{
  const selected=readCalculationTemplates(nodeIds),byNodeId=new Map(payloads.map(node=>[node.nodeId,node]))
  const templates=new Map<string,FixedCalculationTemplate>()
  const tables:Array<Readonly<{nodeId:string;generatorKey:string}>>=[]
  for(const {nodeId,template} of selected){
   const identity=JSON.stringify([template.documentId,template.key,template.version,template.hash])
   let source=templates.get(identity)
   if(!source){
    source=await readTemplate(template)
    assertCurrent()
    if(source.documentId!==template.documentId||source.key!==template.key||source.version!==template.version||source.hash!==template.hash)
     throw Error('CONTENT_CALCULATION_TEMPLATE_MISMATCH')
    templates.set(identity,source)
   }
   source.assertCurrent()
   const generatorKey=resolveCalculationTableGenerator(byNodeId.get(nodeId),source.classes)
   if(generatorKey===null)throw Error('CONTENT_CALCULATION_GENERATOR_REQUIRED')
   tables.push(Object.freeze({nodeId,generatorKey}))
  }
  const assertInputs=()=>{assertCurrent();for(const source of templates.values())source.assertCurrent()}
  assertInputs()
  return Object.freeze({tables:Object.freeze(tables),assertCurrent:assertInputs})
 }
 const hashNodeCalculationInputs:ContentCandidateBinding['hashNodeCalculationInputs']=async(nodeIds,tables,sources)=>{
  const {readTemplate,readGenerator=readBuiltInCalculationGenerator,assertInputsCurrent}=sources
  assertCurrent();assertInputsCurrent()
  const resolution=await resolveCalculationGenerators(nodeIds,readTemplate)
  const proofs=new Set<()=>void>(),generatorVersions=new Map<string,string>()
  for(const {nodeId,generatorKey} of resolution.tables){
   const generator=readGenerator(generatorKey)
   if(generator?.key!==generatorKey||!snapshotReferenceIdentity(generator.version))throw Error('CONTENT_CALCULATION_GENERATOR_VERSION')
   proofs.add(()=>generator.assertCurrent())
   generatorVersions.set(nodeId,generator.version)
  }
  const assertInputs=()=>{resolution.assertCurrent();assertInputsCurrent();for(const proof of proofs)proof()}
  assertInputs()
  const result=await hashCalculationInputs({expectedNodeIds:[...generatorVersions.keys()],tables,generatorVersions})
  assertInputs()
  return Object.freeze({...result,assertCurrent:assertInputs})
 }
 const expandAttachmentIndex:ContentCandidateBinding['expandAttachmentIndex']=async(nodeId,source,readTemplate)=>{
  assertCurrent();source.assertCurrent()
  const entries:unknown=structuredClone(source.entries)
  const resolution=await resolveCalculationGenerators([nodeId],readTemplate)
  const {key,version}=ATTACHMENT_INDEX_GENERATOR
  if(resolution.tables[0]?.generatorKey!==key)throw Error('CONTENT_CALCULATION_GENERATOR_REQUIRED')
  const assertInputs=()=>{resolution.assertCurrent();source.assertCurrent()}
  assertInputs()
  const digest=await hashCalculationInputs({expectedNodeIds:[nodeId],tables:[{nodeId,generatorVersion:version,
   formInstructionRefs:[],requirementVersions:[],confirmedResponses:[],factVersions:[],resourceVersions:entries}]})
  const inputHash=digest.tables[0]?.inputHash
  if(!inputHash)throw Error('CONTENT_CALCULATION_INPUT_SCOPE')
  const table=expandBuiltInCalculationTable({placeholder:payloads.find(node=>node.nodeId===nodeId),
   generatorKey:key,generatorVersion:version,inputHash,nodeIds:new Set(payloads.map(node=>node.nodeId)),entries,assertCurrent:assertInputs})
  const readComputed=(target:Readonly<{nodeId:string;inputHash:string}>)=>{
   assertInputs()
   if(target.nodeId!==table.nodeId||target.inputHash!==table.inputHash)throw Error('CONTENT_COMPUTED_RESULT_MISMATCH')
   return table
  }
  const computedGet=(input:unknown)=>{
   const error='CONTENT_COMPUTED_QUERY_SCOPE'
   const query=snapshotReferenceFields(input,['projectId','revisionId','nodeId','inputHash'],error)
   const {nodeId:requestedNodeId,inputHash:requestedHash}=query
   if(query['projectId']!==host.projectId||query['revisionId']!==candidateRevisionId||
    !snapshotReferenceIdentity(requestedNodeId)||typeof requestedHash!=='string'||!/^[a-f0-9]{64}$/u.test(requestedHash))throw Error(error)
   const result=readComputed({nodeId:requestedNodeId,inputHash:requestedHash})
   return Object.freeze({nodeId:result.nodeId,inputHash:result.inputHash,data:result.data})
  }
  const expansion=Object.freeze({table,calculationInputsHash:digest.calculationInputsHash,assertCurrent:assertInputs,readComputed,computedGet,computedGetTool,
   createComputedQueryRoot:(assertAllowed:()=>void)=>new ComputedQueryRoot(computedGet,assertAllowed)})
  verifiedExpansions.add(expansion)
  return expansion
 }
 const readEffectiveFacts=async(scope:ReviewScope,assertConsumer?:()=>void,baseline?:ReviewBaseline):Promise<EffectiveFactsWithDisplays>=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const answered=scope.responses.filter((target):target is IndependentResponseFactTarget=>target.responseId!==null)
  const responseOccurrences=readIndependentResponseFactOccurrences(responses,answered)
  const usedFactIds=[...nodes.readFactIds(scope.nodeIds),...responseOccurrences.map(item=>item.factId)]
  const selectedNodeIds=new Set(scope.nodeIds)
  const readHost={...host,assertCurrent:assertContext}
  const result=baseline?await readEffectiveFactsFromBaseline(readHost,usedFactIds,baseline):
   await readEffectiveFactDependencies(readHost,{baselineId,stageRef:row['stageRef'],usedFactIds})
  result.assertCurrent()
  const projection=projectFactDisplayOccurrences(payloads.filter(node=>selectedNodeIds.has(node.nodeId)),result)
  const responseDisplayRefs=projectResponseFactDisplayOccurrences(responseOccurrences,result.displayHashes)
  return Object.freeze({...result,...projection,responseDisplayRefs})
 }
 const readFixedFact=async(factSelection:Readonly<{factId:string;version?:number}>,assertConsumer?:()=>void):Promise<ContentCandidateFactBinding>=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const fact=await readContentBaselineFact({...host,assertCurrent:assertContext},{...factSelection,baselineId,stageRef:row['stageRef']})
  const assertFact=()=>{assertContext();fact.assertCurrent()}
  assertFact()
  return Object.freeze({...fact,requiresRevisionMatchCheck:false,assertCurrent:assertFact})
 }
 const assertLaterView=(model:string,viewName:string,stale:string)=>{
  const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 const readScopedRequirementPins=async(assertConsumer?:()=>void,nodeIds?:readonly string[],baseline?:ReviewBaseline)=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const selected=new Set(nodeIds??payloads.map(node=>node.nodeId))
  const scopedNodes=payloads.filter(node=>selected.has(node.nodeId))
  if(selected.size!==scopedNodes.length||nodeIds!==undefined&&selected.size!==nodeIds.length)
   throw Error('CONTENT_CANDIDATE_REQUIREMENT_SCOPE')
  const pins:RevisionRequirementPin[]=[]
  visitSnapshotReferences(requirementPins,item=>{
   const {chapterId,lineageId,version}=snapshotReferenceFields(item,['chapterId','lineageId','version'],'CONTENT_CANDIDATE_REQUIREMENT_PIN')
   if(typeof chapterId!=='string'||typeof lineageId!=='string'||typeof version!=='string')
    throw Error('CONTENT_CANDIDATE_REQUIREMENT_PIN')
   if(selected.has(chapterId))pins.push({chapterId,lineageId,version})
  },'CONTENT_CANDIDATE_REQUIREMENT_PIN')
  baseline?.assertCurrent()
  const report=baseline?{
   baselineDataViewKey:baseline.dataViewKey,issues:assessBaselineRequirementPins(baseline.requirementVersions,pins,scopedNodes),
   requiresUseCheck:true as const,assertCurrent:baseline.assertCurrent,
  }:await readContentBaselineRequirementPins({...host,assertCurrent:assertContext},
    {baselineId,stageRef:row['stageRef'],pins,nodes:scopedNodes})
  const assertReport=()=>{assertContext();report.assertCurrent()}
  assertReport()
  return {pins,report:Object.freeze({...report,requiresRevisionMatchCheck:false as const,assertCurrent:assertReport})}
 }
 const readRequirementPinIssues:ContentCandidateBinding['readRequirementPinIssues']=async(assertConsumer,nodeIds)=>
  (await readScopedRequirementPins(assertConsumer,nodeIds)).report
 const readRequirementBindingHash=async(nodeIds:readonly string[],assertConsumer?:()=>void,baseline?:ReviewBaseline):Promise<RequirementBindingDigest>=>{
  assertLaterView('Requirement','effectiveRequirementVersions','CONTENT_EFFECTIVE_REQUIREMENT_STALE')
  const {pins,report}=await readScopedRequirementPins(assertConsumer,nodeIds,baseline)
  const originals=await readEffectiveRequirementVersions({...host,assertCurrent:report.assertCurrent},pins)
  originals.assertCurrent()
  const key=(pin:Pick<RevisionRequirementPin,'lineageId'|'version'>)=>JSON.stringify([pin.lineageId,pin.version])
  const pinKey=(pin:RevisionRequirementPin)=>JSON.stringify([pin.chapterId,pin.lineageId,pin.version])
  const contents=new Map(originals.records.map(record=>[key(record),record.requirementContentHash]))
  const issues=new Map(report.issues.map(issue=>[pinKey(issue),issue]))
  const records=pins.map(pin=>{
   const issue=issues.get(pinKey(pin))
   return {...pin,selectedVersion:issue===undefined?pin.version:issue.reason==='VERSION_CHANGED'?issue.selectedVersion:null,
    requirementContentHash:contents.get(key(pin))}
  })
  const requirementBindingHash=await hashRequirementBindings(pins,records)
  originals.assertCurrent()
  return Object.freeze({requirementBindingHash,requiresUseCheck:true,assertCurrent:originals.assertCurrent})
 }
 const readReviewDependencies:ContentCandidateBinding['readReviewDependencies']=async(scope,assertConsumer)=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const captured=structuredClone(scope)
  const responseHash=await hashScopedResponses(manifest,captured.nodeIds,captured.responses)
  assertContext()
  assertLaterView('FactVersion','effectiveFactVersions','EFFECTIVE_FACT_VIEW_STALE')
  assertLaterView('Requirement','effectiveRequirementVersions','CONTENT_EFFECTIVE_REQUIREMENT_STALE')
  const baseline=await readContentReviewBaseline({...host,assertCurrent:assertContext},{baselineId,stageRef:row['stageRef']})
  const facts=await readEffectiveFacts(captured,assertConsumer,baseline)
  const requirements=await readRequirementBindingHash(captured.nodeIds,assertConsumer,baseline)
  const responseDependencyHash=await hashEffectiveResponseDependencies(responseHash,facts.responseDisplayRefs)
  const assertDependencies=()=>{facts.assertCurrent();requirements.assertCurrent()}
  assertDependencies()
  return Object.freeze({facts,requirements,responseDependencyHash,assertCurrent:assertDependencies})
 }
 const readSubtreeReviewDependencies:ContentCandidateBinding['readSubtreeReviewDependencies']=async(nodeId,responseTargets,assertConsumer)=>{
  assertCurrent();assertConsumer?.()
  const subtreeHash=nodes.subtreeHashes.find(item=>item.nodeId===nodeId)?.subtreeHash
  if(subtreeHash===undefined)throw Error('CONTENT_REVIEW_SUBTREE_REQUIRED')
  const {nodeIds}=resolveContentTargetScope({projectId:host.projectId,basisNodes:payloads,responses:[],
   scope:{schemaVersion:2,projectId:host.projectId,targets:[{kind:'NODE',nodeId,extent:'SUBTREE'}]}})
  const dependencies=await readReviewDependencies({nodeIds,responses:responseTargets},assertConsumer)
  dependencies.assertCurrent()
  return Object.freeze({...dependencies,subtreeHash,nodeIds:Object.freeze([...nodeIds])})
 }
 const readQualificationHash:ContentCandidateBinding['readQualificationHash']=async(reviewIds,assertConsumer)=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const reviews:unknown=Object.getOwnPropertyDescriptor(manifest,'qualificationReviews')?.value
  const qualificationHash=await hashQualificationReviews(reviews,reviewIds)
  assertContext()
  return Object.freeze({qualificationHash,requiresUseCheck:true,assertCurrent:assertContext})
 }
 const readSubtreeEffectiveHash:ContentCandidateBinding['readSubtreeEffectiveHash']=async(nodeId,responseTargets,sources)=>{
  const dependencies=await readSubtreeReviewDependencies(nodeId,responseTargets,sources.assertConsumer)
  const {nodeIds}=dependencies,selected=new Set(nodeIds)
  const supplement=await sources.readSupplement(nodeIds)
  const calculations=[...supplement.calculations]
  if(calculations.some(item=>!verifiedExpansions.has(item)))throw Error('CONTENT_REVIEW_CALCULATION_SOURCE')
  const assertSupplement=()=>{
   dependencies.assertCurrent();supplement.assertCurrent()
   for(const calculation of calculations)calculation.assertCurrent()
  }
  assertSupplement()
  const displayRefs:unknown[]=[...dependencies.facts.nodeDisplayRefs]
  const calculationTables=nodes.readCalculationTableIds(nodeIds)
  const calculationInputsHash=await hashCalculationInputSet(calculationTables,calculations.map(item=>item.table))
  assertSupplement()
  const expected=new Set(payloads.filter(node=>selected.has(node.nodeId)).flatMap(node=>
   readContentSupplementalDisplayPositions(node).map(occurrence=>JSON.stringify([node.nodeId,occurrence]))))
  for(const {table} of calculations)for(const occurrence of readContentSupplementalDisplayPositions(table.presentationNode))
   expected.add(JSON.stringify([table.nodeId,occurrence]))
  visitSnapshotReferences(supplement.displayRefs,item=>{
   const ref=snapshotReferenceFields(item,['nodeId','occurrence','displayHash'],'CONTENT_REVIEW_DISPLAY_SCOPE')
   const {nodeId:owner,occurrence}=ref
   if(typeof owner!=='string'||!expected.delete(JSON.stringify([owner,occurrence])))throw Error('CONTENT_REVIEW_DISPLAY_SCOPE')
   displayRefs.push(ref)
  },'CONTENT_REVIEW_DISPLAY_SCOPE')
  if(expected.size)throw Error('CONTENT_REVIEW_DISPLAY_INCOMPLETE')
  const qualification=await readQualificationHash(supplement.qualificationIds,assertSupplement)
  const rules=await readContentRulesHash(nodeIds,sources.readTemplate)
  const assertEffective=()=>{qualification.assertCurrent();rules.assertCurrent()}
  assertEffective()
  const effectiveHash=await hashContentEffective({
   subtreeHash:dependencies.subtreeHash,displayRefs,factDependencyHash:dependencies.facts.factDependencyHash,
   requirementBindingHash:dependencies.requirements.requirementBindingHash,responseDependencyHash:dependencies.responseDependencyHash,
   qualificationHash:qualification.qualificationHash,contentRulesHash:rules.contentRulesHash,
   calculationInputsHash,
  })
  assertEffective()
  return Object.freeze({effectiveHash,requiresUseCheck:true,assertCurrent:assertEffective})
 }
 const readFixedRequirement=async(pin:RevisionRequirementPin,assertConsumer?:()=>void):Promise<ContentCandidateRequirementBinding>=>{
  const {chapterId,lineageId,version}=pin
  const assertContext=()=>{
   assertCurrent()
   assertConsumer?.()
   if(pin.chapterId!==chapterId||pin.lineageId!==lineageId||pin.version!==version)
    throw Error('CONTENT_CANDIDATE_REQUIREMENT_PIN')
  }
  assertContext()
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  const matched=Array.isArray(requirementPins)&&requirementPins.some((item:unknown)=>{
   const originalPin=snapshotReferenceFields(item,['chapterId','lineageId','version'],'CONTENT_CANDIDATE_REQUIREMENT_PIN')
   return originalPin['chapterId']===chapterId&&originalPin['lineageId']===lineageId&&originalPin['version']===version
  })
  if(!matched)throw Error('CONTENT_CANDIDATE_REQUIREMENT_PIN')
  const result=await readContentBaselineRequirement({...host,assertCurrent:assertContext},{baselineId,stageRef:row['stageRef'],lineageId,version})
  result.assertCurrent()
  return Object.freeze({...result,requiresRevisionMatchCheck:false})
 }
 const readFixedTenderRecord=async(reference:unknown,assertConsumer?:()=>void)=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertContext()
  const fixedReference=readTenderRecordReference(reference)
  const baselineId=row['baselineId']
  if(typeof baselineId!=='string')throw Error('CONTENT_CANDIDATE_BASELINE_REQUIRED')
  assertLaterView('TenderRecord','selectedTenderRecord','CONTENT_TENDER_RECORD_STALE')
  const baseline=await readContentBaselineTenderRecord({...host,assertCurrent:assertContext},{baselineId,stageRef:row['stageRef']},fixedReference)
  return readContentTenderRecord({...host,assertCurrent:baseline.assertCurrent},fixedReference)
 }
 const readPreviewVersions=async(assertConsumer?:()=>void):Promise<PreviewVersionSession>=>{
  const assertContext=()=>{assertCurrent();assertConsumer?.()}
  assertCandidatePreviewRefreshable(host,{})
  const basisRevision=await readContentRevisionBasis({...host,assertCurrent:assertContext},revisions)
  const assertRevisions=()=>{assertContext();basisRevision.assertCurrent()}
  const readVersion=async(revisionKey:DataViewKey|null,role:ContentSnapshotRole):Promise<PreviewVersion|null>=>{
   assertRevisions()
   if(revisionKey===null)return null
   const view=host.runtime.resolveView(revisionKey),revisionRow=view?.rows[0],hash=revisionRow?.['snapshotHash']
   if(!view||!revisionRow||typeof hash!=='string')throw Error('CONTENT_CANDIDATE_SNAPSHOT_REQUIRED')
   const assertRevisionRow=view.captureReadRow(revisionRow,['projectId','snapshotHash','baselineId','stageRef','templateRefs'])
   const versionHost={...host,assertCurrent:()=>{assertRevisions();assertRevisionRow()}}
   const index=await readContentSnapshotIndex(versionHost,{snapshotHash:hash},role)
   assertRevisionManifest(host.runtime.resolveView(index.dataViewKey)?.rows[0]?.['manifest'],revisionRow)
   const members=await readContentSnapshotNodes(versionHost,index)
   return Object.freeze({snapshot:index,nodes:members})
  }
  const [basis,head]=await Promise.all([readVersion(basisRevision.dataViewKey,'basis'),readVersion(revisions.headDataViewKey,'head')])
  const assertPreview=()=>{assertRevisions();basis?.nodes.assertCurrent();head?.nodes.assertCurrent()}
  assertPreview()
  const versions={basis,head,candidate:Object.freeze({snapshot,nodes}),assertCurrent:assertPreview}
  const captureSelection=(input:CandidateNodeSelection)=>captureNodeSelection(input,input.role==='candidate'?versions.candidate:head,assertPreview)
  return Object.freeze({...versions,
   async verifyRootHashes(contract:string){
    const verify=(revisionDataViewKey:DataViewKey,snapshotIndex:ContentSnapshotIndexBinding)=>verifyReadableRevisionRoot({
     host:{...host,assertCurrent:assertPreview},revisionDataViewKey,snapshot:snapshotIndex,contract,
    })
    const [candidateRoot,basisRoot,headRoot]=await Promise.all([
     verify(revisions.candidateDataViewKey,snapshot),
     basis&&basisRevision.dataViewKey?verify(basisRevision.dataViewKey,basis.snapshot):null,
     head&&revisions.headDataViewKey?verify(revisions.headDataViewKey,head.snapshot):null,
    ])
    const assertRoots=()=>{candidateRoot.assertCurrent();basisRoot?.assertCurrent();headRoot?.assertCurrent()}
    assertRoots()
    return Object.freeze({candidate:candidateRoot,basis:basisRoot,head:headRoot,assertCurrent:assertRoots})
   },
   previewText:(changes:unknown)=>previewTextFromVersions(versions,changes),
   captureNodeTextSelection:captureSelection,
   previewNodeTextChange:async(change:NodeTextChange)=>{
    assertPreview()
    const assertTargetScope=candidate.captureReadRow(row,['targetScope'])
    const {operation}=change
    const [target,source]=await Promise.all([
     captureSelection({...change.target,role:'head',mode:operation==='insert'?'INSERTION':'TEXT'}),
     change.operation==='delete'?null:captureSelection({...change.source,role:'candidate',mode:'TEXT'}),
    ])
    assertTargetScope()
    return previewTextFromVersions(versions,[{operation,targetRef:target.reference,...(source?{sourceRef:source.reference}:{})}])
   },
  })
 }
 const readNodes=(version:PreviewVersion|null)=>{
   const key=version?.nodes.dataViewKey
   if(!key)return []
   const view=host.runtime.resolveView(key)
   if(!view)throw Error('CONTENT_CANDIDATE_NODE_REQUIRED')
   return view.rows.map(member=>member['payload'])
 }
 const readManifest=(version:PreviewVersion|null)=>version===null?null:
   host.runtime.resolveView(version.snapshot.dataViewKey)?.rows[0]?.['manifest']
 const previewScope=async(input:PreviewScopeInput,assertConsumer?:()=>void):Promise<CandidateScopePreview>=>{
  assertCurrent();assertConsumer?.()
  const assertTargetScope=candidate.captureReadRow(row,['targetScope'])
  assertCandidatePreviewRefreshable(host,input)
  const {declaredAddedNodeIds,volumeDestinations,originalFormTemplate}=structuredClone(input)
  const versions=await readPreviewVersions(assertConsumer)
  const volume=volumeDestinations===undefined?undefined:await verifyVolumePlanFromBaseline(volumeDestinations)
  const mappedForm=originalFormTemplate===undefined?undefined:await readRegisteredOriginalForm({...host,assertCurrent},originalFormTemplate)
  const assertPreview=()=>{versions.assertCurrent();assertTargetScope();volume?.assertCurrent();mappedForm?.assertCurrent()}
  assertPreview()
  let originalFormBasisCheck:CandidateScopePreview['originalFormBasisCheck']
  if(originalFormTemplate){
   const {documentId,templateRef,templateVersion}=originalFormTemplate
   if(mappedForm?.state!=='MATCHED'||mappedForm.baselineId!==row['baselineId']||!Array.isArray(templateRefs)||
    !templateRefs.some(item=>isRecord(item)&&item['documentId']===documentId&&item['key']===templateRef&&item['version']===templateVersion))
    throw Error('CONTENT_CANDIDATE_ORIGINAL_FORM_SCOPE')
   originalFormBasisCheck=Object.freeze({owner:'DocumentTemplate',scopeRef:Object.freeze({projectId:host.projectId,
    baselineId:mappedForm.baselineId,documentId}),scopeVersion:snapshotHash,recordRefs:Object.freeze([
    Object.freeze({templateRef,templateVersion,formRef:mappedForm.formRef,tenderRecordRef:mappedForm.tenderRecordRef,mappings:mappedForm.mappings}),
   ])})
  }
  const result=previewScopedRevisionChanges({projectId:host.projectId,basis:readNodes(versions.basis),
   current:readNodes(versions.head),candidate:readNodes(versions.candidate),targetScope:row['targetScope'],declaredAddedNodeIds},
  {basis:readManifest(versions.basis),current:readManifest(versions.head),candidate:readManifest(versions.candidate)})
  assertPreview()
  return Object.freeze({...result,...(volume?{volumeBasisCheck:volume.basisCheck}:{}),
   ...(originalFormBasisCheck?{originalFormBasisCheck}:{}),assertCurrent:assertPreview})
 }
 const previewTextFromVersions=async(versions:PreviewVersions,changes:unknown):Promise<TextPreviewBinding>=>{
  versions.assertCurrent()
  if(expectedHead===null)throw Error('CONTENT_TEXT_HEAD_REQUIRED')
  const assertTargetScope=candidate.captureReadRow(row,['targetScope'])
  const capturedChanges=structuredClone(changes)
  const assertPreview=()=>{versions.assertCurrent();assertTargetScope()}
  assertPreview()
  const readResponses=(version:PreviewVersion|null)=>{
   const error='CONTENT_TEXT_RESPONSE_SNAPSHOT',values:ContentResponseTextSnapshot[]=[]
   const versionManifest=snapshotReferenceRecord(readManifest(version),error)
   visitSnapshotReferences(versionManifest['responses'],value=>{
    const response=snapshotReferenceRecord(value,error)
    if(Object.hasOwn(response,'chapterId'))return
    const {id,assignmentId,statement,data}=response
    if(typeof id!=='string'||typeof assignmentId!=='string'||typeof statement!=='string')throw Error(error)
    values.push({projectId:host.projectId,responseId:id,assignmentId,statement,data:snapshotReferenceRecord(data,error)})
   },error)
   return values
  }
  const result=await previewContentTextSnapshot({projectId:host.projectId,candidateRevisionId,
   expectedHead,targetScope:row['targetScope'],changes:capturedChanges,
   candidateNodes:readNodes(versions.candidate),currentNodes:readNodes(versions.head),
   candidateResponses:readResponses(versions.candidate),currentResponses:readResponses(versions.head)})
  assertPreview()
  return Object.freeze({...result,assertCurrent:assertPreview})
 }
 const captureNodeSelection=async(input:CandidateNodeSelection,version:PreviewVersion|null,assertContext:()=>void):Promise<TextSelectionBinding>=>{
  const {role,nodeId,path,start,end,mode}=input
  assertContext()
  const revisionId=role==='candidate'?candidateRevisionId:expectedHead
  if(revisionId===null)throw Error('CONTENT_TEXT_HEAD_REQUIRED')
  const key=version?.nodes.dataViewKey
  if(!key)throw Error('CONTENT_CANDIDATE_NODE_REQUIRED')
  const assertSelection=()=>{assertContext();version.nodes.assertCurrent()}
  assertSelection()
  const selected=host.runtime.resolveView(key)?.rows.find(member=>member['nodeId']===nodeId)
  if(!selected)throw Error('CONTENT_CANDIDATE_NODE_REQUIRED')
  const result=await captureContentTextSpan({projectId:host.projectId,revisionId,owner:{kind:'NODE',nodeId},
   object:selected['payload'],path,start,end,mode})
  assertSelection()
  return Object.freeze({...result,assertCurrent:assertSelection})
 }
 const previewText=async(changes:unknown,assertConsumer?:()=>void)=>{
  const capturedChanges=structuredClone(changes)
  if(expectedHead===null)throw Error('CONTENT_TEXT_HEAD_REQUIRED')
  return (await readPreviewVersions(assertConsumer)).previewText(capturedChanges)
 }
 const captureNodeTextSelection=async(input:CandidateNodeSelection,assertConsumer?:()=>void)=>{
  const capturedInput={...input}
  if(capturedInput.role==='head')return (await readPreviewVersions(assertConsumer)).captureNodeTextSelection(capturedInput)
  return captureNodeSelection(capturedInput,{snapshot,nodes},()=>{assertCurrent();assertConsumer?.()})
 }
 return Object.freeze({runtime:host.runtime,readFixedFact,
  readEffectiveFacts:(scope:ReviewScope,assertConsumer?:()=>void)=>readEffectiveFacts(scope,assertConsumer),
  hashNodeCalculationInputs,readCalculationTemplates,resolveCalculationGenerators,expandAttachmentIndex,
  readNodeEffectiveFacts:(nodeIds:readonly string[],assertConsumer?:()=>void)=>readEffectiveFacts({nodeIds,responses:[]},assertConsumer),
  readFixedRequirement,readRequirementPinIssues,verifyReviewedResponse,verifyVolumePlan,verifyVolumePlanFromBaseline,
  readRequirementBindingHash:(nodeIds:readonly string[],assertConsumer?:()=>void)=>readRequirementBindingHash(nodeIds,assertConsumer),
  readReviewDependencies,readSubtreeReviewDependencies,readSubtreeEffectiveHash,readQualificationHash,readContentRulesHash,readFixedTenderRecord,readPreviewVersions,previewScope,previewText,captureNodeTextSelection,revisions,snapshot,nodes,revisionMatchVerified:true,templateBindingsVerified:true,requirementBindingsVerified:true,
  verifyRootHash:(contract:string)=>verifyReadableRevisionRoot({host:{...host,assertCurrent},revisionDataViewKey:revisions.candidateDataViewKey,snapshot,contract}),
  responseAnchorsVerified:true,responseTextVerified:true,requiresResponseReferenceChecks:true,requiresResponsePayloadChecks:true,
  requiresTemplateResourceChecks:true,requiresRequirementVersionChecks:true,
  requiresBusinessSectionChecks:true,assertCurrent})
}
