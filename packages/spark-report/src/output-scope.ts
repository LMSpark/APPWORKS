/**
 * @module @spark-appworks/spark-report:output-scope
 * 职责：按启用版本的数据空间声明，解释单据模板的主表键和可达明细。
 * 边界：不加载业务行，不推算过滤及权限，不承诺文件已生成。
 * AI用途：出件前说明业务输入，不能传报表目录主键代替单据键。
 */
import {resolveFormalTableResource,type DataViewFilter,type FormalModelDescriptor} from '@spark-appworks/spark-data'

/** 导出所需的模型身份、资源类型及正式主键投影，不持有生产数据。 */
type Model = Pick<FormalModelDescriptor,'id'|'name'|'businessMain'|'primaryKey'|'sourceType'|'sourceName'|'sourceId'|'sourceTableId'>
/** 由正式关系过滤定义解析出的父子模型键，不从页面级联推导。 */
type Relation = Readonly<{
  /** 正式关系的父模型键。 */
  parentModelId: string
  /** 此关联引用的子模型键。 */
  childModelId: string
  /** 登记的关系键。 */
  sourceRelationId: string
  /** 当前正式关系表达式，不从主子表名猜关联列。 */
  filterExpression: Pick<DataViewFilter,'toJSON'>
}>

/** 只沿业务主模型的出边展开。路径重复、循环或缺少目标时不能宣称范围明确。 */
export function describeReportScope(models: readonly Model[], relations: readonly Relation[]) {
  const tables = models.filter(model=>model.sourceType !== '数组')
  const index = new Map(tables.map(model=>[model.id,model]))
  const roots = tables.filter(model=>model.businessMain)
  const main = roots[0]
  if (index.size !== tables.length || !main || roots.length !== 1) throw Error('无法确定唯一业务主模型')
  if (resolveFormalTableResource(main).resourceType !== 'database-table') throw Error('尚不能核对数据库表以外的主模型')
  if (!main.primaryKey.trim()) throw Error('业务主键不可用')
  const children = new Map<string,Relation[]>()
  for (const edge of relations) {
    const list = children.get(edge.parentModelId) ?? []
    list.push(edge)
    children.set(edge.parentModelId,list)
  }
  const visited = new Set([main.id])
  const details: string[] = []
  const modelKey = (item: Model) => [item.id,item.name,item.sourceType,item.sourceId,item.sourceTableId,item.sourceName,item.primaryKey]
  const paths: string[] = []
  for (const id of visited) {
    for (const edge of children.get(id) ?? []) {
      const key = edge.childModelId
      const child = index.get(key)
      if (!child || visited.has(key)) throw Error('关联明细缺失或出现重复路径')
      if (!edge.sourceRelationId.trim()) throw Error('关联明细缺少正式关系标识')
      paths.push(JSON.stringify([id,edge.sourceRelationId,edge.filterExpression.toJSON(),modelKey(child)]))
      visited.add(key)
      details.push(child.name)
    }
  }
  // 只交给宿主计算摘要，出件回执不携带表名、关系表达式及其常量。
  const binding = JSON.stringify([modelKey(main),paths.sort()])
  return {modelId:main.id,model:main.name,key:main.primaryKey,details,binding}
}
