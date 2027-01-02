# 03-04 数据空间与来源绑定

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#52-功能清单)

## 目标与边界

逐模型确认数据宿主和正式来源，让同一应用能在两个企业独立运行。应用只声明逻辑需要。正式来源按使用范围和模型分别核定，同一键在不同来源可代表不同对象。

## 责任与前置

**应用数据设计人** 牵头。核工单、人员和可选设备的用途。先明确业务键、字段、关系、读写和命名视图，再由来源方核正式绑定。

上游依据取自[03-02 需求澄清与 AI 设计](03-02-requirements.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[企业资源共享与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-05)、[维度、字典及历史引用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-06)、[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-04-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-04-01) <a id="03-04-01"></a> | [业务数据与资源规划](03-04-01-resource-design.md) | 对象、字段、用途、关系和来源约束 | 列业务对象、正式键、字段、关系、筛选与编辑用途、必选和可选场景 | 页面设计人获得数据空间、模型、命名视图及依赖约束，执行方获得资源条件 | 拟建资源保留设计状态，固定来源缺正式引用或版本不兼容停适用交付 |
| [03-04-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-04-02) <a id="03-04-02"></a> | 应用数据宿主与来源绑定 | 企业、模型、正式资源、绑定版本 | 按使用范围和模型确定数据宿主、资源、用途、绑定版本及有效性 | 本次查询和动作使用实际绑定，保留原来源与对象关联以供回读 | B 带入 A 的同键引用应拒绝。换源后新查询重装，旧写入仍核原来源 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-04-03 基础类型与结果约定包](03-04-03-foundation.md) | 数据空间可区分未提交、失败、待核和已确认 |
| [03-04-04 结构化数据包](03-04-04-structured-data.md) | 蓝图和数据空间接收一致的声明与定位到字段的错误 |
| [03-04-05 数据空间包](03-04-05-data-space.md) | 页面和组件共用本次视图，原次结果可回到原资源 |
| [03-04-06 正式服务合同包](03-04-06-service-contracts.md) | 平台适配方能区分拒绝、失败、受理和完成 |

## 交付与接收

<a id="w-04"></a>

<a id="w-03"></a>

DataSet 按场景组织数据。DataTable 持有资源、模型、接口及读写策略，装配器据此为每个 DataView 提供执行能力。

交页面逻辑视图，交企业按模型核绑定清单，交执行方原资源和版本对应的操作与恢复条件。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。

