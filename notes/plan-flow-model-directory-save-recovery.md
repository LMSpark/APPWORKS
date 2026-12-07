状态：implementing

# 流程模型目录原保存核验

流程模型目录 87F0 使用原 WFM_FLOW_MODLE DataView。新建、编辑、删除经同一个 DataSet 保存。删除丢回执时，目录尚无核验入口。编辑页虽然显示核验按钮，处理函数仍从当前编辑行进入普通保存。目录既有用例把读不到已删除行当成原请求终态，与该模型 `requireOriginalReceipt` 配置冲突。

本批先用正式目录页面夹具复现删除后缺少核验入口。目录和编辑弹窗共用原批次核验入口，经 DataSet 的 `verifySaveJournalAndRead` 确认原回执。只有回执结算后才读取原目录，原终态未知时保持原捕获，锁住普通增删改与刷新。明确未生效时保留编辑上下文，目录按既有原草稿规则收敛。范围为流程模型目录 Vue 页及两个现有业务回归文件。

先跑类型基线、页面反例，再跑目录及工作区定向回归。验证当前实例的原键查询、结果未知期间单次派发、独立目录读回不推导原请求终态。已有真实服务读取证据沿当前台账，本批改动的写入路径只用夹具验证。

## 实施与验收

- 改前真实页面夹具发出一次删除后，原 DataView 已保留未确认捕获，目录找不到核验按钮。改后目录与编辑弹窗复用一个宿主处理函数，调用标准 DataSet 原批次核验。未确认期间保持目录操作锁。适用的终态由原请求结果决定，目录回读失败单独反馈。
- 流程模型删除与编辑分别经页面入口模拟回执中断。两次均验证精确原行读取、原批次仍未知、发送次数为一。目录合同用例用新实例读到已删除行不存在，原实例仍保留未确认回执。
- 改后类型检查、三文件 ESLint 及三套共 22 项通过。[改前反例](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/flow-model-recovery-red.log) · [改后复测](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/flow-model-recovery-green.log)
- 正式服务没有执行本批删除或编辑。须在获得对应测试对象和写入授权后核对服务是否能返回可独立验证的原请求终态及服务端回执。工程阶段保持在途，待主仓合并验收。
