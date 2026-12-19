/**
 * @module app:registries/system-scenario-registry
 * 职责：登记 AppWorks 系统页使用的仓内场景资源（pagedata），供任一应用及目录作用域按场景身份解析；另登记登录前公开场景。
 * 边界：只登记资源身份与路径，不携带应用身份、不复制场景正文；场景正文经 SPARK data 仓内文件 DataView 读取。
 * 公开分组不参与应用/目录作用域解析，只经公开装配入口取用。
 * AI用途：按场景名寻找正式登记路径，区分公开场景和登录后的系统场景。
 */
import systemScenarios from '../../config/pages/system-scenarios.json'

const {system, public: publicScenarios} = systemScenarios.scenarios

/** 系统场景资源登记中的有效名称。 */
export type SystemScenarioName = keyof typeof system
/** 登录前可定位的公开场景登记名称。 */
export type PublicScenarioName = keyof typeof publicScenarios
/** 把系统场景名称关联到已登记的资源路径。 */
export type SystemScenarioResource = Readonly<{
  /** 在系统场景登记表中的可读名称。 */
  name: SystemScenarioName | PublicScenarioName;
  /** 系统配置绑定使用的场景标识。 */
  scenarioId: string;
  /** 定位共享场景内容的资源标识。 */
  resourceId: string;
  /** 系统场景配置文件的登记位置。 */
  path: string
}>

const scenarios = new Map<string, SystemScenarioResource>()
const scenariosByName = new Map<string, SystemScenarioResource>()
const publicScenarioIds = new Set<string>()
const paths = new Set<string>()

function isRegisteredName(name: string): name is SystemScenarioResource['name'] {
  return Object.hasOwn(system, name) || Object.hasOwn(publicScenarios, name)
}

for (const [name, resource] of [...Object.entries(system), ...Object.entries(publicScenarios)]) {
  if (!isRegisteredName(name) || !/^[a-z][A-Za-z0-9]*$/u.test(name)
    || !resource.scenarioId.trim() || resource.resourceId !== `repository:scenario-view:${resource.scenarioId}`
    || !resource.path.startsWith('config/pages/') || resource.path.includes('..') || paths.has(resource.path)
    || scenarios.has(resource.scenarioId) || scenariosByName.has(name)) {
    throw new Error('SYSTEM_SCENARIO_CONFIG_INVALID: 场景资源身份或路径重复/无效')
  }
  const registered: SystemScenarioResource = Object.freeze({name, scenarioId: resource.scenarioId, resourceId: resource.resourceId, path: resource.path})
  paths.add(resource.path)
  scenarios.set(resource.scenarioId, registered)
  scenariosByName.set(name, registered)
  if (Object.hasOwn(publicScenarios, name)) publicScenarioIds.add(resource.scenarioId)
}

/** 开发宿主按同一登记开放仓内场景文件，含公开入口所需场景。 */
export function listRepositoryScenarioResources(): readonly SystemScenarioResource[] {
  return [...scenarios.values()]
}

function registeredByName(name: string): SystemScenarioResource {
  const resource = scenariosByName.get(name)
  if (!resource) throw new Error(`SYSTEM_SCENARIO_SOURCE_MISSING: ${name} 未登记仓内场景资源`)
  return resource
}

/** 按稳定名称取系统场景资源，不读取正文。 */
export function getSystemScenarioResource(name: SystemScenarioName): SystemScenarioResource {
  return registeredByName(name)
}

/** 按稳定名称取登录前公开场景资源；只供公开装配入口使用。 */
export function getPublicScenarioResource(name: PublicScenarioName): SystemScenarioResource {
  return registeredByName(name)
}

/** 按场景身份解析已登记的系统场景；公开场景与其它 ID 都返回 null（后者属于应用自己的场景）。 */
export function resolveSystemScenarioResource(scenarioId: string): SystemScenarioResource | null {
  const id = scenarioId.trim()
  return publicScenarioIds.has(id) ? null : scenarios.get(id) ?? null
}
