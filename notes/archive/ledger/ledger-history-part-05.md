状态：archive（自 [台账](../../data-space-retirement-ledger.md) 原文切出，第 5/12 块，不再更新；仍可作历史证据引用，是否现行以当前源码与实服回读为准）

## 2026-10-26 B2 TableAndView 旧路径 Router alias

- 按迁移路径保留要求恢复 `/DataBaseManage/TableAndView`。`config/navigation/vue-pages.json` 为现有正式 TableAndView Vue 页面显式声明 alias；启动配置将该声明传入 DynamicRouter，路由层把它设为唯一 canonical system-page route record 的 Vue Router `alias`，继续使用原正式导航 nodeId、pageId、blueprintScenarioId 和唯一 SystemPageIdentity owner。没有新增虚构节点或页面 owner。DynamicRouter 预检无 owner、重复 canonical owner、alias 与当前导航/现有 route 冲突及重复 alias；路由刷新撤销 alias，route snapshot rollback 保留 alias。
- 数据库目录“管理”入口改为从所选 `_base_dbInfo` DataView 行取得正式主键，按旧 URL 跳转，保留当前 tenant/app 前缀和目标导航 path 的 query/hash，只把实际目录主键写入 `databaseId`。`useNavigation.navigateToPath` 对已验证 alias 使用其 path 导航，不转成 canonical named route，也不由业务页面拼系统身份 marker。canonical 与 alias 仍按真实 route path、query、hash、scope、tenant、project隔离实例；alias 下 databaseId A/B 互相隔离，A→B→A 恢复原 A 实例。
- 有效 RED 在 `ignored/cache/b2-table-view-route-alias-red2.log`；主控独立复跑最初四项测试得到3个符合预期失败、1项通过。Vue Router 路径诊断保存在 `ignored/cache/b2-table-view-route-alias-diagnostic.log`，证明命名 alias 记录的标准行为；同 route record、同 query 的重复 push 不作为 path alias 失败，测试按 canonical DB-C → alias DB-A 避免该同位置导航假反例。
- 主控独立最终复跑 alias、数据库目录、system-page identity tabs/dirty 4文件49/49；`pnpm run typecheck`、8个目标文件 ESLint（`--max-warnings=0`）、`pnpm run verify:rules` 与 `pnpm run build` 均退出0，`git diff --check` 退出0。完整rules中的 ClassModel、lowcode contract 611/210、AI codegen 等均通过；保留仓内 AI model spec 2 warning/1 info。公开 `DynamicRouterOptions`/启动页节点合同变化后已运行 `pnpm run generate:class-model-surface`，ClassModel verify通过；正式生成输出有166个文件变化（542 insertions/406 deletions），主控抽查显示既有 TypeScript 内部 symbol 编号漂移与本次新增字段，保留未手改的完整正式生成结果。
- 只读复核“登记已有数据库”仍不能开放实现：普通新增 `_base_dbInfo` DataView 保存与物理已存在数据库登记是不同命令；当前 endpoint index 仅描述 `/api/Db/registerDB/{serverId}`、`string[]` body 和 `AjaxResult`，且标记为源码特征，不证明部署端映射/逐项回执。SPARK data 的 `bindDataSetCommandSubmit` 可承载命令，但实际部署请求和回执需在已授权 SPA 中只读捕获或取得正式部署合同。此审计没有发服务请求、登记或 DDL。
- **状态：旧路径 alias、主列表入口及自动化/工程门禁已完成，待台账提交；没有有效登录 SPA 标签，故未做线上旧路径验证。本批未修改/启动/部署 Java，未发服务请求或写业务数据。B2仍开放已有数据库登记及其真实回执、数据库删除引用完整性、连接测试线上合同/连通性、旧整页行为对照；总体数据空间整合继续 implementing。下一步优先取得已授权 SPA 会话做只读部署命令合同诊断；会话不可用时继续实施无需服务写入的剩余前端闭环。**

## 2026-10-26 最新远程整合、通用 AI 复核与 SPA 烟测状态

- 执行 `git fetch --all --prune`。当前 `HEAD=03a35bb22`，`origin/10-17=11ed2e806` 是当前 HEAD 的祖先，当前分支领先18、落后0；该远程无新提交需要合并。`github/10-17=7e288e7db` 亦是祖先；没有把与当前工作历史无关的 `origin/main` 合并进来。工作树产品文件干净；不重置、不推送。
- 对最新整合后的通用 AI 批量录入做低价模型只读复核：标准组件使用完整 `dataSpaceId@modelName@viewId` 解析当前 PageRuntime DataView，表单/候选表均由标准字段子组件绑定 DataView；`allowAIAdd`、输出列、类型和字段写权限一起构成候选白名单；用户只编辑 input DataView 的 `businessPrompt`，运行时核验 Agent 并将业务提示与获准字段 schema 作为 user message；确认候选写入目标 DataView/字典原 entries 草稿，最终仍由既有 DataSet 保存。系统提示词不是组件输入或用户消息字段；实际 Agent 配置是否固定仍取决于服务端合同，前端不能证明服务端管理行为。已有测试覆盖 message 字段与 `systemPrompt` 不被传递，未重复新增测试。
- 复跑结果：`tests/runtime/page/database` 13文件/188项通过；字典工作流和 AI host 2文件/51项通过；`spark-lowcode-api` AI data-entry 2文件/32项通过；`spark-component` AI 组件1文件/15项通过；`pnpm run typecheck` 退出0。一次不限 worker 的组合测试启动后无日志进展，已停止；改为 `--pool=threads --maxWorkers=2` 的分组命令后得到上述通过结果。日志保存在忽略目录 `ignored/cache/*20261026.log`。
- 真实 SPA 状态：原 IAB 标签不存在。启动本地 Vite 前端后，带租户的直接深链路由未在该本地项目导航注册，Vue Router 回退到项目首页；自动化树没有可操作业务控件，也没有可复用登录态。因此未完成已部署服务登录/读回/命令回执烟测；没有执行登记、删除、排序或 AI 写操作。Vite 已停止。自动化测试不冒充服务烟测。
- **Ruling：不因已知 endpoint index 或参考 Java 源码开放“登记已有数据库”实现。当前 SPA 不可用于只读捕获部署命令/回执，写入协议及逐项结果仍未确证；若猜 `/api/Db/registerDB/{serverId}` 或直接复用普通目录行保存，可能造成服务端误操作并绕过旧命令语义。待正式部署合同或已授权 SPA 只读证据，再按 DataSet/DataView 命令链实施；本轮无 Java 修改。**
- **状态：远程整合核对完成；通用 AI 和 B2 数据库相关自动化复核通过；真实 SPA/服务端 smoke 仍未完成。B2 已有库登记合同、数据库删除引用完整性、连接测试部署端点/连通性与整页对照继续开放；B1 AI 下游唯一性范围仍需确认正式约束来源。总体数据空间整合继续 implementing。下一步先恢复可用的已授权 SPA 会话做只读正式合同诊断，或按唯一台账剩余不依赖服务写入的前端闭环继续。**

## 2026-10-26 SPA 单页模式脏工作区离开保护

- 复核通用 AI 生命周期审计指出的“卸载兜底可能丢弃脏状态”：正常 SPA 单页模式离开由 `useTabPages` 的全局路由守卫在离开前检查当前 system-page instance；多页模式通过 KeepAlive 保留实例，关闭/批量关闭/切单页模式前分别做脏态检查。应用切换由 `ProjectNavigationGuard` 检查所有运行实例。`useDictionaryWorkspace.onBeforeUnmount` 的强制释放只覆盖身份/进程 teardown；当前导航路径可先阻断正常离开，无需新增第二份草稿状态或改生产生命周期代码。
- 由 `gpt-6-luna` 增加 `tests/runtime/page/runtime/system-page-dirty.test.ts` 回归测试：原 DataView dirty source 在单页模式下使路由跳转拒绝、保持原 URL 和 system-page instance；同一 source 清理后跳转成功。写者临时绕过既有守卫验证 RED，结果因导航未拒绝而失败，随后恢复源码；没有生产代码改动。主控独立复跑该文件，1文件/3项通过；`git diff --check`通过。原始日志在 `ignored/cache/task-spa-dirty-single-mode-route-guard-{red,green}-20261026.log`。
- 为当前正式烟测恢复本地 Vite 后确认 `/login` 表单可显示，租户选项为已授权企业；没有提交登录凭据或业务操作。导航深链路目标仍未通过本地导航注册，故真实后端 SPARK data 查询/回执烟测继续未完成；本地 Vite 已停止。
- **状态：新增 SPA 离开保护回归证据；现有生产守卫满足本场景，没有代码缺陷需要修复。数据库登记部署协议、AI 服务端Agent配置、字典完整范围唯一性仍依赖正式运行合同/会话。整体目标继续 implementing。**

## 2026-10-26 最新远程复核、重复约束边界与登录后 SPA 导航诊断

- 再次执行 `git fetch --all --prune`。当前 `HEAD=deb709146`；`github/10-17=7e288e7db` 与 `origin/10-17=11ed2e806` 均为当前分支祖先，本地分支相对二者分别领先10和20、落后0；无待合并的相关远程提交。`codex/ai-data-entry` 未配置 upstream；没有改分支配置、重置或推送。
- 由低价模型只读审计 B1 AI 字典批量新增重复约束：正式领域合同是对**当前已加载且可读的同一条目 DataView 行、编辑覆盖、暂存新增及本批候选**按既定 trim/case-insensitive 规则整批拒绝重复；`DataColumn.unique` 同样只校验本视图已加载/待提交行。没有源码、服务合同或线上证据证明跨分页、跨过滤或数据库全局唯一。保持当前 fail-closed 行为，不补扫全部记录、不启用错误的全局唯一声明；更广约束列为服务/业务合同缺口。
- 用户确认已登录后，在本地 `http://127.0.0.1:5273` SPA 只做导航和读取。应用列表加载正常，但进入“数据资产管理”触发正式导航错误：配置节点 `BD30E16E34BC2393D9C520C9DF0AE8AA` 的旧路径 `/DataCenter/ServerManagerment.html` 缺少明确工具目标；页面要求从导航菜单重新选择。对应 legacy path 在当前源码/配置没有明确映射，仓内只有独立的 `/dbms` 目录页与 `service-management-page` 页面注册。不得按 URL 文本猜测目标、伪造工具身份或绕过导航直接请求；本轮未进入目标业务页、未执行数据平台业务写入，也没有提交登录凭据。应用列表加载的具体请求链本轮未检查，不据此断言零 SPARK data 请求。
- SPA 阻断的下一步应取得该正式导航节点的明确工具目标/部署路由合同，再经真实 PageRuntime/DataView 做只读查询与保存回执烟测。已授权登录本身不能证明目标节点身份有效。数据库登记、删除引用完整性、连接测试部署端点/连通性及 B1 跨范围唯一性仍开放；总体整合继续 implementing。

## 2026-10-26 D99A 元数据应用启动与 TableAndView alias 修复

- 按“先整合最新远程提交”复核：本轮开始时 `HEAD=21f0a7895`，`origin/10-17=11ed2e806` 与 `github/10-17=7e288e7db` 均为祖先，没有需要合并的相关远程提交；未重置或推送。
- **更正前节的路由诊断范围**：节点 `BD30E16E34BC2393D9C520C9DF0AE8AA` 和旧地址 `/DataCenter/ServerManagerment.html` 出现在另一个“数据资产管理”应用（`00BE6ED455CD4BD7B785C61A12A1E67D`），不是用户原始 URL 的目标应用“元数据管理”（`D99A1DCE9894698799101EFD70F8FC76`）。不为 D99A 节点臆造该旧路径映射。正确目标 D99A 的实际启动阻塞是系统页 canonical path 有多个正式 owner 时，`DynamicRouter.assertSystemPageAliasAvailability` 仍强制 owner 唯一；数据库目录 alias 导航同时丢失已解析正式导航项身份。
- 由 `gpt-6-luna` 实施，不提交：alias 预检现在按 canonical path 分组，仅允许所有 owner 均为 page target 且 nodeId 唯一、scope/component/alias 声明一致的共享路由；`navigateToPath(path, node)` 接收实际 `RuntimeNavigationItem`，验证该节点在活动导航树中唯一且正式目标路径匹配，再通过 `useNavigation` 现有 named-route 机制保留 alias path、query/hash 并由框架注入 `__sparkNavigationId`。数据库目录按钮传入其已解析 `target.item`；不手写导航 marker，不添加第二路由或第二数据入口。
- 测试先行 RED：新加的同一 canonical page 多 owner 用例在旧实现报“系统页面 alias 正式 owner 不唯一”（1 failed / 5 passed）。主控随后独立复跑 alias、数据库目录与导航平台 3 个测试文件，46/46 通过；覆盖跨模块正式 owner、未携带 marker 的歧义拒绝、所选正式节点 marker、databaseId/query/hash 保留及单 owner 旧路径。一个 TypeScript 可选 `aliasOf` 收窄错误先由独立 typecheck 复现，增加明确守卫后复跑通过。目标 ESLint、`pnpm run typecheck`、`pnpm run verify:rules`、`pnpm run build`、`git diff --check` 均通过；build 保留现有 Rolldown pure annotation、CodeMirror ineffective dynamic import 与大 chunk 警告。公开导航上下文签名变更后运行正式 `pnpm run generate:class-model-surface`；未手改产物。
- 已登录 SPA 真实只读 smoke：复用本地 `http://127.0.0.1:5273` 中 D99A 元数据应用，在修复后的热更新页面成功进入原“数据字典”正式路由；列表显示 `Total 350`，其中此前保留的 `B1Sort_20261024_1925F4C2` 专用字典可见。页面源码沿 `LowcodeDictionary.loadCatalog → PageRuntime → DataSet.getView('_Base_DictType','default')` 绑定正式 DataView；本次未保存、删除或改写任何业务/配置记录。该 smoke 证明目标应用启动及目录只读显示，不代替 TableAndView alias 实际点击、B1 排序关闭重开、其他数据库命令回执或跨页面写入验收。
- 随后只读打开该 B1 字典的数据维护视图，正式 ID `327D74EC0ABC4196AA75C56D944B8201`，发现当前已有7条测试行：排序验收 A/B/C、AI 持久化 P/Q、通用录入保存 A/B。当前字典数据不是早期三条的隔离集合。表头按“编码”操作后，当前行序未形成明确可复核的编码升序；未触发“设置排序”或“保存数据”，关闭工作区且未改写任何条目。既有三行排序保存/关闭重开成功记录仍见本台账及 `notes/evidence/metadata-integration-20261024/b1-sort-live-acceptance.md`；本次混合七行观察不覆盖或冒充该历史验收，后续若需重测应另用专用隔离数据集，并先查清当前排序结果。
- **Ruling：不在当前含7条不同 smoke 目的记录的字典上再次执行批量重排。** 这是已保留的共享测试资源，且当前表头读回未形成清楚可核的升序；写入可能重排此前 AI 验收数据，无法单独证明三条 B1 目标。代价是当前构建的完整排序持久化仍未通过一次干净的真实 SPA 重测，现有历史三行验收不能替代当前版本复验。
- 本轮没有 Java 源码修改/启动/部署，没有直接拼 SPARK API 或绕过 SPARK data。`verify:rules` 的 AI model spec 扫描保留既有 2 warnings / 1 info；未扩大修复范围。正式生成器产生的 ClassModel 派生改动随当时实现提交；本条末尾的状态为准，不再将其记作待提交。
- **状态：D99A 元数据应用启动阻塞已由代码、自动化与只读 SPA 确认修复；本批代码、正式 ClassModel 生成结果与本条台账已提交本地分支，未推送。真实数据库 alias UI 点击、混合七行字典的排序复测、数据库登记/删除/连接测试服务合同、AI 服务端 system prompt 消费及更广条目唯一性仍开放；总体整合继续 implementing。**

## 2026-10-26 数据资产管理旧路径映射自诊断续记

- 静态核对旧节点 `BD30E16E34BC2393D9C520C9DF0AE8AA`：仓内除本台账和历史烟测记录外，没有其蓝图/节点原始配置副本，也没有 `/DataCenter/ServerManagerment.html` 的正式页面绑定声明。`vue-pages.json` 有隐藏的 `service-management-page`，标题为“服务器管理”，描述为 Metadata 项目的 lowcode 数据库服务器管理入口；它是语义上唯一可疑候选，但没有证据证明它就是该外部应用节点的正式 target，因此不能据路径名称直接改绑。
- 继续诊断后确认本地 SPA 登录态已经恢复。只读进入“数据资产管理”应用时，顶部显示 app `00BE6ED455CD4BD7B785C61A12A1E67D`，正文仍报“无法确定系统页面：原页面身份已失效，请从导航菜单重新选择”；其导航菜单未提供可选项。对该应用卡片只读打开“设置”入口返回提示“设置需要 lowcode 治理写入合同；当前只读接入不会调用旧 AppWorks 后端”，未打开/改动配置。因此 `/DataCenter/ServerManagerment.html` 仍不能与 `service-management-page` 绑定为同一正式身份；“服务器管理”仅为语义候选，不能凭路径猜测。
- 同一授权 SPA 会话返回 D99A 正式“数据字典”目录，只读打开 `B1Sort_20261024_1925F4C2`（ID `327D74EC0ABC4196AA75C56D944B8201`）。DataView 初始查询经 `POST /api/DataOperation/GetData` 返回 HTTP/envelope 200、Count 7；请求明确含 `rowid ascending, ordIdx ascending`，正式回读 `ordIdx 0/0/1/2/3/4/5`。点击标准表头“编码”后，升序 DataView 请求 `val ascending`，响应值序与界面一致：A、B、B1AI_0003_P、B1AI_0003_Q、C、G4S…A、G4S…B。表头按钮中心实测首击为 descending，下一次清除排序；通过升序图标执行升序，区分了操作命中区域与排序实现。未点击“设置排序”或“保存数据”；只改临时查询排序状态，关闭工作区且未写入业务数据。证据见 `notes/evidence/metadata-integration-20261026/b1-sort-live-readonly.json`。
- 组件合同复核：`RendererTable` 接受 `toolbar.children` 标准按钮配置；字典页把“AI候选/新增/删除/设置排序/保存/取消”作为该 toolbar 的 children，并不是额外自制第二套工具栏。真实读取/表头排序链没有发现客户端行重排旁路；排序参数由绑定 DataView 下发并与响应顺序一致。
- **当前状态更正**：真实 SPA 表头排序查询与返回/渲染一致已验证；B1“暂存设置排序 → 显式保存 → 同一 SPA 关闭重开正式读回”当前版本仍未实测。本次混合七行共享 smoke 字典继续不做排序写入。旧应用旧 URL 的正式导航身份仍缺部署/原始节点配置证据；不改路由映射、不访问该应用低代码治理写入口。总体整合仍在实施中。

## 2026-10-26 B1 隔离字典排序持久化真实 SPA 验收

- 在 D99A 正式“数据字典”目录通过标准工作区创建并保留专用字典 `B1Sort_20261026_IUVDPL`，正式 ID `C3C8B844AB3D4D4FA782568EE94BB353`。设计写入 `26952.2906` HTTP/envelope 200；正式目录回读 `26952.2907` 命中一条，条目回读 `26952.2908` 为零条。全程由绑定 `_Base_DictType` / `_Base_DictData` 的 SPARK data DataView 发起，网络只读观察；未直接调用业务 API。
- 经标准 DataView UI 新增 C/A/B 三行，初始 `ordIdx=1/2/3`；新增请求 `26952.2918` 只含三条 Added，正式默认回读 `26952.2920` 为 C/A/B。表头升序请求 `26952.2921` 返回并渲染 A/B/C；点击“设置排序”仅暂存本地编辑覆盖、零请求，草稿 `ordIdx=1/2/3`。取消后正式查询 `26952.2923` 回读原持久值 A=2、B=3、C=1，关闭保护恢复，证明取消丢弃排序草稿。
- 再次暂存并显式保存：请求 `26952.2924` HTTP/envelope 200，唯一目标表 `_Base_DictData`；Added/Deleted 均为空，Changed 精确为三条目标 rowid 的 `ordIdx`，无其它业务字段及设计记录。正式回读 `26952.2926` Count 3，A/B/C 的 ordIdx 为 1/2/3。
- 同 SPA 切换至 `px_lsq_status`（ID `D39BC0D2B65836CD7D80AC84C53C5B99`），请求 `26952.2934` Code 200、Count 7，无测试字典数据混入或写入。关闭后重开 B1 专用字典，默认请求 `26952.2942` 按 `rowid ascending, ordIdx ascending` 返回并渲染 A/B/C，ordIdx 1/2/3。整个重开窗口 8 个网络事件、0 个 Document 请求，URL 保持原正式 SPA 路由，未整页刷新；最终工作区干净关闭。保留测试字典和三条测试数据，不做删除。
- 完整请求/回执、字段范围、回读和边界记录见 `notes/evidence/metadata-integration-20261026/b1-sort-live-acceptance.json`。本结果核销当前构建的**隔离 B1 排序暂存、取消、显式保存、同 SPA 跨字典隔离及关闭重开持久化**烟测缺口，替代前节“当前版本仍未实测”的状态；此前七行共享字典只读观察保持历史有效，但不再代表当前排序持久化状态。
- **状态：B1排序闭环的真实 SPA 验收完成，测试字典按计划保留；未删除任何模型/数据。B1 AI 候选生成、删除引用完整性、下游消费仍开放，不能将完整 B1 或总体数据空间整合标为完成。旧应用旧 URL `/DataCenter/ServerManagerment.html` 的正式导航目标仍未确认。**

## 2026-10-26 B1 字典删除守卫状态对称回归

- 按全局引用覆盖仍未确立、删除守卫必须失败关闭的合同，新增 7 个参数化状态反例：`clearAll`、`resetState`、查询 `Loading`、查询 `Failed`、仅 definition 已加载、仅 entries 已加载、两视图均 `Loaded`。每种状态均断言 `canRemoveDefinition` 为 false、`removeDefinition()` 拒绝、两视图无编辑覆盖/dirty 草稿、保存 owner 零调用。没有把 fixture 行伪称为全局引用查询结果。
- 低价模型实施 RED 时以临时旧逻辑替身模拟“两视图 Loaded 即允许删除”：最终用例 `both-views-loaded` 失败，1 failed / 96 passed；恢复生产逻辑后 GREEN 为 97/97。日志位于忽略目录 `node_modules/.cache/b1-delete-guard/{red,green}.{log,exit}`。生产源码未改，测试为唯一代码变更。
- 主控独立运行 `pnpm --filter @spark-appworks/spark-lowcode-api exec vitest run src/platform/resources/dictionary/dictionary-workspace.test.ts`，97/97通过；`pnpm exec eslint src/platform-adapters/api/platform/resources/dictionary/dictionary-workspace.test.ts --max-warnings=0` 与 `git diff --check` 通过。
- **状态：字典删除拒绝在公开 DataView 状态转换下有回归覆盖；这只证明当前本地 fail-closed 防护不因视图状态打开，不证明全局引用完整性、服务端拒绝/级联或可以安全启用删除。引用完整性继续开放，未执行业务删除或线上写入。**

## 2026-10-26 数据资产管理默认页身份在线复核

- 从 D99A 的用户菜单进入“应用工场主页”，在“应用列表”点击正式“数据资产管理”应用卡片的“进入应用”。当前壳层显示应用身份 `00BE6ED455CD4BD7B785C61A12A1E67D`，但首页 URL 落在 `/t/NewApp/homepage/app-list` 并显示“无法确定系统页面，原页面身份已失效，请从导航菜单重新选择”；顶部错误提示关联节点 `BD30E16E34BC2393D9C520C9DF0AE8AA` 与旧路径 `/DataCenter/ServerManagerment.html`，目标身份无法从路径推断。截图 `notes/evidence/metadata-integration-20261026/data-assets-app-home-target-error.png` 保存该现场（SHA256 `88F7815CFFDFDA6BCE1C3F523CC99A2EAD8301596671F73EBE042FB459A29573`）。
- 通过同一应用列表官方入口返回“元数据管理”应用后，确认 D99A 正式首页为 `/features/data-platform/database-management/ui/service-management-page`，页面标题“服务器管理”，DataView 目录成功显示当前服务记录。由此能确认同名语义候选页属于 D99A 的正式页面；不能据此证明它就是 00BE 节点的原始正式目标，也不能将两个应用的路由 owner 合并。没有打开低代码治理写入口、没有改导航配置、没有业务写入或删除。
- **状态：线上复现确认 00BE 默认页身份/target 缺失，D99A `service-management-page` 仅为语义候选。正式映射仍待原始蓝图/导航绑定证据；保持不猜路径、不改后端/配置。**

## 2026-10-26 B2 dm_test 数据库连接 SPA 烟测

- 在已登录 D99A 数据库管理 SPA 中，从数据库列表明确选中 dm_test（数据库类型 DM，服务器“达梦数据库服务器”，主机 8.148.73.250，端口 5236，Schema PUBLIC，目录备注“达梦测试数据库”）。确认此前误选的 spark_payroll_newapp 已取消；未对其发起连接测试。
- 通过页面标准“测试数据库连接”入口打开目标确认对话框。页面显示账号 wangtao；密码保持掩码。单次点击“测试连接”后，SPA 显示 “[500] 数据库连接失败；根因：Invalid username or password”。失败后账号和密码输入被清空。没有再次尝试或改用其他数据库/账号，没有更改数据库目录记录或物理数据库。
- 本次仅证明当前部署 SPA 的连接测试入口返回该失败信息；没有证明 dm_test 物理连通、正式服务成功回执、数据库目录登记成功或 DataView API envelope 的完整网络细节。没有捕获请求 ID/网络回执，不据界面状态推断请求编号或后端服务实现。没有直接请求 API、Java 变更/启动/部署或业务数据写入。
- **状态：dm_test 连接测试未通过，错误为数据库用户名或密码无效；B2 物理连接验收保持未通过。账号来源、目标数据库连接凭据配置须从有权配置方核实后再安排一次专用测试，不猜测或重用其他数据库凭据。**

## 2026-10-26 D99A SPA 登录恢复诊断

- 上一 SPA 标签已失效；新建本机标签后，给定的正式数据库管理深链被应用重定向至平台首页，页面显示未登录。保留该标签供用户接管，未通过直接请求恢复登录态。
- 用户明确提供当前本机测试登录组合后，在 http://127.0.0.1:5273/login 尝试登录。表单租户列表可见“领码科技”；先提交表单当前显示值返回 [1003] 企业信息不存在：领码科技。从当次选项列表显式选中同名“领码科技”再提交，返回 [1004] 用户名或密码有误，界面提示剩4次机会。到此停止，不切换其他租户、不继续猜账号或密码。已清空表单密码字段；用户名与凭据未写入日志/证据文件。
- 登录未建立，不能继续 TableAndView alias 实页烟测或其他真实 SPA 读回。页面显式错误证明当前本地部署登录目标与提供的组合不匹配/不可用；不能据此判定服务端数据权限或数据库目录能力。
- **状态：TableAndView alias 在线点击、阶段A设计器真实布局/保存/重开与B2真实命令回执仍待有效 D99A 会话。下一次在线烟测须由用户提供/恢复该本地部署认可的有效登录态；已知无效组合不再重试。** 低价模型只读复核阶段A静态差异后未发现可凭源码安全直接改动的单项缺口；布局与完整闭环必须经SPA实际对照，避免猜改。

## 2026-10-26 数据库服务器目录标准筛选补齐

- 参考仓服务器管理页提供服务器名称、IP地址、类型三个筛选项；当前仓页面已有绑定目录 DataView 和标准 `RendererTable`，但 `RendererTable.filter` 未配置 children，实际没有筛选表单。按既有 `RFilter` / `RendererFilter` ClassModel 与实现合同补齐三个标准字段组件；`autoQuery:false`，用户点“查询”时才经已绑定 DataView 执行查询，重置后再次查询清空条件。没有增设页面查询状态、直接HTTP、第二查询owner或保存路径。
- 低价实施 RED 原始输出：`node_modules/.cache/server-catalog-search-red.log`，断言因筛选“查询”按钮不存在而失败；GREEN 后目标页面测试 9/9。新增运行时测试验证输入阶段零请求、正式请求 owner `Base_serverInfo` 的 `Filter` 值、DataView 过滤表达式和重置请求 `Filter:null`。实施者 scoped ESLint/typecheck 通过；主控独立复跑目标测试 9/9、数据库目录宿主回归 13 文件189/189、scoped ESLint、`pnpm run typecheck`、`git diff --check` 均通过。测试有现存 renderer registry 重注册 warning 与预期的失败回执夹具日志，不影响通过结果。
- 实现文件：`src/views/features/data-platform/database-management/ui/service-management-page.vue`；测试：`tests/runtime/page/database/service-management-page.test.ts`。本次未修改公开 ClassModel 声明，无正式生成物需要刷新；无 Java 修改、后端服务启停、线上写入。
- 参考仓 `DEFAULT_DB_TYPES` 还含 `DM`，当前 `DATABASE_SERVER_TYPE_OPTIONS` 不含 DM；当前服务器目录中曾读到 DM 等类型。类型筛选选项是否应由正式枚举/选项 DataView 消费、及完整类型集合仍需沿正式 SPARK data 元数据源核实。本批保留此差异，不扩写硬编码类型，也不宣称类型筛选已完全覆盖所有服务端值。
- 当前 D99A 会话登录仍未成功，故此修复只完成源码与夹具级请求验收，未进行部署 SPA 中的筛选点击、服务端过滤结果实测；不能以本地测试代替真实应用证据。
- **状态：服务器目录名称/IP/类型标准筛选已接入 DataView 并通过本地门禁；DM 等类型选项合同和真实 SPA 端到端结果待核。**

## 2026-10-26 服务器目录筛选真实 SPA 复核

- 复用当前有效的 D99A SPA 会话，从应用列表进入正式“元数据管理”后到达导航页 `features/data-platform/database-management/ui/service-management-page`；应用身份显示 `D99A1DCE9894698799101EFD70F8FC76`。没有再登录、刷新整页或改导航。
- 真实目录默认查询显示 5 行；其中正式目录行的 Type 包含 `DM`、`KINGBASE`，与四种静态候选不一致。展开标准筛选组件后可见服务器名称、IP地址、类型三个控件及查询/重置按钮。输入名称“达梦”后执行查询，筛选摘要显示“服务器名称 包含 达梦”，正式列表仅回显对应 DM 服务器一行；输入 IP `192.168.124.142` 查询后，摘要显示 IP 包含条件，正式列表仅回显对应 PostgreSQL 服务器一行。名称与 IP 两条读查询均按当前 SPA DataView 更新结果，没有新增/修改/删除操作。
- 类型下拉实际只提供 MySQL、SQL Server、Oracle、PostgreSQL 四项，未提供目录中已有的 DM、KINGBASE。低价只读合同核查确认 `RendererFilter` / `FieldSelect` 支持绑定筛选 DataView及动态 `optionDataViewKey`，但仓内没有确认可代表服务器类型的正式选项模型/DataView；不能以当前目录行推导全局枚举，也不能擅加 DM/KINGBASE。由正式模型/服务合同确认存储值、显示名和支持状态后，才可决定静态枚举或绑定现有权威 DataView。
- 使用“重置”后再次显式查询，正式列表恢复全部 5 行且筛选摘要清空；结束时没有筛选残留。两次筛选中间出现短暂旧表格是异步读回时序，后续最新 DOM 状态显示相应过滤结果；未将旧快照误记为最终结果。真实网络请求 ID/请求体未由本次浏览器观测工具取得，故请求字段级线上证据仍以本地 DataView 请求测试为准：目标测试9/9通过，数据库目录回归13文件189/189，typecheck、scoped ESLint、diff检查通过。
- 本次没有保存、登记、删除、测试数据库连接或变更服务目录。当前状态：名称/IP筛选部署端结果已验证并可重置恢复；类型候选和正式权威选项来源未闭合，真实 Type 条件查询未执行；本地修复已提交 `470a7b125`，本节仅为烟测台账追加。

## 2026-10-26 TableAndView 正式 SPA 入口只读复核

- 由 D99A 元数据管理 SPA 左侧“表和视图管理”进入，URL 在同一应用导航中解析为 `/features/data-platform/database-management/table-and-view/ui/table-and-view-page`，无整页刷新。首屏数据库目录显示 Total 31，证明该导航页可正常装配并显示目录。
- 选中目录明确标注为测试的 `dm_test`（正式数据库目录 rowid `22D7FFAB908C4C5A87C6AA79414DEB56`）。当前行获得 `current-row spark-selection-row`；视图 DataView 正式读回 `viewtesst` 一条。选择该视图后字段区域正式显示 Total 14，字段列与行内容（包括 description、flowstate、ReportID、id 等）均由页面呈现。物理表页显示 No Data。没有点注册、设计、删除、刷新等写入入口，没有执行数据库连接测试，没有保存任何模型、视图或字段。
- 该结果核实的是 D99A 当前正式菜单到本仓 TableAndView SPA 页面，以及 `数据库目录 → 视图 → 字段目录` 的可见读回链；不证明此前失效的其他应用旧路径 `/DataCenter/ServerManagerment.html` 应映射到本页面，也未获取当前 SPA 的请求 ID/响应体。部署页面的请求体级 SPARK data owner 仍以仓内对应 DataView 集成测试和运行时实现核对，不能把 UI 点击单独当作请求合同证据。
- **状态：TableAndView 正式入口与测试库视图/字段只读链已在 D99A SPA 实际显示；旧应用节点默认页映射、物理表正式查询以及写入类目录命令回执仍未验收。**

## 2026-10-26 登录恢复后的 alias 与七条字典排序请求/响应只读复核

- 当前 IAB 的 D99A 标签仍保有授权登录态，用户栏显示“王涛”；没有重输凭据。通过应用列表只读进入“数据资产管理”后，shell 显示 app `00BE6ED455CD4BD7B785C61A12A1E67D`，页面报“无法确定系统页面：原页面身份已失效”，可见导航没有目标业务项。故旧路径 `/DataCenter/ServerManagerment.html` 的正式 target 仍未确认，不能映射为 D99A 的服务器管理页。D99A 数据字典 path 不带 navigation ID 时也报“当前路径对应多个导航项”；使用当前已知正式导航身份 `EDB0E34486FFB903E896E5C281230961` 才读到目录。它验证了路由依赖真实 owner identity，不是跨应用 alias 证明。
- 在 D99A 正式数据字典目录只读打开共享烟测字典 `B1Sort_20261024_1925F4C2`（ID `327D74EC0ABC4196AA75C56D944B8201`），DataView 查询显示 7 行。通过浏览器 DevTools 只观察标准表头点击已发出的请求/响应：请求 `29596.3661` 为 `POST /api/DataOperation/GetData`，DataView 模型 `_Base_DictData`、`typeid` 等于该字典 ID、`val descending`；HTTP 200、envelope `Code=200`、`Count=7`，响应和 UI 均为 G4S_B、G4S_A、C、B1AI_Q、B1AI_P、B、A。请求 `29596.3663` 为同一 DataView 与同一字典过滤的 `val ascending`，HTTP/envelope 200、Count 7，响应和 UI 均为 A、B、B1AI_P、B1AI_Q、C、G4S_A、G4S_B。完整脱敏摘要见 `notes/evidence/metadata-integration-20261026/b1-sort-live-spa-readonly-20261026.json`；凭据头、服务端签名 key 等响应内容未保存。
- 表头第三态请求 `29596.3662` 没有排序字段，虽也返回 200/Count 7，但其结果次序与初始工作区显示的 `ordIdx` 顺序不同；按 DataView `setSort(undefined)` 合同，它只清除当前活动排序，不承诺恢复原配置。随后关闭未编辑工作区并在同一 SPA 重开同一字典，初始化请求 `29596.3672` 再次带默认排序，回包/界面均恢复 P、Q、A、B、C、G4S_A、G4S_B 的 `ordIdx=0,0,1,2,3,4,5`。静态源 `DictionaryWorkspace` 初始 `sortExpression` 为 `ordIdx asc,rowid asc`。因此确认了**新工作区打开默认顺序**，没有把单工作区清除态的无序回包误记成数据错误；用户可见清除是否应重置配置排序没有额外产品条款，本轮不改标准组件/DataView 合同。请求与回包脱敏摘要见 `notes/evidence/metadata-integration-20261026/b1-sort-live-spa-readonly-20261026.json`。所有动作仍为 DataView 查询/工作区关闭重开，没有行编辑、设置排序或保存。
- **状态：**旧应用 alias 目标仍待原始导航节点合同；七行字典升序/降序和关闭重开默认排序请求、响应、渲染均已在线确认；清除态遵循当前“清空活动排序”合同。本节全程只读。总体数据空间整合继续 implementing。

## 2026-10-26 通用 AI 录入 system/business prompt 合同复核

- 低价模型只读沿客户端链复核：字典“AI 候选”打开标准 `SparkAiDataEntry`；用户编辑的 `businessPrompt` 属于绑定 input DataView。宿主按 `VITE_AI_DATA_ENTRY_AGENTS` 租户映射选正式 Agent ID；会话只将业务提示、获准字段 schema、业务上下文和最大候选数序列化为 user `message`，提交请求 DataView 后由 `AiTurnResource` 发轮次请求。组件 props 不接受 `systemPrompt`；现有会话测试断言请求含业务提示/allowedFields 且 message 不包含 `systemPrompt`。这些证据支持客户端边界“用户只能输入业务提示，不能覆盖 system prompt”。
- 已对照仓内正式 Agent 配置 resource：有 `agentPrompt` 的配置 DataView/资源读取合同，并验证 system prompt 非空；但 AI 录入 Host 没有读取该配置。Host 读取的 Agent 目录白名单只有 id/name/description；`VITE_AI_DATA_ENTRY_AGENTS` 只校验 tenant→Agent ID 字符串。当前源码和 mock 测试没有证明部署映射 ID 实际关联的正式 Agent、`enabled` 状态或已批准 system prompt 内容/版本。服务端/部署配置不可由本地实现或 fixture 推定。没有修改 Java、AI Agent 配置、业务记录或调用真实 AI turn。
- **差距与下一步：**客户端 prompt 分离合同成立；端到端“固定系统提示词”仍需部署合同证据，至少只读回读租户映射 Agent ID、启用状态及批准提示词版本/摘要。可经正式 Agent 配置 DataView / 受控部署发布证据验证；不把 system prompt 下发给用户输入组件，也不新建第二套页面数据通道。B1 该 deployment contract 项保持 open，整体继续 implementing。

## 2026-10-26 登录恢复后只读复核与 B1 删除完整性审计

- 用户提供本地测试账号后，成功登录 `http://127.0.0.1:5273`，用户栏显示王涛。没有在本仓或台账保存登录凭据。
- 从应用列表进入“数据资产管理”后，shell 正式 app 身份为 `00BE6ED455CD4BD7B785C61A12A1E67D`；页面明确报节点 `BD30E16E34BC2393D9C520C9DF0AE8AA` 缺少明确工具目标，原路径 `/DataCenter/ServerManagerment.html` 不能按 URL 推断，页面提示原页面身份失效。此结果进一步确认该导航节点仍未修复，不能将其映射到 D99A 的服务器管理页。
- 切换到 D99A 元数据管理后，正式导航进入服务器管理对应 `service-management-page`（navigation ID `78C58A7FE34F2987267A1E8AF10B2990`），目录可见5行；随后用正式数据字典导航 ID `EDB0E34486FFB903E896E5C281230961` 进入字典目录，显示 Total 351。只读打开 `B1Sort_20261024_1925F4C2`（ID `327D74EC0ABC4196AA75C56D944B8201`），可见7条既有混合 smoke 记录；标准“编码”表头排序后的显示顺序为 `G4S_20261025_F721_B`、`G4S_20261025_F721_A`、`C`、`B1AI_0003_Q`、`B1AI_0003_P`、`B`、`A`。未触发“设置排序”或“保存数据”；关闭并同 SPA 重开后，默认显示顺序回到 `B1AI_0003_P`、`B1AI_0003_Q`、`A`、`B`、`C`、`G4S_20261025_F721_A`、`G4S_20261025_F721_B`。本次浏览器工具只提供 DOM/界面观察，没有获取请求 ID/响应体；请求级成功证据仍引用本节前的 DevTools 脱敏记录，不将本轮 UI 观察表述为网络包证据。整个烟测没有更改条目或模型。
- 低价模型对 `DictionaryWorkspace.canRemoveDefinition/removeDefinition`、DataView 查询/权限及现有测试做只读复核：当前 `allPages:true` 只覆盖某一模型/过滤的视图，不证明所有数据库记录、pagedata 配置和静态代码消费者已完整枚举；DataView 操作权限也不能扩大成跨来源扫描权。现阶段没有权威完整消费者目录/查询合同，继续失败关闭删除。若后续服务合同仍不具备全来源覆盖，作为服务缺口维持，不逐模型猜扫或用本地代码扫描冒充在线引用完整性。该审计未改文件、未调用真实业务写入或删除。
- **状态：**已恢复测试 SPA 会话并完成上述只读复核；旧 app 节点 alias 未解决，七行字典显示/关闭重开默认排序已再次目测验证，请求体级证据来自既有脱敏记录；删除引用完整性由源码合同确认不能安全开放。G4 通用 AI 候选写入、持久化和关闭重开有正式 SPA 证据；system prompt 部署关联、字典下游消费及全来源删除引用完整性仍开放，整体整合继续 implementing。

## 2026-10-26 字典下游消费与关系依赖资源通道审计

- 低价模型只读追踪已保存 `_Base_DictData` 条目消费。仓内找到的实际路径仅是字典数据工作区与 AI 通用录入目标；`LowcodeDataSpaceModelSourceReader.dictionaryFields()` 只读取 `_Base_DictType` 定义，产出字段策划信息，不读取条目。标准 `FieldSelect` 已有 `optionDataViewKey` 机制（`useFieldOptions.ts` 通过 `PageRuntime.resolveView` 解析候选视图），但没有发现正式业务字段/页面把 `_Base_DictData` 绑定成候选源的集成配置或测试。现有组件能力不能冒充正式下游消费闭环；缺少具体字段、数据集/字典身份、`val`/`rowid` 存储值及 `txt`/标签语义合同，不能擅造绑定。
- 另查得 `src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts::readRelationDependencyOptions()` 直接经 `LowcodeClient.requestResult('/api/DataOperation/GetData')` 查询应用级资源“数据关系依赖”，请求含 `Type: 字典` 并显式清空 `x-FormKey`。该方法尚未在业务页接线（仓内调用仅限测试），但属于当前低代码数据入口的绕行差距，不能宣称数据链全统一。
- 低价模型核 `DataView.bindQueryExecutor` 的公开资源绑定要求 DataSet 场景身份及 DataTable `resourceType/resourceId`；当前 `DataSpaceRuntimeApi` 的正式查询身份是 `scenarioId + modelName`，请求封包只有 Name，`bindModelView()` 也只接受已注册正式模型。`data-space-runtime-contract.ts:10`、`data-space-query-table.ts:164`、`data-space-request.ts:191` 均以场景标识组装请求，`data-view.ts:729` 的资源绑定也要求 DataSet 场景身份。现有合同无法准确表达该应用级无场景字典身份及 `Type: 字典` 语义。
- 权限是另一个真实缺口：正式 DataView 查询权限上下文从查询行的 `lingma_sys_params` 提取（`data-space-query-context.ts:65`）；当前缺失权限策略有默认 `allow`（`data-space-permission.ts:31`）。`readRelationDependencyOptions()` 的应用级响应只解析行与总数（`data-space-design-api.ts:210`），没有建立正式 DataView 授权结果，也没有定义缺权限时的安全策略。直接复用该 helper、套用 `DATA_SPACE_DESIGN_FORM_KEY`、伪造正式模型或新增页面私有 executor，都不能补出正式身份与权限合同。
- **Ruling：**保留此项为公共数据层缺口；先明确应用级资源的正式查询身份、DataView 执行 owner、权限结果/缺省策略、AppId 切换失效及分页回执合同，再迁移该 API 并补真实资源视图测试。理由是用户要求 SPARK data 唯一通道；代价是关系依赖字典候选尚不能用于页面关系编辑。本轮没有修改数据或 Java，也没有改写被审计入口。
- **状态：**G4 通用 AI 候选生成/保存/关闭重开已由既有 SPA 证据通过；完整 B1 仍因字典实际下游字段消费、删除全局引用覆盖和 system prompt 部署关联未闭合。当前实现中发现的应用级字典查询旁路已登记为优先架构缺口，整体计划继续 implementing。

## 2026-10-26 服务器目录类型筛选候选修正

- 低价模型先添加失败用例：目录筛选的 `Type` 选项应包含在线正式目录已观测到的 `DM`、`KINGBASE`，且筛选请求条件值沿现有 RendererFilter/DataView 链写入 `Type eq <值>`；测试同时约束注册字段枚举保持原值。首次运行两例均因候选缺失失败。
- 将 `DATABASE_SERVER_FILTER_TYPE_OPTIONS` 独立于 `DATABASE_SERVER_TYPE_OPTIONS`，仅服务器目录筛选组件消费新增的 `DM`、`KINGBASE`。注册表单、注册列和 `Base_serverInfo.Type` 元数据维持原候选合同；特别是没有将目录存在的 KINGBASE 推断为注册/连接 API 已支持。
- 主控复核并运行 `pnpm exec vitest run tests/runtime/page/database/service-management-page.test.ts`：11/11 通过；对三个改动文件运行 ESLint 与 `git diff --check` 均通过。未改 Java、未改公共 ClassModel 声明、未写入真实目录。
- **真实 SPA 烟测仍待做：**本轮 IAB 登录页已打开，但当前未登录。computer-use 技能禁止自动填写用户认证表单；因此没有声称筛选点击或真实服务端过滤已通过。用户完成手动登录后，沿 D99A 正式导航验证 `DM`/`KINGBASE` 筛选回包与列表结果。
- **状态：**代码修正及聚焦自动化验收完成；线上筛选读回待恢复授权 SPA 会话。服务端数据库类型注册能力仍以正式 API DTO 为准，KINGBASE 不在此实现中宣称获得支持。

## 2026-10-26 活跃业务数据脱离 DataSet/DataView 审计

- 用户指出仍有多处数据游离于 DataSet 之外。低价模型对活动 `src/` 页面、低代码资源 owner 和包内非测试实现做只读检索；本次把活跃业务行、平台配置与合法存储适配分开，不以末端套 DataView 名称作为统一证据。
- **活动业务读取缺口：**`src/platform-adapters/resources/database/database-catalog-preview-view-ops.ts:160,263` 对物理表/视图预览直接 `POST /api/DataOperation/GetData`，调用由 `src/views/features/data-platform/database-management/table-and-view/ui/table-and-view-page.vue:909,947` 触发。返回结果再经自定义 `DataView` executor 展示，但 executor 本身解析响应，并在 `database-catalog-preview-view-ops.ts:57,100` 本地投影字段、合成只读 `fieldAccess`；它未通过正式 DataSpace runtime query owner，也没有消费正式查询权限回执。这是 DataView 外观下仍留在页面资源层的独立读取链。
- **活动规划记录的页面状态缺 DataView：**`src/views/app/dev-system/blueprint-workspace/BlueprintWorkspace.vue:82,105,121-177` 直接调用 `lowcodeApi.blueprint.readRecords/updateNodeFields`，并在页面维护独立 draft；字段包含 `Manhour`、`Number`、`Sum`、`Total` 等计划/估算数据。主控进一步核实 `src/platform-adapters/api/platform/project-blueprint/project-blueprint-api.ts:75-119`：该 API 已用正式 `DataSpaceRuntimeApi.query/save`、`Base_NavigationInfo` 身份、查询权限上下文和写后读回；因此此处不是裸 HTTP/第二请求通道，缺口在于业务页面没有 DataSet/DataView 绑定、编辑覆盖和公共取消/提交生命周期。发布流程另上传版本文件并更新导航指针，须保留记录与版本文件两个持久边界。
- **同一蓝图源还有运行时编辑入口：**`src/platform-adapters/lowcode-runtime.ts:369,407,578-608` 通过同一 `lowcodeApi.blueprint` 读取运行导航/编辑树并创建、更新、删除和移动节点；其底层同样使用上述 `DataSpaceRuntimeApi` owner，但操作不通过共享 DataView 状态。完整迁移不能只改 BlueprintWorkspace，否则运行导航/项目编辑器仍会保留独立查询与提交入口；后续应让这些消费者复用同一场景 DataSet/DataView，保留授权菜单与文件发布各自的独立责任。
- **蓝图迁移前置未证实：**`config/pages/application/project-blueprint/pagedata.json` 当前仅定义 `default`、`catalogBindings`，没有估算专用视图；`tests/runtime/page/catalog/data-space-four-file.test.ts:77-85` 的正式模型夹具只列 `rowid/SysId/conid/prowid/FunName/name/NavigationUrl`。API 可写白名单和规范化消费行 `source` 都不能证明估算字段属于正式模型输出列，也不能证明本次查询对这些列有读写权限。因此先用正式模型元数据与当前 DataSpace 查询权限验证 `DifficultyFactor/Manhour/Number/Sum/Total/personCharge/status`；通过后才新增按 `SysId` 与 `rowid` 限定的 DataView，并将保存改为 `DataSet.saveChanges`。不得在页面模型上手工补列。
- **活动配置读取差距：**`src/services/workflow-designs.ts:332,352` 与 `WorkflowDesigns.vue:2355` 直接列出/读取 workflow 设计文件；当前 `saveWorkflowDesign` 拒绝写入。该项是配置读取旁路，暂未发现落库写入闭环。
- **已核实非旁路路径：**`lowcode-database-dataset-extensions.ts` 的数据库登记/目录命令虽请求专用 API，但通过 DataSet 命令视图绑定、刷新和 saveChanges；`staged-design-file-view.ts` 把结构化配置文件读写封装为绑定 DataView 的资源 owner。DataSet 中间态/命令视图可作为内部实现，但必须逐项复核其真实 owner、身份、权限与回执，不能仅靠 API 末端落入 DataView。
- **Ruling：**优先消除物理预览 direct GetData 查询链；蓝图先通过现有正式 DataView 查询确认模型列及权限，再复用 `DataSpaceRuntimeApi` query/save owner 接入 DataSet/DataView，不新增请求通道，并把页面独立草稿合入 DataView 编辑状态；workflow 设计配置读取另核正式文件资源 owner。当前正式模型运行 owner 仍要求 `scenarioId + modelName`，不能安全表达未注册物理对象；workflow 文件读取也未有 DataView 绑定合同。未形成安全迁移前保留现状并登记，不造假模型身份、不改 Java、不声称统一完成。新增资源身份及查询权限缺失时失败关闭。
- **状态：**确认至少两条活动的业务行读取/读写链和一条活动配置读取不在正式 DataView 路径上；审计范围是仓内活动源码，不等于在线服务完整枚举。统一数据链仍有实质未完项，整体计划继续 implementing。

## 2026-10-26 DataSet 逃逸项迁移前置复核

- 入口 HEAD：`4a5a09476`。低价模型受派审查 BlueprintWorkspace 的 DataView 迁移；因正式字段合同未证明而未改源码或补夹具用例，避免把估算字段硬塞进正式模型。当前 `config/pages/application/project-blueprint/pagedata.json` 明确绑定 `7AB874097A1E8711A42FD845939A6E05@Base_NavigationInfo`；该场景只有 `default` 和 `catalogBindings`。当前正式模型测试夹具也只描述 `rowid/SysId/conid/prowid/FunName/name/NavigationUrl`，未覆盖估算字段。`LOWCODE_PROJECT_BLUEPRINT_MUTABLE_FIELDS` 是消费 API 的允许字段清单，不能单独证明它们存在于 DataTable 正式字段、查询输出或授权响应。
- **解除蓝图阻塞的证据：**在已授权 SPA 中通过正式元数据 DataView 读回当前 `Base_NavigationInfo` 字段定义，再通过现有正式运行查询核 `DifficultyFactor/Manhour/Number/Sum/Total/personCharge/status` 的行读取与写入权限。若字段确属正式模型并具权限，新增按项目 `SysId` 与节点 `rowid` 双条件过滤的 `planningEstimates` DataView，控件写入原 DataView 编辑覆盖，显式用 `DataSet.saveChanges` 保存并同视图读回；否则记录服务端缺口，不改模型元数据/Java。
- 物理预览只读方案审计确认：正式 `DataSpaceRuntimeApi` 查询输入为 `{scenarioId, metaName}`，请求 owner 将当前有效场景写入 `x-FormKey`；`DataSpaceQueryTable` 从正式模型名构造请求。它没有可传 `Type + DbId/DbName + physicalName` 的公开物理资源描述符。预览代码通过 `http.post` 直接发原始物理描述符、只保留 `Items/Count`，而视图/DataView 的行键和只读字段权限由本地合成。因此应先扩展公共 SPARK data 只读物理资源查询合同，并以测试证明场景 header、物理身份、实际主键和服务端权限元数据；服务端不支持时保留明确能力缺口，不用伪模型或 DataView 外壳掩饰。
- 本轮浏览器状态检查显示 IAB 无现存标签/会话，已重新打开本地 `/login` 手动登录页；computer-use 技能明确禁止代理填写用户认证表单。本轮没有进行在线数据查询或写入。
- **状态：**两个迁移目标已有范围与解除证据清单；蓝图迁移尚未实施，物理预览仍是 direct GetData 旁路。手动登录后继续正式字段/权限核验及真实 SPA 烟测，整体计划继续 implementing。

## 2026-10-26 登录恢复后的数据库类型与蓝图 DataView 只读烟测

- 入口 HEAD 为 `52f44bb139732207626f908f1b98945557c4a666`；当前工作树起始时干净，分支与 `origin/codex/ai-data-entry` 同步。本节只记录 SPA 只读查询，没有产品文件变更。
- 用户在当前本地 SPA 手动完成登录，页面身份显示 D99A 元数据管理应用及王涛用户。服务器目录标准类型筛选候选已显示 `DM`、`Kingbase`；执行 `Type=DM` 后正式列表只显示达梦数据库服务器（8.148.73.250:5236，类型 DM），执行 `Type=Kingbase` 后只显示金仓数据库服务器（8.148.73.250:54321，目录值 KINGBASE）。过滤摘要分别为 DM 与 KINGBASE；没有登记、编辑、删除或连接测试。此轮浏览器可见请求/回执工具未提供网络请求体或 ID，故部署字段级请求证据仍以 DataView 自动化测试为准，线上只确认筛选操作与结果行。
- 通过正式数据空间目录按 ID 精确查询蓝图场景 `7AB874097A1E8711A42FD845939A6E05`，返回唯一空间“元数据管理 / 功能管理”。从该行进入只读设计器，显示已接入 23 个模型、1 个主业务模型 `Base_NavigationInfo`，无待保存设计/布局修改。字段呈现中能看到 `DifficultyFactor`、`Manhour`、`Number`、`Sum`、`Total`、`personCharge` 等字段定义；该配置读取只能证明字段定义出现在设计器，不证明 DataView 本次查询输出或正式查询授权。`Manhour` 与 `DifficultyFactor` 等字段当前模型输出勾选状态为未选。
- 在绑定于同一场景/模型的 `default` 命名 DataView 查询预览中点击只读“查询”，预览本地校验拒绝并显示 `SPARK 字段 ValueFun ValueFun 缺少 Type`，未取得有效查询结果。字段呈现进一步显示 `MobileUrl` 行的 ValueFun 原文被保留但格式无效。故本轮没有发出可证明权限/运行字段输出的有效蓝图查询，规划估算字段的读/写权限仍未确认。不得为使查询通过而改写共享模型或清空字段 ValueFun；需先通过正式字段属性查看并明确该配置的原值、存储合同及影响范围，再决定是否精确修复，或由正式数据定义责任方提供修复。
- **状态：**DM 与 KINGBASE 筛选候选和 SPA 结果已实际验证；蓝图场景身份、模型归属和当前 DataView 入口已从正式目录/设计器确认。规划字段权限烟测受 `MobileUrl.ValueFun` 缺少 `Type` 的模型配置校验阻断，估算数据仍在 `BlueprintWorkspace` 页面 draft / 专用 lowcode API 链中，未迁移。物理表/视图预览 direct GetData、工作流设计文件直接读取等其他 DataSet 逃逸项保持开放；整体计划继续 implementing。本节没有代码或业务数据写入，没有修改/启动/部署 Java。

## 2026-10-26 蓝图 ValueFun 错误来源复核与 SPA 会话状态

- 低价模型只读追踪 `SPARK 字段 ValueFun ValueFun 缺少 Type` 抛出链至 `parseDataSpaceValueFunction(serialized, validationFieldName, displayFieldName)`；报错标签使用调用方 `displayFieldName`，在视图投影路径中即投影的 `viewField`，因此文案里的 `MobileUrl` 不能单独证明正式字段行 `MobileUrl.ValueFun` 是请求原值。字段工作区确实将 `MobileUrl` 行显示为“ValueFun原文已保留；格式无效”，但当前没有取得产生失败的命名视图投影/查询字段快照，二者尚未建立同一行同一配置的证据链。此前烟测记录按“可能来源”理解，不授权清空或重写共享模型字段。
- 正常 DataView 查询仅在显式 `fieldProjection` 的输出字段 ValueFun 或查询聚合继承时调用该解析器；当前仓内 `config/pages/application/project-blueprint/pagedata.json` 的 `default`、`catalogBindings` 均没有显式 fieldProjection/聚合配置。故准确取证需要记录设计器预览实际 view ID、projection 输出字段和值函数，再按同一正式字段 DataView 身份读回 `Base_NavigationInfo.MobileUrl.ValueFun` 原文后对应。不得通过放松解析器、忽略坏值或修改共享字段来先行绕过。
- 为继续当前本地 SPA 只读验证创建新 IAB 标签后，页面可见企业选项含“领码科技”，使用用户提供的测试账号发起一次登录返回 `[1003] 企业信息不存在：领码科技`；未重试其他企业、未保存密码。当前没有可复用的登录会话，无法继续该部署查询；源码检查和测试设计继续进行。
- **状态：**蓝图预览失败仍是确证的本地校验错误，但具体 ValueFun 行/投影来源未证实；估算字段输出与权限仍未知。登录烟测当前由本地 SPA 的 tenant registry 回执阻断；不将用户账号或部署数据/权限缺口写入共享模型。统一数据链逃逸项继续开放，本节没有代码、模型或业务数据写入，没有修改/启动/部署 Java。

## 2026-10-26 DataSet 逃逸项第二轮合同复核

- 低价模型只读复核 `database-catalog-preview-view-ops.ts` 的物理表/视图预览。DataView 扩展口确实可承载显式资源身份、真实结果主键及正式行/字段授权状态；但当前 GetData 适配仍只提取 `Items/Count`，表主键可回退伪造为 `rowid`，可见性与只读权限在前端合成。安全迁移有条件可行，前提是正式响应为每行提供可核验主键和权限快照（写身份还需 `lingma_sys_key`）；当前无非测试响应体证据证明这些值实际存在。无 Java/服务合同证据前，不扩展前端协议、不造权限、不声称物理预览已统一。
- 低价模型只读审查 `src/services/workflow-designs.ts` 活跃的 `listWorkflowDesigns/readWorkflowDesign/readWorkflowDefinition`。它们服务于旧 `WorkflowDesigns.vue` 与 AI 工作流定义读取，当前通过 lowcode design file API 读取目录/文件。已存在的 `attachStagedDesignView` 仅支持单文件编辑行，调用方提供 load/persist owner；结构化工作流配置页的 `attachWorkflowDesignEdit` 调用 `/api/DataWorkFlowDesign/read`，它与 `design.json`、`definition.json` 文件不是同一种资源，不能替代。最小解锁是公共 SPARK data 文件资源层正式承接应用/文件夹身份、目录查询、workflowId/文件名读取、切换失效与结果接纳，再由页面和 AI 运行时复用同一 owner。此次没有实施临时包装，也没有改源码。
- **执行记录：**当前仓库活动源码的逃逸分类至少包含：物理目录预览原始 GetData、蓝图页面行记录的独立 draft/lowcode API（其底层虽是正式 DataSpace query/save owner）、蓝图运行时树操作未经共享 DataView 状态、AI 工作流目录/文件直读，以及应用级关系依赖字典候选 helper。它们语义不同，不能只用 grep/直接 HTTP 数量判定；登记/目录命令等已由 DataSet 命令视图承接的 HTTP 属于资源 owner 内部提交实现，不算页面第二套编辑状态，但仍须逐项核身份/权限/回执。
- **Ruling：**先补 SPARK data 的真实资源合同，再逐类收敛页面消费。当前物理预览、workflow file 与无场景身份的应用级关系依赖查询均不具备已验证的统一接入合同；蓝图仍须先获得实际 DataView 的估算字段输出/权限读回。禁止将原 HTTP/LowcodeClient 调用简单包装成 `DataView` 即宣称统一，也不以修改 Java 或人工补造模型、主键、授权快照解阻。
- **状态：**本轮远程更新后 `HEAD=3723a93d77d5a62c9f8e095781f3769a79f6a5a7`，工作树干净且与 `origin/codex/ai-data-entry` 同步；当前没有安全的单项代码迁移可以在缺失服务合同的情况下成立。SPA 登录本地仍返回企业信息不存在，真实权限/响应烟测未恢复。该次为只读审计及台账更新；没有改业务代码、正式数据或 Java。统一 DataSet 入口仍是开放的核心架构工作，整体计划继续 implementing。

## 2026-10-26 蓝图估算输出授权与 DataView 迁移启动

- 用户明确批准将 `Base_NavigationInfo` 的 `DifficultyFactor`、`Manhour`、`Number`、`Sum`、`Total`、`personCharge`、`status` 七列设为共享模型输出列，授权范围仅是这些字段；变更仍须通过正式 SPARK data / DataView 模型设计写入，并在写入前核对字段身份及可编辑权限。不得推及其他字段或用 Java/原始 HTTP 修改。
- 根源码复核确认 `DataSpaceRuntimeApi.queryColumns()` 与 `query()` 均使用 `DataSpaceDesignApi.resolveOutputFields(model)`；显式查询字段只能在正式输出集合内解析。因此，将七列手工加到页面 DataTable 或通过模型元数据外围绕开 IsOutput 会违反现有查询合同。此前 SPA 设计页见到的这七列定义及 IsOutput 未选状态仍是部署配置证据，不等于本轮已经变更。
- 低价实施者重新启动 BlueprintWorkspace 迁移，范围为选中节点通过 `Base_NavigationInfo` DataSet/DataView 完成读取、编辑、取消与显式保存；现有发布文件上传、版本快照和导航指针边界保留。本轮尚未改源码或正式模型；代码先通过测试落实，模型写入与真实权限核验由主控在可用正式会话中执行。
- **状态：**用户授权已解除“是否扩大共享模型输出”的产品决策阻塞，蓝图迁移进入实施；七列实际字段输出/读写权限、模型保存读回、DataSet 页面烟测仍未完成。本地浏览器目前只有未登录 SPA 页面；不将来源码或 fixture 当成部署验证。物理预览与 workflow file 的公共资源合同缺口仍开放，其他 DataSet 逃逸项继续按优先级处理。本节只记录决策及源码证据，没有写入正式模型、业务数据或 Java。

### 2026-10-26 本轮执行与复核

- 在已登录的 D99A/NewApp SPA 数据空间设计器中，正式打开 `Base_NavigationInfo` → 字段呈现。七个获批目标字段均存在；其中 `Manhour`、`Sum`、`Number`、`Total`、`DifficultyFactor` 起初未勾选且控件可编辑，`personCharge`、`status` 已勾选。未改动其他字段；共享模型中 `MobileUrl.ValueFun` 原有格式错误保留未动。
- 经模型设计器既有 DataView 保存入口提交一次。界面先提示提交回执尚未完全确认，未重试；随后既有核验流程显示“本次字段配置已批量保存”。关闭模型并重新打开，七列仍全部输出、保存按钮禁用。此为正式 SPA 保存及读回证据，不是线级请求捕获；无业务行数据写入，无 Java 修改。
- 低价实施者完成蓝图工作区迁移，根复核将三个重要发现修复后冻结：`hasUnconfirmedSave` 时拒绝新编辑；节点清空后重选可重建 DataView session；发布指针更新后通知统一保存状态。工作区现在通过 `loadLowcodeRuntimeScenario(LOWCODE_APPLICATION_CATALOG_FORM_KEY)` 读取 `Base_NavigationInfo` 默认 DataView；所有显示字段读取、编辑、取消和 DataSet 提交均由该 DataView 承担。估算字段按 DataView 当前输出列与读写权限 fail-closed；提交只保存当前节点已暂存字段，保留其他字段编辑覆盖。Save All/切换项目/切换节点纳入同一会话脏态及未知回执保护。交付页文件上传仍由原文件资源 owner 分别处理，导航版本指针改经 DataView 保存。
- 自动化证据：受影响工作区、DataView 与宿主测试合并为 2 文件/35 项通过；受影响文件 ESLint、全仓 `typecheck`、生产 `build`、目录限制及完整 `verify:rules` 通过。`verify:rules` 中 AI model-spec 扫描保留既有 2 条警告（`DataViewFilter` 与 `ScenarioViewConfig` 缺 `fromJson()`），扫描及整套规则退出码为 0。正式 `generate:lowcode-contracts` 刷新消费者账本并通过 `--check`。
- **权限边界：**正式 SPA 核实并成功使用了元数据设计 DataView 对七列输出设置的编辑权限；运行时节点字段权限不从账号或菜单推断，源码以当次节点 DataView `canRead/canWrite` 和 output columns 控制，自动化测试覆盖拒绝路径。尚无本轮部署运行页下针对真实节点记录的字段级权限/业务数据保存烟测，因此不宣称真实运行数据权限读写已端到端验收。
- **状态：**七列共享模型输出配置已正式保存并关闭/重开读回；蓝图页面实现已改为唯一 `DataSet/DataView` 编辑保存链，自动化门禁全部通过。完整 SPA 节点端到端运行烟测仍待补；物理目录预览与工作流文件读取等其他已登记逃逸项未包含在本轮。本轮完成的是针对蓝图数据行链的一项收敛，不表示整个仓库数据游离问题已解决。

## 2026-10-26 物理表/视图预览 DataView 迁移候选复核

- 当前基线 `HEAD=5f06d120e9929c16e06211535eef2f3ee91680f9`，工作树初始干净，与远程分支同步。按唯一台账优先级，复核 `src/platform-adapters/resources/database/database-catalog-preview-view-ops.ts` 中物理表及视图预览直调 `GetData` 的迁移可行性；本轮没有修改代码、Java、模型或业务数据。
- 现有正式运行查询合同只接收 `DataSpaceQueryIdentity={scenarioId, metaName}`。`DataSpaceQueryTable` 用 `metaName` 构造 `{Name, OutputType, Filter, inputParams, Fields}`；`DataSpaceRuntimeApi.query()` 还会以该身份读取正式 DataSpace 模型、校验输出字段及主键。因此将 `tableName/viewName` 当作 `metaName` 会伪造未注册模型身份，现有 query owner 不能安全承载任意物理目录对象。
- 物理预览目前通过 `http.post('/api/DataOperation/GetData')` 发 `Type + DbId/DbName + Name + PrimaryKeyFields`，只解析 `Items/Count`；表主键可在目录候选缺失时回退 `rowid`。返回结果由预览模块的本地 `readonlyQueryResult` 合成 rowKey 与全字段只读权限，不消费正式查询返回的 `lingma_sys_params/lingma_sys_key` 权限快照。已有命令 DataView 只覆盖结果视图生命周期，不能证明底层查询已归 SPARK data owner 所有。
- `packages/spark-lowcode-api` 现有模型 `DataSpaceQueryContext` 的行/字段授权来自真实返回行权限快照；公开行身份由回执主键或正式模型主键确定。当前没有生产响应证据证明物理 GetData 对任意来源会返回可校验实际主键和权限快照。已有 `tests/runtime/page/database/database-catalog-preview-view-ops.test.ts` 是直调响应夹具，只验证当前实现，不能证明部署服务契约。当前 IAB 标签列表为空，本轮未进行部署 SPA 物理预览读回或权限烟测。
- **实施裁定：**不把原始请求搬进新 DataView adapter，也不新建通用 HTTP owner、伪造模型身份/主键/权限。物理预览安全迁移仍被正式资源身份与权限回执合同阻断；最小解除证据是在 SPA 现有物理预览入口捕获正式成功响应并确认资源身份、主键以及每行权限字段语义，或取得服务端既有公开合同。若原服务响应不提供这些事实，不修改 Java 的边界下无法将任意物理资源映射进当前模型 DataView；继续保留明确缺口，整体计划 active。

## 2026-10-26 蓝图节点树 DataView 收敛实施阻断

- 基线 `HEAD=3c048d1e6`，起始工作树干净，与 `origin/codex/ai-data-entry` 同步。目标是让 Base_NavigationInfo DataView 成为树行编辑/取消/保存唯一状态。本轮修改工作区树写路径、DevState 外部 DataView 命令合同、六阶段 DataView session 的树移动实现及其测试；未提交。
- 现状证据：`src/views/app/dev-system/blueprint-workspace/BlueprintWorkspace.vue` 的组件局部持有 `DataSet` 和 `BlueprintWorkspaceDataView`（`loadLowcodeRuntimeScenario`、`session`、`ExternalDataViewSession` 注册）；`src/views/app/dev-system/useDevState.ts` 的 `addRootNode`、`addChildNode`、`removeNodeFromTree`、`moveNodeInTree` 仍调用 `ProjectWorkspace.addBlueprintNode/createMountedPage/removeMountedPage/deleteNode/moveMountedPage`；`packages/spark-project-model/src/project/project-workspace.ts` 的 `saveBlueprintNodes()` 将整个 `ProjectBlueprint` 展平，与远端树比较后逐行调用 gateway 的新增/删除/移动/更新；`src/platform-adapters/api/platform/project-blueprint/project-blueprint-api.ts` 虽使用 `DataSpaceRuntimeApi.query/save` 与正式权限上下文，但不是工作区绑定 DataView 的编辑覆盖/取消/提交会话。
- 已实施的部分闭环：DevState 通过 `ExternalDataViewSession.moveBlueprintNode` 将拖动命令路由到唯一注册的 `BlueprintWorkspaceDataView`；该 session 在 Base_NavigationInfo default DataView 上按项目 SysId 查询（沿用 owner allPages/maxRows=50,000），校验目标、父节点和环，预检所有受影响行的 editActionState 及 prowid/FunOrderValue 字段写权限，再写入同一 DataView 编辑覆盖。取消和保存覆盖当前 DataView 中的全部 dirty row ids；保存后刷新并逐字段回读，未知回执仅用本次保存目标 ids 核验。`ProjectWorkspace` 的整树 flatten/diff/save、直接树 CRUD、旧节点 save 及挂载/解绑组合入口已改为明确拒绝，删除了挂载/解绑旧 gateway 辅助路径，避免继续从第二 writer 写节点行。
- TDD RED：新增测试分别要求 `saveAll()` 遇到无树 DataView 会话时以 `BLUEPRINT_TREE_DATAVIEW_REQUIRED` 拒绝且不触发任何 gateway 写入，并要求直接新增/删除/移动同样拒绝。首次运行 `pnpm exec vitest run packages/spark-project-model/tests/io/navigation-tree-sync.test.ts` 得 `2 failed | 8 passed`：整树 `saveAll()` 仍成功，直接 `addBlueprintNode()` 仍写入并成功。RED 输出保存在 `$env:TEMP/blueprint-tree-dataview-red-20261026.txt`（实施机临时文件，不入仓）。
- **仍未闭环/阻断：**DataSet/View 仍由六阶段 Vue 子组件加载持有，尚未提升为 DevState 真正唯一 owner；树新增、叶节点删除及挂载/解绑尚未接入该 session，因此当前 UI 这些命令会显示 `BLUEPRINT_TREE_DATAVIEW_REQUIRED` 错误并拒绝执行；拖动排序已改由 DataView 暂存，但运行时 Element Tree 投影是否同步到该 DataView 行尚无自动化验证。新写的测试覆盖旧 ProjectWorkspace writer fail-closed 和挂载文件 owner 无副作用，不覆盖 DataView move 权限、环检测、取消/保存/未知回执、项目切换清理；针对这些已删去的旧行为测试已替换，不能据此声称树闭环验收。初始 RED 输出在 `$env:TEMP/blueprint-tree-dataview-red-20261026.txt`，记录整树保存和 add 仍执行 gateway 写入。主控须独立复核源码、处理门禁失败、补齐真实 DataView fixture 测试及 SPA 烟测后，才能关闭本项。未改 Java、未提交。

### 本轮续作更正（覆盖本节上述实施状态）

- `packages/spark-project-model/src/project/project-workspace.ts` 和 `packages/spark-project-model/tests/io/navigation-tree-sync.test.ts` 的 fail-closed 改动已全部恢复；正式旧入口及其原正向测试继续可用，不能依上述初始尝试声称已删除 gateway writer 或测试已替换。
- 当前保留的源码改动只有 DevState session 的 `moveBlueprintNode` typed hook、`BlueprintWorkspace` 将该 hook 注册到当前 `BlueprintWorkspaceDataView`、以及该 session 对 default view 的 move/编辑覆盖/多行取消与保存回读候选。此移动尚未自动化验证；新增、删除和挂载/解绑仍沿原 gateway 链，因此本轮未完成树 DataView 统一。
- 由于 DataView fixture、未知回执及宿主切换测试尚缺，拖动候选目前不能作为完成实现验收；本条计划保持 active。RED 原始输出在 `$env:TEMP/blueprint-tree-dataview-red-20261026.txt`，此前是 2 failed / 8 passed 的短暂 fail-closed 实验，不代表当前测试状态。
- 后续补充了现有 `tests/runtime/page/catalog/data-space-four-file.test.ts` 中的真实 DataSpaceRuntimeApi/DataView fixture，验证一项权限行拒绝时不留部分编辑、拒绝移动至后代、move 暂存/取消、只提交受影响行、保存读回，以及未知回执沿原目标 ids 核验和失效 project scope 拒绝。focused 命令 `pnpm exec vitest run tests/runtime/page/catalog/data-space-four-file.test.ts -t "blueprint tree DataView move draft"` 通过 3 项。该 fixture 仍未挂载 DevSystem/Element Tree，也未覆盖真实 host 项目切换、树投影取消恢复或 add/delete/mount/unmount；不改变“未统一”的状态。
- 最新续作：已把蓝图 DataSet/DataView 与 `BlueprintWorkspaceDataView` session 的创建、项目身份校验、外部保存 owner 注册、项目切换销毁及 DevState scope disposal 从六阶段 Vue 子组件移至共享 `useDevState`。组件通过 `state.loadBlueprintWorkspaceDataView()` 取得同一 session；树移动通过它暂存，并用 DataView rows + 编辑覆盖构建 `ProjectBlueprint` 的显示投影；保存、取消后仅当 session 处于完整树查询状态时重建投影，避免把单行详情查询投影成整棵树。新增/删除/挂载/解绑和 `NodeBasicInfo` 的原 ProjectBlueprint 草稿保存仍未迁移，当前保留其正式入口，不关闭旧功能。
- 最新验证：现有 DevSystem 单测 `tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` 17/17；DataView move fixture 3/3；目录与宿主相关 4 个测试文件 42/42；changed files ESLint 与全仓 `pnpm run typecheck` 通过。覆盖到的是 session/组件 contract 与测试 fixture；没有实际登录 SPA/E2E 证明 Element Tree 可视投影、切换目标释放和发布导航消费，因此仍为可复核候选，未提交。
- 追加复核边界：移动预检现要求 DataView 可见完整 rowid/SysId/prowid/FunOrderValue 及节点名称；若视图不输出或查询权限隐藏结构字段则拒绝移动，不用隐藏值重建树。最终受影响测试重跑 5 文件 111/111，changed files ESLint、全仓 typecheck 通过。仍未做真实 SPA 烟测，仍保留新增/删除/挂载/解绑与 NodeBasicInfo 旧草稿入口为后续统一缺口；当前候选只覆盖 DataView 所有的读投影/选择/移动/暂存/取消/保存回读，不得描述为整个节点树已统一。
### 2026-10-26 蓝图树 DataView 复核缺陷修正（续）

- 主控复核曾识别并验证以下阻断项：拖动非选中行会改写详情编辑身份；并发切换节点会让旧查询迟到结果污染新目标；父节点缺行会被静默重挂根；合成多根的虚拟根不能映射正式根；DataView 投影导入会清掉节点基本信息草稿；旧增删/节点保存入口可与 DataView 未保存数据交叉。
- 本轮修正：拖动只改 DataView 行覆盖并保留当前详情 nodeId；查询代次先失效旧请求并串行等待，组件在共享 session 加载前后校验选择、项目和本地代次，过期视图立即清空；树移动及投影均校验父行闭包，缺父行拒绝且不暂存；虚拟树根映射到正式 `000000` 根身份；仅当节点基本信息无草稿时导入 DataView 树投影；旧节点保存、批量保存、新增和删除在 DataView dirty/unknown receipt 时阻断并保留草稿。
- 回归用例新增于 `tests/runtime/page/catalog/data-space-four-file.test.ts`：非选中拖动保持当前详情身份、A→B 查询竞争返回 B、父节点闭包失败关闭、合成根落到正式根。另在 `tests/app/dev/dev-state-page-file-closed-loop.test.ts` 覆盖 unknown receipt 阻断节点保存/新增/删除/挂载入口并保留 NodeBasicInfo 草稿。首轮完整测试曾捕获无详情选择时移动无法保存的问题（`蓝图 DataView 当前目标已失效`），现已让项目树多行保存回读不依赖当前详情选择。六文件受影响套件最终 124/124；changed-file ESLint 与全仓 typecheck 通过，`git diff --check` 通过。
- 边界未变：增删与挂载/解绑的实际写链仍为旧 ProjectWorkspace gateway，NodeBasicInfo 仍由旧领域草稿保存；本轮只加交叉草稿保护，不宣称全蓝图树统一至 DataView。未作 SPA 烟测、提交或推送。
- 第二轮补充：`DataSpaceQueryResource.query` 对 allPages 分页要求正式 `countReported`，缺失 Count 即拒绝；DataSpace 分页集合器还校验总数/页数。树移动现额外要求公开 `DataView.total` 为合法整数并与本次返回行数相等；测试覆盖 total 截断拒绝及无后端 Count 由正式 owner 拒绝。`funCode` 仅在正式 `queryColumns` 输出目录时加入本次请求字段，并按当次 DataView `fieldAccess.read` 投影；输出字段响应夹具验证 `capability.code` 保留。
- 本轮 RED 证据：暂时撤销 total/rows 一致性守卫后，截断回归以“promise resolved instead of rejecting”失败；正式响应夹具按 DataView 请求字段裁剪后，未在请求字段集合加入 `funCode` 时能力 code 回读为 undefined。恢复守卫和字段输出声明后，两项及缺少后端 Count 拒绝回归通过。
- 权限完整性仍有关键未证：DataSpace query context 公开 `total/countReported` 与每个已返回行的 `lingma_sys_params`；`DataSpaceRowPermission` 只表达已返回行的字段及行操作权限，没有“查询结果是否因行权限排除了其他节点”的完整性标志。精确 total 证明本次服务端查询集合分页完整，不足以单独证明项目物理树全部行均在集合内。全树排序的完整权限语义仍 blocked；取得正式行集合完整性合同前，不把当前授权查询集合上的排序描述为全树排序或权限完整验收。未关闭此合同缺口，未做 SPA 烟测、提交或推送。
- 第三轮首载收敛：DevState 每个活动项目首载现在创建/复用同一 Base_NavigationInfo DataView owner，以 allPages 查询生成经过 identity、total/rows、父闭包及字段读取校验的树投影，再 ingest 到 `ProjectWorkspace` 供旧消费者展示；不再先 `editor.loadBlueprint()` 再覆盖，避免双读。当前项目的树投影只有 DataView 首载成功后才对 UI 可见；首载失败会隐藏该 scope 缓存的旧树并结束加载，不回退 ProjectWorkspace gateway。新增 DevState 集成测试覆盖 DataView 首载与失败不回退，2 项通过。ProjectBlueprint 仍是兼容展示投影和 NodeBasicInfo 旧保存输入；增删/挂载 gateway 尚未迁移。该首载整合不解除上条整树行集合权限完整性 blocker。
- 主控独立复核：`pnpm exec vitest run tests/runtime/page/catalog/data-space-four-file.test.ts tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts tests/app/dev/use-dev-state-page-data-history.test.ts tests/app/dev/navigation-sync.test.ts tests/app/dev/dev-system-header-save.test.ts tests/app/dev/dev-state-page-file-closed-loop.test.ts` **6 files / 129 tests passed**；最终 `pnpm run typecheck`、改动文件 ESLint、`pnpm run build` 及完整 `pnpm run verify:rules` 通过，`git diff --check` clean。规则扫描保留 2 条既有 AI model-spec warning，退出码 0；构建有现有第三方注解和大 chunk 警告，仍成功。
- 本轮只检查到 CUA 浏览器没有活动标签；没有已认证 SPA 会话可复用，故没有执行线上节点树读/拖动/保存烟测，不以本地 DataView fixture 代替线上回执。本次源码在本地门禁通过后待提交/推送；全树行权限完整性、新增/删除/挂载/解绑、NodeBasicInfo 保存统一、物理预览与 workflow 文件合同仍开放。

### 2026-10-26 AI 工作流文件资源逃逸合同复核

- 低价模型只读追踪 `src/services/workflow-designs.ts` 的 `listWorkflowDesigns/readWorkflowDesign/readWorkflowDefinition` 及其消费者。`WorkflowDesigns.vue` 读取 `{appId}/workflow-designs` 目录、`design.json` 与 `definition.json`；AI runtime `agent-workflow-bindings.ts` 也读取 definition。此项不是单页面读取，迁移须覆盖设计与运行时两个消费者。
- 当前 `LowcodeDesignApi.listFiles/readTextFile` 仍为目录/文件 HTTP owner；目录结果没有明确文件/子目录类型及递归语义。`attachStagedDesignView` 只接入调用方提供的单文件 `loadRow/persistRow`，并本地合成只读行/字段权限；它不能证明目录查询身份、正式文件权限快照或 AI runtime 复用同一查询 owner。结构化工作流配置页 `/api/DataWorkFlowDesign/read` 与上述 JSON 文件也不是同种资源。
- **裁定/最小合同：**在公共 SPARK data 文件资源层确定 app、目录、workflowId、文件名的稳定身份、目录枚举、正式权限、scope切换与迟到请求隔离；随后让 WorkflowDesigns 和 AI runtime 通过同一个 DataSet/DataView owner 获取目录及文件。当前合同不足，不包装原 HTTP、不改服务端、不宣称已统一。验收还需覆盖缺失/格式错误、权限缺失、应用切换以及两消费者读取同一 workflow 内容。
- 本节只读审计；没有文件或业务数据写入。workflow 文件/目录链保持开放，整体 DataSet 收敛计划继续 active。

## 2026-10-26 蓝图节点字段权限与 DataView 写入收敛

- 根据用户批准，继续核验 `Base_NavigationInfo` 七个共享输出字段并实施节点编辑权限消费。此前台账记录的正式设计器读回仅证明 `DifficultyFactor/Manhour/Number/Sum/Total/personCharge/status` 已配置为输出列；本轮无活动浏览器窗口，未取得当前运行查询对节点行逐字段的真实权限回执，不把设计输出配置当成运行授权。
- `BlueprintWorkspaceDataView.nodeData()` 现在按正式 DataView 输出列和当次 `fieldAccess.read` 形成节点表单投影；隐藏字段不再从 `FunName` 等别名补值。`preflightNodeData/updateNodeData` 通过正式 wire 映射计算本次真正变更字段，对每个变更列检查输出、可读、可写、行操作、计算列限制及 validator，再写入原 DataView 编辑覆盖；保存仅限定当前节点 ID，通过 `DataSet.saveChanges` 后刷新并验证回读。
- `NodeBasicInfo/Target/State/Layout` 依字段权限隐藏不可读输入、禁用只读输入。创建并绑定工具的节点元数据写入改为 DataView；先检查字段权限，再调用独立页面文件 owner，随后只提交所选节点行。已知失败撤销本次 DataView 修改并补偿已创建文件；未知回执保留文件并等待原 DataView 核验。源码中的正式 `createLowcodeProjectGateways()` 当前没有注入 `pageFiles.createFiles/deleteFiles`，所以真实环境的创建文件操作仍失败关闭；测试夹具只验证 owner 能力存在时的编排，不声称线上工具创建已通过。
- TDD/回归：针对字段映射、只读列、隐藏列、单行提交、取消、未知回执以及创建工具的权限预检/双 owner 处理补用例。`pnpm exec vitest run tests/app/dev/dev-state-page-file-closed-loop.test.ts tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` **2 files / 39 tests passed**；changed-file ESLint、`pnpm run typecheck`、完整 `pnpm run verify:rules`、`pnpm run build` 和 `git diff --check` 均通过。规则扫描保留 2 条已有 AI model-spec warning，退出码 0；构建保留第三方 CodeMirror dynamic import 注解警告，成功。
- **验证边界：**仅自动化 DataView 权限响应夹具通过；当前 Windows 浏览器清单没有浏览器窗口，未进行 SPA 在线节点字段读写/保存/关闭重开烟测，真实行字段权限仍待正式会话核验。未修改 Java、未直接请求业务写 API。新增/删除/挂载/解绑树行、全树行集合完整权限、物理预览 GetData 与 workflow 文件读取仍是已登记的 DataSet 外路径/合同缺口；整体收敛计划继续 active。
- **交付：**源码、测试及本节台账已提交并推送到 `codex/ai-data-entry`；提交完成后通过 `git ls-remote` 核对远程分支与本地 HEAD 一致。

### 2026-10-26 蓝图根模块新增权限与 DataView 提交

- 服务端运行权限合同复核：`lingma_sys_params.c=true` 已由 `DataSpaceQueryContext` 映射为该查询父行的新增子行权限；`DataView.createChildActionState(parentRow)` 消费此状态，子行写入由 DataSpace save owner 使用原父行凭据。`c` 不代表根级新增，根级操作使用查询上下文的模型级 `allowAdd`，新增字段仍须逐字段通过 `newRowFieldAccess`、正式输出字段和 validator。
- 蓝图旧根模块新增已迁至 `BlueprintWorkspaceDataView.addRootModule()`：先检查同一 `Base_NavigationInfo` DataView 的新增权限与全部字段读写，再由 DataView owner 生成正式行身份，使用 DataSet `saveChanges` 限定提交该行，成功后 refresh 并正式回读；未知回执保留原新行 ID，通过原 DataView owner 核验，禁止再次创建。
- `DevState.addRootNode` 只调用该领域命令，保留原 SPA 工作区生命周期、未确认保存提示和导航刷新。补充页面历史测试的 DataView 宿主 mock，确保场景身份使用 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`。
- 验证：受影响的蓝图、目录宿主与页面历史测试 **4 files / 136 tests passed**；新增回执运行时聚焦用例 **2 passed**；ESLint、`pnpm run typecheck`、完整 `pnpm run verify:rules`、生产 build、`git diff --check` 均通过。规则扫描保留 2 条既有 AI model-spec warning，退出码 0；build 有现有第三方注解/动态导入及 chunk 大小 warning，成功。
- **部署验证边界：**本轮没有活动的已认证 SPA 浏览器会话，因此没有线上根模块新增或服务端 `c` 字段回执烟测。源码与自动化合同证明客户端能消费上述权限；是否当前部署服务每次都返回对应父行的 `c` 位，仍须在正式查询响应核验。没有修改、启动或部署 Java，没有写线上模型/业务数据。
- **状态：**根模块新增已进入同一 DataView 权限/保存链；根级新增 permission 与子级 `c` permission 分层明确。子节点新增、删除及完整树行集合权限合同仍开放；物理表预览与 workflow 文件读取等逃逸项仍开放，整体数据链收敛继续 active。

### 2026-10-26 蓝图子节点新增的资源边界复核

- 继续评估将 `addChildNode` 改为 Base_NavigationInfo DataView 新增行，并消费父行 `DataView.createChildActionState(parent)`（服务端 `lingma_sys_params.c`）权限。代码追踪确认当前 UI 操作的既有语义是 `ProjectWorkspace.createMountedPage()`：创建页面文件并新增关联导航行；仅新增树行会产生无文件目标的导航节点，不能算业务闭环。
- 正式文件资源边界目前不具备创建/删除实现：`ProjectPageFileGateway.createFiles/deleteFiles` 都是可选注入，`PageFileApi` 对缺少能力抛出“当前平台未提供受治理的页面文件创建/删除能力”；生产 `createLowcodeProjectGateways()` 的 `pageFiles` 仅提供读取、内容/版本等能力，没有 `createFiles/deleteFiles`。仓内也未检索到可复用的正式 create/delete file API 实现。
- **Ruling：**撤下本轮未测的子节点半实现；不把旧 `createMountedPage` 当成可接受的第二写通道，也不单独落库导航行。待 SPARK data 正式承接页面文件资源身份、创建/删除、回执和补偿语义后，再在同一用户操作中由 DataView 提交导航行，并验证两项真实资源结果。父行 `c` 权限解析能力已存在，权限不足以弥补文件资源合同缺失。
- 自动化验证未因这次只读合同复核重跑；无代码或正式模型/业务数据变化。当前 Windows 应用清单没有浏览器窗口，无法核验部署服务是否实际返回 `c`，也未执行写烟测。没有修改、启动或部署 Java。
- **状态：**子节点新增仍开放，明确 blocker 是文件资源创建/删除的 SPARK data 资源合同；根级新增 DataView 改动已在前一提交。叶节点删除仍受查询行集合完整权限合同限制；物理目录预览及 workflow 文件目录/内容读取仍属已登记逃逸项；全仓数据链收敛目标继续 active。

### 2026-10-27 蓝图子节点新增 DataView 闭环

- 正式权限链核对：`DataPermissionSets.c` 是父行级子项新增许可；`data-space-permission.ts` 仅在服务端明确返回 `c: true` 时映射允许，`DataSpaceQueryContext.createChildActionState(rowKey)` 按本次查询的父行权限返回状态，`DataView.createChildActionState(parentRow)` 负责消费。缺少或非 true 均拒绝；它与根行 `allowAdd` 分离。未改后端 Java。
- 将子节点新增改为同一运行 DataSet 内的两个资源 DataView：页面工具文件命令视图通过 `DataSet.saveChanges` 调用既有文件存储适配器，`Base_NavigationInfo` DataView 通过 `DataSet.saveChanges` 限定新增行。创建前先检查父行 `c`、全部导航字段输出/新行写权限及 DataTable validator；权限或校验拒绝时无文件和导航写入。数据库导航记录与三个页面配置文件是两个资源提交，不宣称跨资源事务。
- 已知导航保存拒绝时清除本次未接纳的 DataView 新行并补偿仅匹配默认文本的文件；未知文件/导航回执保留原命令身份和页面/行 ID，后续沿原命令核验，不重放已接纳写入；若导航回执已接受但 refresh/readback 失败，恢复只读回原行，不再保存。重新打开/切换旧 owner 的生命周期保持在 DevState 内；保存 All 在命令回执待核验时失败关闭。
- 自动化验收：`pnpm exec vitest run tests/app/dev/page-tool-files-command.test.ts tests/app/dev/dev-state-page-file-closed-loop.test.ts` **2 files / 35 tests passed**，覆盖父行 `c` 拒绝、字段写权限拒绝、validator 拒绝、获准新增、文件命令未知回执、导航未知/已接受回执、明确失败补偿和重试。`pnpm run typecheck`、改动文件 ESLint、完整 `pnpm run verify:rules`、`pnpm run build`、`git diff --check` 均通过。AI model spec 扫描保留 2 条既有 warning；build 有第三方注解、动态导入及 chunk size warning，构建成功。
- **真实 SPA 烟测未完成：**本轮打开的本地 IAB 标签被重定向到未登录的平台首页。computer-use 技能不允许自动填写认证表单；未能复用已认证会话，因此没有线上 `c` 查询响应、文件创建或导航保存回执证据，不以自动化夹具替代真实验收。未启动、修改或部署 Java，也未写线上数据。
- **状态：**客户端子节点创建路径及自动化闭环完成，服务端实际是否在当前部署查询中返回每个父行的 `c`、以及真实 SPA 保存回读仍待认证会话烟测。本项提交后继续维护唯一台账；叶节点删除、树查询行集合权限完整性、物理表预览和 workflow 文件读链等既有开放项不变，整体统一数据架构目标继续 active。

### 2026-10-27 下一批 DataSet 逃逸项合同复核

- 复核基线 `HEAD=c0f426119f291c5f1acef73dbd5b11d46b9c5f26`，分支 `codex/ai-data-entry`，开始时工作树干净；未改业务代码、未改 Java、未请求服务或写数据。
- **节点属性草稿状态更正：**先前“NodeBasicInfo 仍由 ProjectBlueprint 独立草稿保存”的历史结论已过期。当前 `useDevState` 的 `blueprintDraft` 代理从活动 `BlueprintWorkspaceDataView.nodeData()` 读值；字段/分组 setter 调用 `updateNodeData()`，写入原 DataView 编辑覆盖；`saveNodeChanges()` 调用同一 session 的 `saveSelectedNode()`。`tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` 已覆盖 DataView 编辑、取消、字段拒绝与回执行为。因此不再将 NodeBasicInfo 记为独立业务草稿源；组件仍使用代理读取权限过滤后的 DataView 投影。
- **物理目录预览仍不可安全迁移：**活动 `database-catalog-preview-view-ops.ts` 对任意物理表/视图直接调用 GetData，只解析 `Items/Count`，并可回退/固定 `rowid` 为主键，在本地合成只读权限。正式 DataView 绑定以 `scenarioId + metaName` 和已注册模型输出/主键/服务端权限快照为依据；任意目录对象不能借表名伪造正式模型身份。更窄的正式模型数据页可走现有 DataSpace 链，但不等价于任意物理目录预览。解锁仍需部署响应证明库/表身份、稳定主键、权限投影及分页总数；当前不改原始 HTTP 为表面 DataView，也不改 Java。
- **工作流文件目录仍不可安全迁移：**`workflow-designs.ts` 的目录和 `design.json` / `definition.json` 仍由 LowcodeDesign API 直读；消费者包括 `WorkflowDesigns.vue` 与 AI workflow bindings。DataView 的 file identity、scope guard、查询结果接纳及 staged-file 单文件写入示例只是底座，尚没有工作流目录/文件 owner 合同或正式权限/身份回执。必须让目录与两个消费者共用明确的 app/workflow/file 身份、授权结果、异步 scope 隔离和只读接纳合同；保存回执另按获准写 owner 定义。不能将现有 API 简单包装进 DataView 作为完成。
- **状态：**蓝图根/子节点新增及属性编辑已由 DataView 承担；子树删除仍受查询结果行集合完整性合同限制；物理表/视图预览与 workflow file 目录读仍有明确服务/资源合同缺口。本轮合同审计没有产生安全的代码迁移，未执行真实 SPA 读写；总体统一数据架构继续 active，后续优先寻找已具正式身份与权限回执、能不改 Java 完成的业务闭环。

### 2026-10-27 数据逃逸候选复核与 `c` 返回合同答复

- 用户询问服务端返回数据是否可增加子行权限。本仓正式行权限合同已有可选 `lingma_sys_params.c`，仅自引用模型可返回；只有 `c === true` 才允许当前行作为新增子行父节点。`DataSpaceRowPermission.allowAddChild()`、`DataSpaceQueryContext.createChildActionState()` 与 `DataView.createChildActionState()` 已串接消费；根级 `allowAdd` 独立。此为客户端合同事实，不证明当前部署服务实际返回 `c`。
- 新开 IAB SPA 标签仍被重定向至 `/login`，不能复用用户先前确认的登录态。随后按用户明确提供的本地测试账号在 `127.0.0.1:5273` 执行一次登录，页面实际返回 `[1003] 企业信息不存在：领码科技`；未再次尝试其它租户或账号。登录页公开企业目录的实际下拉仍包含“领码科技”；源码确认该目录按 `Base_Enterprise_Info.ShortName` 供登录 `entName` 使用。当前 Vite 配置代理目标为 `https://spark.lingmacn.com`。因此目录可见与同目标登录接口拒绝存在服务端/部署状态不一致；不据此猜密码错误或切换租户。错误页截图已保留在交互浏览器标签。本次没有采集线上查询回执或执行业务写入，真实部署 `c` 回包核验保持待办。
- 低价只读盘点覆盖物理目录预览、workflow 文件、蓝图节点删除/资源及注册命令；主控另独立核对看似可迁移的 legacy layout 读取：它实际由正式 `DataSpaceReferenceLayoutResource` 作为 file DataView 查询，设计会话通过同一视图 `refresh()` 接纳，并校验 `DataSet`/resource identity；其底层 `LowcodeDesignApi` 只是数据资源 owner，不是页面第二查询链。`readRequestScope().token` 已包含所选 application id 与 application revision，已有异步应用切换测试验证旧结果失效，故不构成新缺口或安全迁移候选。
- 当前没有可在“不改 Java、SPA、唯一 SPARK data API”合同下立即实施且能端到端验证的新增垂直切片。物理预览仍缺任意目录资源的正式模型身份、稳定主键、权限快照和完整分页证据；workflow 文件仍缺目录/文件 DataView 身份与权限/结果接纳合同；蓝图删除仍缺完整子树集合及挂载文件/引用完整性证明。未以 DataView 外壳包装原请求。
- **状态：**本轮只读复核，无源码/模型/业务数据改动。树新增/编辑的客户端 DataView 实现保持已推送状态；部署端 `c` 实际返回、SPA 保存回读及其它已登记逃逸仍开放。整体数据统一目标继续 active，后续优先取得现有服务合同/已认证 SPA 证据后再开下一项实施。

### 2026-10-27 子行权限服务端源码合同核验

- 只读检查 `E:\lowcode-jdk17`（不编译、启动或修改）：`lowcode-anyline/.../RowPermissionHandler.java` 在默认编辑分支对自引用模型写出 `c = !b`（`b` 来自 `handleSysConfig`）；常规权限分支仅在 `cur.isSelfReference()` 时写出 `c`，其值要求 `!b`、模型 `isAllowAdd()` 且 `AllowAddChildFilter` 命中（或未配置过滤条件）。随后将该 map 放入行 `lingma_sys_params`。`lowcode-common-data/.../SysParams.java` 以 `@JsonProperty("c")` 声明 Boolean 序列化字段。源码合同表明无需新造字段协议，现有服务实现已有条件计算路径。
- 查询切面将权限写回每行，GetData 结果包装器再把行集合放入 `Result.data`；因此源码链有把该位回传的既有路径。客户端回归 `pnpm exec vitest run src/platform-adapters/api/platform/data-space/runtime/tests/data-space-permission-parity.test.ts` **1 file / 54 tests passed**，覆盖仅 `c === true` 授权、缺省/错误类型拒绝、父行索引及失效上下文拒绝。该用例是客户端合同夹具，不是服务端或部署响应测试。
- 与本仓 `DataPermissionSets.c?: boolean` 及只消费明确 `true` 的父行授权映射一致。这里仅证明本机参考 Java 源码存在实现；无法证明当前运行服务部署了该版本、目标模型被识别为自引用，或真实响应包含 `c`。
- 本轮未更改 Java、未发服务请求、未写业务数据；SPA 标签当前不在登录态，线上权限回执仍需授权会话核验。服务端源码证据不得替代真实响应。

### 2026-10-27 恢复 NewApp SPA 会话与蓝图权限烟测阻断

- 用户明确授权使用本地测试账号。首次提交登录页默认显示的企业名称 `领码科技` 返回 `[1003] 企业信息不存在：领码科技`；随后在企业下拉中重新选中正式目录项，再提交同一授权测试账号，成功进入 NewApp 应用列表，页眉显示用户“王涛”。未尝试其它账号或租户，未回显口令。该结果证实重新选中目录项可恢复当前会话；不单独推断服务端具体拒绝根因。
- 从 NewApp 的正式应用导航打开“开发工作台”，运行身份为 `NewApp/D99A1DCE9894698799101EFD70F8FC76`，应用为“元数据管理”。真实 SPA 蓝图装载显示 `项目蓝图加载失败: TypeError: SPARK 字段 ValueFun ValueFun 缺少 Type`，页面树为“项目蓝图为空”。因此没有成功接纳 `Base_NavigationInfo` 查询结果，未能观察任何父行权限，也未创建子节点或页面文件；没有保存、删除或更改正式模型配置。
- 权限边界复核：正式查询上下文在交付给 DataView 消费行前会去除 `lingma_sys_params`（`src/platform-adapters/api/platform/data-space/runtime/query/data-space-query-context.ts`）；其中 `c` 由权限 owner 规范成行级 `allowAddChild`，只能经 `DataView.createChildActionState(rowKey)` 验证授权语义。当前公共页面消费合同不暴露原始 `c` 字段；不能用 UI 状态声称取得字面 `c`，也不使用 DevTools、原始 HTTP 或内部快照绕过 SPARK data。
- `ValueFun` 解析仅针对查询输出投影字段；未显式投影时使用当前视图查询列（`src/platform-adapters/api/platform/data-space/runtime/query/data-space-query-options.ts`）。当前真实 SPA 的正式默认加载路径在此解析阶段失败。台账既有调查无法从错误别名确定具体原始模型字段；本次未修改字段定义或运行时容错逻辑。只有找到现存的、正式配置且排除异常字段的有效导航视图，才能继续通过公开 `DataView` action state 做只读授权语义烟测；现有证据未确认该视图存在。
- 本轮仅登录及 SPA 导航/错误观察，无业务数据写入；自动化客户端合同和参考 Java 源码证据不等同于当前服务的 `c` 响应。**状态：**NewApp 会话已恢复；当前部署 `Base_NavigationInfo` 查询在 DataView 接纳前被 `ValueFun` 配置/投影解析错误阻断，真实 `c`/父行新增权限及子节点保存回读烟测仍未完成。整体唯一数据通道目标继续 active。

### 2026-10-27 正式蓝图 DataView 只读配置盘点

- 登录后沿 NewApp/D99A 的 SPA `数据空间管理` 查询正式数据空间 ID `7AB874097A1E8711A42FD845939A6E05`，正式目录读回名称“功能管理”、应用“元数据管理”；打开设计器只读查看到 23 个模型，主业务模型为 `Base_NavigationInfo`。查询与设计器均在正式页面链路完成，未调用直连后端接口。
- 在 `Base_NavigationInfo` 的“数据视图”页只读查看现存 `default` 与 `catalogBindings` 两个命名视图。二者均未配置查询字段投影（沿用模型输出字段）；`catalogBindings` 的输出类型、节点主键、父字段、子节点标志字段及自引用输出类型均未配置，因而不是可直接用于子项权限/树语义验证的既有自引用视图。页面明确表示无投影时沿用模型输出。
- 设计器字段候选仍提示“字段候选尚未完整读取或有未保存修改”；不从该屏臆断 `ValueFun` 原模型字段身份。仅点开查询输出后发现界面不能启动查询预览；随即通过“取消未提交修改”丢弃视图/绑定草稿，关闭设计器并回到目录，未保存任何视图、字段、布局或模型更改。
- **状态：**已确认目标正式空间中没有可直接承接该烟测的现成窄投影自引用 DataView；DevSystem 当前默认查询仍被 `ValueFun 缺少 Type` 阻断。要继续验证需先在允许的正式配置边界定位并纠正实际异常字段/合同，或取得另一个既有有效自引用视图；否则不创建临时正式视图、不写父子节点数据，也不声称部署端 `c` 已核实。整体统一数据链目标 active。

### 2026-10-27 `Base_NavigationInfo` ValueFun 阻断字段定位

- 在已认证 NewApp SPA 的正式数据空间设计器中只读检查 `Base_NavigationInfo` →“字段呈现”，定位到异常字段 **`MobileUrl`**（说明“移动端地址”，类型 `varchar`，当前勾选输出）。其值函数单元格显示空值，同时提示“值函数原文已保留；格式无效，请明确选择函数修复或清空。”页面运行时错误为 `SPARK 字段 ValueFun ValueFun 缺少 Type`。这把前一节“尚不能从错误别名确定具体原始模型字段”更新为已定位 `MobileUrl`；但 UI 不展示保留的原始配置文本或字段 rowid，不能进一步推断其原始函数内容/来源。
- 因 `MobileUrl` 是共享模型输出字段，清空或重设会影响该模型所有消费者；既有确认只覆盖七个估算字段输出配置，不包含此字段。本轮未操作“编辑”、未修改模型/视图、未保存配置，也未使用容错跳过正式字段。真实 DataView 接纳及 `c` 权限 action state 烟测仍被此异常阻断。
- 本轮仅 SPA 只读核验与台账更正；没有直接 API/HTTP、后端 Java、业务数据写入或页面刷新。后续先核对 `MobileUrl` 的原生字段/ValueFun 合同与消费者，再确定不扩大影响面的修复边界；未获授权前保持正式配置不变。整体统一数据链目标继续 active。

### 2026-10-27 MobileUrl 对 DataView 查询接纳的源码复核

- 主控复核低价只读审查结论：蓝图 `BlueprintWorkspaceDataView` 正式绑定 `Base_NavigationInfo@default`，请求字段包含 `MobileUrl`。`captureDataSpaceViewQuery()` 在 `params.projection` 未提供时先从 `view.fieldProjection` 构造全部输出字段并解析每个非空 `ValueFun`，之后才根据 `params.fields` 取子集；因此现有蓝图限定字段列表仍会被共享 `MobileUrl` 的 malformed ValueFun 阻断。这是 DataView 查询选项解析顺序造成的全查询失败，不表示服务端拒绝 `c`。
- 查询未成功时没有当次 DataView 查询上下文，`fieldAccess`/行操作状态不能据此验证授权。`lowcode-application.ts` 的导航根辅助 `GetData` 会归一化行，但不建立 DataView 查询/权限上下文，不能拿来替代权限烟测。目标模型现有 `catalogBindings` 属另一正式视图但无自引用输出配置；改用它也不能代表当前蓝图 scope。
- `MobileUrl` 在蓝图运行/编辑中有真实消费者（导航移动端目标），不能直接从业务读取字段清单永久删去来绕开错误。未发现已验证且隔离于正式配置的 SPA 只读投影入口；当前不通过改模型配置、篡改视图或直连请求绕过错误。后续候选是核实字段实际 ValueFun 原文并取得精确修复授权，或在不损失字段业务语义的前提下为 SPARK data 查询建立明确的投影选择先后合同并完成回归；改变共享字段的读取/计算语义须另行评估。
- 本轮源码复核为只读；没有Java改动、请求、模型配置或业务数据写入。用户凭据已用于重新进入 SPA，测试账号不再是阻断。真实部署 `c` 权限及子节点保存回读仍未验证，整体目标继续 active。

### 2026-10-27 `MobileUrl.ValueFun` 安全修复与 SPA DataView 恢复验收

- 按用户对精确字段记录的授权，通过已认证 SPA 的数据空间设计器编辑 `7AB874097A1E8711A42FD845939A6E05@Base_NavigationInfo` 字段呈现；本次只清空正式字段记录 `2D7EDDD3F8FC928F93D3AE3318300252`（`MobileUrl`，`varchar`，说明“移动端地址”）的无效 ValueFun。先前正式元数据 DataView 读出的原值为字面 JSON 空字符串 `""`，不是可执行函数配置；保留 `MobileUrl` 字段、输出勾选和移动端目标值语义，不改其它字段/视图。全过程通过 SPARK data 设计器保存，没有使用直连 API、浏览器内网请求、数据库或 Java。
- 保存按钮第一次返回“提交尚未完全确认，请先核验；不会重复提交”。未再次点击保存；随后 SPA 状态回显“本次字段配置已批量保存”，字段配置按钮全部变为禁用。关闭模型和数据空间后，再由正式目录重开该空间；重新按需加载 `Base_NavigationInfo` 字段呈现，`MobileUrl` 的无效格式提示已消失。重开后正式模型查询预览以“完整结果”查询成功，返回 `行数 10、总数 2949、状态 Loaded`，输出字段集合包含 `MobileUrl` / “移动端地址”。这确认修复后 DataView 可以接纳查询并读到完整分页结果；未写任何业务行。
- 本地修复查询投影解析顺序：仅解析本次请求选中的输出字段 `ValueFun`；未知/重复/非法请求字段仍失败，未指定 `fields` 时仍严格校验全部输出字段。回归用例覆盖未选中的异常 ValueFun 不阻断 `salary` 投影、显式选中异常字段拒绝，以及字段列表缺省时拒绝。`pnpm --dir packages/spark-lowcode-api exec vitest run --config vitest.config.ts src/platform/data-space/runtime/data-space-runtime-api.test.ts`：1 个测试文件、123/123 通过；权限 parity 测试 54/54 通过；针对两处改动文件 ESLint 通过；`git diff --check` 通过。包级 `typecheck` 仍因 `dictionary-workspace.test.ts` 的 5 条已有无关错误失败，未触碰该测试文件。
- 服务端子行权限结论仍未实证：仓内正式消费合同为自引用行读取 `lingma_sys_params.c`，且只有明确 `c === true` 才允许；执行入口是 `DataView.createChildActionState(rowKey)`，原始权限参数不会直接暴露给行消费者。本次 SPA 正式查询虽成功，但完整结果预览没有呈现 `c`、`lingma_sys_params` 或公开父行新增 action state；因此不能据此声称当前部署服务返回了 `c`，也未新增/保存子节点。真实子行权限与保存回读烟测仍待有公开 DataView action-state 验收入口/既有有效自引用视图后完成。
- 本节实现改动仅涉及 SPARK data 查询投影解析及其回归测试；真实 SPA 元数据修复亦通过设计器的 SPARK data/DataView 链完成。没有修改 Java 或写入业务行；真实 `c` 权限仍未验证，统一 SPARK data 目标及物理目录/workflow 文件旁路继续在唯一计划中跟踪。

### 2026-10-27 `c` 烟测候选数据空间复查

- 在保持登录的 NewApp/D99A SPA 中通过正式“数据空间管理”目录清除旧筛选并只读查询“组织”候选。`组织机构管理`设计器读回 0 个模型；`组织架构`读回主业务模型 `Base_DepartInfo`，但页面标注模型目录尚未完整确认、尚无视图配置，目录含 4 张数据库表、1 个视图和 1 个字典。它们均没有可确认的现存自引用 DataView / 行 action-state 消费入口，不能据此观察部署端 `c`。
- 查询、目录筛选及设计器读取全部通过 SPA 正式页面；没有调用直连接口、DevTools 或 Java，也未改配置、创建视图、增加/修改/删除业务行。没有读取或回显认证口令。
- **状态：**上节 MobileUrl 修复后 `Base_NavigationInfo` DataView 正式查询已恢复，但数据预览不暴露 `c` 或 `DataView.createChildActionState(rowKey)`。目前新增候选也无可用的既有绑定视图。客户端 `c` 守卫与参考服务源码均有证据，当前部署 `c` 实际返回及子节点保存回读仍未验证；不把缺少可公开验收入口伪报成拒绝或授权结果。总体目标继续 active。

### 2026-10-27 项目蓝图按 DataView `c` 权限呈现子节点入口

- **原缺陷：**NewApp/D99A 正式蓝图树对每行无条件显示可点击的“新增子节点”。即使原 `addChildNode` 命令最终会由 `BlueprintWorkspaceDataView.preflightChildNode()` 拒绝，界面仍把未授权行呈现为可操作。
- **修复：**新增 `childCreateActionState(nodeId)` 只读投影：唯一活动蓝图 DataView session 必须存在，已完成树查询，且当前 `rowid + SysId` 行身份匹配；随后只消费 `view.createChildActionState(row)`。scope 失效、owner 不唯一、未加载或缺行均归为 `unknown`；UI 仅对 `enabled` 行显示子新增入口。权限判断不读取原始 `lingma_sys_params.c`；根级新增按钮保持独立。`childCreateActionState()` 先执行 owner 当前 scope/lifecycle 检查，防止应用切换时显示旧权限。
- **TDD 与门禁：**新增未加载、缺行、hidden/disabled、enabled 显示并仍调用原新增命令、stale scope 用例；两次 RED 均按预期失败，再转 GREEN。主控重跑 `pnpm exec vitest run tests/app/dev/dev-site-tree-move.test.ts tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts`（2 files / 28 tests passed）、`pnpm exec vitest run src/platform-adapters/api/platform/data-space/runtime/tests/data-space-permission-parity.test.ts`（54 passed）、5 个改动文件 ESLint、`pnpm run typecheck`、`pnpm run verify:rules`、`pnpm run build` 与 `git diff --check`，均退出码 0。`verify:rules` 中 AI model spec 扫描报告既有 2 条 warning、1 条 info，但门禁通过；构建输出若干 bundler annotation/dynamic-import warning，构建通过。
- **真实 SPA 只读烟测：**从原生应用入口打开开发工作台；正式状态显示项目蓝图已就绪、41 页。经同一正式 DataView 展示 84 个树行；热更新后每行仅保留删除图标，84 行的新增子节点按钮均不再呈现；工具栏“新增模块”仍启用。未点击保存、未新增/删除业务节点或页面文件。该结果证明当前 DataView action state 对这些行没有 `enabled` 授权，不足以断言部署服务没有返回字面 `c`，后者仍受隐私化封装；未做子行保存回读。
- **状态：**子行入口现按 DataView action state 控制；服务端 `c` 字段本身、任何父行获准情形及新增保存回读仍待正式运行证据。蓝图树删除和完整子树行集合权限另为开放缺口。整体统一 SPARK data 目标继续 active。

### 2026-10-27 工作流文件读取 DataView 化合同复核

- 低价模型只读复核 `workflow-designs.ts` 的目录、`design.json`、`definition.json` 读取及其全部消费者。`WorkflowDesigns.vue` 使用目录与两种文件；AI runtime `agent-workflow-bindings.ts` 也读取 `definition.json`，因此只迁移页面会留下数据旁路。
- 当前 `ProjectToolResource` 的正式资源身份/owner 专属蓝图工具 `{pageId, rule.json|script.js|style.css, versionId}`，不能复用为工作流 `{applicationId, workflowId, design.json|definition.json}`。`attachStagedDesignView` 只负责一个 scope 下的单文件 staged 行，不提供目录枚举或真实文件权限证明；`attachWorkflowDesignEdit` 则是另一条 `/api/DataWorkFlowDesign/read/write` 结构化 `nodes/connectors` 合同，不等同于两份 JSON 文件。
- 底层 `LowcodeDesignApi.listFiles` 只返回名称及更新时间，当前规范化条目不含文件/目录类型或递归语义；`readTextFile` 提供应用文件读取，但没有可由 DataView 消费的行/字段授权快照。故目前无法可靠从目录返回值判定 workflow folder，也不得为 DataView 合成服务端授权。活跃文件写入仍拒绝，保持不开放写入。
- **解锁条件：**需要独立的正式工作流文件资源身份；目录清单必须由具备明确文件夹类型与身份的 owner 提供；固定应用身份、workflowId、文件名并隔离切换后的旧异步结果；页面与 AI runtime 共用同一资源 owner；只呈现有证据支持的读取权限。测试须覆盖跨应用/文件身份错配、文件名越界、切换失效、缺失与 HTTP 失败区分及两个消费者共用资源服务。
- 本轮没有业务代码改动、Java 修改、SPARK 请求或文件/模型写入；未执行自动化测试或在线烟测。**状态：**工作流目录及文件读取仍为明确的数据层逃逸项，目前缺文件目录类型和授权消费合同，不能通过包装旧 API 声称收敛。整体统一 SPARK data 目标继续 active。

### 2026-10-27 开发工作台按参考仓项目蓝图整合差距与顺序

- 按用户最新指令核对“开发工作台按参考仓项目蓝图整合”。旧路径 `E:\r\sparkproject\apps\appworks\src\ui` 在当前磁盘不可访问；当前可核实的参考实现位于 `E:\r\sparkproject\packages\ui\domain\metadata\src\features\application\application-function-management\ui\application-function-page.vue`、同目录 `use-application-function-page.ts`，蓝图结构/API 位于 `E:\r\sparkproject\packages\data\metadata\src\api\ApplicationFunMan\project-blueprint.ts` 与 `ApplicationFunMan.ts`。它们作为参考源事实，不把旧 API 或旧权限实现当作本仓目标合同。
- **参考原页事实：**左侧懒加载、可拖拽蓝图树；工具栏含根/同级/子级新增、删除、AI新增、功能预览、需求说明书导出；切换节点前确认未保存内容。右侧六域为基本信息、原型描述、数据空间、导航属性、导航宿主、任务信息。基本信息有可选数据空间的选择/改绑/解除与显式默认空间绑定；原型域有保存、版本列举/新建/应用/删除、预览和图片交互；导航属性维护目标、移动端目标、菜单可见/子项位置/跳转/显示/对齐等字段；导航宿主管理可分页资源关系。任务信息在参考代码中为缺资源提示，不应伪装完成。
- **本仓已恢复：**`DevSystem.vue` 为 SPA 宿主，含应用选择、AI编辑/审批、预览、统一保存与状态栏；`ProjectBlueprintTree.vue` 使用正式蓝图节点和 DataView，支持根新增、搜索、树拖动、按正式 action state 的子新增、删除、展开/折叠与策划文档导入；`BlueprintWorkspace.vue` 有策划、原型、数据规划、估算、开发交付、发布运行阶段，节点读写由 `Base_NavigationInfo` DataView 承担，数据规划复用共享设计器。当前工作台已有大量本仓专用能力，不应为视觉相似而删去。
- **主要差距：**当前阶段标签与参考六域结构未按原语义对应；参考的原型版本生命周期与预览入口、完整导航属性、导航宿主管理、基本信息中的数据空间绑定命令、AI新增/AI填表及正式导出任务均未证明已在本仓完整恢复。全树加载与参考懒加载行为需结合真实 DataView 权限和异步生命周期评估。数据空间权限配置页受本仓 0.3 暂缓要求约束，不照搬参考权限页；任务信息先保留真实缺口，待正式资源注册后接线。
- **整合实施顺序：**(1) 逐操作核参考字段/资源/调用者/取消及失败行为，并映射到 `Base_NavigationInfo` 和现有 DataSpace/资源 DataView；(2) 先按 SPA 和标准组件重组为参考六域信息层级，保留估算、交付、AI 审批等本仓能力；(3) 每个缺失领域操作分别接入获正式身份及授权证据的 DataView/命令 owner，文件和数据库命令分别确认，不假设事务；(4) 页面与 AI/导出消费者共享同一 owner，删除业务层直接 API 旁路；(5) 自动化覆盖节点切换、取消、失权、旧请求、分资源部分成功，再逐项做已认证 SPA 只读或明确批准的写回读烟测。
- `BlueprintWorkspace.vue` 文件快照命令已由低价模型接入同一正式运行 DataSet 的 `PageToolFilesDataView` 命令视图，并通过 `DataSet.saveChanges` 提交。文件版本上传/目录回读继续由文件资源 owner 内部适配；节点 `VersionId` 发布指针由 `Base_NavigationInfo` DataView 单独保存回读，不声称两个来源具备事务。未知回执按原命令身份核验，不重放上传；目标在文件已接受、DataSet 回执返回前切换时，原接受回执保留在活动 owner，恢复原目标后复用，不生成第二版本。项目切换会释放该 DataSet 与 owner。代码层子闭环完成；跨整页重载后的未知文件回执恢复仍未证明。
- 导航显示方式 `NavigationShowType` 与水平对齐 `HorizontalAlignment` 已在既有节点属性面板增加字段权限驱动输入，值通过原 `blueprintDraft` DataView 代理进入同一 DataView 编辑覆盖、自动保存/取消与正式字段校验。参考仓选项依赖动态字典 `NavigationShowType_Content`、`Navigationposition`；本仓暂时没有相应正式 DataView 选项绑定，因此目前按原字符串提供自由文本，不搬用旧接口、不猜枚举。菜单选择体验仍待正式绑定字典视图后完成。
- **自动化验证：**快照与导航组件回归 3 个文件/42 项通过；全仓 `typecheck` 通过；8 个改动源/测试文件 ESLint 通过；正式 `generate:class-model-surface` 输出 968 个声明文件、1990 个符号、1599 个索引、3178 条语义缺口；随后 `verify:rules` exit 0（AI model spec 保留2条既有 warning、1条 info）；`pnpm run build` exit 0，含依赖侧已有 bundler warning；`git diff --check` 和目录限制通过。没有 Java 改动。
- **SPA 只读烟测：**NewApp/D99A 已认证开发工作台会话保持有效，正式树显示 41 个页面；本轮只读查看页面状态，没有新增/保存/上传快照，也没有验证新控件在属性抽屉的在线写回。当前页面仍显示原有六阶段标签，未完成参考六域信息层级重组。
- **下一批顺序更新：**(1) 在不改变业务合同的前提下，将工作区按参考六域重组信息层级，并将估算/交付/发布等本仓能力保留为清楚的扩展域；(2) 查找/注册可由 SPARK data 消费的动态字典选项视图后，将两个文本框升级为正式选项绑定；(3) 先取得 `Base_Navigation_Desc_Version` 与 `Base_Navigation_DataRelation` 的真实模型绑定、字段定义和权限，再实施原型历史及 NavHost；(4) 继续核准基本信息数据空间绑定命令、AI新增和导出任务及共享消费者；逐项做取消、节点/应用切换、失权与部分回执验证。**状态：**快照命令逃逸已代码收敛，导航两字段有 DataView 写回路径；整合参考六域和整站运行验收仍未完成，整体计划 active。

#### 原型历史与导航宿主的正式资源合同补查

- 实际参考 API 对原型历史版本 `Base_Navigation_Desc_Version` 按 `prowid` 查询 `{rowid,prowid,VersionName,desc}`，新增 `{prowid,VersionName,desc}`，删除以 `rowid` 定位；应用版本会把其 `desc` 写回当前 `Base_NavigationInfo.htmlDesc`。当前内容保存与历史记录新增是两个独立提交，不能伪装为事务。参考代码识别的字段名不证明本仓正式字段类型、主键或权限。
- 参考导航宿主读取/写入 `Base_Navigation_DataRelation`，字段语义含当前节点 `prowid`、宿主参数、目标数据空间、模型/物理来源名称、值/文本/父字段及参数处理方式；下游运行菜单把该关系投影为 `dataMenus` resource/fields/routeParameters。它不是项目蓝图树边，也不是本仓 `DataResourceRelation` 或 DataView cascade。
- 核对本仓 `config/pages/application/project-blueprint/pagedata.json` 的正式场景绑定，目前仅有 `Base_NavigationInfo`（`default` 与 `catalogBindings`）；`Base_Navigation_Desc_Version`、`Base_Navigation_DataRelation` 均未绑定。`config/pages/data-platform/data-space-catalog/pagedata.json` 也未声明两模型；全仓源码/测试未发现这两模型的本仓业务 DataView owner。
- **当前阻断与最小落地条件：**原型历史和导航宿主管理暂不能直接加业务界面/命令；须先用正式数据空间/元数据 DataView 读到两模型绑定 ID、字段定义和当前查询输出权限，再由当次 DataView 的行/字段权限判定读写；保持每条记录以父节点身份过滤、旧请求切换失效、文件/数据库等资源回执分开。不得从参考列名猜 `modelId`、字段类型、主键、required/output 或运行授权，也不得通过直连参考 API 实施。
- **下一批顺序：**继续完成当前开发交付快照命令的 DataView 收敛；之后优先复核本仓已有 `Base_NavigationInfo` DataView 字段，补齐无需新增模型绑定的参考导航属性，并按参考六域重组工作区信息层级。原型版本和 NavHost 在正式绑定/授权证据取得前登记为待解锁；数据空间权限页面保持本仓 0.3 暂缓边界，任务信息维持真实缺口。

### 2026-10-27 开发工作台接入参考仓项目蓝图六域

- **实施：**将实际 SPA `BlueprintWorkspace` 编辑区域由本仓旧阶段标签重组为参考域：基本信息、原型描述、数据空间、导航属性、导航宿主、任务信息；节点估算、开发交付、发布运行完整保留在“本仓扩展”。这次改的是生产入口的工作区，不是旁置未引用面板。
- 基本信息复用 `NodeBasicInfo` 的能力字段；导航属性复用其带 DataView 字段权限的菜单标题/图标，以及现有 Target/Layout/State 面板。为 `NodeBasicInfo` 增加可选 `sections` 筛选，省略时保留原完整行为。原型描述复用现有 `htmlDesc` DataView 编辑；数据空间复用原 `DataPlanningPane` 与共享设计器。所有变更仍进入当前 `Base_NavigationInfo` DataView 编辑覆盖、统一顶部保存/取消与关闭保护，没有第二份草稿或保存器。
- 缺失功能如实展示：原型历史版本资源未绑定、NavHost 正式模型绑定未就绪、参考任务信息暂无资源。动态字典 `NavigationShowType_Content` 与 `Navigationposition` 仍无可消费的正式 DataView，相关显示方式/对齐暂为受字段权限约束的自由文本，不猜枚举。
- **TDD：**实施者先用新域断言得到旧工作区标签不匹配的 RED，再完成结构与共享草稿测试；主控定向重跑 `tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts`，1 文件/30 项通过，覆盖六域结构、扩展保留、memo 字段 DataView patch/dirty/取消、拒绝写权限及 NodeBasicInfo 分域和默认兼容。
- **正式生成与门禁：**运行 `pnpm run generate:class-model-surface`，968 个 DTS、1991 个符号、1599 个索引、3178 条语义缺口；`NodeBasicInfo.sections` 声明已进入生成物，Section 文档补齐后语义缺口回到原值。主控最终全仓 `typecheck`、三处改动源/测试 ESLint、`verify:rules`、`pnpm run build` 均通过。构建含既有 bundler 动态导入警告；AI model spec 有 2 项既有 warning 和 1 项 info。
- **真实 SPA 只读烟测：**NewApp/D99A 已登录工作台热更新后显示七个主标签（六域加本仓扩展），仍显示 41 个页面。已查看基本信息、导航属性、导航宿主和任务信息；导航域真实呈现标题、图标、目标、移动端目标、打开方式、子项布局、菜单显示/排序字段；两个缺资源域显示登记提示。未写入、保存、上传或改变正式蓝图数据。
- **边界与下一步：**本批只完成信息架构重组，不代表参考项目蓝图所有操作已恢复。后续仍需：为动态字典选项建立正式 DataView 绑定；获得 `Base_Navigation_Desc_Version`、`Base_Navigation_DataRelation` 正式绑定与权限后再实现原型版本和 NavHost；继续核准数据空间改绑、AI新增和导出任务及共享消费者。保持 SPA 与 SPARK data 唯一数据通道；不改、不启动、不部署 Java。整体计划 active。

#### 导航属性动态字典选项 DataView 接线（2026-10-27）

- **实施：**在正式数据字典场景 `69B79AB779DF4C12A5595DACDF3283F1` 的 `_Base_DictData` 下新增隔离只读视图 `NavigationShowType_Content` 与 `Navigationposition`，分别按正式类型 ID 过滤并仅查询 `rowid/typeid/val/txt`。开发工作台 `PageRuntime` 同时拥有蓝图目录 DataSet 和字典编辑场景 DataSet；导航面板的标准 `FieldSelect` 用完整 `场景ID@模型名@视图ID` 绑定当前 `Base_NavigationInfo` 行与选项 DataView。候选查询失败、类型/字段/候选不完整时保持只读并显示错误；所有编辑仍由标准字段组件写入原蓝图 DataView，发出变更后通知既有外部脏态，不引入页面草稿或第二保存器。
- **主控复核与修正：**确认 `filterExpression` 位于视图顶层、运行时使用真实 `PageRuntime` 的同一 `resolveView` 绑定、工作区释放运行时并隔离项目切换。发现新标准字段需发出 `update:modelValue` 通知外部脏态，已补齐回调及组件合同测试；测试文件移入 `tests/app/dev/blueprint/` 后目录门禁通过。
- **自动化验证：**目标领域/配置测试最终 81 项通过（含数据空间目录、动态字典视图配置、导航字段绑定与外部脏态通知）；受影响文件 ESLint、全仓 `typecheck`、`verify:pages-config`、`verify:rules`、`generate:class-model-surface` 和 `build` 通过。ClassModel 正式生成 968 个 DTS、1991 个符号、1599 个索引、3178 条语义缺口；规则扫描保留既有 2 条 AI model spec warning、1 条 info。构建保留既有 CodeMirror ineffective dynamic import warning。没有 Java 更改。
- **真实 SPA 只读烟测：**在原已登录标签恢复开发工作台，正式蓝图回读 41 个页面。进入“导航属性”并切换至“数据空间设计”节点后，动态候选把 `0` 展示为“在模块子级中显示”、`Left` 展示为“居左”，证明正式字典 DataView 已被运行消费。仅切换节点与查看选项标签，未编辑、保存或上传；未验证具备字段写权限节点的下拉交互与保存读回。
- **状态与后续：**动态字典消费这一项已完成代码闭环并通过只读 SPA 展示；开发工作台按参考项目蓝图的整体实施仍 active。下一步继续取得 `Base_Navigation_Desc_Version` 与 `Base_Navigation_DataRelation` 的正式身份、字段和当次权限证据，再实施原型历史及导航宿主管理；同时继续核准数据空间改绑、AI新增、功能预览/导出及共享消费者。六阶段/扩展的信息架构不等于全业务等价，不能据此宣称整合完成。持续遵守 SPA、唯一 SPARK data 数据通道及不改/不启动/不部署后端 Java。

#### 原型历史与导航宿主只读 DataView 接线（2026-10-27）

- **正式配置：**在活动蓝图场景 `7AB874097A1E8711A42FD845939A6E05` 通过数据空间设计器的“5 数据视图”编辑器，为 `Base_Navigation_Desc_Version`（模型 ID `7AB874097A1E8711A42FD845939A6E05p007`）和 `Base_Navigation_DataRelation`（模型 ID `6ab982ff-afa3-4d06-99ef-1c500b7587c6`）分别新增同名 `default` 视图；每项显示“视图配置已保存并回读确认”。只保存模型绑定和默认视图，不设自动查询、过滤、输出投影或级联，不改模型字段、数据库记录或蓝图业务记录。工作台 `PageRuntime` 运行装配使用的远端场景 pagedata 是正式运行输入；这次也把同一身份、`autoLoad:false` 写入仓内 `config/pages/application/project-blueprint/pagedata.json`，使源码配置一致。
- **实施与数据边界：**原型历史和导航宿主现由标准 `RendererTable` / `FieldText` 按完整 `场景ID@模型名@default` 直接绑定只读 DataView；查询按当前 `prowid` 过滤，切节点/切运行时后重新解析并校验回包归属和可读性，失败清空原 DataView 状态。未创建页面行副本、保存入口或权限推断。正式模型的 CRUD 元数据仍未给出可确认的编辑/删除合同，本批只接只读消费；历史新增/应用/删除及 NavHost CRUD 不在本批开放。
- **自动化验证：**`tests/app/dev/blueprint-readonly-info.test.ts` 与 `tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` 合计 34 项通过；`pnpm run typecheck`、改动文件 ESLint、`pnpm run verify:pages-config`、`pnpm run build` 均退出 0。构建输出含已有 bundler ineffective dynamic import 警告；无 ClassModel 公共声明变化，无 Java 修改。
- **真实 SPA 只读烟测：**从应用导航在原登录态内切换到开发工作台，未整页刷新。工作台解析两个新增视图并渲染正式字段；对 `DataBaseManage` 节点 `A0FA2BA0CF0C82B40DF6A319A3D5831D` 和 `ApplicationFunMan` 节点 `7AB874097A1E8711A42FD845939A6E05` 依次查看原型历史与导航宿主，均为 `No Data`，没有查询错误；因此证明视图键解析和空结果呈现，不证明服务端有记录、字段授权充分或写权限。全程没有新增、修改或删除任何业务行。
- **当前状态：**只读运行绑定已完成，原型历史数据存在性、当次字段权限、正式主键及版本生命周期写回仍未验证；导航宿主的数据权限和引用完整性仍未验证。不得据此次空结果宣称完整蓝图功能已恢复。继续按单一台账推进其余域；SPARK data 为唯一数据通道、保持 SPA、不修改/启动/部署 Java。

#### 项目蓝图数据空间目录选择与正式绑定门控（2026-10-27）

- **实施：**删除基本信息中的手填场景 ID 与重复保存入口。标准 `FieldSelect` 绑定蓝图导航节点 DataView 的 `currentRow.conid`，候选选择器使用同一开发工作台 `PageRuntime` 中正式数据空间目录视图 `90A82E287930A234FEC3E687C94A93EA@Base_DataSet@catalog`，通过标准 `RendererDialog`、`RendererFilter`、`RendererTable` 查询、筛选、分页和选择；仅“确定”后修改原 DataView 的 `conid` 编辑覆盖。所有候选须具备当前目录行、可读 ID/名称及有效节点/项目/运行时身份。无清空/解绑操作。数据空间设计器只使用已正式保存并读回的 `conid`，待保存改绑时关闭设计器入口。
- **主控复核：**确认候选表和筛选器直接使用正式目录 DataView，未增加页面数组、手工请求或第二提交通道；选择只经蓝图 DataView 原编辑覆盖，取消不写；项目、节点或运行时切换后丢弃未完成的旧请求。目录查询按打开弹窗时触发，未更改目录视图的自动查询定义。本批未实施默认空间创建、解绑及跨资源引用清理。
- **自动化验证：**场景选择、DevState 宿主闭环和数据设计工作区历史测试 3 文件/54 项通过；目标源码与测试 ESLint、最终 `pnpm run typecheck`、`pnpm run verify:pages-config`、`pnpm run build` 通过。构建有既有打包器 ineffective dynamic import 警告。`pnpm run verify:rules` 失败，扫描器报告未由本批修改的 `blueprint-readonly-info.ts:5` 中 `queryBlueprintReadonlyView` 有 4 个位置参数（限值 3）；规则链在该项中断，后续子门禁未由此次命令执行。证据：`notes/evidence/blueprint-scene-picker-red.txt`（原始运行器输出压缩保存在同名 `.raw.zip`）、`blueprint-scene-picker-regression.txt`、`blueprint-scene-picker-typecheck.txt`、`blueprint-scene-picker-verify-rules.txt`。
- **真实 SPA 烟测：**沿当前已登录 SPA 标签查看开发工作台，未整页刷新。页面显示“项目蓝图为空”及 `项目蓝图加载失败: RequestError: Request failed with status code 502`；因此没有可选择的正式节点/目录记录，无法完成目录弹窗、筛选、分页或保存后重开实测。没有改动或提交业务数据。此为当前线上验收阻断，不以夹具测试替代真实验收。
- **状态与后续：**数据空间选择组件与正式绑定门控已实现并通过自动化验证；真实服务可用时须补 SPA 只读目录展示及节点切换隔离烟测。改绑保存回读、默认绑定/创建、解绑与完整引用检查仍未实施；本切片不代表项目蓝图六域整合完成。保持 SPA 和 SPARK data 唯一通道，不修改/启动/部署 Java；整体计划 active。

#### 场景选择弹窗运行时修复与 SPA 复测（2026-10-27）

- **运行时缺陷与修复：**复测中弹窗有标题和底栏、主体白空。根因是 `DataView.requestState` / `loadingError` 为普通对象属性，Vue computed 首次读取“未 Loaded”后没有响应式依赖；查询结束仅切换 `catalogLoading`，表格条件没有重新计算。通过显式响应式 `catalogReady` 表示此次目录视图已完成查询，在查询成功、错误、关闭和运行时/节点切换时设置/清理，不增加查询或保存链。
- **TDD 与自动化：**新增延迟查询 RED，查询从 Loading 切到 Loaded 后原条件不渲染 Filter/Table；新增直接挂载实际 `RendererDialog` 的默认主体/底栏 slot 合同测试。修复后定向回归 3 文件/56 项通过，改动文件 ESLint、最终 typecheck、build 和 `git diff --check` 通过。证据：`notes/evidence/blueprint-scene-picker-body-red.txt`、`blueprint-scene-picker-regression.txt`。当前全仓 `verify:rules` 已记录在上节，未改动的 `blueprint-readonly-info.ts:5` 仍导致其失败。
- **真实 SPA 只读烟测：**此前 502 后，在同一已登录标签 SPA 不整页刷新，工作台恢复显示正式蓝图 41 页面。进入 `DataBaseManage` 节点 `A0FA2BA0CF0C82B40DF6A319A3D5831D`，打开“选择场景”后目录 DataView 成功返回总数 1301、10 条/页；按“开票申请”过滤后得到 4 项。没有点候选、没有按“确定”、没有保存或改动正式业务行。
- **新增验收发现：**现有共享 `Base_DataSet@catalog` 的 DataView 默认 `autoCurrentFirst/autoSelectFirst` 行为会令查询首行成为当前/选中项；即使用户未点击候选，“确定”也处于可用状态。表格当前公开 props 没有直接选择回调，而 `currentRow` 也不能区分自动选中与用户点选。不能依赖当前行伪造显式选择；也不能只改本地 `pagedata.json`，因为工作台从正式 SPARK data 场景配置 owner 读回运行视图。
- **后续处理裁定：**Ruling：在正式数据空间场景中新增仅供蓝图选择的命名 DataView，显式关闭自动当前行/自动选中，并从该视图经标准 RendererTable 写入选择状态；先通过 SPARK data 设计器创建并回读，再镜像更新仓内 pagedata，最后测试“查询/筛选后确定保持禁用，用户点行后才可确定”。原因是共享 catalog 不应为蓝图选择改变默认行为，且远端配置才是 PageRuntime 真源；如果标准表格链仍不能证明点选事件，可安全返回 DataView 当前行，则此项保持阻断，不能加页面行副本或私有选择算法。该 DataView 无业务数据写入、不改 Java。

#### 项目蓝图默认绑定与解绑参考命令复核（2026-10-27）

- **参考命令事实：**参考 `ApplicationFunMan.ts:895-955` 新建默认空间时创建 `Base_DataSet`（`rowid=nodeId`、`Name=funName`、`Type=datasource`、`sysid`），并把导航行 `conid`、`dataSourceId` 设为 nodeId；如果数据集行已存在则只改名称。参考 `:965-1022` 以其它导航绑定、导航宿主关系和“零模型”判断空空间；`:1029-1078` 清空两个导航字段并可能删 Base_DataSet。这是参考旧 API 行为，不直接作为本仓合同。
- **本仓可证边界：**当前正式蓝图 DataView 投影只显式承接 `conid`，参考 `dataSourceId` 在本仓工作台 wire projection 中没有证据；不能猜测并镜像。蓝图树查询有最大行数和分页限制，`Base_Navigation_DataRelation` 尚未由该工作区加载，因此不能用已加载行证明无引用，不得实施“安全清理”删除。DataSet `saveChanges({views})` 能按正式视图选择改动，但文档明确不提供跨来源事务；即使一次命令覆盖多个来源，也不能宣称数据库多资源原子提交，部分/未知回执须分别处理。
- **计划：**先证实 `dataSourceId` 正式字段定义及行/字段权限，再经同一工作区正式 DataSet/DataView 接入显式默认绑定的多资源变更；核实各资源回执和未完成状态。解绑先限定为经正式 DataView 授权的导航字段清空；Base_DataSet 删除继续关闭，直到所有引用类别、完整分页及删除权限均有正式证据。没有业务写入；计划 active。

### 2026-10-27 开发工作台蓝图正式字段复核

- 在已登录 NewApp/D99A SPA 的数据空间管理页按正式 ID 打开“功能管理”空间 `7AB874097A1E8711A42FD845939A6E05`，从关系画布进入 `Base_NavigationInfo` 的“字段呈现”只读检查。可见 `conid`、`NavigationUrl`、`MobileUrl` 等正式字段；字段清单未见 `dataSourceId`。这证明当前 SPA 模型字段合同没有展示该成员，不推断底层物理表是否存在同名列。未修改字段或保存设计。
- 同场景 `Base_Navigation_Desc_Version` 的正式模型字段清单可见 `prowid`、`rowid`、`desc`、`versionId`、`VersionName`、`version`，输出列已勾选。字段/输出定义不证明实际查询行授权或新增/删除权限；未通过历史记录表单、DataView 回执测试写权限。
- 返回开发工作台同一 SPA（未整页刷新），正式蓝图状态“已就绪”、显示 41 个页面，六个参考域标签及“本仓扩展”均在当前宿主内。查看的 `DataBaseManage` 节点“导航宿主”视图为空结果；场景绑定控件仍待选择，未改动或保存蓝图数据。此为空集合呈现与宿主加载证据，不证明 NavHost 有写权限或数据不存在于其他节点。
- **Ruling：**当前模型缺少可核的 `dataSourceId` 字段定义，故默认空间双字段绑定/解绑不能按参考旧 API 写入；继续仅将正式 `conid` 视为本仓已证实的场景身份，暂缓创建/删除跨模型数据空间命令，直至正式模型与运行权限合同被证实。原因是按参考列名猜测或向 wire projection 手工补列会绕过 DataTable/权限合同；若底层物理字段实际上存在，当前暂停会延后完整参考行为恢复。

### 2026-10-27 开发工作台蓝图域归位复核与门禁收口

- **修正：**“绑定场景”仍被 `NodeBasicInfo` 放在“基本信息”标签，与参考仓的独立“数据空间”域不符。现将同一组件的 `data-space` section 归入“数据空间”标签；“基本信息”只保留能力字段。目录候选依旧绑定正式 `Base_DataSet@catalog` DataView，当前节点 `conid` 仍由标准 `FieldSelect` 绑定蓝图 DataView；选择、提交与取消仍走同一工作台 DataView/统一保存，没有新增页面状态或请求通道。数据规划提示改为指向当前数据空间域。
- **生成/合同：**将只读蓝图视图查询从四个位置参数改为单一 options 参数，解除正式规则扫描的 max-args 阻断；调用点及测试同步。ClassModel 没有变化，因此未重跑或手改 ClassModel 产物。
- **测试目录：**将只读视图和场景选择测试移到 `tests/app/dev/blueprint/`，满足本仓目录数量上限；未删减测试覆盖。
- **验证：**三文件聚焦回归 45 项通过；目标 ESLint、`typecheck`、`verify:pages-config`、`verify:dirs`、全量 `verify:rules`、`build`、`git diff --check` 通过。`verify:rules` 的 AI model spec 扫描有两条既有 warning 和一条 info，扫描与总门禁仍通过；build 存在既有打包器动态导入警告。一次较早 typecheck 抓到测试夹具的可选访问和宽状态类型问题，均已收窄后最终 typecheck 通过。测试运行器会输出 Vue Test Utils 未注册 Element Plus 组件的警告，45 项结果全通过。
- **SPA 只读复验：**登录的 NewApp/D99A 开发工作台未整页刷新，正式项目蓝图已就绪、41 页。基本信息页只显示节点能力字段；切换“数据空间”页后可见“绑定场景 / 选择场景 / 已保存场景 未绑定”，并显示“请先在当前数据空间中选择并保存一个正式场景”。没有选择候选、编辑、保存或改动正式蓝图/元数据。截图与交互状态仅证明当前 tab 分区和空绑定呈现，不证明 `conid` 写回权限或目录跨切换稳定性。
- **状态：**六域在 SPA 工作区中的显示域归位已修正；本次不推进绑定写回或旧参考双字段逻辑。`dataSourceId` 正式字段定义及当次权限仍未证实，默认绑定/解绑、多资源创建/清理继续阻断；原型历史与 NavHost 写操作授权、真实 B1 消费、AI新增、预览/导出和工作流文件统一通道等仍按上述条目开放。整体开发工作台蓝图整合与 SPARK data 收敛计划继续 active。本批无业务数据写入、无 Java 改动。

### 2026-10-27 开发工作台唯一数据通道二次审计

- **当前分支复核：**`codex/ai-data-entry` 工作区在上次提交 `cae02cc2f` 后干净，HEAD 与 `origin/codex/ai-data-entry` 一致。此次未修改正式业务配置、蓝图行或 Java。
- **蓝图读写仍是混合链：**开发工作台 SPA 主树确实经 `PageRuntime → BlueprintWorkspaceDataView → DataView/DataSet.saveChanges` 读取和保存；但 `ProjectWorkspace` 所持 `blueprintGateway` 仍由 `createLowcodeProjectGateways()` 装配，在 `lowcode-runtime.ts` 对 `lowcodeApi.blueprint` 执行读、新增、更新、删除、移动。AI 项目策划使用 `editor.saveAll()` 时仍可触发 `ProjectWorkspace` 的直接蓝图保存逻辑。故“主工作台树主要操作已使用 DataView”不等于“蓝图全部读写唯一走 SPARK data”；不可先删这些方法，必须逐消费者迁移并确认 AI 输出、节点批量保存及回执语义。
- **文件与导入：**场景定义使用正式 DataSet/DataView；页面三文件普通 `ProjectWorkspace` gateway 与 `PageToolFilesDataView` 命令 owner 并存，命令 owner 内部再调用文件适配器。要逐写入类型核清真实调用和回执，不能把命令行当文件正文，也不能假设跨数据库/文件原子提交。策划附件上传及 `planningAttachmentRef` 绑定当前为显式拒绝实现，不是可运行上传旁路；在有文件资源和引用回读合同前不得重新打开。
- **需求说明书导出判定：**可用 `LowcodeProjectBlueprintApi.submitDocument()` 只返回 `submitted + legacy-menu-scope`，底层 `/api/File/exportSRS` 没有可见任务 ID 或按身份查询/核验原提交的合同。当前 `bindDataSetCommandSubmit()` 的未知提交需要 `verify`，否则安全重试语义不成立。故没有增加按钮或直接调用接口，避免把请求 ACK 当文件生成成功或未知结果时重复提交。解锁需正式稳定幂等命令身份及可核验回执，且 UI 仍需通过 DataSet command owner 发起。
- **范围复核与下一步：**(1) 先画出 `ProjectWorkspace` 蓝图 gateway 与活动 DataView owner 的所有消费者/共享状态，再在单一可验证操作上消除重复提交路径；优先不能触发树删除级联的只读消费者，保存则要求按字段权限、未知回执和正式回读验证。(2) 为节点新增/移动/删除保留 DataView 已有守卫；删除在完整子树、引用和文件结果不可证前继续不扩展。(3) 文件资源按三文件保存、快照、创建补偿和删除分别核路径，先消除已被证明可替代的第二写入入口。(4) 策划 AI 附件、文档导出任务、原型历史/NavHost仍等正式资源及幂等/权限/回执合同；不以包一层请求宣称统一。
- 本次为只读审计，无线上请求或数据写入；没有可安全落地的 SRS 导出实现切片，低价实施者复核后也未改业务代码。**状态：**统一 SPARK data 的目标仍 active；本次新增的 direct blueprint gateway 与双文件写入入口是已证实缺口，逐消费者迁移仍开放。SPA 不刷新、不改 Java，真实在线验收只通过已授权 SPA 和正式 DataView 进行。

### 2026-10-27 普通蓝图叶子节点删除接入 DataView

- **范围与合同：**将工作台普通、无子节点的蓝图记录删除改由当前 `BlueprintWorkspaceDataView` 执行；完整查询并确认项目树闭包后，检查项目/行/父节点身份、叶子条件及当次 `deleteActionState`，再走 `DataView.removeRow → DataSet.saveChanges(原行ID) → refresh/readback`。明确拒绝非叶子、权限不足、身份错配、繁忙、已有脏数据或其它未知回执。挂载页面仍保留 `removeMountedPage` 的蓝图+工具文件组合链，不把跨资源删除冒充单行 DataView 操作；Java 未改。
- **未知与失败结果：**已保存但回执未知时保留原目标 ID 与父身份，只允许同一 DataView/DataSet 对原 ID 继续核验，再正式读回确认目标已不存在；明确失败时 pending-delete 留在原 DataView，可沿相同 DataSet 重试。两种情况都不调用 `ProjectWorkspace.deleteNode` fallback。UI 普通叶子删除期间使用工作台忙状态，确认成功后刷新当前 DataView 树投影。
- **TDD 与复核：**新增用例先在旧代码上 RED：普通叶子、权限拒绝、非叶子、项目错配和未知回执均观察到旧 gateway 旁路；mounted-page 组合链测试通过。实施后覆盖 DataView 删除保存、正式回读、明确失败/未知回执原 ID 重试及 mounted-page 仍走原路径。主控独立检查差异并重跑全测试文件。
- **自动化门禁：**`tests/app/dev/dev-state-page-file-closed-loop.test.ts` 34 项通过；目标删除切片 7 项通过；目标文件 ESLint、全仓 `typecheck`、`verify:rules` 和 `build` 均通过，`git diff --check` 通过。`verify:rules` 报告既有 AI model spec 2 条 warning、1 条 info；build 有既有 Rolldown 注释、CodeMirror 动态导入和大 chunk 警告，均未阻断。
- **真实 SPA 烟测：**NewApp/D99A 原登录标签仍在 `/dev` 工作台，应用内 SPA 路径有效，蓝图树显示 41 个页面，当前选中 `DataBaseManage`。热更新后只读查看工作台结构和节点表单，未点删除、未保存/修改正式蓝图；故此次验证 UI 宿主继续运行，不代表服务端真实删除权限或正式删除回执已在线验证。
- **状态与后续：**普通叶子节点现在通过 SPARK data，工作台参考蓝图整合仍 active。非叶子节点删除、挂载页面的文件+蓝图复合删除、AI 策划触发 `ProjectWorkspace.saveAll()` 的蓝图 gateway、文件工作区的多写入口仍为差距；禁止据此宣称蓝图所有数据都已收敛到 DataView。下一批继续逐消费者处理唯一数据通道与参考功能完整性，所有在线写入仍须走已验证 DataView/命令 owner。

### 2026-10-27 项目策划 AI 蓝图写入身份合同 fail-closed

- **审计结论：**参考策划工具的 `replaceBlueprintChildren` 输出使用稳定项目 `nodeId`，历史蓝图保存链将其作为 `Base_NavigationInfo.rowid`。当前正式 `BlueprintWorkspaceDataView` 新行路径会按后端字段权限拒绝写主键；`prepareNewRow` 生成的身份不能无损表达策划输出 ID，也没有第二个正式映射字段。策划结果还可能同时包含新增、修改、移动和删除；不能只接受可映射子集或改成 append-only。
- **修复：**`resolveProjectPlanningDomainRoot` 现在向动态 `model_script` 暴露 null-prototype、冻结的窄只读 facade；读取数据先深复制并冻结，真实 `ProjectBlueprint`、design/session 与可变节点对象不会泄漏。`replaceBlueprintChildren` 及未公开写操作在任何树变更和 `ProjectWorkspace.saveAll()` 前，以稳定 `nodeId` 与授权 DataView `rowid` 身份合同为由明确失败。AI delivery 收到失败后不调用旧蓝图 gateway；策划整树保持原样，未形成部分内存写入。普通 `ProjectWorkspace` 文件保存合同不变。
- **自动化验收：**新增拒绝前蓝图不变、代理原型/属性描述符不能访问原对象、冻结读取快照不可变、delivery 失败不进入 `saveAll` 等用例。主控独立运行定向 **3 个文件、39/39 tests**、目标 ESLint、`pnpm typecheck`、`pnpm run verify:rules`、`pnpm run build` 和 `git diff --check` 均通过。首次 `verify:rules` 发现 facade 中 9 处禁止类型断言，均已消除后全链通过。build 仅有既有 Rolldown PURE 注释、CodeMirror 动态导入及 chunk 大小告警。
- **SPA 烟测：**只读打开当前 NewApp/D99A `/dev` 标签；项目蓝图已就绪，显示 41 页面，七个信息域可见，当前选中 `DataBaseManage`。未运行 AI 策划或写入任何蓝图、模型、字典、文件记录；本烟测不证明新的 fail-closed 错误在线呈现或 DataView 可写权限。
- **状态与下一步：**AI 全树策划自动提交已安全关闭，但参考 AI 策划写功能暂时受阻，不能称整合完成。下一步先设计并验证正式 `nodeId`/`rowid` 身份承接与全树批次授权、回执/部分成功恢复合同，再恢复策划提交；严禁旧 gateway fallback、仅追加降级或伪造权限。参考桌面显示、AI新增/填表、原型预览及 SRS 完成回执等缺口继续开放。SPA、SPARK data 唯一通道目标继续 active；未改/启动/部署 Java，未生成 ClassModel。

### 2026-10-27 挂载页面删除切换到 DataView 命令链

- **Ruling：**挂载页面删除保留“两项独立确认”的语义：先由当前 `Base_NavigationInfo` DataView 删除并读回叶子节点，再由 `PageToolFilesCommand` DataView 删除并读回页面目录为空；两类资源没有跨源事务，因此文件阶段失败必须显示部分完成并沿原命令恢复。代价是恢复过程中蓝图节点可能已删除而文件仍待清理，用户需留在原项目完成显式保存。
- **节点 DataView：**普通叶子删除未知回执后，工作台 `save()` 现在以原行 ID、父节点和项目身份重试原 DataSet 命令，再读完整项目树确认不存在；不再要求用户重新触发删除，也不走 gateway fallback。
- **文件命令：**`PageToolFilesDataView` 增加精确 `pageId/customPath` 预检，读目录并拒绝非法文件名；删除命令经 `DataSet.saveChanges` 提交，owner 逐个移除目录（含版本文件）并确认空目录。未知回执先按原命令 ID核验；部分删除但目录非空时不盲重放，下一次显式保存再以同一命令 ID处理剩余文件。外部适配仅在该文件资源 owner 内调用。
- **工作台接线与旧入口清理：**挂载页删除通过同一 `BlueprintWorkspaceDataView` 与 `PageToolFilesDataView` 执行；删除前拒绝脏页面文件、身份错配、权限不足、非叶子、目录不可读或路径无效。蓝图已删而文件未清理时保留 saga 阶段，Save All 先恢复蓝图原命令或继续文件原命令；强制切换项目也被阻止。成功后才清理活动页面、已加载标记和缓存。移除了仓内无其他调用者的 `ProjectWorkspace.removeMountedPage` 组合写入口及其专用解析 helper；独立 `createPageFiles/deletePageFiles` 和策划 `saveAll()` 等其他文件/蓝图入口仍须按调用者继续审计，不能宣称工作台全域已经统一。
- **TDD 与门禁：**先观察 `removeMountedPage` 存在导致唯一入口回归测试失败；移除后通过。覆盖权限/叶子/项目身份拒绝、目录预检、蓝图写失败不删文件、蓝图或文件未知回执恢复、部分文件删除后同命令续做、强制切换阻止。主控重跑 `page-tool-files-command` 与 `dev-state-page-file-closed-loop` 两文件 **58/58**；`pnpm typecheck`、目标 ESLint、正式 `generate:class-model-surface`、`pnpm run verify:rules` 和 `pnpm run build` 均通过。规则扫描保留既有 AI model spec 2 条 warning、1 条 info；build 有现存 Rolldown 注释、CodeMirror 动态导入和大 chunk 警告。一次 build 抓到删除旧入口后遗留的私有 `resolveBlueprintNodeId` 未使用，已移除后 build 再通过。`git diff --check` 通过。
- **SPA 只读烟测：**登录的 NewApp/D99A 同一 SPA 标签仍在 `/dev` 开发工作台，蓝图树正常呈现 41 个页面，七个信息域可见，底部状态为蓝图已就绪。本轮未触发保存、删除或其他正式数据写入；真实服务端权限/回执及破坏性删除未在线执行，自动化夹具不能代替其证明。
- **状态：**挂载页删除这条工作台路径已通过 DataView/命令 owner 接入，旧组合 gateway 已删除；唯一 SPARK data 目标仍 active。文件创建、单文件保存、AI 策划与 `ProjectWorkspace.saveAll()` 仍有独立消费者/旁路，需继续逐项审计整合；无 Java 改动。实现提交 `571ebfc0339f1e4b092865af22834644fff8c5e5` 已推送到 `origin/codex/ai-data-entry`，推送后本地与远端 HEAD 相同。

### 2026-10-27 由蓝图节点创建工具页切换到 DataView 命令

- **实施合同：**“转为页面”固定当前项目、所选导航节点与新工具 `pageId`。先由同一宿主 DataSet 中的 `PageToolFilesDataView` 创建三份默认文件，再通过 `BlueprintWorkspaceDataView` 的 `Base_NavigationInfo` 行更新 `conType/NavigationUrl/FunName/NavigationImageWxz`，成功读回后才打开工具页。目标项目、节点或页面身份变化、页面 ID 重复、字段权限不足或原有蓝图草稿未完成时拒绝，不留下文件或部分蓝图修改。
- **回执与补偿：**文件和蓝图仍是两个独立资源，未宣称跨资源原子性。文件创建未知时保留原 DataView commandId，Save All 先核验/恢复原文件命令再进入蓝图绑定；蓝图绑定未知时保留文件和蓝图原命令，Save All 沿原身份核验；蓝图明确拒绝后只用文件 command owner 的补偿命令清理仍匹配默认文本的文件。页面文件命令与导航行保存均走各自 DataView/DataSet 保存入口，owner 内部适配器只承担末端 I/O。
- **旧入口清理：**删除 `ProjectWorkspace.createPageForSelectedNode/createMountedPage/createPageFiles/deletePageFiles`、相关私有文件创建/删除 helper、`PageFileApi` 直写 create/delete 能力与无调用者的 `openPage`；生产源码搜索确认没有残留调用。单文件编辑保存、AI 项目策划与 `ProjectWorkspace.saveAll()` 仍有独立写入消费者，须继续逐项审计，本切片不代表开发工作台全域蓝图整合完成。
- **复核与验证：**新增并通过重复 pageId、DataView 字段权限拒绝、明确失败补偿、蓝图未知回执以及文件未知回执恢复/切项目保护用例。主控重跑 `dev-state-page-file-closed-loop` **42/42**、`page-tool-files-command` **18/18**；`pnpm typecheck`、改动文件 ESLint、`pnpm run verify:rules`、正式 `generate:class-model-surface`、ClassModel 相关门禁、`pnpm run build` 与 `git diff --check` 均通过。规则扫描仍报告既有 AI model spec 2 条 warning、1 条 info；构建有既有 CodeMirror ineffective dynamic import 告警。首次构建发现删除 API 后遗留的私有 `openPage` 及两个未使用导入，已清理并重新构建通过。生成器带来的 12 个无关 TS 内部迭代器编号漂移已排除，保留相关四个 ClassModel 分片及正式 manifest/semantic gaps。
- **SPA 只读烟测：**同一 NewApp/D99A 登录 SPA 标签仍处于 `/dev`，导航树含 41 个页面，蓝图状态“已就绪”，当前选中 `DataBaseManage`。未触发创建、保存或其他正式数据写入；因此真实服务对新文件命令、蓝图写权限及提交回读的线上结果仍未验证，不能用夹具通过替代。
- **提交与状态：**实现已提交并推送：`87ca24af7`（`fix(dev): create blueprint pages through DataView`），推送到 `origin/codex/ai-data-entry`。下一批继续处理独立的项目蓝图消费者/数据通道，SPA 与 SPARK data 唯一通道目标保持 active；未修改、启动或部署 Java。

### 2026-10-27 蓝图只读视图身份校验与普通文件保存审计

- **只读查询加固：**原型历史与导航宿主继续只读。`queryBlueprintReadonlyView` 现在核对请求的完整 `场景ID@模型名@视图ID` 与运行时 DataView 的实际场景、模型绑定名和 viewId；查询后要求每行 `prowid` 可读且属于当前节点，`rowid` 可读、非空且本页唯一，并核对 DataView 自己的 page/pageSize/total 与行数一致。没有假设 `rowid` 为正式主键、没有本地翻页或复制业务行；不会开放增删改。
- **参考域审计：**原型历史参考操作包括按 `prowid` 查询、按 `prowid/VersionName/desc` 新增、按 `rowid` 删除，以及将历史 `desc` 单独保存回当前蓝图 `htmlDesc`。当前只读 DataView 和字段输出不能证明正式主键、必填/类型、prepareNewRow、当次新增/删除/写权限或服务端分页完整性；正文保存与版本新增亦是两个非原子提交。NavHost `Base_Navigation_DataRelation` 当前同样只有只读表格；虽已有正式 modelBinding/default 视图，仍缺完整过滤/投影/分页与 CRUD 行字段权限证据。两域保持只读，不以参考仓旧 API 代替本仓写入合同。
- **普通文件保存旁路：**DevFileEditor 单文件保存和 Save All dirty 文件仍调用 `ProjectWorkspace → PageFileApi.saveFileContent → ProjectPageFileGateway`；普通成功没有 DataView 命令，也不做写后精确回读。DevSystem 当前 inline `runPageDesignAiSession` 使用 live editor，只改内存并默认不自动保存；AI 修改随后仍由编辑器/Save All 的同一 gateway 保存。另有 `preparePageDesignAgentRun` 测试路径会建立隔离 headless `ProjectWorkspace` 并由 delivery 调 `savePageFile`，但没有发现其运行时消费者，不能把它误记为 DevSystem inline 路径。临时 RED 测试证实编辑器和 Save All 仍直写 gateway；测试已恢复，无失败用例留在仓内。`PageToolFilesDataView/FileIo` 目前没有工作文件正文保存命令；未改生产代码。下一步须先补正式 file-command owner 的正文保存/基线冲突/精确读回/未知回执合同，再接入 DevSystem 及所有真实 headless 调用者；无 owner 时必须 fail closed，不能保留 gateway fallback。
- **自动化验证：**新增的只读身份、字段可读性、重复/缺失 rowid、分页元数据和旧请求隔离测试 **8/8** 通过；目标 ESLint、`typecheck`、`verify:pages-config`、全量 `verify:rules`、`build` 与 `git diff --check` 通过。规则仍含既有 AI model spec 2 条 warning、1 条 info；构建有既有 CodeMirror ineffective dynamic import 告警。未改 Java、未创建/修改/删除线上记录。
- **SPA 烟测：**只读复查同一 NewApp/D99A `/dev` SPA 标签，仍显示 41 页、六个参考域加“本仓扩展”，蓝图状态“已就绪”，当前节点 `DataBaseManage`。本次没有进入原型或 NavHost触发查询，也没有触发保存、创建、删除；此烟测只确认工作台及会话仍可用，不能证明新增只读校验的线上分支、权限或 CRUD。
- **提交与状态：**只读校验已提交并推送：`cd9da5ee3`（`fix(dev): validate blueprint info DataView results`）。普通文件保存通道与 AI headless 的 DataSet 接线、原型历史/导航宿主的正式写权限和字段身份仍是开放阻断；开发工作台按参考仓蓝图整合及 SPARK data 唯一通道目标继续 active。SPA 保持单页应用，不改/不启动/不部署 Java。

### 2026-10-27 参考仓项目蓝图范围复核与文件保存 owner 生命周期停点

- **用户目标纠偏：**本轮按“开发工作台要按参考仓项目蓝图整合”核对完整参考业务边界；六个蓝图页签只是节点信息域，不是参考工作台完整功能清单。参考树与节点、基本信息、原型、数据空间、导航属性、导航宿主、任务信息以外，还须核桌面显示关联、AI新增节点、当前节点AI填表、原型预览及SRS导出。页面文件编辑/策划附件/四文件运行属于相关交付资源，应和蓝图节点业务分开归档。
- **当前映射：**树读取/根新增/子新增/移动/普通叶子删除/挂载工具页删除/节点建页绑定已有 `BlueprintWorkspaceDataView` 或 `PageToolFilesDataView` 路径；标准基本信息、原型正文、数据空间候选/绑定、导航属性亦已有 DataView 接线，但现场可编辑字段权限和保存回执不等于已逐项实页验证。原型版本历史和 `Base_Navigation_DataRelation` NavHost 当前绑定正式 DataView 并只读展示。任务信息为空提示，参考仓暂无对应资源。未发现 `Base_Desktop_System` 的本仓 pagedata 绑定/运行消费。参考仓 AI新增、AI填表、原型预览与SRS导出没有可证明等价的本仓功能；文档导出端点当前仅有 `submitted + legacy-menu-scope` 回执，缺任务身份/完成核验，不能接成“导出成功”。
- **下一步停点：**原型版本的新增/删除/应用历史，以及 NavHost 行编辑，均需正式模型字段、主键、完整分页和当次 DataView 权限/回读证据；不沿参考 API 或字段名猜造合同。桌面关联需先找到正式资源身份及真实运行消费者，再决定是否配置 DataView。项目策划 AI 仍会把 `ProjectWorkspace.saveAll()` 当蓝图提交者，属于蓝图专属 gateway 旁路；页面设计 AI 只改工作文件内存并由普通文件保存链提交，不能将其视为参考“AI填表/AI新增”。
- **工作文件正文尝试：**只写者先新增四个 RED 用例，输出存于 `notes/evidence/project-blueprint/working-file-save-red.txt`。旧实现下 4 项失败（ownerless `ProjectPageFileGateway` 写入仍成功；`PageToolFilesDataView.saveFileChange` 缺失导致 3 项失败），其余 44 项通过。检查到 `PageToolFilesDataView` 与未知回执状态依附于 `useDevState.loadBlueprintWorkspaceDataView()` 创建的 `PageRuntime` DataSet；DevSystem scope disposal/项目切换会释放 DataSet，而 `ProjectWorkspace` 是更长寿的实例。未确认文件命令无法在卸载后保留同一 DataView、原 commandId 和核验上下文；重新创建 owner 会丢失原身份。因此停止，不接受仅限当前挂载的降级、不接长寿命 Workspace 的陈旧回调、不保留 gateway fallback；所有临时生产与 RED 测试改动已恢复，工作区回到干净。
- **SPA/提交状态：**只读检查当前 NewApp/D99A `/dev` 标签，登录会话可见，树 41 页，当前选中 DataBaseManage，基本信息域已显示；未触发查询之外的业务保存、创建或删除。此观察不证明原型/NavHost/桌面/AI的正式权限与持久化。仅更新计划状态及归档失败用例，无 Java 修改；下一轮优先处理蓝图专属的 AI DataView 提交闭环，并单列桌面/AI填表/预览/导出资源合同，不把工作文件 owner 生命周期问题算作蓝图字段 DataView 的完成证据。

### 2026-10-27 蓝图子节点未知回执纳入工作台 Save All

- **问题复现：**正式工作台的 `BlueprintWorkspaceDataView.addChildNode()` 已对未知子节点新增保留原 row ID 与 `#unconfirmedChildId/#childReceiptState`，专用再次调用可恢复；但工作台统一 Save All 经 `session.save()` 进入通用 `saveIds()`，即使它第二次向同一 DataSet/row ID 核验成功，也没有清除新增命令的专属待处理状态。新 RED 用例观察到 Save All 后 `hasPendingChildCreate` 仍为 true。此问题与通过 gateway 写入无关，也没有触发线上保存。
- **修复：**`BlueprintWorkspaceDataView.save()` 在一般保存入口首先拒绝已释放 owner/并发保存；若存在待核验子节点，则从原命令行和字段快照核对 rowid、SysId、prowid，验证项目及原父节点身份字段可读，再按捕获的父身份调用既有 `addChildNode(parentId,{})` 专用同 ID 恢复/正式回读路径。恢复不依赖当前选中行、不生成新行、不使用 ProjectWorkspace/gateway。
- **回归：**覆盖已应用但回执未知、重复 Save All 幂等、连续未知且尚未应用后再核验、原父身份被篡改/不可读时拒绝并保留命令、DataView 当前行变化时不串目标。`tests/app/dev/dev-state-page-file-closed-loop.test.ts` **45/45**，`blueprint-workspace-delivery.test.ts` **30/30**；主控独立重跑 `pnpm typecheck`、目标 ESLint、`pnpm run verify:rules`、`pnpm run build`、`git diff --check` 均通过。规则扫描保留既有 AI model spec 2 warning、1 info；build 保留既有 Rolldown pure annotation、CodeMirror ineffective dynamic import、chunk size warning。
- **SPA 烟测：**只读复查同一登录的 NewApp/D99A `/dev` SPA 标签，蓝图树 41 页、七域页签显示、当前节点 DataBaseManage，未保存/创建/删除正式记录。此烟测仅确认工作台仍可呈现，不证明服务端新子节点权限或在线未知回执。
- **范围状态：**实现只覆盖 DevSystem PageRuntime/DataView owner 仍存活期间；owner 随 scope dispose 后的 unknown receipt 恢复仍未解决。AI 策划 `replaceBlueprintChildren → ProjectWorkspace.saveAll → ProjectBlueprintGateway` 的蓝图旁路仍开放；参考桌面显示、AI新增/填表、原型预览、SRS可靠完成回执等差距继续按上一节登记。源代码实现提交 `9fec2cdb5` 已推送到 `origin/codex/ai-data-entry`；无 Java 修改。整体开发工作台参考蓝图整合与 SPARK data 唯一通道目标继续 active。

### 2026-10-27 AI 蓝图身份映射与全树恢复合同复审

- **正式身份证据：**`DataView.newRowFieldAccess` 和 `updateEditingValue` 将 effective PK 字段判为不可写；`DataView.addRow` 要求当前查询 owner 的 `prepareNewRow` 并以其主键追踪新增。`DataSpaceQueryContext.prepareNewRow` 在 key 缺失时生成 128-bit hex key，若输入带 key 则原样保留；直接向 `view.addRow` 注入 AI `rowid` 虽可能通过 owner，但绕开正式 PK 字段守卫，不能采用。
- **可行候选与语义代价：**先由 DataView owner 生成 rowid、在同一计划内将 AI 临时 `nodeId` 映射到正式身份，再父优先创建，可技术上解决父外键转换；但最终持久身份不再是 AI 输出的 `nodeId`，改变了当前 `nodeId === rowid` 语义，须产品合同明确后才能做。
- **全树回执缺口：**子行新增授权要求父节点存在于原查询并有当次 `c` 权限，所以后代权限需在父创建并回读后验证。逐节点保存会出现部分成功；当前运行时只确认整批全部生效或全部未生效，部分应用时拒绝重放；PageRuntime 销毁会丢失剩余计划和临时 ID 映射。蓝图 pagedata 未配置 DataSet transaction endpoint，不能据此承诺整树原子性。
- **所需合同：**恢复 AI 整树写入前，需定义规划期引用与 owner 持久身份映射/回执、跨 PageRuntime 的命令日志与原身份恢复、后代权限逐步核验时的部分完成交互，以及部分应用的补齐/补偿责任。保持上一节 fail-closed；不直接写 PK、不退回 gateway、不降成 append-only。未改代码、未做线上写入、无 Java 变更。

### 2026-10-27 DataView 显式身份新增合同与工作台后续阻断

- **身份合同：**新增 `DataView.addRowWithIdentity({field,value}, fields)`，仅针对当前正式查询结果的唯一主键，身份与普通字段分开；主键字段访问仍为只读。提交前校验原查询身份、表级新增权限、正式列/计算字段/字段级写权限、查询与级联默认值冲突、重复身份及 owner 原样保留身份。正式 `addRow` 不再接受调用方直接塞入已声明的结果主键。接口当前为根新增；不提供 `parentRow` 伪校验，也不声称能建立子外键或消费子行 `c` 权限。
- **调用者收敛：**标准组件新增、append-row、`DataSetCrudTool` 单条/批量新增、场景定义文档、字典定义和数据库复制按当前 owner 能力路由；批量仍逐项经 DataView 并保留成功/失败数。不支持显式身份的正式 owner 由 DataView 拒绝，不回退到外部直写。本地/数组/文件命令 owner 保持其原合同。AI Data Entry 输出字段排除正式主键，继续由 DataSpace owner 生成身份。未改 `ProjectBlueprintApi`，未改变其旧直接运行时使用；该旁路仍是单独的工作台整合差距。
- **回执与范围：**DataSpace owner保留显式身份并校验正式回执；回执改写身份或未知后按原身份回读不到时保持待核验，不按新 ID 重放。仅自动化夹具验证；未以线上请求证明实际服务接受用户指定的 Base_NavigationInfo.rowid。AI 蓝图完整替换仍未接回 DataView；当前 API 只支持根新增，子节点授权、父键关系、混合增改删移动、跨 PageRuntime 未知恢复及部分成功责任仍未闭合，因此上一节 AI 写入 fail-closed 继续有效。
- **TDD 证据：**低价实施者运行 DataSetCrudTool 两条 RED（旧路由下单条正式主键新增以 `DATA_VIEW_NEW_ROW_IDENTITY_REQUIRED` 拒绝，批量 `0/3` 成功而预期 `2/1`）。原始终端日志未落盘；`notes/evidence/project-blueprint/data-set-crud-explicit-identity-red-summary.txt` 是运行者报告的摘要，明确不是原始日志。修复后主控独立定向回归 6 文件/304 项通过：DataView 与 DataSetCrudTool 56、标准组件桥接 24、DataSpace runtime 与 AI Data Entry 152、场景定义资源 72。目标 ESLint、`pnpm run typecheck`、正式 `pnpm run generate:class-model-surface`、`pnpm run verify:rules`、`pnpm run build` 和 `git diff --check` 通过。AI model spec 保留既有 2 warning/1 info；build 保留既有 Rolldown pure annotation、CodeMirror ineffective dynamic import 与 chunk-size 告警。
- **SPA 烟测：**同一 NewApp/D99A 开发工作台 SPA 会话仍可显示 41 个页面、七个节点信息页签、当前节点 DataBaseManage 与“蓝图已就绪”。只读检查，没有点保存/新增/删除；不证明新身份写入、字段权限或服务端回执。
- **交付与状态：**无 Java 修改、无线上业务写入。本次 DataView 身份能力已提交并推送：`e2f277a68`（`feat(data): route explicit identities through DataView`）。整体“开发工作台按参考仓项目蓝图整合、数据唯一走 SPARK data”继续 active。下一批先设计并验证正式父行/子行关系身份和可恢复蓝图命令，再接入策划 AI；桌面显示、AI填表、原型预览、SRS可靠导出及工具文件保存 owner 生命周期等差距仍按前述条目追踪。

### 2026-10-27 蓝图子行身份与 c/E 权限沿 DataView 收敛

- **实施：**`DataView.addChildRow` 新增通用父子行写入入口，父行必须能通过当前正式查询结果解析为 canonical row；父身份字段须为当前 DataView 正式输出且可读；子外键须为正式输出；创建资格来自该父行当次 `c`，子字段可写资格来自该父行当次 `e`。字段隐藏/脱敏不被误当成写拒绝；R 必填及 DataView validator 仍参与校验。父子字段映射作为调用命令显式给出，蓝图调用使用 `rowid → prowid`；DataView 不从导航 API、模型名或页面数组推测关系。
- **身份与保存：**调用可显式传正式主键，也可留空由原查询 owner 生成；owner 必须保留显式身份和映射后的父外键。两条路径都进入同一 DataView pending-create，由原 `DataSet.saveChanges`、正式 receipt、刷新读回及既有未知回执保护完成。`BlueprintWorkspaceDataView.addChildNode` 两种身份均改走该入口；没有请求 ID 时保持 owner 生成 ID。根新增 `m` 被拒绝的夹具下，子节点仍可依 `c + E` 通过；字段 E 或父行 c 被拒绝时均 fail closed。未改 AI `replaceBlueprintChildren` facade，未接回策划提交。
- **TDD/生成与主控验证：**证据记录于 `notes/evidence-child-row-explicit-identity.md`。包括旧路径误用根新增权限、owner 改写父外键、内部 `_pk` 掩盖空正式主键等 RED；修复后 DataView 测试 **37/37**、蓝图工作区测试 **33/33**。主控独立联合重跑两文件 **70/70**；改动文件 ESLint、`pnpm --filter @spark-appworks/spark-data exec tsc -p tsconfig.build.json --noEmit`、`pnpm run typecheck`、`pnpm run verify:rules`、`pnpm run build` 和 `git diff --check` 通过。ClassModel 由正式生成器刷新，`semantic-gaps.json` 为 **3191**，未新增本次字段语义缺口。规则门禁保留既有 AI model spec 2 warnings/1 info；构建保留既有 Rolldown/CodeMirror 动态导入告警。
- **SPA 烟测：**同一 NewApp/D99A 登录 SPA 标签仍在 `/dev`，不整页刷新；显示蓝图树 41 页、七个工作区标签，当前 `DataBaseManage` 节点及“蓝图已就绪”。本轮未调用新增/保存/删除，故只确认页面可用，不证明实际服务的正式 `resultPrimaryKey=rowid`、当次 c/E 授权、新子行回执或未知回执恢复。
- **范围与下一步：**本批解决普通工作台子节点命令的 DataView 身份与权限入口，不构成 AI 全树写入闭环。映射当前由蓝图命令显式指定，并非已证明由持久 `DataResourceRelation` 配置驱动；跨 PageRuntime 未知命令日志/原身份恢复、全树部分成功续作及文件资源所有者生命周期仍未闭合。AI 策划仍 fail closed。参考桌面关联、AI 新增/填表、原型预览、SRS 可靠导出及原型/NavHost 写入证据继续保持开放。SPA、SPARK data 唯一通道目标继续 active；无 Java 改动、未修改线上业务数据。

### 2026-10-27 开发工作台策划 AI 单叶节点接入蓝图 DataView

- **实施范围：**从 NewApp 开发工作台触发项目策划 AI 时，复用当前 DevSystem `PageRuntime` 的 `BlueprintWorkspaceDataView`，正式加载树后才开始 AI；输入树来自当前完整 DataView 投影，并核项目 ID、已加载状态、唯一根节点、干净编辑状态及无 pending/unknown 回执。headless AI 未提供该 owner 时保持拒绝写入。
- **唯一写入通道：**AI facade 的 `replaceBlueprintChildren` 仅接受在现存根下新增一个叶子节点，且原树其他节点完全不变。正式字段通过 `createLowcodeProjectBlueprintRecord` / `lowcodeProjectBlueprintFields` 投影，并按当前 DataView 输出列收窄；`rowid` 通过 `BlueprintWorkspaceDataView.addChildNode` 进入 `DataView.addChildRow`，父身份映射显式使用 `rowid → prowid`。该命令由既有 DataView/DataSet 保存、receipt 与正式树回读确认；此路径不调用 `ProjectWorkspace.saveAll` / `ProjectBlueprintGateway`。
- **运行状态保护：**每次 AI run 的写槽仅允许一个命令；后续写入在触达 DataView owner 前拒绝，delivery 明确标记失败/部分完成。未知或待读回保留同一 DataView 命令并提示用工作台 Save All 恢复，不能重新生成或重放身份。`agent_complete` 重新解析 facade 时，completion result 通过 run 级、项目 ID 绑定的快照共享；其他项目或下一次 run 不复用。
- **合同复核与TDD：**低价实施证据在 `notes/evidence/project-planning-blueprint-dataview/`，包括单叶节点、facade 生命周期、completion lifecycle、重复命令和 GREEN 记录；主控补正式 facade action 投影测试。复审提出的正式 wire 字段丢失、同一 run 后续写入被长度拒绝掩盖、重复 nodeId 及计划示例超出单叶节点合同均已修复；详见 `review-findings-red-green.txt`。async Promise 签名曾导致生成 facade schema 丢失 `properties.replaceBlueprintChildren`；恢复 `ProjectBlueprint['replaceBlueprintChildren']` 声明并在冻结前安装异步 DataView 运行函数后 GREEN。`formal-action-projection-red-green.txt` 说明该 RED 是终端观察摘录而非原始日志。
- **门禁：**主控独立回归 **4 文件/60 tests 通过**；`pnpm run typecheck`、改动文件 ESLint、`pnpm run verify:ai-codegen`、`pnpm run verify:class-model`（49 tests）、`pnpm run verify:rules`、`pnpm run build` 与 `git diff --check` 通过。正式 `pnpm run generate:class-model-surface` 产出 970 个 DTS，semantic gaps **3191**。单独 semantic-gaps 门禁仍失败：module/model/constructor 为 **535**；开始基线 HEAD `7d623561d5dd5108e4a237e89bd8d1cfa8c99f92` 同为 **535**，属既有缺口。规则检查保留 AI model spec 2 warnings/1 info；build 保留 Rolldown pure annotation、CodeMirror ineffective dynamic import 与 chunk size 告警。
- **SPA 烟测：**通过现有应用壳切回 NewApp/D99A `/dev` SPA，无整页刷新；可见工作台用户、蓝图树 **41 页面**、七个信息页签、当前 `DataBaseManage` 节点与“蓝图已就绪”。全程只读，**0 线上业务写入**。因此仅证明工作台当前可呈现，不证明 AI 在线新增、正式服务接受 rowid、实际 c/E 权限或线上 receipt/readback。
- **剩余缺口与状态：**AI 策划完整多节点树通常超出本批一次单叶节点命令范围；更新/移动/删除/多节点及同批父子仍整体拒绝。提交后跨 PageRuntime 的未知命令日志、部分完成后的多轮补齐/补偿、服务端真实身份/回执烟测未闭合。桌面显示、AI填表、原型预览、SRS可靠导出、原型/NavHost正式写入和工作文件 owner 生命周期仍按前述缺口追踪。无 Java 修改；整合目标继续 active。实现及证据已提交 `858cd1a5d` 并推送至 `origin/codex/ai-data-entry`；本台账本次推送状态随后由单独记录提交更新。

### 2026-10-27 项目蓝图 AI 全树差异计划与预检

- **复核现状：**低价模型只读审计确认 `replaceBlueprintChildren` 目前仅提交单叶新增；DataView owner 保存逐行写入上下文和未知回执状态，随 `PageRuntime` scope dispose 释放。正式 `Base_NavigationInfo` 场景未配置事务，实际服务原子性/幂等回执未知，不能据夹具推断整树保存安全。审计报告由 `blueprint_recovery_audit` 提供，源码路径和缺口已经主控按当前工作树复查。
- **Ruling：**先实施可重用的全树 diff 命令计划与结构/正式 wire 表达预检，再研究统一 DataView 批量暂存/保存；因为整树语义不能由单叶 append 代替，而真实事务、混合权限及跨 PageRuntime 回执尚无合同；本阶段代价是仍拒绝非单叶落库，待实际 receipt/权限合同满足后再启用，不将计划层误报为整树提交完成。
- **本轮实施目标：**纯规划器识别新增、字段更新、移动、排序、删除和无变化；拒绝重复身份、项目错配、根节点变更、断链/环与不可正式 wire 表达字段。AI facade 使用该规划结果做全树预检，任何非单叶计划在触碰 DataView 前整体拒绝；已确认的单叶路径仍走当前 `BlueprintWorkspaceDataView → DataView → DataSet`，不拆批、不 fallback、不承诺事务或跨 scope 恢复。低价实施者先 RED 后 GREEN，主控独立复核、跑门禁并更新最终交付状态。
- **实现与复核结果：**新增纯函数 `planProjectBlueprintReplacement`，生成冻结的 create/update/move/reorder/delete/no-op 命令及目标树；创建按父优先、删除按子优先，核对两侧树节点唯一 ID、项目身份、父关系、循环、稳定根、兄弟目标顺序及正式 wire 表达。DataView facade 全量规划后仍仅允许现有根末尾单叶新增；其余命令在任何 DataView 修改前失败。显式拒绝 `dataSpace.models` 和新增/变更 `source` 等当前 wire 不承接的数据，避免字段投影后仍报告成功。重复请求保护先于后续计划校验，runner delivery 标记本 run 为部分完成；新增回归覆盖首条确认后再请求更新节点的失败状态。未新增公开 ClassModel 合同，曾生成的无关 DTS 差异已完整还原。
- **主控验证：**定向 Vitest 两文件 **23/23**，`pnpm run typecheck`、4 个改动文件 ESLint、完整 `pnpm run verify:rules`、`pnpm run build`、`git diff --check` 均通过。规则门禁保留既有 AI model spec **2 warnings / 1 info**；build 有既有 Rolldown pure annotation、CodeMirror ineffective dynamic import 与大 chunk 告警。RED/GREEN 记录在 `notes/evidence/project-planning-blueprint-dataview/full-tree-diff-*.txt`。实施者首轮 typecheck 暴露 2 项类型错误和主控新增用例的结果类型错误、首轮规则门禁暴露 4 个辅助函数参数过多；均已修复并重跑相应门禁通过。
- **SPA 只读烟测：**同一 NewApp/D99A 开发工作台 `/dev` SPA 已重新核对；会话仍为王涛，蓝图树显示 **41 页面**、七个信息页签，当前节点 `DataBaseManage`，状态“蓝图已就绪”。未刷新整页、未保存/创建/删除/发起 AI，**0 线上业务写入**。因此仅验证工作台显示与本批代码构建，不证明线上 AI command、正式权限、身份回执或持久化行为。
- **范围状态：**全树规划已实现，整树增改删移动仍被拒绝；真实服务的多行权限预检、部分成功/未知回执恢复及跨 `PageRuntime` 生命周期合同仍未解决，完整蓝图整合不能关闭。桌面显示、AI填表、原型预览、SRS 完成回执及文件 owner 生命周期继续开放；无 Java 修改、无线上写入。实施状态更新为“规划层完成，DataView 全树提交未完成”；实现已由 `1d4647248` 提交并推送。
- **未关闭范围：**完整多节点/混合更改写入、身份冲突/权限逐项预检、部分成功续做、真实服务保存及跨 PageRuntime 原命令恢复仍需单独证明。桌面显示关联、AI填表、原型预览、SRS 完成回执及文件 owner 生命周期仍未完成；线上业务数据只读，无 Java 改动。规划器实施状态：完成；整体工作台蓝图整合：继续进行。

### 2026-10-27 开发工作台桌面显示关联只读诊断

- **参考仓语义：**`E:\r\sparkproject\packages\ui\domain\metadata\src\features\application\application-function-management\ui\use-application-function-page.ts` 按当前节点 `rowid` 查询 `Base_Desktop_System`；没有记录时打开新增弹窗，默认 AppName 取节点导航标题/能力名称、AppUrl 按当前导航 URL 生成、图标取节点图标、IsDesktopShow=1、IsReqLogin=0。用户需填写 AppName、非空排序及 AppUrl；AppType 从 `Dict_Desktop_AppType` 加载。已有记录时操作是确认后删除该桌面记录，并非编辑已有记录。参考 API 在 `ApplicationFunMan.ts` 直接 query/create/remove 元数据客户端，迁入本仓时该直连必须淘汰，改为标准 DataView 绑定和 DataSet 保存。
- **本次正式 SPA 观察：**同一登录 SPA 只读进入“元数据管理 / 功能管理”数据空间设计，界面显示共 23 个模型；目录按需读取确认 `Base_Desktop_System` 存在，含 24 个字段，物理来源展示为 `QYVirtualPlat.Base_Desktop_System`，并可见 AppName、ShortCNName、AppOrdidx、AppUrl、MobileUrl、AppPopupMode、AppType、IsDesktopShow、IsReqLogin、AppSmallIconUrl、BgColor、FontColor、IconStyle 等语义字段。当前模型目录显示“数据视图（0）”；字段配置中仅 rowid 为输出，其余字段输出复选框当前均未启用。`Dict_Desktop_AppType` 同在该模型目录。整个检查未编辑或保存数据空间/模型，也未读写桌面业务记录；随后返回原 `/dev` 开发工作台 SPA。
- **本仓差距与实施边界：**本仓 `config/pages/application/project-blueprint/pagedata.json` 仅绑定 `Base_NavigationInfo`、`Base_Navigation_Desc_Version`、`Base_Navigation_DataRelation`，没有 `Base_Desktop_System`/`Dict_Desktop_AppType` 的 PageRuntime DataView，也没有桌面记录消费组件。当前目标模型只有 rowid 输出且目录没有视图；因此不能仅新增控件或猜 modelId/视图合同，更不能手动拼 API、以参考旧客户端 CRUD 旁路写入，或为了某个工作台修改共享模型输出字段。下一步先从现有正式模型绑定/数据空间合同确认稳定 modelId、可用字段输出及当次行/字段权限，再评估以独立视图配置新增只读加载和 DataView 新增/删除；字段输出若需改共享定义，先核下游影响并遵循正式数据空间编辑合同。本条仅为只读诊断，SPARK data 唯一通道目标保持不变。
- **工作台状态：**`/dev` SPA 仍显示王涛会话、41 页面、七个信息域及当前节点 `DataBaseManage`，未触发业务写入；桌面显示关联仍未接入，不能列为完成。未改 Java、未更改线上元数据或桌面数据。

### 2026-10-27 桌面显示关联 DataView 输出投影合同复核

- **源码合同复核：**`DataView.fieldProjection` 可按视图选择输出字段，但候选只来自正式模型输出字段。`captureDataSpaceViewQuery()` 过滤 `output: true` 投影；正式模型绑定的 `DataSpaceRuntimeApi.executeQuery()` 通过 `resolveOutputFields(model)` 映射请求字段，非输出字段拒绝为 `SPARK_MODEL_FIELD_UNRESOLVED`。非输出字段只可被正式过滤表达式引用，不会随结果输出。
- **回归依据：**`data-space-runtime-api.test.ts` 的“filters on a non-output model field without requesting it as output”验证过滤字段可用、结果字段仍只含已输出列及主键；`data-space-model-alias.test.ts` 的动态完整模式用例验证非输出字段不能被选作输出或保存。只证明本仓源码与模拟服务夹具合同，不证明实际后端对投影的行为。
- **对桌面关联的影响：**上一条正式 SPA 只读观察中，`Base_Desktop_System` 仅 `rowid` 输出，且没有已配置视图。新增 pagedata 视图投影不能绕过模型输出配置；当前也没有经正式 DataView 查询读取 AppName、AppUrl、AppType 等字段的依据。不得改用参考仓直连 API、临时查询器或共享模型猜测性配置。桌面关联保持未实施；解锁需正式模型输出字段及其影响范围经核，或已有服务/DataView 合同支持不改变共享模型的合法读取。
- **绑定与权限边界：**`buildDataViewKey` / `resolveDataViewKey` 可按完整 `scenarioId@modelName@viewId` 定位本次 DataView；`modelId + modelName` 仍必须来自正式 DataTable.modelBinding。视图投影只决定列，不授读写权限；字段权限继续来自当次正式查询结果。本次仅源码审计，未浏览器写入、未改 Java、未改线上配置或业务数据。

### 2026-10-27 开发工作台蓝图 gateway 消费者复核

- **工作台当前状态：**低价只读审计并由主控复核 `useDevState.ensureCurrentProjectBlueprintLoaded()` → `loadBlueprintTreeFromDataView()`；主树首载没有 ProjectWorkspace gateway 读取 fallback，失败会保留 unavailable 状态并报错。移动、普通叶节点删除及策划文档导入也使用同一工作台 Base_NavigationInfo DataView 链；挂载页创建/删除仍是 DataView 与 PageToolFiles owner 的分步补偿流程，不能伪称跨来源原子事务。
- **仍存的 gateway 消费者：**ProjectPlanning Agent Run (`prepareProjectPlanningAgentRun`)、PageDesign Agent Run (`preparePageDesignAgentRun`) 与 `project-tool-resource.ts` 的正式树输入仍经 headless `ProjectWorkspace.loadBlueprint()/previewBlueprintRemote()` 调用 `blueprintGateway.loadRoot()`；ProjectWorkspace 内更新/移动/删除后的读取回执也与 gateway 绑在一起。不可只删除 `loadRoot` 或以直连 API 包装替换。
- **候选下一切片：**评估将 ProjectPlanning Agent 的只读树输入改为正式 `Base_NavigationInfo` DataView 投影。现有工作台树列明确包含能力、导航、空间引用和原始 source 字段，DataView 默认查询最多 50,000 行；切换前仍须逐字段比较策划输入所需字段、身份映射、根/父子闭包、权限过滤及完整性限制，并明确该 Agent Run 如何复用本次 PageRuntime owner。若不能证明与现有输入等价，保留当前路径并登记缺口；本次尚未实施或测试该迁移。
- **状态：**桌面关联因正式字段输出不足继续未实施；开发工作台主树 DataView 首载已成立，但 Agent/工具资源仍有蓝图 gateway 旁路，完整唯一 SPARK data 目标未完成。代码未改、Java 未改、本次未发起线上请求或写入。投影合同记录提交并推送于 `05b0d75ed`。

### 2026-10-27 开发工作台 SPA 只读烟测与工具目录读链复核

- **当前 SPA 烟测：**复用已登录 `127.0.0.1:5273` 当前 SPA tab，无整页刷新，读取 `/dev` 可访问性树：显示开发工作台、应用 `NewApp/D99A1DCE9894698799101EFD70F8FC76`、`41 页面`，当前选中 `DataBaseManage`；工作区显示基本信息、原型描述、数据空间、导航属性、导航宿主、任务信息和本仓扩展七个域。只读，无蓝图或业务数据写入；此观察只证明当次 SPA 显示，不证明操作持久结果。
- **额外发现：**`ProjectToolResource.catalog()` 仍调用 `ProjectWorkspace.previewBlueprintRemote()` 读取工具目录，最终落到 `blueprintGateway.loadRoot()`。正式数据空间设计页 `openLowcodeDataSpaceDesignSession()` 提供的 `loadMetadata` 回调没有把已有工作区/蓝图 DataView owner 传入，`loadLowcodeDataSpaceMetadata()` 因而在 `definitionExecutors()` 创建新的 ProjectWorkspace/gateway；直接改成读取其内存树会因该 workspace 未装载而失效。另有 `loadLowcodeScenarioDefinitions(workspace, ...)` 路径会透传 ProjectWorkspace，但未证明其数据空间树来自同一活跃 Base_NavigationInfo DataView，不能当作已统一。
- **实施边界及下一步：**必须先设计并落实正式 Base_NavigationInfo DataView 到 ProjectToolCatalog owner 的身份/生命周期接线，再删除 `previewBlueprintRemote()` 读取；核完整树闭包、权限、重复页ID、工具版本映射和查询失效。不能仅换一行内存读取、共享一个可能未加载的 ProjectWorkspace，或以旧 gateway 作为 fallback。低价模型只读审计未改文件；本轮没有代码实施、自动化测试或 Java 改动，烟测与 source/diff 核验通过后状态仍是“蓝图整合继续进行”。

### 2026-10-27 ProjectToolCatalog 接入正式蓝图 DataView

- **实施：**数据空间设计宿主先以正式运行场景加载 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`，构造 `BlueprintWorkspaceDataView` 并读取完整项目树；同一个 `PageRuntime` 同时接管导航目录与目标元数据 DataSet。惰性投影 provider 在每次调用时核对页面代次、应用/目标身份，以及 `runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)` 和完整键 `scenarioId@Base_NavigationInfo@default` 对应视图是否仍是原 owner，然后只调用 owner 的 `treeProjection()`。`ProjectToolResource.catalog()` 只消费此投影；缺 owner 时 fail closed，不再调用 `previewBlueprintRemote()` 或 gateway。工具文件读取/保存 owner 未改变。
- **预览闭环：**正式设计会话保存同一 provider，并把它交给命名视图预览中的 `ProjectToolResource`；预览无 provider 时也 fail closed。另将 `loadLowcodeDataSpaceMetadata` 的额外上下文收为第三参命名 options `{workspace?, blueprintTreeProjection?}`，避免超过仓内位置参数限制。
- **TDD证据：**工具目录 RED 原始输出 `notes/evidence/project-blueprint/project-tool-catalog-dataview-red.txt` 覆盖旧 gateway 版本混入和缺 owner 时错误成功；预览 RED 原始输出 `notes/evidence/project-blueprint/project-tool-catalog-preview-red.txt` 覆盖预览路径缺 owner。完成后资源测试 **13/13**、目录/预览/宿主身份与作用域目标用例 **5/5** 通过，`pnpm run typecheck`、改动文件 ESLint、`pnpm run verify:ai-codegen`（1395 files）、全量 `pnpm run verify:rules`、`pnpm run build` 及 `git diff --check` 通过。AI model spec 门禁保留既有 2 warnings、1 info；build 保留既有 Rolldown/CodeMirror 动态导入与 chunk-size 警告。
- **完整页面套件限制：**主控启动资源与完整 `data-space-design-page.test.ts` 两文件全量跑；进程超过 10 分钟无最终 reporter 结果后主动中断。没有已观测的断言失败，也不能把该跑记为通过；已独立运行新增宿主/预览用例。
- **SPA烟测：**在同一登录 SPA 标签通过应用导航进入“数据空间管理”，只读打开“新增凭证”设计器，确认 6 个模型及“尚无视图配置”页面正常出现，关闭后返回 `/dev`；蓝图仍显示 41 页面及“蓝图已就绪”。未保存、创建、删除业务数据，也未触发工具目录预览查询。因此真实 SPA 验证覆盖设计会话装载/关闭，不证明服务端 ProjectToolCatalog 查询或保存回执。
- **状态与剩余缺口：**本切片仅移除数据空间设计工具目录这一读取旁路；Planning/PageDesign Agent Run 的 gateway 树输入、ProjectWorkspace 更新后读回责任、桌面显示关联、AI填表与其它蓝图整树提交合同仍开放，整体“开发工作台按参考仓项目蓝图整合、所有数据只走 SPARK data”继续 active。未改 Java、未改 ClassModel 产物、未发生线上业务写入；代码尚待提交/推送。

### 2026-10-27 ProjectPlanning Agent Run 蓝图输入改走正式 DataView（输入链历史验收）

- **实施：**`prepareProjectPlanningAgentRun` 不再调用 `ProjectWorkspace.loadBlueprint()` / `blueprintGateway.loadRoot()`。它为正式 `LOWCODE_APPLICATION_CATALOG_FORM_KEY` 创建独立 `PageRuntime`，通过 `loadLowcodeRuntimeScenario({projectId, scenarioId})` 装配正式 DataSet，由 `BlueprintWorkspaceDataView` 查询完整项目树，并调用既有 `synchronizeProjectPlanningTreeFromDataView` 作为本次 Agent 输入。查询失败时不激活 workflow；DataView owner 与 Runtime 均在准备阶段的 `finally` 释放。未将已释放 owner 传给写门面，蓝图保存继续由既有 DataView 命令限制 fail closed。
- **TDD与主控验证：**RED/GREEN 原始记录为 `notes/evidence/project-blueprint/project-planning-agent-run-provider.RED.txt`、`notes/evidence/project-blueprint/project-planning-agent-run-provider.GREEN.txt`。主控独立重跑目标测试 **6/6**，改动文件 ESLint、`pnpm run typecheck`、完整 `pnpm run verify:rules` 及 `git diff --check` 通过；ClassModel 子集 **49 tests passed**。AI model spec 保留既有 **2 warnings / 1 info**，扫描通过。没有新增公开 ClassModel 合同。
- **当时边界与下一步（后续 ProjectPlanning 写入能力以本台账较新条目为准）：**测试使用 DataView/Runtime 夹具，不证明实际服务上的正式查询、权限行集或 Agent Run 运行效果；该切片未在 SPA 发起 AI 运行，未写线上蓝图。当时 ProjectPlanning 的 Agent 输出仍写入隔离 `ProjectWorkspace`；之后已增加有界 DataView 同父多叶新增和单叶字段更新，完整 mixed diff 仍拒绝。PageDesign headless Agent Run 全仓无生产调用者，未启用路径仍不为其创建新调用链。桌面显示关联、AI 填表及其余参考蓝图闭环继续开放；总体工作台蓝图整合仍 active。无 Java 修改、无业务写入；代码已提交并推送于 `ba214d075`。

### 2026-10-27 DevSystem NavHost 项目切换实施计划（历史计划基线，已由后续实现条目更新）

- **用户确认的动作：**从 DevSystem 当前导航宿主候选中选择项目后，切换正在编辑的 ProjectWorkspace；不只是更新路由 query。
- **参考结构复核：**参考 NavHost 是菜单模块上的动态目录上下文。关系映射使用 `dataSetId + DataName` 定位资源、`selectValParam/selectTextParam` 映射候选值/文本、`ValParamName/TextParamName` 定义输出参数，可选 `selectPid` 定义目录层级。它能提供 `projectId` 候选，但不会替代 DevSystem 的项目切换守卫。
- **本仓现状：**DevSystem 顶栏已提供项目选择和显式“打开”，候选目前来自 `lowcodeApi.platform.listApplications()`；切换在 `openEditingProject()` 执行，包含页面创建/删除待处理、DataView 未确认回执和未保存蓝图/编辑器状态的保护。NavHost 面板目前仅只读绑定 `LOWCODE_APPLICATION_CATALOG_FORM_KEY@Base_Navigation_DataRelation@default`，并按蓝图选中节点过滤；这不能直接充当 DevSystem 路由宿主配置。仓内正式 DataView 模型绑定存在，但 NavHost 字段输出、权限与 CRUD 尚无当前正式证明。
- **实施裁决：**本切片让 DevSystem 路由的 `__sparkNavigationId` 定位宿主关系，不使用当前选中的蓝图节点；宿主 DataView 读取关系，其 `dataSetId + DataName` 定位候选资源的 default DataView，按配置字段读取候选 ID/名称；选择后交给既有 `openEditingProject()`。无 NavHost、绑定错误、候选值字段不可读/无权限、目标数据空间/模型/视图身份不匹配时 fail closed，不回退平台目录直查或手输项目 ID。NavHost 关系只读权限不足时，不猜测、不开共享模型输出配置改写。
- **验证边界：**自动化覆盖正式绑定身份、路由宿主作用域过期、无效或重复值、切换 dirty/pending/unknown 守卫；真实 SPA 烟测必须证明宿主候选来自 DataView、切换成功后新 ProjectWorkspace 数据已装载且旧 owner 释放。若线上没有有效 NavHost 配置或字段读取权限，记录阻断，不用夹具代替真实结果。不会写线上配置/业务数据或改 Java。
- **实施与复核：**低价模型以 TDD 完成。DevSystem 顶栏移除手输/平台目录候选逻辑；新增 NavHost 项目选择器，使用路由 `__sparkNavigationId` 精确查询关系 DataView，再以关系的 `dataSetId + DataName` 解析候选 default DataView，按 `selectValParam/selectTextParam` 读取项目 ID 与名称。完整读取、字段可见性、绑定身份、行主键及候选 ID 唯一性均 fail closed；选择后只调用既有 `openEditingProject()`，保留待处理创建/删除、未确认回执及 dirty/unknown 关闭保护。选项表放在“切换项目”弹窗内，避免将完整表格挤入页头。`selectPid` 层级配置明确拒绝，未静默退化成平面候选；层级选择未实现。无 gateway/API 目录直查 fallback，无 Java 修改。
- **TDD与自动化验证：**RED 原始证据 `notes/evidence/project-blueprint/navhost-project-switch.RED.txt` 记录旧页头允许自由输入项目 ID 的失败断言。目标测试 4 文件 **71/71 passed**；覆盖 NavHost 映射、不可读字段、宿主缺失/歧义、候选主键与值重复、已点击行重新解析、`selectPid` 明确拒绝，以及 DevSystem 导航 dirty/unknown 生命周期守卫。改动文件 ESLint、`pnpm run typecheck`、`pnpm run build`、完整 `pnpm run verify:rules` 与 `git diff --check` 通过。AI 模型扫描保留既有 2 warnings / 1 info；build 有仓库依赖 `#__PURE__` 注释、CodeMirror 动态导入及大 chunk 警告；未发现由本改动导致的失败。ClassModel 无新增公开合同。
- **真实 SPA 烟测：**先观察到登录错误提示，随后 SPA 异步进入已认证应用列表，登录态显示王涛。通过已知路由 `.../t/NewApp/D99A1DCE9894698799101EFD70F8FC76/dev?__sparkNavigationId=appworks-tool-dev` 打开 DevSystem；蓝图显示 41 页面。NavHost 关系 DataView 按该路由导航身份查询后返回 0 行，界面明确提示“当前导航未配置项目切换关系”，项目选择入口保持关闭。未猜测替代导航身份、未创建/修改关系、未触发候选读取或项目切换；故真实成功切换、目标 ProjectWorkspace 装载及旧 owner 释放仍未验收，没有业务数据或配置写入。需先在正式 NavHost 配置中为该导航提供有效平面项目关系。
- **当前状态：**本切片实现和自动化门禁通过；真实 SPA 已证实“宿主关系缺失时关闭项目选择”的 fail-closed 路径，成功切换路径因无对应关系未验收。代码已提交并推送；开发工作台整体蓝图整合仍 active，Planning/PageDesign gateway 树输入、更新后读回、多节点保存、桌面显示关联及 AI 填表等既有缺口不因本切片关闭。

### 2026-10-27 NavHost `selectPid` 层级候选继续实施（阶段记录，后续已完成）

- **参考合同：**定位到参考仓 `packages/ui/domain/admin-shell/src/data-directory/catalog.ts` 与 `navigation-context-selector.vue`。`selectPid` 映射候选资源中的 parent ID 字段；配置时以 `{id, text, pid}` 建树并用树选择器呈现；所选 ID 仍是 `selectValParam` 映射值，文本来自 `selectTextParam`。本仓适配只切换当前 `ProjectWorkspace`，不照搬参考仓把 route query 当作 DevSystem 项目切换。
- **复用/纠正：**仓内正式 `RendererTree` 绑定 DataView，使用 DataView `treeConfig` 构造/呈现树并通过标准树事件维护选中行；先按 ClassModel 与实际运行合同复核。参考 `buildCatalogTree` 对重复 ID 覆盖、孤儿提升根节点、循环链路消失，本仓实现必须检测并关闭异常层级，不能复制这类缺陷。
- **当时工作：**低价模型实施者受托检查参考合同并 TDD 实现完整 `selectPid`；需求简报 `notes/evidence/project-blueprint/navhost-project-hierarchy-brief.md`。仅允许修改选择器子目录、对应测试与 RED/GREEN 证据，主控复核。不得写线上配置或业务数据，不改 Java。后续完成证据见紧邻下方的主控复核条目。
- **当时真实环境限制：**`appworks-tool-dev` 正式 NavHost 关系 DataView 最近一次已认证查询为 0 行；实现中层级成功路径用自动化合同验证，不把它伪报为真实 SPA 成功。当前 SPA 会话状态见文首复核表。
- **当时状态：**层级实现进行中；按用户要求中间台账与成果分段提交推送。下方主控复核条目已记录后续完成状态，整体目标仍 active。

### 2026-10-27 NavHost `selectPid` 层级候选完成主控复核

- **实现与身份：**DevSystem 项目选择器现在按 NavHost `selectPid` 字段绑定 `RendererTree`，组件通过候选 `default` DataView 渲染；树节点仍以 DataView 正式主键定位，选中后复核点击行的正式主键并读取 `selectValParam`，最后只调用既有 `openEditingProject()`。空 `selectPid` 继续走标准 `RendererTable`。层级字段映射只作用于本次临时 `PageRuntime`，关闭/卸载释放 owner，不保存到场景配置。
- **完整性与数据通道：**候选配置在查询前设置 DataView 的 id/parent/text 映射并保持 `treeMode: flat`，避免依赖未经证实的服务端 nested 查询；SPARK DataView 完整查询成功后才核候选父子完整性、权限、重复身份/候选值、自引用、孤儿、循环和首尾空白。`RendererTree` 用该 DataView 的标准本地投影构建嵌套呈现。未添加 gateway/API 目录查询、第二份候选数组、后端 Java 或配置/业务写入。
- **自动化证据：**原始 RED `notes/evidence/project-blueprint/navhost-project-hierarchy.RED.txt`；原始 GREEN `notes/evidence/project-blueprint/navhost-project-hierarchy.GREEN.txt`；typecheck 命令记录 `notes/evidence/project-blueprint/navhost-project-hierarchy.typecheck.txt`。主控独立复跑目标测试 **2 files / 11 passed**、改动文件 ESLint、`pnpm run typecheck`、`pnpm run build`、全量 `pnpm run verify:rules` 与 `git diff --check` 均通过。AI model spec 保留既有 **2 warnings / 1 info**；build 保留仓内 CodeMirror 动态导入与 chunk-size 告警。未改公开 ClassModel 合同，无需刷新生成物。
- **真实 SPA 限制：**最近一次 `appworks-tool-dev` 正式 NavHost DataView 查询仍为 0 行，已有 SPA 烟测仅证实缺映射时 fail-closed；本切片未改任何远端数据，也没有新的真实层级候选或切换成功读回。因此 `selectPid` 实际生产配置、候选树服务权限与切换后 ProjectWorkspace 装载/旧 owner 释放仍待有效关系可读后烟测，夹具结果不替代线上成功验收。
- **交付状态：**主控复核确认树投影键与 DataView 主键分离正确，并修正/覆盖 treeMode 服务端依赖和空白规范化反例。代码及本台账纳入本次提交推送；无 Java 修改和业务数据写入。开发工作台蓝图整合总体目标继续 active。

### 2026-10-27 ProjectWorkspace gateway 读回调用者校正

- **审计纠正：**低价只读审计原建议以普通叶删除切入替换 ProjectWorkspace gateway 回读；主控核对 `src/views/app/dev-system/useDevState.ts` 后确认，此建议路径已经由当前工作台 `removeNodeFromTree()` 委托 `BlueprintWorkspaceDataView.removeLeafNode()`，在同 DataView/DataSet owner 内保存并读回，不应重复实施。
- **生命周期边界：**`ProjectWorkspace` 通用 add/update/delete/move 后读回仍绑定其 `blueprintGateway`；但本次审计未证明这些通用入口都由当前 DevSystem UI 实际调用。ProjectPlanning Agent Run 的 DataView owner 在准备完成后 `finally` 释放，不能把该 owner 传给隔离的 `ProjectWorkspace` 保存入口或跨 PageRuntime 复用。
- **后续步骤：**继续先核 `ProjectWorkspace` 各 CRUD/gateway 方法的生产调用点及其当前 DataView 命令归属，只对仍真实可达且有活跃 owner 的路径设计最窄替换；确认读取身份、权限、完整性、回执/未知结果后再实施。禁止加无调用适配层、以 gateway/直接 API 作 fallback，或为复用而把 DataView owner 延长到另一生命周期。
- **状态：**本条为源码调用链审计，没有代码、SPA、Java 或业务数据变更。NavHost 层级候选门禁、提交和推送状态不受影响；工作台蓝图整合总体目标继续 active。

### 2026-10-27 DevSystem 工作文件保存统一走 PageToolFiles DataView

- **发现与目标：**DevSystem 编辑器手动保存、Save All 和 PageDesign AI `autoSave` 原先调用 `ProjectWorkspace.savePageFile()` / `saveDirtyPageFiles()`，其工作文件提交没有经过当前蓝图 `PageRuntime` 的 DataView。按“SPARK data 是唯一业务数据通道”纠正这三条实际调用路径，不改 Java、不替换底层 file owner。
- **实现：**在当前 `PageRuntime` DataSet 上绑定专用 file 资源 `PageToolFileSave` DataView；先查询目标文件基线，再通过 DataView 编辑覆盖并调用 `DataSet.saveChanges()`，file resource executor 内部调用现有 `io.upload/read` 完成存储适配和正式回读。手动保存、Save All、PageDesign AI 自动交付共用 `savePageToolFile` 领域入口；headless Agent Run 没有当前 DevSystem DataView owner 时 fail closed。保存命令校验 app/page/file 身份、原文基线、捕获文本和 revision；未知回执沿原 DataView 及稳定 `[appId,pageId,fileName]` 身份核验，不自动重放；只确认本次提交的文本，后续并发编辑继续保持 dirty。Save All 汇总 dirty 与 unknown 文件而不切换 active page。
- **SPA 生命周期保护：**普通 DevSystem 路由离开时若文件 DataView 有 dirty/unknown 命令，Vue Router guard 会阻止离开并提示先核验，使当前 owner 可继续复用。强制组件销毁、应用 teardown、热更新不受路由 guard 覆盖，`onScopeDispose` 仍会释放 owner；未知回执不能跨这些强制 teardown 恢复。没有把 owner 移入长寿命 `ProjectWorkspace` 或全局缓存，此限制仍开放。
- **TDD与主控门禁：**保留 RED `notes/evidence/project-blueprint/working-file-save-dataview.RED.txt` 与规则门禁 RED `notes/evidence/project-blueprint/working-file-save-dataview-rules.RED.txt`；焦点测试覆盖单文件 DataView 保存、未知回执不重放、写入中编辑保留、AI 无 owner 拒绝及路由离开保护。主控在冻结源码上独立运行 4 个新焦点测试文件 **47/47 passed**，并重跑 DevState 工作文件闭环与蓝图交付回归 **78/78 passed**；改动文件 ESLint、`pnpm run typecheck`、完整 `pnpm run verify:rules` 和 `pnpm run build` 均通过。规则扫描既有 AI model spec **2 warnings / 1 info**，生产构建保留依赖 annotation、CodeMirror ineffective dynamic import 与大 chunk 告警。无 ClassModel 公开合同变更。
- **真实环境与状态：**没有对实际 SPA 或后端工作文件执行写入烟测；当前证据是本地自动化及构建，不宣称生产端保存/回读成功。普通 SPA 页面路由离开保护由自动化验证，强制 teardown 恢复未验收。页面策划 AI DataView 树输入后输出提交、ProjectWorkspace 其它可达 gateway 写路径、全树部分成功/跨 PageRuntime 未知回执、桌面关联、参考 AI 填表/预览/可靠导出及当前正式 NavHost 有效配置仍是开放项。无 Java 修改、无远端业务数据写入；实现提交 `c64abaffe5a7df38872b1cd98bcc4956661da656` 已推送到 `origin/codex/ai-data-entry`；DevSystem/参考蓝图整合总体目标继续 active。

### 2026-10-27 ProjectPlanning 同父多叶批次沿 SPARK DataView 扩展（后续已扩展为多父批次）

- **实施范围：**ProjectPlanning AI 现在可在一次命令中向同一个原树现存父节点新增多个彼此独立的叶节点。完整预检所有正式输出字段、当次 DataView 新增/字段权限、稳定 rowid、唯一性及 validator 后才暂存；通过同一 `Base_NavigationInfo` DataView/DataSet 一次保存，并逐条验证 rowid、SysId、prowid 和提交字段回读。父子同批、不同父节点、多节点更新/移动/删除仍 fail closed；没有拆成多次保存或调用 gateway。
- **回执与恢复：**SPARK data 结果解析/正式 receipt 无法确认时归入 unknown，通过原 DataView owner 核验同一捕获请求。全未应用后只允许在权限与 validator 重检通过时，以原 ID 集合和原 patch 显式重试；部分应用保持 unknown 且禁止另起批次。主控另补保护：回执已受理但整树正式读回失败时，DevSystem 保持原 owner 并阻止项目切换。强制 teardown/进程关闭后的跨 owner 恢复仍未解决。
- **ClassModel 与证据：**新 DataView 方法已通过正式 ClassModel 生成链刷新。RED/GREEN、SPARK DataSpace runtime 与主控复核记录见 `notes/evidence/project-blueprint/project-planning-batch/`。主控独立跑 ProjectPlanning/DevState 焦点 **3 files / 76 tests**、SPARK runtime **128 tests**、改动文件 ESLint、全仓 typecheck、完整 `verify:rules`、build 与 `git diff --check`，均通过。spark-lowcode-api 单包 typecheck 的 5 条诊断都在未改的 `dictionary-workspace.test.ts`（TS6133/TS4111/TS2412）；本次代码无对应诊断。模型扫描保留既有 2 warnings / 1 info，构建保留既有 dynamic-import/chunk-size 告警。
- **SPA 烟测：**真实 DevSystem SPA 仍在 NewApp/D99A 的应用壳中运行。当前导航 `appworks-tool-dev` 的正式 `Base_Navigation_DataRelation` 查询为 0 行，项目切换入口按设计隐藏，因此本轮无法真实切换；没有猜测关系、没有写线上蓝图或业务数据。该配置缺口也阻止真实多行保存烟测；夹具不替代服务端多行回执验证。
- **状态与下一步：**本批实现与自动化验收完成，真实在线多行保存及有效 NavHost 项目切换仍未验收。代码与本台账状态已推送：`2dc78e05e`（`feat(dev-system): batch planning leaves through DataView`）及其后续台账提交。接下来只在正式 NavHost 有有效项目关系且可安全使用的测试目标时做只读/授权烟测；继续按当前唯一台账推进工作台蓝图余项。无 Java 修改，整体 DevSystem / 参考仓蓝图整合目标继续 active。

### 2026-10-27 AI批量录入字段配置运行时链复核

- **结论：**未复现“是否 AI 生成未传到运行时 DataView”。正式模型字段经 `DataSpaceDesignApi.formalField/resolveFields` 规范化，`LowcodeDataSpaceViewFields.columns` 将正式 `allowAIAdd` 写入同一个 DataTable 列定义；`LowcodeDataSpaceAssembler` 再以这些列装配同一 DataSet，原生 DataView 继承其列。场景文件列定义不能覆盖该字段，视图投影也不能注入该字段，因此不存在第二份配置真源。
- **运行消费：**`deriveAiDataEntryFields(targetView)` 只纳入正式输出且 `allowAIAdd === true` 的列，排除主键/计算/自增列，并按当前新增和字段写权限进一步收窄。`AiDataEntrySession` 从该目标 DataView 派生候选 schema；标准 `SparkAiDataEntry` 通过完整 `dataViewKey` 解析当前 PageRuntime 目标，附着该 DataSet 的 host/session，并将业务提示、候选和状态交给标准 RendererForm/RendererTable。用户只编辑 `businessPrompt`；组件不暴露系统提示词字段，执行沿租户配置的正式 Agent。
- **主控验证：**`tests/runtime/auth-nav/lowcode-data-space-runtime.test.ts -t 'keeps allowAIAdd'` **1 passed / 47 skipped**，覆盖正式 1/0 规范化、正式列定义、两个 DataView、DataSet 序列化重开、拒绝 pagedata/视图投影覆盖、业务行不混入配置及最终 `deriveAiDataEntryFields` 白名单；`spark-ai-data-entry.test.ts` **15/15**；`spark-lowcode-api` AI fields/session **32/32**。无源代码或 ClassModel 变更。
- **状态边界：**这组证据验证本仓运行时装配与组件合同，不等同于当前正式服务每个模型的 `allowAIAdd` 实际值或线上 AI Agent 成功运行；本轮未触发 SPA AI 请求、未写业务数据，也未改 Java。此前 DevSystem NavHost 的正式切换关系仍查询 0 行，成功切换与后端持久化未验收；开发工作台/参考仓项目蓝图整合总体目标继续 active。

### 2026-10-27 ProjectPlanning 既有叶节点受限更新沿 DataView 保存

- **实施范围与裁决：**在已有 `ProjectPlanning.replaceBlueprintChildren` DataView 命令链中，新增仅支持一次对一个现存叶节点、父节点不变的字段更新；字段限正式 wire `name`、`memo`。全树 planner 仍负责身份、父子关系、项目、叶子状态和改动类别；任何非叶更新、移动、删除、增改混合或其他字段计划在触碰目标 owner 前整体拒绝。此限制保持服务端未证明的多行回执/原子性风险不扩散；完整树 mixed diff 仍开放。
- **数据命令：**复用当前 `BlueprintWorkspaceDataView` owner 定位稳定 nodeId，调用既有 `updateNodeData` 完成逐字段输出、行读写权限与 validator 预检并写入 DataView 编辑覆盖，再由 `saveSelectedNode` 仅提交原 `rowid` 经 `DataSet.saveChanges` 保存。对回读树逐项核身份、父关系、叶子形态及提交字段，全部匹配后才同步 ProjectBlueprint 完成状态；不增加 gateway、数组草稿或第二保存器。
- **未知/恢复与 SPA 生命周期：**原 owner 保留未确认的 rowid/patch。unknown 时保留待核验状态且同一 Agent Run 不得重放。正式回执已接受但 refresh 失败时，重试路径只 refresh 并比较原 patch，不再次 save；`#unconfirmedIds` 纳入 `dirty` 与 `hasPendingBlueprintCommand`，让当前 DevSystem 路由离开守卫与项目切换保护继续持有原 owner，核验完成后清除。
- **TDD和主控验收：**RED/GREEN 及类型检查记录见 `notes/evidence/project-blueprint/planning-single-update*`。主控在冻结代码上独立重跑完整 `grouped-planning-contract.test.ts` 与 `blueprint-workspace-delivery.test.ts`：**2 files / 56 tests passed**；全仓 `pnpm run typecheck`、四个改动 TS 文件 ESLint、完整 `pnpm run verify:rules`、`git diff --check` 通过。规则扫描保持既有 AI model spec **2 warnings / 1 info**，本次无 ClassModel/Java 修改。
- **SPA烟测与状态：**本条记录的代码与自动化验收已完成；真实服务更新/回执/读回仍未验证。电脑操作规范禁止自动化认证对话框。后来用户确认开发阶段可任选开发项目进行只读切换烟测；写入测试仍需有明确目标和回退/保留范围。DevSystem `appworks-tool-dev` NavHost 最近一次已认证查询为 0 行；当前未认证状态见本台账最新入口及 `devsystem-project-switch-live-smoke-20261027.txt`。代码先提交并推送供审阅；开发工作台按参考仓项目蓝图整合目标继续 active。

### 2026-10-27 DevSystem 项目选择动作与真实烟测状态

- **用户确认的交互语义：**选择 NavHost 项目候选后，切换 DevSystem 当前正在编辑的项目。现有 `NavHostProjectPicker` 通过 `RendererTree` / `RendererTable` 绑定候选 `DataView`，以正式主键复核选中行后调用 `DevState.openEditingProject({tenantId, projectId})`；由既有编辑工作区承接切换与未保存/未知回执保护，不改全局应用项目。
- **自动化复核：**新增渲染焦点断言后，完整选择器合同/渲染测试及 DevState 切换保护目标共 **3 files / 12 passed**（原 DevState 文件另有 50 项按名称过滤跳过）。新断言模拟绑定 DataView 中选中的正式行，并确认“打开所选项目”调用 `openEditingProject` 传入其 `projectId`；未向 RendererTree 传候选数组。RED/GREEN 原始输出见 `notes/evidence/project-blueprint/nav-host-project-picker-render-{red,green}.txt`。
- **真实 SPA：**用户确认开发阶段可选任意开发项目，无需固定专用项目或叶节点 ID。当前尝试打开 DevSystem 后浏览器落在 `http://127.0.0.1:5273/` 平台首页，没有已认证会话；未查询候选、未切换项目、未写入蓝图。电脑操作规范禁止自动化认证表单。现场证据见 `notes/evidence/project-blueprint/devsystem-project-switch-live-smoke-20261027.txt`。待用户手动登录后，从正式 NavHost/DataView 候选中选择开发项目完成只读切换烟测。
- **状态：**选择并切换当前编辑项目的产品路径已落地；真实正式候选、读回项目身份与切换后旧运行时释放仍待在线验收。没有 Java 修改或在线业务写入；DevSystem / 参考仓蓝图整合总体目标继续 active。

### 2026-10-27 ProjectPlanning AI 多父叶节点单批次 DataView 写入

- **需求缺口：**上一批只允许所有新叶节点追加到同一个现存父节点；完整项目策划树可能同时提出多个现存分支下的新页面。跨父计划在触达 owner 前 fail closed，不能拆成多个保存命令，否则一次 AI 计划的整体身份/未知回执无法沿同一批次管理。
- **实现合同：**低价模型新增 `BlueprintWorkspaceDataView.addChildNodesAcrossParents`，每个叶子显式带稳定 `nodeId + parentNodeId + fields`。所有父节点必须来自同项目原 DataView 查询；每个父行分别核正式主键可读和当次 `c`，每个子字段按对应父行检查正式输出、写权限 `e` 与 DataView validator；全批预检完成后才暂存。`DataView.addChildRow` 按每个父行映射 `rowid → prowid`，一组稳定 IDs 通过同一个 `Base_NavigationInfo` DataView 的 `DataSet.saveChanges` 提交一次。只接受新建叶节点，其父不能是同批新建节点；移动、删除、更新与新增混合计划保持拒绝。
- **回执与恢复：**暂存失败时逆序移除本批已暂存行，并验证 `removeRow` 结果、目标行消失和 pending change 清除；回滚未确认则以 `blocked` 保留原 ID/父映射，阻止另起保存。正式保存要求 DataSet/DataView 回执计数精确等于目标新增条数，并逐条回读稳定 rowid、SysId、prowid 和字段。unknown/partial 保留原批次及每行父身份，仍受 `hasPendingBlueprintCommand`、Save All 核验和项目切换守卫保护；不拆批、不创建第二保存器。
- **规划与提示：**`ProjectPlanning.replaceBlueprintChildren` 现在允许命令计划分别向一个或多个原树现存父节点追加；每个父节点独立验证深度、项目和末尾 siblingIndex。原子命令仍限制为 all-create；单次既有叶节点 `name/memo` 更新沿原已完成窄路径；其他 diff 整体拒绝。系统提示、SOP 和 tool-loop nudge 均同步合同。
- **TDD与主控验证：**RED/GREEN 原始记录见 `notes/evidence/project-blueprint/project-planning-multi-parent-add.{RED,GREEN}.txt`。实施者先证实旧同父守卫拒绝跨父用例；主控独立复跑 ProjectPlanning、DevState 蓝图回执和 NavHost 选择器/切换保护 **4 files / 78 tests passed**。改动文件 ESLint、全仓 `pnpm run typecheck`、`pnpm run verify:rules` 与 `pnpm run build` 通过。正式 `pnpm run generate:class-model-surface` 已刷新 `BlueprintWorkspaceDataView` 新类型/方法；`verify:class-model` 通过。全量生成同时刷新此前落后源码的派生产物；未手改生成文件。规则扫描保留既有 AI model spec **2 warnings / 1 info**；build 保留既有 Rolldown/CodeMirror/chunk-size 告警。
- **真实 SPA 与交付：**当前 SPA 无认证态，本批未查询或写入线上蓝图，不宣称正式服务支持多父单批原子回执。代码、ClassModel 与本条台账已分段提交推送；实现提交 `ab2f0ade6`。整体参考蓝图仍 active；真实服务部分成功/多父权限回执、强制 teardown 后跨 owner 恢复及完整 mixed diff 继续开放。

### 2026-10-27 ProjectPlanning AI 多个既有叶节点单批次更新

- **实现合同：**在纯多叶新增与单叶更新之外，允许一次规划仅更新多个原树现存叶节点的正式 `name` / `memo`，要求项目身份、节点身份和原父节点不变；不混入新增、移动或删除。稳定 nodeId 必须解析到当前已查询的正式 DataView rowid。先对所有目标执行身份、正式输出、当次行/字段权限与 `DataView.validator` 预检；预检成功后才占用本轮 AI 写命令额度并同步暂存全部 overlay。
- **提交与失败保护：**通过原 `BlueprintWorkspaceDataView` 只向同一 DataSet 提交目标 ids 一次，要求回执 `savedCount` 等于目标行数且 `failedCount` 为 0，并逐行、逐字段正式回读。暂存中途异常会丢弃本批全部目标并验证 pending/overlay；回滚未确认时 owner 进入 blocked 状态，禁止保存及切换。unknown 保留原 owner、提交 ids 与 patch，沿既有 `save()` / DataSet 核验，不创建第二保存器。
- **TDD 与主控验收：**RED/GREEN 证据 `notes/evidence/project-blueprint/project-planning-multi-update.{RED,GREEN}.txt`。RED 先证明旧单叶限制、后续目标权限检查顺序和中途 overlay 异常均无法满足；主控冻结后独立复跑焦点测试 **2 files / 62 passed**、`verify:project-planning` **18 passed**、全仓 typecheck、指定 4 个文件 ESLint、`verify:class-model` **49 passed**、`verify:rules` 和生产 build，全部通过。规则扫描保持既有 AI model spec **2 warnings / 1 info**；build 保留依赖注释、CodeMirror 动态导入及 chunk-size 告警。生成器正式刷新 DTS ClassModel 及此前落后的派生产物，无手改生成文件。
- **真实服务与交付：**电脑操作规则禁止自动化认证表单；当前提交未登录真实 SPA、未调用正式蓝图查询/保存，故 DataSet 多行服务回执和原子性仍未证明。无 Java 修改、无在线业务写入。实现提交 `244538b6d` 已推送；总体蓝图整合继续 active，新增/更新混合、AI 移动/删除、强制 teardown 后跨 owner 恢复仍开放。

### 2026-10-27 ProjectPlanning AI 新增与既有叶节点更新混合单批次

- **本次关闭的源码缺口：**上一条以 `244538b6d` 为界，AI 策划的新增+更新混合计划在 owner 前 fail closed。当前增加窄合同：同一计划可新增多个原查询父节点下的独立叶子，同时更新多个原树现存叶节点的正式 `name` / `memo`；原树身份、项目、父节点均须不变，新增与更新不能指向同一个 nodeId，更新节点不能作为本批新增父节点。
- **唯一写入链与预检：**`ProjectPlanning.replaceBlueprintChildren` 继续由同一个 `BlueprintWorkspaceDataView` 承接。所有目标正式输出、稳定 ID、父/子身份、当次新增/行/字段读取写入权限及 `DataView.validator` 全部预检后才占用本轮 AI 命令额度；随后暂存更新 overlay 和新增行，以一次 `DataSet.saveChanges({ views: [{ tableName, viewId, ids }] })` 提交。只带本批 IDs，不调用其他 gateway、HTTP、页面草稿或第二保存器。
- **回执与失败路径：**精确核对一个 DataView 的 created/saved 计数及零删除/失败；逐条正式读回 rowid、项目身份、prowid、创建字段和更新 patch。暂存异常时移除新增并丢弃更新 overlay，确认 pending/patch 均清除；回滚未确认则保留原 IDs/patch 并阻断。unknown 继续沿原 DataSet 捕获请求、原 ID 集合和原 patch 核验；部分结果不拆批、不宣称跨行/服务端原子事务。移动、删除、父子同批及更新其他字段仍拒绝。
- **TDD与主控门禁：**焦点测试 `tests/app/services/project-planning/grouped-planning-contract.test.ts` + `tests/app/dev/dev-state-page-file-closed-loop.test.ts` 主控独立运行 **2 files / 77 passed**；`verify:project-planning` **18 passed**；主控复跑 `typecheck`、四文件 ESLint、`verify:class-model` **4 files / 49 passed**、`verify:rules` 和 `build` 均通过。ClassModel 通过正式生成器刷新，未手改派生产物。RED/GREEN 见 `notes/evidence/project-blueprint/project-planning-mixed-batch.{RED,GREEN}.txt`；RED 是实施者保留工具输出的事后转录（运行时未即时落盘），其中 Vitest 明确显示预期的 mixed-plan 守卫失败，但外层 wrapper exit_code 为 0；GREEN 是本批主控独立运行输出。规则扫描保留既有 AI model spec 2 warnings / 1 info，build 保留仓内依赖注释、CodeMirror 动态导入及 chunk-size 告警。
- **真实 SPA与交付：**当前 `127.0.0.1:5273/` 未认证；本批未查询、切换或写入正式蓝图，真实 DataSet 多行回执与服务端部分成功行为未验收。没有 Java 修改。实现及证据提交 `9344700b2cd5679e1c84a2a987ca5a69a7842393` 已推送；本台账随后单独提交。工作台/参考蓝图整合继续 active；下一步沿唯一计划处理 AI 移动/删除和强制 teardown 后跨 owner 恢复，并在可认证 SPA 中验证正式回执。

### 2026-10-27 ProjectPlanning AI 纯叶节点移动与重排单批次

- **缺口及边界：**上一源码批次允许新增与更新，但 AI 移动仍在 DataView owner 前拒绝。当前窄切片只开放纯 move/reorder；仅移动原完整查询树内现存的同项目叶节点到原树现有父节点。父节点移动、循环、同批父子、与 create/update/delete 混批及 AI 删除继续拒绝。
- **统一数据链：**ProjectPlanning.replaceBlueprintChildren 生成显式 move/reorder 计划，再调用当前 BlueprintWorkspaceDataView.applyLeafMoveBatch。owner 重查正式 DataView；比对调用前树与当前树的稳定字段（不受对象属性顺序影响），校验行/父身份、父闭包、目标无环、正式字段输出、当次行/字段权限和 DataView.validator。所有命令通过后才消耗本轮写入额度并暂存原 DataView 编辑覆盖，一次 DataSet.saveChanges 仅提交目标 IDs；正式读回逐条核验父关系、FunOrderValue 和命令字段。
- **回执处理：**回执要求当前单一 DataView 的更新数量匹配、创建/删除/失败为零。DataSet unknown 或服务端已接受但回执计数/正式读回未闭合时保留原 IDs/patch，禁止取消、重复命令和切换；正式拒绝且 owner 未标记 unknown 时可通过原 DataView 取消 overlay，维持既有页面文件补偿流程。不拆批，不承诺跨行服务端事务原子性。
- **TDD与主控复核：**实现者曾先运行旧守卫失败的 RED；主控独立运行 3 个焦点文件 158/158、项目策划专项 18/18、typecheck、ESLint、ClassModel 49/49、全量规则及 build，均通过。额外检查触发了明确拒绝补偿回归；修复把“已接受回执待读回”与“明确拒绝”分开，并同时通过部分回执不得取消和既有补偿测试。规则扫描仍报告既有 AI model spec 2 warnings / 1 info；生产 build 保留仓内依赖注释、CodeMirror 动态导入与 chunk-size 告警。RED/GREEN及主控完整输出见本条引用的 notes/evidence/project-blueprint/project-planning-ai-leaf-move* 文件。
- **真实服务与交付：**当前 127.0.0.1:5273/ 未认证；本批未查询、移动或保存正式蓝图，也未进行线上回读。没有 Java 修改。本批源码、正式 ClassModel 产物和自动化证据已提交并推送：b5af03d1992fc03e252ef60d9d586f89ae5a573c。整体工作台/参考蓝图整合继续 active；下一批处理 AI 删除/混合移动边界及跨 owner teardown 后恢复，并在有效 SPA 会话中验收真实 DataView 回执和读回。

### 2026-10-27 DevSystem scope teardown 后恢复原 DataView owner

- **当前代码缺口：**`useDevState` 的 `onScopeDispose` 原先无条件释放 DevSystem 私有 `PageRuntime`，连带销毁正式目录 DataSet、`BlueprintWorkspaceDataView`、`PageToolFilesDataView` 及其 command-owner 核验闭包。未知回执、挂载页创建/删除 saga 和文件保存 attempt 都是实例态，销毁后不能安全地用新 owner 重建原请求。AI 叶节点删除继续 fail closed：当前源码没有已验证的外部引用、服务端级联和挂载页面文件清理完整性合同。
- **实现范围：**新增应用进程内的 DevSystem owner bundle，按同一 `ProjectWorkspace`、tenant/project 和活动认证上下文持有原 `PageRuntime`、DataSet、两个 DataView owner 及创建/挂载删除 saga。Vue scope 释放时若有 dirty、unknown、文件保存待核验或蓝图 mutation 在途，则撤销旧 lease 但保留原 owner；同项目新 scope 以短期 token 的 SHA-256 fingerprint 核身份后重新租用、重绑 guards 和外部保存 session。token 明文不存入 parked bundle；项目/tenant/auth 不匹配或同项目 lease 重叠时拒绝恢复。干净 owner 仍立即释放。所有恢复继续调用原 DataSet/DataView 保存和正式回读，不重建请求、不增加第二保存链。
- **竞态修复：**主控进一步复现了“服务端已接受、Promise 尚未结算、dirty/unknown 投影暂未出现”的卸载窗口；释放判断新增 `BlueprintWorkspaceDataView.isBusy`，确保在途 mutation 不销毁 owner。原导航命令 settle 为 unknown 后，新 scope 使用原 rowid/命令捕获做核验，未盲目重放。
- **证据与门禁：**RED/GREEN 分别见 `notes/evidence/project-blueprint/devsystem-scope-recovery.{RED,GREEN}.txt` 和 `devsystem-scope-recovery-inflight.{RED,GREEN}.txt`。覆盖原 Base_NavigationInfo unknown delete、PageTool 文件创建 saga、挂载删除双阶段 saga、文件保存 pending/在途 attempt 重绑、认证变化拒绝、重叠租约拒绝、干净释放及项目隔离。主控独立运行两个焦点文件 **88/88 passed**、全仓 `typecheck`、目标 ESLint、`verify:class-model`（4 files / 49 tests）、完整 `verify:rules`、`build`、`git diff --check`，均通过。AI model spec 保留既有 **2 warnings / 1 info**；build 保留现有依赖注释、CodeMirror ineffective dynamic import 和 chunk-size 警告。正式 ClassModel 生成器已运行；目标类型及 manifest/gap 产物更新，生成时其他包的无关 TypeScript symbol ID 噪声已从提交中收敛。无 Java 修改。
- **真实 SPA 边界：**当前本地标签为 `http://127.0.0.1:5273/` 且没有已认证 SPA 会话；本批没有查询或写入正式蓝图/页面文件，自动化夹具不替代正式服务回执。能力限同一浏览器进程内强制 Vue scope 销毁后重新 acquire；完整标签刷新、浏览器/进程重启后的恢复仍不支持，也未验收。
- **交付状态：**实现和证据已提交并推送，commit `74cf2c1c165f42792a4b594f7c3eb2e3931dd146`（`fix(dev-system): retain unknown owners across scope teardown`）。本条台账随后单独提交。整体 DevSystem/参考仓蓝图整合目标继续 active；待真实登录后验证 NavHost 正式候选与在线读回，再根据服务端引用/级联合同决定是否开放 AI 删除。

### 2026-10-27 PageDesign AI ProjectWorkspace 直写入口 fail closed

- **调用链复核：**`createLowcodeProjectGateways()` 的蓝图 adapter 在 `src/platform-adapters/lowcode-runtime.ts` 内直调 `lowcodeApi.blueprint`；DevSystem 当前树读写已改由正式 `BlueprintWorkspaceDataView` owner 承担，正常文件交付沿 `PageToolFilesDataView`。PageDesign workflow 的 AI `ProjectWorkspace` 则经 `guardPageDesignEditor` 代理；旧守卫已拒绝 `saveAll` 和部分模型域，但未覆盖全部公开蓝图/文件写入口。
- **本批关闭项：**代理现在 fail closed：拒绝直接蓝图 CRUD/保存（`addBlueprintNode`、`deleteNode`、`moveMountedPage`、`saveProjectLayout`、`saveSelectedBlueprintNode` 等）及 PageTool 保存/远端版本写入（`savePageFileChange`、`savePageFile`、`saveDirtyPageFiles`、创建/恢复/删除远端版本）。其中 `blueprint:true` 只表示业务域获准，不再授权绕过 DataView 的底层 owner 写入。DataView/统一交付 owner 路径不变；蓝图只读、本地 PageTool 草稿编辑及读取仍可用。未改 ProjectWorkspace 通用行为，也没有宣称所有 headless gateway 调用已统一。
- **RED/GREEN 与主控验证：**证据见 `notes/evidence/page-design-gateway-guard.{RED,GREEN}.txt`。测试以 gateway/FileApi spy 确认被拒方法未发出任何写入，同时确认蓝图 `loadRoot` 只读与本地草稿仍正常。主控运行 PageDesign operation guard + Agent run delivery provider **2 files / 27 passed**、全仓 `typecheck`、相关 ESLint、完整 `verify:rules` 与 `build` 均通过。既有 AI model spec **2 warnings / 1 info**；构建保留依赖注释、CodeMirror ineffective dynamic import 与 chunk-size 告警。只修改代理守卫与测试，无 ClassModel 公开合同变化，无 Java 修改。
- **状态与未闭合范围：**当前 SPA 未认证，本批未调用正式蓝图、PageTool 或版本接口，真实 UI/服务 smoke 尚未执行；夹具只证明代理不触达 raw gateway。`ProjectWorkspace` 其余 headless/DataSpace consumers 的 CRUD 可达性与是否持有相应正式 DataView owner，仍须逐个沿调用注册链核实；`lowcodeApi.blueprint` adapter 仍存在于数据层配置/兼容入口，不能据本批声称全仓所有路径都已迁完。实现提交 `7d34c11e5a6017fbfc4ff9968840269caba1aa20` 已推送；本台账随后单独提交。总体工作台整合继续 active。

### 2026-10-27 按当前调用链动态复核台账

- **源码基线：**当前工作树 `f7ca9323d1e4d4c8b7d38b5c746b67fc03f33f89` 与 `origin/codex/ai-data-entry` 一致；该 HEAD 是台账更新提交，最近业务代码基线仍为 `f30766609aa8ee42a85561c77fdfebba0c91b728`。本次只修订计划状态，没有产品代码改动。
- **纠正的下一步判断：**检索 `prepareProjectPlanningAgentRun` 的 `src` 调用点，仅定义和测试，没有生产调用者；其 owner 在 Agent 执行前释放、写入请求 fail closed 是当前未接入入口的安全行为，不再把“增加 headless owner 生命周期”列作当前实现缺口。只有确认生产调用者后才按其真实运行合同重新评估。
- **数据链核对：**布局会话以 `DataSpaceReferenceLayoutResource` 只读 DataView `refresh()` 读取；`LowcodeDesignApi.readTextFile` 位于 DataResource executor 内部，职责是文件资源适配。现有专项测试覆盖该调用链，因此不把 adapter 内部文件读取误报为页面第二数据通道，也不重复建设一层包装。
- **当前可验证状态：**未改业务实现、未查询/写入正式服务。当前 IAB 在平台首页，未认证；DevSystem NavHost 在线候选及正式 DataView 读回仍待真实 SPA 验收。AI 删除继续因外部引用/级联/PageTool 清理合同未证实而 fail closed。其它待办按上方源码复核表保留，夹具、源码和历史烟测各自限定范围。
- **计划选择规则：**后续先从仍开放事项中核出正式消费链和 SPARK data /服务合同，再选有真实调用者、边界可测的窄闭环；无调用入口的 headless provider、未确认的后端协议和无法在线验收的服务结果不作为开放写入的理由。SPA 可用时优先完成 NavHost 切换及正式读回；本条不替代产品整合目标或其剩余分阶段验收。

### 2026-10-27 认证 SPA 烟测与下一切片重选

- **真实 DevSystem 只读烟测：**使用用户已授权的测试会话登录本地 SPA；D99 开发工作台蓝图树正常装载并显示 41 个页面。当前 `__sparkNavigationId=appworks-tool-dev` 的 NavHost 配置 DataView 显示“当前导航未配置项目切换关系”；结合实现，表示 `Base_Navigation_DataRelation@default` 按 `prowid=appworks-tool-dev` 查询得到 0 行。没有候选 DataView、选择、项目切换或业务写入。证据续记在 `notes/evidence/project-blueprint/devsystem-project-switch-live-smoke-20261027.txt`。之前未认证尝试仅是历史状态，当前认证状态以本条为准。
- **真实目录观察：**应用目录页加载并展示项目列表；源码确认 `AppList.vue`、`PlatformApps.vue` 和 `project-settings.ts` 调用 `lowcodeApi.platform.listApplications()`。该 API 在 `lowcode-platform-api.ts` 中以 `LOWCODE_APPLICATION_CATALOG_FORM_KEY` 对 `Base_AppSystemList` 直接执行 GetData 并归一化，调用链不含 DataSet/DataView，是当前可定位的“业务数据游离”实现。`Base_AppSystemList` 的其它 DataView 存在于数据空间/字典场景，但页面路由没有正式 DataView 场景身份；现有目录视图也绑定于更宽的目录装配，未证明与平台应用列表的身份、租户/会话过滤及读取范围等价。
- **低价模型并行审计裁决：**B1 字典 AI 新增已有 DataView owner；字典定义删除与 AI 蓝图删除因全局引用、级联和 PageTool 清理合同缺失继续 fail closed。物理表/视图预览和 WorkflowDesigns 文件读取缺服务端资源身份/权限/分页或文件授权合同。纯父节点移动尚未明确后代字段语义。Vue 页面源码未发现 `fetch/axios` 级直接请求，但这不覆盖经 `lowcodeApi` 间接发出的平台 GetData；应用目录审计已定位上述具体例外。各审计均为只读，无文件或线上数据变更。
- **当前下一步：**先建立平台应用目录正式 DataView 身份与路由 owner 合同，再迁移至少一个可达消费者并以标准组件绑定该 DataView；复用任何现存场景前需证明模型 ID、场景文件、查询 scope 和回收生命周期真实匹配。当前 `LOWCODE_APPLICATION_CATALOG_FORM_KEY` 是可能的场景候选，但现有 `project-blueprint/pagedata.json` 没有 `Base_AppSystemList` 绑定，另一个场景中的模型 ID 不能代替当前场景的正式绑定证据。保持平台应用列表、项目切换和认证流程语义；不改 Java，不用页面数组或第二 owner 代替 DataView。
- **待解锁的在线验收：**NavHost 成功切换必须先由正式 DataView 流程提供该导航的有效关系行；本轮没有新建或修改配置。拿到有效映射后，继续核候选视图字段/层级、项目切换 receipt、目标 DataView 读回及旧 owner 释放。

### 2026-10-27 按当前源码与认证 SPA 结果动态修订

- **源码基线：**当前产品代码仍以 `f30766609aa8ee42a85561c77fdfebba0c91b728` 为基线；工作树仅有本台账与 `notes/evidence/project-blueprint/devsystem-project-switch-live-smoke-20261027.txt` 的证据修订。本条以源码调用链和已认证 SPA 观察更新“当前源码复核”表；前面的实现记录保留为历史，不再覆盖此表的最新状态。
- **NavHost 编辑可行性复核：**当前“导航宿主”tab 渲染 `BlueprintReadonlyInfo`，`queryBlueprintReadonlyView` 仅负责身份、节点归属、主键及结果完整性读取；Picker 自建只读关系 Runtime，然后再开候选 Runtime。`useDevState.saveAll()` 的外部 DataView session 机制没有为此关系 DataView 建立 session/save/cancel owner。源码、pagedata 和测试不提供关系的写权限、行增改删权限及服务端资源读回回执。因此“新增关系编辑器”不是已解锁的安全实现切片，必须先补齐正式字段/行级权限及该资源 SPARK data CRUD/readback 证据，保持只读，不能用通用 `DataSet.saveChanges` 假定后端可写。低价只读审计没有修改代码或线上记录。
- **当前数据链盘点：**活动旁路按责任分类更新到上表：平台目录 `listApplications()` 多调用者 direct GetData；物理表/视图预览由资源层 direct GetData 并本地合成只读权限；WorkflowDesigns 通过 design file API 读取配置；ProjectWorkspace/`createLowcodeProjectGateways()` 仍有 DataSpaceRuntime query/save 但缺少共享 DataView 编辑/取消/提交生命周期的调用链。布局文件读取则由正式只读 DataView resource owner 发起，属于内部适配，不算页面第二入口。`readRelationDependencyOptions()` 目前只有测试调用，列为潜在未接线能力，不算活动逃逸。
- **真实 SPA 状态：**认证后的 D99 蓝图树仍为 41 个页面；`appworks-tool-dev` 正式 NavHost 查询 0 行，未选项目、未切换和未写入。应用目录在 SPA 中能显示项目，但点击首个项目后旧应用列表路由报“无法确定系统页面”，经 SPA 导航重新打开后恢复；这说明还需单独核路由/项目切换后 owner 身份，不证明目录 DataView 已打通。证据为 `notes/evidence/project-blueprint/devsystem-project-switch-live-smoke-20261027.txt`。
- **动态重排后的下一步：**(1) 先从正式元数据/查询回执确认 `Base_AppSystemList` 的模型 ID、场景绑定、当前目录查询范围与权限投影，再决定平台目录是否能建立路由拥有的 DataView；(2) 分别核物理资源正式查询合同与工作流文件资源 DataView 身份，缺少服务合同就登记底座缺口，不造 adapter 假权限；(3) 按生产调用者清点 ProjectWorkspace gateway 是否仍承担业务读写，优先消除页面级重复状态和 raw gateway 写入口；(4) NavHost 关系编辑只有在正式写权限及真实读回合同已证实后才实施。每个切片仍需标准组件绑定 DataView、SPA 内关闭/重开或切换验收；不改 Java、不以自动化夹具替代服务结果。

### 2026-10-27 平台应用目录 DataView 切片审计

- 审计报告：`notes/evidence/data-space/app-catalog-dataview-20261027-report.md`。复核 `Base_AppSystemList` pagedata 绑定仅属于数据空间目录场景；平台路由的 direct GetData 仍无可证明等价的正式路由场景身份、租户/项目/认证 scope 与权限投影。`LOWCODE_APPLICATION_CATALOG_FORM_KEY` 不证明等于该模型所在 DataSet 的 scenarioId。`listApplications()` 仍为多调用者读取路径。`PageRuntime` 和组件 `dataViewKey` 能力存在，但不能补足该业务合同。结论：不可安全实施小切片，未改产品代码、未写测试、未运行验证；不以包装旧 API 伪装 DataView。解锁前置条件见报告。

### 2026-10-27 应用目录 DataView 路由 owner 复核
- **复核基线：**仓库 HEAD `4acf02a1fd42d856284037339c2e985214d92ebe`；产品源码未变化，基线仍为 `7d34c11e5a6017fbfc4ff9968840269caba1aa20`。只读复核，无产品改动。

- **源码补核与纠偏：**低价模型沿 `vue-pages.json`、两个目录页及 `PageRuntimePool` 复核：`Base_AppSystemList` 的正式模型绑定（`modelId=acb04903-043f-4c99-9a57-a8e9bc95ce72`）和 `default`/`catalogApps` 视图存在于 `data-space-catalog/pagedata.json`；这纠正“目录模型绑定未证明/缺失”的宽泛表述。此前报告实际指出的路由缺口仍成立：`/app-list`、`/apps` 的 `AppList.vue`/`PlatformApps.vue` 均为 Vue 页面注册项，没有通过 `PageRuntimePool` 创建运行时或绑定该 DataView，仍调用 `listApplications()` 的 direct GetData；隐藏 Metadata alias 也不能改变其 owner 身份。
- **身份和权限边界：**固定 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`（`7AB874097A1E8711A42FD845939A6E05`）在 live-navigation 中是“项目蓝图”导航/页面场景；对应 `project-blueprint/pagedata.json` 绑定 `Base_NavigationInfo` 等导航模型，没有 `Base_AppSystemList`。另一个正式 `Base_AppSystemList` 绑定及 `default`/`catalogApps` 视图在数据空间目录场景 `90A82E287930A234FEC3E687C94A93EA`。留存管理员只读记录中，该场景查询返回 total=1；固定FormKey的 direct GetData 在2026-10-06返回80行。这只是历史范围差异证据，不代表当前服务结果，但说明数据空间目录视图与全局应用目录不能直接视为等价；两者仍缺当前权限和租户投影验证。当前没有可安全直接迁移的路由 owner；不得把 `listApplications()` 包成假 DataView。
- **下一步裁定：**保留平台目录为当前首要待解切口，但前置条件是“确定各消费者正式场景身份与 owner/查询范围等价性”，不是寻找一个已存在的模型绑定。只读本地源码及留存证据，没有产品修改、自动化测试或新的服务查询/写入；证据见 `notes/evidence/data-space/app-catalog-dataview-20261027-report.md`、`live-navigation.json`、两份 pagedata、管理员只读历史 `d1a/lookup-feasibility.json`（2026-10-07，90A场景total=1）与 `live-catalog-read.json`（2026-10-06 direct API返回80行；均非当前 DataView/权限验收）。

### 2026-10-27 DevSystem/SPARK data 活动切片筛选

- **基线与范围：**从 clean HEAD `00cb3a116a5de4c0897015e1c90c2e1d5a43db5f`，按仍开放事项筛选有实际消费者、正式 DataSet/DataView 身份和权限/owner 合同的安全 TDD 切片。报告：`notes/evidence/project-blueprint/active-slice-20261027-report.md`。
- **筛选结果：**无新切片满足条件。NavHost 关系编辑仍缺正式行/字段权限、CRUD owner 与读回合同；平台目录、物理预览、工作流文件资源身份与权限未证实，按既定范围排除。通用蓝图 gateway 虽仍有 raw mutation 方法，但源码未发现生产调用者直接调用；DevSystem 当前正式写入 owner 是 `BlueprintWorkspaceDataView` 外部 session。headless PageDesign/ProjectPlanning 没有已确认生产执行入口，已有 fail-closed/不经 `ProjectWorkspace.saveAll` 测试覆盖边界。对这些项添拒绝包装或重复测试既无 RED，也不构成活跃链迁移。
- **改动与验收：**本轮只新增筛选报告和本台账记录；未改产品代码、未添加测试、未运行验证、未访问真实业务写接口；无密码读取或记录。后续待正式资源/权限/owner 合同或真实 gateway 生产调用链出现后再选择实现切片。

### 2026-10-27 ServerManagerment 旧路径身份诊断

- **检查对象：**旧节点 `BD30E16E34BC2393D9C520C9DF0AE8AA` / `/DataCenter/ServerManagerment.html`，对照参考页面、本仓正式页面 registry 与 system page owner 规则。详细证据见 `notes/evidence/project-blueprint/server-management-path-diagnosis-20261027.md`。
- **项目 scope 判定：**历史只读 SPA 记录将旧节点归于“数据资产管理” app `00BE6ED455CD4BD7B785C61A12A1E67D`。参考仓服务器管理页面在 Metadata 域；本仓 registry 对应 canonical 页面明确描述为“Metadata 项目”入口，已知 Metadata 正式服务器页 owner 是导航 ID `78C58A7FE34F2987267A1E8AF10B2990`，项目 `D99A1DCE9894698799101EFD70F8FC76`。参考页面业务语义相同，但未找到旧节点原始蓝图/路由配置证明其 target 对应该页面；当前 registry 也没有旧 URL alias。故不能证明一一对应，且已知 app scope 不一致。
- **处置：**停止产品改动，不新增 alias、RED 测试或 owner。Alias 会沿用 canonical owner，不能替换正式 navigationId、blueprintScenarioId 或项目身份。解锁需取得 00BE 节点的正式目标配置/部署回执并确认其场景与授权 scope。
- **边界：**仅查本地源码、参考页面和已有脱敏历史证据；未登录、未发起线上请求或业务写入，未读取或记录密码。没有测试或 ESLint/typecheck，因为无产品改动；无提交/推送。

### 2026-10-27 按最新源码与当前认证 SPA 动态调整后续计划

- **复核基线：**工作树 HEAD 与 `origin/codex/ai-data-entry` 均为 `81fd5c193df7d2d6e986f877b9babe28805eddc4`；按 `src`、`packages`、`config` 路径复核的最近产品代码提交为 `7d34c11e5a6017fbfc4ff9968840269caba1aa20`。本次无产品代码变更，只修订本唯一台账，不将旧阶段计划当作当前实施顺序。
- **当前 SPA 证据：**使用用户已授权测试会话进入 NewApp 的 D99A 元数据应用，通过正式应用导航打开数据空间管理。数据空间列表显示 `Total 1334`，第一页多条记录的所属应用显示“未解析应用”；打开正式 `Base_AppSystemList@catalogApps` 的所属应用选择器，其候选仅为“元数据管理”。未选候选、未编辑、未提交。该证据只描述当前正式数据空间目录视图，不表示全局应用目录总量或权限范围；也不与历史 direct API 的 80 行混算。
- **源码与消费者复核：**`/app-list`、`/apps` 及项目设置/运行时目录读取仍调用 `listApplications()` direct GetData，未绑定各自的路由 DataView。现有 `Base_AppSystemList` 正式 pagedata 绑定属于 `data-space-catalog` 场景；本轮 SPA 下拉的单应用范围进一步证明不能把该 DataView 直接借作全局目录。`LOWCODE_APPLICATION_CATALOG_FORM_KEY` 仍是项目蓝图场景身份，不能拿它补造目录 DataView 绑定。历史 2026-10-06 的 80 行仅作历史差异证据。
- **切片审计纠偏：**低价模型对活动旁路复查未发现可立即安全编码的闭环：物理表/视图预览仍由资源 executor 发 direct GetData 并合成只读字段权限，缺正式物理资源查询/授权合同；WorkflowDesigns 读取 `design.json`/`definition.json` 仍经 `listFiles/readTextFile`，没有已确认的 pagedata 文件资源 DataView 身份与授权，且蓝图 `ProjectToolResource` 只代表工具文件，不适用于工作流定义；通用 `ProjectWorkspace`/headless gateway 未确认有生产写调用者，DevSystem 现行蓝图保存已有 `BlueprintWorkspaceDataView` owner，不能再造无消费者适配层；布局文件则已由只读 DataView 发起、内部 owner 适配有专项测试，不列旁路。NavHost 关系在线仍为 0 行且编辑缺写权限/owner/readback 证据，继续只读。
- **动态计划裁定：**平台目录保留为首要业务逃逸点，但当前阶段从“迁移一个消费者”调整为“逐消费者确定正式目录场景身份、租户/项目/认证 scope、查询权限投影和 owner 生命周期；并核对是否存在可复用的全局目录资源合同”。拿到这些证据前，不实现包装 DataView、不借数据空间目录 view、不猜 FormKey/场景、不删 direct GetData。之后仅挑一个合同完整且生产可达的目录消费者，先写失败用例，再以正式 `scenarioId@Base_AppSystemList@viewId`/标准组件 DataView 完成读、scope 切换/旧结果隔离和 SPA 内关闭重开，并在同批删除其 direct GetData。若继续无可用服务合同，则本轮保持源码追踪与台账记录，不伪造实现切片。
- **验证与状态：**本次 SPA 为只读 smoke，没有业务写入；源码审计与 SPA 观察均不证明服务器支持目录 DataView。`git diff --check` 是本记录的文档门禁；未运行产品测试、typecheck、build（无产品源码变化）。唯一台账的当前复核表与下一步队列已据此同步；物理预览、WorkflowDesigns、NavHost、删除引用、AI 部署绑定及 B2 真实服务验收仍按各自合同缺口开放。总体整合目标继续 active。

### 2026-10-27 结构配置目录 AppId 级联现场缺陷修复

- **动态选片依据：**在认证 SPA 用正式导航 `FFDEF2AED3E19A38C0FCDDC748CF939B` 打开 JSON 数据页，现场先复现 `Target field "AppId" not found in view "Base_JsonData:default"`。正式 Base_JsonData 字段投影含 `rowid/name/updater/path`，不输出 `AppId`。源码定位到通用 `loadStructuredConfigCatalog` 为目录额外添加静态 AppId 表并级联至每个目录 DataView；`LowcodeApi.readRequestScope()` 已提供选中应用和身份 scope，DataSpaceRuntime 经统一查询 API 发送请求。故障属于额外本地级联形状假设，而非缺导航场景。
- **实施与边界：**删除该通用 loader 的静态 AppId 输入表和级联，并清理数据编码、Excel 导入、JSON、逻辑视图、PDF 识别、工作流定义六个调用方的无用参数。保留“需选中应用”检查及 token scope 变化守卫；请求仍由 DataSpaceRuntime/DataView 发出并带 SPARK 请求层 X-AppId。没有修改正式模型、pagedata 或 Java，没有线上写入。RED 原始输出及本次证据见 `notes/evidence/structured-config-json-catalog-appid-cascade-20261027.md`。
- **自动化复核：**实施者先以不含 AppId 的 JSON 正式模型投影得到 RED：`DataSet._assertCascadeShape → DataSet.addCascade → loadStructuredConfigCatalog` 抛出同一错误。主控独立复跑目录、JSON 页面、Excel 列表、PDF 列表测试 **4 files / 7 passed**，`pnpm run typecheck`、9 个改动文件 ESLint 和 `git diff --check` 通过。夹具断言 DataView 正常读出目录、请求头保留 X-AppId、查询描述不再附加 AppId 过滤。
- **真实 SPA 烟测：**修复热更新后，同一已认证 NewApp 会话的 JSON 数据页表格显示 `Total 11`；选择 `Base_DepartInfo.json` 后内容 DataView 读出 `$` 根对象及 5 个子字段。控制台无 error；只读查询与行选择，无保存/编辑。测试证明客户端请求保留应用 scope，不单独证明服务端跨应用隔离或完整权限结果；其他五个目录本批未做线上 smoke。
- **计划状态：**本缺陷切片完成；整体目标仍 active。通用结构配置 DataView 仍在 TS 动态装配、未归正式 pagedata，继续作为四文件配置驱动差距；所有数据游离 DataSet 的全量旁路清单、目录服务端权限/范围等价性以及物理预览、工作流文件、NavHost 关系等已登记缺口仍开放。下一步先扩大到其余五个目录的只读 SPA 核验，再按活动调用者和正式 scope 合同继续挑选切片；不以本次 JSON 成功宣称全局整合完成。

### 2026-10-27 结构配置目录剩余五页 SPA 只读烟测

- **真实 SPA 路由与结果：**同一已登录 NewApp/D99A SPA 标签按正式应用菜单切换。逻辑视图 `EB720370EF06A5A656838F87E0716D6B` 显示 `Total 16`；JSON `FFDEF2AED3E19A38C0FCDDC748CF939B` 显示 `Total 11`。之前未现场核验的五个目录中，数据编码 `A133D679691178F192D7E9DA06829506` 报 `_Base_CodeDesign`，数据工作流 `5E9676B1E38860B023921F48FB4370DE` 报 `Base_UserInfo`，Excel 导入 `36B01771C627B9BF5CD493DC75B996A1` 报 `_Base_ImportConfig`，PDF 识别 `A2D63AB2AAEF156E7727094A23AEA433` 报 `Base_UserInfo`，统一错误为“正式数据空间模型必须唯一且属于当前数据空间”。各页面错误不能单独证明模型缺失，须区分缺失、重复或所属空间不符。
- **SPA 与只读边界：**所有页面经同一 SPA 内应用菜单导航，无整页刷新；没有选行、编辑、保存或删除。当前浏览器控制台 `error` 日志为 0。证据快照见 `notes/evidence/structured-config-catalog-live-spa-20261027.md`。已完成此前待办的五目录烟测；数据编码已知缺口复现，另外三项正式模型身份/归属仍待逐项数据装配诊断。客户端 smoke 不证明服务端权限或跨应用隔离。
- **状态与后续：**结构化目录这批 UI 核验已收束，但四个模型加载失败不能以页面测试通过代替真实结果；下一步按各 Loader → `loadStructuredConfigCatalog` → DataSet 正式模型绑定/查询投影逐一查模型归属、名称唯一性与视图字段，并只经 SPARK data 验证。JSON/逻辑视图通过只表示目录读取成功，不代表设计读写或其它目录闭环完成。无产品/Java 改动、无业务数据写入，整体整合继续 active。

### 2026-10-27 结构化目录正式模型身份只读根因复核

- **取证方法：**用户授权的 NewApp/D99A 登录会话中，继续在同一个 SPA 标签通过已打开的目录工作区切换。只读取浏览器正式 DataView 请求/响应；全部请求为 `POST /api/DataOperation/GetData`，模型查询在 `Base_DataModel` 上按 `dataSetId = 当前页面 route 的正式场景 ID AND Name = loader 要求的模型名` 精确过滤，服务端包络 `Code=200, Message=操作成功`。未发送手工请求、未改变过滤或保存数据。
- **根因边界：**错误文案笼统；本次正式回包只证明当前 `dataSetId + Name` 授权查询结果为 0，loader 因没有可绑定的可见正式模型行而停止。查询结果不能证明底层物理记录不存在，也不能排除该行被数据权限过滤、名称/场景绑定目标不符合预期，或其它空间存在同名模型；因此尚不能定性为数据库模型缺失或重复。已有 1 行的项目可确认返回 rowid、归属与 MetaName 一致。参考页目录、批准映射及正式模型权限/来源仍须核对；在目标与可见模型合同未确认前不自动补模型、不改蓝图绑定、不放宽 loader 校验。
- **更新与下一步：**详细请求过滤、回包计数及调用源码链见 `notes/evidence/structured-config-catalog-live-spa-20261027.md`。四目录 smoke 已完成；下一步通过现有正式 DataView/模型目录只读核对各目标场景模型的可见性、数据权限和模型归属，并比对原生页面/蓝图场景绑定及批准的参考语义映射；查明后再判断应修正入口场景还是补建正式 DataTable 模型。无前端/Java/线上数据变更、无写操作；整体整合继续 active。

### 2026-10-27 Capability 能力体系生产使用核对

- **目录实施状态补充复核（更正）：**96 页页面级矩阵已存在于 `notes/plan-appworks-integration.md` 的“整页验收矩阵”，按阶段行核得 96 行；前一版证据误报“矩阵未找到”。矩阵含页面路径与阶段状态，但没有能力 ID 列。设计书 §2 表内能识别 41 个不同能力 ID，却声明总数为 44；G3/G5、S1/S6/S7 合行，D2/B2 合并多个子能力，尚不能明确定位额外 3 项，也没有逐页交叉映射。设计书引用的参考基线 `09937a5d6` 与当前 `master` `e87a0788d95a0c155d86dfae1ba06eeca1e408ca` 不同，后续参考核对必须冻结提交身份。现有分组状态为：D1/D2、B1/B2、C1-C4、H1-H3、A2、G2、I1/I3 等部分接通；A3/A4、G1、I2、O1/O2/O3/O5、W1-W5、S2-S5 缺失或未形成完整 SPA 闭环；G3/G5 及 G6 按批准范围不迁/后置。A1 应用目录和 A5 租户管理仍直调 `lowcodeApi.platform`，是必须纳入唯一 SPARK data 通道清理的明确旁路。细项与源码路径见 `notes/evidence/capability-system-usage-audit-20261027.md`。此分组不是线上全量验收，也不声称已完成逐页能力归属或 44 项业务能力全量核验。后续在现有矩阵中查清 3 项差额的来源并补齐 96→能力 ID 映射，再按能力身份、输入输出、DataView、权限、owner、回执和异常选最小切片；无产品变更、测试或线上业务写入。

- **概念区分：**本仓 `spark-utils` 的 `CapabilityContext` / `sparkProvide` / `sparkConsume` 是活跃的运行时依赖传递机制；`ProjectBlueprint.capability.name/description` 是蓝图业务名称与策划需求元数据；导航 `/capability-demo` 才是一个固定数据和模拟 API 的演示页。后者不代表前两者均未使用。
- **生产消费者证据：**`App.vue` 提供 `PAGE_RUNTIME_SERVICES`、`MODULE_CONTEXT`；`SparkPageRenderer` 和应用系统页提供 `PAGE_RUNTIME` 等运行对象；标准 `RendererTable` 通过 `dataViewKey` 消费 PAGE_RUNTIME 并把 DataView/row 经 `DATA_SOURCE/DATA_ROW` 向字段组件传递；`usePermission` 消费权限呈现上下文并读取 DataView `fieldAccess`/行操作状态。DevSystem、数据空间页、字典 AI 录入等也使用这些能力键。CapabilityContext 负责传引用，不负责读写、鉴权或计算权限。
- **演示页差距：**`src/views/app/CapabilityDemo.vue` 不调用 `sparkProvide/sparkConsume`，计数写死、数据保存在本地数组，API 成功由 timeout 模拟、导航只改提示文字；它不能作为真实 capability 生产闭环验收。详细路径与调用点见 `notes/evidence/capability-system-usage-audit-20261027.md`。
- **计划裁定（范围纠偏）：**本审计确认 `CapabilityContext` 作为运行时依赖传递机制被生产代码使用；参考仓 A2 `ApplicationFunMan` 的业务能力字段 `name/description/code/ownerId/deliveryStatus` 已映射到当前蓝图 DataView 工作区，由标准保存链提交，故不是完全未使用；参考页直连专用 API 的保存方式不迁入。本仓蓝图 `capability` 仍是元数据，`requiredCapabilities` 是策划/Agent 所需动作名；`CapabilityDemo.vue` 是模拟页。另有已批准设计书将 96 个参考页归并为 44 项业务能力，并提出按节点 kind 提供类型化命令与统一执行治理，但设计文档不是当前完成证据；现源码尚未发现对应的统一业务 mutation executor。故准确状态是“业务能力目标目录已策划，运行时 DI、蓝图元数据和部分策划动作有消费者，能力目录到各 SPA/DataView 业务执行闭环尚未逐项核清”，不能说能力目标已实现或本仓完全没有能力体系。继续复用 `PageRuntime → dataViewKey → DataSource/DataRow → DataView.fieldAccess`；蓝图 capability 元数据不作授权键；不在 DI 能力容器上另造数据网关或权限算法。下一步以 44 项批准目录为对照、以当前源码为事实，逐项核身份、输入输出、SPARK data 绑定、授权、执行、回执和异常，再动态选切片。此次只读，无产品代码变更、测试或线上业务写入。整体整合继续 active。

- **A2 最小接线实施：**`NodeBasicInfo.vue` 的能力名称/描述改由标准 `RendererForm`、`FieldText`、`FieldTextarea` 绑定完整键 `7AB874097A1E8711A42FD845939A6E05@Base_NavigationInfo@default` 和正式字段 `name/memo`；编辑写入原 DataView overlay，字段事件只标记既有蓝图 dirty/save 生命周期，`conType` 未改。没有增加状态、owner、查询或保存入口。相关 ClassModel 属性/指南已存在，未修改公开声明，故未重生成产物。
- **TDD 与自动复核：**原始 RED 保存在 `notes/evidence/devsystem-capability-fields-RED.txt`；失败点为改前页面没有渲染标准 RendererForm。主控复跑 `pnpm exec vitest run tests/ui/renderer/renderer-form-detail.test.ts`：25/25 通过；`pnpm exec eslint src/views/app/dev-system/components/NodeBasicInfo.vue tests/ui/renderer/renderer-form-detail.test.ts`、`pnpm run typecheck`、`pnpm run build` 均退出 0。完整 `pnpm run verify:rules` 的架构、依赖、页面配置、AI 代码、文档、ClassModel、工作流、lowcode contract、类型 parity 和目录检查通过；末尾 `verify:page-thin` 因既有 `src/platform-adapters/resources/structured-config/structured-config-catalog.ts` 静态复制逻辑减少、要求收紧 `tools/page-thin-baseline.json` 而失败。该无关基线没有混入本批。
- **真实 SPA 烟测状态：**当前 IAB 只显示未认证的本地平台首页；按 computer-use 禁止自动化认证的约束，本轮未进入工作台，也未改正式业务行。因此本批只证明自动化 DataView/权限夹具及工程构建，不声明线上字段渲染、权限响应或保存回读已通过。后续应在用户已认证会话中只读确认字段出现及绑定；要验证正式保存/回读须另选安全测试节点并保留真实回执。
- **后续队列与状态：**A2 元数据字段的标准 DataView 组件接线已实现并通过自动化/构建；A2 受限业务命令执行器、业务能力目录到 SPA/DataView/授权/owner/回执的逐项映射，以及 96 页至能力 ID 的交叉索引（含 44 声称与 41 可辨识 ID 的差额）仍未完成。动态下一步仍是补齐现有矩阵映射与差额来源，再按合同选最小闭环；A1/A5 direct API 等旁路继续登记并逐项取证。总体整合继续 active，无 Java 或线上业务数据写入。

### 2026-10-27 业务能力目录到页面矩阵交叉映射

- **矩阵更新：**在现有 `notes/plan-appworks-integration.md` 96 页矩阵新增“能力归属（审核候选）”列，按冻结参考提交 `09937a5d6` 的页面/消费者语义映射已列 ID；96/96 行有映射或明确未决。复核脚本对照 HEAD 确认原10列逐行逐字不变、96行不增不减、新增列均非空且共11列。`verify:docs` 与 `git diff --check` 通过。
- **明确未决：**第151行 `data-set-auth-page.vue` 是独立数据空间权限域，已批准能力目录没有明确 ID，故标未映射；第211行角色授权页为 G2 主域并嵌入第151行。O4人员/部门选择器标为跨页候选，S6/S7标平台壳能力，不强行分派到单页。目录表只有38行，拆开显式合并 ID 后辨识41项；缺少的3项仍无来源，不补造ID。该列只表示语义归属，不代表本仓实现完成。
- **A2 字段动态选片：**审计确认五字段 wire 映射为 `name→name`、`description→memo`、`code→funCode`、`ownerId→personCharge`、`deliveryStatus→status`。name/memo已接入标准字段；personCharge/status已有估算/交付面板消费，不重复搬动。funCode尚无DevSystem手工入口，但历史保存证据中该正式字段 `output=false`；当前未认证 SPA 无法确认其现行视图投影和字段权限，因此本轮不添加只会空值/拒绝保存的控件。下一安全步骤是在已认证 SPA 经正式 DataView只读核该列输出/读写权和实际值，再决定是否以FieldText接同一 owner。
- **状态：**此次仅修改计划矩阵与唯一台账，无产品代码、线上业务数据或Java变更。96→能力映射候选已补；3项目录差额、数据空间权限能力身份、跨页能力消费者精确归属、A2 `funCode` 当前正式输出/授权仍待核。整体目标继续 active。

### 2026-10-27 活跃 DataView 旁路与数据资源边界盘点

- **确认的普通数据旁路：**`AppList.vue`、`PlatformApps.vue`、`project-settings.ts` 及 `lowcode-runtime.ts` 调用 `lowcodeApi.platform.listApplications()`；其底层在 `lowcode-platform-api.ts` 以固定 FormKey 直接 `GetData(Base_AppSystemList)`，未经 DataSet/DataView。现有 `Base_AppSystemList@catalogApps` 绑定数据空间目录场景并有单应用范围，不能等价替代全局应用目录；在正式全局场景、租户范围和权限投影确认前不做包装/替换。`PlatformTenantManagement.vue` 当前以登录会话字段形成只读本地展示，保存入口拒绝写入，故不是已证实的租户 CRUD 旁路。
- **更高优先级的 A2 双入口：**`lowcode-runtime.ts` 的应用导航装配、蓝图列表和蓝图工具 create/update/delete/move 调用 `LowcodeProjectBlueprintApi`；该 API 自己经 `DataSpaceRuntimeApi.query/save` 处理 `Base_NavigationInfo`，不是 DataView。DevSystem 另有 `BlueprintWorkspaceDataView` 承载相同场景记录的权限、编辑、取消、保存和回读，形成两个业务所有权路径。需先逐个判断 headless 工具/启动导航/DevSystem 消费者是否拥有可复用的真实 PageRuntime/DataSet；不可把一个仅属页面的 DataView owner 套给应用启动或无页面上下文的调用。
- **其他路径分类：**`CacheManager.vue` 的 `getCacheStats()` 是两类服务端缓存计数命令，由页面直接调用平台 API；可作为命令型 DataView 候选，但当前页面没有已确认的正式 pagedata/PageRuntime 绑定，须先补足页面身份和命令资源合同。`workflow-designs.ts` 对 Agent 工作流文件直接列举/读取，当前写路径明确拒绝；它是文件资源且不是本仓 BPM 数据，需先定义资源身份与授权。pagedata 文件由 `scenarioViews` owner 读取后装配 DataSet，DevSystem 页面工具文件也已由 `PageToolFilesDataView` 封装；这些属于配置/文件资源适配内部，不因含 `readTextFile` 被误判为业务行第二查询链。
- **A2 宿主生命周期复核：**应用启动导航由 `main.ts` 调 `readLowcodeRuntimeNavigation()`；显式切换应用后先取应用目录和导航 root，再并行读 `Base_NavigationInfo` 记录与独立 `GetNavigationMenus` 授权结果。ProjectWorkspace 的 create/update/delete/move gateway 由 PageDesign 与项目策划 headless 宿主使用；这些调用没有 Vue 页面，可能跨 UI 挂载边界。DevSystem `BlueprintWorkspaceDataView` 有严格活动租约、单项目身份和认证 scope，仅属于当前工作台 DataSet，不能直接借给启动导航或 headless gateway；把它做全局单例会混淆项目/租户/生命周期。`GetNavigationMenus` 是授权结果接口，保留独立语义，不能用普通 DataView 行代替。
- **结论及下一步：**本轮只读源码追踪，无线上查询/保存或业务数据变更。A2 `LowcodeProjectBlueprintApi` 是确切的 DataSpaceRuntime.query/save 直通路径，且与 DevSystem DataView 并存；当前没有覆盖启动导航与 headless 消费者的既有 DataView owner，所以暂不能安全删除或直接复用页面 owner。后续必须在一个正式应用 DataSet 生命周期中探索能否将完整 A2 owner 迁到公共 lowcode resource 层，保持项目/认证 scope、权限、DataView 取消/未知回执/读回和 headless 销毁合同；不可在末端再包一层直接API，也不可把授权 GET 合并成业务数据读取。应用目录全局 scope仍缺合同；文件/缓存命令按资源语义独立处理。整体整合继续 active。

### 2026-10-27 能力体系“是否闲置”补充复核

- **复核结论：**若指 `CapabilityContext/sparkProvide/sparkConsume`，不是闲置：其生产链在标准组件宿主中传递 `PAGE_RUNTIME`、`DATA_SOURCE/DataRow` 等引用；它负责上下文注入，不承担 SPARK data 查询、授权或保存。若指业务能力目录到 SPA 执行，用户的疑问成立：已有批准目录/映射，但尚无证据表明各项都落实到正式 DataView 与业务命令闭环。
- **新增证据：**`ProjectBlueprint.requiredCapabilities` 有真实 AI 消费者：策划失败反馈携带缺失动作名，`class-model-agent-adapter` 将其映射为 ClassModel `api.actions` 的 `model_action_guide({ kind, actionName })` 知识检索建议。此机制帮助模型读取动作契约，止于知识恢复；它不执行命令、不授予数据权限，也不代替 DataView 提交。
- **范围裁定：**蓝图 `capability` 是节点需求/交付元数据；AI `requiredCapabilities` 是动作契约恢复标签；Spark `CapabilityContext` 是运行时依赖注入。三者不能互相替代或被统一包装成业务能力执行器。详见 `notes/evidence/capability-system-usage-audit-20261027.md`。后续仍按能力身份、输入输出、正式 DataView、权限、owner、回执和失败状态逐项检查，并优先修复确有业务入口的 SPA 数据旁路。此次为源码只读和文档更新，无产品代码、Java、SPA 登录写入或测试。

### 2026-10-28 DevSystem 能力字段真实 SPA 复核

- **SPA 目标与范围：**在本地 `127.0.0.1:5273` 以用户授权的测试会话进入 `NewApp/D99A1DCE9894698799101EFD70F8FC76` 的 DevSystem，选中当前导航节点 `78C58A7FE34F2987267A1E8AF10B2990`（服务器管理），再切换到另一个节点交叉观察。只切换工作台标签和所选行；没有编辑、保存或发起业务写入。
- **运行表现：**“基本信息”面板显示节点 ID、能力名称、功能描述、业务种类标签，但能力名称与功能描述没有输入框或文本区。只读 DOM 计数确认 `#pane-basic` 有 2 个 input（仅节点 ID 和业务种类）、0 个 textarea；字段能力权限读取已通过 `state.blueprintNodeFieldAccess(name/memo).read` 条件，否则外层字段标签不会出现。切到“导航属性”后，菜单标题等标准编辑控件正常显示，说明问题集中在标准 `RendererForm + FieldText/FieldTextarea` 绑定路径。当前不能据此推断正式数据没有 `name/memo`，也没有保存变更验证其持久化。
- **源码与自动化复核：**`NodeBasicInfo.vue` 已用 `buildDataViewKey(Base_NavigationInfo, default, LOWCODE_APPLICATION_CATALOG_FORM_KEY)`，外层 `RendererForm` 和字段组件均传完整键及 `currentRow`/字段身份；`BlueprintWorkspace.vue` 向该工作区提供正式蓝图 `PageRuntime`，`BlueprintWorkspaceDataView` 查询时设置 DataView 当前行，并基于正式 `fieldAccess` 做字段读写预检。补强 `tests/ui/renderer/renderer-form-detail.test.ts` 的绑定夹具，使它具有正式 `modelBinding`、同一完整键、已查询行和 currentRow，并断言真实文本控件的值；这验证了完整标准绑定在该夹具下正常，但**没有复现现场缺控件**，不得当作现场根因已解释。主控复跑测试 **25/25**、该文件 ESLint、`pnpm run typecheck`、`git diff --check` 均通过。因此先前“已映射 DataView”只证明源码接线，不足以证明现场标准字段组件消费到了同一实例的当前行/权限/值；此项 SPA 验收仍为**未通过，根因待定位**。
- **能力体系裁定补充：**`CapabilityContext` 底层 DI 不是闲置，但业务能力目标清单也不等同于现成执行器。A2 的能力名称/描述属于蓝图需求元数据，不是命令能力；其绑定故障不应以添加 CapabilityContext 服务或第二份草稿/保存逻辑绕过。优先在现有标准组件绑定链内查明字段上下文为何未渲染，并以失败用例、同一 `PageRuntime/DataView` 读值与字段权限、编辑 overlay 写回、取消/保存回读和真实 SPA 重开验收闭环。
- **门禁/状态：**本次无产品代码、Java 或正式业务数据改动；加强了组件测试夹具。目标 SPA 字段控件未验收，实际编辑/取消/保存读回未做。总体整合继续 active；A2 能力字段运行验收未完成。下一步需要从该真实 DevSystem 页面继续定位 `RendererForm` 当前行或权限上下文丢失的触发条件，再进入针对性修复和正式读回。

### 2026-10-28 删除未使用的 ProjectWorkspace 第二写入入口

- **源码审计与删减范围：**低价模型先按仓内调用点检索，主控复核确认 `ProjectWorkspace` 的蓝图新增/删除/移动/保存、`saveAll` 及旧 `savePageFile`/批量文件写入包装没有被生产调用；当前 DevSystem 蓝图修改由 `BlueprintWorkspaceDataView` 负责，页面工具文件由 `PageToolFiles` DataView 提交。删除旧 gateway 写方法和 `ProjectWorkspace` 写逻辑/guard 暴露，防止未来把未治理 owner 当成第二数据通道。保留 `savePageFileChange`，因为它只由 `ProjectToolResource` executor 在 `DataSet.saveChanges` 内部调用，属于资源存储适配；保留文件版本列表、创建、恢复现有能力，不新增版本删除。
- **读取边界：**本批没有移除 `ProjectWorkspace.loadBlueprint`/`loadRoot`，也没有移除 `ProjectReferenceClient.loadProjectBlueprint` 的跨项目页面引用投影读取；它们仍能到 raw blueprint read。其真实 production consumer、DataSpace/PageRuntime 身份及 scope/权限投影需要独立核实，列为开放旁路；不能因为已删未调用写方法就称蓝图读取全域已统一。SPA 只读的应用目录画面不构成本批真实蓝图/权限烟测。
- **TDD、派生产物与验证：**先运行并保存 RED 证据 历史证据「project-workspace-blueprint-owner-red.txt」— 路径 `evidence/project-workspace-blueprint-owner-red.txt`（当前仓库未保留） 和 历史证据「project-workspace-page-file-owner-red.txt」— 路径 `evidence/project-workspace-page-file-owner-red.txt`（当前仓库未保留），随后删除目标入口并调整历史测试，使其断言不再暴露未治理写 API，同时保留 DataView 保存行为。正式 `generate:class-model-surface` 与 `generate:lowcode-contracts` 刷新派生产物；12 个受影响测试文件合计 444/444 通过。typecheck、目标 ESLint、完整 `verify:rules`、production build、`verify:docs` 与 `git diff --check` 通过。完整规则扫描的既存 AI model spec 提示为 2 warnings / 1 info；build 有现存 CodeMirror dynamic-import 警告。
- **正式数据与下一步：**没有修改 Java，没有通过设计器写数据空间，没有对正式业务模型/记录执行读写；用户允许经数据空间设计补齐定义，待选定具体消费者并确认资源身份、scope、权限和 executor 合同后使用该设计链补齐，再迁移查询/写入并核对实际回执。代码、正式生成物、RED 证据和台账已提交并推送 `62a87e2a7`；整体 SPARK data 唯一通道整合保持 active。

### 2026-10-27 A2 启动导航业务行接入 SPARK DataView

- **实施范围：**将 `BlueprintWorkspaceDataView` 从 DevSystem 页面目录迁至现有 `src/services/project/` 项目服务目录；更新其生产代码与测试导入。`readLowcodeRuntimeNavigation` 不再直接调用 `lowcodeApi.blueprint.readRecords`：它在当前认证执行应用 `X-AppId` 下加载正式应用目录场景 `PageRuntime/DataSet`，通过同一 `Base_NavigationInfo.default` DataView owner 按目标应用 `SysId` 查询并投影记录。跨应用切换仍只改变该 DataView 的目标行过滤，不伪造请求应用身份；授权导航结果仍独立调用 `readNavigationAuthorization`，不把授权接口伪装成普通数据查询。
- **生命周期与隔离：**导航读取捕获 scope token / `X-AppId` 并在异步边界复核；DataView 查询与授权请求均 settle 后才释放 owner 和临时 `PageRuntime`。增加目标应用过滤、授权独立、查询延迟、授权失败和执行 scope 变化后的释放/拒绝用例。
- **复核与自动化：**低价实施者冻结后，主控复跑 `tests/runtime/auth-nav/lowcode-runtime-navigation.test.ts` 为 **35/35** 通过；受影响路径 ESLint、`pnpm run typecheck`、`pnpm run build` 均退出 0。独立只读复核未发现具体缺陷。`verify:rules` 发现资源目录新增 child 不符合 10/10 目录基线、以及 owner 移入 `src/platform-adapters` 后触发 3 个 page-thin 命令状态扫描；因此 owner 最终归入现有 `src/services/project` 服务目录，不新增目录、不改放宽基线。该套规则的末项还发现旧 `structured-config-catalog.ts static-copy` 基线高于当前源码；已通过仓内正式 `node tools/verify-page-thin.mjs --update` 只收紧生成该基线，随后 `verify-page-thin` 通过。`tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` 复跑为 **41 通过、4 失败、2 个异步错误**：失败集中在 `NodeBasicInfo` 测试未提供显式绑定所需 `PageRuntime`（`PAGE_RUNTIME_MISSING`），以及取消后 overlay 空值预期不符和 Vue 卸载期间的异步错误。筛选结果摘要见 `notes/evidence/navigation-blueprint-workspace-primary-review.md`。基线对照因临时 worktree 缺包且依赖安装会触碰共享 `node_modules` 而停止，故没有证据把这些失败归类为基线或本次回归，需单独修复/确认。
- **烟测边界：**本地 SPA 当前仍在未认证首页。用户已提供授权测试账号，但 computer-use 技能禁止自动化填写认证表单，当前没有用户已认证会话可复用；本批未保存或改动正式业务数据，也未声明真实 SPA 烟测通过。无需改 Java；不触及应用目录全局读取或蓝图 headless 写命令旁路。
- **门禁复跑补充：**最终 owner 位于 `src/services/project/blueprint-workspace-dataview.ts`，没有新增 `src/platform-adapters/resources` 目录或 page-thin 违规。旧 `structured-config-catalog.ts static-copy` 基线已由正式 `node tools/verify-page-thin.mjs --update` 只收紧；最终 `pnpm run verify:rules` 全项通过，包括 AI 代码规则 1400 文件、低代码契约 611 endpoints/210 consumers、Spark AI 49 tests、目录限制和 page-thin。此前已完成 `typecheck` 与 `build`。
- **状态与下一步：**启动导航业务行现在有正式 DataView 读取路径；A2 的 DevSystem 写命令与 headless gateway 仍需判断并收敛到同一 DataView 提交生命周期，A1/A5 及其它资源旁路仍按能力矩阵分片。先处理/确认上述工作区红测，再在已认证 SPA 核对启动导航及应用切换的请求身份、目标过滤与无整页刷新；总体整合继续 active。本切片已提交并推送：`b07265d8a`（`origin/codex/ai-data-entry`）。

### 2026-10-27 A2 工作区宿主红测复核

- **失败根因与修正：**`blueprint-workspace-delivery.test.ts` 中取消按钮未生效不是生产路径缺陷：测试 fake 的 `markBlueprintDirty` 未递增 dirty 状态依赖的 revision，导致保存/取消控件保持 disabled。夹具现按 DevState 语义递增 revision，并恢复严格 enabled 断言；取消后 DataView overlay 确认清空。
- **测试宿主合同：**`NodeBasicInfo` 相关夹具现通过 `useSparkComponent().sparkProvide(PAGE_RUNTIME, runtime)` 提供已加载 PageRuntime，符合标准组件上下文消费；每个临时 runtime 在 `finally` 清理。选择清空/恢复用例改为 `nextTick` 驱动 Vue watcher，不再依赖固定 `setTimeout(0)`。
- **验证状态：**定向取消与 selection reset 用例通过；`tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts` **45/45** 通过，ESLint 与 `pnpm run typecheck` 均退出 0。改动仅为测试夹具；没有生产代码、Java、正式服务查询或写入。独立低价只读复核确认 revision 与 PAGE_RUNTIME 修复的因果关系，并提出的 runtime 泄漏与计时器风险已修正。
- **当前阻塞/队列：**本地 SPA 标签仍无已认证会话，未执行真实导航/项目切换烟测。下一源码切片仍以 A2 `createLowcodeProjectGateways()` 的 raw DataSpaceRuntime 查询/写命令为候选；实施前必须逐消费者核清 PageRuntime/DataSet owner、DataView 权限/取消/未知回执/读回及生命周期，不用 DevSystem 页面 owner 覆盖 headless 调用，也不把直接 API 包装成 DataView。总体整合继续 active。

### 2026-10-28 “owner”职责与 SPARK data 唯一通道边界复审

- **架构裁决：**“删除全部 owner”按数据职责解释：删除业务层独立的查询、行草稿/权限镜像、取消/暂存/保存、回执和恢复数据生命周期；页面及业务命令统一操作本次 PageRuntime 中绑定的 DataSet/DataView，由 DataView 提供行与字段权限/编辑状态、DataSet 提交。不能仅按 `owner` 类名删除领域命令校验、运行时租约，或资源存储适配；它们不得成为页面的第二数据 API。
- **源码职责分组（历史判断，owner 清除纠偏后已收窄）：**`BlueprintWorkspaceDataView` 已绑定正式 `Base_NavigationInfo.default` DataView 并经 `DataSet.saveChanges` 保存，但仍维护项目树投影、领域前置校验、命令回执/回读状态及私有选中行；删除整个类会损失蓝图语义，后续应逐项把通用行/编辑/保存真源收回 DataView/DataSet，把树规则留为调用这些 API 的领域命令。`LowcodeDataSpaceCatalog` 的查询、编辑覆盖、取消与提交已由其 DataView/DataSet 承接，类中目录选择与业务身份协调不因命名删除。此处将 `PageToolFilesDataView` 作为资源适配边界的历史判断已不再成立：文件资源通用适配由 spark-data 承担，PageTool 专属命令保留窄领域编排；见 2026-10-29 本切片记录。
- **已确认旁路与迁移前置：**`createLowcodeProjectGateways()` 中蓝图 CRUD 仍通过 Lowcode API/DataSpaceRuntime 直写，与 DevSystem DataView 链并存；物理预览仍直接 `GetData` 并在前端投影结果；全局应用目录仍调用 `listApplications()`。这些是真正需要收敛的候选，但分别缺实际生产消费者/页面生命周期、物理资源正式身份与查询权限、全局目录场景/范围/权限等合同，不能把末端包一层 DataSet 当作统一，也不能现在删除整个 gateway 或预览功能。既有 2026-10-27 A2 调用链与平台目录记录继续有效。
- **本批代码切片：**修复 DevSystem 蓝图字段组件过早挂载的生命周期缺口：每次节点加载先撤销旧 `PAGE_RUNTIME`（包括清空选择），当前 revision 的 DataView 加载失败也撤销运行时；只有同一项目/节点的 PageRuntime 与 Blueprint DataView 行加载完成、完整场景 DataSet 和 `currentRow(rowid, SysId)` 身份一致，再挂载标准字段/视图子树。旧异步 revision 不得清理新 runtime。删除 `BlueprintWorkspaceDataView` 私有 `#row` 镜像，让 `DataView.currentRow` 成为唯一选中行真源；`#nodeId` 只保留为领域命令的当前目标身份。该切片不新增查询或保存通道，不放宽字段权限守卫。
- **复核结果与现场边界：**主控独立运行 `blueprint-workspace-delivery.test.ts` **49/49**、`renderer-form-detail.test.ts` **25/25**、`pnpm run typecheck`、改动文件 ESLint、`pnpm run verify:rules`、`pnpm run build` 与 `git diff --check` 均通过；规则扫描保留既有 AI model spec 2 warnings / 1 info。定向用例覆盖延迟挂载、节点切换、清空选择、当前节点加载失败、回读后 `owner.row === view.currentRow` 身份。早期 gate 测试曾因 Vue 合法重复挂载断言失败、typecheck 曾报模板可空类型错误，现已修正并复跑通过。当前新开的 `127.0.0.1:5273` 标签重定向到公开首页并显示“登录”；本轮未能复用已认证 SPA，因此字段控件现场恢复、实际编辑/取消/保存读回仍未验收；没有线上业务写入、Java 改动或部署。
- **交付与后续队列：**本切片与台账已提交并推送：`a98ee2440cdb6eeea59f8d48d5330c67db7de2a4`。将“薄领域编排 vs 重复数据生命周期”作为全仓 owner 审计口径，按资源×生产消费者×操作×DataSet/DataView身份×权限×提交/回读建立迁移矩阵。优先只迁移存在真实消费者且合同完整的第二条业务数据通道，并在同切片删除旧入口；缺合同资源只登记差距。真实 DevSystem SPA 字段显示、编辑与保存读回尚未验收；总体整合继续 active。

### 2026-10-28 SPARK data 唯一通道续审

- **pagedata 链路复核：**`ScenarioDefinitionResource.executeQuery(view, params)` 将 pagedata 定义投影进正式 DataView 查询结果；其保存适配接收 DataSet 捕获的新增/修改/删除，执行原查询上下文、基线、字段授权及定义校验，再写回场景文件并返回原 DataView receipts。`LowcodeDataSpaceViewDesign` 对 `ScenarioViewFile` 的引用用于读取投影和订阅变化，没有直接 `setText()` 写入。当前生产定义编辑不是页面直调文件 owner 的第二保存链。
- **owner 删除边界落地：**`ProjectWorkspace` / `ScenarioViewFile` 内仍有 pagedata 文本基线、冲突、持久化及读回逻辑，但源码调用链表明它们服务文件资源适配与 DataSet 运行时装配；按类名删除会丢失资源存储和装配能力。仍可继续审查并收窄其公共暴露，前提是先核定 PageDesign/headless 消费者；不得破坏性删除。
- **当前实施候选与合同缺口：**活动 `listApplications()` 调用仍是确定的业务数据旁路。已有数据空间目录 `Base_AppSystemList@catalogApps` 的正式绑定不能证明等价全局/租户应用目录：真实 SPA 只读该视图曾仅返回“元数据管理”，并且全局目录调用缺专属场景身份、租户范围查询条件及可对照的服务端行/字段授权投影。当前不得包装直调 API 或借用该目录视图。下一切片先确认/形成正式目录 DataSet 资源合同，再选真实消费者迁移并同批删除旧入口。
- **本轮状态：**低价模型只读交叉复核与主控源码复查一致；无产品代码、Java、测试数据或服务写入。本轮工作树此前干净；总体整合保持 active，未宣称全仓统一完成。

### 2026-10-28 Agent Workflow 文件数据游离复核

- **活动生产调用：**`config/navigation/vue-pages.json` 注册静态 `/workflow-designs` Agent Workflow 设计页。`src/views/app/WorkflowDesigns.vue` 在进入时调用 `listWorkflowDesigns()` 并按 ID 读取 `design.json` / `definition.json`；`src/services/ai/agent-workflow-bindings.ts` 还调用 `readWorkflowDefinition()` 加载 PageDesign 与 ProjectPlanning 的 AI workflow definition。服务 `src/services/workflow-designs.ts` 经 `lowcodeApi.design.listFiles/readTextFile` 直接访问 `${currentApplicationId}/workflow-designs/<workflowId>/...`，当前没有 DataSet/DataView。
- **语义隔离：**此 Agent Workflow JSON 与 `/features/data-platform/structured-config/workflow-definition` 下 `_Base_DataWorkFlow` 数据工作流不是同一种资源，不能借用其目录或编辑 DataView 代替。旧页创建、保存、删除接口目前 fail closed；本次只记录读取旁路，不扩展写入。
- **迁移前置与下一步：**`vue-pages.json` 只声明 `/workflow-designs` 组件，不直接声明场景 ID；动态系统页路由会从唯一匹配的导航节点注入 `blueprintScenarioId`（`SystemPageIdentityResolver`）。因此须核实该路径实际导航节点是否存在、是否唯一并绑定正式场景，不能按应用 ID 或 URL 猜 DataSet 身份。还需确认按当前应用隔离的文件资源标识、目录及内容读取权限、DataView 查询上下文和运行时 AI 激活如何复用正式 DataSet；随后迁移编辑页与 AI 激活读取并删除旧直读入口。未证明这些合同前不加 DataView 包装层、不移除现有读取功能。
- **本轮状态：**低价模型只读交叉审计、主控核对路由注册/服务调用一致；无代码、Java、SPA 或线上数据改动。总体整合保持 active。

### 2026-10-28 DataSet 唯一业务入口续审

- **架构边界确认：**目标是业务页面、领域调用方都只通过绑定的 `DataSet/DataTable/DataView` 查询和提交；owner 不再承载第二套业务查询、编辑、取消、暂存或保存生命周期。存储适配仍须在 DataView 的资源执行器内部完成，不能按类名物理删除底层文件/数据库 IO，否则会破坏正式资源持久化。把旧 API 原样包一层 DataView 也不算迁移。
- **Agent Workflow 文件候选：**`workflow-designs.ts` 的目录与文档读取仍直调 `listFiles/readTextFile`，AI 激活也调用同一服务读取 definition。`spark-data` 支持 `resourceType: file` 及 DataView executor 注入，现有 staged file view 与命令 view 可作能力参考；但本资源尚无正式 file owner、应用+workflow+文档类型的稳定资源身份、正式 route/PageRuntime 场景绑定和可核验授权合同。现有 workflow 写接口 fail closed；只读迁移不能假称已形成写入闭环。下一步须先确立资源/场景身份和授权合同，再将页面与 AI activation 都改由同一正式 DataView 消费，并删除 `workflow-designs.ts` 中直接文件读取入口；不借用 `_Base_DataWorkFlow`。
- **路由身份补证：**`withShellSystemTools()` 对静态注册页生成 `appworks-tool-workflow-designs` 一类 system-page item，只带 path/title/icon，不带 `blueprintScenarioId`；只有真实业务导航记录能提供正式场景。当前不能以静态 Vue 页注册、工具节点 ID、当前应用 ID或文件路径代替 DataSet 场景身份。当前桌面没有打开的 SPA 标签，因此 live 导航中是否另有同路径正式业务节点尚未核实。
- **本轮现场复核：**重新检查 CUA 浏览器仍无标签；新建本地 `127.0.0.1:5273` IAB 标签在 webview attach 阶段超时，随后状态复查仍为空。尚未取得 live 导航身份或正式查询证据，不做真实 SPA 烟测声明；本轮也未自动填写认证表单。
- **平台应用目录候选：**低价模型独立复核并由主控核对了 `listApplications()` 的 5 个生产调用点。现有 `Base_AppSystemList@catalogApps` 属于数据空间目录场景，不是 `/app-list`、`/apps` 或项目运行时目录 owner；固定蓝图 FormKey 也不是该目录 DataView 身份。各消费者的租户/项目过滤与正式查询权限投影没有等价证据，当前无安全切片可迁移并同批删除直调。
- **全仓下一切片筛选：**低价模型按活动消费者复核后，Agent Workflow 文件、全局应用目录、物理表/视图预览仍是优先候选，但三者分别缺资源身份/权限读合同、目录 scope/权限投影、物理资源正式身份/授权查询合同；没有找到能在同一代码切片真实迁入 DataView 并删除旧直调的已闭环消费者。pagedata DataView 读取链和没有生产调用点的 relation options 不列作旁路。
- **本轮状态：**工作树起始时干净，HEAD 与 `origin/codex/ai-data-entry` 同为 `9e350efad40e237cdefdde00753bdea9ae83f7c4`。本轮只读复核，没有改产品代码、Java、浏览器/正式数据或运行测试；不报告 SPA 烟测通过。总体整合仍 active。下一工作项是为 Agent Workflow 语义资源取得正式场景/资源身份与权限证据；若无合同，继续找其它实际消费者和可闭环数据旁路，不伪造 DataView 包装。

### 2026-10-28 用数据空间设计补齐 Workflow 资源空间

- **用户决策与 SPA 正式写入：**用户明确允许通过数据空间设计补齐正式空间。本轮在已登录 SPA 经“新增数据空间”创建“Agent工作流文件资源”，所属应用为“元数据管理”，创建时间 `2026-10-28T01:50:44`；保存返回状态“数据空间已保存”，按名称独立查询读回唯一记录。设计器显示目标空间 ID `01000B6C7F84B4F1A85C91C4FC28E875`。该动作仅新增正式 DataSpace 目录记录，没有新增模型、字段、视图或写 Workflow 文件。
- **设计器现场：**正式读回后打开数据空间设计，概览为模型0、关系0、无视图配置；页面显示“共享配置已变化，请预览并明确采用远端后重试”。未采用远端、未创建模型或写布局；当前可确认的是空间记录存在，配置仍为空且设计工作区存在并发/基线差异提示。
- **后续只读重开：**确认没有布局/定义待提交后执行“重新打开”，共享配置提示消失，画布恢复并再次显示模型0、无视图配置。源码显示数据空间设计已有 fileModels 视图及已声明文件模型字段/视图编辑器，但当前新增模型入口针对正式模型来源，没有面向通用文件资源的注册表/新增入口；因此不通过手工改 pagedata 或伪造正式模型身份来补文件表。
- **源码与权限边界复核：**`LowcodeDataSpaceAssembler`/`loadScenarioDataSet` 可以装配显式 `resourceType:file` 的 DataTable/DataView，但没有注入对应文件 executor 就 fail closed（`src/platform-adapters/data-space/lowcode-data-space-assembler.ts`、`src/platform-adapters/data-space/lowcode-data-space-runtime.ts`）。正式定义文件的资源注册目前限于 pagedata 的五类定义资源（`packages/spark-project-model/src/scenario/scenario-definition-records.ts`）；ProjectTool owner 也只接受工具目录和页面工具文件。Workflow 的目录/正文仍经 `src/services/workflow-designs.ts` 直接 `listFiles/readTextFile`，AI activation 复用该读服务；当前写接口 fail closed。`/workflow-designs` 静态 Vue 页声明无 `blueprintScenarioId`，通用静态工具路由也不会自动提供 PageRuntime 场景身份。
- **结论及下一步：**DataSpace 设计可补正式场景、表和视图绑定；创建一个空间本身不能生成 Workflow 文件 owner、授权投影、查询身份或运行路由绑定。下一步先定义通用文件资源登记合同（资源身份、columns、DataView 和 executor 能力必须成套存在），由设计器通过正式 DataView 添加/维护绑定；随后核实既有 LowcodeDesign 文件 API 的应用/工作流/文件身份、权限与异步失效合同，再接入唯一读取 owner，让页面与 AI activation 共用该 DataView 并移除旧读取入口。写入保存仍保持 fail closed，直到读写回执、基线冲突及未知结果合同有证据。不得手工改 pagedata、伪造正式模型身份，或将现有 API 简单包进 DataView 宣称统一。
- **本轮代码/工程状态：**无产品代码、Java、测试或文件资源写入；仅 SPA 创建上述正式空间并读回。没有运行构建或自动化测试，也没有宣称 Workflow 数据已统一。工作树仅需提交本台账更新；总体 SPARK data 整合保持 active。

### 2026-10-28 Agent Workflow 只读 DataView 切片审计

- **本轮目标与范围：**复核将工作流目录、`design.json`、`definition.json` 及 AI activation definition 消费统一迁入 SPARK data DataView 的最小实现条件；同时核查正式数据空间设计是否能通过 `DataTableBindingDefinition` 的 DataView/DataSet 保存链登记资源。禁止写入/删除 Workflow 文件或业务数据，写/创建/删除继续 fail closed。
- **源码证据：**`src/services/workflow-designs.ts` 的 `listWorkflowDesigns()` 直接调 `lowcodeApi.design.listFiles()`，`readWorkflowText()` 直接调 `readTextFile()`；`readWorkflowDesign()` 与 `readWorkflowDefinition()` 均经该函数读取，`src/services/ai/agent-workflow-bindings.ts` 的 activation 又调用 `readWorkflowDefinition()`。`saveWorkflowDesign`、`saveWorkflowDefinition`、`publishWorkflowDefinition`、`deleteWorkflowDesign` 现均拒绝写入。`src/platform-adapters/data-space/lowcode-data-space-runtime.ts::definitionExecutors()` 仅为已登记的 `ScenarioDefinitionRecords.resources`、`DataSpaceReferenceLayoutResource` 和 `ProjectToolResource` 接线；Workflow 文件资源不在注册表。`loadScenarioDataSet()` 对声明为 file 的表要求注入 executor，否则拒绝装配。静态 WorkflowDesigns Vue 页没有独立正式 PageRuntime 场景身份来源。
- **正式空间现场：**此前已在 SPA 创建并独立读回“Agent工作流文件资源”正式 DataSpace 目录记录（身份见上条历史证据）；但目前数据空间无模型、关系或视图配置。空间名称/已知 ID 都不能代替运行时从正式 DataSpace DataSet/正式查询按当前 scope 唯一解析身份；本轮源码审计未找到能为 Workflow 页/AI owner 提供这一正式唯一查询与 DataView 实例的路径。
- **接口与权限核查补充：**`src/platform-adapters/api/design/lowcode-design-api.ts` 的 `readTextFile()` 仅在 `/api/File/content/text` 返回 `Result:string` 后成功，并在同次调用结束时核对 `readScope().token` 未变化；`listFiles()` 同理返回经结构校验的 `{name,lastModified}`。这可作为该次文件级读取成功的事实，但 API 不返回细粒度字段授权投影。`packages/spark-data/src/data-view.ts` 的正式 `DataViewQueryResult` 要求查询 owner 提供 `fieldAccess/readFieldAccess`，故未来可在同一个文件 executor 中将本次成功读取的实际文件字段映射为 `read:visible`、始终 `write:denied`，并对未返回/读取失败字段拒绝；不能据此授予目录外文件或写权限。`Base_DataSet@catalog` 确实存在于数据空间目录 pagedata，但其场景配置只是目录页自身绑定，不能作为 Workflow 页面当前正式 PageRuntime 身份的替代。
- **决定与验证状态：**主控要求继续核查后，已确认只读文件权限可按上述 owner 查询结果表达；仍未找到 Workflow 静态页/AI 启动正式目录 DataSet 的当前 PageRuntime/正式场景身份合同，也未找到 Workflow 资源成套注册（声明、columns/views、已注册 executor）及标准设计页经 `DataTableBindingDefinition` 编辑保存入口。空间记录本身不能替代这些能力。按 fail-closed 条款仍停止于代码前。没有先写测试（没有可安全落地的完整 slice），没有改产品代码或 Java，没有执行测试/typecheck/lint，没有调用 Workflow 文件 API 或执行业务写入；不报告迁移完成。原直读链保持现状并继续登记为旁路，Workflow 写/创建/删除仍 fail closed。
- **后续解除条件：**明确 Workflow 页与 AI 共用的正式运行身份/目录 DataSet 建立方式，并验证 app scope、空间 rowid/Name 可读且唯一；通过标准数据空间设计页和 `DataTableBindingDefinition` 的正式 DataView/DataSet 保存链加入已注册资源及其列/视图；为只读 executor 覆盖目录项、design.json、definition.json 的成功/缺失/权限拒绝/迟到结果与写拒绝。条件满足后再以 TDD 覆盖合同，迁移两个真实消费者并删除 `workflow-designs.ts` 目录/正文直读入口。

### 2026-10-28 Agent Workflow DataView 只读迁移与文件资源设计注册

- **架构裁定：**用户确认可通过数据空间设计补齐空间定义。业务页面与 AI activation 统一经 `PageRuntime → DataSet/DataTable/DataView` 消费；文件 owner 只保留为 DataView 查询执行器/存储适配内部实现，不再由业务层承担第二套查询或数据生命周期。没有按类名删除 DataView 所需的内部适配器。
- **正式设计能力：**新增 executor-backed file resource registry。数据空间设计页仅展示有正式资源身份、列、视图和查询 executor 的未绑定资源；通过 `DataTableBindingDefinition`、`DataViewDefinition` 两个正式 DataView 暂存，再经 `DataSet.saveChanges` 保存并刷新回读校验身份、列、视图。权限预检失败会清除本次未提交草稿；结果未知时禁止重放。场景装配、设计预览与保存校验复用注册的执行器，不伪造数据库 modelBinding，不手改 pagedata。
- **Workflow 消费链：**`WorkflowDesigns.vue` 持有页面生命周期 `PageRuntime`，目录 `RendererTable` 绑定完整键 `scenarioId@AgentWorkflowFiles@directory`；design/definition 文档从各自绑定 DataView 的 `currentRow` 读取。AI activation 原服务入口改为从正式数据空间目录 DataView 唯一解析资源空间，再经同一 file DataView 只读读取。查询结果只把本次成功返回的字段标为可读，全部写权限拒绝；异步边界及字段/行操作授权均校验当前应用 scope。Workflow 创建、保存、发布、删除继续 fail closed，未写入 Workflow 文件或业务数据。
- **TDD 与工程复核：**先观察缺少 `loadDocument`、设计入口无文件资源 owner、缓存权限不检查 stale scope、正式 loader 未注入注册 executor 等 RED，再实现并转绿。主控复跑通过：Workflow UI `21/21`；服务与资源 `30/30`；DataSpace Design 注册/回滚/未知回执防重放 `3/3`；`loadLowcodeRuntimeScenario` loader `25/25`。变更文件 ESLint `--max-warnings=0`、`pnpm run typecheck`、`git diff --check` 均退出 0。未跑全量 build/verify:rules。
- **真实 SPA 烟测状态：**当前 IAB 最初显示未认证的 `127.0.0.1:5273/` 平台首页；按用户此前提供的登录信息尝试一次后，SPARK 返回“用户名或密码有误”，页面显示该登录身份还剩4次机会。为避免锁定账号，没有重试；不会将受保护凭据跨工具转成明文。故本批没有通过设计页把 file binding 写入此前已创建的“Agent工作流文件资源”空间，也没有正式 API 回执/重开读回证据。正式 DataSpace 目录记录的历史创建证据不等于本批的 DataTable/DataView 登记验收；不声明真实 SPA 迁移通过。下一步请用户在当前页面手动登录，然后通过设计页登记资源并确认保存、重开、运行目录/文档 DataView；仍不写 Workflow 文件。
- **代码/交付状态：**本批未改 Java、未启动/部署后端。代码与台账阶段提交 `240854440`、`1721322fa` 已推送；整体 SPARK data 清理仍 active，应用目录/物理表预览等其他数据旁路仍按已登记缺口动态选片。SPA 配置写入与烟测待认证会话完成。

### 2026-10-28 Workflow 文件资源目录门禁与后续切片复核

- **仓内规则修复：**首轮 `verify:rules` 发现新增 `src/platform-adapters/resources/workflow/` 违反 `src/platform-adapters/resources` 子目录上限（10→11）。未放宽基线；把 Agent Workflow 查询执行器和 PageRuntime owner 移入既有 `src/platform-adapters/resources/shared/`，清除空目录并更新引用。`node tools/verify-directory-limits.mjs` 通过。
- **工程门禁复验：**Workflow UI、服务/资源和正式 loader 合并测试 `76/76`；DataSpace Design 登记、预检失败回滚、未知回执防重放 `3/3`；typecheck、全变更 ESLint `--max-warnings=0`、生产 build、完整 `verify:rules` 与 `git diff --check` 均退出 0。Build 有现存依赖的动态导入/纯注解警告，不影响退出结果。
- **下一数据游离点只读审计：**低价模型复核并由主控检查：应用目录 direct `listApplications()` 虽指向正式 `Base_AppSystemList`，当前绑定只属于数据空间目录页，`AppList`/`PlatformApps`/project settings/runtime 导航缺各自正式目录 DataSet 身份、明确租户范围与等价服务端授权投影；物理预览已有 DataView 外壳但执行器仍直调 GetData、本地合成字段权限，SPARK data 当前查询身份不能表示物理 `Type/DbId/DbName/name`。两者都不满足同批删旁路的条件；先取正式服务/场景范围与权限证据，不能用包装测试替代。
- **真实 SPA 与交付：**真实 SPA 登录仍未完成；一次登录尝试被拒绝，未继续重试或写入正式 DataSpace 资源绑定。本轮只读审计没有改正式业务数据。此次目录移动与引用修正待与本条台账一并提交/推送；总体目标继续 active。用户手动登录后继续设计登记和 SPA 查询读回烟测。

### 2026-10-28 PageDesign headless 蓝图读取迁移

- **生产消费者与变更：**`preparePageDesignAgentRun` 是已确认生产调用者。其初始 planning blueprint 已从 `editor.loadBlueprint()` / `ProjectWorkspace.blueprint.loadRoot` 改由正式 `PageRuntime` 加载 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`，从该运行实例取得 DataSet，并经 `BlueprintWorkspaceDataView` 的 `Base_NavigationInfo.default` 查询完整项目树。正式树仅投影为现有 editor 的 planning 上下文快照；未增加保存/草稿入口。owner 仅负责 DataView 查询/树语义，`finally` 释放 owner 和 PageRuntime；不会对运行时所拥有的 DataSet 重复销毁。
- **身份与失效：**固定场景 ID；校验 DataSet 场景身份、同一 PageRuntime 实例、runtime 活跃态、请求 scope token、`X-AppId` 与 editor.project.projectId。树查询发生在 planning context 解析之前；查询失败、身份过期或 editor 后续加载失败均清理运行 owner。PageDesign 现有蓝图操作 fail-closed 守卫保持不变。
- **TDD 与验证：**新增针对用例先运行，原始 RED 为 `loadLowcodeRuntimeScenario` 调用次数为 0（仅 raw gateway 读取）；实现后 PageDesign provider 与 editor provider 测试 **25/25** 通过，覆盖真实 DataSet/DataView executor 查询、planning 前投影、raw reader 不调用以及成功/查询失败释放；`pnpm run typecheck` 和变更文件 ESLint `--max-warnings=0` 通过。未跑 build、SPA 烟测或线上数据读写；未修改 Java。
- **残留读取入口封闭：**主控复核发现 PageDesign guard 虽封闭写入，仍向 AI facade 暴露 `loadBlueprint()` 与 `previewBlueprintRemote()` 两个 gateway 读取入口。两项分别新增 fail-closed 用例后先观察 RED（调用未被阻止），随后在 PageDesign 专用 guard 中拒绝调用并要求通过正式 `Base_NavigationInfo` DataView 查询；通用 ProjectWorkspace、DevSystem 与其它消费者不修改。原 direct gateway writer 方法仍由既有 guard 封闭。
- **追加复核：**主控独立复跑 guard、PageDesign provider 与 editor provider 测试合计 **33/33** 通过；typecheck、四个改动 TS 文件 ESLint `--max-warnings=0`、完整 `verify:rules`、production `pnpm run build` 与 `git diff --check` 均退出 0。构建有既存的第三方纯注解、动态导入和大 chunk 警告。限制仍为本切片不迁移或封闭其他通用 gateway 消费者的原始 read/CRUD 调用；仅确认 PageDesign AI facade 两个入口不可再触发 raw reader。不改 Java。
- **真实 SPA 状态：**当前 IAB 标签只读确认位于 `http://127.0.0.1:5273/login`，企业为“领码科技”，没有登录会话。认证表单不由自动化填写；本批没有正式服务查询、保存或重开读回，真实 SPA 烟测未完成。
- **剩余差距：**本次仅迁移 PageDesign headless 的初始只读 planning blueprint 消费。`createLowcodeProjectGateways()` 其余蓝图 CRUD/move 及其它生产消费者仍需按真实消费者分别核对 DataView 提交、权限、回执/回读与生命周期，不因本次读取迁移宣称 gateway 已统一或全仓已统一；不覆盖启动导航、DevSystem、DataSpace 设计持久化及其它资源旁路。总体整合保持 active。

### 2026-10-28 Agent Workflow DataSpace 正式绑定复开与预览缺口

- **正式设计结果：**在已授权 SPA 的 D99「数据空间管理」中，通过数据空间设计的标准登记/保存流程补齐正式空间“Agent工作流文件资源”（ID `01000B6C7F84B4F1A85C91C4FC28E875`）：模型 `AgentWorkflowFiles`、4 个字段（workflowId/fileName/timestamp/content）及 default、directory、design、definition 四视图。关闭并重新打开设计器后，正式目录行、模型、字段、视图与 view 配置均重新读回；没有手改 pagedata 或直接调用后端 API。此举完成的是正式 DataSpace/DataTable/DataView 身份和配置绑定，不代表文件目录数据可读。
- **预览参数修复：**真实设计预览暴露参数目录解析缺陷：非 ReferenceLayout/ProjectTool 的已登记文件资源被误送至 `ScenarioDefinitionResource.queryParameters`，导致资源视图身份拒绝；同时 design/definition 的 workflowId 不在参数目录。修复将查询参数声明并入文件资源注册定义，同一 resolver 供视图编辑器和预览器使用；AgentWorkflow 的 default/directory 声明空参数、design/definition 声明必填 workflowId，未注册资源/视图 fail closed。新增测试覆盖资源/视图身份和 queryContext 参数一致性。没有新增第二查询/保存通道。
- **真实 SPA 查询结果与边界：**在重新打开的正式配置中执行 `AgentWorkflowFiles@directory` DataView 只读预览，实际 SPARK 服务返回 `[1003] 文件夹路径不存在`。因此正式绑定与配置复开通过，但该应用下 `${applicationId}/workflow-designs` 目录当前不可读；这不是空目录成功，也未证明业务数据迁移完成。本轮没有创建/写入/删除 Workflow 文件，没有用夹具替代真实回执，没有改 Java。下一步须查明当前应用正式文件目录/服务端 list 合同；若目录不存在应由正式资源生命周期建立，不能在前端把错误折算成空集合或绕过 DataView 直读。
- **代码验证：**主控独立验证查询参数 resolver、Workflow 文件资源与 loader/UI 回归 **4 files / 60 passed**；DataSpace Design 正式登记专项 **1 passed**（同文件其余 369 项过滤跳过）；`pnpm run typecheck`、5 个变更文件 ESLint `--max-warnings=0`、`pnpm run verify:rules`、`pnpm run build`、`git diff --check` 均通过。规则扫描有既有 AI model spec 2 warnings / 1 info；build 保留依赖纯注解、动态导入及大 chunk 警告。没有 ClassModel 公开合同变更，无需刷新生成物。
- **交付与状态：**此条后续连同参数目录代码修复提交并推送。上一条“需用户登录后再登记”的历史状态已由本条正式保存及复开证据取代；目录查询错误是新的实际阻塞。Agent Workflow 编辑页与 AI activation 的生产消费、文件目录读取、文档读取仍须以正式服务成功查询验收；其它应用目录、物理预览、蓝图 gateway 等旁路继续按矩阵独立处理。总体 SPARK data 整合保持 active。

### 2026-10-28 Workflow 目录缺失合同与下一数据旁路复核

- **现场重核：**当前认证 SPA 仍在 D99 数据空间目录，正式空间 `01000B6C7F84B4F1A85C91C4FC28E875` 可见，目录共显示 1335 项；重新打开的 `AgentWorkflowFiles@directory` 设计预览查询仍返回 `[1003] 文件夹路径不存在`。正式 DataView 配置没有丢失；错误发生在文件资源实际查询执行阶段。
- **低价模型源码审计（只读）：**`AgentWorkflowFileResource` 固定路径 `${applicationId}/workflow-designs`，directory 视图经 `LowcodeDesignApi.listFiles` 查询；design/definition 读取同一路径的工作流子目录。`listFiles` 只 POST 正式 `/api/File/list` 并要求 Result 为数组，不创建目录，也不将异常转换为空结果。全仓未找到 workflow 目录创建、确保存在或 1003 语义处理合同。`<appId>/<pageId>` 工具目录、`<appId>/SysForm/<scenarioId>` 场景目录属于不同资源路径，不能推断为 Workflow 路径。故目前不能只改前端路径、吞错为空列表或新增未经证明的目录写入。
- **下一候选旁路审计（只读）：**应用目录的 `AppList.vue`、`PlatformApps.vue`、project settings 和 runtime 仍调用 `listApplications()` 的 direct GetData；现有 `Base_AppSystemList@catalogApps` 绑定不能证明等价租户/全局目录范围及服务端行字段权限。物理表/视图预览也仍直调 GetData，并将结果投影为本地只读权限；正式 SPARK data 身份尚不能表达物理 `Type/DbId/DbName/name` 与授权回执。`createLowcodeProjectGateways` 的若干 raw 方法当前仅见定义/装配，生产业务 CRUD 调用者未确认。因此本轮没有可直接安全迁移并删除旧入口的下一业务切片；禁止在这些路径上只包一层 DataView/伪造权限。
- **解锁条件与执行状态：**Workflow 目录需补齐/核实三项正式事实：File/list 对不存在路径的行为与目录创建责任；现存设计文件的正式 `appType/customPath`；若目录应存在，服务端对当前应用路径的目录/授权诊断。应用目录与物理预览则先取得正式数据范围、模型/资源身份及权限投影合同。两份低价模型审计及主控源码复核均为只读，没有改 Java、产品代码或正式业务数据。下一切片按取得合同后选择真实生产消费者；整体目标保持 active，不因本轮阻塞将范围缩小。

### 2026-10-28 DevSystem 版本目录接入 DataSpace 设计

- **用户确认的路线：**可通过数据空间设计补齐正式数据空间定义。按此路线新增只读 `ProjectToolVersion` 文件资源合同：稳定资源身份 `project:tool-version`、版本行字段及 `default` DataView 查询参数 `pageId/fileName`，executor 查询限定当前应用与页面文件。资源在正式设计器中通过 `DataTableBindingDefinition`、`DataViewDefinition` 两个定义视图登记并由原 DataSet 保存；没有创建数据库 `modelBinding`，也没有页面直调查询通道。
- **DevSystem 接线：**版本列表改由现有 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`（7AB）PageRuntime 中的完整键 `7AB@ProjectToolVersion@default` 查询；标准 `RendererTable` 和字段子组件绑定同一 DataView，目标变化、关闭与卸载会使旧异步结果失效。版本恢复、创建快照仍沿现有命令 API；版本删除入口保持禁用，因为正式版本查询无行删除授权，不能在前端补造权限。
- **代码验收：**低价实施代码经主控复核；正式 ClassModel 生成器已刷新，`verify:class-model` 4 files / 49 tests、版本资源/设计器/DevFileEditor 定向用例 4 files / 33 passed、`typecheck`、改动源文件 ESLint `--max-warnings=0`、全量 `verify:rules`、production build、`verify:docs` 和 `git diff --check` 均通过。DataSpace Design 大测试文件曾运行超过 6 分钟后由主控中止；仅将专项筛选结果计入通过，不将整文件报告为通过。生成器刷新包含当前源码对应的仓级陈旧 ClassModel 漂移；产物来自正式生成器，未手改。
- **真实 SPA 状态与剩余缺口：**本批没有在真实 SPA 中将 `ProjectToolVersion` 保存到正式 7AB 空间，也未关闭重开并从服务端读回；没有真实版本列表查询/操作烟测。因此不能声称 DevSystem 正式配置已完成或版本列表真实读回通过。后续通过 SPA 数据空间设计将资源登记到 7AB，保存并重开核对，再打开 DevSystem 验证标准 DataView 的实际查询与切换隔离。真实写入前不删除或改动已有模型。其他数据旁路继续按真实消费者和正式身份逐项收敛，整体 SPARK data 目标保持 active。
- **本批数据与交付边界：**没有创建、删除或修改正式 SPA 数据，没有真实远端快照写入；不改 Java、不启动或部署后端。本地代码与本台账待收口提交/推送；版本删除权限及未知删除回执合同未具备，继续 fail closed。

### 2026-10-28 ProjectToolVersion 正式登记与 DevSystem 烟测复核

- **正式 SPA 登记结果（更新上节待验收状态）：**在已认证 D99 SPA 的数据空间目录中，以名称/ID 搜索命中功能管理空间 `7AB874097A1E8711A42FD845939A6E05`；使用模型目录的“新增工具文件版本目录”入口登记。设计器显示 `ProjectToolVersion`、6 个字段、1 个 `default` 视图，定义详情为 `resourceType=file`、`resourceId=project:tool-version`、`dataSetId=7AB...`，且无 `dataModelId/dataModelName`。点击“重新打开”后同一 7AB 定义仍显示该资源与字段/视图，证明本次正式 DataView 定义已由 SPARK data 设计链保存并服务端读回。无手改 pagedata、直接 API 或 Java 操作；先前中间生成的未配置画布占位节点在未提交时已取消。
- **真实消费者烟测结果：**同一 SPA 内通过“开发工作台”导航进入 DevSystem，源码提交 `94d5b41e1` 已由本地运行版本加载。当前 `NewApp/D99A...` 蓝图的可选页面目标没有正式 `cfg:` 工具页：选中的“注册”节点目标为空，`开发交付`标签在 DOM 中为 disabled，版本按钮未挂载，所以无法触发真实 `ProjectToolVersion.default` 查询。没有新建工具、版本或测试业务数据来制造目标；没有写入远端快照。正式配置保存/读回通过，运行态版本列表查询、行权限呈现与页面/文件切换隔离仍待一个已有正式 `cfg:` 工具页目标后验收。
- **代码交付复核：**实现与台账已提交并推送 `94d5b41e14d2323c7d3c03d0fdec88fc2563e676`（`codex/ai-data-entry`）；提交时工作树干净且 `HEAD` 与上游一致。ClassModel 生成、聚焦用例、typecheck、ESLint、`verify:class-model`、完整 `verify:rules`、production build、docs 与 diff check 结果见上节。版本删除持续 fail closed；SPARK data 全仓唯一通道整合仍 active。

### 2026-10-28 按数据空间设计补齐删除资源的 DataView 路线

- **架构裁定（用户本轮确认）：**可以、并应通过数据空间设计补齐正式数据资源定义。先按真实业务身份补 DataTable、columns、DataView、查询参数和 executor 绑定，再让业务组件通过绑定视图消费查询与权限、调用 `DataView.removeRow()`，并由原 DataSet 提交和核验回执。清理的是页面/领域层第二套查询、编辑、取消、暂存或保存入口；owner 若只负责 DataView executor 内部的存储适配、范围校验或服务端回读，仍是 SPARK data 的内部实现，不能仅按类名删除。
- **删除调用盘点（低价模型只读，主控按当前 HEAD 复核）：**数据空间目录、数据库目录/对象、服务器目录、字典记录、蓝图叶子与挂载页面已有 DataView/DataSet 删除链；挂载页跨蓝图及文件两种资源，各自回执确认且非事务。租户与应用删除当前在确认后 fail closed，没有调用后端删除，不列为已发生的直连删除。现有明确仍可执行的非 DataSet 删除入口是 `DevFileEditor.confirmDeleteVersion → ProjectWorkspace.deleteRemotePageVersion → PageFileApi.deleteVersion → lowcode runtime gateway`；版本行列表也由页面本地状态消费。
- **资源现状与实施判定：**数据空间设计页已有注册文件资源流程；正式 `ProjectToolCatalog/default`、`ProjectToolFile/default` 通过 `ProjectToolResource` 接入 DataView，后者以 `pageId/fileName/versionId` 读取工作文件或单个发布快照，版本摘要目前不是独立表行。目标版本身份已有真实组合（当前应用、pageId、fileName、version），版本目录模型、DataView 级删除权限及删除结果未知后的原目标核验仍需实现。另已在 `src/views/app/dev-system/useDevState.ts` 确认，DevSystem 的正式 `PageRuntime` 声明并装载 `LOWCODE_APPLICATION_CATALOG_FORM_KEY`，并在该 DataSet 上创建蓝图与 PageToolFiles DataView owner；因此本切片有明确宿主 DataSet 身份，不需要猜默认空间或新造运行时身份。不能把 `ProjectToolFile` 现有的只读单文件快照查询冒充版本目录 DataView。
- **权限与回执复核：**低价模型复核并由主控核验 `ProjectToolResource`：目前查询结果对所有行返回 `deleteActionState: disabled`，字段写权限只开放工作文件 `text`；版本 API `listFileVersions()` 只返回文件目录派生的版本摘要，不提供版本级删除权限。若新增版本视图后自行把 deleteActionState 设为 enabled，就会制造授权事实，故删除迁移不能实施。底层 `removeFile()` 虽设置 `retry: 0` 并在成功后回列确认消失，但 DataView executor 还没有为传输中断保存不可重放的命令状态；普通保存重入有再次发送同一删除的风险。前述两项均没有通过新增正式模型/视图自动解决。
- **下一步与边界：**版本资源身份和 DevSystem 正式 DataSet 已有依据，但删除继续 fail closed，直到正式查询/服务提供可消费的版本行删除授权与不可重放未知回执核验合同。届时再通过数据空间设计补正式版本目录表、字段、DataView及executor，并迁移 UI 删除入口；不能只包装 `PageFileApi.deleteVersion`。版本列表查询可以单独评估迁到 DataView，但不得顺带启用删除。保留现有创建/恢复流程，不写真实远端版本、不删除真实数据。此轮只读盘点，没有改产品代码、Java 或正式数据，没有执行破坏性删除；总体整合保持 active。

### 2026-10-28 数据空间设计补齐路线与应用目录合同复核

- **用户方向确认：**允许通过数据空间设计补齐正式数据空间资源定义。删除语义按业务链路理解：页面/领域入口经绑定 DataView 暂存删除，再由 DataSet 提交和核对回执；数据层 owner 可以继续负责 DataView executor 内部的文件/数据库适配、身份守卫与正式回读。不能按类名删除存储适配，也不能因设计器能保存资源定义就推断后端范围和权限已经具备。
- **低价模型只读审计与主控复核（HEAD `dc224944f41a5ea94d222aebf2279d5ba401d874`）：**`listApplications()` 的四个生产调用面仍为 AppList、PlatformApps、项目设置和运行时导航。底层 `applicationCatalogQuery()` 固定 `Base_AppSystemList`、`Filter:null`、无租户入参；直接结果归一化只保留 rowid、应用名称/描述、企业标识与 IsSys，不含 DataView 查询上下文或行/字段权限。`Base_AppSystemList@catalogApps` 是数据空间目录场景的正式绑定，历史现场只显示“元数据管理”；`LOWCODE_APPLICATION_CATALOG_FORM_KEY` 当前蓝图 DataSet 绑定导航模型。数据空间设计可以为资源补正式绑定与视图配置，但不能自行证明租户/全局范围、服务端筛选或服务端权限投影。四个生产消费者均缺少其正式页面 DataSpace 身份/宿主生命周期，当前没有可安全同批迁移并删除直调的 consumer slice。
- **删除版本路径的源码更正：**此前条目将 `DevFileEditor.confirmDeleteVersion → ProjectWorkspace.deleteRemotePageVersion` 描述为当前可执行 UI 入口，与当前 HEAD 不符。`DevFileEditor` 没有版本删除控件；全仓生产源码检索中 `deleteRemotePageVersion` 仅见定义，`PageFileApi.deleteVersion` 与低代码 gateway 的 `deleteVersion` 仅剩兼容定义/引用链，没有已确认生产调用者。本条及顶部快照将其改列为未调用兼容面；不据此删除公共方法，因为外部消费者范围与兼容合同未审。本结论不改变 `ProjectToolVersion` 当前没有 DataView 删除授权、不能启用版本删除的边界。
- **状态与交付：**本轮只读源码审计与台账纠偏，没有创建/保存数据空间，没有执行 SPA 服务查询/写入，没有改产品代码或 Java。唯一台账顶层/第 9 节基线当时更新到 `dc224944f`；本轮未完成真实应用目录范围、服务端过滤与权限投影合同，SPARK data 全仓唯一通道目标保持 active。

### 2026-10-28 应用系统列表场景身份复核

- **现场证据：**认证态 DevSystem 从正式导航选择“应用系统列表”节点（nodeId `0C70F74793F9E858B71E0DBDEC784D57`）并打开数据空间面板。页面“绑定场景/已保存场景”为同 ID；按 SPARK data 所在的正式场景定义读回 `{scenarioId: "0C70F74793F9E858B71E0DBDEC784D57", tables: {}, viewCascades: []}`。`dynamic.ts` 的 system-page host 根据节点创建身份 owner，`SystemPageIdentityResolver` 将 `blueprintScenarioId` 投影到路由；因此旧记录中“所有应用目录 Vue 路由均无正式场景身份”的判断对这个隐藏应用系统页不成立，`/app-list`、`/apps` 等其他路由仍分别核验。
- **草稿安全检查与配置回读：**点击 DevSystem 的“按正式模型新建场景视图草稿”会从该场景正式 `Base_DataModel` 加载的全部模型记录一次生成 14 个表绑定。该范围大于应用目录页面消费，已先撤销。随后限定为 `Base_AppSystemList` 正式 modelBinding（模型 ID `0C70F74793F9E858B71E0DBDEC784D57p000`），只加 `default.queryConfig.allPages=true` 以匹配无分页应用目录，并经页面“保存场景视图”提交。“重新加载”后编辑器读回单模型、单视图和 `allPages:true`，保存按钮禁用。未修改正式数据库模型/字段或业务行。
- **实现裁定：**用户确认可通过数据空间设计补齐数据空间，故该正式节点场景是应用目录 DataView 切片的目标身份。优先使用该身份与正式 DataView 消费；应用切换保留原切换服务，创建/删除/设置继续 fail closed。`listApplications()` 的旧 Filter:null 仅是比较基线；在正式查询与 DataView 真实行范围、字段权限结果未对照前，不宣称安全等价、不删除 direct GetData。业务层 owner 指“独立查询/草稿/提交通道”时应被 DataView/DataSet 取代；executor 内部存储适配 owner 继续保留。
- **当前状态：**低价实施者在 `AppList` 的正式 `blueprintScenarioId` 分支接入独立 `PageRuntime → DataSet → Base_AppSystemList@default`，要求 `allPages=true`、核对模型名/`rowid` 与展示字段逐行可读权限，并消费 DataView rows；加入请求代次、场景切换和卸载隔离。专项 5/5、typecheck、目标 ESLint、`verify:rules`、production build、`verify:docs` 与改动文件 diff-check 通过；`verify:rules` 保留既存 AI model spec 2 warnings / 1 info，build 保留 CodeMirror ineffective dynamic import warnings。代码提交 `d3579fe93` 和台账提交 `d1d0c5406` 已推送至 `origin/codex/ai-data-entry`。`/app-list` 无正式场景身份时仍走 `listApplications()` 旧通道，是明确未完成旁路，不作为本切片统一完成。SPA 当前打开正式节点路由并显示“元数据管理”单卡，但本次可见结果本身不能证明服务端行范围/权限等价，查询/权限响应需继续核验。另经只读设计器确认 7AB 蓝图 DataSpace 当前绑定导航模型，尚未添加或查询应用目录模型；无业务数据写入、模型/字段结构修改或 Java 变更。SPARK data 全域目标仍 active。

### 2026-10-28 移除未治理的页面版本删除 API

- **实施裁定：**版本摘要 DataView 当前无正式删除授权，版本删除 UI 也不存在；为落实业务删除只能由 SPARK data DataView/DataSet 承接，移除无生产消费者的 raw `ProjectWorkspace.deleteRemotePageVersion`、`PageFileApi.deleteVersion` 与 page-file gateway `deleteVersion`。不新增或开启版本删除，不改版本列表、创建和恢复流程。成本是移除仓内 PageFileApi/ProjectWorkspace 兼容调用面；当前生产代码无调用者，仓外消费者无法由本仓检索证明。
- **低价实施与 RED→GREEN：**先新增 `does not expose an ungoverned page-file version delete gateway` 负向用例；原实现失败，实际断言为预期 `false`、收到 `true`，原始输出见 历史证据「page-version-delete-api-red.txt」— 路径 `evidence/page-version-delete-api-red.txt`（当前仓库未保留）。随后移除三个删除入口、PageDesign guard 中的旧方法名和旧直删请求夹具。当前业务源码只剩负向测试中的字符串，不再含 `deleteRemotePageVersion` 或 gateway `deleteVersion`。
- **主控复核与验证：**正式生成器刷新 ClassModel：977 DTS、2008 symbols，`ProjectWorkspace`/`PageFileApi` 删除成员及对应两条 semantic gap 从派生产物移除；其它若干生成分片的 TypeScript 内建 Symbol 编号重排来自生成器重算，未手改。定向 Vitest 2 files / 57 tests passed；`pnpm run typecheck`、定向 ESLint、完整 `pnpm run verify:rules`、production `pnpm run build`、`git diff --check` 均退出 0。`verify:rules` 有既存 AI model spec 2 warnings / 1 info，扫描通过。
- **SPA与数据边界：**本轮未触发真实页面删除、未查询或写入正式版本数据、未登录认证表单；版本删除仍保持不可用。无 Java 修改/启动/部署。运行态版本 DataView 只有在已有正式 cfg 工具页目标时才能烟测，目标缺失继续列为未验。整体 SPARK data 唯一通道整合仍 active。
- **交付：**源码、正式 ClassModel 产物、反例证据及本台账已提交并推送：`4576eb5e6`（`codex/ai-data-entry`）。本轮提交后工作树干净、HEAD 与上游一致。

### 2026-10-28 数据空间设计补全能力与根应用目录归属复核

- **用户方向：**缺少的数据空间定义可以经数据空间设计补齐；业务读写仍统一由绑定 DataView 的标准组件和 DataSet 提交承接。设计器负责表达正式模型、字段、视图、参数及资源 executor 定义，不替代 DataSet 的正式应用/场景归属，也不能单独授予或模拟后端数据范围及字段权限。
- **认证 SPA 只读核验：**在 NewApp/D99 的数据空间目录以 `7AB874097A1E8711A42FD845939A6E05` 筛选并打开正式空间。设计器显示所属业务为“功能管理”，24 个模型；`Base_AppSystemList` 已登记，但其定义为 0 个 DataView。该场景归属 D99“元数据管理”应用。目录“新增”表单的应用选项只出现“元数据管理”，没有 `homepage` 平台目录应用。没有创建/保存模型、视图或空间，也没有查询、修改业务应用行。
- **当前边界：**`/t/NewApp/homepage/app-list` 是跨应用应用目录，既有正式页曾显示 61 个应用卡片；根平台目录当前没有可由目录/设计器指认的正式 DataSet 所属应用身份。隐藏应用系统节点 `0C70F74793F9E858B71E0DBDEC784D57` 与 D99 的 7AB 都是不同的页面场景，不能因它们已有 `Base_AppSystemList` 模型就冒用其身份。将 7AB 或 0C70 绑定给 root，可能把全局列表收窄为当前应用数据；把静态页面 `dataSpaceId` 投影到路由也不会建立 `X-AppId` 请求范围。必须先有正式且受服务端认可的平台/租户目录场景身份及范围合同，才可在正确空间补 `Base_AppSystemList` DataView 并迁移 root 查询。
- **判定与状态：**数据空间设计是补定义的正确通道，但不能用错误 owner 的新 DataView 掩盖身份缺失。保留 root `/app-list` 当前通道，暂不执行误绑定或目录注册写入；继续逐个核对仍有 direct `GetData` 的业务消费者，只有范围、字段权限与调用生命周期匹配后才切换并移除被替代入口。本次 SPA 操作为只读，没有业务数据/配置写入；未修改 Java。整体唯一 SPARK data 通道目标仍 active。
- **基线：**本记录复核的产品代码 HEAD 为 `33928b5c6`；认证 SPA 的只读检查已结束，并恢复到用户原先打开的 `http://127.0.0.1:5273/` 首页。此次仅更新台账，不改变产品代码基线。

### 2026-10-28 根应用目录与正式 DataView 同会话范围对照

- **SPA 真实请求/响应：**在同一 NewApp 认证会话，读取根 `/t/NewApp/homepage/app-list` 与正式节点 `0C70F74793F9E858B71E0DBDEC784D57`。旧目录调用 `/api/DataOperation/GetData`，`Base_AppSystemList`、FormKey `7AB874097A1E8711A42FD845939A6E05`、`Filter:null`，请求无 `X-AppId` 和租户头，服务 `Code=200` 返回 61 行，UI 同时显示 61 卡片。正式 DataView 调用同一 endpoint，使用 FormKey `0C70...`、`X-AppId=D99A1DCE9894698799101EFD70F8FC76` 与 `tenant-id=NewApp`，`Base_AppSystemList`、`Filter:null`、页大小 20，`Code=200` 返回 1 行，UI 显示“元数据管理”单卡。
- **权限响应边界：**两份响应的行对象均未包含 permission/access 类字段；这只描述响应行结构，不证明没有其他授权机制，也不证明 `DataView.fieldAccess` 已由服务端结果驱动。根路由和 D99 节点场景范围不同，1 行对 61 行已足以否定当前节点 DataView 与根目录旧请求的范围等价；旧请求 200/61 行也不构成权限正确性证据。脱敏摘要保存在 历史证据「application-catalog-scope-live-20261028.json」— 路径 `evidence/application-catalog-scope-live-20261028.json`（当前仓库未保留），不保留 token 或应用行值。
- **设计器补全裁定：**可以先通过正式 `Base_DataSet@catalog` DataView 创建 DataSpace，再用其正式 `rowid` 进入设计器补模型、字段和视图；但新增记录的 `sysid`、页数据文件 owner 与 `/app-list` 的 `homepage` 路由身份必须属于服务端认可的同一 scope。仅有路由常量 `homepage` 或静态 `dataSpaceId` 投影不证明这一点。当前没有允许 `homepage` 的目录选项/正式 owner 证据；不能以 D99 代替，也不执行猜测性的 DataSpace 创建。
- **后续解锁条件：**确认平台目录 DataSet owner、`homepage` 是否可用作服务端 X-AppId/设计文件 owner、根目录查询的租户边界及同 scope DataView 的行/字段授权回包。满足后，才在正确 owner 经数据空间设计增加 `Base_AppSystemList` DataView，完成 61 行及字段权限对照，并从页面删除 `listApplications()` fallback。此次只导航和读取，无写操作、无 Java 修改。

### 2026-10-28 DevSystem 导航宿主现场复核

- **正式 SPA 状态：**在认证态 D99 SPA 以正式系统导航身份 `appworks-tool-dev` 打开 DevSystem；当前项目蓝图成功读取 41 个页面/节点。顶部项目切换区域返回“当前导航未配置项目切换关系”。不是缺 `__sparkNavigationId`：带上该正式身份后仍出现此结果。
- **源码原因：**`NavHostProjectPicker.vue` 已按 `PageRuntime → 7AB DataSet → Base_Navigation_DataRelation@default` 查询，并以 `prowid=appworks-tool-dev` 精确过滤；当前没有匹配宿主关系行，故无法装载候选 DataView。`BlueprintWorkspace.vue` 的“导航宿主”页签目前是只读展示，没有维护宿主关系的编辑入口。参考仓将数据空间、资源及值/文案/父字段映射存为正式导航宿主关系；本仓不能改成 local state 或直调接口补关系。
- **当前实施切片：**低价实施者先为 DevSystem 增加正式关系配置入口的最小失败用例；主控复核合同后再让其补实现。入口须编辑同一 DataView/DataSet 中的关系记录、使用标准绑定组件，并按已确认字段配置候选 `DataView`，不写业务页面第二套草稿/保存器。真实 SPA 未保存任何关系或 DataSpace 定义。
- **2026-10-28 领域命令实现复核：**低价实施者已新增 `configureNavHostProjectRelation`，它接收调用方当前正式 DataView，并精确校验预期 metadata scenario、`Base_Navigation_DataRelation@default` 身份、查询完成/完整及 `staged` 模式；目标 `prowid` 已有一行或多行时拒绝重复/歧义，只在空目标新增参考兼容字段。对本次实际写入字段逐项检查 `newRowFieldAccess`，最后仍调用 `DataView.addRow`；不创建 owner、不直调 API、不保存。`tests/dev-system/nav-host-project-relation-command.test.ts` 定向 12/12 通过，实施文件与测试 ESLint 通过，RED 原始失败及 GREEN 输出分别保存在 `notes/evidence/devsystem-nav-host/`。此切片仅验证领域暂存命令，尚未接入标准组件 UI、DataSet 保存/取消入口、正式 DataSpace 字段合同，也未做 SPA 配置写入/读回；因此 NavHost 配置维护和项目切换仍未完成。下一步先按最新 ClassModel/指南确认可复用的标准字段选择 UI 与 `useDevState` 运行时 DataSet，再实现同一 DataView 的标准组件入口；权限或场景身份未证实就保持拒绝，不通过数据空间设计猜造 owner。该用户确认“可通过数据空间设计补齐数据空间”适用于正式 owner 已识别后的模型、字段、视图与执行器定义补齐，不替代服务端 scope、权限或 DataSet 正式身份证明。
- **交付边界与阻塞：**本次 SPA 只读；关闭/切换项目均未触发；未更改后端 Java。根 `/app-list` 平台级 owner/scope 缺口独立保留，不能拿 DevSystem 关系配置掩盖。正式切换 smoke 需在关系配置保存读回后，验证候选权限/完整性、选择项目后活动编辑目标确实切换，且旧运行时与草稿释放隔离。

### 2026-10-28 使用数据空间设计补齐 DevSystem 候选资源视图

- **用户授权与正式 owner：**用户确认可以经数据空间设计补齐数据空间。认证态 SPA 在 D99 应用的正式数据空间目录按目录行 ID `90A82E287930A234FEC3E687C94A93EA` 打开空间；目录与设计器显示空间名“数据空间管理”、所属应用“元数据管理”、数据源模型 `Base_DataSet`、`Base_DataModel`、`Base_DataModel_Field` 等。该正式 DataSet 是 SPARK 元数据平台设计资源的 owner；这次操作没有把它冒用为 DevSystem 运行 DataSet，也没有更改 `appworks-tool-dev` 的路由身份。
- **正式配置变更：**在数据空间设计器选中 `Base_DataSet`，新增并保存命名视图 `navHostDataSpaceOptions`。配置为完整集合读取、上限 5000，输出字段仅 `Type`、`sysid`、`rowid`、`Name`。设计器显示“视图配置已保存并回读确认”，保存/取消按钮禁用，且重新显示四个已保存命名视图（`default`、`catalog`、`designTarget`、`navHostDataSpaceOptions`）。此为一项真实 pagedata/DataView 定义变更，走设计器原有 SPARK data 保存链；未直调接口、未写业务数据、未改 Java。
- **正式预览验证：**之后通过同一 DataView 的“查询预览”发起正式查询，SPA 一直显示“正在查询…”，结果区仍为“尚未取得有效查询结果 / 暂无数据”；关闭预览后，`Base_DataModel@default` 详情面板也显示“正在读取当前模型字段…”。当前浏览器控制台无 error/warn 日志。故本次只确认设计配置保存与回读，不确认 `navHostDataSpaceOptions` 的实际数据行、服务端完整集合、查询回执或字段授权。没有基于挂起预览继续新增 `Base_DataModel` / `Base_DataModel_Field` 视图，也没有建立级联。
- **与项目切换的关系：**这一数据空间设计身份可承载元数据平台目录模型的正式视图定义；要供 DevSystem 作为选项 DataView 使用，仍需实现组件绑定与跨 DataSet 查询消费合同，并经 DataView 正式查询验证行/字段权限、候选范围及实例释放。不能把已保存 view 定义描述成已运行接入。DevSystem 的 `Base_Navigation_DataRelation` 关系草稿/保存入口、权限合同和项目切换真实烟测仍未完成。根 `/app-list` 的平台级 owner/scope 缺口仍独立存在；90A8 不能替代其正式 owner。
- **继续条件与证据：**先恢复/确认元数据设计 DataView 查询可完成并取得正式回执，再按已核实的字段定义补 `Base_DataModel@navHostDataModelOptions` 和 `Base_DataModel_Field@navHostDataModelFieldOptions`，明确查询过滤/级联后保存并回读；随后接入 DevSystem 标准视图绑定组件。脱敏状态记录见 历史证据「devsystem-nav-host-dataspace-live-20261028.md」— 路径 `evidence/devsystem-nav-host-dataspace-live-20261028.md`（当前仓库未保留）。本轮工作树代码 HEAD 为 `5ea0e4a94`，没有代码文件改动。

### 2026-10-28 DevSystem 候选元数据视图正式查询复核

- **预览器对照查询：**同一 D99 认证 SPA 中 `Base_DataModel@default` 预览返回 `行数 20、总数 7672、状态 Loaded`。证明预览器/DataView 至少一条正式查询链成功；低价只读审查所猜的预览 UI 卡死没有证据支持，未改组件代码。
- **已保存候选视图的分页查询：**`Base_DataSet@navHostDataSpaceOptions` 配置仍为完整集合读取、上限 5000、输出 `Type/sysid/rowid/Name`。带完整集合选项的预览请求显示 `Request failed with status code 502`；只在预览参数里关闭“读取过滤条件下的完整集合”（不保存配置）后，正式 DataView 返回 `行数 20、总数 1335、第 1 页 / 20 条、状态 Loaded`，结果 JSON 展示四个投影字段。由此证实该命名视图可分页读取元数据 DataSet 行；完整集合消费在当前服务上返回 502，不能供要求全量校验的项目选择器直接使用。正式配置未改为分页模式，避免把不完整候选伪装成完整清单。
- **应用目录模型反例：**同一正式空间 `Base_AppSystemList@catalogApps` 查询返回 `行数 1、总数 1、状态 Loaded`；唯一结果为企业简称 `NewApp`、系统中文名“元数据管理”、应用代码 `DataSchemaManage`。该正式应用级 DataView 没有全局项目范围，不能用作 DevSystem 项目候选源。
- **当前判断：**使用数据空间设计补足已识别元数据 owner 的模型视图是可行且已获得正式分页查询证据；但当前 90A8 DataSet 的 `Base_AppSystemList` 数据权限范围只有本应用，`Base_DataSet` 完整集合又返回 502。因此尚无一个已验证可完整读取的、服务端认可的全局项目候选 DataView。不得把分页 20/1335 的当前元数据行或单行 `catalogApps` 冒充项目清单；继续查找平台根目录的正式 DataSet owner/scope，再决定是否能在正确空间补定义。
- **证据与状态：**补充查询回执已写入 历史证据「devsystem-nav-host-dataspace-live-20261028.md」— 路径 `evidence/devsystem-nav-host-dataspace-live-20261028.md`（当前仓库未保留）。全程只读查询，无业务行新增/修改、无 Java 修改。DevSystem UI/DataSet 保存入口与真实项目切换烟测尚未完成。

### 2026-10-28 根应用目录 owner 与当前源码绕行审计（低价模型只读，主控复核）

- **应用目录 listApplications：**当前源码共有五个生产消费位置：AppList.vue（仅无 route.meta.blueprintScenarioId 时 fallback；正式场景分支已走 DataView）、PlatformApps.vue、project-settings.ts、lowcode-runtime.ts 跨应用启动导航、同文件 ProjectReferences.listProjects。底层 applicationCatalogQuery 固定 Base_AppSystemList、Filter:null 和 FormKey 7AB，通过 GetData 读取并归一化结果，不携带 DataView 行/字段授权上下文。此计数修正早期记录的“四个调用点”。
- **导航根查询独立：**lowcode-platform-api.ts 的 resolveNavigationRootId 另有固定 FormKey GetData，消费应用切换/启动导航根语义，不与 listApplications 归为同一个调用。仍需正式 owner、scope、权限回执合同。
- **物理预览 executor：**数据库表/视图预览虽通过 DataSet/DataView 公开给页面，但 executor 当前直调 GetData、本地解析 Items/Count 并合成只读 fieldAccess。页面没有第二个查询/草稿入口，但服务端授权与物理资源身份仍未统一，不能因外层 DataView 包装标记完成。
- **Workflow 文件边界：**WorkflowDesigns 当前通过 AgentWorkflowFileResource 的正式 DataView owner 读目录/正文；listFiles/readTextFile 是文件 executor 的存储适配，不是页面第二读取 owner。待解决的是 SPA 正式目录查询 [1003] 文件夹路径不存在，详见上方 Workflow 行。
- **整改优先级：**一，解决 homepage 正式 DataSet owner、请求范围及创建/维护入口；二，厘清物理表/视图资源身份和服务端授权/分页合同；三，独立处理导航根查询。Workflow 先修复正式路径读取问题。无等价正式合同前不删除旧入口、不伪造权限。只读审计未运行测试、未调用真实写接口、未修改代码或 Java。

- **只读 SPA 证据：**在 90A8 的正式 `Base_DataSet@navHostDataSpaceOptions` 预览筛选 `sysid = homepage`，SPARK DataView 返回 `行数 0、总数 0、状态 Loaded`。当前正式元数据目录没有已登记给平台根路由 `homepage` 的 DataSet。筛选只存在于预览调用，没有保存到 DataView。
- **较早的建空间权限观察：**当时目录中 `新增`、`编辑`、`删除`均为 disabled；后续最新现场状态已纠正，见下节。该旧观察不能继续用作当前按钮状态。
- **产品影响：**root `/app-list` 仍是一个脱离 SPARK DataSet 的 direct GetData 消费者；它的实际 61 项显示是比较基线，不足以证明可用任何现成项目 DataView 等价替换。正式迁移须先解决受服务端认可的 root owner 与创建/维护权限，再用其 DataView 对照真实行范围和字段权限，之后删除 Vue `listApplications()` 旧路径。当前源码基线未变，未改业务代码和 Java。
- **当前交付：**正式预览与根 owner 缺项见 历史证据「devsystem-nav-host-dataspace-live-20261028.md」— 路径 `evidence/devsystem-nav-host-dataspace-live-20261028.md`（当前仓库未保留）；当前新增表单选项见 历史证据「data-space-create-owner-scope-20261028.md」— 路径 `evidence/data-space-create-owner-scope-20261028.md`（当前仓库未保留）。唯一主线仍 active，转而继续盘点其它业务层 owner 绕行及可先迁移的闭环。

### 2026-10-28 数据空间新增入口与正式 owner 选项复核

- **当前 SPA 身份：**认证会话中从 D99 `数据空间管理`正式导航节点打开目录，URL 带 `__sparkNavigationId=90A82E287930A234FEC3E687C94A93EA`。目录 DataView 显示 `Total 1335`，当前页列出 10 条；`新增`按钮可用，`编辑`与`删除`因未选行而禁用。由此纠正上方较早的“新增禁用”现场状态。
- **新增表单范围：**打开“新增数据空间”只查看、不提交；“所属应用”下拉仅返回一个选项“元数据管理”。未选择、未填名称或描述，未点“确定”；随后取消对话框。没有新增 DataSet 或修改 pagedata。
- **裁定：**数据空间设计可补正式已识别 owner 的定义，但当前新增表单只能创建归属 D99 元数据管理应用的空间，不能据此生成 root `/app-list` 所需的服务端 owner/scope。`homepage` 预览仍为 0 行，root 与 D99 应用目录范围仍不等价；禁止将新建 D99 空间改名或伪映射为平台根 owner。
- **下一步：**继续从服务端正式目录/导航合同确认 root 应用身份及可维护的 owner scope；取得后才在正确 owner 下使用设计器补 `Base_AppSystemList` DataView。若 owner 只能由外部平台配置提供，则先记录真实 scope 与维护路径，不创建猜测空间。证据见 历史证据「data-space-create-owner-scope-20261028.md」— 路径 `evidence/data-space-create-owner-scope-20261028.md`（当前仓库未保留）。
- **副作用边界：**本次只导航、读取目录并打开/取消新增表单；没有提交真实写接口、改 Java 或改变数据空间配置。SPA 当前仍停在 D99 数据空间目录页。

### 2026-10-28 允许通过数据空间设计补齐正式 DataSet 定义

- **用户最新方向：**可以通过数据空间设计补齐数据空间。后续将把游离于 DataSet/DataView 之外、经核实确有业务消费需要的资源，按真实 owner 定义为 DataTable、字段、DataView、查询参数及 executor；页面再绑定标准组件，通过 DataView/DataSet 读写。不能只因存在 owner 类就删掉它：若它只在 DataView executor 内作存储适配，则属于 SPARK data 内部实现；要清理的是领域/页面第二套查询、暂存、取消、权限推导及提交逻辑。
- **最新正式数据核验：**认证 SPA 中 `7AB874097A1E8711A42FD845939A6E05` 是“功能管理”空间；其 `Base_Navigation_DataRelation` 模型有 26 列、`default` 视图，正式查询返回 9 行、总数 9、状态 `Loaded`。精确宿主 `prowid=appworks-tool-dev` 尚无关系行。现有一行的 DataSpace ID 前缀 `03D8E17A` 在当前 D99 目录筛选无匹配，但未证明其它 owner 范围内不存在。细节见 历史证据「devsystem-nav-host-dataspace-live-20261028.md」— 路径 `evidence/devsystem-nav-host-dataspace-live-20261028.md`（当前仓库未保留）。
- **补全边界：**该查询证明可通过设计器扩展已识别 owner 下的 DataView 定义；不证明 D99 元数据范围等于平台根目录范围。D99 的 DataSpace 新增表单只提供“元数据管理”应用，90A8 `Base_AppSystemList@catalogApps` 正式查询只有 1 行，根 `/app-list` 历史请求返回 61 行，`homepage` 在 90A8 的 `Base_DataSet` 预览为 0 行。不得把新建 D99 空间或 7AB 的视图冒充 `homepage` owner。
- **下一步执行顺序：**继续盘点每条现存游离 owner 的业务语义、正式资源身份和下游消费者；逐项映射至正式 DataSpace owner、DataTable/columns/DataView 和权限/回执合同。owner 已确认且 DataView 能表达真实范围时，直接通过设计器补定义并在同一 SPA 读回；再把标准组件绑定和页面消费者切到该 DataView，删除被替代逻辑并做真实查询/编辑/取消/保存烟测。owner/scope/权限/结果未知时保留现入口并登记缺口，不造身份，不改 Java、不绕开 SPARK data。
- **本轮变更：**更新本台账与 SPA 证据文件；没有产品代码、正式 DataSpace、业务数据或 Java 改动。SPA 保持在 D99 数据空间目录。整体唯一 SPARK data 通道目标仍 active。

### 2026-10-28 DataSet 唯一通道 owner 分类续审

- **业务层旁路：**`listApplications()` 仍被五个生产消费位置使用；平台根 `/app-list` 旧查询曾返回 61 行，而正式 D99 DataView 返回 1 行，`homepage` 在现有 90A8 `Base_DataSet` 查询为 0 行。尚缺正式 root DataSet 身份、租户范围及服务端行/字段授权合同。`resolveNavigationRootId()` 是独立的导航根查询，另缺正式 owner/scope/权限/回执合同；不能与应用目录查询合并判断。
- **外层有 DataView 仍未统一：**数据库物理表/视图预览由 DataView 触发，但 executor 仍直接调用 GetData、按目录字段在前端投影并合成只读 `fieldAccess`。物理资源身份、稳定主键、服务端权限及分页合同未证实，故不能声称该链符合 SPARK data 唯一通道，也不能只加包装层结案。
- **应保留的数据层适配：**Agent Workflow 页面与 AI 激活通过 `AgentWorkflowFiles` DataView 读取；`listFiles/readTextFile` 位于正式 DataView executor 内，属于文件存储适配而非页面第二查询入口。正式目录目前查询为 `Loaded, 0`，非空文件及 AI 下游仍待有效资源目标验证；不得删除 executor IO 来冒充 owner 清理。
- **可执行迁移顺序：**先确认服务端正式 root DataSet owner 及租户/授权投影；在该同一 scope 的正式 DataView 查询核对 61 行对照、字段可读权限及实例生命周期；再迁移一个真实消费者，并在同一切片移除其 `listApplications()` 旁路。导航根另开合同核验。物理预览先补资源身份和正式权限合同。Workflow 仅补真实非空资源只读验证。未满足合同的入口保留并登记，不猜身份、不造权限、不改 Java。
- **本轮审计范围：**低价只读审计、主控按当前源码及台账复核；无产品代码、正式配置、业务数据、测试或 Java 改动。整体 SPARK data 唯一通道目标继续 active。

### 2026-10-28 Workflow 缺目录错误语义修复

- **根因与范围：**正式 file DataView executor 的 `AgentWorkflowFileResource.readDirectory()` 曾把 `LowcodeApiError` code 1003 且消息为“文件夹路径不存在”映射为 `{rows: [], total: 0}`，造成资源不存在与真实空目录语义混淆。删除此转换；异常路径仍先 `assertCurrent()`，保持过期应用/执行域隔离，再把原错误交回 DataView。成功返回 `[]` 仍是合法的 `Loaded, 0/0`。没有创建文件目录或 Workflow 数据，没有改设计配置和 Java。
- **TDD 与自动化复核：**先修改三种 1003 形式的反例并加真实空数组成功用例。原代码下定向测试出现 3 个预期失败、13 项通过，原始输出见 历史证据「workflow-missing-directory-red.txt」— 路径 `evidence/workflow-missing-directory-red.txt`（当前仓库未保留）。修复后 Agent Workflow 资源、服务和 UI 三组测试 57/57 通过；`pnpm run typecheck`、改动源/测试 ESLint 与 `pnpm run build` 均退出 0。无需刷新 ClassModel。
- **真实 SPA 烟测：**当前 Vite listener 进程来自本 worktree。认证 NewApp/D99 SPA 重新打开正式数据空间 `01000B6C7F84B4F1A85C91C4FC28E875`，选择 `AgentWorkflowFiles@directory` 后通过设计器预览触发只读 DataView 查询，结果为 `行数 0、总数 0、状态 Loaded`、JSON 数组 0 项、表格 `No Data`；当前控制台无 warn/error。配置/保存状态未改。该结果是在修复后的当前代码上取得，故本次服务成功返回空列表；历史 1003 通过自动化验证错误传播，当前 SPA 请求未复现 1003。非空文件和 AI 下游仍无真实 Workflow ID 可验。
- **工程门禁：**`pnpm run verify:rules` 未通过，停止在既有无关项 `src/views/app/dev-system/nav-host-project-picker/nav-host-project-relation-command.ts:68` 的禁止类型断言；不归因于本切片。production build 有依赖注释、CodeMirror 动态导入和大 chunk 等既有 warning。定向测试、类型检查、改动文件 lint 与 build 结果按上文逐项记录；总体 SPARK data 唯一通道目标继续 active。
- **后续门禁修复：**针对上一条门禁错误，低价模型把关系字段从 `Object.fromEntries(...) as Partial<DataRow>` 改为有类型的逐字段构造，保留空字段省略、字段权限检查和 DataView.addRow；将唯一 `tests/dev-system` 文件并入既有 `tests/app/dev/nav-host-project-picker/`，满足根测试目录上限。关系命令测试 12/12、`verify:ai-codegen` 检查 1410 文件、typecheck、目标 ESLint、完整 `verify:rules`（ClassModel 4 files / 49 tests、directory limits、page-thin 等）与 production build 全通过。AI model spec 保留 2 warnings / 1 info；构建保留依赖注释、CodeMirror 动态导入和大 chunk warnings。
- **交付状态：**低价实施、主控复核及烟测完成；Workflow 修复和证据提交 `646fcdaf4fd8abbb585fc271179f299f7fc6e649`、DevSystem gate 修复提交 `80fe082656e8fd6c5a81858576a1649326505f36` 已推送。台账本次当前状态更新随独立文档提交推送；不改 Java。平台 root owner/scope、应用目录旁路、物理表预览权限合同、非空 Workflow/AI 下游验收继续 active。

### 2026-10-28 数据空间设计补齐范围复核

- **根应用目录（按当次正式目录和 SPA 证据修订）：**“功能管理”正式 DataSpace `7AB874097A1E8711A42FD845939A6E05` 已确认绑定 `Base_AppSystemList`，资源映射为 `QYVirtualPlat.Base_AppSystemList`，23 个字段、当前 0 个命名视图；`IsSys` 模型输出关闭。旧 `listApplications()` 同样使用 7AB `LOWCODE_APPLICATION_CATALOG_FORM_KEY`、该模型及 `Filter:null`，历史真实响应为 61 行。故 owner/model 可通过数据空间设计补齐专用 DataView，不应再记作 owner 未知；但 D99 当前正式 DataView 只读到 1 行，61 行旧请求与该 DataView 的服务端 scope/权限是否等价仍未证明。新建命名视图的本地草稿只读预览代码和自动化验收已完成；下一步须在 SPA 中执行正式只读查询并比较 61 行及所需字段 `rowid/AppName/AppDesc/EntId/EntShortName/IsSys`，不得先保存共享模型输出配置或替换页面消费者。现场记录见 历史证据「app-catalog-7ab-owner-live-20261028.md」— 路径 `evidence/app-catalog-7ab-owner-live-20261028.md`（当前仓库未保留）。
- **DevSystem 项目关系：**正式读取 owner `7AB...@Base_Navigation_DataRelation@default` 已确认，模型 26 列、查询 9 行；`prowid=appworks-tool-dev` 当前 0 行。可在此关系 owner 下通过设计器补专用关系视图，但字段可写授权、保存回执/读回及关系所引用候选 DataSpace 的正式范围仍未证实。候选 owner 必须来自真实关系引用及服务端认可的 DataSpace；不能把 `90A8` 的分页目录或 `7AB` 关系模型当成项目候选数据。
- **实施与验证：**设计器负责补齐已识别正式 owner 下缺失的 DataTable/字段/DataView 定义，不能自行创造 owner、scope 或授权。本轮修复了新建命名 DataView 的本地草稿只读预览：仅接受一条身份匹配且字段可读的新建定义，沿 SPARK data 补载并核验 `Base_DataSet`、`Base_DataModel` 后，在临时 `ScenarioViewConfig` 克隆上预览；不会保存 pagedata，也不允许其他未决定义混入。自动化目标测试 49/49（领域 46、组件新增草稿 3），目标 ESLint、`pnpm run typecheck`、`pnpm run verify:rules`、`pnpm run build` 通过；规则检查的 2 个既有 AI model warnings 和构建依赖动态导入/大 chunk warnings 保留。正式 SPA 中预览按钮启用和真实查询仍未验收：第二次尝试因 owner/model 元数据尚未加载被正确禁用，随后浏览器切换到 JSON 数据管理页；未点击保存，未新增关系或业务行。真实 DataView 查询范围、字段权限、保存回执/重开读回仍须分别取得 SPA 证据，再迁移对应消费者。无 Java 改动。

### 2026-10-28 DevSystem 项目关系生产接线复核

- **当前生产调用：**`NavHostProjectPicker.vue` 只从正式 `7AB...@Base_Navigation_DataRelation@default` DataView 读取当前导航关系，再按关系记录加载候选 DataSet，并通过 `openEditingProject` 切换；`configureNavHostProjectRelation()` 目前仅被测试调用，没有生产 UI 调用。目标 `prowid=appworks-tool-dev` 的关系查询为 0，因此开发工作台项目切换尚未形成可用链路。
- **实现前置：**关系写入命令已按 DataView 查询完整性、字段 `newRowFieldAccess`、`DataView.addRow` 与 `DataSet.saveChanges` 设计，但自动化夹具不能证明正式字段可写或服务端会接受回执。现有其它关系引用的 `03D8E17A...` 候选 DataSpace 未在 D99 目录确认；不把它或 D99 的元数据目录临时当作候选 owner。
- **本轮验证边界：**重新尝试只读 SPA 检查时，Computer Use 拒绝以 Windows Chrome 窗口继续，原因是无法足够确定当前浏览器 URL；没有执行 UI 输入或数据写入。后续须在可验证 URL 的现有 SPA 窗口中，先核正式候选 DataSpace、关系字段读写权限及查询/保存回执，再接生产配置入口。
- **变更状态：**只做源码与台账复核，没有产品代码、正式 DataSpace、关系行或 Java 改动；本条更新应随独立台账提交实时推送。整体 SPARK data 统一目标保持 active。

### 2026-10-28 整合续进与 SPA 会话核验

- **SPA 现场：**确认本 worktree 的前端 Vite 服务已停止；只启动了仓内 `pnpm run dev -- --host 127.0.0.1 --port 5273`，未触碰 Java。IAB 当前可访问本地 SPA，但显示公开平台首页“登录”，没有认证会话，因此本轮没有请求正式 DataView、没有查询/写入正式数据，也没有保存 DataSpace 配置。
- **认证边界：**用户已提供测试账号，但当前 `computer-use` 技能明确禁止自动化用户认证表单。本轮未填入或提交认证信息。需在当前打开的本地 SPA 由用户手动登录，之后继续 7AB `Base_AppSystemList` 的只读命名视图预览，并对比历史 61 行与正式 DataView 的范围及字段授权。
- **低价模型候选审计：**低价模型按最新源码/台账只读复核，没有发现可绕开外部合同缺口而安全闭环的实现切片：根应用目录仍缺正式 root/tenant scope 与服务端行/字段投影（旧 API 历史 61 行、DataView 只读 1 行）；导航根缺独立 owner/scope/授权回执；物理表预览 executor 仍 raw GetData 并在前端合成投影/fieldAccess；Workflow 缺有效非空资源目标；DevSystem 关系写入缺字段可写授权、正式回执/读回和候选 DataSpace scope。故未改代码或测试，不用 DataView 包装旧调用冒充统一。总体目标继续 active。
- **提交状态：**上一批代码、测试与证据已提交推送 `a69352e763ed1c4839cf4f81937e4d4e0595a5cd`；本条仅更新唯一台账并单独推送。无 Java 或正式数据改动。
- **会话交接续记：**新建 IAB 标签原先只显示公开首页；从其可见“登录”链接进入 `http://127.0.0.1:5273/login` 后，登录页显示企业“领码科技”及账号/密码字段，仍未登录或提交认证。标签已标记保留，供用户手动完成登录；本续记不记录密码，也没有发起正式查询。
- **认证诊断续记：**按用户明确提供的测试账号，在登录页提交一次后服务端返回 `[1003] 企业信息不存在：领码科技`。公开企业目录中确有同名选项；源码确认登录选项值来自目录 `ShortName`，表单 label 来自 `ShortCName || ShortName`。从正式目录重新选择该项后提交一次，服务端返回 `[1004] 用户名或密码有误` 并显示还剩 4 次机会。为避免账号锁定，停止认证尝试；当前仍无会话、未请求正式 DataView、未写业务或配置数据。真实 SPA 烟测需要由用户确认账号凭据/可用租户映射后再继续，不保存或重复记录密码。

### 2026-10-28 登录企业简称默认值修复与复核

- **问题根因：**我没有正确利用用户已在会话提供的账号信息，且登录表单把企业显示名 `领码科技` 当成正式企业简称提交，造成首次 `[1003] 企业信息不存在`。用户明确指出账号此前已提供后，不应要求重发；但本轮随后从企业目录选择正式 `ShortName` 的登录仍返回 `[1004] 用户名或密码有误`，并显示剩余 4 次机会，因此停止所有后续尝试以避免锁定。当前未认证，未发出 DataView 或业务写请求；没有保存或重复记录密码。
- **代码修复：**`LoginView` 在企业目录加载完成后，仅当显示名 `领码科技` 唯一匹配且用户尚未手动输入时，才把对应目录项的 `shortName` 作为表单值；重名时保持空值，加载期间的手动输入不被覆盖。登录表单不再以中文显示名充当域标识。无后端 Java、SPARK 数据或配置修改。
- **自动化复核：**低价实施者先提交唯一匹配/歧义/手动输入三类用例及原始 RED 输出；主控复跑受影响目标 `pnpm exec vitest run tests/app/views/tenant/app-list-dataview.test.ts --reporter=dot`，8/8 通过。`pnpm exec eslint src/views/platform/LoginView.vue tests/app/views/tenant/app-list-dataview.test.ts`、`pnpm run typecheck` 及 `git diff --check` 均退出 0。主控首次独立 typecheck 发现数组索引和测试 `slots.default` 类型错误，实施者修复后主控复跑通过。原始 RED 记录位于 `notes/evidence/login-enterprise-default-red.txt` 与 `notes/evidence/login-enterprise-default-ambiguity-red.txt`。
- **验收状态：**仅完成登录前端企业标识映射修复及自动化验证；真实 SPA 认证未通过，SPARK DataView 烟测继续待认证会话。账号此前已由用户提供，不再要求用户重复发送；如果继续烟测，先检查现有会话/授权凭据上下文，不通过反复尝试规避服务端返回的剩余次数。整体数据统一迁移范围保持 active。
- **授权凭据检查：**按已有本机授权凭据约定，已确认 DPAPI 凭据可在当前 Windows 用户下读取，元数据为企业“领码科技”、租户 `NewApp`、账号 `admin`；没有输出或记录密码。它与用户本轮此前明确提供并已尝试的 `wangtao` 账号不同。本次不切换身份、不提交额外登录请求；真实烟测仍等待有效认证会话，用户无需重发任何密码。

### 2026-10-28 最新源码复核与下一迁移边界

- **当前状态核对：**工作树在开始时干净；产品代码提交为 `95cc4d1cb`，台账最近提交为 `c4ab50899`，远程分支与 HEAD 一致。产品代码没有新的 SPARK data 迁移提交。SPA 前端服务由本工作树 Vite 进程监听 `127.0.0.1:5273`；当前 Computer Use 浏览器清单无可复用标签，本轮没有登录、正式查询或写入。后端 Java 未启动或修改。
- **低价模型派工复核：**低价模型按当前源码和唯一台账只读审计，没有找到在现有证据下可安全闭环的 SPARK data 唯一通道代码切片。根 `/app-list` 和 `listApplications()` 消费者仍缺可证明相等的正式 root scope/字段授权；导航根的 owner/scope/回执单独未证实；Workflow 文件页及 AI activation 已使用 `AgentWorkflowFiles` DataView，内部文件 API 属 executor 存储适配，不能从业务层删除；headless A2 gateway 的生产 CRUD 调用身份尚未证明。
- **下一候选及判定：**数据库物理表/视图预览的生产入口为 `src/views/features/data-platform/database-management/table-and-view/ui/table-and-view-page.vue`；`src/platform-adapters/resources/database/database-catalog-preview-view-ops.ts` 已把命令输入和结果放入 DataSet/DataView，但 executor 仍以 `dbId/tableName` 直接请求 GetData，并从目录元数据构造字段投影、主键与只读 `fieldAccess`。这证明仍有待解决的资源授权边界，不能把 DataView 外壳视为完整统一，也不能直接删除 executor。执行前仍需正式物理资源身份、稳定主键、分页/过滤合同及服务端字段授权投影；本轮没有这些服务端证据，故不改代码、不生成或保存视图、不改 Java。其余 root 目录、导航根与 Workflow 条件继续按当前状态表记录。
- **继续策略：**下一轮先从本仓 API 源码、DataView owner 协议与现有真实回包中逐项核物理资源身份和权限合同，区分已证事实/缺证合同；取得完整合同后才让低价模型实施并由主控复核、烟测。认证账号已在本会话提供，不再次要求重发；此前正式服务对 `wangtao` 返回凭据错误，本轮没有重试或改用另一账号。总体目标继续 active，未将本轮只读审计记作代码迁移完成。

### 2026-10-28 登录页 SPA 只读烟测与高推理复核

- **真实 SPA 只读烟测：**确认 `127.0.0.1:5273` 由当前 worktree 的 Vite 服务提供；打开 `/login` 后，企业目录加载并在界面显示“领码科技”，账号和密码输入框仍为空。未展开页面以外的调试通道、未输入或提交凭据、未触发登录、未查询或写入业务数据。该观察仅证明当前页面可载入并展示企业目录，不单独证明 select 内部 value 或服务端认证；正式简称映射的自动化 payload 用例 8/8 已在产品提交 `95cc4d1cb` 复核通过。
- **高推理独立复核：**高推理模型对当前源码和低价审计反向检查，确认没有现成可在缺正式权限/资源身份合同下安全闭环的迁移切片。它进一步澄清数据库物理预览 executor 的 GetData 可作为 DataView 的内部存储适配；缺口是动态物理身份、首个主键/rowid 回退、目录推导投影、本地合成 `fieldAccess` 与服务端授权合同，而不是单因内部 HTTP 就判定绕过。建议的最小正式取证仍是同一 dbId/表或视图的后端行/字段权限、稳定主键、分页/过滤和拒绝语义。
- **A2/ProjectReference 事实修订：**当前 `createLowcodeProjectGateways()` 确实返回 `blueprint: {}`，不能再把较早台账中的 A2 蓝图 CRUD gateway 计为当前生产入口。另有 `projectReferences.listProjects/loadProjectBlueprint` 适配定义，低层分别调用 `listApplications()` 与 `lowcodeApi.blueprint.readRecords()`；源码搜索显示该方法通过 `useDevState` 暴露，但未找到页面调用点。它是可达潜在能力，不足以证明活跃生产消费者，也不足以因“未搜到页面调用”就删去整个跨项目引用能力。
- **本轮状态及队列：**高低价模型和主控结论一致：根应用目录的正式 owner `7AB874097A1E8711A42FD845939A6E05` 已存在，但同 scope DataView 的 61 行及字段授权尚未验；下一项最小只读取证是用现有命名视图草稿在真实 SPA 预览并比对旧 61 行/字段。当前 SPA 未认证；没有正式数据写入或 Java 改动。本轮只更新台账和记录公开登录页只读展示，未改产品代码、未运行测试；总体唯一 SPARK data 目标继续 active。

### 2026-10-28 根应用目录 owner/scope 最终合同复核

- **认证上下文纠正：**用户已在本任务提供 `领码科技 / wangtao / [凭据已移除]`；后续不再要求用户重复提供。服务端此前对该账号返回凭据错误并提示剩余 4 次机会，禁止盲目重试；本机 DPAPI 中另有用户此前授权的 `NewApp/admin` 凭据，但它是不同身份，不自动切换或提交登录。当前 SPA 无可复用认证会话；本轮没有尝试认证。
- **根路由 scope：**源码确认 `homepage` 是未选中应用时的路由哨兵；`enterLowcodeApplicationCatalog()` 清除当前 application context，而 `LowcodeApi.readRequestScope()` 在无明确应用时直接拒绝，正式 DataSpace runtime 也要求请求 `X-AppId` 与 `projectId` 一致。因此给静态 `/app-list` 配 7AB 场景 ID 或在数据空间设计增加 DataView，仍不能创建根目录所需的服务端请求身份、租户范围或授权。不能把通用请求构造器能接收任意 header 当作平台授权证明。
- **7AB 已知边界：**7AB 是正式“功能管理”DataSpace owner，且包含 `Base_AppSystemList`，但 61 行比较仍不能只看总数：旧请求使用 `DISTINCT:true`、`PrimaryKeyFields=rowid`、无分页并跳过空主键/按 rowid 去重；DataView 用正式列投影和分页，`allPages` 依赖服务端 Count/稳定分页。需同一有效授权会话及同一服务端请求范围逐行比较身份、旧消费者字段、顺序、去重与应用切换行为。`IsSys` 当前输出关闭，命名视图不能绕过模型字段输出合同；任何共享字段输出修改均须先核影响与权限。
- **权限证明边界：**`DataSpaceRowPermission` 源码默认 `missingAuthPolicy='allow'`；已观察到缺少 `lingma_sys_params` 的响应行时，DataView 的 `visible/allowed` 不能单独证明服务端实际发出字段授权。当前不改全局默认值，以免扩大行为影响；将服务端权限快照缺失登记为独立合同缺口，在线验收须记录原始授权字段是否存在。
- **组件绑定差距：**`AppList.vue` 的正式 DataView 分支目前把 `view.rows` 投影到页面数组后用自建卡片循环；虽查询通过 DataView，仍没有标准容器直接绑定 DataView。若后续迁移该已确认场景，先按 ClassModel 核 `RendererList` 的 `dataViewKey`、条目动作与权限合同，再保留项目切换和运行实例生命周期；不得把数组转手给标准组件伪称完成绑定。
- **下一步与本轮状态：**根目录先取得受服务端承认的 app-less/root owner、scope 及权限合同，再谈在该 owner 下补 DataView 和迁移消费者；单纯数据空间设计不能代替这项合同。根请求比较、命名视图真实预览、逐消费者 SPARK data 接线和标准组件绑定烟测仍未完成。本轮仅做只读源码复核及本台账更新；无产品代码、认证请求、正式配置/业务写入、测试或 Java 改动。总体目标继续 active。

### 2026-10-28 AppList 正式 DataView 场景改为标准组件绑定

- **实施范围：**`AppList.vue` 有正式 `route.meta.blueprintScenarioId` 时，现在将 `RendererList` 直接绑定完整 `${scenarioId}@Base_AppSystemList@default` key；该分支不再把 DataView 行投影到页面 `projects[]`。无场景身份的根 `/app-list` fallback 保持原路径，仍调用 `listApplications()`，因为 `homepage` 的正式 owner/scope/权限合同尚缺。新增标准 `FieldText.displayFallbackFields` 按同一 DataView 的逐字段读取权限显示 `AppDesc → AppName → rowid`；行作用域只有 DataView 身份一致才可供显式绑定字段继承。标准按钮按同一 DataView 行作用域消费切换、设置、删除；当前应用标签和不可读 `IsSys` 的动作按行显隐。
- **权限复核修复：**初版将 AppName/AppDesc/IsSys 任一行字段不可读当作整表错误。复核后收窄结构预检至模型身份、主键和可读有效 rowid；展示字段按字段授权呈现，主页/应用类型及删除动作依各自 `IsSys` 读取权限隐藏。RED/GREEN 与修复报告见 历史证据「app-list-binding-fix-report.md」— 路径 `evidence/app-list-dataview-binding/app-list-binding-fix-report.md`（当前仓库未保留）。
- **测试修复及运行绑定证明：**原 route 测试的假 PageRuntime 被真实 `RendererList` 的 `PAGE_RUNTIME` capability 正确拒绝；route 生命周期测试现 stub 列表并断言初次/切换后的完整 key，另增真实 `PageRuntime + 两个 DataSet + 两个 RendererList` 运行测试，证明 A/B 场景各只渲染所属 DataView 行。4 个受影响测试文件 19/19 通过。源码 RED、字段权限/行作用域反例及官方 ClassModel 生成日志/哈希归档于 历史证据「app-list-dataview-binding」— 路径 `evidence/app-list-dataview-binding`（当前仓库未保留）。
- **正式生成及工程门禁：**ClassModel 按七个变更公开合同以官方 incremental `--source` 生成；DTS dependency closure 为 705，连续三次生成退出 0，pass 2→3 规范化全产物 SHA-256 差异为 0；`verify:class-model` 49/49。主控复跑 typecheck、目标 ESLint（`--max-warnings=0`）、production build、完整 `verify:rules` 均退出 0。规则扫描保留既有 AI model spec 2 warnings/1 info；构建保留已有 CodeMirror ineffective dynamic import/依赖 chunk 警告。目标 ESLint、测试、`git diff --check` 复跑均通过。
- **SPA 验收与差距：**本轮没有当前登录会话，未调用真实 DataView 或写配置/业务数据；测试账号已由用户提供，不再次索取或盲目重试此前凭据错误。真实服务读回、字段权限 payload、SPA 路由与视觉验收待有效会话。`RendererList` 此页使用固定 4 列，尚未复现旧布局在不同视口的响应式列数；列布局及根 fallback 待后续处理。未改/启动/部署 Java。SPARK data 唯一数据交互目标继续 active，不能把本切片写成全局统一完成。

### 2026-10-28 应用目录剩余消费者调用图复核

- **复核范围：**按当前 HEAD 重新追踪 `listApplications()` 与跨应用运行时入口，并由低价模型独立只读盘点。`AppList.vue` 的正式 `blueprintScenarioId` 分支已由前一切片改为 DataView；无场景身份的 `/app-list` fallback 仍调用目录 API。`PlatformApps.vue:141` 直接读取后投影页面列表；`project-settings.ts:110` 校验企业后查找目标应用；`lowcode-runtime.ts:354-359` 在显式目标项目与当前上下文不同时查询应用目录并解析导航根。这些都是实际调用点，仍需分别确定其宿主身份和数据范围。
- **可达但未证实活跃的接口：**`lowcode-runtime.ts:597-603` 还定义 `projectReferences.listProjects`，其实现复用 `listApplications()`；当前源码未找到页面调用点，故登记为可达适配定义，不计为已证实的活跃页面消费者，也不据此删除公共能力。
- **DataSpace 设计可补齐的部分及其边界：**正式 `Base_AppSystemList`/7AB 模型与空间已存在，允许通过数据空间设计维护 DataView；但旧调用历史返回 61 行，而当前目录 DataView 曾返回 1 行。仍未取得同一服务端范围下逐行身份、所需字段和行/字段授权投影的对照，也未证明根路由或跨应用设置拥有受服务端承认的 DataSpace 请求身份。仅新增 DataView、包装原接口或把 7AB 指定给 `homepage` 都不能填补这些合同。
- **当前实施裁定：**本轮源码与台账审查没有发现可脱离上述缺口、又能安全迁移并移除旧消费者的代码切片；没有修改产品代码、测试、DataSpace 配置或业务数据，没有调用写接口，也没有改动 Java。下一步先取证各真实调用点的宿主/请求 scope，并在可复用的正式 DataView 上只读核对结果和授权；结果等价后再切换标准组件消费者并删除对应 direct API。唯一总账继续 active。

### 2026-10-28 导航根查询 DataView 迁移时序复核

- **已确认的可映射语义：**`resolveNavigationRootId()` 读取正式 `Base_NavigationInfo`，以 `SysId = 目标应用 ID` 且 `prowId = '000000'` 查询根行，并要求结果恰好一条。正式 7AB `Base_NavigationInfo` DataTable 与 `default`、`catalogBindings` 视图存在；目录及 DevSystem 已证明原 DataView 能派生查询视图、沿用原过滤并核字段权限。这说明过滤表达式和视图查询能力可由 SPARK data 表达。
- **本轮查明的真实阻断：**应用激活在 `LowcodePlatformApi.commitApplicationSelection()` 中先调用根解析，只有解析成功后才 `application.save()`；而 `loadLowcodeRuntimeScenario()` 要求当前正式请求 `X-AppId` 与传入 `projectId` 一致。现源码没有证明激活前可用的目标应用 DataSet owner/scope。把 7AB DataView 直接插入根解析会借用未经证实的请求身份，或要求提前改写应用上下文，从而改变“根解析失败时不切换当前应用”的既有状态语义。
- **迁移门槛：**先确认服务端认可、可在应用选择提交前使用的导航 DataSet owner、`X-AppId` 规则和行/字段授权投影；再以真实 DataView 查询核对当前 root 查询结果。通过后实施 DataView resolver，保留 DataView 原有过滤并叠加两项条件；验收零根/多根、主键与目标应用归属、字段不可读、过期请求和失败时原应用上下文不变。不得只加 mock 测试或补一个 7AB 视图就声称迁移完成。
- **本轮交付：**只读源码追踪及低价模型独立复核，无认证、正式查询/写入、产品代码或测试变更，也未修改/启动/部署 Java。当前未找到满足上述门槛的安全实现切片；唯一总账保持 active，下一步由真实 bootstrap owner/scope 合同取证解锁。

### 2026-10-28 app-less 根 DataSet scope 可行性复核

- **接口现状：**`DataSpaceRequestScope` 结构允许传入不带 `X-AppId` 的请求头，底层 DataView query owner 会保留调用方提供的 headers；这只证明传输层可表达此类 scope，不证明当前产品或服务端授予了平台根 scope。生产 `LowcodeApi.readRequestScope()` 要求登录态、已选应用和租户；DataSpace design 读取、设计会话及 pagedata 路径也绑定该 scope/应用文件 owner。
- **根目录合同缺口：**旧 `listApplications()` 仅传 `x-FormKey: 7AB...`，历史根请求 61 行；D99 DataView 1 行来自另一应用 scope，不能当成同范围等价或权限证据。现有源码没有可获取平台/app-less `DataSpaceRequestScope` 的正式 API，也没有该根目录的 pagedata/DataSet owner。`LowcodeDataSpaceAssembler` 只装配已有身份，不创建请求授权。
- **实现门槛：**服务端或正式平台合同须提供可验证的根 owner、认证 scope、pagedata 身份及行/字段授权投影后，才可在该 owner 下绑定 `Base_AppSystemList` 并以 `PageRuntime → DataSet → DataView` 迁移根目录。不得自行构造无 `X-AppId` scope、借用 7AB/D99/0C70，或把旧 API 包入 DataView executor。
- **状态：**当前 SPA browser inventory 无可复用标签；此前用户给出的 `领码科技/wangtao` 已尝试并收到凭据错误及剩余次数提示，本轮未再次发送凭据。最近连续源码复核均受同一正式 bootstrap owner/scope/授权合同缺失限制；本轮不改产品代码、正式数据、测试或 Java，不以 mock 证明服务端支持。总体目标未完成；后续需有正式 owner/scope 合同，或有效认证会话可供只读取得该合同证据后继续。

### 2026-10-28 数据游离下一切片复核与 SPA 状态复查

- **低价模型盘点及主控复核：**独立只读审计当前 HEAD `8b21dd5d9`，确认仍有真实 `listApplications()` 消费者：根 `AppList.vue` 无 `blueprintScenarioId` 时回退至该 API，`PlatformApps.vue` 投影应用列表，`project-settings.ts` 用它校验目标应用，运行时跨项目路径也会调用。当前没有正式 app-less DataSet owner、scope 与服务端行/字段授权合同；7AB 与 D99 的查询不等范围。不能将这些调用包装进 DataView 或借用应用 owner 伪造统一。物理数据库预览的 GetData 位于 DataView executor 存储适配内，不能仅因内部 HTTP 就删掉；其资源身份、稳定主键与服务端授权合同仍是独立缺口。未找到能脱离外部合同缺口而安全闭环的代码实施切片。
- **自动化回归：**主控执行 `pnpm exec vitest run tests/app/views/tenant/app-list-dataview.test.ts --reporter=dot`，1 个文件、8/8 测试通过。运行时输出了 Vue Test Utils 未注册 Element Plus 组件及路由无 `/target` 匹配等夹具警告；不影响用例退出状态，也不作为真实 SPA 交互证明。
- **SPA 观察边界：**IAB 清单当前显示标签标题“应用列表 - SPARK”、路径 `/t/NewApp/homepage/app-list`。尝试按标签 URL 附着时 `cua.getTab` 返回 `browser.user is unavailable`；因此本轮只确认浏览器清单所示页面位置，未读取 DOM、网络请求、正式 DataView 回包或授权字段，也未证明该状态可执行后端查询。没有通过当前标签执行数据读写。
- **本轮交付：**只更新本台账；工作树开始时干净，未改产品代码、测试、正式 DataSpace/业务数据或 Java，未发起登录或服务端写入。用户已提供的测试账号不再要求重复提供；此前凭据失败与剩余次数记录保持有效，不盲目重试或自动切换另一账号。整体 SPARK data 唯一通道目标继续 active；优先解锁正式 root owner/scope/权限合同，获得有效 SPA 数据证据后再迁移真实消费者。

### 2026-10-28 业务 Feature 数据通道复核

- **审计范围与证据：**低价模型只读盘点 `src/views/features/` 业务页，主控复核当前源码。该目录当前主要含 data-platform 与 integration；没有发现 Vue 页面直接调用 fetch/axios/HttpClient 或 lowcodeApi 读写业务记录。结构化配置资源专题从 `lowcode-data-space-runtime` 装配正式 DataSet，再由 `staged-design-file-view.ts` 把文件配置读取/保存放入 DataView executor；其单行身份、scope 失效、保存后原 scope 回读比对均在适配层。API 管理页构建真实 `PageRuntime`、按场景装配 DataSet 并以 DataView 操作。WorkflowDesigns 也注入 PageRuntime，通过正式文件 DataView 查询，文件 API 属 executor 内的存储适配。上述静态链路没有发现页面另建业务查询或保存器；仍须用真实服务权限及回执验收，自动化夹具不能代替线上证明。
- **平台面数据分类：**尚存 `listApplications()` 的根首页、PlatformApps、项目设置及跨项目运行时消费者均是实际目录读取，但各自缺同一宿主可用的 DataView owner/scope/字段授权合同，不能借用隐藏应用管理页或数据空间目录的视图。`getEnterpriseInfo()` 只归一化当前 session 的 `enterprise.raw`，企业列表/登录/注册调用属于认证或会话投影；CacheManager 的服务端缓存计数和浏览器本地文件缓存属于运维状态/本地存储，不据此强行改成业务 DataSet。PlatformTenantManagement 当前展示的是单一登录企业投影，其写操作被治理门禁拒绝，不证明存在平台租户 CRUD 业务表。
- **实施裁定及后续：**本次全域追加盘点仍未找到具备已确认 owner、scope、授权和真实提交合同的立即可迁移切片；不通过 fail-fast、DataView 包装或删除页面入口伪造统一成果。首要解锁项仍是正式 app-less/root DataSpace 身份及服务端授权投影；取得后逐消费者恢复标准组件直接绑定、消除旧旁路并做完整 SPA 烟测。当前 Feature 资源适配器保留，不能因为 executor 内最终需要 HTTP/文件 owner 而被误判为页面直连。
- **本轮变更与验证：**只追加本台账；低价模型及主控均未访问网络/浏览器/正式服务，未修改产品代码、测试、正式配置、业务数据或 Java。前一轮针对 `app-list-dataview.test.ts` 的 8/8 自动化结果仍只覆盖 AppList 生命周期/映射，不构成本次 Feature 整体验收。总体唯一 SPARK data 目标保持 active。

### 2026-10-28 Workflow 文件编辑经 DataView 保存 RED

- **候选及现状：**Workflow 文件读取已沿正式文件 DataView 和 PageRuntime 运行；现有 `LowcodeDesignFileUpload.uploadWorkingText` 可执行工作文件上传并对原字节读回，`PageToolFilesDataView` 已有 DataView 保存、基线冲突与未知回执核验模式。Workflow 的 DataView 目前将 `content` 设为只读且没有 `save` executor；`WorkflowDesigns.vue` 的已应用设计/Definition 草稿仍保存在 `currentDocument`/本地 JSON 文本，服务保存函数硬拒绝。可实施前提是同时接入 DataSet 保存并同步已应用编辑状态，不接受只给原 API 加 DataView 外壳。
- **RED 验收：**新增 `tests/runtime/auth-nav/workflow/agent-workflow-file-resource.test.ts` 的既有 design/definition 单文件提交合同用例及原始输出 `evidence/agent-workflow-file-dataview-save-red-20261028.txt`。主控复跑结果 25 项、16 通过、9 失败、退出码 1；失败明确落在 `content` 当前拒写及缺少 DataView 保存 owner。夹具用正式 `LowcodeDesignApi` 与独立 `LowcodeDesignFileUpload` 类型，包含匹配的读取/回读基线、冲突、scope 改变、未知结果不重传和 dirty 保留断言。RED 仅证明目标当前尚未实现，不证明后端真实上传验收。
- **实施范围：**低价实施者已获准实现仅限已有 design.json/definition.json 行的 DataView 内容更新；须把 DataView 未提交状态作为持久化草稿真源，按原 DataView 目标提交，冲突/未知/回读错误保留 dirty；不实现 create/delete/publish。主控接手独立复核、页面生命周期测试、目标门禁、SPA 验收与交付台账。当前测试与证据尚未提交；本条没有产品代码、正式文件、业务数据、浏览器请求或 Java 改动。

### 2026-10-28 当前会话复核与 Workflow DataView 回归

- **当前代码核对：**当前 `HEAD=ac3d0ac5c3aa291e58769b261ae28d981ef45b90`，上游一致，工作树干净。较早的 Workflow 保存 RED 段落已被前置的 `55ad0a6f3` 实施及状态说明取代；重复实现已停止。`WorkflowDesigns.vue` 将 design/definition 内容写入原 DataView 编辑覆盖，并通过 `DataSet.saveChanges({views})` 提交，文件上传只留在正式 DataView executor 存储适配层。
- **主控复验：**重新运行 `pnpm exec vitest run tests/runtime/auth-nav/workflow/agent-workflow-file-resource.test.ts tests/ui/views/workflow-designs.test.ts --reporter=dot`，2 个测试文件、51/51 通过。输出含测试夹具的 Vue Router “无 active route record”警告，不影响退出码；本轮未修改产品代码，也未运行 Java。
- **本次 SPA 会话边界：**为检查会话状态，新建 IAB 标签访问应用目录路径后被重定向到公开平台首页，页面显示登录链接；这只证明新标签没有可用登录态。旧 SPA 标签仍无法由自动化附着（`browser.user is unavailable`）。本轮没有再次提交凭据，没有业务数据查询/写入或正式 DataSpace 保存；不将前述自动化回归当作真实 SPA 烟测。继续沿用用户已提供的账号授权，不要求重复提供；此前账号认证失败及剩余尝试次数记录仍然有效，不盲目重试。
- **后续队列：**Workflow 编辑保存仍需 authenticated SPA 对真实文件进行查询、编辑、DataView/DataSet 提交并关闭重开读回；旧标签附着恢复或获得有效 SPA 会话后继续。其它尚存目录及物理资源旁路，仍必须先取得各自正式 owner、scope 与服务端行/字段权限合同，再迁移并移除旧业务入口。总体 SPARK data 唯一通道整合保持 active。

### 2026-10-28 认证成功与 7AB 数据空间现场复核（更正上条会话状态）

- **认证纠正：**上一条只记录了新开未认证标签；随后使用用户本任务明确提供并授权的 `领码科技 / wangtao` 凭据，通过当前登录页一次提交成功，SPA 显示用户“王涛”并进入 NewApp 应用目录。此前同一任务的失败认证记录不能覆盖本次成功会话；本轮不再重试登录，不记录密码。
- **真实 SPA 只读核验：**进入 `D99A1DCE9894698799101EFD70F8FC76` 元数据管理应用，打开用户先前给出的数据空间目录路由；按 7AB ID 的正式 DataView 目录过滤返回唯一“功能管理”空间（ID `7AB874097A1E8711A42FD845939A6E05`）。设计器显示 24 个模型，其中 `Base_AppSystemList` 绑定 `QYVirtualPlat.Base_AppSystemList`；其“数据视图”页当前没有已登记的命名视图，提示需选择或新增视图。没有新增/保存视图、修改模型输出、保存业务记录或调用 Java。
- **切片裁定：**该现场确认 7AB 模型/空间 owner 存在且设计页可通过正式 SPARK data 打开，但不解决静态 `/app-list` 的 homepage/app-less 请求 scope，也未取得根目录服务端行字段授权；因此不能把 7AB 借给根目录，也不能以新增命名视图代替缺失的 root owner。后续要么先取得平台正式 root scope/授权合同，要么按另一个真实、已具备 7AB scope 的消费者评估视图用途；本次没有证据允许保存共享定义。
- **继续状态：**当前 IAB 的已认证 SPA 标签已标记留存供后续烟测。本轮只读登录及设计核验；Workflow 两组测试仍为 51/51；唯一台账已提交推送 `2e415370f` 后追加本条更正，待本条再次收口提交。整体 DataSet/DataView 唯一通道目标继续 active。

### 2026-10-28 Base_AppSystemList DataView 正式预览结果

- **查询与结果：**在 D99 数据空间设计器中打开正式 7AB `Base_AppSystemList` 模型的“预览”，执行未加过滤条件的单表 DataView 查询。SPA 预览正式返回 1 行：`rowid=D99A1DCE9894698799101EFD70F8FC76`、`AppName=元数据管理`，总数 1。模型绑定源为 `QYVirtualPlat.Base_AppSystemList`；DataView 页仍提示当前没有已登记的命名视图。
- **结论：**这是 D99 当前应用 scope 内的真实只读结果，不等于 root `/app-list` 的全局应用目录；与此前根目录 61 个应用的服务范围不可替代。保留 7AB 模型与现有 API，不将它绑定给 `homepage`，不添加没有真实 D99 消费者的共享视图，不改 `IsSys` 等模型输出。此处实际证明“模型 owner 已有、视图配置缺失”，同时证明单靠 DataSpace 设计无法创建 root owner/scope/权限。
- **状态：**只执行 DataView 查询，未保存设计、修改模型字段、写业务记录或触碰 Java。工作流 DataView 测试 51/51 通过；当前代码与 `origin/codex/ai-data-entry` 同步到 `770cad2225ac706ac16ce5e789e6ba6e87cd9e40`，本条待提交推送。后续仍须取得平台正式 root owner、scope 与权限合同，或切换到明确的 D99 范围消费者后再补视图并实施迁移。

### 2026-10-28 Workflow DataView 页面 owner 生命周期验收

- **低价实施与主控复核：**仅在 `tests/ui/views/workflow-designs.test.ts` 增加两条生命周期用例，没有生产代码改动：页面卸载后 owner 工厂才返回时，late owner 被销毁且不执行目录查询；owner 已附着后卸载时，精确销毁该 owner 和其 `PageRuntime`。低价提交 `f32f7565dc938ee646624d2433d5baf4d3b0f190`。主控复跑 `pnpm exec vitest run tests/ui/views/workflow-designs.test.ts --reporter=dot`，24/24 通过；`pnpm run typecheck`、目标 ESLint、`git diff --check HEAD~1 HEAD` 均退出 0。测试输出有既存 Vue Router 无活动路由夹具警告及 esbuild/oxc 配置提示；无失败断言或 runner error。
- **复核限制：**针对手动刷新过程中卸载的 pending 请求，实施者未能建立可靠的第二次刷新测试夹具，已移除该用例；本次不证明该路径的关闭保护/异步 toast 行为。自动化夹具只证明 owner 生命周期，不证明已认证 SPA、服务端文件保存回执或关闭重开读回。
- **SPA 会话与账号：**用户已在本任务授权测试账号，不再要求重发。当前浏览器清单列出应用列表和数据空间管理标签；`cua.getTab` 均因 `browser.user is unavailable` 不能读取页面。Computer Use 登录对话框自动化被技能的非可绕过约束禁止；本轮没有自动填登录表单、没有执行正式 DataView 查询/写入，也未清除已有测试账号或业务记录。
- **交付及后续：**实现提交 `f32f7565dc938ee646624d2433d5baf4d3b0f190` 已推送到 `origin/codex/ai-data-entry`；唯一台账本条随下一提交推送。真实 Workflow SPA 编辑/取消/保存/重开读回、AI 批量录入真实业务验证、根应用目录及其他平台消费者的正式 owner/scope/字段授权合同仍未完成；未改、启动或部署 Java。总体 SPARK data 唯一通道目标保持 active。

### 2026-10-28 Workflow 手动刷新卸载隔离

- **低价实施与主控复核：**针对上一轮未能覆盖的“手动刷新进行中卸载”补充 RED 用例，精确点击目录工具栏刷新，卸载页面后拒绝待处理请求，稳定复现旧实现仍弹出目录错误。低价模型只修改 `WorkflowDesigns.vue`：刷新完成、失败与 finally 均校验组件仍活动且当前 owner 身份未变；失效结果不弹提示、不递增目录修订号，也不更新已销毁页面的加载状态。测试仅改进按钮 stub 对 `loading` 状态的模拟并补 1 个回归用例。
- **自动化验证：**`pnpm exec vitest run tests/ui/views/workflow-designs.test.ts --reporter=dot` 25/25 通过；`pnpm run typecheck` 退出 0；`git diff --check` 退出 0。测试输出仍有既存 Vue Router 无活动路由夹具警告及 esbuild/oxc 配置提示。
- **SPA 与交付边界：**本次没有执行真实 SPA 文件查询、保存或关闭重开读回；自动化页面附着限制仍在，用户已授权的测试账号不再要求重发。未修改、启动或部署 Java；仅合入 SPA 生命周期边界修复，不宣称后端 DataView 写回或 B1 完整验收通过。整体 SPARK data 唯一通道目标保持 active。

### 2026-10-28 下一条 DataSet 迁移切片复核

- **当前基线：**复核开始时 `HEAD=0910a978a8136f33a0652875cca412ef9955638a`，与 `origin/codex/ai-data-entry` 一致、工作树干净。IAB inventory 仍列出应用列表与 D99 数据空间标签；通过对应标签读取页面时返回 `browser.user is unavailable`，故不能由标题/URL推断当前认证态或服务回包。本轮不重发凭据。
- **低价模型只读审计与主控交叉复核：**未发现同时具备正式 DataSet owner、宿主身份、scope 和写权限依据的下一安全切片。最接近的 DevSystem `NavHostProjectPicker` 已用 `7AB...@Base_Navigation_DataRelation@default` 查询关系，再按正式绑定加载候选 DataView；生产接线依赖 `prowid=appworks-tool-dev` 的关系行。此前认证态 SPA 已正式确认该目标 0 行，且 `03D8...` 候选空间未能在 D99 目录确认，不能猜空间或写关系。`configureNavHostProjectRelation()` 目前只供测试调用，虽会预检 `newRowFieldAccess` 并仅 `DataView.addRow` 暂存，但夹具不证明正式写权限或服务端回执。
- **自动化与当前路径：**`pnpm exec vitest run tests/app/dev/nav-host-project-picker --reporter=dot` 3 个文件、23/23 通过，只证明目标身份、候选投影及关系命令的本地合同；不证明正式服务授权或项目切换现场。真实切片须先在已可读取的认证 SPA 中核对当前导航关系目标行、关系字段新增权限及真实候选空间/字段。得到正式依据后才将关系配置接入绑定 DataView 并走 DataSet 保存/取消；否则保留现有入口，避免借用 D99/90A8 候选或构造 DataView 包装旧 API。
- **交付边界：**本轮只读，未改产品代码、正式数据、测试或 Java。账号已由用户提供并授权，不要求重发；工具当前无法附着浏览器标签，因此不声称已登录或完成真实烟测。下一步保持整体 owner 盘点，优先取得 NavHost 正式 owner/权限证据；根应用目录、导航根、物理表预览 executor 的既有独立差距仍按各自合同处理。总体 SPARK data 唯一通道目标继续 active。

### 2026-10-28 SPA 会话可访问性续验

- **当前会话证据：**刷新浏览器 inventory 后仍列出原应用列表与 D99 标签；按完整 D99 URL 再次附着仍返回 `browser.user is unavailable`。另经用户可见 IAB 打开同一 SPA 数据空间路由，新标签被重定向到公开“平台首页”，显示登录链接。故本次无法读取原标签页面或确认其认证态，也未取得 NavHost DataView/字段权限回包。
- **安全边界与继续条件：**computer-use 技能明确禁止自动化用户认证表单。本会话已使用用户提供的测试账号授权上下文，不要求重发、不自动填表或盲目调用登录请求。必须先由平台提供可供当前工具附着的既有认证 SPA 会话/浏览器能力，再继续真实只读 DataView 取证；之后按正式服务范围和授权决定能否接入 DevSystem 项目关系。此技术阻断重复出现，低价源码审计也未找到可绕过它且满足 owner/scope/权限合同的代码切片。
- **本次操作：**仅打开用户本地 SPA 路由并读取可见首页，未登录、未请求正式 DataView、未执行项目切换/查询/保存或其它业务数据写入；没有代码、正式数据或 Java 变更。总体目标未完成，唯一台账保持 active，现场证据未被历史烟测替代。

### 2026-10-28 ProjectPlanning DataView 输入切片复核与当前会话续查

- **实施候选复核：**低价模型复核 `runProjectPlanningAiSession()` 的真实 inline DevSystem 调用链：它把当前 `BlueprintWorkspaceDataView` 的授权树结果同步进同一个 `ProjectWorkspace`，再通过领域输入投影生成 AI payload；没有第二次远端查询。移除内存投影会失去 DataView 当前未证明提供的项目级 description fallback、projectInfo/root 附件引用优先级，以及导航行 `planningAttachmentRef`。候选当前不满足语义等价门槛，不改源码、不添加通过夹具包装旁路的测试。
- **后续解锁合同：**先从正式 DataView 元数据、投影与授权回包证明 `planningAttachmentRef` 的可读字段归属，并明确项目级 description 与 `projectInfo.planningAttachmentRef` 的正式 SPARK data 来源；随后逐项验证 root-description 优先级、项目描述 fallback、附件优先级、节点输入投影和 scope 过滤，才可重构输入数据链。详细证据与路径见 历史证据「planning-dataview-slice-current-report.md」— 路径 `evidence/project-blueprint/planning-dataview-slice-current-report.md`（当前仓库未保留）。
- **主控回归：**复跑 `pnpm exec vitest run tests/app/services/project-planning-blueprint-diff.test.ts tests/app/services/project-planning-ai-runner.test.ts tests/app/services/project-planning-agent-run-provider.test.ts --reporter=dot`，3 个文件、27/27 通过，确认本地项目策划输入/运行编排现有合同。测试只覆盖夹具，不证明线上 DataView 授权投影或真实 AI 执行。
- **当前工具/浏览器证据：**刷新 CUA inventory 后仍可见 SPARK 应用列表标签 `http://127.0.0.1:5273/t/NewApp/homepage/app-list?__sparkNavigationId=appworks-tenant-app-list`；按已知标签 ID 读取页面再次返回 `browser.user is unavailable`。因此没有读取该标签 DOM、执行认证请求、正式 DataView 查询或业务写入。用户已提供账号及继续授权，不再要求重复提供；不自动填写登录表单。
- **本轮交付边界：**基线 `HEAD=9715f26461ec6222e5bd226101553d3621e03620`，与 `origin/codex/ai-data-entry` 同步、初始工作树干净。仅新增本候选的只读证据报告及本台账记录；未改产品代码、测试、正式数据或 Java，未运行测试。整体 SPARK data 唯一通道目标继续 active；真实 SPA 烟测仍待可附着的认证会话。

### 2026-10-28 Workflow Definition 编辑器绑定收敛

- **业务与数据链调整：**`WorkflowDesigns.vue` 现有 `definition.json` 编辑界面改用标准 `RendererForm` / `FieldJson`，绑定正式 `AgentWorkflowFiles@definition` DataView 的 `currentRow.content`，完整 DataView key 由 `buildDataViewKey` 构造。打开时不再把正式值复制到页面文本草稿；字段编辑经 `FieldJson` 写入同一 DataView editing overlay，显式保存仍沿现有 DataSet `saveChanges`、正式回执与未知结果重试链处理。现有保存只覆盖目标文件 content；关闭确认仍丢弃 DataView overlay。缺少 definition 文件时继续提供本地预览且拒绝保存，不新增记录、不扩大文件 owner 能力。未改后端 Java、权限守卫、owner 存储适配或其他页面数据入口。
- **合同与测试：**依据组件 ClassModel 正式 `FieldJson` 属性合同（`dataViewKey/dataMember/dataField/readonly`）及页面宿主真实 owner 绑定，不改公共 ClassModel 声明，无需刷新生成物。TDD RED 原始输出保存在 历史证据「workflow-definition-dataview-edit-red-20261028.txt」— 路径 `evidence/workflow-definition-dataview-edit-red-20261028.txt`（当前仓库未保留）。实施者测试 `workflow-designs.test.ts` 27/27 通过；主控相关聚焦回归 `workflow-designs`、workflow file resource、`field-json` 三文件 84/84 通过，检查绑定 key、DataView 同源值、无初始脏状态、编辑 overlay、未知回执锁定/重试不重传、取消恢复及缺失文件不写入。
- **工程复核与门禁：**主控复核并修正 `RendererForm` 非正式 `readonly` 属性、改用正式 `buildDataViewKey`；`pnpm run typecheck` 通过，`pnpm exec eslint src/views/app/WorkflowDesigns.vue tests/ui/views/workflow-designs.test.ts --max-warnings=0` 通过，`pnpm run verify:rules` 通过（AI model spec 保留 2 条已有警告、1 条提示），`pnpm run build` 通过（Vite 输出既有 dynamic import 分块警告）。`git diff --check` 通过。
- **旁路回归缺陷：**包含在最初扩展聚焦回归中的未改文件 `tests/ui/field/choice/field-independent-binding.test.ts` 有 1 条失败（预期 `A`、实际 `DECOY`）；同一测试单独运行仍失败，改动不触及该文件，登记为独立绑定缺陷继续查，不把它描述为通过或归因于本切片。
- **真实 SPA 验收与交付：**当前 IAB 控制接口仍返回 `browser.user is unavailable`，本轮没有读取正式 DataView 页面、执行真实保存或关闭重开读回；用户已提供测试账号并授权，不再次索取，也不自动填认证表单。故本切片自动化通过，真实 SPA 验收未完成。工作仅限页面、测试及本记录，没有正式业务数据写入或 Java 改动；提交推送待本轮确认完成后执行。

### 2026-10-28 标准字段 DataView 行作用域身份修复

- **基线与 RED：**从推送基线 `3e1a1cd05` 开始，原先已登记的 `field-independent-binding.test.ts` 独立失败再次复现：标准字段将父级同空间注入的 decoy `DATA_ROW` 显示为 `DECOY`，而显式 `dataViewKey=A@Input@default` 应读取 A 的正式 currentRow。初步成员判断又暴露 HostScope/FieldScope 镜像丢失真实 DataView 行身份；修复前标准 children renderer 测试显示 currentRow 而非所选 scoped row。RED 原始输出保存在 历史证据「field-independent-binding-red-20261028.txt」— 路径 `evidence/field-independent-binding-red-20261028.txt`（当前仓库未保留）。
- **实施及身份合同：**低价模型修复 `row-mirror-sync`、`RendererHostScope`、`RendererFieldScope` 和字段绑定行解析。scope 仅在解开镜像后的对象仍是当前 `DATA_SOURCE.rows` 内的同一对象时保留来源身份；跨视图或非成员 decoy 使用绑定 DataView 的 currentRow。`syncReactiveRow` 省略参数继续兼容既有 marker 链，显式 `false` 现在会清除 marker；FieldScope 反向同步亦检查 model 身份。标准组件属性/公开合同未改，无新增请求、数据权限逻辑或页面数据副本；字段仍从 DataView 读写。没有改 Java 或写正式数据。
- **主控验收：**`field-independent-binding.test.ts`、纯 `field-row-scope.test.ts`、`row-mirror-sync.test.ts`、标准 `renderer-form-detail.test.ts` 共 4 文件/47 测试通过；主控复跑 `pnpm run typecheck`、8 文件目标 ESLint、`pnpm run build`、`pnpm run verify:rules` 与 `git diff --check` 均通过。正式规则检查的 AI model spec 保留已有 2 条警告、1 条提示；build 保留既有动态导入分块警告。
- **独立既有失败：**主控单独复现 `tests/ui/field/value/field-basic-value-controls.test.ts` 1 项失败、19 项通过。它调用 `DataView.addRow({id:'new'})` 直接提供正式主键，触发 `DATA_VIEW_NEW_ROW_IDENTITY_REQUIRED`；该用例及生产路径没有在本切片修改，仍单独登记为测试夹具与 DataView 身份 API 合同未对齐，不计入 47 项通过结果。
- **真实 SPA 边界与交付：**用户已在本任务提供并授权测试账号，不再要求重复提供。按 Computer Use `SKILL.md` 的“Do not automate user authentication dialogs”硬性规则，本轮不能自动填写/提交登录表单；当前会话没有可直接附着的认证 SPA 句柄，因此没有真实在线查询、修改或写入回执，真实 SPA 验收仍未完成。自动化浏览器状态检查不能替代服务端证明。总体唯一 SPARK data 目标保持 active。

### 2026-10-28 字段新增行测试夹具身份合同修正

- **原因及修正：**主控单文件复现 `tests/ui/field/value/field-basic-value-controls.test.ts` 有 1/20 失败。用例为检查正式派生列在“新增行”上的只读行为，fixture 却通过 `DataView.addRow({id:'new'})` 将主键当普通业务字段提交；DataView 按合同拒绝 `DATA_VIEW_NEW_ROW_IDENTITY_REQUIRED`。确认该查询上下文已有 `primaryKeyField=id`、`allowAdd=true` 与正式 `prepareNewRowWithIdentity` 合同后，测试改为 `addRowWithIdentity({field:'id', value:'new'}, {})`，保留新增行普通字段可编辑、派生字段只读的原意。只有测试文件更改，没有生产代码修改；RED 输出见 历史证据「field-basic-value-controls-red-20261028.txt」— 路径 `evidence/field-basic-value-controls-red-20261028.txt`（当前仓库未保留）。
- **验证：**主控运行 `pnpm exec vitest run tests/ui/field packages/spark-data/src/tests/data-view/data-view-editing-checkpoint.test.ts --reporter=dot`，23 个文件、278 项通过；目标 ESLint 和 `git diff --check` 通过。此结果覆盖先前的标准字段绑定及行作用域回归；不代表真实 SPA 后端回包验收。
- **边界：**本条是正式 DataView identity API 的测试适配，没有新增数据通道、正式数据写入或 Java 变更。SPA 登录对话框仍受 Computer Use `SKILL.md` 禁止自动化认证约束，不再次要求用户提供已给账号。总体目标保持 active，下一优先级仍是获得可附着的正式 SPA 认证会话并继续 root owner/scope 取证。

### 2026-10-28 DevSystem 版本快照创建改走 SPARK data 命令视图

- **实施：**`DevFileEditor` 创建版本快照不再直接调用 `host.createRemotePageVersion`。在工作文件先保存且确认未在保存期间继续编辑后，调用 `useDevState.createPageToolSnapshot`，使用已有 `PageToolFilesDataView` 命令行和 `DataSet.saveChanges`；命令 owner 保持原有未知回执核验、正式回执检查及原文/目录回读。快照路径固定为版本目录读取合同要求的 `${projectId}/${pageId}`，异步期间复核项目、页面、文件、导航节点身份。RED 原始输出为 历史证据「dev-file-version-create-dataview-red-20261028.txt」— 路径 `evidence/dev-file-version-create-dataview-red-20261028.txt`（当前仓库未保留）。
- **主控验证：**`pnpm exec vitest run tests/app/dev/file-versions/dev-file-editor-versions.test.ts tests/app/dev/page-tool-files-command.test.ts tests/app/dev/file-versions/blueprint-workspace-delivery.test.ts --reporter=dot` 3 文件、80/80 通过；`pnpm run typecheck`、目标 ESLint、`git diff --check` 退出码均为 0。测试输出包含现有 Vue Test Utils 未注册 Element Plus 组件警告，不影响断言和退出码。没有更改 Java、正式 SPARK 数据或页面工作文件。
- **未闭环项：**版本恢复仍由 `DevFileEditor` 直接调用 `host.restoreRemotePageVersion`，尚无经 DataView/DataSet 提交并消费恢复回执的正式命令合同；继续列为本项目数据层旁路，不宣称唯一通道已完成。真实 SPA 登录态与版本创建后的关闭/重开读回也未实测。用户已提供并授权测试账号，后续不得要求重复提供。Computer Use 的认证对话框限制下本轮未自动填写认证表单，也没有真实 SPA 请求或写入证据。
- **总体状态：**SPARK data 唯一数据通道整合继续 active；下一步优先梳理恢复命令的正式 DataView/DataSet 合同，再实施并复核，之后完成可附着认证 SPA 的真实烟测。

### 2026-10-28 DevSystem 版本恢复统一到 SPARK data 命令视图

- **实现与正式通道：**版本恢复已从 `host.restoreRemotePageVersion` 迁移到现有 `PageToolFilesDataView` 命令和 `DataSet.saveChanges`。命令核验项目/页面/文件/版本的精确身份及保存基线，经现有文件 owner 覆盖工作文件并读回；页面只有在正式回执和本地目标身份仍有效时才把结果交付给原 PageTool。删除 `PageFileApi`/`ProjectWorkspace` 的远程版本 list/create/restore 公共旁路；不改 Java、不增加页面保存器或第二份草稿。
- **未知结果与生命周期：**仅明确非零 SPARK `LowcodeApiError` 视为确定拒绝；上传后读回的响应错误按未知结果保留原命令，重试先核验原回执，不重复上传。确认写入后遇页面身份过期时保留待交付回执，DevSystem dirty/owner lease 阻止释放丢失；同 SPA scope 重开后可重挂原 DataSet 并完成本地交付。待交付期间拒绝其它会刷新共享命令视图的 `createSnapshot`、`deletePageFiles`、`restoreVersion`、`run`，防止回执行被清空。
- **RED、回归与复核：**新增 RED 原始输出 `dev-file-version-restore-dataview-red-20261028.txt`、`dev-file-version-restore-readback-red-20261028.txt`、`dev-file-version-restore-delivery-red-20261028.txt`、`dev-file-version-restore-refresh-red-20261028.txt`。主控聚焦复跑 7 个测试文件、185/185 通过；当前 `pnpm run typecheck`、目标 ESLint、`pnpm run verify:rules`、`pnpm run build` 和 `git diff --check` 通过。ClassModel 与 lowcode consumer ledger 使用正式生成器刷新。独立最终复核确认 4 个共享视图 refresh 入口均受保护，无剩余阻断项。规则扫描报告现有 AI model spec 2 条 warning、1 条 info；构建保留既有动态导入分块警告。
- **SPA 验收限制：**本轮没有真实版本恢复、保存回执或关闭重开读回烟测；浏览器当前停在 `/login`。用户此前已提供并授权测试账号，不再要求重复提供。Computer Use `SKILL.md` 禁止自动填写认证对话框，且先前尝试已记录认证失败与剩余次数，本轮不再尝试登录，避免账户锁定；自动化夹具不能代替真实 SPA 证据。
- **边界和状态：**本次只涉及 DevSystem 版本恢复链、测试、正式生成物、consumer ledger 与本台账，没有写正式业务记录或 Java。版本恢复代码自动化验收通过，真实 SPA 验收待有效已认证浏览器会话；总体 SPARK data 唯一通道仍 active，其它 owner/scope/权限合同缺口按上文队列继续。

### 2026-10-28 已认证 SPA 会话复用与 AgentWorkflowFiles 视图定义复核

- **会话状态纠正：**沿用本任务已登录的 D99 SPA 会话，页面明确显示用户“王涛”。此前 `browser.user is unavailable` 表示自动化浏览器附着接口不可用，不等于 SPA 未登录；无需再次输入账号或密码。本轮没有触碰登录表单，也没有记录凭据。
- **正式设计只读回读：**在数据空间目录打开已存在的“Agent工作流文件资源”，正式 `dataSetId=01000B6C7F84B4F1A85C91C4FC28E875`。模型 `AgentWorkflowFiles` 为资源类型 `file`、资源 ID `agent-workflow-files`，列为 `workflowId`（主键）、`fileName`、`timestamp`、`content`；`dataModelId/dataModelName` 均为空，说明这是已登记的文件资源 DataTable，而非物理数据库模型。现场设计器展示 1 个模型、1 个文件资源映射、0 条关系，未保存布局；未修改设计或保存。
- **四个 DataView 配置：**`default` 无显式查询配置，运行时沿默认值；`directory` 的正式 `queryConfig` 为 `{allPages:true,maxRows:50000}`，读取完整集合为 true，未配置过滤、排序或调用参数；`design` 与 `definition` 均禁用自动加载，`queryContext` 初值 `{workflowId:""}`，且各自声明 required `workflowId` 字符串参数。四个视图的 `fieldProjection` 均未设置。证据来自已认证 SPA 模型定义与各命名视图详情的可见字段；本轮没有点击查询预览、编辑或保存。
- **源码与低价独立复核：**`agent-workflow-file-resource.ts` 的 `executeQuery()` 对 `design`/`definition` 仅凭存在目标就传 `writable:true`；`queryResult()` 再按返回行及字段存在本地生成 `fieldAccess.write='allowed'`，并允许该行编辑。`src/platform-adapters/api/design/lowcode-design-api.ts` 文件读取 API 返回正文/目录条目，没有行或字段权限投影；现有权限 API 暴露功能标签及资源新增能力，不能代替本场景的行/字段授权。自动化用例断言的是这段本地策略，不是服务端授权回包。低价模型只读交叉复核同意：本仓 0.3 权限消费合同存在缺口，但现有证据不能断言服务端接受越权写入；目录 0 行，真实正文读写与拒绝语义未验。直接 fail-closed 禁写会改变既有编辑行为，缺少合同依据，故目前没有安全闭环代码切片。须取得正式 file-resource 权限投影，或明确文件 API 访问控制/拒绝合同与同权限适配后再实施。
- **执行与交付：**工作树起始干净，`HEAD` 与 `origin/codex/ai-data-entry` 均为 `008af6b368846f6d1da9cb5e8ae9d733a0876c4a`。本轮只读查看已认证 SPA 与源码、由低价模型作独立审计，仅更新本唯一台账；没有点击查询预览、业务数据/设计写入、Java 修改或产品代码变更。唯一 SPARK data 总目标保持 active；继续以正式 DataView/executor owner 为通道，同时阻止将本地访问投影冒充服务器授权合同。`git diff --check` 已通过；文档变更经复核后提交推送。

### 2026-10-28 AgentWorkflowFiles directory 最新服务查询失败

- **真实 SPA DataView 烟测：**沿用 D99 已认证会话，在正式 `01000B6C7F84B4F1A85C91C4FC28E875@AgentWorkflowFiles@directory` 数据视图预览中执行只读查询。界面显示 `[1003] 文件夹路径不存在`、无有效查询结果及暂无结果数据；这是可见 UI 回执，不是保存下来的原始 HTTP payload。结构化观察见 历史证据「agent-workflow-directory-query-ui-error-20261028.json」— 路径 `evidence/agent-workflow-directory-query-ui-error-20261028.json`（当前仓库未保留）。本次没有增加过滤条件，没有选择/猜造 workflowId，没有编辑或保存。
- **状态更新：**本次失败与此前 SPA 上同视图 `Loaded, 0/0` 的空集合结果不同，二者都是各自时点的真实回执；当前以本次 `[1003]` 为最新状态。不能把缺失目录折算为空集，也不能新建/上传测试文件掩盖 owner 目录未建立的问题。原始历史 0/0 证据 历史证据「data-space-workflow-directory-live-20261028.json」— 路径 `evidence/data-space-workflow-directory-live-20261028.json`（当前仓库未保留） 保留为历史状态，不再代表当前服务结果。
- **后续与验证：**需由正式工作流文件资源生命周期提供被授权的目录/真实工作流身份，或明确当前应用的正式文件路径及访问控制合同；然后再用同一 DataView 核验非空目录、正文读取与拒绝回执。服务端行/字段权限投影仍缺（见上一条），不得通过前端本地 `fieldAccess` 推断。证据 JSON 解析与 `git diff --check` 通过；本轮只改台账和观察证据，没有运行产品测试，没有 Java 或产品代码变更。

### 2026-10-28 D99 账户设置绑定查询只读核验

- 当前已认证 SPA 复用成功，导航显示“王涛”，未再次索取账号或操作登录表单。
- 对正式 DataSpace `2C76CB8B29B72CC9F566A65469BDC972` 打开“数据空间绑定查询”，可见一条绑定：`财务管理 / 资金 / 账户设置` → `vue:/finance/funds/settings/index`。
- 此结果只证明页面绑定关系，不足以推导 DataSpace owner、跨应用 scope、运行 DataView 或服务端授权；不据此补造 owner 或权限。未写业务数据/配置、未修改 Java。
- 观察细节：历史证据「d99-account-settings-binding-live-20261028.md」— 路径 `evidence/d99-account-settings-binding-live-20261028.md`（当前仓库未保留）。

### 2026-10-28 DataView 数据库预览 AjaxResult 错误回执修复与 SPA 续核

- **低价实施与边界：**由 `gpt-6-luna` 实施；物理表/视图预览的 `GetData` 位于 DataView query executor 内，是预览资源适配器而非页面另建查询入口。此路径仍未消费正式物理资源字段权限投影：当前 `readonlyQueryResult` 按响应行字段存在构造可读状态。没有正式权限合同，未猜造替代授权；此缺口继续开放。
- **实现：**预览 parser 现按仓内 AjaxResult 合同严格要求数值型 `Code`；非 200 通过 `LowcodeApiError` 进入原 DataView Failed 状态，空白错误消息沿用标准兜底。无 `Code` 的旧载荷解析保持兼容。未改 Java、服务端协议、物理数据权限或 DataView owner。
- **RED/GREEN：**新增拒绝码、错误码类型、空白消息与旧载荷测试。原始输出见 历史证据「database-catalog-preview-ajaxresult-red-20261028.txt」— 路径 `evidence/database-catalog-preview-ajaxresult-red-20261028.txt`（当前仓库未保留） 与 历史证据「database-catalog-preview-ajaxresult-green-20261028.txt」— 路径 `evidence/database-catalog-preview-ajaxresult-green-20261028.txt`（当前仓库未保留）；目标测试复核 9/9 通过。
- **基线夹具纠正：**完整数据库域初次复跑发现两个未改生产逻辑的旧测试违反 DataView 当前合同：computed 只读字段新增应 fail closed，关系新增正式主键应走 `addRowWithIdentity`。低价实施者仅更新这两个测试，不改变生产权限/身份处理。证据 历史证据「database-domain-baseline-red-20261028.txt」— 路径 `evidence/database-domain-baseline-red-20261028.txt`（当前仓库未保留）、历史证据「database-domain-baseline-green-20261028.txt」— 路径 `evidence/database-domain-baseline-green-20261028.txt`（当前仓库未保留）。数据库页面域全量复跑 `tests/runtime/page/database`：13 文件、199/199 通过，完整输出 历史证据「database-domain-suite-green-20261028.txt」— 路径 `evidence/database-domain-suite-green-20261028.txt`（当前仓库未保留）。
- **工程门禁：**主控复核后 `pnpm run typecheck`、3 文件目标 ESLint、`pnpm run build`、`pnpm run verify:rules`、`git diff --check` 通过。正式 `pnpm run generate:lowcode-contracts` 更新 `backend-api-contracts/appworks-consumer-ledger.json` 的两个行号；生成后低代码合同检查通过。规则扫描仍有既有 AI model spec 2 warnings、1 info；build 有既有 CodeMirror 动态导入分块警告。
- **真实 SPA 续核：**D99 目录总数 `1346`，首屏可见 10 条 owner 都为“未解析应用”。只读目标空间“账户设置”ID `2C76CB8B29B72CC9F566A65469BDC972` 显示 0 模型、0 输入参数、尚无视图。绑定页面事实见前条证据。本轮点击绑定应用进入“财务管理”后发生 `SCENARIO_VIEW_FILE_MISSING`/导航身份失效；这些结果没有证明 owner 或权限。详细可见回执见 历史证据「d99-account-settings-space-and-app-switch-live-20261028.md」— 路径 `evidence/d99-account-settings-space-and-app-switch-live-20261028.md`（当前仓库未保留）。
- **状态与下一步：**代码修复及数据库页面域验证完成；SPARK data 唯一通道总目标继续 active。下一步仍按 DataSpace 身份 → DataTable → DataView → consumer → 权限/回执核对，只在正式 owner/scope/字段权限可证实后补空间配置。全局 tenant owner、跨 app DataSpace 生命周期、物理资源字段权限及财务页真实实现仍未闭环；本轮未做任何正式业务写入。

### 2026-11-23 spark-lowcode-api 一次性语义退役

- **结构归并完成：**删除独立 `packages/spark-lowcode-api/`。`DataSpaceRuntimeApi`、query/save owner、权限快照、分页、graph/nested、aggregation、save receipt、unknown recovery 与 formal model contract 已并入 `spark-data`；realtime/AI 域并入 `spark-ai`；蓝图记录、验证与版本归 `spark-project-model`；wire DTO 唯一归 `backend-api-contracts`。
- **宿主边界：**旧 `src/lowcode` 更名为 `src/platform-adapters`。旧包中剩余的平台会话、设计资产、目录、权限设计、上传及特定资源适配进入 `src/platform-adapters/api`；DataSet/DataTable/DataView 业务查询与保存继续只走 SPARK Data。全仓生产/import/config 中不再有 `@spark-appworks/spark-lowcode-api` 构建入口；不存在兼容重导出。
- **实现门禁：**新增 `DataSetCommandAttempt`，将 command host 的 prepared/dispatched/unknown/confirmed 生命周期移入 spark-data 公共能力。backend parity 工具改为校验唯一合同与禁止旧包回生；ClassModel、consumer ledger、TS/Vite/Vitest/ESLint、pnpm lock 与 package index 同步更新。
- **验证：**spark-data **62 files / 1441 tests**；迁移后的 formal owner **17 files / 807 tests**；`src/platform-adapters/api` **33 files / 703 tests**；合并专项回归 **51 files / 1513 tests**。根 typecheck、lint、`verify:rules`、ClassModel/consumer ledger、frontend/package build、docs 与 `git diff --check` 均通过。全仓测试还存在与本次迁移无关的既有失败；不以局部通过替代其根因，独立登记后继续处理。
- **边界：**本批未修改或启动 Java 后端、未写正式业务数据、未宣称跨来源事务；数据库与 pagedata/文件仍分别确认真实回执。旧目录、旧包及兼容入口均已删除，不恢复为迁移壳。

### 2026-11-23 退役后的全仓回归闭环

- **继续验证结果：**将退役提交后的 13 个失败域按单控制链复核并全部修复；其中初始化视图不再重绑 DataTable owner、DevFileEditor 测试补齐 `retryableUnconfirmed`、Route/Row/表行动作占位符分别按作用域解析、组件替换后系统页 owner 失效不被自动 rematch、数组新主键自动进入显式字段投影。
- **Dataset Plan 合同补全：**`pagination/allPages/page/pageSize` 与字段级联进入独立 Plan，关系端点按内部 table key 映射正式 model；保存完成只在正式 metadata/definition clean 后发布，临时加载恢复为 Idle，非 Plan 相关视图保存不触发全量发布。
- **验证：**受限 worker 的根套件 **774 files / 12297 tests** 全通过；workspace 包 **155 files / 2448 tests** 全通过。typecheck、lint、`verify:rules`、ClassModel、consumer ledger、docs、page-thin、package/frontend build 均通过。
- **边界：**没有恢复 `spark-lowcode-api` 兼容层，没有修改 Java、没有真实业务写入；独立 Plan、pagedata 与正式数据库记录仍分别确认持久结果。

### 2026-10-28 SPARK data 后续切片复审与认证边界

- **当前基线与现场：**复核开始时 `HEAD=1835557b680381c054aa9720ee9865ff1b4b0689`，与 `origin/codex/ai-data-entry` 一致，工作树干净。当前 IAB URL 为本地 `/login`，没有可直接复用的已认证 SPA 页面。用户已在本任务明确提供测试账号和使用授权；不得再次索要账号或密码，也不在台账记录明文凭据。
- **低价模型独立源码审计：**复核结构化配置目录、tenant 应用目录、数据库物理资源预览和 DevSystem 导航关系。没有找到可在正式 owner/scope/字段权限/保存回执合同不变的前提下安全迁移的产品切片：结构化配置目录读取的是正式设计 API，尚无等价元数据 DataView 范围证明；`listApplications()` 的 tenant 62 项与正式 `Base_AppSystemList` DataView 1 项范围不等价；数据库预览 executor 仍缺物理资源字段权限合同；NavHost 关系缺正式可写行/字段授权及回执读回。不得用夹具、包装旧接口或补造 DataSpace 掩盖这些缺口。
- **认证限制：**`computer-use/SKILL.md` 的 non-negotiable 规则明确写着 `Do not automate user authentication dialogs`。即使用户提供账号，当前工具也不能代填认证表单；此前登录回执还出现过凭据错误和剩余次数提示，故本轮未重试、未发认证请求。此为本轮真实 SPA DataView 读写烟测的具体阻断，不是要求用户重发账号。
- **本轮交付与状态：**低价模型只读审计完成；主控核对当前源码、上述已提交现场证据及该认证规则。没有修改产品代码、测试、正式 DataSpace/业务数据或 Java，也未运行测试。唯一台账已记录仍需服务端正式 owner/scope/权限合同与可供工具附着的认证会话；总体 SPARK data 统一目标保持 active。下一可执行项是获得平台提供的可附着认证会话或正式合同证据后继续查询，再按真实结果实施；在此之前不猜测配置和授权。

### 2026-10-28 DevSystem 平面候选尊重 DataView 分页

- **当前基线与现场：**本轮从 `HEAD=cb7f5b96d754da54afa4fdc8f6ffc7accf9607f6` 开始，远端一致。浏览器清单实际列出 D99 数据空间和平台首页标签，但读取 D99 标签返回 `browser.user is unavailable`；不把标签列表当成已认证/可读，不提交登录请求。用户此前明确提供并授权测试账号，不再索取凭据。
- **合同依据：**正式 DataView `queryConfig` 决定分页或全量读取；标准 `RendererTable` 直接消费所绑 DataView 的 page/pageSize/total 并用 `setPage/setPageSize` 翻页。`DataView.queryOptionRows()` 在同一已绑定视图上执行保留原过滤条件的附加查询，要求完整结果、字段已声明/可读且当前身份/定义未变化。树候选仍必须读取完整集合才能验证父项、重复值和循环；宿主关系必须完整读取才能确认当前导航恰有一行。
- **低价实施与主控修复：**平面候选不再强行把 DataView 改成 `allPages=true`，也不要求首屏行数等于全体 total；标准表格按正式 DataView 配置分页。用户打开候选前，同一 DataView 用 `valueField eq selectedValue` 进行完整精确核验，结果必须恰好一行且主键、值匹配当前选择；同时复核视图/模型/空间/导航/当前行身份。查询失败、无匹配、重复结果、分页后旧行失效、核验期间更改选择均拒绝；busy 从核验开始覆盖到切换结束，阻止重复提交。树候选保留全量模式和原层级校验。不新增 owner、数组数据源、HTTP 入口或持久化查询配置。
- **自动化验证：**低价目标文件复跑 3 个测试文件 29/29；主控独立复跑当前目录 3 文件 30/30、目标 ESLint `--max-warnings=0`、`pnpm run typecheck`、完整 `pnpm run verify:rules` 和 `pnpm run build` 均退出 0。完整规则检查保留既有 AI model spec 2 warnings/1 info；build 保留现有 CodeMirror ineffective dynamic import 警告。测试输出位于 历史证据「devsystem-nav-host」— 路径 `evidence/devsystem-nav-host/`（当前仓库未保留）；其中首份 `red.txt` 失败来自原树测试对既有 `allPages=true` 行为的旧断言，不计作本次分页实现的有效 RED 证明，测试期望已纠正并由后续 GREEN 覆盖。
- **未完成与交付边界：**真实 1335 条候选 DataView 的分页/`queryOptionRows` 精确过滤仍未在 SPA 验证；`appworks-tool-dev` 关系仍无正式配置行，候选 DataSpace/模型/字段与写权限/保存回执合同缺失，因此本切片不宣称 DevSystem 项目切换可用。没有写正式关系、业务数据或 DataSpace，也未修改/启动/部署 Java。此切片已由主控复核；待提交推送。总体 SPARK data 统一目标保持 active。

### 2026-10-28 SPARK data 全域下一切片复核

- **基线复核：**当前工作树干净，`HEAD=ebf2248f77e4de99d6e6107c12b2325418674bd3`，与 `origin/codex/ai-data-entry` 一致。NavHost 平面候选分页切片已在该基线中，不重复登记或改写。
- **当前源码审计：**独立只读源码审计重新检查生产调用者后，未找到同时具备正式 DataSet owner、查询 scope、服务端行/字段授权和真实保存回执合同，且能据此安全移除旧业务旁路的新切片。重点未决面为平台应用目录（`AppList.vue`、`PlatformApps.vue`、`project-settings.ts`、`lowcode-runtime.ts`）、数据库物理预览 executor、`AgentWorkflowFiles` 文件资源、结构化配置目录和财务账户设置绑定。它们各自缺 owner/scope 等价证据、物理资源授权、文件目录/权限回执或正式模型视图；具体不能替换的合同按前述相应条目继续跟踪。登录/注册与缓存运维状态不强行改造为业务 DataView。
- **SPA 工具现场：**当前 CUA inventory 可见本地 D99 数据空间标签；先按 inventory 编号、再按文档标识 `iab` 附着同一标签，均返回 `browser.user is unavailable`。这只证明当前自动化附着失败，不能推断标签未认证，也没有执行登录请求、正式 DataView 查询、切换或写入。用户已提供测试账号及授权，不再次索取或记录明文凭据；认证表单不会由自动化填写。
- **数据空间设计补全边界复核：**`lowcode-data-space-catalog.ts` 的正式新增链要求 `sysid` 指向当前可读 `Base_AppSystemList.rowid`，并经原 DataView/DataSet 保存；设计器能补已有正式应用 owner 下的模型、字段及视图，但不会创建 tenant/root owner。已识别的 90A8 元数据空间，其候选 DataSpace 完整集合查询仍返回 502、`sysid=homepage` 查询为 0 行，不能将它改作全局项目目录。NavHost 现有 `Base_Navigation_DataRelation` consumer 的正式目标查询也是 0 行，且新增权限/保存回执未证；当前不新增关系或补造视图。
- **下一解锁项：**优先取得平台应用目录受服务端承认的 root/app-less DataSet owner、请求 scope 和查询权限投影；随后对照目录 DataView 与旧消费者各自的范围、字段权限和保存回执，再按消费者迁移并删掉被替代路径。其他资源按其正式 owner 与拒绝/回执合同独立处理。不能用本地夹具、DataView 包装或数据空间设计来补造服务端身份与授权。
- **交付与状态：**此轮为源码/工具只读复核，仅更新本唯一台账；无产品代码或测试改动、无正式数据操作、无 Java 修改。SPARK data 唯一通道整合继续 active；真实 SPA smoke 尚未发生。定向复核依据：历史证据「tenant-app-catalog-dataspace-owner-feasibility-20261028.md」— 路径 `evidence/tenant-app-catalog-dataspace-owner-feasibility-20261028.md`（当前仓库未保留）、历史证据「devsystem-nav-host-dataspace-live-20261028.md」— 路径 `evidence/devsystem-nav-host-dataspace-live-20261028.md`（当前仓库未保留）。

### 2026-10-28 Vue/TS 数据 owner 调用点清册复核

- **扫描范围与结论：**低价模型对当前 `src/**/*.vue`、`src/**/*.ts` 做只读调用点盘点，主控用当前源码独立核对。未发现 Vue/TS 页面直接使用 `axios/fetch/apiClient.request` 发业务数据请求；`CapabilityDemo.vue` 只有注释示例。不能据此宣称全仓无旁路：SPARK 平台 API 与 DataView resource executor 是不同 owner，必须按语义分别列明。
- **仍需统一评估的应用目录：**`lowcodeApi.platform.listApplications()` 有 5 个生产调用表达式：`AppList.vue` 的无蓝图场景 fallback、`PlatformApps.vue`、`project-settings.ts`、`lowcode-runtime.ts` 跨应用启动导航，以及同文件 `projectReferences.listProjects`。这些提供真实应用目录/项目消费者，继续列作数据游离缺口；正式 tenant/root DataSet owner、请求 scope 与权限投影未确认前不能替换为借用的 app DataView。`lowcode-runtime.ts` 的 `resolveNavigationRootId` 是另一条启动导航控制面读取，单独登记，不能和应用目录视为同一查询。
- **不应机械改造成业务 DataView 的平台控制面：**登录/注册/验证码、会话/退出、企业管理 API、实时通知确认和缓存运维统计属于认证、平台控制面或运维状态；本次不把它们冒充业务行 CRUD，也不将其与 `listApplications()` 合并统计。应用目录及跨应用项目引用仍按前一项保留，不作豁免。
- **资源 adapter 与真实缺口：**`src/platform-adapters/resources/database/database-catalog-preview-view-ops.ts` 的物理 GetData 和 `lowcode-database-dataset-extensions.ts` 的目录/注册/同步等 HTTP 请求位于 DataView 命令 executor 内，不是 Vue 页面第二套提交入口；但物理资源稳定身份、服务端字段授权与真实拒绝/回执仍未证明。文件、pagedata 和模型设计 API 也需区分资源 owner 与业务 DataView，不能只看调用了 HTTP 或 lowcode API 就判定违规。
- **业务页面标准组件静态核查：**当前 `src/views/features` 有 41 个 Vue 文件匹配标准 Renderer/DataView 绑定；同一目录没有原生 `<el-table>`/`<table>` 用于业务列表。仓内原生表格命中集中于 `PlatformApps.vue`、`PlatformTenantManagement.vue`、`CacheManager.vue` 和演示 Dashboard；前两者仍须按应用/租户目录 owner 合同处理，缓存与演示不作为业务 CRUD 样板。静态检索不等于逐页确认组件消费、字段权限、取消/保存回执及真实 SPA 行为。
- **后续顺序：**先为所有 resource executor 建立“资源语义 → owner → DataView 命令/查询 → 权限/回执 → 页面消费者”逐项清册，再优先取得应用目录正式 root scope；root 合同取得后做旧目录与同 scope DataView 的逐行/字段对照，届时才迁移并删除 5 个消费者中的可等价旧路径。物理数据权限合同及工作流文件目录/字段授权继续按各自条目推进。此次只读核源码，无产品改动、测试或正式数据操作；总体目标保持 active。

### 2026-10-28 设计会话正式元数据读取复用活动 DataSet

- **问题诊断：**`browser.user is unavailable` 来自旧私有路由标签的自动化句柄失效，不代表 SPA 未登录。按标签 ID/providerTabId 获取旧标签失败；按有效 URL 获取公开标签成功。创建新标签后，通过已授权测试会话并从原生应用列表进入“元数据管理 → 数据空间管理”，动态 SPA 路由恢复可用。之后未再次索取账号或输出凭据，也未直接对业务数据写入。
- **只读 SPA 烟测：**正式目录 DataView 成功加载 1,348 行；筛选并打开“账户设置”空间（0 模型、无视图配置）及“功能管理”空间（正式 ID `7AB874097A1E8711A42FD845939A6E05`，设计面板显示 24 个模型、12 个表、11 个字典、1 个文件资源、0 条关系）。均只打开/关闭，不保存模型、布局或业务数据。该烟测证明 SPA 登录态、原生导航、目录 DataView 和设计宿主可用；未捕获本次代码变更对应的线上网络请求，所以不宣称已完成请求级真实 SPA 回归。
- **实施切片：**设计工作区装配现在把其当前 `metadataDataSet` 传至 `loadScenarioDataSet`；正式空间定义、批量模型/字段/来源读取及关系读取在该上下文中定位唯一 `modelBinding.modelName`，用原默认视图创建临时查询视图，通过已有 `DataView.loadFromServer` 和 `api.dataSpace.runtime.executeQuery` 读取，沿原正式响应的权限/完整性校验，并释放临时视图。没有元数据上下文的引导读取与普通调用保留旧路径；没有新增业务 HTTP、查询/保存通道或权限推导，也没有修改 Java。正式 ClassModel 生成器更新了 `DataSpaceDesignApi` 合同；`generate:lowcode-contracts` 只调整消费者清册里因新增测试行号导致的行号。
- **RED/GREEN 与复核：**原始 RED 记录在 历史证据「red.txt」— 路径 `evidence/data-space-session-metadata-view-20261028/red.txt`（当前仓库未保留），新增测试证明旧查询入口曾被调用 4 次；GREEN 在 历史证据「green.txt」— 路径 `evidence/data-space-session-metadata-view-20261028/green.txt`（当前仓库未保留），显示 2 个相关测试文件、297/297 通过。主控独立运行正式 API 测试 169/169、数据空间宿主与设计会话回归 95/95；根 `typecheck`、定向 ESLint、生产 `build`、`generate:lowcode-contracts --check` 和 `git diff --check` 通过。完整 `verify:rules` 首次因消费者生成台账过期失败；正式生成器更新 3 个测试行号后第二次完整门禁通过。扫描保留已有 AI model spec 2 条 warning、1 条 info；构建只有既有 CodeMirror 动态导入告警。
- **边界与状态：**真实 SPA 只读主机烟测通过，但代码运输链的线上请求级证明仍待后续会话复核。自动化及构建覆盖当前 DataView owner 复用和宿主生命周期；服务端真实权限/请求回包仍由线上查询响应决定。本批不保存任何正式设计/业务记录、不做模型删除，不改或启动 Java；总体 SPARK data 唯一通道整合仍为 active，应用目录 owner、物理数据权限、文件资源目录/授权等既有缺口继续按上方队列处理。

### 2026-10-28 浏览器句柄恢复与 tenant/root 应用目录复核

- **`browser.user is unavailable` 诊断：**当前可见的旧 IAB 标签按 ID 与 URL 获取都失败；创建新 IAB 标签成功。用户已明确提供本地测试账号用于 SPA 验收，本轮在该 `127.0.0.1:5273` 标签登录后页面显示“王涛”。切换 D99 应用期间旧 `homepage/app-list` URL 短暂报“无法确定系统页面”；等原生应用/导航上下文生效后，D99 服务器管理、数据空间管理路由可正常打开。故错误来自旧浏览器附着上下文，动态路由提示是另一个切换过渡状态；二者都不能据以判断认证失败。
- **真实 SPA 结果：**在同一会话中，tenant 应用列表显示 62 个卡片；“平台应用管理”加载完成后显示 62 行（首次进入时短暂 `No Data` 是请求未完成，不算最终结果）。D99 数据空间目录显示 1,348 条、每页 10 条，当前页 10 条显示“未解析应用”。只读打开“资产管理”空间 `A651B6600F623DD7F22F127CF3B12B56`，面板显示 0 模型、0 关系、无视图配置；关闭未保存。详见 历史证据「tenant-app-catalog-spa-recheck-20261028.md」— 路径 `evidence/tenant-app-catalog-spa-recheck-20261028.md`（当前仓库未保留）。
- **源码与低价审计结论：**`AppList.vue` 显式 scenario 分支已有正式 `PageRuntime → Base_AppSystemList@default DataView`；tenant `/app-list` 路由没有 `dataSpaceId`，缺显式 scenario 时仍走 `listApplications()`。平台应用管理同样调用该接口但不向它传 tenant ID；项目设置还要按同一目录结果校验当前项目后再读运行导航。旧接口的固定 FormKey 没有向调用方提供 DataView 身份、逐行/字段权限上下文及分页总数。现有 app-scoped `Base_AppSystemList@catalogApps` 不是 root/tenant owner。低价模型只读复核与本轮源码核对一致：当前没有 owner、scope、权限与总数合同均等价的安全替换切片，因此不删 fallback、不造包装 DataView、不借用 D99 视图。
- **下一行动与限制：**先取得正式 tenant/root catalog 的 DataSet rowid、对应 `SysForm/<id>.json` 和 `X-AppId`/tenant scope、DataView 授权投影及分页/总数合同，再以同一会话证明 DataView 与 root 列表同范围；随后按消费者逐个迁移并删除旁路。当前目录首屏 10 行不能外推为全部 1,348 条均无应用 owner；同日较早 root/DataView 61/1 记录与本次 root UI 62 的变化一并保留。没有新建或修改 DataSpace、业务数据、pagedata 或 Java；整体目标仍 active。

### 2026-10-29 用户纠偏：直接复用仓内标准组件

- **执行范围：**用户再次明确“从本仓找标准组件替换，不是重新搞一套”。继续以现成 `RendererTree/Form/Tabs/TabPane/Button/Dialog/Divider/Dropdown`、`FieldText/Textarea/Number/Radio/Select/Autocomplete` 等为唯一页面组件来源；不建新控件目录、适配器或业务组件体系。现有标准组件合同由源码/ClassModel双核，页面字段必须绑定当前正式 DataView 完整身份。
- **四 Node 复核发现：**`NodeBasicInfo/Target/State/Layout` 已切换到标准组件和owner.view完整key，类型、权限、字典数据视图和字段副作用静态复核未见其他阻断。原图标选择搜索会将查询词写入 `NavigationImageWxz`；原导航目标候选搜索会将搜索词写 `NavigationUrl`，继而清理活动工具并触发自动保存。二者是标准字段输入事件与“候选搜索”语义不匹配，不能当成等价迁移。
- **字段候选副作用处理：**图标选择使用既有 `FieldSelect filterable` 和原 Element 图标名候选，只有选择/清除更新绑定字段。导航登记候选同用现成 `FieldSelect`；自由 URL 另用现有 `FieldText` 直接绑定同一正式字段，显式应用后再触发既有活动工具同步，不增第二份目标草稿或新组件。测试夹具覆盖搜索不写、选取更新和自定义目标的显式同步；另有 FieldSelect 正式组件测试 14/14 通过。
- **测试夹具纠正：**标准字段现在读取 `blueprintWorkspaceDataView`，历史测试夹具缺该owner引用造成 `.value` TypeError；这类 fixture setup 错误不是产品RED。保留原授权/字段/持久断言并注入测试已经创建的真实owner；不得弱化断言或补假fallback。针对性回归完成后，由主控独立复跑，并继续替换工作台主树、工作区和相邻消费者；整体目标继续 active。
- **RendererTree/主树消费者复核：**有正式模型绑定时，`ProjectBlueprintTree` 使用完整 `dataViewKey`（仅取 `modelBinding.modelName`）；行字段与图标由标准字段/显示组件呈现，动作按稳定 `rowid` 回到同一 owner，树过滤在标准 `RendererTree` 内本地执行且不修改查询。发现 AppWorks 自带蓝图是正式只读文件 DataView、按合同没有 `modelBinding`；原实现因缺模型名没有渲染树/表单。现在 `BlueprintWorkspaceDataView.standardComponentBinding` 仅在校验到该确切文件身份时返回原 `DataView`，通过仓内标准容器的 `dataSource` 属性绑定；有模型身份仍返回完整键，不伪造模型名或回退内部表键。NodeBasicInfo、NodeTargetConfig、NodeStateConfig、NodeLayoutConfig 与项目树均消费同一 binding；未加载其他 owner、未另建查询或数据状态。
- **本轮验证记录：**写者聚焦 `dev-state-page-file-closed-loop.test.ts`、`dev-site-tree-move.test.ts`、`renderer-toolbar.test.ts` 为 3 files/108 tests 通过，日志 `%TEMP%\appworks-builtin-tree-consumer-regression-01.log`；RendererTree 整文件 36/36 通过且无 node-drop event warning，日志 `%TEMP%\appworks-builtin-tree-renderer-02.log`；相对 owner 测试 2/2 通过，日志 `%TEMP%\appworks-builtin-tree-relative-owner-02.log`；主控独立 4 files/111 tests 通过、`git diff --check` 通过。`pnpm run generate:class-model-surface` 第二轮退出 0（`%TEMP%\appworks-builtin-tree-classmodel-02.log`），生成的 RendererTree props shard 已包含两个过滤属性；`pnpm run typecheck` 与 `pnpm run verify:rules` 均退出 0（`%TEMP%\appworks-builtin-tree-typecheck-final-02.log`、`%TEMP%\appworks-builtin-tree-rules-final-02.log`）。规则链中的 AI model spec 扫描保留既有 2 warnings、1 info；主控独立 `pnpm run build` 的 inline exec exit 0，未另存 Temp 日志，保留 CodeMirror `INEFFECTIVE_DYNAMIC_IMPORT` 警告。生成器对无源对应 shards 的变更核为 TypeScript 内部 symbol ID 重编号；保留官方完整生成结果及其 manifest。
- **NavHostProjectPicker 标准组件替换：**按用户纠偏直接复用本仓 `DisplayAlert`、`RendererDialog`、`RendererButton`、`RendererTree`、`RendererTable` 与 `r-text` 字段子组件；移除该页面原生 `el-dialog`/`el-button`、裸状态文本及自建错误段落。字段子组件从旧 `field` 别名改用标准 `dataMember: currentRow` + `dataField`。没有新增组件、适配器或业务组件体系；关系/候选 DataView 查询、完整绑定键、权限检查、选择核验、项目切换命令及运行时释放逻辑均未改。
- **NavHostProjectPicker 验证：**聚焦 render 用例 10 项中 9 项通过，唯一失败 `does not issue the legacy navigation-host relation query for the repository-owned builtin app` 在变更前基线已同样失败（host DataView `refresh` 被调用一次；基线 8/9，当前 9/10），记录为原有关系读取分支差距，不通过改弱断言或改 owner 查询掩盖。新增标准 DisplayAlert 错误文案/`role=alert`、RendererDialog 开关/属性及字段绑定断言通过，基线/最终日志 `%TEMP%\appworks-nav-host-picker-baseline-01.log`、`%TEMP%\appworks-nav-host-picker-render-03.log`。相关两份 contract/command 测试 22/22 通过（`%TEMP%\appworks-nav-host-picker-contracts-01.log`），目标 ESLint 退出 0（`%TEMP%\appworks-nav-host-picker-eslint-02.log`），主控独立 `pnpm run typecheck` 退出 0，`git diff --check` 通过。该切片没有刷新 ClassModel，因为只消费既有组件属性与合同。
- **文件 DataView 绑定修复与验证：**先将内置文件 owner 表单与树场景转红，要求 RendererForm/RendererTree 收到 owner.view 本身且无虚构 `dataViewKey`；修复后 `blueprint-workspace-delivery.test.ts` 57/57、`dev-site-tree-move.test.ts` 与 `dev-state-page-file-closed-loop.test.ts` 共 73/73、RendererForm `dataSource` 标准上下文回归 1/1、FieldSelect 14/14 通过。目标 ESLint、全仓 `pnpm run typecheck`、`pnpm run build` 及 `git diff --check` 退出 0。build 保留现有 CodeMirror `INEFFECTIVE_DYNAMIC_IMPORT` 告警。ClassModel 的 RendererForm/RendererTree props 已有 `dataSource?: DataView` 且运行时容器通过同一 DataView上下文消费，本片未改组件合同，无需刷新生成产物。
- **实施边界：**主树/当前工作区、内置文件 owner 标准 DataView 绑定及 NavHostProjectPicker 已按仓内标准组件消费；辅助历史/导航宿主入口、旧三文件资产清理，以及 builtin 关系读取分支仍待逐项完成和验收。整体目标继续 active。
- **相邻工作区入口标准化：**按同一用户纠偏继续核对已挂载的原型、估算、发布、数据规划、只读历史/宿主、文件编辑、预览、开发系统顶栏及项目策划导入弹窗。复用已有 `RendererForm/Button/Dialog/Tabs/TabPane`、`FieldHtmlEditor/Text/Number/Radio/Select/Switch/Textarea`、`DisplayAlert/Empty/Tag/Text`；字段依照 `currentRow + dataField` 绑定当前 `BlueprintWorkspaceDataView.standardComponentBinding`。删除工作区逐字段 `draft` 值代理，让标准字段直接走同一个 DataView；发布枚举按正式列类型传原有数值/字符串值，布尔开关只用于布尔列。运行资源继续只读格式化 `NavigationUrl`，数据规划显示仍使用已保存场景 ID，不读未保存覆盖值。文件选择保留原生 file input，因为现有上传流程需要浏览器 `File` 对象；未引入新组件或第二套数据/保存状态。
- **相邻入口静态验证：**全仓 `pnpm run typecheck` 退出 0，`git diff --check` 退出 0。按本轮用户指令未添加或运行测试；未刷新 ClassModel，因为只消费既有标准组件合同。当前剩余的 `PlanningPane.vue` 未被任何源码引用，视作未挂载旧文件，本轮未扩大改动；辅助导航宿主/旧三文件资产及 builtin 关系读取差距保持未完成。

### 2026-10-29 PageTool 文件 DataView 资源适配收口

- **本片迁移：**新增 `packages/spark-data/src/file-resource-adapter.ts`，通过 DataView query/save executor 与 source adapter 承接单正文文件读取、基线冲突检查、写入、回读/receipt、source preview/adopt/history，以及不确定写入确认。Lowcode 注入经过 app/page/file scope 校验的 transport；DataSet/DataView 是页面读写和保存入口。unknown正文写入与历史 attempt store 由同一 DataSet + resourceId 持有，DataView 销毁重绑后仍可按原资源身份核验，测试覆盖该行为。新增 DataView source write-attempt verify/acknowledge API；未改 builtin tree。
- **Lowcode 剩余责任与 I/O 边界：**PageTool coordinator 的 `submit/verify` 是 `bindDataSetCommandSubmit` 所绑定的领域命令执行/回执投影，沿 DataSet.saveChanges 进入，可作为领域流程保留；但底层命令逻辑仍通过 `this.io` 直接执行文件 I/O，包含创建/补偿、删除、snapshot/restore、版本读取和核验。`preflightDeletePageFiles` 更是独立直接 `io.list` 查询，当前绕开 DataSet/DataView，是本片明确未收口的第二读取入口/阻断项。正文 DataView transport 的具体 app I/O 映射也仍以内联闭包定义于 coordinator constructor；可以迁到 Lowcode 专用 transport adapter，但本片未拆。故本记录只确认正文 DataView executor/history 的责任迁入 spark-data，不宣称 Lowcode 文件 I/O owner 已清除，也未迁移 snapshot/restore 与目录预检。
- **TDD 与受影响验证：**先新增 adapter 定向测试并在实现前确认 import-resolution RED；随后 `pnpm exec vitest run packages/spark-data/src/tests/data-view/file-resource-adapter.test.ts tests/app/dev/page-tool-files-command.test.ts --reporter=dot` 退出 0，2 files / 38 tests passed。目标 ESLint（adapter、DataView source API、Lowcode command 及对应测试）退出 0；`pnpm run typecheck` 退出 0；`git diff --check` 退出 0（仅有 Git 对现有 LF 文件提示将来转换 CRLF 的警告）。曾因新增 `saved` 空值分支导致一次 typecheck 失败，修复后复跑通过；不计为基线失败。未运行 `verify:rules`、`build` 或 ClassModel 生成后的额外全量门禁，留待主控独立复核；未做真实服务数据写入，未 commit/push。

