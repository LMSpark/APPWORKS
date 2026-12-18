/**
 * @module app:platform-adapters/resources/data-space/design/data-space-design-contract
 * 职责：向设计页面提供数据空间设计 API 与元数据场景键。
 * 边界：设计场景标识与待设计的业务空间标识分别传递，模型定义不授予业务数据访问权。
 * AI用途：装配模型、关系和字段投影时复用正式设计合同与场景键。
 */
export { DataSpaceDesignApi, DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
