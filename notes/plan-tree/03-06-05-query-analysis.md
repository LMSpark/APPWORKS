# 03-06-05 查询、关联与统计

[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-05)

## 目标与边界

按业务范围确定过滤、排序、分页、关联和统计口径。列表和汇总分别取得授权范围的分页行与正式统计值。

## 责任与前置

**业务查询负责人** 牵头。按模型定义稳定关系，按视图定义临时过滤、级联和选择。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-05-01 <a id="03-06-05-01"></a> | 查询、级联与汇总 | 父输入、过滤表达式及业务口径 | 按原生值发起查询，聚合按完整范围执行 | 页面取得对应代次结果及口径 | 首行被当作用户选择或以前端分页计算总值 |
| 03-06-05-02 <a id="03-06-05-02"></a> | 逻辑视图定义与发布 | 参数、节点、输出和文件版本 | 检验引用、发布正式定义并在新会话取用 | 调用应用得到已核输出 | 定义可编辑即判断发布生效 |
| 03-06-05-03 <a id="03-06-05-03"></a> | 原提交确认和删除 | 原命令、分项及已知消费者 | 核终态、引用完整性和删除条件 | 管理员取得可追溯的移除结果 | 同值现态冒充本次确认 |

## 交付与接收

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-06-data-options.md#需求与源码覆盖)。

## 验收标准

