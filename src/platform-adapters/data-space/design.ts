/**
 * @module app:lowcode/data-space/design
 * 职责：为当前应用装配数据空间设计会话、模型来源与文件执行器。
 * 边界：设计场景身份与目标空间分离，应用或会话变化后停止使用原会话。
 * AI用途：打开设计器时传入目标空间键，按需加载关系图和完整定义。
 */
import * as LowcodePlatform from '@/platform-adapters/api'
import { lowcodeApi, lowcodeDesignFileUpload } from '@/platform-adapters/lowcode-http'
import { LowcodeDataSpaceModelSourceReader } from './model-source/model-source-reader'
import { getAppProjectBlueprintWorkspace } from '@/platform-adapters/project/project-shell'
import { LowcodeDataSpaceViewDesign, type SessionLoadOptions } from './view-design/view-design'
import { loadLowcodeDataSpaceMetadata, loadScenarioDataSet } from './runtime'
import {createLowcodeFileResourceExecutors} from '../resources/repository/file-resource-registry'
import { lowcodeDataSpaceLayout } from './layout'
import {publishRuntimeDataSetPlan} from './runtime-data-set-plan-file'

function staleScope(): Error {
  return new Error('SPARK_EXECUTION_SCOPE_STALE: 数据空间设计所属应用或会话已失效')
}

function assertCurrentScope(token: string): void {
  try {
    if (lowcodeApi.readRequestScope().token !== token) throw staleScope()
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('SPARK_EXECUTION_SCOPE_STALE:')) throw error
    throw staleScope()
  }
}

function createViewDesign(scope: ReturnType<typeof lowcodeApi.readRequestScope>): LowcodeDataSpaceViewDesign {
  const applicationId = Object.entries(scope.headers).find(([key]) => key.toLowerCase() === 'x-appid')?.[1]
  if (typeof applicationId !== 'string' || !applicationId.trim()) {
    throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: 视图配置需要明确应用')
  }
  const assertScope = () => {
    assertCurrentScope(scope.token)
    const currentAppId = Object.entries(lowcodeApi.readRequestScope().headers)
      .find(([key]) => key.toLowerCase() === 'x-appid')?.[1]
    if (currentAppId !== applicationId) throw staleScope()
  }
  return new LowcodeDataSpaceViewDesign({
    workspace: getAppProjectBlueprintWorkspace(applicationId), assertScope,
    fileResourceExecutors: createLowcodeFileResourceExecutors({applicationId, api: lowcodeApi.design, fileUpload: lowcodeDesignFileUpload, assertCurrent: assertScope}),
    readModel: (input, metadata) => lowcodeApi.dataSpace.design.readModel({
      designScenarioId: LowcodePlatform.DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId: input.scenarioId,
      metaName: input.modelName, assertCurrent: assertScope,
    }, metadata),
    assemble: ({scenarioId, config, fileExecutors, projectionBindings, modelScope, metadataDataSet}) => loadScenarioDataSet({scenarioId, config, assertCurrent: assertScope,
      ...(metadataDataSet ? {metadataDataSet} : {}),
      ...(modelScope === undefined ? {} : {modelScope}),
      ...(fileExecutors ? {fileExecutors} : {}),
      ...(projectionBindings ? {projectionBindings} : {})}),
    loadMetadata: loadLowcodeDataSpaceMetadata,
    readLegacyLayout: lowcodeDataSpaceLayout.createReader().readDataSpaceLayout,
    publishRuntimeDataSetPlan,
    modelSources: new LowcodeDataSpaceModelSourceReader(),
  })
}

/** 先交付概览及文件；画布由loadGraphRelations读取端点，完整编辑工作区再经loadDefinition装配目标结构。 */
export function openLowcodeDataSpaceDesignSession(targetId: string, options: SessionLoadOptions = {}) {
  return createViewDesign(lowcodeApi.readRequestScope()).openDesignSession(targetId, {deferDefinition: true, ...options})
}
