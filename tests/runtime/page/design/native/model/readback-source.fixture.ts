import {vi} from 'vitest'
import type {PageDataSpaceModelSourcePrepared,PageDataSpaceModelSourceReader} from '@/platform-adapters/data-space/model-source/source-catalog'

/** 同一物理表有未申请的内部列。预览与保存之间允许独立换掉字段登记。 */
export function readbackFixture(name:string, names:readonly string[]) {
  const source={type:'table' as const,id:'SOURCE',name,description:'回读来源',dbid:'DB',databaseName:'database',providerId:''}
  const columns=['internal',...names].reverse()
  const data: PageDataSpaceModelSourcePrepared={
    source, model:{Type:'数据库表',MetaName:name,description:source.description,DbId:'DB',DbName:'database',
      JoinType:'',ForeignKeyFields:'',JoinFilter:'',PId:''},
    fields:columns.map(Name=>({type:'dataModel',Name,description:Name,FieldType:'varchar',
      IsPKey:Number(Name==='rowid'),IsOutput:Number(Name==='rowid'),AsName:'',ValueFun:'',Expression:'',allowAIAdd:0,OrderType:'',Order:0,Group:0})),
  }
  let generation=1
  const prepare=vi.fn<PageDataSpaceModelSourceReader['prepare']>(async(_source,_dataSet,options)=>({
    ...data,...(options?.includeMemberKeys?{memberKeys:columns.map(key=>['dataModel',key,`F${generation}_${key}`] as const)}:{}),
  }))
  return {source,reader:{query:async()=>({rows:[source],total:1}),prepare},replaceFields(){generation++}}
}
