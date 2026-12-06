/**
 * @module app:views/features/application/smart-bid/configuration/configuration-channel-reader
 * 职责：读取正式配置指针和不可变版本。
 */
import type {DataView,DataViewFilterTree} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {originalRegistrationView,readOriginalRegistrationView} from '../authority/original-registration-view'

export type ConfigurationScope='PLATFORM'|'ENTERPRISE'|'PROJECT'
const keys=['kind','key','scope','scopeId']
const fields=['version','state','hash']

function onlyChannelIdentity(node:DataViewFilterTree):boolean{
 if('logic' in node)return node.logic==='and'&&node.filters.every(onlyChannelIdentity)
 return keys.includes(node.field)&&node.operator==='eq'&&isRecord(node.value)&&
  node.value['Type']==='GetInputParam'&&node.value['ParamName']===node.field
}

/** 指针空结果只允许由四项原标识查询取得。附加条件可能遮蔽已有的停用决定。 */
function assertChannelQueryScope(view:DataView):void{
 const scope=view.scopeFilter
 if(!scope||!onlyChannelIdentity(scope)||view.filterExpression!==undefined||
  view.dataSet?.getParentCascades(view.tableName,view.viewId).length)
  throw Error('CONFIGURATION_CHANNEL_SCOPE')
}


export function configurationChannelReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,keys,fields)
}

export function configurationVersionReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,['kind','key','hash'],['version'])
}

export async function readRegisteredConfigurationVersion(
 host:Parameters<typeof readOriginalRegistrationView>[0],
 input:Readonly<{kind:string;key:string;hash:string}>,expectedVersion:string){
 const read=await readOriginalRegistrationView(host,{model:'ConfigVersion',viewName:'originalVersion'},input)
 if(!read.row)throw Error('CONFIGURATION_RELEASE_VERSION_MISSING')
 const assertCurrent=read.captureFields(['version'])
 assertCurrent()
 if(read.row['version']!==expectedVersion)throw Error('CONFIGURATION_RELEASE_VERSION_MISMATCH')
 return assertCurrent
}

export async function readRegisteredConfigurationChannel(
 host:Parameters<typeof readOriginalRegistrationView>[0]&Readonly<{scopeId:string;configurationScope:ConfigurationScope}>,
 input:Readonly<{kind:string;key:string}>){
 const {kind,key}=input,{scopeId,configurationScope:scope}=host
 if(![kind,key,scopeId].every(identity))throw Error('CONFIGURATION_CHANNEL_SCOPE')
 const read=await readOriginalRegistrationView(host,{
  model:'ConfigChannel',viewName:'currentChannel',assertQueryScope:assertChannelQueryScope,
 },{kind,key,scope,scopeId})
 if(!read.row)return Object.freeze({state:'MISSING' as const,assertCurrent:read.assertCurrent})
 const {version,state,hash}=read.row
 const assertCurrent=read.captureFields(state==='ACTIVE'?fields:['version','state'])
 if(!identity(version))throw Error('CONFIGURATION_CHANNEL_SCOPE')
 if(state==='DISABLED')return Object.freeze({state,pointerVersion:version,assertCurrent})
 if(state!=='ACTIVE'||typeof hash!=='string'||!/^[a-f0-9]{64}$/u.test(hash))throw Error('CONFIGURATION_CHANNEL_SCOPE')
 return Object.freeze({state,pointerVersion:version,versionDigest:hash,assertCurrent})
}
