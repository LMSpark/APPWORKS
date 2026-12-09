状态：implementing

# 自动推进纠偏：有界工作令与工作包盘点

2026-12-08 用户要求纠偏。根规约已增加第 12 节「有界推进」，台账执行决策同步修订。本方案规定恢复实施前的盘点、决定和工作令格式。

## 一、问题与根因

2026-12-03 至 12-08 的持续目标约自动续跑 417 次，产生 136 个批次产物目录。主要问题：

1. **没有可达终点。** 持续目标要求「通过就进入下一批，直至约定范围全部完成」，遇阻时「继续推进独立事项」。剩余事项大多依赖服务合同、实服样本或授权，本地无法完成。原规约第 12 节「同时推进独立事项」进一步取消了停止点。
2. **没有有限待办。** 20 包分母只存在于归档验收表，现行台账没有包级状态矩阵。总方案超过 1,600 行，另有多个在途计划，无法度量收敛。
3. **合并回归逐个发现。** `f6430ff29`、`eceade2fc` 分别改动 397、932 个文件。此后的提交以「恢复」为主，均按入口逐个发现，没有一次性差异清单。
4. **受阻主题反复回访。** 默认项目与登录已有 13 个交付批次，此前判定缺实服样本，之后仍回到登录导航修改。
5. **验证成本失控。** 多数批次各跑一次约 21 分钟的全量测试。
6. **设计漂移。** `c04b43dc1` 中应用管理借用报表管理场景 FB29 的人员视图，并在业务页自建选择弹窗；标准 `r-user-picker` 未见分页能力。
7. **凭据外泄。** 测试账号密码曾以明文写入持续目标，已建议用户轮换。

`c04b43dc1` 恢复负责人候选本身有依据：合并后候选文件仍在，但已无调用方，属于合并断链。

## 二、已执行

- `AGENTS.md`：第 1 节改为按工作令实施；第 4 节禁止凭据进入目标、计划、日志、证据或提交；第 8 节第 2 步的独立事项限于本工作令；第 9 节新增测试节奏；第 12 节删除「同时推进独立事项」，新增「有界推进」。
- 台账：合并两行重复的「授权与止损」，改为按工作令有界推进；新增「工作包矩阵（待盘点）」；看板登记暂停。

## 三、只读盘点

在工作包矩阵经用户确认前，只做本节盘点。不改源码、测试、配置或生成产物，不暂存、提交、推送，不跑全量测试，不做实服写入。现有在途未提交改动原样保留，不回退也不继续修改。已推送提交一律不回退。盘点结果写入 `notes/research-course-correction-inventory.md`，完成后汇报并停止。

| 项 | 内容 |
| --- | --- |
| A 工作包矩阵 | 按 20 包逐行列出范围、状态（工程已验收／仅隔离样本证明／外部阻塞／本地可做／未开始）、证据链接、剩余本地项及规模、外部依赖（缺什么、谁提供、到位后如何验证）。分母不增不减。确认后写入台账「工作包矩阵」。 |
| B 合并回归清单 | 一次性比较 `cba611c41` 与 `eceade2fc` 的源码、配置和测试差异，排除 `generated/`、`artifacts/`。历史是线性的：重构系列 `0bea67351`…`853378544` 于 12-07 变基到 `cba611c41` 之上，随后是 `f6430ff29`、`eceade2fc`，所以基准是 `cba611c41`，不是 `f6430ff29^1`。逐项判定为意外丢失（例如文件仍在而调用方消失、原测试或交付记录被删）、有意改变、已恢复（附提交）或待用户决定，并附证据，给出各类数量。判定以业务语义为准，不以任一代理的旧实现为准：按“业务功能／硬性合同／可后置加固／实现形态”四层分级，先查正确的层（SPARK Data、标准组件）是否已满足要求；测试缺失本身不构成回归。 |
| C 重复主题 | 列出同一主题有 3 个及以上批次的情况及每批新增内容。没有新外部输入的标为受阻并冻结。 |
| D 技术债 | FB29 借用与自建选择弹窗的备选方案：为标准选择器补分页，或把视图归属应用管理、人员主数据场景，比较利弊。列出其他因标准组件缺能力而在页面侧补实现的地方。 |
| E 在途改动 | 说明当前未提交改动属于哪项工作、做到哪一步、能否独立验证，建议保留成令或放弃。 |
| F 本地结束条件 | 提出可检验的本地工程阶段结束条件，估算所需工作令数量和规模。 |
| G 待用户决定 | 每项给出选项和推荐。 |

结论须附提交、文件行号、测试或日志，区分源码事实、夹具证明和实服证据。

## 四、待用户决定

- **D1 合并回归**：推荐恢复有原测试或交付记录的意外丢失项；有意改变保留；证据不足的逐项由用户决定。
- **D2 外部依赖**：确认服务合同、非空默认项目样本和正式写入授权的提供方；到位前冻结相关主题。
- **D3 选人组件**：推荐保留 `c04b43dc1`，另开工作令为标准选择器补分页，再迁移负责人和数据库选择，撤除对 FB29 的借用。
- **D4 结束条件与预算**：例如本地可做项清零或完成 N 个工作令，以先到者为准。
- **D5 测试节奏**：按根规约第 9 节执行。

## 五、工作令格式

```text
【工作令 WO-xx】名称
来源：矩阵或回归清单条目编号
范围：只处理所列条目；只允许修改的目录或文件。范围外问题只记录。
退出条件：可检验的条件，例如所列条目在原入口的定向测试通过并已提交推送。
预算：最多 N 批或 X 小时，达到即停止汇报。
验证：每批跑定向及受影响消费者测试；全量只在本令出口跑一次。
停止：遇服务合同、实服样本或授权缺口，需要回退他人改动、修改公共包合同或超出范围时，立即停止汇报。
交付：只暂存本令改动，提交推送并核对远端，更新矩阵对应条目，汇报改动、命令及退出码和剩余事项。
```

用户可一次排定多个工作令，按序执行；未排定的不自行开始。

## 五A、已排定工作令

2026-12-08 用户要求“迭代复核到 0 回归”。按[纠偏盘点](research-course-correction-inventory.md)的语义标准，0 回归指层级 1–2 缺口清零，且复核不再发现新的层级 1–2 缺口。

```text
【工作令 WO-01】应用授权三页结果未知后的原批次核验
来源：盘点四.3 S1（U3-12、19、20、23）
范围：src/views/features/application/enterprise-app-auth-application/ 的模型与三个宿主，及 tests/runtime/application/enterprise-app-auth/ 的页面测试。复用 DataSet.verifySaveJournalAndRead，不恢复页面级守卫，不改 rule.json/script.js 的既有绑定。
退出条件：申请、我的申请、审核三页在回执丢失后显示核验按钮，点击只核验原批次、零新派发，已应用沿原成功路径呈现，未应用或仍未知各有提示；定向测试通过。
预算：2 批。

【工作令 WO-03】单一真源：导航身份、重复判定与孤立代码
来源：盘点四.3 S2（U2-19、25 及第二轮孤立函数）
范围：项目管理页导航身份改为读页面登记；同一判定只留一份；孤立代码复用或删除；同步 ClassModel 生成物与受影响测试。
退出条件：硬编码节点 ID 与重复判定消失，孤立导出清零或有登记理由；定向测试、verify 通过。
预算：2 批。
```

两令完成后重跑第二轮信号扫描与语义复核，仍有层级 1–2 缺口则继续迭代；全量测试在出口运行一次。

