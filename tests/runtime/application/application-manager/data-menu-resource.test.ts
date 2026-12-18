import {expect, it, vi} from 'vitest'
import {bodyText, click, http, open} from './application-manager-page-test-setup'
import {menuScenarioId, settle} from './application-manager-page-harness'
import {pagedata} from '../../page/api-provider/api-provider.fixture'
import menuScenario from '../../../../config/pages/application/data-menu/pagedata.json?raw'

it.each(['unique', 'duplicate', 'reverse', 'foreign', 'reload', 'dispatch'])('导航宿主仅按原空间的唯一模型读取字段和保存映射 %s', async mode => {
  pagedata[menuScenarioId] = menuScenario
  const original = {rowid: 'M1', dataSetId: 'S', Name: 'Work', Type: 'Table', DbName: 'DB1'}
  const other = {...original, rowid: 'M2', DbName: 'DB2'}
  http.records['Base_DataMenu'] = [{rowid: 'H', Name: '宿主探针', Desc: '原用途', DataType: 'Table', DataName: 'Work',
    DbName: 'DB1', dataSetId: 'S', DataId: 'S', TextField: 'title', ValueField: 'key', ShowType: 'ChildItem'}]
  http.records['Base_DataSet'] = [{rowid: 'S', sysid: 'APP', Name: '原空间'}]
  http.records['Base_DataModel'] = mode === 'duplicate' ? [original, other] : mode === 'reverse' ? [other, original] : [original]
  http.records['Base_DataModel_Field'] = ['title', 'key'].map(Name => ({Name, rowid: Name, dataModelId: 'M1', type: 'dataModel'}))
  if (mode === 'foreign') http.amendReadResult = (table, response) => {
    if (table === 'Base_DataModel' && Array.isArray(response['Items'])) Object.assign(response['Items'][0], {dataSetId: 'OTHER'})
  }
  const {observed} = await open(true, 'menu')
  await vi.waitFor(() => expect(bodyText()).toContain('宿主探针'))
  const runtime = [...observed].find(item => !item.destroyed && item.getDataSet(menuScenarioId))
  const target = runtime?.getDataSet(menuScenarioId)?.getView('Base_DataMenu')
  const row = target?.rows[0]
  if (!target || !row) throw Error('缺少原导航宿主')
  target.setCurrentRow(row)
  target.setSelectedRows([row])
  await settle()
  await click('编辑')
  await vi.waitFor(() => expect(http.reads.some(item => item.table === 'Base_DataModel')).toBe(true))
  await settle()
  const fieldReads = () => http.reads.filter(item => item.table === 'Base_DataModel_Field')
  if (mode === 'unique' || mode === 'reload' || mode === 'dispatch') {
    await vi.waitFor(() => expect(fieldReads()).toHaveLength(1))
    expect(JSON.stringify(fieldReads()[0]?.data)).toContain('M1')
  } else {
    expect(fieldReads()).toHaveLength(0)
    expect(target.getEditingRow('H')).toMatchObject({DbName: 'DB1', TextField: 'title', ValueField: 'key'})
  }
  let reloaded = false
  if (mode === 'reload' || mode === 'dispatch') {
    const models = target.getDataSet()?.getView('Base_DataModel')
    if (!models) throw Error('缺少原资源目录')
    if (mode === 'reload') await models.requestRefresh({defer: false})
    else {
      const dataSet = models.getDataSet()!
      const save = dataSet.saveChanges.bind(dataSet)
      vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
        reloaded = (await models.requestRefresh({defer: false})).refreshStatus === 'read'
        return save(options)
      })
    }
  }
  target.updateEditingValue('H', 'Desc', '新用途')
  await click('确定')
  if (mode === 'dispatch') expect(reloaded).toBe(true)
  expect(http.saves, bodyText()).toHaveLength(mode === 'unique' ? 1 : 0)
  if (mode !== 'unique' && mode !== 'reload' && mode !== 'dispatch') expect(bodyText()).toContain('无法确认原空间的唯一资源')
})
