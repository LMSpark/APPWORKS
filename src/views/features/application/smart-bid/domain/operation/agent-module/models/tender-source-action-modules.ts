/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/tender-source-action-modules
 * 职责：公开招标原件、版本、澄清、修改及后续事项动作。
 * 边界：原件、变更与后续事项保留各自来源。
 * AI用途：从领取清单追到原件位置、澄清及修改引用。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 招标文件领取清单核查。 */
export class TenderFileRegister {
 /** 为招标文件领取清单核查绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核领取清单。 */ public async 核领取清单(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'10',input)}}
/** 原件版本固定与位置读取。 */
export class TenderFileVersion {
 /** 为原件版本固定与位置读取绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 固定原件。 */ public async 固定原件(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'11',input)}
 /** 读原件位置。 */ public async 读原件位置(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'12',input)}}
/** 标前澄清进展核查。 */
export class PrebidInquiry {
 /** 为标前澄清进展核查绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 核澄清进展。 */ public async 核澄清进展(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'13',input)}}
/** 招标修改对照与变更引用追踪。 */
export class TenderAddendum {
 /** 为招标修改对照与变更引用追踪绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 对照变更。 */ public async 对照变更(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'14',input)}
 /** 追查变更引用。 */ public async 追查变更引用(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'23',input)}}
/** 招标事项提取与核定。 */
export class TenderRecord {
 /** 为招标事项提取与核定绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 提取事项。 */ public async 提取事项(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'15',input)}
 /** 核定事项。 */ public async 核定事项(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'16',input)}}
/** 招标后续事项登记。 */
export class TenderFollowup {
 /** 为招标后续事项登记绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 登记后续事项。 */ public async 登记后续事项(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'57',input)}}
