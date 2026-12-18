/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/response-action-modules
 * 职责：公开价格、事实、响应与资格复核动作。
 * 边界：复算不形成批准价，草拟答复须再核对。
 * AI用途：选择批准事实、证明与报价核查动作后编拟响应。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 报价单复算。 */
export class PriceSheet {
 /** 为报价单复算绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 复算报价。 */ public async 复算报价(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'28',input)}}
/** 正式批准价读取。 */
export class ApprovedPrice {
 /** 为正式批准价读取绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 读取批准价。 */ public async 读取批准价(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'29',input)}}
/** 批准事实版本登记与读取。 */
export class FactVersion {
 /** 为批准事实版本登记与读取绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 登记批准使用的事实。 */ public async 登记批准使用的事实(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'30',input)}
 /** 读取批准使用的事实。 */ public async 读取批准使用的事实(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'31',input)}}
/** 答复任务分派。 */
export class ResponseAssignment {
 /** 为答复任务分派绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 分派答复。 */ public async 分派答复(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'34',input)}}
/** 资格证明选择核验。 */
export class QualificationReview {
 /** 为资格证明选择核验绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核所选证明。 */ public async 核所选证明(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'35',input)}}
/** 响应编拟与答复核对。 */
export class Response {
 /** 为响应编拟与答复核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 编拟响应。 */ public async 编拟响应(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'36',input)}
 /** 核对答复。 */ public async 核对答复(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'37',input)}}
