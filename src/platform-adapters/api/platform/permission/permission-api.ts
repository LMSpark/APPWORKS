/**
 * @module app:platform-adapters/api/platform/permission/permission-api
 * 职责：分别装配权限设计维护与运行读取入口。
 * 边界：可维护规则不代表当前人获准操作受管数据。
 * AI用途：区分授权配置查询与本次业务能力读取。
 */
/**
 * 权限根门面：按 design / runtime 分离入口，禁止跨态混用。
 * design 读功能标签/数据对象策略/对象授权并 prepare 设计变更命令；runtime 读当前用户功能权限。
 */
import type { HttpClientBase } from '@spark-appworks/spark-utils'

import { PermissionDesignApi } from './design/permission-design-api.js'
import { PermissionRuntimeApi } from './runtime/permission-runtime-api.js'

/** 权限 API 聚合根；{@link design} 与 {@link runtime} 各自持有独立 HTTP 客户端实例。 */
export class PermissionApi {
  /** 提供元数据设计所需的服务能力。 */
  public readonly design: PermissionDesignApi
  /** 将服务合同装配到数据表的运行能力。 */
  public readonly runtime: PermissionRuntimeApi

  /** 用同一宿主传输装配彼此独立的设计与运行入口。 */
  public constructor(http: HttpClientBase) {
    this.design = new PermissionDesignApi(http)
    this.runtime = new PermissionRuntimeApi(http)
  }
}
