状态：完成

候选提交 `bab3b09903249d8a451e9e510689ccf0b8be5479`，父提交 `df9200866`。未移动本地 main，未推送。

# 第 1 层收口：拆分 lowcode-runtime、导航授权单读法、AjaxResult 严格解包

来源：`notes/research-data-pipeline-layered-review.md` 第 1 层。用户已选定：全量迁移消费者与 mock；导航授权与 AjaxResult 一并做；AjaxResult 全部收严；以脚本化改写加临时索引候选提交落地（不动 main、不推送）。

## 已核事实（源码）

- `src/platform-adapters/lowcode-runtime.ts` 1131 行；消费者约 145 个文件，其中约 30 个生产文件，`tests/` 下约 95 个文件 `vi.mock/doMock/importActual` 该路径。
- 已有循环：`lowcode-runtime` 与 `navigation-authorization-resource.ts`、`lowcode-application-catalog.ts` 互相导入。
- 导航授权：宿主三处调用已经只走 `readNavigationAuthorizationDataView`；`lowcodeNavigationAuthorization`（`createNavigationAuthorizationReader(lowcodeHttp)`）只被该资源的 DataView 执行器使用，却由 `lowcode-runtime` 导出。
- AjaxResult：正式实现已是 `packages/spark-utils/src/http/ajax-result.ts` 的 `requestAjaxResult`，`LowcodeClient` 与 `navigation-authorization-wire` 已复用。研读稿所称三份副本的实际状态：`flow-http.ts` 为语义相同的手写副本；`http-record-guards.unwrapAjaxResult` 为宽松版（接受 Code=0、无 Code、小写 code，无 Result 返回整体，拒绝抛 `DesignResourceRejection`），被 `logic-view/design-client`、`data-code/example-client`、`data-code/initialization-client` 使用。
- `endpoints.ts` 声明 `ViewData/GetView`、`ViewData/SaveView`、`Codeing/TestGetCodeString`、`Codeing/CodeInitDataList` 为 `AjaxResult`；仅为参考合同，非实服证据。
- 工作树大量未提交改动，与本次要改的 `sse-events.ts`、`ai-turn-bridge.ts`、`page-tool-publication.ts`、`use-feature-page-runtime.ts` 及一批测试重叠；本地 main 与 origin/main 分叉（ahead 40 / behind 40）；AW-05 的 `builder.ts` 与 `runtime-data-set-plan.test.ts` 不得进入任何候选。

## 阶段 0 基线

- `git status`、改前 `pnpm run typecheck` 基线、记录当前已失败的测试，避免把旧失败算成回归。
- 由 `lowcode-runtime.ts` 的全部导出生成「符号 -> 新模块」表，作为改写脚本唯一输入。

## 阶段 1 AjaxResult 严格解包（一个独立业务阶段）

- `flow-http.ts`：删除 `unwrapFlowResult`，`requestFlowResult` 改用 `requestAjaxResult(http, config, {errorType: LowcodeApiError})`。行为差异：携带 AjaxResult 体的 4xx/5xx 现在按业务码处理。
- `http-record-guards.ts`：删除 `unwrapAjaxResult` 的宽松分支；三个设计资源客户端改用 `requestAjaxResult`，传输错误原样抛出、业务拒绝为 `LowcodeApiError`；`DesignResourceRejection` 的判别改为基于 `LowcodeApiError` 的业务码，保持“明确拒绝 vs 结果未知”的区分，并在 `SaveView` 上专项验证。
- 行为差异（用户已接受）：Code=0、缺少 Code、小写 `code`、无 `Result` 体不再被放行。
- 停止条件：若测试或合同显示某端点实际返回非 AjaxResult，停在合同边界，不放宽解包，报告需实服证据。
- 验证：`lowcode-client.test.ts`、flow-run-page 与 append-user 相关测试、三个设计客户端测试、`verify:ajax-result-parity`、`verify:arch`。

## 阶段 2 导航授权单读法

- `navigation-authorization-resource.ts` 自己持有 `createNavigationAuthorizationReader(<lowcode http>)`；`lowcode-runtime` 不再导出 `lowcodeNavigationAuthorization`。
- 更新 `lowcode-runtime-navigation.test.ts`、`lowcode-page-publication.test.ts`、`navigation-authorization-resource.test.ts` 对该导出的引用。
- 保持：授权结果只经 DataView 到达导航装配与发布证明；身份、作用域、迟到响应的现有围栏不变。

## 阶段 3 拆分与全量迁移

目标模块，依赖方向 `lowcode-http` <- `lowcode-page-files` <- `lowcode-navigation`；`lowcode-application-entry` 依赖 `lowcode-http`；不得出现环：

- `lowcode-http.ts`：`LowcodePrincipal`、`lowcodeHttp`、`lowcodeApi`、`lowcodeBlueprintRecords`、`lowcodeRealtime`、目录数据空间与请求 scope、`lowcodeDesignFileUpload`、401 响应拦截、`readLowcodePrincipal`、`lowcodeEnterpriseDisplayName`、`hasLowcodeSession`、`lowcodeRequestHeaders`。
- `lowcode-page-files.ts`：页面文件读取、`resolveLowcodePagePublication`、`createPageToolFilesIo`、`createLowcodeProjectGateways`（若超出体量门禁再拆第五个文件并说明）、蓝图编辑树。
- `lowcode-navigation.ts`：`resolveLowcodePageNavigationReceipt`、`assembleLowcodeRuntimeNavigation`、`readLowcodeRuntimeNavigation`、原生应用计划校验及投影辅助。
- `lowcode-application-entry.ts`：`activateLowcodeApplication`、`enterLowcodeApplicationCatalog`。
- 解环：先读 `lowcode-application-catalog.ts` 与资源文件的使用点，改为显式注入依赖或下沉共享函数，不引入新的转发层。
- 迁移：改写脚本把生产代码的 import 与测试的 `vi.mock/doMock/importActual` 字面量工厂按符号拆到各新模块；非字面量工厂人工改。无 `export *`、无兼容转发、删除旧文件；`src/main.ts` 注入点保持。
- 生成物：`pnpm run generate:lowcode-contracts`、`pnpm run generate:class-model-surface`，不手改 `generated/`。

## 阶段 4 验证与候选提交

- 定向：导航与发布回归（`tests/runtime/auth-nav/**`）、`auth-state-guard`、受影响 mock 的各目录测试。
- 门禁：`pnpm run typecheck`、`verify:arch`、`verify:deps`、`verify:pages-config`、`verify:ajax-result-parity`、`verify:lowcode-contracts`、`verify:class-model`，最后 `pnpm run verify` 与 `pnpm run test:run`（对照阶段 0 基线）。
- 落地：同一改写脚本分别作用于工作树和 `origin/main` 文件内容，用临时 `GIT_INDEX_FILE` 生成候选提交；只含本计划文件；不动本地 main、不推送，推送另请授权。生成物与台账若不能在干净基线上重生成，则不入候选并如实记为差距。
- 台账：更新 `notes/data-space-retirement-ledger.md` 与 `notes/ai-code-metrics.md`。

## 风险

- 约 95 个测试 mock 路径改写量大，需按目录分批运行定向测试。
- AjaxResult 收严会改变设计资源读写对宽松响应的反应，实服证据未取得前只能说源码与夹具通过。
- 工作树重叠文件仅改 import/mock 行，不得带入他人 hunk。
- 本计划不含实服验证，实服另需授权。
