/**
 * @module app:views/features/governance/user-app-authorization/ui/user-app-authorization-host
 * 职责：在人员导航场景和默认权限字典上读取只读应用权限。
 * 边界：只消费本次实例的正式视图；缺身份不派发查询。
 * AI用途：跟踪权限菜单查询范围、字典标签和树投影。
 */
import {RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {
  buildUserAppAuthTree, flattenUserAppAuthTree, type UserAppAuthLabelOption, type UserAppAuthTreeNode,
} from '../model/user-app-authorization-model'

const NAV_SCENARIO_ID = '1B7FD70E326717B8E4B611D0431FFCBA'
const LABEL_SCENARIO_ID = '4119F3A7046AA680AF67BBF02094EDE8'

function text(row: Readonly<DataRow> | undefined, field: string): string {
  const value = row?.[field]
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

async function readView(view: DataView, title: string): Promise<void> {
  if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing) {
    throw new Error(`${title}仍在读取，不能改写本次查询`)
  }
  const result = await view.requestRefresh({defer: false})
  if (!result.success || result.refreshStatus !== 'read') {
    throw view.loadingError ?? new Error(typeof result.message === 'string' && result.message ? result.message : `${title}查询未完成`)
  }
}

/** 一次用户应用权限查看持有的原查询。 */
export class UserAppAuthorizationHost {
  readonly navScenarioId = NAV_SCENARIO_ID
  readonly labelScenarioId = LABEL_SCENARIO_ID
  readonly #runtime: PageRuntime

  constructor(runtime: PageRuntime) {
    if (!runtime.getDataSet(NAV_SCENARIO_ID) || !runtime.getDataSet(LABEL_SCENARIO_ID)) {
      throw new Error('用户应用权限缺少正式场景')
    }
    this.#runtime = runtime
  }

  view(modelName: string, viewId = 'default', scenarioId = NAV_SCENARIO_ID): DataView {
    const view = this.#runtime.resolveView(`${scenarioId}@${modelName}@${viewId}`)
    if (!view) throw new Error(`用户应用权限缺少正式视图 ${modelName}@${viewId}`)
    return view
  }

  labels(): UserAppAuthLabelOption[] {
    return this.view('defaultRole', 'default', LABEL_SCENARIO_ID).rows.flatMap(row => {
      const value = text(row, 'val')
      const label = text(row, 'txt')
      return value && label ? [{value, label}] : []
    })
  }

  tree(): UserAppAuthTreeNode[] {
    return flattenUserAppAuthTree(buildUserAppAuthTree(this.view('PermissionMenus').rows, this.labels()))
  }

  apps(userId: string): Array<Readonly<{sysId: string; appName: string; userName: string}>> {
    const seen = new Set<string>()
    return this.view('view_topnav_user_role').rows.flatMap(row => {
      if (text(row, 'userid') !== userId) return []
      const sysId = text(row, 'masterId')
      if (!sysId || seen.has(sysId)) return []
      seen.add(sysId)
      return [{sysId, appName: text(row, 'FunName') || sysId, userName: text(row, 'UserName')}]
    })
  }

  async loadLabels(): Promise<void> {
    await readView(this.view('defaultRole', 'default', LABEL_SCENARIO_ID), '默认权限字典')
  }

  async loadApps(userId: string): Promise<void> {
    const view = this.view('view_topnav_user_role')
    if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing) {
      throw new Error('人员应用列表仍在读取，不能改写本次查询')
    }
    view.queryContext = {...view.queryContext, userId}
    await readView(view, '人员应用列表')
  }

  async loadMenus(input: Readonly<{sysId: string; userId: string}>): Promise<void> {
    await this.loadLabels()
    const view = this.view('PermissionMenus')
    if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing) {
      throw new Error('权限菜单仍在读取，不能改写本次查询')
    }
    view.queryContext = {...view.queryContext, sysId: input.sysId, userId: input.userId}
    await readView(view, '权限菜单')
  }
}
