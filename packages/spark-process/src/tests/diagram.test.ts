import {expect, it} from 'vitest'
import {ApprovalLayout, WorkflowLayoutDocument} from '../index'

const current = {nodeIds:['N','B'], links:[{id:'E',source:'N',target:'B'}], override:undefined}

it('reads legacy approval files without making them editable workflow documents', () => {
  const source = JSON.stringify({nodes:[{id:'N',x:'4',y:'9'}], edges:[]})
  const graph = ApprovalLayout.read(JSON.stringify(source))
  expect(ApprovalLayout.project({...current,graph}).nodePositions['N']).toEqual({x:4,y:9})
  expect(() => WorkflowLayoutDocument.read(source)).toThrow()
  expect(() => WorkflowLayoutDocument.read(JSON.stringify(source))).toThrow()
})

it('rejects duplicate keys in raw JSON and mixed native graph ids', () => {
  for (const raw of ['{"nodes":[],"nodes":[],"edges":[]}', '{"nodes":[{"id":1},{"id":"1"}],"edges":[]}']) {
    expect(ApprovalLayout.read(raw)).toBeNull()
    expect(() => WorkflowLayoutDocument.read(raw)).toThrow()
  }
})

it('preserves unknown fields during a batch and checks each target exactly once', () => {
  const text = '{"extra":false,"nodes":[{"id":1,"custom":"keep"}],"edges":[{"id":"E","weight":1}]}'
  const nodes = [{id:1,x:0,y:1},{id:'B',x:2,y:2}]
  const edges = [{id:'E',pointsList:[{x:0,y:1},{x:2,y:2}]}]
  const result = WorkflowLayoutDocument.arrange(text,{nodes,edges})
  expect(JSON.parse(result)).toEqual({extra:false,nodes:[{...nodes[0],custom:'keep'},nodes[1]],edges:[{...edges[0],weight:1}]})
  expect(() => WorkflowLayoutDocument.arrange(text,{nodes:[...nodes,...nodes],edges})).toThrow(/重复/)
  expect(() => WorkflowLayoutDocument.arrange(text,{nodes:[{id:'1',x:0,y:0}],edges})).toThrow(/原生键/)
  expect(() => WorkflowLayoutDocument.arrange(text,{nodes,edges:[...edges,...edges]})).toThrow(/重复/)
})

it('keeps only current approval endpoints and does not bridge a broken segment', () => {
  const pointsList = [{x:1,y:0},{x:false,y:1},{x:3,y:4}]
  const graph = ApprovalLayout.read(JSON.stringify({nodes:[],edges:[{id:'E',pointsList}]}))
  expect(ApprovalLayout.project({...current,graph}).edgePaths).toEqual({})
  expect(ApprovalLayout.matchesEndpoints({sourceNodeId:'B',targetNodeId:'N'},'N','B')).toBe(false)
  expect(() => ApprovalLayout.project({...current,graph,override:{edgePaths:{E:[{x:1,y:2}]}}})).toThrow(/折线/)
})

it('projects a full arrangement and retains the previous text when there are no edits', () => {
  const nodes = Array.from({length:800},(_,id) => ({id,x:id*2,y:0}))
  const result = WorkflowLayoutDocument.arrange('{"nodes":[],"edges":[]}', {nodes,edges:[]})
  expect(WorkflowLayoutDocument.read(result).nodePositions['799']).toEqual({x:1598,y:0})
  expect(WorkflowLayoutDocument.arrange(result,{nodes:[],edges:[]})).toBe(result)
})

it('rejects a different native key before removing any node or edge', () => {
  const text = '{"nodes":[{"id":1}],"edges":[{"id":"2"}]}'
  expect(() => WorkflowLayoutDocument.remove(text,{nodes:['1'],edges:[]})).toThrow(/原生键/)
  expect(() => WorkflowLayoutDocument.remove(text,{nodes:[1],edges:[2]})).toThrow(/原生键/)
  expect(JSON.parse(WorkflowLayoutDocument.remove(text,{nodes:[1],edges:['2']}))).toEqual({nodes:[],edges:[]})
})
