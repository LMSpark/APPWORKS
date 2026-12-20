# spark-approval

审批办理的分支、候选人、人数及后继条件。桌面、移动端和命令共同核对同一原查询，禁止从候选范围推断任务审批权。

只从 `@spark-appworks/spark-approval` 导入。

## 使用和验证

[handling-people](src/input/handling-people.ts) 与[宿主调用](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts)对应。人员范围不扩大，办理前另核表单回执和步骤。

在根目录运行 `pnpm --filter @spark-appworks/spark-approval run test:run` 验证包内合同。
