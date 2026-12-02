状态：implementing

# 企业应用授权核对原记录保存回执

本阶段核正第 2–3 层共用提交入口的本地反馈。申请、取消、重新申请和审核已通过各自场景进入同一记录提交函数。函数在 DataSet 仅返回失败或无实际变更时仍正常结束，调用者会进入成功分支。 [原对照](archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125)

按本轮持续实施与隔离验证授权处理。两项红例均已复现，修订候选通过现有页面套件 14 项。实服状态机继续按下文核证。

## 实施与验收

- `src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts` 保留当前 DataSet 的原视图和原行保存选择，核对总结果、唯一实际视图、记录新增或更新计数、失败分项以及当前原行未决状态。明确失败沿已有取消本地编辑路径。结果未知保留原提交和原范围。
- `tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts` 使用挂载后的正式原 DataView、DataSet 和页面。空变更时验证共用入口明确无回执。原编辑被拒后核实际页面错误和零业务请求。回归正式新增、重申、取消、审核和未知保存等现有入口。主仓接入前核文件状态及类型基线，并运行目标测试、ESLint、依赖消费者、根 `verify` 及固定版全量。
- 2026-11-26 主仓接入完成，应用授权、正式导航授权、目录会话守卫及企业落地页 4 文件、57 项通过，目标 ESLint、差异检查、联合根门禁和 12,547 项全量通过，提交 `be46a60e4`。

审批语义、跨角色的正式请求键、原关系复用及独立回读仍沿已有服务前置。提交回执仅支持对该次 DataSet 的结算，实际应用能否使用由正式关系终态、个人导航和数据查询核证。 [服务合同与消费](archive/ledger/ledger-history-part-02.md#governance-app-auth-operation-contract-20261125)

公共 `DataSet.saveRecord` 已入库，原申请、取消、重新申请和审核复用其单行结算。此入口只受理新增或修改，发现原键关联待删捕获时须在调用公共保存之前拒绝，保留本地捕获。用正式挂载视图加待删捕获验证零保存、零传输，以及现有各项正常提交和未知回执。

### 申请方确认与工具交付

取消和重新申请共用原 DataView 的行读取证明。打开确认时保留原运行实例、原操作人和当次可读行，确认后复核证明和状态及写权限，再按原键提交。换人和同键重读的隔离反例必须在本地编辑前拒绝，保留旁支草稿。 [确认反例](archive/ledger/ledger-history-part-01.md#aw01-app-auth-original-confirmation)

沿原生入口保留 47DA 主场景和 0221、C06D 伙伴场景。工具三文件承接列表、筛选、字典选项和动作，已登记的共享 `pagedata.json` 继续装配正式视图。申请弹窗沿原独立工作实例提交。验状态查询、标签和时间呈现、当前人范围、实例 CSS、失效确认、原记录修改以及新增申请后列表重开。 [工具交付](archive/ledger/ledger-history-part-01.md#aw05-my-app-auth-page-tool)

### C06D 同键详情重开的待审范围

进入审核前沿现行待审列表取得本次原行证明，再由独立 `audit` 视图精确重开。重开结果须能证明同键、`PENDING`、现行发布企业范围和 `REQUEST`，各角色仍由当次正式查询许可裁决。范围证明缺失或失效时，意见草稿和决定都不得暂存或提交。审核期间同键后继读取替换原证明时，沿现有入口拒绝旧决定。核定 `app-auth-review.ts`、审核场景 `pagedata.json` 和实际 C06D 挂载用例。已用现行入口复现状态、发布企业和申请类型变化三组仍进入意见编辑，三组零业务写入。补齐对照后回归现行通过、拒绝、取消、未知回执和后续列表读取。服务正式条件提交、跨企业请求键以及审核终态沿原前置核证。 [现行隔离证据](archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125)
