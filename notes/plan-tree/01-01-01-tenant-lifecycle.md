# 01-01-01 企业接入与生命周期

[01-01 企业开通与登录](01-01-access.md) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-01-01)

## 目标与边界

申请人能凭原申请查到审核、开通和当前可用状态。申请人提交企业资料，接入方逐笔受理、审核、开通或维护状态。

## 责任与前置

**企业接入负责人** 牵头。受理前明确申请主体和公开提交条件。平台经办人从受托管理应用办理受限事项。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-01-01 <a id="01-01-01-01"></a> | 接收与去重 | 企业资料、提交人与原申请 | 核必要材料及已有事项，保留受理凭据 | 申请人可定位本次受理 | 重试造成重复企业 |
| 01-01-01-02 <a id="01-01-01-02"></a> | 审核与告知 | 原申请、经办人、当前状态 | 按权限办理通过或拒绝并核竞争结果 | 申请人独立读决定和允许展示的原因 | 用最新申请配对 |
| 01-01-01-03 <a id="01-01-01-03"></a> | 开通与初始化 | 获准申请、正式企业键 | 分别核建档、初始化和首次可进入范围 | 企业管理员接企业身份和分项结果 | 以通过或非空回包认定可用 |
| 01-01-01-04 <a id="01-01-01-04"></a> | 停用与恢复 | 原企业、状态变更及在途事项 | 按有效状态更新后续访问，核恢复条件 | 成员下次访问和重新登录反映新状态 | 复用停用前权限 |

## 交付与接收

