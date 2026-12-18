/**
 * @module app:views/features/application/smart-bid/response/model/response-scenario-views
 * 职责：按正式模型组织页10原报价、分项、担保和答复分工视图。
 * 边界：只声明命名视图，主键和模型身份由正式登记提供。
 * AI用途：定位报价、担保及答复分工各自使用的命名视图。
 */
import {approvedPriceReadView} from './approved-price-reader'
import {bidSecurityRequirementView} from './bid-security-reader'
import {priceSheetReadView} from './price-sheet-reader'
import {responseAssignmentReadView} from './response-assignment-reader'

/** 共享场景只挂视图，字段与正式主键由已登记模型提供。 */
export function responseScenarioViews(primaryKeys:Readonly<Record<'ApprovedPrice'|'BidSecurity'|'PriceSheet'|'ResponseAssignment',string>>){
 return {
  ApprovedPrice:{selectedApprovedPrice:approvedPriceReadView(primaryKeys.ApprovedPrice)},
  BidSecurity:{selectedSecurityRequirement:bidSecurityRequirementView(primaryKeys.BidSecurity)},
  PriceSheet:{selectedPriceSheet:priceSheetReadView(primaryKeys.PriceSheet)},
  ResponseAssignment:{selectedResponseAssignment:responseAssignmentReadView(primaryKeys.ResponseAssignment)},
 }
}
