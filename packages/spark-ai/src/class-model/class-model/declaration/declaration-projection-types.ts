/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/declaration-projection-types
 * 职责：声明 DTS 投影链路的 ProjectionContext、ProjectionSite 与各投影命令类型。
 * 边界：仅类型定义，不执行 AST 遍历或模型注册。
 * AI用途：拆分 project-from-declarations 时，用本模块确认各投影函数的入参合同。
 */
import type ts from 'typescript'

import type { ClassModelDeclarationSchema } from '../schema/class-model-declaration-schema'
import type { typeNodeToJsonSchema } from './dts-type-schema'
import type {
  ClassModelDeclarationRelationKind,
  ComponentClassModelLayer,
  ComponentClassModelLevel,
  DtsTypeDeclarationModel,
  SourceProvenanceMeta,
} from '../types'

/** 声明投影共用的结构解析器、导出策略、重复检查和模型索引。 */
export type ProjectionContext = Readonly<{
  declarationSchema: ClassModelDeclarationSchema
  repoRoot: string
  exportedOnly: boolean
  failOnDuplicate: boolean
  models: Record<string, DtsTypeDeclarationModel>
  fileIndex: Record<string, string[]>
}>

/** 以当前源文件和类型名称定位本次投影所属的声明。 */
export type ProjectionSite = Readonly<{
  context: ProjectionContext
  sourceFile: ts.SourceFile
  className: string
}>

/** Project Dts Source File Projection Options 的调用配置。 */
export type ProjectDtsSourceFileProjectionOptions = Readonly<{
  /** 仓库根目录的绝对路径，用于归一化 .d.ts 文件路径为 repo 相对路径。 */
  repoRoot: string
  /** 待投影 .d.ts 文件的绝对路径。 */
  absolutePath: string
  /** TypeScript SourceFile AST 实例（已解析完成）。 */
  sourceFile: ts.SourceFile
  /** 是否仅投影 export 声明；默认 false 时投影全部顶层声明。 */
  exportedOnly?: boolean
  /** 与 sourceFile 所属编译程序一致的声明数据投影器。 */
  declarationSchema: ClassModelDeclarationSchema
}>

/** 由组件声明来源提取的归属信息，供模型目录追踪来源。 */
export type ComponentProvenanceMeta = Pick<
  SourceProvenanceMeta,
  'componentName' | 'componentType' | 'componentLevel' | 'componentLayer' | 'componentDirectory'
>

/** 按组件目录记录的层次和分层归属。 */
export type ComponentDirectoryClassification = Readonly<{
  directory: string
  level: ComponentClassModelLevel
  layer: ComponentClassModelLayer
}>

/** 从仓库路径、声明源文件和符号集合提取模块说明的输入。 */
export type DtsFileModuleSemanticCommand = Readonly<{
  repoRoot: string
  sourceFile: ts.SourceFile
  sourcePath: string
  symbols: readonly string[]
}>

/** 将指定类声明及其源位置投影为模型的输入。 */
export type ClassDeclarationProjectionCommand = Readonly<{
  site: ProjectionSite
  node: ts.ClassDeclaration
}>

/** 读取接口声明成员和所属位置以构造模型的输入。 */
export type InterfaceDeclarationProjectionCommand = Readonly<{
  site: ProjectionSite
  node: ts.InterfaceDeclaration
}>

/** 结合对象结构与源类型节点提取属性说明的参数。 */
export type ObjectSchemaAttributesCommand = Readonly<{
  site: ProjectionSite
  schema: ReturnType<typeof typeNodeToJsonSchema>
  typeNode: ts.TypeNode
}>

/** 从类型字面量中提取属性的声明节点与目标位置。 */
export type TypeLiteralAttributesCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeLiteralNode
}>

/** 从类型字面量中提取可调用成员的节点与目标位置。 */
export type TypeLiteralMethodsCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeLiteralNode
}>

/** 解析一般类型节点的属性时提供的源节点和声明位置。 */
export type TypeNodeAttributesCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeNode
}>

/** 解析一般类型节点的方法时提供的源节点和声明位置。 */
export type TypeNodeMethodsCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeNode
}>

/** 提取类属性名称、类型与说明时使用的属性声明和位置。 */
export type PropertyMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertyDeclaration
}>

/** 聚合同名读写访问器以判断属性读写能力的参数。 */
export type AccessorMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  members: readonly ts.ClassElement[]
}>

/** 把属性签名映射到目标模型成员的名称、节点和位置。 */
export type PropertySignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertySignature
}>

/** 提取类方法参数和返回类型所需的方法声明及所属位置。 */
export type MethodMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.MethodDeclaration
}>

/** 解析方法签名中的参数、返回类型和说明所需的上下文。 */
export type MethodSignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.MethodSignature
}>

/** 将函数类型属性识别为可调用成员所需的属性签名与函数类型节点。 */
export type FunctionPropertySignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertySignature
  typeNode: ts.FunctionTypeNode
}>

/** 提取构造签名及参数说明的构造声明与所属位置。 */
export type ConstructorProjectionCommand = Readonly<{
  site: ProjectionSite
  member: ts.ConstructorDeclaration
}>

/** 用关系类别、原类型文本和目标名称建立声明间引用。 */
export type CreateDeclarationRelationCommand = Readonly<{
  kind: ClassModelDeclarationRelationKind
  typeText: string
  targetName?: string
}>