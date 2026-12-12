状态：implementing

# 系统页导航与实际主场景对账

应用导航按正式授权节点确定入口，PageRuntime 根据该入口和已登记的页面调用装配主场景和伙伴空间。本方案先保证原生页在查询前消费正确的场景，再按业务合同接通备用入口。涉及第 01 包宿主、第 06 包字典、第 09 包逻辑视图、第 10 包数据工作流、第 15 包报表及第 16 包业务审批。 [D99 既有验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-system-page-scenarios-20261125)

## 当前断点

- D99 授权导航确认六组同路径、不同主场景。报表和流程模型两组曾在明确选中备用节点后仍查询固定主场景并进入 ready。路由已解析正确 `nodeId` 与 `blueprintScenarioId`。`useFeaturePageRuntime()` 把后者加入 watcher，装配时只使用页面的固定 `scenarioId`。其他四组有各自的场景装配行为和缺口。 [六组证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-system-page-scenarios-20261125)
- `identityHost` 允许隐藏伴随页借用正式宿主节点。流程待办的登记 `dataSpaceId` 为工作台 `A5BAD…`，宿主为流程监控 `E328…`。登记投影只传 path 和 hostPath，动态路由通过宿主节点生成 `blueprintScenarioId=E328…`，因此这两项身份不能用简单相等处理。流程办理和运行详情的登记仍使用监控场景，另声明设计、工作台为伙伴。应用授权申请借用“我的申请”节点和其主场景，请求提交与应用候选分别走另两个明确的伙伴 DataSet。 [登记与宿主](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#system-page-companion-scenario-20261125)
- 报表工具规则中的列表、筛选、版本和模型选择指向 `FB291…`。流程模型页面的用户选项指向 `87F0…`，其设计资源另绑定 `6E462…`。只替换装配函数中的参数会留下这些绑定。两组备用场景的正式配置仍缺证。现有报表页面测试模拟共享运行装配，流程列表合同测试查看源码字符串，须补正式路由与真实共享装配联合用例。 [装配与绑定核对](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#system-page-companion-scenario-20261125)

## 第一阶段 在原生宿主进入查询前核对场景

普通系统页按本次解析出的正式 `blueprintScenarioId` 核对页面要求的主场景。伴随页保留正式宿主的节点和 `blueprintScenarioId`，明确登记自身 `dataSpaceId` 时由现有登记随路由身份带入独立的伴随页数据场景。伴随页未独立声明 `dataSpaceId` 时沿用所属调用的正式宿主场景。登记提供装配选择，查询权限仍由该场景的当次正式查询提供。任何 URL 参数都不能新增或替换这些身份。

固定组件消费其明确支持的实际主场景。场景缺失或与契约不符时，在调用场景装配器前报出节点和场景冲突。无待处理操作时，由 `NativePageRuntimeSession` 释放旧调用。已有待处理操作且导航身份变化时，保留原实例，先撤销旧注入和就绪显示，通过原代次失效检查拒绝迟到结果。原操作允许离开后，由明确重开释放实例并装配当前导航。移动办理、业务详情与移动待办保持各自正式入口，登记缺少宿主关系或主场景的，先查现有正式授权绑定，再判定该路径可否运行。夹具中的 `meta` 仅提供隔离证据。

隔离候选已有 6 项实际路由到共享宿主的定向对照。流程待办使用原登记和正式动态路由生成宿主节点及独立伴随场景，四个业务标签均走真实页面与原视图。连同企业授权、流程详情和其他已登记系统页，10 个文件、147 项通过。当前证据支持查询前的身份校验。备用场景业务规则、隐页部署登记，以及实际主键与授权仍单独核验。 [主场景候选证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#system-page-companion-scenario-20261125)

与父页面可路由候选联合后，岗位管理的忙碌切域回归检出演进版本提前释放原实例。修订共享宿主的区别处理，并补 `tests/runtime/organization/job-management/job-management-page.test.ts` 核对跨域时清除旧就绪状态、保留原实例以及明确重开后的释放。路由、菜单、登记及实际页面等 8 个文件、184 项隔离回归通过。 [联合证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#system-page-companion-scenario-20261125)

主仓入口优先落实首阶段。导航直接比较作用域、节点、正式场景及伴随场景身份，旧实例只有在自身有效身份下保留就绪。最终 14 份目标代码及用例读入根类型检查均通过，写入前逐文件对照指纹。

主仓首轮定向 10 文件、205 项及 `spark-app` 包级 83 项通过。扩大消费者后发现文件管理夹具以页面导航 ID 冒充仓内文件场景 ID。新增核对 `tests/runtime/page/semi-structured/file-data-resource.test.ts`，由现行 Vue 登记和实际动态路由提供各自身份，完整保留原文件下载、删除和回读对照。首次扩大结果为 311 项通过、1 项该夹具失败，修订后再跑受影响消费者。

| 文件 | 拟改职责 |
| --- | --- |
| `src/registries/vue-page-registry.ts` | 从已有 `identityHost` 登记投影该隐页明确声明的 `dataSpaceId`。配置结构和作用域保持现行合同。 |
| `packages/spark-app/src/router/dynamic.ts` | 将伴随页场景随已解析的宿主 owner 登记，保留现有正式导航节点选择、歧义拒绝和宿主蓝图场景。 |
| `packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts`、`packages/spark-app/src/router/system-page-identity/system-page-identity-pool.ts` | 只从解析成功的 owner 投影伴随场景。身份错误、配置变化及节点撤销时清除，纳入 owner 比对、路由快照和实例重建。 |
| `src/views/features/shared/runtime/use-feature-page-runtime.ts` | 在创建 `PageRuntime` 前核对实际调用场景与页面声明，使用验证后的主场景、完整伙伴集合和当前执行域装配。保留同身份的请求、脏状态及实例释放合同。 |
| `tests/app/config/vue-page-registry.test.ts`、`tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts` | 验证现行登记投影，按同路径不同节点选择不同蓝图场景，伴随页有独立声明时保留两项元数据，错误或撤销后无残留。 |
| `tests/runtime/page/runtime/system-page-identity-tabs.test.ts`、`tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts`、`tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts` | 覆盖新声明对实例复用的作用、监控身份与工作台主场景的正常组合，并验证同主场景的办理和详情。 |
| `tests/runtime/page/runtime/system-page-scenario-binding.test.ts`（新增） | 使用真实 DynamicRouter、报表和流程列表组件及共享宿主。只替换场景或服务边界，在装配器前观察准确场景及零错误查询，避免用模拟共享运行宿主证明本项。 |

### 第一阶段验收

- [ ] 批准后记录主仓和类型基线。两个同路径节点通过实际导航标记进入。正常报表和正常流程节点装配原主场景与已声明伙伴。备用节点无正式配置时显示场景错误，原固定场景零调用。无标记歧义、无正式场景、跨域标记不得派发。覆盖授权导航更新、已打开页独立重开和切换期间迟到结果。
- [ ] 在隔离环境验证监控宿主与工作台场景分离后仍可查询待办。办理、运行详情和企业应用授权伙伴空间消费保持原合同。移动办理及业务详情单独核对正式入口和登记，继续保留导航里得到的正式节点。覆盖同 URL 不同 `nodeId`、同节点替换数据声明及已有未保存草稿。实服待办和办理仍须确认 `WFOBJ_FLOW_FORM` 的正式主键。 [既有服务阻断](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)
- [ ] 回归共享原生宿主所有现行调用方。运行 `spark-app` 包级类型和测试、实际路由和消费者专项、根 `pnpm run verify`、`pnpm run test:run`。公开类型或成员变动按正式生成器和消费者核验。此阶段验收未接通备用场景业务，也未替代现有导航切换恢复待审方案。

<a id="repository-registration-gate"></a>

### 补充验收 仓内登记、场景配置与实际消费者（工程验收通过）

- 扩展 `vue-page-registry.test.ts` 和 `repository-scenario-resource.test.ts`，由现行登记枚举有效组件入口及每个独立场景。复用构建态仓内文件读取、`ScenarioViewConfig` 和公开场景现行入口，验证不存在的文件、内容身份冲突、重复路由及公开场景和应用场景分离。将相关既有入口纳入 `verify:page-design` 的固定离线测试集，保留历史样本门禁原范围。
- 用流程目录、流程设计伙伴的原配置和已有正式模型夹具，校验 `WFM_FLOW_MODLE` 的正式 ID 及各自命名视图，并核流程设计的节点与工作表等实际消费。加入同名模型与占位符文件互换的对照。按原调用和查询 owner 取证，配置来源仍用现有登记，禁止新增页面清单或另设模型定义。
- 复验现行页面入口与伴随页，保存、发布、个人授权及部署端正式视图仍按原阶段验证。 [隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#repository-page-config-gate-coverage-20261125)
- 固定门禁 16 文件、415 项，根 `verify` 和全量 772 文件、12,660 项通过，提交 `d2d7d628d`。
- 原生宿主首次读取、标准组件及本阶段两个应用授权页的行操作复用 `PageRuntime.resolveView` 完整键。独立命名的场景表仍按正式模型名查找，跨场景候选继续用现有完整绑定。
- 应用管理列表、表单及依附视图和入驻管理列表、企业配置、应用候选统一按正式模型解析。初始化命令同时核正式模型 ID 和同表回读，应用保存继续使用原视图的目标。实际页面回归、根门禁、773 文件 12,664 项全量及隔离构建通过，提交 `26f1a5407`。实服继续按原验收清单核验。 [原生页面证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#system-page-companion-scenario-20261125)

## 第二阶段 按正式合同接通不同主场景的业务入口

先取报表与流程各自备用节点的正式 pagedata 或 Dataset Plan、视图投影、查询和写入合同。报表同时核版本、候选选择、规则和弹窗保存；流程模型同时核目录用户视图、设计伙伴、关联键及相应办理合同。不同模型同名仍按正式模型 ID 核对。适用同一套页面逻辑时，统一绑定于已声明主场景及命名视图，并验证从规则到动作完整消费，不做字符串替换或按同名回退。

表和视图已证明各走自己的正式空间。字典和逻辑视图备用场景还涉及重复正式字段，逻辑视图和数据工作流备用目录还缺加载及编辑合同。按各自责任层取得配置、正式模型引用和命名视图，分别验证目录、编辑重开和实际下游。三者都保留不同节点及相关差距。 [六组现状与后台前置](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-system-page-scenarios-20261125)
