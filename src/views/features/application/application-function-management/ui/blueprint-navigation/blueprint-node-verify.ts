/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-verify
 * 职责：从当前蓝图节点只读核验已保存的子树：能力名称、数据空间身份、导航地址规范及其在交付清单中唯一命中。
 * 边界：纯函数，只消费完整回读的已保存节点行与交付清单；环、不可读字段、子节点未回读均判失败，不以部分结果通过。
 * AI用途：问题码沿参考 blueprint-node-verify；交付清单来自 Vue 页面登记，原地址另核其项目、节点和场景身份。
 */
import {hasVueNavigationIdentity} from '@/registries/vue-page-registry'
import {blueprintConTypeToAiKind} from '../application-function-page-contract'
import {parseConfigToolPageId} from '@spark-appworks/spark-project-model'
import {buildConfigPageNavigationPath} from '@/platform-adapters/application-access/application-scope'

/** 标识节点身份、字段、子树及交付资源检查的失败原因。 */
export type BlueprintNodeVerifyIssueCode =
  | 'NODE_MISSING'
  | 'NODE_NOT_UNIQUE'
  | 'NODE_CYCLE'
  | 'FIELD_UNREADABLE'
  | 'CHILDREN_UNREAD'
  | 'CAPABILITY_NAME_REQUIRED'
  | 'DATA_SPACE_ID_REQUIRED'
  | 'PAGE_TARGET_REQUIRED'
  | 'TARGET_INVALID'
  | 'TARGET_NOT_IN_DELIVERY'
  | 'TARGET_NOT_UNIQUE'

/** 单个失败节点的正式键、问题码与可展示原因。 */
export type BlueprintNodeVerifyIssue = Readonly<{
  /** 在应用蓝图中定位目标节点。 */
  nodeId: string;
  /** 识别蓝图检查问题的分类码。 */
  code: BlueprintNodeVerifyIssueCode;
  /** 向设计者说明本次检查结论。 */
  message: string
}>
/** 本次已保存子树的遍历范围和所有交付问题。 */
export type BlueprintNodeVerifyResult = Readonly<{
  /** 表示本轮蓝图检查是否通过。 */
  ok: boolean;
  /** 已遍历的节点标识，用于核对检查覆盖范围。 */
  visitedNodeIds: readonly string[];
  /** 按节点收集的蓝图问题。 */
  issues: readonly BlueprintNodeVerifyIssue[]
}>
/** 一条完整回读的已保存节点行及其不可读字段。 */
export type BlueprintVerifyNode = Readonly<{
  /** 保留原始查询身份的节点或版本记录。 */
  row: Readonly<Record<string, unknown>>;
  /** 标记节点是否从导航隐藏。 */
  hidden: readonly string[]
}>
/** 同一已保存节点解析出的工具调用，核对时沿用原行场景和版本。 */
type BlueprintToolDelivery = Readonly<{
  /** 已保存节点的正式标识，用于查找唯一可用菜单项。 */
  nodeId: string
  /** 从配置目标解析出的工具标识，多个节点可以引用同一工具。 */
  pageId: string
  /** 含主场景、附加场景和调用输入的完整运行路径。 */
  path: string
  /** 本次遍历的原节点投影，提供可读的主场景和发布版本。 */
  saved: BlueprintVerifyNode
}>
/** 新目标沿用场景中的导航规范；当前保存的原入口可按正式身份核验。 */
export type BlueprintNodeVerifyInput = Readonly<{
  /** 指定本轮蓝图检查的起点。 */
  rootNodeId: string;
  /** 本次参与检查的节点集合。 */
  nodes: readonly BlueprintVerifyNode[];
  /** 核对页面交付所需的工具与场景资源。 */
  deliveryResources: readonly string[];
  /** 匹配蓝图入口目标时采用的模式。 */
  targetPattern: RegExp;
  /** 检查当前地址是否仍匹配旧版入口。 */
  matchesLegacyTarget?: (node: BlueprintVerifyNode) => boolean | undefined
  /** 由宿主核对当前应用菜单、工具、场景与原次发布指针。 */
  deliveredTool?: (delivery: BlueprintToolDelivery) => boolean}>

/** 核验需要读取的正式字段。 */
export const BLUEPRINT_VERIFY_FIELDS = Object.freeze(['rowid', 'SysId', 'prowid', 'name', 'conid', 'conType', 'NavigationUrl', 'IsShowAtNav', 'hasChild', 'VersionId'])
const REQUIRED_READABLE = Object.freeze(['name', 'conid', 'conType', 'NavigationUrl', 'IsShowAtNav'])

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

function flag(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  return ['1', 'true', 'yes'].includes(text(value).toLowerCase())
}

