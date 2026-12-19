/**
 * @module @spark-appworks/spark-json-document:schema/schema-validator
 * 职责：提供 JSON Document/schema 处理中的 schema validator 能力，支撑 schema 标准化、审计和元数据保留。
 * 边界：只处理 JSON schema/document 结构，不耦合应用页面、Vue 组件或 AI 会话状态。
 * AI用途：校验或标准化配置 schema 时，用本模块确认 JSON 文档层的规则来源。
 */

import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js'
import { isRecord } from '@spark-appworks/spark-utils'
import { formatJsonPath, type JsonPath } from '../core/json-path'
import { isJsonObject, readJsonValue, type JsonParams, type JsonValue } from '../core/json-types'
import { attachJsonSchemaDefs } from './schema-attach'
import { ensureJsonSchema } from './schema-defs'
import type { JsonSchema, JsonSchemaObject } from './schema-types'

// ═══════════════════════════════════════════════════════════════
// 第 1 节 · 公共类型 — 校验结果
// ═══════════════════════════════════════════════════════════════

/** 单条校验问题 */
export type JsonValidationIssue = {
    /** 资源路径。 */
path: string
    /** 用户可读消息。 */
message: string
}

/** 校验结果：ok + issues 列表 */
export type JsonValidationResult = Readonly<{
  /** 校验是否通过；true 表示无问题，false 表示 issues 中至少有一条校验问题。 */
  ok: boolean
  /** 校验问题列表；ok 为 true 时为空数组，ok 为 false 时包含所有不满足 schema 的诊断条目。 */
  issues: readonly JsonValidationIssue[]
}>

/** 在需要继续执行的调用中携带本次校验过的 JSON 快照。 */
type ValidatedJson<T> = JsonValidationResult & Readonly<{
  /** 仅通过校验时返回。失败时不交付原始对象或部分字段。 */
  value?: T
}>

/** 校验选项：文档级 $defs 供 AJV 2020 原生解析 #/$defs/* $ref。 */
export type JsonSchemaValidateOptions = Readonly<{
  /** 附加到 schema 根的 $defs 映射表，键为定义名，值为对应 JSON Schema；用于解析 schema 内部的 #/$defs/* 引用。 */
  schemaDefs?: Readonly<Record<string, JsonSchema>>
}>

// ═══════════════════════════════════════════════════════════════
// 第 2 节 · AJV 实例 — 隔离文档标识，全量错误收集
// ═══════════════════════════════════════════════════════════════

const createValidator = () => new Ajv2020({
  allErrors: true,        // 收集所有错误，不只是第一个
  strict: false,          // 允许非标准关键字
  strictNumbers: true,    // 数字和整数声明均拒绝 NaN 与正负无穷
  validateSchema: true,   // 编译时校验 schema 自身合法性
  ownProperties: true,    // 缺失字段不由同名继承成员补齐
})

// ═══════════════════════════════════════════════════════════════
// 第 3 节 · 内部类型守卫 — 运行时结构判断
// ═══════════════════════════════════════════════════════════════

const anonymousValidator = createValidator()

/** AJV 会登记根和嵌套资源的标识。具名文档独立编译，不向下次校验提供隐式外部定义。 */
function compileDocument(schema: JsonSchema) {
  const revision = JSON.stringify(schema)
  return /"\$(?:id|anchor|dynamicAnchor)":/u.test(revision) ? createValidator().compile(schema) : compileAnonymous(schema, revision)
}

/** 只在编译失败时沿 Schema 关键字定位引用，不把 const、示例或默认值当成定义。 */
function referenceIssues(schema: JsonSchema, cause: unknown): JsonValidationIssue[] {
  const missing = isRecord(cause) ? cause['missingRef'] : undefined
  const conflict = cause instanceof Error ? /^reference "(.+)" resolves to more than one schema$/u.exec(cause.message)?.[1] : undefined
  const target = typeof missing === 'string' ? missing : conflict
  if (target === undefined) throw cause
  const keyword = conflict === undefined ? '$ref' : '$id'
  const message = conflict === undefined ? '当前文档缺少引用定义' : '当前文档的定义标识冲突'
  const issues: JsonValidationIssue[] = []
  const visit = (node: unknown, path: string, parent: string): void => {
    if (!isRecord(node)) return
    const resolve = anonymousValidator.opts.uriResolver.resolve
    const base = typeof node['$id'] === 'string' ? resolve(parent,node['$id']) : parent
    const ref = node[keyword]
    if (typeof ref === 'string' && target === (keyword === '$id' ? base : resolve(base,ref))) {
      issues.push({path: `${path}.${keyword}`, message})
    }
    for (const [key, child] of Object.entries(node)) {
      const next = `${path}.${key}`
      if (['properties','patternProperties','$defs','definitions','dependentSchemas'].includes(key) && isRecord(child)) {
        for (const [name, member] of Object.entries(child)) {
          visit(member, /^[a-zA-Z_$][\w$]*$/u.test(name) ? `${next}.${name}` : `${next}[${JSON.stringify(name)}]`, base)
        }
      } else if (['allOf','anyOf','oneOf','prefixItems'].includes(key) && Array.isArray(child)) {
        child.forEach((member,index) => visit(member,`${next}[${index}]`,base))
      } else if (['items','additionalProperties','contains','not','if','then','else','propertyNames','unevaluatedProperties','unevaluatedItems'].includes(key)) {
        visit(child,next,base)
      }
    }
  }
  visit(schema,'$','')
  return issues.length ? issues : [{path:'$',message}]
}

