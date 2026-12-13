import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, markRaw} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {describe, expect, it, vi} from 'vitest'
import {PAGE_RUNTIME_SERVICES, Spark, SparkPageRenderer, useSparkComponent} from '@spark-appworks/spark-component'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'

const routeSnapshot = {path:'/', fullPath:'/', name:null, params:{}, query:{}, hash:''}

describe('File uploads from a static page without a DataSet', () => {
  it.each(['preview-host','preview-default','design-host'])('checks the page source before dispatching a file upload %s', async mode => {
    const preview = mode !== 'design-host'
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const copyText = vi.fn(async () => {})
    const uploadFiles = vi.fn(async () => [])
    const tool = new PageTool({pageId:'upload-test'})
    tool.hydrateFileText('rule.json','[]')
    tool.hydrateFileText('style.css','')
    tool.hydrateFileText('script.js', "async function __init__() { try { await $page.uploadFiles({action:'/upload',files:[]}); await $page.copyText('sent') } catch (error) { await $page.copyText(error.message) } }")
    tool.markLoaded()
    const pageRuntime = markRaw(new PageRuntime({tool, scenarioIds:[],
      loadScenario: async () => {throw Error('static page requested data')},
      ...(preview ? {source:{mode:'preview' as const, sourceRevision:'preview:test', publicationRef:null, scenarioIds:[]}} : {}),
    }))
    const Parent = defineComponent({ setup() {
      const {sparkProvide} = useSparkComponent({type:'upload-test-host'})
      sparkProvide(PAGE_RUNTIME_SERVICES, {pageService:mode === 'preview-default' ? {copyText} : {copyText, uploadFiles}})
      return () => h(SparkPageRenderer, {pageRuntime, routeSnapshot})
    } })
    const wrapper = mount(Parent, {global:{plugins:[Spark.createPlugin(), router]}})
    try {
      await flushPromises()
      await flushPromises()
      expect(uploadFiles).toHaveBeenCalledTimes(preview ? 0 : 1)
      expect(copyText).toHaveBeenCalledWith(preview ? expect.stringContaining('PAGE_PREVIEW_UPLOAD') : 'sent')
    } finally {wrapper.unmount(); pageRuntime.dispose()}
  })
})
