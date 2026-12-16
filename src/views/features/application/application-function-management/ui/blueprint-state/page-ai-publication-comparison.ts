/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison
 * 工作区内逐文件对照最近一次人工决定与发布清单。摘要相等只说明正文一致，不证明正式采用关系。
 */
import type {PageDesignAiRunResult} from '@/services/page-design/page-design-ai-runner'
import type {PageToolFileName} from '@spark-appworks/spark-project-model'
import type {PageToolPublicationManifest} from '@/platform-adapters/page-delivery/page-tool-publication'
import {sha256} from '@/platform-adapters/sha256-shared'

type Decision = 'accept' | 'modified' | 'reject'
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
export async function digestPageAiDecision(input: DecisionSource) {
  const [requestHash, beforeHash, candidateHash, decidedHash] = await Promise.all([
    sha256(JSON.stringify([input.description, input.planningText, input.sourceText])),
    sha256(input.before), sha256(input.proposed), sha256(input.decided),
  ])
  return Object.freeze({requestId:input.requestId, fileName:input.fileName, decision:input.decision, sourceText:input.sourceText,
    requestHash, beforeHash, candidateHash, decidedHash, ...(input.validation ? {validation:input.validation} : {})})
}

type DecisionDigest = Awaited<ReturnType<typeof digestPageAiDecision>>

/** 只在原发布指针已精确回读时调用。拒绝后重新复制候选也不能改写决定。 */
export function comparePageAiPublication(manifest: PageToolPublicationManifest, decisions: readonly DecisionDigest[], version: number) {
  return decisions.flatMap(item => {
    const file = manifest.files.find(entry => entry.fileName === item.fileName)
    if (!file) return []
    const changed = file.sha256 !== item.decidedHash
    const label = {accept:'采纳候选', modified:'人工修改', reject:'拒绝候选'}[item.decision]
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
    return [{changed, text:`发布对照 ${item.requestId} · ${file.fileName} v${file.version} · 清单 v${version} · ${label} · ${result}${match}`
      + ` · ${manifest.call?.projectId}/${manifest.call?.nodeId}/${manifest.pageId} · ${item.sourceText} · ${validation} · 生成与决定阶段运行验证未执行 · SHA-256 需求及来源 ${item.requestHash}，原稿 ${item.beforeHash}，候选 ${item.candidateHash}，决定稿 ${item.decidedHash}，发布稿 ${file.sha256}（仅本地正文对照）`}]
  })
}
