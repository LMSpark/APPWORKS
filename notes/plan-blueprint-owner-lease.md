状态：完成

候选提交 `0c563c694a8a91636ba008354a5239ff3d4d0c1b`，父提交 `bab3b09903249d8a451e9e510689ccf0b8be5479`。未移动本地 main，未推送。

# 固定蓝图 owner 租约

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的第一句。用户已批准只做这一句：蓝图 DataView owner 租约只由 `BlueprintWorkspaceDataView` 签发。不拆设计会话，不抽 SmartBid，不改保存回执，不推送。

父候选为第 1 层 `bab3b09903249d8a451e9e510689ccf0b8be5479`。开工时 `origin/main` 仍是 `df9200866`。

## 改动

- 新增 `src/services/project/blueprint-owner-lease.ts`：登记表与代次只在签发器内递增。
- `BlueprintWorkspaceDataView` 持有签发器，并提供 `acquire`、`resume`、`release`、`assertHeld`。页面运行时不进入 DataView 类主体。
- `useDevState` 改为调用这些方法。停放的页面删除与绑定留在租约 attachment 上，随续接读回。
- 失败码保持不变：`PAGE_TOOL_FILE_VIEW_STALE`、`DEV_SYSTEM_OWNER_AUTH_SCOPE`、`DEV_SYSTEM_OWNER_LEASE_ACTIVE`、`DEV_SYSTEM_OWNER_IDENTITY`，以及“蓝图 DataView owner 当前未被同项目工作区持有”。另一认证上下文拒绝交叉续接；已被其他工作区接管则失败。

## 验证

- 定向：`tests/app/dev/use-dev-state-page-data-history.test.ts`、`tests/app/dev/dev-state-page-file-closed-loop.test.ts`、`tests/app/dev/page-tool-file-operations.test.ts`。
- 门禁：`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot`。本阶段不跑 `verify:ai-business-boundaries`。

## 落地

候选以 `bab3b099` 为父，临时索引只写入租约新文件、`blueprint-workspace-dataview.ts` 的签发入口，以及 `useDevState.ts` 的租约段落。不带入工作树其他 hunk，不含 `packages/spark-data/src/runtime-data-set-plan/builder.ts`。不移动本地 `main`，不推送。
