import {describe, expect, it, vi} from 'vitest'
import type {DataView} from '@spark-appworks/spark-data'
import {buildFlowDesignGraphLayout, parseFlowDesignGraphJson} from '@/platform-adapters/resources/system/workflow/manage'

function mockView(rows: DataView['rows']): DataView {
  return {getColumn:(name:string)=>rows.some(row=>Object.hasOwn(row,name))?{name}:undefined,fieldAccess:()=>({read:'visible'}),destroyed: false, rows, refresh: vi.fn(), queryContext: {}} as unknown as DataView
}

describe('flow design graph projection', () => {
  it('uses only current graph identities and exact edge endpoints for layout', () => {
    const pointsList = [{x:1,y:2},{x:3,y:4}]
    const nodeView = mockView([{rowid:'N1'},{rowid:'N2'}])
    const edgeView = mockView([{rowid:'E1',UpNodeID:'N1',NextNodeID:'N2'}])
    const documentText = JSON.stringify({
      nodes:[{id:'OTHER',x:1,y:1}],
      edges:[{id:'E1',sourceNodeId:'N2',targetNodeId:'N1',pointsList},{id:'OTHER',pointsList}],
    })
    const layout = buildFlowDesignGraphLayout({nodeView,edgeView,documentText,
      layoutOverride:{nodePositions:{OTHER:{x:7,y:9}},edgePaths:{OTHER:pointsList}}})
    expect(Object.keys(layout.nodePositions)).toEqual(['N1','N2'])
    expect(layout.edgePaths).toEqual({})
  })

  it('parses design json nodes and edges', () => {
    const parsed = parseFlowDesignGraphJson(JSON.stringify({
      nodes: [{id: 'N1', x: 100, y: 200}],
      edges: [{id: 'E1', pointsList: [{x: 1, y: 2}, {x: 3, y: 4}]}],
    }))
    expect(parsed?.nodes?.length).toBe(1)
    expect(parsed?.edges?.length).toBe(1)
  })

  it('builds renderer graph layout with json positions and grid fallback', () => {
    const documentText = JSON.stringify({nodes: [{id: 'N1', x: 50, y: 60}], edges: []})
    const nodes = mockView([{rowid: 'N1'}, {rowid: 'N2'}])
    const edges = mockView([])
    const layout = buildFlowDesignGraphLayout({documentText, nodeView: nodes, edgeView: edges})
    expect(layout.nodePositions['N1']).toEqual({x: 50, y: 60})
    expect(layout.nodePositions['N2']).toBeDefined()
  })
})

it('does not join points across a broken path or interpret null coordinates as zero', () => {
  const nodeView = mockView([{rowid:'A'}, {rowid:'B'}])
  const edgeView = mockView([{rowid:'E', UpNodeID:'A', NextNodeID:'B'}])
  const documentText = JSON.stringify({nodes:[{id:'A', x:null, y:2}],
    edges:[{id:'E', pointsList:[{x:1,y:2},{x:'invalid',y:2},{x:3,y:4}]}]})
  const layout = buildFlowDesignGraphLayout({nodeView, edgeView, documentText})
  expect(layout.edgePaths).toEqual({})
  expect(layout.nodePositions['A']).toEqual({x:120, y:80})
})

it('rejects non-finite session paths before persistence', () => {
  const nodeView = mockView([{rowid:'A'}, {rowid:'B'}])
  const edgeView = mockView([{rowid:'E', UpNodeID:'A', NextNodeID:'B'}])
  const layoutOverride = {edgePaths:{E:[{x:1,y:2},{x:NaN,y:4}]}}
  expect(() => buildFlowDesignGraphLayout({nodeView,edgeView,documentText:'',layoutOverride})).toThrow(/折线|坐标/)
})
