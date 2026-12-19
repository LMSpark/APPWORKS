import {describe, expect, it} from 'vitest'
import {assertDataSpaceSaveSuccess} from '../../query/formal-owner/save/save-result'
import {DataSpaceApiError} from '../../query/formal-owner/request/request-error'

describe('formal save outcome', () => {
  it.each([
    {Code: 200, code: 403}, {Code: 403, code: 200}, {Status: 200, status: 500},
    {Code: [200]}, {Code: [403]}, {Code: true}, {Code: null},
    {Type: 'success', type: 'error'}, {Type: ['success']},
    {Success: true, success: false}, {Success: 'false'}, {Code: 403, Success: true},
  ])('keeps ambiguous status unknown even with a matching receipt %j', flags => {
    const check = () => assertDataSpaceSaveSuccess({...flags, Result: {maplistedit: [{orders: [{id: 'K'}]}]}})
    expect(check).toThrow()
    expect(check).not.toThrow(DataSpaceApiError)
  })

  it('keeps a single explicit refusal distinct from a contradictory response', () => {
    expect(() => assertDataSpaceSaveSuccess({Code: 403, Message: 'denied'})).toThrow(DataSpaceApiError)
    expect(() => assertDataSpaceSaveSuccess({Code: 200, code: '200', Type: null, success: true})).not.toThrow()
  })

  it('preserves field diagnostics before the generic failure and checks the nested result', () => {
    const Extras = [{target: '更新失败字段', message: [{auth_status: '已办理'}]}]
    expect(() => assertDataSpaceSaveSuccess({Code: 200, Type: 'error', Extras})).toThrow('auth_status：已办理')
    expect(() => assertDataSpaceSaveSuccess({Code: 200, Result: {data: {Code: 200, status: 403}}})).toThrow('冲突')
  })
})
