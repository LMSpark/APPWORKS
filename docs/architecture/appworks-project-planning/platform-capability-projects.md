# 平台能力包项目化规划

本页统一维护 P01～P19 与平台组合宿主的目标职责、交付合同及直接依赖。包项目源自业务目标和数据链。现行代码、装配范围及差距见[实施落点](../code-map/README.md#策划包项目的实施落点)。

## 1. 包项目化的目标和取舍

**让一条公共规则只改一处，让一个应用的变化只影响选用它的范围。** 例如企业申请、工单分派和蓝图保存都需要知道原提交是否被确认。三者共用“这份回执是否完整且只对应本次提交”的判断。申请要核关系键，分派要核接单人，蓝图要核生效版本。这些决定分别由业务方作出。新增一种回执封装时只改公共解析，调整拒绝原因展示时只改申请业务。

从业务中确定边界时，先拿出一笔正常办理和一笔中断的办理，沿[数据交接](appworks-business-dataflow-design.md)追到独立接收人。

1. 找到会让多个消费者一起出错的决定。记录办理人、执行域、原对象、输入版本、判断依据、失败后谁能恢复。两个页面都出现“保存”按钮并不能说明二者共用同一业务规则。
2. 把必须同时改变的规则和状态放在同一责任方。更换接口字段时，正式定义由 P09 维护，传输转换由 P10 完成。提交目标和结果能否对应归 P03。应用只决定经确认后能否办理下一步。
3. 让会独立变化的业务差异留在使用方。租户的配置、工单状态、标书章节、人员决定均按原范围交接。不得把这些内容塞入公共包的应用名称分支，也不得在组合宿主维护第二套业务状态。
4. 用另一个消费者检验抽象。只改变一方的规则或启用版本，另一方的请求、权限、草稿和回读应保持原样。当前仅有一种用途时保留清晰的领域入口，待实际复用得到证明后再决定独立发布。

## 2. 从业务需求确定包的边界

下表用于决定改动应该落在哪里。每行可回查[供给、首个接收任务与验收场景](#对应计划节点)。主项目包括组合宿主及目前随根应用交付的页面、服务和适配代码。第三列描述收敛后的分工。当前实现与目标之间的差距以[源码落点](../code-map/README.md#策划包项目的实施落点)和[原计划节点](../../../notes/plan-tree/00-appworks-plan.md#包项目功能与计划)为准。

### 2.1 同一个人打开应用并办理一笔业务

| 业务变化 | 包内统一处理 | 主项目可去掉的判断与应保留的内容 | 稳定性验收 |
| --- | --- | --- | --- |
| [P01](#handoff-p01) 同一个行号出现在不同企业 | 统一表达身份、作用范围和错误类别 | 去掉按标题或拼接键判同一对象的逻辑。调用方交正式身份 | 甲乙均有 K，切换后不能用甲的结果更新乙 |
| [P02](#handoff-p02) 设计器保存参数，运行页重新读取 | 共用值、结构约束、错误路径和往返校验 | 去掉各页的宽松转换。业务方给出字段含义、约束版本和允许的缺省值 | 0、false、null 各自保真，重名字段阻止写入并保留原稿 |
| [P03](#handoff-p03) 申请、分派及设计保存都要核对原提交 | 根据原查询核实际改项，校对全批及各视图分项，管理待核和回读 | 去掉页面对服务外壳、动作桶和通用失败计数的重复解析。应用给目标、允许动作及后继条件 | 修改夹带删除、同一动作返回两份结果均不得报成功。核原次时写入数不增加 |
| [P04](#handoff-p04) 两个蓝图节点共用同一详情页 | 核页面声明、固定参数、视图依赖和调用生命周期 | 去掉各入口自行拼装调用身份和返回路径的逻辑。应用维护节点及参数策略 | 同页开两次，关闭第一次后旧返回不得改写第二次 |
| [P05](#handoff-p05) 工单和标包都要按权限选行、编辑 | 标准组件消费原视图的字段状态，按原触发行发出意图 | 去掉页面手造列、选行镜像及重复字段守卫。业务保留字段布局和只会收窄权限的条件 | 相同行键、不同字段许可，切页或撤权后旧按钮不能派发 |
| [P06](#handoff-p06) 配置页调用原生办理页再接收结果 | 按各自正式来源核版本，装载视图、执行动作、释放订阅 | 去掉每页自建的场景装载、迟到响应处理和回传通道。页面声明输入、事件及输出 | 确认框等待期间切行或退出，旧动作零写入，其他页面仍可使用 |
| [P07](#handoff-p07) 从菜单、历史链接或冷启动进入同一任务 | 同一套蓝图投影、个人入口核对和切换规则 | 去掉菜单与直达各算一遍可达范围的逻辑。宿主注入个人入口，应用提供节点展示配置 | 隐藏节点不作首页，直接进入仍核原入口。换人后迟到结果无效 |

### 2.2 从需求建设应用并接入正式服务

| 业务变化 | 包内统一处理 | 主项目可去掉的判断与应保留的内容 | 稳定性验收 |
| --- | --- | --- | --- |
| [P08](#handoff-p08) 蓝图与页面生成都可能中断或重做 | 关联原需求修订、会话、工具调用、候选和未结结果 | 去掉各生成入口自建的重试和候选状态。宿主绑定获准工具，工作台负责人工决定 | 只重做一页时保留其他决定，旧会话返回不得覆盖新稿或重发已派工具 |
| [P09](#handoff-p09) 申请和审核须读到同一笔关系 | 统一维护正式请求键、条件提交、响应和原次查询语义 | 去掉按端点各猜一种成功码、主键或默认值的逻辑。适配方只按已确认版本转换 | 接口缺请求键或条件决定时停在该动作，禁止按最新记录配对 |
| [P10](#handoff-p10) 管理人切企业、换应用或切受托目标 | 捕获会话代次，按正式绑定装配请求范围和执行能力 | 去掉页面选择服务地址、补请求头或自动重试写入的逻辑。宿主选择合法执行环境 | 无应用目录不携带业务应用头。切目标不变更运行租户，迟到写入保留原归属 |
| [P11](#handoff-p11) 人工只接受部分候选并修改其余内容 | 对照原稿、候选和决定稿，分项交给蓝图、数据和页面责任方 | 去掉各编辑器自建的采纳标记。应用负责人决定接受、修改或拒绝，正式发布另核 | 同名人工稿不冒认原候选，规则未执行与失败分开，AI 停用后仍能人工设计 |

### 2.3 按业务选用领域能力

| 业务变化 | 包内统一处理 | 主项目可去掉的判断与应保留的内容 | 稳定性验收 |
| --- | --- | --- | --- |
| [P12](#handoff-p12) 设计时发现来源，运行时选用字典和维度 | 按正式引用、归属和版本解释候选 | 去掉同名匹配及页面维护的候选副本。应用选择引用，P03 独立装配已有绑定 | 企业和应用有同名维度时不串用。关闭发现能力后已有正式绑定仍可读 |
| [P13](#handoff-p13) 预览编号并为正式对象领号 | 分离模拟、原次分配和对象引用，保留待核凭据 | 去掉浏览器自增和超时重领。业务指定规则、对象及领号时点 | 预览不占号，保存失败不自动再次领号，原次未知只查原分配 |
| [P14](#handoff-p14) 需求附件与业务附件都要可追溯 | 分别确认原件版本、上传、登记及业务引用 | 去掉每种附件各写一套重传和登记判断。业务保留用途、必需性及关联对象 | 已传未登记只恢复缺失步骤。旧版只读打开不触发上传 |
| [P15](#handoff-p15) Excel 导入及 PDF 校验均会部分完成 | 固定批次、原文件和规则版本，区分成功、拒绝、未知与未处理 | 去掉按当前列表猜批次和整批重试。领域保留列映射或问题定位 | 换模板、切文件、乱序回包仍指向原批次，已成功行零重发 |
| [P16](#handoff-p16) 自动处理与人员步骤在同一流程中接续 | 关联定义版本、原实例、步骤、条件和服务终态 | 去掉页面推演流程进度的逻辑。应用保留业务触发条件及步骤配置 | 已受理后关页重开，只核原实例。未完成的步骤不能启动后继 |
| [P17](#handoff-p17) 桌面与移动端办理同一任务 | 按原任务、办理人、必需表单及决定核前置和交接 | 去掉两端各自推断办结的逻辑。业务维护表单及决定选项，流程进度归 P16 | 必需表单失败时两端均不提交决定，并发时核服务只接受一次 |
| [P18](#handoff-p18) 按完整范围出报表并在次日重开 | 固定授权过滤、模板版本、生成任务和产物引用 | 去掉当前页拼总数和重复生成。业务给口径、模板和接收人 | 修改源数据后仍打开原产物，撤权后不能凭历史地址读取 |
| [P19](#handoff-p19) 外部渠道已受理但业务方尚未收到 | 核账号、渠道、原请求、外部操作及下游接收 | 去掉页面各自轮询、重发和猜测终态的逻辑。业务保留目标选择及接收标准 | 同名渠道换账号不串结果。受理后超时按原操作核验，不能再次提交 |

**承载方式**　工作区保留一个组合宿主。P01～P05、P07、P08 优先复用现有核心包，目录插件只参与构建。P06 跨调用模型、渲染器和应用壳交付。P09 由正式合同库承载。P10 在平台适配层，P11 在建设工作区。P12～P19 按业务引用选用，共用 P03 的正式执行链。每项能力的静态依赖和运行时注入分别核对，禁止因复用而共享企业数据、权限和未结状态。

## 3. 各包项目的职责、输入输出和依赖

依赖编号表示**本方案建议的直接使用方向**；未列出的业务内容通过被依赖能力的正式公共合同或宿主注入交接，不表示已有相同接口。各项目都应有明确的外部消费者；不能由消费者反向成为其基础依赖。

### 3.1 基础与数据

| 项目 | 唯一责任和输入 | 输出／主要消费者 | 建议依赖 | 禁止承担 |
| --- | --- | --- | --- | --- |
| **P01 foundation** <a id="p01"></a> | 维护多个项目确需共享的基础值、身份引用、范围、结果和错误语义；输入为经确认的公共合同。 | 供其他能力表达一致的边界和结果。 | 无平台业务包依赖。 | 不保存企业、应用、业务行、权限结果或某个应用的专属规则，不形成巨型业务工具箱。 |
| **P02 structured-data** <a id="p02"></a> | 统一结构化数据值、约束及校验语义。 | 供数据定义、应用配置和能力说明使用。 | P01。 | 不为每个消费者维护一套相互冲突的数据定义。 |
| **P03 data-space** <a id="p03"></a> | 统一承接数据空间、模型、命名视图、正式资源绑定的查询和维护交接。根据使用范围解析生效绑定，按资源、模型、接口及操作规则装配本次视图及执行能力。 | 向页面、组件和建设工具提供绑定读取与回读、本次数据和能力、实际变更及原次分项结果。 | P01、P02。 | 使用正式责任方提供的绑定及执行结果。装配独立于可选 P12、Vue、页面、AI、宿主和业务应用。创建宿主不能代替数据宿主。 |
| **P09 service-contracts** <a id="p09"></a> | 维护经服务责任方确认的服务合同。应用入口合同约定当前人、运行企业、应用、正式节点身份，以及可用、无权或读取失败等结果。 | 供 P10 按适用范围读取正式入口并适配业务执行、结果和回读条件。 | P01、P02。 | 实际入口与结果以正式服务为准。缺合同或结果时对应入口待核。 |

### 3.2 应用、页面和 AI

| 项目 | 唯一责任和输入 | 输出／主要消费者 | 建议依赖 | 禁止承担 |
| --- | --- | --- | --- | --- |
| **P04 application-model** <a id="p04"></a> | 维护应用蓝图节点的任务及层级、导航配置、页面与逻辑数据依赖、输入映射和接续约定。核对正式引用与页面合同，创建、协调及释放一次页面调用。 | 向 P11 提供节点设计，向 P07 提供导航候选节点，向 P06 提供独立调用及已核参数和依赖。 | P01、P02、P03。 | 节点配置随蓝图交付。实际入口由适用蓝图与本次正式入口结果确认，页面定义由 P06 提供，具体资源绑定由 P03 解析。P04 按正式合同取得页面声明。 |
| **P05 standard-components** <a id="p05"></a> | 提供标准组件、能力说明及数据／动作绑定合同；需要数据时消费本次视图。 | 供两类页面和建设工作台复用，向页面返回用户意图。 | P01、P02、P03。 | 不自行开业务接口或保存通道；不依赖 AI、具体应用或另一个页面调用。 |
| **P06 page-delivery** <a id="p06"></a> | 维护正式页面描述和页面内容。按各自形式交付、渲染 Vue 与配置页，使用 P04 已核输入及 P03 的本次视图，配置组件、事件、动作和输出。 | 正式描述含来源、版本、输入、视图及输出，组合宿主为 P04 提供读取能力。运行时交组件实际绑定及事件，向 P03 交获准的正式动作意图，向调用方交页面结果。 | P01、P03、P04、P05。 | 按统一生命周期交付。组件及动作消费本次视图，正式执行由数据空间与正式服务处理。页面无数据依赖时允许零场景。 |
| **P07 application-shell** <a id="p07"></a> | 按各自来源组织公共与企业入口。应用导航按正式节点身份取 P04 提供的适用蓝图导航候选与当前用户正式入口结果中获准节点的交集，并核验点击或直达的入口。 | 提供本次导航投影、适用上下文及经核验的正式入口。 | P01、P04、P06。当前用户正式入口读取能力由宿主注入。 | P07 只消费节点配置和正式入口结果。业务数据能力由本次正式查询确定。 |
| **P08 ai-kernel** <a id="p08"></a> | 负责通用智能会话、任务及工具调度，接收获准的上下文和能力说明。 | 输出可追溯的生成过程及候选。蓝图及其节点导航配置候选由工作台与应用设计解释和审查。 | P01、P02。 | 人员先决定采用，再由正式对象的责任方办理保存。P08 使用宿主注入的能力。 |
| **P11 design-workbench** <a id="p11"></a> | 组织需求、数据策划、蓝图及节点内导航配置、页面、组件和 AI 候选审查，供获准人员维护适用资源绑定。 | 按正式蓝图节点对象将导航修改交 P04，按职责调用 P03／P06 办理其他设计或资源绑定，并呈现分项结果。 | P01、P03、P04、P05、P06。AI 候选能力由宿主注入。 | 导航配置按所属节点保存、回读和随蓝图交付。其他维护按正式入口及当前人员范围使用。 |

### 3.3 适配与按需平台能力

| 项目 | 唯一责任和输入 | 输出／主要消费者 | 建议依赖 | 禁止承担 |
| --- | --- | --- | --- | --- |
| **P10 platform-adapters** <a id="p10"></a> | 按 P09 的正式服务合同适配会话、当前范围、正式入口读取和服务传输。独立 SDK 供应运行模型与执行端口，复用唯一数据内核。 | 将上下文、正式入口读取及执行端口交组合宿主。宿主向 P07 提供入口读取，向 P03 注入查询、保存、文件及命令执行能力。 | P01、P02、P03、P09。 | 适配保留正式入口身份、适用范围及权威结果。导航投影归 P07，业务读写由 P03 统一承接。 |
| **P12 capability-reference-data** <a id="p12"></a> | 按需提供正式来源目录的发现和展示，以及字典选项和分类维度的领域语义与适用维护功能。 | 供应用设计和页面发现及选择正式资源引用、业务值和维度。 | P01、P03。 | 目录结果不能代替绑定及权限。P12 不承接基础绑定装配或独立读写，不按同名合并业务值。 |
| **P13 capability-identifiers** <a id="p13"></a> | 管理适用业务对象的编号规则、预览和正式分配语义。 | 供业务对象引用本次已确认编号。 | P01、P03。 | 唯一性和并发由正式分配方保障，预览或前端判重不替代正式分配；原次未知不重复取号，不假定编号与业务对象保存共同回滚。 |
| **P14 capability-files** <a id="p14"></a> | 文件及附件的引用、登记、读取和适用处理语义。 | 向页面及其他能力交付正式文件和业务对象引用。 | P01、P03。 | 不为已有文件只读重新上传，不把上传成功当作引用已建立。 |
| **P15 capability-batch** <a id="p15"></a> | 根据业务数据或文件来源及规则，组织导入、校验和批量处理结果。 | 本次任务、分项结果和可交付的业务对象。 | P01、P03；按需引用 P14 的文件能力。 | 不用当前页或旧任务结果冒充本次完整批次；未知项不自动重发。 |
| **P16 capability-process** <a id="p16"></a> | 表达通用流程及步骤、条件和输入输出，组织执行交接与流程实例状态；步骤可为数据处理或人员办理。 | 供应用、P17 及下游消费的原次流程、步骤和结果。 | P01、P03。 | 不取代正式服务执行及权威状态，不把受理等同完成，不把某应用的固定流程设为平台默认。 |
| **P17 capability-approval** <a id="p17"></a> | 表达人员办理任务、参与人、表单和决定的业务语义，关联原业务对象及 P16 的人工步骤。 | 面向流程、申请人、办理人和下游交接本次任务和决定。 | P01、P03、P16。 | 不维护第二套流程进度，不要求所有应用使用审批，不以待办消失推断原次成功。 |
| **P18 capability-reporting** <a id="p18"></a> | 按获准数据范围和适用规则生成报表、文档或导出成果。 | 原任务及正式产物，供获准人员和下游打开。 | P01、P03；按需引用 P14 的文件能力。 | 预览不等于正式产物；不把模板或某行业指标硬编码成平台通用业务。 |
| **P19 capability-integration** <a id="p19"></a> | 定义外部业务能力的输入、目标和结果交接，由注入的正式执行能力完成实际访问。 | 与本次调用对应的结果及下游可消费信息。 | P01、P03、P09。 | 不从页面直接发平行业务请求，不把受理、终态和下游采用混为一项。 |

### 3.4 平台宿主组合项目 <a id="platform-host"></a>

**platform-host** 是组合和运行项目，接收 P01～P11 及适用 P12～P19 的能力、正式配置和外部服务条件，装配入口、页面、数据与 AI 建设能力。它向不同租户和应用提供统一平台运行环境；具体工单或投标应用通过正式应用定义和页面引用使用平台，不要求每个租户新建一套宿主。

平台管理本身作为特殊应用绑定指定租户，具有自己的应用、绑定／运行租户、页面和当前管理目标等上下文；这一运行关联不能推定其创建宿主、管理目标或各项数据宿主。公共目录、注册及登录入口按自身适用范围运行。宿主是组合责任，不成为企业数据的第二真源，不直接替页面创建平行业务查询或保存接口。

### 对应计划节点

[从现有包反查主责和协作](../../../notes/plan-tree/00-appworks-plan.md#从现有包查建设计划) · [核对规划代号和当前承载](../code-map/README.md#策划包项目的实施落点) · [查看各包功能拆分、接收任务和现有实现](../../../notes/plan-tree/00-appworks-plan.md#包项目功能与计划) · [查看平台七项功能](../../../notes/plan-tree/01-platform.md#平台功能与计划)

项目合同负责界定直接依赖和交付边界。工作内容、完成条件和异常恢复在以下数字节点中维护。项目按实际交付职责挂接，工作包按验收对象归集证据。例如页面交付包挂在页面设计任务下，[W-06](../../../notes/plan-tree/05-01-catalog.md#w-06)核组件与页面动作约定，[W-09](../../../notes/plan-tree/04-01-design.md#w-09)核两类正式页面的交付。应用项目由平台组合宿主装配，[返回总项目](../../../notes/plan-tree/00-appworks-plan.md#项目交付)查看各应用入口。

**怎样核交接**　从数字节点进入已有功能、缺口与建设任务。供给和首验两列依次定位业务功能、数据交接、验收卡与交付点。供给方出示本次版本、适用范围和交付物，接收方按同一对象独立取证。同一任务兼任两端时也要区分交付与实际使用。每格只选一个核对场景，完整范围由节点中“参与的数据交接”和受影响项目确定。

**怎样排期**　交付点允许并行。首验指指定的第一个业务接收方，列中的交付点只核当期责任。准备或装配通过不能提前签收正式运行。选用的能力须先交付给实际消费者，未选用时记录不适用，不计通过。应用申请与通用审批、工单登记与编号分配各自取证。这里不新增工作包、静态依赖或验收卡。

| 合同 | 计划节点 | 首个验证任务 | 供给核对 | 首验核对 | 移交内容和复验条件 |
| --- | --- | --- | --- | --- | --- |
| [P01](#p01) <a id="handoff-p01"></a> | [03-04-03 基础类型与结果约定包](../../../notes/plan-tree/03-04-03-foundation.md) | [04-03 页面动作、回传与退出](../../../notes/plan-tree/04-03-actions.md) | [04-02-01](requirements-traceability.md#f-04-02-01) · [T-19](requirements-traceability.md#t-19) · [A-09](project-governance-regression.md#a-09) · [I-03](requirements-traceability.md#i-03) | [04-03-01](requirements-traceability.md#f-04-03-01) · [T-23](requirements-traceability.md#t-23) · [A-12](project-governance-regression.md#a-12) · [I-06](requirements-traceability.md#i-06) | 用企业、应用、资源和行键区分同键对象。页面按原操作分项显示失败、部分完成和待核，重开核原对象。 |
| [P02](#p02) <a id="handoff-p02"></a> | [03-04-04 结构化数据包](../../../notes/plan-tree/03-04-04-structured-data.md) | [04-02 页面输入与视图绑定](../../../notes/plan-tree/04-02-bindings.md) | [03-05-01](requirements-traceability.md#f-03-05-01) · [T-12](requirements-traceability.md#t-12) · [A-08](project-governance-regression.md#a-08) · [I-03](requirements-traceability.md#i-03) | [04-02-01](requirements-traceability.md#f-04-02-01) · [T-19](requirements-traceability.md#t-19) · [A-09](project-governance-regression.md#a-09) · [I-03](requirements-traceability.md#i-03) | 用同一版约束校验候选与装载输入。两个节点传同一页面，保留零和假值，缺必需项报出字段路径。 |
| [P03](#p03) <a id="handoff-p03"></a> | [03-04-05 数据空间包](../../../notes/plan-tree/03-04-05-data-space.md) | [04-02 页面输入与视图绑定](../../../notes/plan-tree/04-02-bindings.md) | [03-04-01](requirements-traceability.md#f-03-04-01) · [T-13](requirements-traceability.md#t-13) · [A-09](project-governance-regression.md#a-09) · [I-02](requirements-traceability.md#i-02) | [04-02-01](requirements-traceability.md#f-04-02-01) · [T-19](requirements-traceability.md#t-19) · [A-17](project-governance-regression.md#a-17) · [I-06](requirements-traceability.md#i-06) | 交付模型、视图和正式绑定。两家企业独立装配，持另一方引用必须拒绝，禁止回落到本方同键。 |
| [P04](#p04) <a id="handoff-p04"></a> | [03-03-03 应用模型与调用包](../../../notes/plan-tree/03-03-03-application-model.md) | [04-02 页面输入与视图绑定](../../../notes/plan-tree/04-02-bindings.md) | [03-03-01](requirements-traceability.md#f-03-03-01) · [T-14](requirements-traceability.md#t-14) · [A-10](project-governance-regression.md#a-10) · [I-03](requirements-traceability.md#i-03) | [04-02-01](requirements-traceability.md#f-04-02-01) · [T-19](requirements-traceability.md#t-19) · [A-10](project-governance-regression.md#a-10) · [I-03](requirements-traceability.md#i-03) | 同页双节点分别交固定参数、可选视图和返回目标。覆盖固定值须拒绝，静态调用零业务请求。 |
| [P05](#p05) <a id="handoff-p05"></a> | [05-01-03 标准组件包](../../../notes/plan-tree/05-01-03-standard-components.md) | [05-02 展示、输入、选择与反馈](../../../notes/plan-tree/05-02-interaction.md) | [05-01-01](requirements-traceability.md#f-05-01-01) · [T-18](requirements-traceability.md#t-18) · [A-11](project-governance-regression.md#a-11) · [I-07](requirements-traceability.md#i-07) | [05-02-02](requirements-traceability.md#f-05-02-02) · [T-20](requirements-traceability.md#t-20) · [A-09](project-governance-regression.md#a-09) · [I-03](requirements-traceability.md#i-03) | 登记能力版本。两类页面同验字段约束、触发行和许可收窄。两个应用的复用仍要分别实收。 |
| [P06](#p06) <a id="handoff-p06"></a> | [04-01-03 页面交付包](../../../notes/plan-tree/04-01-03-page-delivery.md) | [04-03 页面动作、回传与退出](../../../notes/plan-tree/04-03-actions.md) | [04-01-01](requirements-traceability.md#f-04-01-01) · [T-16](requirements-traceability.md#t-16)、[T-17](requirements-traceability.md#t-17) · [A-10](project-governance-regression.md#a-10) · [I-04](requirements-traceability.md#i-04) | [04-03-02](requirements-traceability.md#f-04-03-02) · [T-19](requirements-traceability.md#t-19) · [A-10](project-governance-regression.md#a-10) · [I-06](requirements-traceability.md#i-06) | 分别核配置发布证明和 Vue 正式来源。配置页打开 Vue 页，只把原次结果交回尚有效的调用方。 |
| [P07](#p07) <a id="handoff-p07"></a> | [01-01-03 应用壳与导航包](../../../notes/plan-tree/01-01-03-application-shell.md) | [03-03 蓝图节点与导航](../../../notes/plan-tree/03-03-blueprint.md) | [01-01-02](requirements-traceability.md#f-01-01-02) · [T-02](requirements-traceability.md#t-02) · [A-01](project-governance-regression.md#a-01) · [I-01](requirements-traceability.md#i-01) | [03-03-02](requirements-traceability.md#f-03-03-02) · [T-14](requirements-traceability.md#t-14) · [A-10](project-governance-regression.md#a-10) · [I-03](requirements-traceability.md#i-03) | 交付认证后的本人范围。切人后核导航与直达，隐藏节点仍在蓝图，旧授权或迟到结果不得打开页面。 |
| [P08](#p08) <a id="handoff-p08"></a> | [03-02-03 AI 建设内核包](../../../notes/plan-tree/03-02-03-ai-kernel.md) | [04-01 页面设计、预览与发布](../../../notes/plan-tree/04-01-design.md) | [03-02-02](requirements-traceability.md#f-03-02-02) · [T-11](requirements-traceability.md#t-11) · [A-08](project-governance-regression.md#a-08) · [I-03](requirements-traceability.md#i-03) | [04-01-02](requirements-traceability.md#f-04-01-02) · [T-12](requirements-traceability.md#t-12) · [A-08](project-governance-regression.md#a-08) · [I-04](requirements-traceability.md#i-04) | 交付绑定原需求版本的候选。逐项验人工修改、拒绝和采用，追至正式配置。迟到或同名人工页不得代签。 |
| [P09](#p09) <a id="handoff-p09"></a> | [03-04-06 正式服务合同包](../../../notes/plan-tree/03-04-06-service-contracts.md) | [02-02 应用使用与资源共享](../../../notes/plan-tree/02-02-app-use.md) | [01-02-02](requirements-traceability.md#f-01-02-02) · [T-06](requirements-traceability.md#t-06) · [A-05](project-governance-regression.md#a-05) · [I-05](requirements-traceability.md#i-05) | [02-02-02](requirements-traceability.md#f-02-02-02) · [T-06](requirements-traceability.md#t-06) · [A-05](project-governance-regression.md#a-05) · [I-06](requirements-traceability.md#i-06) | 明确原申请键、条件决定和查证合同。申请方与审核方独立回读同笔决定，另核实际可用及撤销。 |
| [P10](#p10) <a id="handoff-p10"></a> | [01-01-04 SPARK 平台接入与数据 SDK 包项目](../../../notes/plan-tree/01-01-04-platform-adapters.md) | [03-04 数据空间与来源绑定](../../../notes/plan-tree/03-04-resources.md) | [01-02-01](requirements-traceability.md#f-01-02-01) · [T-03](requirements-traceability.md#t-03) · [A-02](project-governance-regression.md#a-02) · [I-01](requirements-traceability.md#i-01) | [03-04-02](requirements-traceability.md#f-03-04-02) · [T-33](requirements-traceability.md#t-33) · [A-17](project-governance-regression.md#a-17) · [I-06](requirements-traceability.md#i-06) | 按运行企业和本人入口装配执行范围。再按对象绑定核实际请求来源，管理目标、创建者均不能替代数据宿主。 |
| [P11](#p11) <a id="handoff-p11"></a> | [03-02-04 应用设计工作台包](../../../notes/plan-tree/03-02-04-design-workbench.md) | [03-05 应用交付与工单联验](../../../notes/plan-tree/03-05-release.md) | [03-02-01](requirements-traceability.md#f-03-02-01) · [T-10](requirements-traceability.md#t-10) · [A-08](project-governance-regression.md#a-08) · [I-02](requirements-traceability.md#i-02) | [03-05-01](requirements-traceability.md#f-03-05-01) · [T-12](requirements-traceability.md#t-12) · [A-08](project-governance-regression.md#a-08) · [I-03](requirements-traceability.md#i-03) | 固定需求和人工决定，按版本交付可编辑配置与未决项。装载核同一目录来源，不能拿预览补正式生效证据。 |
| [P12](#p12) <a id="handoff-p12"></a> | [03-06-07 来源与参考数据包](../../../notes/plan-tree/03-06-07-capability-reference-data.md) | [02-02 应用使用与资源共享](../../../notes/plan-tree/02-02-app-use.md) | [03-06-03](requirements-traceability.md#f-03-06-03) · [T-25](requirements-traceability.md#t-25) · [A-13](project-governance-regression.md#a-13) · [I-07](requirements-traceability.md#i-07) | [02-02-03](requirements-traceability.md#f-02-02-03) · [T-07](requirements-traceability.md#t-07) · [A-06](project-governance-regression.md#a-06) · [I-05](requirements-traceability.md#i-05) | 选用来源目录时，以同名公私维度核正式引用和版本。撤销后查已开下次访问及新开，历史仍按原版解释。 |
| [P13](#p13) <a id="handoff-p13"></a> | [03-06-08 业务编号包](../../../notes/plan-tree/03-06-08-capability-identifiers.md) | [03-05 应用交付与工单联验](../../../notes/plan-tree/03-05-release.md) | [03-06-04](requirements-traceability.md#f-03-06-04) · [T-25](requirements-traceability.md#t-25) · [A-13](project-governance-regression.md#a-13) · [I-07](requirements-traceability.md#i-07) | [03-05-02](requirements-traceability.md#f-03-05-02) · [T-32](requirements-traceability.md#t-32) · [A-16](project-governance-regression.md#a-16) · [I-06](requirements-traceability.md#i-06) | 工单选用编号时，将分配凭据与登记对象对账。丢回执只查原次，登记成功不证明分配，预览不得占号。 |
| [P14](#p14) <a id="handoff-p14"></a> | [03-06-09 文件与引用包](../../../notes/plan-tree/03-06-09-capability-files.md) | [04-03 页面动作、回传与退出](../../../notes/plan-tree/04-03-actions.md) | [03-06-06](requirements-traceability.md#f-03-06-06) · [T-24](requirements-traceability.md#t-24) · [A-13](project-governance-regression.md#a-13) · [I-07](requirements-traceability.md#i-07) | [04-03-01](requirements-traceability.md#f-04-03-01) · [T-23](requirements-traceability.md#t-23) · [A-12](project-governance-regression.md#a-12) · [I-06](requirements-traceability.md#i-06) | 选用附件时，分开查原件版本、上传结果及对象引用。登记失败保留待处理项，重开只读核指定版本。 |
| [P15](#p15) <a id="handoff-p15"></a> | [03-07-05 导入与批量处理包](../../../notes/plan-tree/03-07-05-capability-batch.md) | [04-03 页面动作、回传与退出](../../../notes/plan-tree/04-03-actions.md) | [03-07-01](requirements-traceability.md#f-03-07-01) · [T-27](requirements-traceability.md#t-27) · [A-14](project-governance-regression.md#a-14) · [I-07](requirements-traceability.md#i-07) | [04-03-01](requirements-traceability.md#f-04-03-01) · [T-23](requirements-traceability.md#t-23) · [A-12](project-governance-regression.md#a-12) · [I-06](requirements-traceability.md#i-06) | 选用批量处理时，按批次和原目标交接分项。成功项不重发，未知只查原次，重开核成功对象及剩余项。 |
| [P16](#p16) <a id="handoff-p16"></a> | [03-07-06 业务流程包](../../../notes/plan-tree/03-07-06-capability-process.md) | [03-07 批量、流程与外部能力选配](../../../notes/plan-tree/03-07-business-options.md) | [03-07-02](requirements-traceability.md#f-03-07-02) · [T-28](requirements-traceability.md#t-28) · [A-14](project-governance-regression.md#a-14) · [I-03](requirements-traceability.md#i-03) | [03-07-02](requirements-traceability.md#f-03-07-02) · [T-28](requirements-traceability.md#t-28) · [A-14](project-governance-regression.md#a-14) · [I-07](requirements-traceability.md#i-07) | 选用流程时，先核定义与步骤，再由下一办理人凭实例和对象实收。未选流程的业务可独立运行。 |
| [P17](#p17) <a id="handoff-p17"></a> | [03-07-07 审批办理包](../../../notes/plan-tree/03-07-07-capability-approval.md) | [02-02 应用使用与资源共享](../../../notes/plan-tree/02-02-app-use.md) | [03-07-02](requirements-traceability.md#f-03-07-02) · [T-28](requirements-traceability.md#t-28) · [A-14](project-governance-regression.md#a-14) · [I-07](requirements-traceability.md#i-07) | [02-02-02](requirements-traceability.md#f-02-02-02) · [T-06](requirements-traceability.md#t-06) · [A-05](project-governance-regression.md#a-05) · [I-06](requirements-traceability.md#i-06) | 选用通用审批时，关联办理任务与原申请，核并发仅一次有效。应用授权另验，不能由流程结束推定。 |
| [P18](#p18) <a id="handoff-p18"></a> | [03-07-08 报表与导出包](../../../notes/plan-tree/03-07-08-capability-reporting.md) | [03-06 数据、查询与文件选配](../../../notes/plan-tree/03-06-data-options.md) | [03-07-03](requirements-traceability.md#f-03-07-03) · [T-29](requirements-traceability.md#t-29) · [A-14](project-governance-regression.md#a-14) · [I-07](requirements-traceability.md#i-07) | [03-06-05](requirements-traceability.md#f-03-06-05) · [T-26](requirements-traceability.md#t-26) · [A-13](project-governance-regression.md#a-13) · [I-07](requirements-traceability.md#i-07) | 选用报表时，以同一授权范围、过滤和版本比对服务统计与原产物，独立打开核内容，不以当前页汇总。 |
| [P19](#p19) <a id="handoff-p19"></a> | [03-07-09 外部服务接入包](../../../notes/plan-tree/03-07-09-capability-integration.md) | [01-04 运行保障与故障恢复](../../../notes/plan-tree/01-04-operations.md) | [03-07-04](requirements-traceability.md#f-03-07-04) · [T-30](requirements-traceability.md#t-30) · [A-14](project-governance-regression.md#a-14) · [I-07](requirements-traceability.md#i-07) | [01-04-01](requirements-traceability.md#f-01-04-01) · [T-31](requirements-traceability.md#t-31) · [A-15](project-governance-regression.md#a-15) · [I-08](requirements-traceability.md#i-08) | 选用外部服务时，交接原请求和外部操作键。换会话后核外部终态及实际接收，刷新本地记录不能代签。 |
| [platform-host](#platform-host) <a id="handoff-platform-host"></a> | [01-01-05 平台组合宿主项目](../../../notes/plan-tree/01-01-05-platform-host.md) | [03-05 应用交付与工单联验](../../../notes/plan-tree/03-05-release.md) | [03-05-02](requirements-traceability.md#f-03-05-02) · [T-33](requirements-traceability.md#t-33) · [A-17](project-governance-regression.md#a-17) · [I-05](requirements-traceability.md#i-05) | [03-05-02](requirements-traceability.md#f-03-05-02) · [T-32](requirements-traceability.md#t-32) · [A-16](project-governance-regression.md#a-16) · [I-06](requirements-traceability.md#i-06) | 交付两家企业各自生效的装配。工单办理核登记、查询、分派和下游。双企业同键与另一应用复用分别取证。 |

## 4. 推荐依赖与协作

第 3 节维护直接依赖。以下协作描述运行时如何传递正式入口、输入、数据和原次结果。调用顺序和宿主注入关系由实际场景核验。

**AI 注入**：P08 仅提供通用会话和工具调度；宿主同时装配 P08、P11 及获准的应用和组件能力说明，以受控的候选生成能力注入 P11。P11 组织人员解释及审查；采纳后的蓝图、页面内容和数据定义分别交 P04、P06、P03 按各自责任分项保存和确认，正式数据执行仍由 P03 统一承接，不为设计成果新设存储旁路；Vue 页面按独立来源交付。由此避免 P08 反向依赖具体页面或工作台，也允许 AI 不可用时继续人工设计。

应用导航的配置归属蓝图节点，由 P04 提供适用候选。P09 明确入口服务条件，P10 按正式合同适配当前用户的入口读取，组合宿主将其注入 P07。P07 按节点身份取导航候选与正式获准节点的交集，并核实际导航入口，静态项目依赖仍为 P07 使用 P04。公共和企业入口使用各自的正式来源。导航未展示的节点仍可属于蓝图，非导航的弹窗和嵌入页按其正式入口或引用条件核验。

组合宿主按公共调用合同提供正式页面描述读取能力。P04 根据节点中的页面引用、输入映射和逻辑数据依赖核页面描述，P06 按所交调用装载实际页面。页面交付项目依赖 P04 的调用合同，P04 通过注入取得声明。交接详见[蓝图节点形成页面调用](host-contract-and-data-transfer.md#44-蓝图节点如何形成页面调用)。

P06 将本次参数和 P03 的视图交给按合同绑定的 P05 组件。组件返回操作意图，P06 按页面事件声明定位目标与动作。正式读取、编辑及命令由 P03 交相应服务处理。详见[页面如何绑定组件和动作](host-contract-and-data-transfer.md#45-页面如何绑定组件和动作)。

**页面调用**：P04 是本次调用的唯一生命周期责任方；P06 消费该调用并释放自身界面和订阅，P03 装配并释放该调用内的数据实例。对已派发但未知的事项，能否在释放后恢复取决于正式原次查询条件；具体处理见[页面释放与原事项恢复](appworks-business-dataflow-design.md#页面释放与原事项恢复)。

应用定义交付时，P04 和 P06 确认逻辑数据需求与页面契约可对应。具体企业或其他使用范围启用时，正式业务配置责任人按合同确认各资源绑定。P11 可承接获准的维护操作，经 P03 读取和提交，由 P09 约定的服务语义及 P10 的注入能力连接正式来源。P03 核实际采用的绑定和兼容性并装配视图。缺具体绑定只阻断依赖它的任务与适用范围。P12 可用于发现正式源，已有正式引用时基础装配可独立进行。

**公共业务能力**：P12～P19 持有各自领域语义和适用配置；P03 持有统一的数据模型、查询编辑和正式执行链。不同能力可复用同一数据执行链，但不能因此共享业务对象、文件、流程实例或当前查询许可。

**流程与异步任务**：P16 定义通用流程与步骤交接合同，P17 消费该合同并提交人员办理意图；如需注册步骤办理器，由 platform-host 按合同注入，P16 无须导入 P17。相关请求经 P03 交宿主注入的 P10 端口，再到正式服务，流程服务依据权威决定和适用条件续转，P16、P17 分别查询和展示原流程与任务状态；两方分别记录失败、未知及关联，不假定跨来源事务。P15、P16、P17、P18 的持久执行、并发、权威状态及结果由相应正式服务负责，不能假定浏览器负责持续执行。页面关闭或切域本身不能证明已受理的服务任务已终止；是否取消及实际状态按正式服务确认。可恢复时按原任务标识及原范围查询，缺正式查询合同则保留待核，不伪造可恢复状态。

## 5. 每个包项目的交付合同

包内维护公共声明及实现，计划节点维护建设与接收条件，台账登记实测结果。对外可用的能力应能回答以下问题。

| 必须说明 | 交付时如何核对 |
| --- | --- |
| 谁拥有决定权 | 交出两个消费场景的共同规则和不同规则。指明谁持有原对象、谁执行、谁仅展示。保留单一责任方和状态来源 |
| 升级改哪些地方 | 从公共入口查全部直接消费者，区分实现导入、类型引用、构建插件和运行注入。给出当前版本、兼容输入、失效条件和旧版本恢复方式 |
| 失败停在哪里 | 对照缺输入、明确失败、部分完成、未知、确认后回读失败。每一项都能找到原请求、应保留的草稿、允许的恢复动作和禁止重发的范围 |
| 如何证明实际使用 | 包内测决定，宿主测装配，接收人独立重开核业务结果。组件另核登记版本、正式说明和运行实例，正式写入另核服务回执和原目标读取 |
| 旧路径何时退出 | 在同一候选上核原调用与新调用的目标、回执和副作用。切换时移除对应重复实现，保留历史读取。恢复时切回兼容版本，在途写入仍归原提交 |

### 5.1 主项目减负与稳定性验收

从同一业务操作取改前、改后两个样本。变更记录写入[原工作令](../../../notes/data-space-retirement-ledger.md#g2-本地工作令队列)。按下表报告实测结果与未验范围。文件拆分、代码行数、测试条数只能辅助判断。

| 验收问题 | 如何计量 | 未达到时的处理 |
| --- | --- | --- |
| 一条规则还有几处独立实现 | 逐入口列出自行读取原字段并作决定的函数。单纯调用包和展示结果不计。记录迁移前后位置与被删的分支 | 同一范围内仍有两份可独立放行的判断时，继续合并或说明两项业务条件为何不同 |
| 改动是否局限在责任方 | 分别模拟公共格式变化、单个应用规则变化。核前者是否需要逐页改解析，后者是否需要修改公共包或其他应用 | 只有一个页面需要的条件留给该页或所属领域。多处相同判断回到唯一责任方 |
| 故障是否被隔离 | 对照原始写入次数、恢复新增写入次数、影响的视图与实例。保留未结批次、失败目标和未提交草稿 | 未知结果重复写入、异域数据改变、未选能力拖垮基础运行均阻止交付 |
| 现有消费者能否继续工作 | 固定版本、输入与权限，复验正常、失败、释放及独立重开。先升级一个应用，再验证另一应用的旧引用及在途调用 | 不兼容时保留原引用，阻止依赖该版本的启用。撤回新版前核已产生的业务结果，不自动补写或回滚 |

### 5.2 保留、合并和拆分的决定

- **优先在已有包内收拢。** 相同的权威来源、变化原因和恢复条件，由同一模块实现。先找已有入口，补齐缺失的判断和真实接收方，再清除重复代码。
- **协作交付保留边界。** 以页面为例，P04 管调用，P06 管装载和返回，P05 管组件交互，P03 管业务数据。宿主按声明连接各方，不能因四者经常同时使用就把执行代码集中到页面。
- **独立建包以独立变化为依据。** 若已有多个真实消费者，能力可以单独选版、测试、替换和退出，且能减少宿主判断或隔离故障，才比较独立包与包内模块的成本。只有一个接口转发、没有独立生命周期时保留原承载。涉及新公开路径和依赖方向时同步处理导出、类型、构建与测试入口。

## 6. 项目化推进及验收示例

**先做共享决定，再接入使用方。** 从最早具备条件的业务交付点找出尚未统一的判断。先核 P01、P02 的值和身份，再核 P03 的基础执行及 P09、P10 的正式接入。已有绑定可直接验证，不等待可选目录。P04、P05、P06 和 P07 交付可复用的页面与入口。P08 与 P11 共用人工建设的交付合同。P12～P19 按实际使用需求加入。依赖相同时按[数字计划树](../../../notes/plan-tree/00-appworks-plan.md#包项目功能与计划)的文件名和直属编号推进。

**例一　办理一项申请。** 新申请提交新增，取消与审核提交修改。P10 传回正式响应，P03 按原提交核对动作和记录。回执可以带有空的删除列表。出现实际删除行、同一动作两份结果或内层失败标志时，保留原次核验，不展示已确认。业务页再核关系键、当前状态和申请方可见原因。用同一组反例验证这三个入口，任何一处都不能挑选成功分项放行。这里验证的是同一业务的多入口一致性。

**例二　两个应用分别选用表格。** 工单按工单键查详情，标书按标包键查详情。两者使用相同组件，选择、字段许可和数据各自归本次视图。只升级工单的组件版本，再撤下新版。分别核标包原版本、工单新实例、已打开的两次调用和未提交编辑。另用甲乙两家企业的同键工单复核执行域和原次回读。两种场景分别验证跨应用复用和跨企业隔离。

**例三　从需求到启用。** P08 生成候选，P11 记录人员选择。P04、P06 和 P03 分别交付获准的蓝图、页面和逻辑数据需求。企业启用时核生效版本与绑定，再由本人通过 P07 进入，按本次查询办理。缺必要绑定只停止相关任务。跨应用采用、正式发布、业务写入及独立使用均须按[对应验收卡](project-governance-regression.md)取证。
