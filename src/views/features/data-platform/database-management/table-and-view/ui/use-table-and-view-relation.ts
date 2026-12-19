/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-relation
 * 职责：表设计中的表关系编辑会话：对端候选读取、新增/编辑入口、对端与主从端点切换、取消、保存与删除选中关系。
 * 边界：只经 platform-adapters 的关系 DataView 操作；保存先预检再 saveChanges，目标在中途变化时释放会话并明确报错，不自动重发或改写新目标；结果以 success 与回读为准。
 * AI用途：关系对话框无法打开/保存、提示“关系…目标已变化”或保存后关系列表未更新时从这里入手。
 */
import {DataViewFilter} from '@spark-appworks/spark-data'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_RELATION_MODEL,
  DATABASE_CATALOG_RELATION_PEER_VIEW,
  DATABASE_CATALOG_RELATION_TABLE_VIEW,
  DATABASE_CATALOG_TABLE_MODEL,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  databaseCatalogRelationDeleteSelected,
  databaseCatalogRelationRefreshForTable,
} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
import {
  type DatabaseCatalogTableContext,
  databaseCatalogRelationAssertIdentity,
  databaseCatalogRelationAssertSession,
  databaseCatalogRelationCancel,
  databaseCatalogRelationChoosePeer,
  databaseCatalogRelationPrepareCreate,
  databaseCatalogRelationPrepareEdit,
  databaseCatalogRelationRelease,
  databaseCatalogRelationSwitchRole,
} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewRefresh} from './use-table-and-view-refresh'
import type {TableAndViewRelationExpression} from './use-table-and-view-relation-expression'
import type {TableAndViewRelationValidation} from './use-table-and-view-relation-validation'
import type {TableAndViewState} from './use-table-and-view-state'

/** 关系会话簇输入：共享页面状态、操作包装、投影、刷新簇与前序关系簇。 */
export type TableAndViewRelationOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 按当前选择重新装载目录。 */
  refresh: TableAndViewRefresh
  /** 记录本次关系表达式的校验结果。 */
  validation: TableAndViewRelationValidation
  /** 关联父子表的完整过滤条件。 */
  expression: TableAndViewRelationExpression
}>

