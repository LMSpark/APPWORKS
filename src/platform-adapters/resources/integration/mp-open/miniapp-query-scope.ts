/**
 * @module app:platform-adapters/resources/integration/mp-open/miniapp-query-scope
 * 职责：小程序模板和账号关联的固定条件同时约束查询和每页结果。
 * 边界：仅核验本次可读的正式键及范围字段，不删行、不合并分页、不推导业务许可。
 * AI用途：限制账号或模板查询时保留固定字段的原生类型，逐页核对可读主键、重复键和全部范围字段。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 固定范围的字段与原生等值条件。查询与结果复核使用同一组值，零和 false 也是有效限定。 */
type FixedFields=Readonly<Record<string,string|number|boolean>>

/** 同一账号只允许一个生效运行应用。未报告总数时不把当前页当成完整性证明。 */
export function bindMiniappRuntimeScope(view:DataView,accountKey:string|number):void {
  bindMiniappQueryScope(view,'账号关联',{channel_account_id:accountKey,usage_code:'RUNTIME',status:'ACTIVE'})
  const verify=view.validateQueryResult
  if(!verify)throw Error('缺少账号关联范围检查')
  view.validateQueryResult=async result=>{
    await verify(result)
    if(result.rows.length>1 || result.nextPageAvailable===true || (result.countReported===true && result.total>1)){
      throw Error('账号关联查询范围冲突，生效运行绑定不唯一')
    }
    if(view.page===1 && result.countReported===true && result.total!==result.rows.length){
      throw Error('账号关联首屏与总数不符，生效运行绑定不完整')
    }
  }
}

/** 按视图独立绑定，某一视图拒收时不撤销其他视图的有效结果。 */
export function bindMiniappQueryScope(view:DataView,label:string,fields:FixedFields):void {
  const expected=Object.entries(fields)
  const filters=expected.map(([field,value])=>({field,operator:'eq' as const,value}))
  const first=filters[0]
  if(!first||view.primaryKey!=='id'||view.validateQueryResult)throw Error(`${label}视图主键或查询校验冲突`)
  view.applyViewConfig({scopeFilter:filters.length===1?first:{logic:'and',filters}})
  view.validateQueryResult=result=>{
    const seen=new Set<unknown>()
    for(const row of result.rows){
      const key=result.rowKey(row)
      const validKey=typeof key==='string'?key.trim().length>0:typeof key==='number'&&Number.isSafeInteger(key)
      if(!validKey||seen.has(key)||result.fieldAccess(key,'id').read!=='visible'
        ||expected.some(([field,value])=>result.fieldAccess(key,field).read!=='visible'||row[field]!==value)){
        throw Error(`${label}查询范围不符或缺少可读的正式身份和范围字段`)
      }
      seen.add(key)
    }
  }
}
