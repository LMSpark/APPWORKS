/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/collaboration-action-modules
 * 职责：公开问题登记与复验动作。
 * 边界：登记记录不能替代复验结果。
 * AI用途：按原问题定位登记与复验方法。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 问题登记和原问题复验。 */
export class CheckFinding {
 /** 为问题登记和原问题复验绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 登记问题。 */ public async 登记问题(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'43',input)}
 /** 复验问题。 */ public async 复验问题(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'44',input)}}
