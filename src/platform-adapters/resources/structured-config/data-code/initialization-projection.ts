/**
 * @module app:lowcode/resources/structured-config/data-code/initialization-projection
 * 职责：把服务端初始化组合与原正式记录基线对应，保持语义身份及权限来源。
 * 边界：不补节点归属、不创建正式行、不持编辑草稿，不将函数结果当权限。
 * AI用途：初始化资源查询与保存回读共用同一身份校验。
 */
import type {DataRow,DataView,DataSpaceQueryContext} from '@spark-appworks/spark-data'
import type {CodeInitializationCombination,CodeInitializationPlan} from '@spark-appworks/spark-numbering'
import type {CodeInitializationInput} from '@/platform-adapters/api/platform/resources/structured-config/data-code/initialization-client'

/** 按本次组合查询条件和原规则的格式、增量、循环列确定的初始化目标。 */
export type CodeInitializationTarget=CodeInitializationInput&Pick<CodeInitializationPlan,'format'|'increment'|'loopColumns'>
/** 组合视图的一行及其正式记录标识和前缀，标识为空时须核对新增权限。 */
export type InitializationCandidate=Readonly<{
  /** 保存原查询身份的目标记录。 */
  row:DataRow;
  /** 关联初始化候选的正式记录键。 */
  recordId:string;
  /** 匹配编码范围的前缀。 */
  prefix:string
}>
/** 与新行字段访问结果同形的能力描述，已有记录沿原查询取得权限。 */
type Access=ReturnType<DataView['newRowFieldAccess']>
export const initializationDenied:Access={read:'invisible',write:'denied',component:'hidden',required:false,writeMode:'readonly'}
/** 组合身份由编号包核对，原记录与新增权限由当前原查询提供。 */
type ProjectionInput=Readonly<{
  /** 本次查询锁定的设计、节点及日期。 */
  target:CodeInitializationTarget
  /** 原查询按此批组合中的非空正式键寻址。 */
  combinations:readonly CodeInitializationCombination[]
  /** 本次正式记录及其字段权限。 */
  context:DataSpaceQueryContext
  /** 新组合的 Code 字段访问结果。 */
  createAccess:Access
}>
/** @param input 本次已核对的组合及原查询。 @returns 未持编辑态的查询投影。 */
export function projectInitialization(input:ProjectionInput):Readonly<{candidates:Map<string,InitializationCandidate>;access:(key:unknown,field:string)=>Access}> {
  const {target,context}=input,candidates=new Map<string,InitializationCandidate>()
  for(const {prefix,recordId,min,max,initial} of input.combinations){
    if(recordId){
      const rows=context.rows.filter(row=>context.rowKey(row)===recordId),original=rows[0]
      if(rows.length!==1||!original||['rowid','CodeDesignID','NodeDesignId','NodeCode'].some(field=>context.fieldAccess(recordId,field).read!=='visible')
        ||original['CodeDesignID']!==target.codeId||original['NodeCode']!==prefix
        ||original['NodeDesignId']!==null&&original['NodeDesignId']!==undefined&&original['NodeDesignId']!==''&&original['NodeDesignId']!==target.nodeId)throw new Error('初始化既有记录身份或归属不匹配')
    }
    const key=JSON.stringify([target.codeId,target.nodeId,target.date,prefix])
    candidates.set(key,{recordId,prefix,row:{candidateKey:key,recordId,prefix,InitVal:initial,min,max}})
  }
  const access=(key:unknown,field:string):Access=>{
    const candidate=typeof key==='string'?candidates.get(key):undefined
    if(!candidate||!Object.hasOwn(candidate.row,field))return initializationDenied
    const original=candidate.recordId?context.fieldAccess(candidate.recordId,'Code'):input.createAccess
    // 函数给出的待用值未脱敏；正式Code不可见时不能把明文作为“已脱敏值”交给组件。
    if(field==='InitVal')return original.read==='visible'?{...original,required:true}:initializationDenied
    return {...initializationDenied,read:'visible',component:'readonly'}
  }
  for(const [key,candidate]of candidates)if(access(key,'InitVal').read!=='visible')delete candidate.row['InitVal']
  return {candidates,access}
}
