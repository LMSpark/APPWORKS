# 03-01 应用登记、配置与生命周期

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#52-功能清单)

## 目标与边界

创建归属可查，每个使用范围能核实当前版本、配置和历史处置。应用定义只有一个创建宿主。运行企业、业务数据的宿主和共享范围另外确定。

## 责任与前置

**应用产品负责人** 牵头。核建设意图、登记资格及创建归属，逐项说明配置适用范围和生效时点。

上游依据取自[01-01 企业开通与登录](01-01-access.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[维度、字典及历史引用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-06)、[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-01-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-01-01) <a id="03-01-01"></a> | 应用创建与维护 | 创建意图、目标宿主、状态变更决定 | 核创建宿主后登记正式身份，按决定办理变更、启停、恢复与退役 | 各使用企业查应用状态、在办处置、共享引用和历史安排 | 未绑定意图不可作为正式应用，退役决定不能自动清空业务数据 |
| [03-01-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-01-02) <a id="03-01-02"></a> | 应用配置 | 应用、配置项、版本和适用企业 | 逐项标明所属应用、适用范围、修改内容、版本和生效条件 | 原应用查本次回执与重读结果，各适用企业从实际调用核值 | 并发冲突不静默覆盖。检查企业配置及另一应用未被连带修改 |

## 交付与接收

<a id="w-08"></a>

应用登记保存定义归属，配置按项核来源和适用企业，运行时对照启用版本。回退定义前另核业务数据处置。

交建设人员正式应用身份，交使用企业发布状态和适用配置，交运维各企业、在办与历史的影响清单。

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)。

