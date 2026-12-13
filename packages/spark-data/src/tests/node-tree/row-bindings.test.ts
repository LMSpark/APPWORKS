import {expect, it} from 'vitest'
import {visitSparkNodeDataViewBindings} from '../../node-tree/spark-node-tree-visit-bindings'

it('keeps row fields on their own view when options and actions share the component', () => {
  const seen: Array<[string, string | undefined]> = []
  visitSparkNodeDataViewBindings([{id:'status', type:'r-select', props:{
    dataViewKey:'S@Orders@list', dataField:'status', optionDataViewKey:'S@States@list',
    on:{change:{action:'refresh',dataViewKey:'S@History@list'}},
    options:[{dataViewKey:'payload',dataField:'unexpected'}],
  }}], (key, _replace, field) => seen.push([key,field]))
  expect(seen).toHaveLength(3)
  expect(seen).toContainEqual(['S@Orders@list','status'])
  expect(seen).toContainEqual(['S@States@list',undefined])
  expect(seen).toContainEqual(['S@History@list',undefined])
})