/** 从当前节点核验已保存子树；未绑定数据空间、目录节点无地址不失败，发布到菜单的页面节点必须唯一命中交付资源。 */
export function verifyBlueprintNodeTree(input: BlueprintNodeVerifyInput): BlueprintNodeVerifyResult {
  const rootNodeId = text(input.rootNodeId)
  const byId = new Map<string, BlueprintVerifyNode>()
  const duplicates = new Set<string>()
  const byParent = new Map<string, BlueprintVerifyNode[]>()
  for (const node of input.nodes) {
    const nodeId = text(node.row['rowid'])
    if (!nodeId) continue
    if (byId.has(nodeId)) duplicates.add(nodeId)
    else byId.set(nodeId, node)
    const parentId = text(node.row['prowid'])
    byParent.set(parentId, [...(byParent.get(parentId) ?? []), node])
  }
  const deliveryCounts = new Map<string, number>()
  for (const resource of input.deliveryResources) {
    const key = text(resource)
    if (key) deliveryCounts.set(key, (deliveryCounts.get(key) ?? 0) + 1)
  }
  const root = byId.get(rootNodeId)
  if (!rootNodeId || !root) {
    const missing: BlueprintNodeVerifyIssue = {nodeId: rootNodeId, code: 'NODE_MISSING', message: '当前节点未出现在蓝图回读结果中'}
    return Object.freeze({ok: false, visitedNodeIds: Object.freeze([]), issues: Object.freeze([missing])})
  }

  const issues: BlueprintNodeVerifyIssue[] = []
  const visited: string[] = []
  const seen = new Set<string>()
  const push = (nodeId: string, code: BlueprintNodeVerifyIssueCode, message: string) => { issues.push({nodeId, code, message}) }
  const stack: BlueprintVerifyNode[] = [root]
  while (stack.length) {
    const node = stack.pop()
    if (!node) break
    const nodeId = text(node.row['rowid'])
    if (duplicates.has(nodeId)) {
      if (!seen.has(nodeId)) push(nodeId, 'NODE_NOT_UNIQUE', `蓝图回读中节点身份不唯一：${nodeId}`)
      seen.add(nodeId)
      continue
    }
    if (seen.has(nodeId)) { push(nodeId, 'NODE_CYCLE', `蓝图节点存在循环父子关系：${nodeId}`); continue }
    seen.add(nodeId)
    visited.push(nodeId)
    const hidden = REQUIRED_READABLE.filter(field => node.hidden.includes(field))
    if (hidden.length) { push(nodeId, 'FIELD_UNREADABLE', `节点字段不可读取，不能核验：${nodeId}（${hidden.join('、')}）`); continue }

    if (!text(node.row['name'])) push(nodeId, 'CAPABILITY_NAME_REQUIRED', `基本信息缺少能力名称：${nodeId}`)
    const conid = node.row['conid']
    if (typeof conid === 'string' && conid !== '' && !conid.trim()) push(nodeId, 'DATA_SPACE_ID_REQUIRED', `已声明数据空间但缺少 scenarioId：${nodeId}`)

    const target = text(node.row['NavigationUrl'])
    const pageDuty = blueprintConTypeToAiKind(text(node.row['conType'])) === 'page' && flag(node.row['IsShowAtNav'])
    if (pageDuty && !target) push(nodeId, 'PAGE_TARGET_REQUIRED', `发布到菜单的页面节点缺少导航地址：${nodeId}`)
    else if (target) {
      const legacy = input.matchesLegacyTarget?.(node)
      if (legacy === false || (legacy !== true && !input.targetPattern.test(target)) || (target.startsWith('vue:') && hasVueNavigationIdentity(target))) push(nodeId, 'TARGET_INVALID', `导航地址不符合交付合同：${nodeId}`)
      else if (target.startsWith('cfg:')) {
        try {
          const tool = parseConfigToolPageId(target)
          if (!tool) throw new Error('配置工具身份无效')
          const path = buildConfigPageNavigationPath(nodeId, text(conid), target)
          if (!input.deliveredTool?.({nodeId, pageId: tool, path, saved: node})) {
            push(nodeId, 'TARGET_NOT_IN_DELIVERY', `请核对授权菜单中的工具调用、三文件和发布清单指针：${nodeId}（${tool}）`)
          }
        } catch {
          push(nodeId, 'TARGET_INVALID', `配置工具的导航调用无效：${nodeId}`)
        }
      }
      else {
        // 登记表按资源路径索引，原调用的查询和片段仍保留在节点上。
        const hits = deliveryCounts.get(target.replace(/[?#].*$/u, '')) ?? 0
        if (hits === 0) push(nodeId, 'TARGET_NOT_IN_DELIVERY', `目标 APP 当前交付中不存在该 Vue 资源：${target}`)
        else if (hits !== 1) push(nodeId, 'TARGET_NOT_UNIQUE', `目标 APP 当前交付中该 Vue 资源不唯一：${target}`)
      }
    }

    const children = byParent.get(nodeId) ?? []
    if (flag(node.row['hasChild']) && children.length === 0) { push(nodeId, 'CHILDREN_UNREAD', `子模块未回读，不能只核当前节点：${nodeId}`); continue }
    for (let index = children.length - 1; index >= 0; index--) {
      const child = children[index]
      if (child) stack.push(child)
    }
  }
  return Object.freeze({ok: issues.length === 0, visitedNodeIds: Object.freeze(visited), issues: Object.freeze(issues)})
}

export function formatBlueprintNodeVerifyFailure(result: BlueprintNodeVerifyResult): string {
  return result.issues.map(issue => issue.message).join('；') || '从当前节点核验失败'
}
