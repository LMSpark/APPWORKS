/**
 * @module @spark-appworks/spark-process:diagram
 * 职责：校验技术工作流和审批流程共用的图结构、身份与坐标。
 * 边界：原文件只供展示或保留未改属性，不授予节点、连线或办理权限。
 * AI用途：工作流使用严格坐标，审批设计兼容历史文本和数字字符串。
 */
import {parseJsonValue} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'

/** 校验后的二维坐标，横纵值均须有限。 */
export type ProcessLayoutPoint = Readonly<{
  /** 画布水平位置。 */
  x: number
  /** 画布垂直位置。 */
  y: number
}>

/** 原生图项或根对象，未知属性随原图保留。 */
export type ProcessLayoutItem = Record<string, unknown>

/** 审批节点只允许首尾无空白的正式字符串键。 */
export function graphId(value: unknown): string {
  return typeof value === 'string' && value === value.trim() ? value : ''
}

function records(input: unknown, mode: 'approval' | 'workflow'): ProcessLayoutItem[] {
  if (!Array.isArray(input)) throw new SyntaxError('工作流布局必须包含nodes和edges数组')
  const ids = new Set<string>()
  return input.map((item: unknown) => {
    if (!isRecord(item)) throw new SyntaxError('工作流布局对象无效')
    const id = item['id']
    const valid = mode === 'approval' ? graphId(id).length > 0
      : typeof id === 'string' ? id.trim().length > 0 : typeof id === 'number' && Number.isFinite(id)
    if (!valid || ids.has(String(id))) throw new SyntaxError('工作流布局对象身份无效或重复')
    ids.add(String(id))
    return item
  })
}

/** 严格读取结构。仅审批旧文件允许额外一层 JSON 字符串。 */
export function parseDiagram(text: string, mode: 'approval' | 'workflow') {
  let root: unknown = parseJsonValue(text)
  if (mode === 'approval' && typeof root === 'string') root = parseJsonValue(root)
  if (!isRecord(root)) throw new SyntaxError('工作流布局必须包含nodes和edges数组')
  return {root, nodes: records(root['nodes'], mode), edges: records(root['edges'], mode)}
}

function coordinate(raw: unknown, legacy: boolean): number {
  const value = legacy && typeof raw === 'string' && raw.trim() ? Number(raw) : raw
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new SyntaxError('工作流布局坐标无效')
  return value
}

/** 缺坐标或非有限数不能当作原点。 */
export function point(value: unknown, legacy = false): ProcessLayoutPoint {
  if (!isRecord(value)) throw new SyntaxError('工作流布局坐标无效')
  return {x: coordinate(value['x'], legacy), y: coordinate(value['y'], legacy)}
}

/** 空数组表示无手动折线。任意一点无效都不得把两侧的线段直接连接。 */
export function pathPoints(raw: unknown, legacy = false): ProcessLayoutPoint[] {
  if (!Array.isArray(raw)) throw new SyntaxError('工作流布局折线无效')
  if (raw.length === 1) throw new SyntaxError('工作流布局折线至少需要两个点')
  return Array.from(raw, (item: unknown) => point(item, legacy))
}
