/** 小程序工作 Plan 与模型查询共用的正式模型和字段样本。 */
export function miniappWorkingModels<T extends object>(planModel: T, catalogFields: string[]) {
  const miniappScenario = '547CB8AD9613D81428C2280A8FC22819'
  const definitions = [
    {id:'29391cd6-5164-439d-95a0-e28af992853f', model:'base_channel_miniapp_template_application',
      fields:['id','channel_account_id','status','user_version','deployment_id']},
    {id:'37f50083-7d99-4db4-b93d-a2137fc016df', model:'Base_AppSystemList', fields:['rowid','AppName']},
    {id:'42c4bc92-cf0d-461e-a8fc-c32bcff7810a', model:'base_channel_account_application',
      fields:['id','channel_account_id','usage_code','status']},
    {id:'5fd93d86-2d6e-4d21-af30-55ebabaf7ae3', model:'base_channel_miniapp_deployment',
      fields:['id','channel_account_id','status','user_version','provider']},
    {id:'9cc27e89-e1cf-492b-b5db-2a93a68c9611', model:'base_enterprise_channel_account',
      fields:['id','provider','account_type','nick_name','authorizer_appid','authorization_status','enabled']},
    {id:'a8d2e26a-8f73-46f3-a36a-45b5f6b50adf', model:'base_channel_miniapp_template', fields:catalogFields},
  ]
  const models = definitions.map(({id,model}) => ({...planModel,id,name:model,metaName:model}))
  const modelFields = definitions.flatMap(({id,fields}) => fields.map((name,order) => ({
    id:`${id}:${name}`,dataModelId:id,name,asName:'',fieldType:name==='id'?'bigint':'string',
    isPKey:order===0,isOutput:true,order,orderType:'',group:0,type:'dataModel',description:'',
  })))
  return {miniappScenario, models, modelFields}
}
