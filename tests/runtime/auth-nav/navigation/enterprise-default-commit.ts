import {expect, it, vi} from 'vitest'
import {mount} from '@vue/test-utils'
import {RouterView, type Router} from 'vue-router'
import type {RuntimePageNavigationReceipt} from '@spark-appworks/spark-app'
import type {DataSet} from '@spark-appworks/spark-data'
import {PAGE_TOOL_FILE_NAMES, type PageRuntime} from '@spark-appworks/spark-project-model'
import {replaceEnterpriseDefaultApplication} from '@/services/project/navigation/project-navigation-guard'

export async function readyReceipt(pageId: string, ruleJson = '[]'): Promise<RuntimePageNavigationReceipt> {
  async function digest(value: string) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  }
  const files = PAGE_TOOL_FILE_NAMES.map(fileName => ({fileName, version:1, text:fileName === 'rule.json' ? ruleJson : ''}))
  const text = '{"scenarioId":"SCENE","tables":{}}'
  const assertCurrent = () => {}
  return {state:'READY', files, assertCurrent, publication:{publicationRef:'published', assertCurrent, manifest:{
    schemaVersion:1, pageId, scenarioIds:['SCENE'], sourceRevision:'proof',
    files:await Promise.all(files.map(async file => ({fileName:file.fileName, version:file.version, sha256:await digest(file.text)}))),
    pagedata:[{scenarioId:'SCENE', version:1, fileName:'1__pagedata.json', sourceRevision:'proof', text, sha256:await digest(text)}],
  }}}
}

type OpenLogin = (assembled: (data: DataSet) => void) => Promise<{
  router: Router
  dynamic: {getPageRuntimeNames(): readonly string[]; disposePageRuntimes(): void}
  mountedRuntime: (runtime: PageRuntime) => void
  reportRecovery: (cause: unknown) => void
}>

/** 复用正式路由守卫与首页准备流程，检查自动落点提交前的最后一次企业配置读取。 */
export function registerDefaultCommitCases(open: OpenLogin, currentApplication: () => string | null | undefined) {
  it.each(['APP-A', '', 'unreadable'])('rechecks the configured application after page assembly when changed to %s', async next => {
    let configured = 'APP-B'
    const verify = vi.fn(async () => {
      if (configured === 'unreadable') throw Error('无权读取企业配置')
      if (configured !== 'APP-B') throw Error('企业默认项目已变更')
    })
    const assembled: DataSet[] = []
    const {router, dynamic, mountedRuntime, reportRecovery} = await open(data => {
      assembled.push(data)
      configured = next
    })
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    try {
      await replaceEnterpriseDefaultApplication(router,'APP-B',verify)
      expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
      expect(currentApplication()).toBeNull()
      expect(mountedRuntime).not.toHaveBeenCalled()
      expect(assembled).toHaveLength(1)
      expect(assembled[0]?.destroyed).toBe(true)
      expect(dynamic.getPageRuntimeNames()).toEqual([])
      expect(verify).toHaveBeenCalledTimes(2)
      expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        message:next === 'unreadable' ? '无权读取企业配置' : '企业默认项目已变更',
      }))
    } finally {wrapper.unmount(); dynamic.disposePageRuntimes()}
  })

  it.each(['changed','unchanged'])('does not override manual navigation during final configuration read: %s', async mode => {
    const {router, dynamic, reportRecovery} = await open(() => {})
    let release = () => {}
    const held = new Promise<void>(resolve => {release = resolve})
    const verify = vi.fn().mockResolvedValueOnce(undefined).mockImplementationOnce(async () => {
      await held
      if (mode === 'changed') throw Error('企业默认项目已变更')
    })
    const automatic = replaceEnterpriseDefaultApplication(router,'APP-B',verify)
    try {
      await vi.waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
      await router.push('/apps/APP-B/__page/SECOND?scenarioId=SCENE&manual=1')
    } finally {release()}
    await automatic
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/SECOND?scenarioId=SCENE&manual=1')
    expect(currentApplication()).toBe('APP-B')
    expect(reportRecovery).not.toHaveBeenCalled()
    dynamic.disposePageRuntimes()
  })
}
