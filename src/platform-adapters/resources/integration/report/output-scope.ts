/**
 * @module report/output-scope
 * 职责：从当前应用的正式设计视图取得启用版本引用的模型和关系。
 * 边界：沿用当前会话，不切到模板所属应用，不发起导出。
 * AI用途：核对模板输入，缺少设计读取能力时保留待核。
 */
import {sha256} from '@spark-appworks/spark-utils'
import {describeReportScope} from '@spark-appworks/spark-report'
import {DATA_SPACE_DESIGN_FORM_KEY} from '../../../api'
import {readLowcodeExecutionProject} from '../../../data-space/runtime'
import {lowcodeApi} from '../../../lowcode-http'

/** 固定发起核对时的执行域。原目录行、页面或会话失效时丢弃迟到结果。 */
export function captureReportScope(current: () => void) {
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {current(); execution.assertCurrent()}
  return async (dataSpaceId: string) => {
    assertCurrent()
    const input = {dataSpaceId,designScenarioId:DATA_SPACE_DESIGN_FORM_KEY,assertCurrent}
    const design = lowcodeApi.dataSpace.design
    const models = await design.readModels(input)
    assertCurrent()
    const relations = await design.readRelations(input)
    assertCurrent()
    const {binding,...range} = describeReportScope(models,relations)
    const scopeHash = await sha256(binding)
    assertCurrent()
    return {...range,scopeHash}
  }
}
