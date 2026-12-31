import {expect, it} from 'vitest'
import type {AppAuthReviewDecision, AppAuthWriteStatus} from '@/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model'

const approvedDecision: AppAuthReviewDecision = 'approve'
const approvedStatus: AppAuthWriteStatus = 'APPROVED'
// @ts-expect-error 初始化阶段状态不是审核命令
const invalidDecision: AppAuthReviewDecision = 'INITIALIZING'
// @ts-expect-error 初始化阶段状态不是前端审核写入状态
const invalidStatus: AppAuthWriteStatus = 'INITIALIZING'

it('审核命令与服务写入状态保持分离', () => {
  expect({approvedDecision, approvedStatus, invalidDecision, invalidStatus}).toMatchObject({
    approvedDecision: 'approve', approvedStatus: 'APPROVED', invalidDecision: 'INITIALIZING', invalidStatus: 'INITIALIZING',
  })
})
