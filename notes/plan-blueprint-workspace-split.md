状态：完成

候选提交 `8a60e64ce505cbae782dc853cbe3642c069d34eb`，父提交 `723d08d7cbad7ac9e7b4c089dc856fbc7cfe68b2`。未移动本地 main，未推送。

# 切开蓝图工作区类

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的下一句。用户已批准只切开 `src/services/project/blueprint-workspace-dataview.ts`。不拆设计会话，不写 SmartBid 对照表，不改保存回执，不推送。

父候选为页面文件绑定 `723d08d7cbad7ac9e7b4c089dc856fbc7cfe68b2`。开工时 `origin/main` 仍是 `df92008668742345f715e72e2183ad893ab0c390`。

## 改动

同目录新增五个文件，各放对应类型和命令准备。类上的公开方法保留原名，负责可用性、脏状态和 DataView 写入，再调用新文件。新文件不导入这个类。当前行、字段可见性和祖先链由调用方传入的具名回调提供。

- `blueprint-node-form.ts`
- `blueprint-child-node.ts`
- `blueprint-module-candidate.ts`
- `blueprint-data-space-impact.ts`
- `blueprint-leaf-move.ts`

失败句保持不变。`useDevState` 只改 `BlueprintNodeFormData` 与 `BlueprintModuleCreateCandidate` 两处类型导入。工作区类继续转出这些类型，供其余调用方保持原导入。

## 验证

- 定向：`tests/app/services/project/blueprint-workspace-dataview.test.ts`、`tests/app/dev/use-dev-state-page-data-history.test.ts`、`tests/app/dev/dev-state-page-file-closed-loop.test.ts`、`tests/app/dev/page-tool-file-operations.test.ts`。
- 门禁：`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot`、`verify:project-planning`。不跑 `verify:ai-business-boundaries`。

## 落地

候选以 `723d08d7` 为父，临时索引只写入工作区类、五个新文件，以及 `useDevState` 的类型导入。工作区里已有的 4 行文件恢复读回核验继续留在工作树。不含 `packages/spark-data/src/runtime-data-set-plan/builder.ts`。不移动本地 `main`，不推送。
