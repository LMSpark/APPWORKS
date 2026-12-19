/**
 * @module app:views/features/application/smart-bid/domain/content/references/configuration/configuration-disable-impact
 * 职责：第61项按原锁和原执行状态交接停用影响。
 * 边界：只判断已提供的使用记录，清单不全时不能宣称已覆盖全部影响。
 * AI用途：按执行状态、停用范围和最新许可区分保留历史、暂停和待核事项。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 限定停用影响核验的配置类型、配置键、作用域及原版本摘要。 */
type Scope=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:string;
  /** 在本次操作范围内匹配业务对象的键。 */
  key:string;
  /** 在原登记中定位适用范围的标识。 */
  scopeId:string;
  /** 定位原始对象的特定版本。 */
  versionId:string;
  /** 核对目标内容是否与原记录一致的摘要。 */
  digest:string
}>
/** 原停用办理引用和影响范围，区分后续选用与尚未执行的操作。 */
type Stop=Scope&Readonly<{
  /** 关联本次材料或交付包的放行依据。 */
  releaseRef:string;
  /** 限定暂停或终止决定所涉及的范围。 */
  stopScope:'NEW_SELECTION'|'UNEXECUTED';
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 已锁定配置的原操作、责任人、执行状态及当前许可凭据。 */
type Use=Scope&Readonly<{
 /** 指向结果所对应的原始操作。 */
 operationRef:string;
   /** 追溯锁定本次内容或范围的记录。 */
   lockRef:string;
   /** 定位内容所属的原对象。 */
   ownerId:string;
   /** 本次业务处理所处的阶段。 */
   state:'UNEXECUTED'|'EXECUTED'|'UNKNOWN'
 /** 本次业务动作所需核对的许可。 */
 permission:'ALLOWED'|'DENIED'|'UNKNOWN';
   /** 定位对应的正式许可依据。 */
   permissionRef:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 历史实发保留，未知查原操作；旧锁继续执行还须核当前用途。 */
export function assessConfigurationDisableImpact(stop:Stop,source:Readonly<{
 uses:readonly Use[];complete:boolean;assertCurrent:()=>void
}>){
 const uses=[...source.uses]
 const capture=()=>JSON.stringify([stop.kind,stop.key,stop.scopeId,stop.versionId,stop.digest,stop.releaseRef,
  stop.stopScope,source.complete,uses.map(use=>[use.kind,use.key,use.scopeId,use.versionId,use.digest,
   use.operationRef,use.lockRef,use.ownerId,use.state,use.permission,use.permissionRef])])
 const original=capture()
 const assertCurrent=()=>{
  stop.assertCurrent()
  source.assertCurrent()
  for(const record of uses)record.assertCurrent()
  if(source.uses.length!==uses.length||uses.some((use,index)=>source.uses[index]!==use)||capture()!==original)
   throw Error('CONFIGURATION_DISABLE_IMPACT_SCOPE')
 }
 assertCurrent()
 const fields=['kind','key','scopeId','versionId','digest'] as const
 const seen=new Set<string>(),error='CONFIGURATION_DISABLE_IMPACT_SCOPE'
 if(![stop.kind,stop.key,stop.scopeId,stop.versionId,stop.releaseRef].every(identity)||
  !/^[a-f0-9]{64}$/u.test(stop.digest)||!['NEW_SELECTION','UNEXECUTED'].includes(stop.stopScope)||
  typeof source.complete!=='boolean')throw Error(error)
 const items=uses.map(use=>{
  const {operationRef,lockRef,ownerId,permissionRef}=use
  if(fields.some(key=>use[key]!==stop[key])||![operationRef,lockRef,ownerId].every(identity)||seen.has(operationRef)||
   !['UNEXECUTED','EXECUTED','UNKNOWN'].includes(use.state)||!['ALLOWED','DENIED','UNKNOWN'].includes(use.permission)||
   (permissionRef!==null&&!identity(permissionRef))||use.permission==='ALLOWED'&&permissionRef===null)throw Error(error)
  seen.add(operationRef)
  const action=use.state==='EXECUTED'?'PRESERVE_HISTORY':use.state==='UNKNOWN'?'CHECK_ORIGINAL':
   stop.stopScope==='UNEXECUTED'||use.permission==='DENIED'?'HOLD':
    use.permission==='UNKNOWN'?'CHECK_PERMISSION':'MAY_CONTINUE'
  return Object.freeze({operationRef,lockRef,ownerId,permissionRef,action})
 })
 assertCurrent()
 return Object.freeze({releaseRef:stop.releaseRef,assessmentComplete:source.complete,items:Object.freeze(items),assertCurrent})
}
