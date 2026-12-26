/**
 * @module @spark-appworks/spark-component:index
 * 职责：汇总导出 index 的组件、props、types 和 zero-code 能力。
 * 边界：只维护目录级公开表面，不实现具体渲染逻辑，也不创建新的运行时状态。
 * AI用途：判断某个组件能力是否应对外暴露或被注册表扫描时，用本模块确认导出入口。
 */
/**
 * SPARK 组件系统 - 公共 API
 *
 * @packageDocumentation
 */

// ── 1. System 层（命名空间 / 插件 / 注册表） ──
export { Spark } from './core/system/index.js'
export { captureComponentVersionCheck } from './components/component-version.js'
export type { RFilterExpressionProps } from './components/containers/filter/expression/RendererFilterExpression/RendererFilterExpression.props'
export { FilterExpressionEditorDraft } from './components/containers/filter/expression/FilterExpressionEditor/FilterExpressionEditor.props'
export type {
  SparkSystem
} from './core/system/index.js'

// ── 2. Core 层（基础 composable / 类型 / 能力键） ──
export { useSparkComponent, useSparkConsume, useSparkPageComponent, useSparkContextScope, resolvePlaceholderProps } from './core/index.js'
export type {
  UseSparkComponentReturn,
  UseSparkPageComponentReturn,
  UseSparkCapabilityReaderReturn,
  UseSparkComponentOptions,
  SparkNodeInput,
} from './core/index.js'

// ── 3. Vue 插件 + 注册表 ──
// 公共入口收束到 Spark 命名空间：Spark.createPlugin/createRegistry/getRegistry。

// ── 3.5 权限渲染 API ──
export * as permission from './permission/index.js'

// ── 4. 核心类型 ──
export type {
  FilterItemConfig,
  ComponentDefinition,
  ComponentRegistry,
} from './core/index.js'
export type { CancellableControl } from './components/containers/support/interactionControl.js'
export {useDataViewRecordEditing} from './components/containers/support/crud/useDataViewRecordEditing.js'
export type {DataViewRecordEditing,DataViewRecordEditingInput,DataViewRecordEditingFinish} from './components/containers/support/crud/useDataViewRecordEditing.js'
export {useDataViewState} from './components/containers/data-views/view-runtime-state.js'
export type {ResolvedViewRef, DataViewRuntimeState, DataViewPermissionState} from './components/containers/data-views/view-runtime-state.js'
export {sanitizeRichTextHtml} from './components/fields/data-components/composables/value/richTextHtmlPolicy.js'
export type {RichTextImageUploadState} from './components/fields/data-components/composables/state/useHtmlEditorState.js'

// ── 5. DI Keys + SparkNode 结构常量 ──
export {
  SPARK_REGISTRY_KEY,
} from './core/index.js'

// ── 5.5 页面运行时服务（能力键） ──
export {
  PAGE_RUNTIME_SERVICES,
} from './runtime/index.js'
export type {
  PageRuntimeServicesCapability,
} from './runtime/index.js'

// ── 6. 数据 + Renderer 能力键 ──
export {
  PAGE_SERVICE,
  PAGE_HOST_COMMAND,
  PAGE_ROUTE_QUERY,
  PAGE_PERMISSION_MODE,
  PAGE_RUNTIME,
  DATA_SOURCE,
  DATA_ROW,
  PAGE_COMPONENT_REGISTRY,
  MODULE_CONTEXT,
  CSS_SCOPE,
  isThemeMode,
} from './core/index.js'
export type { PageCommandHost } from './page/context/buildPageContext.js'
export type {
  PageServiceCapability,
  PageHostCommandCapability,
  PageRouteQueryCapability,
  ThemeCapability,
  ThemeMode,
  ModuleContextCapability,
  PageMessageType,
  PageDialogResult,
  PageDialogOptions,
  PageBrowseFilesOptions,
  PageDownloadFileOptions,
  PageUploadFilesOptions,
  PageSelectEntitiesOptions,
  PageSelectorOption,
  PageSelectedFile,
  PageUploadedFile,
  PageDesktopNotificationOptions,
  PageDesktopNotificationPermission,
  PageComponentRegistry,
  PageComponentApiEntry,
  PageCssScopeCapability,
} from './core/index.js'
export { PageUploadError } from './runtime/index.js'
export type {
  RendererTableApi,
  RendererTreePath,
  RendererFormApi,
  RendererDetailApi,
  RendererTreeApi,
  RGraphProps,
  GraphSelection,
  GraphNodeMove,
  GraphArrange,
  GraphConnection,
  GraphEdgePathChange,
  GraphNodeHandles,
  RendererGraphApi,
  RendererListApi,
  RendererVirtualCardApi,
  RendererTabsApi,
  RendererCollapseApi,
  RendererStepsApi,
  RendererSectionApi,
  VisibilityContainerApi,
  RTableProps,
  RFormProps,
  RDetailProps,
  RTreeProps,
  RListProps,
  RVirtualCardProps,
  RToolbarProps,
  InlineAlign,
  InlineJustify,
  RFilterProps,
  RendererFilterApi,
  REditorProps,
  RHeaderProps,
  RFooterProps,
  RTailProps,
  ToolbarPosition,
} from './components/containers/index.js'

