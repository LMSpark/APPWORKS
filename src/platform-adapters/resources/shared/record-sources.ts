/**
 * @module app:resources/shared/record-sources
 * 职责：目录回读与模型新增共用原生来源和必需输出。
 * 边界：只能在指定目录明确选择原表后使用，不创建物理表，不推断查询许可。
 * AI用途：按已登记的模型名查证，禁止用来源表名替代模型名。
 */
import type {FormalReadProjection} from '@spark-appworks/spark-data'

/** 必须按原 rowid 重开。页面上的标题不参与定位。 */
type RecordSource = FormalReadProjection & Readonly<{
  /** 在设计预览中说明这些字段由谁消费。 */
  label: string
  /** 本组记录均以物理 rowid 为业务主键。 */
  primaryKey: 'rowid'
  /** 直接沿用正式查询的输出名，不给系统列补别名。 */
  fields: readonly ['rowid', ...string[]]
}>

/** Excel 运行账只在导入目录读取。 */
export const excelHistoryScenario = '36B01771C627B9BF5CD493DC75B996A1'
/** 工作流起点与实例按运行目录的授权核对。 */
export const workflowHistoryScenario = '5E9676B1E38860B023921F48FB4370DE'

/** 一次文件提交的标记、批号和状态。 */
export const importFileSource = {
  label:'Excel 文件日志', sourceName:'Base_ImportData_log', primaryKey:'rowid',
  fields:['rowid','batch_id','type','import_status','uploadFileName'],
} as const satisfies RecordSource
/** 分表数量不是逐源行结果。 */
export const importDetailSource = {
  label:'Excel 分表日志', sourceName:'Base_ImportData_log_table', primaryKey:'rowid',
  fields:['rowid','log_id','db_name','table_name','row_count'],
} as const satisfies RecordSource
/** 实例头只承接定义键与状态。 */
export const workflowInstanceSource = {
  label:'流程实例', sourceName:'Base_Workflow_Instance', primaryKey:'rowid',
  fields:['rowid','workflow_id','status'],
} as const satisfies RecordSource
/** 读取原起点须在目录内独立核节点归属，不能借用设计器的权限。 */
export const workflowStartSource = {
  label:'流程起点定义', sourceName:'Base_WorkflowNodeDefinition', primaryKey:'rowid',
  fields:['rowid','workflow_id','position_type'],
} as const satisfies RecordSource
/** 普通步骤列表不读取起点输入。 */
export const stepIdentityFields = ['rowid','workflow_instance_id','node_id','status'] as const
/** 核事件必须读取输入，诊断列按原表登记和当次可见范围交付。 */
export const workflowStepSource = {
  label:'流程节点实例', sourceName:'Base_Workflow_NodeInstance', primaryKey:'rowid',
  fields:[...stepIdentityFields,'input_params'], optionalFields:['retry_count','error_message','output_params'],
} as const satisfies RecordSource

/** 仅对原目录的新增模型提供字段预览。 */
export function catalogReadSources(targetId:string): readonly RecordSource[] {
  if (targetId===excelHistoryScenario) return [importFileSource,importDetailSource]
  if (targetId===workflowHistoryScenario) return [workflowInstanceSource,workflowStepSource,workflowStartSource]
  return []
}
