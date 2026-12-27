/**
 * @module app:lowcode/resources/semi-structured/excel-import/catalog/template-locator
 * 职责：按方案绑定与正式路径定位本租户 Excel 原件。
 * 边界：不接受其他目录、展示文件名或跨租户路径。
 * AI用途：引用维护和正式导入共用相同的文件定位规则。
 */
import {isFileBasename} from '@spark-appworks/spark-files'

/** 只接受当前租户上传目录下的单文件，读取端不替换或拼接租户。 */
export function excelTemplateLocator(templatePath:string, tenant:string|undefined) {
  if (!tenant?.trim() || tenant!==tenant.trim()) throw Error('模板路径不能定位')
  const prefix = `/${tenant}/xlsxtemp/`
  if (!templatePath.startsWith(prefix) || templatePath!==templatePath.trim()) throw Error('模板路径不能定位')
  const fileName = templatePath.slice(prefix.length)
  if (!isFileBasename(fileName)) throw Error('模板路径不能定位')
  return {appType:'xlsxtemp', customPath:'xlsxtemp', fileName} as const
}

/** 上传、重新打开和解除时必须保持一致的原方案字段。 */
export const bindingFields=['coding','dataSetId','transform_enabled'] as const

/** 仅用于区分服务原值及缺失状态。三个属性不能省略，禁止推导开关或补写默认值。 */
export type SchemeBinding=Readonly<{
  /** 原方案保存的业务编号，新增尚未领号时允许为空。 */
  coding:string|null|undefined
  /** 已绑定的目标数据空间键，保留原选项的空值状态。 */
  dataSetId:string|null|undefined
  /** 转换开关仅按服务原类型比对，目录未投影时保持未提供。 */
  transform_enabled:boolean|string|number|null|undefined
}>

/** 保留三项原始值。SQL 空值不同于未投影，数字开关不同于文本。 */
export function schemeBinding(row:Readonly<Record<string,unknown>>):SchemeBinding{
  const {coding,dataSetId,transform_enabled:enabled}=row
  if(coding!==null&&coding!==undefined&&typeof coding!=='string'||dataSetId!==null&&dataSetId!==undefined&&typeof dataSetId!=='string'
    ||enabled!==null&&enabled!==undefined&&typeof enabled!=='boolean'&&typeof enabled!=='string'&&typeof enabled!=='number'){
    throw Error('模板绑定字段类型不符')
  }
  return Object.freeze({coding,dataSetId,transform_enabled:enabled})
}

/** 复查期间任一绑定值或类型变化都要求重新确认。 */
export function sameBinding(before:SchemeBinding,after:SchemeBinding):boolean{
  return bindingFields.every(field=>Object.is(before[field],after[field]))
}
