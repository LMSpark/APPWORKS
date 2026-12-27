/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-register
 * 职责：未登记物理表/视图的批量注册：打开批次、读取未注册名单、提交注册命令、核验未知结果、取消未提交项与关闭对话框。
 * 边界：命令、选项与进度均经正式 DataView/平台适配；提交后只在仍是同一目录、数据库、类型与操作代次时刷新并关闭；未知结果只核验原命令，不自动重发。
 * AI用途：注册对话框打不开/关不掉、注册后列表未刷新、提示“本批命令尚未完成”或核验按钮行为异常时从这里入手。
 */
import {PhysicalSource} from '@spark-appworks/spark-reference-data'
import {
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_UNREGISTERED_TABLE_NAMES_TABLE,
  DATABASE_UNREGISTERED_VIEW_NAMES_TABLE,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  assertRegistrationSource,
  databaseCatalogDbSelectedId,
  databaseCatalogQueryUnregisteredTableNames,
} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import {databaseCatalogQueryUnregisteredViewNames} from '@/platform-adapters/resources/database/catalog/table/sync-view-ops'
import {
  databaseCatalogBeginRegistrationBatch,
  databaseCatalogDiscardPendingRegistration,
  databaseCatalogRegisterTables,
  databaseCatalogRegisterViews,
  databaseCatalogSettleCommandInput,
  databaseCatalogVerifyTableRegistration,
  databaseCatalogVerifyViewRegistration,
} from '@/platform-adapters/resources/database/catalog/table/register-view-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewObjectKind, TableAndViewState} from './use-table-and-view-state'

/** 注册簇输入：共享页面状态、操作包装、投影与页面存活读取（卸载后迟到结果不得再写入）。 */
export type TableAndViewRegisterOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 检查当前目录实例是否仍有效。 */
  isActive: () => boolean
}>

