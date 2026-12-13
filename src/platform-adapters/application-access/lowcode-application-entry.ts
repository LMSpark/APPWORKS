/**
 * @module app:lowcode/application-access/lowcode-application-entry
 * 职责：选择应用或回到目录，并登记正式目录 DataView 读取器。
 * 边界：登记只发生一次；目录模块被测试替换时，读取器就是替换后的函数。
 * AI用途：追踪应用选择和退回目录时如何重新定位正式目录视图。
 */
import type * as LowcodePlatform from '@/platform-adapters/api'
import { readLowcodeApplicationById, readLowcodeNavigationRootId } from './lowcode-application-catalog'
import { lowcodeApi } from '../lowcode-http'

lowcodeApi.registerCatalogReaders({
  readApplicationById: readLowcodeApplicationById,
  readNavigationRootId: readLowcodeNavigationRootId,
})

/** 选择应用并返回当前性凭据；beforeCommit 可在会话保存前核对本次项目目录结果与原宿主条件。 */
export async function activateLowcodeApplication(
  applicationId: string,
  signal?: AbortSignal,
  beforeCommit?: Parameters<LowcodePlatform.LowcodePlatformApi['activateApplication']>[2],
): Promise<LowcodePlatform.LowcodeApplicationSelectionReceipt> {
  const normalizedId = applicationId.trim()
  if (!normalizedId) throw new Error('应用 ID 不能为空')
  const activation = await lowcodeApi.platform.activateApplication(normalizedId, signal, beforeCommit)
  activation.assertCurrent()
  return activation
}

/** 开始新的应用目录意图、清空当前应用，并返回平台签发的当前性凭据。 */
export function enterLowcodeApplicationCatalog(): LowcodePlatform.LowcodeApplicationSelectionReceipt {
  return lowcodeApi.platform.enterApplicationCatalog()
}

