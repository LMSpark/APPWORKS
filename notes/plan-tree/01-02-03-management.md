# 01-02-03 平台管理应用项目

[01-02 平台管理与应用授权](01-02-governance.md) · 应用项目 · [运行关系与委派](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-02)

## 目标与边界

分别核绑定、受托关系、本人和目标数据宿主。将委派当成本人许可，或按管理目标切换运行租户。

## 责任与前置

**平台治理负责人** 牵头。准备特殊应用身份、绑定租户、本人入口与管理目标。按获准应用范围交付，建设、发布、启用和实际使用分别取证。

运行与建设时使用[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-02-03-01 <a id="01-02-03-01"></a> | 明确平台管理应用合同 | 特殊应用身份、绑定租户、本人入口与管理目标 | 分别核绑定、受托关系、本人和目标数据宿主 | 指定租户的获准人员在原目标范围办理 | 将委派当成本人许可，或按管理目标切换运行租户 |
| 01-02-03-02 <a id="01-02-03-02"></a> | 配置特殊管理应用 | 运行租户、管理目标关系、本人入口与业务范围 | 配置管理节点及页面，按管理目标重新取得正式数据来源 | 受托方按本人入口核范围，内部事务独立执行 | 切换后仍用原目标资源，或受托部署缺证导致独立的内部事务不可用 |
| 01-02-03-03 <a id="01-02-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 同租户换人再固定人员换目标，独立走一次内部事务 | 两类入口与回读互不串用，适用委派有逐应用部署回读 | 仅凭成员身份或历史委派允许管理 |

## 交付与接收

实现分工见[运行关系与委派](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-02)。管理应用和企业内部事务的入口、视图与在途结果分别保留。

指定租户的获准人员在原目标范围办理。由[02-03 内部事务与受托管理](02-03-administration.md)复验。

## 验收标准

2026-12-16 第 752 批（01-02-03-01 至 03，合同与接收核对）。[平台菜单投影](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1012)只核对登记路径，未带项目身份。[内部与受管配置交叉办理](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L90)证明夹具内两个目标分别读写。以下正式验收仍待取证。

1. 平台目录提供特殊管理应用的原应用键、创建宿主和正式版本。治理服务按该应用与指定运行租户回读当前绑定。部署方按[逐应用初始委派](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-03)核原次回执，另查当前受托关系。初始回执与当前关系不一致时须核转移或解除历史，不以重跑覆盖。
2. 受托方固定运行租户、版本和有效目标，分别以四种本人入口结果复验。仅内部时只办本企业事务，仅受托时只办受托目标，两者均有时分别取视图与回执，两者皆无时两个入口及直达均拒绝。个人入口还须结合当次查询许可，换人后重新读取。
3. 固定同一办理人，从目标甲切到乙。应用创建归属、版本、运行租户保持不变，乙按本次正式引用取得数据宿主和资源。甲的旧操作失效，迟到回执仅按甲的原请求与原对象核验。撤销乙的目标关系后，在已开实例下次访问和独立重开时均核拒绝，再确认甲与内部事务按各自有效关系可办。

2026-12-15 第 484 批（01-02-03-03，本地）。[资格视图解析](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L154)在更换默认应用时核对本次场景登记和独立资格视图，首次派发前复核。[错绑恢复](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L64)验证不改写原列表、不发请求，恢复后原草稿仅保存一次。

2026-12-15 第 483 批（01-02-03-03，本地）。[受管目标](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L165)在设置查询条件前、读取后及首次保存前核对配置和自有应用候选的场景与视图实例。[四项反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts)覆盖误用内部配置、误用资格视图、读取期间和打开后换绑。

2026-12-14 第 264 批（01-02-03-03，本地分域验证）。[内部默认应用](../../src/services/tenant/enterprise-landing.ts#L63)只使用 tenantEnterprise，错绑平台 currentEnterprise 时不改写上下文、不发请求。登录落点确认及停用前[重查](../../src/services/tenant/enterprise-landing.ts#L119)核对原企业键。[错绑](../../tests/app/services/project/enterprise-landing.test.ts#L158)及[查询目标变化](../../tests/app/services/project/enterprise-landing.test.ts#L693)三项反例验证停止读取，恢复原企业后可重新查证。该结果不证明平台委派和个人入口。

两类入口与回读互不串用，适用委派有逐应用部署回读。保留本次输入、实际版本、作用范围和接收人核验记录。首次委派按完整平台应用清单逐项回读领码科技的稳定租户身份，重跑不得覆盖已转移或解除的关系。

## 异常与恢复

仅阻断有缺口的管理事项，恢复后按现行关系复验。平台治理负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
