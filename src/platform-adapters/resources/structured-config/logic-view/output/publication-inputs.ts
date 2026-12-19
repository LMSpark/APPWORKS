/**
 * @module app:lowcode/resources/structured-config/logic-view/output/publication-inputs
 * 职责：分别核对接口节点的来源定义和逻辑视图按名引用的正式参数。
 * 边界：独立读取原视图参数，不消费未提交的名称、测试值或来源接口的同名参数。
 * AI用途：发布前核对已保存的参数绑定，分开处理来源接口入参与视图自身参数。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {DataViewFilter, RequestState, withQueryView, type DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {PageDataSpaceModelSourcePrepared} from '../../../../data-space/model-source/source-catalog'

/** 接口输入按名称逐项对照，正式类型未提供时不补默认类型。 */
export function checkInterfaceInputs(node: Record<string, unknown>, source: PageDataSpaceModelSourcePrepared): void {
  if (source.source.type !== 'interface') return
  const declared = node['inputParams'] === undefined ? [] : node['inputParams']
  const expected = new Map(source.fields.filter(field => field.type === 'inputParams').map(field => [field.Name, field.FieldType]))
  if (!Array.isArray(declared) || declared.length !== expected.size) throw Error('接口入参清单与正式来源不一致')
  for (const item of declared) {
    if (!isRecord(item) || typeof item['Name'] !== 'string' || !expected.has(item['Name'])) throw Error('接口入参名称已变化或重复')
    const type = expected.get(item['Name'])
    if (type && item['FieldType'] !== type) throw Error('接口入参类型与正式来源不一致')
    if (![undefined, 0, '0', false].some(flag => flag === item['IsOutput'])) throw Error('接口入参不能作为输出')
    expected.delete(item['Name'])
  }
}

/** 仅追踪声明式取参位置，常量正文与展示文本不作为函数执行。 */
export function logicViewParameterReferences(design: unknown): ReadonlySet<string> {
  const names = new Set<string>()
  function visit(value: unknown): void {
    if (Array.isArray(value)) {value.forEach(visit); return}
    if (!isRecord(value)) return
    const type = value['Type']
    if (type === 'GetConstValue') return
    if (type === 'GetInputParam' || type === 'GetObjectArray') {
      const name = value[type === 'GetInputParam' ? 'ParamName' : 'arrParamName']
      if (typeof name !== 'string' || !name.trim() || name.trim() !== name) throw Error('视图参数引用缺少有效名称')
      names.add(name)
      return
    }
    for (const key of ['Fields','inputParams','ChildTables','Filter','JoinFilter','Filters','filters','ValueFun','valueFun','value']) {
      const child = value[key]
      if (typeof child === 'string' && ['ValueFun','valueFun','Filter','JoinFilter'].includes(key) && child.trim().startsWith('{')) {
        visit(parseJsonValue(child))
      } else visit(child)
    }
  }
  visit(design)
  return names
}

/** 每次以原参数视图的独立查询核实 pid、parid 和引用名称，保留编辑器草稿。 */
export async function readParameterNames(template: DataView, viewId: string): Promise<ReadonlyMap<string,string>> {
  const filter = DataViewFilter.condition({field:'pid',operator:'eq',value:{Type:'GetInputParam',ParamName:'viewId'}}).toJSON()
  const check = (view: DataView) => {
    if (view.destroyed || view.primaryKey !== 'parid' || view.queryContext['viewId'] !== viewId
      || view.dataTable?.modelBinding?.modelName !== '_Base_ParamList' || !view.queryConfig.allPages
      || JSON.stringify(view.filterExpression) !== JSON.stringify(filter)) throw Error('视图参数查询目标或范围已变化')
  }
  check(template)
  return withQueryView(template, 'logicPublicationParameters', async view => {
    check(view)
    await view.refresh()
    check(template); check(view)
    if (view.loadingError) throw view.loadingError
    if (view.requestState !== RequestState.Loaded || !view.isCompleteResult()) throw Error('视图参数读取不完整')
    const bindings = new Map<string, string>(), ids = new Set<string>()
    for (const row of view.rows) {
      const id = view.getPkKey(row), name = row['parname']
      if (['pid','parid','parname'].some(key => view.fieldAccess(row,key).read !== 'visible')
        || row['pid'] !== viewId || typeof id !== 'string' || !id.trim() || id !== row['parid'] || ids.has(id)
        || typeof name !== 'string' || !name.trim() || name.trim() !== name || bindings.has(name)) {
        throw Error('视图参数身份、名称或归属未确认')
      }
      ids.add(id); bindings.set(name,id)
    }
    return bindings
  })
}

/** 发布只比较本次实际引用的正式参数键。 */
export async function readParameterBindings(template: DataView, viewId: string, names: ReadonlySet<string>): Promise<string> {
  const bindings = await readParameterNames(template, viewId)
  return JSON.stringify([...names].map(name => {
    const id = bindings.get(name)
    if (!id) throw Error('视图参数引用没有对应的正式名称')
    return [name,id]
  }))
}

/** 发布和参数变更独立读取正式文件，不替换设计器的编辑内容。 */
export async function readStoredDesign(file: DataView, id: string): Promise<string> {
  return withQueryView(file,'logicPublicationDesign',async view=>{
    if(view.queryContext['viewId']!==id)throw Error('正式设计查询目标已变化')
    await view.refresh()
    if(view.loadingError)throw view.loadingError
    const row=view.rows[0]
    if(file.destroyed||file.queryContext['viewId']!==id||view.queryContext['viewId']!==id
      ||view.requestState!==RequestState.Loaded||view.rows.length!==1||!row||view.getPkKey(row)!==id
      ||row['viewId']!==id||view.fieldAccess(row,'designJson').read!=='visible'
      ||typeof row['designJson']!=='string')throw Error('正式设计已变化，请重新打开核对后再发布')
    return row['designJson']
  })
}
