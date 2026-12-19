/**
 * @module app:platform-adapters/api/platform/permission/runtime/permission-runtime-api
 * 职责：读取平台返回的运行权限信息。
 * 边界：不在此处维护授权配置或提交业务行，业务写入仍经原视图执行。
 * AI用途：定位当前运行域所消费的权限读取入口。
 */
/**
 * 权限运行态只读 API：按 formKey 读取当前用户功能权限与资源级 allowAdd。
 * 与 design 入口分离；本模块不提供 mutation，运行态写回走数据空间 runtime。
 */
import type { HttpClientBase } from '@spark-appworks/spark-utils'

import { LowcodeApiError } from '../../../core/lowcode-api-error.js'
import { LowcodeClient } from '../../../core/lowcode-client.js'
import {
  isPermissionRecord,
  permissionList,
  requiredPermissionText,
} from '../permission-wire.js'

/** 运行态功能权限快照；childFun 与 allowAdd 来自 GetFormUserFunction。 */
export type PermissionRuntimeSnapshot = Readonly<{
  /** 定位当前授权或运行快照所属的表单。 */
  formKey: string
  /** 服务确认当前人可用的功能标签。 */
  authorizedFeatureTags: readonly string[]
  /** 按资源区分的本次新增许可。 */
  allowAddByResource: Readonly<Record<string, boolean>>
}>

function allowAddByResource(value: unknown): Readonly<Record<string, boolean>> {
  if (value === undefined || value === null) return {}
  if (!isPermissionRecord(value)) throw new LowcodeApiError(0, '功能权限 allowAdd 不是对象')
  const result: Record<string, boolean> = {}
  for (const [resource, allowed] of Object.entries(value)) {
    if (typeof allowed !== 'boolean') {
      throw new LowcodeApiError(0, `功能权限 allowAdd.${resource} 不是布尔值`)
    }
    result[resource] = allowed
  }
  return result
}

/** 权限运行态门面；只读查询，不涉及设计表写入。 */
export class PermissionRuntimeApi {
  private readonly client: LowcodeClient

  /** 注入当前会话下读取运行权限所需的客户端。 */
  public constructor(http: HttpClientBase) {
    this.client = new LowcodeClient(http)
  }

  /** 按参数字段从原行取得输入值。 */
  public async read(formKey: string): Promise<PermissionRuntimeSnapshot> {
    const normalizedFormKey = requiredPermissionText(formKey, 'formKey')
    const result = await this.client.requestResult({
      path: '/api/Function/GetFormUserFunction',
      method: 'GET',
      headers: { 'x-FormKey': normalizedFormKey },
    })
    if (!isPermissionRecord(result)) throw new LowcodeApiError(0, '功能权限响应不是对象')
    return {
      formKey: normalizedFormKey,
      authorizedFeatureTags: permissionList(result['childFun']),
      allowAddByResource: allowAddByResource(result['allowAdd']),
    }
  }
}
