# 01-01-05-02 组合运行环境

[01-01-05 平台组合宿主项目](01-01-05-platform-host.md) · [合同与依赖](01-01-05-platform-host.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

装配认证、应用壳、页面、数据及 AI 能力，按使用范围核版本和绑定。企业获得可独立启动的同一应用版本与获准能力。

## 责任与前置

**平台集成负责人** 牵头。正式发布清单、企业配置、应用公共配置与适用范围内的差异配置。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-05-02-01 <a id="01-01-05-02-01"></a> | 装配基础运行环境 | 基础包版本及兼容范围 | 装配认证、目录、设计工具、蓝图、数据与页面能力 | 平台可启动并定位缺失依赖 | 按应用复制整套工程 |
| 01-01-05-02-02 <a id="01-01-05-02-02"></a> | 按范围注入 | 本人上下文、入口读取和执行合同 | 给应用壳注入正式入口，给数据空间注入执行能力，给工作台提供 AI | 各包取得受限执行能力 | 包反向引入宿主或页面绕过数据空间 |
| 01-01-05-02-03 <a id="01-01-05-02-03"></a> | 解析启用组合 | 应用发布版本、企业配置和应用配置 | 按适用企业查差异配置、模块、选配能力与资源绑定 | 使用方可核本次实际生效来源 | 把创建宿主资源带给其他企业 |
| 01-01-05-02-04 <a id="01-01-05-02-04"></a> | 启动及隔离 | 入口、页面描述与任务依赖 | 逐实例装配参数、视图和动作，核管理应用的指定租户和目标 | 原任务在正确范围运行 | 切换管理目标改了运行租户 |
| 01-01-05-02-05 <a id="01-01-05-02-05"></a> | 交付运行记录 | 版本、启用范围和原业务请求 | 分别记录装载、执行、回读和下游情况 | 运维人能按原范围恢复 | 运行正常掩盖业务失败 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-platform-host)。先由本项目验证同一应用双企业与不同应用复用，再由[03-05 应用交付与工单联验](03-05-release.md)接收。核对实际调用的版本、输入、结果及下游使用。

2026-12-31 本轮本地工程交接：装配基础运行环境与按范围注入共用原生工作 Plan 的正式装配入口。装配完成后把本次调用守卫绑定到交付的 DataSet，后续查询在派发前和结果接纳前均复核同一执行范围。平台集成负责人接收以下本地工程结果；正式部署版本、企业启用、服务端回执和业务签收仍按原责任方取证。

