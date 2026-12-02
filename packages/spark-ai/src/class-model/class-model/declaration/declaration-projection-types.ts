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

export type ProjectionContext = Readonly<{
  declarationSchema: ClassModelDeclarationSchema
  repoRoot: string
  exportedOnly: boolean
  failOnDuplicate: boolean
  models: Record<string, DtsTypeDeclarationModel>
  fileIndex: Record<string, string[]>
}>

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

export type ComponentProvenanceMeta = Pick<
  SourceProvenanceMeta,
  'componentName' | 'componentType' | 'componentLevel' | 'componentLayer' | 'componentDirectory'
>

export type ComponentDirectoryClassification = Readonly<{
  directory: string
  level: ComponentClassModelLevel
  layer: ComponentClassModelLayer
}>

export type DtsFileModuleSemanticCommand = Readonly<{
  repoRoot: string
  sourceFile: ts.SourceFile
  sourcePath: string
  symbols: readonly string[]
}>

export type ClassDeclarationProjectionCommand = Readonly<{
  site: ProjectionSite
  node: ts.ClassDeclaration
}>

export type InterfaceDeclarationProjectionCommand = Readonly<{
  site: ProjectionSite
  node: ts.InterfaceDeclaration
}>

export type ObjectSchemaAttributesCommand = Readonly<{
  site: ProjectionSite
  schema: ReturnType<typeof typeNodeToJsonSchema>
  typeNode: ts.TypeNode
}>

export type TypeLiteralAttributesCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeLiteralNode
}>

export type TypeLiteralMethodsCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeLiteralNode
}>

export type TypeNodeAttributesCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeNode
}>

export type TypeNodeMethodsCommand = Readonly<{
  site: ProjectionSite
  typeNode: ts.TypeNode
}>

export type PropertyMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertyDeclaration
}>

export type AccessorMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  members: readonly ts.ClassElement[]
}>

export type PropertySignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertySignature
}>

export type MethodMemberCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.MethodDeclaration
}>

export type MethodSignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.MethodSignature
}>

export type FunctionPropertySignatureCommand = Readonly<{
  site: ProjectionSite
  memberName: string
  member: ts.PropertySignature
  typeNode: ts.FunctionTypeNode
}>

export type ConstructorProjectionCommand = Readonly<{
  site: ProjectionSite
  member: ts.ConstructorDeclaration
}>

export type CreateDeclarationRelationCommand = Readonly<{
  kind: ClassModelDeclarationRelationKind
  typeText: string
  targetName?: string
}>