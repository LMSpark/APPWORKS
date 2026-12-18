/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/authoring-action-modules
 * 职责：公开分册、模板、候选、采用与审核动作。
 * 边界：生成候选不自动采用，审核覆盖需独立核验。
 * AI用途：按分册选择原表并区分候选生成、采用和审核。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 投标分册的编制范围策划。 */
export class BidVolume {
 /** 为投标分册的编制范围策划绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 策划分册。 */ public async 策划分册(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'32',input)}}
/** 招标原表与文档模板匹配。 */
export class DocumentTemplate {
 /** 为招标原表与文档模板匹配绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 匹配原表。 */ public async 匹配原表(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'33',input)}}
/** 编制内容的候选版本生成。 */
export class ContentRevision {
 /** 为编制内容的候选版本生成绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 生成候选。 */ public async 生成候选(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'38',input)}}
/** 选定候选的变更采用。 */
export class ContentAdoption {
 /** 为选定候选的变更采用绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 采用变更。 */ public async 采用变更(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'39',input)}}
/** 编制审核范围覆盖核对。 */
export class Approval {
 /** 为编制审核范围覆盖核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核审核覆盖。 */ public async 核审核覆盖(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'45',input)}}
