/**
 * @module @spark-appworks/spark-batch:index
 * 职责：Excel 批量导入的版式、转换规则、分表日志核对和 PDF 校验的原次恢复。
 * 边界：保留原文件和原规则，恢复定位不能证明执行成功。上传和任务派发归原命令。
 * AI用途：把校验结果交给原导入或核验命令。
 */
export {type ExcelImportLedger,type ExcelTargetScope,describeExcelImport,verifyExcelImportRecords,prepareExcelBatch,prepareExcelTarget} from './excel-import/import-ledger'
export {type ExcelImportReply,excelImportFailure,prepareExcelFailureLookup} from './excel-import/import-reply'
export {readExcelTargetPage,type ExcelTargetPageChoice,type ExcelTargetPageResult} from './excel-import/target-page'
export {prepareExcelSourceLookup, prepareExcelSourcePage, excelSourceQueryKeys, reconcileExcelSourcePage,
  type ExcelSourcePosition, type ExcelSourceTarget, type ExcelSourcePageInput, type ExcelSourcePage} from './excel-import/source-position'
export {prepareExcelRuleTrial} from './excel-import/rule-trial'
export {readExcelLayoutPreview, type ExcelSourceGridReader} from './excel-import/preview'
export {ExcelImportInput,type ExcelImportRuntime} from './excel-import/input'
export {assertExcelPreviewSheet, createSingleExportLayout, readSingleExportLayout, validateSingleExportLayout} from './excel-import/layout/definition'
export {sameExcelLayoutValue} from './excel-import/layout/layout-shared'
export {EXCEL_TRANSFORM_RULE_TYPES, EXCEL_TRANSFORM_ERROR_POLICIES, excelTransformEnumValue, createExcelTransformConfig, excelTransformPolicy, excelTransformTypePatch, isExcelTransformRuleActive, readExcelTransformConfig, selectExcelTransformInputs} from './excel-import/transform/definition'
export {projectExcelExportFields} from './excel-import/transform/export-projection'
export {visitExcelTransformExpression} from './excel-import/transform/expression'
export {excelTransformFormSchema} from './excel-import/transform/forms'
export {assertExcelTransformReferenceTransition} from './excel-import/transform/pipeline'
export {validateExcelTransformRule} from './excel-import/transform/validation'
export {type PdfInspectionRecoveryOwner, type PdfInspectionRecoveryPointer, type PdfInspectionRecoveryStorage, PdfInspectionRecoveryJournal} from './pdf-inspect/recovery-journal'
export {PdfInspectionTaskEvidence,prepareInspectionReview} from './pdf-inspect/task-identity'
export {validatePdfRuleConfig} from './pdf-inspect/rule-config'
