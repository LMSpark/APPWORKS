/**
 * @module @spark-appworks/spark-reference-data:index
 * 职责：物理来源选择与复核、字典维护、维度定义引用与有效期校验。
 * 边界：使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。
 * AI用途：由原字典实例维护定义和条目。
 */
export {DimensionSourceBindings, type DimensionSourceSavedBinding} from './dimension-source-binding'
export {DimensionSourceMappings} from './dimension-mapping'
export {DimensionSourceCollections} from './dimension-collection'
export {readDimensionDictionary} from './dimension-dictionary'
export {dimensionDirectoryCodeRule} from './dimension-directory'
export {DimensionValidity} from './dimension-validity'
export {DimensionRuleActivation} from './dimension-rule-activation'
export {DimensionDefinitionVersion, DimensionRuleDefinitions, verifyDimensionReferences} from './dimension-reference'
export {PhysicalSource, type PhysicalSourceOrigin} from './physical-source'
export {DictionaryChoiceDraft, type DictionaryChoiceField} from './dictionary/choice-draft'
export {DictionaryConsumer, type DictionaryChoiceCheck, type DictionaryOptionReader, type DictionaryOptionState} from './dictionary/consumer'
export {DictionarySchema} from './dictionary/schema'
export {DictionaryWorkspace} from './dictionary/workspace'
