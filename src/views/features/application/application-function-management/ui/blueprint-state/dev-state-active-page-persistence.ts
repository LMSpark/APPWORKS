export function buildActivePageStorageKey(projectId: string): string {
  return `project-blueprint:active-page:${projectId}`
}

export function readPersistedActivePageId(projectId: string): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(buildActivePageStorageKey(projectId))?.trim() ?? ''
  } catch {
    return ''
  }
}

export function persistActivePageId(projectId: string, pageId: string): void {
  if (typeof window === 'undefined') return
  const key = buildActivePageStorageKey(projectId)
  try {
    if (pageId) window.localStorage.setItem(key, pageId)
    else window.localStorage.removeItem(key)
  } catch {
    // ignore storage failures
  }
}