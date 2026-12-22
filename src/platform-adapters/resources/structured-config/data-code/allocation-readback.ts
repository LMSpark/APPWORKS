/**
 * @module app:resources/structured-config/data-code/allocation-readback
 * 职责：只在原领码命令未决时，从该空间登记的分配表按规则及业务键查原号。
 * 边界：不假设场景已登记该表，不猜模型键，不重发分配或代替编码写回。
 * AI用途：区分已分配、未能核实和已保存业务编码。
 */
import {matchCodeAllocation} from '@spark-appworks/spark-numbering'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {readRegisteredRecords,type RegisteredTableReader} from '../../../data-space/registered-table'

/** 仅取原应用场景已经绑定的元数据及运行能力。 */
export type AllocationReader = RegisteredTableReader & Readonly<{
  /** 原会话的正式用户键，切换后不能采纳查询。 */
  readActor(): string
}>

/** 领码发起前记录的业务目标与会话校验，核验期间不得更换。 */
type OriginalAllocation = Readonly<{
  /** 正式新增记录所在的执行空间。 */
  scenarioId: string
  /** 分配时的正式业务行。 */
  rowId: string
  /** 原领码规则。 */
  ruleId: string
  /** 创建意图时的用户。 */
  actorId: string
  /** 复查命令所有者、查询、写入资格及执行域。 */
  assertCurrent(): void
}>

/** 分配服务按原规则与对象查号。独立只读实例只取本次所需字段，结束后释放。 */
export async function readOriginalAllocation(reader: AllocationReader, http: HttpClientBase, target: OriginalAllocation) {
  const assertCurrent = () => {
    target.assertCurrent()
    if (!target.actorId || reader.readActor() !== target.actorId) throw Error('原领码人员已变化')
  }
  return readRegisteredRecords({...reader,http,scenarioId:target.scenarioId,assertCurrent},{
    sourceName:'Base_CodeAndBusInfo',fields:['rowid','CodeDesignId','BusRowid','Creator','UesCode'],
    equals:{CodeDesignId:target.ruleId,BusRowid:target.rowId},single:true,
  },rows=>matchCodeAllocation(rows,target))
}
