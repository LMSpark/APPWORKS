/**
 * @module @spark-appworks/spark-process:definition
 * 职责：固定工作流首建时的未赋码定义与按键回读合同。
 * 边界：初版禁用，不配置自动触发。赋码由原业务行的编号命令负责。
 * AI用途：仅当原分配和原定义编码一致时，允许交给设计器。
 */
/** 来自用户、执行域和当前状态目录的首建参数。 */
type DefinitionInput=Readonly<{
  /** 当前执行应用。 */
  projectId:string
  /** 用户确认的名称。 */
  name:string
  /** 状态目录中唯一的禁用值。 */
  disabled:2|'2'
}>

/** BaseWorkflowDefinition 定义 2 为停用。数据库默认值和启用状态都不能用来新建。 */
export function readWorkflowDisabled(value:unknown):2|'2'{
  if(value!==2&&value!=='2')throw Error('工作流初版必须停用')
  return value
}

/** 原项目以空字符串持久化未赋码状态，不能用生成的行键充当流程编号。 */
export function prepareWorkflowDraft(input:DefinitionInput) {
  const {projectId,name,disabled}=input
  if (typeof projectId!=='string'||projectId===''||projectId.trim()!==projectId||typeof name!=='string'||
    !name.trim()||Array.from(name.trim()).length>200) throw Error('工作流名称、所属应用或禁用状态不符')
  readWorkflowDisabled(disabled)
  return Object.freeze({sysid:projectId,name:name.trim(),status:'2',version:'1',activeType:'table',workflow_key:''} as const)
}

/** 必须逐个读取原定义的业务字段，不以标题或目录排序配对。 */
type StoredDefinition=Readonly<{
  /** 原业务行键，与分配行键独立。 */
  rowid:unknown
  /** 定义所属的正式执行应用。 */
  sysid:unknown
  /** 建行时用户确认的名称。 */
  name:unknown
  /** 原目录状态，必须仍停用。 */
  status:unknown
  /** 初版版本号，禁止接管已修改版本。 */
  version:unknown
  /** 首建时采用的表触发类型。 */
  activeType:unknown
  /** 区分尚未赋码的空串和已领的原号。 */
  workflow_key:unknown
}>
/** 固定原新增意图与预期编码，不从当前行反推是否已分配。 */
type DefinitionIdentity=Readonly<{
  /** 已确认的新增行或原目录当前行。 */
  rowId:string
  /** 本次新增时的正式输入。 */
  draft:ReturnType<typeof prepareWorkflowDraft>
  /** 本人原分配，未领取时显式传空值。 */
  code:string|null
}>

/** 核对原行，并返回未赋码状态或已核实的交接结果。未赋码和已完成不能互换。 */
export function readWorkflowDraft(row:StoredDefinition,expected:DefinitionIdentity) {
  const {rowId,draft,code}=expected
  if (typeof rowId!=='string'||rowId===''||rowId.trim()!==rowId||row.rowid!==rowId||row.sysid!==draft.sysid||
      row.name!==draft.name||row.version!==draft.version||row.activeType!==draft.activeType||
      row.status!==2&&row.status!==draft.status||row.workflow_key!==(code??'')||
      code!==null&&(typeof code!=='string'||code===''||code.trim()!==code||Array.from(code).length>32)) {
    throw Error('原工作流初版、禁用状态或分配编码不符')
  }
  return code===null ? Object.freeze({state:'unassigned',rowId} as const)
    : Object.freeze({state:'assigned',rowId,version:draft.version,code} as const)
}
