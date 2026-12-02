# SPARK AppWorks 移交 Cursor

2026-11-30 · 主仓 `D:\SPARK_AppWorks`

## 接续位置

进度、执行授权及验收以 [唯一实施台账](data-space-retirement-ledger.md) 为准。接手前先读其中的「长期目标与执行授权」「工程队列」「完整 20 包验收表」，再核当前分支、实际远端、暂存区和工作树。待办仍覆盖完整 20 个业务包、新增正式入口、四文件交付、SmartBid 正式交付和五层治理。

仓内仍有其他批次及生成件的改动。当前本地 `main` 与远端各自演进，后续入库按实际远端基线制作范围明确的候选，保留本地历史与工作区。仅在主仓工作，按台账选一段有批准范围、服务合同明确、可独立验证的业务阶段。开工与每次入库分别核对当次授权。实服写入另行批准，使用指定人、执行域和正式原键，回执未知时只核原提交。

## 本批收口

第 18 包数据恢复登记以当前应用、数据库和表的原选择为准。撤销从原登记 DataView 检查三项范围、原登记键和状态，确认后再次复核。暂存后切换目标时停止派发；收到了原回执但目标已切换时停止后续列表读取。两个动作共用原 `DataSet.saveRecord`，丢回执只核原批次。 [本批证据](archive/ledger/ledger-history-part-01.md#aw08-recovery-registration-target-20261130)

本地提交 `585d35ed5a8c5bcd8d7cfcbdb470e55754bc3232`，实际远端 `a18916b8e81ab408158f836f7bebd720a6b6be4c`。远端从 `b2f50fc9863d38dac1d3a33b9611159553d7064f` 普通快进，两份工程文件的 Git 内容一致。本地独有 40 个提交，远端独有 39 个提交，暂存区为空。台账与本报告保留在主仓工作区。

主仓根门禁、定向 4 套 88 项及实际按钮挂载 4 项通过。分段全仓 782 套、13,515 项通过，第二段期间共享工作区更新了 SSE 源码和 ClassModel 生成件，整树指纹有变化。固定的远端候选独立通过类型检查、目标 ESLint 和 4 套 76 项回归。本批未访问实服。候选归档、临时索引、临时探针及候选依赖链接已清理。自动审批拒绝递归删除，候选源码副本仍保留在 `artifacts/aw08-recovery-registration-target/remote-main-source`。

## 接手边界

- 第 18 包的实服闭环待恢复服务及正式模型责任方提供软删除源行的正式业务键、执行域内唯一性和原业务行精确回读合同。取得样本并单独获准后，按原登记键分别核状态 0／1，以独立实例按原业务键核恢复、撤销和下游消费。 [D99 原证据](archive/ledger/ledger-history-part-01.md#aw03-data-recovery-paired-readback-20261129)
- AW-05 Plan v2 仍独立待发布。补齐发布负责人、目标构建和部署顺序后，先升级读取端，再分别冷开旧版与新版，最后启用新版写入。 [发布边界](archive/ledger/ledger-history-part-02.md#aw05-tree-label-release-boundary)
- 当前正式保存传输边界的隔离候选等待批准公共范围。SmartBid、治理与其他包分别沿台账的现行合同、执行授权和实服前置接续。 [公共反例](archive/ledger/ledger-history-part-01.md#aw03-formal-save-transport-owner-20261130)

Codex 在本批收口后暂停。可以在 Cursor 打开 `D:\SPARK_AppWorks` 并使用下面的接续指令。

> 读取 `AGENTS.md` 和 `notes/data-space-retirement-ledger.md`。按台账现行授权、工程队列及完整 20 包验收表接续。先核实际远端和共享工作树，再选一段可以独立验收的已批准业务阶段。AW-05 Plan v2 保持独立待发布。修改、入库及实服操作分别核当次授权，证据回填唯一台账。
