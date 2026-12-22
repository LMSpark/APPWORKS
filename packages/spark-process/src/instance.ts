/**
 * @module @spark-appworks/spark-process:instance
 * 职责：核对已运行的流程实例、定义与逐个节点执行记录，区分状态和可见范围。
 * 边界：缺少节点记录不能说明分支未命中，不把节点执行当作人工接收或停用许可。
 * AI用途：按原实例解释可见记录，不能用最近一次代替指定实例。
 */
/** 从本人可读的流程或节点执行视图取到的原始记录，使用前逐字段核验。 */
type ExecutionRow = Readonly<Record<string,unknown>>
/** 调用者固定的流程定义与实例，避免把另一次执行的结果归给原请求。 */
type InstanceTarget = Readonly<{
  /** 当前选择的正式定义。 */
  definitionId: string
  /** 原次执行的实例键。 */
  instanceId: string
}>

function key(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw Error('运行记录缺少正式键')
  return value
}

function status(value: unknown) {
  switch (value) {
    case 'READY': return '待执行'
    case 'RUNNING': return '执行中'
    case 'SUCCESS': return '成功'
    case 'FAILED': return '失败'
    default: throw Error('未识别的运行状态')
  }
}

/** 仅描述原服务记录。节点可多次执行，执行键不能重复。 */
export function readWorkflowInstance(run: ExecutionRow, steps: readonly ExecutionRow[], target: InstanceTarget) {
  if (key(run['rowid']) !== target.instanceId || key(run['workflow_id']) !== target.definitionId) throw Error('实例与原定义不符')
  const ids = new Set<string>()
  const lines = steps.map(row => {
    const id = key(row['rowid'])
    if (ids.has(id) || key(row['workflow_instance_id']) !== target.instanceId) throw Error('节点执行记录跨实例或重复')
    ids.add(id)
    return `节点 ${key(row['node_id'])} ${status(row['status'])}（记录 ${id}）`
  })
  return `实例 ${target.instanceId} ${status(run['status'])}。仅列本人可见记录。${lines.join('。') || '未查到可见节点，不能推定未执行'}。`
}
