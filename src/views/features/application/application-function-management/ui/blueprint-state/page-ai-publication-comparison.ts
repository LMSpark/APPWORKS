/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison
 * 工作区内逐文件对照最近一次人工决定与发布清单。摘要相等只说明正文一致，不证明正式采用关系。
 */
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
  proposed: string
  decided: string
}>

/** 仅保留摘要，避免保留一份可独立读取或写回的工作稿。 */
export async function digestPageAiDecision(input: DecisionSource) {
  const [requestHash, candidateHash, decidedHash] = await Promise.all([
    sha256(JSON.stringify([input.description, input.planningText, input.sourceText])),
    sha256(input.proposed), sha256(input.decided),
  ])
  return Object.freeze({requestId:input.requestId, fileName:input.fileName, decision:input.decision,
    requestHash, candidateHash, decidedHash})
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
    return [{changed, text:`发布对照 ${item.requestId} · ${file.fileName} v${file.version} · 清单 v${version} · ${label} · ${result}`
      + ` · ${manifest.call?.projectId}/${manifest.call?.nodeId}/${manifest.pageId} · SHA-256 需求及来源 ${item.requestHash}，候选 ${item.candidateHash}，决定稿 ${item.decidedHash}，发布稿 ${file.sha256}（仅本地正文对照）`}]
  })
}
