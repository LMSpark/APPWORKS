/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/production-action-modules
 * 职责：公开制作、填报、签署和交付清单动作。
 * 边界：制作完成不能证明签署覆盖或交付成功。
 * AI用途：从待核件追踪填报位置、签署记录与冻结清单。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 待核文件生成和制作完成登记。 */
export class ProducedFile {
 /** 为待核文件生成和制作完成登记绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 生成待核件。 */ public async 生成待核件(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'40',input)}
 /** 登记制作完成的文件。 */ public async 登记制作完成的文件(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'41',input)}}
/** 原填报位置内容回读。 */
export class AnswerLocation {
 /** 为原填报位置内容回读绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 回读填报内容。 */ public async 回读填报内容(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'42',input)}}
/** 签署办理与覆盖检查。 */
export class SignatureRecord {
 /** 为签署办理与覆盖检查绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 办理签署。 */ public async 办理签署(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'46',input)}
 /** 核签署覆盖。 */ public async 核签署覆盖(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'47',input)}}
/** 交付清单冻结。 */
export class DeliveryManifest {
 /** 为交付清单冻结绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 冻结交付清单。 */ public async 冻结交付清单(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'48',input)}}
