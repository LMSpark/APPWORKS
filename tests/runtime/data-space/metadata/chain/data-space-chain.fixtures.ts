import type {VueWrapper} from '@vue/test-utils'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {DataSet, DataView} from '@spark-appworks/spark-data'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'

export const sessions: LowcodeDataSpaceDesignSession[] = []
export const runtimes: DataSet[] = []
export const wrappers: VueWrapper[] = []
export const pageRuntimes: PageRuntime[] = []

/** Releases the per-test resources registered through the shared chain fixtures. */
export function releaseChainResources() {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  pageRuntimes.splice(0).forEach(runtime => runtime.dispose())
  sessions.splice(0).forEach(session => session.dispose())
  runtimes.splice(0).forEach(dataSet => dataSet.destroy())
}

export function view(dataSet: DataSet, tableName: string, viewId = 'default'): DataView {
  const found = dataSet.getView(tableName, viewId)
  if (!found) throw new Error(`missing view ${tableName}@${viewId}`)
  return found
}
export async function open(target: string) {
  const session = await openLowcodeDataSpaceDesignSession(target)
  sessions.push(session)
  await session.loadDefinition()
  return session
}
