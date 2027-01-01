# 01-02-01 平台管理应用与租户绑定

[01-02 平台管理与应用授权](01-02-governance.md) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-02-01)

## 目标与边界

指定租户内的获准人员能按管理目标办理受托事项。登记特殊管理应用的创建归属、指定运行租户、本人及目标关系。

## 责任与前置

**平台治理负责人** 牵头。分别取得管理应用的创建宿主、正式版本、指定运行租户和每个目标的依据。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-02-01-01 <a id="01-02-01-01"></a> | 绑定管理应用 | 应用创建归属、运行租户、版本 | 维护正式绑定并按原应用与租户读回 | 宿主按绑定装载管理应用 | 用管理目标替换运行租户 |
| 01-02-01-02 <a id="01-02-01-02"></a> | 核初始委派 | 正式平台应用清单、领码科技稳定租户身份 | 部署方逐应用核建立和回读，重跑检查已有记录 | 受托范围有逐应用凭据 | 覆盖异主、重复建立或复活已解除关系 |
| 01-02-01-03 <a id="01-02-01-03"></a> | 维护管理关系 | 原委派、转移或解除条件 | 从唯一入口核人、原状态和新范围，提交后复查两端 | 原受托方与接收方分别查可办范围 | 转移同时改变所有权或授予数据使用权 |
| 01-02-01-04 <a id="01-02-01-04"></a> | 办理和切换目标 | 本人正式入口、目标关系、目标数据宿主 | 逐目标解析视图与许可，换目标释放旧操作入口 | 管理人员只操作当前目标，已发结果仍归原目标 | 按租户成员或菜单放行 |

## 交付与接收

实现分工见[01-02-03 平台管理应用项目](01-02-03-management.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。[02-03 内部事务与受托管理](02-03-administration.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-02-governance.md#需求与源码覆盖)。

### 2026-12-31 独立路径拒绝反例交接

平台治理负责人主责，接收方为原受托方、关系接收方、当前目标办理人员及组合宿主。本批只核可独立办理的本人入口、目标隔离和拒绝反例，不启用正式委派维护或受托目标切换。现有企业目标入口以当前查询视图的企业原键锁定目标，在同键冲突、视图换绑、异步切换和应用目录根不属于原应用时拒绝继续读取或提交；已发结果仍按原关系回读。[入口实现](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L116) [拒绝反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L148)

初轮工程夹具 2 个文件共 69 项通过，未覆盖查询条件同步变化。未验证正式绑定、创建归属、运行租户、逐应用委派、本人受托入口、目标数据宿主、正式回执及独立业务接收；取得正式绑定、逐应用委派、本人入口和目标资源引用后，再按 A 到 B 复验。[治理合同](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-02) [应用入口拒绝](../../tests/runtime/auth-nav/navigation/management-application-binding.test.ts#L52)

[打开配置](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L190)时，每次设置查询条件前后分别核对列表原行、办理意图、配置及候选视图。首个视图开始读取后如发生换绑、同键冲突或企业变化，后续候选不再派发。选择默认应用时，[原窗口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L182)复核草稿和选择，[资格视图](../../src/views/features/application/enterprise-regist-manager/model/enterprise-default-candidate.ts#L51)按原企业、应用和停用条件复核。拒绝时保留原企业未交草稿，不向新目标写入。两处分别验证[配置读取](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L419)及[资格查询](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L468)，详见[同令回执](../data-space-retirement-ledger.md#appworks-01-02-01-03-20261231)。

## 验收标准

同一运行租户换人，再由同一人从目标 A 切到 B。核实际目标资源、直达拒绝与 A 在途回执。另验只有内部事务许可的人员。

### 现有入口与受托验收的边界

2026-12-16 第 747 批。01-02-01-01 至 03 尚缺正式绑定、部署初始委派与后续关系变更依据。服务方须按原应用、运行租户和版本提供绑定及转移、解除前后的双方回读，部署方另提供逐应用初始委派结果。未取得前不启用相应受托能力。

01-02-01-04 先核现有[企业目标入口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L124)。当同一企业键出现两行且简称不同，[配置及应用授权](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L148)均不发目标查询。若打开后出现冲突，保存配置、授权及撤销均不提交。只约束尚未发出的操作，已发结果仍按原次核验。该检查不能证明管理应用已绑定。

2026-12-13 第八十八批核对。[页面登记](../../config/navigation/vue-pages.json#L205-L209)中仅企业审核页声明 platform。[企业配置](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L173-L212)把所选企业键交给配置和应用候选两个视图，核对原实例、目标及配置行。[迟到候选用例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L326)验证后选企业仍生效。这里的企业键只证明查询目标，不能据此认定运行租户、创建归属或数据宿主。

恢复 01-02-01-01、04 时，服务方需提供同一管理应用及正式版本的绑定回读、本人入口和两项目标各自的正式资源引用。先固定创建归属与运行租户，再按 A → B 切换并逐次核对引用及回执。若只拿到企业列表、候选应用或菜单，受托入口继续待验。01-02-01-02 另向部署方核逐应用初始委派。

第八十九批补验[同一企业重复打开配置](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L980)。第二次已读到应用候选后，第一次才返回空集或报错。检查第二次的查询凭据仍有效、候选行保留、无旧错误和保存。仅覆盖企业审核页的本地查询次序。

## 异常与恢复

委派缺证只停相应受托事项。来源有冲突时由部署方核对存量，禁止开页补写。

### 2026-12-30 工作令 01-02-01-01 · 管理应用及部署委派

本令覆盖 01-02-01-01 和 01-02-01-02。平台治理负责人会同组合宿主复核已有应用选择链，部署方提供逐应用委派。取得正式绑定和部署回读前，不装配受托管理入口。

**实施与验证**　从正式目录按应用原键经命名视图取得单项，再读取该应用的唯一导航根。仅替换外部元数据与传输响应，验证目录企业键不替换登录租户、系统应用标志不绕过宿主拒绝、异应用导航根不提交，以及异步复核期间切租户后旧结果不得生效。[本次 5 项受控测试及补证条件](../data-space-retirement-ledger.md#appworks-01-02-01-01-20261230)只核现有宿主的应用选择条件。正式绑定、逐应用委派以及独立业务接收均待外部证据，未启用受托入口。
