/**
 * @module app:views/features/application/application-function-management/ui/page-design/use-working-file-notices
 * 职责：按活动工作区核验工具文件提示，反馈工作文件基线变化。
 * 边界：只预览已经装配的原文件来源，不接纳远端正文、重绑视图或结算原提交。
 * AI用途：按应用、页面、原数据集和本次请求排除迟到通知。
 */
import {onScopeDispose, watch, type Ref} from 'vue'
import type {DataSet} from '@spark-appworks/spark-data'
import {PAGE_TOOL_FILE_NAMES, type PageToolFileName} from '@spark-appworks/spark-project-model'
import {createPageFileResourceTarget} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {onPageConfigChange, type FileChangeEvent} from '@/services/sse-events'
import type {DevState} from '../blueprint-state/useDevState'

/** 用应用、页面和原数据集识别文件变化提示所属的工作区。 */
type WorkingFileScope = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 原查询及其资源操作的持有方。 */
  owner: {dataSet: DataSet}
}>
type WorkingFileState = ReturnType<DevState['pageToolFileDataViewState']>
const fileIdentityFields = ['fileKey', 'pageId', 'fileName', 'versionId'] as const

function hintedFile(event: FileChangeEvent, scope: WorkingFileScope): PageToolFileName | undefined {
  if (event.pageId !== scope.pageId) return undefined
  return PAGE_TOOL_FILE_NAMES.find(file => event.file === file || event.file === `${scope.projectId}/${scope.pageId}/${file}`)
}

/** 暂存更新中的行仍按 SPARK Data 持有的原值比较，普通编辑覆盖不参与比较。 */
function readBaseline({view, row, id}: WorkingFileState): string {
  const baseline = view.dirtyTracking.getOriginal(id) ?? row
  if (view.rows.length !== 1 || view.dirtyTracking.pendingCreateIds.has(id) || view.dirtyTracking.pendingDeleteIds.has(id)
    || fileIdentityFields.some(field => view.fieldAccess(row, field).read !== 'visible'
      || !Object.hasOwn(row, field) || (Object.hasOwn(baseline, field) && baseline[field] !== row[field]))
    || view.fieldAccess(row, 'text').read !== 'visible' || typeof baseline['text'] !== 'string') {
    throw new Error('工作文件原文不可读')
  }
  return baseline['text']
}

/** 旧通知只有寻址提示，当前已加载的原文件 DataView 才能确认变化。 */
export function useWorkingFileNotices(state: Pick<DevState, 'pageToolFileDataViewState' | 'addStatus'>,
  scope: Readonly<Ref<WorkingFileScope | undefined>>) {
  const requests = new Map<PageToolFileName, symbol>()
  watch(scope, () => requests.clear(), {flush: 'sync'})

  const stop = onPageConfigChange(event => {
    const origin = scope.value
    if (!origin) return
    const fileName = hintedFile(event, origin)
    if (!fileName) return
    const request = Symbol()
    requests.set(fileName, request)
    void checkWorkingFile({origin, fileName, request})
  })
  onScopeDispose(() => {stop(); requests.clear()})

  async function checkWorkingFile(input: Readonly<{origin: WorkingFileScope; fileName: PageToolFileName; request: symbol}>): Promise<void> {
    const {origin, fileName, request} = input
    const isCurrent = () => scope.value === origin && requests.get(fileName) === request
    const read = () => state.pageToolFileDataViewState(origin.pageId, fileName)
    try {
      const original = read()
      const {view, row, id} = original
      const target = createPageFileResourceTarget({appId: origin.projectId, pageId: origin.pageId, fileName})
      if (id !== target.key || row['fileKey'] !== target.key || row['versionId'] !== ''
        || view.dataSet !== origin.owner.dataSet || view.queryContext['appId'] !== origin.projectId
        || view.queryContext['pageId'] !== origin.pageId || view.queryContext['fileName'] !== fileName
        || view.queryContext['versionId'] !== '' || view.mutating) return
      // 暂存保存可能替换行对象，用原查询和暂存前快照固定比较范围。
      const staged = view.dirtyTracking.getOriginal(id)
      const assertOriginal = staged ? view.captureReadResult() : view.captureReadRow(row, [...fileIdentityFields, 'text'])
      const baseline = readBaseline(original)
      const snapshot = await view.previewSource().catch(() => undefined)
      if (!isCurrent()) return
      const current = read()
      assertOriginal()
      if (current.view.mutating || current.view !== view || current.row !== row || current.id !== id
        || view.dirtyTracking.getOriginal(id) !== staged
        || readBaseline(current) !== baseline) return
      if (!snapshot) {
        state.addStatus(`${fileName} 的工作文件核验失败，当前内容已保留。`, 'warning')
        return
      }
      if (snapshot.content === baseline) return
      const detail = current.unconfirmed ? '原提交仍待核验。' : current.dirty
        ? '已保留本地草稿。' : '可在文件编辑器中重新加载。'
      state.addStatus(`${fileName} 的远端正文已变化。${detail}`, 'warning')
    } catch { /* 未取得原正式行或原查询已失效，提示不进入当前设计。 */ }
    finally {if (isCurrent()) requests.delete(fileName)}
  }
}
