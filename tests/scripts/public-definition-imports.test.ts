import {FileUploadAttempt, fileSnapshotVersions, formatFileSnapshotName} from '@spark-appworks/spark-files'
import {ApprovalLayout, WorkflowLayoutDocument} from '@spark-appworks/spark-process'
import {DataViewSelectionValue} from '@spark-appworks/spark-data'
import {capturePageRoute,readCatalogSelection} from '@spark-appworks/spark-component'
import {freezeOwnData} from '@spark-appworks/spark-utils'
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
  expect([capturePageRoute, readCatalogSelection, DataViewSelectionValue.singleString, freezeOwnData, FileUploadAttempt, fileSnapshotVersions, formatFileSnapshotName,
    ApprovalLayout.project, WorkflowLayoutDocument.arrange].every(item => typeof item === 'function')).toBe(true)
})
