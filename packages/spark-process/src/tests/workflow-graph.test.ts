import {describe, expect, it} from 'vitest'
import {assertWorkflowConnection, workflowExecutionOrder, workflowInputAncestors} from '../index'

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