阶段联验时发现企业注册把已解码的单行结果再次与数字 1 比较。现由[企业注册适配器](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L268)在网络边界核实数字 1，[命令](../../src/platform-adapters/api/platform/resources/auth/platform-auth-resource.ts#L56)等候该次确认后再核原登录状态。其他载荷仍属未知，不能自动登录或重发。[异常回执](../../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts#L189)和[登录页](../../tests/app/views/platform/login-view.test.ts#L329)由同批复验。正式受理及开通仍待原申请取证。

实现分工见[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[01-02-03 平台管理应用项目](01-02-03-management.md)。[02-01 企业配置与组织人员](02-01-organization.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-01-access.md#需求与源码覆盖)。

企业接入负责人将申请回执交给申请人。[企业登记](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L268)只接收单行写入事实，个人注册沿用独立回执。登录页只在原命令、页面、认证都有效时接续。验证[编译反例](../../src/platform-adapters/api/platform/lowcode-platform-api.test.ts#L1425)与[传输异常](../../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts#L222)，确认关闭页面、换登录人、网关错误和客户端配置自动重试时，旧申请不会重复派发。服务端去重、原次查证、审核决定与可见原因仍按[同令两成员](../data-space-retirement-ledger.md#appworks-order-01-01-01-01-20261231-receipt-contract)取证。

2027-01-01 第300代本令独立复核。[初始化资源](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L110)只在原企业目标、审核状态和正式任务受理回执均成立时记录受理观察，失联或未知结果只保留原命令并禁止重发。[初始化定向测试](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L148)与[审批恢复定向测试](../../tests/runtime/application/enterprise-regist-manager/enterprise-approval-recovery.test.ts#L22)在修正前共 39 项通过，只覆盖接口示例形态的受理、明确拒绝、回执缺失、传输丢失、批次或命令错配、目标变更和同键冲突；接收方为企业管理员。正式开通终态、默认配置和首次可进入范围仍未由服务独立回读。停用与恢复本批不派发任何正式动作；接收方为企业成员，正式状态字段、条件提交、原次回读、会话失效和在途事项规则仍待服务责任方提供。本批结论为外部。

[企业初始化请求](../../src/platform-adapters/api/platform/resources/system/enterprise-initialization-api.ts#L62)仍由命令视图派发。正式企业英文简称仅用于指向本次目标，提交前复核原企业键、可读字段和本人当前权限。[受理判读](../../src/platform-adapters/api/platform/resources/system/enterprise-initialization-api.ts#L15)按命令自身的协议处理服务文案和接口示例，普通成功、冲突字段、超时或失联均不能认定受理。[保留原命令](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L144)只允许按原企业重新取证，不能由审核状态推断开通。企业管理员接收分项结果仍须正式任务与原企业关联的证据。见[明确受理](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L88)和[冲突回执与防重](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L112)。

## 验收标准

2026-12-16 第 725 批（01-01-01-03，本地反向审核）。[审核回读](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback.ts#L30)保留原查询和原行，在结果交给[初始化](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L101)或[拒绝窗口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L235)时重新核对目标、完整性与字段。初始化从同一行核对简称与审核状态；遇到同键多行或查询目标改变，[原命令](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L325)保留待核，恢复后只查不重发。[拒绝回读](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1056)失效时保留已保存事实，重查成功后才告知决定。任务受理与入驻状态仍不能证明正式开通或管理员首次进入。

2026-12-16 第 724 批（01-01-01-02，审核目标本地验证）。[入口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L124)、[原行确认](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L133)和[初始化命令](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L71)共用[唯一企业键检查](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback.ts#L10)。列表同键有两行时，即使简称不同也不能取首行。确认后重核原行和审核字段写许可。[通过与拒绝](../../tests/runtime/application/enterprise-regist-manager/enterprise-approval-recovery.test.ts#L95)均不派发，消除冲突后可重新选择。[命令反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L316)分准备和派发前复核。仅覆盖本次列表，不证明跨页唯一性、服务端并发决定或申请人已获告知。

2026-12-16 第 723 批（01-01-01-01，反向审核企业接入，正式受理待取证）。[账号](../../src/views/platform/login/user-registration-drawer.vue#L21)与[租户](../../src/views/platform/login/tenant-registration-drawer.vue#L21)注册共用[发送按钮](../../src/views/platform/login/verification-code-button.vue#L30)，按[命令视图](../../config/pages/platform/login/pagedata.json#L63)的原行经[公开适配器](../../src/platform-adapters/api/platform/resources/auth/platform-auth-resource.ts#L187)发送。命令创建期间退出或更换目标，撤掉本次未派发行。已发后变更目标，提示原账号的结果，成功保留重发等待。[五项反例](../../tests/app/views/platform/login-view.test.ts#L447)覆盖关闭、换号、换回、迟到成功与失败。发送回执只证明该命令结果。企业受理去重与申请人查原决定仍依赖第 164 批所列正式合同和样本。

2026-12-14 第 349 批（01-01-01-03，企业接入本地验证）。[审核窗口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L93)打开或提交后固定本企业待核命令与批次。核验前只接受原视图唯一待核项，返回时复核原批次、命令、完成状态、确认数与结算结果。[七项反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-approval-recovery.test.ts#L22)覆盖换批、换命令、多项、回执异批、零确认、部分完成及批次未完成。异常保留原核验入口，恢复后初始化累计只发一次。仅证明夹具中的原命令受理与入驻观察，开通终态、本人登录与实服防重仍待独立证明。

2026-12-14 第 255 批（01-01-01-02、03，本地验证）。[原命令视图](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L38)按企业键保留已受理且已入驻的观察结果。[审核窗口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L129)重开与确认时核对该结果，阻止滞后列表再通过或拒绝。[反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1293)确认初始化只发一次、拒绝零写入。跨实例并发和实际开通仍须服务方证明。

2026-12-13 第 166 批（01-01-01-04，blocked）。入驻管理的 CheckState 表示审核状态，应用 AppType 表示应用状态。企业主数据与会话服务方需给出企业停复用的正式字段、条件提交、原次回读与会话失效规则。依[企业接入与会话合同](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-01) 核同一企业停用前已开页面的下次访问和新登录，恢复后重新查询本人入口与数据权限，复核在途事项与另一企业不受影响。

2026-12-13 第 165 批（01-01-01-03，[本地反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts#L286)已核，正式开通待验）。[初始化命令](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts)只按原企业可读的正式简称原值派发。首尾空白导致目标不确定时拒绝，回读原键同名才确认。已收到受理回执并观察到入驻后，同一办理实例不得因列表滞后再次初始化该企业，其他企业仍独立办理。

2026-12-13 第 164 批（01-01-01-01，本地已核，申请查询 blocked）。[账号注册](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L263)保留原始结果，企业注册仅收单行回执。账号、企业及申请身份分开。用同一响应中不同键值验证不派生通用编号。申请人查原决定仍需服务方明确受理键、查询范围和可读原因，取得两笔正式样本后按各自原键独立重开验证。

2026-12-13 第 158 批核[拒绝回读](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L219)与[三项反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1043)。01-01-01-02 审核拒绝与初始化共用原企业审核状态回读，要求正式模型、查询目标、完整唯一记录和可读决定一致。列表换读或结果不完整时保留已保存事实，只允许重新核验。

2026-12-13 第 157 批核[审核窗口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L147)与[提交和核验迟到反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1003)。01-01-01-03 初始化提交和原次核验返回时按原企业、原查询和审核实例决定界面更新。列表已重新查询时保留原命令结果，不以迟到响应刷新新列表或显示新审核结论。

2026-12-13 第 156 批核[注册命令创建](../../src/views/platform/LoginView.vue#L244)、[并发打开与账号拒绝](../../tests/app/views/platform/login-view.test.ts#L400)及[租户拒绝](../../tests/app/views/platform/login-view.test.ts#L345)。01-01-01-01 在同一公开页面内按账号、租户分别合并并发打开请求。明确拒绝后新命令只保留非凭据资料，清除验证码和密码。结果未知仍保留原命令，不以本地防重代替正式受理去重。

2026-12-13 第八十一批（1 批）注册已发出后，原公开页面释放或命令视图失效时，迟到结果不得发起管理员或账号自动登录，不重发原注册。租户注册已返回而自动登录未完成时，单列注册回执与待核开通状态。[原页面释放](../../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts#L94)与[企业待审核](../../tests/app/views/platform/login-view.test.ts#L320)使用本地替身。

A 审核通过但初始化失败，B 被拒绝。分别由申请人查原决定，再由 A 成员在修复后重新登录，确认只生成一家企业。

2026-12-31 本批按[项目治理合同前置与恢复条件](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-01)中的“企业接入、会话、目录与配置”合同、[lowcode-jdk17 后端 API 契约](../../backend-api-contracts/README.md)及现有消费者做静态核对。企业接入申请受理与去重方面，企业申请只接收单行受理凭据，明确拒绝后清空敏感字段，允许更正后重新提交，超时或结果未知则保留原命令且不重发。拒绝、同名、目标变更和迟到回执反例由[注册适配器](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L268)、[登录定向测试](../../tests/app/views/platform/login-view.test.ts)和[初始化定向测试](../../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts)覆盖。后端全景《企业开通》与[接口登记](../../backend-api-contracts/lowcode-endpoint-ledger.json)中的 `GET /api/Ent/GetEntInfo` 使用入驻管理员会话，参考实现按当前管理员账号读取企业。企业英文简称可核对目标企业，企业行键可定位企业，两者均不能区分同一企业的两次申请。当前接入链未取得可按原申请查询的受理键。审核决定与可展示原因方面，管理端可以在[唯一企业行回读](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback.ts)上核对当前审核状态并处理明确拒绝，重复企业键、滞后列表和不完整结果会停止决定或保留已保存事实；现有回读只面向管理端企业状态，没有申请人独立查询决定及允许展示原因的正式字段。[审核恢复测试](../../tests/runtime/application/enterprise-regist-manager/enterprise-approval-recovery.test.ts)已覆盖本地反例。已验范围是本地源码、配置、合同登记和三份既有定向测试，未验申请人页面、服务端权限、正式服务回执及真实重开。接收方均为申请人，管理端仅是现有内部处理方；恢复须由服务责任方提供受理键、查询范围、决定状态、可展示原因来源和两笔正式样本，再按原键分别验证正常、拒绝、未知、同名冲突、错键和独立重开。当前结论为外部，未将本批标为工程已验。

## 异常与恢复

申请结果未知只核原申请。开通部分成功按初始化分项恢复，停用期间保留原记录。
