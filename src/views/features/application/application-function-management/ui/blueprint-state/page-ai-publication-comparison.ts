/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison
 * 职责：工作区内逐文件对照最近一次人工决定与发布清单。
 * 边界：摘要相等只说明正文一致，不证明正式采用关系。
 * AI用途：核对生成前、候选、决定和发布正文，拒绝后应单独标识保留稿来源。
 */
import type {PageDesignAiRunResult} from '@/services/page-design/page-design-ai-runner'
import type {PageToolFileName} from '@spark-appworks/spark-project-model'
import type {PageToolPublicationManifest} from '@/platform-adapters/page-delivery/page-tool-publication'
import {sha256} from '@/platform-adapters/sha256-shared'

/** 对单个候选文件作出的采纳、修改或拒绝决定。 */
type Decision = 'accept' | 'modified' | 'reject'
/** 生成摘要前的原请求、需求来源、三份正文及可选的规则检查结果。 */
type DecisionSource = Readonly<{
  requestId: string
  fileName: PageToolFileName
  decision: Decision
  description: string
  planningText: string
  sourceText: string
  before: string
  proposed: string
  decided: string
  validation?: PageDesignAiRunResult['ruleCheck'] & Readonly<{decided: '通过' | '未执行'}>
}>

/** 保留工作流来源，需求和文件正文仅保留摘要，避免保留一份可独立读取或写回的工作稿。 */
async function digestDecision(input: DecisionSource) {
  const [requestHash, beforeHash, candidateHash, decidedHash] = await Promise.all([
    sha256(JSON.stringify([input.description, input.planningText, input.sourceText])),
    sha256(input.before), sha256(input.proposed), sha256(input.decided),
  ])
  return Object.freeze({requestId:input.requestId, fileName:input.fileName, decision:input.decision, sourceText:input.sourceText,
    requestHash, beforeHash, candidateHash, decidedHash, ...(input.validation ? {validation:input.validation} : {})})
}

/** 本次决定摘要及拒绝后仍能与原稿匹配的上一份决定。 */
type DecisionDigest = DecisionRecord & Readonly<{retained?: DecisionRecord}>

/** 只在原发布指针已精确回读时调用。拒绝后重新复制候选也不能改写决定。 */
export function comparePageAiPublication(manifest: PageToolPublicationManifest, decisions: readonly DecisionDigest[], version: number) {
  return decisions.flatMap(item => {
    const file = manifest.files.find(entry => entry.fileName === item.fileName)
    if (!file) return []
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
      + ` · ${manifest.call?.projectId}/${manifest.call?.nodeId}/${manifest.pageId} · ${item.sourceText} · ${validation} · 生成与决定阶段运行验证未执行 · SHA-256 需求及来源 ${item.requestHash}，原稿 ${item.beforeHash}，候选 ${item.candidateHash}，决定稿 ${item.decidedHash}，发布稿 ${file.sha256}（仅本地正文对照）`}]
  })
}

/** 由原决定生成的只读记录，供发布时按文件比对正文摘要。 */
type DecisionRecord = Awaited<ReturnType<typeof digestDecision>>

/** 连续拒绝只保留一份有效的原决定。改稿或更换工作稿后，不能借用旧候选的来源。 */
export async function digestPageAiDecision(input: DecisionSource, previous?: Promise<DecisionDigest | undefined>): Promise<DecisionDigest> {
  const current = await digestDecision(input)
  if (current.decision !== 'reject' || current.beforeHash !== current.decidedHash) return current
  const prior = await previous
  const retained = prior?.decision === 'reject' && !keptManualDraft(prior) ? prior.retained : prior
  if (retained?.fileName !== current.fileName || retained.decidedHash !== current.beforeHash) return current
  return Object.freeze({...current, retained})
}

function retainedSource(item: DecisionDigest, publishedHash: string): string {
  const prior = item.retained
  if (prior?.decidedHash !== publishedHash) return ''
  const label = decisionLabel(prior)
  return ` · 保留稿来源 ${prior.requestId} · ${label} · ${prior.sourceText} · SHA-256 需求及来源 ${prior.requestHash}，候选 ${prior.candidateHash}，决定稿 ${prior.decidedHash}`
}

/** 拒绝时仅与生成前原稿及候选都不同的正文可作为独立人工稿追溯。 */
function keptManualDraft(item: DecisionRecord): boolean {
  return item.decision === 'reject' && item.decidedHash !== item.beforeHash && item.decidedHash !== item.candidateHash
}

function decisionLabel(item: DecisionRecord): string {
  if (keptManualDraft(item)) return '拒绝候选，保留人工稿'
  return {accept:'采纳候选', modified:'人工修改', reject:'拒绝候选'}[item.decision]
}