接收与协作节点为[02-02 应用使用与资源共享](02-02-app-use.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

本令接收方为应用数据设计负责人、来源绑定责任方和正式服务适配负责人。现有实现已由场景装配按正式模型来源形成独立表资源，正常查询与保存、同键跨企业隔离和错误来源引用拒绝均有本地实际调用证据；正式服务仍须补交逐企业逐模型数据宿主、绑定版本、引用归属和服务端拒绝回执，接收后按原来源重新查询并精确回读。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-04-01-01](03-04-01-resource-design.md#03-04-01-01) 目标空间与设计会话 | [FR-04-01](../../docs/architecture/appworks-functional-requirements.md#fr-04-01) 空间与设计实例 <a id="fr-04-01"></a> | 可追 | [data-set-list-page.vue 237](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L237-L244)、[data-set-design-page.vue 478](../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L478-L484)、[data-set-auth-page.vue 111](../../src/views/features/data-platform/data-set-management/ui/data-set-auth-page.vue#L111) | 目录交目标空间，设计器和授权页按目标开独立会话 | 零业务视图空间仍能设计，使用元数据查询，目标空间键不替换元数据场景。授权配置实服回读待验 | — |
| [03-04-01-02](03-04-01-resource-design.md#03-04-01-02) 模型、字段和视图设计 | [FR-04-02](../../docs/architecture/appworks-functional-requirements.md#fr-04-02) 模型、字段、视图、关系 <a id="fr-04-02"></a> | 可追 | [field-create-session.ts 103](../../src/platform-adapters/data-space/model-source/field/field-create-session.ts#L103)、[data-space-definition-save.ts 269](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L269)、[lowcode-model-relation-adapter.ts 37](../../src/platform-adapters/data-space/lowcode-model-relation-adapter.ts#L37) | 有字段暂存、定义批次核验与模型关系适配 | 设计人改模型、字段、命名视图及级联后新实例实际按新定义查询，稳定关系不推导临时选择 | — |
| [03-04-01-03](03-04-01-resource-design.md#03-04-01-03) 解引用与版本生效 | [FR-04-03](../../docs/architecture/appworks-functional-requirements.md#fr-04-03) 解引用、版本及生效 <a id="fr-04-03"></a> | 部分 | [model-remove-references.ts 12](../../src/platform-adapters/data-space/model-source/removal/model-remove-references.ts#L12)、[model-rename-references.ts 102](../../src/platform-adapters/data-space/model-source/rename/model-rename-references.ts#L102)、[scenario-definition-save.ts 76](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76) | 模型移除和改名有引用检查，场景定义另行保存 | 逐引用核版本、解除、并发条件与下游换版。不可读依赖不能当作不存在 | — |
| [03-04-02](#03-04-02) 应用数据宿主与来源绑定 | [FR-C02](../../docs/architecture/appworks-functional-requirements.md#fr-c02) 唯一业务数据链 <a id="fr-c02"></a> | 部分 | [data-table.ts 663](../../packages/spark-data/src/data-table.ts#L663)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376)、[data-view.ts 2280](../../packages/spark-data/src/data-view/data-view.ts#L2280) | 表级执行配置经装配绑定视图，视图承接保存。未据此证明同应用双企逐模型正式数据宿主 | 按创建宿主、运行企业、当前人、资源和模型分别解析。用同键 K 核跨源拒绝、原源回读与 A 未变 | — |

## 验收标准

2026-12-19 第 1184 批（03-04-02，本地）。[场景装配](../../src/platform-adapters/data-space/runtime.ts#L92)在读取元数据前固定本次命令、文件、投影和模型适配器登记项，保留原执行域检查，装配期间切域则释放数据集。[Dataset Plan](../../src/platform-adapters/data-space/runtime.ts#L598)同样固定原页面、视图配置及检查函数。[命令](../../tests/runtime/data-space/command-resource-load.test.ts#L25)、[文件查询](../../tests/runtime/data-space/command-resource-load.test.ts#L53)及[视图配置](../../tests/runtime/data-space/command-resource-load.test.ts#L70)验证调用方换登记、替换检查、装配中失效及访问器不放行。仅固定本次登记引用，实际权限仍按原查询核验。未证明实服绑定版本与跨源拒绝。

2026-12-17 第 814 批（03-04-02，本地）。[引用行的宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L758)在异步返回时核对原数据视图。派发后换源或视图释放，旧调用不向新来源提示失败或刷新待办。[同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L245)在乙提交时切到甲，乙成功仍按乙的原键回读，丢回执保留原调用未确认结果且不重发。两种情况均只写乙一次，甲重查仍待办。使用独立运行实例和模拟服务，未证实正式数据宿主、绑定版本及跨企业引用的服务端校验。

2026-12-16 第 739 批（03-04-02 接收复核）。[平台适配证据](01-01-04-platform-adapters.md#验收标准)覆盖原行、原查询和保存批次。待服务方给出两企业逐模型绑定版本、数据宿主、引用归属和失效结果，建设方交付[独立工单入口](03-05-04-work-order.md#验收标准)后，用同一应用、节点、页面和逻辑场景复验。乙带甲正式引用时在查目标前拒绝，记录目标查询零次；乙自有引用只查乙的 K。撤销后分别复测已开实例下次访问和新实例。仅有模型摘要或同名同键均不得改用乙当前来源。

2026-12-16 第 615 批（03-04-02，本地验证）。[同页双企业工单分派](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L294)在 B 已选中 K 时，分别传入 A 原行、序列化后与 B 行内容相同的副本、仅含 K 的对象，再从 B 原行发起并在确认期间切到 A。四者均未调用宿主命令、未增读写或刷新。恢复 B 后从 B 原查询行分派一次，按原键回读后刷新待办，A 重查仍待办。覆盖声明式动作接收行的边界。未证明 Vue 页面入口、服务端接收正式跨源引用时的拒绝或真实企业资源绑定。

2026-12-14 第 330 批（03-04-02，阶段本地回归）。[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L367)按实际绑定视图换代重建，切换后展示新视图同键行，释放旧编辑器。[声明保存](../../tests/runtime/data-space/metadata/metadata.declarations.test.ts#L549)区分只读与换域零派发、服务拒绝一次派发，均保留修改。根回归 860 文件 15911 项通过。按[双企交接](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md#53-同一工单应用的双企业页面复核)，还需正式来源引用及独立 Vue 入口跨源拒绝证据。

2026-12-14 第 329 批（03-04-02，本地验证）。[正式模型更新](../../packages/spark-data/src/strategies/query-save/query-save-capture-delegate.ts#L64)按所选行实际变化字段复核原查询，未授权即拒绝本次捕获。[字段与动作](../../packages/spark-data/src/strategies/query/field-access-delegate.ts#L104)拒绝其他查询交付的原行对象。[双企工单](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L184)模拟同页同键、不同正式模型来源，A 直存零派发，B 拒用 A 行对象，仅一次提交分派字段，按键独立重开 B、A。[别名字段](../../tests/runtime/data-space/formal-owner/data-space-model-alias.test.ts#L312)分别验只读不发、服务拒绝保留修改。尚未证明序列化跨源引用、真实 Vue 分派入口与双企业实服验收。

2026-12-14 第 328 批（03-04-02，本地验证）。[页面加载](../../src/platform-adapters/data-space/runtime.ts#L459)固定本次 Dataset 发布证明，[场景装配](../../src/platform-adapters/data-space/runtime.ts#L612)按登记核必需资源。[反例](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L333)验证文件读期间替换摘要、工作流缺整组布局和命令均在元数据读取前拒绝。未验实服。

2026-12-14 第 327 批（03-04-02，本地验证）。[摘要与装配](../../src/platform-adapters/data-space/runtime.ts#L648)固定本次传入的证明和正式模型定义，摘要计算与后续装配共用模型快照。[异步变更](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L154)验证等待时更换来源不能改变已核资源，换预期摘要不能放行，独立重开重新核模型。未验实服。

2026-12-14 第 326 批（03-04-02，本地验证）。[计划装配](../../src/platform-adapters/data-space/runtime.ts#L653)先核当前应用与请求执行域，在元数据返回、执行摘要生成及回传后复核原身份，并向文件、工作流和模型规则传递检查。[直接调用](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L132)验证错应用零读取、同应用换会话零回传、回传时切域不交付旧数据集及正常装配。未验证双企逐模型正式资源授权。

2026-12-14 第 319 批（03-04-02，本地验证）。SmartBid 页 05 的[历史原行核对](../../src/views/features/application/smart-bid/authority/resource-version-reader.ts#L73)限定本次历史查询选中的对象，回读核对版本 ID 和类型版本。[来源反例](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-version-reader.test.ts#L53)验证副本、另一视图同键行和宿主资料变化均不发起原版查询，场景切换后的迟到结果拒收。仅覆盖该应用资料消费，工单双企分派仍需独立证据。

2026-12-14 第 318 批（03-04-02，本地验证）。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L758)对各确认分支分别捕获具名行字段，派发及结果方法前复核原查询和可见值。未选分支无效不阻断已选命令。[十项对照](../../tests/ui/component/zero-code-events.test.ts#L842)覆盖隐藏、脱敏、缺字段、显式空值、确认与提示期间变更、迟到及合法触发行。整行引用仍由宿主核原对象，未验真实分派。

2026-12-14 第 317 批（03-04-02，本地验证）。[行消息](../../packages/spark-component/src/page/actions/action-message-row.ts#L14)只接收本视图原行及可追溯的标准镜像，完整主键仅用于排除歧义。[同键跨视图反例](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1082)核外来原行、镜像和无来源副本均不展示、不续接，本视图镜像按原行权限展示。正式跨企业引用和分派仍待验。

2026-12-14 第 316 批（03-04-02，本地验证）。[同应用同键切企](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L275)用模拟服务加载 A、B、重开 A 三份独立场景，核对请求租户头和 K 的不同内容。A 的迟到读取被丢弃，原 A、B 视图失效后均不能再派发查询。仍需正式资源绑定、跨源引用拒绝、分派回执及原源回读证据。

让 A、B 用相同逻辑视图读取各自的 K。核应用身份不变，两笔结果的资源、范围和许可各自成立。可选设备来自 C 时另核其正式引用。

2027-01-01 第 356 代次工作令（03-04-02，外部待验）。[来源绑定定向测试](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L14-L418)实际走运行时查询、保存、回读和装配调用，42 项通过；正常路径保留 A、B 各自模型来源与资源名，拒绝路径在错误来源身份或跨企业原查询上下文下不发起保存。反例核对[正式查询保存入口](../../packages/spark-data/src/query/formal-owner/request/request.ts#L110-L220)与[接口登记](../../backend-api-contracts/lowcode-endpoint-ledger.json#L2773-L2809)，请求只有场景、模型名称和表名，没有正式来源对象或绑定版本，故不能据本地模拟证明服务端宿主选择、版本失效和跨源引用拒绝。接收方为应用数据设计负责人、来源绑定责任方和正式服务适配负责人；未验范围为正式服务和真实企业数据，恢复首项为取得两企业逐模型绑定及原次回执后按原来源独立重查、保存和精确回读。

首个接收方复验见[SPARK 平台接入与数据 SDK 包项目](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p10)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)。

## 异常与恢复

给 B 两个同名来源和一个缺失绑定，均不可猜选。切换绑定时分开核旧草稿、旧提交和新调用。数据责任方补正式绑定和有效范围，服务方确认原次查询条件后，重装视图并独立回读原对象。
