import { createTestPageRuntime } from '../../support/helpers/create-test-page-runtime'
import { vi } from 'vitest'
import { DataSpaceQueryContext, DataSpaceQueryTable, SparkData, type DataRow } from '@spark-appworks/spark-data'
import type { PageDialogOptions, PageDialogResult, PageServiceCapability } from '@spark-appworks/spark-component'
import type { ActionExecutionContext } from '../../../packages/spark-component/src/page/actions/action-types'

export function createPageService(overrides: Partial<PageServiceCapability> = {}): PageServiceCapability {
  return {
    copyText: vi.fn(async () => {}),
    showMessage: vi.fn(),
    showConfirm: vi.fn(async () => true),
    showPrompt: vi.fn(async () => null),
    showAlert: vi.fn(async () => {}),
    showLoading: vi.fn(),
    showDialog: vi.fn(async (_options: PageDialogOptions): Promise<PageDialogResult> => 'close'),
    navigate: vi.fn(),
    selectEntities: vi.fn(async () => []),
    browseFiles: vi.fn(async () => []),
    downloadFile: vi.fn(async () => {}),
    openUrl: vi.fn(async () => {}),
    assignUrl: vi.fn(async () => {}),
    replaceUrl: vi.fn(async () => {}),
    toggleFullscreen: vi.fn(async () => {}),
    readDesktopNotificationPermission: () => 'unsupported' as const,
    requestDesktopNotificationPermission: vi.fn(async () => 'unsupported' as const),
    showDesktopNotification: vi.fn(async () => {}),
    uploadFiles: vi.fn(async () => []),
    ...overrides,
  }
}

export async function navigationFixture(value: unknown, visibility = 'visible') {
  const identity = {scenarioId:'NAV',metaName:'Users'}
  const ds = SparkData.createDataSet({dataSetName:'NavDS',scenarioId:'NAV',tables:{Users:{
    tableName:'Users',modelBinding:{modelId:'M',modelName:'Users'},
    columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'name',type:'string'}],views:{default:{}},
  }}})
  const view = ds.getView('Users','default')!
  const table = new DataSpaceQueryTable(identity)
  const rows = [{id:1,name:'Charlie'},{id:42,...(visibility === 'omitted' ? {} : {name:value})}].map(row=>({...row,lingma_sys_params:{
    r:[],e:[],d:false,h:visibility === 'hidden' ? ['name'] : [],m:visibility === 'masked' ? ['name'] : [],
  }}))
  view.bindQueryExecutor({executeQuery:async()=>new DataSpaceQueryContext({identity,scope:'nav',readScope:()=> 'nav',
    snapshot:table.applyResult({Result:{primaryKeyField:'id',allowAdd:false,data:{Items:rows,Count:2}}})})})
  await view.loadFromServer()
  view.setCurrentRowById(1)
  const router = {push:vi.fn()}
  const service = createPageService()
  const ctx: ActionExecutionContext = {getDataSet:()=>ds, getDataSource:()=>view,
    resolveView:key=>key === 'NAV@Users@default' ? view : null,getPageService:()=>service,getRouter:()=>router}
  return {ds,view,router,ctx,service}
}

export function createActionContext(overrides?: Partial<ActionExecutionContext>): ActionExecutionContext {
  const ds = SparkData.createDataSet({
    dataSetName: 'ZeroCodeDS',
    tables: {
      Users: {
        tableName: 'Users',
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows: [{ id: 1, name: 'Alice' }],
          },
        },
      },
    },
  })
  return {
    getDataSet: () => ds,
    resolveView: binding => createTestPageRuntime(ds).resolveView(binding) ?? null,
    getPageService: () => createPageService(),
    getRouter: () => null,
    ...overrides,
  }


}

export function createInlineDataSet(tableName: string, rows: DataRow[]) {
  return SparkData.createDataSet({
    dataSetName: `ZC-${tableName}`,
    tables: {
      [tableName]: {
        tableName,
        columns: [
          { name: 'id', type: 'number', isPrimaryKey: true },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows,
          },
        },
      },
    },
  })
}
