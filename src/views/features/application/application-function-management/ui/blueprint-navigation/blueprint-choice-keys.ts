/**
 * @module app:views/features/application/application-function-management/ui/blueprint-navigation/blueprint-choice-keys
 * 职责：蓝图页签按同一组字典视图加载、显示和复查导航、宿主及桌面选项。
 * 边界：仅寻址，不缓存条目或授予访问权限。
 * AI用途：修改字典选项时同步正式场景和消费字段。
 */
import type {DictionaryChoiceField} from '@spark-appworks/spark-reference-data'
import {buildDataViewKey, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'

const dictionaryKey = (viewId: string): DataViewKey => buildDataViewKey('_Base_DictData', viewId, LowcodeDictionary.editorScenarioId)

/** 桌面三个字段的字典视图，显示和提交复核共用。 */
export const desktopChoiceKeys = {
  AppPopupMode:dictionaryKey('Dict_Page_Popup'),
  AppType:dictionaryKey('Dict_Desktop_AppType'),
  IconStyle:dictionaryKey('DesktopStyle'),
} as const
/** 蓝图节点导航属性的原类型视图。 */
export const navigationChoiceKeys = {
  NavigationType:dictionaryKey('NavigationType'),
  NavigationShowType:dictionaryKey('NavigationShowType_Content'),
  ChildItemLocation:dictionaryKey('NavChildrenLocation'),
  HorizontalAlignment:dictionaryKey('Navigationposition'),
} as const

/** 导航宿主 paramType 文档的 type 取值来源。 */
export const hostParameterKey = dictionaryKey('DataCatalogParamType')

/** 由当前运行实例解析编辑和核验所用的同一候选视图。 */
export function blueprintChoiceFields(keys: typeof navigationChoiceKeys | typeof desktopChoiceKeys,
  resolve:(key:DataViewKey)=>DataView|undefined): readonly DictionaryChoiceField[] {
  return Object.entries(keys).map(([field,key])=>({field,options:()=>resolve(key)}))
}

/** 页签激活时需独立加载的全部选项。 */
export const blueprintChoiceKeys = [...Object.values(navigationChoiceKeys),hostParameterKey,...Object.values(desktopChoiceKeys)] as const
