# spark-reference-data

物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。

只从 `@spark-appworks/spark-reference-data` 导入。

## 使用和验证

[workspace](src/dictionary/workspace.ts) 与[宿主调用](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts)对应。页面只注入本次允许的候选字段。目录发现不授予数据权限。

[DictionaryConsumer](src/dictionary/consumer.ts) 为[导航配置](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts)刷新命名选项。传入完整视图键、当前实例的解析函数与执行域检查。按原键取读取器，使用时重核查询代次。`ready` 才可选，`empty` 表示本次读全且无候选，`unavailable` 表示读取失败或已失效。后两种只按原业务行的字段权限回显值，不沿用上次的候选，不推断删除或停用。导航、桌面及宿主各自使用本项结果。宿主重选须先刷新处理方式并确认原草稿未变，属性名仍可独立编辑。

字典定义在原归属下明确返回逻辑删除标记时报告 `definitionDeleted`。原归属或标记受限报告 `definitionRestricted`，本次未查到报告 `definitionMissing`，非法标记报告 `unread` 并保留原次复查。以上结果均不能判定某条业务值停用。候选撤下后，蓝图仍可通过原业务 DataView 单独撤回未提交的改选。宿主只撤回处理方式，保留参数属性及其他成员。

同一入口为 [Excel 字段映射](../../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts)按定义键复核采用的输出。重新查询不改变字典维护页的选择。正式写入的并发检查仍由服务端负责。

[DictionaryChoiceDraft](src/dictionary/choice-draft.ts) 在首次编辑前绑定业务 DataView 和各字段的候选视图。选用时捕获原类型、条目键、原生值及显示名。再次加载候选不会改变原选择。保存前对原变更行调用 `verify`，派发前调用 `assertCurrent`。提交后只用原批的 `readback` 复查。回包中 `items` 按原行和字段的选用顺序报告结果。单个来源未读全标记为 `unread`，继续检查其他来源。共用定义未读全时整批无法判定。只有 `complete` 为真才可结束回读，仍需展示已发生的差异。否则保留原回执，只重读、不重发。切域或改稿中止本次核对。无变化的历史值不按当前候选重挂。业务视图释放时解除监听。 文本候选按原定义的字符型或数值型规则查重，选择和写回保持原生值。冲突只撤下该次选项查询，其他来源不受影响。

[PhysicalSource](src/physical-source.ts) 供 [Excel 换表](../../src/platform-adapters/resources/semi-structured/excel-import/target-selection.ts)和[字段引用](../../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts)共用。换表按原应用、数据库关系和登记键核完整列及物理类型。引用只比较所选输出，原表与视图沿用表优先及别名规则。两者通过原 DataTable 的独立查询视图读取目录，不加载目标业务记录，不占用选择器。目录重查与正式写入之间的版本条件由服务端保证。

[verifyDimensionReferences](src/dimension-reference.ts) 由[来源绑定编辑器](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts)调用。选用目标或启用绑定时，先固定原候选结果，等模型及台账检查完成，再以原正式键在同表的独立视图核对编码、状态、版本和有效期。期间变化时保留草稿，使用“刷新目标维度”重读候选，核对后显式保存。相同编码不能替换原键。原提交待核时只查原次。

[DimensionSourceBindings](src/dimension-source-binding.ts) 接收当前蓝图中的应用、节点和主数据空间。capture 提取来源键、模型或平台注册合同、投影用途、事件编码及相互独立的绑定和载荷版本。只保留本次交接的标识。verify 要求在同一执行域通过原绑定键读到唯一、完整、字段可见且与原交接相符的正式记录。

[规则启用](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue)使用 DimensionSourceBindings.requireActive。主项目传入原场景的 validationByEvent、事件编码与状态读取方法。独立选项查询要求正式模型、原事件参数、完整可读字段。保留原视图行集和查询条件。规则只要求存在有效来源，多个候选按各自的应用、节点、版本、模型或合同及有效期判断。查询失败或无法读全时整次停止。新增映射在创建行前用 versions 核对绑定与载荷，映射初始版本只取绑定版本。

[蓝图来源编辑器](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts)在选中已保存的来源和成功回读后记录原版本。首次写入前先核原映射，随后在同表独立按 byId 查询原主行，使用 verify 的 binding 用途。另核原绑定编码、状态、有效期、账套字段及可读说明。只改子项也必须通过。发生变化时保留草稿。已确认或未知的原提交沿用回读或原回执核验。

[事件与提交协议共用的读取](../../src/platform-adapters/resources/structured-config/dimension-source/source-readback.ts)使用原 byId 视图在同表独立查询。两者在打开、首写和已确认回读时复核。事件只维护数据模型来源，协议只建立业务结果的未启用草稿。policyDraft 核草稿的原绑定及版本，policyVersion 分开读取协议格式与配置版本。查看旧策略时仍按原策略键核明细，不用当前绑定版本改写历史。