接收与协作节点为[03-03 蓝图节点与导航](03-03-blueprint.md)、[02-02 应用使用与资源共享](02-02-app-use.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-01-01](#03-01-01) 应用创建与维护 | [FR-02-01](../../docs/architecture/appworks-functional-requirements.md#fr-02-01) 应用维护 <a id="fr-02-01"></a> | 部分 | [application-manager-form-dialog.vue 190](../../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue#L190-L200)、[application-create-main.ts 61](../../src/views/features/application/application-manager/model/application-create-main.ts#L61-L68)、[application-owner-relation.ts 33](../../src/views/features/application/application-manager/model/application-owner-relation.ts#L33) | 主记录验证创建计数、提交键和保存键，负责人和门户属后继操作 | 应用创建方核正式新增许可、主键映射、主记录成功而伴随失败、重开只补未办项 | [G-05](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记)、[G-06](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-01-02](#03-01-02) 应用配置 | 策划补充 | 部分 | [project-settings.ts 62](../../src/services/project/project-settings.ts#L62-L67)、[enterprise-config-readback.ts 123](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L123) | 能定位本地界面偏好和企业配置，尚不能证明应用共用配置与企业差异项的正式合成 | 按业务决定补作用范围、优先级及生效版本，验证未设、显式空、零和 false，禁止本地偏好冒充正式应用配置 | — |

编辑应用资料、运行地址或状态时，[原表单](../../src/views/features/application/application-manager/model/application-manager-model.ts#L771)按原应用键独立核对[实改字段](../../src/views/features/application/application-manager/model/application-edit-readback.ts#L39)的读写权和原值。未授权、计数或原键不符、原值变化、预检期间又编辑均保留草稿并拒绝派发。未改字段的写权不影响本次提交。提交后的核验只比较本次目标值，未获回执只查原次。[真实表单用例](../../tests/runtime/application/application-manager/application-edit-readback.test.ts#L76)与[类型边界](../../tests/runtime/application/application-manager/application-edit-readback.test.ts#L7)区分两个阶段。服务端并发条件和实际使用企业的生效值仍需独立核实。

## 验收标准

2026-12-19 第 1157 批（03-01-02，本地验证）。工作包 02。[目录运行地址](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L406)核目录装载时的登录范围、原查询行、正式应用键和可读地址。[旧行](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L56)同键重读、地址被改、应用键不可见或切企均拒绝。[A、B 再回 A](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L107)按触发行打开 X，旧目录不能复用，重开消费同一更新地址。仅证明目录取值和浏览器调用。实际部署映射仍待 G-20 核验。程序设当前行与立即点击交错的卡顿已由[选择与定位](05-02-interaction.md#05-02-03)第 1158 批修复。

2026-12-19 第 1156 批（03-01-01，本地验证）。工作包 02，FR-02-01。[默认库选择](../../src/views/features/application/application-manager/model/application-manager-model.ts#L418)固定原应用键、数据库类型、非引用标记和所选数据库资料，沿用原作用域及候选证明检查。[页面反例](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L399)分别在登记前及主记录确认后改变三个字段，前者零写入，后者只写主记录。更正后仅原应用取得一次默认库关系。此关系不授予使用企业业务数据权限。

2026-12-19 第 1155 批（03-01-01，本地验证）。工作包 02，FR-02-01。[导航根初始值](../../src/views/features/application/application-manager/model/application-manager-model.ts#L466)由已确认主记录和列类型生成。[派发前与回读](../../src/views/features/application/application-manager/model/application-create-companion.ts#L35)共用登记值，核原应用键、父键、入口、显示和排序。[回读异常](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L331)只重读，[草稿偏离](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L347)不写关联。[校验中改指](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L370)时，仅在[三项预检均拒绝且未派发](../../src/views/features/application/application-manager/model/application-manager-model.ts#L566)时释放原预检日志，保留草稿待更正。实服导航投影另验。

2026-12-19 第 1154 批（03-01-01，本地验证）。工作包 02，FR-02-01。[创建派发前](../../src/views/features/application/application-manager/model/application-manager-model.ts#L643)核登记标记与开关列类型。[原键回读](../../src/views/features/application/application-manager/model/application-create-main.ts#L72)核对五个标记和开关、实际登记的图标与小程序地址和图片引用。缺项、字段不可见或值不同不写关联。[回读与恢复](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L281)确认主记录只写一次，重新核实后关联各办一次。[提交前反例](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L315)保留原草稿并阻止写入。实服字段合同及图片实际使用另验。

2026-12-19 第 1153 批（03-01-01，本地验证）。工作包 02，FR-02-01。[应用维护](../../src/views/features/application/application-manager/model/application-manager-model.ts#L780)派发前固定本次编辑及待保存字段，[独立回读](../../src/views/features/application/application-manager/model/application-edit-readback.ts#L63)核唯一原键、字段可读性和值。原回执和资料未核实前不设置门户。[单字段](../../tests/runtime/application/application-manager/application-edit-readback.test.ts#L14)验证名称、简称、描述、三个开关、图标及小程序地址与图片引用，[联改](../../tests/runtime/application/application-manager/application-edit-readback.test.ts#L42)区分漏项与清空、数字零与布尔值，核隐藏字段。实际文件上传和实服门户落点另验。

2026-12-19 第 1152 批（03-01-01，本地验证）。工作包 02，FR-02-01。[原状态和地址](../../src/views/features/application/application-manager/model/application-manager-model.ts#L607)先核验再提示未提交的后来编辑。[负责人续办](../../src/views/features/application/application-manager/model/application-save-recovery.ts#L10)只认原批次唯一待办的负责人视图和原键，[派发前](../../src/views/features/application/application-manager/model/application-manager-model.ts#L777)复核原次及草稿。[保存窗口](../../tests/runtime/application/application-manager/application-status-readback.test.ts#L55)验证后改地址、负责人失败和新地址未填完，分别确认原状态、补办负责人和明确再次保存的地址，各自只写一次。跨会话续办仍需实服证明。

2026-12-19 第 1151 批（03-01-01，本地验证）。工作包 02，FR-02-01。[编辑应用](../../src/views/features/application/application-manager/model/application-manager-model.ts#L780)捕获状态、运行地址中本次实际修改的字段，按当前批次核唯一分项。[原键独立查询](../../src/views/features/application/application-manager/model/application-manager-model.ts#L484)确认值及字段读权，失败后[弹窗](../../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue#L71)只核验原次。[状态回归](../../tests/runtime/application/application-manager/application-status-readback.test.ts)覆盖停用、字段隐藏、联改地址、结果未知及回执缺项。各企业实际启停效果另验。

2026-12-19 第 1150 批（03-01-01，本地验证）。工作包 02，FR-02-01。[登记前检查](../../src/views/features/application/application-manager/model/application-manager-model.ts#L254)沿用负责人核验，补齐主记录、默认数据库及导航根的查询完整性与占用检查。[新增页面](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L250)逐项验证有记录、缺总数均无新增草稿和写入，重新查询完整且无冲突才允许登记。服务端并发唯一性仍需独立验证。

2026-12-19 第 1149 批（03-01-01，本地验证）。工作包 02，FR-02-01。[补办开通关联](../../src/views/features/application/application-manager/model/application-manager-model.ts#L627)前重新按原应用键回读，核对原登记内容和归属。[页面反例](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L215)覆盖首次关联失败后以及单独核验后创建企业、创建人或状态改变。两次均停止写入，恢复后主记录仍只有一次新增，默认数据库、负责人和导航根各办一次。实服需验证原键和关联结果。

2026-12-18 第 1067 批（03-01-01，本地验证）。应用创建在[主记录回执后](../../src/views/features/application/application-manager/model/application-create-main.ts#L72)按原键核对名称、简称、备注与状态码的原文本。回读不符时停止依附登记，只允许重读原记录，核实后再继续办理。导航标题沿用原显示规则。[创建前及提交前](../../src/views/features/application/application-manager/model/application-manager-model.ts#L92)按当前企业主键与人员归属核验。[挂载用例](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L156)含五种回读差异、两次企业身份冲突和正文一致的正常创建。可选备注缺省或 null 沿用空串语义。

第七百七十五批（03-01-02）。[地址保存](../../src/views/features/application/application-manager/model/application-manager-model.ts#L780)和[原次核验](../../src/views/features/application/application-manager/model/application-manager-model.ts#L722)核原应用、批次、视图与唯一更新分项。已结算回执[重复或混入新增、删除](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L32)时，提示关闭后重新核对，同窗再保存不重发、不继续租户门户。仅覆盖登记地址，应用配置版本和适用企业差异的正式合成仍待合同。

第七百七十四批（03-01-01）。创建时[规范化站点地址](../../src/views/features/application/application-manager/model/application-manager-model.ts#L455)后提交，[主记录回读](../../src/views/features/application/application-manager/model/application-create-main.ts#L47)逐字核对已提交路径。[首尾空格反例](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L753)均仅写主记录。原键重新核验一致后不重建主记录，由经办人继续保存负责人、默认库及导航根各一次。应用发布、使用企业启用与在服路由仍须独立验证。

2026-12-15 第 577 批（03-01-02，本地）。[运行地址](../../src/views/features/application/application-manager/model/application-manager-model.ts#L452)只校验新增或本次修改项，已有地址允许显式空串清除。[非文本、空白及首尾空格](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L6)分别核零提交、保留编辑和按规范化路径提交，另一应用不变。[回读缺总数](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L398)不得继续修改企业默认应用，恢复后只补读。此项限应用登记的 WebUrl，共用配置及差异项的优先级、版本、适用企业和生效时点仍待业务方确认及服务方提供合同。

2026-12-15 第 576 批（03-01-01，本地）。[原提交恢复](../../src/views/features/application/application-manager/model/application-manager-model.ts#L703)只按原批次发起核验，接纳前[比对原始、返回和当前日志](../../src/views/features/application/application-manager/model/application-save-recovery.ts#L19)的分项来源、视图及原键，并核返回结算状态和确认数。[错批次、错主键、少分项](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L51)不接纳，下一次仍核原请求。[缺批次](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L78)不调用保存，恢复批次后仅核验原主记录。未取得服务方原次终态时继续待核验。

2026-12-15 第 575 批（03-01-01，本地）。[开通关联回执](../../src/views/features/application/application-manager/model/application-create-companion.ts#L89)按视图分别核对唯一原键、已结算数量、操作种类和正式键映射。[负责人](../../src/views/features/application/application-manager/model/application-manager-model.ts#L531)新增与变更分别核对，默认数据库允许正式键映射，导航根保留原键。[三项反例](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L26)分别在新增回执混入删除，均不得以回读相同认领成功，再次核验不重复提交。缺原次正式回执仍待服务方补证。

2026-12-15 第 574 批（03-01-01，本地）。[主记录第一阶段](../../src/views/features/application/application-manager/model/application-create-main.ts#L59)仅接纳唯一已结算的原应用新增分项，核原视图、原键、确认数和正式键映射。混入更新、删除或失败明细时停止后继办理。[重复回执与混入删除](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L5)改前均误发默认数据库、负责人及导航根，改后均只登记主记录一次，再点保存也不重发。实服原次终态及重开补办仍待验。

2026-12-15 第 504 批（03-01-01，本地）。[应用管理场景](../../config/pages/application/application-manager/pagedata.json#L5)的主表、数据库关联、负责人及导航表要求原请求终态，状态字典沿用只读配置。模拟丢回执后，[负责人](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L341)及[运行地址](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L468)不进入后继办理，[两阶段创建](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L849)保留后续草稿，不补发。[关联删除](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1062)与[主记录删除](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1104)缺原次终态时不放行结束；[主记录明确拒绝](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1120)允许结束部分办理，保护新草稿。原请求终态查询仍需服务方提供并实证。

2026-12-14 第 306 批（03-01-02，本地验证）。[应用壳](../../src/App.vue#L254)用会话企业 ID 与应用 ID 隔离布局、主题和配色，平台另分范围，不从旧的应用单键迁移无归属偏好。[两企业同名联测](../../tests/app/services/project/application-switch.test.ts#L241)核 A、B、重开 A 的布局与切换后迟到写入。此项只覆盖本机外观。企业 ent_config.defaultApplicationId 仅提供登录落点，应用登记状态也不能充当启用版本。

2026-12-14 第 305 批（03-01-01，本地验证）。[创建检查](../../src/views/features/application/application-manager/model/application-manager-model.ts#L240)复用[宿主登录代次](../../src/platform-adapters/api/platform/lowcode-session-store.ts#L127)。[主表回读期间](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L693)同身份重新登录后旧记录禁止继续写入；关闭原页面释放数据集，迟到结果不触发依附提交。

2026-12-14 第 304 批（03-01-01，本地验证）。[创建会话](../../src/views/features/application/application-manager/model/application-manager-model.ts#L241)在查询返回、暂存、提交和主记录核验时检查原创建人及企业。[三项切换](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L714)验证查询中换企业不留新增草稿，提交前换人及切回不写，主表回读时换企业不再提交依附项。已派发的原交易仍按原键结算。

2026-12-14 第 303 批（03-01-01，本地验证）。[主记录回读](../../src/views/features/application/application-manager/model/application-create-main.ts#L91)按原提交核创建人、创建企业、状态和导航输入。[四项差异](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L749)分别阻止负责人、默认数据库与导航根写入，只读重核通过后再单独保存依附记录。登记状态不证明任一使用企业已启用该版本。

建设人按原登记取得正式应用。两家企业分别核版本、配置与可用性，按实际改变的定义说明旧记录、共享引用和在办事项怎样接续。

### 配置变更由谁复验

以 A、B 各自使用 X，A 另用 Y 为对照。核[配置来源](../../docs/architecture/appworks-project-planning/appworks-business-dataflow-design.md#41-各自维护逐项判定)及版本、适用人群与开始生效的时点，再按下表验证。每笔同时记录原次依据、独立重读和页面实收值。

| 实际改项 | 应当核对 | 不应发生 |
| --- | --- | --- |
| A 的企业配置 | A 的 X、Y 中确实消费该项的入口或页面 | B 的企业配置被改，默认应用替代本人许可 |
| X 的共同配置 | A、B 对 X 的适用范围分别重开，允许两边按同一正式来源生效 | 把共同配置认成跨企串用，或让 Y 采用 X 的规则 |
| 仅对 B 生效的 X 配置 | 只有已确认存在这种配置项时才验 B 的 X、旧调用和新调用 | 默认让 B 覆盖共同配置，或连带改变 A 的 X 和 Y |

同项多源有效却无裁决规则时报告冲突。分别试缺项、读取失败、有效空值、并发同值写入与切企迟到。只暂停依赖未决配置的功能。

验收依据见[配置生效](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-03)、[应用生命周期](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-07)。

## 异常与恢复

分别模拟启停、恢复、切版本和退役。无历史处置决定时保留原记录与引用，不擅自迁移或删除。发布方确认新旧语义、迁移决定与实际结果。恢复后按企业重验已开和新开页面。

2027-01-01 第 314 代本次工作令复核。应用创建与维护沿[应用记录编排](../../src/views/features/application/application-manager/model/application-manager-model.ts#L696)、[主记录回执](../../src/views/features/application/application-manager/model/application-create-main.ts#L53)及[应用管理回归](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L5)复核正常、拒绝、原次恢复和后来编辑隔离；应用配置沿[企业默认应用](../../src/services/tenant/enterprise-landing.ts#L38)与[本机偏好](../../src/services/project/project-settings.ts#L11)区分企业配置和本机外观。初查的两次定向 Vitest 均只输出启动信息和配置警告，约 123 秒超时，未取得测试计数，因此本批不将工程状态标为已验。接收方为建设人员、各使用企业及运维；正式应用版本、企业启用、服务回执和下游消费仍待责任方独立回读。应用配置恢复首项是服务及部署责任方提供正式配置来源、接口登记、适用企业与版本及可重读样本，在此前不新增孤立适配器或把企业配置、本机偏好冒充应用配置。
