/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/authority-action-modules
 * 职责：公开企业资料、用途、人员、担保与代表授权动作。
 * 边界：资料版本、使用决定与代理资格分别办理。
 * AI用途：核查拟任人员、担保与委托所需的资料版本和用途。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 适用企业资料版本选取。 */
export class ResourceVersion {
 /** 为适用企业资料版本选取绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 取适用材料。 */ public async 取适用材料(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'17',input)}}
/** 投标拟任人员核验。 */
export class Person {
 /** 为投标拟任人员核验绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核拟任人。 */ public async 核拟任人(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'25',input)}}
/** 投标担保办理情况核查。 */
export class BidSecurity {
 /** 为投标担保办理情况核查绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核担保办理。 */ public async 核担保办理(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'26',input)}}
/** 代表权限核验和委托登记。 */
export class AuthorityGrant {
 /** 为代表权限核验和委托登记绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核代表权限。 */ public async 核代表权限(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'27',input)}
 /** 登记代表委托。 */ public async 登记代表委托(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'55',input)}}
/** 资料使用决定登记。 */
export class ResourceUseDecision {
 /** 为资料使用决定登记绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 登记资料使用决定。 */ public async 登记资料使用决定(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'56',input)}}
