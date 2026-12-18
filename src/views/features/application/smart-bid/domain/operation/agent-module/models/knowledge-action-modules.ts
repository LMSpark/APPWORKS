/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/knowledge-action-modules
 * 职责：公开知识目录与 AI 作业动作；方法名由正式 ClassModel 编译器投影。
 * 边界：冻结输入、执行与验证各有独立回执。
 * AI用途：按本步输入定位指南、执行、回读、退回与验证入口。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 知识指南检索。 */
export class KnowledgeGuide {
 /** 为知识指南检索绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 查指南。 */
 public async 查指南(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'01',input)}
}
/** 单项动作指南读取。 */
export class ActionContract {
 /** 为单项动作指南读取绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 读动作指南。 */
 public async 读动作指南(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'02',input)}
}
/** 本步输入清单冻结与回读。 */
export class ContextManifest {
 /** 为本步输入清单冻结与回读绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 冻结本步输入。 */
 public async 冻结本步输入(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'03',input)}
 /** 回读本步输入。 */
 public async 回读本步输入(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'05',input)}
}
/** 作业单步执行和退回。 */
export class GenerationRun {
 /** 为作业单步执行和退回绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 执行一步。 */
 public async 执行一步(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'04',input)}
 /** 退回一步。 */
 public async 退回一步(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'07',input)}
}
/** 单步返回结果验证。 */
export class ActionVerification {
 /** 为单步返回结果验证绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 验证返回。 */
 public async 验证返回(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'06',input)}
}