**执行结果（2026-12-08）。** WO-01、WO-03 均达到退出条件：三条新用例改前失败、改后通过；授权页 81 项、相邻 7 套 322 项、完整工程门禁与全量 845 套 14,501 项通过。复核结果见[纠偏盘点](research-course-correction-inventory.md)第十节。

## 五B、后续工作令（2026-12-08 用户排定）

用户决定：G1 采用并已写入根规约第 12 节；G3 将可后置加固排进后续工作令实施；G4 冻结五个重复主题，本节已排定的工作令除外。按序执行，每令完成即停止汇报，未得到用户指令不开始下一令。

```text
【工作令 WO-02】标准实体选择器的服务端分页、过滤与按键回读
来源：盘点第六节 D 技术债；G4 例外
范围：packages/spark-component 的实体选择器（createPickerPreset、FieldEntityPicker、FieldUserPicker 及其选择服务）；迁移 src/views/features/application/application-manager/ 的负责人与默认数据库选择、src/views/features/application/application-context/ui/application-database-relations-content.vue 的数据库候选；负责人候选视图移出报表管理场景 FB29，按正式模型与场景归属放到应用管理或人员主数据场景并记录理由；同步 ClassModel 与受影响测试。
退出条件：标准选择器支持基于 DataView 的服务端分页、过滤和按正式行键精确回读；两处自建选择弹窗删除并改用标准组件；config/pages/integration/report-management/pagedata.json 不再含应用负责人视图；改前反例、定向与受影响消费者测试、公共包 typecheck 与 test:run、verify:cross-layer、pnpm run verify 通过，全量在出口运行一次；提交推送并核对远端。
预算：2 批。
停止：需要新服务合同、公共包破坏性变更或超出范围时停止汇报。

【工作令 WO-04】应用授权派发与回读加固
来源：盘点四.4 U3-02、03、11、13、15、16、17、21、22
范围：派发前绑定原查询与当前认证作用域、同人重登后停止派发与读取、模块撤销后按原关系回读。在 DataTable 正式保存守卫与平台认证作用域层实现，复用现存的 saveAuthorizationRelation 与 readRevokedModuleAuthorization，不复制页面级状态机。
退出条件：各条目有改前反例并转绿；授权页与入驻管理相关测试、verify、全量通过；提交推送。
预算：2 批。

【工作令 WO-05】运行导航加固
来源：盘点四.4 U1-04、05、06、12
范围：运行导航排除非应用作用域的存量节点、普通 Vue 授权按目标与主场景匹配、已保存节点改经只读 savedProjectNodes 视图读取且缺视图时先于授权失败。复用 readVuePageTargetScope、matchesVuePageGrant 与 readSavedBlueprintNodeView。
退出条件：同 WO-04。
预算：2 批。

【工作令 WO-06】流程模型目录逐条保存与回读比对
来源：盘点四.4 U4-16、20、21
范围：目录编辑改为逐条保存并接入标准记录恢复能力，已确认编辑按原行回读比对提交值。
退出条件：同 WO-04。
预算：1 批。
```

### 2026-12-08 独立复核与本批实施

基线 `a64fd59d0`。按第五 A 节继续复核硬性合同。第 03 包 U3-22 在 `cba611c41` 尚通过正式关系键核验模块撤销，至 `eceade2fc` 已失去生产调用方。当前入口收到回执就提示成功。根规约第 5 节要求按键回读，本项从 WO-04 的后置加固提前为合并回归。本批预算一批，限企业入驻管理的授权弹窗、原页面测试、生成声明及核验记录。直接回执和原批次核验均须在原企业确认原关系及同节点有效授权已消失，失读或仍生效时可只读重试，写请求始终一笔。其余 WO-04 条目维持原排期。

WO-02 的负责人迁移停在模型归属。0C70 的 14 项正式登记没有人员模型，4119 人员主档属于独立人力资源应用。服务责任方需提供企业域可用的正式人员模型或受控共享引用、负责人引用键及字段读取范围。恢复时在企业执行域验证分页、按原引用唯一回读及失权，方可移除 FB29 两个视图。

