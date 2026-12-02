import type { InputParameterEditHost } from '../input-parameters/lowcode-data-space-input-parameter-session'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionCommandGateRefs } from './lowcode-data-space-design-session-command-gate-access'
import { createDesignSessionCommandGateState } from './lowcode-data-space-design-session-command-gate-state'

export type DesignSessionCommandGateBindingHost = Readonly<{
  getDisposed(): boolean
  getFile(): ScenarioViewFile | null
  getGeneration(): number
  getDefinition(): SparkData.DataSet | null
  getDefinitionError(): Error | null
  setDefinitionError(value: Error | null): void
  getDiagnostics(): readonly string[]
  setDiagnostics(value: readonly string[]): void
  getRelationDefinitionKey(): string | null
  setRelationDefinitionKey(value: string | null): void
  getRelationDefinitionReadVersion(): number
  setRelationDefinitionReadVersion(value: number): void
  getInputParameterHost(): InputParameterEditHost | null
  setInputParameterHost(value: InputParameterEditHost | null): void
  getRuntimePlanConfirmed(): number
  setRuntimePlanConfirmed(value: number): void
  getRuntimePlanPending(): boolean
  setRuntimePlanPending(value: boolean): void
  getRuntimePlanError(): string | undefined
  setRuntimePlanError(value: string | undefined): void
  getRuntimePlanFileRevision(): number | undefined
  setRuntimePlanFileRevision(value: number | undefined): void
  getMetadataSave(): Readonly<{intent: symbol; batchId: string}> | undefined
  setMetadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined): void
  commandGateRefs(): DesignSessionCommandGateRefs
}>

export function designSessionCommandGateState(host: DesignSessionCommandGateBindingHost) {
  return createDesignSessionCommandGateState({
    getDisposed: () => host.getDisposed(),
    getFile: () => host.getFile(),
    getGeneration: () => host.getGeneration(),
    getDefinition: () => host.getDefinition(),
    getDefinitionError: () => host.getDefinitionError(),
    setDefinitionError: value => host.setDefinitionError(value),
    getDiagnostics: () => host.getDiagnostics(),
    setDiagnostics: value => host.setDiagnostics(value),
    getRelationDefinitionKey: () => host.getRelationDefinitionKey(),
    setRelationDefinitionKey: value => host.setRelationDefinitionKey(value),
    getRelationDefinitionReadVersion: () => host.getRelationDefinitionReadVersion(),
    setRelationDefinitionReadVersion: value => host.setRelationDefinitionReadVersion(value),
    getInputParameterHost: () => host.getInputParameterHost(),
    setInputParameterHost: value => host.setInputParameterHost(value),
    getRuntimePlanConfirmed: () => host.getRuntimePlanConfirmed(),
    setRuntimePlanConfirmed: value => host.setRuntimePlanConfirmed(value),
    getRuntimePlanPending: () => host.getRuntimePlanPending(),
    setRuntimePlanPending: value => host.setRuntimePlanPending(value),
    getRuntimePlanError: () => host.getRuntimePlanError(),
    setRuntimePlanError: value => host.setRuntimePlanError(value),
    getRuntimePlanFileRevision: () => host.getRuntimePlanFileRevision(),
    setRuntimePlanFileRevision: value => host.setRuntimePlanFileRevision(value),
    getMetadataSave: () => host.getMetadataSave(),
    setMetadataSave: value => host.setMetadataSave(value),
  })
}