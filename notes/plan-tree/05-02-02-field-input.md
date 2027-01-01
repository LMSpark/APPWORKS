# 05-02-02 输入与校验

[05-02 展示、输入、选择与反馈](05-02-interaction.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-02-02)

## 目标与边界

按字段类型、写入许可、必填及业务规则采集本次修改。表单将有效编辑交所属视图，显示具体失败字段和可修正原因。

## 责任与前置

**组件交互负责人** 牵头。读取、隐藏、脱敏、写入和必填由正式结果独立决定，组件只按视图消费。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 05-02-02-01 <a id="05-02-02-01"></a> | 字段能力消费 | 本次正式视图和原行 | 逐字段读取显示、脱敏与写入许可 | 表单按原查询显示可用操作 | 把必填或角色当作可读写 |
| 05-02-02-02 <a id="05-02-02-02"></a> | 输入与校验反馈 | 原字段、用户修改及规则 | 转换并校验实际值，反馈原位置 | 编辑者获得可修正错误或有效改项 | 把未加载项清空或提交未变字段 |

## 交付与接收

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](05-02-interaction.md#需求与源码覆盖)。

2027-01-01 本轮定向交付：普通读取失败或挂起时保留禁用的分页入口，明确拒读时撤下分页，重读成功后按本次结果恢复，接收方为表单字段渲染与组件交互负责人；输入与校验反馈保留请求状态和迟到响应隔离，接收方为 DataView 保存消费者。正式服务回执、部署启用和独立业务签收仍由责任方按原执行域复核。

## 验收标准

2026-12-25 公共包连续落地（05-02-02，本地验证）。[文件浏览/上传缺服务](../../packages/spark-component/src/tests/runtime/file-field-actions.test.ts#L34)拒绝并提示缺少服务；[错误反馈缺页面服务](../../packages/spark-component/src/tests/runtime/file-field-actions.test.ts#L21)记录 `PAGE_SERVICE`。[实体选择缺服务](../../packages/spark-component/src/tests/runtime/selector-field-actions.test.ts#L5)拒绝，选择器把失败显示在字段下方。根测试 `--maxWorkers=3` 954 文件 21,034 项通过。未验实服。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（05-02-02-02，本地已验）。未设限时保留原有限数值给模型校验，版本超出安全整数范围不写入。原有上下限、清空和只读仍按字段合同。[FieldNumber.vue 118](../../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L118)、[dimension-design-page.test.ts 270](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L270)。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（05-02-02-01、02，本地已验）。图片、路径、浏览与上传两项值显式声明字符串类型。交替编译三个布尔控件，核开发和生产输出。[file-field-value-props.test.ts 35](../../packages/spark-component/src/tests/runtime/file-field-value-props.test.ts#L35)。

2026-12-18 第 1052 批（05-02-02-02，本地验证）。[列校验](../../packages/spark-data/src/validation/validation.ts#L188)在保存前拒绝非有限数字、整数列的小数和无效日期对象。[列类型用例](../../packages/spark-data/src/tests/crud/validation/column-validation.test.ts#L226)验证六种数值类型及日期、日期时间，保留零、允许的小数和有效纪元日期。

[记录编辑](../../tests/runtime/component/data-view-record-editing.test.ts#L349)同时修改 A、B 两行。A 输入正负无穷或 NaN 时，错误定位到 Records@default.caption，保留原输入，保存请求为零。更正为零后只提交 A 一次，清除错误，B 仍在编辑。使用本地服务夹具。

2026-12-18 第 1051 批（05-02-02-01，本地验证）。[字段写入](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L315)在只读或表单禁用切换后拒绝旧操作，解锁后重新发起才可编辑。[选择框](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L458)分别核对值和记录模式的旧回调与新选择。[四类文件字段](../../tests/ui/field/file/field-file-lifecycle.test.ts#L97)解锁后不写入旧结果。

[富文本图片](../../packages/spark-component/src/components/fields/data-components/composables/state/useHtmlEditorState.ts#L139)按原绑定接收上传结果，插入时另核本次编辑许可。[编辑器用例](../../tests/ui/renderer/renderer-field-advanced.test.ts#L813)验证锁定再解锁后原请求仍显示等待，完成后提示未插入，正文不变。旧图片失败后解锁，新图片失败仍可手动重试，仅发送新文件。

2026-12-16 第 720 批（05-02-02-02，本地验证）。[数字字段](../../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L124)将传入空值与有效零分开，超限时以占位提示原值，不把原生控件的边界修正写成编辑。范围两端分别显示，修改一端保留另一端原值。[真实控件](../../tests/ui/field/value/field-basic-value-controls.test.ts#L645)验证 null、未定义、空串、零和清空；[单值与范围](../../tests/ui/field/value/field-basic-value-controls.test.ts#L690)验证接收超限值不发更新、只读不回传、解锁后修改起点保留超限终点。DOM 模拟，未验实服。

2026-12-16 第 719 批（05-02-02-01，本地验证）。[提及选择](../../packages/spark-component/src/components/fields/data-components/text/FieldMention/FieldMention.vue#L193)要求正文可编辑、前缀匹配、候选唯一可用且持久化值相符。搜索后复核原绑定与回写字段。附加字段仍由原视图独立判断写许可。[原查询夹具](../../tests/ui/field/value/field-basic-value-controls.test.ts#L624)验证仅正文可写、仅附加字段可写和两者均可写，正文必填不扩大写许可。[交互复验](../../tests/ui/field/field-standard-data-contract.test.ts#L110)覆盖切行、前缀不符、禁用、移除、同名、改回写字段和新行重新搜索。未验实服。

2026-12-15 第 435 批（05-02-02-01、05-02-02-02，本地验证）。混合许可表单保留可写字段的显式清空，只读及未改字段不随交。[表单校验](../../packages/spark-component/src/components/containers/data-views/RendererForm/zero-code.ts#L64-L82)在响应式草稿变化或重新发起校验后使旧结果失效，结束时解除监听。[延迟校验](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1236-L1263)复现同一行改值、改后恢复和后发先返，修复后旧调用均返回 false，稳定草稿及重新校验通过。未验实服。

2026-12-14 第 342 批（05-02-02-02，本地验证）。[表单规则](../../packages/spark-component/src/components/fields/columnFormRules.ts#L58)按列的 reject 提示首尾空白，normalize 先转换校验副本，再核长度、格式和原查询必填；实际写回仍由 DataView 保存处理。[真实表单](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1309)验证未配置、拒绝及规范化三种输入，错误留原字段且不应用，修正后同一请求仅提交名称与 false 改项及原键、凭据。模拟传输前停止，未验实服。

2026-12-14 第 251 批（05-02-02，本地验证）。[原生表单](../../packages/spark-component/src/components/containers/data-views/RendererForm/zero-code.ts#L77)缺校验器、返回后表单已换、字段仍在校验或已有错误时不应用改项。[验证](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1235)按原查询分别核默认缺载荷、拒绝、带系统键拒绝、可见只读及显式空授权。内嵌 Web 校验器下，清空必填名称显示原字段错误，保留 false 草稿，修正名称后两项进入同一原键请求。测试在模拟传输前停止，不代表实服回读。

[四类字段同表验证](05-02-interaction.md#验收标准)覆盖表单显示到保存请求，缺载荷策略及实服回读分别验收。

2026-12-13 第三十三批（标准组件，1 批）核实体选择的原生字段值与查询范围。独立回读不得混同缺失、空值、显式未定义和非有限数值，普通对象不以属性排列顺序判变。 数据层统一比较原生值，查询刷新身份保留嵌套属性存在性与原生值类型。原键回读、字段可读性和临时视图释放仍独立核验。跨层 38 与 17 项、应用消费端 108 项通过。

缺载荷、显式空、只读、必填和可写逐种复验。核零、空串和 false，确认原改项和实际回读。

## 异常与恢复

权限或原字段无效时阻止继续提交，保留可核错误，重新查询后再编辑。

[数字字段展示](../../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L124)。字段仅展示时不得产生编辑。原值在范围内但按显示精度舍入会越界时，提示已保存的原值，保留未改端点。上限 9.96、精度一位小数时，9.91 显示为 9.9，9.959 保留原值提示。未裁决的权限默认策略仍待取证。

2027-01-01 本令定向复核由组件交互负责人主责，接收方为表单字段渲染与 DataView 保存消费者。正常场景按原查询权限显示可见字段并保留零值、false 和有效改项，拒绝场景按隐藏、脱敏、只读、必填和校验错误分别阻止越权写入，反例覆盖缺权限载荷、无效数字和保留未修正草稿。`tests/runtime/data-view/dataview-crud-bridge.test.ts`、`tests/ui/field/value/field-basic-value-controls.test.ts`、`packages/spark-data/src/tests/crud/validation/column-validation.test.ts` 与 `packages/spark-component/src/tests/runtime/record-editing.test.ts` 的本次定向执行通过；当前实现对普通正式实体缺少或为 null 的权限载荷仍沿用 allow，正式服务尚未裁决该默认语义，因此不改变实现。恢复首项为权限服务方提供同一 GetData 模型的有效载荷、省略载荷、null 载荷和显式空对象样本及写入裁决，再按结果确定策略并复验本节点。[本轮台账证据](../data-space-retirement-ledger.md#appworks-field-input-20270101-341)
