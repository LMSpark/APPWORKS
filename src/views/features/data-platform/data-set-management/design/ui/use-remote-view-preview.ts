import {shallowRef} from 'vue'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'

type RunPreview = (action: () => Promise<void>) => Promise<void>

/** 捕获读取前的视图配置修订，仅向仍打开的关系或级联编辑面板交付本次预览。 */
export function useRemoteViewPreview(session: () => LowcodeDataSpaceDesignSession, active: () => boolean, run: RunPreview) {
  const remote = shallowRef<{text: string | null; revision: number} | null>(null)
  function previewRemote(): Promise<void> {
    return run(async () => {
      const current = session()
      const revision = current.viewState?.revision
      const text = await current.previewRemoteViews()
      if (active() && revision !== undefined) remote.value = {text, revision}
    })
  }
  return {remote, previewRemote}
}
