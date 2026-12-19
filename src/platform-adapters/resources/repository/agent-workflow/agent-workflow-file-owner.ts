/**
 * @module app:lowcode/resources/repository/agent-workflow/agent-workflow-file-owner
 * 职责：从正式目录解析「Agent工作流文件资源」空间，装配其 DataSet，核对文件表与 design.json 五张投影表的声明并暴露命名视图。
 * 执行器由场景装配按文件资源注册表绑定，本 owner 不另绑。
 * 边界：页面和 AI 运行器只经本 owner 的 DataView 读写工作流文件；文件提交链在 agent-workflow-file-resource。
 * AI用途：工作流设计页或 AI 运行器找不到工作流视图、加载设计或子图失败时，用本模块定位装配与绑定。
 */
import {RequestState, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {LowcodeApiError} from '@/platform-adapters/api'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {
  AGENT_WORKFLOW_DATA_SPACE_NAME,
  AGENT_WORKFLOW_FILE_RESOURCE_ID,
  AGENT_WORKFLOW_FILE_TABLE,
  resolveAgentWorkflowDataSpaceId,
} from './agent-workflow-file-resource'
import {AGENT_WORKFLOW_DESIGN_TABLES} from './agent-workflow-design-resource'
import {AGENT_WORKFLOW_CAPABILITY_TABLE, AGENT_WORKFLOW_DESIGN_TABLE, AGENT_WORKFLOW_LINE_TABLE, AGENT_WORKFLOW_NODE_TABLE,
  AGENT_WORKFLOW_VARIABLE_TABLE} from './agent-workflow-design-projection'

/** 当前请求作用域（令牌与应用头）。 */
type RequestScope = ReturnType<typeof lowcodeApi.readRequestScope>
/** 一次文件查询的视图、原行和键。消费前调用 assertRow 复核原行身份及内容读取条件。 */
export type AgentWorkflowDocumentProof=Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  readonly view:DataView
  /** 保存原查询身份的目标记录。 */
  readonly row:Readonly<DataRow>
  /** 在所属资源内定位本次操作的原始记录。 */
  readonly id:string|number
  /** 核对当前记录仍与捕获的设计身份一致。 */
  readonly assertRow:()=>void
}>
/**
 * 工作流设计或定义文件返回明确的 404 时携带原目标的错误，区别于不可读或查询失效。
 * @property workflowId 定位当前执行或设计所依据的工作流定义。
 * @property fileName 在目标资源或版本内定位文件的名称。
 */
export class AgentWorkflowDocumentNotFoundError extends LowcodeApiError {
  /** 保留工作流标识和具体文件名，供调用方判断缺失的是设计还是定义。 */
  constructor(public readonly workflowId:string,public readonly fileName:'design.json'|'definition.json'){
    super(404,`AGENT_WORKFLOW_FILE_NOT_FOUND: ${workflowId}/${fileName}`)
  }
}
/** Agent 工作流文件空间的运行实例及其命名视图、加载命令。 */
export type AgentWorkflowFileDataViewOwner = Readonly<{
  /** 文件空间的 PageRuntime。 */
  readonly runtime: PageRuntime
  /** 用于解析空间身份的正式目录视图。 */
  readonly catalogView: DataView
  /** 文件空间 DataSet。 */
  readonly dataSet: DataSet
  /** 工作流目录视图。 */
  readonly directoryView: DataView
  /** design.json 文件行视图。 */
  readonly designView: DataView
  /** definition.json 文件行视图。 */
  readonly definitionView: DataView
  /** design.json 的五张投影表视图；同一执行器，一次 saveChanges 合成一次文件写入。 */
  readonly design: AgentWorkflowDesignViews
  /** 读取工作流的流程、主图、变量和能力；子图视图清空，待选中循环/迭代节点后再查。 */
  loadDesign(workflowId: string): Promise<void>
  /** 让子图视图查询指定 graphPath；传空串清空子图。 */
  loadChildGraph(graphPath: string): Promise<void>
  /** 重新查询工作流目录。 */
  refreshDirectory(): Promise<void>
  /** 让对应文件行视图查询指定工作流的文件。 */
  loadDocument(workflowId: string, fileName: 'design.json' | 'definition.json', options?:Readonly<{reload?:boolean}>):Promise<AgentWorkflowDocumentProof>
  /** 查询目录并返回工作流及其修改时间。 */
  listWorkflowEntries(): Promise<ReadonlyArray<Readonly<{workflowId: string; timestamp: string}>>>
  /** 查询目录并返回工作流 ID。 */
  listWorkflowIds(): Promise<readonly string[]>
  /** 经文件行视图读取文件全文。 */
  readDocument(workflowId: string, fileName: 'design.json' | 'definition.json'): Promise<string>
  /** 释放目录和文件空间的运行实例。 */
  dispose(): void
}>

