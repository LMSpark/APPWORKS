/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-shared
 * 职责：蓝图工作区主类与各协作者共用的正式模型常量与无状态判定。
 * 边界：不持有状态，不读写 DataView。
 * AI用途：比较正式模型与节点字段时沿用工作区的统一判定规则。
 */

export const BLUEPRINT_WORKSPACE_MODEL_NAME = 'Base_NavigationInfo'
export const BLUEPRINT_WORKSPACE_VIEW_NAME = 'default'
export const BLUEPRINT_WORKSPACE_MAX_ROWS = 50_000
export const BLUEPRINT_WORKSPACE_MAX_DEPTH = 64
export const BLUEPRINT_WORKSPACE_LAZY_PARENT_BATCH = 100

export function isBlueprintRootParent(value: string): boolean {
  return value === '' || value === '000000' || value === '0'
}

export function sameWireValue(left:unknown,right:unknown):boolean{
  if(Object.is(left,right))return true
  if(typeof left==='number'||typeof right==='number'){
    if(left===null||left===undefined||right===null||right===undefined
      ||(typeof left==='string'&&!left.trim())||(typeof right==='string'&&!right.trim()))return false
    return Number(left)===Number(right)
  }
  return String(left??'')===String(right??'')
}
