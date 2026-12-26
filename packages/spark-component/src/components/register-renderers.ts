/**
 * @module @spark-appworks/spark-component:components/register-renderers
 * 职责：集中登记容器、字段和展示组件的渲染实现。
 * 边界：登记组件类型不创建页面实例，也不授予数据权限。
 * AI用途：确认声明中的组件类型是否具有可用渲染器。
 */
/**
 * 一键注册所有内置 Renderer 容器 + 字段组件到 SPARK 注册表。
 *
 * 【注册策略】
 * 框架支持多条注册路径：
 *   1. 同步注册 — 本文件执行 registerAllRenderers() 方式 ← **当前生产路径**
 *   2. 异步组件 — 消费层显式 defineAsyncComponent(loader) 后写入 registry
 *   3. 自动扫描 — virtual:spark-components 插件自动生成 import.meta.glob 结果
 *
 * 架构说明：
 *   Core      — 首屏必需：数据容器 / 非数据容器 / 布局 / 核心字段 / Passthrough（同步注册）
 *   Extended  — 扩展组件：随内置注册表同步挂载
 *
 * Passthrough 组件由 barrel (`non-data-components/index`) 统一创建，
 * 此文件仅导入实例，不再本地调用 `createPassthrough()`。
 *
 * 内置组件全部由 registerAllRenderers() 显式注册；应用层的
 * virtual:spark-components 只负责业务扩展组件。
 */
import { version as componentVersion } from '../../package.json'
import { Spark } from '../core/system/spark.js'
import type { App } from 'vue'
import { SparkAiDataEntry } from '../ai/index.js'

// ── 数据容器 ──
import {
  RendererTable, RendererForm, RendererDetail, RendererTree, RendererList, RendererVirtualCard, RendererGraph,
} from './containers/data-views/index.js'

// ── 命名区域 ──
import {
  RendererFilter, RendererEditor, RendererHeader, RendererFooter, RendererTail,
  RendererFieldScope,
} from './containers/index.js'

// ── 非数据容器 + 布局 + Passthrough ──
import {
  RendererSection, RendererToolbar, RendererTabs, RendererTabPane, RendererCollapse,
  RendererCollapseItem, RendererDialog, RendererDrawer, RendererSteps, RendererStepItem, RendererButton, RendererLink,
  RendererCard, RendererSpace, RendererDivider, RendererDropdown,
  RendererTooltip, RendererPopover, RendererPopconfirm, RendererPageHeader,
  RendererTour, RendererAnchor, RendererAnchorLink,
  RendererButtonGroup, RendererContainer, RendererMain, RendererMenu, RendererAside,
  RendererLayoutHeader, RendererLayoutFooter, RendererRow, RendererCol,
  RendererAffix, RendererBacktop, RendererScrollbar,
  RendererCarousel, RendererCarouselItem, RendererWatermark,
} from './containers/layout/index.js'

// ── 核心字段 ──
import {
  FieldText, FieldTextarea, FieldCodeEditor, FieldJson, FieldNumber, FieldDate, FieldSelect, FieldValueFunction,
  FieldMultiSelect, FieldRadio, FieldCheckbox, FieldCheckboxGroup, FieldSwitch,
  FieldHtmlEditor, FieldSlider, FieldRate, FieldColor, FieldIcon, FieldImage,
  FieldFilePath, FieldFileBrowser, FieldUpload, FieldEntityPicker, FieldUserPicker,
  FieldDeptPicker, FieldProductPicker, FieldCascader, FieldTreeSelect, FieldTransfer,
  FieldSegmented, FieldCheckTag, FieldMention, FieldTimePicker, FieldTimeSelect,
  FieldAutocomplete,
} from './fields/data-components/index.js'

// ── 非数据字段 ──
import {
  FieldContextRenderer, FieldTreeNodeSummary,
} from './fields/non-data-components/index.js'

