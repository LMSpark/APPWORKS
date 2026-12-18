/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-remote-view-preview
 * 职责：为视图、关系和级联编辑器读取当前会话的远端定义。
 * 边界：仅交付原会话、原修订和当前选择下的读取结果，采用由面板另行确认。
 * AI用途：检查远端冲突处理是否仍使用本次展示的原文。
 */
import {shallowRef, watch} from 'vue'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'

/** 读取当前场景的远端定义，修订由原设计会话维护。 */
type PreviewSource = Pick<LowcodeDataSpaceDesignSession, 'previewRemoteViews'> & Readonly<{
  /** 读取前后的修订须相同，未装配定义时不展示可采用的远端原文。 */
  viewState: Readonly<{revision: number}> | null
}>
/** 由编辑面板控制互斥和错误提示的异步读取入口。 */
type RunPreview = (action: () => Promise<void>) => Promise<void>

/** 捕获读取前的视图配置修订，仅向仍打开的视图、关系或级联编辑面板交付本次预览。 */
export function useRemoteViewPreview(session: () => PreviewSource, active: () => boolean, run: RunPreview) {
  const remote = shallowRef<{text: string | null; revision: number} | null>(null)
  let generation = 0
  function invalidatePreview(): void {generation++; remote.value = null}
  watch(session, invalidatePreview, {flush: 'sync'})
  function previewRemote(): Promise<void> {
    return run(async () => {
      invalidatePreview()
      const current = session(), request = generation
      const revision = current.viewState?.revision
      const valid = () => active() && generation === request && current === session() && current.viewState?.revision === revision
      let text: string | null
      try {text = await current.previewRemoteViews()}
      catch (cause) {if (valid()) throw cause; return}
      if (valid() && revision !== undefined) remote.value = {text, revision}
    })
  }
  return {remote, previewRemote, invalidatePreview}
}
