import {config, flushPromises, mount} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {afterEach, beforeEach, expect, vi} from 'vitest'
import {createDynamicRouter, setDynamicRouter} from '@spark-appworks/spark-app'
import {registerAllRenderers, Spark} from '@spark-appworks/spark-component'
import {DataSpaceRuntimeApi, type DataSet} from '@spark-appworks/spark-data'
import {ScenarioViewConfig, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {assembleLowcodeRuntimeNavigation} from '@/platform-adapters/application-access/lowcode-navigation'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {resolveSystemScenarioResource} from '@/registries/system-scenario-registry'
import {buildComponentMap} from '@/registries/vue-page-registry'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'

vi.mock('@/platform-adapters/data-space/runtime', () => ({loadLowcodeRuntimeScenario: vi.fn()}))

export const projectId = '902A722C766EEBC5ED3DE4CBE3924645'
export const departments = {path: '/depmangement', scenarioId: 'DE97A27F48FE1F590179B5056B8E4673', title: '部门管理',
  model: 'Base_DepartInfo', modelId: '06b8ecc4-7840-4577-90b4-3e9ebeeb42a7', key: 'rowid',
  fields: ['rowid', 'DepID', 'DepName', 'DepCode', 'DepShortName', 'Prowid', 'DepLevelCode', 'lingma_sys_is_delete']}
export const people = {path: '/usermangement', scenarioId: '4119F3A7046AA680AF67BBF02094EDE8', title: '人员管理',
  model: 'Base_UserInfo', modelId: 'c20bb77f-7166-4c20-b3f1-3608700a4874', key: 'ID', fields: ['ID', 'rowid', 'UserName', 'WorkNo', 'Address', 'memo', 'lingma_sys_is_delete']}
export const assignmentModel = 'view_hr_user_dj', assignmentModelId = '6884b915-90be-45df-aed1-d12c1f9b85a0'
const assignmentModels = buildFormalModels({[assignmentModel]: ['ID', 'user_jobs']}).map(model => ({
  ...model, id: assignmentModelId, sourceType: '数据库视图', primaryKey: '',
  fields: model.fields.map(field => ({...field, modelId: assignmentModelId, primaryKey: false})),
}))
export const departmentRosterModel = 'Base_User_DJ', departmentRosterModelId = '15a3f159-10be-4afa-baeb-10b1a0e2c100'
const departmentRosterModels = buildFormalModels({[departmentRosterModel]: [
  'rowid', 'DepID', 'DepName', 'UserID', 'UserName', 'JobID', 'JobName', 'JobRespon', 'Memo', 'lingma_sys_is_delete',
]})
  .map(model => ({...model, id: departmentRosterModelId,
    fields: model.fields.map(field => ({...field, modelId: departmentRosterModelId, type: field.name === 'lingma_sys_is_delete' ? 'bigint' : 'varchar'})),
  }))
export const departmentPositionsModel = 'Base_JobInfo', departmentPositionsModelId = 'c66caaea-3d9a-487c-bb79-4ae12acff66c'
const departmentPositionModels = buildFormalModels({[departmentPositionsModel]: [
  'ID', 'rowid', 'JobCode', 'JobName', 'DepLevelCode', 'Depid', 'JobDuty', 'JobQualifications', 'lingma_sys_is_delete',
]})
  .map(model => ({...model, id: departmentPositionsModelId, primaryKey: 'ID', fields: model.fields.map(field => ({...field,
    modelId: departmentPositionsModelId, primaryKey: field.name === 'ID', type: field.name === 'lingma_sys_is_delete' ? 'bigint' : 'varchar',
  }))}))
export const jobs = {path: '/jobmangement', scenarioId: '8F8C222102EBB180E00BCF3ABCC9CECC', title: '岗位管理',
  model: 'Base_JobInfo', modelId: 'e9903c3e-a90a-45ec-89ed-433d912d0628', key: 'ID',
  fields: ['ID', 'JobName', 'JobCode', 'JobType', 'DepName', 'DepLevelCode', 'JobDuty', 'JobQualifications']}
const dictionaryFields = ['rowid', 'val', 'txt', 'ordIdx']
const defaultRoleModels = buildFormalModels({defaultRole: dictionaryFields}).map(model => ({
  ...model, id: '4f9a0aeb-c188-491a-b6da-40993ffd0be1', sourceType: '字典', primaryKey: 'rowid',
  fields: model.fields.map(field => ({...field, modelId: '4f9a0aeb-c188-491a-b6da-40993ffd0be1'})),
}))
const dictionaryModels = buildFormalModels({pt_depRank: dictionaryFields, ISExclusiveJob: dictionaryFields}).map(model => {
  const id = model.metaName === 'pt_depRank' ? '1e0ed593-bc76-4e04-a2c1-08b85e034032' : '3d419876-6a7a-43d7-8426-812b3ed96d97'
  return {...model, id, sourceType: '字典', primaryKey: '', fields: model.fields.map(field => ({...field, modelId: id, primaryKey: false}))}
})
const entries = [departments, jobs, people]
const home = {path: '/workbench', scenarioId: 'C483ACB02155BC59BD621C1DEF767E28', title: '工作台'}
const scenarioFiles = import.meta.glob('../../../../config/pages/organization/*/pagedata.json', {query: '?raw', import: 'default'})
const initialStubs = {...config.global.stubs}

beforeEach(() => {
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const stubs = {...initialStubs}
  for (const key of ['el-table', 'el-table-column', 'el-button', 'el-tree', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {config.global.stubs = initialStubs; vi.unstubAllGlobals(); vi.mocked(loadLowcodeRuntimeScenario).mockReset()})

function record(entry: typeof home, owner: string, order: number): ProjectBlueprintRecord {
  return {projectId: owner, nodeId: entry.scenarioId, parentNodeId: 'ROOT', kind: 'page', capability: {name: entry.title},
    navigation: {title: entry.title, target: `vue:${entry.path}`, order, publishInMenu: true, beginGroup: false, showChildren: false},
    dataSpace: {scenarioId: entry.scenarioId, models: []}, source: {}}
}

export async function open(http = new ApiBackend()) {
  const dataSets: DataSet[] = []
  http.primaryKeys[people.model] = 'ID'
  http.primaryKeys[jobs.model] = 'ID'
  http.primaryKeys[assignmentModel] = ''
  for (const dictionary of dictionaryModels) http.primaryKeys[dictionary.metaName] = ''
  http.records[departments.model] = [{rowid: 'D-KEY-1', DepID: 'D-101', DepName: '经营中心', DepCode: 10, Prowid: 'D-PARENT', DepShortName: 'ALIAS-OPS',
    DepLevelCode: 'D-LVL-A', lingma_sys_is_delete: 0}, {rowid: 'D-KEY-2', DepID: 'D-102', DepName: '研发中心',
    DepCode: 20, Prowid: 'D-HIDDEN-PARENT', DepShortName: 'ALIAS-RD', DepLevelCode: 'D-LVL-B', lingma_sys_is_delete: 0}]
  http.records[people.model] = [{ID: 'P-KEY-A', rowid: 'U-111', UserName: '无任职人员甲', Address: '隔离地址甲', memo: '隔离备注甲', lingma_sys_is_delete: 0},
    {ID: 'P-KEY-B', rowid: 'U-222', UserName: '人员乙', WorkNo: 'WORK-B', lingma_sys_is_delete: 0},
    {ID: 'P-KEY-C', rowid: 'U-333', UserName: '隐藏姓名', lingma_sys_is_delete: 0},
    {ID: 'P-KEY-D', rowid: 'U-111', UserName: '同编号另一档案', WorkNo: 'WORK-B', Address: '同编号的另一地址', lingma_sys_is_delete: 0}]
  http.hiddenFieldsById[people.model] = {'P-KEY-C': ['UserName']}
  http.records[assignmentModel] = [{ID: 'P-KEY-A', user_jobs: null},
    {ID: 'P-KEY-D', user_jobs: '主职：交付经理<br />兼职：评审员 <em>记录标记</em>'}]
  http.records[departmentRosterModel] = [
    {rowid: 'DJ-A', DepID: 'D-101', DepName: '经营中心', UserName: '林甲', JobName: '项目统筹', lingma_sys_is_delete: 0},
    {rowid: 'DJ-B', DepID: 'D-101', DepName: '经营中心', UserName: '林甲', JobName: '合同复核', lingma_sys_is_delete: null},
    {rowid: 'DJ-C', DepID: 'D-101', DepName: '异名机构', UserName: '同号异名人员', JobName: '隔离样本'},
    {rowid: 'DJ-D', DepID: 'D-102', DepName: '研发中心', UserName: '其他机构人员', JobName: '研发工程师'},
    {rowid: 'DJ-DELETED', DepID: 'D-101', DepName: '经营中心', UserName: '已删除登记', JobName: '不应返回', lingma_sys_is_delete: 1},
  ]
  http.hiddenFieldsById[departments.model] = {'D-KEY-2': ['Prowid']}
  http.records['pt_depRank'] = [{rowid: 'LEVEL-ROW-A', val: '10', txt: '总部级', ordIdx: 1},
    {rowid: 'LEVEL-ROW-B', val: '20', txt: '部门级', ordIdx: 2}]
  http.records['ISExclusiveJob'] = [{rowid: 'TYPE-ROW-A', val: '1', txt: '直属岗位', ordIdx: 1}]
  http.records[jobs.model] = [
    {ID: 'JOB-A', JobName: '总部统筹', JobCode: '01', JobType: '1', DepLevelCode: '10', DepName: '总部', JobDuty: '总部业务统筹'},
    {ID: 'JOB-B', JobName: '部门运营', JobCode: '01', JobType: '1', DepLevelCode: '20', DepName: '运营部', JobDuty: '组织部门运营'},
    {ID: 'D-JOB-1', rowid: 'P-REF-A', JobName: '机构专属岗', JobCode: 'D-CODE', DepLevelCode: 'D-LVL-A', Depid: 'D-101',
      JobDuty: '专属岗位职责样本', JobQualifications: '专属岗位要求样本', lingma_sys_is_delete: 0},
    {ID: 'D-JOB-2', rowid: 'P-REF-B', JobName: '空值级别岗', JobCode: 'D-CODE', DepLevelCode: 'D-LVL-A', Depid: null,
      JobDuty: '通用岗位职责样本', JobQualifications: '通用岗位要求样本', lingma_sys_is_delete: 0},
    {ID: 'D-JOB-3', JobName: '空串级别岗', JobCode: 'D-CODE', DepLevelCode: 'D-LVL-A', Depid: '', lingma_sys_is_delete: 0},
    {ID: 'D-JOB-4', JobName: '同级其他机构岗', DepLevelCode: 'D-LVL-A', Depid: 'D-102', lingma_sys_is_delete: 0},
    {ID: 'D-JOB-5', JobName: '同机构异级岗位', DepLevelCode: 'D-LVL-B', Depid: 'D-101', lingma_sys_is_delete: 0},
    {ID: 'D-JOB-6', JobName: '已删除本机构岗', DepLevelCode: 'D-LVL-A', Depid: 'D-101', lingma_sys_is_delete: 1},
    {ID: 'D-JOB-7', JobName: '删除标志空值岗位', DepLevelCode: 'D-LVL-A', Depid: 'D-101', lingma_sys_is_delete: null},
    {ID: 'D-JOB-8', JobName: '研发通用岗', DepLevelCode: 'D-LVL-B', Depid: '', lingma_sys_is_delete: 0},
  ]
  for (const modelName of [assignmentModel, departmentRosterModel, ...entries.map(entry => entry.model),
    ...dictionaryModels.map(model => model.metaName)]) http.paginatedTables.add(modelName)
  const executor = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'hr-fixture', headers: {'X-AppId': projectId}})})
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async command => {
    const entry = entries.find(candidate => candidate.scenarioId === command.scenarioId)
    if (!entry || command.projectId !== projectId) throw Error('Unexpected directory scope')
    const sourcePath = resolveSystemScenarioResource(entry.scenarioId)?.path
    const source = sourcePath ? await scenarioFiles[`../../../../${sourcePath}`]?.() : undefined
    if (typeof source !== 'string') throw Error('Missing original HR scenario')
    const models = buildFormalModels({[entry.model]: entry.fields}).map(model => ({...model, id: entry.modelId, primaryKey: entry.key,
      fields: model.fields.map(field => ({...field, modelId: entry.modelId, primaryKey: field.name === entry.key,
        type: field.name === 'lingma_sys_is_delete' || field.name === 'DepCode' ? 'bigint' : 'varchar'}))}))
    const extraModels = entry === jobs ? dictionaryModels : entry === people ? [...assignmentModels, ...defaultRoleModels] : [...departmentRosterModels, ...departmentPositionModels]
    const result = new LowcodeDataSpaceAssembler(executor, http).assemble({config: new ScenarioViewConfig(entry.scenarioId, source),
      space: {dataSpaceId: entry.scenarioId, name: entry.title}, models: [...models, ...extraModels], relations: []})
    dataSets.push(result.dataSet)
    return result.dataSet
  })
  const fallback = defineComponent({render: () => h('p', '无业务入口')})
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: fallback}, {path: '/:pathMatch(.*)*', component: fallback}]})
  let grantScenario = people.scenarioId, grantJobScenario = jobs.scenarioId, owner = projectId, departmentGranted = true
  const dynamic = createDynamicRouter({router, pageComponent: fallback, componentMap: await buildComponentMap(),
    isAuthenticated: () => true, applicationPathPrefix: '/apps/:projectId',
    readNavigationScope: () => ({projectId: owner, scopeKey: owner}),
    loadNavigation: async () => assembleLowcodeRuntimeNavigation({projectId: owner, navigationRootId: 'ROOT', applicationName: '人力资源',
      records: [home, ...entries].map((entry, order) => record(entry, owner, order)),
      authorization: {contexts: [], items: [home, ...entries].filter(entry => departmentGranted || entry !== departments).map(entry => ({id: entry.scenarioId,
        formKey: entry === people ? grantScenario : entry === jobs ? grantJobScenario : entry.scenarioId,
        target: `vue:${entry.path}`, targetKind: 'vue', children: []}))}})})
  setDynamicRouter(dynamic)
  await dynamic.registerRoutes()
  await router.push('/')
  const wrapper = mount(RouterView, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const navigate = async (entry: typeof home, targetOwner = projectId) => {
    if (owner !== targetOwner) {owner = targetOwner; await dynamic.refreshRoutes()}
    await router.push(`/apps/${owner}${entry.path}`)
    await flushPromises()
  }
  const changePersonScope = async (scenario: string) => {grantScenario = scenario; await dynamic.refreshRoutes()}
  const changeJobScope = async (scenario: string) => {grantJobScenario = scenario; await dynamic.refreshRoutes()}
  const setDepartmentGrant = async (granted: boolean) => {departmentGranted = granted; await dynamic.refreshRoutes()}
  return {wrapper, http, dataSets, navigate, changePersonScope, changeJobScope, setDepartmentGrant, router}
}

