# 03-04-01 业务数据与资源规划

[03-04 数据空间与来源绑定](03-04-resources.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-04-01)

## 目标与边界

列业务对象、正式键、字段、关系、筛选与编辑用途、必选和可选场景。页面设计人获得数据空间、模型、命名视图及依赖约束，执行方获得资源条件。

## 责任与前置

**应用数据设计人** 牵头。先确定逻辑空间、业务对象和使用目的，再定义模型及视图。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-01-01 <a id="03-04-01-01"></a> | 目标空间与设计会话 | 目录选中的空间和项目范围 | 开独立元数据会话，接收目标身份 | 设计人可进入尚无业务视图的空间 | 把目标空间当成元数据场景 |
| 03-04-01-02 <a id="03-04-01-02"></a> | 模型、字段和视图设计 | 正式资源、字段、关系和操作策略 | 模型持有执行合同，命名视图限定查询与编辑 | 使用页取得指定视图和可操作字段 | 视图复制接口或同表状态串用 |
| 03-04-01-03 <a id="03-04-01-03"></a> | 解引用与版本生效 | 原绑定、依赖清单和拟发布版本 | 逐项核影响、迁移、解除及实际采用 | 被影响页面重新装配正确版本 | 缺依赖清单仍解除旧绑定 |

## 交付与接收

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-04-resources.md#需求与源码覆盖)。

## 验收标准

