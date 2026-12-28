/**
 * @module app:lowcode/resources/semi-structured/excel-import/resource
 * 职责：装配 Excel 方案目录、设计和表来源场景，登记节点与转换规则保存校验。
 * 边界：设计目标由本次页面输入约束，物理来源按需加载。
 * AI用途：为设计页选择正式场景，并让不同视图共用模型保存约束。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {APPLICATION_CATALOG_PROJECT_ID} from '@/platform-adapters/application-access/application-scope'
import {lowcodeApi} from '../../../lowcode-http'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'
import {validateExcelTransformRule, validateSingleExportLayout} from '@spark-appworks/spark-batch'
import {excelHistoryScenario} from '../../shared/record-sources'
import {excelMappingRule} from './mapping-references'
import {createExcelTransformReferences} from './transform/references'
import {createExcelSortReferences,validateExcelSort} from './transform/sort-fields'
import {createExcelLayoutReferences,createExcelLayoutDeleteReferences} from './layout/references'
import type {PageRuntime} from '@spark-appworks/spark-project-model'

/** Excel 设计的静态入口，按应用装配目录、设计模型及引用来源，无需创建实例。 */
export class LowcodeExcelImport {
  /** 目录入口引用的导航场景标识。 */
  static readonly navigationScenarioId = excelHistoryScenario
  /** 装配资源目录时使用的正式模型名。 */
  static readonly catalogMetaName = 'Base_Import_solution'
  /** 承载配置设计数据的场景身份。 */
  static readonly designScenarioId = '0F93B82141CF40852021D704B0E30BF4'
  /** 原PageRuntime按需装配的正式表来源空间，不创建独立选择器数据链。 */
  static readonly referenceScenarioId = '34BDBE645F461A3D83282A941D6037F4'

  /** Captures or checks the active application for a single design session. */
  static designProject(expectedProjectId?:string):string {
    const projectId=lowcodeApi.readRequestScope().headers['X-AppId']
    if(!projectId||projectId===APPLICATION_CATALOG_PROJECT_ID)throw new Error('请先选择执行应用')
    if(expectedProjectId!==undefined&&expectedProjectId!==projectId)throw new Error('Excel设计导航与当前执行应用不一致')
    return projectId
  }

  /** 按本次执行应用装配正式方案目录，身份不匹配时拒绝，不使用备用目录。 */
  static async loadCatalog(scenarioId: string, expectedProjectId?: string): Promise<DataSet> {
    if (scenarioId !== this.navigationScenarioId) throw new Error('Excel目录场景身份不匹配')
    const projectId = expectedProjectId === APPLICATION_CATALOG_PROJECT_ID
      ? APPLICATION_CATALOG_PROJECT_ID : lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    if (expectedProjectId !== undefined && expectedProjectId !== projectId) throw new Error('Excel目录导航与当前执行应用不一致')
    return loadLowcodeRuntimeScenario({projectId, scenarioId})
  }

  /** 装配正式Excel配置场景；目标方案由本次PageRuntime输入统一限制。 */
  static async loadEditor(scenarioId: string, getPage?:()=>PageRuntime): Promise<DataSet> {
    if (scenarioId !== this.designScenarioId) throw new Error('Excel设计场景身份不匹配')
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return this.bindEditorModelRules(await loadLowcodeRuntimeScenario({projectId, scenarioId}),getPage)
  }

  /** 在正式规则模型注册结构及异步引用约束，所有命名视图与直接DataSet保存复用；物理来源仅按原宿主需要加载。 */
  static bindEditorModelRules(dataSet: DataSet, getPage?:()=>PageRuntime): DataSet {
    const table = dataSet.getView('Base_Import_Transform_Rule')?.dataTable
    if (dataSet.scenarioId !== this.designScenarioId || table?.modelBinding?.modelName !== 'Base_Import_Transform_Rule'
      || table.modelBinding.modelId !== 'b3ca28c2-432c-4374-ac20-bb98a85c2098') throw new Error('Excel转换规则缺少正式模型身份')
    table.setQuerySaveRule({groups:[{fields: ['rule_type', 'source_field', 'target_field', 'sort_order', 'enabled', 'on_error', 'condition_json', 'config_json'], validate: validateExcelTransformRule,
      references:createExcelTransformReferences({dataSet,...(getPage===undefined?{}:{getPage})})}]})
    const mappings=dataSet.tables['Base_ImportData_Field']
    if(mappings){
      if(mappings.modelBinding?.modelName!=='Base_ImportData_Field')throw Error('Excel字段映射模型身份不符')
      mappings.setQuerySaveRule({groups:[excelMappingRule(dataSet,getPage)]})
    }
    const nodes=dataSet.getView('Base_ImportData_Config')?.dataTable
    if(!nodes)throw Error('Excel排序缺少原节点模型')
    nodes.setQuerySaveRule({groups:[{fields:['sorted'],validate:validateExcelSort,
      references:createExcelSortReferences({dataSet,...(getPage===undefined?{}:{getPage})})},
      {fields:['sheet_layout_json'],validate:input=>validateSingleExportLayout(input.values['sheet_layout_json']),references:createExcelLayoutReferences({dataSet,...(getPage===undefined?{}:{getPage})})},
      {fields:['pid'],validate:()=>undefined,references:createExcelLayoutDeleteReferences({dataSet,...(getPage===undefined?{}:{getPage})})}]})
    return dataSet
  }

  /** 目标表弹窗首次打开时复用正式来源配置及级联，不读取来源业务数据。 */
  static async loadReferenceSources(): Promise<DataSet> {
    const projectId = lowcodeApi.readRequestScope().headers['X-AppId']
    if (!projectId) throw new Error('请先选择执行应用')
    return loadLowcodeRuntimeScenario({projectId, scenarioId: this.referenceScenarioId})
  }
}
