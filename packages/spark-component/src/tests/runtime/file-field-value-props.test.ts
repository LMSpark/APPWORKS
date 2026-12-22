// @vitest-environment node
import {existsSync, readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {compileScript, parse} from 'vue/compiler-sfc'
import {expect, it} from 'vitest'

const fields = ['FieldImage', 'FieldFileBrowser', 'FieldFilePath', 'FieldUpload']
const root = fileURLToPath(new URL('../../components/', import.meta.url)).replaceAll('\\', '/')

// 每组给编译器独立的模块路径，组内共享真实的类型文件和编译缓存，避免前一组污染下一组。
function compiler(variant: string, isProd: boolean) {
  const prefix = `${root}${variant}/`
  const source = (name: string) => name.replace(prefix, root)
  const fs = {
    fileExists: (name: string) => existsSync(source(name)),
    readFile: (name: string) => readFileSync(source(name), 'utf8'),
  }
  return (name: string, group: string) => {
    const filename = `${prefix}fields/data-components/${group}/${name}/${name}.vue`
    const {descriptor, errors} = parse(fs.readFile(filename), {filename})
    expect(errors).toEqual([])
    const output = compileScript(descriptor, {id: name, isProd, fs}).content
    return ['modelValue', 'value'].map(prop => {
      const match = output.match(new RegExp(`\\n\\s*${prop}:\\s*\\{([^}]*)\\}`))
      if (!match) throw Error(`${name} 未生成 ${prop}`)
      return match[1]
    })
  }
}

it.each([
  {first: 'FieldImage', control: 'FieldCheckbox', group: 'choice'},
  {first: 'FieldFilePath', control: 'FieldSwitch', group: 'value'},
  {first: 'FieldFileBrowser', control: 'FieldCheckTag', group: 'choice'},
])('keeps string values for file fields compiled around $control after $first', ({first, control, group}) => {
  for (const production of [true, false]) {
    const compile = compiler(`${control}-${production}`, production)
    const before = compile(first, 'file')
    for (const prop of compile(control, group)) expect(prop).toContain('Boolean')
    for (const name of fields) {
      const values = name === first ? before : compile(name, 'file')
      for (const prop of values) {
        expect(prop, name).not.toContain('Boolean')
        if (!production) expect(prop, name).toContain('String')
      }
    }
  }
})
