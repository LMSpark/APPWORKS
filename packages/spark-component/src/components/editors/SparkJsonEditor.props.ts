/**
 * @module @spark-appworks/spark-component:components/editors/SparkJsonEditor.props
 * 职责：声明JSON 编辑器的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为JSON 编辑器生成页面属性，排除宿主注入值。
 */
import type { JSONSchema, JSONSchemaDefinitions } from 'vanilla-jsoneditor'

/** JSON 编辑器配置。 */
export type SparkJsonEditorProps = {
  /** JSON 字符串内容 */
  modelValue?: string
  /** 是否只读 */
  readOnly?: boolean
  /** 编辑器高度 */
  height?: number | string
  /** 编辑模式 */
  mode?: 'text' | 'tree' | 'table'
  /** 缩进空格数 */
  indentation?: number | string
  /** Tab 缩进空格数 */
  tabSize?: number
  /** 是否显示主菜单栏 */
  mainMenuBar?: boolean
  /** 是否显示导航栏 */
  navigationBar?: boolean
  /** 是否显示状态栏 */
  statusBar?: boolean
  /** 是否提示格式化 */
  askToFormat?: boolean
  /** JSON Schema 校验规则 */
  schema?: JSONSchema | null
  /** JSON Schema 定义引用 */
  schemaDefinitions?: JSONSchemaDefinitions | null
  /** 是否启用 Schema 校验 */
  enableSchemaValidation?: boolean
  /** 是否启用 Schema 枚举渲染 */
  enableSchemaEnumRenderer?: boolean}
