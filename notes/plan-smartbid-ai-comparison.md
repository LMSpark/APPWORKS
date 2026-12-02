状态：完成

对照已写入 `notes/research-smartbid-ai-comparison.md`。无候选提交。未移动本地 main，未推送。

# SmartBid 与 AI 对照表

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的下一句。用户已批准只出对照笔记。不抽包，不搬业务 binding，不改代码，不推送。

设计会话候选 `a9febf835e05f6d7cb270f55ae25beb691a0c3d8` 仍未推送，父提交 `8a60e64ce505cbae782dc853cbe3642c069d34eb`。本地 HEAD 仍是 `0c914032e7bfb14d67c42b421812c4bb9f6731c6`。本句不生成候选。

## 对照

- `data-entry` 是否继续直接依赖 `spark-data`。
- 两层运行 trace 是否收成一种 snapshot。

SmartBid 只作为边界：仍留在宿主，不盘点，不迁移。

## 落地

笔记写在 `notes/research-smartbid-ai-comparison.md`，留在工作树，不进入未推送候选链。不含 `useDevState.ts`，不含 `packages/spark-data/src/runtime-data-set-plan/builder.ts`。不跑 `verify:ai-business-boundaries`。
