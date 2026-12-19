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
  /** 复用当前编译程序进行声明类型解析的服务。 */
  declarationSchema: ClassModelDeclarationSchema
  /** 将源文件定位转换为仓内相对路径的根目录。 */
  repoRoot: string
  /** 是否将投影范围限制为已导出的声明。 */
  exportedOnly: boolean
  /** 遇到重复登记是否中止本次投影。 */
  failOnDuplicate: boolean
  /** 保存当前已生成的声明模型。 */
  models: Record<string, DtsTypeDeclarationModel>
  /** 按文件记录本次生成的模型入口。 */
  fileIndex: Record<string, string[]>
}>

/** 以当前源文件和类型名称定位本次投影所属的声明。 */
export type ProjectionSite = Readonly<{
  /** 同一轮声明投影共享的类型解析与索引状态。 */
  context: ProjectionContext
  /** 本次语法投影读取的声明文件节点。 */
  sourceFile: ts.SourceFile
  /** 在指定声明来源中查找的模型名称。 */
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
  /** 用于判定组件归属的目录。 */
  directory: string
  /** 由目录规则判定的组件模型级别。 */
  level: ComponentClassModelLevel
  /** 标识组件目录对应的架构层次。 */
  layer: ComponentClassModelLayer
}>

/** 从仓库路径、声明源文件和符号集合提取模块说明的输入。 */
export type DtsFileModuleSemanticCommand = Readonly<{
  /** 将源文件定位转换为仓内相对路径的根目录。 */
  repoRoot: string
  /** 本次语法投影读取的声明文件节点。 */
  sourceFile: ts.SourceFile
  /** 生成模块语义时使用的仓内源码路径。 */
  sourcePath: string
  /** 在当前模块中登记的符号列表。 */
  symbols: readonly string[]
}>

/** 将指定类声明及其源位置投影为模型的输入。 */
export type ClassDeclarationProjectionCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 将要提取成员的原始声明节点。 */
  node: ts.ClassDeclaration
}>

/** 读取接口声明成员和所属位置以构造模型的输入。 */
export type InterfaceDeclarationProjectionCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 将要提取成员的原始声明节点。 */
  node: ts.InterfaceDeclaration
}>

/** 结合对象结构与源类型节点提取属性说明的参数。 */
export type ObjectSchemaAttributesCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 由类型节点投影的结构约束，供补充派生属性。 */
  schema: ReturnType<typeof typeNodeToJsonSchema>
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.TypeNode
}>

/** 从类型字面量中提取属性的声明节点与目标位置。 */
export type TypeLiteralAttributesCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.TypeLiteralNode
}>

/** 从类型字面量中提取可调用成员的节点与目标位置。 */
export type TypeLiteralMethodsCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.TypeLiteralNode
}>

/** 解析一般类型节点的属性时提供的源节点和声明位置。 */
export type TypeNodeAttributesCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.TypeNode
}>

/** 解析一般类型节点的方法时提供的源节点和声明位置。 */
export type TypeNodeMethodsCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.TypeNode
}>

/** 提取类属性名称、类型与说明时使用的属性声明和位置。 */
export type PropertyMemberCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.PropertyDeclaration
}>

/** 聚合同名读写访问器以判断属性读写能力的参数。 */
export type AccessorMemberCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 按名称查找配对读写访问器的类成员集合。 */
  members: readonly ts.ClassElement[]
}>

/** 把属性签名映射到目标模型成员的名称、节点和位置。 */
export type PropertySignatureCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.PropertySignature
}>

/** 提取类方法参数和返回类型所需的方法声明及所属位置。 */
export type MethodMemberCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.MethodDeclaration
}>

/** 解析方法签名中的参数、返回类型和说明所需的上下文。 */
export type MethodSignatureCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.MethodSignature
}>

/** 将函数类型属性识别为可调用成员所需的属性签名与函数类型节点。 */
export type FunctionPropertySignatureCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.PropertySignature
  /** 决定成员形状与类型约束的语法节点。 */
  typeNode: ts.FunctionTypeNode
}>

/** 提取构造签名及参数说明的构造声明与所属位置。 */
export type ConstructorProjectionCommand = Readonly<{
  /** 当前声明所属的源文件、模型名与投影上下文。 */
  site: ProjectionSite
  /** 保留说明与声明位置的原始成员节点。 */
  member: ts.ConstructorDeclaration
}>

/** 用关系类别、原类型文本和目标名称建立声明间引用。 */
export type CreateDeclarationRelationCommand = Readonly<{
  /** 用于选择本项声明所遵循的解释规则。 */
  kind: ClassModelDeclarationRelationKind
  /** 保留声明关系所引用的原始类型文本。 */
  typeText: string
  /** 引用所指向的原声明名称。 */
  targetName?: string
}>