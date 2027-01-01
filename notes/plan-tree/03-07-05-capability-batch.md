# 03-07-05 导入与批量处理包

[03-07 批量、流程与外部能力选配](03-07-business-options.md) · 包项目 · [项目合同 · capability-batch](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p15)

[逐项查看已有功能、缺口和建设计划](03-07-05-02-batch-results.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

校验各目标并记录受理、执行和未处理项。部分完成不等于整批失败。

## 责任与前置

**批量业务负责人** 牵头。准备获准输入、字段映射、规则版本与批次。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。按需引用 [03-06-09 文件与引用包](03-06-09-capability-files.md) 的文件能力。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-05-01 <a id="03-07-05-01"></a> | 明确导入与批量处理合同 | 获准输入、字段映射、规则版本与批次 | 校验各目标并记录受理、执行和未处理项 | 业务接收方可按原批次定位每项对象与结果 | 部分完成不等于整批失败 |
| 03-07-05-02 <a id="03-07-05-02"></a> | [执行分项校验和批量交接](03-07-05-02-batch-results.md) | 原输入、规则版本与目标集 | 按原批次校验和执行，分开记录成功、失败、未处理和未知 | 业务方取得逐目标结果与下游正式键 | 缺处理结果保持待核 |
| 03-07-05-03 <a id="03-07-05-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 组合成功、拒绝、未提交和待核目标 | 逐目标复查，仅可续办项进入下一步 | 部分失败后重发已成功目标 |

## 交付与接收

实现分工见[项目合同 · capability-batch](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p15)。本包负责公开合同和版本，宿主仅装配已选能力。

业务接收方可按原批次定位每项对象与结果。由[04-03 页面动作、回传与退出](04-03-actions.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-07 批量、流程与外部能力选配](03-07-business-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p15)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[导入与批量处理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-27)。

## 验收标准

供给核对见[导入与批量处理](03-07-business-options.md#03-07-01)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)），接收复验见[事件与动作配置](04-03-actions.md#04-03-01)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [原次操作及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-12)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p15)分别留证。

逐目标复查，仅可续办项进入下一步。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

按原批次查询，保留已完成项，禁止整批重发。批量业务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。

本批交接（2027-01-01）：[按原请求读取定位](../../packages/spark-batch/src/pdf-inspect/recovery-journal.ts#L76)用于[冷开结清](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L424)，同域另一请求损坏时只清理已核的原次，保留异常项及完整清单报错。批量业务负责人主责，接收方为业务接收方、页面运行宿主负责人和实际使用方。对明确导入与批量处理合同复核了方案模式与即时配置模式的具名输入、原方案与运行参数复核、单次派发、受理与明确失败分离、文件日志和分表登记按原批次定位、逐行结果未知及禁止重发；对验证实际使用复核了正常受理、明确失败、无效信封、切域撤权、换行、回包失联、换批和已作废等拒绝及恢复路径。包内三个实际测试文件共 66 项、实际业务页面消费者 88 项通过。后端正式接口当前仅提供导入端点和未知 AjaxResult 信封，未提供逐对象终态、原请求关联和接收人独立重开证据；本批未访问正式服务、未写入业务数据，工程状态为外部。恢复条件是服务责任方提供同一原批逐项回执和目标键查询结果，再由接收方独立重开确认可续办范围。
