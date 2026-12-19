/**
 * @module app:views/features/application/smart-bid/domain/content/calculation/calculation-table-expansion
 * 职责：按已核输入运行固定生成器，校验展开后的正文表格和节点引用。
 * 边界：结果供呈现、计算读取和质检共用；不写回节点、草稿或事实。
 * AI用途：按登记版本展开计算表，核对输出结构及引用后交给显示和检查。
 */
import {readContentNodeLinks,readExpandedContentTable} from '../content-node-links'
import {snapshotReferenceFields,snapshotReferenceIdentity} from '../references/snapshot-reference-values'

function freezeJson(value:unknown):void {
 if(typeof value!=='object'||value===null)return
 for(const child of Object.values(value))freezeJson(child)
 Object.freeze(value)
}

/** 整个调用使用同一个已核输入摘要，结果保留原定位及生成器版本。 */
export function expandCalculationTable(input:Readonly<{
 placeholder:unknown
 generatorKey:string
 generatorVersion:string
 inputHash:string
 nodeIds:ReadonlySet<string>
 assertCurrent:()=>void
 generate:()=>unknown
}>){
 const error='CONTENT_CALCULATION_EXPANSION'
 input.assertCurrent()
 const placeholder=snapshotReferenceFields(input.placeholder,['nodeId','parentId','index','type','class','value','data'],error)
 const nodeId=placeholder['nodeId']
 if(!snapshotReferenceIdentity(nodeId)||!input.nodeIds.has(nodeId)||!readContentNodeLinks(placeholder).requiresTableGeneratorCheck||
  !snapshotReferenceIdentity(input.generatorKey)||!snapshotReferenceIdentity(input.generatorVersion)||!/^[a-f0-9]{64}$/u.test(input.inputHash))
  throw Error(error)
 const output=snapshotReferenceFields(input.generate(),['header','rows'],error)
 const inspected=readExpandedContentTable({...placeholder,data:output})
 if(inspected.links.some(link=>!input.nodeIds.has(link.targetNodeId)))throw Error(error)
 const data=structuredClone(inspected.data)
 const presentationNode={...structuredClone(placeholder),data}
 freezeJson(presentationNode)
 input.assertCurrent()
 return Object.freeze({
   /** 在当前内容树的指定修订中定位节点。 */
   nodeId,
   /** 在登记表中定位计算表生成器。 */
   generatorKey:input.generatorKey,
   /** 锁定本次计算采用的生成器版本。 */
   generatorVersion:input.generatorVersion,
   /** 核对计算输入是否发生变化的摘要。 */
   inputHash:input.inputHash,
  /** 本次处理使用的结构化内容，保持原数据形状。 */
  data,
    /** 为内容预览准备的展示节点。 */
    presentationNode})
}
