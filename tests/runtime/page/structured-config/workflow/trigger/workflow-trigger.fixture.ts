import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {workflowCreationBindings} from '@/platform-adapters/resources/structured-config/workflow-definition/creation'
import type {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {WORKFLOW,topicModels,topicTexts} from '../../catalog/formal-topic.fixture'

/** 两类触发编辑均装配目录全部 owner，仅读目录和编辑草稿时不取领码身份或规则。 */
export function assembleTriggerCatalog(http:ApiBackend){
  const readScope=()=>({token:'scope',headers:{'X-AppId':'APP'}})
  const runtime=new DataSpaceRuntimeApi({http,readScope})
  const unexpected=():never=>{throw Error('触发条件编辑不能进入领码')}
  const commandBindings=workflowCreationBindings({http,readScope,applicationId:'APP',scenarioId:WORKFLOW,
    assertCurrent:()=>{},reader:{runtime,readActor:unexpected,design:{readSpaceDefinition:unexpected,readTableModel:unexpected}}})
  if(!commandBindings)throw Error('工作流目录应提供领码命令')
  return new LowcodeDataSpaceAssembler(runtime,http).assemble({
    config:new ScenarioViewConfig(WORKFLOW,topicTexts[WORKFLOW]!),space:{dataSpaceId:WORKFLOW,name:'工作流目录'},
    models:topicModels(WORKFLOW),relations:[],commandBindings
  }).dataSet
}
