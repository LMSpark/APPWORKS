/**
 * @module app:resources/structured-config/data-code/allocation-readback
 * 职责：在原命令未决或重新打开方案时，从该空间登记的分配表按规则及业务键查原号。
 * 边界：不假设场景已登记该表，不猜模型键，不重发分配或代替编码写回。
 * AI用途：区分已分配、未能核实和已保存业务编码。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {matchCodeAllocation,readCodeUsage,type CodeUsage} from '@spark-appworks/spark-numbering'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {loadRegisteredCatalog,readRegisteredRecords,type RegisteredTableReader} from '../../../data-space/registered-table'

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
  /** 同一次核对保留登记身份，拒绝二次读取时换表或换列。 */
  checkRegistration(identity: string): void
}>

/** 分配服务按原规则与对象查号。独立只读实例只取本次所需字段，结束后释放。 */
export async function readOriginalAllocation(reader: AllocationReader, http: HttpClientBase, target: OriginalAllocation) {
  const assertCurrent = () => {
    target.assertCurrent()
    if (!target.actorId || reader.readActor() !== target.actorId) throw Error('原领码人员已变化')
  }
  return readRegisteredRecords({...reader,http,scenarioId:target.scenarioId,assertCurrent},{
    sourceName:'Base_CodeAndBusInfo',fields:['rowid','CodeDesignId','BusRowid','Creator','UesCode'],
    equals:{CodeDesignId:target.ruleId,BusRowid:target.rowId},single:true,checkRegistration:target.checkRegistration,
  },rows=>matchCodeAllocation(rows,target))
}

/** 原设计实例的正式登记来源。读业务占用不跨域借用领码场景。 */
type CodeUsageReader = RegisteredTableReader & Readonly<{
  /** 原工作区的请求传输。 */
  http:HttpClientBase
  /** 读取期间确认调用方及执行范围。 */
  assertCurrent():void
}>
const usageReaders=new WeakMap<DataSet,CodeUsageReader>()

/** 首次装配设计器时注入本域登记读取能力，不能在确认后替换来源。 */
export function bindCodeUsage(ds:DataSet,reader:CodeUsageReader):void{
  if(ds.destroyed||usageReaders.has(ds))throw Error('设计实例已失效或已登记')
  usageReaders.set(ds,reader)
}

/** 查询首条可见占用证据，空结果仅代表当前查询范围。移除分段前仍要重新查询。 */
export async function inspectCodeUsage(ds:DataSet):Promise<CodeUsage|null>{
  const scenarioId=ds.scenarioId,reader=usageReaders.get(ds),main=ds.getView('Base_CodeDesign'),row=main?.rows[0]
  const id=row&&main.getPkKey(row)
  if(!scenarioId||!reader||!main||!row||typeof id!=='string'||!main.isCompleteResult(1)||row['rowid']!==id||
    typeof row['AppID']!=='string'||!row['AppID'].trim()||main.queryContext['applicationId']!==row['AppID']||main.queryContext['codeDesignId']!==id)throw Error('无法定位原设计的业务引用范围')
  const same=main.captureReadRow(row,['rowid','AppID'])
  const assertCurrent=()=>{
    reader.assertCurrent()
    same()
    if(ds.destroyed||ds.getView('Base_CodeDesign')!==main||main.hasUnconfirmedSave)throw Error('原设计已变化，无法核对业务引用')
  }
  assertCurrent()
  const source=await loadRegisteredCatalog({...reader,scenarioId,assertCurrent},{
    sourceName:'Base_CodeAndBusInfo',fields:['rowid','CodeDesignId','BusRowid'],equals:{CodeDesignId:id}
  })
  try{
    const probe=source.getView('original')
    if(!probe)throw Error('原分配引用未装配')
    probe.pageSize=1
    const result=await probe.requestRefresh({defer:false})
    assertCurrent()
    if(result.refreshStatus!=='read')throw result.error??Error('原业务引用查询失败')
    probe.captureReadResult()()
    const first=probe.rows[0]
    if(!first){
      if(!probe.isCompleteResult(0))throw Error('原业务引用未读全')
      return null
    }
    probe.captureReadRow(first,['rowid','CodeDesignId','BusRowid'])()
    if(probe.getPkKey(first)!==first['rowid'])throw Error('原分配正式键不符')
    return readCodeUsage({rowid:first['rowid'],CodeDesignId:first['CodeDesignId'],BusRowid:first['BusRowid']},id)
  }finally{source.destroy()}
}
