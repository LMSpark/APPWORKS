/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-relation-expression
 * 职责：关系编辑对话框的表达式目录：端点字段列、关联字段候选、读取代次、加载/错误/警告状态，以及端点签名变化后的重新读取。
 * 边界：只读正式关系端点字段命名视图；端点或会话变化后丢弃迟到结果，权限受限、字段缺失或类型未映射时保留原表达式并呈现原因，不自动改写。
 * AI用途：表达式编辑器无候选字段、提示“原关系表达式保留”或切换端点后候选未刷新时从这里入手。
 */
import {computed, ref, shallowRef, watch} from 'vue'
import {DataViewFilter, RequestState} from '@spark-appworks/spark-data'
import type {DataColumn, DataViewFilterFunctionContext} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_RELATION_FIELD_VIEW,
} from '@/platform-adapters/resources/database/catalog/table-view'
import type {DatabaseCatalogRelationSession} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewRelationValidation} from './use-table-and-view-relation-validation'
import type {TableAndViewState} from './use-table-and-view-state'

/** 表达式目录簇输入：共享页面状态、投影与关系预检簇。 */
export type TableAndViewRelationExpressionOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 记录本次关系表达式的校验结果。 */
  validation: TableAndViewRelationValidation
}>

/** 创建关系表达式目录簇；注册端点签名变化后的 post 刷新观察。 */
export function useTableAndViewRelationExpression(options: TableAndViewRelationExpressionOptions) {
  const {dataSet, relationView, relationSession, busy, revision} = options.state
  const {selectedTableContext} = options.projection
  const {relationText, relationExpressionColumnType, expressionReferenceError, relationSessionMatches} = options.validation
  const relationExpressionColumns = shallowRef<readonly DataColumn[]>([])
  const relationExpressionContext = shallowRef<DataViewFilterFunctionContext>({})
  const relationExpressionLoading = ref(false), relationExpressionError = ref(''), relationExpressionWarning = ref('')
  const relationExpressionGeneration = ref(0)
  const relationExpressionEditing = ref(false)
  const relationEditorBusy = computed(() => busy.value || relationExpressionLoading.value
    || relationView.value?.requestState === RequestState.Loading
    || relationView.value?.mutating === true)
  function setRelationExpressionEditing(session: DatabaseCatalogRelationSession, editing: boolean): void {
    if (relationSession.value !== session) return
    relationExpressionEditing.value = editing
  }
  function relationEndpointSignature(): string {
    const session = relationSession.value
    const view = relationView.value
    if (!session || !view) return ''
    revision.value
    const row = view.getEditingRow(session.rowid)
    if (!row) return ''
    return JSON.stringify([session.rowid, session.currentRole, row['pkdbid'], row['pktbid'], row['pktable'],
      row['fkdbid'], row['fktbid'], row['fktable']])
  }
  async function loadRelationExpressionCatalog(): Promise<void> {
    const ds = dataSet.value
    const view = relationView.value
    const session = relationSession.value
    const context = selectedTableContext.value
    if (!ds || !view || !session || !context || !relationSessionMatches({session, dataSet: ds, view, context})) {
      relationExpressionColumns.value = []
      relationExpressionContext.value = {}
      relationExpressionError.value = ''
      relationExpressionWarning.value = ''
      return
    }
    const identity = relationEndpointSignature()
    const row = view.getEditingRow(session.rowid)
    const parentId = relationText(row?.['pktbid']), childId = relationText(row?.['fktbid'])
    const parentName = relationText(row?.['pktable']), childName = relationText(row?.['fktable'])
    if (!parentId || !childId || !parentName || !childName) {
      relationExpressionGeneration.value++
      relationExpressionColumns.value = []
      relationExpressionContext.value = {}
      relationExpressionLoading.value = false
      relationExpressionError.value = ''
      relationExpressionWarning.value = ''
      return
    }
    const fields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_RELATION_FIELD_VIEW)
    if (!fields) {
      relationExpressionError.value = '字段目录缺少关系端点命名视图；原关系表达式保留'
      relationExpressionWarning.value = ''
      return
    }
    const own = ++relationExpressionGeneration.value
    relationExpressionLoading.value = true
    relationExpressionError.value = ''
    relationExpressionWarning.value = ''
    try {
      const filter = DataViewFilter.condition({field: 'tblid', operator: 'in', value: [parentId, childId]})
      await fields.setFilter(filter.toJSON())
      if (fields.loadingError) throw fields.loadingError
      if (own !== relationExpressionGeneration.value || !relationSessionMatches({session, dataSet: ds, view, context})
        || relationEndpointSignature() !== identity) return
      const rows = fields.rows
      const visibleRows = rows.filter(field => fields.fieldAccess(field, 'tblid').read === 'visible'
        && fields.fieldAccess(field, 'enname').read === 'visible'
        && fields.fieldAccess(field, 'DataType').read === 'visible'
        && fields.fieldAccess(field, 'DataTypeName').read === 'visible'
        && fields.fieldAccess(field, 'cnname').read === 'visible')
      if (visibleRows.length !== rows.length) throw new Error('端点字段目录受数据读取权限限制；原关系表达式保留')
      const parentRows = rows.filter(field => String(field['tblid'] ?? '') === parentId)
      const childRows = rows.filter(field => String(field['tblid'] ?? '') === childId)
      if (!parentRows.length || !childRows.length) throw new Error('当前端点未返回完整物理字段目录；原关系表达式保留')
      const childColumns: DataColumn[] = childRows.flatMap(field => {
        const name = relationText(field['enname'])
        const type = relationExpressionColumnType(field['DataType'])
        if (!name || type === undefined) return []
        return [{name: `${childName}.${name}`, label: `${childName}.${relationText(field['cnname']) || name}`, type}]
      })
      const relatedFields = parentRows.flatMap(field => {
        const name = relationText(field['enname'])
        if (!name) return []
        return [{value: `${parentName}.${name}`, label: `${parentName}.${relationText(field['cnname']) || name}`}]
      })
      const rawExpression = row?.['RelshipExp']
      const warning = childColumns.length < childRows.length
        ? '部分端点字段的正式 DataType 未映射，候选字段已省略；原关系表达式保留'
        : ''
      let error = ''
      if (rawExpression !== undefined && rawExpression !== null && rawExpression !== '') {
        if (typeof rawExpression !== 'string') error = '关系表达式不是实服确认的 SPARK JSON 文本；原值保留，不能自动转换'
        else error = expressionReferenceError({expression: rawExpression, childTable: childName, parentTable: parentName,
          childNames: new Set(childRows.map(field => relationText(field['enname'])).filter(Boolean)),
          mappedChildNames: new Set(childColumns.map(column => column.name.slice(childName.length + 1))),
          parentNames: new Set(relatedFields.map(item => item.value.slice(parentName.length + 1)))})
      }
      relationExpressionColumns.value = childColumns
      relationExpressionContext.value = {relatedFields}
      relationExpressionError.value = error
      relationExpressionWarning.value = warning
    } catch (cause) {
      if (own === relationExpressionGeneration.value && relationSessionMatches({session, dataSet: ds, view, context})) {
        relationExpressionColumns.value = []
        relationExpressionContext.value = {}
        relationExpressionWarning.value = ''
        relationExpressionError.value = cause instanceof Error ? `${cause.message}；原关系表达式保留` : '端点字段目录读取失败；原关系表达式保留'
      }
    } finally {
      if (own === relationExpressionGeneration.value && relationSessionMatches({session, dataSet: ds, view, context})) relationExpressionLoading.value = false
    }
  }
  watch(() => relationEndpointSignature(), () => {void loadRelationExpressionCatalog()}, {flush: 'post'})
  return {
    /** 关系两端可供表达式选择的列。 */
    relationExpressionColumns,
      /** 限定本次关系表达式所属的表和字段。 */
      relationExpressionContext,
      /** 表达式需要的字段是否仍在装载。 */
      relationExpressionLoading,
      /** 关系条件解析或校验失败的原因。 */
      relationExpressionError,
    /** 提示关系表达式中需复核的情况。 */
    relationExpressionWarning,
      /** 区分各次关系字段请求的轮次。 */
      relationExpressionGeneration,
      /** 当前是否正在编辑关系表达式。 */
      relationExpressionEditing,
      /** 标记关系编辑器是否正在装载或提交。 */
      relationEditorBusy,
    /** 切换关系条件的编辑状态。 */
    setRelationExpressionEditing,
  }
}

/** 关系表达式目录簇的返回形状。 */
export type TableAndViewRelationExpression = ReturnType<typeof useTableAndViewRelationExpression>
