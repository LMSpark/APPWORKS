/**
 * @module app:views/features/application/smart-bid/domain/content/references/configuration/configuration-disable-impact
 * 职责：第61项按原锁和原执行状态交接停用影响。
 * 边界：只判断已提供的使用记录，清单不全时不能宣称已覆盖全部影响。
 * AI用途：按执行状态、停用范围和最新许可区分保留历史、暂停和待核事项。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 限定停用影响核验的配置类型、配置键、作用域及原版本摘要。 */
type Scope=Readonly<{kind:string;key:string;scopeId:string;versionId:string;digest:string}>
/** 原停用办理引用和影响范围，区分后续选用与尚未执行的操作。 */
type Stop=Scope&Readonly<{releaseRef:string;stopScope:'NEW_SELECTION'|'UNEXECUTED';assertCurrent:()=>void}>
/** 已锁定配置的原操作、责任人、执行状态及当前许可凭据。 */
type Use=Scope&Readonly<{
 operationRef:string;lockRef:string;ownerId:string;state:'UNEXECUTED'|'EXECUTED'|'UNKNOWN'
 permission:'ALLOWED'|'DENIED'|'UNKNOWN';permissionRef:string|null;assertCurrent:()=>void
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
