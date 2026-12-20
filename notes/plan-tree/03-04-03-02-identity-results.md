# 03-04-03-02 统一身份和结果表达

[03-04-03 基础类型与结果约定包](03-04-03-foundation.md) · [合同与依赖](03-04-03-foundation.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现可区分原来源和原操作的身份及结果类型。数据与服务项目按同一语义解析结果。

## 责任与前置

**平台基础能力负责人** 牵头。原范围、对象键、分项终态。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-03-02-01 <a id="03-04-03-02-01"></a> | 范围与引用 | 企业、应用、来源与对象键 | 分别表达创建归属、运行范围及数据引用 | 下游可比较同键对象是否同源 | 名称或局部键被当全局身份 |
| 03-04-03-02-02 <a id="03-04-03-02-02"></a> | 缺值与类型 | 缺失、空、零及布尔值 | 定义存在性及可序列化语义 | 数据与配置读取方可无损往返 | 零值或 false 被默认值覆盖 |
| 03-04-03-02-03 <a id="03-04-03-02-03"></a> | 分项结果 | 操作键、目标、回执 | 区分未发、明确失败、部分完成、未知及回读失败 | 页面和运维能决定是否只补读 | 丢失未知分项或请求键 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p01)。先由本项目验证同键、缺值与部分成功，再由[04-03 页面动作、回传与退出](04-03-actions.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

直接参与的包有[spark-utils](00-appworks-plan.md#package-spark-utils)。先核跨项目共享的引用与结果表达，再由实际调用方验证同键隔离。领域回执仍由数据空间保管。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-04-03-02-01](#03-04-03-02-01) 范围与引用 | 应用模型消费工具包的蓝图种类校验。[project-blueprint-tree.ts 32](../../packages/spark-project-model/src/blueprint/project-blueprint-tree.ts#L32)、[spark-utils/index.ts 109](../../packages/spark-utils/src/index.ts#L109) | 补齐功能 | 数据包已核本地装配及原表来源，正式跨企业引用仍缺服务证据 | 按[原视图来源验证](#验收标准)复验重装前后同键隔离，再取双企业服务端原次拒绝和回读证据 |
| [03-04-03-02-02](#03-04-03-02-02) 缺值与类型 | 基础类型守卫可用，运行输入检查属性是否存在。[spark-utils/index.ts 15](../../packages/spark-utils/src/index.ts#L15)、[runtime-page.ts 414](../../packages/spark-project-model/src/page/runtime-page.ts#L414) | 验证复用 | 已核命名视图及请求载荷，实服回读待验 | 以[节点实参对照](#验收标准)核服务接收与回读，区分缺失、空、零和 false |
| [03-04-03-02-03](#03-04-03-02-03) 分项结果 | 数据包记录分项结果，动作端核保存回执。[dataset-save-journal-delegate.ts 276](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L276)、[action-data.ts 905](../../packages/spark-component/src/page/actions/action-data.ts#L905) | 验证复用 | 数据包保留分项，页面已核[成功回执一致性](#验收标准)，实服待验 | 让数据包和页面分别处理失败、部分完成、未知和回读失败，核同一原次 |

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-04-03-02-02）。统一冻结已归调用者所有的数据，使用显式栈和对象去重。验证循环引用、浅冻结父对象、符号属性、访问器和深层输入。

## 验收标准

2026-12-19 第 1221 批（03-04-03-02-03，本地）。第 619、620 批已核分项与汇总，本批补分项产生前的[公共响应解包](../../packages/spark-utils/src/http/ajax-result.ts#L54)。状态码溢出不再被当作明确拒绝。保留原有协议错误码 0、有限拒绝码、原始传输错误选项和成功载荷中的 false、0、null。[包内](../../packages/spark-utils/src/tests/http-client-base.test.ts#L80)核正常响应和错误响应体。[两类注册](../../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts#L221)再次保存不重发。[逻辑视图](../../tests/runtime/page/structured-config/design-clients.test.ts#L416)再保存只重读原对象，内容相同仍待原提交终态。未以模拟回执证明服务端执行。

2026-12-19 第 1188 批（03-04-03-02-03，本地）。[工作流关联模型复制](../../src/platform-adapters/data-space/model-source/model/model-component-fork.ts#L132)按原批次的表和新增键提供分项结论，交给[隔离核验列表](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-query-source-edit.vue#L31)。批次未确认时区分未派发、未生效和未知。确认后按键核对缺行、重复、字段值和原定义保留范围，先前已核项与后续待回读项分开显示。任一项不符不得完成隔离。[补读对照](../../tests/runtime/page/structured-config/workflow/source/workflow-query-source-edit.test.ts#L599)验证缺关系、字段不同、读失败和原定义缺失，恢复后原键不变、写入次数不增。[派发状态](../../tests/runtime/page/structured-config/workflow/source/workflow-query-source-edit.test.ts#L634)覆盖丢回执、预检拒绝和未派发。未据此确认服务端部分提交明细。

2026-12-19 第 1187 批（03-04-03-02-02，本地）。[定义草稿签名](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L101)、[模型新增暂存](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L264)及[关联模型复制](../../src/platform-adapters/data-space/model-source/model/model-component-fork.ts#L77)按原生值核对，普通对象属性重排不改变结果。[按字段核验](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L574)要求返回行实际含有指定字段，允许额外服务字段。[草稿对照](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L753)覆盖缺失变显式 undefined、null、零或 false 时零派发且保留修改，以及重排后正常提交。[编辑差异](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L786)核显式 undefined 改变原签名。[关联复制](../../tests/runtime/page/structured-config/workflow/source/workflow-query-source-edit.test.ts#L577)区分参数重排和新增参数。[复制投影](../../src/platform-adapters/data-space/model-source/model/model-fork-definition.ts#L33)不提交查询列的 undefined 占位，[关系与模型过滤](../../src/platform-adapters/data-space/model-source/model/model-fork-graph.ts#L97)只改写已复制成员。[复制值对照](../../tests/runtime/page/design/native/relation/data-space-model-fork-graph.test.ts#L64)验证 null、零和 false 原值保留。未改变服务序列化合同。

2026-12-19 第 1186 批（03-04-03-02-01，本地）。工作流隔离查询来源时，[单模型复制](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L322)固定调用传入的模型键和目标名，逐份核对原模型、字段查询和完整性。[关联模型复制](../../src/platform-adapters/data-space/model-source/model/model-component-fork.ts#L63)保留原视图和专用视图的读取证明，在扩展字段查询到新键之前再次检查，正常扩展后重新取证。提交后的核验仍用原批次及独立回读。[单模型](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-fork.test.ts#L78)和[关系分量](../../tests/runtime/page/structured-config/workflow/source/workflow-query-source-edit.test.ts#L555)分别覆盖同键重读、读取不完整和中途换名等情况。未验证实服绑定或跨企业复制。

2026-12-17 第 818 批（03-04-03-02-03，本地）。[新增模型联合回读](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L458)逐视图检查完整结果，汇总前复核各次读取证明。[已确认写入后的三组补读](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L733)模拟模型或字段结果不完整、读字段期间模型同条件重查，均保持原模型键和待回读状态。首份不完整时不读字段，恢复后按原键确认，整程仅写一次。未验证实服分项回执或并发更新。

2026-12-17 第 817 批（03-04-03-02-02，本地）。[新增模型保存](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L292)将来源副本传给读取方，按原生值复核返回结果，核对通过后使用原预览创建。[来源路由六组对照](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L707)在原先缺失的位置新增显式 undefined、null、零或 false 均拒绝写入，读取方改写输入不改变原预览。仅重排已有零和 false 的属性时提交一次。测试使用模拟来源，未验证服务往返。

2026-12-17 第 816 批（03-04-03-02-01，本地）。[模型新增会话](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L146)在模型目录、独立字段视图、原模型复制和提交前暂存核对中统一按数据包查询标识比较输入。[重新加载对照](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L674)在原查询上新增显式 undefined 参数并重查，原模型预览和在途字段准备均不能沿用新范围提交。仅重排字段查询属性时一次写入并核对生成键。参数用于模拟范围差异，未证明实服绑定版本或跨企业引用。

2026-12-16 第 619 批（03-04-03-02-03，本地）。[保存动作](../../packages/spark-component/src/page/actions/action-data.ts#L902)在执行成功后续动作前[核对分项](../../packages/spark-component/src/page/actions/action-save-receipt.ts#L35)，接受未编辑视图无分项，拒绝目标外视图、重复视图、失败明细、非法计数和汇总不符。[本地保存后修改返回结果](../../tests/runtime/page/save-dataset-recovery.test.ts#L667)覆盖八个反例与正常对照。反例均只写一次，回读保留变更，页面提示核验原提交并停止续接。单凭零汇总无法识别同时被抹掉的全部明细，后续见[第 620 批日志核对](03-04-03-foundation.md#验收标准)。未证明实服执行或回读。

2026-12-16 第 618 批（03-04-03-02-02，本地）。[立即及延后装配](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L657)均区分节点传值与视图原配置。节点未传、无声明默认值时，调用快照不新增该键，目标视图有预置值则保留，另一个视图同名条件不变。声明默认零、显式 false、null 和空数组保留原类型。[原生页面请求](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L412)核实际载荷保留预置字符串、零、false、null，缺失键和页面专用参数不下传。与[原配置页回读](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L309)一致。未验证实服回读。

2026-12-16 第 617 批（03-04-03-02-01，本地）。[查询执行方绑定](../../packages/spark-data/src/data-view/data-view.ts#L291)时固定[原数据集、表、资源类型和资源 ID](../../packages/spark-data/src/strategies/query/read-result-delegate.ts#L128)，配合原有冻结模型绑定及执行域检查。绑定失败或销毁时释放。与原来源不符时拒绝沿用读取证明、操作状态和派生查询。[同场景同名模型](../../packages/spark-data/src/tests/identity/scenario-model-identity.test.ts#L250)逐项更换实例和资源。[同应用双企业](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L236)把 B 表资源改为 A 来源后不能沿用同键工单结果，未增加请求。测试中复原原值以完成正常分派对照，正式换源须重新装配。未验证实服资源合同。

两家企业使用同名对象、同键 K 和不同提交，核结果接收方能准确区分来源、对象及原次。

用两家企业的同键对象各做一次分项解析。区分原范围、资源和原操作，分别保留未发、失败、已确认和待核。页面另记原对象回读失败，不能用一个总成功标记覆盖分项。

## 异常与恢复

身份缺项由调用者补齐，旧版本不能表达未知时停止转换并保留原结果。