// ── 7. 页面渲染引擎 ──
export {
  SparkPageRenderer,
  validatePageScriptSyntax,
} from './page/index.js'
export { buildPageService, normalizePageSelectorKeys } from './page/services/buildPageService.js'
export {
  displaySelectorState,
  openDisplaySelector,
  confirmDisplaySelector,
  cancelDisplaySelector,
  closeDisplaySelector,
} from './components/display/non-data-components/feedback/DisplaySelector/show-display-selector.js'
export { openDisplayLink } from './components/display/non-data-components/feedback/DisplayLinkOpener/show-display-link-opener.js'
export { assignDisplayLocation, replaceDisplayLocation, reloadDisplayLocation } from './components/display/non-data-components/feedback/DisplayLocation/show-display-location.js'
export {
  readDisplayDesktopNotificationPermission,
  requestDisplayDesktopNotificationPermission,
  showDisplayDesktopNotification,
} from './components/display/non-data-components/feedback/DisplayDesktopNotification/show-display-desktop-notification.js'
export {consumeRequiredPageService} from './page/services/consumeRequiredPageService.js'
// 组件层公共导出（容器 / 字段 / 展示 / 支持组件）
export {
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
  DisplayAvatar,
  DisplayBadge,
  DisplayBreadcrumb,
  DisplayBreadcrumbItem,
  DisplayCalendar,
  DisplayCountdown,
  DisplayDescriptions,
  DisplayDescriptionsItem,
  DisplayEmpty,
  DisplayIcon,
  DisplayImage,
  DisplayPagination,
  DisplayProgress,
  DisplayResult,
  DisplaySkeleton,
  DisplayStatistic,
  DisplayTag,
  DisplayText,
  DisplayTimeline,
  DisplayTimelineItem,
  FieldAutocomplete,
  FieldCascader,
  FieldCheckTag,
  FieldCheckbox,
  FieldCheckboxGroup,
  FieldColor,
  FieldCodeEditor,
  FieldContextRenderer,
  FieldDate,
  FieldDeptPicker,
  FieldEntityPicker,
  DataViewEntityPickerDialog,
  FieldFileBrowser,
  FieldFilePath,
  FieldHtmlEditor,
  FieldIcon,
  FieldImage,
  FieldMention,
  FieldMultiSelect,
  FieldNumber,
  FieldProductPicker,
  FieldRadio,
  FieldRate,
  FieldSegmented,
  FieldSelect,
  FieldSlider,
  FieldSwitch,
  FieldText,
  FieldValueFunction,
  FieldJson,
  FieldTextarea,
  FieldTimePicker,
  FieldTimeSelect,
  FieldTransfer,
  FieldTreeNodeSummary,
  FieldTreeSelect,
  FieldUpload,
  FieldUserPicker,
  FilterExpressionEditor,
  RendererFilterExpression,
  RendererFilter,
  RendererEditor,
  RendererHeader,
  RendererFooter,
  RendererTail,
  FilterValueFunctionDialog,
  JsonTreeEditor,
  registerAllRenderers,
  RendererAffix,
  RendererAnchor,
  RendererAnchorLink,
  RendererAside,
  RendererBacktop,
  RendererButton,
  RendererButtonGroup,
  RendererCard,
  RendererCarousel,
  RendererCarouselItem,
  RendererCol,
  RendererCollapse,
  RendererCollapseItem,
  RendererContainer,
  RendererDetail,
  RendererDialog,
  RendererDivider,
  RendererDrawer,
  RendererDropdown,
  RendererForm,
  RendererLayoutFooter,
  RendererLayoutHeader,
  RendererLink,
  RendererList,
  RendererMain,
  RendererMenu,
  RendererPageHeader,
  RendererPopconfirm,
  RendererPopover,
  RendererRow,
  RendererScrollbar,
  RendererSection,
  RendererSpace,
  RendererStepItem,
  RendererSteps,
  RendererTabPane,
  RendererTable,
  RendererTabs,
  RendererToolbar,
  RendererTooltip,
  RendererTour,
  RendererTree,
  RendererGraph,
  GraphLayout,
  RendererVirtualCard,
  RendererWatermark,
  SparkCodeEditor,
  SparkComponentRenderer,
  SparkJsonEditor,
  useFieldPermission,
} from './components/index.js'

