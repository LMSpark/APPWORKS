import {describe, expect, it} from 'vitest'
import {readWorkflowInstance, reconcileWorkflowReceipts, assertWorkflowConnection, workflowExecutionOrder, workflowInputAncestors} from '../index'

describe('technical workflow connections', () => {
  const graph = [
    {source: 'S', target: 'A'}, {source: 'S', target: 'B'},
    {source: 'A', target: 'C'}, {source: 'B', target: 'C'}, {source: 'C', target: 'E'},
  ]

  it('keeps saved traversal order at a branch and visits the common source only once', () => {
    expect(workflowExecutionOrder(graph, 'S')).toEqual(['S', 'A', 'C', 'E', 'B'])
    expect([...workflowInputAncestors(graph, 'E')]).toEqual(['S', 'A', 'B', 'C'])
    expect([...workflowInputAncestors(graph.slice(1), 'A')]).toEqual([])
  })

  it('rejects duplicate endpoints in the input path, execution graph and proposed connection', () => {
    const edge = {source: 'S', target: 'A'}
    const duplicate = [...graph, edge]
    expect(() => assertWorkflowConnection(graph, edge)).toThrow('连线重复')
    expect(() => workflowExecutionOrder(duplicate, 'S')).toThrow('连线重复')
    expect(() => workflowInputAncestors(duplicate, 'E')).toThrow('连线重复')
    expect([...workflowInputAncestors(duplicate, 'B')]).toEqual(['S'])
    expect(() => assertWorkflowConnection(graph.slice(1), edge)).not.toThrow()
  })

  it('rejects a return path while preserving the type of each endpoint', () => {
    const back = {source: 'E', target: 'S'}
    expect(() => assertWorkflowConnection(graph, back)).toThrow('形成环')
    expect(() => workflowExecutionOrder([...graph, back], 'S')).toThrow('存在环')
    expect(() => workflowInputAncestors([...graph, back], 'C')).toThrow('存在环')
    const typed = [{source: 0, target: '1'}]
    expect(() => assertWorkflowConnection(typed, {source: 1, target: 0})).not.toThrow()
    expect(() => assertWorkflowConnection(typed, {source: '1', target: 0})).toThrow('形成环')
  })
})

it('locates gaps in the original graph independently of failure, response order and conditional branches',()=>{
  const links = [{source:'S',target:'A'},{source:'A',target:'E'}]
  const graph = {nodeIds:['S','A','E'], requiredNodeIds:['S','A','E'], conditional:false, route:{start:'S',links}}
  const steps = [{nodeId:'E',failed:true,count:1,visibleCount:0},{nodeId:'S',failed:false,count:0,visibleCount:0}]
  expect(reconcileWorkflowReceipts({mode:'workflow',graph,steps})).toEqual({
    completeness:'partial',outcome:'failed',missing:['A'],disconnected:['E'],countGaps:['E'],failed:['E'],
  })
  const branch={...graph,conditional:true,requiredNodeIds:['S'],route:{start:'S',links:[...links,{source:'S',target:'E'}]}}
  expect(reconcileWorkflowReceipts({mode:'workflow',graph:branch,steps})).toMatchObject({
    completeness:'unverified',missing:[],disconnected:[],failed:['E'],
  })
  expect(reconcileWorkflowReceipts({mode:'node',graph,steps:steps.slice(1)})).toMatchObject({
    completeness:'complete',outcome:'success',missing:[],disconnected:[],
  })
})

it('reports visible execution states without turning missing, repeated or foreign steps into a successful run', () => {
  const run={rowid:'I',workflow_id:'D',status:'SUCCESS'}
  const node={rowid:'S',workflow_instance_id:'I',node_id:'N',status:'SUCCESS'}
  const target={instanceId:'I',definitionId:'D'}
  expect(readWorkflowInstance(run,[node],target)).toContain('节点 N 成功')
  expect(readWorkflowInstance({...run,status:'FAILED'},[{...node,status:'FAILED'}],target)).toContain('节点 N 失败')
  expect(readWorkflowInstance({...run,status:'RUNNING'},[],target)).toContain('执行中')
  expect(readWorkflowInstance(run,[],target)).toContain('未查到可见节点')
  for (const step of [{...node,workflow_instance_id:'other'},{...node,status:'missing'},{...node,node_id:''}]) {
    expect(()=>readWorkflowInstance(run,[step],target)).toThrow()
  }
  expect(()=>readWorkflowInstance(run,[node,node],target)).toThrow()
  expect(()=>readWorkflowInstance({...run,workflow_id:'X'},[node],target)).toThrow()
})
