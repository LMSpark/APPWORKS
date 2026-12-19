/**
 * @module @/platform-adapters/api:core/lowcode-query-items
 * 职责：统一低代码查询响应 data/Data 与 Items/items/Result/result 包裹解析。
 * 边界：不规范化领域行；调用方声明允许的键和 item 严格度。
 * AI用途：核对查询返回包裹层和允许的条目键，避免把异常形状解释为空列表。
 */
import {isRecord} from '@spark-appworks/spark-utils'

import {LowcodeApiError} from './lowcode-api-error.js'

/** 解析查询条目时允许的包裹键、错误标签和记录形状要求。 */
type LowcodeQueryItemsOptions=Readonly<{
 /** 向调用方显示的可读名称。 */
 label:string
 /** 解析响应时查找列表内容的候选键。 */
 itemKeys:readonly string[]
 /** 控制是否要求列表元素均为记录对象。 */
 requireRecords?:boolean
}>

export function readLowcodeQueryItems(
 value:unknown,options:LowcodeQueryItemsOptions&Readonly<{requireRecords:true}>,
):ReadonlyArray<Record<string,unknown>>
export function readLowcodeQueryItems(value:unknown,options:LowcodeQueryItemsOptions):readonly unknown[]
export function readLowcodeQueryItems(value:unknown,options:LowcodeQueryItemsOptions):readonly unknown[]{
 if(!isRecord(value))throw new LowcodeApiError(0,`${options.label} Result 不是对象`)
 const data=isRecord(value['data'])?value['data']:isRecord(value['Data'])?value['Data']:value
 let items:unknown
 for(const key of options.itemKeys){
  const candidate=data[key]
  if(candidate!==undefined&&candidate!==null){items=candidate;break}
 }
 if(items===undefined||items===null)return []
 if(!Array.isArray(items))throw new LowcodeApiError(0,`${options.label} Result.items 不是数组`)
 if(options.requireRecords===true&&!items.every(isRecord))
  throw new LowcodeApiError(0,`${options.label} Result.items 不是对象数组`)
 return items
}
