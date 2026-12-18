/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-active-page-persistence
 * 职责：按企业、本人和编辑应用记住配置页及其入口节点。
 * 边界：身份缺失、变化或存储不可用时跳过偏好，不读取归属不明的项目旧键。
 * AI用途：重开时用当前蓝图核对节点及页面，参数和权限均不得从偏好恢复。
 */
import { lowcodeApi } from '@/platform-adapters/lowcode-http'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'

/** 只保存选择所需的稳定身份，不保留会话对象。身份缺失或冲突时跳过偏好。 */
function selectionOwner() {
  const session = lowcodeApi.session.get()
  let enterprise: string
  const user = session?.identity.userId
  if (!user?.trim() || user.trim() !== user) return undefined
  try {enterprise = requireCurrentEnterpriseId(session)} catch {return undefined}
  return {enterprise, user}
}

/** 固定工作区创建时的本人及企业，迟到操作不能改写新身份的选择。 */
export function captureSelectionKey() {
  const owner = selectionOwner()
  return (projectId: string) => {
    const current = selectionOwner()
    if (!owner || current?.enterprise !== owner.enterprise || current.user !== owner.user || !projectId.trim()) return undefined
    return `project-blueprint:selection:v2:${JSON.stringify([owner.enterprise, owner.user, projectId])}`
  }
}
// 配置页 ID 禁止斜线，首次分隔后的完整文本属于节点。旧记录只有页面 ID。
export function readPersistedPageSelection(key: string | undefined) {
  if (!key || typeof window === 'undefined') return {}
  try {
    const saved = window.localStorage.getItem(key)
    if (!saved) return {}
    const separator = saved.indexOf('/')
    return separator < 0 ? {preserveActivePageId: saved.trim()}
      : {preserveActivePageId: saved.slice(0, separator), preserveSelectedNodeId: saved.slice(separator + 1)}
  } catch {
    return {}
  }
}

export function persistActivePageId(key: string | undefined, pageId: string, nodeId?: string): void {
  if (typeof window === 'undefined') return
  if (!key) return
  try {
    if (pageId) window.localStorage.setItem(key, nodeId ? `${pageId}/${nodeId}` : pageId)
    else window.localStorage.removeItem(key)
  } catch {
    // ignore storage failures
  }
}