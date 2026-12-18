/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/tender-analysis-action-modules
 * 职责：公开要求、依据、递交义务及阶段结果动作。
 * 边界：冻结依据不能代替递交或阶段结果。
 * AI用途：按条款确认依据与应递交事项，再核阶段结果。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 招标条款确定。 */
export class Requirement {
 /** 为招标条款确定绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 确定条款。 */ public async 确定条款(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'21',input)}}
/** 编制依据冻结。 */
export class Baseline {
 /** 为编制依据冻结绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 冻结依据。 */ public async 冻结依据(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'22',input)}}
/** 应递交事项列举。 */
export class SubmissionObligation {
 /** 为应递交事项列举绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 列出应递交事项。 */ public async 列出应递交事项(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'24',input)}}
/** 招标阶段结果核对。 */
export class TenderOutcome {
 /** 为招标阶段结果核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核阶段结果。 */ public async 核阶段结果(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'58',input)}}
