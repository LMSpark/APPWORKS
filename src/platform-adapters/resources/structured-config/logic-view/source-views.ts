/**
 * @module app:lowcode/resources/structured-config/logic-view/source-views
 * 职责：消费本次PageRuntime已装配的正式来源命名视图。
 * 边界：不读模型定义、不增表或复制配置；行查询和来源准备沿原DataView。
 * AI用途：按来源类型和正式标识恢复已存节点，复核当前应用及唯一来源后再提取字段。
 */
import {DataViewFilter,RequestState,withQueryView,type DataSet,type DataView} from '@spark-appworks/spark-data'
import { DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
import {lowcodeApi} from '../../../lowcode-http'
import {LowcodeDataSpaceSourceCatalog,type PageDataSpaceModelSource} from '../../../data-space/model-source/source-catalog'
import {LowcodeDataSpaceModelSourceReader} from '../../../data-space/model-source/model-source-reader'
/** 逻辑视图可引用的表、字典、接口或 JSON 来源。 */
export type LogicViewSourceType='table'|'dict'|'interface'|'json'
/** 在本次页面的来源空间中读取候选与详情，并按原资源身份恢复已存来源。 */
export class LogicViewSourceViews {
 readonly #scope=lowcodeApi.readRequestScope()
 readonly #reader=new LowcodeDataSpaceModelSourceReader()
 /** 固定来源数据集并复核场景、登录会话与应用，切域后拒绝继续读取。 */
 constructor(private readonly dataSet:DataSet){this.assertCurrent()}
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent():void{
  const current=lowcodeApi.readRequestScope()
  if(this.dataSet.destroyed||this.dataSet.scenarioId!==DATA_SPACE_DESIGN_FORM_KEY||!this.#scope.headers['X-AppId']||current.token!==this.#scope.token||current.headers['X-AppId']!==this.#scope.headers['X-AppId'])throw Error('LOGIC_SOURCE_STALE: 来源空间或应用身份已变化')
 }
 private view(name:string,id:string):Promise<DataView>{
  this.assertCurrent()
  const view=this.dataSet.getView(name,id)
  if(!view||view.dataTable?.modelBinding?.modelName!==name)throw Error('LOGIC_SOURCE_MODEL: 正式来源命名视图未装配')
  return Promise.resolve(view)
 }
  /** 来源目录供标准表格绑定，实际查询按需由当前候选DataView执行。 */
  public async candidate(type:LogicViewSourceType):Promise<DataView>{
    const view=await this.view(LowcodeDataSpaceSourceCatalog.config(type).metaName,'sourceCandidates');this.assertCurrent();return view
  }
  /** 复用已有正式详情视图，参数草稿和选中行仍由各自命名视图持有。 */
  public async details(name:string):Promise<DataView>{const view=await this.view(name,'sourceDetails');this.assertCurrent();return view}
  /** 候选确认后精确回读来源、字段与输入定义；不执行来源接口或保存节点。 */
  public async prepare(source:PageDataSpaceModelSource,includeMemberKeys=false){
    await this.details(LowcodeDataSpaceSourceCatalog.config(source.type).metaName)
    if(source.type==='table'||source.type==='interface')await this.details('Base_TblField')
    if(source.type==='interface')await this.details('_Base_ParamList')
    this.assertCurrent();const prepared=await this.#reader.prepare(source,this.dataSet,{missingInputType:'preserve',includeMemberKeys});this.assertCurrent()
    return prepared
  }
  /** 已存普通节点按其类型、资源身份及名称精确恢复；不借候选选择或旧字段缓存。 */
  public async prepareStored(input:Readonly<{Type:string;DbId:string;MetaName:string}>){
    this.assertCurrent()
    const types:readonly LogicViewSourceType[]=['table','dict','interface','json']
    const type=types.find(value=>LowcodeDataSpaceSourceCatalog.config(value).label===input.Type)
    if(!type||!input.DbId.trim()||!input.MetaName.trim())throw Error('输出发布缺少已存来源身份或来源类型未确认')
    const spec=LowcodeDataSpaceSourceCatalog.config(type),identityField=spec.dbid??spec.providerId??'rowid'
    const template = await this.details(spec.metaName)
    return withQueryView(template, 'logicOutputSource', async view => {
      view.queryConfig={...view.queryConfig,allPages:true}
      view.filterExpression=DataViewFilter.group({logic:'and',filters:[{field:identityField,operator:'eq',value:input.DbId},{field:spec.name,operator:'eq',value:input.MetaName}]}).toJSON()
      const signature=JSON.stringify([view.filterExpression,view.queryConfig,view.queryContext])
      const assertQuery=()=>{this.assertCurrent();if(view.destroyed||view.dataTable?.getView(view.viewId)!==view
        ||JSON.stringify([view.filterExpression,view.queryConfig,view.queryContext])!==signature)throw Error('输出发布来源查询已变化')}
      view.validateQueryResult=result=>{assertQuery();if(!result.countReported||result.rows.length!==1||result.total!==1)throw Error('输出发布来源不存在或不唯一')}
      await view.refresh();assertQuery();if(view.loadingError)throw view.loadingError
      const row=view.rows[0]
      if(view.requestState!==RequestState.Loaded||!row||!view.isCompleteResult(1))throw Error('输出发布来源尚未完整确认')
      const source=LowcodeDataSpaceSourceCatalog.source(type,view,row)
      const identity=spec.dbid?source.dbid:spec.providerId?source.providerId:source.id
      if(identity!==input.DbId||source.name!==input.MetaName)throw Error('输出发布来源身份不一致')
      return this.prepare(source,true)
    })
  }
}