- 装配基础运行环境：原生工作 Plan 按正式应用、场景、节点和入口校验后读取正式计划、装配模型并交给真实 DataView 消费。工作来源在查询前失效时不派发 GetData，在查询在途失效时丢弃迟回结果，保留原调用边界。[runtime.ts#L459](../../src/platform-adapters/data-space/runtime.ts#L459) [正式反例入口#L54](../../tests/runtime/data-space/native-working-plan.test.ts#L54)
- 按范围注入：装配后的 DataSet 绑定原调用守卫，查询、迟回接纳和相关消费沿同一工作来源复核，未引入宿主反向依赖或并行接口。[守卫绑定#L536](../../src/platform-adapters/data-space/runtime.ts#L536) [真实消费者#L68](../../tests/runtime/data-space/native-working-plan.test.ts#L68)

2027-01-01 本批由平台集成负责人主责，平台集成负责人接收本地工程结果。解析启用组合按正式企业配置唯一行和本企业应用候选资格核验，启动及隔离按原入口、调用范围和失效迟回拒绝，交付运行记录按发布清单、原生工作计划和独立重开核对。定向结果覆盖正常、拒绝和反例路径；正式应用发布版本、企业启用关系、逐模型资源绑定、服务端回执及业务签收仍待外部责任方提供，恢复首项是按同一企业、应用、本人、场景和入口取得正式回读后重开验证。

### 现状与建设计划

现有承载见[按运行组合查项目](00-appworks-plan.md#包项目功能与计划)。先固定基础包组合，按企业、应用和实际选用能力装配版本及来源。分开交付受托管理、双企业工单和跨应用复用。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [01-01-05-02-01](#01-01-05-02-01) 装配基础运行环境 | 根应用启动并装配页面渲染器。[main.ts 311](../../src/main.ts#L311)、[main.ts 338](../../src/main.ts#L338) | 验证复用 | 各包可以导入不能证明已按目标组合启用 | 按当前清单核实际版本、构建插件及冷启动，未选专题不阻断基础运行 |
| [01-01-05-02-02](#01-01-05-02-02) 按范围注入 | 宿主注入导航依据、场景读取及执行装配。[main.ts 336](../../src/main.ts#L336)、[main.ts 339](../../src/main.ts#L339)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376) | 验证复用 | 入口、视图及服务各自的作用域需要逐次查证 | 按一次调用核身份与执行方，禁止包反向导入宿主 |
| [01-01-05-02-03](#01-01-05-02-03) 解析启用组合 | 本机布局偏好、企业配置回读和页面发布清单分别可查。[project-settings.ts 62](../../src/services/project/project-settings.ts#L62)、[enterprise-config-readback.ts 123](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L123)、[page-tool-publication.ts 288](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288) | 核定合同 | 尚未由这些入口证明各企业应用配置及来源组合 | 取得应用发布、租户启用及资源绑定依据，A、B 分别查同一 X 的实际版本 |
| [01-01-05-02-04](#01-01-05-02-04) 启动及隔离 | 宿主准备页面调用，运行池创建实例，平台菜单来自登记。[main.ts 337](../../src/main.ts#L337)、[page-runtime-pool.ts 654](../../packages/spark-app/src/router/page-runtime-pool.ts#L654)、[system-navigation.ts 67](../../src/platform-adapters/application-access/system-navigation.ts#L67) | 补齐功能 | 受托管理应用在指定租户启动与换目标的结果尚待闭合 | 先核绑定、委派和本人入口，再切换目标，保持运行租户不变 |
| [01-01-05-02-05](#01-01-05-02-05) 交付运行记录 | 发布复核与保存日志可查，缓存删除的原命令核验受限。[page-runtime-pool.ts 600](../../packages/spark-app/src/router/page-runtime-pool.ts#L600)、[dataset-save-journal-delegate.ts 373](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L373)、[cache-delete-command-resource.ts 91](../../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L91) | 解除限制 | 运维动作恢复不代表原业务已确认 | 按原请求分别核缓存操作和业务回执，无法查询时保留未决事项 |

企业配置保存按原企业键另查一次原值和当前权限。[派发前检查](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L110)仅核编辑动作及本次实际改动的字段。权限收回时不发写请求，草稿仍留在原表单。未修改字段的写权变化不阻断其他修改，已确认保存后的[回读](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L128)仍按读权核对。[企业配置回归](../../tests/runtime/application/enterprise-regist-manager/enterprise-config-fields.test.ts#L74)覆盖单项、两项撤一、整行撤权、恢复再提交及提交后的权限变化。

## 验收标准

2026-12-19 第 1225 批（01-01-05-02-05）。[本地核对命令](../../tools/verify-appworks-delivery.mjs#L140)在分组前通过公共包核原文。旧包提示更新，部署状态、成员批准或分派许可重名时拒收，按[三项取证](../formal-acceptance-recovery.md#三项材料独立核对)向原责任方核实。 [验收记录](../data-space-retirement-ledger.md#appworks-keys-1225)

2026-12-19 第 1223 批（01-01-05-02-05，本地验收通过，正式部署待核）。按[三项核对指南](../formal-acceptance-recovery.md#三项材料独立核对)交付已复核的前端包和脱敏空表，沿用唯一构建台账。Edge 预演发现文档原地址与应用实际落点可不同。现区分资源匹配、探测清单和最终原项目，错版、类型不符或返回目录均不放行。[本企业配置](02-01-organization.md#02-01-01)与[工单分别启用](03-05-04-work-order.md#03-05-04-02)可分组接续。范围、退出条件与结果见[第 1223 批](../data-space-retirement-ledger.md#appworks-observations-1223)。

2026-12-19 第 1220 批（01-01-05-02-05）。[正式验收命令](../formal-acceptance-recovery.md#a-的留存对照与正式部署关联)改从现行文件运行，以完整产品提交匹配[唯一台账](../data-space-retirement-ledger.md#appworks-build-digests)。三个版本分别核对入口、主模块、清单、整包与反例，错版和缺清单均拒绝。历史候选站的直链和清单均返回 404。待发布方映射生效站点、在服版本和原应用键，再核获准冷开及下游消费。[核验记录](../data-space-retirement-ledger.md#appworks-deployment-1220)

2026-12-16 第 745 批（01-01-05-02-05）。[缓存删除后的列表恢复](../../src/views/features/system/cache-management/ui/cache-management-page.vue#L85)分开处理命令与列表。已确认删除但读取失败时，显示两项结果，阻止旧行再次删除，只允许[重读列表](../../tests/ui/cache/cache-management-page.test.ts#L105)。回执未知时仍在原弹窗核验，不以键缺席或列表可用认定结果。等待服务方提供按原命令核验的合同和样本，再验证跨实例恢复与下游消费。

2026-12-16 第 744 批（01-01-05-02-04）。[管理目标切换](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L326)分别延迟甲企业配置和应用候选，乙弹窗打开后释放甲响应。配置及候选仅显示乙，保存一次只含乙原键和登录策略，重新加载内部默认应用仍为甲。夹具固定甲会话，仅证本地目标隔离。正式验收还须独立核对创建宿主、指定运行租户、有效委派、当前人入口，切换两个管理目标后分别查其数据宿主，核运行租户与操作者未变。

2026-12-16 第 743 批（01-01-05-02-03，正式组合 blocked）。[目录条目](../../src/platform-adapters/api/platform/lowcode-application.ts#L11)描述登记信息，[运行地址](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L18)可独立回读，[企业配置](../../tests/runtime/application/enterprise-regist-manager/enterprise-config-fields.test.ts#L6)按字段核对。以上均未给出企业启用的应用版本。业务方须确认配置适用、冲突和生效时点；服务方须提供企业与应用启用关系、发布版本、可用模块及选配能力、逐项配置与逐模型绑定的可核对来源。取得后按[三处配置对照](02-01-organization.md#验收标准)核实际采用，乙缺必需绑定时仅停止受影响任务，不借甲的来源。未取得依据前不增加前端默认覆盖规则。

2026-12-16 第 742 批（01-01-05-02-02，本地反向审核）。[启动入口](../../src/main.ts#L336)注入页面发布、调用准备与场景加载，复验[换人后的节点入口](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L69)和[同键工单视图](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L184)。[设计工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L294)按原编辑器、作用范围、页面实例和文件执行方代次约束 AI 操作。[同应用同页重开](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1175)时让旧组件树编辑迟到，分别检查新规则原文与人工草稿。规则文件视图和页面正文均未被替换，脚本不变，无新候选或上传。AI 执行使用夹具，未验证实服模型与企业启用。

2026-12-16 第 741 批（01-01-05-02-01，本地生产构建）。main 的 add4d988c966a52288944f394b70644cf3adeaf5，Node 24.18.0、pnpm 11.8.0。按包清单核 spark-utils 0.4.4、spark-json-document 0.2.0、spark-data 0.5.4、spark-project-model 0.1.0、spark-component 0.4.5，spark-ai、spark-app 和源码插件 vite-plugin-spark-catalog 均为 0.3.7。构建扫描 302 个组件（119 同步、183 异步）。保留构建分块大小与静态、动态导入重叠警告。

Edge 新上下文从本机临时 HTTP 静态站点打开构建后的公共首页，无页面异常。浏览器按[清单 URL](../../src/services/class-model-artifacts/artifact-urls.ts#L14)解析相对路径，1,870 个分片的响应类型、JSON 解析及逐文件 SHA-256 与生成数据核对通过。构建后的[知识 Worker](../../src/services/class-model-artifacts/class-model-knowledge.worker.ts)依次初始化 ProjectBlueprint、PageTool、DataSet、DataTable、DataView，五次 modelGuide 均包含目标类型名。入口 HTML SHA-256 为 44C085FB486727ACF297A6688B4269D2DBA40E02491DA5A200B410F92F0E70EE，清单为 41D5EF1E05F5C76337DEF377D46B7541C9AC7334600827CD8311C4EEC7D1F6F2。已关闭临时站点。未验证实际部署、企业启用或移除选配能力后的启动。

2026-12-16 第 740 批（01-01-05-01，组合合同复核）。[启动配置](../../src/main.ts#L81)面向前端宿主。[同应用换企业](../../tests/app/services/project/application-switch.test.ts#L241)验证本机布局隔离，[企业默认应用](../../tests/app/services/project/enterprise-landing.test.ts#L158)验证内部配置与管理目标分离，[发布复核](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L839)验证原节点和发布来源。三者均未证明企业启用组合。待服务方提供应用发布与企业启用对应关系、逐项配置适用规则及模型绑定版本后，按[三组接收对照](01-01-05-platform-host.md#交付与接收)记录实际消费。

2026-12-14 第 259 批（01-01-05-02-01，生产构建本地预览）。主仓 `dcecd1d27579318707baedaa61d5c3688118d872` 运行 `pnpm run build`，扫描 302 个组件，119 个同步、183 个异步。Edge 通过[清单 URL](../../src/services/class-model-artifacts/artifact-urls.ts#L14)读取清单及全部 1,859 个相对 JSON 分片，核对媒体类型、解析及逐文件 SHA-256，与生成数据一致。使用构建后的[知识 Worker](../../src/services/class-model-artifacts/class-model-knowledge.worker.ts)分别初始化 ProjectBlueprint、PageTool、DataSet、DataTable 和 DataView，五次 modelGuide 均返回含原类型名的指南。单企业接配置服务冷登录、应用列表刷新、退出后公共首页刷新通过。未验证线上版本、双企业启用或 AI 全程生成。

本地入口 HTML SHA-256 为 `f135fd6dd6e3d474760f9af05554854528568113405dc153dd78403bcb2b9834`，清单 SHA-256 为 `34cf1eadbd33a4f8446a59e9b5988f6f1e6425db7d64af2c61c3bbd5db0d22ca`。部署方提供实际站点和构建标识后，独立比较在服入口、脚本及模型清单。

装配 A、B 的 X 与 A 的 Y。逐次记录实际生效配置、来源和执行范围。移除可选目录后原正式绑定可运行，缺必要绑定的目标停止。

本轮验收以正常装配、工作来源失效前置拒绝和在途迟回拒收三类场景核对实际 DataView 消费。修前反例实测失效后仍派发查询；整改后前置失效零派发，在途失效不写入迟回行，拆分后两个文件合计 105 项通过，原实例失效后[新实例独立读取](../../tests/runtime/data-space/native-working-plan.test.ts#L94)。正式部署、企业启用、服务端回执及业务签收未在本轮取证。

## 异常与恢复

换人或退出释放原显示，保留已发事项。版本冲突回到核准组合，由原业务人新开复查。

工作 Plan 在交付后失效时，查询返回失效结果并保留原展示，不重发原调用；恢复首项为原应用、场景、节点和入口独立重开后重新装配。正式服务和部署条件仍按原责任方恢复，不以本地夹具替代。
