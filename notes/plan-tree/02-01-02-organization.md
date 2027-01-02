# 02-01-02 组织、岗位与人员

[02-01 企业配置与组织人员](02-01-organization.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-01-02)

## 目标与边界

分别核人员身份、组织、岗位、任职及有效状态后变更。获准的工单分派页按正式人员引用列可选承办人。

## 责任与前置

**企业组织管理员** 牵头。机构、岗位、人员和任职分别有正式身份、企业归属与有效期间。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 02-01-02-01 <a id="02-01-02-01"></a> | 主数据和任职 | 组织范围、人员键、岗位与生效期 | 维护原记录及任职关系，核真实保存范围 | 企业目录独立查到该次变更 | 同名顶替或任职失效后仍可新增 |
| 02-01-02-02 <a id="02-01-02-02"></a> | 人员引用与跨应用选择 | 应用范围、用途与获准候选 | 按正式键核候选有效性并仅保存引用 | 业务应用获得本次可用人员 | 复制人员资料或继承来源应用权限 |

## 交付与接收

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](02-01-organization.md#需求与源码覆盖)。

## 验收标准

2027-01-02（02-01-02-01，本地）。人员管理[默认列表](../../src/views/features/organization/user-management/ui/tool/rule.json#L9)和[按机构任职列表](../../src/views/features/organization/user-management/ui/department-appointment-scope.vue#L174)补上岗位引用键，[默认视图](../../config/pages/organization/organization-structure/pagedata.json#L65)与[按机构视图](../../config/pages/organization/organization-structure/pagedata.json#L75)同步投影 `JobID`。[同人同机构同名岗位](../../tests/runtime/organization/user-management/user-management-page.test.ts#L214)改前两行只显示同一岗位名称，改后两份列表都显示 `JOB-X` 与 `JOB-Y`。状态记外部：企业隔离、工单承办资格和历史映射仍待外部样本。任职生效期在参考表中不存在，不发明日期规则。

2027-01-02（02-01-02-01，外部复核）。参考任职表列为 `row_id`、`UserID`、`DepID`、`JobID`、`JobName`、`IsWork` 等，没有生效期列。任职实体把 `IsWork` 注释为是否主持工作，不能当作停用标志。登录 `State==1` 是账号审核，不是任职停用。人员管理默认视图和按机构视图未投影 `JobID`；内核会补查主键，但列表仍只显示岗位名称，同名岗位无法按正式引用区分。主档页已按岗位引用键区分同名岗位。该项恢复为待办，先补人员管理列表的岗位引用投影。企业隔离、工单承办资格和历史映射仍待外部样本。

2027-01-02（02-01-02-01、02-01-02-02，本地复核）。任职按原键和人员、部门、岗位编号回读，机构换档拒查，负责人选择与关系归属、人员反查的现有反例全部通过，未发现可复现缺陷，未改代码。证据见[本次记录](../data-space-retirement-ledger.md#appworks-order-02-01-02-01-20270102)。状态记外部：企业隔离、任职有效期与停用、承办资格、跨企业引用撤销、历史映射和并发仍待实服验证。

2026-12-19 第 1142 批（02-01-02-02，本地验证）。工作包 02、17，FR-17-02、G-07。[应用负责人](../../src/views/features/application/application-manager/model/application-owner-candidates.ts#L62)按[人员原引用单独核验](../../src/views/features/application/application-manager/model/application-owner-candidates.ts#L103)，分页候选仍可按姓名搜索。选择、保存前和已写回读均拒绝给唯一性查询附加筛选。[同引用两档案](../../tests/runtime/application/application-manager/application-owner-selection.test.ts#L121)在收窄时不派发核验查询，未提交零写，已写恢复范围后仍拒绝重复引用，恢复唯一后只补读。跨企业正式来源、停用与撤销、历史映射仍待实服核对。

2026-12-19 第 1141 批（02-01-02-01，本地验证）。工作包 17，FR-17-01。[下拉和树选择](../../src/views/features/organization/user-management/ui/department-appointment-scope.vue#L70)保留选中时的机构编号与档案键，[任职查询前](../../src/views/features/organization/user-management/ui/department-appointment-scope.vue#L124)重新核对唯一候选。同编号换档时清除选择，不沿旧选择查人。[首次查询和已查后换档](../../tests/runtime/organization/user-management/user-management-page.test.ts#L566)均无新增任职请求，重选另一机构后只新增一次，零写入。企业隔离、任职有效期和承办资格仍待实服验证。

第 1094 批（02-01-02-01，本地验证）。[原机构候选](../../src/views/features/organization/user-management/ui/read-department-scope.ts#L21)按登记范围核完整性和唯一可读档案键。[逐层读取](../../src/views/features/organization/user-management/ui/read-department-scope.ts#L61)要求下级编号与候选档案吻合。[跨分支同号、同号换档、编号带空格、候选不全或另加筛选](../../tests/runtime/organization/user-management/user-management-page.test.ts#L519)均停止派发任职查询。[下级查询额外收窄](../../tests/runtime/organization/user-management/user-management-page.test.ts#L545)时不展示局部名单，恢复后重查可见分支和末级人员。实际任职有效期、跨企业隔离与工单承办资格仍待实服证明。

第 1086 批（关系分页，本地验证）。[关系页](../../tests/runtime/organization/master-directory/master-data-relationship-page.test.ts#L17)有正式总数时逐页核条数，显式下一页状态不得与之冲突。未报告总数的投影必须确认下一页状态，超页幅或短页仍称有后续时拒收，已确认越界空页可恢复。

2026-12-16 第 767 批（02-01-02-02）。[负责人关系草稿](../../src/views/features/application/application-manager/model/application-owner-relation.ts#L44)及原关系共用[正式视图范围](../../src/views/features/application/application-manager/model/application-owner-relation.ts#L92)核对 RoleIdField 与 CategoryID。两字段描述关系类型和分类，不能据此推导当前人的权限。[新增和编辑四项反例](../../tests/runtime/application/application-manager/application-owner-selection.test.ts#L96)替换其中一项时全程零写入，恢复原值后只提交一次负责人关系。仍需分别核实跨应用候选资格、任职停用后新选择和历史解释。

2026-12-16 第 766 批（02-01-02-01）。[部门与岗位入口](../../src/views/features/organization/master-directory/ui/department-related-register.vue#L60)和[人员入口](../../src/views/features/organization/master-directory/ui/personnel-appointment-register.vue#L46)用标准只读字段展示本次可见的岗位引用键。[同人同机构同名岗位](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L722)按不同岗位引用区分，只按原任职键写一次职责，另一笔不变。模拟服务记录换序后从另一入口重开核对原职责。[岗位键隐藏](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L687)时不显示原值，不开详情。[三类列表缺总数](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L842)由数据层拒绝，保留原档案，按原条件重查。正式任职生效期、停用及工单候选仍须另验。

2026-12-15 第 567 批（02-01-02-02，本地）。[负责人关系](../../src/views/features/application/application-manager/model/application-owner-relation.ts#L38)按当前应用核对 EntityPKValue 和 sysId，新增必须同指原应用，历史关系允许空 sysId。[首次创建和补办](../../tests/runtime/application/application-manager/application-owner-selection.test.ts#L39)错绑停止派发，已写后缺失或错绑只补读，恢复后应用和负责人各写一次。[历史关系](../../tests/runtime/application/application-manager/application-owner-selection.test.ts#L79)明确跨应用时不打开编辑。未验实服跨应用授权及撤销。

2026-12-15 第 566 批（02-01-02-02，本地）。[负责人选择](../../src/views/features/application/application-manager/ui/application-reference-dialog.vue#L30)按字段权限显示姓名和人员编号。[保存前](../../src/views/features/application/application-manager/model/application-manager-model.ts#L491)核对人工选定的原编号，保留原档案 ID 校验。[同名替换与隐藏编号](../../tests/runtime/application/application-manager/application-owner-selection.test.ts#L6)均不写入，明确重选后仅按原关系键保存人员编号。正式跨应用范围、撤销及任职有效性仍待服务方取证。

2026-12-15 第 565 批（02-01-02-01，本地）。[独立岗位](../../src/views/features/organization/job-management/ui/hr-job-master-page.vue#L84)按档案 ID 与机构级别定位，另核原列表可读的文本 JobCode。[换号与隐藏编号](../../tests/runtime/organization/master-directory/hr-master-directory-maintenance.test.ts#L446)分别验证详情拒绝、保存后只补读、其他获准字段仍可维护。JobCode 可重复，不能充当任职 JobID。[主档](../../config/pages/organization/hr-job-master/pagedata.json#L21)与[部门岗位](../../config/pages/organization/hr-department-master/pagedata.json#L70)登记的模型 ID 不同。夹具按同名共享记录，只能验证展示，须由服务方给出两模型正式映射，按原岗位独立核对任职引用及停用后历史记录。

2026-12-15 第 564 批（02-01-02-01，本地）。部门主档按原行键及可读 DepID 核对，[排序保存后换号](../../tests/runtime/organization/master-directory/hr-master-directory-maintenance.test.ts#L253)保留待核，恢复后只补读。部门入口的[适用岗位列表](../../config/pages/organization/hr-department-master/pagedata.json#L85)同时读取 ID 和 rowid，详情沿原级别、机构范围核对可读的原岗位引用。[同 ID 换引用](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L1382)不进入任职查询。编号隐藏时保留获准主档展示，任职入口另核详情权限。未验独立岗位主档及在服任职关系。

2026-12-15 第 563 批（02-01-02-01，本地）。[人员主档](../../src/views/features/organization/master-directory/ui/personnel-master-page.vue#L9)启用[原业务编号核对](../../src/views/features/organization/master-directory/ui/hr-master-directory.vue#L95)。按 ID 读取档案，另核原列表可读的人员编号 rowid，不以姓名判等。编号隐藏或无效时停止打开。保持档案键和姓名不变，[替换编号](../../tests/runtime/organization/master-directory/hr-master-directory-maintenance.test.ts#L150)时首次详情不展示地址、不开放编辑；保存后换号保留待核，恢复原编号后只补读，独立重开核原档案，全程写一次。尚未核实服并发及任职有效期。

2026-12-14 第 353 批（02-01-02-02，本地验证）。[负责人关系回读](../../src/views/features/application/application-manager/model/application-manager-model.ts#L568)按原关系键、应用及人员编号核对，再经正式人员视图复核保存时的档案 ID。仅提交人员编号，原档案键限本次核验。[同名改指、姓名不可见和回执丢失](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L282)不误报成功，恢复后只补读，累计一次写入。跨应用正式授权及撤销仍待实服验证。

2026-12-14 第 352 批（02-01-02-01，本地验证）。[任职身份](../../src/views/features/organization/master-directory/ui/hr-record-maintenance.ts#L25)由原行键及人员、部门、岗位正式编号共同核对。[场景](../../config/pages/organization/hr-department-master/pagedata.json#L120)补齐列表和详情的原编号投影，部门列表仍可跨岗。人员、部门、岗位入口沿原查询检查详情与回读。[同名换人、换部门或换岗](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L658)不得核对成功，恢复原关系后只补读。关键字段隐藏时保留可见列表，不发详情查询。[撤销部门入口](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L702)后关闭任职编辑，保留原人员档案，旧按钮零提交。未核实服并发及有效期。

2026-12-13 第五十九批（FR-17-01，1 批）核组织档案清空文本后的回读。缺失提交字段须保留待核，恢复明确空值后只补读，独立重开验证，累计一次提交。[岗位职责反例](../../tests/runtime/organization/master-directory/hr-master-directory-maintenance.test.ts#L446)改前误关窗口，改后保留核验并通过重开检查。

2026-12-13 第八批（FR-17-02，DX-05，1 批）复核报表和监控的人员反查。核正式主键与业务引用分离、原值到显示姓名的对应。错误主键不得用于取名，保留业务列表，无业务写入。[报表反查用例](../../tests/runtime/application/report/report-creator-lookup.test.ts#L92)复现错误主键仍取名、文本与数字同号串名。改后拒绝错误模型，报表目录、版本及监控按未拆分原值匹配人员。历史映射仍由服务方确认。

2026-12-13 第七批（第 17 包，FR-17-02，1 批）核应用负责人从候选到保存的正式人员 ID。原 rowid 和姓名不变但 ID 改指时，选择或保存均应被拒绝，保留原编辑且零提交。验证重新选择及正常关系回读。[负责人选择用例](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L83)改前两处均失败。改后重复保存仍阻断，重新选择新人员后仅提交一次关系，正常分页选择可独立重开。跨应用来源及撤销仍按 G-07 验收。

2026-12-13 第六批（第 17 包，FR-17-01，1 批）核岗位任职的原人员。范围含岗位任职列表与详情投影、原查询校验及回读测试。同名换人不得核对成功，原人恢复后只补读，整个过程仅提交一次。[岗位任职用例](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L338)覆盖详情前换人零提交、保存后换人拒绝确认、恢复原人员后补读和重开。服务端并发条件仍待验。

同名人员分属不同企业，修改一人任职后从获准应用重新选人并复查旧单据。

## 异常与恢复

撤销后禁止新增选用，历史业务按原任职和当时版本解释。
