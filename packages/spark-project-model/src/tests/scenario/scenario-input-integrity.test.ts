import {expect, it} from 'vitest'
import {PageRuntime} from '../../page/runtime-page'
import {ScenarioViewConfig} from '../../scenario/scenario-view-config'

it('refuses an ambiguous scenario identity even when the last key matches', () => {
  expect(() => new ScenarioViewConfig('s','{"scenarioId":"other","scenarioId":"s","tables":{}}')).toThrow()
})

it('never rounds a scenario input before binding its query', () => {
  expect(() => PageRuntime.parseScenarioInputs('{"orders":{"id":9007199254740993}}')).toThrow()
  expect(PageRuntime.parseScenarioInputs('{"orders":{"id":"9007199254740993"}}')).toEqual({orders:{id:'9007199254740993'}})
})
