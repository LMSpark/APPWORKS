/**
 * @module @spark-appworks/spark-numbering:index
 * 职责：业务编号的规则分段、初始化日期和顺序区间。
 * 边界：只解释已核定的分段和原视图。预览不领号，初始化和正式分配由原命令提交。
 * AI用途：按原设计验证初始化，不执行号码分配。
 */
export {codeNodeTypeLabel, isFixedCodeNode, resolveCodeNodeType, takeCodeSegmentNumber} from './node-type'
export {CodeSequenceRange} from './code-sequence-range'
export {type InitializationDate, resolveCodeInitializationDate} from './initialization-date'
export {type CodeInitializationPlan, getCodeInitializationPlan} from './initialization-plan'
export {codeSegmentReferenceFilter, type CodeInitializationRecords, prepareInitializationRecords} from './initialization-records'
export {type CodeInitializationCombination, readInitializationCombinations} from './initialization-combinations'

export {matchBusinessCodeRule, matchCodeAllocation, readCodeUsage, type CodeUsage, type CodeAllocation} from './allocation'