[DimensionSourceMappings](src/dimension-mapping.ts) 供[来源映射的模型保存规则](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts)和[来源绑定编辑器](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts)使用。数据模型与平台事件分别在 editByBinding、platformByBinding 维护映射。checkRows 与子集合共用按 binding_id 精确读取完整明细的检查，checkPairs 在同一绑定中按来源字段键和目标定义键判重。

validateDraft 检查映射版本和常量值。绑定版本、映射版本、目标定义版本分别属于各自的正式记录。三者可不同，不能互相补值或推断历史版本。宿主以 fields 捕获原映射，提交已有绑定前独立复查，确认后按原键核对未修改行。只改停用绑定的说明时保留原映射，不要求把历史目标重新选为当前候选。

[DimensionSourceCollections](src/dimension-collection.ts) 供[蓝图来源绑定编辑器](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts)使用。打开和确认后回读都将同一绑定的 byBinding 和 parentsByBinding 交给 capture，按原键核对归属、名称、模型名及顺序号。两个视图任一被刷新，旧结果即失效。字段缺失或被遮蔽不表示没有父项。

validate 只判断本次可编辑集合的归属、同级名称和父链，主外键是否对应正式模型由宿主按目标节点核实。checkRows 用于同一表的独立查询，宿主再将其与打开时的原集合比较。集合与字典项共用父链遍历，集合按父集合键、字典项按同类型父码分别判断。包不请求服务、不决定权限，也不重发写入。

[readDimensionDictionary](src/dimension-dictionary.ts) 供[维度中心](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue)的“已有映射（只读）”使用。传入同一 DataSet 的类型目录和 byType 明细视图。选择类型后检查各分支，选中明细显示从上到下的原始编码。类型切换、查询或当前行变化后重新计算。父码只在当前类型内精确匹配。显式空串或 null 表示未填写，缺字段、遮蔽、含首尾空白或非文本值不作顶层处理。

遇到循环，优先说明所选项的问题。其他分支有循环时，仍可查看能完整定位的路径。当前可读结果中无法定位父项，只能说明本次未能配对。函数不发请求，不改变选择，不生成可写的维度关系。

[dimensionDirectoryCodeRule](src/dimension-directory.ts) 接收本次目录的 DataTable 和宿主的状态解析函数。由[维度场景](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts)传入 formalBit，挂到维度定义和业务分类。新增、改码只查本次涉及的编码和可读的同码写法，停用记录也算占用。改码仅排除原键和原编码都吻合的本行。分类不使用定义版本。

定义新增、改版、改期或启用时，按规则与来源引用的读入口径校验安全正整数版本及有效期。只改版本、期间或状态时按原键查询，不重做全目录查重。改码时复用本次编码查询。两条路径均核原版本、期间、状态。可单独停用或修正原值未变的历史错误。仅改名称不触发此规则。未读全、额外筛选、查询身份变化或目标无法确认时拒绝派发。确认未发可在原窗修正，结果未知只核原回执。版本递增和写入时的并发裁决由服务确定。

[DimensionDefinitionVersion](src/dimension-reference.ts) 用于来源引用和[目录删除](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts)。先以正式键和编码定位，再核同一版本和有效期两端。新增引用还须处于有效期内。删除历史记录只核期间是否变化，仍以本次查询的删除许可和正式回执为准。查询被收窄、无法核准身份或缺少版本字段时停止提交。

[DimensionRuleDefinitions](src/dimension-reference.ts) 供[维度规则编辑器](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue)首次启用和明确未派发的重试使用。按本次结果的固定编码去重，一次过滤查询每个编码对应的可见定义。每个编码须恰有一个已启用且在有效期内的定义。附加筛选可能掩盖重码，核验视图有这种筛选时拒绝确认。选择不占用目录视图，不向规则补写定义键。读取来源后调用 assertEffective，核原选定义没有过期且其他同码定义没有同时生效。按字段动态取码的结果保留原表达式，适用性由运行服务判定。

首次启用前重查事件和来源。零派发重试时，原事件键、固定定义键、版本和期间须与本批次一致。发生变化时放弃原批次，保留草稿供人工重新确认。未知或已确认待回读的提交只核原请求。

[DimensionValidity](src/dimension-validity.ts) 也供[模型约束](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts)和[规则来源锚点](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue)共用。正式读取只将 null 和空串解释为未限定，缺字段、非法日历日期和倒置区间都拒绝。新增草稿可不填边界。沿用原日期口径，两端包含在内，纯日期按 UTC 零点，无时区日期时间按浏览器本地时间，带偏移按指定时区。此处检查选择时点，服务端仍负责归属、历史适用版本和写入时的最终判定。

在根目录运行 `pnpm --filter @spark-appworks/spark-reference-data run test:run` 验证包内合同。
