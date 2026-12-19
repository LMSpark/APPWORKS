/**
 * @module app:lowcode/resources/structured-config/data-code/example-workspace
 * 职责：通过只读视图请求编码示例，显式刷新后更新原主视图的编辑值。
 * 边界：不另存草稿或提交设计，读取失败、并发编辑或目标失效时保留原示例。
 * AI用途：在原设计实例刷新示例，将结果交给用户确认后再保存设计。
 */
import {RequestState,type DataRow,type DataSet,type DataView} from '@spark-appworks/spark-data'
import type {CodeExampleClient} from '@/platform-adapters/api'
import {getCodeExamplePlan} from './example-plan'

/** 同一设计数据集与只读示例服务，供装配示例查询视图。 */
type Options=Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet;
    /** 向本次操作提供正式资源访问能力的客户端。 */
    client:Pick<CodeExampleClient,'read'>
  }>
const name='CodeExamplePreview',resource={resourceType:'code-example',resourceId:'TestGetCodeString'}
/** 相同输入可能来自新一轮查询，预览只对发起时的主定义、分段及类型字典有效。 */
function capturePreview(dataSet:DataSet){
  const plan=getCodeExamplePlan(dataSet)
  const checks=['Base_CodeDesign','Base_CodeNodeDesign','Dict_CodeNodeType'].map(table=>{
    const view=dataSet.getView(table)
    if(!view)throw new Error('编码示例缺少来源视图')
    return view.captureReadResult()
  })
  return {plan,assertCurrent:()=>{for(const check of checks)check()}}
}
/** 按当前设计生成示例，复核原输入和目标后只更新主视图草稿。 */
export class CodeExampleWorkspace {
  /** 持有当前查询与编辑状态的视图实例。 */
  readonly view:DataView
  /** 在原数据集登记唯一示例表和手动刷新的单行视图。 */
  constructor(private readonly options:Options){
    const {dataSet,client}=options
    if(dataSet.getTable(name))throw new Error('编码示例资源已存在')
    const table=dataSet.addTable(name,[{name:'id',type:'string',isPrimaryKey:true},{name:'value',type:'string'}])
    table.resourceType=resource.resourceType;table.resourceId=resource.resourceId
    this.view=table.getOrCreateView('default');this.view.configure({autoLoad:false,queryConfig:{allPages:true,maxRows:1}})
    this.view.bindQueryExecutor({localAggregates:false,executeQuery:async()=>{
      const {plan,assertCurrent}=capturePreview(dataSet),value=await client.read(plan.input)
      const guard=()=>{assertCurrent();if(dataSet.destroyed||this.view.destroyed||getCodeExamplePlan(dataSet).signature!==plan.signature)throw new Error('编码示例输入已改变，请重新刷新')}
      guard();const rows:DataRow[]=[{id:plan.id,value}],allowed=(key:unknown,field:string)=>{guard();return key===plan.id&&['id','value'].includes(field)}
      return{rows,total:1,resultPrimaryKey:'id',rowKey:row=>row['id'],
        assertIdentity:identity=>{guard();if(identity.scenarioId!==dataSet.scenarioId||identity.metaName!==name||identity.resource?.resourceId!==resource.resourceId)throw new Error('编码示例资源身份不匹配')},
        fieldAccess:(key,field)=>({read:allowed(key,field)?'visible':'invisible',write:'denied',component:allowed(key,field)?'readonly':'hidden',required:false,writeMode:'readonly'}),
        readFieldAccess:(row,field)=>rows.includes(row)&&allowed(row['id'],field)?'visible':'invisible',
        addActionState:()=> 'hidden',editActionState:()=> 'hidden',deleteActionState:()=> 'hidden',createChildActionState:()=> 'hidden',viewActionState:()=> 'enabled'}
    }},{resource})
  }
  /** 生成结果仍是草稿；原主DataView负责取消及之后的设计保存。 */
  async refresh():Promise<void>{
    if([RequestState.Preparing,RequestState.Loading].includes(this.view.requestState))throw new Error('编码示例正在刷新')
    const {plan,assertCurrent}=capturePreview(this.options.dataSet)
    await this.view.refresh();if(this.view.loadingError)throw this.view.loadingError
    assertCurrent()
    const current=getCodeExamplePlan(this.options.dataSet)
    if(current.signature!==plan.signature||current.previous!==plan.previous)throw new Error('编码示例输入或草稿已改变，请重新刷新')
    const row=this.view.rows[0],main=this.options.dataSet.getView('Base_CodeDesign')
    if(!main||this.view.rows.length!==1||row?.['id']!==plan.id||typeof row['value']!=='string'||this.view.fieldAccess(row,'value').read!=='visible')throw new Error('编码示例结果不可读')
    main.updateEditingValue(plan.id,'CodeExample',row['value'])
  }
}