// ── 核心展示 ──
import {
  DisplayText, DisplayTag, DisplayPagination, DisplayStatistic, DisplayImage,
  DisplayProgress, DisplayBadge, DisplayAvatar,
} from './display/data-components/index.js'
import {
  DisplayAlert,
  DisplayMessage,
  DisplayLoading,
  DisplayMessageBox,
  DisplaySelector,
  DisplayFilePicker,
  DisplayFileDownload,
  DisplayLinkOpener,
  DisplayLocation,
  DisplayFullscreen,
  DisplayDesktopNotification,
  DisplayClipboard,
  DisplayCalendar,
  DisplayCountdown,
  DisplayIcon,
  DisplayDescriptions,
  DisplayDescriptionsItem,
  DisplayTimeline,
  DisplayTimelineItem,
  DisplayEmpty,
  DisplayResult,
  DisplayBreadcrumb,
  DisplayBreadcrumbItem,
  DisplaySkeleton,
} from './display/non-data-components/index.js'

// ── 支持组件 ──
import { SparkCodeEditor, SparkJsonEditor } from './editors/index.js'
import RendererFilterExpression from './containers/filter/expression/RendererFilterExpression/RendererFilterExpression.vue'

// ═══════════════════════════════════════════════════════════════════════════════
// 注册表
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * 同步注册清单：核心组件集合
 *
 * 注册时序：
 * 1. CORE_COMPONENTS 先注册首屏必需的数据容器、布局、字段和基础展示组件。
 * 2. EXTENDED_COMPONENTS 后注册扩展能力，避免首屏核心类型被扩展清单淹没。
 *
 * Spark.register 的组件参数本身是 unknown，因此清单直接使用 tuple 数组表达，
 * 不再额外引入仅用于转述参数类型的别名。
 */
const CORE_COMPONENTS: Array<readonly [string, unknown]> = [
  // 数据容器
  ['r-table', RendererTable],
  ['r-form', RendererForm],
  ['r-detail', RendererDetail],
  ['r-tree', RendererTree],
  ['r-graph', RendererGraph],
  ['r-list', RendererList],
  ['r-virtual-card', RendererVirtualCard],
  // 区域子组件
  ['r-field-scope', RendererFieldScope],
  ['r-filter', RendererFilter],
  ['r-filter-expression', RendererFilterExpression],
  ['r-editor', RendererEditor],
  ['r-header', RendererHeader],
  ['r-footer', RendererFooter],
  ['r-tail', RendererTail],
  // 核心非数据容器
  ['r-section', RendererSection],
  ['r-toolbar', RendererToolbar],
  ['r-tabs', RendererTabs],
  ['r-tab-pane', RendererTabPane],
  ['r-collapse', RendererCollapse],
  ['r-collapse-item', RendererCollapseItem],
  ['r-dialog', RendererDialog],
  ['r-drawer', RendererDrawer],
  ['r-steps', RendererSteps],
  ['r-step', RendererStepItem],
  ['r-button', RendererButton],
  ['r-link', RendererLink],
  // 核心布局
  ['r-card', RendererCard],
  ['r-space', RendererSpace],
  ['r-divider', RendererDivider],
  ['r-dropdown', RendererDropdown],
  ['r-tooltip', RendererTooltip],
  ['r-popover', RendererPopover],
  // 核心字段
  ['r-text', FieldText],
  ['r-textarea', FieldTextarea],
  ['r-code-editor', FieldCodeEditor],
  ['r-number', FieldNumber],
  ['r-date', FieldDate],
  ['r-select', FieldSelect],
  ['r-value-function', FieldValueFunction],
  ['r-json', FieldJson],
  ['r-multi-select', FieldMultiSelect],
  ['r-radio', FieldRadio],
  ['r-checkbox', FieldCheckbox],
  ['r-checkbox-group', FieldCheckboxGroup],
  ['r-switch', FieldSwitch],
  // 核心展示
  ['r-text-display', DisplayText],
  ['r-tag', DisplayTag],
  ['r-pagination', DisplayPagination],
  ['r-statistic', DisplayStatistic],
  ['r-alert', DisplayAlert],
  ['r-message', DisplayMessage],
  ['r-loading', DisplayLoading],
  ['r-message-box', DisplayMessageBox],
  ['r-selector', DisplaySelector],
  ['r-file-picker', DisplayFilePicker],
  ['r-file-download', DisplayFileDownload],
  ['r-link-opener', DisplayLinkOpener],
  ['r-location', DisplayLocation],
  ['r-fullscreen', DisplayFullscreen],
  ['r-desktop-notification', DisplayDesktopNotification],
  ['r-clipboard', DisplayClipboard],
  ['display-image', DisplayImage],
  ['display-calendar', DisplayCalendar],
  ['display-countdown', DisplayCountdown],
  ['display-icon', DisplayIcon],
  // 非数据字段
  ['r-column-group', FieldContextRenderer],
  ['r-tree-node-summary', FieldTreeNodeSummary],
  // 支持
  ['code-editor', SparkCodeEditor],
  ['json-editor', SparkJsonEditor],
  // Passthrough（barrel 工厂实例）
  ['r-button-group', RendererButtonGroup],
  ['r-container', RendererContainer],
  ['r-main', RendererMain],
  ['r-menu', RendererMenu],
  ['r-aside', RendererAside],
  ['r-layout-header', RendererLayoutHeader],
  ['r-layout-footer', RendererLayoutFooter],
  ['r-row', RendererRow],
  ['r-col', RendererCol],
  ['r-affix', RendererAffix],
  ['r-backtop', RendererBacktop],
  ['r-scrollbar', RendererScrollbar],
  ['r-carousel', RendererCarousel],
  ['r-carousel-item', RendererCarouselItem],
  ['r-watermark', RendererWatermark],
]

