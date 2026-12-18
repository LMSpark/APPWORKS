/**
 * @module app:platform-adapters/resources/application/catalog-scenario-identity
 * 职责：定位应用目录的正式场景键，供目录视图绑定使用。
 * 边界：沿用平台 API 声明的场景身份，不能用目录键代替目标应用 ID 或个人入口许可。
 * AI用途：装配目录查询时从这里取得场景键，另按原行识别要办理的应用。
 */
export { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
