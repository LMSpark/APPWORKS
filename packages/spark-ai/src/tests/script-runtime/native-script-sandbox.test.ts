import { describe, expect, it } from 'vitest'

import { executeModuleScript } from '../../agent/native-runtime/native-script-sandbox'

describe('executeModuleScript', () => {
  it('只访问脚本用到的属性，受限属性仍由原上下文拒绝', async () => {
    let denied = 0, reads = 0
    const source = Object.freeze({
      get restricted(): never { denied++; throw Error('超出范围') },
      get selected() { return ++reads },
      async submit() { return ['a'] },
    })
    const result = await executeModuleScript('return {same:ctx===this, ids:await this.submit(), first:ctx.selected, second:this.selected}', source)
    expect(result).toMatchObject({ok:true, data:{same:true, ids:['a'], first:1, second:1}})
    expect(denied).toBe(0)
    for (const script of ['return this.restricted','return ctx.restricted','return restricted']) {
      const error = await executeModuleScript(script, source)
      expect(error).toMatchObject({ok:false, checks:[{message:expect.stringContaining('超出范围')}]})
    }
    expect(denied).toBe(3)
    expect(reads).toBe(1)
    expect(await executeModuleScript('return this.selected', source)).toMatchObject({ok:true, data:2})
    expect(reads).toBe(2)
  })

  it('returns generic recovery hints without business method names', async () => {
    const result = await executeModuleScript(
      'await this.missingAction({ pageId: "demo" })',
      { missingAction: async () => { throw new Error('editDataSet is not a function') } },
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    const hint = result.checks?.[0]?.hint ?? ''
    expect(hint).toContain('model_action_guide')
    expect(hint).not.toContain('openPageDesign')
    expect(hint).not.toContain('editDataSet')
    expect(hint).not.toContain('editNodeTree')
  })

  it('rejects empty script bodies with generic shape guidance', async () => {
    const { executeAiNativeScript } = await import('../../agent/native-runtime/native-script-runner')
    const result = await executeAiNativeScript({
      instance: {},
      metadata: {
        schemaVersion: 1,
        rootApi: { kind: 'demo', name: 'Demo', description: 'demo', actions: [] },
      },
      script: '   ',
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    const hint = result.checks?.[0]?.hint ?? ''
    expect(hint).toContain('JavaScript async function body')
    expect(hint).not.toContain('openPageDesign')
  }, 60000)
})