/** 创建注册簇。 */
export function useTableAndViewRegister(options: TableAndViewRegisterOptions) {
  const {
    dataSet, dbView, tableView, viewView, objectRegisterOpen, objectRegisterType, tableDesignOpen, viewDesignOpen, busy, revision,
    generations,
  } = options.state
  const {act} = options.action
  const {objectRegisterHasPending} = options.projection
  const {isActive} = options
  // await 之后重新读取待处理状态，不沿用 await 之前的收窄结果。
  const hasPending = (): boolean => objectRegisterHasPending.value
  async function openObjectRegister(type: TableAndViewObjectKind): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      if (!ds) throw new Error('目录未就绪')
      const action = generations.action
      await databaseCatalogBeginRegistrationBatch(ds)
      if (!isActive() || dataSet.value !== ds || generations.action !== action) return
      objectRegisterType.value = type
      objectRegisterOpen.value = true
      tableDesignOpen.value = false
      viewDesignOpen.value = false
    })
  }
  async function closeObjectRegister(): Promise<void> {
    if (objectRegisterHasPending.value || busy.value) return
    const ds = dataSet.value
    const action = generations.action
    if (ds) await databaseCatalogSettleCommandInput(ds)
    if (isActive() && dataSet.value === ds && generations.action === action && !hasPending()) objectRegisterOpen.value = false
  }
  async function loadObjectRegisterList(type: TableAndViewObjectKind): Promise<void> {
    if (objectRegisterHasPending.value) throw new Error('本批命令尚未完成，不能刷新或替换列表')
    const ds = dataSet.value
    const db = dbView.value
    if (!ds || !db) throw new Error('目录未就绪')
    const dbId = databaseCatalogDbSelectedId(db)
    if (!dbId) throw new Error('请先选择数据库')
    if (type === 'table') await databaseCatalogQueryUnregisteredTableNames(ds, dbId)
    else await databaseCatalogQueryUnregisteredViewNames(ds, dbId)
  }
  async function confirmObjectRegister(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const db = dbView.value
      if (!ds || !db) return
      const type = objectRegisterType.value
      const dbId = databaseCatalogDbSelectedId(db)
      if (!dbId) throw new Error('请先选择数据库')
      const tableKey = DATABASE_UNREGISTERED_TABLE_NAMES_TABLE
      const viewKey = DATABASE_UNREGISTERED_VIEW_NAMES_TABLE
      const listView = ds.getView(type === 'table' ? tableKey : viewKey, 'default')
      if (!listView) throw new Error('未注册列表视图缺失')
      assertRegistrationSource(listView)
      const selected = listView.selectedRows
      const names = selected.map(row => {
        const name = row['name']
        if (typeof name !== 'string' || !name.trim()) throw new Error('未注册项名称无效')
        return name.trim()
      })
      if (names.length === 0) throw new Error(`请至少选择一个${type === 'table' ? '表' : '视图'}`)
      const inputView = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, 'default')
      const inputRow = inputView?.rows[0]
      if (!inputView || !inputRow) throw new Error('注册命令缺少默认字段选项视图')
      const inputId = inputView.getPkKey(inputRow)
      if (typeof inputId !== 'string' || !inputId) throw new Error('默认字段选项行身份无效')
      const optionRow = inputView.getEditingRow(inputId) ?? inputRow
      const addDefaultFields = optionRow['addDefaultFields'] === '1'
      const action = generations.action
      const operationIsCurrent = (): boolean => isActive() && dataSet.value === ds && dbView.value === db
        && objectRegisterType.value === type && generations.action === action
      // 首次登记前查正式目录。已有未决批次由原命令逐项核验，不能将已确认项当作新冲突。
      if (!hasPending()) {
        const checkSelection = () => {
          assertRegistrationSource(listView)
          const option = inputView.getEditingRow(inputId) ?? inputRow
          const rows = listView.selectedRows
          if (!operationIsCurrent() || !objectRegisterOpen.value || rows.length!==names.length
            || rows.some((row,index)=>row['name']!==names[index]) || (option['addDefaultFields']==='1')!==addDefaultFields) {
            throw Error('原数据库、所选对象或默认字段选项已变化')
          }
        }
        const existing=await PhysicalSource.registered(ds,{kind:type,databaseId:dbId,names},checkSelection)
        checkSelection()
        if(existing.length)throw Error(`正式目录已有登记，本批未提交，请刷新名单。${existing.map(item=>`${item.name}（${item.key}）`).join('、')}`)
      }
      if (type === 'table') {
        await databaseCatalogRegisterTables(ds, dbId, names.map(tableName => ({
          tableName,
          tableComment: '',
          addDefaultFields,
        })))
      } else {
        await databaseCatalogRegisterViews(ds, dbId, names.map(viewName => ({viewName, viewComment: ''})))
      }
      if (!operationIsCurrent()) return
      listView.clearSelectedRows()
      const tables = tableView.value, views = viewView.value
      if (tables && views) {
        await Promise.all([tables.refresh(), views.refresh()])
        if (!operationIsCurrent()) return
        if (tables.loadingError) throw tables.loadingError
        if (views.loadingError) throw views.loadingError
      }
      if (!operationIsCurrent()) return
      objectRegisterOpen.value = false
    }, objectRegisterType.value === 'table' ? '表已注册' : '视图已注册')
  }
  async function verifyObjectRegister(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      if (!ds) throw new Error('目录未就绪')
      if (objectRegisterType.value === 'table') await databaseCatalogVerifyTableRegistration(ds)
      else await databaseCatalogVerifyViewRegistration(ds)
    }, '已核验当前注册结果；可继续提交本批剩余项')
  }
  async function discardPendingObjectRegister(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      if (!ds) throw new Error('目录未就绪')
      const kind = objectRegisterType.value
      const action = generations.action
      await databaseCatalogDiscardPendingRegistration(ds, kind)
      if (!isActive() || dataSet.value !== ds || generations.action !== action) return
      revision.value++
      objectRegisterOpen.value = false
    }, '已取消未提交注册项')
  }
  return {
    /** 打开所选对象类别的登记工作区。 */
    openObjectRegister,
      /** 核对未决操作后关闭对象登记。 */
      closeObjectRegister,
      /** 装载当前数据库可登记的对象集合。 */
      loadObjectRegisterList,
      /** 按当前选择提交对象登记。 */
      confirmObjectRegister,
      /** 按原登记目标核对提交结果。 */
      verifyObjectRegister,
    /** 撤回尚未提交的登记项。 */
    discardPendingObjectRegister,
  }
}

/** 注册簇的返回形状。 */
export type TableAndViewRegister = ReturnType<typeof useTableAndViewRegister>
