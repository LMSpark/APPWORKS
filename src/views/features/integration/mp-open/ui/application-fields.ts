/**
 * @module app:views/features/integration/mp-open/ui/application-fields
 * 职责：声明小程序申请的正式场景和目录、详情展示字段。
 * 边界：字段标题用于显示，查询资格和业务状态来自原视图。
 * AI用途：按目录与详情分别选用字段，部署关联使用正式引用。
 */

export const applicationPageScope = {
  scenarioId: 'B9EB9A416B3AFC711E3787399368D247',
  modelName: 'base_channel_miniapp_template_application',
  workingPlanRoute: '/features/integration/mp-open/ui/application-page',
} as const

export const listFields = {
  id: '申请编号',
  authorizer_appid: 'AppId',
  user_version: '版本号',
  user_desc: '版本说明',
  status: '状态',
  created_at: '提交时间',
  review_note: '审批意见',
} as const

export const detailFields = {
  ...listFields,
  api_base_url: 'API 地址',
  external_template_id: '外部模板 ID',
  deployment_id: '部署 ID',
  reviewed_at: '审批时间',
  reviewed_by: '审批人',
} as const
