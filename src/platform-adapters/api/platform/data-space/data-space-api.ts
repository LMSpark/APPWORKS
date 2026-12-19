/**
 * @module app:platform-adapters/api/platform/data-space/data-space-api
 * 职责：将场景元数据设计能力与模型运行能力装配到同一服务入口。
 * 边界：设计命令的准备和正式业务数据执行分别受各自合同约束。
 * AI用途：选择场景设计读取或视图运行所需的适配能力。
 */
/**
 * 数据空间根门面：按 design / runtime 分离入口，禁止跨态混用。
 * design 读设计态元数据并 prepare 设计变更命令；runtime 读业务数据并 prepare 运行变更命令。
 */
import { DataSpaceDesignApi } from './design/data-space-design-api.js'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'

/** 数据空间根门面共享的运行 owner 配置；design 复用其中的请求 scope 与查询保存能力。 */
type DataSpaceApiOptions = ConstructorParameters<typeof DataSpaceRuntimeApi>[0]

/** 数据空间 API 聚合根；设计合同读取与业务查询共享 HTTP、请求范围和实际查询 owner。 */
export class DataSpaceApi {
  /** 提供元数据设计所需的服务能力。 */
  public readonly design: DataSpaceDesignApi
  /** 将服务合同装配到数据表的运行能力。 */
  public readonly runtime: DataSpaceRuntimeApi

  /** 以同一宿主依赖分别装配设计元数据和运行查询能力。 */
  public constructor(options: DataSpaceApiOptions) {
    this.runtime = new DataSpaceRuntimeApi(options)
    this.design = new DataSpaceDesignApi({ ...options, runtime: this.runtime })
  }
}
