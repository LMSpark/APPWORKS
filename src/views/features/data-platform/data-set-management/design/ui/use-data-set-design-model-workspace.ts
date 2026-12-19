/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-model-workspace
 * 职责：模型工作区：当前模型/视图/字段上下文、分区切换、保存与预览工具栏、模型与字段删除入口及定义详情投影。
 * 边界：上下文从层次选择与元数据视图只读推导；保存由各子编辑器自身的 owner 执行，此处只转发当前分区的保存动作。
 * AI用途：模型分区切换、工具栏保存按钮禁用原因或删除入口异常时从这里入手。
 */
import {computed, ref, watch} from 'vue'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import type {DataSetDesignFileModel} from './use-data-set-design-file-model'
import type {DataSetDesignHierarchy} from './use-data-set-design-hierarchy'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignSelection} from './use-data-set-design-selection'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 可保存子编辑器的最小公开句柄（对应其 defineExpose）。 */
export type DataSetDesignSavableHandle = Readonly<{
  /** 指示当前工作区是否仍在处理任务。 */
  busy: boolean;
  /** 检查当前变更是否满足保存条件。 */
  canSave: boolean;
  /** 对本次编辑范围提交保存请求。 */
  save: () => Promise<void>
}>
/** 模型编辑器句柄：另含来源对话框是否打开。 */
export type DataSetDesignModelEditorHandle = DataSetDesignSavableHandle & Readonly<{
  /** 控制设计对话框是否显示。 */
  dialogOpen: boolean
}>
/** 模型字段编辑器句柄：另含编辑器是否就绪与交互锁。 */
export type DataSetDesignModelFieldsHandle = DataSetDesignSavableHandle & Readonly<{
  /** 检查当前选择是否已建立编辑会话。 */
  hasEditor: boolean;
  /** 标记是否需暂停交互以保留原处理上下文。 */
  interactionLocked: boolean
}>
/** 表配置编辑器句柄：另含交互锁。 */
export type DataSetDesignTableConfigurationHandle = DataSetDesignSavableHandle & Readonly<{
  /** 标记是否需暂停交互以保留原处理上下文。 */
  interactionLocked: boolean
}>

/** 页面模板 ref 持有的五个子编辑器；由页面创建后传入。 */
export type DataSetDesignWorkspaceEditors = Readonly<{
  /** 维护模型的请求参数及接口声明。 */
  modelRequestEditor: Readonly<{value: DataSetDesignSavableHandle | undefined}>
  /** 编辑模型的正式字段定义。 */
  metaFieldsEditor: Readonly<{value: DataSetDesignModelFieldsHandle | undefined}>
  /** 管理当前模型的配置草稿。 */
  modelEditor: Readonly<{value: DataSetDesignModelEditorHandle | undefined}>
  /** 维护模型的数据处理配置。 */
  processEditor: Readonly<{value: DataSetDesignTableConfigurationHandle | undefined}>
  /** 维护计算字段及计算规则。 */
  computedEditor: Readonly<{value: DataSetDesignTableConfigurationHandle | undefined}>
}>

/** 模型工作区簇输入：共享页面状态、前序簇与模板 ref 编辑器。 */
export type DataSetDesignModelWorkspaceOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
  /** 按父子层级组织的模型结构。 */
  hierarchy: DataSetDesignHierarchy
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
  /** 当前作业所定位的模型或连线。 */
  selection: DataSetDesignSelection
  /** 当前文件来源所对应的模型。 */
  fileModel: DataSetDesignFileModel
  /** 按设计职责组织的编辑实例。 */
  editors: DataSetDesignWorkspaceEditors
}>

