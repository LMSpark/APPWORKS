import type {
  SparkFieldSemanticProps,
  SparkFileFieldProps,
  SparkFilePickerFieldProps,
  SparkFileUploadActionProps,
  SparkHierarchicalSelectionProps,
  SparkMultilineRowsProps,
  SparkNumericBoundsProps,
  SparkNumericMaxProps,
  SparkOptionButtonStyleProps,
  SparkPrimaryActionTextProps,
  SparkRangeFilterProps,
  SparkReadonlyActionTextProps,
  SparkTemporalPickerProps,
} from '../components/shared-types'
import type { FieldPermissionProps } from '../components/fields/context/useFieldPermission'
import type { RCheckboxGroupProps } from '../components/fields/data-components/choice/FieldCheckboxGroup/FieldCheckboxGroup.props'
import type { RCascaderProps } from '../components/fields/data-components/picker/FieldCascader/FieldCascader.props'
import type { RDateProps } from '../components/fields/data-components/datetime/FieldDate/FieldDate.props'
import type { REntityPickerProps } from '../components/fields/data-components/picker/FieldEntityPicker/FieldEntityPicker.props'
import type { RFilePathProps } from '../components/fields/data-components/file/FieldFilePath/FieldFilePath.props'
import type { RHtmlEditorProps } from '../components/fields/data-components/text/FieldHtmlEditor/FieldHtmlEditor.props'
import type { RMentionProps } from '../components/fields/data-components/text/FieldMention/FieldMention.props'
import type { RNumberProps } from '../components/fields/data-components/value/FieldNumber/FieldNumber.props'
import type { RRadioProps } from '../components/fields/data-components/choice/FieldRadio/FieldRadio.props'
import type { RRateProps } from '../components/fields/data-components/value/FieldRate/FieldRate.props'
import type { RSliderProps } from '../components/fields/data-components/value/FieldSlider/FieldSlider.props'
import type { RTextareaProps } from '../components/fields/data-components/text/FieldTextarea/FieldTextarea.props'
import type { RTreeSelectProps } from '../components/fields/data-components/picker/FieldTreeSelect/FieldTreeSelect.props'
import type { RUploadProps } from '../components/fields/data-components/file/FieldUpload/FieldUpload.props'

/** 可选属性也必须真实存在。仅检查可赋值性会漏掉已删除的可选键。 */
type Includes<Actual, Expected> = keyof Expected extends keyof Actual
  ? Actual extends Expected ? true : false
  : false

type RequireAll<Checks extends readonly true[]> = Checks

/** 根项目和组件包都编译此文件。无运行时代码，不把编译结果计作浏览器行为。 */
export type FieldPropContracts = RequireAll<[
  Includes<FieldPermissionProps<string>, {
    field?: string | undefined
    label?: string | undefined
    value?: string | undefined
  }>,
  Includes<RDateProps, SparkTemporalPickerProps & SparkRangeFilterProps>,
  Includes<RNumberProps, SparkFieldSemanticProps & SparkNumericBoundsProps & SparkRangeFilterProps>,
  Includes<RSliderProps, SparkFieldSemanticProps & SparkNumericBoundsProps>,
  Includes<RRateProps, SparkFieldSemanticProps & SparkNumericMaxProps>,
  Includes<RCascaderProps, SparkHierarchicalSelectionProps>,
  Includes<RTreeSelectProps, SparkHierarchicalSelectionProps>,
  Includes<RRadioProps, SparkOptionButtonStyleProps>,
  Includes<RCheckboxGroupProps, SparkOptionButtonStyleProps>,
  Includes<RTextareaProps, SparkMultilineRowsProps>,
  Includes<RHtmlEditorProps, SparkMultilineRowsProps>,
  Includes<RMentionProps, SparkMultilineRowsProps>,
  Includes<RFilePathProps, SparkFilePickerFieldProps>,
  Includes<RUploadProps, SparkFileFieldProps & SparkFileUploadActionProps>,
  Includes<REntityPickerProps, SparkPrimaryActionTextProps & SparkReadonlyActionTextProps>,
]>
