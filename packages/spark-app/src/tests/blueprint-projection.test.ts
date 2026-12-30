import {expect, it} from 'vitest'
import type {ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {projectBlueprintNavigation} from '../navigation/blueprint-projection'

function node(nodeId:string, parentNodeId:string, projectId = 'APP'):ProjectBlueprintRecord {
  return {nodeId, parentNodeId, projectId, kind:'page', capability:{name:nodeId}, source:{},
    navigation:{title:'订单', target:'cfg:order', order:1, publishInMenu:true, showChildren:true, beginGroup:false}}
}

it('按原蓝图跨过未授权中间层核父级，不把同名或外应用节点补入候选', () => {
  const group = node('GROUP','ROOT')
  const records = [group, node('MID','GROUP'), node('ORDER','MID'), node('READY','ROOT'),
    node('OTHER','ROOT'), node('ORDER','ROOT','FOREIGN'), node('BAD','ROOT')]
  const grants = new Map([['ORDER','cfg:order'], ['READY','cfg:order'], ['BAD','cfg:other']])
  const project = (paused:string[], moved:string[]) => projectBlueprintNavigation({
    projectId:'APP', navigationRootId:'ROOT', records, grants, paused:new Set(paused), moved:new Set(moved),
    matchesEntry:(record, target) => record.navigation?.target === target,
  }).roots.map(row => row.nodeId)
  expect(project([],[])).toEqual(['ORDER','READY'])
  expect(project(['GROUP'],[])).toEqual(['READY'])
  expect(project([],['GROUP'])).toEqual(['READY'])
  expect(project([],[])).toEqual(['ORDER','READY'])
})
