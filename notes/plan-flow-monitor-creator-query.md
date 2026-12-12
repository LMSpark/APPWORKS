状态：implementing

# 流程监控按本页创建人查询

依据本轮持续实施授权，照此范围完成主仓隔离验证。

本批承接第 18 包监控页的人员展示及第 16 包运行入口。输入为本次实际接纳的流程页和当前人可读的 `CrtUserID`。输出为同一 PageRuntime 内可读的创建人姓名，以及经原流程身份进入的办理与详情。参考实现按本页键查询，现行全量查询已在真实页面挂载的隔离夹具中复现。 [唯一台账中的研读和对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#reference-test-mapping-20261126)

## 责任和文件范围

- `src/views/features/system/flow-monitor/ui/flow-monitor-page.vue` 沿原场景 `View_FlowObjList@default` 取得已接纳流程行。仅使用此次可读的创建人键，去重后形成 `Base_UserInfo@default` 的正式 `rowid in` 过滤。空键或不可读键对应零人员请求。本次流程刷新撤销人员视图的旧代次，失败展示当前读取错误。保留状态字典、原系统页身份与办理、详情的参数校验。
- `src/views/features/system/flow-monitor/ui/tool/rule.json` 沿原标准字段、原视图和值标签绑定渲染创建人。存在可读流程键但未得到姓名时，用简短的缺值显示。
- `tests/runtime/application/flow-monitor/flow-monitor-page.test.ts` 继续挂载实际宿主、标准表格和路由。仅注入正式模型与服务响应夹具。核原值传给正式查询、无关人员零接纳、不可读或空值零请求、迟到旧响应失效、当前失败和恢复、授权不足时原运行入口行为。

## 实施和验收

1. 等当前工具归属固定版得到退出码，以主仓 `git status` 和源文件指纹记录改前基线。复核原场景登记、主键、名称字段和服务过滤表达式。
2. 限定三个文件实施。改前 3 组挂载断言因 `Filter:null` 失败。内存候选 7 项通过，源码和测试的 Vue 声明类型检查通过。主仓接入后重跑同一套件并核类型、ESLint 和配置门禁。
3. 回归正式流程监控、流程待办及运行宿主、组织目录查询和页面绑定，再跑根 `verify` 及固定版全量。当前人字段权限、拒绝及切域由隔离用例证明。部署后按原流程、人员和查询作用域核对真实服务、独立重开与办理消费。

2026-11-26 已接入主仓，实际监控挂载、办理、详情与配置页绑定 4 文件、21 项通过。目标 ESLint、配置 JSON、差异检查、联合根门禁与 12,547 项全量通过，提交 `be46a60e4`。

对照不扩大应用或租户范围。源查询、创建人结果、当前失败和两个下游路由均由现有正式 owner 承接。跨租户人员或运维指标的任何扩大需要对应服务合同。

## 2026-12-06 监控与报表创建人双键交付

- 将已经过本地验证的创建人查询合入当前远端版本。流程监控、报表目录及报表版本复用同一个 DataView 读取逻辑。按当前列表可读的业务引用查询人员 rowid，再以该人员模型的正式主键确认每行身份。原查询失效即撤下旧结果，重复或不可读的键退出结果，获准子集可以呈现。报表目录与版本使用独立命名视图。姓名读取失败只重试姓名查询，保留原列表、分页和办理或历史版本入口。
- 改前监控的两个合法双键对照和报表目录的查询范围对照共三项失败。定版合并 7 套 155 项在 25.31 秒内通过，覆盖数字及文本原值、字段隐藏和脱敏、配置变更、迟到回包、原办理与详情按钮、报表目录与版本的独立查询和重试。根工程、ClassModel、前端构建、归档文档和布局检查通过。 [改前](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/baseline-creator-red.log) · [合并验收](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/candidate-integrated-smoke.log) · [工程门禁](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/candidate-verify.log)
- 领码科技以 wangtao 从元数据管理的正式导航两次独立打开流程监控。每次首屏 15 条和 4 个可读创建人键，正式人员查询仅返回 1 项，按正式 ID 及业务 rowid 核对后，页面实际显示 1 个姓名。两次首屏原流程键摘要一致，均显示 15 个详情按钮。 [实服流程监控](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/creator-monitor-browser-20261206055228293.json)
- 同一授权从正式报表目录读取 10 条和 3 个可读创建人键，页面显示返回的 2 个姓名。点击一条原报表的历史版本，按该报表原键读取 1 个版本，单独按其创建人引用查询并显示 1 个姓名。全部实服操作为读取。正式保存、流程办理和第二消费项目的业务验收仍按第 15、18 包出口执行。 [实服报表目录与历史版本](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/creator-report-browser-20261206055454341.json)
- 远端 main 提交 35ea0eadeb5542cf7c65bc77f4dc2a0f3d6f37a8 已独立回读，10 个源码配置与测试路径及 4 个生成路径与验收候选一致。 [远端记录](../artifacts/.responsibility-layout-implementation/c-creator-reference-release/remote-delivery.json)
