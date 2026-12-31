/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison
 * 职责：工作区内逐文件对照最近一次人工决定与发布清单。
 * 边界：摘要相等只说明正文一致，不证明正式采用关系。
 * AI用途：核对生成前、候选、决定和发布正文，拒绝后应单独标识保留稿来源。
 */
import type {PageDesignAiRunResult} from '@/services/page-design/page-design-ai-runner'
import type {PageToolFileName} from '@spark-appworks/spark-project-model'
import type {PageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import {sha256} from '@spark-appworks/spark-utils'

/** 对单个候选文件作出的采纳、修改或拒绝决定。 */
const decisionLabels = {accept:'采纳候选', modified:'人工修改', reject:'拒绝候选'} as const
type Decision = keyof typeof decisionLabels

/** 人工修改必须交回本人核对的工作稿，空正文也是明确的修改。 */
export type PageFileReviewArgs = [decision: 'modified', reviewedText: string]
  | [decision: Exclude<Decision, 'modified'>, reviewedText?: string]

/** 非类型化调用不能用其他决定清除待审记录或生成发布摘要。 */
export function isPageFileDecision(value: unknown): value is Decision {
  return typeof value === 'string' && Object.hasOwn(decisionLabels, value)
}

/** 同一请求可比较的应用、节点和工具，跨节点同名文件不可互认。 */
type DecisionTarget = Readonly<{
  /** 原应用键。 */
  projectId: string
  /** 蓝图节点键。 */
  nodeId: string
  /** 页面工具键。 */
  pageId: string
  /** 作出决定时的正式调用地址摘要，包括附加场景和输入。 */
  navigationSha256: string
  /** 主场景单独登记，不从目标地址推断。 */
  mainScenarioId: string | null
}>

function sameTarget(left: DecisionTarget, right: DecisionTarget): boolean {
  return left.projectId === right.projectId && left.nodeId === right.nodeId && left.pageId === right.pageId
    && left.navigationSha256 === right.navigationSha256 && left.mainScenarioId === right.mainScenarioId
}

/** 生成摘要前的原请求、需求来源、三份正文及可选的规则检查结果。 */
type DecisionSource = DecisionTarget & Readonly<{
  /** 本次生成请求的标识，不按页面名称配对。 */
  requestId: string
  /** 在同一次请求中分别审查的工具文件。 */
  fileName: PageToolFileName
  /** 人工明确选择的处理方式，不由正文相等推断。 */
  decision: Decision
  /** 发起生成时提交的需求。 */
  description: string
  /** 生成时固定的节点调用与蓝图策划依据。 */
  planningText: string
  /** 本次使用的工作流定义和版本信息。 */
  sourceText: string
  /** 生成前的工作稿。 */
  before: string
  /** 本次生成的候选正文。 */
  proposed: string
  /** 人工决定后实际留在编辑器的正文。 */
  decided: string
  /** 交还审查时原候选草稿已被独立替换。 */
  independentDraft?: boolean
  /** 规则文件的候选引用检查和决定稿检查结果。 */
  validation?: PageDesignAiRunResult['ruleCheck'] & Readonly<{decided: '通过' | '未执行'}>
}>

/** 保留工作流来源，需求和文件正文仅保留摘要，避免保留一份可独立读取或写回的工作稿。 */
async function digestDecision(input: DecisionSource): Promise<DecisionRecord> {
  const [requestHash, beforeHash, candidateHash, decidedHash] = await Promise.all([
    sha256(JSON.stringify([input.description, input.planningText, input.sourceText])),
    sha256(input.before), sha256(input.proposed), sha256(input.decided),
  ])
  return Object.freeze({navigationSha256:input.navigationSha256, mainScenarioId:input.mainScenarioId,
    projectId:input.projectId, nodeId:input.nodeId, pageId:input.pageId, requestId:input.requestId, fileName:input.fileName, decision:input.decision, sourceText:input.sourceText,
    requestHash, beforeHash, candidateHash, decidedHash, ...(input.independentDraft ? {independentDraft:true} : {}), ...(input.validation ? {validation:input.validation} : {})})
}

/** 本次决定摘要及拒绝后仍能与原稿匹配的上一份决定。 */
type DecisionDigest = DecisionRecord & Readonly<{
  /** 拒绝后保留原稿时，与其摘要匹配的前次决定。 */
  retained?: DecisionRecord
}>

/** 只在原发布指针已精确回读时调用。拒绝后重新复制候选也不能改写决定。 */
export function comparePageAiPublication(manifest: PageToolPublicationManifest, decisions: readonly DecisionDigest[], version: number) {
  return decisions.flatMap(item => {
    const files = manifest.files.filter(entry => entry.fileName === item.fileName)
    const file = files[0]
    if (!manifest.call || !sameTarget(item, {...manifest.call, pageId: manifest.pageId}) || !file || files.length !== 1) {
      return [{changed:true, text:`发布对照 ${item.requestId} · ${item.fileName} · 应用、节点、工具、场景调用或清单文件无法唯一配对，待核`}]
    }
    const changed = file.sha256 !== item.decidedHash
    const label = decisionLabel(item)
    const result = changed ? '发布正文与决定稿不同'
      : item.decision === 'accept' ? '发布正文与采纳候选一致' : '发布正文与决定稿一致'
    const match = changed && file.sha256 === item.beforeHash ? ' · 发布正文与生成前原稿一致'
      : changed && file.sha256 === item.candidateHash
        ? item.decision === 'reject' ? ' · 发布正文与已拒绝候选一致' : ' · 发布正文与原候选一致'
        : ''
    const check = item.validation
    const validation = check ? [
      `规则引用 ${check.version} · 原候选${check.candidate} · 决定稿${check.decided}`,
      check.conflicts?.length ? `原候选冲突：${check.conflicts.join('；')}` : '',
      check.pendingScenes?.length ? `原候选待核场景：${check.pendingScenes.join('、')}` : '',
    ].filter(Boolean).join(' · ') : '无规则引用检查记录'
    return [{changed, text:`发布对照 ${item.requestId} · ${file.fileName} v${file.version} · 清单 v${version} · ${label} · ${result}${match}${retainedSource(item, file.sha256)}`
      + ` · ${manifest.call.projectId}/${manifest.call.nodeId}/${manifest.pageId} · ${item.sourceText} · ${validation} · 生成与决定阶段运行验证未执行 · 企业启用与新实例装载待核 · SHA-256 需求及来源 ${item.requestHash}，原稿 ${item.beforeHash}，候选 ${item.candidateHash}，决定稿 ${item.decidedHash}，发布稿 ${file.sha256}（仅本地正文对照）`}]
  })
}

/** 由原决定生成的只读记录，供发布时按文件比对正文摘要。 */
type DecisionRecord = DecisionTarget & Readonly<{
  /** 原始生成请求。 */
  requestId: string
  /** 与清单逐项对照的工具文件名。 */
  fileName: PageToolFileName
  /** 原请求的人工决定，后续发布不能改写。 */
  decision: Decision
  /** 生成候选时使用的工作流来源。 */
  sourceText: string
  /** 需求、策划依据和工作流来源的组合摘要。 */
  requestHash: string
  /** 生成前工作稿的摘要，连续拒绝时用于核对保留稿。 */
  beforeHash: string
  /** AI 候选摘要，不能单独证明采纳。 */
  candidateHash: string
  /** 人工确认后保留的正文摘要。 */
  decidedHash: string
  /** 独立重建稿可与已拒绝候选同文。 */
  independentDraft?: boolean
  /** 保留原轮规则检查，不代表运行验证通过。 */
  validation?: DecisionSource['validation']
}>

/** 连续拒绝只保留一份有效的原决定。改稿或更换工作稿后，不能借用旧候选的来源。 */
export async function digestPageAiDecision(input: DecisionSource, previous?: Promise<DecisionDigest | undefined>): Promise<DecisionDigest> {
  const current = await digestDecision(input)
  if (current.decision !== 'reject' || current.beforeHash !== current.decidedHash) return current
  const prior = await previous
  const retained = prior?.decision === 'reject' && !keptManualDraft(prior) ? prior.retained : prior
  if (retained?.fileName !== current.fileName || !sameTarget(current, retained) || retained.decidedHash !== current.beforeHash) return current
  return Object.freeze({...current, retained})
}

function retainedSource(item: DecisionDigest, publishedHash: string): string {
  const prior = item.retained
  if (prior?.decidedHash !== publishedHash) return ''
  const label = decisionLabel(prior)
  return ` · 保留稿来源 ${prior.requestId} · ${label} · ${prior.sourceText} · SHA-256 需求及来源 ${prior.requestHash}，候选 ${prior.candidateHash}，决定稿 ${prior.decidedHash}`
}

/** 交还审查前独立重建的工作稿即使与候选同文，也不能因拒绝而丢失来源。 */
function keptManualDraft(item: DecisionRecord): boolean {
  return item.decision === 'reject' && item.decidedHash !== item.beforeHash && (item.independentDraft === true || item.decidedHash !== item.candidateHash)
}

function decisionLabel(item: DecisionRecord): string {
  if (keptManualDraft(item)) return item.decidedHash === item.candidateHash
    ? '拒绝候选，保留人工稿（人工稿与已拒绝候选正文相同）' : '拒绝候选，保留人工稿'
  return decisionLabels[item.decision]
}
