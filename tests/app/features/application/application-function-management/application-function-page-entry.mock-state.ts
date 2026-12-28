import {vi} from 'vitest'
import type {DataRow, DataSet} from '@spark-appworks/spark-data'
import type {useApplicationFunctionPage} from '@/views/features/application/application-function-management/ui/use-application-function-page'

/** 被 vi.mock 工厂与夹具共用的可变状态；各测试文件的工厂经动态导入读取，避免与夹具模块形成静态环。 */
export type BlueprintReceiptFixture = {hostRows:DataRow[];desktopRows:DataRow[];readDesktop?:()=>DataRow[];remapHost?:boolean;loseDesktop?:boolean}
export const pageCapture: {page: ReturnType<typeof useApplicationFunctionPage> | undefined} = {page: undefined}
export const fixtureState = ({allowRootCreate:false,loseNavigationReply:false,failVersionRead:false,loseVersionReply:false,remapVersionKey:false,desktopReceipt:undefined as BlueprintReceiptFixture|undefined,current: undefined as unknown, execution: 'EXECUTION', createChild: 'disabled' as 'enabled' | 'disabled',
  beforeReadVersions:undefined as (()=>Promise<void>) | undefined, versionHidden:[] as string[],
  patchRows: undefined as undefined | ((rows: DataRow[]) => void), dimension: undefined as undefined | (() => Promise<DataSet>),
  catalogModels: [] as DataRow[], catalogFields: [] as DataRow[], ledgerRows: [] as DataRow[], applications: undefined as DataRow[] | undefined})
export const aiRunner = {run: vi.fn<(message: string, signal?: AbortSignal) => Promise<string>>()}
export const sceneChoice = {next: ''}
