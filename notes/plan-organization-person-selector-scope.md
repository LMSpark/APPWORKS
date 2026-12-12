状态：draft

# 第 17 包组织筛选与标准选人

恢复机构树、含下级和未分配三种选择范围。入口仍使用原导航节点、企业执行域和 PageRuntime。正式组织查询由原场景 `4138A7C47ECB96EA85CA61A8A8B7191F` 承担。应用负责人和审批选人的最终可选范围由各自本次正式候选查询决定。 [实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-organization-selector-delivery)

## 范围与实现次序

| 阶段 | 文件及职责 | 出口 |
| --- | --- | --- |
| 企业目录的组织查询 | `config/pages/organization/organization-structure/pagedata.json` 声明按 `Prowid` 查询子机构及 `View_NoJobUsers@default`。现有按 `DepID` 查任职的视图继续作为人员目录入口。`src/views/features/organization/user-management/ui/user-management-page.vue` 与现行 `tool/rule.json`、`tool/script.js` 声明企业页面上的组织范围和未分配入口。脚本只把用户本次选择编排成原 DataView 查询。 | 本级、含下级、未分配与姓名筛选分别落到正式查询。空范围、读取不完整和无权给出不同结果。 |
| 标准选人消费 | `packages/spark-component/src/runtime/app-services.ts` 和 `useEntityPickerState.ts` 描述由本次调用显式提供的只读候选读取能力。`packages/spark-app/src/shell/page-ui/pageUiService.ts` 与 `AppPageUiHost.vue` 承接同一弹窗的组织导航、分页搜索和取消。现有静态选项调用保持原合同。 | 组织结果只能缩小原业务候选集合。已选值按原类型和身份维持，仍待证明的旧键不得自动删掉。先选一个明确能提供正式匹配的业务入口，另一个入口独立验收。 |

## 正式身份与失败处理

- `Base_DepartInfo.Prowid` 对应父机构 `DepID`，`rowid` 仍是表行键。树从本次可读机构按正式子查询逐层装配。缺身份、父引用循环或分支读取未完成时保留明确状态，不执行不受限的人员查询。
- 任职用服务端 `DepID` 范围和 `UserName` 条件查询，使用服务分页和总数。同一 `UserID` 可以有多个任职，业务选择按人员键去重，目录仍显示任职行。未分配人员走单独视图，显式以 `UserID`、`UserName` 分别作为候选值和标签，保留缺字段、不可读和歧义保护。
- 选择器使用原业务候选的正式键与当前查询证明。跨范围关联仅在同一实际消费者已证实时启用。应用负责人已有一个实服样本，审批候选与名单限额仍沿原审批合同。候选切换后重新校验原请求，撤销迟到结果。

## 验收

- 实际企业页面覆盖本级、授权子树、混合授权、空分支、服务分页、姓名筛选、显式重置、读取失败和独立新实例。新增反例落在已有 `tests/runtime/organization/user-management/` 与机构入口套件。
- 实际 `r-user-picker` 和应用壳覆盖原候选收窄、权限变化、缺候选、不可读姓名、取消、显式确认空值、单选和多选。复用 `tests/runtime/page/structured-config/workflow/flow-run-page/query/candidates-picker.test.ts` 和实际应用管理挂载。业务写入次数为零，正常确认仅更新对应表单的原字段。
- 根类型基线、目标 ESLint、组织和标准选择器消费者回归、正式 ClassModel 面核对、根门禁和固定版全量。正式页面以源场景、当前人、按原键独立重开以及实际候选消费验收。实服写入按原批准边界处理。
