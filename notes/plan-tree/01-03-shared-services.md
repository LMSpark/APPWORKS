# 01-03 公共开发能力与复用

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [01 平台](01-platform.md) · [策划 §3.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#32-功能清单)

## 目标与边界

两个不同应用可独立采用同一能力，并在变更后继续受控使用。平台提供能力定义，应用维护业务规则，数据按各自正式来源读取。

## 责任与前置

**公共能力负责人** 牵头。确认建设人和 AI 可用的能力目录，选择应用 X、Y 及共同采用的能力版本。

上游依据取自[01-01 企业开通与登录](01-01-access.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07)。

适用条件见[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[按需正式能力的接口与范围](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-11)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [01-03-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-03-01) <a id="01-03-01"></a> | [公共开发能力](01-03-01-development-access.md) | 建设任务、获准材料和能力版本 | 建设人员提出任务，核需求、AI、数据设计和组件能力的可用范围 | 人工和 AI 得到同一适用目录，可将不足交给能力负责人 | 缺组件列受影响任务。能建设仍须单独申请生产访问 |
| [01-03-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-03-02) <a id="01-03-02"></a> | [公共能力平台化](01-03-02-capability-adoption.md) | 两个应用的引用、配置及使用记录 | 按可复用边界发布组件、数据处理、文件、流程、报表或 AI 能力 | X 与 Y 各按引用及自身配置消费同一能力，保留各自数据 | 发布变更后逐应用重验，单个应用或同应用的两个企业不能证明复用 |

## 交付与接收

<a id="w-20"></a>

工作台和 AI 读取同一能力说明。浏览器通过 URL 读取 ClassModel JSON，生成数据不提交到 Git，版本不匹配时停止受影响的选型。

交设计人员及 AI 同一份能力说明，交两个应用各自可采用的版本及影响清单。

实现分工见[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。

接收与协作节点为[03-02 需求澄清与 AI 设计](03-02-requirements.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [01-03-01](#01-03-01) 公共开发能力 | 策划补充 | 可追 | [register-renderers.ts 247](../../packages/spark-component/src/components/register-renderers.ts#L247-L253)、[artifact-urls.ts 14](../../src/services/class-model-artifacts/artifact-urls.ts#L14-L23) | 组件集中登记，浏览器按环境引用 ClassModel 清单 URL | 从设计人和 AI 两个入口核同版分片、属性与动作。缺失分片时停止选用，生成数据不入 Git | — |
| [01-03-02](#01-03-02) 公共能力平台化 | 策划补充 | 部分 | [RendererTable.vue 16](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L16)、[SparkPageRenderer.vue 414](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L414) | 共享表格和渲染出口可定位。两个正式应用的同版采用尚待核实 | 以工单 X 和另一应用 Y 对照引用、独立查询、升级与回退。不能用一个应用两租户代验 | — |

## 验收标准

在 X、Y 各选一处实际消费者。核相同能力标识、各自参数及结果，变更后再从两个应用独立打开。

以[03-05-04 工单应用项目](03-05-04-work-order.md) X 和[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md) Y 为例。在获准范围内，分别用工单查询页和标书任务列表验证[05-01-03 标准组件包](05-01-03-standard-components.md)的同一表格定义。X 绑定工单键和状态，Y 绑定标包引用和任务状态。两页各用自己的命名视图、字段许可与选择结果，互不传递业务行。若专项样本未获准，登记未验范围，另选已有正式绑定的第二个应用。

先记录两处组件版本与实际展示。改变表格选择行为后，分别重开两页，核被选对象与下游打开的详情是否对应，检查 Y 未被 X 的升级擅自切换版本。两家企业打开同一个 X，只能验证租户隔离。

验收依据见[需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)、[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[跨应用复用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-11)。

## 异常与恢复

先升级 X，Y 保留原版本或按已确认规则受控停用。再分别查两应用的实际采用，记录不能兼容的消费者和恢复版本。维护人确认兼容或恢复可用版本后，两个实际消费者分别复验。