export async function openRowDetail(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], text: string): Promise<void> {
  await vi.waitFor(() => expect(wrapper.text()).toContain(text))
  const row = wrapper.findAll('tr').find(candidate => candidate.text().includes(text))
  if (!row) throw Error(`Missing directory row ${text}`)
  const button = row.findAll('button').find(candidate => candidate.text() === '查看详情')
  if (!button) throw Error(`Missing detail action for ${text}`)
  await button.trigger('click')
}

export function openDepartmentPositions(): void {
  const button = Array.from(departmentDialog()?.querySelectorAll('button') ?? [])
    .find(candidate => candidate.textContent?.trim() === '查看适用岗位')
  if (!button) throw Error('Missing department positions action')
  button.click()
}

export function openApplicablePosition(name: string): void {
  const row = Array.from(departmentDialog()?.querySelectorAll('tr') ?? []).find(item => item.textContent?.includes(name))
  const button = Array.from(row?.querySelectorAll('button') ?? []).find(item => item.textContent?.trim() === '查看岗位详情')
  if (!button) throw Error('缺少适用岗位详情入口')
  button.click()
}

export const departmentDialog = () => document.querySelector('[role="dialog"]')

export const positionDialog = () => Array.from(document.querySelectorAll('[role="dialog"]'))
  .find(dialog => dialog.querySelector('.renderer-dialog-title')?.textContent === '岗位详情')

export async function setEditorInput(input: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> {
  input.value = value
  input.dispatchEvent(new Event('input', {bubbles: true}))
  input.dispatchEvent(new Event('change', {bubbles: true}))
  input.dispatchEvent(new FocusEvent('blur'))
  await flushPromises()
}

export async function openPositionForAppointments(f: Awaited<ReturnType<typeof open>>, name: string, duty: string): Promise<void> {
  await f.navigate(departments)
  await openRowDetail(f.wrapper, '经营中心')
  await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain('D-KEY-1'))
  openDepartmentPositions()
  await vi.waitFor(() => expect(departmentDialog()?.textContent).toContain(name))
  openApplicablePosition(name)
  await vi.waitFor(() => expect(positionDialog()?.textContent).toContain(duty))
}
