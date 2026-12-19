/**
 * @module app:views/features/application/smart-bid/domain/operation/operation-route-candidate
 * 职责：按确定的JSON模型接收路线候选，复用载荷与结构预演。
 * 边界：接收公共AI层已解析的JSON值，不修复Markdown，不验证发布引用或执行条件。
 * AI用途：工艺输出绑定OperationRouteCandidate，同版模型进入检查后才能继续发布核验。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import type {OperationNodeType} from './operation-tree-structure'
import {previewOperationRoute} from './operation-route-preview'

/** 工序业务JSON值；数字以规范字符串承载，index另按结构模型处理。 */
export type OperationDataValue=string|boolean|null|readonly OperationDataValue[]|{readonly [key:string]:OperationDataValue}
/** 条件只留声明数据；其表达式、证据与适用性另由正式条件合同核验。 */
type ControlData=Readonly<{
  /** 决定该分支何时适用的条件。 */
  when?:OperationDataValue;
  /** 标记当前交付或填写项是否必须提供。 */
  required?:boolean
}>
/** 工序节点输出，不含排版、文件格式、子树缓存或模型自报摘要。 */
export type OperationCandidateNode=Readonly<{
 /** 在本次对象集合内定位具体记录的标识。 */
 id:string;
   /** 当前节点对应的直接父级标识。 */
   parentId:string|null;
   /** 用于定位快照内指定对象的索引。 */
   index:number;
   /** 当前候选内容所涉及的类别集合。 */
   class:readonly string[];
   /** 按当前业务对象合同解释的原始值。 */
   value:string
}>&(
 | Readonly<{
   /** 决定本次业务记录适用的处理规则。 */
   type:'route';
   /** 本次处理使用的结构化内容，保持原数据形状。 */
   data:Readonly<Record<string,never>>
 }>
 | Readonly<{
   /** 决定本次业务记录适用的处理规则。 */
   type:Exclude<OperationNodeType,'route'|'call'|'task'>;
   /** 本次处理使用的结构化内容，保持原数据形状。 */
   data:ControlData
 }>
 | Readonly<{
   /** 决定本次业务记录适用的处理规则。 */
   type:'call';
   /** 本次处理使用的结构化内容，保持原数据形状。 */
   data:ControlData&Readonly<{routeRef:OperationDataValue}>
 }>
 | Readonly<{
   /** 决定本次业务记录适用的处理规则。 */
   type:'task';
   /** 本次处理使用的结构化内容，保持原数据形状。 */
   data:ControlData&Readonly<{stationRef:string;maxTimes?:string}>
 }>
)
/** 工艺编排的候选JSON输出。版本、hash及发布效力由正式办理生成，不由模型输出。 */
export type OperationRouteCandidate=Readonly<{
  /** 当前范围内纳入处理的内容节点。 */
  nodes:readonly OperationCandidateNode[]
}>

function recordKeys(value:unknown,allowed:readonly string[],required:readonly string[]):value is Record<string,unknown>{
 if(!isRecord(value))return false
 const prototype:unknown=Object.getPrototypeOf(value)
 if(prototype!==Object.prototype&&prototype!==null)return false
 const descriptors=Object.getOwnPropertyDescriptors(value)
 return Reflect.ownKeys(value).every(key=>typeof key==='string'&&allowed.includes(key)
  && descriptors[key]?.enumerable===true&&Object.hasOwn(descriptors[key]??{},'value'))
  &&required.every(key=>Object.hasOwn(value,key))
}
function nodeList(value:unknown):value is readonly unknown[]{
 if(!Array.isArray(value)||Reflect.ownKeys(value).length!==value.length+1)return false
 for(let index=0;index<value.length;index++){
  const descriptor=Object.getOwnPropertyDescriptor(value,String(index))
  if(descriptor?.enumerable!==true||!Object.hasOwn(descriptor,'value'))return false
 }
 return true
}
const nodeKeys=['id','parentId','index','type','class','value','data']
function validData(node:Record<string,unknown>):boolean {
 const type=node['type'],data=node['data']
 const allowed=type==='route'?[]:type==='task'?['stationRef','when','maxTimes','required']
  :type==='call'?['routeRef','when','required']:['when','required']
 const required=type==='task'?['stationRef']:type==='call'?['routeRef']:[]
 if(!recordKeys(data,allowed,required))return false
 if(Object.hasOwn(data,'required')&&typeof data['required']!=='boolean')return false
 if(type==='task'&&(typeof data['stationRef']!=='string'||!data['stationRef'].trim()))return false
 if(Object.hasOwn(data,'maxTimes')&&(typeof data['maxTimes']!=='string'||!/^[1-9]\d*$/.test(data['maxTimes'])))return false
 return true
}

function assertOperationRouteCandidate(value:unknown):asserts value is OperationRouteCandidate {
 if(!recordKeys(value,['nodes'],['nodes'])||!nodeList(value['nodes']))throw Error('OPERATION_ROUTE_JSON_MODEL')
 for(const node of value['nodes'])if(!recordKeys(node,nodeKeys,nodeKeys)||!nodeList(node['class'])||!validData(node))throw Error('OPERATION_ROUTE_NODE_MODEL')
 const preview=previewOperationRoute({nodes:value['nodes']})
 if(preview.errors.length)throw Error(`OPERATION_ROUTE_CANDIDATE: ${preview.errors.join(';')}`)
}

function sameRouteRef(left:unknown,right:unknown):boolean {
 if(left===right)return true
 if(Array.isArray(left))return Array.isArray(right)&&left.length===right.length
  &&left.every((item:unknown,index)=>sameRouteRef(item,right[index]))
 if(Array.isArray(right)||!isRecord(left)||!isRecord(right))return false
 const keys=Object.keys(left)
 return keys.length===Object.keys(right).length&&keys.every(key=>Object.hasOwn(right,key)&&sameRouteRef(left[key],right[key]))
}

/** 读取原生 JSON 候选，并按调用方提供的固定目录核对引用；发布效力由宿主核验。 */
export function readOperationRouteCandidate(value:unknown,catalog?:Readonly<{
 stationRefs:readonly string[];routeRefs?:readonly OperationDataValue[]
}>):OperationRouteCandidate {
 assertOperationRouteCandidate(value)
 if(catalog!==undefined){
  const stationRefs=new Set(catalog.stationRefs)
  for(const node of value.nodes){
   if(node.type==='task'&&!stationRefs.has(node.data.stationRef))throw Error('OPERATION_ROUTE_STATION_OUTSIDE_CATALOG')
   if(node.type==='call'&&catalog.routeRefs?.some(ref=>sameRouteRef(node.data.routeRef,ref))!==true)
    throw Error('OPERATION_ROUTE_CALL_OUTSIDE_CATALOG')
  }
 }
 return structuredClone(value)
}