/** owner 的可注入依赖；缺省使用当前应用的正式运行接口。 */
type OwnerInput = Readonly<{
  /** 应用 ID，须与当前请求作用域一致。 */
  applicationId: string
  /** 读取当前请求作用域。 */
  readScope: () => RequestScope
  /** 数据空间目录场景 ID。 */
  catalogScenarioId: string
  /** 装配指定场景的 DataSet，并按文件资源注册表绑定文件表执行器。 */
  loadScenario: (input: Readonly<{projectId: string; scenarioId: string}>) => Promise<DataSet>
}>

/** One PageRuntime owner for the formal catalog lookup and one for the resolved file resource. */
export async function createAgentWorkflowFileDataViewOwner(input?: Partial<OwnerInput>): Promise<AgentWorkflowFileDataViewOwner> {
  const readScope = input?.readScope ?? (() => lowcodeApi.readRequestScope())
  const initialScope = readScope()
  const applicationId = input?.applicationId ?? initialScope.headers['X-AppId']
  if (!applicationId || initialScope.headers['X-AppId'] !== applicationId) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 当前应用身份无效')
  }
  const catalogScenarioId = input?.catalogScenarioId ?? getSystemScenarioResource('dataSpaceCatalog').scenarioId
  const loadScenario = input?.loadScenario ?? (command => loadLowcodeRuntimeScenario(command))
  const assertCurrent = (): void => {
    const current = readScope()
    if (current.token !== initialScope.token || current.headers['X-AppId'] !== applicationId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: Workflow 文件请求所属应用已失效')
    }
  }

  const session = new NativePageRuntimeSession()
  const loadOwnedScenario = (id: string) => loadScenario({projectId: applicationId, scenarioId: id})
  try {
    assertCurrent()
    const preflightRuntime = session.acquire({pageId: 'agent-workflow-file-catalog-preflight', scenarioIds: [catalogScenarioId],
      mainScenarioId: catalogScenarioId, targetId: catalogScenarioId, loadScenario: loadOwnedScenario})
    await preflightRuntime.load()
    assertCurrent()
    const preflightCatalog = preflightRuntime.getDataSet(catalogScenarioId)
    const preflightView = preflightCatalog?.getView('Base_DataSet', 'catalog')
    if (!preflightCatalog || !preflightView || preflightCatalog.scenarioId !== catalogScenarioId) {
      throw new Error('AGENT_WORKFLOW_DATA_SPACE_CATALOG: 正式目录DataSet缺少 Base_DataSet@catalog')
    }
    preflightView.queryConfig = {...preflightView.queryConfig, fields: ['rowid', 'Name'], allPages: true, maxRows: 50000, autoQuery: false}
    const catalogResult = await preflightView.loadFromServer({filter: {field: 'Name', operator: 'eq', value: AGENT_WORKFLOW_DATA_SPACE_NAME}, sort: '', allPages: true, maxRows: 50000})
    assertCurrent()
    if (!catalogResult.success) throw catalogResult.error ?? new Error(catalogResult.message ?? '正式数据空间目录查询失败')
    const targetId = resolveAgentWorkflowDataSpaceId(preflightView)
    if (!session.isCurrent(preflightRuntime)) throw new Error('AGENT_WORKFLOW_DATA_SPACE_CATALOG: 目录预查询已失效')
    session.dispose()
    assertCurrent()

    const runtime = session.acquire({pageId: 'agent-workflow-file-data', scenarioIds: [catalogScenarioId, targetId],
      mainScenarioId: targetId, targetId, loadScenario: loadOwnedScenario})
    await runtime.load()
    assertCurrent()
    const catalog = runtime.getDataSet(catalogScenarioId)
    const catalogView = catalog?.getView('Base_DataSet', 'catalog')
    if (!catalog || !catalogView || catalog.scenarioId !== catalogScenarioId) throw new Error('AGENT_WORKFLOW_DATA_SPACE_CATALOG: 正式目录DataSet未保留在页面PageRuntime中')
    catalogView.queryConfig = {...catalogView.queryConfig, fields: ['rowid', 'Name'], allPages: true, maxRows: 50000, autoQuery: false}
    const verifiedCatalog = await catalogView.loadFromServer({filter: {field: 'Name', operator: 'eq', value: AGENT_WORKFLOW_DATA_SPACE_NAME}, sort: '', allPages: true, maxRows: 50000})
    assertCurrent()
    if (!verifiedCatalog.success || resolveAgentWorkflowDataSpaceId(catalogView) !== targetId) {
      throw verifiedCatalog.error ?? new Error('AGENT_WORKFLOW_DATA_SPACE_CATALOG: PageRuntime目录身份与预查询不一致')
    }
    const dataSet = runtime.getDataSet(targetId)
    const table = dataSet?.getTable(AGENT_WORKFLOW_FILE_TABLE)
    if (dataSet?.scenarioId !== targetId || table?.resourceType !== 'file'
      || table.resourceId !== AGENT_WORKFLOW_FILE_RESOURCE_ID || table.modelBinding
      || !(table.getView('directory') && table.getView('design') && table.getView('definition'))) {
      throw new Error('AGENT_WORKFLOW_FILE_BINDING: 目标空间缺少已注册的文件资源及完整视图')
    }
    const designBinding = designTables(dataSet)
    const designViews = (): AgentWorkflowDesignViews => {
      if (designBinding instanceof Error) throw designBinding
      return designBinding
    }
    const directoryView = table.getView('directory')
    const designView = table.getView('design')
    const definitionView = table.getView('definition')
    if (!directoryView || !designView || !definitionView) throw new Error('AGENT_WORKFLOW_FILE_BINDING: 文件资源DataView缺失')
    if ([directoryView, designView, definitionView].some(view => view.dataSet !== dataSet)) throw new Error('AGENT_WORKFLOW_FILE_BINDING: DataView不属于目标DataSet')
    const refreshDirectory = async () => {
      assertCurrent()
      const result = await directoryView.requestRefresh()
      assertCurrent()
      if (!result.success || directoryView.requestState !== RequestState.Loaded || directoryView.loadingError) {
        throw result.error ?? directoryView.loadingError ?? new Error(result.message ?? '工作流目录查询失败')
      }
    }
    const refreshDirectoryRows = async ():Promise<readonly DataRow[]>=>{
      await refreshDirectory()
      return directoryView.rows
    }
    const listWorkflowEntries = async () => {
      const rows=await refreshDirectoryRows()
      return rows.map(row => {
        if (directoryView.fieldAccess(row, 'workflowId').read !== 'visible' || typeof row['workflowId'] !== 'string') {
          throw new Error('AGENT_WORKFLOW_FILE_DIRECTORY: 工作流身份不可读')
        }
        if (directoryView.fieldAccess(row, 'timestamp').read !== 'visible' || typeof row['timestamp'] !== 'string') {
          throw new Error('AGENT_WORKFLOW_FILE_DIRECTORY: 工作流更新时间不可读')
        }
        return {workflowId: row['workflowId'], timestamp: row['timestamp']}
      })
    }
    const loadDesignViews = async (views: readonly DataView[], context: Readonly<Record<string, string>>) => {
      assertCurrent()
      for (const view of views) {
        if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges() || view.hasUnconfirmedSave) {
          throw new Error(`AGENT_WORKFLOW_DESIGN_LOAD: ${view.tableName}@${view.viewId} 仍有未保存或待核验的修改`)
        }
      }
      const results = await Promise.all(views.map(view => {
        view.queryContext = {...view.queryContext, ...context}
        return view.requestRefresh()
      }))
      assertCurrent()
      const failed = results.find(result => !result.success)
      if (failed) throw failed.error ?? new Error(failed.message ?? 'Agent 工作流设计查询失败')
    }
    const directoryIds = async ():Promise<readonly string[]>=>{
      const rows=await refreshDirectoryRows()
      return rows.flatMap(row=>directoryView.fieldAccess(row,'workflowId').read==='visible'&&typeof row['workflowId']==='string'
        ?[row['workflowId']]:[])
    }
    const loadDocumentRow = async (workflowId:string,fileName:'design.json'|'definition.json',reload=true):Promise<AgentWorkflowDocumentProof>=>{
      assertCurrent()
      const selected=fileName==='design.json'?designView:definitionView
      if(!reload){
        const row=selected.currentRow
        if(!row)throw new Error(`工作流文件原行已失效: ${workflowId}/${fileName}`)
        const id=selected.getPkKey(row)
        if(id===undefined||row['workflowId']!==workflowId||row['fileName']!==fileName
          ||selected.fieldAccess(row,'content').read!=='visible'||typeof row['content']!=='string'){
          throw new Error(`工作流文件原行已失效: ${workflowId}/${fileName}`)
        }
        const assertRow=()=>{
          assertCurrent()
          if(selected.currentRow!==row||!selected.rows.includes(row)||selected.getPkKey(row)!==id
            ||row['workflowId']!==workflowId||row['fileName']!==fileName
            ||selected.fieldAccess(row,'content').read!=='visible'||typeof row['content']!=='string'){
            throw new Error('AGENT_WORKFLOW_FILE_READ: 原文件查询或行已失效')
          }
        }
        assertCurrent();assertRow()
        return {view:selected,row,id,assertRow}
      }
      const ids=await directoryIds()
      if (!ids.includes(workflowId)) throw new Error(`AGENT_WORKFLOW_FILE_DIRECTORY: 工作流不在当前可读目录中: ${workflowId}`)
      selected.queryContext = {...selected.queryContext, workflowId}
      let result:Awaited<ReturnType<DataView['requestRefresh']>>
      try{result=await selected.requestRefresh()}
      catch(error){
        if(error instanceof LowcodeApiError&&error.code===404)throw new AgentWorkflowDocumentNotFoundError(workflowId,fileName)
        throw error
      }
      assertCurrent()
      const row = selected.rows.find(item => item['workflowId'] === workflowId && item['fileName'] === fileName)
      if (!result.success || selected.queryContext['workflowId'] !== workflowId || selected.rows.length !== 1 || !row
        || selected.fieldAccess(row, 'content').read !== 'visible' || typeof row['content'] !== 'string') {
        const error=result.error??selected.loadingError??new Error(result.message??`工作流文件不可读: ${workflowId}/${fileName}`)
        if(error instanceof LowcodeApiError&&error.code===404)throw new AgentWorkflowDocumentNotFoundError(workflowId,fileName)
        throw error
      }
      const id=selected.getPkKey(row)
      if(id===undefined)throw new Error(`AGENT_WORKFLOW_FILE_READ: 工作流文件缺少正式身份: ${workflowId}/${fileName}`)
      const assertRow=selected.captureReadRow(row,['workflowId','fileName','content'])
      selected.setCurrentRow(row)
      assertCurrent(); assertRow()
      if (selected.queryContext['workflowId'] !== workflowId || !selected.rows.includes(row)
        || selected.fieldAccess(row, 'content').read !== 'visible') throw new Error('AGENT_WORKFLOW_FILE_READ: 原文件查询或行已失效')
      return {view:selected,row,id,assertRow}
    }
    return {
      runtime, catalogView, dataSet, directoryView, designView, definitionView,
      get design() {return designViews()},
      loadDesign: async workflowId => {
        const design = designViews()
        const ids = await directoryIds()
        if (!ids.includes(workflowId)) throw new Error(`AGENT_WORKFLOW_FILE_DIRECTORY: 工作流不在当前可读目录中: ${workflowId}`)
        await loadDesignViews([design.workflow, design.nodes, design.lines, design.variables, design.capabilities], {workflowId})
        await loadDesignViews([design.childNodes, design.childLines], {workflowId, graphPath: ''})
      },
      loadChildGraph: async graphPath => {
        const design = designViews()
        await loadDesignViews([design.childNodes, design.childLines], {graphPath})
      },
      refreshDirectory,
      loadDocument:async(workflowId,fileName,options)=>loadDocumentRow(workflowId,fileName,options?.reload!==false),
      listWorkflowEntries,
      listWorkflowIds: async () => (await listWorkflowEntries()).map(row => row.workflowId),
      readDocument: async (workflowId, fileName) => {
        const {row, assertRow} = await loadDocumentRow(workflowId, fileName)
        assertCurrent(); assertRow()
        if (typeof row['content'] !== 'string') throw new Error('AGENT_WORKFLOW_FILE_READ: 原文件行内容不可读')
        return row['content']
      },
      dispose: () => {session.dispose()},
    }
  } catch (error) {
    session.dispose()
    throw error
  }
}

