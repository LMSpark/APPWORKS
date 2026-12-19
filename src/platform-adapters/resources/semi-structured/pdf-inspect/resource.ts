/**
 * @module app:lowcode/resources/semi-structured/pdf-inspect/resource
 * 职责：按导航场景和预期应用加载 PDF 核验配置目录。
 * 边界：目录仅提供正式场景，文件上传与任务初始化由各自命令办理。
 * AI用途：进入配置列表前核对场景与应用，避免切域后沿用旧目录。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {lowcodeApi} from '../../../lowcode-http'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'
import {PDF_INSPECTION_SCENARIO_ID} from './runtime-bindings'
import {APPLICATION_CATALOG_PROJECT_ID} from '@/platform-adapters/application-access/application-scope'

/** PDF 核验的静态目录入口，按场景和应用装配配置数据集，无需创建实例。 */
export class LowcodePdfInspect {
  /** 目录入口引用的导航场景标识。 */
  static readonly navigationScenarioId = PDF_INSPECTION_SCENARIO_ID
  /** 装配资源目录时使用的正式模型名。 */
  static readonly catalogMetaName = 'Base_FileInspectConfig'

  /** 按当前执行域装载可读取的资源目录。 */
  static async loadCatalog(scenarioId: string, expectedProjectId?: string): Promise<DataSet> {
    if (scenarioId !== this.navigationScenarioId) throw new Error('PDF目录场景身份不匹配')
    const projectId = expectedProjectId === APPLICATION_CATALOG_PROJECT_ID
      ? APPLICATION_CATALOG_PROJECT_ID : lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    if (expectedProjectId !== undefined && expectedProjectId !== projectId) throw new Error('PDF目录导航与当前执行应用不一致')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }

  /** 按目标目录项装配编辑工作区。 */
  static async loadEditor(scenarioId: string, expectedProjectId?: string): Promise<DataSet> {
    if (expectedProjectId === APPLICATION_CATALOG_PROJECT_ID) throw new Error('请进入已授权应用后设计 PDF 规则')
    return this.loadCatalog(scenarioId, expectedProjectId)
  }
}
