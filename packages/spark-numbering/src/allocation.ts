/**
 * @module @spark-appworks/spark-numbering:allocation
 * 职责：按原规则和业务对象核对服务保留的唯一分配记录。
 * 边界：只消费当前人已获准完整读取的记录，空结果或他人分配不解除未决状态。
 * AI用途：恢复已领未写的同一编号，不申请新号。
 */
/** 领码回读的必读投影。接口原值经下方逐列核对后才作正式编号。 */
type AllocationRow = Readonly<{
  /** 分配关系的正式行键。 */
  rowid: unknown
  /** 领号人，须与最初派发人相同。 */
  Creator: unknown
  /** 本次领码使用的正式设计键。 */
  CodeDesignId: unknown
  /** 已保存的原业务行键。 */
  BusRowid: unknown
  /** 服务实际登记的分配编号，保留正式字段拼写。 */
  UesCode: unknown
}>

/** 发起分配时固定的人员、正式业务行与编号规则，重查不能改用本次选择。 */
type AllocationTarget = Readonly<{
  /** 原次分配时的登录人。 */
  actorId: string
  /** 已经确认新增的正式对象键。 */
  rowId: string
  /** 该对象采用的原方案。 */
  ruleId: string
}>

/** 可交给原业务行复查的正式分配凭据，分配行和业务行不能互换。 */
export type CodeAllocation = AllocationTarget & Readonly<{
  /** 分配表自己的正式行键，即使号码相同也不得替换。 */
  allocationId: string
  /** 未改写的原服务编号，不转换为数值。 */
  code: string
}>

/** UesCode 是 CodeAndBusInfo 的正式输出名。核对业务分配，不推定对象已保存编号。 */
export function matchCodeAllocation(rows: readonly AllocationRow[], target: AllocationTarget): CodeAllocation {
  const row = rows[0]
  if (rows.length !== 1 || !row || [target.actorId,target.rowId,target.ruleId,row['rowid'],row['UesCode']]
    .some(key => typeof key !== 'string' || !key.trim() || key.trim() !== key)
    || row['Creator'] !== target.actorId || row['BusRowid'] !== target.rowId || row['CodeDesignId'] !== target.ruleId
    || typeof row['rowid'] !== 'string' || typeof row['UesCode'] !== 'string') throw Error('未找到本人、原业务对象和原规则的唯一有效分配，禁止重领')
  return Object.freeze({actorId:target.actorId, rowId:target.rowId, ruleId:target.ruleId,
    allocationId:row['rowid'], code:row['UesCode']})
}

/** 按原设计查得的业务占用证据，仅用于追溯，不具备本人回写许可。 */
export type CodeUsage = Readonly<{
  /** 被引用的原设计。 */
  ruleId:string
  /** 分配记录键。 */
  allocationId:string
  /** 已领取该规则编号的业务行键。 */
  rowId:string
}>

/** 按原规则定位一笔占用，不读取他人号码或人员，也不根据可见数推定全部历史。 */
export function readCodeUsage(row:Pick<AllocationRow,'rowid'|'CodeDesignId'|'BusRowid'>,ruleId:string):CodeUsage {
  const {rowid:allocationId,BusRowid:rowId}=row
  if(row.CodeDesignId!==ruleId||typeof rowId!=='string'||typeof allocationId!=='string'||
    [ruleId,rowId,allocationId].some(id=>typeof id!=='string'||!id.trim()||id.trim()!==id))throw Error('业务占用记录与原规则不符')
  return Object.freeze({ruleId,allocationId,rowId})
}

/** 同一应用内已登记的业务表、物理主键、编码列及业务指定的编号方案。 */
type CodeRuleTarget=Readonly<{
  /** 当前执行应用，不取当前选中项的显示名。 */
  applicationId:string
  /** 已确定的原编号方案。 */
  ruleId:string
  /** 业务模型的来源表登记键。 */
  tableId:string
  /** 来源物理表名。 */
  tableName:string
  /** 模型唯一主键的物理名。 */
  keyField:string
  /** 业务实际回写的编码字段。 */
  codeField:string
}>

/** 正式设计的可见投影，必须读到全部字段才能决定是否使用。 */
type CodeRuleRow=Readonly<{
  /** 规则主键。 */
  rowid:unknown
  /** 规则应用归属。 */
  AppID:unknown
  /** 来源表的登记键。 */
  BusTableRowid:unknown
  /** 物理表名。 */
  BusTableName:unknown
  /** 服务查询原行的物理字段。 */
  KeyFields:unknown
  /** 设计可留空，显式指定时不得与业务写回列相冲突。 */
  SaveCodeField:unknown
}>

/** 领码服务按物理主键查行。把规则和目标逐项对应，保留设计声明以便派发前复读。 */
export function matchBusinessCodeRule(row:CodeRuleRow,target:CodeRuleTarget) {
  const {applicationId,ruleId,tableId,tableName,keyField,codeField}=target
  const declared=row.SaveCodeField
  if ([applicationId,ruleId,tableId,tableName,keyField,codeField].some(value=>typeof value!=='string'||value===''||value.trim()!==value)||
    row.rowid!==ruleId||row.AppID!==applicationId||row.BusTableRowid!==tableId||row.BusTableName!==tableName||
    row.KeyFields!==keyField||keyField===codeField||declared!==null&&declared!==''&&declared!==codeField) {
    throw Error('领码规则与执行应用、原表、主键或编码列不符')
  }
  return Object.freeze({applicationId,ruleId,tableId,tableName,keyField,codeField,declared})
}
