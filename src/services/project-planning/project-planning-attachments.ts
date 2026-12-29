/**
 * @module app:services/project-planning-attachments
 * 职责：把本人 DOCX 资料的登记和原件核对限制在当前蓝图租约。
 * 边界：AI 文件 ID 不写入项目附件引用。没有绑定回执时不更改需求和发布输入。
 * AI用途：从原会话核实个人资料的传输、登记、独立回读和失败恢复。
 */
import {createPlanningFileResource,type PlanningFilePhase} from '@/platform-adapters/resources/shared/planning-file-resource'
import type {BlueprintOwnerSession} from '@/services/project/blueprint-owner-session'

/** 区分再次读取原件和首次登记。空 ID 仍走只读分支并明确报错。 */
type Material = Readonly<{
  /** 当前选择的 DOCX，空件不进入登记。 */
  file: File
  /** 已登记文件的 ID，存在时禁止上传。 */
  existingId?: string
  /** 工作台正在编辑的目标项目，独立于实际请求执行域。 */
  projectId: string
  /** 拥有原蓝图视图的会话，切换租约后失效。 */
  session: BlueprintOwnerSession
  /** 项目、需求修订及本次操作仍然一致时返回真。 */
  current: (phase:PlanningFilePhase)=>boolean
}>

/** 原文件和服务回执均留在资源持有者内，视图只显示当前操作的状态。 */
export function preparePlanningDocument(input: Material) {
  const {file,session,projectId} = input
  if (!file.name.toLowerCase().endsWith('.docx') || file.size === 0) throw Error('请选择非空的 .docx 策划文档')
  const lease = session.lease
  if (lease?.blueprint.projectId !== projectId) throw Error('没有原应用的正式蓝图视图')
  const assertCurrent = (phase:PlanningFilePhase) => {
    session.assertCurrent(lease)
    if (!input.current(phase) || lease.blueprint.projectId !== projectId) throw Error('项目或需求已变化，请重新核对')
  }
  return createPlanningFileResource({
    file,original:lease.blueprint.dataSet,executionProjectId:lease.executionProjectId,assertCurrent,
    ...(input.existingId === undefined ? {} : {existingId:input.existingId}),
  })
}
