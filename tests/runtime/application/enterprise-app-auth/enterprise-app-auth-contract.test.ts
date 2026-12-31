import {expect, expectTypeOf, it} from 'vitest'
import type {DataSetSaveChangesViewResult} from '@spark-appworks/spark-data'
import type {AppAuthReceiptVerification, AppAuthReviewDecision, AppAuthWriteStatus, ConfirmedAppAuthDecision} from '@/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model'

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

it('原决定必带申请时间的核对结果，确认应用必带只读分项', () => {
  type Applied = Extract<AppAuthReceiptVerification, {state: 'applied'}>
  expectTypeOf<Pick<ConfirmedAppAuthDecision, 'requestedAt'>>()
    .toEqualTypeOf<Readonly<{requestedAt: string | null}>>()
  expectTypeOf<Applied['receipt']>().toEqualTypeOf<Readonly<DataSetSaveChangesViewResult>>()
  expectTypeOf<{state: 'applied'; id: string}>().not.toExtend<AppAuthReceiptVerification>()
})
