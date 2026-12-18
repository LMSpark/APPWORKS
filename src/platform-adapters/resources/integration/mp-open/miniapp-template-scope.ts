/**
 * @module app:platform-adapters/resources/integration/mp-open/miniapp-template-scope
 * 职责：将模板目录和安装候选的固定渠道条件同时用于查询和结果接纳。
 * 边界：按本次查询可读字段核对整页，不在前端删行或授予安装权限。
 * AI用途：按提供方限定模板目录，安装候选还须同时上架并启用，实际安装另验许可。
 */
import type {DataView} from '@spark-appworks/spark-data'

import {bindMiniappQueryScope} from './miniapp-query-scope'

/** 目录允许展示未上架或停用模板，安装候选必须同时满足两项条件。 */
export function bindTemplateScope(view:DataView,provider:string,installable:boolean):void {
  bindMiniappQueryScope(view,'模板',installable?{provider,catalog_visible:true,active:true}:{provider})
}
