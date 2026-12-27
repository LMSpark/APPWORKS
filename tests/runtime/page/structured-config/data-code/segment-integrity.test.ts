import {describe, expect, it} from 'vitest'
import {codeNodeTypeLabel, getCodeInitializationPlan, resolveCodeInitializationDate} from '@spark-appworks/spark-numbering'
import {saveDataCodeDesign} from '@/platform-adapters/resources/structured-config/data-code/design-ops'
import {getCodeExamplePlan} from '@/platform-adapters/resources/structured-config/data-code/example-plan'
import {addCodeSegment,removeCodeSegments} from '@/platform-adapters/resources/structured-config/data-code/segment-ops'
import {fixture} from './initialization/fixture'

describe('one effective segment order for code design, example and initialization', () => {
  it.each(['SEQ', null, '', 'TIME', 'foreign'])('checks counters before deleting the persisted sequence (%s)',async node=>{
    const {ds,service}=await fixture()
    const nodes=ds.getView('Base_CodeNodeDesign')!
    service.http.records['Base_CodeSerialPerform']=[{rowid:'R1',CodeDesignID:node==='foreign'?'C2':'C1',NodeDesignId:node==='foreign'?'SEQ':node}]
    await removeCodeSegments(ds,['SEQ'])
    if (node==='TIME'||node==='foreign') {
      expect((await saveDataCodeDesign(ds)).success).toBe(true)
      await nodes.refresh()
      expect(nodes.rows.some(row=>nodes.getPkKey(row)==='SEQ')).toBe(false)
    } else {
      await expect(saveDataCodeDesign(ds)).rejects.toThrow('分段流水')
      expect(nodes.dirtyTracking.pendingDeleteIds.has('SEQ')).toBe(true)
      expect(ds.getView('Base_CodeDesign')!.hasEditingChanges()).toBe(false)
      expect(service.http.saves).toHaveLength(0)
    }
    expect(service.http.reads.filter(read=>read.table==='Base_CodeSerialPerform')).toHaveLength(1)
  })

  it('stops a duplicate edited number before rewriting the description, then reopens the corrected rule', async () => {
    const {ds, service} = await fixture()
    const main = ds.getView('Base_CodeDesign')!, nodes = ds.getView('Base_CodeNodeDesign')!
    nodes.updateEditingValue('N1', 'NodeNo', 2)
    expect(() => getCodeExamplePlan(ds)).toThrow()
    await expect(saveDataCodeDesign(ds)).rejects.toThrow(/重复|序号/)
    expect(main.hasEditingChanges()).toBe(false)
    expect(nodes.getEditingRow('N1')?.['NodeNo']).toBe(2)
    expect(service.http.saves).toHaveLength(0)
    nodes.updateEditingValue('TIME', 'NodeNo', 1)
    await saveDataCodeDesign(ds)
    await main.refresh()
    await nodes.refresh()
    expect(getCodeInitializationPlan(ds).nodes.map(node => node.id)).toEqual(['TIME', 'N1', 'SEQ'])
    expect(getCodeExamplePlan(ds).input.nodes.map(node => node.NodeNo)).toEqual([1, 2, 3])
  })

  it.each(['2', '02'])('rejects a second dictionary value %s that projects onto type 2', async val => {
    const {ds, service} = await fixture()
    const types = ds.getView('Dict_CodeNodeType')!
    service.http.records['Dict_CodeNodeType']!.push({rowid: 'D-OTHER', val, txt: '分类字符串'})
    await types.refresh()
    expect(types.rows.filter(row => row['nodeTypeValue'] === 2)).toHaveLength(2)
    expect(codeNodeTypeLabel(ds, 2)).toBe('')
    expect(() => getCodeInitializationPlan(ds)).toThrow(/类型/)
    expect(() => getCodeExamplePlan(ds)).toThrow(/类型/)
    ds.getView('Base_CodeNodeDesign')!.updateEditingValue('N1', 'ParameterName', 'changed')
    await expect(saveDataCodeDesign(ds)).rejects.toThrow(/类型/)
    expect(service.http.saves).toHaveLength(0)
  })

  it('does not use a partial node page as the full design when previewing, appending or saving', async () => {
    const {ds, service} = await fixture()
    const nodes = ds.getView('Base_CodeNodeDesign')!
    service.http.paginatedTables.add('Base_CodeNodeDesign')
    nodes.queryConfig = {...nodes.queryConfig, allPages: false}
    nodes.pageSize = 2
    await nodes.refresh()
    expect(nodes.total).toBe(3)
    expect(nodes.rows).toHaveLength(2)
    expect(() => getCodeExamplePlan(ds)).toThrow(/完整/)
    expect(() => getCodeInitializationPlan(ds)).toThrow(/完整/)
    await expect(addCodeSegment(ds)).rejects.toThrow(/完整/)
    nodes.updateEditingValue('N1', 'ParameterName', 'B')
    await expect(saveDataCodeDesign(ds)).rejects.toThrow(/完整/)
    expect(nodes.getEditingRow('N1')?.['ParameterName']).toBe('B')
    expect(service.http.saves).toHaveLength(0)
  })

  it.each([2, Number.MAX_SAFE_INTEGER])('will not append after a duplicate or exhausted segment number %s', async number => {
    const {ds, service} = await fixture()
    const nodes = ds.getView('Base_CodeNodeDesign')!
    nodes.updateEditingValue('N1', 'NodeNo', number)
    await expect(addCodeSegment(ds)).rejects.toThrow(/序号/)
    expect(nodes.rows).toHaveLength(3)
    expect(nodes.dirtyTracking.pendingCreateIds.size).toBe(0)
    expect(service.http.saves).toHaveLength(0)
  })

  it('does not treat the first page as an unambiguous type dictionary or block an unrelated rename', async () => {
    const {ds, service} = await fixture()
    const types = ds.getView('Dict_CodeNodeType')!
    service.http.paginatedTables.add('Dict_CodeNodeType')
    types.queryConfig = {...types.queryConfig, allPages: false}
    types.pageSize = 1
    await types.refresh()
    expect(types.rows).toHaveLength(1)
    const key = types.rows[0]!['nodeTypeValue']
    expect(key).toEqual(expect.any(Number))
    expect(codeNodeTypeLabel(ds, key)).toBe('')
    expect(() => getCodeInitializationPlan(ds)).toThrow(/类型/)
    ds.getView('Base_CodeDesign')!.updateEditingValue('C1', 'Name', '仅改名')
    await saveDataCodeDesign(ds)
    expect(service.http.saves).toHaveLength(1)
    expect(service.http.records['Base_CodeDesign']!.find(row => row['rowid'] === 'C1'))
      .toMatchObject({Name: '仅改名', CodeDescription: '固定字符串(A)'})
  })

  it('requires one initialization target when there is no sequence selector', async () => {
    const {ds, service} = await fixture()
    const rows = service.http.records['Base_CodeNodeDesign']!
    rows.push({...rows.find(row => row['rowid'] === 'SEQ'), rowid: 'SEQ2', NodeNo: 4})
    await ds.getView('Base_CodeNodeDesign')!.refresh()
    expect(() => getCodeInitializationPlan(ds)).toThrow(/顺序号.*唯一|多个顺序号/)
    expect(service.http.saves).toHaveLength(0)
  })

  it('refuses conflicting numbers in a parent before taking a date pattern', async () => {
    const {ds, service} = await fixture()
    const rows = service.http.records['Base_CodeNodeDesign']!
    Object.assign(rows.find(row => row['rowid'] === 'TIME')!, {NodeType: 5, CodeNodeDesignJson: '{"RefCodeId":"P1"}'})
    service.http.records['Base_CodeDesign']!.push({rowid: 'P1', AppID: 'A', Name: '父编码'})
    rows.push({rowid: 'P-TIME', CodeDesignID: 'P1', NodeNo: 1, NodeType: 3, CodeNodeDesignJson: '{"DateFormat":"yyyyMM"}'},
      {rowid: 'P-TEXT', CodeDesignID: 'P1', NodeNo: 1, NodeType: 2, CodeNodeDesignJson: '{"ConstString":"A"}'})
    await ds.getView('Base_CodeNodeDesign')!.refresh()
    await expect(resolveCodeInitializationDate({dataSet: ds, runtime: service.runtime, plan: getCodeInitializationPlan(ds)})).rejects.toThrow(/重复|序号/)
    expect(service.http.saves).toHaveLength(0)
  })
})

it.each(['occupied','foreign','masked','late'])('checks business allocations even without a serial counter: %s',async mode=>{
 const {ds,service}=await fixture()
 service.http.records['CodeLog']=[{rowid:'LINK',CodeDesignId:mode==='foreign'?'C2':'C1',BusRowid:'BUS'}]
 if(mode==='masked')service.http.maskedFields['CodeLog']=['BusRowid']
 if(mode==='late')service.http.beforeDefinitionRead=async table=>{if(table==='CodeLog')await ds.getView('Base_CodeDesign')!.refresh()}
 await removeCodeSegments(ds,['SEQ'])
 if(mode==='foreign')expect((await saveDataCodeDesign(ds)).success).toBe(true)
 else{
  await expect(saveDataCodeDesign(ds)).rejects.toThrow(mode==='occupied'?/分配 LINK/:undefined)
  expect(service.http.saves).toEqual([])
 }
 expect(service.http.reads.some(read=>read.table==='CodeLog')).toBe(true)
})
