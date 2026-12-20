// @vitest-environment node
import {describe, expect, it} from 'vitest'
import {fixture, initialEntry} from './workspace.fixture'

describe('dictionary uniqueness at the receiving model type', () => {
  it('blocks a type change that would merge two stored text codes', async () => {
    const {workspace, http, dataSet} = fixture()
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: '-0.0'})
    try {
      await workspace.load()
      workspace.definition.updateEditingValue('D1', 'dictionaryType', '1')
      await expect(workspace.saveDesign()).rejects.toThrow('编码重复')
      expect(http.saves).toHaveLength(0)
      expect(workspace.definition.getEditingRow('D1')?.['dictionaryType']).toBe('1')
      expect(http.records['_Base_DictType']![0]?.['dictionaryType']).toBe('0')
    } finally {dataSet.destroy()}
  })

  it.each([
    ['1', '01'], ['+1.50', '15e-1'], ['9007199254740992', '9007199254740993'],
  ])('prevents a second numeric code %s from being staged as %s', async (existing, equivalent) => {
    const {workspace, http, dataSet} = fixture()
    http.records['_Base_DictType']![0]!['dictionaryType'] = '1'
    http.records['_Base_DictData']![0]!['val'] = existing
    try {
      await workspace.load()
      const candidates = [{val: '2', txt: '可用'}, {val: equivalent, txt: '冲突'}]
      expect(workspace.entryAppendError(candidates)).toContain('编码重复')
      await expect(workspace.appendEntries(candidates)).rejects.toThrow('编码重复')
      expect(workspace.entries.rows).toHaveLength(1)
      expect(workspace.pending).toBe(false)
      expect(http.saves).toHaveLength(0)
    } finally {dataSet.destroy()}
  })

  it('rejects equivalent numeric candidates within a batch but retains different text codes', async () => {
    for (const type of ['1', '0']) {
      const {workspace, http, dataSet} = fixture()
      http.records['_Base_DictType']![0]!['dictionaryType'] = type
      try {
        await workspace.load()
        const values = [{val: '001', txt: '一'}, {val: '1e0', txt: '另一项'}]
        if (type === '1') {
          await expect(workspace.appendEntries(values)).rejects.toThrow('编码重复')
          expect(workspace.entries.rows).toHaveLength(1)
          expect(http.saves).toHaveLength(0)
        } else {
          await workspace.appendEntries(values)
          await workspace.saveData()
          expect(http.records['_Base_DictData']!.map(row => row['val'])).toEqual(['00', '001', '1e0'])
        }
      } finally {dataSet.destroy()}
    }
  })

  it('checks the final edited codes, keeps a collision correctable and preserves their original spelling', async () => {
    const {workspace, http, dataSet} = fixture()
    http.records['_Base_DictType']![0]!['dictionaryType'] = '1'
    http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: '1'})
    try {
      await workspace.load()
      workspace.entries.updateEditingValue('E1', 'val', '1.00')
      await expect(workspace.saveData()).rejects.toThrow('编码重复')
      expect(http.saves).toHaveLength(0)
      expect(workspace.entries.getEditingRow('E1')?.['val']).toBe('1.00')
      workspace.entries.updateEditingValue('E2', 'val', '+0')
      await workspace.saveData()
      expect(http.saves).toHaveLength(1)
      expect(http.records['_Base_DictData']!.map(row => row['val'])).toEqual(['1.00', '+0'])
      const reopened = fixture(http)
      try {
        await reopened.workspace.load()
        expect(reopened.workspace.entries.rows.map(row => row['val'])).toEqual(['1.00', '+0'])
        expect(reopened.workspace.entryAppendError([{val: '01', txt: '复查'}])).toContain('编码重复')
        expect(http.saves).toHaveLength(1)
      } finally {reopened.dataSet.destroy()}
    } finally {dataSet.destroy()}
  })
})

it('retains a legacy numeric collision during label-only maintenance and allows correcting one of its codes', async () => {
  const {workspace, http, dataSet} = fixture()
  http.records['_Base_DictType']![0]!['dictionaryType'] = '1'
  http.records['_Base_DictData']!.push({...initialEntry, rowid: 'E2', val: '0.0'})
  try {
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'txt', '旧名称修订')
    await workspace.saveData()
    expect(http.saves[0]?.data).toMatchObject([{CrudModel: {Changed: [{rowid: 'E1', txt: '旧名称修订'}]}}])
    workspace.entries.updateEditingValue('E2', 'val', '2e-1')
    await workspace.saveData()
    expect(http.records['_Base_DictData']!.map(row => row['val'])).toEqual(['00', '2e-1'])
  } finally {dataSet.destroy()}
})
