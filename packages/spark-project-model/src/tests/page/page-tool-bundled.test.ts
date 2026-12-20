import {describe, expect, it} from 'vitest'
import {PageTool} from '@spark-appworks/spark-project-model'

const files = {rule: '[]', script: '  // detail\n', style: ' .item { color: red } '}

describe('宿主内置页面工具', () => {
  it('同页两次装载不共享正文或加载状态，保持原文本且不赋予工作文件编辑权', () => {
    const first = PageTool.fromBundledFiles(' detail ', files)
    const second = PageTool.fromBundledFiles('detail', files)
    expect(first.toDefinition()).toEqual({pageId: 'detail', rule: [], script: files.script, css: files.style})
    expect(first.isDirty()).toBe(false)
    expect(() => first.setFileText('style.css', '')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')
    first.hydrateFileText('script.js', 'changed')
    first.markUnloaded()
    expect(second.toDefinition().script).toBe(files.script)
    expect(second.checkPageFileInventory()).toContain('缺少有效工作文件视图')
  })

  it('允许明确的空脚本和样式，拒绝无身份或规则损坏的工具', () => {
    const page = PageTool.fromBundledFiles('plain', {rule: '[]', script: '', style: ''})
    expect(page.toDefinition()).toEqual({pageId: 'plain', rule: [], script: undefined, css: undefined})
    expect(() => PageTool.fromBundledFiles(' ', files)).toThrow('pageId')
    expect(() => PageTool.fromBundledFiles('broken', {...files, rule: '{'})).toThrow()
  })

  it.each([['rule', 'rule.json'], ['script', 'script.js'], ['style', 'style.css']])('缺少 %s 不能用构造默认值补齐', (key, name) => {
    const missing = {...files}
    Reflect.deleteProperty(missing, key)
    expect(() => PageTool.fromBundledFiles('missing', missing)).toThrow(name)
  })
})
