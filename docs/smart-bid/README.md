# 领码投标全生命周期平台建设依据

本目录保留 SmartBid 的正式业务方案。业务规格原文于 2026-11-17 迁入，随后按领域拆成可导航的合同分册；内容语义不因整理而改变，实施状态只由源码和唯一台账证明。

## 阅读顺序

当前实施状态、未决服务合同及验收边界统一以[唯一迁移台账](../../notes/data-space-retirement-ledger.md)为准；本目录只保留正式业务方案与当前合同映射。

1. [完整解决方案](overall-solution.md)：总体业务目标、蓝图及全生命周期。
2. [03-05-05 SmartBid 标书应用项目](../../notes/plan-tree/03-05-05-smartbid.md)统一维护交付、具体任务和接收条件。[单项目投标](../../notes/plan-tree/03-05-05-02-01-bid-project.md)下的[编制与审定](../../notes/plan-tree/03-05-05-02-01-13-bid-authoring.md)展开人工六步。
3. [产品与蓝图](delivery/scope-blueprint.md) · [页面与场景](delivery/pages-scenarios.md) · [AI 与实现合同](delivery/implementation-ai.md) · [验收证据](delivery/delivery-acceptance.md)
4. [投标文件编制与递交业务规格入口](authoring-submission-specification.md)：术语、导航及七个领域合同分册。
5. [AppWorks 契约映射](appworks-contract-mapping.md)：迁入时的平台能力与待建项核对，不替代正式方案。

## 当前决策与边界

- 新 APP 在 `D:/SPARK_AppWorks` 建设，使用独立资源；不绑定旧投标应用资源连接。此项是契约映射形成后的用户确认。
- 源码实现、冷回读、正式服务缺口和验收状态不在本 README 重复累计，统一由唯一台账记录。
- 用户要求避免与已有投标应用重名；已核正式目录中的旧应用“领码智能投标 / SMART_BID_DEMO”，并将本次新应用及根蓝图显示名改为“领码投标全生命周期平台”。保留本次应用ID和技术名称spark-bid，不另建应用，旧应用未改动。
- 不迁入旧应用实现、模型密钥、测试过程文件或历史构建产物。
- 正式方案中的原项目绝对路径是历史实现位置和复用线索，不能视为 AppWorks 运行绑定，也不能据此证明能力已经交付。后续实现以本仓正式合同及现场证据核对。
- 四份正式方案来源于原项目 `apps/smart-bid-demo/docs`；[业务规格入口](authoring-submission-specification.md) 及其 `contracts/` 分册只做文档结构整理，不通过改文档替代源码或服务验收。
- 平台实施与未决事项仍沿本仓[唯一台账](../../notes/data-space-retirement-ledger.md)，不另建平台迁移总计划。
