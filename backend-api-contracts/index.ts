/**
 * lowcode-jdk17 后端 API 契约统一导出入口。
 *
 * 本入口导出原始报文类型和已建模的接口。静态映射范围见 lowcode-endpoint-ledger.json。
 *
 * 文件组成：
 * - `common.ts`：后端公共请求体、响应外壳、枚举、流程、数据查询、文件和 Excel DTO。
 * - `endpoints.ts`：已建模接口表，逐条描述控制器、HTTP 方法、路径、参数与响应类型。
 *
 * 典型用法：
 * ```ts
 * import { backendApiEndpoints, type AjaxResult } from "./backend-api-contracts";
 *
 * // 数字 Code 是公共响应的必填字段。业务成功还要按具体接口核对类型、结果和原次回执。
 *
 * const endpoint = backendApiEndpoints.find((item) => item.id === "table.syncData");
 * ```
 */
export type * from "./common";
export * from "./endpoints";
