import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { inspectComponentConsumers } from '../../scripts/component-consumers'

it('locates both workflow picker references and checks their generated component declaration', async () => {
  const report = await inspectComponentConsumers(process.cwd(), 'r-user-picker')
  expect(report.catalogued).toBe(true)
  expect(report.definitions).toContainEqual(expect.objectContaining({ className: 'RUserPickerProps' }))
  const page = report.pages.find(item => item.file.endsWith('/flow-runtime/run-page/ui/tool/rule.json'))
  expect(page?.sha256).toMatch(/^[a-f0-9]{64}$/u)
  expect(page?.matches).toEqual(expect.arrayContaining([
    expect.objectContaining({ pointer: expect.stringContaining('/approval/nodes/'), props: expect.arrayContaining(['optionDataViewKey']) }),
    expect.objectContaining({ pointer: expect.stringContaining('/props/rules/') }),
  ]))
})

it('retains references to removed types without leaking values or masking a broken page', async () => {
  const root = mkdtempSync(join(tmpdir(), 'spark-consumers-'))
  try {
    for (const file of ['packages/spark-component/package.json', 'generated/dts-class-model/manifest.json']) {
      const target = join(root, file)
      mkdirSync(join(target, '..'), { recursive: true })
      copyFileSync(file, target)
    }
    const type = 'r-retired-example'
    for (const app of ['alpha', 'beta']) {
      const dir = join(root, 'src', app)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'rule.json'), JSON.stringify([
        { type, props: { onClick: 'private-value' } },
        { type: 'wrapper', props: { 'a/b~': { type, on: { change: 'private-value' } } } },
        { type: 'r-retired-example-extra' },
      ]))
    }
    const report = await inspectComponentConsumers(root, type)
    expect(report.catalogued).toBe(false)
    expect(report.pages.map(item => item.file)).toEqual(['src/alpha/rule.json', 'src/beta/rule.json'])
    for (const page of report.pages) expect(page.matches).toMatchObject([
      { pointer: '/0', listeners: ['onClick'] },
      { pointer: '/1/props/a~1b~0', listeners: ['change'] },
    ])
    expect(JSON.stringify(report)).not.toContain('private-value')
    writeFileSync(join(root, 'src/beta/rule.json'), '{')
    await expect(inspectComponentConsumers(root, type)).rejects.toThrow(/beta.*rule.json/u)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
