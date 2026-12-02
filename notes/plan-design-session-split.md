状态：完成

候选提交 `a9febf835e05f6d7cb270f55ae25beb691a0c3d8`，父提交 `8a60e64ce505cbae782dc853cbe3642c069d34eb`。未移动本地 main，未推送。

# 收回设计会话六块

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的下一句。用户已批准只动 `LowcodeDataSpaceDesignSession`。不合并已有子会话，不改 `saveChanges()` 与 `verifySaveJournalAndRead` 的 settlement 分支，不写 SmartBid 对照表，不推送。

父候选为蓝图工作区切开 `8a60e64ce505cbae782dc853cbe3642c069d34eb`。开工时 `origin/main` 仍是 `df92008668742345f715e72e2183ad893ab0c390`，本地 HEAD 仍是 `0c914032e7bfb14d67c42b421812c4bb9f6731c6`。

## 改动

六块的准备和校验移到已经负责这些事的文件，以导出函数存在。新函数不导入 `LowcodeDataSpaceDesignSession`。当前文件、代次、脏状态和句柄 Map 由类上的 `commandGate()` 以具名成员传入，不新增 interface。

类继续持有私有 Map、代次和 `#metadataSave`。公开方法保留原名，只做存活、执行域和句柄登记，再调用新函数。因此这些方法仍留在类上：

- 打开：`refresh`、`loadDefinition`，以及 `LowcodeDataSpaceViewDesign.openDesignSession`。
- 释放：`dispose`。
- 句柄：`getFieldEdit`、`getFieldCreate`、`getModelEdit`、`getArrayEdit`、`getModelRename`、`getModelCreate`、`getModelSourceEdit`、`getModelSourceInputs`。主键变化时清掉字段编辑和来源编辑的顺序留在取得模型句柄的方法里。

各块去向：

- 元数据与 Plan：`saveMetadata`、`verifyMetadataSave` 的回执判断进入 `data-space-definition-save.ts`。Plan 的状态推导、续办和落盘进入 `runtime-data-set-plan-file.ts`。不放进声明不参与保存的 `LowcodeDataSpaceMetadata`。
- 入参：host 建立、直接写视图时的 pending 判断，以及来源入参装载进入 `lowcode-data-space-input-parameter-session.ts` 和 `lowcode-data-space-source-input-session.ts`。
- 字段：输出校验、创建校验、删除校验、草稿断言和字段目录刷新分别进入三个字段文件，不把这三个文件合成一个。
- 模型：数组定义、模型配置、删除、来源配置、来源切换和来源删除分别进入 array、model-edit 或 rename、model-remove、source-edit。不合并这些文件。
- 关系：`loadRelationDefinitions`、`loadGraphRelations` 和关系快照进入 `lowcode-data-space-relation-metadata.ts`。
- 预览：资格、打开视图预览、打开模型预览和预览草稿捕获进入 `lowcode-data-space-query-preview.ts`。预览仍不保存配置。

失败句保持不变，包括“保存目标不属于当前元数据设计实例”、“没有本操作待核验的元数据提交”、“RUNTIME_DATA_SET_PLAN_PENDING: 当前 Plan 操作正在执行”、“字段所属模型不可确认”、“DATA_SPACE_DESIGN_SESSION_DISPOSED: 会话已释放”。

## 验证

- 定向：`tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-design-session.test.ts`、`tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-metadata.test.ts`、`tests/runtime/auth-nav/data-space/view-design/lowcode-data-space-relation-metadata.test.ts`、`tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts`。链路测试若在并行时超时，单独重跑后再判定。
- 门禁：`pnpm run typecheck`、`verify:page-design`。本句不改 AI，不跑 `verify:ai-business-boundaries`。

## 落地

候选以 `8a60e64` 为父，临时索引只写入设计会话和上面这些已有文件中实际改动的部分。不包含 `useDevState.ts`，因此工作区里已有的 4 行文件恢复读回核验继续留在工作树。不含 `packages/spark-data/src/runtime-data-set-plan/builder.ts`。不移动本地 `main`，不推送。若开工时 `origin/main` 已不是 `df9200866`，先停并报告重叠文件。
