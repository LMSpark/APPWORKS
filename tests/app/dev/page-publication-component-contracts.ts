import { expect, it, vi } from 'vitest'
import { Spark } from '@spark-appworks/spark-component'
import {
  configurePublicationSources, designVersions, scenarioVersions, designWorking, beforePublicationVersionRead,
} from './use-dev-state-page-data-history.fixtures'

/** Reuse the designer suite's mounted page and publication owners. */
type OpenPublication = (rule: string) => Promise<{
  page: { actions: { readonly value: { saveDelivery(): void } } }
  state: { statusMessages: { readonly value: readonly { text: string }[] } }
  wrapper: { unmount(): void }
  save: { mock: { calls: readonly unknown[] } }
}>

export function registerPublicationComponentCases(openPublication: OpenPublication) {
  it.each(['pagedata', 'Dataset Plan'].flatMap(kind => ['Orders@default', '', null].map(key => ({kind,key}))))
   ('checks the published JSON option requires a complete key $key with $kind', async ({kind,key}) => {
   configurePublicationSources(kind)
   const rule = JSON.stringify([{type:'r-json',props:{field:'id',mode:'form',schema:{
    properties:{choice:{type:'string','x-optionDataViewKey':key}},
   }}}])
   const {page,state,save,wrapper} = await openPublication(rule)
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect(status()).toContain('JSON_OPTION_VIEW: 选项必须使用完整数据视图键')
    expect([designVersions.size,scenarioVersions.size,designWorking.size,save.mock.calls.length]).toEqual([0,0,0,0])
   } finally {wrapper.unmount()}
  })

  it('keeps confirmed snapshots but stops the pointer after a registered version changes', async () => {
    configurePublicationSources('Dataset Plan')
    const type = 'publication-version-fixture'
    const rule = JSON.stringify([{ type, props: { requiredComponentVersion: '1' } }])
    const {page, state, save, wrapper} = await openPublication(rule)
    const registry = Spark.getRegistry()
    registry.register(type, {}, {componentVersion:'1'})
    beforePublicationVersionRead.mockImplementation(async name => {
      if (name === 'rule.json') registry.register({type, component:{}, meta:{componentVersion:'2'}, options:{silent:true}})
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' ')).toContain('组件版本不匹配'))
      expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
    } finally {
      beforePublicationVersionRead.mockReset()
      registry.unregister(type)
      wrapper.unmount()
    }
  })

  it.each(['pagedata', 'Dataset Plan'])('rejects a pinned nested component before writing any %s snapshot', async kind => {
    configurePublicationSources(kind)
    const node = {type:'r-button',props:{requiredComponentVersion:'unavailable'}}
    const rule = JSON.stringify([{type:'r-section',props:{header:{children:[node]}}}])
    const {page,state,save,wrapper} = await openPublication(rule)
    try {
      page.actions.value.saveDelivery()
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
      expect(status()).toContain('组件版本不匹配')
      expect(status()).toContain('r-button')
      expect([designVersions.size,scenarioVersions.size,designWorking.size,save.mock.calls.length]).toEqual([0,0,0,0])
    } finally {wrapper.unmount()}
  })
}
