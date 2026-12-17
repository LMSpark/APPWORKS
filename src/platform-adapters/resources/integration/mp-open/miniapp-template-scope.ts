/**
 * @module app:platform-adapters/resources/integration/mp-open/miniapp-template-scope
 * 职责：将模板目录和安装候选的固定渠道条件同时用于查询和结果接纳。
 * 边界：按本次查询可读字段核对整页，不在前端删行或授予安装权限。
 */
import type {DataView, DataViewFilterTree} from '@spark-appworks/spark-data'

/** 目录允许展示未上架或停用模板，安装候选必须同时满足两项条件。 */
export function bindTemplateScope(view:DataView,provider:string,installable:boolean):void {
  const channel={field:'provider',operator:'eq',value:provider} as const
  const conditions=installable ? [channel,
    {field:'catalog_visible',operator:'eq',value:true} as const,
    {field:'active',operator:'eq',value:true} as const,
  ] : [channel]
  const scopeFilter:DataViewFilterTree=installable?{logic:'and',filters:conditions}:channel
  if(view.primaryKey!=='id'||view.validateQueryResult)throw Error('模板视图主键或查询校验冲突')
  view.applyViewConfig({scopeFilter})
  view.validateQueryResult=result=>{
    const seen=new Set<unknown>()
    for(const row of result.rows){
      const key=result.rowKey(row)
      if(key===undefined||key===null||seen.has(key)||result.fieldAccess(key,'id').read!=='visible'
        ||conditions.some(({field,value})=>result.fieldAccess(key,field).read!=='visible'||row[field]!==value)){
        throw Error('模板查询范围不符或缺少可读的正式身份和范围字段')
      }
      seen.add(key)
    }
  }
}
