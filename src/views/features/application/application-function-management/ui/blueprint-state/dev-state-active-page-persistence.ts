export function buildActivePageStorageKey(projectId: string): string {
  return `project-blueprint:active-page:${projectId}`
}

// 配置页 ID 禁止斜线，首次分隔后的完整文本属于节点。旧记录只有页面 ID。
export function readPersistedPageSelection(projectId: string) {
  if (typeof window === 'undefined') return {}
  try {
    const saved = window.localStorage.getItem(buildActivePageStorageKey(projectId))
    if (!saved) return {}
    const separator = saved.indexOf('/')
    return separator < 0 ? {preserveActivePageId: saved.trim()}
      : {preserveActivePageId: saved.slice(0, separator), preserveSelectedNodeId: saved.slice(separator + 1)}
  } catch {
    return {}
  }
}

export function persistActivePageId(projectId: string, pageId: string, nodeId?: string): void {
  if (typeof window === 'undefined') return
  const key = buildActivePageStorageKey(projectId)
  try {
    if (pageId) window.localStorage.setItem(key, nodeId ? `${pageId}/${nodeId}` : pageId)
    else window.localStorage.removeItem(key)
  } catch {
    // ignore storage failures
  }
}