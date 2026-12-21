# 03-04-04-02 校验声明和业务值

[03-04-04 结构化数据包](03-04-04-structured-data.md) · [合同与依赖](03-04-04-structured-data.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现结构校验、错误路径定位及显式空值保留。蓝图、页面和数据项目按字段定位冲突。

## 责任与前置

**数据格式负责人** 牵头。兼容版本、声明结构、入参样本。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-04-02-01 <a id="03-04-04-02-01"></a> | 读取声明 | 正式 Schema、引用及版本 | 按来源解析根类型、成员及组合约束 | 设计和运行读取同一结构 | 引用缺失仍推测字段类型 |
| 03-04-04-02-02 <a id="03-04-04-02-02"></a> | 校验业务值 | 结构、原值及存在性 | 检查字段、数组项、空值和约束，保留错误路径 | 调用方定位到原对象和具体字段 | 校验自动改写合法值 |
| 03-04-04-02-03 <a id="03-04-04-02-03"></a> | 兼容与往返 | 历史版本、候选结构 | 按明确兼容范围核旧值读取与重新表达 | 发布人取得可读版本及不兼容清单 | 用新默认值覆盖历史记录 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p02)。先由本项目验证结构化配置与业务值，再由[04-02 页面输入与视图绑定](04-02-bindings.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

直接参与的包有[spark-json-document](00-appworks-plan.md#package-spark-json-document)。先核结构声明与错误定位，再用历史配置作无损往返。只在查明实际消费者后决定依赖调整。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-04-04-02-01](#03-04-04-02-01) 读取声明 | 有 Schema 规范化和路径解析入口。[schema-standardize.ts 94](../../packages/spark-json-document/src/schema/schema-standardize.ts#L94)、[spark-json-document/index.ts 101](../../packages/spark-json-document/src/index.ts#L101) | 验证复用 | 已核[同标识换版及引用隔离](#验收标准)，外部定义须显式提供 | 固定定义来源和版本，在缺引用与冲突引用时向设计人返回路径 |
| [03-04-04-02-02](#03-04-04-02-02) 校验业务值 | 校验器编译约束，AI 业务任务实际校验输入。[schema-validator.ts 197](../../packages/spark-json-document/src/schema/schema-validator.ts#L197)、[business-task.ts 183](../../packages/spark-ai/src/agent/business/business-task.ts#L183) | 验证复用 | 已核[嵌套字段与配置装载](#验收标准)，生产交付待验 | 以正式候选复验发布后独立装载及原字段值 |
| [03-04-04-02-03](#03-04-04-02-03) 兼容与往返 | 有解析、树构建和业务文档入口。[spark-json-document/index.ts 58](../../packages/spark-json-document/src/index.ts#L58)、[spark-json-document/index.ts 151](../../packages/spark-json-document/src/index.ts#L151)、[json-data-page.vue 29](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-page.vue#L29) | 补齐功能 | 已核[旧值保留与独立重开](#验收标准)，正式版本清单待验 | 由发布人逐版核对实际文档、兼容范围及不兼容字段 |

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-04-04-02-03）。两类流程图都通过原 JSON 值解析器，重复成员等损坏原文不能成为新布局。审批兼容旧字符串封装只在流程包解释。

## 验收标准

2026-12-22 [第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)（03-04-04-02-02、03）。[接口导入](../../src/views/features/integration/api-management/ui/interface-list/interface-json-import-dialog.vue#L53)的 FormData 和 JSON 正文均使用包内 parseJsonValue。有效正文按输入原文交接，重复字段和超出往返精度的数字不能替换接口编辑值。

2026-12-20 第 1227 批（03-04-04-02-02、03，本地验收及补验）。[严格读取](../../packages/spark-json-document/src/core/json-types.ts#L59)和 [Schema 校验](../../packages/spark-json-document/src/schema/schema-validator.ts#L197)按原路径报告非法值。AI 参数、查询和场景原文拒绝重名及数值舍入，表单保留错误草稿，设计回读含冲突时保持未确认。原生脚本的声明回调独立处理。详见[原文、回调与回读复测](../data-space-retirement-ledger.md#appworks-values-1227)。

2026-12-19 第 1225 批（03-04-04-02-02、03，本地通过）。[公共解析](../../packages/spark-json-document/src/core/parse.ts#L49)在第 1193 批树还原与第 1224 批数值核对基础上，从原文逐对象检查重名字段，报告第二个字段的位置。不同对象可使用同名键，等值数字和字符串原义保留。由数据空间字段、企业落点和脱敏材料接收。[反例与合验](../data-space-retirement-ledger.md#appworks-keys-1225)覆盖配置不误改、回读不误认和已交材料的冲突。

2026-12-19 第 1224 批（03-04-04-02-02、03，本地供给）。[文本解析](../../packages/spark-json-document/src/core/parse.ts#L18)核原十进制值能否按相同数值写回，等价指数和引号内的数字不受影响。拒绝长整数舍入、小数精度丢失、非零下溢以及将原生 Date、Map 当作空记录。不能复原调用前已舍入的原生数字。由[数据空间包](03-04-05-02-data-execution.md#验收标准)直接消费，按[本批记录](../data-space-retirement-ledger.md#appworks-member-1224)核对实际依赖及下游。

2026-12-19 第 1222 批（03-04-04-02-02、03-04-04-02-03，本地）。第 823、1193 批覆盖建树与平铺导出。本批补[文档序列化](../../packages/spark-json-document/src/core/parse.ts#L26)和[原生成员读取](../../packages/spark-json-document/src/core/json-types.ts#L59)。读取与写出按原键和数组下标报告首个无效值，非有限数、空位不得落成 null。[往返对照](../../packages/spark-json-document/src/tests/json-document-roundtrip.test.ts#L107)核带点字段、数组和单次取值。标准树编辑器[接收文档](../../packages/spark-component/src/components/editors/JsonTreeEditor.vue#L503)失败时隐藏旧树，禁止拿另一份文本修复。纠正后重新装载。[数字输入](../../packages/spark-component/src/components/editors/JsonTreeEditor.vue#L670)清空或溢出不改成零。[挂载对照](../../packages/spark-component/src/tests/filter/json-tree-value-root.test.ts#L52)核有效零、false、null 与切回文本。未验证正式发布或生产文档。

2026-12-19 第 1193 批（03-04-04-02-03，本地）。[树导出](../../packages/spark-json-document/src/tree/tree-build.ts#L55)核对行标识和唯一根，容器根的子项由[平铺还原](../../packages/spark-json-document/src/tree/tree-flatten.ts#L22)统一检查。重复字段、多根、缺父项、孤立循环、标量带子项、行标识错配均抛错，防止保存时覆盖旧字段或丢行。[七项对照](../../packages/spark-json-document/src/tests/json-document-roundtrip.test.ts#L85)核对失败后原树、合法标量根与空值。[页面重开](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L523)复核仅改标题，保留原版本与未知字段。限本地文件夹具，未验证生产历史版本全集。

2026-12-19 第 1192 批（03-04-04-02-02，本地）。[JSON 校验](../../packages/spark-json-document/src/schema/schema-validator.ts#L57)只按自身字段判定存在性。[嵌套字段](../../packages/spark-json-document/src/tests/json-schema-validator.test.ts#L72)覆盖 constructor、toString 和 valueOf，缺失必填项报告具体行与字段，可选省略不报类型错误。[原生动作](../../packages/spark-ai/src/agent/native-runtime/native-script-context.ts#L687)只使用本次提供的回调，[位置参数](../../packages/spark-ai/src/agent/native-runtime/native-script-context.ts#L702)保留空位。[动作实测](../../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts#L432)核对拒绝时零派发及显式 false、null、0 原值。

2026-12-19 第 1191 批（03-04-04-02-01，本地）。[字面量分支](../../packages/spark-json-document/src/schema/schema-standardize.ts#L293)按每个值命中的分支数区分 anyOf、oneOf 与 allOf。没有可接受值时明确拒绝，重复的独占值不再放行。[可空分支](../../packages/spark-json-document/src/schema/schema-standardize.ts#L226)保留枚举等限制。[原声明与输出对照](../../packages/spark-json-document/src/tests/json-schema-standardize.test.ts#L162)覆盖数字零、字符串零、布尔、空值及重复规范化。[ClassModel 属性](../../packages/spark-ai/src/tests/class-model/class-model-to-json-schema.test.ts#L376)验证同一模型上交集与独占选择分别生效。未覆盖任意关键字组合或生产版本。

2026-12-17 第 823 批（03-04-04-02-03，本地）。[建树与编辑](../../packages/spark-json-document/src/tree/tree-utils.ts#L42)在转换原值前拒绝非有限数字，避免重开变成 null。[树导出](../../packages/spark-json-document/src/tree/tree-utils.ts#L158)与[平铺还原](../../packages/spark-json-document/src/tree/tree-flatten.ts#L61)核对标量类型及数值有效性，错误保留行 ID。[八组反例](../../packages/spark-json-document/src/tests/json-document-roundtrip.test.ts#L67)覆盖 NaN、正负无穷与数字行中混入 null、false、字符串零，失败后原树保留零。历史版本全集与正式文件仍待核验。

2026-12-17 第 822 批（03-04-04-02-02，本地）。[数字校验](../../packages/spark-json-document/src/schema/schema-validator.ts#L55)保留扩展关键字支持，数字、整数及可空数字声明拒绝 NaN 和正负无穷。[双入口](../../packages/spark-json-document/src/tests/json-schema-validator.test.ts#L59)按数组下标逐项定位且不改原值。[AI 原生动作](../../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts#L417)遇到非有限值不派发，纠正为含零和显式 null 的数组后按原值调用一次。未覆盖无类型约束的任意值或实服。

2026-12-17 第 821 批（03-04-04-02-01，本地）。[匿名声明编译](../../packages/spark-json-document/src/schema/schema-validator.ts#L337)按同一对象的当前 JSON 内容复用校验器，编译结束移除 AJV 按对象身份的缓存。具名声明仍独立编译。[包内换版](../../packages/spark-json-document/src/tests/json-schema-defs.test.ts#L170)核原位更新、缺引用及修复。[AI 原生动作](../../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts#L401)在数字版接受零，切换布尔版后拒绝零、接受 false，缺引用时报告字段路径，不调用接收方法。未验证远程发布与企业采用。

2026-12-16 第 624 批（03-04-04-02-03，本地）。[树导出](../../packages/spark-json-document/src/tree/tree-build.ts#L55)和[平铺还原](../../packages/spark-json-document/src/tree/tree-flatten.ts#L22)按[对象自身字段](../../packages/spark-json-document/src/core/json-types.ts#L49)保留未知键、原类型和容器结构。平铺行标识重复、同一对象键重复、父项缺失、标量带子项或行不可达时拒绝还原。[显式补缺](../../packages/spark-json-document/src/tree/tree-mutation.ts#L225)先核整组默认值并复制，只补缺少的字段，保留旧版本和原有零、false、null。[包内样本](../../packages/spark-json-document/src/tests/json-document-roundtrip.test.ts#L7)核版本 1 的文档在候选默认版本 2 下仍保留版本 1。版本号为样本业务字段，不能据此认定正式版本可互换。

[JSON 页面](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L523)用本地文件与目录夹具打开旧样本，实际树控件仅修改标题，上传一次，不写目录。独立页面重新查询原文件后核对版本、空键、数字键、带点键、与内置属性同名的键及嵌套数组。验收限于解析后的 JSON 值，未验证原文字节一致、历史发布版本全集或实服写入。

2026-12-16 第 623 批（03-04-04-02-02，本地）。[校验器](../../packages/spark-json-document/src/schema/schema-validator.ts#L260)沿原值区分数组下标和数字对象键，按[统一路径格式](../../packages/spark-json-document/src/core/json-path.ts#L23)显示字段。[包内用例](../../packages/spark-json-document/src/tests/json-schema-validator.test.ts#L4)覆盖嵌套项、缺失、额外字段、依赖、字段名约束和转义，合法零、false、null 与未提供的可选值保持不变。[AI 动作](../../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts#L382)拒绝错误字段且不派发，纠正后仅执行一次。[宿主联测](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L456)用测试接收方法把通过校验的配置序列化为 rule.json，再由 PageTool 和 PageRuntime 装载并核对原值。该连接只用于测试，未证明生产发布、企业启用或所有配置页都执行 Schema 校验。

2026-12-16 第 622 批（03-04-04-02-01，本地）。[编译入口](../../packages/spark-json-document/src/schema/schema-validator.ts#L67)隔离带标识或锚点的文档，引用仅按当前文档和显式提供的定义解析。[根引用装配](../../packages/spark-json-document/src/schema/schema-attach.ts#L33)保留基址、组合和数值约束。[包内对照](../../packages/spark-json-document/src/tests/json-schema-defs.test.ts#L122)覆盖同标识换版、前次定义不可借用、相对引用、重复资源标识、根约束及示例排除。[AI 动作](../../packages/spark-ai/src/agent/native-runtime/native-script-context.ts#L203)保留校验路径，[实际调用](../../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts#L364)中数字零只在数字版执行一次，布尔版及缺定义均拒绝。定位基于 AJV 返回的引用或冲突标识，无法还原字段时报告根路径。未验证远程版本发布与企业采用。

同一规则分别检查蓝图入参和业务行，核缺必需项、空数组、嵌套成员及异版数据的错误路径。

让建设工具和运行装载方使用同一版输入声明。用一组嵌套对象分别传缺项、显式空、false、0 和错型值，比较接受结果及错误路径。页面默认值由调用合同决定，校验器不替换实际输入。

## 异常与恢复

原文保留，按原版本修正冲突后重新校验，禁止隐式丢弃未知字段。
