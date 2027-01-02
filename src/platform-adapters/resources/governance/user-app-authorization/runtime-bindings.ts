/**
 * @module app:resources/governance/user-app-authorization/runtime-bindings
 * 职责：为人员管理导航场景装配只读权限菜单投影。
 * 边界：只绑定声明的 PermissionMenus 表，查询参数只来自本次视图上下文。
 * AI用途：核对人员应用权限页是否消费正式 withPermissions 资源。
 */
import type {DataSpaceRequestScope, DataView} from '@spark-appworks/spark-data'
import type {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceAssemblerInput} from '../../../data-space/assembler'
import {permissionMenusResource, readPermissionMenuRows, readPermissionMenusQuery} from './permission-menus-resource'

const scenarioId = '1B7FD70E326717B8E4B611D0431FFCBA'
const tableName = 'PermissionMenus'
const navModel = {modelId: '1B7FD70E326717B8E4B611D0431FFCBAp001', modelName: 'view_topnav_user_role'} as const

/** 人员导航场景装配所需的传输与执行域。 */
type Input = Readonly<{
  /** 本次场景声明。 */
  config: ScenarioViewConfig
  /** 正式 HTTP 传输。 */
  http: HttpClientBase
  /** 派发前读取当前请求作用域。 */
  readScope(): DataSpaceRequestScope
  /** 原场景失效时抛错。 */
  assertCurrent(): void
}>

/** 仅在人员管理导航场景登记权限菜单投影。 */
export function createUserAppAuthorizationBindings(input: Input): Pick<LowcodeDataSpaceAssemblerInput, 'projectionBindings'> {
  if (input.config.scenarioId !== scenarioId) return {}
  input.assertCurrent()
  const tables = input.config.toJSON()['tables']
  if (!isRecord(tables)) throw new Error('USER_APP_AUTH_BINDING: 缺少人员导航场景定义')
  const nav = tables['view_topnav_user_role']
  const binding = isRecord(nav) ? nav['modelBinding'] : undefined
  if (!isRecord(binding) || binding['modelId'] !== navModel.modelId || binding['modelName'] !== navModel.modelName) {
    throw new Error('USER_APP_AUTH_BINDING: 人员导航视图正式身份不符')
  }
  const menus = tables[tableName]
  if (!isRecord(menus) || menus['resourceType'] !== permissionMenusResource.resourceType
    || menus['resourceId'] !== permissionMenusResource.resourceId) {
    throw new Error('USER_APP_AUTH_BINDING: 权限菜单资源身份不符')
  }
  return {
    projectionBindings: {
      [tableName]: (view: DataView) => {
        input.assertCurrent()
        const dataSet = view.dataSet
        if (dataSet?.scenarioId !== scenarioId || view.viewId !== 'default' || view.dataTable?.tableName !== tableName) {
          throw new Error('USER_APP_AUTH_BINDING: 权限菜单缺少同实例正式来源')
        }
        return {
          resource: permissionMenusResource,
          guard: input.assertCurrent,
          derivedQueries: 'bound-view-only',
          loadRows: async () => {
            const query = readPermissionMenusQuery(view)
            if (!query.sysId || !query.userId) return []
            return readPermissionMenuRows({
              sysId: query.sysId, userId: query.userId, http: input.http,
              readScope: input.readScope, assertCurrent: input.assertCurrent,
            })
          },
        }
      },
    },
  }
}
