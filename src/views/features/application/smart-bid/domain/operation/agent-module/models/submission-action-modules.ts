/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/submission-action-modules
 * 职责：公开封装、递交、回执和截止组合动作。
 * 边界：办理回执与截止组合分别确认，未知不重发。
 * AI用途：区分递交动作、查询原次办理和核对接收凭据。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 递交文件封装和包内核对。 */
export class SubmissionPackage {
 /** 为递交文件封装和包内核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 封装递交文件。 */ public async 封装递交文件(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'49',input)}
 /** 核对包内文件。 */ public async 核对包内文件(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'50',input)}}
/** 递交、撤回与原次办理查询。 */
export class SubmissionAttempt {
 /** 为递交、撤回与原次办理查询绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 办理递交或撤回。 */ public async 办理递交或撤回(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'51',input)}
 /** 查本次办理。 */ public async 查本次办理(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'52',input)}}
/** 渠道接收凭据核验。 */
export class ChannelReceipt {
 /** 为渠道接收凭据核验绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核接收凭据。 */ public async 核接收凭据(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'53',input)}}
/** 截止时点递交组合核对。 */
export class SubmissionReconciliation {
 /** 为截止时点递交组合核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核截止组合。 */ public async 核截止组合(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'54',input)}}
