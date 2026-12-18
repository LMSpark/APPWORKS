import {JsonSchemaValidator} from '@spark-appworks/spark-json-document'
import ts from 'typescript'
import {expect, it} from 'vitest'
import {paramsSchemaFromParameters} from '../../class-model/class-model/declaration/dts-type-schema'

function schema(parameters: string) {
  const file = ts.createSourceFile('planning.ts', `function plan(${parameters}) {}`, ts.ScriptTarget.Latest, true)
  const declaration = file.statements[0]
  if (!declaration || !ts.isFunctionDeclaration(declaration)) throw Error('缺少测试声明')
  return paramsSchemaFromParameters(declaration.parameters, file)
}

it('保留必填参数，不要求调用者提供 this、选填、默认值或剩余参数', () => {
  const input = schema('this: object, id: string, review: () => boolean, preview = false, note?: string, ...tags: string[]')
  expect(input.required).toEqual(['id', 'review'])
  expect(input.properties).not.toHaveProperty('this')
  expect(schema('preview?: boolean').required).toBeUndefined()
})

it('脚本入口按生成的参数约束拒绝漏项，同时保留显式的零和假', () => {
  const params = schema('count: number, enabled: boolean, note?: string')
  const validate = (args: Record<string, number | boolean>) =>
    JsonSchemaValidator.validateDeserializedParams(args, params, {}).ok
  expect(validate({count: 0})).toBe(false)
  expect(validate({enabled: false})).toBe(false)
  expect(validate({count: 0, enabled: false})).toBe(true)
})

it('按解构对象的字段保留必填项，允许省略带默认值的整个对象', () => {
  expect(schema('{id: key, note}: {id: string; note?: string}').required).toEqual(['id'])
  expect(schema('{id}: {id: string} = {id: "x"}').required).toBeUndefined()
})
