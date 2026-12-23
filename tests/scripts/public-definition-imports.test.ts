import {DictionarySchema, DictionaryWorkspace, DimensionSourceBindings, DimensionSourceMappings, DimensionSourceCollections, readDimensionDictionary, dimensionDirectoryCodeRule, DimensionValidity, DimensionDefinitionVersion, DimensionRuleDefinitions, verifyDimensionReferences, PhysicalSource} from '@spark-appworks/spark-reference-data'
import {matchCodeAllocation, CodeSequenceRange, getCodeInitializationPlan, prepareInitializationRecords, readInitializationCombinations, resolveCodeNodeType, takeCodeSegmentNumber} from '@spark-appworks/spark-numbering'
import {describeExcelImport, prepareExcelRuleTrial, assertExcelPreviewSheet, readExcelLayoutPreview, validateSingleExportLayout, validatePdfRuleConfig, excelTransformPolicy, excelTransformTypePatch, readExcelTransformConfig, isExcelTransformRuleActive, selectExcelTransformInputs, projectExcelExportFields} from '@spark-appworks/spark-batch'
import {readStepHandover, assertFlowRunBranches, compareFlowRunSuccessors, captureFlowRunBranches, captureHandlingPeople} from '@spark-appworks/spark-approval'
import {describeReportScope, readReportOutputSource, readReportVersionLink, captureReportDeletionReadback, readReportVersionSet, assertReportVersionScope, commitReportChangesAndRead} from '@spark-appworks/spark-report'
import {parsePageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import {FileUploadAttempt, verifyRegisteredFile, fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, parseFileSnapshotVersion} from '@spark-appworks/spark-files'
import {readWorkflowInstance, ApprovalLayout, WorkflowLayoutDocument, reconcileWorkflowReceipts, assertWorkflowConnection, workflowInputAncestors, workflowExecutionOrder} from '@spark-appworks/spark-process'
import {resolveFormalPrimaryKey, captureSaveReceiptCheck, pendingSaveIds, DataViewSelectionValue, queryRecordPresence, settleViewSave} from '@spark-appworks/spark-data'
import {capturePageRoute,readCatalogSelection} from '@spark-appworks/spark-component'
import {freezeOwnData, sha256} from '@spark-appworks/spark-utils'
import {expect, it} from 'vitest'
import {isJsonLiteralValue} from '@spark-appworks/spark-json-document'
import {isRootBlueprintParent, prepareScenarioDefinitionSave} from '@spark-appworks/spark-project-model'

it('imports the JSON scalar contract used by ClassModel through the package root', () => {
  expect([null, false, 0, ''].every(isJsonLiteralValue)).toBe(true)
  expect([undefined, [], {}].some(isJsonLiteralValue)).toBe(false)
})

it('imports the blueprint root markers shared by record validation and navigation', () => {
  expect(['', '0', '000000'].every(isRootBlueprintParent)).toBe(true)
  expect(['00', ' 0', 'NODE'].some(isRootBlueprintParent)).toBe(false)
})

it('exposes the shared scenario definition save through the project model root', () => {
  expect(typeof prepareScenarioDefinitionSave).toBe('function')
})

it('imports shared capture, upload and diagram contracts through workspace package roots', () => {
  expect([capturePageRoute, readCatalogSelection, DataViewSelectionValue.singleString, freezeOwnData, FileUploadAttempt, verifyRegisteredFile, fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, parseFileSnapshotVersion,
    readWorkflowInstance, ApprovalLayout.project, WorkflowLayoutDocument.arrange, reconcileWorkflowReceipts, assertWorkflowConnection, workflowInputAncestors, workflowExecutionOrder].every(item => typeof item === 'function')).toBe(true)
})

it('checks PDF recovery through the batch package root without assuming an upload list', async () => {
  const {PdfInspectionTaskEvidence} = await import('@spark-appworks/spark-batch')
  const tasks = new PdfInspectionTaskEvidence()
  tasks.checkResult({requestId: 'REQ', inspectJobId: 'JOB'})
  expect(() => tasks.confirm('REQ', 'OTHER')).toThrow()
})

it('loads domain contracts and their shared primitives through package exports', () => {
  expect([DimensionSourceBindings.capture, DimensionSourceBindings.verify, DimensionSourceBindings.requireActive, DimensionSourceBindings.policyDraft, DimensionSourceBindings.policyVersion, DimensionSourceMappings.validateDraft, DimensionSourceMappings.checkRows, DimensionSourceMappings.checkPairs, DimensionSourceCollections.capture, DimensionSourceCollections.validate, readDimensionDictionary, dimensionDirectoryCodeRule, DimensionValidity.read, DimensionDefinitionVersion.validateDraft, DimensionDefinitionVersion.read, DimensionRuleDefinitions.resolve, DimensionRuleDefinitions.prototype.assertEffective, verifyDimensionReferences, PhysicalSource.captureTable, PhysicalSource.captureStoredDatabases, PhysicalSource.verifyStoredDatabase, PhysicalSource.verifyTable, PhysicalSource.verifyOutputs, DictionarySchema.validateEntry, DictionaryWorkspace, matchCodeAllocation, CodeSequenceRange, getCodeInitializationPlan, prepareInitializationRecords, readInitializationCombinations, resolveCodeNodeType, takeCodeSegmentNumber,
    describeExcelImport, prepareExcelRuleTrial, assertExcelPreviewSheet, readExcelLayoutPreview, validateSingleExportLayout, validatePdfRuleConfig, excelTransformPolicy, excelTransformTypePatch, readExcelTransformConfig, isExcelTransformRuleActive, selectExcelTransformInputs, projectExcelExportFields,
    readStepHandover, assertFlowRunBranches, compareFlowRunSuccessors, captureFlowRunBranches, captureHandlingPeople,
    describeReportScope, readReportOutputSource, readReportVersionLink, captureReportDeletionReadback, readReportVersionSet, assertReportVersionScope, commitReportChangesAndRead, parsePageToolPublicationManifest, resolveFormalPrimaryKey, queryRecordPresence, settleViewSave, captureSaveReceiptCheck, pendingSaveIds, sha256].every(item => typeof item === 'function')).toBe(true)
})
