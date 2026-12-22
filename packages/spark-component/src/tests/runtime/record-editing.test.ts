import {expect, it, vi} from 'vitest'
import {createApp, h} from 'vue'
import {DataSet, type DataView} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {useDataViewRecordEditing} from '../../components/containers/support/crud/useDataViewRecordEditing'

type Executor = Parameters<DataView['bindQueryExecutor']>[0]

async function fixture() {
  const dataSet = DataSet.fromJson({scenarioId: 'S', tables: {Items: {
    modelBinding: {modelName: 'Items', modelId: 'M'},
    columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'code', type: 'string'}],
    views: {default: {commitMode: 'staged'}},
  }}})
  const runtime = new PageRuntime({pageId: 'edit', scenarioIds: ['S'], loadScenario: async () => dataSet})
  await runtime.load()
  const view = dataSet.getView('Items')!
  const save = vi.fn<NonNullable<Executor['save']>>(async () => {throw Error('保存未应用')})
  view.bindQueryExecutor({save, executeQuery: async () => ({
    rows: [{id: 'A', code: 'original'}], total: 1, countReported: true, resultPrimaryKey: 'id',
    assertIdentity: () => undefined, rowKey: row => row['id'], readFieldAccess: () => 'visible',
    fieldAccess: () => ({read: 'visible', write: 'allowed', component: 'editable', required: false, writeMode: 'editable'}),
    addActionState: () => 'hidden', editActionState: () => 'enabled', deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
  })})
  await view.refresh()
  const validate = vi.fn(async () => {throw Error('编码已占用')})
  view.dataTable!.setQuerySaveRule({groups: [{fields: ['code'], validate: () => undefined,
    references: {fields: ['code'], triggerFields: ['code'], validate}}]})
  let editor!: ReturnType<typeof useDataViewRecordEditing>
  const app = createApp({setup() {
    editor = useDataViewRecordEditing({mode: 'edit', dataViewKey: () => 'S@Items@default',
      runtime: () => runtime, recordId: () => 'A', editableFields: ['code']})
    return () => h('div')
  }})
  app.mount(document.createElement('div'))
  view.updateEditingValue('A', 'code', 'occupied')
  return {dataSet, editor, view, save, validate, dispose: () => {app.unmount(); runtime.dispose()}}
}

it('keeps the original draft editable after a first single-record preflight with zero dispatches', async () => {
  const f = await fixture()
  try {
    await f.editor.save()
    expect(f.editor.error.value).toContain('编码已占用')
    expect(f.save).not.toHaveBeenCalled()
    expect(f.editor.row.value?.['code']).toBe('occupied')
    expect(f.editor.locked.value).toBe(false)
    expect(f.editor.recoverableAction.value).toBe('none')
    expect(f.dataSet.saveJournal.batchId).toBeNull()
    f.view.updateEditingValue('A', 'code', 'revised')
    await f.editor.save()
    expect(f.validate).toHaveBeenCalledTimes(2)
    expect(f.editor.row.value?.['code']).toBe('revised')
    expect(f.save).not.toHaveBeenCalled()
  } finally {f.dispose()}
})

it('leaves a batch prepared by the caller under its original owner', async () => {
  const f = await fixture()
  try {
    const original = f.dataSet.prepareSaveJournal({views: [{tableName: 'Items', viewId: 'default', ids: ['A']}]})
    await f.editor.save()
    expect(f.dataSet.saveJournal.batchId).toBe(original.batchId)
    expect(f.editor.recoverableAction.value).toBe('discard-not-applied')
    expect(f.save).not.toHaveBeenCalled()
  } finally {f.dispose()}
})