**C · 负责人正式行键与持久引用对照。** 现有候选按人员正式查询主键 `ID` 核行，关系字段 `UserIdField` 保存人员 `rowid`，既有关系仍按 `rowid` 精确查唯一行。4119 人员主档的按 `ID` 视图可读姓名，按任职编号视图过滤有效记录并只投影 `ID`、`rowid`，尚缺企业域消费授权及负责人读取姓名的合同。隔离原应用管理页验证，同一引用返回两行时不提交；同一引用在选择或保存前改指向另一个正式 `ID` 时，现行原入口仍提交该引用。这两组是假设服务容许重用引用的对照。服务方须明确引用是否永久绑定同一正式人员、唯一范围，以及原引用停用或失权后的读取方式。迁移验收同时核正式 `ID` 与原持久引用，原关系继续按其行键回读。原入口 5 项隔离对照、应用管理负责人相关定向 20 项通过，70 项未选。实服请求为零。[既有候选](../src/views/features/application/application-manager/model/application-owner-candidates.ts#L18) · [人员主档已登记视图](../config/pages/organization/hr-personnel-master/pagedata.json) · [隔离对照](../artifacts/appworks-implementation-takeover/g2-owner-reference-identity.log) · [定向回归](../artifacts/appworks-implementation-takeover/g2-owner-reference-regression.log)

**负责人引用的参考库约束。** MySQL 和 DM8 的 `Base_UserInfo` 都以 `ID` 和企业字段为组合主键，已有保留引用的逻辑 `rowid` 映射到独立、可空的物理 `row_id`。两份参考表定义均未见约束该列在企业内唯一。按两份参考主键分别作 SQLite 投影，合成数据允许同一企业的两个 `ID` 共用引用，第一人停用后按有效行读取只返回第二人，另一企业的同键记录保持独立。参考外部同步把来源键填入两列属于所读同步路径的赋值规则。服务方须核实际部署对存量和历史引用是否有额外的唯一及不可重用约束；若允许重用，需提供按原指派可恢复正式人员的映射，恢复前保持原关系读取与存储合同。2 组本地约束投影通过，未连接真实库。[MySQL 主键](E:/lowcode-jdk17/data/heec/mysql-init/platform-schema.sql#L3609) · [DM8 主键](E:/lowcode-jdk17/data/heec/docs/dm8/04-qy报告失败表_DM8重建.sql#L2088) · [逻辑列映射](E:/lowcode-jdk17/lowcode-framework/lowcode-common-data/src/main/java/com/htong/util/MapUtils.java#L16) · [投影结果](../artifacts/appworks-implementation-takeover/g2-person-reference-constraints.log)

**用户已确认拆单。** WO-02 本地部分进入实施，预算沿用两批。标准选择器及其预设支持显式 DataView 服务端分页、过滤与原键核验，保留旧选择方式。应用新增的默认数据库和应用数据库关系候选从 93DF 本次查询读取，选择时重核原键、字段和权限，原业务提交与回执归原视图。负责人沿现有入口及 FB29 两个视图继续办理。范围包括组件、两个数据库入口和场景、ClassModel、对应测试和台账。定向反例、包验证、跨层回归和定版全仓工程出口分别记录。

持续迭代按用户指定的模型分工执行。高阶模型负责方案、跨层评审和验收判断，低阶模型按有界工作令实施、烟测、修复复测。当前本地出口为 U3-22 与拆出的 WO-02；WO-04 至 WO-06 沿已排定范围和顺序处理，U3-22 的已验行为直接复用。G2 待确认的矩阵条目与缺负责人正式合同的部分分别记录，不能从持续目标推导新的数据或 Git 权限。

### 后续工作令的实施依据与验收样例

本会话已排定的顺序是 WO-02 本地部分、WO-04 剩余条目、WO-05、WO-06。持续任务每小时核对一次进度。每令到达出口记录结果；达到预算且只余独立的合同、授权或环境缺口时标为受阻，后续已排定工作令可独立推进。全部已验收或全部剩余项受阻时暂停。本轮仅获准修改和验证主仓工作区。工作令模板所列的提交、推送或实服业务写入，分别等待用户明确授权。

**调度实测（2026-12-08，北京时间）。** 09:43 与 10:43 两次计划触发实际均落在 Linux，无法读取 Windows 主仓。第二次执行于 11:11 回报，随后回读任务状态为已暂停。WO-02 与 WO-04 的工程证据来自 Windows 会话。要恢复无人值守接续，需要为此任务绑定能访问原主仓的 Windows 执行端，并在后台实际读回主仓路径、分支和当前工作令。下一独立工作令为 WO-05。

| 工作令 | 已核实的实现入口 | 本令要证明的行为 |
| --- | --- | --- |
| WO-04 | 授权三页与入驻授权弹窗目前直接调用 `saveRecord`。`saveAuthorizationRelation` 已能接 DataTable 派发守卫，`captureAuthenticationScope()` 能识别同人重登并保留正常令牌续期。 | 确认后、派发前替换同键原查询或同人重登，业务写入为零。派发后同人重登，迟到响应不能展示原结果或进入应用。新会话核验时仍以原提交为准。U3-22 的模块撤销继续按企业、原关系与同节点有效授权回读。 |
| WO-05 | `lowcode-navigation.ts` 的普通 Vue 分支直接接受授权，菜单节点来自设计工作区。已有登记作用域查询、`matchesVuePageGrant`、`readSavedBlueprintNodeView` 和 `projectBlueprintNodeRows`。 | 同节点但目标或主场景不同，以及已登记为非应用的旧地址，均不能进入业务菜单或成为首页。已保存视图缺失时个人授权请求为零。仅设计视图有的草稿不出现。匹配场景的 URL 参数与锚点可用。 |
| WO-06 | 流程模型目录已有原保存批次核验；编辑仍按全视图保存和取消，成功后刷新列表。 | A、B 同时有草稿时，只保存或取消 A，B 的草稿仍在。确认后用原键独立回读并比对本次提交字段，错键、旧值或失权只提供重读。原批次终态未知时零重发。新增对象用回执映射的正式键。 |

跨企业申请三个正式模型的键映射和服务端条件提交、流程模型丢回执后的真实终态，由相应服务方提供。工程夹具和当前实服证据在台账分别记录。

### WO-02 本地拆单与 U3-22 验证记录（2026-12-08）

原批次因目录联接及单包类型检查两项前置而标记 `blocked`。合并候选已复验通过，证据见下文。负责人按用户决定继续使用原入口。以下为主仓源码和隔离夹具结果，实服业务写入为零。

| 验证 | 定版结果 |
| --- | --- |
| 业务入口 | 默认库与关联库的 13 个改前反例均转绿。应用管理原页 90 项、数据库选择 13 项、企业入驻管理 64 项均在全量中通过。U3-22 的失读与替代授权两例只显示待核验，一次派发后只读重试。 |
| 标准组件及跨层 | `pnpm --filter @spark-appworks/spark-component run test:run` 29 套 239 项，退出 0。`pnpm run verify:cross-layer` 指定 `data-view-entity-picker-readback.test.ts` 与 `application-database-picker.test.ts`，依次通过 12/12、13/13，退出 0。 |
| ClassModel 与根门禁 | 正式重新生成，清单及相关分片已核对；四个已知等价的顺序变化按生成前后指纹逐一确认。`pnpm run verify` 退出 0，包含根类型检查、lint 和 ClassModel 52 项。 |
| 根全量与失败复验 | `pnpm run test:run` 847 个文件，14,521/14,527 通过，退出 1。设计器三个文件的 4 个初次失败在原超时设置下逐文件复跑，130/130 通过。另两例均在创建 NTFS 目录联接时得到 `EPERM`；改用可写临时目录再次运行仍为 10/12。恢复条件为在允许创建目录联接的 Windows 执行器复跑 `repository-scenario-store.test.ts`。 |
| 单包类型出口 | `pnpm --filter @spark-appworks/spark-component run typecheck` 退出 2。唯一错误在 `spark-project-model/src/page/runtime-page.ts:82`，历史 `#verifyLoadedSource` 未使用。修复跨入项目模型包，须确认是否纳入本轮。兼容方案及复验条件见[独立复核](research-course-correction-inventory.md)。 |

**合并候选复验。** WO-05 的目录联接套件 12/12、退出 0。WO-07 修复 PageRuntime 兼容后，组件包及项目模型包单包类型检查退出 0。WO-09 全量 848 套、14,572 项退出 0，包含标准选择器 12 项、应用默认库及关联库入口 13 项、目录联接 12 项。WO-02 拆出的两个数据库入口已达本地工程出口。负责人的正式候选与引用、获准样本仍由服务方提供。[环境复验](../artifacts/appworks-implementation-takeover/wo-05-environment-check.log) · [两包类型检查](../artifacts/appworks-implementation-takeover/wo-07-consumer-typecheck.log) · [合并候选全量](../artifacts/appworks-implementation-takeover/wo-09-full.log)

### WO-04 授权首次派发与原登录回读（2026-12-08）

本令在 Windows 主仓实施，基线为 `main@a64fd59d0`，改前根类型检查退出 0。申请、我的申请、审核三个正式入口共五条登录切换反例在改前全部失败。入驻管理在模块撤销首次派发前替换父查询或重新登录的两条反例也均失败。以上均为本地隔离夹具。

四个入口的首次提交已接入现有 DataTable 保存守卫。申请结果回读和进入应用沿用原登录，丢失回执仍由原 DataSet 批次核验。授权三页、入驻管理、运行导航三套第一轮回归 250/250。补入同键后继查询两例并完成表单重读修订后，申请三页的定向筛选 7/7（另 81 项未选中），确认后换登录和首次派发前换查询均停止旧操作。

ClassModel 已正式生成并核对授权模型分片及清单。`pnpm run verify` 退出 0。定版候选使用仓库指定的 pnpm 11.8.0，于北京时间 10:50 至 11:08 运行一次根全量。847 个测试文件中 846 个全部通过，共通过 14,534/14,536 项，退出 1。[本令全量记录](../artifacts/appworks-implementation-takeover/wo-04-full-verification.log)

全量验收状态为 `blocked`。仅场景文件存储的两项测试在构造输入时失败，Windows 拒绝创建目录联接（`EPERM`），分别涉及登记文件路径和历史目录。待执行环境维护方提供具有该权限的 Windows 环境后，运行 `pnpm exec vitest run tests/runtime/page-delivery/repository-scenarios/repository-scenario-store.test.ts`，核对 12/12 通过。授权改动的证据覆盖本地原入口与隔离响应。阶段 E 的跨企业真实申请仍待服务方提供正式请求键和条件提交合同。本轮实服业务写入为零。按已排顺序，下一独立工作令为 WO-05。

### WO-05 运行导航第一批（2026-12-08）

Windows 主仓 `main@a64fd59d0`。改前根类型检查退出 0，运行导航文件与对应测试无并行改动。第一批沿正式保存节点查询、个人授权 DataView、菜单投影与应用路由验证 U1-04、05、06、12。保留精确匹配的旧地址、查询参数和锚点，以及独立的应用设计入口。原保存节点视图缺失时，在读取个人授权前终止。改前新增反例 7/7 重现，覆盖设计视图草稿、缺正式视图、查询与锚点不一致、主场景不一致及两种企业页目标写法。只在本地主仓实施和验证。

第一批导航、守卫和原生页面身份 3 套 206 项通过，根工程门禁退出 0。全量运行中发现机构及人员目录既有项目入口 4 项回归，已停止未定版候选，日志保留失败用例。[定向结果](../artifacts/appworks-implementation-takeover/wo-05-navigation-smoke.log) · [未定版全量](../artifacts/appworks-implementation-takeover/wo-05-full-verification.log)

### WO-05 运行导航第二批（2026-12-08）

本批核原机构和人员目录的同组件双入口。[原浏览器证据](research-responsibility-based-directory-layout.md)记录企业目录及正式个人应用菜单两条入口。现行页面登记只有机构、人员两页使用同一机构场景，现行实现针对它们已有独立授权分支。恢复这两条已使用的项目入口，仍要求当前人的 Vue 授权和已保存节点的完整目标、主场景一致。应用蓝图保存仍禁止新增或变更为企业目录目标。定向复验增加原机构和人员消费者，定版候选再跑根门禁及根全量。

第二批改前类型检查、定向 8 套 296 项和 `pnpm run verify` 均退出 0。此前受 NTFS 目录联接权限阻塞的场景存储原套件，在本 Windows 会话复验为 12/12、退出 0。定版根全量使用 `pnpm run test:run --silent=true --reporter=default`，本轮验收以本地路由和隔离数据为证据。[第二批定向](../artifacts/appworks-implementation-takeover/wo-05-second-smoke.log) · [工程门禁](../artifacts/appworks-implementation-takeover/wo-05-second-verify.log) · [环境复验](../artifacts/appworks-implementation-takeover/wo-05-environment-check.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-05-final-full.log)

**本地出口。** 定版根全量 847 套、14,543 项全部通过，退出 0，耗时 817.07 秒。原机构和人员、导航及场景存储均包含在定版结果内。现有 WO-04 源码与测试也包含在此次全量，历史目录联接阻塞已在当前 Windows 会话复验消除，阶段 E 服务合同仍待提供。WO-05 已到本地出口，接续 WO-06。

### WO-06 流程模型目录（2026-12-08）

范围限 87F0 流程模型目录原 Vue 页面、`WorkflowFlowModelManager`、受影响测试和正式生成声明。验收用同一正式视图中的两条草稿验证逐条提交与撤销，确认保存后从原查询 owner 新开行键查询并比对提交字段。新增以原回执提供的映射键读取，缺回执终态只核原批次，已确认但读不到、失权或值不一致时只重读已确认记录。保留创建人查询及嵌入式流程设计的独立入口。预算一批。

开工检查确认 WO-06 目标源码和测试在主仓无重叠改动。复用刚通过的 WO-05 定版 `verify` 内的 `pnpm run typecheck` 作为本批改前类型基线。

五条改前反例重现。目录原页保存会带入另一条草稿，取消会清除另一条草稿，整表刷新也会漏报旧值、字段不可读及原键缺失。现由 `DataSet.saveRecord` 提交单条，按原提交键撤销单条草稿。确认写入后，按同一模型与正式键独立查询并比较本次字段。存在其他草稿时保留目录及选择，沿标准权限刷新恢复已确认新增行的权限。正式服务仍需提供丢回执时可核验的原请求终态。

根类型检查和流程设计、目录原页等定向 11 套 68 项均退出 0。新增用模拟服务分配与提交时不同的正式键，按正式键回读并独立重开。原 Vue 入口覆盖两条草稿并存及已确认保存失读后的只读重试。已针对目录模型和原页生成正式 ClassModel 并核对分片与清单。依赖闭包中的四个既有 SPARK Data 分片发生同义的属性、枚举顺序及类型引用路径变化，均无对应源码改动。[改前反例](../artifacts/appworks-implementation-takeover/wo-06-red.log) · [定向回归](../artifacts/appworks-implementation-takeover/wo-06-final-targeted.log) · [ClassModel](../artifacts/appworks-implementation-takeover/wo-06-class-model.log)

**本批出口。** `pnpm run verify` 退出 0。定版 `pnpm run test:run --silent=true --reporter=default` 收集 847 套、14,549 项，846 套、14,548 项通过，退出 1，耗时 975.22 秒。唯一失败为数据空间设计器原用例「通过绑定来源控件切换到数据库视图」达到原 10 秒上限。同候选按原设置单项复验 1/1，退出 0。流程模型目录 12 项和原页挂载 14 项均在全量中通过。保留全量原结果。本轮排定的两令至此收口，源码和结果留在 Windows 主仓。正式服务责任方提供流程模型原请求终态后，再以获准样本在原视图核验一次保存、同键回读和零重发。[工程门禁](../artifacts/appworks-implementation-takeover/wo-06-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-06-full-verification.log) · [超时用例复验](../artifacts/appworks-implementation-takeover/wo-06-designer-recheck.log)

### WO-07 页面装配来源复核（2026-12-08）

用户确认 G2 后接续[实施台账](data-space-retirement-ledger.md#g2-本地工作令队列)。Windows 主仓 `main@a64fd59d0`，目标源码和测试无并行改动，根改前类型检查退出 0。`PageRuntimeOptions.verifyLoadedSource` 仍由公共包导出，构造器仅采用 `verifyLoad`。两个名称统一落到装配后、交付前的同一次校验，现行名优先。校验失败或期间调用失效时释放本次 DataSet。只修运行时与声明，复用原发布路由消费者验证。预算一批。

**本地出口。** 改前旧名拒绝和迟到释放两项失败，双名优先级对照通过。改后跨层 48 项及 9 项、项目模型包 342 项、相邻生产入口 161 项均通过。项目模型包与组件包类型检查、正式 ClassModel 及根工程门禁退出 0。定版根全量 847 套 14,552 项，退出 0，耗时 862.34 秒。[跨层](../artifacts/appworks-implementation-takeover/wo-07-cross-layer.log) · [门禁](../artifacts/appworks-implementation-takeover/wo-07-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-07-full.log)

### WO-08 独立 Plan 树配置保真（2026-12-08）

沿 WO-07 定版候选开工，复用本次根工程门禁的类型检查结果。第一批核对正式模型、命名视图和发布候选的树节点键、父字段、子标记及显式自引用查询，保持 v1、v2 读取合同。第二批接原工作台发布的首读、运行装配和指针提交前检查，并核对实际装配采用的正式节点键。先检查能否按已有格式重开；不可表达的配置必须定位到命名视图并停止新发布。源文件、回归及正式生成声明限台账工作令范围，预算两批。

第一批改前复现八项失真，另纠正一份夹具不合法的主键改名，以正式模型字段别名构造正向样本。共享校验复用编译器的命名视图身份和节点字段推导。第一批包级测试、设计保存与来源装配 126 项通过。第二批工作台改前出现三种时点仍可发布和一个正式装配键改变的反例。改后首读和装配时零快照、零指针；指针提交准备期间保留已确认快照，指针零写入。冷开经原场景文件 DataView 取正式工作定义，区分文件缺失与读失败。原版本仍可按既有合同读取。正式 Plan 格式未承接指定节点查询，待服务、发布责任方提供正式表达和版本兼容后，再验独立重开的原请求。

**本地出口。** 包类型通过，跨层 46＋167 项、SPARK Data 69 套 1,693 项通过。已正式生成并读回 builder/compiler 声明，依赖闭包的四个无源码变化分片按进入生成前字节恢复。根工程门禁退出 0，定版全量 847 套 14,570 项退出 0，耗时 810.58 秒。[跨层](../artifacts/appworks-implementation-takeover/wo-08-cross-layer.log) · [数据包](../artifacts/appworks-implementation-takeover/wo-08-spark-data.log) · [正式声明](../artifacts/appworks-implementation-takeover/wo-08-class-model.log) · [门禁](../artifacts/appworks-implementation-takeover/wo-08-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-08-full.log)

### WO-09 流程设计正式字段编辑（2026-12-08）

复用 WO-08 定版工程门禁的类型通过结果，确认两处原配置面板与相关测试均无重叠改动。使用 6E462 现有正式视图，连线选项复用图例的四种 `submitType`，关联表单用标准字段编辑移动端地址、业务字段、中文路径及尺寸。尺寸依当前正式列类型选标准文本或数字控件。保留正式原关系、查询权限、原保存回执和独立实例回读。预算一批。

挂载两处原面板的两项改前用例均失败。改后配置字段可编辑，待提交值只进入原行草稿。隔离服务按原提交分别确认连线、表单，第二个运行实例沿同一正式来源回读两条记录；同用例核验非目标流程维持原值、未授权字段无法编辑、隐藏值未展示。表单数字尺寸与带单位的文本尺寸分别保留原类型。正式关联候选及流程目录原请求终态仍由服务方提供。

**本地出口。** 原入口及标准表格消费者 42 套 232 项，正式 ClassModel 生成和工程门禁均退出 0。定版全量 848 套 14,572 项，退出 0，耗时 824.86 秒。G2 本地队列结束，阶段缺口与恢复顺序已入台账。[改前反例](../artifacts/appworks-implementation-takeover/wo-09-red.log) · [定向烟测](../artifacts/appworks-implementation-takeover/wo-09-targeted.log) · [声明生成](../artifacts/appworks-implementation-takeover/wo-09-class-model.log) · [门禁](../artifacts/appworks-implementation-takeover/wo-09-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-09-full.log)

### 2026-12-09 受阻链路的推进方案

**F · 先复核 v1 命名树视图删除。** 原 WO-08 测试覆盖工作视图仍存在但改成平面表的情况。完整删除视图时，共同预检只遍历工作定义的视图，v1 因无扩展资源跳过候选额外视图检查。因此同一个正式模型中的旧树可随 Plan 继续发布。本轮用当前共享预检确证旧候选放行，读取器仍可装配被删除的命名树，并沿原工作台在模拟存储上确认已切换指针。受影响的边界是已存在且已读的正式工作定义和同模型的 v1 发布候选。[共同预检](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L457) · [工作台预检](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L548) · [源码探针](../artifacts/appworks-implementation-takeover/g2-removed-tree-view-probe.log)

候选一是把 v2 工作模型、视图集合全等要求直接下放到 v1。这样会连带拒绝已有普通表视图及历史默认视图别名，范围过宽。采用隔离验证过的候选二，在共同发布预检中，仅对已有同一正式模型的 v1 树形候选按编译器视图身份反向匹配工作定义。匹配显式运行视图 ID 和旧记录的 `isDefault` 别名。仅对工作定义缺失的树及自引用树视图报场景、模型和视图，拦在新快照及发布指针前；保留旧 Plan 的解析与冷读。工作定义缺失、模型整体撤下的合法范围仍按现有归属合同查证。工作台隔离对照 5/5，原分支 4 个快照、1 份工作 manifest、一次指针切换，候选拒绝分支三项均为零。匹配树、普通表、旧默认别名三组发布成功。[5 项工作台结果](../artifacts/appworks-implementation-takeover/g2-removed-tree-view-workbench.log)

**WO-10 已补排一批。** 来源为第 04、20 包 WO-08 的遗漏。Windows 主仓 `main@a64fd59d0`，沿原候选现有修改接续。范围限 `spark-data/runtime-data-set-plan` 共同预检、原发布工作台回归和适用生成声明。先把删除结果固定为改前失败、改后拒绝，核首读、装配后及原指针提交前的窗口，保留匹配树、旧默认别名、普通 v1 视图和 v2 现有规则。包类型、跨层、工程门禁及一次定版全量为出口。

| 链路 | 已能复用的证据 | 推进路径与仍需输入 |
| --- | --- | --- |
| A 目录与导航 | WO-05 的原导航、个人授权和首页、直链对照已在本地验收。历史领码会话已对照正式业务入口。 | 发布方提供能对应本次源码候选的可访问构建标识、一个原应用直链及获准测试者。从原入口对照蓝图、授权目标和主场景。 |
| B 初始委派 | 现存实服材料核了领码稳定企业身份、现有入驻蓝图与授权入口。平台三模型仅核定义，应用业务行读取为零。 | 从已核租户和现行入口接续。部署方给完整正式应用清单及逐项委派查询入口，先核每个原应用键与有效受托关系，再验证同企业不同人员入口。 |
| C 企业主数据 | 既有 HR 正式入口、部门场景的原模型与字段已核。该次人员行、业务行读取与写入均为零。 | 先用企业已正式认领的一个独立项目以及获准可读的原机构或任职键，校对入口、归属和按原键读取。维护、消费授权和撤销从各自回执另验。 |
| D 默认项目 | 已有正式 `Base_Enterprise_Info` 企业原行读取证据，历史领码样本的默认项目为空。 | 优先由企业提供已有非空默认项目及获准普通成员，先核个人冷登录，无需为烟测改配置。保存并发和开通仍按原企业条件提交及初始化终态验证。 |
| E 跨企业申请 | 申请、我的申请、审核绑定三个正式模型。当前有申请方 `bySubmittedId` 与审核方 `byDecisionId`，分别以两侧的租户条件及记录键读取。 | 先用同一笔既有、可披露的正式请求样本按两侧合同重开，核请求键映射、决定及各自许可。首次判定并发行为还需服务方确认旧状态和归属的条件写及原操作回执。 |
| F 已发布页面 | 既有实服首页两次按第一版清单冷开并核工具文件摘要。历史核到两个非标书项目中的配置节点，但两者缺完整清单及个人正式配置页入口。 | 先由发布方指定一条已正式发布且验收人可进入的非标书直链，独立冷开验证原指针、清单、文件摘要、主场景及 DataView 权限。新版启用依次验证读取端、旧版与新版冷开，并核新版提交合同。 |

**D · 同一企业 JSON 的双入口并发对照。** 默认项目服务用 `tenantEnterprise`，入驻配置沿 `currentEnterprise` 的保存前后正式查询。在隔离存储中，两个独立 DataSet 分别修改同一原企业的默认项目和验证码位数。顺序办理时两项保留。在前一笔正式读取已完成、写入尚未落库时完成另一笔，两个方向都能在各自完成时收到回执并按原键回读，但最终持久化状态丢掉较早落库的一项。DataView 的两笔实际提交均为原企业行键及整个 `ent_config`。3 项时序对照通过，真实网络请求为零。恢复验收由服务方明确原企业字段或版本的条件提交、原请求冲突回执，或原子 JSON 成员更新及同一成员冲突裁决；再用两个独立会话核保存后原键和普通成员冷登录。[默认项目保存](../src/services/tenant/enterprise-landing.ts#L130) · [入驻配置提交](../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L149) · [时序对照](../artifacts/appworks-implementation-takeover/g2-enterprise-config-concurrent-save.log)

**E · 同一关系上的两次申请。** 参考表按来源企业、应用、目标企业约束关系唯一，参考重申沿原关系 ID 更新发起时间及最近办理状态。按现行登记分别装配申请方 `bySubmittedId` 和审核方 `byDecisionId`，两个独立实例以各自企业条件重开同一合成关系。再次拒绝后两侧终态与首笔相同，随后生效时两侧均只读到新当前状态。两个结果视图都没有投影单次申请身份。2 项隔离对照、21 项原入口定向通过，67 项未选，真实网络请求为零。恢复 E 时请服务方提供可跨两侧重复读取的单次申请键、它与关系原键的映射及对应决定；验证在同一关系重申后仍能核原申请和原操作终态，且新请求的条件决定不覆盖原次回执。[参考唯一约束](E:/lowcode-jdk17/data/heec/mysql-init/platform-schema.sql#L8297) · [参考重申](E:/lowcode-jdk17/lowcode-mainbody/src/main/java/com/htong/service/impl/EnterpriseServiceImpl.java#L2003) · [两侧回读](../artifacts/appworks-implementation-takeover/g2-cross-enterprise-request-round.log) · [定向回归](../artifacts/appworks-implementation-takeover/g2-cross-enterprise-request-regression.log)
| E、F 原提交终态 | 申请与流程目录已经请求严格原回执核验。正式 owner 可按原行键读取现态，当 `verifyOnly` 时仍返回 `SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED`。本轮复验两条原业务链的丢回执边界，3 套 7 项通过，另 107 项未选中。 | 复用原 DataSet 和 DataView 核验入口，由服务方提供与原提交、模型、执行域及原行键绑定的结果。服务端明确已生效才读原键消费，明确未应用按原流程处理，仍未知则保留原批次。首验一次原请求、一次核验、零重发。 |

**F · 流程目录原请求的实际传输。** 在原 87F0 正式模型装配和保存调用链上，用隔离传输分别模拟编辑已落库和新增由服务方分配正式键后丢回执。所观察的通用保存 URL、请求头及请求体均无本地批次 ID；代次关联仍持有在原 DataSet。重新打开目录可以读到刚保存的现值或新正式行键，新实例没有原提交待核验记录。原实例仍处于结果未知，两项均只派发一次保存。2 项隔离对照和原目录及挂载 26 项回归通过，实服请求为零。服务方需提供可在派发前持有的原请求标识（或丢回执后仍能获得的正式定位方法）、明确终态和新增正式键映射，再按同一人、应用、模型及原操作验证原实例和重开后的只读核验。[通用保存请求](../packages/spark-data/src/query/formal-owner/request/request.ts#L175) · [原批次核验](../src/platform-adapters/resources/system/workflow/manage/flow-model-manager.ts#L167) · [传输对照](../artifacts/appworks-implementation-takeover/g2-flow-original-receipt-wire.log) · [目录回归](../artifacts/appworks-implementation-takeover/g2-flow-directory-receipt-regression.log)

B、C、D 和 F 已发布首页使用已存脱敏实服证据。E、F 的请求结果语义按当前源码、正式 wire 合同和隔离响应边界核对。本轮实服业务数据操作为零。待验项目分别沿原合同与获准样本推进，可以先验已具前提的链路。[既有实服配置核验](research-responsibility-based-directory-layout.md#cd-阶段的实服配置核验) · [平台现有入口与委派证据](research-responsibility-based-directory-layout.md#b-初始委派的存储语义与部署重跑) · [部门正式模型](../artifacts/.responsibility-layout-implementation/live-readonly-hr-department-original-metadata-confirmed-proof.json) · [非标书样本筛选](research-responsibility-based-directory-layout.md#两个项目的正式页面入口与发布样本) · [原请求核验实现](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L660) · [原回执定向复验](../artifacts/appworks-implementation-takeover/g2-original-outcome-research.log)

**B · 正式导航和无应用入口的读取边界。** 当前平台菜单从页面登记得到「入驻管理」，路由解析为无应用目录，投影结果无项目身份。隔离验证表明，现有菜单读取在缺应用 ID 或导航根 ID 时均在本地拒绝，零请求。提供两个正式身份后，wire 按两者寻址，消费者得到授权节点及上下文。另一个已登记的分页权限菜单接口也以系统和用户为输入。现有合同可复用在取得受托应用及导航根后的个人节点核验。启动前仍需服务方给出无应用域中按当前人和有效委派发现入口的正式读法及应用、导航根、获准节点与委派版本的关联。收到后先对同一企业的获准人、未获准人做目录对照，再在实际应用中用现有授权读取核同一节点。隔离对照 1 项，现有 wire 和 DataView 消费者 10 项通过，实服请求为零。[路由执行域](../src/platform-adapters/application-access/application-scope.ts#L21) · [菜单读取合同](../backend-api-contracts/endpoints.ts#L590) · [目录对照](../artifacts/appworks-implementation-takeover/g2-platform-pre-application-contract.log) · [授权回归](../artifacts/appworks-implementation-takeover/g2-navigation-authorization-wire-recheck.log)

**F · 非标书冷开候选复核。** 核对 12 月 4 日的 61 项正式目录和次日按原键回读的两条配置节点。「AI 交付工单系统」的 `F70CE533A11B9A1F10D01B8C24D5B305` 已具菜单开关及主场景，历史证据中的当前人缺该配置入口，发布指针缺清单。「软件项目管理」的 `126A5E370318B6F5F1448D57CDCA25C9` 另外缺菜单开关。两者均停在原导航入口预检。以同样条件调用现行收据解析器，隔离验证只补清单仍缺正式入口，只补入口会停在缺清单，两种情况均未请求任何快照。5 项对照通过，输入中的工具、场景名与版本值为隔离值，正式原键及各条件来自原证据。仓内 27 份退役接口对账页面（含 `engineering-pm` 的 2 份）通过配置校验，其回归用途由目录合同界定。可让发布方优先核 AI 工单原节点是否已有四段完整指针，并提供同一节点的正式直链和获准测试者；接受其他具备相同前提的非标书节点。本轮网络请求为零。[按原键读取的既有证据](../artifacts/.responsibility-layout-implementation/nonbid-original-entry-browser-20261205222058499.json) · [现行收据复验](../artifacts/appworks-implementation-takeover/g2-nonbid-publication-sample-replay.log) · [接口对账样本合同](../backend-api-contracts/characterization-fixtures/pages-config/README.md)

#### WO-10 发布预检的本地验收（2026-12-09）

本工作令对应用户批准的 WO-08 补排一批，范围为同一正式模型中已删除的 v1 命名树视图。

主仓 `main@a64fd59d0` 改前 `pnpm run typecheck` 退出 0。改前两项包级反例和三个工作台时点反例失败，旧默认别名对照通过。修订复用同一编译器运行视图身份、默认别名和正式模型 ID。预检记录已匹配的候选树，在 v1 同一工作模型范围内查遗漏。冷开和装配时发现删除均零工具快照、零工作 manifest；指针准备时保留已确认快照，零指针切换。v2 原集合核对及已发布 Plan 冷读保持原合同。

数据包类型、跨层 `verify:cross-layer` 分别 49、170 项，数据包 69 套 1,696 项，相邻场景生成、装配及发布读取 3 套 122 项通过。按 builder 源规范运行 ClassModel 生成并回查相关声明。依赖闭包的四个无源码变化分片按生成前字节恢复。定版 `pnpm run verify` 退出 0。一次根全量 `pnpm run test:run --silent=true --reporter=default` 为 848 套 14,578 项，退出 0，耗时 809.67 秒。证据为源码、包和原页面挂载隔离响应，正式服务验收按阶段恢复条件推进。[改前反例](../artifacts/appworks-implementation-takeover/wo-10-red.log) · [跨层](../artifacts/appworks-implementation-takeover/wo-10-cross-layer.log) · [数据包](../artifacts/appworks-implementation-takeover/wo-10-spark-data.log) · [相邻消费者](../artifacts/appworks-implementation-takeover/wo-10-consumers.log) · [声明生成](../artifacts/appworks-implementation-takeover/wo-10-class-model.log) · [门禁](../artifacts/appworks-implementation-takeover/wo-10-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/wo-10-full.log)

### 2026-12-09 解除模型绑定后的 Plan 范围

设计器确认解除原生绑定并保存后，工作定义只移除该表和其配置，正式模型及字段保留。原设计套件的明确回执及丢回执两组均复验通过（2/2，另 62 项未选中）。发布装配按 `plan.models` 请求正式模型。若正式模型被删除，装配因原模型身份不匹配而停止，快照和指针均为零；只解除工作绑定时，正式模型仍可定位，旧 Plan 通过预检，带回已解除的命名树并写入发布指针。[解绑操作](../src/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue#L752) · [范围校验](../packages/spark-project-model/src/scenario/scenario-view-config.ts#L389) · [正式模型装配](../src/platform-adapters/data-space/runtime.ts#L557) · [设计器复验](../artifacts/appworks-implementation-takeover/g2-unbound-workspace-design.log)

只拦旧 Plan 的命名树仍留下新生成路径。当前 builder 接收整个正式模型目录；重造 Plan 后，即使已没有解除绑定模型的显式视图，编译器仍为该模型装配默认 DataView。旧页面规则引用该默认视图时，原工作台也通过并切换指针。完整修复须同时收敛生成模型集合及发布预检。以 `ScenarioViewConfig` 确认的已保存原生工作定义为边界（`schemaVersion >= 2` 且明确声明 `resourceRelations`），从正式元数据中仅将已绑模型及其字段投影到运行 Plan。待发布候选与该工作模型集合双向比对。保留所有有效绑定之间的原生关系及命名视图；依赖指向已解除模型时明确诊断。旧已发布 Plan 和无工作来源的 Plan-only 路径沿既有读契约。新候选的 Plan 文件格式可沿现行版本。[生成输入](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L581) · [默认视图装配](../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L257)

采用同一正式模型装配器及原发布工作台做 9 项隔离对照，退出 0。旧候选及重新生成但带隐式默认视图的候选各写入 4 个快照、1 份工作 manifest 和一次指针。模型集合预检阻止旧候选；按绑定集合重造后，页面仍引用解除模型的默认视图也会被拒绝。两种拒绝均零快照、零工作 manifest、零指针。去掉无效引用后的合法发布、Plan-only 路径以及保留的模型和原生关系均通过。实际业务请求为零，验证范围限当前源码及隔离夹具。两次夹具调试分别补齐编译器导入和候选检查分支匹配。[九项对照](../artifacts/appworks-implementation-takeover/g2-unbound-tree-view-workbench.log)

**现行登记的兼容边界。** 按正式系统场景清单，使用 `ScenarioViewConfig` 实际解析 46 个登记场景。21 个同时具备原生版本和关系声明，25 个沿用兼容定义。`agentWorkflowFiles` 有 `schemaVersion: 2`，缺原生关系声明，单看版本会误归为原生。`workflowEditor` 的 Plan v2 正式文件及命令来自既有扩展资源，工作定义也走兼容分支。原生场景中 `cacheManagement` 有正式模型别名，5 个场景同时登记文件或命令。拟在原生分支按稳定模型 ID 核范围，并让文件及命令保留各自资源策略。已登记原生样本的关系数组均为空，有关系的情况另由两模型保留的对照覆盖。本轮盘点只读取仓内登记及配置，实服请求为零。[场景登记](../config/pages/system-scenarios.json) · [解析合同](../packages/spark-project-model/src/scenario/scenario-view-config.ts#L106) · [实际解析结果](../artifacts/appworks-implementation-takeover/g2-native-plan-corpus-probe.log)

**正式模型别名对照。** 使用原生工作定义与同一正式模型装配器，验证两个场景表可用别名定义关系，页面可用正式模型名解析命名视图。当前 Plan 生成和文件解析均成功，独立装配因关系中的表名还是别名而拒绝。隔离输入按两个已匹配的正式模型 ID 投影关系端点，独立装配保留两端 ID、过滤表达式和同一页面绑定。1 项对照通过，实服请求为零。拟排工作令应覆盖这组保留关系，工作定义中的别名继续可用。[关系生成](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L166) · [关系装配](../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L235) · [隔离对照](../artifacts/appworks-implementation-takeover/g2-native-plan-alias-relation.log)

**设计器保存与独立读取对照。** 在原设计会话中通过 `DataTableBindingDefinition` 确认解除数据表绑定，沿现有保存完成回调生成 Plan，经 FileResource 精确回读并从新实例装配。现行保存分别在仍有一个工作表、工作表已全部解除时，都把两个正式模型写进 Plan。隔离范围候选分别生成一个模型和零模型，独立实例均可重开，保留的订单视图对夹具查询返回原记录。四组各保存一次工作文件和一次 Plan，数据库写请求及实服请求均为零。正式元数据当前仍由宿主读取并核实，范围收敛可落在共享生成器。[设计保存入口](../src/platform-adapters/data-space/view-design/design-session.ts#L143) · [Plan 文件输入](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts#L139) · [实测日志](../artifacts/appworks-implementation-takeover/g2-native-plan-design-save.log)

**登记资源的读取回归。** 用真实登记函数核对 46 个场景，正式独立 Plan 的扩展资源表仅工作流编辑器声明 `WorkflowLayout` 和 `WorkflowExecution`。其他场景保留各自现有的场景装配。原读取器用例复验通过（1 项，69 项未选中），覆盖布局文件的原读取结果、拒绝处理及执行命令视图的正式键。拟排范围保留该 Plan v2 入口。[资源登记](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts#L33) · [读取回归](../artifacts/appworks-implementation-takeover/g2-workflow-resource-plan-reread.log)

**正式模型注册名与工作绑定对照。** 在相同模型 ID 的正式注册名已变、已保存绑定仍为原名的隔离状态中，旧 Plan 已因正式装配校验而停止。使用新注册名生成的 Plan 可在现行原工作台发布，尽管保存的工作绑定仍是原名。缺少当前工作模型的旧 Plan 在页面规则未引用该模型时也可发布。追加的隔离校验按工作绑定的正式 ID 和注册名双向核对，这两项均在首份归档前停止，零快照、零指针，已同步注册名的方案正常发布。工作表别名沿用原装配约定。6 项原工作台隔离对照通过，9 项未选中，实服请求为零。正式改名来源与原配置续办回归 69 项通过。[装配身份校验](../src/platform-adapters/data-space/assembler.ts#L289) · [工作台对照](../artifacts/appworks-implementation-takeover/g2-native-plan-work-binding-identity.log) · [改名回归](../artifacts/appworks-implementation-takeover/g2-model-rename-reference-recheck.log)

**WO-11 已批准实施，预算一批。** 来源第 04、20 包的 F 阶段。范围限 Plan 生成的正式模型与字段集合、保留关系的正式端点映射、共同发布预检、包及原设计和工作台消费者回归、适用生成声明。退出时核解除部分及全部工作绑定、源模型删除、两个仍绑定模型之间的原生关系（含场景表别名）、旧版独立读取、工作流 Plan v2 资源和合法发布。分别验证多余或缺失的绑定、注册名不一致和解除绑定后仍引用默认视图的候选在首次归档前拒绝。通过影响面定向、跨层、工程门禁及一次定版全量。

主仓 `main@6553ea0ff` 实施前根类型检查退出 0。生成、预检共用原生工作绑定边界，按正式 ID 和注册名核对模型范围，且将保留的工作关系端点映射到正式注册名。当前包测试验证部分、全部解绑，正式模型缺失、候选模型缺失、注册名不一致、别名关系及旧 Plan 读取。工作台测试验证旧候选含已解绑模型和新候选页面仍引用已解绑默认视图时，首次归档、工作 manifest、指针均为零。原设计入口和工作流 v2 加载器纳入定向回归。一次独立只读审查未发现阻断缺陷。原设计保存至 Plan 文件再独立冷读的端到端证据沿本节上方的隔离对照，当前回归覆盖实际入口与包级冷读，分别取证。缺失模型及注册名不一致的零归档只在历史工作台隔离对照中逐例观测，当前候选直接验证共用预检。[当前证据](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)

**发布指针的跨会话并发边界。** 原编辑器保持打开，另一个保存仅替换隔离存储中的工作定义，候选 Plan 字节保持原样。发布开始前和首次装配期间的解绑均由正式文件回读发现，零快照、零指针。最后一次工作文件回读之后，在正式模型复核或指针 owner 准备编辑期间解除绑定，均未再次读取该文件，原候选仍切换指针。5 项对照（含无变化）通过，15 项未选，实服请求为零。初次对照缺少必需的默认视图，补齐后对照均使用可装配的工作定义。提出的模型集合校验可处理已读取的冲突。若工作定义可能独立并发修改，发布服务方需在指针提交时核同一应用、原蓝图节点、原指针及本次预检所读各工作来源的正式版本或摘要，返回明确冲突或可按原提交核验的结果。恢复后用两个隔离会话在指针请求前后分别交错，确认冲突时旧指针保持且已归档版本可核验。[最后一次来源回读](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L793) · [指针提交](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L158) · [时点对照](../artifacts/appworks-implementation-takeover/g2-native-plan-working-source-timing.log)

## 五C、分级执行、独立验收与自动排令（本轮用户授权）

本节接续现有候选，适用于[台账 01–20 工作包矩阵](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)及其 A–F 恢复条件的闭合；分母不增不减。它替代本计划中“每令完成即停止、未得到下一条指令不开始下一令”及“新发现一律等待排定”的调度限制，允许在已授权范围内自动研判、排令、实施和复核。提交、推送、实服写入、破坏性公共合同变更及范围外事项仍依各自明确授权，不由自动排令取得授权。既有记录已明确要求另排、待确认或待补授权的条目，即使属于矩阵内也须先取得对应专项决定；例如整表解绑及其 Plan 模型集合范围，不因本节自动排令而视为已经批准。

| 角色 | 职责与交接条件 |
| --- | --- |
| 高阶研究与调度 | 从当前源码、正式合同和已有证据研判问题，标明所属 01–20 包及 A–F 阶段、业务影响、证据层级和可执行依赖；产出有编号、范围、预算、定向验证及退出条件的工作令。先验证共享层与标准能力，再决定页面改动。 |
| 低阶实施 | 只按已定案工作令修改，保留现场并复用既有入口和真源；提交候选改动、差异、验证命令与退出码、候选指纹及未解决项。不能自行扩展合同或宣布验收通过。 |
| 高阶独立验收与返修 | 由未承担该候选实施的高阶执行者对实际差异、原入口、受影响消费者及退出条件独立验收，不能只采信实施者汇报。失败时给出可复现证据和限定返修单，交低阶实施者返修后再次独立验收；通过后由高阶出具验收判定，交当前持写权者更新同一矩阵和 A–F 证据状态，调度者回读确认登记与判定一致后再派下一令。 |

**单写者与候选接续。** 全程只使用 `D:\SPARK_AppWorks` 主仓工作树，不新建或切换额外 worktree。每次研究交接、实施接管和验收前核对分支、HEAD、暂存、未暂存及未跟踪文件；研究与验收只读，同一时刻仅一名实施者持有写入权，包含文档、生成物和验证会写入的文件。写入权须明确交接，禁止两个实施者并写。沿用[既有候选与日志指纹](../artifacts/appworks-implementation-takeover/g2-delivery-candidate-fingerprint.json)，交接记录列出工作令、写者、基线 HEAD、当前候选路径及逐文件 SHA-256、相关日志摘要；历史日志只有与其对应候选及实际验证范围一致时才可复用。发现指纹变化先归属差异、重核受影响结论，不覆盖他人改动、不以旧日志冒充新候选验收；无关现场原样保留。

**新发现的自动判定。** 高阶先将发现回填到原包和阶段，判明业务功能／硬性合同缺口、可后置加固或实现形态差异；测试缺失本身不算回归。高阶出具归属和排令判定，由当前持写权者登记；调度者回读登记并核对授权及依赖后派令。重复问题合并到同一证据条目。已授权范围内、依赖齐备且本地可做的真实缺口直接生成有界工作令：当前候选返修优先，其次遵循已有队列和依赖顺序，同等条件按包号及阶段顺序推进。实现形态差异不自动制造任务；授权外事项记录并等待用户决定，不扩大 20 包分母。隔离夹具、工程门禁和实服证据分别判定，禁止以本地通过关闭 A–F 的实服条件。

**受阻、等待与终止。** 某令缺正式合同、样本、发布、权限或外部写入授权时，记录责任方、缺少的具体输入、现有证据和恢复首验，冻结该受阻部分，释放写入权并转到下一项依赖齐备的工作；同令独立部分须拆出明确范围后才继续。所有剩余项均外部受阻时，记录一次“等待新输入”并停止实施派令、验证和重复研究，保留低频的新输入检测；检测只判断输入是否新增及是否相关，无新输入时保持等待，不靠定时续跑反复开工，也不把受阻算作达标。只在收到相关新输入或候选实际变化且足以影响原判定时重新评估对应项，从原指纹和恢复首验接续。待 01–20 矩阵及 A–F 所有约定退出条件均有适用证据、独立验收通过且无待返修项时，记录全部达标并停止调度；不自动新增目标或开启下一轮。

## 六、熔断检查

出现任一情况即停止并请用户检查：提交与工作令或清单条目对不上；同一主题 3 批仍未消除受阻条件；未经判定就恢复或改动他人提交；非出口批次跑全量测试；改动超出工作令允许的范围。

## 七、验证

文档变更运行 `pnpm run verify:docs`。工作包矩阵和合并回归清单经用户确认、首个工作令按格式排定，仅标志原纠偏初始化收口。五C 的执行机制持续有效，直至其总退出条件满足；或等效迁移至后续正式规约，核对职责、授权边界、候选接续、排令、等待及终止规则均完整保留，并回读迁移后的正式内容确认生效后，才将本方案改为 `superseded` 或按规程删除。
