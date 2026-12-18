/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/models/configuration-action-modules
 * 职责：公开业务配置启停动作。
 * 边界：配置启停不授予个人办理权限。
 * AI用途：按目标版本选择启用或停用。
 */
import {executeSmartBidAction,type SmartBidActionExecutor,type SmartBidActionRequest} from '../smart-bid-action-module'

/** 业务配置版本启用与停用。 */
export class ConfigurationRelease {
 /** 为业务配置版本启用与停用绑定当前页面实例的动作执行器。 */
 constructor(private readonly execute:SmartBidActionExecutor){}
 /** 启用业务配置。 */ public async 启用业务配置(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'60',input)}
 /** 停用业务配置。 */ public async 停用业务配置(input:SmartBidActionRequest){return executeSmartBidAction(this.execute,'61',input)}}
