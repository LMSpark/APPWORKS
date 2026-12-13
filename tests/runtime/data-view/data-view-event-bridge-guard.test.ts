import { describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import {effectScope,nextTick,shallowRef} from 'vue'
import {DataSet} from '@spark-appworks/spark-data'
import {useDataViewEventBridge} from '../../../packages/spark-component/src/components/containers/runtime/useDataViewEventBridge'
import { resolve } from 'node:path'

const TARGET_ROOT = resolve(process.cwd(), 'packages/spark-component/src/components/containers')
const ALLOWED_FILES = new Set([
  resolve(process.cwd(), 'packages/spark-component/src/components/containers/runtime/useDataViewEventBridge.ts'),
])

const DIRECT_EVENT_ON_PATTERNS = [
  "events.on('currentRowChanged'",
  "events.on('selectedRowsChanged'",
  "events.on('rowsChanged'",
]

function walkFiles(dir: string): string[] {
  const entries = readdirSync(dir)
  const result: string[] = []
  for (const name of entries) {
    const fullPath = resolve(dir, name)
    const stats = statSync(fullPath)
    if (stats.isDirectory()) {
      result.push(...walkFiles(fullPath))
      continue
    }
    if (fullPath.endsWith('.ts') || fullPath.endsWith('.vue')) {
      result.push(fullPath)
    }
  }
  return result
}

type Violation = {
  file: string
  pattern: string
  line: number
  snippet: string}

describe('DataView event bridge guard', () => {
  it('keeps direct DataView events.on subscriptions only inside useDataViewEventBridge', () => {
    const violations: Violation[] = []

    for (const filePath of walkFiles(TARGET_ROOT)) {
      if (ALLOWED_FILES.has(filePath)) continue
      const lines = readFileSync(filePath, 'utf8').split('\n')
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? ''
        for (const pattern of DIRECT_EVENT_ON_PATTERNS) {
          if (line.includes(pattern)) {
            violations.push({
              file: filePath.replace(`${TARGET_ROOT}\\`, '').replace(`${TARGET_ROOT}/`, ''),
              pattern,
              line: i + 1,
              snippet: line.trim(),
            })
          }
        }
      }
    }

    if (violations.length > 0) {
      const message = violations.map(
        (v) => `  ${v.file}:${v.line}\n    pattern : ${v.pattern}\n    snippet : ${v.snippet}`,
      ).join('\n\n')
      expect.fail(
        `Found ${violations.length} direct DataView event subscription(s) outside the bridge layer:\n\n${message}\n\nUse useDataViewEventBridge() instead.`,
      )
    }
  })
})

function bridgeView() {
  const data = DataSet.fromJson({scenarioId:'SCENE',tables:{Rows:{columns:[{name:'id',type:'string'}],
    views:{default:{autoLoad:false}}}}})
  const view = data.getView('Rows')!
  const on = vi.spyOn(view.events,'on')
  const off = vi.spyOn(view.events,'off')
  return {data,view,on,off}
}

describe('DataView bridge subscription lifetime', () => {
  it('removes exactly the original ten handlers per scope without detaching its sibling', async () => {
    const first = bridgeView(), second = bridgeView()
    const source = shallowRef(first.view)
    const left = effectScope(), right = effectScope()
    const seen = vi.fn(), sibling = vi.fn()
    const hooks = {onCurrentRowChanged:vi.fn(),onSelectedRowsChanged:vi.fn(),onRowsChanged:vi.fn(),
      onCleared:vi.fn(),onRequestStateChanged:vi.fn(),onSummaryChanged:vi.fn(),onSelectionSummaryChanged:vi.fn(),
      onMutatingChanged:vi.fn(),onConfigChanged:vi.fn(),onEditingChanged:seen}
    try {
      left.run(()=>useDataViewEventBridge({resolvedView:source,...hooks}))
      const original = first.on.mock.calls.slice()
      expect(new Set(original.map(([name])=>name)).size).toBe(10)
      right.run(()=>useDataViewEventBridge({resolvedView:shallowRef(first.view),onEditingChanged:sibling}))
      first.view.events.emit('editingChanged')
      source.value = second.view
      first.view.events.emit('selectedRowsChanged',[{id:'old'}],'old')
      first.view.events.emit('editingChanged')
      await nextTick()
      expect(first.off.mock.calls).toEqual(original)
      expect(second.on).toHaveBeenCalledTimes(10)
      second.view.events.emit('selectedRowsChanged',[{id:'new'}],'live')
      expect(hooks.onSelectedRowsChanged).toHaveBeenCalledTimes(1)
      expect(hooks.onSelectedRowsChanged).toHaveBeenCalledWith(expect.objectContaining({rows:[{id:'new'}],originatorId:'live'}))
      second.view.events.emit('editingChanged')
      left.stop()
      left.stop()
      expect(second.off.mock.calls).toEqual(second.on.mock.calls)
      second.view.events.emit('editingChanged')
      first.view.events.emit('editingChanged')
      expect(sibling).toHaveBeenCalledTimes(3)
      expect(seen.mock.calls.map(([event])=>event.view === first.view)).toEqual([true,false])
      right.stop()
      expect(first.off.mock.calls).toEqual(first.on.mock.calls)
    } finally {left.stop();right.stop();first.data.destroy();second.data.destroy()}
  })

  it.each(['current','stopped','rebound'])('routes async failures only to the originating subscription (%s)',async mode=>{
    const {data,view} = bridgeView()
    const source = shallowRef<typeof view | null>(view)
    const scope = effectScope()
    const onError = vi.fn()
    let fail: (error:Error)=>void = vi.fn()
    const pending = new Promise<void>((_,reject)=>{fail=reject})
    try {
      scope.run(()=>useDataViewEventBridge({resolvedView:source,onEditingChanged:()=>pending,onError}))
      view.events.emit('editingChanged')
      if(mode==='stopped') scope.stop()
      if(mode==='rebound') {
        source.value=null
        await nextTick()
        source.value=view
        await nextTick()
      }
      const error = Error('old event')
      fail(error)
      await pending.catch(()=>undefined)
      if(mode==='current') expect(onError).toHaveBeenCalledWith(error,{view,eventName:'editingChanged'})
      else expect(onError).not.toHaveBeenCalled()
    } finally {scope.stop();data.destroy()}
  })
})
