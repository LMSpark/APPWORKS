/**
 * @module @spark-appworks/spark-ai:class-model/class-model/bundle/dts-bundle-type-meta-reader
 * 职责：把 shard JSON 中的 DtsTypeMeta、反射签名与方法参数字段解析成结构化类型元数据。
 * 边界：只做类型树 JSON 协议解析与 fail-fast 校验，不渲染签名、不解析 model 或 manifest 结构。
 * AI用途：方法参数或返回类型在 shard 中解析失败时，用本模块确认 type discriminator 与必填字段规则。
 */
import type { DtsReflectionSignature, DtsTypeMeta, MethodParameterMeta } from '../types'
import {
  readOptionalArray,
  readOptionalBoolean,
  readOptionalString,
  readRequiredArray,
  readRequiredString,
  requireJsonRecord,
} from './dts-bundle-json-primitives'

export function parseMethodParameterMeta(value: unknown, path: string): MethodParameterMeta {
  const record = requireJsonRecord(value, path)
  const flags = readOptionalParameterFlags(record, `${path}.flags`)
  const defaultValue = readOptionalDtsLiteralField(record, 'defaultValue', `${path}.defaultValue`)
  return {
    name: readRequiredString(record, 'name', `${path}.name`),
    type: readRequiredDtsTypeMeta(record, 'type', `${path}.type`),
    ...(flags === undefined ? {} : { flags }),
    ...(defaultValue === undefined ? {} : { defaultValue }),
  }
}

function readOptionalParameterFlags(
  record: Record<string, unknown>,
  path: string,
): MethodParameterMeta['flags'] | undefined {
  if (!Object.hasOwn(record, 'flags')) return undefined
  const flagsRecord = requireJsonRecord(record['flags'], path)
  const isOptional = readOptionalBoolean(flagsRecord, 'isOptional', `${path}.isOptional`)
  if (isOptional === undefined) return undefined
  return { isOptional }
}

export function readOptionalDtsTypeMeta(
  record: Record<string, unknown>,
  field: string,
  path: string,
): DtsTypeMeta | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  return parseDtsTypeMeta(record[field], path)
}

function readRequiredDtsTypeMeta(
  record: Record<string, unknown>,
  field: string,
  path: string,
): DtsTypeMeta {
  if (!Object.hasOwn(record, field)) {
    throw new Error(`Missing required field ${path}`)
  }
  return parseDtsTypeMeta(record[field], path)
}

function parseDtsTypeMeta(value: unknown, path: string): DtsTypeMeta {
  const record = requireJsonRecord(value, path)
  const type = readRequiredString(record, 'type', `${path}.type`)
  if (type === 'intrinsic') {
    return { type, name: readRequiredString(record, 'name', `${path}.name`) }
  }
  if (type === 'reference') {
    const sourcePath = readOptionalString(record, 'sourcePath', `${path}.sourcePath`)
    const refersToTypeParameter = readOptionalBoolean(record, 'refersToTypeParameter', `${path}.refersToTypeParameter`)
    const typeArguments = readOptionalArray({
      record,
      field: 'typeArguments',
      path: `${path}.typeArguments`,
      parseEntry: parseDtsTypeMeta,
    })
    return {
      type,
      name: readRequiredString(record, 'name', `${path}.name`),
      ...(sourcePath === undefined ? {} : { sourcePath }),
      ...(refersToTypeParameter === undefined ? {} : { refersToTypeParameter }),
      ...(typeArguments === undefined ? {} : { typeArguments }),
    }
  }
  const readonlyFlag = (type === 'array' || type === 'tuple') && readOptionalBoolean(record, 'isReadonly', `${path}.isReadonly`) === true
    ? {isReadonly: true} : {}
  if (type === 'array') {
    return { type, ...readonlyFlag, elementType: readRequiredDtsTypeMeta(record, 'elementType', `${path}.elementType`) }
  }
  if (type === 'union' || type === 'intersection') {
    return {
      type,
      types: readRequiredArray({
        record,
        field: 'types',
        path: `${path}.types`,
        parseEntry: parseDtsTypeMeta,
      }),
    }
  }
  if (type === 'literal') {
    return { type, value: readRequiredDtsLiteralValue(record, 'value', `${path}.value`) }
  }
  if (type === 'optional') {
    return { type, elementType: readRequiredDtsTypeMeta(record, 'elementType', `${path}.elementType`) }
  }
  if (type === 'rest') {
    return { type, elementType: readRequiredDtsTypeMeta(record, 'elementType', `${path}.elementType`) }
  }
  if (type === 'tuple') {
    return {
      type, ...readonlyFlag,
      elements: readRequiredArray({
        record,
        field: 'elements',
        path: `${path}.elements`,
        parseEntry: parseDtsTypeMeta,
      }),
    }
  }
  if (type === 'reflection') {
    const declarationRecord = requireJsonRecord(record['declaration'], `${path}.declaration`)
    return {
      type,
      declaration: {
        signatures: readRequiredArray({
          record: declarationRecord,
          field: 'signatures',
          path: `${path}.declaration.signatures`,
          parseEntry: parseDtsReflectionSignature,
        }),
      },
    }
  }
  if (type === 'unknown') {
    return { type, name: readRequiredString(record, 'name', `${path}.name`) }
  }
  throw new Error(`Invalid DTS type discriminator at ${path}.type: ${type}`)
}

function parseDtsReflectionSignature(value: unknown, path: string): DtsReflectionSignature {
  const record = requireJsonRecord(value, path)
  return {
    parameters: readRequiredArray({
      record,
      field: 'parameters',
      path: `${path}.parameters`,
      parseEntry: parseMethodParameterMeta,
    }),
    type: readRequiredDtsTypeMeta(record, 'type', `${path}.type`),
  }
}

function readOptionalDtsLiteralField(
  record: Record<string, unknown>,
  field: string,
  path: string,
): string | number | boolean | null | undefined {
  if (!Object.hasOwn(record, field)) return undefined
  return readRequiredDtsLiteralValue(record, field, path)
}

function readRequiredDtsLiteralValue(
  record: Record<string, unknown>,
  field: string,
  path: string,
): string | number | boolean | null {
  if (!Object.hasOwn(record, field)) throw new Error(`Missing required field ${path}`)
  const value = record[field]
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return value
  throw new Error(`Expected ${path} to be a string, number, boolean, or null`)
}
