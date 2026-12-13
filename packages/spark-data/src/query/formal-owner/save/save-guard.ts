/**
 * @module @spark-appworks/spark-data:query/formal-owner/save/save-guard
 * 职责：校验写操作输入和实际变化数量。
 * 边界：空输入或无效变更不能产生成功回执。
 * AI用途：定位新增、更新、删除或保存缺少有效目标的原因。
 */
/** 变更前置检查和无效操作错误所对应的业务动作。 */
type DataSpaceMutationOperation = '新增' | '保存' | '更新' | '删除'

function mutationLabel(operation: DataSpaceMutationOperation, target: string): string {
  const normalized = target.trim()
  return normalized ? `${normalized} ${operation}` : operation
}

export function requireDataSpaceMutationInput(operation: DataSpaceMutationOperation, itemCount: number, target = ''): void {
  if (!Number.isSafeInteger(itemCount) || itemCount < 1) {
    throw new Error(`SPARK API ${mutationLabel(operation, target)}至少需要一项有效输入`)
  }
}

export function failDataSpaceMutationWithoutEffect(operation: DataSpaceMutationOperation, target = ''): never {
  throw new Error(`SPARK API ${mutationLabel(operation, target)}未产生实际变更`)
}
