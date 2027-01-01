# 04-01 页面设计、预览与发布

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [04 页面](04-page.md) · [策划 §6.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#62-功能清单)

## 目标与边界

配置登记页、查询页和 Vue 分派页都有正式来源及独立交付证明。配置页和 Vue 页各有正式来源与版本。二者共享调用约定，分别证明实际装载。

## 责任与前置

**页面交付负责人** 牵头。取得节点任务、输入输出和逻辑视图。确定配置页的交付内容与 Vue 页的独立版本。

上游依据取自[03-03 蓝图节点与导航](03-03-blueprint.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [04-01-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-01-01) <a id="04-01-01"></a> | 页面设计与形式选择 | 节点任务、输入输出及页面依赖 | 明确任务、布局、输入输出、视图、组件和动作，按需选配置或 Vue 实现 | 交发布人正式页面引用和各自来源，调用者核实际版本 | Vue 不伪装成配置产物，配置资源不齐或混版时阻止加载 |
| [04-01-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-01-02) <a id="04-01-02"></a> | 预览与发布 | 采纳差异、隔离范围和发布对象 | 隔离预览数据及所有副作用，人工核采纳内容，按页面形式分别发布 | 启用方核实际版本、来源与依赖，再由新调用验证生效内容 | 模拟上传、发号或办理不产生正式结果，不能用保存成功证明已生效 |

| 直属节点 | 交付结果 |
| --- | --- |
| [04-01-03 页面交付包](04-01-03-page-delivery.md) | 调用方得到页面实例、输出规则和释放结果 |

## 交付与接收

<a id="w-09"></a>

配置页交组件与事件规则、必要脚本和实例样式，场景配置由数据空间共享。Vue 页按独立交付来源和版本装载。

交发布人每页正式身份、来源、版本、依赖和预览差异，交启用方取实际装载证明。

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

接收与协作节点为[03-05 应用交付与工单联验](03-05-release.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [04-01-01](#04-01-01) 页面设计与形式选择 | 策划补充 | 可追 | [native-page-runtime-session.ts 116](../../packages/spark-app/src/router/native-page-runtime-session.ts#L116)、[SparkPageRenderer.vue 411](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L411-L412) | 原生实例和配置渲染分别装载 | 两类页面按各自正式来源核工具标识、输入输出、样式范围和版本，避免整页包装冒签 | — |
| [04-01-02](#04-01-02) 预览与发布 | [FR-20-03](../../docs/architecture/appworks-functional-requirements.md#fr-20-03) 运行物化与兼容 <a id="fr-20-03"></a> | 可追 | [runtime-read.ts 14](../../src/platform-adapters/page-delivery/runtime-read.ts#L14)、[page-runtime-pool.ts 551](../../packages/spark-app/src/router/page-runtime-pool.ts#L551)、[page-runtime-pool.ts 650](../../packages/spark-app/src/router/page-runtime-pool.ts#L650) | 读取页面文件和检查最近发布证明有路径 | 预览不写生产。清单错版、场景缺件和历史配置在新调用逐项复核，不能回退随意快照 | — |

## 验收标准

2027-01-01 第354代（本地工程验收）。页面设计与形式选择沿同一登记文档解析 Vue 页面来源，配置页预览只接受当前节点的配置工具身份，构建清单拒绝缺失或重复来源；[登记与构建反例](../../tests/app/config/vue-page-registry.test.ts#L76-L184)、[构建来源反例](../../tests/scripts/vite-plugin-vue-page-build.test.ts#L24-L61)和[配置页目标反例](../../tests/app/dev/dev-preview-tab-loop.test.ts#L663-L679)覆盖正常、拒绝及 Vue 不冒充配置页。预览与发布沿三文件、场景文本、发布清单及来源修订的同一快照读取，迟到或混版内容不进入新实例；[预览装配](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L294-L397)、[发布装配核验](../../packages/spark-app/src/router/page-runtime-pool.ts#L537-L719)和[发布调用者回归](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L59-L1467)覆盖发布、拒绝、未知回执恢复与独立重开。相关定向测试共550项通过，交发布人和页面交付负责人，接收方为页面运行负责人及启用方；正式服务来源、部署版本、企业启用和下游业务签收仍须由责任方按同一发布引用独立回读，恢复首项为取得原次正式回执后重新打开并核对生效内容。

2026-12-18 第 1023 批（04-01-02，本地验证）。[预览宿主](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L325)在场景装配和后续查询前复核工具三文件原视图、行键、可读工作稿及待核回执。[装配中变化](../../tests/app/dev/dev-preview-tab-loop.test.ts#L705)时停止附加场景，保留原编辑。[已打开后脚本变化](../../tests/app/dev/dev-preview-tab-loop.test.ts#L591)即使尚未收到通知，旧查询也不派发。重开后新版本包含修改，按新实例读取一次。临时版本仅用于预览。

2026-12-18 第 1022 批（04-01-01，本地验证）。[登记解析](../../src/registries/vue-pages-config.ts#L91)从 [Schema](../../config/schemas/vue-pages.schema.json#L24) 读取静态路径规则。作用域索引忽略大小写，同键的不同来源或隐藏页在登记时拒绝。保留原路径大小写和同源多入口，查询参数与片段随调用传入。[登记反例](../../tests/app/config/vue-page-registry.test.ts#L76)和[构建反例](../../tests/scripts/vite-plugin-vue-page-build.test.ts#L28)共同核入口唯一性。配置页另验发布证明。部署方需提供目标版本，企业调用方独立重开核实际装载。

2026-12-16 第 694 批（04-01-02，预览隔离）。场景仍在装配时外部配置变化，[预览宿主](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L418)立即释放尚未挂载的旧实例，已显示的试填和待核结果仍按原实例处理。[延迟场景响应](../../tests/app/dev/dev-preview-tab-loop.test.ts#L464)在旧请求未返回时核销毁标记，自动装载后再返回旧结果，新实例保持可用，业务请求为零。预览释放不表示远程请求被撤销，也不能证明正式发布生效。

2026-12-16 第 693 批（04-01-01，本地生产构建）。[Vue 交付清单](../../tools/vite-plugin-vue-page-build.ts#L69)按 [Vite 输出](../../vite.config.ts#L175)把 fonts、images、assets 纳入同一版本，复用[落盘检查](04-02-bindings.md#验收标准)。[替换、缺失及多余文件](../../tests/scripts/vite-plugin-vue-page-build.test.ts#L30)覆盖字体、图片和二进制依赖。独立核对 62 条入口的输出文件、424 份资源摘要、CSS 引用的 WOFF 与 TTF 和清单摘要 e600dcfc19520171ded8c475e7e3c6f432aef39ac23781b83b380d6af2d1b134。部署方仍须核目标版本，企业独立打开验证实际装载。配置页继续按工具三文件与共享场景的整组发布证明验收。

2026-12-14 第 405 批（04-01-02，本地验证）。[冲突恢复](../../packages/spark-app/src/router/page-runtime-pool.ts#L780)将核验通过的发布清单和适用回执仅交给本次装载，重核身份和文件证明，后续独立读取。[原页挂载](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L687)验证两种入口均装载复核的第二版，下次通知和刷新独立采用第三版。

2026-12-14 第 404 批（04-01-02，本地验证）。[原页刷新](../../packages/spark-app/src/router/page-runtime-pool.ts#L790)先检查草稿，路由更新后核原调用和绑定，再复核冲突。仅有发布引用时，同一编号恢复原内容也保留冲突提示。[组件挂载验证](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L687)覆盖路由更新时指针回退保留原数据集、新版本到位后重新渲染一次。

2026-12-14 第 403 批（04-01-02，本地验证）。[发布通知](../../packages/spark-app/src/router/page-runtime-pool.ts#L536)对清单与导航回执两种入口复核版本。旧调用迟到不改变重载后的状态，同一认证内同页同版本来源矛盾持续报冲突，保留当前数据集。[版本复核](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L327)覆盖无关页、并发重载、冲突和新版本生效。

2026-12-14 第 402 批（04-01-02，本地验证）。[文件装配](../../packages/spark-app/src/router/page-runtime-pool.ts#L657)在等待场景校验和批读之前固定摘要及回执正文，批读返回后复制三文件原文，校验和装配使用同一份内容。[来源变化](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L644)验证规则、脚本、样式各自的读取缓冲复用，以及等待期间清单摘要被替换时停止加载场景。

2026-12-14 第 401 批（04-01-02，本地验证）。[第一版共享场景快照](../../packages/spark-app/src/router/page-runtime-pool.ts#L706)在任何场景装配前核整组版本、文件名、来源、摘要、正文场景身份与表集合。表内规则由宿主装配器核验。[六项对照](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L611)覆盖有效交付、附加场景错配、无效表集合、校验后来源替换、版本或来源错误。保留已核原文。

2026-12-14 第 400 批（04-01-02，本地验证）。[新发布前复核](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L597)同时检查场景文件与定义视图，主场景和附加场景逐一核对。[八种组合](../../tests/app/dev/page-publication-component-contracts.ts#L20)覆盖 pagedata 和 Dataset Plan，已有文件草稿时零归档，切换指针前新改稿则停止提交，保留草稿和已生成快照。不改变原提交核验入口。

2026-12-14 第 399 批（04-01-02，本地验证）。[预览版本与装配](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L352)共用原节点、地址、主场景和全部调用场景定义快照，工具三文件沿用本次工作稿。[分别修改主场景及附加场景](../../tests/app/dev/dev-preview-tab-loop.test.ts#L494)后重开，分页大小和临时版本一起变化，旧实例释放，未发业务请求。临时版本不充当正式发布证明。

配置登记和查询页核整组发布依据。分派页核独立 Vue 版本。由新调用逐页检查字段、动作和实际加载内容。

首个接收方复验见[AI 建设内核包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p08)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)、[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)、[工单建设至接单](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-16)。

## 异常与恢复

预览发号、写入、上传和任务均不得进入生产。替换同名页面或混用发布批次，核正式装载被阻止。交付方补齐一致版本及生效依据，再从目标企业独立打开，预览结果单独保留。