/** 是否为 type=object 的标准 JSON Schema 根 */
function isObjectSchemaRoot(value: unknown): value is JsonSchemaObject & { readonly type: 'object' } {
  return isRecord(value) && value['type'] === 'object'
}

function attachSchemaDefs(
  schema: unknown,
  defs?: Readonly<Record<string, JsonSchema>>,
): unknown {
  return attachJsonSchemaDefs(schema, defs)
}

// ═══════════════════════════════════════════════════════════════
// 第 4 节 · AJV error 参数安全访问器
// ═══════════════════════════════════════════════════════════════

function errorParam(error: ErrorObject, key: string): unknown {
  return isRecord(error.params) ? error.params[key] : undefined
}

function stringParam(error: ErrorObject, key: string): string | undefined {
  const value = errorParam(error, key)
  return typeof value === 'string' ? value : undefined
}

function numberParam(error: ErrorObject, key: string): number | undefined {
  const value = errorParam(error, key)
  return typeof value === 'number' ? value : undefined
}

function unknownArrayParam(error: ErrorObject, key: string): readonly unknown[] | undefined {
  const value = errorParam(error, key)
  return Array.isArray(value) ? value : undefined
}

// ═══════════════════════════════════════════════════════════════
// 第 5 节 · JsonSchemaValidator — 核心校验器（全 static）
// ═══════════════════════════════════════════════════════════════

/** 先核对业务值能否逐项表示为 JSON，再按文档级 Schema 校验同一快照，返回原始字段路径。 */
export class JsonSchemaValidator {
  /** 静态工具类禁止实例化。 */
  private constructor() {}

  // ── 公共 API ──

  /**
   * 校验反序列化后的 LLM 参数。
   *
   * 调用时序：
   *   1. LLM 返回 function call arguments（JSON 字符串）
   *   2. Host 层 parseJsonValue → params
   *   3. FunctionInvoker 调用本方法校验 params 是否符合 function.paramsSchema
   */
  static validateDeserializedParams(
    params: unknown,
    schema: unknown,
    options?: JsonSchemaValidateOptions,
  ): JsonValidationResult {
    const {ok, issues} = JsonSchemaValidator.readValidatedParams(params, schema, options)
    return {ok, issues}
  }

  /** 校验调用参数并交付同一次读取的对象。后续派发使用 value，避免再读原对象中的动态属性。 */
  static readValidatedParams(
    params: unknown,
    schema: unknown,
    options?: JsonSchemaValidateOptions,
  ): ValidatedJson<JsonParams> {
    // 步骤 ①：params 必须是普通 JSON 对象
    if (!isRecord(params)) {
      return {
        ok: false,
        issues: [{ path: '$', message: '参数必须是 JSON 对象' }],
      }
    }

    // 步骤 ②：schema 根必须是 type=object
    if (!isObjectSchemaRoot(schema)) {
      return {
        ok: false,
        issues: [{ path: '$', message: 'schema 根节点必须是 type=object 的标准 JSON Schema' }],
      }
    }

    // 步骤 ③④：AJV 编译并校验（$ref 由 AJV 2020 + 文档级 $defs 解析）
    const {ok, issues, value} = JsonSchemaValidator.readValidatedValue(params, schema, options)
    return ok && isJsonObject(value) ? {ok, issues, value} : {ok: false, issues}
  }

  /** 校验任意 JSON 值是否符合 JSON Schema。用于属性值与直调 function 参数兜底校验。 */
  static validateJsonValue(
    value: unknown,
    schema: JsonSchema,
    options?: JsonSchemaValidateOptions,
  ): JsonValidationResult {
    const {ok, issues} = JsonSchemaValidator.readValidatedValue(value, schema, options)
    return {ok, issues}
  }

  private static readValidatedValue(
    value: unknown,
    schema: JsonSchema,
    options?: JsonSchemaValidateOptions,
  ): ValidatedJson<JsonValue> {
    const document = ensureJsonSchema(attachSchemaDefs(schema, options?.schemaDefs))
    let validate
    try {
      validate = compileDocument(document)
    } catch (cause) {
      return {ok: false, issues: referenceIssues(document, cause)}
    }
    const issues: JsonValidationIssue[] = []
    const snapshot = readJsonValue(value, path => {
      issues.push({path: formatJsonPath(path), message: '该成员无法表示为 JSON 值'})
    })
    if (snapshot === undefined) return {ok: false, issues}
    if (validate(snapshot)) {
      return { ok: true, issues: [], value: snapshot }
    }
    return {
      ok: false,
      issues: (validate.errors ?? []).map(error => JsonSchemaValidator.issueFromAjvError(error, snapshot)),
    }
  }

