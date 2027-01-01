# 03-06-01 数据来源与业务对象

[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-01)

## 目标与边界

按用途选择正式模型及来源，核业务键、字段含义、版本和资源范围。工单与可选设备分别取得可用于查询或办理的正式对象引用。

## 责任与前置

**数据资源负责人** 牵头。数据库、视图和 JSON 文档各有原始身份，预览与正式登记的许可分开确认。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-01-01 <a id="03-06-01-01"></a> | 资源发现与预览 | 数据库身份、对象和可见字段 | 按授权发现目标并分页预览 | 设计人取得正式来源候选 | 从单页推断全集或读权 |
| 03-06-01-02 <a id="03-06-01-02"></a> | 设计、复制和同步 | 原版本、目标库及核准差异 | 按对象复制、同步并核分项结果 | 目标管理员核保存后的字段和关系 | 部分失败后整批再写 |
| 03-06-01-03 <a id="03-06-01-03"></a> | 登记与关系设计 | 正式表、业务键、关系及视图声明 | 按原对象登记并核关系方向 | 空间设计者按正式引用取视图 | 依赖不可读仍判断为空 |
| 03-06-01-04 <a id="03-06-01-04"></a> | JSON 定义和业务值 | 文档来源、结构及版本 | 校验类型、嵌套和显式空值，按原键载入 | 业务页收到合法结构和值 | 损坏文档显示为正常空数据 |

## 交付与接收

实现分工见[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-06-data-options.md#需求与源码覆盖)。2027-01-01 本批工程结果交接：资源发现与预览由设计人接收，设计、复制和同步由目标管理员接收，登记与关系设计由空间设计者接收；实服权限、正式登记回执、关系版本和独立重开仍按责任方条件办理。

## 验收标准

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（03-06-01-02、03-06-01-03，本地已验）。复制表按原表头和非空字段集合核全部新增。数据库与数据表登记共用单记录回执和原键回读，空结果、丢回执及重读不得造成重复创建。验证撤回草稿、缺正式键、回读失败重查及复制时多出视图，回读重试不重发。

第 1088 批（03-06-01-03，本地验证）。[关系结构保存](../../tests/runtime/page/database/catalog/table-and-view-page.relations-and-commands.test.ts#L720)要求主从端点与字段查询完整，写入前再次核对两次原查询、可读字段与编辑快照。查询重置、原表改名或字段未读全时保留原草稿，零提交。[应用名称](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L1276)只按正式键解析，带首尾空格的引用保留原值，不套用其他应用名称。实服关系版本及重开仍待验。

第 883 批（03-06-01-04，JSON 定义和业务值）。[新增和导入](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L184)分别确认正文和目录后，按[原键及新增时的完整路径](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L124)核对登记。回读缺行或改指时，保留已保存提示和[重新读取](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L102)，不装载替代文件，不重放任一写入。[页面复核](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L553)覆盖缺行、同键换文件和恢复。[空白正文](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L88)提示核实原文件，禁止按空对象编辑，[对照](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L604)确认合法空对象和空数组仍可重开。[嵌套值](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L28)保留显式空值和布尔值。待服务方核原文件版本条件及两项原次回执，再由消费应用按正式来源与命名视图独立查询。

第 882 批（03-06-01-03，登记与关系设计）。[未登记表与视图](../../src/platform-adapters/resources/database/catalog/table/view-ops.ts#L215)只接受选中库的本次读取。[确认登记](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-register.ts#L96)先核原库查询及原名单，两者任一失效须刷新。[错库与取消选择](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L1232)不返回空名单，[同键重查](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L763)不发登记命令。[关系端点](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-relation-validation.ts#L199)分别核主外表及库，字段未读全停止保存，[不可读对照](../../tests/runtime/page/database/catalog/table-and-view-page.relations-and-commands.test.ts#L795)随目录回归。待服务方提供正式登记回执和关系版本，由空间设计者按原引用独立重开。

第 881 批（03-06-01-02，设计、复制和同步）。[复制分项](../../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L453)按表头和字段分别核回执，[部分复制](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L1069)不按整批成功处理。[同步入口](../../src/platform-adapters/resources/database/catalog/table/sync-view-ops.ts#L51)核原库、原表、字段视图和原查询，准备期间重复触发只派发一次。[回读](../../src/platform-adapters/resources/database/catalog/table/sync-view-ops.ts#L105)不再强行选回原表，已确认后换表提示独立刷新原表字段。[六项对照](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L1198)覆盖错库、错表、错字段视图、派发前后切换和并发点击。超时保留未知，待服务方提供原次标识、源目标版本、字段及关系分项结果，再由目标管理员按原引用重开验收。

2027-01-01 本批工程复核：[表复制](../../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L378)在预检、字段暂存后和准备保存日志前核对原命令。取消、更换来源键或修改目标时仅撤回原暂存，不派发旧批次，保留新名称。目录另选行不替换原来源。资源发现与预览通过物理表、数据库视图的正常查询，以及公开查询拒绝、AjaxResult 拒绝、字段归属隐藏重复、分页迟回和新请求接管反例；设计、复制和同步通过复制字段完整回读、字段新增权限拒绝、部分回执、源字段变化、同步明确回执、超时未知和选择漂移反例；登记与关系设计通过表视图登记、项级拒绝、未知回执原批核验、重复登记、关系端点缺失和待查期间变化反例。页面接收入口分别复核预览、登记和元数据同步。实服权限、正式回执、关系版本与独立重开未在本批执行，恢复首项为责任方提供同键不同源、隐藏目录、源目标版本和原次回执样本后按原引用重开。

第 880 批（03-06-01-01，预览并发）。物理表与数据库视图按[本次刷新回执](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L360)确认预览。新请求接管在途读取后，[页面](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-refresh.ts#L88)不因旧请求迟回清空新结果或误报失败。[同页重复刷新](../../tests/runtime/page/database/catalog/preview/preview-binding.test.ts#L280)核旧调用不得借用新结果，[跨页迟回](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L282)核保留新页且只发两次查询。目录测试采用本地服务夹具。待资源服务方提供同键不同库、隐藏目录和受限分页的正式样本，再由设计人对照原库、对象、可见字段及总数，正式登记权限另验。

对同名不同来源的对象分别执行预览和正式登记核对，再由使用页面独立读取目标。

2027-01-01 本令 03-06-01-04 复核 JSON 定义和业务值：[登记前核对目录输入](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L172)，正文上传中改名或改描述时，停止本次登记，用户核对新草稿后继续保存目录，正文不重传。数据资源负责人主责，业务页运行负责人接收。实际调用沿正式 Base_JsonData 目录 DataView 和 JsonDocumentFile 文件 DataView，正常样例保留对象、数组、显式 null、false 和空对象或空数组；拒绝样例区分缺文件、空白正文、无效 JSON、错目录键和作用域失效；未知保存、目录回读失败、同键改指及损坏正文均按原调用核验且不重放写入。[文件资源实现](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L64) [页面编排](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L64) [定向回归](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L28) [页面回归](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L229)。本地定向工程范围已覆盖，正式服务版本、原次文件回执及消费模型 Type、DbId 与命名视图的独立查询仍由服务责任方和消费应用补证；恢复首项为提供同一原登记键的正式消费样例后冷开页面并回读正文及业务值。

## 异常与恢复

只核已发分项。复制未完成或来源换版时，保留原引用，禁止猜测新映射。