/** 扩展组件：随内置注册表同步注册，但在核心组件之后执行。 */
const EXTENDED_COMPONENTS: ReadonlyArray<readonly [string, unknown]> = [
  ['ai-data-entry', SparkAiDataEntry],
  // 扩展容器
  ['r-popconfirm', RendererPopconfirm],
  ['r-page-header', RendererPageHeader],
  ['r-tour', RendererTour],
  ['r-anchor', RendererAnchor],
  ['r-anchor-link', RendererAnchorLink],
  // 扩展字段
  ['r-html-editor', FieldHtmlEditor],
  ['r-slider', FieldSlider],
  ['r-rate', FieldRate],
  ['r-color', FieldColor],
  ['r-icon', FieldIcon],
  ['r-image', FieldImage],
  ['r-file-path', FieldFilePath],
  ['r-file-browser', FieldFileBrowser],
  ['r-upload', FieldUpload],
  ['r-entity-picker', FieldEntityPicker],
  ['r-user-picker', FieldUserPicker],
  ['r-dept-picker', FieldDeptPicker],
  ['r-product-picker', FieldProductPicker],
  ['r-cascader', FieldCascader],
  ['r-tree-select', FieldTreeSelect],
  ['r-transfer', FieldTransfer],
  ['r-segmented', FieldSegmented],
  ['r-check-tag', FieldCheckTag],
  ['r-mention', FieldMention],
  ['r-time-picker', FieldTimePicker],
  ['r-time-select', FieldTimeSelect],
  ['r-autocomplete', FieldAutocomplete],
  // 扩展展示
  ['r-progress', DisplayProgress],
  ['r-badge', DisplayBadge],
  ['r-avatar', DisplayAvatar],
  ['r-descriptions', DisplayDescriptions],
  ['r-descriptions-item', DisplayDescriptionsItem],
  ['r-timeline', DisplayTimeline],
  ['r-timeline-item', DisplayTimelineItem],
  ['r-empty', DisplayEmpty],
  ['r-result', DisplayResult],
  ['r-breadcrumb', DisplayBreadcrumb],
  ['r-breadcrumb-item', DisplayBreadcrumbItem],
  ['r-skeleton', DisplaySkeleton],
]

// ═══════════════════════════════════════════════════════════════════════════════
// 公共 API
// ═══════════════════════════════════════════════════════════════════════════════

/** 按宿主登记核心和扩展组件，保留该宿主已选实现。无参调用兼容全局重装。 */
export function registerAllRenderers(app?: App): void {
  const registry = Spark.getRegistry(app)
  for (const group of [CORE_COMPONENTS, EXTENDED_COMPONENTS]) {
    for (const [type, component] of group) {
      if (app && registry.has(type)) continue
      registry.register(type, component, { componentVersion })
    }
  }
}
