import {expect, it, vi} from 'vitest'
import {effectScope, markRaw, shallowRef} from 'vue'
import {flushPromises, mount} from '@vue/test-utils'
import {DataSet} from '@spark-appworks/spark-data'
import ScenarioHistoryPanel from '@/views/features/data-platform/data-set-management/design/ui/ScenarioHistoryPanel.vue'
import {useRemoteViewPreview} from '@/views/features/data-platform/data-set-management/design/ui/use-remote-view-preview'

function history(scenarioId: string) {
  const ds = DataSet.fromJson({scenarioId, tables: {History: {columns: [{name: 'id'}], views: {default: {}}}}})
  const view = markRaw(ds.getView('History')!)
  const list = vi.spyOn(view, 'listSourceVersions').mockResolvedValue([{version: 1, label: scenarioId, lastModified: null}])
  const preview = vi.spyOn(view, 'previewSourceVersion').mockResolvedValue(`${scenarioId}-text`)
  vi.spyOn(view, 'getSourceHistoryStatus').mockReturnValue({state: 'idle', version: null, fileName: null, message: null})
  return {view, list, preview, ds}
}

it.each(['pending','shown','failed'])('isolates same-numbered history across spaces (%s)', async mode => {
  const first = history('FIRST'), second = history('SECOND'), onRestore = vi.fn(async () => {})
  const wrapper = mount(ScenarioHistoryPanel, {
    props: {view: first.view, open: true, canCreate: false, draftDirty: false, onRestore},
    global: {stubs: {RendererButton: {template: '<button />'}}},
  })
  try {
    await flushPromises()
    let resolve = (_text: string) => {}
    if (mode === 'pending') first.preview.mockImplementationOnce(() => new Promise(done => {resolve = done}))
    await wrapper.get('[data-test="scene-preview"]').trigger('click')
    await flushPromises()
    if (mode === 'failed') second.list.mockRejectedValueOnce(Error('读取历史失败'))
    await wrapper.setProps({view: second.view})
    await flushPromises()
    resolve('FIRST-text')
    await flushPromises()
    expect.soft(second.list).toHaveBeenCalledOnce()
    expect.soft(wrapper.text()).not.toContain('FIRST')
    expect.soft(wrapper.find('[data-test="scene-restore"]').exists()).toBe(false)
    if (mode === 'failed') {
      expect(wrapper.text()).toContain('读取历史失败')
      expect(wrapper.text()).not.toContain('暂无场景快照')
      return
    }
    expect(wrapper.text()).toContain('SECOND')
    await wrapper.get('[data-test="scene-preview"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="scene-restore"]').trigger('click')
    expect(onRestore).toHaveBeenCalledExactlyOnceWith(1, 'SECOND-text')
  } finally {wrapper.unmount(); first.ds.destroy(); second.ds.destroy()}
})

it('does not publish a late list after snapshot creation into the replacement space', async () => {
  const first = history('FIRST'), second = history('SECOND')
  const create = vi.spyOn(first.view, 'createSourceVersion').mockImplementation(async () => {throw Error('unexpected creation')})
  const wrapper = mount(ScenarioHistoryPanel, {
    props: {view: first.view, open: true, canCreate: true, draftDirty: false, onRestore: vi.fn()},
    global: {stubs: {RendererButton: {template: '<button />'}}},
  })
  try {
    await flushPromises()
    let release = () => {}
    const waiting = new Promise<void>(done => {release = done})
    first.list.mockImplementationOnce(async () => {
      await waiting
      return [{version: 2, label: 'OLD-SNAPSHOT', lastModified: null}]
    })
    create.mockResolvedValueOnce({state: 'confirmed', version: 2, fileName: 'pagedata.json', message: null})
    await wrapper.get('[data-test="scene-snapshot"]').trigger('click')
    await flushPromises()
    expect(first.list).toHaveBeenCalledTimes(2)
    await wrapper.setProps({view: second.view})
    await flushPromises()
    release()
    await flushPromises()
    expect(wrapper.text()).toContain('SECOND')
    expect(wrapper.text()).not.toContain('OLD-SNAPSHOT')
    expect(create).toHaveBeenCalledOnce()
  } finally {wrapper.unmount(); first.ds.destroy(); second.ds.destroy()}
})

it.each(['session','revision','failed','selection','reopen'])('invalidates a remote preview after a change to %s', async mode => {
  let resolve = (_text: string) => {}
  const read = vi.fn(async () => 'first')
  const session = shallowRef({viewState: {revision: 1}, previewRemoteViews: read})
  const scope = effectScope()
  try {
    const panel = scope.run(() => useRemoteViewPreview(() => session.value, () => true, action => action()))!
    await panel.previewRemote()
    expect(panel.remote.value?.text).toBe('first')
    if (mode === 'failed') {
      read.mockRejectedValueOnce(Error('unavailable'))
      await expect(panel.previewRemote()).rejects.toThrow('unavailable')
    } else {
      read.mockImplementationOnce(() => new Promise(done => {resolve = done}))
      const pending = panel.previewRemote()
      if (mode === 'session') session.value = {...session.value}
      else if (mode === 'selection') panel.invalidatePreview()
      else if (mode === 'reopen') {
        const original = session.value
        session.value = {...original}
        session.value = original
      } else session.value.viewState.revision++
      resolve('late')
      await pending
    }
    expect(panel.remote.value).toBeNull()
  } finally {scope.stop()}
})
