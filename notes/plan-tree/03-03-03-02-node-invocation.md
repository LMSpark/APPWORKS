# 03-03-03-02 形成独立调用

[03-03-03 应用模型与调用包](03-03-03-application-model.md) · [合同与依赖](03-03-03-application-model.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现节点解析、参数映射、引用核验及实例释放。应用壳与页面取得同一任务的独立调用。

## 责任与前置

**应用模型负责人** 牵头。已采纳的节点、场景、页面与输入声明。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-03-03-02-01 <a id="03-03-03-02-01"></a> | 组织蓝图节点 | 应用版本、层级和任务 | 区分分组、隐藏任务和导航属性，登记页面与逻辑依赖 | 工作台可维护，应用壳取得导航候选 | 无页面分组伪造调用 |
| 03-03-03-02-02 <a id="03-03-03-02-02"></a> | 核对页面声明 | 节点、正式页面引用、输入输出 | 从宿主提供的描述核来源、版本及必需视图 | 调用方取得可执行映射 | 按同名页面替代缺失引用 |
| 03-03-03-02-03 <a id="03-03-03-02-03"></a> | 绑定本次输入 | 节点固定参数、允许实参和默认值 | 拒绝越权覆盖，分别处理缺失、显式空和类型错误 | 页面得到已核参数与命名视图需求 | 自行猜测第一个场景 |
| 03-03-03-02-04 <a id="03-03-03-02-04"></a> | 调用与返回 | 调用人、实例及允许的返回对象 | 创建独立实例，按原调用传允许结果，关闭后清理 | 发起方收到关联原任务的可读引用 | 迟回写入另一实例 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p04)。先由本项目验证一个页面由两个节点调用，再由[04-02 页面输入与视图绑定](04-02-bindings.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

直接参与的包有[spark-project-model](00-appworks-plan.md#package-spark-project-model)。先核节点到正式页面的声明和参数优先级，再交应用壳与页面包验证同页多次独立调用。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-03-03-02-01](#03-03-03-02-01) 组织蓝图节点 | 节点包含导航配置，读写投影及重查有入口。[project-blueprint-node.ts 24](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L24)、[blueprint-node-read.ts 187](../../src/platform-adapters/project/blueprint-node-read.ts#L187)、[blueprint-node-save.ts 107](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L107) | 验证复用 | 仍要核隐藏任务、无页分组以及任务依赖保真 | 保存含隐藏任务的蓝图，重新读取后核层级、页面及场景引用 |
| [03-03-03-02-02](#03-03-03-02-02) 核对页面声明 | 按正式引用核绑定，宿主按节点装载，失败释放后可独立重开。[runtime-page.ts 447](../../packages/spark-project-model/src/page/runtime-page.ts#L447)、[page-runtime-pool.ts 595](../../packages/spark-app/src/router/page-runtime-pool.ts#L595) | 验证复用 | 同组错版和缺视图已有反例，正式部署与在服入口仍须另核 | 把节点声明与正式页面逐项对照，错版和缺必需视图只停该节点 |
| [03-03-03-02-03](#03-03-03-02-03) 绑定本次输入 | 运行池拒绝宿主预设与路由重复传参。调用核场景，场景输入会覆盖该场景各视图的同名查询上下文。[runtime-page.ts 156](../../packages/spark-project-model/src/page/runtime-page.ts#L156)、[runtime-page.ts 157](../../packages/spark-project-model/src/page/runtime-page.ts#L157)、[runtime-page.ts 414](../../packages/spark-project-model/src/page/runtime-page.ts#L414)、[page-runtime-pool.ts 409](../../packages/spark-app/src/router/page-runtime-pool.ts#L409)、[runtime-page.ts 415](../../packages/spark-project-model/src/page/runtime-page.ts#L415) | 补齐功能 | 宿主声明及默认值已通过本地联测，仍需核业务节点声明的正式来源 | 先按声明核节点固定值和允许的调用输入，再按用途分开页面状态、场景共用值与命名视图条件 |
| [03-03-03-02-04](#03-03-03-02-04) 调用与返回 | 独立调用有实例标识、代次检查和销毁路径。[runtime-page.ts 173](../../packages/spark-project-model/src/page/runtime-page.ts#L173)、[runtime-call.ts 18](../../packages/spark-project-model/src/page/runtime-call.ts#L18)、[runtime-page.ts 478](../../packages/spark-project-model/src/page/runtime-page.ts#L478) | 验证复用 | 回传目标换版及发起页先关闭还要联验 | 同时打开两次，只向有效原调用回传声明内引用 |

2026-12-21 [第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)（03-03-03-02-02，本地已验）。项目模型在编辑与重绑时分别跟踪路径材料和节点调用。蓝图确认与配置页审查共用调用比较，模型顺序不影响结果，减少同名引用会失效。此记录不进入持久蓝图，正式发布仍核服务版本。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。02 转本地接通。已按同组双节点核规则错版、必需视图缺失、失败释放和修正后独立调用。正式部署及两入口实际查询另验。

## 验收标准

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。02。[同组双入口联验](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L815)从第一节点读到原数据后，在另一节点分别替换规则文件、引用缺失视图。前者在装配场景前拒绝，后者销毁失败实例。修正后独立打开、切换时迟到响应未写回，第一节点仍读原视图。需在实际发布组以两个获准入口重验。

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（03-03-03-02-02，本地已验）。将内置三文件的完整性检查和一次装载收进项目模型。宿主继续明确给出工具身份和文件来源。30 处已改用 `PageTool.fromBundledFiles`，缺件、规则损坏和同页实例隔离用例通过。

2026-12-19 第 1179 批（03-03-03-02-04，本地）。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L590)固定原引用与方法返回对象各自的校验函数和接收者。写入前、投影后、弹窗前后及异步失败时复核。[工单详情](../../tests/ui/component/host-command-result.test.ts#L282)核按原键 42 交付，取值时换版不覆盖原行，投影后换版保留已交付行并停止后续显示。弹窗期间替换证明不能绕过原校验，过期异常不转发，成功提示和下一步仅在有效时继续。未验证实服授权和业务回执。

2026-12-19 第 1178 批（03-03-03-02-03，本地）。[共有查询参数](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L422)每次只取一次，已配置时仅接受普通对象的具名字符串值。[工具准备后再取节点声明](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L191)，防止工具装配期间新加的固定项被共有条件覆盖。[十二例](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L619)核十种无效输入或冲突零装配、零查询。显式空对象和空字符串可用，页面保留 false 与 0。未验实服查询范围。

2026-12-19 第 1177 批（03-03-03-02-02，本地）。[宿主工具来源](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L413)每次装配只取一次。未选用工具的原生页仍用节点身份。已选用的工具提供函数返回空值、假值或同名仿造对象时，在创建实例和读取业务场景前报错。[六种无效来源与恢复](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L578)复核零查询，重试后以独立工具 ID 打开并首读一次。未证实服发布版本和数据授权。

2026-12-19 第 1176 批（03-03-03-02-01，本地）。已有任务绑定工具时，[文件创建前预检](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L280)与[绑定提交](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L670)沿用当前节点菜单可见、子项显示和分组设置。[隐藏任务](../../tests/app/dev/dev-state-mounted-page-tool.test.ts#L1019)分别以开关可写与只读验证，三文件各写一次，蓝图一次提交后目标已更新，仍隐藏、不展开子项且保留分组。未验实服及个人导航投影。

2026-12-18 第 1067 批（03-03-03-02-03，本地验证）。蓝图选择与[应用创建](03-01-identity.md#验收标准)共用[当前企业主键检查](../../src/platform-adapters/tenant/enterprise-identity.ts#L10)，不能按人员所属企业补造缺失的企业身份。

2026-12-18 第 1066 批（03-03-03-02-03，本地验证）。[设计器重开](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-active-page-persistence.ts#L11-L28)按原企业、登录人及编辑应用隔离选择，仍按当前蓝图核对页面与节点。无归属的历史键不迁移，缺身份或旧工作区迟到不读写偏好。用[同一应用的双节点](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L26-L88)验证换企业、换人和原工作区迟到写入，仅涉及本地选择，不改变导航授权。

2026-12-17 第 809 批（03-03-03-02-04，本地）。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L630)固定原结果提供的校验函数及接收对象。异步结果方法返回后，[先复核原引用再核方法结果](../../packages/spark-component/src/page/actions/action-executor.ts#L638)。[工单详情](../../tests/ui/component/host-command-result.test.ts#L195)核原引用有效、换版、释放和换版后替换校验函数。失效时不覆盖结果视图、不弹详情、不提示成功、不串接后续动作。仅核宿主已提供的同步证明，未替代正式服务的个人权限、版本和对象证明。

2026-12-17 第 808 批（03-03-03-02-03，本地）。[原生入口](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L401)区分未配置输入函数与本次函数返回无效合同。已配置时只读取一次，必须取得声明和实参对象。[五种无效返回](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L430)均在场景装配前停止，零业务查询。合同内各参数仍按节点声明处理，[合法空值、假值和零](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L370)保持原值，页面专用字段不进入查询。未验实服流程及权限。

2026-12-17 第 807 批（03-03-03-02-02，本地）。[原生功能页](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L174)在装配前固定准备函数和并列首读方式。[先解析必需视图](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L219)，缺项不调用页面准备函数。准备后重新核对原主视图及所有必需选项实例。[装配期间替换函数](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L322)不改变原调用，[准备期间释放主视图或必需选项](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L370)停止首读并释放实例。可选区块仍独立加载。未验实服页面版本及真实数据权限。

2026-12-17 第 806 批（03-03-03-02-01，本地）。[待识别节点](../../packages/spark-project-model/src/blueprint/project-blueprint-tree.ts#L26)保留草稿和下级任务，不按残留地址生成页面交付项。[配置、旧页面路径及 Vue 地址](../../packages/spark-project-model/src/tests/project-model.test.ts#L96)均不占用页面身份。[工作台](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L608)仍可选中草稿，同工具隐藏工单保持可设计。[工具目录](../../tests/runtime/data-space/view-design/project-tool-resource.test.ts#L137)只收正式子页版本，不混入未知父节点的版本。未验证真实保存重开、运行授权或已开实例卸载。

2026-12-16 第 610 批（03-03-03-02-04，本地）。[捕获调用](../../packages/spark-project-model/src/page/runtime-call.ts#L18)时页面须已装载且仍有效，[首次装载和重载期间](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L638)提前捕获的调用在装载完成后仍无效。[两个同名页面](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-guide-reader.test.ts#L170)同时读取已声明的动作指南。原实例关闭、重载或中止后拒绝迟到结果，另一实例仍取得自己的指南，未声明动作不返回。工具结果由夹具提供，未证明实服业务引用的权限与版本。

2026-12-16 第 609 批（03-03-03-02-03，本地）。[准备主视图前](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L237)记录[本次已装配的各视图](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L375)中节点声明键的存在性和值，准备后逐项核对，不额外加载可选空间。[同表第二视图](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L370)改写固定 false、默认 0、显式 null、补入缺失参数或注入页面专用参数均在首次查询前停止并释放实例。正常追加过滤条件保留原值，主视图和选项视图分别查询。仅核同步准备阶段，未验实服。

2026-12-16 第 608 批（03-03-03-02-02，本地）。[原生页面装配前](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L174)固定主模型、视图、伙伴空间和必需选项。[必需选项视图](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L361)只能以完整键引用主场景或已声明的伙伴场景。[五项反例](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L322)覆盖等待期间移除必需视图、移除必需模型、追加无关视图、使用短键或引用未声明场景。缺必需项时不发业务查询，声明无效时不加载场景。可选区块仍独立处理。未验实服页面版本和授权。

2026-12-16 第 607 批（03-03-03-02-01，本地）。[Vue 菜单](../../src/platform-adapters/application-access/lowcode-navigation.ts#L474)与[原生工作 Plan](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L112)按同一[节点交付分类](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L127)核入口。[审批页面反例](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1454)保留登记、节点 ID、目标、场景和授权。节点改为分组、服务、外链或未知时，撤下该菜单入口，工作 Plan 在查询个人授权前拒绝；恢复页面后重新查询个人授权。未验实服撤权和已开实例卸载。

2026-12-15 第 445 批（03-03-03-02-03，本地验证）。[配置页调用](../../packages/spark-app/src/router/page-runtime-pool.ts#L275-L301)拒绝通过 URL 提供 nodeInputs、viewInputs、pageInputs，保留普通查询及原场景合同。[包内直达](../../packages/spark-app/src/tests/page-runtime-pool-inputs.test.ts#L7-L32)核原文、解析结果和零装配，[发布导航](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L561-L590)核首次登记与运行中改动后的原调用失效。宿主仍从 preparePageCall 交接声明，未增加动态蓝图存储字段。

2026-12-15 第 444 批（03-03-03-02-03，本地验证）。[设计器记录项目内页面与节点](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-active-page-persistence.ts#L29-L48)，[重开核对当前配置页投影](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L134-L149)。原节点删除、改绑或旧记录对应多个节点时清空选择并提示重选。参数仍取当前蓝图，仅在可核对本人及企业的范围内按唯一入口恢复单页记录，项目旧键的处理见第 1066 批。[独立重开用例](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L26-L88)覆盖同页双节点、更新参数与失效分支。动态配置页仍只接收现有场景调用合同，未新增服务字段。

2026-12-14 第 398 批（本地验证）。[交付声明](../../src/platform-adapters/application-access/application-scope.ts#L83)拒绝无场景却显式携带空场景输入的节点，允许仅有附加场景的调用。正式入口仍按原声明返回缺场景回执。[蓝图保存](../../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts#L152)保留草稿且零写入，[预览](../../tests/app/dev/dev-preview-tab-loop.test.ts#L269)不挂载，[发布](../../tests/app/dev/page-publication-component-contracts.ts#L51)不归档或切指针。静态引用检查升至 v3。实服待验。

2026-12-14 第 397 批（本地验证）。[清单发布入口](../../packages/spark-app/src/router/page-runtime-pool.ts#L463)按节点登记地址核固定场景输入，拒绝漏传、替换和额外注入；保留无显式场景地址按发布清单核场景的兼容路径。已登记的附加场景撤销后旧实例停止访问。[路由交付](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L561)核 false、0、null 原值及挂载后变化。未引入新的地址参数，实服待验。

2026-12-14 第 396 批（本地验证）。[节点查找](../../packages/spark-app/src/router/page-runtime-pool.ts#L421)核对导航树中节点 ID 唯一性，禁用分支同 ID 仍有歧义。不同节点可共用页面。[四项反例与对照](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L526)核首次冲突不读回执和场景，运行中出现冲突后恢复原树也不复用失效调用。实服待验。

2026-12-14 第 389 批（本地验证）。[正式导航模型](../../src/platform-adapters/resources/system/project-blueprint/model-rules.ts#L47)按桌面、移动地址分别核对配置工具声明。改变主场景时核对受影响地址，声明依赖必须可读。[共同修改](../../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts#L123)验证原地址冲突保留草稿，修正后仅交原键、conid 和对应地址并重开。[批量新增](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L206)重复附加场景整批零暂存。仅适用于已有 scenarioInputs 和 additionalScenarioIds，未将通用 nodeInputs 写入地址。

2026-12-14 第 388 批（本地验证）。[命名视图输入](../../packages/spark-project-model/src/page/node-inputs.ts#L91)即使省略可选值，也拒绝同场景共用参数占用该名称。声明指向的视图在[实际装配时](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L624)核验，延迟场景失败独立释放。[宿主联测](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L309)核准省略时保留详情原配置，显式传入 K 仅影响详情，列表保持自身范围。业务节点正式声明来源仍待核。

2026-12-13 第一百一十批贯通[无主场景的显式附加场景](../../src/platform-adapters/application-access/lowcode-navigation.ts#L147)。蓝图节点未指定主场景时，当前人的授权目标必须与完整配置目标相同且 FormKey 为空。发布证明须显式声明主场景为空，核项目、节点、目标摘要、场景集合和原场景入参。[联测](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L646)验证 EXTRA@Orders@default 收到 pending、false、0，拒绝局部键、擅设主场景、换场景、替换原输入和无调用证明。这里只验证已有场景输入合同，页面级 nodeInputs 的正式保存来源仍待核实。

2026-12-13 第一百零八批补齐配置首页从[待提交](../../packages/spark-app/src/router/page-runtime-pool.ts#L359)到[切域释放](../../packages/spark-app/src/router/page-runtime-pool.ts#L853)的交接。执行域失效同时取消准备中的实例，已释放或被占用的调用不能迟到覆盖。用[同应用同节点同页面](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L428)模拟企业 A 完成准备、切域、企业 B 打开、A 迟到移交，核 B 的页面参数、实例及两套数据集的生存状态。另验发布收据迟到时零场景加载及正常移交一次。企业值由测试宿主提供，未证明正式节点存储、跨企业数据授权或实服验收。

2026-12-13 第一百零二批核[宿主节点输入](../../packages/spark-app/src/router/page-runtime-pool.ts#L599)与[调用装配](../../packages/spark-project-model/src/page/runtime-page.ts#L166)。[模型层反例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L592)核固定值、默认值、必需项、类型、显式空和空集合。[同页双节点](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L338)各自把固定条件传给列表，详情不受影响，页面状态不进查询。声明由本地宿主提供，业务节点持久化来源、发布绑定和实服采用仍待验证。

2026-12-13 第一百零一批核[宿主传入](../../packages/spark-app/src/router/page-runtime-pool.ts#L598)和[命名视图装配](../../packages/spark-project-model/src/page/runtime-page.ts#L417)。场景共用参数对子视图生效，列表专用条件按完整视图键定向合并。重名冲突、非法键和缺失目标见[模型用例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L569)。[宿主联测](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L282)验证列表与详情的实际查询、重载、显式空、零值及 false。未新增 URL 参数，业务节点来源和允许实参声明仍待接入。

2026-12-13 第一百批核[节点主场景](../../packages/spark-app/src/router/page-runtime-pool.ts#L281)。节点固定主场景后，调用可省略或传同值。不同值须在宿主准备、工具读取和数据空间装配之前拒绝。未固定时继续接受显式主场景。[动态注册](../../packages/spark-app/src/tests/router/dynamic-untargeted-config-page.test.ts#L59)和[页面运行池](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L637)分别核冲突及兼容。普通参数的来源、默认值和按视图分发仍需单独验收。

2026-12-13 第六十八批（1 批）原生工作 Plan 读取和装配期间保持原应用导航根，交给页面前复核原蓝图及个人授权。换根停止后续读取，撤权释放已装配实例，不回退其他来源。[换根](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L1393)后未取模型元数据，[交付前撤权](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L1403)确认对应场景已销毁且工作文件仅读一次。

2026-12-13 第六十七批（1 批）核配置页交付。菜单根应用、可用节点唯一性、正式主场景、工具、路径和三文件版本须同时相符。同路径错场景、跨应用菜单和重键均不得通过。[配置页交付用例](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L527)另核场景缺失、三文件版本缺项和正常交付。

2026-12-13 第六十六批（1 批）核保存后子树读取。项目、节点和父级字段须可读，原查询失效、节点重键时拒绝核验。仅向核验方交付可读的必要字段。[保存后读取](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L535)核三项身份不可读、查询替换和字段投影。[重键反例](../../tests/app/features/application/application-function-management/blueprint-node-verify.test.ts#L121)双向换序均拒绝。

2026-12-13 第六十五批（1 批）核已保存子树的 Vue 交付。按应用资源路径匹配，保留调用参数和片段，公共入口不得冒充应用交付，原入口仍核精确身份。[路径匹配](../../tests/app/features/application/application-function-management/blueprint-node-verify.test.ts#L102)验证同路径重复登记和参数保留。[子树核验](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L507)区分应用页、原机构目录、公共登录和缺失页面。

2026-12-13 第六十四批（1 批）核蓝图桌面和移动导航的页面作用域。正式模型和批量新增须拒绝跨域登记页面，保留原编辑，独立修改另一地址不重验历史值。[批量新增](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L188)改前接纳移动端登录页，改后整批零暂存。[模型提交](../../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts#L105)核命名视图、DataSet Plan 拒绝越域以及合法移动地址保存重开。

同页从两个节点进入，核入口实参、固定值、缺失与显式空、false 和 0。关闭一个实例后另一个仍能办理。

同一场景设置列表与详情两个命名视图。仅列表允许“待处理”筛选，详情按正式对象引用再查。确认公共参数在两边一致，列表筛选不进入详情。对宿主已有预设的入口，额外路由实参在创建调用前拒绝。

## 异常与恢复

声明不全仅停本节点，回到原发布版本核引用。已发业务交原执行方核对。
