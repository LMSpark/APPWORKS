/**
 * @module @spark-appworks/spark-process:run
 * 职责：把一次获准的正式手动执行限定在同应用、同表和指定定义版本。
 * 边界：同步执行按物理主键重读，不能把试跑、自动触发或返回列表当作原实例证明。
 * AI用途：宿主核原始查询并取得当次确认后才可派发。
 */
import {isRecord} from '@spark-appworks/spark-utils'

/** 按物理主键核实原业务对象，事件字段另行定位本次触发。 */
export type WorkflowBusinessRow=Readonly<{
  /** 已核实的唯一原生主键物理名。 */
  primary:string
  /** 当前人原查询可读的主键值。 */
  rowId:string
}>

/** 只承认本次查询的原始主键，不接受显示名或当前页合成键。 */
export function assertWorkflowRow(row:unknown, business:WorkflowBusinessRow) {
  const {primary,rowId}=business
  if (!primary.trim()||primary.trim()!==primary||!rowId.trim()||rowId.trim()!==rowId||
    ['_pk','constructor','prototype','__proto__'].includes(primary)||
    !isRecord(row)||!Object.hasOwn(row,primary)||row[primary]!==rowId) throw Error('原业务行主键与流程记录不符')
}

/** 每次运行明确选择只核原行，或同时核原行上的正式事件。事件值不得拼进派发正文。 */
export type WorkflowRunTarget=WorkflowBusinessRow & Readonly<{
  /** 原查询已读的事件身份，未配置事件的普通运行须明确传空。 */
  event:WorkflowRunEvent|null
}>

/** 原始业务行之外，供单次事件核对的两个独立字段。 */
type WorkflowRunEvent=Readonly<{
  /** 经正式业务模型核对的原生字段名。 */
  eventField:string
  /** 从同一业务行读取的本次事件键。 */
  eventKey:string
}>

function assertRunEvent({primary,rowId,event}:WorkflowRunTarget) {
  if (event===null) return
  const {eventField,eventKey}=event
  if (!eventField.trim()||eventField.trim()!==eventField||!eventKey.trim()||eventKey.trim()!==eventKey||
      eventKey===rowId||eventField===primary||['_pk','constructor','prototype','__proto__'].includes(eventField)) {
    throw Error('原事件缺少独立身份')
  }
}

/** 原业务模型、当前应用和发布动作三者分别提供身份。 */
type WorkflowRunSource=WorkflowRunTarget & Readonly<{
  /** 当前应用。 */
  projectId:string
  /** 发布动作指定的流程。 */
  definitionId:string
  /** 发布动作指定的版本。 */
  version:string
  /** 已核对的业务库及表登记。 */
  database:string
  /** 触发表的正式登记键。 */
  tableId:string
  /** 对应登记的物理表名。 */
  tableName:string
}>

/** 必须是定义查询的完整投影。 */
type RunDefinition=Readonly<{
  /** 正式定义键。 */
  rowid:unknown
  /** 已写入的正式流程编码，未领码的初版不能运行。 */
  workflow_key:unknown
  /** 该定义所属应用键。 */
  sysid:unknown
  /** 触发种类，定时定义禁止手动替代。 */
  activeType:unknown
  /** 允许触发表操作的原值。 */
  tableOperate:unknown
  /** 触发数据库原名。 */
  dbName:unknown
  /** 触发物理表原名。 */
  tblName:unknown
  /** 触发表登记键。 */
  tblid:unknown
  /** 自动触发条件，手动运行不应用此条件。 */
  filter:unknown
  /** 仅启用定义可执行。 */
  status:unknown
  /** 定义当前版本，必须与发布动作一致。 */
  version:unknown
}>

/** 手动运行不经表保存的条件筛选，所以不能代为执行有过滤条件、删除或定时触发的定义。 */
export function prepareWorkflowRun(source:WorkflowRunSource,definition:RunDefinition) {
  const {projectId,definitionId,version,database,tableId,tableName,primary,rowId}=source
  for (const value of [projectId,definitionId,version,database,tableId,tableName,primary,rowId]) {
    if (typeof value!=='string'||!value.trim()||value.trim()!==value) throw Error('正式运行缺少来源或定义身份')
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(definitionId)||definition.rowid!==definitionId||definition.sysid!==projectId||
    !/^[1-9][0-9]*$/.test(version)||definition.version!==version||(definition.status!==1&&definition.status!=='1')) {
    throw Error('原应用、工作流版本或启用状态不符')
  }
  const code=definition.workflow_key
  if (typeof code!=='string'||code===''||code.trim()!==code||Array.from(code).length>32) throw Error('工作流尚未完成赋码')
  if (definition.dbName!==database || definition.tblid!==tableId || definition.tblName!==tableName) throw Error('原业务表与触发表登记不符')
  if (definition.activeType!=='table'||typeof definition.tableOperate!=='string'||
    !definition.tableOperate.split(',').every(op=>op==='add'||op==='edit')||
    (definition.filter!==null && definition.filter!=='')) throw Error('不允许将此定义用于手动执行')
  const data=Object.freeze([Object.freeze({[primary]:rowId})])
  assertWorkflowRow(data[0],source)
  assertRunEvent(source)
  return Object.freeze({definitionId,version,data})
}

/** 单行手动 Run 同步返回起点输出。核原行和明确绑定的事件，不交付业务正文或推断下游成功。 */
export function readWorkflowOutput(output:unknown,business:WorkflowRunTarget) {
  if (!Array.isArray(output)||output.length!==1) throw Error('正式执行未返回唯一的起始行')
  const row:unknown=output[0]
  assertWorkflowRow(row,business)
  assertRunEvent(business)
  const {event}=business
  if (event&&(!isRecord(row)||!Object.hasOwn(row,event.eventField)||row[event.eventField]!==event.eventKey)) {
    throw Error('同步起始输出与原事件不符')
  }
  return Object.freeze({receipt:'returned',outputCount:output.length,instanceId:null,replayAllowed:false} as const)
}
