# 03-06-07 来源与参考数据包

[03-06 数据、查询与文件选配](03-06-data-options.md) · 包项目 · [项目合同 · capability-reference-data](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p12)

[逐项查看已有功能、缺口和建设计划](03-06-07-02-resource-references.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

提供发现、选择和引用所需的值域说明。发现结果不等于绑定、共享或数据权限。

## 责任与前置

**资源目录负责人** 牵头。准备获准的来源、选项、分类及其有效版本。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-07-01 <a id="03-06-07-01"></a> | 明确来源与参考数据合同 | 获准的来源、选项、分类及其有效版本 | 提供发现、选择和引用所需的值域说明 | 应用按正式引用使用适用资源和业务值 | 发现结果不等于绑定、共享或数据权限 |
| 03-06-07-02 <a id="03-06-07-02"></a> | [提供选项和层级引用](03-06-07-02-resource-references.md) | 来源目录及适用版本、有效状态 | 实现正式值引用、层级选择和停用后的历史解释 | 页面读业务值与展示名，应用保存原引用 | 同名不同源不能合并 |
| 03-06-07-03 <a id="03-06-07-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 对照同名公共与私有维度，撤销其中一项 | 过期引用不能再查，其他引用与历史仍能按规则解释 | 撤销后旧实例仍能继续使用失效引用 |

## 交付与接收

实现分工见[项目合同 · capability-reference-data](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p12)。本包负责公开合同和版本，宿主仅装配已选能力。

应用按正式引用使用适用资源和业务值。由[02-02 应用使用与资源共享](02-02-app-use.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-06 数据、查询与文件选配](03-06-data-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p12)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业资源引用和使用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-07)、[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[字典、维度与编号](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-25)。

## 验收标准

第 914 批（03-06-07-03，蓝图维度来源消费）。未启用的绑定保存[新增映射或改选定义](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L443)时也按正式键独立核对启用状态、编码与版本，拒绝后保留原选择。[已开页和新实例](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L208)分别验证停用、移除后零写入，明确改选同名同码另一键后按新键回读。[历史引用](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L470)在仅编辑绑定说明时保持原样。此处为本地场景验证，定义停用与共享撤销分别取证。公共与私有归属、授权版本、期间及原业务事实须在消费应用执行域另核。

供给核对见[分类、层次与维度](03-06-data-options.md#03-06-03)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [数据能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-13)），接收复验见[企业资源管理与共享](02-02-app-use.md#02-02-03)（[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · [共享及撤销](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-06)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p12)分别留证。

过期引用不能再查，其他引用与历史仍能按规则解释。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

引用不明保持原值，资源方确认版本后再开放选择。资源目录负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。

### 本轮候选交接（2026-12-31）

- 明确来源与参考数据合同：控制器已应用既有字典候选补丁，本轮逐文件审阅字典草稿、消费者和应用功能导航测试，确认备注草稿、其他来源和新一代候选保留，已确认失效的原次候选撤下；接收方为控制器和资源目录负责人，当前主仓最终候选尚待控制器实测。[字典消费者测试](../../packages/spark-reference-data/src/tests/consumer.test.ts) 隔离证据 `artifacts/appworks-implementation-takeover/4b844bb8a-local-evidence.log`
- 验证实际使用：应用功能导航保存场景覆盖定义删除或拒读、条目拒读、同值换键、有效来源和刷新迟回，确认失效原候选不再展示；接收方为控制器和应用功能负责人，实服停用及历史影响仍待字典责任方取证。[应用功能测试](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts) 隔离证据 `artifacts/appworks-implementation-takeover/4b844bb8a-local-evidence.log`

工程状态：外部。隔离候选已有定向测试和静态检查证据，但未证明当前主仓最终候选已由控制器复验，也未证明正式服务停用、影响范围、生效时间和历史解释；恢复条件为控制器完成既定最终目标并取得字典责任方的正式取证。
