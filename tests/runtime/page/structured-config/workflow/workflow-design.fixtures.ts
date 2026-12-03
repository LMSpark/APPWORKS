import {afterEach, beforeEach, expect, vi} from 'vitest'
import {flushPromises, mount, config, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {FieldText, FieldSelect, RendererButton, RendererGraph, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import WorkflowDesign from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue'
import WorkflowDesignNodePanel from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/node-panel/workflow-design-node-panel.vue'
import WorkflowDesignEdgePanel from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/edge-panel/workflow-design-edge-panel.vue'
import {ApiBackend} from '../../api-provider/api-provider.fixture'

/** Shape of the per-file hoisted mock state; each test file re-declares the state with vi.hoisted because vi.mock factories cannot be shared across modules. */
export type WorkflowDesignMockState = {http: ApiBackend, runtime: DataSpaceRuntimeApi, dirty: Array<{isDirty: boolean}>, layoutText: string | null, uploads: string[], denyLayout: boolean, loseLayoutReceipt: boolean, scopeToken: string}

/** Registers the shared beforeEach/afterEach for the calling test file and returns the page opener bound to its own mock state. */
export function createWorkflowDesignHarness(state: WorkflowDesignMockState) {
const wrappers:VueWrapper[]=[],original={...config.global.stubs}
beforeEach(()=>{
 state.dirty=[];state.layoutText=null;state.uploads=[];state.denyLayout=false;state.loseLayoutReceipt=false;state.scopeToken='scope';state.http=new ApiBackend();state.http.records={Base_WorkflowDefinition:[{rowid:'W1',name:'当前流程'}],Base_WorkflowNodeDefinition:[{rowid:'N1',workflow_id:'W1',name:'查询订单',position_type:1,node_type:'query',node_config:'M1',dataOperateModId:''},{rowid:'N2',workflow_id:'W2',name:'其他节点'}],Base_WorkflowConnectors:[{rowid:'E1',workflow_id:'W1',sourceID:'N1',targetID:'N1',name:'原连线'}],Base_DataModel:[{rowid:'M1',dataSetId:'W1',Name:'订单模型',MetaName:'Orders'},{rowid:'M2',dataSetId:'W1',Name:'目标模型',MetaName:'Targets'},{rowid:'M3',dataSetId:'W2',Name:'其他流程模型'}],Base_DataModel_Field:[{rowid:'F1',dataSetId:'W1',dataModelId:'M1',Name:'code',description:'原字段说明'},{rowid:'F2',dataSetId:'W1',dataModelId:'M2',Name:'target'}],Base_DataModel_Relation:[{rowid:'R1',dataSetId:'W1',parentModId:'M1',childModId:'M2',description:'模型关系'}]}
 state.runtime=new DataSpaceRuntimeApi({http:state.http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})});registerAllRenderers();const stubs={...original};for(const key of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])Reflect.deleteProperty(stubs,key);config.global.stubs={...stubs,RendererGraph:true,JsonTreeEditor:true}
})
afterEach(()=>{wrappers.splice(0).forEach(w=>w.unmount());config.global.stubs=original})
async function open(workflowId='W1'){
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/design',component:WorkflowDesign,meta:{blueprintScenarioId:'5E9676B1E38860B023921F48FB4370DE'}},{path:'/other',component:{template:'<div>other</div>'}}]})
 await router.push({path:'/design',query:{workflowId}});await router.isReady()
 const wrapper=mount(defineComponent({setup:()=>()=>h(RouterView)}),{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}});wrappers.push(wrapper);await flushPromises()
 const click=async(label:string)=>{const b=wrapper.findAll('button').find(b=>b.text()===label)??wrapper.findAllComponents(RendererButton).find(b=>b.props('label')===label)?.find('button');expect(b,label).toBeDefined();await b!.trigger('click');await flushPromises()}
 const createNode=async(kind:string,name='新节点')=>{
  await click('新增节点')
  const type=wrapper.findAllComponents(FieldSelect).find(field=>field.props('field')==='node_type')!
  expect(type).toBeDefined();type.getComponent({name:'ElSelect'}).vm.$emit('update:modelValue',kind);await flushPromises()
  const title=wrapper.findAllComponents(FieldText).find(field=>field.props('label')==='节点名称')!
  await title.get('input').setValue(name);await flushPromises()
 }
  const text=()=>[wrapper.text(),...wrapper.findAllComponents(WorkflowDesignNodePanel).map(panel=>panel.text()),...wrapper.findAllComponents(WorkflowDesignEdgePanel).map(panel=>panel.text())].join('')
 const inputs=()=>[...wrapper.findAll('input'),...wrapper.findAllComponents(WorkflowDesignNodePanel).flatMap(panel=>panel.findAll('input')),...wrapper.findAllComponents(WorkflowDesignEdgePanel).flatMap(panel=>panel.findAll('input'))]
 const buttons=()=>[...wrapper.findAll('button'),...wrapper.findAllComponents(WorkflowDesignNodePanel).flatMap(panel=>panel.findAll('button')),...wrapper.findAllComponents(WorkflowDesignEdgePanel).flatMap(panel=>panel.findAll('button'))]
 return {wrapper,router,click,createNode,text,inputs,buttons}
}
return {open}
}
export class ExecutionBackend extends ApiBackend{
 readonly executions:RequestConfig[]=[]
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url!=='/api/Workflow/runSingleNodeTest'&&request.url!=='/api/Workflow/runWorkflowTest')return super.executeRequest(request)
  this.executions.push(request)
  return {data:{Code:200,Result:{workflowId:'W1',nodeId:'N1',status:'SUCCESS',count:1,output:[{value:0}]}},status:200,statusText:'OK',headers:{}}
 }
}