/** design.json 投影视图：主图与子图分开查询、分开保留编辑，保存时合成一次写入。 */
export type AgentWorkflowDesignViews = Readonly<{
  /** 流程行（标题、版本、运行绑定）。 */
  workflow: DataView
  /** 主图节点。 */
  nodes: DataView
  /** 主图连线。 */
  lines: DataView
  /** 当前选中循环/迭代节点的子图节点。 */
  childNodes: DataView
  /** 当前子图连线。 */
  childLines: DataView
  /** 流程变量。 */
  variables: DataView
  /** 流程能力。 */
  capabilities: DataView
}>

/** 空间未完整声明五张投影表时返回错误而不抛出：文件行与发布定义照常可用，只有使用设计视图时才失败。执行器由场景装配按文件资源注册表绑定。 */
function designTables(dataSet: DataSet): AgentWorkflowDesignViews | Error {
  for (const definition of AGENT_WORKFLOW_DESIGN_TABLES) {
    const table = dataSet.getTable(definition.tableName)
    if (table?.resourceType !== 'file' || table.resourceId !== definition.resourceId || table.modelBinding
      || Object.keys(definition.views).some(viewId => !table.getView(viewId))) {
      return new Error(`AGENT_WORKFLOW_DESIGN_BINDING: 目标空间缺少已注册的设计投影表及完整视图: ${definition.tableName}`)
    }
  }
  const view = (tableName: string, viewId: string): DataView => {
    const found = dataSet.getView(tableName, viewId)
    if (!found) throw new Error(`AGENT_WORKFLOW_DESIGN_BINDING: 缺少视图 ${tableName}@${viewId}`)
    return found
  }
  return {
    workflow: view(AGENT_WORKFLOW_DESIGN_TABLE, 'design'),
    nodes: view(AGENT_WORKFLOW_NODE_TABLE, 'graph'),
    lines: view(AGENT_WORKFLOW_LINE_TABLE, 'graph'),
    childNodes: view(AGENT_WORKFLOW_NODE_TABLE, 'child'),
    childLines: view(AGENT_WORKFLOW_LINE_TABLE, 'child'),
    variables: view(AGENT_WORKFLOW_VARIABLE_TABLE, 'design'),
    capabilities: view(AGENT_WORKFLOW_CAPABILITY_TABLE, 'design'),
  }
}
