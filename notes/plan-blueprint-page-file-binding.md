状态：完成

候选提交 `723d08d7cbad7ac9e7b4c089dc856fbc7cfe68b2`，父提交 `0c563c694a8a91636ba008354a5239ff3d4d0c1b`。未移动本地 main，未推送。

# 移出 owner、指纹和页面文件绑定

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的第二句。用户已批准只做这一句。不拆工作区类，不拆设计会话，不抽 SmartBid，不推送。

父候选为蓝图租约 `0c563c694a8a91636ba008354a5239ff3d4d0c1b`。开工时 `origin/main` 仍是 `df9200866`。

## 改动

- `fingerprintBlueprintOwnerScope` 移入 `src/services/project/blueprint-owner-lease.ts`。
- 新增 `src/services/project/blueprint-owner-session.ts`，记住当前租约、代次和 scope 令牌，提供 `hold`、`release`、`assertCurrent`。
- 页面文件的打开、已加载定位、操作 scope 和待保存扫描移入 `src/services/project/page-tool-file-dataview.ts`。
- `useDevState` 改为调用上述入口。保存、恢复、挂载删除和子节点创建仍留在页面。失败句不改。

## 验证

- 定向：`tests/app/dev/use-dev-state-page-data-history.test.ts`、`tests/app/dev/dev-state-page-file-closed-loop.test.ts`、`tests/app/dev/page-tool-file-operations.test.ts`。
- 门禁：`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot`。不跑 `verify:ai-business-boundaries`。

## 落地

候选以 `0c563c694` 为父，临时索引只写入指纹、会话、文件绑定和 `useDevState` 的对应段落。工作区里已有的 4 行文件恢复读回核验不进入候选。不含 `packages/spark-data/src/runtime-data-set-plan/builder.ts`。不移动本地 `main`，不推送。
