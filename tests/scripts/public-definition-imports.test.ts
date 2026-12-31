import {DictionaryChoiceDraft, DictionaryConsumer, DictionarySchema, DictionaryWorkspace, DimensionSourceBindings, DimensionSourceMappings, DimensionSourceCollections, readDimensionDictionary, dimensionDirectoryCodeRule, DimensionValidity, DimensionDefinitionVersion, DimensionRuleDefinitions, DimensionRuleActivation, verifyDimensionReferences, PhysicalSource} from '@spark-appworks/spark-reference-data'
import {matchBusinessCodeRule, readCodeUsage, codeSegmentReferenceFilter, matchCodeAllocation, CodeSequenceRange, getCodeInitializationPlan, prepareInitializationRecords, readInitializationCombinations, resolveCodeNodeType, takeCodeSegmentNumber} from '@spark-appworks/spark-numbering'
import {type ExcelImportReply,type ExcelSourceGridReader,type ExcelImportLedger,type ExcelTargetScope,readExcelTargetPage,prepareExcelBatch, prepareExcelTarget, prepareInspectionReview, describeExcelImport, verifyExcelImportRecords, excelImportFailure, prepareExcelFailureLookup, prepareExcelSourceLookup, prepareExcelSourcePage, excelSourceQueryKeys, reconcileExcelSourcePage, prepareExcelRuleTrial, assertExcelPreviewSheet, readExcelLayoutPreview, validateSingleExportLayout, validatePdfRuleConfig, excelTransformPolicy, excelTransformTypePatch, readExcelTransformConfig, isExcelTransformRuleActive, selectExcelTransformInputs, projectExcelExportFields} from '@spark-appworks/spark-batch'
import {type ApprovalSuccessor,type ApprovalSuccessorOutcome,type ApprovalHandoverScope,type ApprovalHandoverRow,type ApprovalHandover,readApprovalStepCode,readStepDecision, readStepHandover, assertFlowRunBranches, captureFlowRunSuccessors, captureFlowRunBranches, captureHandlingPeople} from '@spark-appworks/spark-approval'
import {agentToolBindingKey, prepareAiToolReceipt, restoreAiToolReceipt, type AiToolReceiptReview} from '@spark-appworks/spark-ai/agent'
import {captureReportOutput, describeReportScope, readReportOutputSource, readReportVersionLink, captureReportDeletionReadback, readReportVersionSet, assertReportVersionScope, commitReportChangesAndRead} from '@spark-appworks/spark-report'
import {parsePageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import {FileReferences, type FileReferenceList, FileUploadAttempt, RegisteredFileReader, fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, parseFileSnapshotVersion} from '@spark-appworks/spark-files'
import {createWorkflowRunSequence,type WorkflowTrigger,type WorkflowBusinessRow,type WorkflowRunTarget, prepareWorkflowDraft, readWorkflowDisabled, readWorkflowDraft, prepareWorkflowRun, readWorkflowOutput, readWorkflowEvent, readRecordedWorkflowEvent, selectWorkflowEventExecution, readWorkflowStart, selectWorkflowRun, readWorkflowInstance, selectWorkflowHandoff, readWorkflowHistoryPage, ApprovalLayout, WorkflowLayoutDocument, reconcileWorkflowReceipts, assertWorkflowConnection, workflowInputAncestors, workflowExecutionOrder} from '@spark-appworks/spark-process'
import {formalSourcePrimaryKey, resolveFormalReadProjection, type FormalReadProjection, resolveFormalPrimaryKey, captureSaveReceiptCheck, pendingSaveIds, type DataView, type DataFieldMemberRef, DataViewSelectionValue, queryRecordPresence, settleViewSave} from '@spark-appworks/spark-data'
import {capturePageRoute,readCatalogSelection} from '@spark-appworks/spark-component'
import {freezeOwnData, requestAjaxResult, sha256} from '@spark-appworks/spark-utils'
import {expect, expectTypeOf, it} from 'vitest'
import type {ExcelTargetBinding} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/submission'
import type {readRegisteredRecords} from '@/platform-adapters/data-space/registered-table'
import {isJsonLiteralValue,parseJsonValue} from '@spark-appworks/spark-json-document'
import {planBlueprintRevisions,type BlueprintRevisions,groupBlueprintChanges,selectBlueprintChanges,type ApprovedBlueprintPlan,type BlueprintChangeDecision,type ProjectBlueprintReplacementPlan,captureBlueprintReceipt,type BlueprintReceiptCheck,type BlueprintSaveReceipt,type BlueprintCandidateCommand, blueprintObservation, captureBlueprintUpdates, assertBlueprintUpdateOriginals, readBlueprintBatch, BLUEPRINT_NAVIGATION_OPEN_MODES, isRootBlueprintParent, prepareScenarioDefinitionSave} from '@spark-appworks/spark-project-model'

it('imports the JSON scalar contract used by ClassModel through the package root', () => {
  expect(parseJsonValue('9007199254740993',{unsafeInteger:'string'})).toBe('9007199254740993')
  expectTypeOf<NonNullable<Parameters<typeof requestAjaxResult>[2]>['parseText']>().toEqualTypeOf<((raw:string)=>unknown)|undefined>()
  expect([null, false, 0, ''].every(isJsonLiteralValue)).toBe(true)
  expect([undefined, [], {}].some(isJsonLiteralValue)).toBe(false)
})

it('imports the blueprint root markers shared by record validation and navigation', () => {
  expect(blueprintObservation.prepare).toBeTypeOf('function')
  expect(blueprintObservation.restore).toBeTypeOf('function')
  expect(captureBlueprintUpdates).toBeTypeOf('function')
  expect(assertBlueprintUpdateOriginals).toBeTypeOf('function')
  expect(readBlueprintBatch).toBeTypeOf('function')
  expect(BLUEPRINT_NAVIGATION_OPEN_MODES).toEqual(['embedded', 'modal', 'new-window', 'current', 'subsystem'])
  expect(['', '0', '000000'].every(isRootBlueprintParent)).toBe(true)
  expect(['00', ' 0', 'NODE'].some(isRootBlueprintParent)).toBe(false)
})

it('exposes the shared scenario definition save through the project model root', () => {
  expect(typeof prepareScenarioDefinitionSave).toBe('function')
})

it('imports shared capture, upload and diagram contracts through workspace package roots', () => {
  expect([capturePageRoute, readCatalogSelection, DataViewSelectionValue.singleString, freezeOwnData, FileUploadAttempt, RegisteredFileReader, fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, parseFileSnapshotVersion,
    createWorkflowRunSequence, prepareWorkflowDraft, readWorkflowDisabled, readWorkflowDraft, prepareWorkflowRun, readWorkflowOutput, readWorkflowEvent, readRecordedWorkflowEvent, selectWorkflowEventExecution, readWorkflowStart, selectWorkflowRun, readWorkflowInstance, selectWorkflowHandoff, readWorkflowHistoryPage, ApprovalLayout.project, WorkflowLayoutDocument.arrange, reconcileWorkflowReceipts, assertWorkflowConnection, workflowInputAncestors, workflowExecutionOrder].every(item => typeof item === 'function')).toBe(true)
})

it('checks PDF recovery through the batch package root without assuming an upload list', async () => {
  const {PdfInspectionTaskEvidence} = await import('@spark-appworks/spark-batch')
  const tasks = new PdfInspectionTaskEvidence()
  tasks.checkResult({requestId: 'REQ', inspectJobId: 'JOB'})
  expect(() => tasks.confirm('REQ', 'OTHER')).toThrow()
})

it('loads domain contracts and their shared primitives through package exports', () => {
  expect([matchBusinessCodeRule, readCodeUsage, FileReferences, DimensionSourceBindings.capture, DimensionSourceBindings.verify, DimensionSourceBindings.requireActive, DimensionSourceBindings.policyDraft, DimensionSourceBindings.policyVersion, DimensionSourceMappings.validateDraft, DimensionSourceMappings.checkRows, DimensionSourceMappings.checkPairs, DimensionSourceCollections.capture, DimensionSourceCollections.validate, readDimensionDictionary, dimensionDirectoryCodeRule, DimensionValidity.read, DimensionDefinitionVersion.validateDraft, DimensionDefinitionVersion.read, DimensionRuleActivation.prepare, DimensionRuleActivation.prototype.readback, DimensionRuleDefinitions.resolve, DimensionRuleDefinitions.prototype.assertEffective, verifyDimensionReferences, PhysicalSource.captureTable, PhysicalSource.captureStoredDatabases, PhysicalSource.verifyStoredDatabase, PhysicalSource.verifyTable, PhysicalSource.verifyOutputs, DictionaryChoiceDraft, DictionaryConsumer.refreshOptions, DictionaryConsumer.captureChoice, DictionaryConsumer.verifyChoices, DictionarySchema.validateEntry, DictionaryWorkspace, codeSegmentReferenceFilter, matchCodeAllocation, CodeSequenceRange, getCodeInitializationPlan, prepareInitializationRecords, readInitializationCombinations, resolveCodeNodeType, takeCodeSegmentNumber,
    readExcelTargetPage, prepareExcelBatch, prepareExcelTarget, prepareInspectionReview, describeExcelImport, verifyExcelImportRecords, excelImportFailure, prepareExcelFailureLookup, prepareExcelSourceLookup, prepareExcelSourcePage, excelSourceQueryKeys, reconcileExcelSourcePage, prepareExcelRuleTrial, assertExcelPreviewSheet, readExcelLayoutPreview, validateSingleExportLayout, validatePdfRuleConfig, excelTransformPolicy, excelTransformTypePatch, readExcelTransformConfig, isExcelTransformRuleActive, selectExcelTransformInputs, projectExcelExportFields,
    readApprovalStepCode, readStepDecision, readStepHandover, assertFlowRunBranches, captureFlowRunSuccessors, captureFlowRunBranches, captureHandlingPeople,
    agentToolBindingKey, prepareAiToolReceipt, restoreAiToolReceipt, captureReportOutput, describeReportScope, readReportOutputSource, readReportVersionLink, captureReportDeletionReadback, readReportVersionSet, assertReportVersionScope, commitReportChangesAndRead, parsePageToolPublicationManifest, formalSourcePrimaryKey, resolveFormalReadProjection, resolveFormalPrimaryKey, queryRecordPresence, settleViewSave, captureSaveReceiptCheck, pendingSaveIds, sha256].every(item => typeof item === 'function')).toBe(true)
})


it('requires registered fields and typed domain receipts at the public boundary', () => {
  type Lookup = Parameters<typeof readRegisteredRecords<'rowid'|'status',void>>[1]
  type ToolReceiptInput=Parameters<typeof prepareAiToolReceipt>[0]
  type Reader=Parameters<AiToolReceiptReview['inspect']>[0]
  type Evidence=Awaited<ReturnType<AiToolReceiptReview['inspect']>>
  expectTypeOf<Omit<ToolReceiptInput,'prompt'>>().not.toExtend<ToolReceiptInput>()
  expectTypeOf<ReturnType<typeof restoreAiToolReceipt>>().toEqualTypeOf<AiToolReceiptReview>()
  expectTypeOf<ReturnType<AiToolReceiptReview['serialize']>>().toEqualTypeOf<string>()
  expectTypeOf<Omit<ToolReceiptInput,'toolResults'>>().not.toExtend<ToolReceiptInput>()
  expectTypeOf<Omit<ToolReceiptInput,'conversationUserId'>>().not.toExtend<ToolReceiptInput>()
  expectTypeOf<Omit<Reader,'conversationUserId'>>().not.toExtend<Reader>()
  expectTypeOf<ReturnType<AiToolReceiptReview['matchesOwner']>>().toEqualTypeOf<boolean>()
  expectTypeOf<Omit<Reader,'guard'>>().not.toExtend<Reader>()
  expectTypeOf<Omit<Reader,'scenarioId'>>().not.toExtend<Reader>()
  expectTypeOf<Parameters<typeof planBlueprintRevisions>[2]>().toEqualTypeOf<BlueprintRevisions>()
    type BlueprintRevision = BlueprintRevisions['revisions'][number]
    expectTypeOf<{nodeId:string}>().not.toExtend<BlueprintRevision>()
    expectTypeOf<{name:string}>().not.toExtend<BlueprintRevision>()
    expectTypeOf<{nodeId:string;memo:number}>().not.toExtend<BlueprintRevision>()
    expectTypeOf<Parameters<typeof groupBlueprintChanges>[0]>().toEqualTypeOf<ProjectBlueprintReplacementPlan['commands']>()
  expectTypeOf<Parameters<typeof selectBlueprintChanges>[2]>().toEqualTypeOf<readonly BlueprintChangeDecision[]>()
  expectTypeOf<ReturnType<typeof selectBlueprintChanges>>().toEqualTypeOf<ApprovedBlueprintPlan>()
  expectTypeOf<Omit<BlueprintChangeDecision, 'command'>>().not.toExtend<BlueprintChangeDecision>()
  expectTypeOf<Omit<BlueprintChangeDecision, 'decision'>>().not.toExtend<BlueprintChangeDecision>()
  expectTypeOf<BlueprintChangeDecision['decision']>().toEqualTypeOf<'accept' | 'reject' | 'revise'>()
  type DecisionTarget = Pick<BlueprintChangeDecision,'command'>
  expectTypeOf<DecisionTarget & {decision:'revise'}>().not.toExtend<BlueprintChangeDecision>()
  expectTypeOf<DecisionTarget & {decision:'reject';revision:{memo:string}}>().not.toExtend<BlueprintChangeDecision>()
  expectTypeOf<DecisionTarget & {decision:'revise';revision:{name:number}}>().not.toExtend<BlueprintChangeDecision>()
  type Observation=ToolReceiptInput['toolResults'][number]
  expectTypeOf<Parameters<typeof blueprintObservation.prepare>[0]['commands'][number]>().toEqualTypeOf<BlueprintCandidateCommand>()
  expectTypeOf<Omit<BlueprintCandidateCommand,'parentNodeId'>>().not.toExtend<BlueprintCandidateCommand>()
  expectTypeOf<Omit<Observation,'arguments'>>().not.toExtend<Observation>()
  expectTypeOf<Evidence['origin']>().toEqualTypeOf<'initial'|'continued'|'interrupted'|'missing'>()
  expectTypeOf<Omit<Evidence,'origin'>>().not.toExtend<Evidence>()
  expectTypeOf<Parameters<AiToolReceiptReview['includesCall']>>().toEqualTypeOf<[string,string]>()
  expectTypeOf<Evidence['replyObserved']>().toEqualTypeOf<boolean>()
  expectTypeOf<Evidence['next']>().toEqualTypeOf<'reply'|'tools'|'unknown'>()
  expectTypeOf<Evidence['items'][number]['status']>().toEqualTypeOf<'recorded'|'conflict'|'unconfirmed'>()
  type Required = FormalReadProjection<readonly ['rowid','batch_id']>
  expectTypeOf<Omit<Required,'fields'>>().not.toExtend<Required>()
  expectTypeOf<'unknown'>().not.toExtend<Required['primaryKey']>()
  expectTypeOf<['rowid']>().not.toExtend<Required['fields']>()
  expectTypeOf<{}>().not.toExtend<Lookup['equals']>()
  expectTypeOf<{unknown:string}>().not.toExtend<Lookup['equals']>()
  expectTypeOf<Parameters<typeof readRegisteredRecords<'status',void>>[1]['fields']>().toBeNever()
  expectTypeOf<Parameters<typeof readRegisteredRecords<string,void>>[1]['fields']>().toBeNever()

  type Filter = NonNullable<Lookup['candidate']>
  expectTypeOf<{field:'missing';operator:'contains';value:string}>().not.toExtend<Filter>()
  expectTypeOf<{field:'status';operator:'contains';value:number}>().not.toExtend<Filter>()
  expectTypeOf<Extract<Lookup,{single:true}>['single']>().toEqualTypeOf<true>()

  type Counter = Parameters<typeof codeSegmentReferenceFilter>
  expectTypeOf<[number,['N']]>().not.toExtend<Counter>()
  expectTypeOf<[string,[]]>().not.toExtend<Counter>()
  type Allocation = Parameters<typeof matchCodeAllocation>[0][number]
  expectTypeOf<Omit<Allocation,'UesCode'>>().not.toExtend<Allocation>()
  type Usage = Parameters<typeof readCodeUsage>[0]
  expectTypeOf<Omit<Usage,'BusRowid'>>().not.toExtend<Usage>()
  type AllocationProof = ReturnType<typeof matchCodeAllocation>
  expectTypeOf<AllocationProof['code']>().toEqualTypeOf<string>()
  expectTypeOf<Omit<AllocationProof,'allocationId'>>().not.toExtend<AllocationProof>()
  expectTypeOf<Omit<FileReferenceList,'digest'>>().not.toExtend<FileReferenceList>()
  expectTypeOf<readonly number[]>().not.toExtend<FileReferenceList['ownerIds']>()
  expectTypeOf<Parameters<FileReferences['verify']>[1]>().toEqualTypeOf<'linked'|'detached'>()
  type SourcePath = Parameters<typeof PhysicalSource.verifyPath>[0]
  expectTypeOf<Omit<SourcePath,'viewVersion'>>().not.toExtend<SourcePath>()
  type BatchInput = Parameters<typeof prepareExcelBatch>[0]
  expectTypeOf<Omit<BatchInput,'inputDigest'>>().not.toExtend<BatchInput>()
  type BatchLookup = ReturnType<ReturnType<typeof prepareExcelBatch>['locate']>
  expectTypeOf<ReturnType<BatchLookup['read']>['rowOutcome']>().toEqualTypeOf<'unknown'>()
  type IndependentReview = ReturnType<typeof prepareExcelBatch>['reviewTarget']
  type ReviewInput = Parameters<IndependentReview>[0]
  type Resolution = ReturnType<ReturnType<IndependentReview>['reconcile']>
  expectTypeOf<Omit<ReviewInput,'targetKey'>>().not.toExtend<ReviewInput>()
  expectTypeOf<Omit<ReviewInput,'evidence'>>().not.toExtend<ReviewInput>()
  expectTypeOf<'submitted'>().not.toExtend<ReviewInput>()
  expectTypeOf<Resolution['target']>().toEqualTypeOf<null>()
  expectTypeOf<Extract<Resolution,{targetScope:'exact'}>['batch']['status']>().toEqualTypeOf<'success'>()
  expectTypeOf<Extract<Resolution,{targetScope:'file-only'}>['reason']>().toEqualTypeOf<'different-log'|'no-log'>()
  type Submission = Parameters<typeof prepareExcelTarget>[0]
  expectTypeOf<Omit<Submission,'previousLogId'>>().not.toExtend<Submission>()
  type Locate = ReturnType<typeof prepareExcelTarget>['locate']
  expectTypeOf<Readonly<Record<string,never>>>().not.toExtend<Parameters<Locate>[0]>()
  type Reconcile = ReturnType<Locate>['reconcile']
  type Reopened = ReturnType<Reconcile>
  type FileOnly = Extract<Reopened,{targetScope:'file-only'}>
  expectTypeOf<{key:string}>().not.toExtend<Parameters<Reconcile>[0]>()
  expectTypeOf<FileOnly['target']>().toEqualTypeOf<null>()
  expectTypeOf<FileOnly['reason']>().toEqualTypeOf<'different-log'|'no-log'>()
  expectTypeOf<FileOnly['batch']['status']>().toEqualTypeOf<'success'|'voided'>()
  expectTypeOf<FileOnly['batch']['replayAllowed']>().toEqualTypeOf<false>()
  expectTypeOf<Extract<Reopened,{targetScope:'exact'}>['target']['status']>().toEqualTypeOf<'success'>()
  type SeparateTarget = NonNullable<ExcelTargetBinding['targetView']>
  expectTypeOf<{logField:string;targetView:SeparateTarget}>().not.toExtend<ExcelTargetBinding>()
  expectTypeOf<Omit<SeparateTarget,'targetKey'>>().not.toExtend<SeparateTarget>()
  expectTypeOf<ReturnType<typeof describeExcelImport>>().toEqualTypeOf<ExcelImportLedger>()
  type TargetOrigin = Parameters<ExcelImportLedger['locate']>[0]
  expectTypeOf<TargetOrigin>().toEqualTypeOf<ExcelTargetScope>()
  expectTypeOf<Omit<TargetOrigin,'key'>>().not.toExtend<TargetOrigin>()
  expectTypeOf<Omit<TargetOrigin,'db'>>().not.toExtend<TargetOrigin>()
  expectTypeOf<Omit<TargetOrigin,'table'>>().not.toExtend<TargetOrigin>()
  expectTypeOf<ReturnType<ExcelImportLedger['locate']>[number]['detailKey']>().toEqualTypeOf<string>()
  type FailureInput = Parameters<typeof prepareExcelFailureLookup>[0]
  expectTypeOf<Omit<FailureInput,'inputRow'>>().not.toExtend<FailureInput>()
  expectTypeOf<Omit<FailureInput,'runtime'>>().not.toExtend<FailureInput>()
  expectTypeOf<FailureInput['inputRow']>().toEqualTypeOf<number>()
  expectTypeOf<ReturnType<typeof excelImportFailure>>().toExtend<ExcelImportReply>()
  expectTypeOf<{receipt:'failed';message:string;failure:null}>().not.toExtend<ExcelImportReply>()
  type SourceInput = Parameters<typeof prepareExcelSourcePage>[0]
  type GridRange = Parameters<ExcelSourceGridReader>[0]
  type LocateSource = ReturnType<typeof prepareExcelSourceLookup>['locate']
  expectTypeOf<Parameters<LocateSource>[1]>().toEqualTypeOf<ExcelSourceGridReader>()
  expectTypeOf<[unknown]>().not.toExtend<Parameters<LocateSource>>()
  expectTypeOf<Omit<GridRange,'sheetIndex'>>().not.toExtend<GridRange>()
  expectTypeOf<Omit<GridRange,'maxRows'>>().not.toExtend<GridRange>()
  expectTypeOf<Omit<GridRange,'maxCols'>>().not.toExtend<GridRange>()
  expectTypeOf<GridRange['sheetIndex']>().toEqualTypeOf<number>()
  expectTypeOf<Parameters<typeof verifyExcelImportRecords>[1]>().toEqualTypeOf<ExcelImportLedger['records']>()
  type PageComparison = Parameters<typeof reconcileExcelSourcePage>[0]
  expectTypeOf<Omit<SourceInput,'page'>>().not.toExtend<SourceInput>()
  expectTypeOf<Omit<PageComparison,'origin'>>().not.toExtend<PageComparison>()
  type Candidate = PageComparison['page']['rows'][number]
  expectTypeOf<Extract<Candidate,{state:'unique'}>['sourceKey']>().toEqualTypeOf<string>()
  expectTypeOf<Exclude<Candidate,{state:'unique'}>['sourceKey']>().toEqualTypeOf<null>()
  type Finding = ReturnType<typeof reconcileExcelSourcePage>['sources'][number]
  expectTypeOf<Extract<Finding,{state:'matched'}>['key']>().toEqualTypeOf<string>()
  expectTypeOf<Exclude<Finding,{state:'matched'}>['key']>().toEqualTypeOf<null>()
  expectTypeOf<Finding['replayAllowed']>().toEqualTypeOf<false>()
  type TargetRow = Parameters<ExcelImportLedger['locate']>[1][number]
  expectTypeOf<Omit<TargetRow,'logId'>>().not.toExtend<TargetRow>()
  type ReviewHistory = Parameters<typeof prepareInspectionReview>[1]
  expectTypeOf<Omit<ReviewHistory,'sourceFiles'>>().not.toExtend<ReviewHistory>()
  type FileLog = Parameters<typeof describeExcelImport>[0]
  type Detail = Parameters<typeof describeExcelImport>[1][number]
  expectTypeOf<Omit<FileLog,'import_status'>>().not.toExtend<FileLog>()
  expectTypeOf<Omit<Detail,'log_id'>>().not.toExtend<Detail>()
  type RecordRow = ExcelImportLedger['records'][number]
  expectTypeOf<RecordRow['written']>().toEqualTypeOf<number>()
  expectTypeOf<RecordRow['status']>().toEqualTypeOf<'success'|'voided'>()
  expectTypeOf<RecordRow['replayAllowed']>().toEqualTypeOf<false>()

  type Execution = Parameters<typeof readWorkflowInstance>[1][number]
  expectTypeOf<Omit<Execution,'node_id'>>().not.toExtend<Execution>()
  type Result = ReturnType<typeof readWorkflowInstance>
  expectTypeOf<Result['status']>().toEqualTypeOf<'READY'|'RUNNING'|'SUCCESS'|'FAILED'>()
  expectTypeOf<Result['steps'][number]['retryCount']>().toEqualTypeOf<number|null>()
  type Handoff=Parameters<typeof selectWorkflowHandoff>
  expectTypeOf<{definitionId:string;executionId:string}>().not.toExtend<Handoff[0]>()
  expectTypeOf<ReturnType<typeof selectWorkflowHandoff>['eventState']>().toEqualTypeOf<'matched'|'historical'>()
  type CurrentStep=Parameters<typeof selectWorkflowHandoff<'matched'>>
  expectTypeOf<Omit<CurrentStep[0],'eventState'>>().not.toExtend<CurrentStep[0]>()
  expectTypeOf<ReturnType<ReturnType<typeof readRecordedWorkflowEvent>['inspectSteps']>>().not.toExtend<CurrentStep[2]>()
  expectTypeOf<ReturnType<typeof selectWorkflowHandoff<'matched'>>['eventState']>().toEqualTypeOf<'matched'>()
  type HistoryPage=Parameters<typeof readWorkflowHistoryPage>[0]
  expectTypeOf<Omit<HistoryPage,'countReported'>>().not.toExtend<HistoryPage>()
  expectTypeOf<ReturnType<typeof readWorkflowHistoryPage>['ids']>().toEqualTypeOf<readonly string[]>()
  type Run = Parameters<typeof prepareWorkflowRun>[0]
  expectTypeOf<Omit<Run,'version'>>().not.toExtend<Run>()
  expectTypeOf<Omit<Run,'primary'>>().not.toExtend<Run>()
  expectTypeOf<ReturnType<typeof readWorkflowOutput>['instanceId']>().toEqualTypeOf<null>()
  expectTypeOf<Parameters<typeof readWorkflowOutput>>().toEqualTypeOf<[unknown,WorkflowRunTarget]>()
  expectTypeOf<WorkflowBusinessRow>().not.toExtend<WorkflowRunTarget>()
  expectTypeOf<Omit<Run,'event'>>().not.toExtend<Run>()
  type PrepareRun=ReturnType<typeof createWorkflowRunSequence>['prepare']
  type NextRun=Parameters<PrepareRun>[0]
  type RunConfirmation=Parameters<Awaited<ReturnType<PrepareRun>>['accept']>[0]
  expectTypeOf<NextRun['event']>().toEqualTypeOf<WorkflowTrigger|null>()
  expectTypeOf<Omit<NextRun,'review'>>().not.toExtend<NextRun>()
  expectTypeOf<Omit<WorkflowTrigger,'key'>>().not.toExtend<WorkflowTrigger>()
  expectTypeOf<Omit<RunConfirmation,'observed'>>().not.toExtend<RunConfirmation>()
  expectTypeOf<RunConfirmation['receipt']>().toEqualTypeOf<ReturnType<typeof readWorkflowOutput>>()
  expectTypeOf<NonNullable<RunConfirmation['observed']>['status']>().toEqualTypeOf<Result['status']>()
  type Entry=NonNullable<WorkflowRunTarget['event']>
  expectTypeOf<Omit<Entry,'eventField'>>().not.toExtend<Entry>()
  expectTypeOf<Omit<Entry,'eventKey'>>().not.toExtend<Entry>()
  type TracedStep=ReturnType<ReturnType<typeof readWorkflowEvent>['inspectSteps']>['steps'][number]
  expectTypeOf<TracedStep['eventOutput']>().toEqualTypeOf<'same-pair'|'multiple'|'unverified'>()
  expectTypeOf<TracedStep['input']>().toEqualTypeOf<'start'|'shared'|'unavailable'>()
  type EventInput = Parameters<typeof readWorkflowEvent>[0]
  expectTypeOf<Omit<EventInput,'instanceId'>>().not.toExtend<EventInput>()
  expectTypeOf<EventInput['instanceId']>().toEqualTypeOf<string|null>()
  expectTypeOf<Omit<EventInput,'business'>>().not.toExtend<EventInput>()
  expectTypeOf<Omit<WorkflowBusinessRow,'primary'>>().not.toExtend<WorkflowBusinessRow>()
  expectTypeOf<Omit<EventInput,'eventKey'>>().not.toExtend<EventInput>()
  expectTypeOf<Omit<EventInput,'eventField'>>().not.toExtend<EventInput>()
  expectTypeOf<ReturnType<typeof readWorkflowEvent>['eventMatch']>().toEqualTypeOf<'input'|'input-and-output'>()
  type Historical = Parameters<typeof readRecordedWorkflowEvent>[0]
  expectTypeOf<Historical['business']>().toEqualTypeOf<WorkflowBusinessRow>()
  expectTypeOf<Omit<Historical,'instanceId'>>().not.toExtend<Historical>()
  expectTypeOf<Historical['instanceId']>().toEqualTypeOf<string>()
  expectTypeOf<Omit<Historical,'executionId'>>().not.toExtend<Historical>()
  type HistoricalStep=ReturnType<ReturnType<typeof readRecordedWorkflowEvent>['inspectSteps']>['steps'][number]
  expectTypeOf<HistoricalStep['eventState']>().toEqualTypeOf<'historical'>()
  expectTypeOf<HistoricalStep['startExecutionId']>().toEqualTypeOf<string>()
  expectTypeOf<TracedStep['eventState']>().toEqualTypeOf<'matched'>()
  expectTypeOf<ReturnType<typeof selectWorkflowEventExecution>>().toEqualTypeOf<string|null>()
  type Start = Parameters<typeof readWorkflowStart>
  expectTypeOf<Omit<Start[0],'executionId'>>().not.toExtend<Start[0]>()
  expectTypeOf<Omit<Start[1],'position_type'>>().not.toExtend<Start[1]>()
  expectTypeOf<Omit<Start[2],'input_params'>>().not.toExtend<Start[2]>()
  expectTypeOf<ReturnType<typeof readWorkflowStart>['inputCount']>().toEqualTypeOf<number>()
  type Decision = Parameters<typeof readStepDecision>[0]
  expectTypeOf<Omit<Decision,'Executor'>>().not.toExtend<Decision>()
  expectTypeOf<ReturnType<typeof readStepDecision>['kind']>().toEqualTypeOf<'pending'|'receiver'|'other'|'preempted'|'revoked'|'returned'|'backward'|'forced-return'|'forced-revoke'|'rejected'|'unverified'>()
  type Step = Parameters<typeof readStepHandover>[1]
  expectTypeOf<Omit<Step,'STATUS'>>().not.toExtend<Step>()
  type ScopeProof = Parameters<typeof readStepHandover>[2]
  expectTypeOf<ScopeProof>().toEqualTypeOf<ApprovalHandoverScope>()
  expectTypeOf<Omit<ScopeProof,'creatorId'>>().not.toExtend<ScopeProof>()
  expectTypeOf<Omit<ScopeProof,'visible'>>().not.toExtend<ScopeProof>()
  type Next = NonNullable<ReturnType<ScopeProof['visible']>>
  expectTypeOf<Omit<Next,'SendUserId'>>().not.toExtend<Next>()
  expectTypeOf<Step>().toEqualTypeOf<ApprovalHandoverRow>()
  expectTypeOf<Omit<Step,'STEPTYPE'>>().not.toExtend<Step>()
  expectTypeOf<Omit<Step,'ReceiveUserId'> & {ReceiveUserId:number}>().not.toExtend<Step>()
  expectTypeOf<ReturnType<typeof readStepHandover>>().toEqualTypeOf<ApprovalHandover>()
  expectTypeOf<ApprovalHandover['previous']>().toEqualTypeOf<string|null>()
  expectTypeOf<ApprovalHandover['revocations']>().toEqualTypeOf<ApprovalHandover['next']>()
  expectTypeOf<ApprovalHandover['mergeSources']>().toEqualTypeOf<ApprovalHandover['next']>()
  expectTypeOf<ApprovalHandover['mergeTargets']>().toEqualTypeOf<ApprovalHandover['next']>()
  expectTypeOf<ApprovalHandover['next'][number]['receiver']>().toEqualTypeOf<string|null>()
  expectTypeOf<ReturnType<typeof selectWorkflowRun>['status']>().toEqualTypeOf<Result['status']>()
  type Rollback=ApprovalHandover['rollbacks'][number]
  expectTypeOf<Rollback['kind']>().toEqualTypeOf<'return'|'backward'>()
  expectTypeOf<Rollback['transfers']>().toEqualTypeOf<ApprovalHandover['next']>()
  expectTypeOf<Omit<Rollback,'anchor'>>().not.toExtend<Rollback>()
  type Review=ReturnType<typeof captureFlowRunSuccessors>
  type Successor=Parameters<Review>[0][number]
  type Target=Parameters<typeof captureFlowRunSuccessors>[0][number]
  expectTypeOf<Omit<Target,'end'>>().not.toExtend<Target>()
  expectTypeOf<Omit<Successor,'stepType'>>().not.toExtend<Successor>()
  expectTypeOf<Successor>().toEqualTypeOf<ApprovalSuccessor>()
  expectTypeOf<Omit<Successor,'userId'>>().not.toExtend<Successor>()
  expectTypeOf<Omit<Successor,'executor'>>().not.toExtend<Successor>()
  expectTypeOf<Omit<Successor,'status'>>().not.toExtend<Successor>()
  expectTypeOf<Omit<Successor,'state'>>().not.toExtend<Successor>()
  type Comparison=ReturnType<Review>
  expectTypeOf<Parameters<typeof captureFlowRunSuccessors>[1]>().toEqualTypeOf<ReadonlySet<string>>()
  expectTypeOf<Comparison['priorSteps']>().toEqualTypeOf<readonly string[]>()
  expectTypeOf<Comparison['recipients'][number]['steps']>().toEqualTypeOf<readonly ApprovalSuccessorOutcome[]>()
  expectTypeOf<Comparison['alignment']>().toEqualTypeOf<'unselected'|'matched'|'conflict'|'unverified'>()
  expectTypeOf<Comparison['revokedEndStep']>().toEqualTypeOf<string|null>()
  expectTypeOf<Comparison['endStep']>().toEqualTypeOf<string|null>()
  expectTypeOf<Comparison['automatic'][number]['steps']>().toEqualTypeOf<readonly ApprovalSuccessorOutcome[]>()
  type Scope = Parameters<typeof captureReportOutput>[2]
  expectTypeOf<Omit<Scope,'scopeHash'>>().not.toExtend<Scope>()
  type Original = ConstructorParameters<typeof RegisteredFileReader>[0]
  expectTypeOf<Omit<Original, 'assertCurrent'>>().not.toExtend<Original>()
  expectTypeOf<Omit<Original, 'fileId'>>().not.toExtend<Original>()
  type Registration = Awaited<ReturnType<RegisteredFileReader['verify']>>
  expectTypeOf<Omit<Registration,'statusVersion'>>().not.toExtend<Registration>()
})

it('字典选用须给出原业务行和字段，每个选值独立返回核对结果',()=>{
  type Discard=DataView['captureFieldDiscard']
  expectTypeOf<Parameters<Discard>>().toEqualTypeOf<[string|number,string|DataFieldMemberRef]>()
  expectTypeOf<ReturnType<Discard>>().toEqualTypeOf<(()=>void)|undefined>()
  type Request = Parameters<typeof DictionaryConsumer.refreshOptions>[0]
  type Captured = ReturnType<typeof DictionaryConsumer.captureChoice>
  expectTypeOf<Omit<Request,'definitionKey'>>().not.toExtend<Request>()
  expectTypeOf<Request['definitionKey']>().toEqualTypeOf<Request['keys'][number]>()
  expectTypeOf<Omit<Captured,'definition'>>().not.toExtend<Captured>()
  expectTypeOf<Captured['definition']['applicationId']>().toEqualTypeOf<string>()
  expectTypeOf<Captured['definition']['code']>().toEqualTypeOf<'0'|'1'|null>()
  type Choice = Parameters<typeof DictionaryConsumer.captureChoice>[0]
  type Check = Awaited<ReturnType<typeof DictionaryConsumer.verifyChoices>>
  type Results = Awaited<ReturnType<Check['readback']>>
  expectTypeOf<Omit<Choice,'rowId'>>().not.toExtend<Choice>()
  expectTypeOf<Omit<Choice,'field'>>().not.toExtend<Choice>()
  expectTypeOf<boolean>().not.toExtend<Choice['value']>()
  type Result = Readonly<{
    rowId:string|number, field:string, state:'unread'|'definitionMissing'|'definitionDeleted'|'definitionRestricted'|'definitionChanged'|'current'|'missing'|'recoded'|'replaced'|'renamed'
  }>
  expectTypeOf<Results>().toEqualTypeOf<Readonly<{complete:boolean,items:readonly Result[]}>>()
  expectTypeOf<Omit<Results,'complete'>>().not.toExtend<Results>()
  expectTypeOf<Omit<Results,'items'>>().not.toExtend<Results>()
  expectTypeOf<readonly Result[]>().not.toExtend<Results>()
})

it('规则启用按原事件、账套和结果键准备，字段表达式不能冒充固定维度',()=>{
  type Input = Parameters<typeof DimensionRuleActivation.prepare>[0]
  type Output = Input['outputs'][number]
  type Review = ReturnType<DimensionRuleActivation['currentOutputs']>[number]
  expectTypeOf<Extract<Review,{source:'CONST'}>['revision']>().toEqualTypeOf<number>()
  expectTypeOf<'revision'>().not.toExtend<keyof Extract<Review,{source:'FIELD'}>>()
  expectTypeOf<Omit<Input,'ruleId'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input,'eventId'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input,'account'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input,'bindings'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Output,'id'>>().not.toExtend<Output>()
  expectTypeOf<Output['source']>().toEqualTypeOf<'CONST'|'FIELD'>()
  expectTypeOf<Awaited<ReturnType<typeof DimensionRuleActivation.prepare>>>().toEqualTypeOf<DimensionRuleActivation>()
})

it('执行人缺列和可读空值分别建模，不可省略读取状态',()=>{
  type Actor=ApprovalSuccessor['executor']
  expectTypeOf<Actor>().toEqualTypeOf<Readonly<{read:'unavailable'}|{read:'visible';value:string|null}>>()
  expectTypeOf<{read:'visible'}>().not.toExtend<Actor>()
  expectTypeOf<{value:null}>().not.toExtend<Actor>()
})

it('策划批次接收方、目标键和原回执来源不能省略',()=>{
  expect(captureBlueprintReceipt).toBeTypeOf('function')
  type Input=Parameters<typeof captureBlueprintReceipt>[0]
  expectTypeOf<ReturnType<typeof captureBlueprintReceipt>>().toEqualTypeOf<BlueprintReceiptCheck>()
  expectTypeOf<Omit<Input,'view'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input,'receive'>>().not.toExtend<Input>()
  expectTypeOf<Omit<Input,'commands'>>().not.toExtend<Input>()
  expectTypeOf<Parameters<Input['receive']>[0]>().toEqualTypeOf<BlueprintSaveReceipt>()
  expectTypeOf<BlueprintSaveReceipt['source']>().toEqualTypeOf<'direct'|'verified'>()
  type Saved=Extract<BlueprintSaveReceipt,{state:'confirmed'}>
  type Rejected=Extract<BlueprintSaveReceipt,{state:'not-applied'}>
  expectTypeOf<BlueprintSaveReceipt['state']>().toEqualTypeOf<'confirmed'|'not-applied'>()
  expectTypeOf<Omit<Saved,'updatedNodeIds'>>().not.toExtend<BlueprintSaveReceipt>()
  expectTypeOf<Omit<Saved,'createdNodeIds'>>().not.toExtend<BlueprintSaveReceipt>()
  expectTypeOf<Omit<Saved,'state'>>().not.toExtend<BlueprintSaveReceipt>()
  expectTypeOf<Omit<Rejected,'rejectedNodeIds'>>().not.toExtend<BlueprintSaveReceipt>()
  expectTypeOf<Rejected['rejectedNodeIds']>().toEqualTypeOf<readonly string[]>()
  expectTypeOf<Rejected>().not.toHaveProperty('createdNodeIds')
})