export type {
  CascaderPath,
  CascaderValue,
  CheckboxGroupMultiValue,
  DatePickerType,
  DropdownItem,
  FetchSuggestionsCallback,
  MultiValue,
  RAlertProps,
  RMessageProps,
  RLoadingProps,
  RMessageBoxProps,
  RSelectorProps,
  RFilePickerProps,
  RFileDownloadProps,
  RLinkOpenerProps,
  RLocationProps,
  RClipboardProps,
  RAnchorLinkProps,
  RAnchorProps,
  RAutocompleteProps,
  RAvatarProps,
  RBadgeProps,
  RBreadcrumbItemProps,
  RBreadcrumbProps,
  RButtonProps,
  RCardProps,
  RCascaderProps,
  RCheckTagProps,
  RCheckboxGroupProps,
  RCheckboxProps,
  RCollapseProps,
  RColorProps,
  RCodeEditorProps,
  RDateProps,
  RDescriptionsItemProps,
  RDescriptionsProps,
  RDialogProps,
  RDisplayCalendarProps,
  RDisplayCountdownProps,
  RDisplayIconProps,
  RDisplayImageProps,
  RDividerProps,
  RDrawerProps,
  RDropdownProps,
  REmptyProps,
  REntityPickerProps,
  DataViewEntityPickerDialogProps,
  DataViewEntityPickerProof,
  DataViewEntityPickerSource,
  RFileBrowserProps,
  RFilePathProps,
  RHtmlEditorProps,
  RIconProps,
  RImageProps,
  RLinkProps,
  MenuItem,
  RMenuProps,
  RMentionProps,
  RMultiSelectProps,
  RNumberProps,
  RPageHeaderProps,
  RPaginationProps,
  RPopconfirmProps,
  RPopoverProps,
  RProgressProps,
  RRadioProps,
  RRateProps,
  RResultProps,
  RSectionProps,
  RSegmentedProps,
  RSelectProps,
  RSkeletonProps,
  RSliderProps,
  RSpaceProps,
  RStatisticProps,
  RStepsProps,
  RSwitchProps,
  RTabsProps,
  RTagProps,
  RTextDisplayProps,
  RTextareaProps,
  RTextProps,
  RJsonProps,
  RTimePickerProps,
  RTimeSelectProps,
  RTimelineItemProps,
  RTooltipProps,
  RTourProps,
  RTransferProps,
  RTreeNodeSummaryProps,
  RTreeSelectProps,
  RUploadProps,
  TabsClickEvent,
  TagType,
  TourStep,
  TransferValue,
} from './components/index.js'

export type {
  PageContext,
} from './page/index.js'

// ── AI 会话监视组件 ──
export {
  AiSessionTracePanel,
  AiToolApprovalCard,
  AiToolApprovalPanel,
  SparkAgentPanel,
  SparkAiDataEntry,
  AI_DATA_ENTRY_HOST,
} from './ai/index.js'

export type {
  AiSessionTracePanelProps,
  SessionStreamViewProps,
  SessionChatBubbleProps,
  SessionReasoningBlockProps,
  SessionToolCallCardProps,
  SessionDiagnosticsPanelProps,
  AiToolApprovalCardProps,
  AiToolApprovalCardEmits,
  AiToolApprovalPanelProps,
  SparkAgentPanelProps,
  SparkAiDataEntryProps,
  AiDataEntryAttachment,
  AiDataEntryHostCapability,
  AiDataEntrySessionSurface,
  StreamDisplayEntry,
  ToolCallDisplayItem,
  ReasoningDisplayItem,
  SessionDiagnosticsData,
  SessionDiagnosticIssue,
  SparkAgentTimelineEvent,
  ToolApprovalDisplayItem,
} from './ai/index.js'
export {capturePageRoute} from './runtime/page-route.js'
export {readCatalogSelection} from './components/containers/data-views/catalog-selection.js'
