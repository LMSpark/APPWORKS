# 01-01-02 人员认证与会话

[01-01 企业开通与登录](01-01-access.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-01-02)

## 目标与边界

从公共入口登录，恢复时重新确认人、企业及会话效力。企业工作区取得经认证的本人和当前企业，退出后释放旧上下文。

## 责任与前置

**认证服务负责人** 牵头。注册意图、原账号与当前企业须能独立识别。会话恢复必须重新确认登录主体。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-02-01 <a id="01-01-02-01"></a> | 注册、登录与恢复 | 注册资料、原请求及有效凭证 | 区分注册受理、正式开通和登录状态 | 本人从冷会话取得正确企业入口 | 用同账号登录成功证明原注册 |
| 01-01-02-02 <a id="01-01-02-02"></a> | 传输与身份隔离 | 认证会话、目录或目标应用 | 核请求范围与身份代次，切换时废止旧结果 | 目录及应用只接收本域响应 | 无应用目录自动携带业务应用身份 |

## 交付与接收

实现分工见[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。[02-01 企业配置与组织人员](02-01-organization.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-01-access.md#需求与源码覆盖)。

## 验收标准

2026-12-31 注册简称与发码主体纠偏。后端全景《企业开通》《企业固定值》及参考实现确认，企业英文简称 `ShortName` 是企业登录标识。企业行键用于关联，中文简称用于显示。[新建表单](../../config/pages/platform/login/pagedata.json)保留原有 3 至 32 位限制，取入驻和后续登录均允许的英文字母，保留名和唯一性由服务核定。已有企业仍按原简称登录。核对申请 `domainKey` 到 `ent.ShortName` 和后续 `entName`，与账号注册的加入企业分开。

用户确认入驻发码企业由服务端解析，客户端不配置主企业。参考 `MessageController.sendCodePublic` 仅在已有受信渠道时能够使用渠道企业，普通匿名请求没有此项保证。`SseMessageServiceImpl` 先核主企业再处理空值，`EntServiceImpl.addEnterprise` 用主企业验码。[发码适配器](../../src/platform-adapters/api/platform/lowcode-platform-api.ts)在发出入驻请求前停止，提示联系平台管理员。[本次验收](../data-space-retirement-ledger.md#appworks-order-01-01-02-01-short-name-20261231)覆盖两类收件渠道、简称变更、后继登录、明确拒绝和未知不重发。服务方确认匿名解析合同和部署版本后，在获准环境核发码、验码和申请人回读。

2026-12-19 第 1221 批（01-01-02-01、01-01-02-02，本地）。在第 81、167 批基础上，补验同页交错与恢复。两类[注册命令](../../src/platform-adapters/api/platform/resources/auth/platform-auth-resource.ts#L222)遇后继登录或退出只交还原注册回执，不续登。[登录接收](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L384)、[冷恢复](../../src/platform-adapters/api/platform/lowcode-session-store.ts#L101)和[无应用目录](../../src/platform-adapters/api/lowcode-api.ts#L162)共用企业原键校验。有人员归属时须一致，缺省时仍须有正式企业键。[命令](../../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts#L282)、[登录页](../../tests/app/views/platform/login-view.test.ts#L329)与[存量会话](../../src/platform-adapters/api/lowcode-api.test.ts#L198)验证后继应用未被清除，异常记录不可进入目录。否定、空结果或[无法判定的回执](03-04-03-02-identity-results.md#验收标准)保留待核，再保存不重发。未验证真实注册和跨企业切换。

2026-12-19 第 1218 批（01-01-02-01、01-01-02-02，实服只读烟测）。同一冷会话经一次认证进入[应用列表](../../src/views/app/AppList.vue#L181)，从原应用返回目录再切入另一应用。两次目录均为 73 个不同正式键、73 张卡片，目录查询未附带应用身份。所选两应用的路由和菜单请求分别匹配各自原键。详见[本批记录](../data-space-retirement-ledger.md#appworks-smoke-1218)。仅覆盖同人同企业，跨企业和撤权后旧响应待验。

2026-12-16 第 727 批（01-01-02-02，应用目录本地验证）。[目录请求范围](../../src/platform-adapters/api/lowcode-api.test.ts#L54)不附加业务应用身份。[应用列表](../../src/views/app/AppList.vue#L117)在视图事件及选择结束时复核原登录与读取，失效后撤下旧卡片，解除订阅并释放原实例。重新读取不沿用前次选择。[同键应用反例](../../tests/app/views/app/app-list-dataview.test.ts#L354)覆盖点击前换企业、切换过程中换企业后返回或报错，重读只显示新企业内容。[交错返回](../../tests/app/views/app/app-list-dataview.test.ts#L377)核原选择不得释放新目录。仅验证上述触发点，未做双企业实服联验。

2026-12-16 第 726 批（01-01-02-01，本地反向审核）。已登录但[默认应用](../../src/services/tenant/enterprise-landing.ts#L309)或[应用列表](../../src/services/tenant/enterprise-landing.ts#L326)导航中止且仍在原页时，[重新进入企业](../../src/views/platform/LoginView.vue#L197)按原会话、来源路由和导航代次核验。有效时重新读取配置并导航，不重发认证。重试时上下文失效则提示重新登录并打开空表单。[导航测试](../../tests/app/services/project/enterprise-landing.test.ts#L949)覆盖默认入口中止、异常与目录中止，[页面测试](../../tests/app/views/platform/login-view.test.ts#L506)核对原次可重试、过期阻止和认证次数。未验真实冷登录与企业开通。

2026-12-14 第 350 批（01-01-02-01，本地验证）。[企业落点](../../src/services/tenant/enterprise-landing.ts#L312)进入应用列表前由[路由守卫](../../src/services/project/navigation/project-navigation-guard.ts#L259)捕获即将提交的导航次序，仅原会话、原次导航报告结果。后发同址导航不继承旧提示，换会话或后发导航后的异常不触发重新登录。[落点反例](../../tests/app/services/project/enterprise-landing.test.ts#L329)保留本次异常反馈，[守卫复验](../../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts#L1335)验证同址两次提交的归属。未验实服。

2026-12-14 第 256 批（01-01-02-01，单企业浏览器烟测）。在主仓 `b13250b2b89b9b02c3c136f8ca83386c21fe66f5` 用 Edge 新浏览器上下文打开 [登录页](../../src/views/platform/LoginView.vue)，本地 Vite 通过同源代理访问已配置的服务。目录中指定企业唯一匹配，手动登录进入应用路由，主区域可见。刷新后完整路由和非空显示名一致，仍可见应用列表。从用户菜单[退出](../../src/App.vue#L390)后到[公共首页](../../config/navigation/vue-pages.json#L7)，刷新仍为首页且无原用户菜单。显示名只用于界面对照。未验证服务端会话撤销、原注册决定、第二企业隔离或线上部署版本。

2026-12-13 第 167 批（01-01-02-01，[企业原键](../../src/platform-adapters/tenant/enterprise-identity.ts#L10)与[配置入口](../../tests/app/services/project/enterprise-landing.test.ts#L435)本地已核）。企业配置与[跨企业申请](01-02-02-application-entitlement.md#验收标准)共用当前企业原键检查。人员企业键缺省时仍需正式企业主键；有值时逐字相符。异常键不读取配置和申请，原办理对象变化后停止后续派发。

2026-12-13 第八十三批（1 批）公开企业目录按正式记录键与英文简称双向核对。相同记录可合并，冲突不得按返回顺序选首家，缺标识不借简称造键。异常时保留手工输入，目录不授予登录权限。[目录反例](../../src/platform-adapters/api/platform/lowcode-enterprise.test.ts)核乱序冲突、同显示名及空目录，[登录与注册](../../tests/app/views/platform/login-view.test.ts#L433)核未匹配的旧偏好不预填。

2026-12-13 第八十二批（1 批）企业偏好读取不可用时仍可打开登录和注册；登录确认后偏好写入失败不阻断企业入口，不重复登录。[公开入口测试](../../tests/app/views/platform/login-view.test.ts#L149)独立模拟简称和抽屉提示读取失败及简称写入失败。

2026-12-13 第七十二批（1 批）验证同一存储连续写入。原请求在其他实例续期后才首次检查时，须核实最终人员和企业，拒绝换人或换企，连续正常续期仍可使用。分别改变人员所属企业与当前企业，损坏记录须使旧请求失效且读取报错，重复检查只释放一次缓存。

2026-12-13 第七十一批（1 批）同一存储下同步登录失效。另一实例退出、换人或原身份重新登录时拒绝旧请求，单纯续期使用新会话内容并保持身份代次。[共享会话用例](../../src/platform-adapters/api/lowcode-api.test.ts#L151)另核直接换人，检查旧请求和查询缓存。验证限同一运行环境共享同一存储对象。

2026-12-13 第七十批（1 批）两个实例共享同一应用存储时，换根、往返或清除重选后，读取原执行范围须使旧请求失效。独立存储、同根改名和旧快照读取保持兼容。[共享存储用例](../../src/platform-adapters/api/lowcode-api.test.ts#L124)用两个实例及独立存储对照，核下次访问失效和缓存清理。

2026-12-13 第六十九批（1 批）同一应用更换正式导航根使原执行代次失效。切回原根后迟到结果仍不得接纳，改名不失效，登录身份保持不变。[执行代次和缓存](../../src/platform-adapters/api/lowcode-api.test.ts#L101)及[原生入口迟到授权](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1423)两项反例改前失败，改后通过。

2026-12-13 第六十三批（01-01-02-01，1 批）核公开登录场景装配。两个同场景实例各用自己的企业目录和命令，跨实例复用工厂、释放后再绑定均应拒绝。[登录绑定](../../src/platform-adapters/resources/system/platform-auth/runtime-bindings.ts#L47)按首次有效视图固定实例。[双实例用例](../../tests/runtime/auth-nav/platform-login/public-scenario.test.ts#L74)分别从目录和命令开始，验证原实例可用、跨实例拒绝、释放后不可改绑。

注册后切换账号，再让旧请求返回。核当前账号、企业及应用未被覆盖，退出后不能沿用原入口。

## 异常与恢复

原注册不明只查原次，撤销失效会话，重新取得本人当前范围。

### 2026-12-30 工作令 01-01-02-01 · 本批工程交接

- **来源、主责与接收**　来源为工作包矩阵 01-01-02-01（含 01-01-02-02）。认证服务负责人主责，接收人为本人冷会话入口、登录页及其后继企业入口。输入为当前认证 wire 合同、现行会话实现和本行原批证据；本批补本地工程证据和公开企业目录实服读取，不改服务合同、真实业务数据或调度状态。
- **正常、拒绝与反例**　正常路径核公开企业目录、账号登录、冷会话恢复及同企业入口；拒绝路径核密码/验证码/企业原键不合法、注册回执未知、明确注册拒绝、过期或损坏会话；反例核后继登录/退出、换企业或换人、应用选择变化及迟到响应不得覆盖当前会话、应用或导航结果，未知注册不自动重发。
- **本批已验**　改前 `pnpm run typecheck` 退出 0。恢复后定向补验 `pnpm exec vitest run`，覆盖认证资源、平台登录与刷新、根 API、登录页、企业落点、启动会话守卫和导航刷新生命周期 7 个测试文件，286 项通过，退出 0。实际验证了企业原键校验、拒绝可重试、未知回执保留、同页交错、退出/换域/换人后的迟回丢弃和冷启动损坏记录清理。
- **公开目录**　[原次证据](../data-space-retirement-ledger.md#appworks-01-01-02-01-20261230)记录一次匿名正式查询，登录页数据视图取得 13 个不同企业原键。未登录、注册或写入。
- **未验与恢复条件**　上述证据不替代真实注册原请求键与服务终态、真实跨企业切换、撤权后旧实例、有效默认应用成员、部署版本和独立业务接收。上述材料由认证服务、企业责任方及发布方提供后，恢复第一步是在同一目标版本以获准人员冷开原入口，按原请求/会话键只读回读身份、企业原键和入口结果；未知原操作只查原次，不重发注册或登录，不把本地测试当作服务签收。
