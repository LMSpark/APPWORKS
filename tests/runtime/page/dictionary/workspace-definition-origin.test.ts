// @vitest-environment node
import {describe, expect, it} from 'vitest'
import {fixture} from './workspace.fixture'

describe('dictionary definition and entry edits belong to the same workspace read', () => {
  it.each(['txt', 'exVal_4', 'ordIdx'])('keeps the draft for %s if the definition moves before save', async field => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      const value = field === 'ordIdx' ? 7 : '旧工作区草稿'
      workspace.entries.updateEditingValue('E1', field, value)
      http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
      await workspace.definition.refresh()
      await expect(workspace.saveData()).rejects.toThrow(/失效|变化/)
      expect(http.saves).toHaveLength(0)
      expect(workspace.entries.getEditingRow('E1')?.[field]).toBe(value)
      await workspace.load(true)
      workspace.entries.updateEditingValue('E1', field, value)
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(workspace.entries.rows[0]?.[field]).toBe(value)
    } finally {dataSet.destroy()}
  })

  it('does not start an entry under a separately refreshed definition', async () => {
    const {workspace, dataSet} = fixture()
    try {
      await workspace.load()
      await workspace.definition.refresh()
      await expect(workspace.addEntry()).rejects.toThrow(/失效|变化/)
      expect(workspace.pending).toBe(false)
    } finally {dataSet.destroy()}
  })

  it('retains an applied receipt when the dictionary moves before verification', async () => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'txt', '已写入的名称')
      http.failAfterWrite = true
      await expect(workspace.saveData()).rejects.toThrow()
      expect(workspace.requiresVerification).toBe(true)
      http.failAfterWrite = false
      http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
      await expect(workspace.load(true)).rejects.toThrow(/已确认.*勿重复提交.*变化/)
      expect(dataSet.saveJournal).toMatchObject({completed: true, views: [{state: 'applied'}]})
      expect(workspace.requiresVerification).toBe(false)
      expect(workspace.entryDefinitionCurrent).toBe(false)
      await workspace.load(true)
      expect(workspace.entryDefinitionCurrent).toBe(true)
      expect(http.saves).toHaveLength(1)
    } finally {dataSet.destroy()}
  })

  it.each(['duringWrite','readback'])('keeps a confirmed entry separate from a replaced definition (%s)', async phase => {
    const {workspace, http, dataSet} = fixture()
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'txt', '本次名称')
      http.afterResponse = async request => {
        if (request.url !== '/api/DataOperation/BatchTableOperateRequestByCRUD') return
        http.records['_Base_DictType']![0]!['AppId'] = 'OTHER'
        if (phase === 'duringWrite') await workspace.definition.refresh()
      }
      await expect(workspace.saveData()).rejects.toThrow(/已确认.*(变化|失效)/)
      expect(workspace.requiresVerification).toBe(false)
      expect(workspace.canApplyDisplayedOrder).toBe(false)
      expect(http.saves).toHaveLength(1)
      await workspace.load(true)
      expect(workspace.definition.rows[0]?.['AppId']).toBe('OTHER')
      expect(workspace.entries.rows[0]?.['txt']).toBe('本次名称')
      expect(http.saves).toHaveLength(1)
    } finally {dataSet.destroy()}
  })
})
