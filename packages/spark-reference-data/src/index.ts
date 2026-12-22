/**
 * @module @spark-appworks/spark-reference-data:index
 * 职责：物理来源选择及复核、字典定义与条目的查询、候选校验和分项保存。
 * 边界：使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。
 * AI用途：由原字典实例维护定义和条目。
 */
export {PhysicalSource, type PhysicalSourceOrigin} from './physical-source'
export {DictionaryConsumer} from './dictionary/consumer'
export {DictionarySchema} from './dictionary/schema'
export {DictionaryWorkspace} from './dictionary/workspace'