2027-01-02（03-04-01-01，本地）。[目录授权入口](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L237)按目录选中的目标空间打开独立授权对话框，不改路由。[授权页](../../src/views/features/data-platform/data-set-management/ui/data-set-auth-page.vue)只接受该目标身份，经授权场景原 DataView 读取默认权限、功能标签、资源模型和权限明细；保存核回执，未知结果只核原提交。[字段投影](../../tests/runtime/page/data-platform/data-set-auth-fields.test.ts#L18)要求必填字段不进入可编辑名单。[目录打开授权](../../tests/runtime/data-space/catalog.test.ts#L528)不改路由。未做授权写入，未验实服回执、独立重开消费和业务签收。矩阵「外部」不表示参考仓未接通。

2026-12-19 第 1183 批（03-04-01-03，本地）。[模型改名](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L292)在预览、提交前检查和最终回读各自读完工具文件后，重新查询蓝图清单并对照原发布指针。出现新页面或版本变化时，提交前要求重新预览，提交后保留未确认状态。[三项反例](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L1047)在读取末页脚本时改变清单，验证三处均拒绝过期结果。仅覆盖本地模拟读取，未证明服务端并发写入条件。

2026-12-19 第 1182 批（03-04-01-02，本地）。[模型预览](../../src/platform-adapters/data-space/view-design/preview/query-preview.ts#L427)在字段目录读取前固定原选择。[装配与查询](../../src/platform-adapters/data-space/view-design/view-design-facade.ts#L291)核空间、表、模型键与名称或文件来源、命名视图实例。草稿覆盖不得换源。[八种异常](../../tests/runtime/data-space/view-design/view-design.test.ts#L615)覆盖错空间、同名异键、错文件、同名视图替换及草稿来源改变。[订单预览](../../tests/runtime/page/design/native/query-preview/data-space-model-preview-scope.test.ts#L230)在选择对象改成客户后仍读取订单字段与原行。未取真实业务数据或服务权限证据。

2026-12-19 第 1181 批（03-04-01-01，本地）。[目标确认](../../src/platform-adapters/data-space/view-design/view-design-helpers.ts#L42)保留 Base_DataSet 唯一可读行与原查询证明。[设计入口](../../src/platform-adapters/data-space/view-design/view-design-facade.ts#L108)在采用远端缓存内容前、构造和返回会话前复核。[四种时序](../../tests/runtime/data-space/metadata/design-session.test.ts#L1425)覆盖缓存回读、完整装配期间切换目标或同键重读。旧调用释放元数据和已装配实例，工作稿不被覆盖，零写入。同键重读先证明成功返回原键。未验实服切域和并发修改。

第 1087 批（数据空间预览，本地验证）。[同号历史](../../tests/runtime/page/design/native/design-page/data-space-preview-isolation.test.ts#L17)换空间后清除原预览和恢复入口，读取失败不报空历史。[创建快照后旧列表迟到](../../tests/runtime/page/design/native/design-page/data-space-preview-isolation.test.ts#L50)不能替换新空间记录。视图、关系和级联面板共用[远端预览](../../tests/runtime/page/design/native/design-page/data-space-preview-isolation.test.ts#L79)，换会话、换选择、修订变化或重读失败后不得沿用旧原文。实服版本及正式采用待验。

2026-12-17 第 879 批（03-04-01-02，合并回归）。第 812 批增加的整批证明复核暴露 Excel 换源按提交次序先读字段、再读父配置时，级联使刚取得的字段证明失效。[联合回读](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L558)在丢弃本批草稿前按查询级联排出父子次序，成环即拒绝。仅重排本批读取，保留提交次序、完整性和逐视图原次证明。[换源恢复](../../tests/runtime/page/semi-structured/excel-import/excel-import-target.test.ts#L204)验证显式采用时父配置先于字段读取，无新增写入，不据此确认原命令成功。编辑器、换源和设计客户端三文件 81 例通过。

2026-12-17 第 813 批（03-04-01-03，本地）。[工具依赖读取](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L126)在已读行数等于总数但仍有后续页时拒绝确认完整。[清单和文件两组反例](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L1027)用另一空间同名模型排除已有引用干扰，模拟后续页标志，确认解绑及改名预览都被阻止，无数据库或工具文件写入。未验证实服清单覆盖及企业版本采用。

2026-12-17 第 812 批（03-04-01-02，本地）。原回执无效且明确采用当前结果时，[联合回读](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L223)核文件投影总数及后续页标志，其他来源核正式完整结果。整批接受前逐个复核原查询证明。[同表双视图](../../tests/runtime/page/structured-config/design-clients.test.ts#L325)补测首份仍有后续页时不读第二份、读取第二份期间首份同条件重查时不确认整批，两者均保留核验状态，不重发保存。测试用文件视图和模拟分页标志，未验实服分页、删除及多行文件投影。

2026-12-17 第 811 批（03-04-01-01，本地）。[接收设计会话](../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L499)时逐字核目录目标，关系图加载前后和布局返回后复核当前项目、目标及页面代次。[目录选 B 却收到 A、关系图或布局期间项目失效](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-parameters-invalidation.test.ts#L1089)均停止后续装配且无写入。失效会话无待办时释放，模拟仍有字段编辑时保留原会话，未验证真实切域和草稿恢复。

2026-12-16 第 614 批（03-04-01-03，本地）。[过滤表达式及值函数](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L227)的字段目录、输入参数和公共参数按组件类型检查，覆盖对话框底部区域。[工作稿和发布快照](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L972)仍引用原模型时拒绝解绑。改名只迁移目标空间工作稿，独立重开核新键，保留另一空间同名绑定。[运行时遍历复核](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L281)仍发现未迁移引用时阻止写入，例如弹出层内容需先人工迁移。[页面运行时](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L432)验证显式主场景下的短键补全和缺视图拒绝。未验证服务端并发变更和企业实际采用。

2026-12-16 第 613 批（03-04-01-02，本地）。定义批次回执无效且明确选择采用当前结果时，[联合回读](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L212)在首读前和每次返回后核整批视图实例及原查询上下文。[同表 default 与 detail](../../tests/runtime/page/structured-config/design-clients.test.ts#L325)分别验证稳定时采用、未读视图切域时不发下一请求、已读视图切域时不确认整批，均无业务写入。未取实服回执。

2026-12-16 第 612 批（03-04-01-01，本地）。[设计器打开目标空间](../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L478)时先核原项目、目标和页面代次再接收蓝图数据集。元数据返回及运行时装配后复核原作用域，调用只加载原蓝图目录及元数据场景，目标 ID 单独传入。旧调用失败不释放后来接管的会话。[关闭后迟到及原项目失效](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-parameters-invalidation.test.ts#L1060)分别验证释放蓝图且不开元数据、销毁元数据且不写入。项目失效由夹具模拟，未验证真实服务切域。

2026-12-14 第 325 批（03-04-01-03，本地验证）。[页面实例池](../../packages/spark-app/src/router/page-runtime-pool.ts#L693)固定第三版清单中的场景快照，装配前逐项核文件名、执行证明版本及摘要格式、正文摘要和来源修订。[主从场景对照](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L289)用生成计划重开两个独立数据集，伴随场景任一证明异常时加载器零调用。正式模型执行摘要仍由加载器结合当前元数据核验，未证明实服采用。

2026-12-14 第 324 批（03-04-01-03，本地验证）。[发布提示检查](../../packages/spark-app/src/router/page-runtime-pool.ts#L582)仅在同一装配代次内合并。[三次装配](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L327)核第一版回执挂起时，第二版立即检查并提示第三版，第一版迟到结果不影响第二版数据，显式重载才转入第三版并释放第二版。未验企业正式采用。

2026-12-14 第 323 批（03-04-01-03，本地验证）。[原生场景发布预检](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L724)核对普通视图集合、所属模型和运行名称。[发布入口](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L567)验证仅删除 detail 也拒发旧计划，不写快照或切指针。[独立重开](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L576)对照新旧计划，旧实例保留 detail，新实例只装配 default。未验证企业正式采用。

2026-12-14 第 322 批（03-04-01-03，本地验证）。[解除前](../../src/platform-adapters/data-space/view-design/session/design-session-binding.ts#L80)与[定义保存前](../../src/platform-adapters/data-space/view-design/view-design-facade.ts#L130)通过 [ProjectToolCatalog 与 ProjectToolFile](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L94)检查工作规则、脚本和目录指向的发布版本，复查目录及指针。缺目录、读取失败或发现静态引用均拒绝。[六种页面条件](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L290)覆盖待保存期间新增引用及其他场景同名不拦截，[缺目录](../../tests/runtime/data-space/view-design/view-metadata.test.ts#L329)单验。脚本按名称文本保守匹配，可能误报同名常量或漏掉动态拼接，未证明服务端原子性与新版本实际采用。

2026-12-14 第 321 批（03-04-01-03，本地验证）。[模型改名检查](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L250)遍历页面事件数组、确认及取消分支、后续动作和宿主命令结果视图。[工作与发布对照](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L320)核工作文件迁移保留命令输入和其他场景，发布快照仍引用旧模型则阻止数据库和文件写入。解绑清单接入见第 322 批。

2026-12-14 第 320 批（03-04-01-03，本地验证）。[解除模型或文件绑定](../../src/platform-adapters/data-space/view-design/session/design-session-binding.ts#L73)在候选装配后复核原查询、文件身份与提交状态、视图、关系和级联草稿。[六种变化](../../tests/runtime/data-space/metadata/design-session.test.ts#L748)均拒绝旧候选并释放装配实例，保留后续编辑。这里只验证场景内依赖，全应用页面、脚本及发布版本影响清单仍待核。

2026-12-14 第 315 批（03-04-01-02，本地验证）。[发布预检](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L691)分别核对显式模型关系和字段级联，未声明关系保留正式行来源。验证[字段目标修改与移除](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L90)、[关系条件修改与清空](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L213)后拒绝旧计划，重建、解析、编译后核对新配置。

2026-12-14 第 314 批（03-04-01-02，本地验证）。[端点核验](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L277)拒绝丢失的源或目标查询视图，生成与[新发布预检](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L759)共用查询条件生成规则。[变更对照](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L735)核移除、更换来源及目标、变更运算符，另核空条件与重复依赖键。

2026-12-14 第 313 批（03-04-01-02，本地验证）。[树字段解析](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L191)在发布预检和重开时核唯一输出主键、父字段及已配置的子项标记。无投影的旧计划使用模型输出规范列名及宿主核定键。[树视图测试](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L487)覆盖遗漏、关闭输出和模型别名。

2026-12-14 第 312 批（03-04-01-02，本地验证）。[工作投影](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L257)不能增删模型主键或更改其规范名。[独立编译](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L158)缺正式覆盖时拒绝模型与视图相互矛盾的主键标记。[宿主装配](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L64)沿正式字段键纠正计划误标，核列和视图同时生效。

2026-12-14 第 311 批（03-04-01-02，本地验证）。[发布预检](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L732)复用生成时的投影规则，[独立重开](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L166)分别使用模型资源列名和视图别名。[五项对照](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L129)核普通字段改名、换源、取消输出、移除投影和新增列。旧计划不能用于变更后的新发布，原文件独立重开保留原投影。

2026-12-14 第 310 批（03-04-01-02，本地验证）。[生成器](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L222)要求资源键与名称指向同一字段，损坏投影不能丢项或转为全部字段。按[重开规则](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L143)复核写出的原名。[反例和回读](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L153)覆盖失效键、矛盾名称、缺引用、损坏声明、原名冲突与合法别名的独立视图记录键。

2026-12-14 第 309 批（03-04-01-02，本地验证）。[公共编译器](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L131)核模型内字段键唯一性，[视图投影](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L154)只接收唯一匹配。宿主保留正式来源和主键核验。[独立入口](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L177)核两种排列及重复记录键，宿主与直接编译共用规则。

2026-12-14 第 308 批（03-04-01-02，本地验证）。[宿主](../../src/platform-adapters/data-space/assembler.ts#L333)按模型和正式字段键保留主键标记，拒绝重复声明及歧义引用。[顺序对照](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L72)核未投影的排序字段别名不改变主键，两项同时入计划且名称歧义时停止装配。

2026-12-14 第 307 批（03-04-01-02，本地验证）。[模型装配](../../src/platform-adapters/data-space/assembler.ts#L43)逐模型核非空正式字段键唯一性。[冲突用例](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L25)将排序字段与主键设为同键，场景与运行计划均在绑定前拒绝，不影响不同记录键的等价非输出投影。

2026-12-13 第 196 批（03-04-01-02，[结构化区域](../../packages/spark-data/src/node-tree/spark-node-tree-visit-bindings.ts#L28)、[继承与隔离](../../packages/spark-data/src/tests/node-tree/row-bindings.test.ts#L38)、[预览](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L680)、[发布](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L951)）。工具栏、行操作、页头、页脚、尾区子字段按最近的视图及成员核对。表格工具栏默认当前行，区域显式配置优先。筛选模型及独立局部模型的字段不按父视图输出列判定。缺少行字段时预览不渲染，场景文件和 Dataset Plan 两种来源均应阻止发布写入。

2026-12-13 第 195 批（03-04-01-02，[继承和改绑](../../packages/spark-data/src/tests/node-tree/row-bindings.test.ts#L18)、[装配校验](../../packages/spark-project-model/src/page/runtime-page.ts#L447)、[预览](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L679)、[发布](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L951)）。表格、列表、表单、详情和支持数据上下文的布局按最近的视图核行字段。子组件显式改绑优先，聚合成员单独处理。装配后有输出列才核字段路径首段，缺失即阻止渲染或发布写入。动态无列视图待查询验证，列存在不证明个人权限。

2026-12-13 第 194 批（03-04-01-02，[输出核对](../../src/services/page-design/page-tool-call.ts#L46)、[同视图字段](../../tests/app/services/page-design-ai-runner.test.ts#L371)及[选项与动作](../../packages/spark-data/src/tests/node-tree/row-bindings.test.ts#L5)本地已核）。交付和采纳时逐项核已载入配置的显式行绑定。视图声明字段投影时只用输出别名和本地计算列，嵌套路径先核首段，聚合结果另查。无投影的正式模型需装配后核实际列，字段存在不授予读写权。

2026-12-13 第 186 批（03-04-01-02，[原候选交付](../../src/services/page-design/page-design-ai-runner.ts#L327)及[人工还原反例](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1046)本地已核）。生成期间人工还原或改写规则，仍用独立页面工具解析 AI 原稿并捕获绑定场景。原候选核验失败只阻止其采纳，人工稿按当前配置复核，拒绝可继续。场景同文重载后旧候选不得采纳，场景未变可采纳。

2026-12-13 第 185 批（03-04-01-02，[场景修订核对](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L336)及[替换与撤销反例](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1071)本地已核）。规则交付时记录实际引用的已加载场景实例与修订。采纳时发现文件重载或编辑后撤销，保留原稿及待审项，允许拒绝后重新生成。未变场景可采纳，人工稿独立核当前配置。

2026-12-13 第 184 批（03-04-01-02，[配置核对](../../src/services/page-design/page-tool-call.ts#L26)、[交付反例](../../tests/app/services/page-design-ai-runner.test.ts#L451)和[人工修正](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1131)本地已核）。AI 规则交付与人工采纳时，若工作区已有对应场景配置，按正式模型名或本地表名核对唯一模型及命名视图。无绑定不取配置，未加载场景仍由预览与发布正式装配验证。

从空空间建模并加入两个独立视图。保存后在新实例查被引用字段，再模拟改名或解除。

2027-01-01 第 355 代本地工程复验。目标空间与设计会话仍将目录目标和元数据场景分开，正式目标校验保留唯一空间行及原查询证明；目录进入、空业务视图空间保存后重开、目标切换、迟到响应和作用域销毁均按当前会话处理，定向复验 180 项通过。接收方为数据空间设计人和页面设计负责人；未验正式服务切域与并发修改，恢复首项是由服务方提供同一执行域的正式回读后冷开目标空间。[目标校验](../../src/platform-adapters/data-space/view-design/view-design-helpers.ts#L42-L63) [设计入口](../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L447-L566) [定向反例](../../tests/runtime/data-space/metadata/design-session.test.ts#L790-L899)

模型、字段和视图设计按正式模型身份和命名视图装配，预览实例与设计文件保持隔离；同名异键、错空间、未完整读取、草稿改变和模型选择变化均拒绝继续，定向复验 70 项通过。接收方为视图设计人和使用页消费者；未验正式数据来源权限、版本和业务查询，恢复首项是由来源方提供正式模型版本与查询回读后独立重开指定视图。[预览装配](../../src/platform-adapters/data-space/view-design/view-design-facade.ts#L184-L246) [查询反例](../../tests/runtime/data-space/view-design/view-design.test.ts#L58-L233) [模型预览](../../tests/runtime/page/design/native/query-preview/data-space-model-preview-scope.test.ts#L110-L230)

解引用与版本生效在工具目录、工具文件和页面交付面逐项核对原模型身份；清单不完整、依赖新增、过期定义、错误场景绑定和并发变化均停止写入或保留待核状态，定向复验 146 项通过。接收方为模型设计人、页面运行负责人和发布责任方；未验服务端并发写入条件及企业版本实际采用，恢复首项是由责任方提供正式版本回读后按原页面引用独立重开。[目录核验](../../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts#L292-L329) [版本反例](../../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts#L857-L905)

本批未改源码，未写入业务数据，三项工程结果均以本地实现和实际消费者定向测试为准，未据此认定正式服务或独立业务签收。

## 异常与恢复

发现不完整引用时停止破坏性变更，按原版本核对消费者后再试。
