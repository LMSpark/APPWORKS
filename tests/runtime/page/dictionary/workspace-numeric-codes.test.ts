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

it('两个独立工作区交错提交时复查同类型已占编码，原草稿可改正后独立重开', async () => {
  const first = fixture(), {http} = first, second = fixture(http), reopened = fixture(http)
  http.records['_Base_DictType']![0]!['dictionaryType'] = '1'
  try {
    await Promise.all([first.workspace.load(), second.workspace.load()])
    second.workspace.entries.updateEditingValue('E1', 'val', '1e0')
    await first.workspace.appendEntries([{val: '01', txt: '另一人已提交'}])
    await first.workspace.saveData()
    await expect(second.workspace.saveData()).rejects.toThrow('编码重复')
    expect(http.saves).toHaveLength(1)
    expect(second.workspace.entries.getEditingPatch('E1')).toEqual({val: '1e0'})
    second.workspace.entries.updateEditingValue('E1', 'val', '2')
    await second.workspace.saveData()
    await reopened.workspace.load()
    expect(reopened.workspace.entries.rows.map(row => row['val']).sort()).toEqual(['01', '2'])
    expect(http.saves).toHaveLength(2)
  } finally {for (const item of [first, second, reopened]) item.dataSet.destroy()}
})

it.each(['应用', '编码类型', '原值', '不可读', '不可写', '核验中改稿', '新行占码'])('复核发现%s已变时保留草稿，绝不派发', async mode => {
  const {workspace, http, dataSet} = fixture()
  try {
    await workspace.load()
    workspace.entries.updateEditingValue('E1', 'val', 'abc')
    const header = http.records['_Base_DictType']![0]!, entries = http.records['_Base_DictData']!
    if (mode === '应用') header['AppId'] = 'OTHER'
    if (mode === '编码类型') header['dictionaryType'] = '1'
    if (mode === '原值') entries[0]!['val'] = 'other'
    if (mode === '不可读') http.hidden = ['val']
    if (mode === '不可写') http.denied = ['val']
    if (mode === '新行占码') entries.push({...initialEntry, rowid:'E2', val:'ABC'})
    if (mode === '核验中改稿') http.beforeRead = async () => {
      delete http.beforeRead
      workspace.entries.updateEditingValue('E1', 'txt', '保留新稿')
    }
    await expect(workspace.saveData()).rejects.toThrow()
    expect(http.saves).toHaveLength(0)
    expect(workspace.entries.getEditingPatch('E1')).toMatchObject({val:'abc'})
    if (mode === '核验中改稿') expect(workspace.entries.getEditingPatch('E1')?.['txt']).toBe('保留新稿')
  } finally {dataSet.destroy()}
})

it('字典原来为空时仍须复查类型调整，不能漏掉随后写入的非数值条目', async () => {
  const {workspace, http, dataSet} = fixture()
  http.records['_Base_DictData'] = []
  try {
    await workspace.load()
    workspace.definition.updateEditingValue('D1','dictionaryType','1')
    http.records['_Base_DictData'].push({...initialEntry,val:'abc'})
    await expect(workspace.saveDesign()).rejects.toThrow('范围已变化')
    expect(workspace.definition.getEditingPatch('D1')).toEqual({dictionaryType:'1'})
    expect(http.saves).toHaveLength(0)
  } finally {dataSet.destroy()}
})

it('暂存后按原值核对，拒绝覆盖另一人的改码，原编码恢复后只提交一次', async () => {
  const {workspace, http, dataSet} = fixture()
  try {
    await workspace.load()
    workspace.entries.updateEditingValue('E1','val','01')
    expect((await workspace.entries.applyEditingRows()).success).toBe(true)
    const original = http.records['_Base_DictData']![0]!
    original['val'] = '02'
    await expect(workspace.saveData()).rejects.toThrow('原条目编码已变化')
    expect(http.saves).toHaveLength(0)
    expect(workspace.entries.getDirtyChanges('E1')['val']).toMatchObject({from:'00',to:'01'})
    original['val'] = '00'
    await workspace.saveData()
    expect(http.saves).toHaveLength(1)
    expect(http.records['_Base_DictData']![0]?.['val']).toBe('01')
  } finally {dataSet.destroy()}
})