/** 创建关系会话簇。 */
export function useTableAndViewRelation(options: TableAndViewRelationOptions) {
  const {dataSet, relationView, relationSession, tableDesignOpen, actionError, revision, generations} = options.state
  const {act} = options.action
  const {selectedTableContext} = options.projection
  const {refreshTableRelations} = options.refresh
  // await 之后重新读取表设计开关，不沿用 await 之前的收窄结果。
  const designOpen = (): boolean => tableDesignOpen.value
  const {sameTableContext, relationSessionMatches, validateRelationBeforeSave} = options.validation
  const {
    relationExpressionEditing, relationExpressionGeneration, relationExpressionColumns, relationExpressionContext,
    relationExpressionError, relationExpressionWarning,
  } = options.expression
  async function loadRelationPeerCandidates(ds: DataSet, context: DatabaseCatalogTableContext): Promise<DataView> {
    const peers = ds.getView(DATABASE_CATALOG_TABLE_MODEL, DATABASE_CATALOG_RELATION_PEER_VIEW)
    if (!peers) throw new Error('表目录缺少关系对端命名视图')
    const filter = DataViewFilter.group({logic: 'and', filters: [
      {field: 'dbid', operator: 'eq', value: context.dbId},
      {field: peers.primaryKey, operator: 'ne', value: context.tableId},
    ]})
    await peers.setFilter(filter.toJSON())
    if (peers.loadingError) throw peers.loadingError
    return peers
  }
  async function beginRelationCreate(role: 'master' | 'child'): Promise<void> {
    const ds = dataSet.value
    const relations = relationView.value
    const context = selectedTableContext.value
    const selection = generations.selection
    if (!ds || !relations || !context) throw new Error('请先选择物理表并打开表设计')
    await loadRelationPeerCandidates(ds, context)
    if (dataSet.value !== ds || relationView.value !== relations || !sameTableContext(selectedTableContext.value, context)
      || generations.selection !== selection || !tableDesignOpen.value) throw new Error('关系新增目标已变化，请重试')
    const session = await databaseCatalogRelationPrepareCreate(relations, context, role)
    if (dataSet.value !== ds || relationView.value !== relations || !sameTableContext(selectedTableContext.value, context)
      || generations.selection !== selection || !designOpen()) {
      databaseCatalogRelationCancel(relations, session)
      throw new Error('关系新增目标已变化，已丢弃本次待新增行')
    }
    relationSession.value = session
    actionError.value = ''
  }
  async function beginRelationEdit(): Promise<void> {
    const ds = dataSet.value
    const relations = relationView.value
    const ctx = selectedTableContext.value
    const selection = generations.selection
    if (!ds || !relations || !ctx) throw new Error('请先选择物理表')
    const relationId = relations.getSelectedValues()[0]
    if (typeof relationId !== 'string') throw new Error('请先选择要编辑的关系')
    await loadRelationPeerCandidates(ds, ctx)
    if (dataSet.value !== ds || relationView.value !== relations || !sameTableContext(selectedTableContext.value, ctx)
      || generations.selection !== selection || !tableDesignOpen.value) throw new Error('关系编辑目标已变化，请重试')
    relationSession.value = databaseCatalogRelationPrepareEdit(relations, ctx, relationId)
    actionError.value = ''
  }
  function onRelationPeerChange(...args: unknown[]): void {
    const control = args.at(-1)
    if (typeof control !== 'object' || control === null || !('cancel' in control) || typeof control.cancel !== 'boolean') return
    control.cancel = true
    try {
      const ds = dataSet.value
      const view = relationView.value
      const session = relationSession.value
      const context = selectedTableContext.value
      const value = args[0]
      if (!ds || !view || !session || !context || typeof value !== 'string') throw new Error('关系对端选择上下文已失效')
      if (!relationSessionMatches({session, dataSet: ds, view, context})) throw new Error('关系对端选择目标已变化')
      const peers = ds.getView(DATABASE_CATALOG_TABLE_MODEL, DATABASE_CATALOG_RELATION_PEER_VIEW)
      const peer = peers?.rows.find(row => peers.getPkKey(row) === value)
      if (!peer) throw new Error('所选关系对端不在当前已加载选项范围')
      databaseCatalogRelationChoosePeer({view, session, context, peerRow: peer})
      revision.value++
      actionError.value = ''
    } catch (cause) {
      actionError.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  function switchRelationRole(role: 'master' | 'child'): void {
    void act(() => {
      const ds = dataSet.value
      const view = relationView.value
      const session = relationSession.value
      const context = selectedTableContext.value
      if (!ds || !view || !session || !context || !relationSessionMatches({session, dataSet: ds, view, context})) {
        throw new Error('关系端点操作目标已变化')
      }
      relationSession.value = databaseCatalogRelationSwitchRole({view, session, context, nextRole: role})
      actionError.value = ''
      revision.value++
    })
  }
  async function cancelRelationDialog(): Promise<void> {
    await act(() => {
      const view = relationView.value
      const session = relationSession.value
      const context = selectedTableContext.value
      if (!view || !session || !context) throw new Error('关系编辑会话已失效')
      databaseCatalogRelationAssertSession(view, session, context)
      databaseCatalogRelationCancel(view, session)
      if (session.mode === 'edit') databaseCatalogRelationRelease(session)
      relationExpressionEditing.value = false
      relationSession.value = undefined
      relationExpressionGeneration.value++
      relationExpressionColumns.value = []
      relationExpressionContext.value = {}
      relationExpressionError.value = ''
      relationExpressionWarning.value = ''
    })
  }
  async function saveRelationDialog(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const view = relationView.value
      const session = relationSession.value
      const context = selectedTableContext.value
      if (!ds || !view || !session || !context) throw new Error('关系编辑会话已失效')
      if (!relationSessionMatches({session, dataSet: ds, view, context})) throw new Error('关系保存目标或查询身份已变化')
      const selection = generations.selection
      let assertValidation: (() => void) | undefined
      if (view.hasUnconfirmedSave) databaseCatalogRelationAssertIdentity(view, session, context)
      else {
        databaseCatalogRelationAssertSession(view, session, context)
        assertValidation = await validateRelationBeforeSave({dataSet: ds, view, session, context, selection})
      }
      if (!relationSessionMatches({session, dataSet: ds, view, context}) || generations.selection !== selection) {
        throw new Error('关系预检完成时编辑目标已变化')
      }
      assertValidation?.()
      const result = await ds.saveChanges({views: [{tableName: DATABASE_CATALOG_RELATION_MODEL,
        viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, ids: [session.rowid]}]})
      if (!result.success) throw new Error(result.message ?? '保存表关系失败')
      if (dataSet.value !== ds || relationView.value !== view || relationSession.value !== session
        || !sameTableContext(selectedTableContext.value, context) || generations.selection !== selection) {
        databaseCatalogRelationRelease(session)
        throw new Error('表关系已提交，但当前目标已变化；新目标保持不变，请重新读取确认')
      }
      databaseCatalogRelationRelease(session)
      relationExpressionEditing.value = false
      relationSession.value = undefined
      relationExpressionGeneration.value++
      relationExpressionColumns.value = []
      relationExpressionContext.value = {}
      await databaseCatalogRelationRefreshForTable(view, context.tableId)
    }, '表关系已保存')
  }
  async function deleteSelectedRelation(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const relations = relationView.value
      if (!ds || !relations) return
      await databaseCatalogRelationDeleteSelected(ds, relations)
      await refreshTableRelations()
    }, '关系已删除')
  }
  return {
    /** 按当前表建立新关系草稿。 */
    beginRelationCreate,
      /** 从目标关系记录进入编辑。 */
      beginRelationEdit,
      /** 选择另一端表后更新可用字段。 */
      onRelationPeerChange,
      /** 切换当前表作为关系父方或子方的身份。 */
      switchRelationRole,
      /** 放弃未提交的关系编辑。 */
      cancelRelationDialog,
      /** 提交本次核验过的关系修改。 */
      saveRelationDialog,
    /** 按选中的原关系键提交移除。 */
    deleteSelectedRelation,
  }
}

/** 关系会话簇的返回形状。 */
export type TableAndViewRelation = ReturnType<typeof useTableAndViewRelation>
