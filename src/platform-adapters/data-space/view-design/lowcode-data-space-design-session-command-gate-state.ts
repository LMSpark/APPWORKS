import type { InputParameterEditHost } from '../input-parameters/lowcode-data-space-input-parameter-session'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionCommandGateState } from './lowcode-data-space-design-session-command-gate-access'

export type DesignSessionCommandGateStateHost = Readonly<{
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
}>

export function createDesignSessionCommandGateState(host: DesignSessionCommandGateStateHost): DesignSessionCommandGateState {
  return {
    get disposed() { return host.getDisposed() },
    get file() { return host.getFile() },
    get generation() { return host.getGeneration() },
    get definition() { return host.getDefinition() },
    get definitionError() { return host.getDefinitionError() },
    set definitionError(value: Error | null) { host.setDefinitionError(value) },
    get diagnostics() { return host.getDiagnostics() },
    set diagnostics(value: readonly string[]) { host.setDiagnostics(value) },
    get relationDefinitionKey() { return host.getRelationDefinitionKey() },
    set relationDefinitionKey(value: string | null) { host.setRelationDefinitionKey(value) },
    get relationDefinitionReadVersion() { return host.getRelationDefinitionReadVersion() },
    set relationDefinitionReadVersion(value: number) { host.setRelationDefinitionReadVersion(value) },
    get inputParameterHost() { return host.getInputParameterHost() },
    set inputParameterHost(value: InputParameterEditHost | null) { host.setInputParameterHost(value) },
    get runtimePlanConfirmed() { return host.getRuntimePlanConfirmed() },
    set runtimePlanConfirmed(value: number) { host.setRuntimePlanConfirmed(value) },
    get runtimePlanPending() { return host.getRuntimePlanPending() },
    set runtimePlanPending(value: boolean) { host.setRuntimePlanPending(value) },
    get runtimePlanError() { return host.getRuntimePlanError() },
    set runtimePlanError(value: string | undefined) { host.setRuntimePlanError(value) },
    get runtimePlanFileRevision() { return host.getRuntimePlanFileRevision() },
    set runtimePlanFileRevision(value: number | undefined) { host.setRuntimePlanFileRevision(value) },
    get metadataSave() { return host.getMetadataSave() },
    set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined) { host.setMetadataSave(value) },
  }
}