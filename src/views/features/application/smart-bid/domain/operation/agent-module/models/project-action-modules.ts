/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/project-action-modules
 * 职责：公开投标项目、主体、成员、决策和移交动作。
 * 边界：项目主体、成员组合与移交轮次分别核对。
 * AI用途：定位标段、投标决策和本轮移交的动作入口。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 投标标段定位。 */
export class TenderLot {
 /** 为投标标段定位绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 定位标段。 */ public async 定位标段(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'08',input)}}
/** 投标企业身份识别。 */
export class BidSubject {
 /** 为投标企业身份识别绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 识别企业。 */ public async 识别企业(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'09',input)}}
/** 项目成员组合核对。 */
export class ProjectSubject {
 /** 为项目成员组合核对绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核成员组合。 */ public async 核成员组合(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'18',input)}}
/** 投标参与决策登记。 */
export class ParticipationDecision {
 /** 为投标参与决策登记绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 登记投标决策。 */ public async 登记投标决策(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'19',input)}}
/** 编制项目范围绑定。 */
export class ContentProject {
 /** 为编制项目范围绑定绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 绑定编制范围。 */ public async 绑定编制范围(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'20',input)}}
/** 本轮投标移交检查。 */
export class BidHandoff {
 /** 为本轮投标移交检查绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核本轮移交。 */ public async 核本轮移交(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'59',input)}}