第 1091 批（03-06-05-02，本地验证）。[共享宿主](../../src/views/features/data-platform/shared/model/use-staged-design-page.ts#L48)以原场景和精确目标键控制刷新、保存及核验。[带首尾空白的路由](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L753)不装配编辑器。[原参数草稿](../../tests/runtime/page/structured-config/logic-view/staged-design-page-scope.test.ts#L210)不被近似键提交，[刷新](../../tests/runtime/page/structured-config/logic-view/staged-design-page-scope.test.ts#L228)不能单独更换文件目标。回到原键可继续处理。发布与真实服务核验另计。

2026-12-18 第 1068 批（03-06-05-01，本地验证）。[独立导航宿主](../../src/views/features/application/data-menu/ui/data-menu-dialog.vue#L74)按[原空间与唯一注册名](../../src/views/features/application/data-menu/model/data-menu-resource.ts#L10)确定模型主键。冲突保留原映射，不取字段，不提交。[首次派发](../../src/views/features/application/data-menu/model/data-menu-resource.ts#L45)核原查询与原记录，已发提交仍沿原入口核验。[六项挂载用例](../../tests/runtime/application/application-manager/data-menu-resource.test.ts#L7)覆盖唯一匹配、同名两种顺序、跨空间返回、确定前和保存过程中的同键换读。此项只验证模型来源，未核实服配置及发布后采用。

第 1062 批（03-06-05-02，节点确认）。节点追加、删除及输出标记修改须核对原设计实例、查询、行键和编辑文本。用相同内容重新查询、另一实例同键同内容两组反例检验，旧确认不得改动目标或派发保存，新确认仍可办理。[命令](../../src/platform-adapters/resources/structured-config/logic-view/node-commands.ts#L32)捕获原查询证明，[节点编辑器](../../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-node-editor.vue#L128)在异步准备来源前取出本次证明。原实现仅比文本，[同值重查](../../tests/runtime/page/structured-config/logic-view/logic-view-node-commands.test.ts#L98)与[同键跨实例](../../tests/runtime/page/structured-config/logic-view/logic-view-node-commands.test.ts#L108)两项均复现旧确认误用，修复后 12 项命令测试通过。

第 903 批（03-06-05-03，参数增删改待核）。[参数模型](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L62)要求原请求终态，[核验入口](../../src/views/features/data-platform/shared/model/use-staged-design-page.ts#L196)保留本次核验失败信息。[新增待核](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L733)时[阻止发布](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L102)。[修改后同值](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L599)和[删除后缺行](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L647)都保持原批次，切换目标受阻。用户[明确退出](../../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-design-page.vue#L211)只重读参数，保留设计及[晚到的本地编辑](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L571)。整项移除和原请求终态仍待正式服务合同。

第 902 批（03-06-05-03，目录与输出待核）。在逻辑视图实例的[目录模型](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L42)和[输出模型](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L60)要求原请求回执。[目录新增](../../tests/runtime/page/structured-config/logic-view/logic-view-list.test.ts#L142)和[输出登记](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L459)丢回执后即使回读同值也不结算或重发。[明确退出](../../src/platform-adapters/resources/structured-config/logic-view/verification.ts#L11)核对原批次、查询、行键集合及草稿，[后续编辑](../../tests/runtime/page/structured-config/logic-view/logic-view-list.test.ts#L263)阻止清理。[输出重读](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L244)保留[参数草稿](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L712)，不重写文件。原次确认仍待服务提供终态。

第 901 批（03-06-05-03，未知设计写入）。[逻辑视图文件](../../src/platform-adapters/resources/structured-config/logic-view/design-ops.ts#L39)要求原回执。[待核只读](../../src/platform-adapters/resources/repository/staged-design-file-view.ts#L100)按原上下文核对目标，不把当前值作为原请求终态。[页面](../../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-design-page.vue#L38)提示未提交输出，明确退出时[复核文件批次](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L227)并取消本次未提交输出。[同值、旧值、空文件内容、他人修改和响应解析异常](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L571)保留待核且不重发。[新编辑](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L592)阻止退出。[保留或退出后独立办理](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L149)均不冒签原请求。服务方仍须提供原请求键和终态。

第 900 批（03-06-05-03，发布期间删除或替换旧输出）。[原登记](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-edit.ts#L128)按正式键及字段值核对，区分缺失和空值，忽略返回顺序。写设计和登记输出前用[独立查询](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-edit.ts#L204)复查完整范围及操作许可。[缓存失效](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L561)时两端零写入。[文件确认后](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L533)若输出新增、消失、换键、改名或权限收窄，停止登记并保留已确认文件。输出原本无变化时仍检查。整项删除和原请求终态另待服务证据。

第 899 批（03-06-05-02，参数改名与删除）。[装配](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L132)沿用原模型[引用预检](../../src/platform-adapters/resources/structured-config/logic-view/output/parameter-rules.ts#L22)，按本视图重新核对参数原键、原名和归属，与发布共用[正式设计查询](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-inputs.ts#L92)。[已引用、读取失败、名称变更或重复](../../tests/runtime/page/structured-config/logic-view/logic-view-parameters.test.ts#L116)时零写入并保留草稿。[确认删除前才出现的引用](../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts#L620)仍拦截。[仅改测试值](../../tests/runtime/page/structured-config/logic-view/logic-view-parameters.test.ts#L131)不读取设计。服务端并发条件、外部调用方引用及独立运行仍待取证。

第 898 批（03-06-05-02，接口入参与本视图引用）。[接口节点](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-inputs.ts#L13)按正式来源核名称、数量、输入标记及可取得的类型，当前来源视图未声明类型时不推定类型。[名称引用](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-inputs.ts#L28)区分取参函数与常量，[独立参数查询](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-inputs.ts#L53)核正式归属、名称和参数键，[派发前重核](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L113)。[旧节点](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L480)、[草稿和错误名称](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L486)均零写入，[文件确认后换键](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L497)停止输出登记，[仅变测试值](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L520)保留映射。参数自身改名删除见第 899 批，下游实际调用待取证。

第 897 批（03-06-05-02，设计身份和并发替换）。[返回身份](../../src/platform-adapters/api/platform/resources/structured-config/logic-view/design-client.ts#L69)核外层声明，不借节点身份。执行器区分打开与[保存后回读](../../src/platform-adapters/resources/repository/staged-design-file-view.ts#L138)，[缺文件](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L357)保留待核且不重发。[独立查询](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L112)写设计前核原基线，登记输出前核本次正文，覆盖[已应用草稿](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L306)、[未改设计](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L317)、[并发替换](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L328)及[文件确认后替换](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L341)。读取时相符仍需服务方保证提交时条件和原请求终态。

第 896 批（03-06-05-02，单根输出与来源复核）。[输出编译](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-plan.ts#L58)拒绝两个别名同时声明主键。[来源成员](../../src/platform-adapters/data-space/model-source/model-source-reader.ts#L312)按正式行键、名称与类型核对，[来源复读](../../src/platform-adapters/resources/structured-config/logic-view/resource.ts#L92)忽略行次序。[文件及输出派发前](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L161)和[无输出变更](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L207)均复验。[文件派发前变化](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L374)保留本地草稿，[文件确认后变化](../../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L416)保留原文件，输出零写入且未完成。设计并发替换、节点参数对照、原请求终态和独立业务消费仍需接续。

第 895 批（03-06-05-01，继承统计和过滤范围）。[正式模型字段](../../packages/spark-data/src/query/formal-owner/query/query-aggregation.ts#L19)统一识别 GetGroupData 和五种简写，保留原声明。[运行查询](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L510)按实际投影确认统计，不补明细主键。[别名和分页](../../tests/runtime/data-space/formal-owner/data-space-model-alias.test.ts#L134)核只读、过滤和独立明细。[子图](../../packages/spark-data/src/query/formal-owner/query/query-graph.ts#L66)和[树查询](../../tests/runtime/data-space/formal-owner/results/data-space-view-aggregation.test.ts#L321)拒绝不支持的继承聚合。[乱序复验](../../tests/runtime/data-space/formal-owner/results/data-space-view-aggregation.test.ts#L228)核两次请求的部门范围、金额下限、分组和值函数，旧结果未覆盖新值。真实授权与完整统计值仍待服务样本复核。

第 894 批（03-06-05-01，手动过滤和空选择）。[父输入改变](../../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L84)时同步撤下旧行、总数、选择和原查询证明。关闭自动派发仍等待显式读取。[选中主键为空](../../packages/spark-data/src/strategies/dataset/dataset-link-index-delegate.ts#L73)保持空集，[可选标量策略](../../packages/spark-data/src/tests/cascade-event-filter.test.ts#L34)不扩大查询。[字典目录](../../tests/runtime/page/dictionary/dictionary-catalog.view-assembly.test.ts#L354)验证撤下选项、空选择零请求、重选后显式恢复。[父草稿](../../packages/spark-data/src/tests/crud/save-rules/save-rule-validation.test.ts#L557)重查前隐藏新增，重查后禁用，两次均拒绝直接新增。保留通用首项策略待决及实服验收。

第 893 批（03-06-05-01，Excel 父字段及本节点外键）。[空选择](../../tests/runtime/page/semi-structured/excel-import/excel-import-association.test.ts#L83)撤下候选且无扩大范围请求。[关联名称与描述](../../src/platform-adapters/resources/semi-structured/excel-import/association-fields.ts#L49)通过 [DataView 成组编辑](../../packages/spark-data/src/data-view/data-view.ts#L2103)先核整组写权限，再[一次替换编辑覆盖](../../packages/spark-data/src/strategies/editing/editing-rows-delegate.ts#L97)。[通知之前切换](../../tests/runtime/page/semi-structured/excel-import/excel-import-association.test.ts#L122)拒写，[第一条通知触发切换](../../tests/runtime/page/semi-structured/excel-import/excel-import-association.test.ts#L95)时原行已具备完整字段对，无跨域回滚或提交。[包内反例](../../packages/spark-data/src/tests/data-view/data-view-editing-checkpoint.test.ts#L294)覆盖无效成员、回到原值和监听器新输入。保留既有父键查询和首项开关，查询级联通用首项策略仍待产品与架构确认。

第 892 批（03-06-05-01，蓝图导航宿主）。[原空间和模型名查询](../../config/pages/application/project-blueprint/pagedata.json#L179)按完整集合校验，最多一行。仅[唯一模型](../../tests/runtime/application/project-blueprint/navigation-host-fields.test.ts#L57)供文本、值与父字段取候选。[同名换序和跨页](../../tests/runtime/application/project-blueprint/navigation-host-fields.test.ts#L97)、[缺少总数](../../tests/runtime/application/project-blueprint/navigation-host-fields.test.ts#L84)或[仅其他空间有同名模型](../../tests/runtime/application/project-blueprint/navigation-host-fields.test.ts#L90)均无字段请求。[已载后重查冲突](../../tests/runtime/application/project-blueprint/navigation-host-fields.test.ts#L64)保留原映射，恢复唯一后可重验。沿用当前行指针且不自动选中。通用首项策略仍待产品与架构确认，未签收正式服务结果。

2026-12-14 第 234 批（03-06-05-01，本地验证）。[选项回填](../../packages/spark-data/src/strategies/cascade/option-fill-runtime.ts#L68)逐字段复核目标及原候选来源。第一项通知触发切域时保留已写字段，停止后续回填。[字段级联](../../packages/spark-data/src/strategies/cascade/field-cascade-runtime.ts#L208)在取候选、处理返回、发布及缓存重读时核对原绑定。[跨空间反例](../../packages/spark-data/src/tests/crud/save-rules/save-rule-validation.test.ts#L343)分别使来源或目标失效，保留用户草稿。[表单消费](../../tests/runtime/data-space/metadata/chain/data-space-chain.main.test.ts#L889)验证正常保存、回读、失效后拒绝旧候选及再次刷新零派发。

第 380 代（03-06-05-01，本地验证）。[级联输入](../../packages/spark-data/src/strategies/cascade/cascade-value-binding.ts#L45)拒绝未显式选择且未由正式视图配置声明的默认首行，允许已声明 autoSelectFirst 的候选首行。[反例与正确调用](../../packages/spark-data/src/tests/cascade-event-filter.test.ts#L126)分别验证默认首行零派发和正式声明后按原生主键派发。[Excel页面消费者](../../tests/runtime/page/semi-structured/excel-import/excel-import-association.test.ts#L7)恢复通过。定向七文件 147 项及 spark-data 类型检查通过，首轮包测发现显式选中父行时旧子表查询已失效。补验先拒绝沿用旧新增权限、再按新查询新增并保留本地父草稿限制。[重载视图](../../packages/spark-data/src/data-view/data-view.ts#L2860)时默认值不升级为显式声明，[联查对照](../../tests/runtime/data-space/formal-owner/results/data-space-join-query.test.ts#L54)验证省略、明确开启和关闭三种配置，正式服务授权与完整跨页统计值待验；接收方为页面查询负责人。

对同一逻辑查询改变筛选并乱序返回。跨页汇总按服务授权口径独立核对。

## 异常与恢复

响应过期丢弃界面结果。发布状态未知只核原次，不能重发。
