/**
 * @module @spark-appworks/spark-numbering:initialization-records
 * 职责：按原组合的正式键和前缀限定分配记录查询，核对初始化与回读的同一批身份。
 * 边界：前缀只用于发现冲突，不能据此选择正式记录、创建新键或授予写权限。
 * AI用途：宿主将过滤条件交给原 DataView，读全后才能投影组合。
 */
import {DataViewFilter, type DataSpaceQueryContext, type DataViewFilterTree} from '@spark-appworks/spark-data'
import {readInitializationCombinations, type CodeInitializationCombination} from './initialization-combinations'
import type {CodeInitializationPlan} from './initialization-plan'

/** 定位已保存设计的顺序段以及该段的组合规则。 */
type RecordRule = Pick<CodeInitializationPlan, 'codeId' | 'nodeId' | 'format' | 'loopColumns'>

/** 服务返回的原始组合行，不提供写权限。 */
type CombinationRow = Readonly<Record<string, unknown>>

/** 一批服务组合对应的精确查询和身份检查。 */
export type CodeInitializationRecords = Readonly<{
  /** 查询本批原键及可能占用相同前缀的本节点或旧版空节点记录。 */
  filter: DataViewFilter
  /** 仅在原键逐个匹配且无额外记录时返回组合，新增许可另由原查询确定。 */
  confirm(context: DataSpaceQueryContext): readonly CodeInitializationCombination[]
}>

/** 分配服务允许仅按方案及计数键建立流水，空节点不能作为无引用的证据。 */
function serialScope(ids: readonly string[]): DataViewFilterTree {
  return {logic:'or', filters:[
    {field:'NodeDesignId', operator:'in', value:[...ids]},
    {field:'NodeDesignId', operator:'is-null'},
    {field:'NodeDesignId', operator:'eq', value:''},
  ]}
}

/** 只查原方案内待删分段和无法归属的流水。未命中不授予删除权。 */
export function codeSegmentReferenceFilter(codeId: string, targets: readonly [string, ...string[]]): DataViewFilter {
  const valid = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.trim() === id
  if (!valid(codeId) || !targets.length || !targets.every(valid) || new Set(targets).size !== targets.length) {
    throw Error('编码分段删除缺少唯一正式方案键或分段键')
  }
  return DataViewFilter.group({logic:'and', filters:[
    {field:'CodeDesignID', operator:'eq', value:codeId}, serialScope(targets),
  ]})
}

/** 原键即使已被改挂也要核对。空组合不能退回查询整条规则。 */
function recordFilter(rule: RecordRule, combinations: readonly CodeInitializationCombination[]): DataViewFilter {
  const ids = combinations.flatMap(item => item.recordId ? [item.recordId] : [])
  const alternatives: DataViewFilterTree[] = []
  if (ids.length) alternatives.push({field:'rowid', operator:'in', value:ids})
  if (combinations.length) alternatives.push({logic:'and', filters:[
    {field:'NodeCode', operator:'in', value:combinations.map(item => item.prefix)},
    serialScope([rule.nodeId]),
  ]})
  return DataViewFilter.group({logic:'and', filters:[
    {field:'CodeDesignID', operator:'eq', value:rule.codeId},
    alternatives.length ? {logic:'or', filters:alternatives} : {field:'CodeDesignID', operator:'is-null'},
  ]})
}

/**
 * 从同一批原始组合生成查询及比对依据。明示空键时若查到占用记录，整批停止，不能改作更新。
 * @param rule 本次保存的规则和节点。
 * @param rows 服务按当前日期给出的组合。
 * @returns 本批查询范围及可用于首次读取与保存后回读的核对方法。
 */
export function prepareInitializationRecords(rule: RecordRule, rows: readonly CombinationRow[]): CodeInitializationRecords {
  const {codeId, nodeId} = rule
  if (!codeId.trim() || !nodeId.trim()) throw new Error('初始化记录缺少规则或节点身份')
  const combinations = readInitializationCombinations(rule, rows)
  return {
    filter: recordFilter(rule, combinations),
    confirm(context) {
      const pending = new Map(combinations.filter(item => item.recordId).map(item => [item.recordId, item.prefix]))
      for (const row of context.rows) {
        const id = context.rowKey(row)
        if (typeof id !== 'string' || !pending.has(id) ||
          ['rowid','CodeDesignID','NodeDesignId','NodeCode'].some(field => context.fieldAccess(id,field).read !== 'visible') ||
          row['CodeDesignID'] !== codeId || row['NodeCode'] !== pending.get(id) ||
          row['NodeDesignId'] !== null && row['NodeDesignId'] !== undefined && row['NodeDesignId'] !== '' && row['NodeDesignId'] !== nodeId) {
          throw new Error('初始化正式记录身份、前缀或节点归属冲突，请重新读取组合')
        }
        pending.delete(id)
      }
      if (pending.size) throw new Error('初始化既有记录身份缺失，请重新读取组合')
      return combinations
    },
  }
}