  /**
   * 将校验问题格式化为中文诊断字符串。
   * 默认最多显示 5 条，超出时追加 "另有 N 个问题"。
   */
  static formatJsonValidationIssues(
    issues: readonly JsonValidationIssue[],
    maxCount = 5,
  ): string {
    if (issues.length === 0) return '参数校验通过'
    const head = issues.slice(0, maxCount).map(issue => `${issue.path} ${issue.message}`)
    const suffix = issues.length > maxCount ? `；另有 ${issues.length - maxCount} 个问题` : ''
    return `参数校验失败：${head.join('；')}${suffix}`
  }

  // ── 私有：AJV error → JsonValidationIssue ──

  /** 将 AJV error 对象转换为 JsonValidationIssue */
  private static issueFromAjvError(error: ErrorObject, value: unknown): JsonValidationIssue {
    const path = JsonSchemaValidator.pathFromAjvError(error, value)
    return {
      path,
      message: JsonSchemaValidator.messageFromAjvError(error),
    }
  }

  // ── 私有：JSON Pointer → $.a.b[0] 路径格式 ──

  /** 仅数组下标转成数字。对象键按原文保留，缺失或额外字段从父对象错误的参数取得。 */
  private static pathFromAjvError(error: ErrorObject, value: unknown): string {
    const path: JsonPath = []
    let current = value
    for (const token of error.instancePath.split('/').slice(1)) {
      const key = token.replace(/~1/gu, '/').replace(/~0/gu, '~')
      if (Array.isArray(current)) {
        const index = Number(key)
        path.push(index)
        current = current[index]
      } else {
        path.push(key)
        current = isRecord(current) ? current[key] : undefined
      }
    }
    let field = error.propertyName
    switch (error.keyword) {
      case 'required':
      case 'dependentRequired':
        field = stringParam(error, 'missingProperty')
        break
      case 'additionalProperties':
        field = stringParam(error, 'additionalProperty')
        break
      case 'unevaluatedProperties':
        field = stringParam(error, 'unevaluatedProperty')
        break
      case 'propertyNames':
        field = stringParam(error, 'propertyName')
        break
    }
    if (field !== undefined) path.push(field)
    return formatJsonPath(path)
  }

  // ── 私有：AJV error keyword → 中文诊断消息 ──

  /**
   * 将 AJV error keyword 映射为 LLM 可理解的中文消息。
   * 这是唯一的中文诊断映射点，便于统一调整措辞。
   */
  private static messageFromAjvError(error: ErrorObject): string {
    // schema: false 表示该字段被显式禁止
    if (error.schema === false || error.message === 'boolean schema is false') return '该字段在 LLM 参数中应省略'

    // 逐 keyword 映射
    if (error.keyword === 'required') return '缺少必填字段'
    if (error.keyword === 'additionalProperties') return '未声明的字段'
    if (error.keyword === 'type') {
      const type = stringParam(error, 'type')
      if (type === 'array') return '应为数组'
      if (type === 'object') return '应为对象'
      if (type === 'string') return '应为字符串'
      if (type === 'number' || type === 'integer') return '应为数字'
      if (type === 'boolean') return '应为布尔值'
      return type === undefined ? '类型不匹配' : `类型不匹配，期望 ${type}`
    }
    if (error.keyword === 'enum') {
      const allowedValues = unknownArrayParam(error, 'allowedValues')
      return Array.isArray(allowedValues)
        ? `必须是以下枚举之一: ${allowedValues.map(item => JSON.stringify(item)).join(' | ')}`
        : '必须是枚举允许值之一'
    }
    if (error.keyword === 'const') {
      const allowedValue = errorParam(error, 'allowedValue')
      return `必须等于 ${JSON.stringify(allowedValue)}`
    }
    if (error.keyword === 'maxLength') return `长度不能超过 ${numberParam(error, 'limit')}`
    if (error.keyword === 'minLength') return `长度不能少于 ${numberParam(error, 'limit')}`
    if (error.keyword === 'minimum') return `数值不能小于 ${numberParam(error, 'limit')}`
    if (error.keyword === 'maximum') return `数值不能大于 ${numberParam(error, 'limit')}`

    // 兜底：使用 AJV 原始消息
    return error.message ?? '不满足 JSON Schema'
  }
}

// AJV 按对象身份缓存。设计器可原地更新声明，只有同一份 JSON 内容才能复用编译结果。
const anonymousRevisions = new WeakMap<JsonSchemaObject, {revision: string; validate: ValidateFunction}>()

function compileAnonymous(schema: JsonSchema, revision: string) {
  if (typeof schema === 'boolean') return anonymousValidator.compile(schema)
  const previous = anonymousRevisions.get(schema)
  if (previous?.revision === revision) return previous.validate
  try {
    const validate = anonymousValidator.compile(schema)
    anonymousRevisions.set(schema, {revision, validate})
    return validate
  } finally {
    anonymousValidator.removeSchema(schema)
  }
}