/** 创建模型工作区簇；先注册模型/视图切换观察，再注册数据视图分区观察。 */
export function useDataSetDesignModelWorkspace(options: DataSetDesignModelWorkspaceOptions) {
  const {
    session, revision, busy, error, selectedId, graphRemovalOnly, parameterOpen, modelPreviewOpen, activeRemovalId,
    activeFieldRemovalId, activeFieldRemovalViewId, removalMessage, detailOpen, arrayEditorPending, computedConfigPending,
    fieldEditorPending, targetId, view, changed,
  } = options.state
  const {readable, text, findNode} = options.hierarchy
  const {isPending} = options.pending
  const {selected} = options.selection
  const {fileContext} = options.fileModel
  const {modelRequestEditor, metaFieldsEditor, modelEditor, processEditor, computedEditor} = options.editors
  const workspaceBusy = computed(() => metaFieldsEditor.value?.busy === true || modelEditor.value?.busy === true
    || processEditor.value?.busy === true || computedEditor.value?.busy === true)
  const sourceFieldId = computed(() => {
    revision.value
    const node = selected.value
    if (node?.unplacedReason || node?.table !== 'Base_DataModel_Field' || typeof node.rowKey !== 'string') return null
    const fields = view(node.table)
    const row = fields?.rows.find(item => fields.getPkKey(item) === node.rowKey)
    return row && readable({table: node.table, row, field: 'type'}) && row['type'] === 'inputParams' ? node.rowKey : null
  })
  const dataFieldId = computed(() => {
    revision.value
    const node = selected.value
    if (node?.unplacedReason || node?.table !== 'Base_DataModel_Field' || typeof node.rowKey !== 'string') return null
    if (node.removalModelId) return node.rowKey
    const fields = view(node.table), row = fields?.rows.find(item => fields.getPkKey(item) === node.rowKey)
    return row && readable({table: node.table, row, field: 'type'}) && row['type'] === 'dataModel' ? node.rowKey : null
  })
  const fieldModelId = computed(() => {
    revision.value
    const node = selectedId.value.endsWith(':fields') ? findNode(selectedId.value.slice(0, -7)) : null
    return viewContext.value?.modelId ?? (node?.table === 'Base_DataModel' && typeof node.rowKey === 'string' ? node.rowKey : undefined)
  })
  const modelFieldIds = computed(() => {
    revision.value
    const modelId = fieldModelId.value
    if (!modelId) return undefined
    return (view('Base_DataModel_Field')?.rows ?? []).flatMap(row =>
      ['rowid', 'dataModelId', 'type'].every(key => readable({table: 'Base_DataModel_Field', row, field: key}))
        && row['dataModelId'] === modelId && row['type'] === 'dataModel' && typeof row['rowid'] === 'string' ? [row['rowid']] : [])
  })
  const fieldEditorId = computed(() => dataFieldId.value ?? modelFieldIds.value?.[0])
  const viewContext = computed(() => {
    revision.value
    const node = selected.value
    if (node?.unplacedReason || !node?.table || node.rowKey === undefined || !['Base_DataModel', 'DataViewDefinition'].includes(node.table)) return null
    const row = view(node.table)?.getEditingRow(node.rowKey)
    const modelId = node.table === 'Base_DataModel' ? row?.['rowid'] : row?.['dataModelId']
    const models = view('Base_DataModel')?.rows.filter(item => readable({table: 'Base_DataModel', row: item, field: 'rowid'}) && item['rowid'] === modelId) ?? []
    const model = models[0]
    if (models.length !== 1 || !model || typeof modelId !== 'string' || !readable({table: 'Base_DataModel', row: model, field: 'Name'}) || typeof model['Name'] !== 'string') return null
    return {modelId, modelName: model['Name'], rowKey: node.table === 'DataViewDefinition' ? node.rowKey : undefined}
  })
  const modelViewKey = computed(() => session.value?.metadataDataSet.scenarioId
    ? buildDataViewKey('Base_DataModel', 'default', session.value.metadataDataSet.scenarioId) : undefined)
  const sourceLabelParts = computed(() => {
    revision.value
    const modelView = view('Base_DataModel'), row = modelView?.currentRow
    if (!modelView || !row || !readable({table: 'Base_DataModel', row, field: 'rowid'}) || row['rowid'] !== viewContext.value?.modelId) {
      return {name: false, database: false, type: false}
    }
    const access = (field: string) => modelView.fieldAccess(row, field).read
    const present = (field: string) => access(field) === 'masked'
      || access(field) === 'visible' && typeof row[field] === 'string' && row[field].trim() !== ''
    // 只决定标点和重复前缀；实际值与脱敏结果由标准组件从视图读取。
    const duplicateDatabase = access('DbName') === 'visible' && access('MetaName') === 'visible'
      && String(row['DbName']).trim() === String(row['MetaName']).trim()
    return {name: present('MetaName'), database: present('DbName') && !duplicateDatabase, type: present('Type')}
  })
  const activeModelSection = ref<string | number>('source')
  const activeSave = computed(() => activeModelSection.value === 'dataProcess' ? processEditor.value
      : activeModelSection.value === 'request' ? modelRequestEditor.value
        : activeModelSection.value === 'fields' ? metaFieldsEditor.value
          : activeModelSection.value === 'source'
              ? (computedConfigPending.value ? computedEditor.value
                : metaFieldsEditor.value?.hasEditor === true && (metaFieldsEditor.value.canSave === true || fieldEditorPending.value)
                  ? metaFieldsEditor.value : modelEditor.value) : undefined)
  const modelToolbar = computed(() => ({wrap: true, children: [
    {type: 'r-button', props: {'data-action': 'open-model-preview', label: '预览', buttonType: 'primary',
      visible: activeModelSection.value !== 'views',
      disabled: busy.value || parameterOpen.value || workspaceBusy.value || arrayEditorPending.value || modelEditor.value?.dialogOpen === true,
      onClick: () => {modelPreviewOpen.value = true}}},
    {type: 'r-button', props: {'data-action': 'save-model-workspace', label: '保存', buttonType: 'primary',
      visible: activeModelSection.value !== 'views', disabled: busy.value || arrayEditorPending.value || workspaceBusy.value || modelEditor.value?.dialogOpen === true || activeSave.value?.canSave !== true,
      onClick: async () => {await activeSave.value?.save(); changed()}}},
  ]}))
  watch([() => viewContext.value?.modelId, () => viewContext.value?.rowKey, () => selected.value?.workspace], ([modelId, rowKey, workspace], [previousModelId]) => {
    modelPreviewOpen.value = false
    if (modelId !== previousModelId) activeModelSection.value = 'source'
    if (rowKey !== undefined || workspace === 'views') activeModelSection.value = 'views'
  })
  watch(activeModelSection, section => {
    const context = viewContext.value
    if (section !== 'views' || !context || context.rowKey !== undefined || isPending()) return
    const definitions = view('DataViewDefinition')
    const defaults = definitions?.rows.filter(row => row['dataModelId'] === context.modelId
      && row['dataSetId'] === targetId.value && row['viewId'] === 'default') ?? []
    const [onlyDefault] = defaults
    if (defaults.length === 1 && onlyDefault) selectView(definitions?.getPkKey(onlyDefault))
  })
  const removalModelId = computed(() => activeRemovalId.value || (graphRemovalOnly.value && selected.value?.table === 'Base_DataModel' ? viewContext.value?.modelId : undefined))
  function beginModelRemoval(id: string): void {activeRemovalId.value = id; removalMessage.value = ''}
  function beginFieldRemoval(id: string, fieldViewId: 'default' | 'modelFields' = 'default'): void {
    if (busy.value || parameterOpen.value || activeFieldRemovalId.value || fieldViewId !== 'modelFields' && isPending()) return
    const fields = session.value?.metadataDataSet.getView('Base_DataModel_Field', fieldViewId), row = fields?.rows.find(item => item['rowid'] === id)
    if (!row || fields?.fieldAccess(row, 'dataModelId').read !== 'visible' || typeof row['dataModelId'] !== 'string') return
    activeFieldRemovalId.value = id; removalMessage.value = ''
    activeFieldRemovalViewId.value = fieldViewId
  }
  function endFieldRemoval(): void {
    activeFieldRemovalId.value = ''; changed()
  }
  function endModelRemoval(confirmed: boolean, close = false): void {
    const id = activeRemovalId.value
    activeRemovalId.value = ''; changed()
    if (confirmed || id && !view('Base_DataModel')?.rows.some(row => row['rowid'] === id)) {
      selectedId.value = 'models'
      removalMessage.value = confirmed ? '模型及其从属定义已删除并回读确认' : '已采用当前查询结果；不代表原删除完整成功'
    }
    if (graphRemovalOnly.value && (confirmed || close)) {detailOpen.value = false; graphRemovalOnly.value = false}
  }
  function selectView(key: string | number | undefined): void {
    if (fileContext.value) {
      selectedId.value = JSON.stringify(key === undefined ? ['DataTableBindingDefinition', fileContext.value.bindingKey] : ['DataViewDefinition', key])
      error.value = ''; changed(); return
    }
    const context = viewContext.value
    if (!context) return
    selectedId.value = JSON.stringify(key === undefined ? ['Base_DataModel', context.modelId] : ['DataViewDefinition', key])
    error.value = ''; changed()
  }
  function selectRelation(key: string | number | undefined): void {
    selectedId.value = key === undefined ? 'native-relations' : JSON.stringify(['DataResourceRelationDefinition', key])
    error.value = ''; changed()
  }
  function selectCascade(key: string | number | undefined): void {
    selectedId.value = key === undefined ? 'cascades' : JSON.stringify(['DataViewCascadeDefinition', key])
    error.value = ''; changed()
  }
  const detail = computed(() => {
    revision.value
    const node = selected.value
    if (!node?.table) return []
    const currentView = session.value?.metadataDataSet.getView(node.table, node.viewId ?? 'default')
    const row = node.recordIndex !== undefined ? currentView?.rows[node.recordIndex]
      : node.rowKey !== undefined ? currentView?.getEditingRow(node.rowKey) : undefined
    if (!currentView || !row) return []
    const table = node.table
    return currentView.columns.filter(column => column.name !== '_pk' && column.name !== 'inputParams')
      .map(column => ({name: column.name, value: text({table, row, field: column.name, source: currentView})}))
  })
  return {
    /** 投影引用的来源字段标识。 */
    sourceFieldId,
      /** 当前数据字段的正式标识。 */
      dataFieldId,
      /** 当前字段所属的模型标识。 */
      fieldModelId,
      /** 区分当前字段编辑实例。 */
      fieldEditorId,
      /** 当前命名视图的设计上下文。 */
      viewContext,
      /** 定位模型记录的视图地址。 */
      modelViewKey,
      /** 组成来源说明的各段名称。 */
      sourceLabelParts,
      /** 当前模型编辑器中显示的分区。 */
      activeModelSection,
    /** 按所选模型提供编辑动作。 */
    modelToolbar,
      /** 本次准备移除的模型标识。 */
      removalModelId,
      /** 启动模型删除前的依赖核对。 */
      beginModelRemoval,
      /** 捕获待删字段及其引用范围。 */
      beginFieldRemoval,
      /** 结束当前字段删除尝试。 */
      endFieldRemoval,
      /** 结束当前模型删除尝试。 */
      endModelRemoval,
      /** 切换当前设计的命名视图。 */
      selectView,
    /** 选择要维护的资源关系。 */
    selectRelation,
      /** 选择要维护的视图联动。 */
      selectCascade,
      /** 所选模型或字段的详情。 */
      detail,
      /** 工作区内是否尚有操作在执行。 */
      workspaceBusy,
  }
}

/** 模型工作区簇的返回形状。 */
export type DataSetDesignModelWorkspace = ReturnType<typeof useDataSetDesignModelWorkspace>
