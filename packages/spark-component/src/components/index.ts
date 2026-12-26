/**
 * @module @spark-appworks/spark-component:components/index
 * 职责：汇总导出 components 的组件、props、types 和 zero-code 能力。
 * 边界：只维护目录级公开表面，不实现具体渲染逻辑，也不创建新的运行时状态。
 * AI用途：判断某个组件能力是否应对外暴露或被注册表扫描时，用本模块确认导出入口。
 */
/**
 * 组件层入口。
 *
 * 聚合所有可渲染组件、组件内部注册函数以及少量对外暴露的组件级 composable。
 */

// ── 支持组件 ──────────────────────────────────────────────────────────────────
export { default as SparkComponentRenderer } from './SparkComponentRenderer.vue'
export {
  JsonTreeEditor,
  SparkCodeEditor,
  SparkJsonEditor,
} from './editors/index.js'

// ── 组件 re-exports（leaf barrel 统一导出）──────────────────────────────────
export { RendererFilter, RendererEditor, RendererHeader, RendererFooter, RendererTail } from './containers/index.js'
export type { RendererFilterApi } from './containers/index.js'
export {
  RendererDetail,
  RendererForm,
  RendererList,
  RendererTable,
  RendererTree,
  RendererGraph,
  GraphLayout,
  RendererVirtualCard,
} from './containers/data-views/index.js'

export type {
  RDetailProps,
  RFormProps,
  RListProps,
  RVirtualCardProps,
  RendererDetailApi,
  RendererFormApi,
  RendererListApi,
  RendererTableApi,
  RendererTreeApi,
  RendererVirtualCardApi,
  RendererTreePath,
  RTableProps,
  RTreeProps,
  RGraphProps,
  GraphSelection,
  GraphNodeMove,
  GraphArrange,
  GraphConnection,
  GraphEdgePathChange,
  GraphNodeHandles,
  RendererGraphApi,
} from './containers/data-views/index.js'

export {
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
  RendererDialog,
  RendererDivider,
  RendererDrawer,
  RendererDropdown,
  RendererLayoutFooter,
  RendererLayoutHeader,
  RendererLink,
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
  RendererTabs,
  RendererToolbar,
  RendererTooltip,
  RendererTour,
  RendererWatermark,
} from './containers/layout/index.js'

export type {
  DropdownItem,
  RAnchorLinkProps,
  RAnchorProps,
  RButtonProps,
  RCardProps,
  RCollapseProps,
  RDialogProps,
  RDividerProps,
  RDrawerProps,
  RDropdownProps,
  RLinkProps,
  MenuItem,
  RMenuProps,
  RPageHeaderProps,
  RPopconfirmProps,
  RPopoverProps,
  RSectionProps,
  RendererCollapseApi,
  RendererSectionApi,
  RendererStepsApi,
  RendererTabsApi,
  RSpaceProps,
  RStepsProps,
  RTabsProps,
  RToolbarProps,
  RTooltipProps,
  RTourProps,
  TabsClickEvent,
  TourStep,
} from './containers/layout/index.js'

export {
  FieldAutocomplete,
  FieldCascader,
  FieldCheckTag,
  FieldCheckbox,
  FieldCheckboxGroup,
  FieldColor,
  FieldCodeEditor,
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
  FieldTextarea,
  FieldTimePicker,
  FieldTimeSelect,
  FieldTransfer,
  FieldTreeSelect,
  FieldUpload,
  FieldUserPicker,
} from './fields/data-components/index.js'

export type {
  CascaderPath,
  CascaderValue,
  CheckboxGroupMultiValue,
  DatePickerType,
  FetchSuggestionsCallback,
  MultiValue,
  RAutocompleteProps,
  RCascaderProps,
  RCheckTagProps,
  RCheckboxGroupProps,
  RCheckboxProps,
  RColorProps,
  RCodeEditorProps,
  RDateProps,
  REntityPickerProps,
  DataViewEntityPickerDialogProps,
  DataViewEntityPickerProof,
  DataViewEntityPickerSource,
  RFileBrowserProps,
  RFilePathProps,
  RHtmlEditorProps,
  RIconProps,
  RImageProps,
  RMentionProps,
  RMultiSelectProps,
  RNumberProps,
  RRadioProps,
  RRateProps,
  RSegmentedProps,
  RSelectProps,
  RSliderProps,
  RSwitchProps,
  RTextProps,
  RTextareaProps,
  RTimePickerProps,
  RTimeSelectProps,
  RTransferProps,
  RTreeSelectProps,
  RUploadProps,
  TransferValue,
} from './fields/data-components/index.js'

export {
  FieldContextRenderer,
  FieldTreeNodeSummary,
} from './fields/non-data-components/index.js'

export { default as FilterExpressionEditor } from './containers/filter/expression/FilterExpressionEditor/FilterExpressionEditor.vue'
export { default as RendererFilterExpression } from './containers/filter/expression/RendererFilterExpression/RendererFilterExpression.vue'
export type { RFilterExpressionProps } from './containers/filter/expression/RendererFilterExpression/RendererFilterExpression.props'
export { default as FilterValueFunctionDialog } from './containers/filter/value/FilterValueFunctionDialog/FilterValueFunctionDialog.vue'
export {FieldValueFunction} from './fields/data-components/index.js'
export {FieldJson} from './fields/data-components/index.js'
export type {RJsonProps} from './fields/data-components/index.js'
export type {RValueFunctionProps} from './fields/data-components/index.js'

export type {
  RTreeNodeSummaryProps,
} from './fields/non-data-components/index.js'

export {
  DisplayAvatar,
  DisplayBadge,
  DisplayImage,
  DisplayPagination,
  DisplayProgress,
  DisplayStatistic,
  DisplayTag,
  DisplayText,
} from './display/data-components/index.js'

export type {
  RAvatarProps,
  RBadgeProps,
  RDisplayImageProps,
  RPaginationProps,
  RProgressProps,
  RStatisticProps,
  RTagProps,
  RTextDisplayProps,
  TagType,
} from './display/data-components/index.js'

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
  DisplayBreadcrumb,
  DisplayBreadcrumbItem,
  DisplayCalendar,
  DisplayCountdown,
  DisplayDescriptions,
  DisplayDescriptionsItem,
  DisplayEmpty,
  DisplayIcon,
  DisplayResult,
  DisplaySkeleton,
  DisplayTimeline,
  DisplayTimelineItem,
} from './display/non-data-components/index.js'

export type {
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
  RBreadcrumbItemProps,
  RBreadcrumbProps,
  RDescriptionsItemProps,
  RDescriptionsProps,
  RDisplayCalendarProps,
  RDisplayCountdownProps,
  RDisplayIconProps,
  REmptyProps,
  RResultProps,
  RSkeletonProps,
  RTimelineItemProps,
} from './display/non-data-components/index.js'

// ── 注册 & composable ────────────────────────────────────────────────────────
export { registerAllRenderers } from './register-renderers.js'
export { useFieldPermission } from './fields/context/useFieldPermission.js'
