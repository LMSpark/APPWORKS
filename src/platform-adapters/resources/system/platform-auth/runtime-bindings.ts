/**
 * @module app:lowcode/resources/system/platform-auth/runtime-bindings
 * 职责：为登录公开场景绑定企业目录投影与登录、注册、注册租户、发送验证码命令。
 * AI用途：核对公开登录的企业目录和四个命令是否共用本次装配的唯一场景实例。
 * 边界：核对表键、资源身份及视图归属，执行全部交给 PlatformAuthResource；不创建表、草稿或页面 owner。
 */
import { PlatformAuthResource } from '@/platform-adapters/api'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceAssemblerInput} from '../../../data-space/assembler'

/** 本次公开配置、认证资源及宿主提供的实例有效性检查。 */
type Input = Readonly<{
  /** 装配当前资源及其视图时使用的配置。 */
  config: ScenarioViewConfig;
  /** 本次执行所绑定的正式资源。 */
  resource: PlatformAuthResource;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>
type CommandKey = 'login' | 'userRegistration' | 'enterpriseRegistration' | 'verificationCode'

const catalogTable = 'EnterpriseCatalog'
const commandTables: Readonly<Record<string, CommandKey>> = Object.freeze({
  LoginRequest: 'login',
  UserRegistrationRequest: 'userRegistration',
  EnterpriseRegistrationRequest: 'enterpriseRegistration',
  VerificationCodeRequest: 'verificationCode',
})

/** 配置须恰好声明上述五张表且资源身份一致；工厂执行时再核视图仍属本次场景实例。 */
export function createPlatformAuthBindings(input: Input): Required<Pick<LowcodeDataSpaceAssemblerInput, 'commandBindings' | 'projectionBindings'>> {
  const {config, resource, assertCurrent} = input
  const tables = config.toJSON()['tables']
  const declared = isRecord(tables) ? tables : {}
  const expected = [catalogTable, ...Object.keys(commandTables)]
  const sameTables = Object.keys(declared).length === expected.length && expected.every(name => Object.hasOwn(declared, name))
  const identity = (name: string, resourceType: string, resourceId: string): boolean => {
    const table = declared[name]
    return isRecord(table) && table['resourceType'] === resourceType && table['resourceId'] === resourceId && table['modelBinding'] === undefined
  }
  if (!sameTables || !identity(catalogTable, 'logical-view', PlatformAuthResource.resources.enterpriseCatalog)
    || Object.entries(commandTables).some(([name, key]) => !identity(name, 'command', PlatformAuthResource.resources[key]))) {
    throw new Error('PLATFORM_AUTH_BINDING: 登录场景的表或资源身份不符')
  }
  let instance: DataSet | undefined
  const own = (view: DataView, tableName: string): DataView => {
    assertCurrent()
    if (view.destroyed) throw new Error('PLATFORM_AUTH_BINDING: 登录场景视图已释放')
    const dataSet = view.dataSet
    const table = view.dataTable
    if (!dataSet || dataSet.destroyed || dataSet.scenarioId !== config.scenarioId
      || (instance !== undefined && instance !== dataSet) || dataSet.getView(tableName, 'default') !== view
      || view.viewId !== 'default' || table?.tableName !== tableName || table.modelBinding
      || table.resourceType === undefined || table.resourceId === undefined || !identity(tableName, table.resourceType, table.resourceId)) {
      throw new Error(`PLATFORM_AUTH_BINDING: ${tableName} 视图不属于本次登录场景`)
    }
    instance = dataSet
    return view
  }
  return {
    projectionBindings: {[catalogTable]: view => resource.enterpriseCatalog(own(view, catalogTable))},
    commandBindings: Object.fromEntries(Object.entries(commandTables).map(([name, key]) => [PlatformAuthResource.resources[key], (view: DataView) => resource[key](own(view, name))])),
  }
}
