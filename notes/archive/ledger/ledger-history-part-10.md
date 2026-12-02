状态：archive（自 [台账](../../data-space-retirement-ledger.md) 原文切出，第 10/12 块，不再更新；仍可作历史证据引用，是否现行以当前源码与实服回读为准）

### 2026-11-14 S4 Agent 工作流整目录删除命令（CW 续）

- 在正式场景 `01000B6C7F84B4F1A85C91C4FC28E875` 增加 `AgentWorkflowDeletion` 命令表（`agent-workflow-deletion`）：先列 `workflow-designs` 目录确认目标存在，按 definition → design 顺序 `removeFile`，回列确认目录项消失；未知结果保留原命令核验、不重放。
- 运行时：`lowcode-data-space-runtime.ts` 合并 `createAgentWorkflowDeletionBindings` 与既有创建/首发命令绑定。
- 页面：`WorkflowDesigns.vue` 增加「删除工作流」入口与 `workflow-delete-dialog.vue`（标准 `useDataViewRecordEditing`）。
- 测试：`agent-workflow-deletion.test.ts` 3 项；既有 creation 24 项、UI 31 项仍通过。`verify:rules` exit 0。实服整删仍待隔离目标；空目录幽灵项合同未核销。S4 未冻结。

### 2026-11-10 RendererCollapse 父级布局数据上下文（CW）

- `RendererCollapse.props.ts` 复用 `LayoutDataContextProps` 并声明完整 `dataViewKey`、成员/字段上下文及省略继承；`RendererCollapse.vue` 复用 `useLayoutDataContext(props)`，保留 `registerApi`，并用 `scopeKey` 重建主面板子树。item 显式 `dataViewKey` 仍由既有绑定优先级覆盖父级。
- 更新同一 `PageRuntime`/`SparkComponentRenderer` 注册链回归：实际 `r-collapse` 父级生成注册的真实 `RendererCollapseItem`；覆盖 default/other 完整键读取写入、切换、原编辑草稿保留、显式 item 键覆盖及两视图均无额外 `requestData`。目标与相邻布局两文件 11 项通过。
- 正式 `pnpm run generate:class-model-surface` 成功：1115 DTS 文件、2215 symbols、1719 classIndex entries、3664 semantic gaps；未手改派生产物。全量生成器另刷新当前源码对应的其它 ClassModel JSON/manifest/semantic-gap 派生结果。
- 编码前与最终 `pnpm run typecheck` 均通过；改动三 TS/Vue 路径 ESLint 通过；完整 `pnpm run verify:rules` 与 `pnpm run build` 通过。规则扫描保留既有 AI model spec 2 warnings/1 info、85 项 page-thin review diagnostics；构建保留依赖 PURE annotation、chunk size 与 CodeMirror dynamic import 告警。`git diff --check` 通过。
- 本轮只用本地静态 DataSet 测试，无 Java 修改、真实服务写入或数据删除；提交推送与远端状态按本轮结束时的 Git 核验记录。

### 2026-11-10 本地界面不可达恢复与认证只读烟测（CX）

- 用户反馈界面打不开后，浏览器打开原应用列表地址直接报 `ERR_CONNECTION_REFUSED`；本机 5273 无监听，HTTP 请求同样被拒绝。本轮先前的组件测试与构建通过不能证明开发服务正在运行，也不能替代真实页面验收。
- 在唯一主仓启动独立持久运行的 `pnpm run dev --host 127.0.0.1 --port 5273 --strictPort`，Vite 就绪后根路径与应用列表路径均返回 HTTP 200；服务保留运行供用户继续使用，未创建其他工作树或修改产品源码。
- 原浏览器页重新导航后，先显示登录页，随后已有认证会话进入应用列表。最终重新加载应用列表实测显示 67 个应用入口，捕获窗口内 `pageerror` 与失败请求均为 0；点击平台应用管理后正式列表显示“总数 67”，再经菜单返回应用列表。等待登录标题曾因页面已进入认证列表而超时，不能记为登录页失败或无登录态。
- 本轮只恢复服务并验证上述两个真实页面，无认证代填、业务数据写入或删除；其他业务页面及 SaveView、工作流整删等写入闭环仍未核销，不据此宣称全界面通过。

- 复核（同日）：5273 由主仓 `vite --host 127.0.0.1 --port 5273 --strictPort`（node PID 8592，父 cmd PID 29200）提供。新开浏览器页的结果：`/login` 渲染出登录表单；未登录时 `/apps/homepage/app-list`、`/dev` 正确重定向到平台首页。三个页面都没有 vite 错误浮层，捕获窗口内 `pageerror`、本地 4xx/5xx 与失败请求均为 0。复核时浏览器无登录态，上文“已认证 67 个应用/总数 67”无法复现，仅作当时观察记录，不作为当前已验证事实。

### 2026-11-10 应用进入链认证烟测与壳层修复（CY）

- 以已认证会话逐个点击应用列表约 57 个「进入应用」。发现三处壳层缺陷，均已修复：
  1. 切换失败后壳层失联：目标应用导航加载失败时，路由回落到 preAuth 树，系统页身份失效，连应用列表都不可用。`src/App.vue` 的 `switchAndReload` 现在会回滚到原应用选择，重载导航后用 `router.replace(force)` 重新绑定系统页身份，再把原错误抛给提示。已加回归测试 `application-switch.test.ts`。
  2. 单个未绑定工具的配置节点拖垮整个应用：`resolveNavRoutePageId` 抛错会让整棵导航失败（四维OA、系统表单、中楚拍卖、intelligen-oa、应用管理、世纪楚风、平台默认基础等）。现在该节点注册为显式错误页 `invalid-config-page`（复用 `InvalidSystemPage`，提示“没有明确的工具目标”），既不推断路径，也不隐藏节点。`route-helpers.ts` 及其测试已删除。原 `router/__tests__` 不在 vitest include 内，两份测试已迁到 `packages/spark-app/src/tests/router/` 并实际运行。
  3. `NavHeaderBar` 中 `v-if`/`v-else` 分支的隐式 key（0/1）被 `ElMenu` 展平后重复，触发 “Duplicate keys”。已在分支元素上显式写 `:key="item.id"`。
- 以下数据缺陷保持严格报错，不在前端隐藏、猜挂或删除，由数据侧修复：
  - 蓝图父节点闭包缺失：数据资产管理（0F63→05F5）、财务专票云平台（83D0→1234…）、领码ERP（0735→2A9E）、另一应用（7654…→9876…）、0756→5CE6。
  - 应用导航根节点为 0 行：SPARK薪酬管理系统等。
  - 后端 `[1003] 导航菜单不存在`：3 个应用。
- 未迁移系统页显示 SYSTEM PAGE MAPPING ERROR：领码薪酬、财务管理、销售智能、领码智能投标、领码360、人力资源、任务管理、CRM、客户模块等，涉及 `/workbench/index`、`/client/*` 等路径。另有多个应用导航自身声明了 `/dashboard` 等 demo 节点，落到仓内演示仪表板。这两类属于迁移与数据范围，不是壳层缺陷。
- 偶发 502（`catalogApps`）重试后消失，记为后端网关波动。
- 验证：typecheck、改动文件 ESLint 均通过；`packages/spark-app/src/router`、`tests/runtime/auth-nav`、`tests/app/services/project` 共 55 个文件 1230 项、新路由测试 4 项均通过。浏览器复测：上述 7 个应用均可进入，菜单与页签切换正常，无重复 key 警告。本轮只读，没有远端写入。

### 2026-11-10 应用入口全量烟测续测

- 补测应用列表索引 57–66，至此 67 个入口均已至少尝试一次。元数据管理进入数据库服务器管理页，列表正常加载 5 行；“注册服务器”表单可打开，点取消后没有可见对话框，未提交数据。
- 余下入口观察：
  - LMProject、领码官网、SPARK 360考核管理、Boss管账落在未迁移 `system-page` 或未绑定工具的显式错误页。
  - 世纪楚风-合同管理、世纪楚风-人力资源、请假管理落在 `/dashboard` 演示页，仍显示静态演示指标。
  - SPARK 数智化项目管理首次切换短暂显示“应用范围已切换”身份错误；连续重试三次均进入其声明的、尚未迁移的协作会话错误页，未复现壳层失效。
  - 二轮土地延包管理首次遇 502，重试后明确报“应用导航根节点应唯一，正式 DataView 返回 0 行”；第 37 项重复验证仍为同一数据错误。此前另一 502 重试后可进入；归类为偶发网关错误，不据此改写前端。
- 扫描共覆盖 67 个应用入口的进入尝试；其结果只说明应用壳及入口行为，不等价于所有业务页迁移完成。业务数据没有写入、修改或删除。工作树保持唯一主仓。

### 2026-11-10 AppWorks 开发工作台预览与运行入口

- 烟测发现顶栏预览没有连接实际工作区，并使保存入口消失。删除无消费者的旧 `workTab` 状态；配置工具预览请求携带项目、节点、工具、运行实例及序号，经工作区核对后打开现有「本仓扩展 → 开发交付 → 预览」。原生 Vue 页不伪造配置页预览，改由当前应用正式导航打开。
- 旧页脚 `/{pageId}` 跳转不是配置页正式路由，已删除。运行入口核对当前导航树中的应用、唯一节点、目标、数据空间、工具及可用状态后复用现有导航；工具版本由该导航记录传递。配置页路由投影、预览脚本路径及页脚校验共用节点路径构造，预览快照携带主场景参数，不再把工具 ID 当作导航节点 ID。
- 预览实例首次懒加载后跨普通标签切换保留；返回预览时仍按「切Tab刷新」开关触发刷新。业务 DataView 草稿、写入中或结果待核验时，禁止工作台保存代替业务提交，也阻止离开、刷新或切换目标丢弃该实例。干净实例在异步切换开始前释放并暂停刷新；配置页删除失败或结束后恢复暂停。强制身份失效等非受控卸载仍只能记录错误并释放，不宣称覆盖所有强制失效场景。
- 真实服务只读复测：在 AppWorks 开发工作台选择「数据空间管理」，点击「打开运行页面」进入正式节点 `90A82E287930A234FEC3E687C94A93EA`，列表显示 10 行、总数 1514；返回工作台后选中节点和保存按钮仍在。捕获窗口内 `pageerror` 与失败请求均为 0，没有写入、修改或删除远端数据。
- 继续在同一数据空间管理页筛选「元数据管理」，打开「模板管理」的设计对话框：读取到 2 个模型，按需展开其中一个模型得到 24 个字段，打开 `id` 字段配置可见 `BIGINT` 和主键标记；空间提示尚无视图配置。上述打开和字段加载窗口内均无 `pageerror` 或失败请求；未编辑或保存，仅验证读取路径，不能替代保存、重开及下游消费验收。
- 本次展开的 AppWorks 工作台树未出现可安全验证的 `cfg:` 目标；配置工具预览、版本与路由接线只能以正式 DataView、PageRuntime、组件和路由夹具验证，不能记为真实服务端配置页验收。预览当前会从工具绑定收集额外场景，而正式导航只显式传主场景；多空间调用参数的设计与预览入口仍须沿现有正式合同核实，不能将这次修复等同于多空间闭环。
- 全量 `pnpm run verify`（类型检查、ESLint 和规则检查）及前端生产构建通过；规则检查保留既有 2 项 AI 模型警告，构建保留分包大小及依赖注释警告。最终工作台、导航与应用列表回归 31 个文件、498 项通过。此条仅完成入口断链和生命周期保护，不代表数据空间设计整页或 S4 已验收。

### 2026-11-10 AppWorks 原生页面服务与文件上传

- 继续真实只读烟测时，JSON 目录的「导入JSON」禁用，数据空间刷新后也没有提示。沿原生页和配置页的服务注入链确认：配置页渲染器提供 `PAGE_SERVICE`，应用壳层原先只提供 `PAGE_RUNTIME_SERVICES`，原生系统页未获得页面服务。壳层现复用组件包的 `buildPageService` 提供完整服务，配置页仍由各自渲染器提供实例服务。
- 标准删除、清空动作要求确认但服务缺失时，旧逻辑会跳过确认继续执行；现明确阻止并记录错误。未要求确认或显式使用空白确认文案的动作不改变原行为。壳层删除重复的文件上传实现，统一复用已有上传链：失败或回执缺失不再伪装成功，已确认文件和待核验文件由 `PageUploadError` 保留，不自动继续或重试。
- 实服只读复测中，「导入JSON」恢复可用，文件选择器可打开并取消；数据空间刷新显示「刷新完成」。再次刷新及切换 JSON 页的观察窗口未捕获 `pageerror` 或失败请求；未观察到 DataOperation 响应事件，不将其计作网络全量成功证据。未导入、修改、保存或删除远端数据。此结果只证明观察到的入口和提示，不替代真实上传、设计保存、重开及下游消费验收。
- 修复前关联回归复现 4 项失败；修复后页面服务、上传、动作及绑定关联回归 9 个文件、203 项通过；补充空白确认边界后，DataView 动作文件 28 项通过。`pnpm run verify` 和 `pnpm run build:fe` 通过，规则检查保留既有 2 项 AI 模型警告，构建保留大分包警告。正式 `pnpm run generate:class-model-surface` 已刷新 33 个受跟踪产物，包含本轮及此前源码积压的派生差异，未手改生成物；对应已删除的旧路由源码不再保留生成项。语义缺口计数由 3664 增至 3671，新增 7 项均来自此前工作台声明缺少 JSDoc，不能把生成成功解释为这些缺口已修复。
- 多空间调用参数差距继续沿上一条登记，不将原生页面服务接通视作多空间或数据空间设计整页闭环。

### 2026-11-10 AppWorks 文件选择收敛与多空间调用核查

- 复核发现壳层仍有一份与组件公共服务相同的文件选择实现。删除壳层重复实现，原生和配置页面经既有 `buildPageService` 的同一选择器处理文件及取消，对话框和选择器仍由壳层承载。回归先复现重复提供，再验证文件元数据、`accept`、多选、取消和输入节点释放；3 个关联文件、85 项通过。真实 JSON 目录重新打开文件选择器并取消，`accept` 为 `.json,application/json`，按钮保持可用，输入节点已释放，未捕获页面异常、未导入业务数据。正式生成、`pnpm run verify` 和 `pnpm run build:fe` 均通过，仍有既有 2 项 AI 模型警告及大分包警告。除壳层派生项外，多份生成文件的 TypeScript 内部 `iterator`、`unscopables` 符号编号随源码变化而改变，未手改产物，后续需核实对消费者的影响。
- 多空间源码核查：正式导航从蓝图节点投影的 `cfg:` 路径目前只传主空间；`PageRuntimePool` 接受显式 `additionalScenarioIds` 与按空间分组的 `scenarioInputs`，未声明空间会被运行实例拒绝。核查时，工作台预览从工具静态绑定收集实际装配空间，但路由快照只含主空间，且未提供按空间输入；其中快照差异已按下条修正，输入入口仍缺。两个测试文件中关于显式双空间请求和未声明空间拒绝的 3 项夹具通过，但不证明生产导航能替调用方推导其他空间或入参，也没有实服配置工具样本完成端到端验收。后续须先核准真实调用方、附加空间和参数值的正式来源，再统一设计、预览及导航链，不能擅自从模型关系或首个空间猜测。

### 2026-11-10 AppWorks 预览调用身份快照

- 工作台预览已装配的附加空间没有进入传给页面脚本的路由快照，导致同一预览实例的 PageRuntime 与 `$route` 所见身份不一致。现在直接从本次 PageRuntime 的已声明空间生成快照：无主空间的单个附加空间使用字符串，多附加空间使用冻结数组，完整路径使用 URL 查询编码；不从模型关系推导空间，不伪造 `scenarioInputs`。
- 修复前 5 项回归分别复现静态绑定与主/附加空间的快照缺失；修复后预览、脚本路由消费、正式多空间输入和运行实例相关的 5 个测试文件、142 项通过，覆盖空主空间、多个空间、特殊字符及快照隔离。实服只读打开开发工作台，树上显示 85 个节点，短暂观察未捕获页面异常或失败请求；当前可见树中没有 `cfg:` 目标，未将工作台打开记作多空间预览实服验收。正式导航的附加空间/参数输入与端到端业务验收仍未完成。
- 首次全量类型检查发现闭包引用可变 `runtime` 的 TS18048；改为捕获本次调用快照后重跑，预览文件 41 项回归、正式 ClassModel 生成、`pnpm run verify` 和 `pnpm run build:fe` 均通过。生成语义缺口仍为 3671；规则检查保留既有 2 项 AI 模型警告，构建保留大分包警告。
- 继续核对发现当前蓝图正式数据空间分组只定义一个 `scenarioId`，`cfg:` 工具目标也不接受查询后缀；代码中尚无已证实的蓝图附加空间及调用值字段。运行池能消费显式 URL 实参，不代表这些值已被蓝图调用方提供。另发现页面运行服务会把查询数组转成逗号字符串，与页面服务不一致；该差异随后按下条复现并修复，不能把它当成正式多空间调用已闭环。

### 2026-11-10 AppWorks 页面路由参数统一

- 页面服务导航原已支持重复查询参数，运行服务的 `push`/`replace` 却将数组拼成单个逗号字符串并丢弃 `null`。修复前的正式 PageRuntime 查询夹具中，页面服务对照通过，运行服务分别复现 4 项失败。现在两条服务复用同一转换：保留标量数组和无值键，拒绝未序列化对象；运行服务以 Promise 拒绝非法参数，`scenarioInputs` 由调用方显式传入 JSON 字符串。不按逗号拆解普通空间 ID。
- 修复后路由、正式三空间查询、页面渲染、工作台预览及动态导航关联回归 5 个文件、154 项通过，覆盖 `push`、`replace`、空值、非法对象与数组、逗号身份，以及 0、false 和嵌套数组到各空间查询的独立结果。正式 ClassModel 重新生成 1115 个声明，语义缺口仍为 3671；`pnpm run verify` 和前端生产构建通过，规则检查保留既有 2 项 AI 模型警告，构建保留大分包警告。
- 在已打开的 AppWorks 工作台浏览器中加载实际 Vite 模块，用真实 Vue Router 内存路由验证 `push`/`replace` 和非法输入拒绝；随后通过 PageRuntimePool 装配三个内存 DataSet，确认空间身份及各自输入保留。这是浏览器内存夹具，无实服配置工具、业务查询或远端写入，不能记为正式页面端到端验收。工作台当前没有可安全使用的 `cfg:` 样本；蓝图多空间与参数值来源仍待核准。

### 2026-11-10 AppWorks 机构管理迁移

- **参考与业务边界。** 只读核对参考仓 `E:\r\sparkproject` 固定提交 `1147b00ee53a1476d4ee715c61368b453a215192` 的机构入口、租户组织列表及 `TenantOrganization` 查询：当前租户只读，名称查询、重置、刷新、分页与五个机构字段，初始每页 10 条。本仓保留原业务路径及蓝图导航身份，正式场景 `4138A7C47ECB96EA85CA61A8A8B7191F` 装配 `Base_DepartInfo@default`，标准组件直接绑定同一 DataView，不新增业务请求或提交入口。参考实现静默过滤缺失 `DepID` 的记录；本仓保留正式返回行并显示“未提供”，字段无读权限时不显示占位或受限值。
- **公共能力和 ClassModel。** 筛选组件显式配置重置即查询、查询回第一页、关闭表达式编辑器；文本筛选显式去首尾空白；表格可配置每页从 1 开始的序号。默认行为保留；重置等待期间切换视图或卸载不向旧视图发起迟到查询。正式生成后核对 `RFilterProps`、`RTextProps`、`RTableProps` 与继承的 `SparkFieldSemanticProps`，页面五个字段显式只读，查询和刷新仍由 DataView 承接。正式生成 1116 声明、3671 既有语义缺口；若干无关 shard 的 TypeScript 内部符号编号随编译漂移，未手改生成物。
- **验证证据。** 机构页、筛选、DataView、表格、路由、导航和现有服务器目录关联回归 9 文件 136 项通过，覆盖分页、查询重置、字段权限、只读双击、请求失败及重试、作用域切换和迟到结果；追加核对刷新保留当前页及过滤。生产前端构建通过，保留原有大分包和动态导入警告。全量门禁首次因新增测试目录触发目录上限而失败；新测试已按组织领域移至 `tests/runtime/organization/`，重跑 `pnpm run verify` 通过，保留既有 2 项 AI 模型警告及薄页待审诊断。
- **真实烟测及限制。** 在不切换原有标签的同源隔离页面中，经 AppWorks 原导航打开机构管理；实服返回 9 行，六列表头正确，查询无匹配返回 0 行，重置及刷新恢复 9 行，每次动作各发起一次查询且去除了输入首尾空白；双击后无单元格编辑器，页面无错误提示。导航和按钮使用事件派发，不等同实体鼠标操作。实服记录不足一页，跨页行为只由 23 行正式查询夹具验证，不宣称实服分页已覆盖；未修改业务数据。
- **下一断点。** 应用系统管理原路径仍映射简化的 `AppList.vue`。正式元数据场景 `0C70F74793F9E858B71E0DBDEC784D57` 及其 14 个模型可读；缺口是本仓未登记完整场景来源及对应 DataSet/DataView 配置，不能写成“正式模型不存在”。全页含新增、编辑、删除、导出、应用打开、项目管理及数据库关联；参考负责人写入固定角色/类别，删除只移除主记录。负责人写入、默认/额外数据库关系、批量提交与删除完整性合同仍未证实，不得照搬角色或猜级联。不得仅补列表而宣称迁移完成。机构页通过不代表整个组织业务包或 AppWorks 已完成。

#### 后续只读探针：岗位、人员和应用系统管理

- 固定参考提交的岗位页是当前租户只读列表，按 `JobName` 包含查询和 `Depid` 等值选择机构；查询、重置回第一页，刷新保留过滤和页码。岗位空间 `0A835EB88AAC2BDFBDE344477C6827BB` 的正式模型包含 `Base_JobInfo`（`p000`）和机构选项 `Base_DepartInfo`（`p003`），另有职级及互斥岗位字典。临时内存配置经正式 `loadScenarioDataSet` 只读查询到岗位 7 行、机构 9 行；岗位五个展示字段均有返回，机构 `DepID is-not-empty` 的正式过滤查询成功返回 9 行。**这是数据层探针，不是岗位页面验收**；未写业务数据。
- 人员空间 `1B7FD70E326717B8E4B611D0431FFCBA` 返回 `view_user_dj`、`view_topnav_user_role`、三个字典和 `Base_UserInfo`，未见参考页直接使用的 `View_UserDJAndDepCSR` 或 `Base_DepartInfo`；正式 `view_user_dj` 模型字段无直接的机构/岗位字段。进一步使用数据层只读查询探针确认：实际服务能按 `View_UserDJAndDepCSR` 查询，返回总数 14，`rowid`、`UserID`、`UserName`、`DepID`、`DepName`、`JobName` 可投影；参考状态字段 `StateName`、`StatusName`、`state` 的独立投影均被服务拒绝为不存在。**可直接查询物理视图不等于已存在该空间的正式模型身份，也不证明状态来源；这些探针未读取或记录人员值、未写业务数据，不是页面验收。**需继续核正式模型、状态来源及机构选项归属，不能以直接查询或猜测补造模型并声称人员页已迁移。
- 应用系统管理空间的正式元数据可读，含 `Base_AppSystemList`、状态字典、应用与来源关系、数据库、授权、负责人关系、导航等 14 个模型；这不补足仓内场景配置，也不证明负责人写入、删除级联、部分成功或未知结果合同。应用管理的上述断链仍开放。

### 2026-11-10 AppWorks 岗位管理迁移

- **业务与接线。** 参考固定提交的当前租户岗位只读列表，保留原业务路径和蓝图节点 `0A835EB88AAC2BDFBDE344477C6827BB`；页面从正式空间装配 `Base_JobInfo@default` 和 `Base_DepartInfo@default`，通过标准表格、字段、筛选器和 DataView 完成查询、重置、刷新与分页，不另建查询或保存入口。机构选项显式按 `DepID is-not-empty` 查询并读取全部分页；机构和岗位页面共用正式导航身份、运行实例失效及释放逻辑。
- **选项边界与导航修复。** `is-not-empty` 不排除纯空白字符串；标准 `r-select` 新增显式关闭的 `optionValueTrim`：仅适用于直接绑定平面选项视图的字段值，保留源 DataView 和非字符串类型，排除空白文本；修剪后候选渲染键冲突时显示错误并禁用选择。记录选择、级联和树形数据不套用此配置；选项配置或视图切换后旧异步选择不能写入。岗位筛选启用该属性，候选字段仍先消费正式读取权限。发布导航不再硬编码节点及页面数量，仍校验完整 85 条蓝图、唯一身份、祖先链、原页面目标及至少一个页面；当前发布 29 节点、20 页面。
- **自动验证。** 岗位、机构、标准选项、筛选和蓝图导航关联回归 14 文件 130 项通过；选项视图在其他 picker 中的回归 3 文件 10 项通过。覆盖 23 行岗位分页、501 个机构选项跨两页、空白与首尾空格、重复值诊断及刷新恢复、选项权限、级联/记录选择拒绝、异步选择失效、视图切换及只读操作。正式 ClassModel 重新生成 1118 声明，`RSelectProps.optionValueTrim` 和其使用约束可查询，语义缺口仍为既有 3671；`pnpm run verify` 与 `pnpm run build:fe` 通过，保留既有 2 项 AI 模型警告及构建分包/动态导入警告。
- **真实烟测及限制。** 在不切换用户现有页面的同源隔离 iframe 中，经“人力资源管理 → 岗位管理”原导航进入，正式节点身份正确；实服 7 条岗位、9 个机构选项，选择有岗位的机构得到 2 条且机构 ID 一致，无匹配查询为 0，重置及刷新恢复 7 条，未见页面异常、查询 HTTP 失败或业务错误提示，未写业务数据。首次测量未限定选项面板，把分页选项计入候选而选择错误；已按选择器 `aria-controls` 重新限定并复测上述结果。导航和控件使用 DOM 事件派发，不等同实体鼠标操作；实服不足一页，跨页只由夹具验证；移除 iframe 时 SSE 的 `ERR_ABORTED` 是关闭隔离页面所致。
- **未完成范围。** 人员页的正式模型身份和状态来源、应用系统管理的场景及负责人/删除完整性合同仍未解决；岗位页通过不代表整个 AppWorks 迁移已完成。
- **发布核对。** 岗位阶段提交 `e5c5bfa0a20aace0cc20e46c4ed308e3c7fafc07` 已推送，`git ls-remote` 确认远端同 SHA；当次工作区干净，唯一 worktree 仍为 `D:\SPARK_AppWorks`。台账补充后的文档治理检查也通过。另行尝试的新标签未继承原页运行会话而返回平台首页，弹窗通道未成功打开；均未形成额外的真实点击验收，隔离标签已关闭，不能把这些测量失败记为岗位业务失败或鼠标操作通过。
- **人员身份进一步核查。** 通过已登记的元数据 DataSet/DataView 按来源名精确查询，正式 `View_UserDJAndDepCSR` 确实存在于机构空间 `4138A7C47ECB96EA85CA61A8A8B7191F`（模型 `8dd73fb6-3509-4f9b-810b-35b226cb856d`）和“根据部门获取用户”空间 `F5C3CD1ED04843CBAF6E401304AC3D04`（模型 `F5C3CD1ED04843CBAF6E401304AC3D04p003`），不是人员空间 `1B7FD70E326717B8E4B611D0431FFCBA` 的模型。参考仓 F5C 空间被审批追加处理人及办理页的人员选择使用，不是人员管理页的当前场景；不能据名称相同悄悄改用其他空间的授权上下文。继续通过正式元字段视图精确读取这些模型的定义，只发现 `IsWork`，没有参考归一化器使用的状态名称字段；人员空间的 `view_user_dj` 和 `Base_UserInfo` 虽有 `State`、`IsWork`，二者的业务含义、与任岗投影的关联及展示映射仍未核准。本次只返回模型/字段定义，无人员业务值和写入；不得猜状态、拼人员副本或伪造人员空间模型。下一实施须先解决本页正式绑定与状态合同；应用系统管理的完整迁移断点仍按上一节保留。

### 2026-11-11 AppWorks 人员管理迁移

- **绑定决策。** 参考 `TenantGovernanceList mode="user"` 与机构、岗位同属租户组织只读治理；人员任职模型 `View_UserDJAndDepCSR` 及机构 `Base_DepartInfo` 都是机构空间 `4138A7C47ECB96EA85CA61A8A8B7191F` 的正式模型，故页面以导航节点 `1B7FD70E326717B8E4B611D0431FFCBA` 为页面身份、显式消费机构空间，不使用审批选人空间 `F5C3…`，也不伪造人员空间模型。共享运行器新增 `navigationId`：导航节点和蓝图场景须同为页面身份，数据身份仍由完整键 `4138…@View_UserDJAndDepCSR@default` 与 `4138…@Base_DepartInfo@options` 定位；省略时页面与空间同一身份，机构、岗位行为不变。导航身份误用为数据空间时拒绝装配。
- **配置。** 机构空间共享 `pagedata.json` 增加人员任职默认视图（分页 10，投影 `rowid/UserName/UserID/DepName/DepID/JobName`）和同模型 `Base_DepartInfo@options` 视图（`DepID is-not-empty`、全部分页），机构页原 `default` 视图不变。页面按原目录承接，标准表格只读展示人员姓名、人员 ID、所属机构、岗位；`UserName contains`、`DepID eq` 查询，机构选项启用 `optionValueTrim`。
- **状态缺口。** 参考归一化器的 `StateName/StatusName/state` 在正式模型中不存在且实服拒绝投影；`IsWork` 只有 0/1 原值，未发现字典或业务定义，故本页不显示状态列，不猜映射。须确认正式状态来源后再补齐。
- **验证。** 人员页 6 项及机构、岗位、蓝图导航回归共 4 文件 33 项通过；`pnpm run typecheck`、正式 ClassModel 生成（语义缺口仍 3671）、`pnpm run verify`、`pnpm run build:fe` 通过，保留既有警告。同源隔离 iframe 经原 URL 进入，导航激活“人员管理”；实服 14 条（首页 10 行、第二页 4 行）、9 个机构选项，选“市场部”得 4 条且机构一致，无匹配为 0，重置恢复 14，翻到第 2 页刷新后仍为第 2 页，未写业务数据。隔离 iframe 不推进动画帧，筛选计数标签的离场过渡停留，实例 `activeFilterCount` 已为 0，不属产品缺陷。
- **未完成范围。** 人员状态列、应用系统管理场景及负责人/删除完整性合同，以及 BUG 管理、流程监控、报表管理、数据恢复迁移仍开放。

### 2026-11-11 应用系统管理固定提交与元数据复核

- **仓库与本地环境。** 主仓为 `D:\SPARK_AppWorks`，分支 `codex/spark-data-s1-command-safety`，HEAD `4c6fad04c6415163a023701271ab4313d883daf7`；本轮开始前工作树仅有上一轮台账修改，唯一 worktree 仍是主仓。参考只读证据限定在固定提交 `E:\r\sparkproject` / `1147b00ee53a1476d4ee715c61368b453a215192`，不是参考仓当前工作树。本地回环根页面 HTTP 200、浏览器显示公开登录页；无登录态，未访问受保护页或发起业务写入。未停止用户服务。
- **固定提交页面与调用链。** 固定提交的原页面是 `apps/appworks/src/ui/features/application/application-manager/ui/application-manager-page.vue`，列表、表单、数据库对话框及关联对话框在同目录；服务在 `apps/appworks/src/data/api/ApplicationManager/ApplicationManager.ts`，负责人/项目导航在 `apps/appworks/src/ui/features/application/application-manager/application/application-manager-service.ts`，导航根数据形状在 `apps/appworks/src/data/api/ApplicationFunMan/application-blueprint-root.ts`。历史正式导航快照 `notes/evidence/builtin-app-move-20261029/formal-navigation-source.json` 将 `0C70F74793F9E858B71E0DBDEC784D57` 的 `NavigationUrl` 指向 `vue:/features/application/application-manager/ui/application-manager-page`。源码可证实页面提供分页/关键字、状态、增改删、负责人选择、默认数据库选择、额外数据库关联、应用链接/打开、项目管理及 SRS/SDD 导出；顶栏通用导出和报价管理是未实现占位。
- **正式元数据与精确度。** 既有正式元数据只读探针确认 0C70 空间共 14 个模型，包含 `Base_AppSystemList`、`应用系统状态`、`Base_AppAndSource_Relation`、`_base_dbInfo`、`enterprise_app_auth`、`Base_MainBody_RoleUser`、`Base_NavigationInfo` 等；不得再表述为模型不存在。现有可复核制品精确保存的身份包括 `Base_AppSystemList = 0C70…p000`（本台账早先 DevSystem 配置回读）、`应用系统状态 = 0C70…p002`（`evidence/data-chain-smoke/2026-11-02-dictionary-runtime-full-audit.json`，只读查询 6 条）及 `sys_edit = 0C70…p005`（`evidence/data-chain-smoke/2026-11-02-logic-view-consumer-audit.json`）。其余目标模型的 0C70 身份/字段定义未保存在现有证据文件中；固定提交的字段名只作为参考代码实际读写投影，不替代正式模型字段合同。不可借用其它场景同名模型：例如 `34BDBE645F461A3D83282A941D6037F4` 中 `Base_AppSystemList`/`Base_AppAndSource_Relation` 的身份分别是 `a9bb14ed-81c4-4f68-88c2-dc9b1d86ef06`/`400d5424-9a33-4faf-a10b-da436344b203`。已保存的 0C70 设计器读回只证实 `Base_AppSystemList@default` 与 `allPages=true`，不等于完整 CRUD 场景配置。`db_relation_sel` 是参考代码依赖的命名视图，其 0C70 正式定义未在本仓找到。
- **参考字段及写入事实（非服务端合同）。** 参考列表按 `AppDesc`/`AppName` contains 查询，投影使用 `rowid/AppName/AppDesc/WebUrl/CreateTime/AppType/Memo`；详情还读取 `IsProjectRelation/isSass/isWeChat/Icon/WeChatUrl/WeChartimg`。关系使用 `sysid/type/conid/conName/cnName/isRef/rowid`；数据库读取 `Id/Name/ServerName/Port/Type/SchemaName/Remark`；负责人关系读取 `rowid/UserIdField`。新增要求负责人及默认数据库，在一个 `api.save({changes})` 中添加应用、默认关系、`Base_NavigationInfo` 蓝图根和 `Base_MainBody_RoleUser`；后者硬编码 `RoleIdField=C80FF642A38841FF91D2953C4103E917`、`CategoryID=1`。编辑批次写主表、负责人及可能的租户授权；额外数据库关联使用 `isRef=1`，默认关系 `isRef=0` 在 UI 禁止删除。应用删除调用 `api.remove(Base_AppSystemList, rowid)`，源码没有删除其它关联资源。上述批次经固定提交 SPARK API `DataSpaceModelApi.save` 进入 `BatchTableOperateRequestByCRUD`，只证实同场景批量请求形状；没有服务端原子事务、跨资源回滚/补偿或删除级联合同。参考页面测试是 mock API 测试，不构成实服写入证据。
- **本仓实现边界。** `config/navigation/appworks-system.json` 保留该正式 URL/节点身份，但 `src/registries/builtin-application-registry.ts`、`config/applications/appworks.json` 和 `config/pages/` 没有 0C70 的完整本仓场景来源；当前 `src/views/app/AppList.vue` 仍为目录/切换页。7AB 蓝图与 34B 选择器场景不是 0C70 的授权/数据身份。由于完整页面依赖上述未保存的模型身份/字段映射、负责人角色写入，以及无原子/级联合同的多资源新增编辑，只有现成列表查询不足以安全实现完整业务页；不交付列表单页或静态禁用按钮冒充迁移，不造模型或第二 API 入口。
- **替代候选评估。** 当前仓清单 `evidence/data-chain-smoke/2026-11-02-appworks-migration-inventory.json` 显示 BUG 管理、数据恢复、流程监控、业务报表管理均无对齐页面源/已注册页。最有依据的后续候选是**流程监控**：固定提交有完整页面、模型和单测，列表 API 是只读查询 `View_FlowObjList`、状态字典及 `Base_UserInfo`，页面覆盖筛选、分页、详情入口、迟到结果及失败恢复；但本仓现有 `workflow-catalog` 是 `Base_WorkflowDefinition` 等定义数据，不是监控运行数据，也没有 `View_FlowObjList`/监控详情的 0C70/正式 DataView 绑定，因此它是优先研究对象，不是现在可直接迁移的完整页。BUG/报表包含写入；数据恢复含恢复操作，风险更高。当前没有证据支持把这些页面直接切换为完整 DataView 业务页。
- **验证及交付。** `pnpm run typecheck` 基线通过；回环根页面 127.0.0.1 与 localhost 均 HTTP 200。未做登录态页面烟测、未查询或写入正式业务数据、未跑页面专项测试/lint/build；本轮未修改产品源码、未提交或推送。决定性阻塞是可复核的 0C70 其余模型字段/身份、DataView 权限投影、负责人正式写入和服务端批次/删除回执合同，不是仅仅没有登录态。

### 2026-11-11 应用系统管理安全列表恢复

- **固定来源与身份校正。** 原页面、API 及关联对话框只读参考固定为 `E:\r\sparkproject` 提交 `1147b00ee53a1476d4ee715c61368b453a215192`；不是参考仓当前工作树。正式模型空间身份固定为 `0C70F74793F9E858B71E0DBDEC784D57`，本轮按该空间登记的 14 个模型身份为：
  - `0C70F74793F9E858B71E0DBDEC784D57p000` — `Base_AppSystemList`
  - `0C70F74793F9E858B71E0DBDEC784D57p001` — `view_filter_app`
  - `0C70F74793F9E858B71E0DBDEC784D57p002` — `应用系统状态`
  - `0C70F74793F9E858B71E0DBDEC784D57p003` — `Base_AppAndSource_Relation`
  - `0C70F74793F9E858B71E0DBDEC784D57p004` — `_base_dbInfo`
  - `0C70F74793F9E858B71E0DBDEC784D57p005` — `sys_edit`
  - `0C70F74793F9E858B71E0DBDEC784D57p006` — `enterprise_app_auth`
  - `0C70F74793F9E858B71E0DBDEC784D57p007` — `Base_MainBody_RoleUser`
  - `0C70F74793F9E858B71E0DBDEC784D57p008` — `Base_NavigationInfo`
  - `0C70F74793F9E858B71E0DBDEC784D57p009` — `_Base_Form`
  - `4727a2c7-aa58-4198-9d24-6e7f568ef847` — `AssociationMethod`
  - `d011091b-bdb1-46da-b11c-f3c05e745282` — `Base_Enterprise_Info`
  - `d5f54b06-ab6c-4d25-b18e-9725cfd448b2` — `db_relation_show`
  - `fdc487f4-6ce1-47b3-afc8-1a05ee73edfc` — `db_relation_sel`

  `p000` 到 `p009` 均按 `scenarioId+pNNN` 标识。以上身份不补足尚未确认的字段、权限、命名视图或写入合同；不得借用其他 DataSpace 的同名模型。
- **安全实现。** AppWorks builtin manifest 与 registry 登记 0C70 仓内场景，新增 `Base_AppSystemList@default` 页面配置，只绑定已确认 `p000`，默认分页 10；不写 `queryConfig.fields`，字段由正式 DataView 提供并由标准表格按读取权限渲染。原导航 URL 保持不变，指向独立应用管理页，不再误映射到默认应用目录 `AppList.vue`。标准筛选器使用 DataView 字段目录、标准分页/刷新；“进入应用”仅在 `rowid` 字段存在、当前行值可读且为非空字符串时显示，并经既有项目切换回执和路由导航。该入口是本仓现有应用切换流程，不等同参考页按 `WebUrl` 打开的外部“打开应用/应用链接”；外链字段合同未确认，未伪装成已恢复。无可信正式字段映射时不添加状态标签、负责人、数据库或关联列。
- **明确关闭的原语义。** 新增、编辑、删除、默认/额外数据库关联、负责人维护、项目管理、外部应用链接及文档导出均未接入；未确认负责人角色、字段权限、批次原子性、部分成功回执和删除级联，不能以 mock 或静态提示伪造写入闭环。列表/筛选/本仓标准“进入应用”切换流程已静态接入，不因当前无登录态停止代码实现；本轮未访问受保护 SPA、未查询/写入真实业务行。
- **验证。** `pnpm run typecheck`、`pnpm run lint`、`pnpm run verify:pages-config`、`pnpm run verify:arch`、`pnpm run verify:dirs` 均退出 0；本轮后续页面/测试改动的定向 ESLint 亦通过。应用管理、页面注册和岗位共享运行器定向测试共 3 文件 36 项通过，覆盖 DataView 自动字段、筛选、分页、刷新、只读行身份导航、身份不可读时隐藏动作、查询失败重试及身份切换后的迟到响应隔离；无测试业务写入。`verify:page-thin` 退出 0，输出仓级 85 项待审诊断，未见新增应用管理页路径。未运行完整 build 或真实登录态 SPA 烟测，不据此宣称完整 CRUD 迁移完成；未 commit、push、建分支或 worktree。

- **同日实施进展与证据校正。** 用户提供并确认 0C70 的完整 14 模型身份、各目标模型的 `IsOutput` 字段，以及只读装配/查询结果；因此前条所述“身份未保存”仅是当时本仓证据文件状态，不表示实服模型不存在。本轮不借用其他空间或固定提交字段推测正式合同。配置现在精确投影：p000 `rowid/AppName/AppDesc/AppType/DeveloperName/CreateTime`；p002 `rowid/val/txt/ordIdx`；p003 `rowid/sysid/type/conid/conName/isRef`；p004 `_base_dbInfo` 仅 `Id/Name`；p007 仅 `rowid/EntityPKValue`。列表名称/描述及 `AppType` 状态筛选、分页/刷新走同一标准 DataView；p002 六个字典选项来自正式视图。p000 当前行 `rowid → p003.sysid`、`rowid → p007.EntityPKValue`，p003 当前行 `conid → p004.Id` 均配置为正式查询级联；p003 仅查询 `type=database AND isRef=0` 默认关系。页面只展示 p003 关联名、p004 数据库名称及负责人“关系已记录/未记录”状态，不读取或呈现负责人个人字段；未投影 `app_status`、`db_relation_show/sel` 或数据库连接凭据字段。
- **安全边界仍在。** 页面只读查询及本仓现有应用切换流程已覆盖；负责人候选身份仍无法唯一映射，p007 角色/类别字段无默认，新增还需 p008 导航根及跨模型批次。固定提交的新增 API 不证明 SPARK data 多模型原子性；删除仅移除主记录且未证级联。因此新增、编辑、删除、关联/负责人写入、外部 `WebUrl` 打开、文档导出及项目管理仍未实现，不能宣称完整页面闭环。删除继续明确禁用；本轮未发真实查询或写请求，也未操作真实数据。
- **验证更新。** 4 个相关测试文件 48 项通过（含应用管理 11 项：正式字段/过滤、状态字典、分页刷新、p003/p004/p007 级联、应用身份切换、查询错误及身份切换迟到响应隔离）；`pnpm run typecheck`、3 个改动 TS/Vue 文件定向 ESLint、`verify:pages-config`、`verify:arch`、`verify:dirs`、`verify:page-thin`、`git diff --check` 通过。page-thin 保留仓级 85 项诊断，无应用管理页新增诊断。未运行完整 build、未做认证 SPA 烟测；未改 Java、未新增/启动 Node.js 服务、未提交推送或创建 worktree。
- **候选顺序证据。** 若后续必须改选，本仓导航已有“流程监控”节点（`config/navigation/appworks-system.json`，route `/features/system/flow-monitor/ui/flow-monitor-page`）。固定提交的只读页面/API分别在 `apps/appworks/src/ui/features/system/flow-monitor/ui/flow-monitor-page.vue`、`apps/appworks/src/data/api/SystemSupportManager/FlowMonitor.ts`，包含 `View_FlowObjList` 分页/关键字/状态查询、`Dict_state` 状态选项、`Base_UserInfo` 创建人映射和流程详情弹层；源码有独立 page/model/scenario 测试。相比有写操作的 BUG 管理、恢复/撤销数据恢复、含报表 CRUD/模板上传/数据集绑定的报表管理，它是当前最安全的下一候选。但参考服务走 Root Spark API，且本仓尚无对应页面、正式 DataView 模型身份/字段/权限合同，也无 `FlowRunDetail` 目标页；目前只能列为优先研读候选，不能认定已具备完整迁移合同。

### 应用系统管理业务操作扩展（本轮）

- **检索与列合同。** 固定参考列表只用一个“关键词”，本页用标准 `r-text.filterAlternatives` 在同一 0C70 p000 DataView 上实现 `AppDesc contains x OR AppName contains x`；状态字典只展示 `AppType`。按参考列顺序投影 `rowid/AppDesc/AppName/WebUrl/DeveloperName/CreateTime/AppType`，不使用不存在的 `EnterpriseName`。正式字段标签中 p000 AppDesc 为“系统中文名称”、AppName 为“应用代码”，而同空间 `sys_edit` 的 AppName 是“系统名称”、参考列表/表单使用“系统名称/简称”；此为合同差异，不推断字段同义。参考的新增、导出、编辑、删除、项目管理、报价管理、关联数据库入口保留为禁用，不能视为完整页面。
- **安全链接与导出。** WebUrl 读取沿用当前行 DataView `fieldAccess`；对照固定参考的 `new URL(value, window.location.origin)` 后，纠正本轮误加的同源和查询/片段限制，允许相对路径及外部 HTTP(S) 地址，经浏览器标准化并保留查询/片段；仍拒绝脚本等非 HTTP(S) 协议、内嵌凭据及无效控制字符。`window.open` 使用 `_blank` 和 `noopener,noreferrer`；返回 `null` 不判断失败或成功。固定参考的需求说明书对应 `exportSRS`、功能设计说明书对应 `exportSDD`，均复用 `submitDocument` 和可读 rowid；合法 `Code=200, Type=success, Result=null` 只证明提交回执，不证明文件生成。设置 `retry:0` 且提交期间禁止重复点击；项目管理缺少应用到蓝图导航宿主的正式身份映射。
- **权限与未证边界。** 实服只读探针中 p000/p003/p007 各 1 行、三视图 add/edit/delete enabled，p000 `AppName/AppDesc/AppType/WebUrl`、p003 `conid/isRef`、p007 `UserIdField` 均 visible + allowed；仅代表当次查询授权，不证明保存回执或级联，本页仍未开放新增、编辑及关系写入。固定参考 `EnterpriseServiceImpl.java:214-300` 的删除分支未见显式删除数据库/负责人关系；不能排除 DB 级联/触发器或确认线上部署版本，删除继续禁用。参考及本页当前对 p007 均只按 `EntityPKValue` 查询，单条人员关联不证明一定是负责人；界面只报告人员关联存在及负责人身份未确认，多条、身份缺失或不可读分别提示。默认数据库关联多条或身份不可读时不展示任意第一条的数据库名称。该样本 `UserIdField` 以 4138 `View_UserDJAndDepCSR` 后端 group-only 查询得到一条可读姓名，仅证明该人员身份可查询，不证明其为负责人；本页尚未接入跨空间人名链及写入合同。`View_NoJobUsers` 当前 9 人与机构 group-only 当前 9 人交集为 0，仅限本次查询，不推广到其他环境。
- **其他合同差距。** 固定 `BasicFunServiceImpl.java:2091`/`ParamUtils.java:44` 说明固定源码路径上模型 `source.isDistinct()` 可覆盖请求 DISTINCT，但不证明实际部署版本或线上根因；实服请求已发 `DISTINCT=true`、结果仍重复。不得改共享 DISTINCT、页面私自去重或增加后端绕过。0C70 `enterprise_app_auth` 正式字段没有 `is_portal/IsPortal`，不能以 `authorized` 推断门户标志；此缺口与当前权限专题暂缓范围区分。本轮未改 Java、未新增/启动 Node.js。
- **验证及现场证据。** 应用管理/注册最终定向 2 文件 64 项通过，回归消费真实 pagedata，而不再维护第二份测试配置；单独覆盖数据库名称不可读、脱敏和缺失，不将查询到行误报为名称可读。实服 p004 元字段 `Id.IsPKey=1` 且查询回执 `primaryKeyField=Id`，据此修正测试模型和回执错误使用 `rowid` 的夹具；真实配置不显示选择列，也据参考页修正旧断言。文档 API 定向 4 项通过，机构/岗位/人员回归 3 文件 25 项通过。认证浏览器通过真实鼠标从菜单进入原 URL：列表 1 条，无匹配 0 条，重置恢复 1 条；以简称及系统名称分别查询均返回 1 条；同源链接两次调用使用浏览器桩，不实际打开外部页面，待实现入口均禁用，页面异常及 API HTTP 错误均为 0。修正链接后，先从真实查询捕获响应，再仅在测试 iframe 中替换 WebUrl 并桩化 `window.open`；确认外部地址的查询和片段完整传入，未访问外部站点、未请求文档导出。另用浏览器桩抛错，确认页面展示具体错误及打开状态未知；最终真实查询再次确认列表 1 条、负责人身份未确认、数据库名称可读，页面异常和 HTTP 错误均为 0。两次烟测工具配置错误分别因 `route.fetch` 不支持与探针环境缺少 `structuredClone` 中止查询，不能计为产品回归或通过；修正探针后复测通过。
- **文档烟测结果未知。** 首次浏览器测试意图拦截 `exportSRS`/`exportSDD`，但拦截计数为 0，两次请求在清理 iframe 时以 `ERR_ABORTED` 结束，未收到服务端回执；不能判断是否已被服务端接收，不能自动重试或声称没有触发。随后仅将浏览器 XHR 重定向到无业务副作用的本地虚拟路径，确认两个按钮分别构造 `exportSRS`/`exportSDD`；此项不是服务端成功证据。业务数据未执行新增、编辑或删除；未改 Java、未新增 Node.js 服务、不宣称完整页面迁移。
- **负责人后续链路。** 固定参考的人员身份解析同时查询 `View_UserDJAndDepCSR`、`View_NoJobUsers` 和 `Base_UserInfo`，三个模型均不在本次 0C70 元数据内。正式元数据只读核对前两者在 4138 空间的模型 ID 分别为 `8dd73fb6-3509-4f9b-810b-35b226cb856d`、`cb639aec-c7ae-4826-b05b-933f61a137d0`；`Base_UserInfo` 在 1B7F 空间的 ID 为 `43083924-b1bf-42dd-8111-17572a2f6711`，其与关系身份的正式对应仍须核定。参考实现对重复身份取第一条，不据此忽略冲突。`PageRuntime` 可装配多个场景并解析完整视图键，但当前 `ScenarioViewConfig` 的查询级联校验及 `CascadeDelegate` 均在同一 DataSet 内定位父、子视图；不能直接把 4138 人员视图挂为 0C70 关系视图的现有子级联。下一步须先核跨空间公共绑定与查询合同、身份/权限和异步失效，不在业务页另拼级联查询或拉全人员冒充完成。
- **项目管理下游。** 固定参考按所选应用身份进入已授权的 `vue:/features/application/application-function-management/ui/application-function-page` 实例。本仓导航快照保留该 URL，但 `vue-pages.json` 未登记对应源页、仓内无该原路径页面；现有开发工作台并不单凭名称证明与该目标等价。应先按参考业务语义迁移并接通目标页及宿主参数，不能直接把按钮指向任意工作台冒充项目管理。
- **最终工程门禁。** `pnpm run verify` 与 `pnpm run build:fe` 均退出 0；ClassModel 相关 4 文件 49 项通过。首次完整门禁因消费合同台账过期中止，已通过 `pnpm run generate:lowcode-contracts` 正式刷新并复验；仅更新消费引用位置及测试端点，不改 Java。保留 AI 模型 2 warnings/1 info、page-thin 85 项待审诊断及构建分包体积提示，不把它们改称零告警。

### 发布导航多场景入口烟测与阻塞

- **已复现的断链。** 同一原 URL 的不同导航节点各自带有正式场景身份。认证浏览器按节点身份分别装载：工作流 `5E9676B1E38860B023921F48FB4370DE`、逻辑视图 `EB720370EF06A5A656838F87E0716D6B`、字典 `EDB0E34486FFB903E896E5C281230961` 首屏未见页面 alert；工作流 `E0BB79BA59101F76628F1448D6351B4E` 报“工作流目录场景身份不匹配”，逻辑视图 `BBA48156BAF054754E038C3A4FCBCD65` 报“逻辑视图目录场景身份不匹配”，字典 `CB52B21B26AD20AADDC4498613C3078D` 报“正式模型字段重复: Base_AppSystemList”。这些备用节点与原 URL 均存在于正式导航快照，不能删除节点、忽略其空间身份或重定向到另一同名空间来伪造可用。
- **工作流场景差异。** 实服正式元数据确认 E0BB 有自己的 `Base_WorkflowDefinition`、`workflowStatus` 和 `Base_TblField`，模型 ID 分别为 `80f4b478-8862-452d-a21d-6cd5d388b55b`、`3702cbf4-1dea-47a8-ae71-a32c5fc4bfbd`、`a411bf19-5574-4f5c-bafc-108f9f6261c6`；它没有当前 5E96 配置使用的 `_base_dbInfo` 和 `_Base_TblList`，且 `Base_WorkflowDefinition.status` 是 `int`，5E96 中为 `varchar`。固定参考的触发表选择按当前场景查询这两个模型；不能仅复制 5E96 配置或静默借用其授权上下文。修复须为 E0BB 建立自身正式配置、贯通目录和编辑身份，并先核定触发表来源、字段类型与完整编辑合同。
- **逻辑视图与字典正式元数据冲突。** BBA 的三个目录模型各有独立身份，`Base_DataViewList`、`Base_UserInfo`、`Base_AppSystemList` 分别为 `4e6b7094-9cfd-45cb-92ed-e81f3e4385b3`、`13713a83-e2e6-43f5-86c9-eeb160fcadc8`、`19bd979b-2620-46c3-af19-029153806791`；即使解除现有固定 EB72 身份检查，还须处理 BBA 自身的模型定义。BBA 和 CB52 的 `Base_AppSystemList` 均有两条非输出 `isWeChat` 字段记录，名称和类型相同，但正式描述分别为“是否微信小程序”和“是否为微信小程序”；BBA 字段 ID 为 `18B887DF436280ACEE9670BA11190A35`、`31BDB7AD561E5480FAB3EE6CEDC121C4`，CB52 为 `5AC6922E956E1DB751E3AFC7A4D3FE16`、`994DA1B4AF971F26936C03383B9C31A9`。现有 `DataSpaceDesignApi.resolveFields` 对描述不同的重复正式字段明确报错，不应在业务页静默取第一条、删除字段或借其他空间的应用模型。须先核对字段引用及正式修复责任，再沿数据空间定义维护链处理；BBA 的目录、设计文件和发布链也须贯通本次场景身份。
- **其他首屏范围。** 表和视图两个正式节点分别装载后未见页面 alert；缓存、服务器、外部服务、数据空间、数据编码、JSON、Excel 和 PDF 八个已发布首屏的本次采样未见页面 alert，其中外部服务显示部分修改人未解析的既有提示。这里只检查打开后的首屏状态，没有逐页操作、写入回执或完整业务验收。一次带请求拦截的探针未能建立 iframe，属于工具失败而非八页产品结果；移除拦截后重测上述首屏。隔离 iframe 移除导致 SSE `ERR_ABORTED`，不计作产品错误。
- **主入口只读交互。** 对 EB72 逻辑视图和 EDB0 字典用真实鼠标查询无匹配值并重置：前者 16→0→16 行，后者当前页 20→0→20 行、重置后总数 368，未见页面 alert。选中已有目录行后，工作流“编辑定义”、逻辑视图“编辑视图”、字典“打开数据维护”均可打开并以关闭/取消退出；字典“方案设计”可打开，工作流“打开设计”提示布局文件不存在并提供创建入口。未修改字段或提交，不能以此代替写入、持久化或整页验收。首次离屏鼠标点击因 iframe 位于视口外超时，调整为可见临时 iframe 后才得到上述结果；清理 iframe 时终止的在途请求不作为业务失败。
- **逻辑视图设计的独立服务断链。** EB72 列表可选中现有目录项，设计页已按 `editorTarget` 的正式查询核对本次目标；对 `106F4CD483394270A668AA89C24756E4`、`1908DEAAA3004BF18CF412EFFAEF56C6`、`E9580F14168045B1A9139453476390A9` 三项只读打开，设计视图均显示 `[1003] 数据不存在`，基本信息/参数区仍能显示。对第一项显式重试时，仅观察实际 XHR 的非敏感属性：`POST /api/ViewData/GetView` 的 `viewId` 与路由目标一致、`X-FormKey` 为 EB72、`X-AppId` 为当前 AppWorks，服务回执 `Code=1003`、`Message=[1003] 数据不存在`。本地 Java 参考源码中 `getView` 对目录查询不到记录使用该错误，文件不存在另由文件服务报错；这仅是本地源码线索，不证明当前部署实现或根因。不能把 1003 当作文件不存在、空白设计或触发自动创建，更不能重放之前结果未知的 `SaveView`。此前 106F 在旧轮次获得“文件不存在”的观察不代表本次仍是相同服务状态。
- **参考版本。** `E:\r\sparkproject` 当前检出提交已变为 `85d8abcea80abe4097c353656b45aaa1409881fa`，与本轮固定参考 `1147b00ee53a1476d4ee715c61368b453a215192` 不同；后者提交对象仍可只读访问，本轮通过 `git show` 查固定版本，没有切换或修改参考仓。
- **流程监控候选纠正。** 实服 E328 场景正式模型包含 `Base_UserInfo`、`View_FlowObjList`、`Dict_state` 和 `WFOBJ_FLOW`；但固定参考的流程详情包含运行图、节点/连线步骤钻取和“流程强退”命令，不能将列表只读查询当作完整流程监控页面。后续须先核详情所需空间、权限、命令及真实回执，再整体迁移。
- **本轮边界。** 未修改 Java、未新增或启动 Node.js 服务；未主动执行业务新增、保存、删除或强退。上述三个已发布入口仍未修复，认证首屏成功不等于页面功能完整。

### 2026-11-11 AppWorks 缓存删除权限修复与后续缺口

- **实服只读发现。** 修复前的认证页面显示 8 个缓存分类，首类 2 行；当前页无匹配搜索为 0、清空恢复 2，分类切换后返回正常。首行删除确认可打开并取消，未观察到删除命令请求。原查询的缓存列表无正式主键，首行 `cacheKey` 可读，但 `DataView.deleteActionState` 为 `hidden`；旧页面仍启用删除，旧命令资源只检查键可读，存在权限断链。`cacheKey` 不能因此被伪造为正式主键。
- **修复范围。** 标准行按钮声明 `permAction: 'delete'`，页面直接回调也检查原 DataView 行的删除状态。`CacheDeleteCommandResource` 在暂存及实际派发前分别复核同一原行必须为 `enabled`；拒绝发生在派发前，保留可取消状态，不改变已派发、未知回执及禁止重发的处理。按本次实服查询状态应禁用删除，直到正式查询提供可确认的行身份和删除授权；本轮不声称服务合同已修复。
- **回归与浏览器夹具。** 应用及 `spark-lowcode-api` 类型检查、六个修改文件的定向 ESLint、`verify:arch`、`verify:page-thin` 和 `build:fe` 均通过；页面薄层门禁仍报告仓级 85 项待审诊断。缓存命令、读取适配、场景和页面共 4 文件 33 项通过。隔离 Edge 浏览器加载真实页面、标准组件和命令资源，以本地 DataSet 响应夹具验证两类分类切换、搜索/重置、无主键行按钮禁用及有授权测试行暂存后取消；零 API 请求、零删除派发。测试中的 `sourceId` 只是夹具身份，不是实服模型字段；未运行全仓测试。
- **实服复测仍待完成。** 先前认证浏览器会话失效，重新打开工具未取得可用页面；隔离浏览器访问真实缓存 URL 后被导向登录页。因此修复后的认证页面和实服删除没有复测，夹具不能充当实服授权或删除回执。没有执行真实缓存删除；须恢复认证后只读复测显示、分类、搜索与禁用状态，仍不得删除非独占缓存键。
- **BUG 管理待核合同。** 固定参考页包含列表搜索、分页、详情编辑、四类选项及保存；“处理时间”以 `HandleDate` 读入、编辑并随 changed 提交，参考场景测试只验证空间隔离，并未证明该字段可由服务持久化。实服 `5B54AEBD5BD1BBC72710D4022589A404` 有五个所需模型，但 `HandleDate` 不在正式 `Base_Bug_Info` 字段中；`CompletionDate`、`ExpectedCompletionDate`、`ZuiHouTime` 的正式语义分别是实际完成、预计完成和最后修改时间，不能自行替换。`FkType` 为 `int` 而字典 `val` 为 `varchar`，还须核实映射与真实保存合同；尚未实施 BUG 页面迁移。
- **逻辑视图补充对照。** 对同一正式应用、场景和目标 `viewId` 的 `GetView`，空请求体与 `{}` 请求体均返回 `Code=1003`；不能将该结果认定为空设计或文件缺失，也不能从本地 Java 参考源码推定部署服务的根因。三个备用发布入口仍按上一节登记为未修复。
- **工作边界。** 本轮未修改后端 Java、未新增或启动 Node.js 服务，未对实服执行业务新增、保存或删除。

### 应用数据库关联续查与烟测断点

- **参考业务。** 固定参考的独立页 `features/application/application-context/ui/application-database-relations-page.vue` 接收应用 `sysid`，按应用及 `type=database` 查询关联，再按 `conid` 查询数据库；选择候选时调用 `db_relation_sel`，输入为 `conidsArray`、`database` 和 `sysid`。选择后新增 `Base_AppAndSource_Relation`，写入 `conid/type/sysid/conName/cnName/isRef=1`；删除使用关系 `rowid`，默认库 `isRef=0` 不可删除，取消选择不写入。参考读取关联及数据库的上限各为 1000，不能据此认定已读取全部数据。
- **本仓差距与下一步。** 应用管理 0C70 当前的关系 `default` 视图只加载 `isRef=0` 的默认库，数据库视图只投影 `Id/Name`，不能冒充全部关联或完整候选；独立导航节点 93DF 属于另一正式场景。历史只读证据在 93DF 记录了 `_base_dbInfo` 和 `db_relation_show/sel`，其中 `db_relation_sel` 仅证明当时查询成功，返回字段未形成可用于选择的证据；不据此断言关系模型不存在或借用 0C70 的查询权限。续做时先核对两场景各自的正式模型身份、候选 `Id/Name/Remark` 输出、关系写入字段及当次权限，再以各自正式 DataView 实现查询、选择、取消、新增和非默认关联删除，并分别验证真实回执和精确回读；两入口复用领域规则，不新建页面侧保存通道。
- **本轮验证范围。** `pnpm exec vitest run tests\runtime\application\application-manager\application-manager-page.test.ts` 通过 43 项，属于夹具测试，不是实服写入验收。可控制的共享标签刷新登录页后，标题、账号、密码和登录按钮可见，未观察到页面异常或请求失败；这只证明公开登录入口可加载。用户共享的应用列表标签在浏览器工具中返回“页面不存在”，不证明用户当前页面退出或登录态失效；另一个共享标签仍未登录，故本轮未验证认证页面或执行写入。
- **状态。** 本轮未修改业务代码、后端 Java，也未新增 Node.js 服务；应用管理完整迁移和认证实服烟测仍开放。固定参考列表只提供关键词筛选，`AppType` 是状态显示，前文“状态筛选”属于当时记录误述。

### 字典设计页条目按需读取

- **迁移语义。** 固定参考 `1147b00ee53a1476d4ee715c61368b453a215192` 的字典设计入口只读取当前定义；本仓设计页普通打开不需要读取完整字典条目。数据维护页仍完整读取条目，新建身份检查及编码类型变更校验仍须读取准确目标下的完整条目。
- **实现。** `DictionaryWorkspace` 使用显式 `design` / `data` 用途；设计打开只读定义，数据页保持定义与条目读取。变更 `dictionaryType` 时通过同一条目 DataView 按需查询并校验完整性，失败时不提交并保留编辑草稿。字典设计页补回固定参考中的键/值显示语义提示。未改 Java、未新增 Node.js 服务，未触碰实服字典数据。
- **验证。** `pnpm run typecheck` 通过；改动文件 ESLint `--max-warnings=0` 通过；字典 workspace 2 个测试文件 100 项通过；页面 workflow 36 项通过（含参考提示和设计页不查询条目的断言）；`pnpm run verify:ai-codegen` 检查 1739 个文件通过。测试为本地夹具验证，不等同于实服验收。
- **实服与剩余范围。** 浏览器会话停在登录表单，未使用账号凭据，未对实服执行写入；因此没有宣称字典真实页面烟测通过。整个平台元数据迁移仍未完成，后续继续依唯一台账推进并分别验证真实查询、保存回执、精确回读及重开消费。

### 元数据平台进入与数据空间目录应用范围

- **断链。** 含孤儿蓝图行（父节点不在本次结果内）的应用进入时报“蓝图 DataView 父节点闭包缺失”，00BE、D99 均受影响。`blueprint-workspace-dataview.ts` 改为读取侧把孤儿行作为顶层节点呈现；结构写入仍要求父链闭包，不在前端猜测重挂或删除存量孤儿记录。
- **D99 只读烟测。** 以“元数据管理”（D99A1DCE…）进入后逐项打开：数据库管理三页、外部服务、半结构化三页、结构化配置四页、应用系统、人力资源三页、缓存管理均有真实数据或合法空态；表和视图读取较慢（约10—20秒）。SPARK 工具中的工作流设计仍为台账既定的 `[1003] 文件夹路径不存在`（目录未经正式资源生命周期建立，不折算为空，见前文决定），开发工作台“仓内蓝图尚未接入该资源”保留为差距。
- **数据空间目录“未解析应用”。** 目录跨应用列出 `Base_DataSet`（约1530行），但应用选项原绑定 90A 场景的 `Base_AppSystemList@catalogApps`，在当前应用请求范围（`X-AppId`）下只返回本应用，致多数行显示“未解析应用”。改为由 `loadLowcodeApplicationCatalog` 装配租户应用目录 DataSet 提供 `catalogApps`，与目录同范围；两个 DataSet 登记在同一页面 PageRuntime，装配失败时一并释放。90A pagedata 中不再使用的 `catalogApps` 视图删除。实服复验：目录首页 0 处“未解析应用”，所属应用过滤列出 67 个应用。
- **删除旧入口。** `config/pages/data-platform/data-space-catalog/{rule.json,script.js,style.css}` 只有 pagedata 在 `config/applications/appworks.json` 登记，脚本未被打包也无运行消费者，原 URL 由 `data-set-list-page.vue` 承接；按前文“旧表达与重复入口清单”删除这三份及其专用测试 `tests/runtime/page/design/data-space-four-file.test.ts`，共用 pagedata 保留。
- **验证。** `pnpm run typecheck`、改动文件 ESLint、目录与蓝图 DataView 测试 89 项、`verify:ai-codegen`/`verify:docs`/`verify:page-thin` 均通过。未改 Java、未新增 Node.js 服务、未执行实服写入。
- **SPARK 工具演示页删除。** `/demo/template-dsl`（仅说明文字的占位页）与 `/capability-demo`（本地模拟能力数据、引用 `/api/test`、`/api/demo` 的演示页）不承接任何参考仓业务，删除源文件、`vue-pages.json` 登记及生成的 ClassModel 产物，重生成消费者台账。`tests/auth-nav/` 下两份测试的全部用例已由 `tests/runtime/auth-nav/navigation/` 同名测试覆盖，作为重复旧副本删除。`/dashboard` 仍是默认首页回退目标，暂保留。验证：typecheck、导航与路由测试 133 项、`verify:lowcode-contracts`、`verify:class-model`、`verify:docs` 通过。
- **仪表盘与组件演示页删除。** `/dashboard`（硬编码“用户总数1,234/今日收入¥12,345”的假统计）、`/demo/custom-r-table`、`/demo/r-form-compare` 无业务消费者，随 `src/views/app/demo/` 整目录删除。无业务页面的应用改为落地 SPARK 工具中的“开发工作台”项（`runtimeLanding`，带系统页导航身份，避免裸 `/dev` 出现“缺少当前导航身份”）；`nav-access` 无导航树时的回退也改为 `/dev`。
- **字段选项视图同步观察回归。** `useFieldOptions` 前一提交以 `flush:'sync'` 观察选项视图，DataSet 增删表时在仍挂载的旧字段内同步解析已删除视图，`DATA_VIEW_MISSING` 抛进调用方，致开发工作台切换节点后导航目标资源装配失败（`dev-state-page-file-closed-loop` 用例在 HEAD 即失败）。改为仅修剪选项消费者观察且按默认 pre 时机，父组件先卸载旧字段。验证：auth-nav/app/spark-app/spark-component/ui 相关 4000余项、typecheck、ESLint、`verify:page-thin`/`verify:ai-codegen` 通过；实服开发工作台以导航身份进入正常。
### 2026-11-11 系统运维迁移：BUG管理

- **迁移落点。** 参考 `features/system/bug-manage/ui/bug-manage-page.vue` 按原路径恢复到 `src/views/features/system/bug-manage/ui/`，场景 `5B54AEBD5BD1BBC72710D4022589A404` 以 `config/pages/system/bug-manage/pagedata.json` 绑定实服五个正式模型（`Base_Bug_Info` 分页15，`Base_AppSystemList`、`FkType_Zd`、`bug_State`、`Base_UserInfo` 为选项视图），并登记 `appworks.json`、`publishedNodeIds`、`vue-pages.json`。列表、按简述查询、分页、详情编辑均走同一 PageRuntime 的 DataView 及 `useDataViewRecordEditing`；未建页面草稿或第二保存通道。
- **公共收敛。** 单数据空间功能页生命周期由 `tenant-governance/runtime` 迁为 `src/views/features/shared/runtime/use-feature-page-runtime.ts`（`useFeaturePageRuntime`），新增 `optionModels` 与主视图同批读取选项视图；四个既有页面同步改名。内置场景名改为单一 `as const` 列表；导航测试的发布数量从源配置派生，后续页面登记不再改硬编码计数。
- **组件缺陷修复。** 实服 `FkType` 为 int、字典 `val` 为字符串，`FieldRadio` 严格比较导致详情中反馈类型未选中。标准组件改为按字符串身份选中，原值为数值时写回保持数值；新增单测覆盖。
- **已登记差距。** 参考“处理时间” `HandleDate` 不在正式模型中，未以其他日期字段替代，页面不提供该项。存量 `CompleteUserID` 部分保存的是姓名而非用户 `ID`，该类记录处理人下拉显示原值；保存时由所选用户行同步 `CompleteUserName`。租户仅可见 1 条 `Base_AppSystemList`，其余记录的系统名称显示原 ID，属数据可见范围而非页面错误。
- **验证。** `pnpm run typecheck`、改动文件 ESLint、导航/注册/数据空间/组织/缓存/字段相关 vitest、`generate:class-model-surface`、`verify:lowcode-contracts`、`verify:class-model`、`verify:docs`、`verify:page-thin`、`verify:ai-codegen` 通过。认证实服只读烟测：菜单出现“BUG管理”，列表 312 条、按“合同”查询 13 条，详情对话框的简述、表单路径、反馈类型与状态正确回显，取消后关闭；未执行实服保存（共享环境无独占记录），保存回执与精确回读仍待独占测试记录验收。未改 Java，未新增 Node.js 服务。

### 2026-11-11 系统运维迁移：数据恢复

- **迁移落点。** 参考 `features/system/data-recovery/ui/data-recovery-page.vue` 按原路径恢复，场景 `70D5D8FACCC201A822F64B16A441BE8F` 以 `config/pages/system/data-recovery/pagedata.json` 绑定八个正式模型；应用→数据库→数据表→字段→软删除/恢复记录全部由显式查询级联连接，不手传数组。动态列由 `Base_TblField` 行生成标准 `r-text` 子组件；左侧两个 `FieldSelect` 以 record 模式移动选项视图当前行。
- **公共能力。** `FieldSelect` record 模式选中后同步 `setCurrentRow`，下游级联按当前行取值。新增 `DataRecoveryPageReadAdapter`（`modelAdapters` 与缓存适配器合并为同一内层映射）：接口忽略请求体 PageParam，以来源入参 `pageParam` 分页并保留回执总数；参考请求同样发送 `Filter: null`，由视图 `queryContext` 声明。`nextPageAvailable` 改为可选。
- **断链修复。** `GetData` 把资源自身 AjaxResult 包在 `Result.data` 中；内层 `Code 1004`（表无默认字段）曾被当作缺总数的空结果，报“分页缺少后端总数”。`decodeEnvelope` 现同时校验内层业务码并抛原消息，新增回归用例。
- **已登记差距。** 原数据主键取唯一存在的 `rowid`/`id`；正式字段元数据未标识来源主键，两者都缺或并存时阻止恢复并提示。“全部数据”对未授权表由后端返回 500 权限不足，由表格显示原因，不在前端绕过。恢复记录的表名称、操作人显示原 ID（`Base_UserInfo` 未作为选项视图装配）。
- **验证。** typecheck、改动文件 ESLint、lowcode-api/组件/运行时 vitest、`generate:class-model-surface`、`generate:lowcode-contracts`、`verify:lowcode-contracts`/`class-model`/`docs`/`page-thin`/`ai-codegen` 通过。实服烟测：应用、数据库、232 张表分页、动态列头；`Base_SysOperate_Log` 显示后端 1004 原因；`Base_PW_EditInfo` 待恢复 2 条，恢复后变 1 条并在已恢复页出现记录（回执 `mapListAdd`），撤销恢复（`status=1`，回执 `mapListEdit`）后已恢复为空、待恢复回到 2 条。未改 Java，未新增 Node.js 服务。

### 2026-11-11 系统运维迁移：流程监控

- **迁移落点。** 参考 `features/system/flow-monitor/ui/flow-monitor-page.vue` 按原路径恢复，场景 `E328FBBF518141973C575D612CD75151` 以 `config/pages/system/flow-monitor/pagedata.json` 绑定 `View_FlowObjList`（分页15）及 `Dict_state`、`Base_UserInfo` 选项视图；“办理信息”为 pagedata 本地计算列（`UserNameList`，否则按 `status` 显示“流程结束。/当前办理人员：无”）。按应用、标题、状态查询、重置与分页均经 DataView。“详情”依赖流程运行明细，留在 `mig-flow` 包接入。
- **断链修复：导航页面判定。** 流程监控蓝图记录 `conType` 为 `Model` 但携带 `vue:` 导航地址，原投影只给 `Navitem` 赋 URL，菜单进入落回服务器管理。系统导航投影与菜单过滤改为按 `NavigationUrl` 判定页面，不再按节点类别。
- **断链修复：系统行键。** 服务端把未起别名的 `ROWID` 输出为小写 `rowid`（`row_id AS rowid`），正式字段却以 `ROWID` 作 canonicalName，凡 `valueField: "ROWID"` 的用户选项均匹配不到行，创建人显示原 ID。`DataSpaceDesignApi.formalField` 对未起别名的 ROWID 统一以实际输出名 `rowid` 消费；七份 pagedata、数据空间目录及两页面同步改用 `rowid`，删除目录对 `ROWID`/`rowid` 双键的并存判断。
- **已登记差距。** 不在当前租户 `Base_UserInfo` 的创建人（如 U00005、U00028、U00795）显示原 ID，与参考回退一致。
- **验证。** typecheck、改动文件 ESLint、导航/注册/数据空间/字典/结构化配置/半结构化/外部服务 vitest（并发负载下的超时用例单独复跑通过）、生成器与 `verify:*` 门禁通过。实服烟测：菜单出现“流程监控”，列表 255 条、状态筛选 35 条、重置与分页正常，创建人显示用户名；字典、逻辑视图、JSON、Excel 导入、数据库三页回归无异常。未改 Java，未新增 Node.js 服务。

### 2026-11-11 应用管理迁移：关联数据库与导航宿主管理

- **迁移落点。** 参考关联数据库对话框恢复为 `features/application/application-context/ui/application-database-relations-page.vue`（场景 `93DF05182084B1F0E8DA7283E83BBE0C`，`config/pages/application/database-relations/pagedata.json`）：`_base_dbInfo` 主视图、`Base_AppAndSource_Relation` 按 `sysid`/`type=database` 过滤，候选 `db_relation_sel` 为逻辑视图。参考 `features/application/data-menu/ui/` 按原路径恢复导航宿主列表与编辑对话框（场景 `2CA968B3513084BA2537BB0C85AE945E`）；数据空间、资源、字段三级选项由 `Base_DataSet`/`Base_DataModel`/`Base_DataModel_Field` 视图按调用输入查询，行操作“设计”在对话框内打开仓内数据空间设计页。两页均登记 `appworks.json`、`publishedNodeIds`、`vue-pages.json`。应用系统列表行操作“关联数据库”改为带当前导航身份进入该页，目标应用以 `sysid` 调用参数传入。
- **断链修复。** 逻辑视图 `db_relation_sel` 的来源入参 `sysid` 在正式字段中无取值函数，mapped 模式报 `SPARK_SOURCE_INPUT 缺少取值配置`；该视图改为 `sourceInputMode: direct`，由 `queryContext` 按来源参数名完整提供 `conidsArray`/`database`/`sysid`。
- **已登记差距。** 导航宿主节点 `IsShowAtNav=0`，实服 `GetNavigationMenus` 不返回 2CA9，页面无授权导航身份而按设计拒绝装配（“缺少正式导航身份或数据空间绑定”）；须由菜单授权开放后方可进入，不在前端绕过。数据空间选择以可筛选 `FieldSelect` 代替参考分页选择对话框；“配置”入口（数据权限页）随权限专题暂缓。
- **验证。** typecheck、改动文件 ESLint、导航/应用资源 vitest、`verify:page-thin`/`docs`/`lowcode-contracts`/`ai-codegen` 通过。实服烟测：关联数据库列表显示 QYVirtualPlat 及服务器信息；应用列表“关联数据库”进入正确；添加对话框列出候选库，选择 PX 后“关联成功”并显示为已引用，删除确认后“删除成功”恢复原状。未改 Java，未新增 Node.js 服务。

### 2026-11-11 结构化配置迁移：维度设计（维度中心）

- **迁移落点。** 参考 `features/data-platform/structured-config/dimension-definition/ui/` 维度中心恢复为 `dimension-design-page.vue`（场景 `88A4D51B01702C3856F4632E234BF34B`，`config/pages/structured-config/dimension-design/pagedata.json`），十个 `Bil_Dimension_*` 正式模型各有 `default` 及按调用输入过滤的命名视图（锚点按事件、映射按锚点/维度、规则子表按规则、结果按维度编码、字典项按类型、规则/事件按分类）。六个页签：来源锚点→映射明细、事件合同→蓝图锚点、规则治理（规则、条件、结果增删改）、维度定义、字典类型→字典项、业务分类。所有编辑经统一 `dimension-record-dialog.vue`（`RendererForm` + 标准字段 + `useDataViewRecordEditing`），字段清单与单记录校验在 `dimension-field-spec.ts`。
- **断链修复。** 运行时要求每个模型声明 `views.default`，补齐映射、条件、结果、字典项默认视图。状态/标志列的正式类型分两类：维度定义、来源锚点为 0/1 数值，规则、规则模板、结果、字典类型、业务分类为布尔；布尔字段改用 `FieldSwitch`，只读列以双类型显示选项呈现，启用判断统一经 `enabled()`。规则结果 `dim_category` 为非空列，参考同样必填，已设为必填。删除守卫移至确认框之前，被引用时直接提示原因。
- **当时已登记差距。** 参考的映射数、事件锚点数需后端聚合，改为点选后经明细视图查看。仓内无蓝图“打开节点”跳转器，该入口未恢复。仓内删除为物理删除，不加软删除过滤（`lingma_sys_is_delete=1` 实服 0 条）。当时规则与条件/结果分记录保存，新规则先存为停用并补结果后再启用；这些旧入口已由文末“全量迁移继续：维度规则整组编辑”替代，规则删除仍按“子表→规则”分阶段提交且不假设原子。
- **验证。** typecheck、改动文件 ESLint、导航 vitest、`verify:page-thin`/`docs`/`lowcode-contracts`/`ai-codegen` 通过。实服烟测：六个页签分别加载 5/18/51/4/16/4 条；业务分类新增、编辑、删除经刷新回读确认；新增停用规则（业务分类随事件同步）、新增结果与条件，启用被“须先登记已启用来源锚点”拦截，删除规则后同编码维度定义可新增并删除（子表已清）；被映射引用的维度与被规则引用的分类删除被拦截；关键字检索 51→8。未改 Java，未新增 Node.js 服务。

### 2026-11-11 文件数据管理迁移：文件管理

- **迁移落点。** 参考 `FileDataManager/FileManager/index.vue` 按原路径恢复为 `src/views/FileDataManager/FileManager/index.vue`（导航 `EDF7DE3E5723E127F98B2A119BE81BF9`，父模块 `9EFFD97B4156A0D81C5CEAFFCC75381E`，场景 `23F469CC96AC4B73BA5AE593C0002BD4`，`config/pages/semi-structured/file-manager/pagedata.json`）。新增文件资源 `semi-structured:file-data`（`FileDataResource`），以 `filedata` 根目录作为 `FileDataCatalog` 的 DataView：列表经 `/api/File/list`，新增行携带原 File 经 `UploadFile` 上传后以 `DownFile` 核原字节并回列确认，删除经 `RemoveFile` 后回列；上传、删除成功后刷新原视图。`uploadBinaryVersion` 扩展 filedata 区（ACK 前缀 `/<tenant-id>/`）。
- **断链修复。** 导航节点 `conid` 为空：系统导航校验允许空 `conid`，由 `vue-pages.json` 的 `dataSpaceId` 提供场景，两者皆缺时报 `BUILTIN_NAVIGATION_DATA_SPACE_MISSING`。参考路径保留 `index.vue` 后，组件扫描把两个 `index.vue` 生成同名导入，`virtual:spark-components` 报 “Identifier 'index' has already been declared”；`src/views/**/index.vue` 页面入口由 `vue-page-registry` 按路径懒加载，已从组件扫描排除。应用管理页测试仍断言“关联数据库”禁用，与已恢复的入口不符，已更正。
- **已登记差距。** 参考调用 `infra.file-manager`（`/infra/file/page`），实服返回 “No static resource”，改用既有 `/api/File` 合同；列表接口不返回大小，“大小”列未恢复。`RendererTable` 无空状态文案属性，“暂无文件，请点击上传”未恢复。
- **验证。** typecheck、改动文件 ESLint、`FileDataResource`/上传/导航/配置 vitest、`verify:page-thin`/`docs`/`lowcode-contracts`/`ai-codegen` 通过。实服烟测：菜单出现“文件数据管理→文件管理”，列表 19 条分页 15；上传 `smoke-fm-*.txt` 得 ACK `/NewApp/…`、字节核验通过并出现在列表；文件名筛选 1 条，确认删除后 `RemoveFile` 成功、列表为空。未改 Java，未新增 Node.js 服务。

### 2026-11-11 集成迁移：业务报表管理

- **迁移落点。** 参考 `features/integration/report/ui/` 按原路径恢复为 `report-management-page.vue` 及新增/历史版本/模型三个对话框。导航 `FB291E325272007AEED8921C28B93CFD` 同时作为场景，配置在 `config/pages/integration/report-management/pagedata.json`。涉及模型：`Base_ReportInfo` 列表（分页 10）、`Base_Report`（`default` 选项；`byReport` 按调用输入 `reportId` 过滤）、`Base_AppSystemList`、`Base_UserInfo`、`Base_DataSet`（`default` 选项；`picker` 分页选择）及 `功能导航状态字典`。新增报表时，报表与首个版本（`Version='0'`、`State='1'`）在同一次 `saveChanges` 中提交；启动版本时，切换各版本状态与报表 `version_id`/`version_dataid` 也在同一次提交中完成；绑定模型同时更新报表与启用版本的 `DataFormID`。单记录编辑对话框从维度中心抽出为共用的 `src/views/features/shared/record/feature-record-dialog.vue`，并增加 `radio` 字段类型，维度中心同步改用（原 `dimension-record-dialog.vue` 已移除）。
- **断链修复。**
  - 查询页大小上限为 1000，`Base_DataSet` 选项视图（共 1537 条）改为 `allPages` + `pageSize: 1000`。
  - `Base_UserInfo` 的 `rowid` 才是 `U00xxx` 用户身份，两处“创建人”都改按 `rowid` 显示，合并为一个视图。
  - `Base_Report` 的 `State`/`isMerg`/`isDashboards` 在模型中声明为 varchar：前端写入 `'1'`/`'0'` 字符串，读取时兼容数值。
  - 共用对话框传入空数组 `optionLabelFields` 时，下拉与单选字段不渲染；现在只在声明了标签字段时才传。
  - 参考的版本列表未按报表过滤，新建版本也未写 `RptID`，已更正。
  - 参考删除报表会遗留版本记录，现改为与其全部版本在同一次提交中删除。
- **已登记差距。** 报表设计/预览依赖 `@spark-template/report-ui` 的 ReportHost 引擎，导航 `DEB19A7882B6B91C816FBA700641AB2C` 的 URL 为空，未恢复。模板 `.docx` 上传未恢复：固定参考将入口放在合并报表的列表行，而非版本弹窗，以当前版本 ID 命名 `designfile/Report/<versionId>.docx`，请求覆盖和跨企业路径；实服定位、覆盖、回读、未知结果及运行消费合同尚未核实，不能简单复用 Excel 的不覆盖上传。`Base_AppSystemList` 按当前用户范围只返回 1 个应用，其他应用的 `modid` 显示原值；部分 `version_dataid` 指向已不存在的模型，也显示原值。
- **验证。** 已通过：typecheck、改动文件 ESLint、配置/导航 vitest（82），以及 `verify:page-thin`/`docs`/`lowcode-contracts`/`ai-codegen`。实服烟测：
  - 列表 30 条，应用、创建人、版本、模型、状态均按选项显示。
  - 新增报表时后端回填创建时间与创建人；合并报表与看板互斥。
  - 编辑可修改名称与使用状态（单选）。
  - 新增版本 `v2烟测` 并启动后，列表显示该版本；删除启用中的版本被拦截。
  - 绑定模型后列表显示模型名。
  - 删除报表后，`Base_Report` 由 37 条回到 35 条。
  - 维度中心编辑对话框复测正常。
  - 后续隔离只读复测：列表当前页 10 行均有编辑、删除、历史版本、模型入口，无设计、上传模板和预览入口；首行历史版本加载后可见新增和启动入口。监听到 13 次 `GetData` 与一次离线消息拉取 POST，未执行写操作或报表消费。
  - 未改 Java，未新增 Node.js 服务。

### 2026-11-11 对照验收：数据编码与逻辑视图

- **编码目录。** 对照参考仓 `1147b00`：参考页有按行删除，本仓尚无删除入口；参考删除仅证明主记录删除，分段、流水、父编码与下游引用的完整性及未知回执仍待核实，不能照搬。实服当前账号仅可见 `DataSchemaManage` 应用，该应用编码目录正式查询业务码 200、0 条；名称筛选和重置有效，选行、分页及已有方案设计无法凭空结果验收。
- **引用回显修复。** 参考业务表选择器重新打开时回显已存表和主键。本仓按编码草稿中正式表 ID 查询共享来源空间的 `storedObject` 视图及字段级联，不猜测未保存的应用、数据库或显示字段；分类引用另恢复文本字段和过滤字段。缺失、不可读、归属不符、重名或异步目标变化时明确报错并保留原值；未修改直接确认不重写原表名或分类说明。共享视图由 `excelStoredObject` 改名为 `storedObject`，Excel 消费者及回归测试同步切换。
- **布局修复。** 原生表单默认 24 列导致编码目录应用选择器宽度为 0，且表格最小宽度使网格溢出；编码目录、业务表选择器、日期和父编码弹窗显式设置表单列数，目录网格允许收缩。
- **实服复测边界。** 1024×768 隔离浏览器页中目录应用选择器宽约 131px、引用字段选择器宽约 828px；新增本地草稿，选择正式 `Base_CodeNodeDesign` 表和 `rowid` 主键后重开，表与主键正确回显，未保存的显示字段不被推测；切到浏览来源并取消后再次打开仍保留草稿，最后放弃并关闭。首次从选择应用到放弃监听的 26 次 POST 均为 `/api/DataOperation/GetData` 查询；最终代码从页面导航开始再次复测，监听到 34 次 `GetData` 与一次离线消息拉取 POST。未执行保存，因此不证明真实持久化、保存后重开或其他请求方法的服务端副作用。日期与父编码弹窗仅作组件测试。命名隔离测试页均已关闭，原用户页未主动关闭或操作；开发服务器 HMR 曾自动重载该页，不能确认其此前草稿状态。
- **逻辑视图。** 独立实例打开 `sysSel` 时 `/api/ViewData/GetView` 返回 HTTP 200、业务码 1003“数据不存在”；这是服务返回的明确错误，原因未定，不视为空设计。`db_relation_show` 只读打开成功，可见基本信息、两个参数和设计表字段；未做写入、持久化或重开验收。
- **验证。** 修改前及当前 `pnpm run typecheck` 通过；改动的 TS/Vue 文件 ESLint 通过；编码与 Excel 共享来源的 8 个 Vitest 文件共 168 项通过，覆盖回显、取消、权限掩码、失效引用、跨应用和迟到响应。架构门禁要求新增恢复函数改用具名参数后，相关 3 个文件 62 项测试、typecheck、ESLint 和 `verify:ai-codegen` 再次通过。`verify:pages-config`、`verify:lowcode-contracts`、`verify:page-thin` 和 `verify:docs` 通过；page-thin 仍列出 85 条既有待审诊断。整个平台及编码整页功能验收仍未完成。
- **编码删除依赖续查。** 固定参考 `AppWorksCodeDesignCatalog.remove` 先按应用和 ID 查询，随后只删除 `Base_CodeDesign` 主记录；这不能证明删除完整。分段由 `Base_CodeNodeDesign.CodeDesignID` 关联，其他编码的规则 JSON 可通过 `RefCodeId` 引用父编码；`Base_CodeSerialPerform` 按 `CodeDesignID` 关联，而历史只读证据 `evidence/data-chain-smoke/2026-11-02-code-initialization-identity-audit.json` 中部分流水的 `NodeDesignId` 为空，不能只按节点 ID 清理或猜测补归属。历史正式来源预检 `artifacts/data-chain-smoke/workflow-code-allocation-source-preflight.json` 还显示 `Base_CodeAndBusInfo.CodeDesignId`、`BusRowid`、`UesCode` 表达领码使用记录，但当前编码设计配置未接入该模型，查询权限、删除语义、服务级级联及下游引用完整性尚未证实。分类和顺序号规则为共享配置，不能随单个编码自动删除。真实新增/删除烟测须先证明测试对象和所有相关记录可精确识别、独立回读与安全清理；未知结果不得自动重放。以上是源码与历史证据研读，尚未对删除功能做实服验收。

### 报表新增对照验收续项：原提交核验与关闭保护

- **发现与修复。** 新增涉及报表头及初始版本两条记录；原实现保存回执中断后仍可普通取消/关闭，可能丢弃原提交的本地核验上下文。新增窗现固定本次 PageRuntime、DataSet、视图、目标 ID 和查询上下文；只接管本窗原始失败对象及完整 ID 集合匹配的未知提交，锁定字段和普通关闭，沿原 DataSet 保存入口核验，不自动重发。按逐视图新增回执和剩余变更确认完成；新增已确认但权限尚待回读时只恢复权限，已确认一条时保留回执并由用户显式保存剩余记录，原批次明确未生效后才允许显式重试。
- **放弃不是回滚。** 用户须再次确认才能放弃原核验，随后仅丢弃本窗本地新增，返回目录保留原报表及版本 ID 和“服务端可能已部分或全部生效”的警告。确认期间身份变化、后来编辑、来源不支持及确认框异常均明确报错，不能静默视作取消。放弃中途若核验状态已经改变则锁住本窗、保留草稿和原 ID，明确要求人工核对，禁止重新提交；不宣称原提交已撤销或仍可自动恢复。系统页脏状态及路由守卫保护新增草稿、在途操作、未知保存和待权限回读，初始化第二条记录后的关联失败清理两条本地新增。
- **夹具验证。** 使用真实 PageRuntime、DataSet/DataView、DataSpaceRuntimeApi 与内存后端，不写实服。两份报表测试共 22 项覆盖取消、回执中断、原批次未生效、部分生效、外部未知提交、逐记录回执、权限回读、身份切换、放弃确认/取消及中途失败；配置、导航与统一保存恢复的关联回归共 7 个文件 114 项通过。新增测试使用真实 Element Plus 确认框交互，避免用不符合正式返回类型的假确认值。typecheck、改动范围 ESLint、ai-codegen、page-thin、docs、pages-config、lowcode-contracts 与 diff 空白检查通过；page-thin 仍列出 85 条既有待审诊断。
- **本次实服烟测边界。** 原用户页未导航、刷新、关闭或操作其草稿；命名外的临时隔离浏览器页均已关闭。首次隔离探测因访问令牌过期且刷新请求被拦截而启动失败，不计功能通过。放行标准会话刷新后，报表目录进入、新增输入、取消、再新增为空及再次取消通过，页面无未处理异常；监听到 16 次 GetData、1 次会话刷新，1 次离线消息 POST 被拦截，其余非查询 POST 不放行。未执行业务保存，不证明本次异常路径的真实服务持久化或部分成功恢复；这些只由上述夹具证明。
- **尚未完成。** 版本启用、模型绑定和报表删除的多记录暂存、中途异常、部分成功与未知结果恢复仍须逐项对照验收。模板上传仍缺正式覆盖/跨企业路径/字节回读/未知结果及运行消费证据，报表设计与预览仍缺 ReportHost 引擎；编码删除依赖完整性仍未证实。上述均未核销，整页及整个平台验收未完成。本轮未修改后端 Java、未新增 Node.js 服务，Git 仍只有主仓工作路径。
- **提交前总门禁。** `pnpm run verify` 全部通过（完整 typecheck、根 ESLint、架构/依赖/页面配置/ClassModel/工作流/低代码合同等规则，内含 ClassModel 4 个测试文件 49 项通过）。既有 AI model 2 条 warning 与 page-thin 85 条待审诊断未冒充本次修复，也未放宽门禁或改基线。

### 2026-11-11 报表新增：保存结果未知时的恢复

- **缺陷与修复。** 用夹具（真实 PageRuntime/DataSet/DataView/DataSpaceRuntimeApi + 内存后端）复现：报表头与初始版本两条新增在服务端写入后回执中断，原弹窗仍可取消或关闭，可能丢失原提交捕获，再次新增会重复写入。修复后：
  - 本窗的未知提交会锁定字段，禁止取消和关闭。
  - 只能经原 DataSet 保存入口“核验原保存结果”，不自动重发。
  - 按每个视图的新增回执确认两条记录；已确认新增但权限待回读时只回读权限。
  - 来源证明原批次未生效后，才允许用户显式重新提交。
  - 不接管其他入口的未知提交。
  - 报表管理系统页对新增草稿、在途操作、未知保存和待回读权限，阻止关闭与路由切换。
- **显式放弃核验。** 本窗未知提交可经二次确认“放弃核验并返回”：只解除原捕获并丢弃本窗本地新增，不撤销服务端可能已生效的记录。返回目录后显示报表 ID 与版本 ID 的核对警告。以下情况均保留原捕获和草稿，且不重发：确认框取消/关闭、确认框异常、确认期间身份变化、后续另有编辑、来源不支持放弃。放弃中途失败且核验状态已部分改变时，锁定本窗并提示人工核对原 ID。
- **验证。** 报表两组测试共 22 项通过（含真实 Element Plus 确认框点击）。typecheck、改动文件 ESLint、`verify:ai-codegen`、`verify:page-thin`（仍为既有 85 条待审）、`verify:docs`、`verify:pages-config`、`verify:lowcode-contracts`、`git diff --check` 通过。
- **实服烟测受阻。** 当前浏览器会话的 access token 已过期，隔离页启动需要先 POST `/api/LoginAuthority/refresh`。刷新会轮换共享令牌，可能使用户原页失效，因此已拦截，本次未做实服界面烟测；上述异常路径只有夹具证据。版本启用、模型绑定和报表删除的中途失败及未知回执恢复仍未验收，模板上传与设计器仍阻塞。
### 2026-11-11 报表删除、版本启动与模型绑定的失败收敛

- **缺陷。** 删除报表（报表头+全部版本）、删除版本、启动版本（新旧版本状态+报表头）、绑定模型（报表头+启用版本）原先有三个问题：
  - 明确失败后只撤销编辑态，已应用的待提交修改残留，系统页持续为脏，后续刷新被拒绝。
  - 回执中断后仍可在原视图上叠加新的启动或删除，并把原批次的核验误报为新操作成功。
  - 删除确认框的任何异常都被当作取消。
- **修复。** 新增 `report-save.ts`，统一以下处理：
  - **提交前检查。** 存在未确认提交、在途保存或待处理修改时拒绝新操作。
  - **同批提交。** 经同一 DataSet 同批提交。
  - **明确失败。** 撤销本次本地修改并刷新服务端数据。
  - **结果未确认。** 保留原捕获；对话框可关闭，目录禁用新增、刷新和行操作，只提供“核验原保存结果”。核验只走原保存入口，不重发；来源证明未生效或部分失败时，撤销本地修改并刷新。
  - **删除确认框。** 只有 `cancel` 或 `close` 视为取消。
- **验证。** 夹具测试覆盖：
  - 删除回执中断后，核验原批次确认已删除，未重发；
  - 删除在写入前被拒绝后，撤销本地修改，再次删除成功；
  - 取消删除不提交；
  - 启动版本被拒绝时撤销两表修改；回执中断时拒绝叠加删除，关窗后核验确认新版本启用、旧版本停用；
  - 绑定模型被拒绝时撤销修改；回执中断时拒绝重复确定，关窗后核验确认两表写入。

  报表两组测试共 27 项通过。typecheck、ESLint、`verify:ai-codegen`、`verify:page-thin`、`verify:docs`、`verify:pages-config`、`verify:lowcode-contracts`、`git diff --check` 也已通过。实服烟测仍受过期会话阻塞；后端 SaveData 是否单请求事务未经证实，所以部分失败只按回执撤销并刷新，不做补偿写入。

## 2026-11-08 治理页迁移入口核验：脱敏规则配置受模型身份阻塞

- **参考合同。** 参考 `1147b00` 的 `DesensitizationRuleConfig.ts` 用当前导航场景（节点 `3A45C53F29C2C005FF21AA06B2BCA133`）按 `metaName=Base_Desensitization_Rule` 查询、新增、修改、删除；分类与“是否全局匹配”来自同场景字典“脱敏分类”“脱敏全局替换”。保存前用正则、模板、示例原文生成“脱敏后样例”。
- **仓内已核实身份。** 3A45 场景字典模型：脱敏分类 `3406a885-ac20-4f53-bca1-9c1921717763`、脱敏全局替换 `fbc9a4d7-103b-4360-9ff9-a2202cf53f79`（`evidence/data-chain-smoke/2026-11-02-dictionary-runtime-full-audit.json`）。3A45 场景下 `Base_Desensitization_Rule` 的正式模型 ID 没有证据。
- **不能借用的绑定。** Excel 导入编辑场景 `0F93…` 的 `77915fa4…` 只输出 `rowid`、`name`，其余字段 `output:false`（`2026-11-05-excel-mapping-models-readonly.json`）；数据空间设计场景 `8D1A…p013` 只用于名称选项。两者都不能承接规则列表的完整读写，也不能伪造或猜测 3A45 的模型 ID。场景 `424875F1…` 只有 p001/p002 字典证据，同样不能推断 p000。
- **阻塞。** 装配器要求 `modelId` 与 `metaName` 在场景内唯一匹配。实服核验需要浏览器客户端与有效会话；本轮浏览器工具未连接，仓内也没有可用凭据，因此未建页面、未写占位 pagedata。治理（导航权限、角色、用户应用授权）、流程运行、企业注册等剩余页面同样需要先实服取得场景模型身份，之后按同一模式迁移。

## 全量迁移继续：维度规则整组编辑

- **范围纠偏。** 目标仍是完整迁移参考仓元数据平台并逐功能验收；脱敏规则的模型身份缺口只阻塞该页，不阻塞其他已有正式身份的业务包。路径存在不等于功能等价。
- **原差距与实现。** 旧维度中心把规则头、条件和结果拆成独立保存；现已按参考语义改为一处编辑整组，停用草稿也要求至少一条结果，引用中的结果不能删除。数据仍由各自正式 DataView 编辑并经 DataSet 指定范围提交；取消、明确失败、原批次未知结果核验、部分结果处理和精确回读分别处理，不宣称单次提交跨模型原子。
- **删除。** 按先条件和结果、后规则的顺序提交；未知阶段只核验原请求，后续阶段由用户显式继续。回读失败时可重试回读，不自动重发写入。
- **启用前置。** 以同模型的 `validationByEvent` 视图按事件查询正式输出，再核验可读的来源身份、来源类型、版本与有效期；缺失或不可读时显式阻止，不以模型显示名称代替模型 ID。该视图不在配置中预设尚未证实的字段，实际服务是否输出全部必需字段仍待实服核验。
- **标准组件与浏览器烟测。** 动态选项消费本视图编辑覆盖，独立查询结果保持隔离并继续执行字段权限；标准组件支持组合可读标题，脱敏字段不会泄漏，组合标题不得覆盖选项身份。规则结果按分类、编码和记录身份区分同编码项，不另建业务候选数组。浏览器中使用真实 PageRuntime、DataSpaceRuntimeApi 与内存服务夹具验证了必填、增结果、未保存结果选项、引用删除守卫和取消；另以浏览器数据视图夹具实际选择同编码结果，并验证未保存的结果编码修改会刷新选中标题。数字控件在标准组件层修复后，浏览器确认可编辑状态变化时无障碍属性同步为 `true → false → true`。
- **自动验证。** 维度、报表、选项、树与数字组件关联回归 19 文件、202 项通过；组合标题身份保护与透传补测 3 文件、45 项通过。共享字段表单对缺少选项视图或标题列表的组合标题明确报错，相关复验 6 文件、60 项通过。最终 typecheck、lint、文档、页面配置、目录、薄页面、AI 代码规则和低代码合同检查通过；薄页面检查保留既有 85 项待审诊断。ClassModel 已通过正式生成器刷新并确认新组件属性进入共享合同，其专项门禁及 4 文件、49 项测试通过。
- **证据边界。** 浏览器可访问本地前端，但当前页面未登录，尚无已认证工作台和实际服务烟测；上述浏览器结果是夹具烟测而非实服验收。正式来源锚点字段能否由实际服务完整输出仍待核实；全平台其余功能、该页参考功能逐项验收及治理权限专题均未完成。

## 全量迁移续验：维度工作区与未完成入口

- **已核源码。** 当前维度页入口同步查询来源锚点及另外五个工作区，任一无关查询失败都会阻止进入；三个只读主从明细由页面点击回调手工设置 `queryContext`，而场景 `viewCascades` 为空。回调使用同一个 `busy` 守卫，快速选择与失败后的显示身份是否一致须用实际 DataView 管线复现，不把源码推断当作已验证故障。
- **本轮范围。** 在现有维度页和场景配置内，将来源锚点→映射、事件→锚点、字典类型→条目的输入交给公共 DataView 查询级联；工作区按访问加载，规则工作区同时加载事件选项，显式刷新只刷新已访问视图。补真实 `PageRuntime`、`DataSpaceRuntimeApi` 夹具测试，覆盖切换、迟到响应、失败、空选择与各工作区加载；不改变规则子项保存或后端接口。修改前工作树干净，`pnpm run typecheck` 基线通过。
- **蓝图断链。** 固定参考中来源锚点的“打开节点”通过来源应用和节点身份进入蓝图数据空间阶段；本仓维度页尚无此入口。工作台已有项目打开、节点选择和数据空间阶段，但系统页身份、同项目 owner 租约及未保存草稿的跨实例处理尚需核实，不能仅加按钮或绕过正式导航。
- **其他包身份边界。** 业务流程模型原路径对应两个导航场景 `23D8B53174DB7195CC3AE82099BDD675`、`87F0EF6AD1B64D67FFE597E7E3285994`，对应场景下的流程模型正式身份尚无可复核证据，不跨场景借用。企业注册的 `Base_Enterprise_Info` 已有身份，但拒绝状态写值及审核通过后的独立初始化命令尚未证实；企业应用授权链继续按既定权限范围暂缓。
- **总体状态。** 缺登录态不能扩展成整个平台阻塞；蓝图入口、上述业务包、维度页参考功能对照与认证实服烟测仍开放，继续按全平台总体方案推进。
- **本轮验证。** 维度页面、规则编辑、规则删除及公共查询级联合计 6 文件、84 项通过，覆盖旧请求迟到成功/失败、选择清空、错误重试、受限字段及按需加载。最终 `pnpm run typecheck`、`pnpm run lint`、`pnpm run verify:rules` 通过；其中 ClassModel 现有回归 4 文件、49 项通过，薄页面仍保留既有 85 项待审诊断，不将其描述为零差距。
- **浏览器夹具烟测。** 隔离浏览器通过动态系统页宿主挂载真实页面、PageRuntime 与内存服务夹具，阻断该页真实 API 网络。实际点击六个工作区、来源甲/乙、事件和字典类型，确认首开只有来源请求，访问后再查询；明细失败可见并能重试，旧来源请求迟到失败不能覆盖新选择，清空选择隐藏明细。保存请求为零，挂载、运行实例及拦截已释放。这是新链路浏览器夹具证据，不是认证实服或旧版故障复现；实服登录态与完整参考功能验收仍未完成。
- **参考取证方式。** 参考工作目录当前不含原页面路径，固定提交 `1147b00ee53a1476d4ee715c61368b453a215192` 仍可读取；后续用 `git show` 读取该版本，不切换参考仓当前分支，不恢复或创建其他工作树。参考节点入口明确传入来源应用、节点以及 `blueprintTab=dataSpace`，本仓还须核实正式导航与既有项目工作区复用。
- **蓝图入口续查。** `config/navigation/appworks-system.json` 的“项目蓝图”仍指向参考原路径 `application-function-page`，现有 `DevSystem` 仅登记 `/dev`；不能把后者当作原业务页已迁移。`DevSystem.vue` 的挂载只调用 `state.initialize()`，该函数恢复持久化页面选择，没有消费来源节点及目标阶段；`BlueprintWorkspace.vue` 初始阶段仍是 `basic`。`useDevState.ts` 的 `loadBlueprintWorkspaceDataView()` 对仍有活动持有者的同项目 owner 明确拒绝，新建第二宿主会撞租约，不能通过绕过校验接入。下一批须在原页面归属下处理正式导航、准确选中节点/数据空间阶段及已有 owner 的复用/脏态，而不是给维度页加一个指向 `/dev` 的假闭环。
- **提交检查点。** 维度工作区批次已提交并推送 `783e9d61040f9d327eb638537a85d928de75f9e7`，独立 `git ls-remote` 确认远端分支与本地 HEAD 一致；推送后工作树干净，仍只有主仓一个 worktree。该检查点只核销本轮级联和工作区改动，不核销全平台功能迁移。

## 参考 AppWorks 全量接入：总体范围与当前蓝图断点

- **最新目标。** 用户明确要求将参考仓 `apps/appworks` 全部接入并与本仓整合，按参考功能逐项验收；元数据平台和项目蓝图只是其中的业务域。以下总体清单续写于本唯一台账，不另建并行总体计划。参考固定版本为 `E:\r\sparkproject` 提交 `1147b00ee53a1476d4ee715c61368b453a215192`；只读 `git show`/`git ls-tree`，不改 Java、不新增 Node 服务、不创建额外工作树。
- **盘点口径。** 固定版本 `apps/appworks/src` 有 316 个文件：`ui` 238、`data` 76、`runtime` 2；另有 154 个参考测试文件和 3 个应用根配置文件。`ui` 中有 116 个 Vue 文件，其中 45 个文件名以 `page.vue` 结尾；本仓对应业务相对路径已有 30 个、缺 15 个，30 个包含当前未提交蓝图页。该机械路径统计既不覆盖所有 `index.vue` 页面、宿主、共享组件和调用链，也不表示功能完成率；依赖、静态资源、运行时、接口及测试均须对照语义和本仓对应能力。
- **全量业务域。** 按参考目录覆盖应用目录、应用上下文、项目蓝图、应用管理、应用范围、导航宿主、企业注册及应用授权；数据空间、数据库、半结构化数据和结构化配置；治理配置；API 与报表；岗位、机构、人员选择、租户治理和用户；缺陷、缓存、数据恢复、流程监控与会话；流程加签、模型及运行。还须覆盖 `ui/app`、`ui/components`、`ui/composables`、`ui/config`、`ui/styles`、`ui/utils`、`ui/views`、`data`、`runtime`、资源及其真实消费者；如参考缺陷与本仓原则冲突，记录依据并按本仓正确语义整合，不照搬前端角色判断或第二套数据链。
- **执行与验收。** 先核对宿主身份及公共运行链，再按完整业务页梳理输入输出、依赖、前置、查询与权限、状态、取消、异常、保存回执、重开与下游消费；随后按参考 UI 与操作逐项实现、运行针对性及影响面测试、浏览器烟测并在本台账留证。存在同路径的页面也重新对照；非 `page.vue` 的业务入口和组件不能遗漏。数据统一走 PageRuntime/DataSet/DataView 与标准组件；不因多个来源的提交而假定跨来源事务。权限配置仍在总体范围内，但当前阶段不新增或扩展数据权限接线，既有守卫保持原行为，不能以“全部接入”宣称权限专题已完成。
- **初次发现（由下述续做分项替代）。** 蓝图原路径页面、注册及三组测试为中断后的未提交工作，`pnpm run typecheck` 与 3 文件 73 项测试曾通过，但测试主要使用 mock，未证实真实 PageRuntime、DataView、参考行为或认证实服结果。当时实现把宿主路由 `projectId` 当作被设计应用、强制要求 `nodeId`、没有向标准组件提供实际蓝图 PageRuntime；共享基本信息会自动保存，页面还直接触发全量保存。应用管理“项目管理”仍禁用，树当前全量加载而非参考懒加载，不能发布或视为功能完成。
- **身份与数据边界。** 参考普通入口根据唯一导航宿主关系传递所选应用；维度来源入口才追加节点和数据空间阶段，宿主值参数名称由正式关系配置决定。当前本仓场景装配及文件 gateway 校验执行应用与 `X-AppId` 一致，蓝图 DataView 按目标应用选择正式数据库视图或仓内只读文件视图。应在不放松守卫和现有 owner 独占/待确认回执规则的前提下，分别核实执行应用、被设计应用及真实 DataView/文件适配，禁止通过合成壳工具身份、另建 owner、自动保存或旁路请求绕过问题。
- **下一批。** 蓝图子方案已按上述发现修订；先移除未完成页面的合成壳工具暴露，再研究正式宿主关系、目标身份与页面运行实例，完成常规入口及节点深链、显式保存/取消、懒加载、真实绑定与跨身份测试后，才开放原正式导航并做浏览器烟测。其他业务域继续按总体目标推进；当前没有认证实服功能验收。
- **执行应用与被设计应用接入修正。** `useDevState` 的元数据目录及数据空间目录场景改由当前请求 `X-AppId` 对应的执行应用装配；所选项目仍通过同一 `BlueprintWorkspaceDataView` 的 `SysId` 过滤查询并提交，不切换执行应用、不放松文件 gateway。owner 保存执行应用身份，活动使用、迟到装配及释放后续接均核对令牌与执行应用；相同令牌不能借另一执行应用接管原草稿。导航宿主项目候选按相同原则装配，精确查询后再次核验原执行身份，失效不打开所选项目。
- **参考宿主参数合同修正。** 固定参考 `apps/appworks/src/ui/app/design-target.ts` 按正式宿主 `routeParameters.value/text` 读取和写入目标；参数名来自 `ValParamName/TextParamName`，不是固定的 `projectId`。本仓关系新增命令与候选绑定解析已移除该硬编码，并拒绝值/文案参数同名，原 DataView 行身份、字段读取和新增权限守卫保留。蓝图页面仍须接入该正式目标解析，不能把这项公共修正描述为页面已接通。
- **本轮验证。** 7 文件 169 项定向测试通过，包含真实 DataView 的跨目标查询/显式保存与精确回读、执行应用切换、原草稿的跨执行续接拒绝、迟到装配释放和候选精确核验失效；类型检查与 lint 通过，`verify:rules` 通过（含 ClassModel 4 文件 49 项；保留既有 85 项薄页面待审诊断）。构建最初发现中断草稿独自使用 SCSS 而本仓未配置 Sass；已把该局部样式转换为等价 CSS，不新增预处理依赖，随后 `pnpm run build` 通过，仍有产物分块大小提示。该草稿继续隐藏且未发布。
- **本轮浏览器边界。** 新开隔离页、阻断真实 API，以真实 SparkData/DataView 运行正式宿主关系暂存和候选绑定解析，确认 `sysid/sysname` 原参数及 `rowid/AppName` 候选映射保留、只暂存未保存，CSS 在浏览器加载成功；随后释放 DataSet、请求拦截和隔离页面内容。该证据不是完整蓝图 UI 或认证实服验收，未操作用户原页面或登录状态。
- **公共链检查点时未完成项（见下述原生页续做）。** 当时原业务页的正式宿主目标解析、无节点普通入口、节点深链、PageRuntime 绑定、显式保存/取消及懒加载仍须整合；仓内蓝图文件适配与动态应用数据库蓝图按目标来源分别核实。已有不完整页面和注册改动保留在工作区，不与本轮已验证的公共链修正混作交付；不存在“理论上不能接入”的结论，差距按同一全量目标继续消除。
- **公共链提交检查点。** 已提交并推送 `2562007fb82b9b4d87405d8f3a1a72677022437b`，远端分支 HEAD 与本地一致。该提交只含已验证的执行/目标分离、宿主参数合同及对应测试、台账；当时未将中断页面草稿混入交付，仍只有主仓一个 worktree。
- **蓝图原生页接入续做。** 草稿现已从已解析的正式导航 `route.meta.nodeId` 查询唯一宿主关系，按其 `ValParamName` 读取目标，再分别通过宿主候选与当前租户正式应用目录精确核验；元数据装配继续使用执行应用，不回退路由执行应用作为被设计目标。可选导航消歧标记存在时必须一致，普通入口不再强制 `nodeId`，显式节点深链按真实目标树核验。失效和迟到候选不会打开项目，预检运行实例在结束或失效后销毁。
- **原生页数据绑定及基本编辑。** 页面将既有独占 owner 的真实蓝图 PageRuntime 提供给标准组件；能力名称、功能编码与描述直接绑定原 DataView，不再复用自动保存表单。新增显式取消，保存有在途状态与防重，离页及同路由换节点时阻止未处理编辑；取消恢复查询基线，保存后沿原 owner 精确回读。本项不表示基本信息全部参考字段已经恢复。
- **本组生成合同取证。** 先核 `generated/dts-class-model/manifest.json` 的组件目录及生成来源，再读 `RendererForm/RFormProps`、`FieldText/RTextProps` 派生概要，并沿共享字段声明查 `dataViewKey/dataMember/dataField` 等继承成员和属性指南；核对 `RendererForm.props.ts`、`FieldTextarea.props.ts`、`FieldText.vue` 与共享字段源码的实际消费及事件。组件包源码和公开声明本组未改，未手改ClassModel或新增第二套字段合同；真实组件测试与浏览器绑定结果对应上述合同。
- **续做验证。** 最终 7 文件 179 项通过，入口测试已从原 mock-only 研读夹具改为挂载实际原生 Vue 页、真实 SparkData/PageRuntime/蓝图 DataView 与标准字段（工作区获取/切换边界仍使用夹具）。覆盖动态参数、执行/目标分离、无节点入口、可选/伪造导航标记、节点/阶段深链、不可读/不存在/重复参数、迟到执行失效、1.6秒无自动提交、取消恢复、显式保存回读及在途防重。类型检查、完整 lint、改动测试 ESLint、规则门禁和生产构建通过；最后源码调整后补跑类型、完整 lint、179项、构建和薄页门禁。仍保留既有85项薄页待审诊断、AI模型2 warnings/1 info及构建分块大小提示，不宣称零差距。
- **续做浏览器烟测边界。** 隔离页加载真实标准表单/字段、PageRuntime及内存 DataView：输入后等待1.6秒，编辑覆盖为Draft、源值仍Original、写入0次；取消后输入恢复Original；显式保存后源值与当前行回读均Saved、内存写入1次。真实 API 全程阻断，实服写入0次；随后释放运行实例、组件、请求拦截和隔离页面内容。该证据只核标准绑定/编辑链，不冒充已发布的蓝图入口或认证实服持久验收。
- **仍不发布、不缩范围。** 原业务相对路径已落源，registry 保持 `hidden:true/shellTool:false`，正式导航发布列表未改；应用管理“项目管理”尚未开放。当前 owner 仍是全树查询，参考懒加载、同级节点等树细节、其余基本信息字段、AI/原型版本、数据空间与维度来源、导航/桌面/宿主、交付与导出须继续按同一蓝图子方案完成；仓内/动态目标来源及跨应用工具文件边界仍需逐项核实。完整 `apps/appworks` 总体迁移和逐功能验收继续未完成。
- **原生接入提交检查点。** 已提交并推送 `7b43f5c338cd26d4b7c10022f057afa96fc44243`，独立远端HEAD核验一致；该提交包含隐藏的原生业务页与上述179项验证，不包含正式导航发布或完整页面交付声明。活动子方案和研读锚点继续保留至蓝图整页实施结束。
- **下一组树加载续查。** 固定参考hook的 `loadProjectBlueprintTreeNodes` 按父节点查询直接子节点，并按渲染代次拒绝旧结果；当前 `BlueprintWorkspaceDataView.queryProjectRows/treeProjection` 仍要求全树，保存回读也会刷新全树。已确认 `DataView.loadTreeChildren` 只经 `TreeManager.fetchChildren` 消费 `api.children` HTTP端点，不会自动变成正式DataSpace查询；下一组须沿同一数据链研究查询结果增量装载及原行权限、草稿、命令范围和未知回执，不使用页面临时行/权限副本伪装懒加载，不增加后端服务。这是已定位的实施差距，不是不能接入的结论。

## 蓝图批次1续做：父节点懒加载、定位、节点增删排序与基本信息

- **公共增量装载链。** 在同一 DataView/DataSpace 查询链上新增增量装载，不另建页面行缓存：
  - `DataSpaceQueryContext.withAppendedRows` 在原查询身份上合并追加行，保留行主键、字段访问、动作状态与命令范围。
  - `DataSpaceRuntimeApi.appendQueryResult` 由运行时 API 作为 DataView 执行器直接绑定，即生产接线。
  - `LocalMutationDelegate.appendRows` 将追加行并入基线，不产生草稿。
  - `DataView.appendQueryRows({filter})` 以当前查询为基线追加：存在新增/删除草稿时以 `APPEND_STATE` 拒绝；查询身份在途变化时以 `APPEND_STALE` 拒绝；已有编辑覆盖与未知回执语义不变。
- **owner 懒加载。** `BlueprintWorkspaceDataView` 增加懒加载模式：
  - `loadProjectTreeLazy` 先取根，再批量取根的子级及孙级。根默认展开，可见子节点需要前瞻一层，否则可展开节点会渲染成叶子。
  - `loadChildren` 按父节点追加直接子级。
  - `locateNode` 沿 `prowid` 父链逐级补载。
  - `childrenLoaded` / `isLazyTree` 供页面判断。
  - 追加以已加载父集合的身份核对新鲜度，拒绝旧代次结果，对应参考 `loadProjectBlueprintTreeNodes` 的渲染代次拒绝。
  - 新增节点使用 `addModuleNode(parent)`，`addRootModule` 返回新 id。
- **工作台与页面。** `useDevState` 增加懒树装载、子级装载、定位、指定父级新增与等待删除。原生页实现以下能力：
  - 懒加载展开，展开/收起经 `onNodeExpand/onNodeCollapse` 处理，`defaultExpandedKeys` 经 `treeProps` 透传。
  - `nodeId` 父链定位，并支持 `blueprintTab=dataSpace`。
  - 根、同级、子级新增；删除后选中回退节点。
  - 拖动经 `onNodeDrop` 置 `control.cancel` 后由宿主暂存移动，暂存后显示为编辑覆盖。
  - 基本信息：导航名称经“保存名称”单独保存；阶段在线单独保存，其他基本字段有待存修改时拒绝；能力名称、节点类型、负责人、功能编码、描述显式保存。
- **候选改为标准选项合同。** 阶段与负责人不再由独立会话构建静态 `options`。蓝图 PageRuntime 将 `FB291E325272007AEED8921C28B93CFD`（阶段字典与用户目录，属报表管理建模）和 `0C70F74793F9E858B71E0DBDEC784D57`（应用成员，属应用管理建模）声明为 `deferredScenarioIds`，页面经 `ensureScenarioLoaded` 按需装配；装配时核对项目、工作区、令牌与执行应用。
  - 阶段字典查询全量。
  - 成员关系按 `EntityPKValue=目标应用` 过滤后拆分 `UserIdField`，用户目录按 `rowid in 成员` 过滤。
  - `FieldSelect` 以 `optionDataViewKey` + `optionValueField/optionLabelField` 消费。
  - 因 `resolveView` 非响应式，候选视图就绪且与当前 PageRuntime 实例一致后才渲染选择字段，未就绪时显示只读值。
  - 应用无成员时提示，不提供未过滤用户目录；候选失败只给警告，不阻塞树。
  - 节点类型 `conType` 是正式固定枚举，按指南保留静态 `options`。
- **ClassModel 查询与实现、验证对应。**
  - 组件目录 `componentIndex`：`RTreeProps(r-tree)`、`RSelectProps(r-select)`、`RTextProps`、`RButtonProps`。
  - `RTreeProps` 概要：`onNodeExpand/onNodeCollapse/onNodeDrop`（`control.cancel` 后由宿主处理）、`treeProps` 透传、`nodeKey/currentKey/expandToKey`。实现采用其中的事件与 `treeProps.defaultExpandedKeys`；入口测试覆盖展开补载与懒拖动暂存。
  - 沿 `declarationRelations` 查 `SparkCrudDataContainerProps → SparkTableModelProps`：`dataViewKey` 为 `scenarioId@modelName@viewId`，另有 `dataMember/dataField`。树与字段统一绑定 owner 标准 `dataViewKey`。
  - `RSelectProps → SparkOptionFieldProps → SparkOptionSourceProps` 指南：静态 `options` 仅用于固定枚举，`optionDataViewKey` 从本 PageRuntime 建候选且不回退静态项。据此完成上一条重构；入口测试断言选项视图行及 `FieldSelect.optionDataViewKey`。
  - PageRuntime 概要：`deferredScenarioIds/ensureScenarioLoaded`。据此声明按需空间，测试夹具 PageRuntime 同样声明按需空间。
  - 源码改动后两次运行 `pnpm run generate:class-model-surface`。分片已确认含 `DataView.appendQueryRows/appendQueryResult`、`DataSpaceRuntimeApi.appendQueryResult`、`DataSpaceQueryContext.withAppendedRows`、`LocalMutationDelegate.appendRows`、owner 懒加载成员，并已移除页面 `NodeOptionSet`。
  - 新导出常量不在 ClassModel 投影范围内（只投影类型/类），属于投影口径，不是产物过期或能力缺失。
  - 生成器同时刷新了与本批无关的既有产物漂移，按官方产物一并提交。
- **验证。**
  - `pnpm run typecheck` 通过。
  - 入口测试 18 项通过，覆盖：懒展开、深定位并切 dataSpace、阶段在线保存与拒绝、根/同级/子级新增位置、懒拖动暂存、按需选项装配、无成员提示。
  - `tests/app/dev` 与 `tests/app/services/project` 共 26 文件、442 项通过。
  - lowcode-api 运行时测试 145 项通过，其中新增 4 项追加链测试。
  - spark-data 1369 项通过。
  - 改动文件 ESLint 通过；`verify:pages-config`、`verify:page-thin`（保留既有 85 项待审诊断，改动文件无新增）、`verify:class-model`（4 文件 49 项）与 `git diff --check` 通过。
  - 提交前 `pnpm run verify`（typecheck + lint + verify:rules）通过。其间 AI 代码规则发现页面从组件包平铺具名导入 9 个，已按仓内既有写法改为命名空间导入加解构；保留既有 2 项 AI 模型规范 warning。
  - 既有失败：lowcode-api `data-space-design-api.test.ts`「unaliased ROWID」用例经 stash 核实在改动前已失败；两项 SSE 用例在高负载下超时，单独运行通过。
- **已知注意。**
  - `refreshView` 与懒追加未串行化，保存回读与并发展开交错时依赖追加的身份核对拒绝旧结果。
  - 懒加载中父节点未载入的孤儿行在投影中显示为根。
  - 阶段字典/用户目录与成员关系跨用报表管理、应用管理两个场景，需在认证实服核实执行应用下的可读性。
- **仍开放（不缩范围）。**
  - 批次2：AI 与需求原型版本。
  - 批次3–4：数据空间与维度来源、导航/桌面/宿主、交付与导出。
  - 批次5：两个权限入口。
  - 正式导航发布与应用管理“项目管理”开放。
  - 认证实服与浏览器烟测。
  - 完整 `apps/appworks` 其余业务域逐功能验收。

## 蓝图批次2：AI 与需求原型（含批次1两条注意项）

- **范围与对照。** 对照参考固定提交 `1147b00ee` 的 `apps/appworks` 蓝图页逐项实现，只迁移行为，不复制 Vue 整页：
  - AI 下一级节点：生成 → 严格协议校验（非单个 JSON 对象、空 rows、多余字段一律拒绝）→ 预览（父级标签与行表）→ 用户确认后逐个经 owner 新增。部分失败停在当前项，再次确认从该项继续；取消不写入。
  - AI 表单回填：生成 → 校验 → 预览 → 确认后写入当前行 DataView 编辑覆盖，不保存，由用户显式保存。全部字段先经 `owner.canWrite`，任一拒绝则不写任何字段。
  - 需求原型：`htmlDesc` 富文本编辑；图片上传中或失败时禁止保存，上传中还禁止切换节点/页签；保存与预览统一经白名单清洗（含旧 `a[link]`→`href`）。
  - 历史版本 `Base_Navigation_Desc_Version`：只列当前节点版本；支持预览（清洗）、新增（名称 `用户[时间] 描述`，正文为清洗后的当前原型）、设为当前版本、删除（确认框显示版本名，取消不写入）。结果未知时只重提原命令。
  - 防串数据：切换节点或上下文会作废进行中的 AI 请求与预览，迟到结果丢弃；版本请求有代次，旧结果丢弃。
- **公共层补齐（均有测试）。**
  - spark-component：`sanitizeRichTextHtml`；`FieldHtmlEditor` 的 `imageUploader/onImageUploadState`；`useHtmlEditorState.readEditable()`。
  - spark-lowcode-api：`RichTextImageUploadResource`（经 `LowcodeDesignFileUpload` 的 `ApplicationFunMan/Prototype` 目录）、`AiTurnDraftRunner`。
  - app：`AiDataEntryHost.createDraftRunner()`。选用 runner 而不是 `AiDataEntrySession`，因为后者不覆盖“指定父级新增”和“表单回填”两种目标。
  - owner：`addRootModule(fields?)`/`addModuleNode(parent, fields?)` 只接受白名单内容字段（name、FunName、memo、status、conType），父级、排序与身份字段仍由 owner 决定。
  - `orderValue`：按正式列类型写排序值（数值列写 number）。修复批次1新增节点在数值列上被 `validateColumns` 拒绝的缺陷。
- **页面输入走 DataView（烟测发现并修复的真实缺陷）。**
  - 首版弹窗中的 `FieldTextarea` 使用显式 `modelValue`。按 `useFieldPermission` 合同，未绑定 DataView 成员的字段只能展示；且没有表单宿主时，`useResolvedFieldContext` 回落为 detail 只读模式。结果是需求描述与版本描述无法输入，单测因直接调用 setter 而未发现。
  - 修复按 `useDevSystem` 提示词先例实施：在同一 owner DataSet 上以 `ensureDataSetStaticInputTable` 装配唯一命名的 static-data 输入表（`requirement`/`versionDescription`），视图设为 staged，并核验 `runtime.resolveView(key)`；上下文变化或卸载时 `removeTable`；不参与正式保存。弹窗用 `RendererForm :data-view-key :context-row-id` 包裹 `FieldTextarea data-field`；composable 在确认时从该 DataView 读值，不再保留第二份 ref。
  - 同类问题：需求原型的 `FieldHtmlEditor` 原先没有表单宿主，渲染为只读。已与基本信息页签一样放入 owner 绑定的 `RendererForm`。
- **批次1注意项处理。**
  - 懒加载模式下，`refreshView` 经 `runLazy` 与进行中的展开/定位串行；结构写命令前执行 `lazyIdle()`。入口测试“queues a structural refresh behind an in-flight lazy expand”覆盖。
  - 懒加载模式下，父节点未装载的行不再提升为根；完整树模式保持原孤儿可见语义。入口测试“keeps a lazily appended row … out of the root layer”与 owner 既有孤儿测试覆盖。
- **ClassModel 查询 → 实现 → 验证对应。**
  - `RHtmlEditorProps`（`imageUploader`/`onImageUploadState`）→ 原型编辑器 → `renderer-field-advanced` 与入口测试、浏览器烟测（上传失败阻断保存）。
  - `RListProps`（`dataViewKey/rowKey/onItemClick/showPagination/emptyText/showDataViewMeta`，默认插槽 row）→ 版本列表 → 入口版本用例、烟测（只列当前节点版本）。
  - `RFormProps`（`dataViewKey/contextRowId/contextDataMember/autoColumns/showDataViewMeta/gridColumns`）+ `useResolvedFieldContext` 宿主推导 + `useFieldPermission` 写入合同 → 弹窗输入与原型编辑器的表单宿主 → 烟测输入与保存。
  - `RDialogProps`、`RButtonProps`、`RTreeProps`、`RTextareaProps` → 弹窗、按钮与树 → 烟测。
  - `ensureDataSetStaticInputTable`（spark-data 公共导出）→ 页面输入 DataView → 入口 `typeInput` 断言 `resourceType=static-data`。
  - `AiTurnResource` → `AiTurnDraftRunner` → runner 单测与入口 AI 用例。
  - `LowcodeDesignFileUpload` → `RichTextImageUploadResource` → 资源单测。
  - owner `addRootModule/addModuleNode` 已在 `blueprint-workspace-dataview` 分片中投影。
  - 源码改动后重新运行了 `generate:class-model-surface`，新增页面模块与公共成员均已投影。
- **验证。**
  - `pnpm run typecheck` 通过。
  - 入口测试 28 项通过，其中新增 8 项 AI/原型用例。
  - `tests/app/features/application`、`tests/ui/field`、`renderer-field-advanced` 共 31 文件 460 项通过；`blueprint|dev-system` 过滤 9 文件 149 项通过。
  - lowcode-api（draft runner、rich-text、ai-turn、data-entry）5 文件 85 项通过。
  - 23 个改动/新增源文件 ESLint 通过。
  - `verify:pages-config` ok，`verify:page-thin` ok，`verify:class-model` 49 项通过，`git diff --check` 0 行。
- **隔离浏览器烟测（无头 Edge + CDP，内存夹具，未写实服数据）。**
  - 环境：真实页面、真实 `SystemPageIdentityPool`、真实 DataSet/PageRuntime/owner；仅宿主状态、场景装载、AI 宿主三处接缝换为内存夹具；页内拦截 fetch/XHR/beacon/EventSource。脚手架位于 gitignored 的 `artifacts/smoke-blueprint-batch2/`，不提交。
  - 结果 20/20 步通过：
    - 树懒加载挂载；表单 AI 预览、回填、不保存、取消恢复；树 AI 非法输出拒绝、两行预览、确认后在选中节点下新增并可见；生成中切换节点后迟到结果丢弃。
    - 原型显示当前节点；版本只列当前节点；上传失败可见且禁止保存、无写入；保存经清洗（`onclick`/`javascript:` 被去除）；版本预览经清洗；设为当前版本写入清洗正文；新增版本归属当前节点；删除确认/取消/确认后其他节点版本保留。
  - 网络尝试 0 次，控制台错误 0 条。夹具写入日志为 6 条（2 次新增节点、原型保存、应用版本、版本新增、版本删除）。
  - 上传失败来自执行身份守卫（`SPARK_EXECUTION_SCOPE_REQUIRED`），请求未发出，符合“未登录不旁路”。
- **未核实（需认证实服）。**
  - wwwroot 原型图片 ACK 路径格式与浏览器显示。
  - `Base_Navigation_Desc_Version` 写权限与服务端 rowid。
  - 阶段字典是否含 `plan`。
  - 各租户 AI 代理映射（`VITE_AI_DATA_ENTRY_AGENTS`）。
  - 实服 `FunOrderValue` 列类型（已按列类型适配）。
- **仍开放（不缩范围）。**
  - 批次3–4：数据空间与维度来源、导航/桌面/宿主、交付与导出。
  - 批次5：两个权限入口。
  - 正式导航发布与应用管理“项目管理”开放。
  - 认证实服烟测。
  - 完整 `apps/appworks` 其余业务域逐功能验收。
## 蓝图批次3a：数据空间（绑定/改绑、影响范围、内容设计入口）

- **范围与对照。** 对照参考固定提交 `1147b00ee` 蓝图页“数据空间”页签逐项迁移行为：节点主数据空间绑定/改绑、查询绑定该数据空间的影响范围、进入内容设计。不复制参考 Vue 整页。
  - 绑定/改绑：复用 dev-system 的 `NodeBasicInfo`（`sections=['data-space']`）目录选择器，新增 `sceneChosen` 事件。若当前节点除 `conid` 外无其他未保存修改，立即经 owner 保存，并按 `persistedDataSpaceId` 正式回读核验（owner 自身也校验“保存后读回不一致”）。若有其他修改，只暂存 `conid` 并提示由显式保存统一提交，不写入。
  - 影响范围：只按已保存（正式）的 `conid` 启用。owner 新增 `readDataSpaceImpact(dataSpaceId)`：
    - 懒加载模式在 `runLazy` 内经 `appendLazyRows(conid eq id)` 增量装载绑定节点，再沿 `resolveAncestorPath` 装载父链。
    - 若存在 `conid` 不可读的行，直接报“数据空间影响范围不完整”，不把权限缺口当成“无影响”。
    - 路径标题只用可见字段（FunName → name → nodeId）；导航地址只取可见的 `NavigationUrl`。
    - 结果按路径（zh-CN）再按 nodeId 排序。
  - 内容设计：以已保存的 `conid` 打开 `DataPlanningPane`，传入 `blueprintNodeFieldAccess('conid')`。未保存或待保存时入口禁用。
  - 防串数据：上下文、选中节点或正式 `conid` 变化时，作废影响范围请求并关闭弹窗；迟到结果按代次丢弃。
- **公共/owner 改动（均有测试）。**
  - `blueprint-workspace-dataview`：`readDataSpaceImpact` 与 `BlueprintDataSpaceImpact` 类型（含 JSDoc）。`locateNode` 的父链循环抽成 `resolveAncestorPath`，完整树模式下缺父即报错，并检测环与深度上限。
  - 影响范围结果 DataView：在同一 owner DataSet 上以 `ensureDataSetStaticInputTable` 装配唯一命名的 static-data 表，`bindQueryExecutor` 调用 owner 查询，经 `runtime.resolveView(key)` 核验，释放时 `removeTable`；不参与正式保存。
  - 页面 `RendererTree :current-key` 改为 `selectedNodeId || null`。切换节点期间不再以空主键调用 `setCurrentRowById`，消除烟测捕获的“行不存在”告警（批次1遗留）。
- **ClassModel 查询 → 实现 → 验证对应。**
  - `RTableProps`（`dataViewKey/children/showDataViewMeta/showPagination`）+ 先例 `data-recovery-page`/`flow-monitor-page` 的 r-text 列 → 影响范围表 → 入口用例、烟测路径与导航列。
  - `RTreeProps.currentKey: string | number | null` → 树当前行同步修正 → 烟测“切换节点期间树不以空主键设置当前行”。
  - `ensureDataSetStaticInputTable` / `DataView.bindQueryExecutor` / `dataSetCommandQueryResultFromLocalRows` → 影响范围结果 DataView → 入口用例（隐藏 conid、迟到结果）。
  - owner `appendLazyRows`、`loadChildrenNow` → 懒加载增量装载 → owner 用例与烟测“深层节点经懒加载增量装载且无重复”。
  - `NodeBasicInfo`/`DataPlanningPane` 复用（dev-system 已有专测）→ 选择器与设计器入口 → 场景选择器测试 `sceneChosen` 断言。
  - 源码改动后已运行 `generate:class-model-surface`；新类型补齐 JSDoc，`semantic-gaps.json` 无新增 `missing-jsdoc`。
- **验证。**
  - `pnpm run typecheck` 通过。
  - 入口测试 34 项通过（新增数据空间 6 项）；`blueprint-workspace-dataview` 18 项通过（新增完整树影响范围 2 项）；`blueprint-scene-picker` 11 项通过。相关目录合计 23 文件 421 项通过。
  - 8 个改动文件 ESLint 通过。
  - `generate:lowcode-contracts` 无变化；`pnpm run verify` 通过；`verify:pages-config` ok、`verify:page-thin` ok、`verify:class-model` 通过；`git diff --check` 0 行。
- **隔离浏览器烟测（无头 Edge + CDP，内存夹具，未写实服数据）。**
  - 环境同批次2：真实页面、真实 DataSet/PageRuntime/owner/`RendererTable`/`RendererTree`；场景选择器与内容设计器替换为合同替身；拦截全部网络。脚手架位于 `artifacts/smoke-blueprint-batch3/`，完成后已删除（批次2脚手架一并删除）。
  - 发现：脚手架初版未安装 `Spark.createPlugin()`，导致 `SparkComponentRenderer` 取不到注册表、表格列不渲染。这是脚手架缺口，生产启动由 `start.ts` 安装插件；修正后真实列正常渲染。
  - 结果 17/17 步通过：
    - 深链 `blueprintTab=dataSpace`；未绑定时入口禁用；深层节点初始未装载。
    - 选择后单独保存并回读；影响范围标题、本节点路径、深层完整路径（标题回退能力名）、排除其他空间、懒加载增量无重复。
    - 内容设计以已保存空间打开；有其他修改时只暂存不写入、待保存期间入口禁用、取消恢复。
    - 切换节点后弹窗作废；按正式值启用；切换期间树不以空主键设置当前行。
  - 网络尝试 0 次，控制台错误 0 条，告警 0 条；唯一写入为 `Base_NavigationInfo:+0~1-0`（绑定保存）。
- **批次3b（维度来源）现状与接入需求（不缩范围）。**
  - 参考依赖：`DimensionSourceBinding`/`DimensionSourceCommit`/`DimensionDesign`、`data-space-design`、`blueprint-dimension-source`/`-event-editor`/`source-commit-editor` 三个 UI，以及 `packages/data/spark-api/src/dimension` 运行时（`runtime-api`、`source-commit-save`、`projection-currentness`）。
  - 本仓可直接接入：场景 `88A4D51B01702C3856F4632E234BF34B`（`config/pages/structured-config/dimension-design/pagedata.json`）已声明 Binding、Mapping、Rule_Template、Rule、Rule_Condition、Rule_Result、Definition、Dict_Type、Dict_Item、Biz_Category。下一步在蓝图 PageRuntime 中延迟装载该场景，以标准组件编辑绑定、映射与事件，并经 `lowcodeApi.dataSpace.design.readModel` 做正式校验。
  - 接入还需补齐：
    - Collection、Commit_Policy、Commit_Field 的正式模型 ID 与表声明。本仓 `cache/generated/backend-api-contracts/config/docs/evidence` 均无，需从实服元数据或场景同步获取后写入 pagedata。
    - 来源提交协议的草稿/正式回读：需在本仓 spark-data/lowcode-api 公共层建立与参考 `source-commit-save`、`projection-currentness` 等价的能力，以及来源合同注册表与维度 ledger 查询入口。
- **仍开放。**
  - 批次3b：维度来源映射/集合编辑、事件编辑、来源提交协议草稿与正式回读。
  - 批次4：导航/桌面/宿主、交付与导出。
  - 批次5：两个权限入口。
  - 正式导航发布与应用管理“项目管理”开放。
  - 认证实服烟测；批次2未核实项保持不变。
  - 完整 `apps/appworks` 其余业务域逐功能验收。
## 蓝图批次3b-1（维度来源：数据模型绑定与字段映射）— 断点（第1—5项已由下节“蓝图批次3b”续完）

完成并验证：
- 88A4 作为蓝图 PageRuntime 延迟场景（useDevState，经 readRepositoryScenarioText + assembleLowcodeRuntimeScenario 装配，assertDeferred 范围校验）。
- pagedata 新增视图 Bil_Dimension_Source_Binding.byNode、Bil_Dimension_Source_Mapping.editByBinding（既有视图未改）。
- 公共层 owner `src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts`（DimensionSourceBindingEditor）：按参考 normalizeBinding/normalizeMapping、#validateFormalSource、#assertTargetDefinitions、load(0/1/>1)、save+读回一致性校验；未知回执不换 id 重试、不允许丢弃。
- 页面：数据空间页签“维度来源设计”入口（仅已保存主数据空间可用），RendererDialog + RendererTable + FeatureRecordFields；模型/来源字段经 static-data DataView，目标维度经 Bil_Dimension_Definition DataView；切换节点/上下文/数据空间丢弃迟到结果并关闭；取消不写入。
- ClassModel：RDialogProps、RTableProps（showCellControl/cellReadonly/actions）、FieldSelect（optionDataViewKey/optionValueField/optionLabelField(s)/filterable）、RSwitchProps、RNumber、RFormProps。
- 验证：typecheck 0；vitest 31 文件 548/548；eslint 改动文件 0；generate:class-model-surface 无新增 missing-jsdoc；verify:pages-config/page-thin/class-model(49/49) ok；generate:lowcode-contracts + verify exit 0；git diff --check 干净。

未完成（下次从此续）：
1. 3b-1 隔离浏览器烟测未执行（仅单元/入口测试覆盖）；实服 88A4 映射表是否含 source_field_id/target_definition_id 未经已认证只读查询确认。
2. 绑定未映射字段：account_field_id/name、target_member_id/code、projection_role（仅当正式视图输出时写）、source_contract_id。
3. 平台事件来源类型 + 来源合同注册（公共层，参考 runtime-api sourceContracts）。
4. 来源集合 Bil_Dimension_Source_Collection、Commit_Policy、Commit_Field：模型身份按参考为 {scenarioId, metaName} 运行时正式解析；拟按 dictionary/resource.ts 先例经 readModelBatch 运行时装配 pagedata，或经已认证只读会话取得正式 ID 后写入 pagedata（禁止编造）。
5. 数据模型事件编辑器（Rule_Template/事件）、来源提交协议草稿与正式回读（source-commit-save/projection-currentness）、维度台账查询（公共层+测试）。
6. 批次4、批次5（权限两个入口）、导航发布、已认证实服烟测、批次2 未验证项。

## 蓝图批次3b：维度来源完整业务（续完 3b-1 断点）— 实现方式已由文末“蓝图批次3b与4：按 SPARK data 统一链返工”取代

对照参考固定提交 `1147b00ee` 的 `blueprint-dimension-source.vue`、`blueprint-dimension-event-editor.vue`、`blueprint-source-commit-editor.vue` 及数据管理 `DimensionSourceBinding`/`DimensionSourceCommit`/`DimensionDesign`，在本仓 PageRuntime → DataSet/DataView 链上恢复蓝图“维度来源设计”的其余业务。只经 `GetData`/`BatchTableOperateRequestByCRUD`，无新端点，未改 Java，未增 Node 服务。

- **门禁（用户手动登录后已认证只读核验，已核实）。** 88A4 中 `Bil_Dimension_Source_Collection`、`_Commit_Policy`、`_Commit_Field` 三个模型按注册名存在，正式模型身份与字段已核实并写入 88A4 pagedata；Binding 表的 `account_field_id/name`、`projection_role`、`source_contract_id`、`effective_from/to` 与 Mapping 表的 `source_field_id`、`target_definition_id` 已核实；07D2 中 `Bil_Dimension_Set` 存在且含 `source_binding_id`、`lingma_sys_is_delete`。只读，未保存、未写库；凭据与线上 ID 不入台账和提交说明。
- **实施。**
  - 平台合同注册表 `dimension-source/source-contracts.ts`（冻结，只登记参考唯一合同 `platform.enterprise-task.v2`）。绑定支持“平台注册事件”来源：`event_code`/`payload_version` 强制取合同值且只读，更换合同或载荷版本须递增 `binding_version`；平台映射只列维度语义字段并自动配对唯一维度定义；账套字段仅数据模型来源可用，`source-voucher` 时必填；`source-voucher` 只允许数据模型来源。
  - `target_member_id/code`：参考从不写入，本仓同样只保留读到的原值，**与参考一致**。
  - 来源子集合规则 `collection-rules.ts`（名称/保留字/同级重名/遮盖父字段、父集合存在且无环、父子主键为正式主键、外键为非计算输出字段、有子集合禁删、深度优先重排 `sort_no`）；集合与绑定、映射同一次 `saveChanges` 并回读签名。
  - 数据模型事件编辑器 `event-editor.ts`（`Rule_Template.editByEvent/byEvent`）：仅在绑定已保存且回读一致后进入；平台事件编码、内置事件、非当前模型来源拒绝；启用时业务日期字段必填、模板编码唯一；被引用时合同字段不可改，有启用规则时不可停用；新建默认 `builtin_flag=0`、`voucher_required=0`、`auto_voucher_write=0`、`stop_after_match=1`；保存后精确回读。
  - 来源提交协议草稿 `commit-policy-editor.ts`（`Commit_Policy.byBinding`、`Commit_Field.byPolicy`）：只读已有版本、只新建草稿，不提供修改、删除或启用；校验绑定版本/应用/`business-result` 角色、六个角色模型同属节点数据空间且互异（五表一视图、同一 `sourceId`）、来源模型即绑定模型、提交字段为非主键字符串、各角色实体列齐全；`policy_version` 大于现有最大版本；策略 ID 按参考摘要规则取前 32 位；策略行（`status=0`）与全部事实行一次保存后回读绑定、策略和字段签名。
  - 07D2 台账存在性守卫 `ledger-guard.ts` + `ledger-views.json`：运行时经数据空间设计 API 按注册名解析正式模型，交给 `LowcodeDataSpaceAssembler` 装配独立 DataSet，按 `source_binding_id` 查未删除记录，最多 1 行后销毁；有记录时拒绝改投影角色、账套字段、模型、绑定版本和子集合，查询失败同样拒绝（宁可拒绝）。
  - 页面：对话框按参考名改为 `ui/blueprint-dimension-source.vue`，新增 `blueprint-dimension-event-editor.vue`、`blueprint-source-commit-editor.vue`；子对话框状态并入既有 `use-application-function-dimension-source.ts`，未新增页面 TS，`ui/` 目录 10 个 ts/vue。保存后保持主对话框打开（与参考一致），以便继续维护事件和提交协议；切换节点/上下文/主数据空间关闭全部对话框并按代次丢弃迟到结果；结果未知时拒绝丢弃。
- **ClassModel 查询 → 实现 → 验证。**
  - `RDialogProps`（title/width/top/footer 插槽）→ 三个对话框 → 烟测打开/关闭与子对话框层叠。
  - `RTableProps`（dataViewKey/children/actions/showCellControl/cellReadonly）→ 模型/合同候选、映射、子集合、已有版本、事实字段表 → 烟测候选渲染与按选项视图显示。
  - `FieldSelect` 选项合同（optionDataViewKey/optionValueField 缺省为视图 valueField 再主键/optionLabelField(s)/optionLabelJoiner）→ 账套字段、目标维度、来源字段、子外键、业务分类、业务编号/日期字段 → 烟测“成本 · cost”“amount · decimal”“ExpenseLine.expense_id”“财务 · finance”。
  - `DisplayAlert`（title/description/alertType/showIcon）→ 错误、成功、未知、草稿提示 → 烟测提示文案断言。
  - `RendererButton` → 来源类型切换与各入口 → 烟测按钮可用性（未知状态锁定）。
  - `RSwitchProps`/`RNumber` → 事件状态与优先级 → 事件编辑用例。
  - 源码改动后运行 `pnpm run generate:class-model-surface`；生成器同时刷新了若干既有过期分片，未手改产物。
- **验证。** `pnpm run typecheck` 通过；定向 vitest 8 文件 147 项通过（含平台事件选择、台账守卫拒绝、草稿版本递增等新增用例；夹具字段收集补齐 sortExpression）；改动文件 ESLint 0；`pnpm run verify`（typecheck + lint + 全部 verify:rules，含 class-model）退出 0；`verify:pages-config`、`verify:page-thin`、目录上限 ok；`git diff --check` 干净。AI 模型既有 warnings（DataViewFilter、ScenarioViewConfig）非本批引入。
- **隔离浏览器烟测（无头 Edge + CDP，内存夹具，拦截全部网络，未写实服）。** 真实对话框、DataSet/PageRuntime、标准组件与 owner；脚手架位于 `artifacts/smoke-dimension-3b/`，完成后已连同临时浏览器配置删除。9/9 步通过：模型候选与来源类型切换；数据模型绑定+映射+子集合一次保存回读且保存后入口启用；事件新建写入回读并关闭子对话框；提交草稿（status=0、v1、摘要身份）+ 事实一次保存回读、已有版本只读、草稿重置为 v2；台账有记录与无法核验均拒绝且无写入；关闭丢弃未保存修改无写入；平台合同选择后事件编码强制且只读、账套字段/子集合隐藏；切换节点丢弃迟到结果；回执中断进入未知、编辑锁定、关闭拒绝丢弃、只写 1 次。外部请求 0、页面网络尝试 0、告警 0；唯一控制台错误为未知用例主动注入回执失败时 HTTP 层的预期日志。脚手架发现：Edge 配置置于 Vite 根下会被文件监听锁住（EBUSY）、对话框标题类名为 `.renderer-dialog-title`，均为脚手架问题已修正。
- **实服只读核验边界。** 阶段0 模型与字段已认证只读核实；蓝图页仍 `hidden` 且未进入正式导航发布，没有合法入口，本批未在实服打开新对话框，也未写入。待导航发布后补认证打开核验。
- **不在本批（登记缺口）。** 维度运行时 `source-commit-save`、`projection-currentness`、`current()`、完整台账记录查询（明细、事实、身份）：消费者是业务提交与投影运行时，不是蓝图页，且在参考 `packages/data/spark-api` 而非 `apps/appworks`，登记为维度运行时缺口。提交策略启用（参考同样未提供）、批次4、批次5（权限两个入口）、导航发布、批次2 未验证项继续开放。
## 蓝图批次4：导航、桌面与交付 — 编辑器、独立运行时与手工规则已由文末“蓝图批次3b与4：按 SPARK data 统一链返工”取代

对照参考固定提交 `1147b00ee` 中项目蓝图页的导航属性、桌面显示、导航宿主（`Base_Navigation_DataRelation`）、`blueprint-node-verify` 及需求说明书导出，在本仓 PageRuntime → DataSet/DataView 链上恢复批次4。只经 `GetData`/`BatchTableOperateRequestByCRUD` 与既有 `blueprint.submitDocument`，无新端点，未改 Java，未增 Node 服务。交付清单范围经用户选定为 Vue 页面注册表全部页面（`'vue:' + path`）。

- **门禁（阶段0）：实服只读核验未完成。** 用户已手动登录，但开发代理访问网关超时、实时通道返回 401；按约束未猜测或重试凭据，未写库。替代处理：
  - 桌面模型 `Base_Desktop_System` 与字典 `Dict_Page_Popup`、`Dict_Desktop_AppType`、`DesktopStyle` 不硬编码身份，运行时经数据空间设计 API 在 7AB 场景按注册名解析，再由 `LowcodeDataSpaceAssembler` 装配独立 DataSet；桌面模型缺失时页面显示“桌面显示模型 … 未能按注册名解析”并禁用“+桌面”，缺字典则该字段降级为文本并提示。
  - 宿主候选三表（`Base_DataSet`/`Base_DataModel`/`Base_DataModel_Field`）的正式模型身份取自仓内 `data-menu` pagedata 的既有绑定。
  - 宿主关系字段按正式列名大小写解析，缺少必需列即拒绝打开。
  - 以上全部登记为待实服核验，不宣称线上已核实。
- **实施。**
  - 导航属性页签 `navAttr`（`ui/blueprint-navigation/blueprint-navigation-config.vue`、`use-blueprint-navigation.ts`，规则在 `src/services/project/blueprint-navigation/blueprint-navigation-rules.ts`）。字段绑定 owner 当前行，经页面既有显式保存提交。保存前 owner `assertNavigationBaseline` 以临时查询视图重读目标行比对 12 个导航字段，与正式记录不一致即拒绝（防 stale overwrite）。导航地址只接受规范 `vue:/...`。打开方式、子项位置用静态码，并保留未识别的已保存值；显示方式、水平位置取导航字典。
  - 桌面（`desktop-views.json` 的 `byNode` 视图，`rowid eq GetInputParam nodeId`；`BlueprintDesktopEditor`/`BlueprintDesktopRecord`；`blueprint-desktop-dialog.vue`；`use-blueprint-desktop.ts`）。独立 PageRuntime；“+桌面”以节点标题、排序、地址、图标预填后暂存，单次提交后逐字段回读。保存结果未知时不能放弃，再次保存只核验原提交。“取消桌面显示”只在确认框显式“确定”后删除当前节点的唯一记录，并核验已不存在。
  - 导航宿主（7AB `Base_Navigation_DataRelation.byNode`，`prowid eq GetInputParam nodeId`；候选视图 `navHostDataSets`/`navHostResources`/`navHostFields`；`BlueprintNavHostEditor`；`blueprint-nav-host-dialog.vue`；`use-blueprint-nav-host.ts`）：
    - 列表、新增/编辑、删除确认（“确定要删除该导航宿主数据吗？”）及“数据空间设计”入口；设计对话框有待保存修改时不能关闭。
    - 数据空间 → 资源 → 字段级联：上游变化清空下游并重查，资源类型自动回填。迟到结果由 `DataView.refresh` 的最新优先机制加编辑器代次丢弃。
    - 校验必填及值参数名与文本参数名不同；`paramType` 按参考存为 `{type,name}` JSON。未修改的旧纯文本值不改写。
    - 合并替代旧的只增命令：删除 `src/views/app/dev-system/nav-host-project-picker/nav-host-project-relation-command.ts` 及其测试，生成产物经生成器同步删除。
  - 子树交付核验（`ui/blueprint-navigation/blueprint-node-verify.ts`，owner `readSavedProjectNodes`）。以临时查询视图完整读取当前项目已保存节点：`total≠rows` 即判读取不完整，出现跨项目或缺 `rowid` 的行即拒绝，不可读字段单独标出。按参考问题码核验能力名称、数据空间身份、发布到菜单的页面必须挂接 `vue:/...`、地址规范，以及交付清单中唯一命中（多个节点共用同一资源允许），另增环检测与不可读字段拒绝。owner 有未保存或未确认修改时禁止核验；切换节点、页签或上下文后清除结果。
  - 需求说明书导出：树工具栏下载按钮调用 `submitDocument(projectId, 'requirements-specification')`，只提示“需求说明书请求已收到提交回执；文件生成状态未知。”，失败显示原因。
- **与参考的偏差（已知，非遗漏）。** 宿主列表一次读取节点全部关系（上限 200），表格本地分页，参考为服务端每页 10；数据空间选择用可过滤 FieldSelect，参考为分页选择对话框；`paramType` 的“处理方式”字典未能核实，暂为文本输入；资源候选显示“名称 · 类型”，参考为 [表]/[视图]/[字典] 前缀；暂存的新增行在对话框打开期间已出现在同一列表视图中（单一 DataView 真源）；导出不承诺自动下载；权限配置属批次5，未迁移。
- **未照搬的参考缺陷。** 确认框关闭事件穿透即执行删除；`HorizontalAlignment` 被强制小写；未识别子项位置值保存时丢失；导航地址 `/tenant/` 前缀拼接；宿主列表无迟到保护；桌面保存只回读存在性；子树核验无环保护。
- **测试与烟测发现并修正。**
  - 导航页签排序字段 `min=1` 会在打开页签时把树移动写入的 0 改为 1，使 owner 变脏并阻止核验，已改为 `min=0`，并有入口测试断言打开后不脏。
  - 桌面整数默认值未按正式列类型转换，已按列类型转换。
  - 装配器要求每表声明 `views.default`，已为桌面表及宿主候选三表补齐。
  - 资源候选多标题字段无连接符时只取首个非空字段，已改为 `['Name','Type']` 加 ` · ` 连接。
  - 两个对话框的分组标题在两列表单中只占半行，已用页面样式跨整行。
- **ClassModel 查询 → 实现 → 验证。**
  - `RButtonProps`（circle/icon/loading/title）→ 树工具栏导出按钮 → 入口测试“导出回执”。
  - `RDividerProps`（content/contentPosition）→ 宿主 ①②③ 与桌面三段分组 → 烟测布局截图。
  - `DisplayAlert`（alertType/description/title）→ 桌面不可用、核验阻止原因、核验错误与结果 → 入口测试断言提示文案。
  - `RTableProps.actions`、`RDialogProps`、`FieldSelect` 选项合同（optionDataViewKey、optionLabelFields、optionLabelJoiner，沿共享字段声明查得）→ 宿主列表与级联表单 → 烟测候选标签“空间甲”“视图乙 · view”。
  - `FieldNumber`、`FieldCheckbox`（trueValue/falseValue）→ 桌面排序与布尔字段 → 桌面编辑器测试回读 `'1'/'0'`。
  - 源码改动后两次运行 `pnpm run generate:class-model-surface`；生成器同时刷新既有分片的符号序号，未手改产物。
- **验证。**
  - `pnpm run typecheck` 通过。
  - 定向 vitest 30 文件 516 项通过：新增桌面编辑器 8、宿主编辑器 8、导航规则 12、子树核验 10，以及入口测试 4（navAttr 深链与不可用提示、注册表交付核验、待保存时阻止核验、导出回执与失败）。
  - 改动文件 ESLint 0。
  - `pnpm run verify` 退出 0；`verify:pages-config`、`verify:page-thin`（既有 85 项待审诊断，无本批文件）、目录上限、`git diff --check` 通过。
- **隔离浏览器烟测（无头 Edge + CDP，内存夹具，拦截全部网络，未写实服）。** 脚手架位于 `artifacts/smoke-blueprint-b4/`，挂载真实宿主/桌面对话框、组合函数、PageRuntime 与标准组件，完成后已连同临时浏览器配置删除。9/9 步通过：
  - 宿主列表按参考列渲染，并过滤其他节点。
  - 新增对话框布局截图核对。
  - 必填与参数名相同被拦截且无写入；级联装载并回填类型；保存一次写入并回读 JSON。
  - 换数据空间清空下游并重查；取消无写入。
  - 删除确认框取消不删；确定只删目标行。
  - 回执中断进入未知、取消禁用，“核验保存结果”只写 1 次。
  - 桌面对话框布局截图核对。
  - 桌面新增按字典显示，以节点 rowid 写入回读，按钮切换。
  - 取消桌面显示后删除并复原按钮。
  - 外部请求 0、页面网络尝试 0；唯一控制台错误为未知用例主动注入回执失败时 HTTP 层的预期日志。
- **未核实与缺口（继续开放）。**
  - 阶段0 实服模型与字段（桌面四模型、宿主关系字段大小写、`Base_DataSet.sysid`、字段表 `type=dataModel` 过滤）待认证会话可达后只读核实。
  - `paramType` 处理方式字典待核实。
  - `hasChild` 字段在当前正式输出中未见，子树核验依赖完整读取而非该标志。
  - 蓝图页未在正式导航发布，未在实服打开新页签或写入。
  - 批次5权限两个入口、批次2 未验证项继续开放。

## 蓝图批次3b与4：按 SPARK data 统一链返工

用户纠偏：移植到仓内必须走统一 SPARK data 与标准组件，凡绕过数据层都要返工。上两节的页面编辑器、独立 PageRuntime、手工候选查询、手写权限与列类型推导、`desktop-views.json`、`ledger-views.json` 均违反 0.4，已删除并改由正式 pagedata 声明、公共数据链与标准组件承接。只经 `GetData`/`BatchTableOperateRequestByCRUD`，无新端点，未改 Java，未增 Node 服务。批次4部分已在前一提交推送，本节一并记录批次3b返工与收尾。

- **用户决定。** 桌面与字典模型身份实服只读核实后写入 pagedata；保存只经公共 `DataSet.saveChanges` 核验；`optionsView.fill` 扩展为编辑时回填；JSON 文本列子键绑定放在标准组件；选项来源可声明同一 PageRuntime 内的同伴 DataSet（`optionsView.scope`）；映射来源字段双来源用视图级 `fieldOptions` 覆盖，平台合同字段经 `DataViewOptionCatalog`。
- **实服只读核验（用户手动登录，已核实）。** 范围：7AB 场景的 `Base_DataSet`/`Base_DataModel`/`Base_DataModel_Field` 本空间身份与所需列（原 pagedata 身份取自其他空间，无法装配，已更正）；`Base_Desktop_System` 与桌面字典；宿主关系列；导航字典；账套场景 `Bil_Dimension_Set` 的主键与所需列。只读，未保存。凭据与线上 ID 不入台账。
- **公共能力（spark-data / spark-component / spark-project-model）。**
  - 编辑时回填：`DataViewOptionFillRuntime` 按 `optionsView.fill` 在父值变化时查询并写入，最新优先、只写可写字段、清空父值时联动清空；`DataSet.saveChanges` 只在有在途回填时等待，无在途时不插入额外异步步骤（否则改变保存派发与渲染的先后，曾使设计页“已知待写锁定”用例回归，已修正并复验）。
  - 跨 DataSet 选项来源：`DataSet.bindPeerDataSets`/`resolveOptionView`，PageRuntime 装配后绑定同伴；只有选项来源（字段级联与列 `optionsView`，含 fill 与保存校验）可声明 `scope`，级联父输入与目标仍限本 DataSet；引用在绑定时核验，缺失显式失败。
  - 视图级 `ViewMetadata.fieldOptions` 覆盖表级列选项来源，经 `DataView.columns` 对回填、保存校验与写回生效，pagedata 校验同步；`DataViewOptionCatalog` 支持固定表名与附加文本列。
  - `FieldJson` 按 `valuePath` 子键读写 JSON 文本列并保留未编辑成员；空值显示 `emptyValue` 初始结构但不制造编辑覆盖。
- **批次4（宿主、桌面、导航）。** 宿主与桌面改由 7AB pagedata 的 `byNode` 视图、列规则（必填、trim）、`optionsView`/fill、字段级联（数据空间→资源→文本/值/父级字段，`retain-valid`）与查询级联承接；跨字段规则“值参数名称与文本参数名称不能相同”经 `setQuerySaveRule` 在场景装配注册；`paramType` 用 `FieldJson` form 模式按 `{type,name}` 子键编辑，处理方式取 `DataCatalogParamType` 字典视图。导航页签改字典视图与标准组件字段权限。组合函数只做“新增/删除/提交/回读”编排，提交只经 `DataSet.saveChanges({views:[…ids]})`。
- **批次3b（维度来源）。** 三个编辑器与账套守卫改为直接绑定 88A4 正式表视图：模型与字段候选来自 7AB 视图（经 `scope`），字段输出名由 7AB pagedata 本地计算列给出（AsName 优先，否则 Name，rowid 归一）；单字段规则与成员核对写 88A4 列规则，同行跨字段写 `setQuerySaveRule`（`model-rules.ts`），跨行、跨模型与持久快照比较（版本递增、映射对唯一、集合树、定义启用、台账引用、正式模型结构）留在保存命令。提交协议直接编辑 `Commit_Policy`/`Commit_Field` 正式行，新版本号为最新+1，主键经 `addRowWithIdentity`。账套守卫改为 07D2 场景正式 pagedata（新登记 `dimensionLedger` 内置场景），删除 `ledger-views.json` 与独立装配。`view-support.ts` 只保留保存与正式主键辅助。
- **本轮烟测发现并修正的断链。**
  - 宿主对话框四个下拉在字段级联候选上使用多标题字段：级联查询只取视图值字段与 `labelField`，标准组件按合同拒绝（`FIELD_OPTION_LABEL`），打开新增/编辑即抛错。改为使用 pagedata 选项视图声明的 `labelField`（资源显示名称，字段显示 description，为空回退字段名）。与参考偏差：资源不再显示“名称 · 类型”，类型由回填字段展示。
  - 宿主 `paramType` 处理方式与桌面弹出方式、分类、图标风格四个字典视图（`autoLoad:false`）从未被读取，真实页面下拉为空；入口测试把字典读取函数 mock 掉而未发现。已并入导航页签激活时的 `loadNavigationDictionaryOptions`，同一 PageRuntime、同一失效核验。
  - 其他已在本轮修正的回归：目录 `NavigationUrl` 夹具、`FieldJson` 空值、crud-tool 场景守卫、用户管理元数据、`saveChanges` 回填等待时序、场景装配测试 7AB 夹具字段（改为按 pagedata 列规则、视图字段、过滤排序与级联字段推导）。
- **验证。**
  - `pnpm run generate:class-model-surface`、`pnpm run generate:lowcode-contracts`（611 端点、223 消费者）已重跑；`pnpm run typecheck` 通过；改动的 43 个 ts/vue 文件 ESLint 0；`pnpm run verify` 退出 0（JSON 行序列化待审提示为既有项）。
  - 定向 vitest 15 文件 366 项通过；全量 531 文件中 4 个在高负载下超时或依赖已修夹具，隔离复跑 4 文件 163 项全部通过。
- **隔离浏览器烟测（无头 Edge + CDP，内存夹具，拦截全部网络，未写实服）。** 挂载真实维度来源、宿主、桌面对话框与组合函数，使用 7AB、字典真实 pagedata 装配的 DataSet 与同一 PageRuntime；脚手架 `artifacts/smoke-blueprint-rework/`，完成后连同临时浏览器配置删除。17/17 步通过：
  - 维度来源：模型候选来自 7AB 视图并排除其他空间、来源类型切换；编辑时 fill 回填名称与编码，绑定+映射+子集合一次保存；事件列规则拦截无写入、补齐后写入回读；提交协议草稿与事实一次保存、草稿重置为 v2；台账有记录与无法核验均拒绝；关闭丢弃无写入；平台合同事件编码只读、账套字段与子集合隐藏；迟到结果丢弃；回执中断进入未知、关闭拒绝丢弃、只写 1 次。
  - 宿主：按节点列出；列规则与同名参数模型规则拦截无写入；数据空间→资源→字段级联、资源类型编辑时回填；换空间按 `retain-valid` 清空并重查；JSON 子键写回 `paramType` 后一次保存回读；取消无写入；删除确认取消不删、确定只删目标；回执中断进入未知，核验只写 1 次。
  - 桌面：按节点预填、以节点 rowid 新增、字典标签显示、一次保存回读、按钮切换；取消显示确认后删除并复原。
  - 外部请求 0、页面网络尝试 0；控制台 2 条为两个未知用例主动注入回执失败时 HTTP 层的预期日志。
  - 烟测脚手架自身更正（非产品缺陷）：字段级联候选在级联状态而非视图 rows；维度正式模型字段 ID 须与目录字段一致；SPARK 字段权限随返回行下发，空结果的新增行不携带隐藏字段信息（服务端仍独立授权），删去该断言。
- **仍开放的缺口。**
  - 桌面表部分字段在实服当前输出中未见，待蓝图页发布后在实服打开核验。
  - 宿主映射字段只核成员身份，不核字段是否适合作为文本/值参数。
  - 正式模型结构核验（集合父子主键、提交协议六模型）仍经数据空间设计 API 的 `readModels` 投影，属业务命令读取。
  - 来源子集合须先保存父集合才能挂子集合；子集合的子外键/子主键在明细表单编辑。
  - 平台合同的目标维度定义由用户手选，经 `byCode` 按编码核对，不自动配对。
  - `ValueFun` 仅含空白时无法由列规则表达，保存命令判定。
  - 蓝图页未在正式导航发布，未在实服打开新对话框或写入；批次5权限两个入口、批次2 未验证项继续开放。

## 入驻管理（平台级唯一页）与企业默认应用

用户决定：平台级只有入驻管理；按参考页 1:1 恢复并替换伪造的 `/tenants`；企业默认应用存 `Base_Enterprise_Info.ent_config.defaultApplicationId`，经 SPARK data JSON 成员读写。应用授权按 `app-auth-display = option-lookup`：应用列表为主表，授权三列用标准选项字段查授权记录视图，页面不合并数组，缺口在组件层补。语义与缺口见历史证据「研读」— 路径 `research-tenant-enterprise-management.md`（当前仓库未保留）。

- **删除的错误实现。** `PlatformTenantManagement.vue`（会话伪造单行、写入全抛错、默认项目写死）、`TenantConfigPanel.vue`、`/tenants` 路由、`lowcodeApi.platform.getEnterpriseInfo` 及其测试与类型导出。
- **公共能力。** 标准选项字段新增 `unmatchedText`：只读展示时值不在已就绪选项中显示该文本，选项未就绪显示空白，不写回字段或 `textStorageField`；ClassModel 由生成器刷新。目录作用域新增入驻场景装载 `loadLowcodeEnterpriseCatalog`。
- **入驻管理。** 场景 pagedata 声明企业、授权、导航、模块授权模型视图，计算列给出状态标签，导航树 `rootParentValue` 静态根，模块授权按应用查询级联。审核通过经数据层命令资源适配 `initEnt`，重读 CheckState=1 才确认，否则“初始化中/未知”，不重发；不通过写 CheckState=2；密码与企业配置为本行字段与 JSON 成员编辑。
- **应用与模块授权。** 授权/撤销为授权表视图新增或修改并按 id 提交；撤销说明在同一编辑内录入，取消即丢弃。模块授权仅对已授权应用开放，新增或删除模块授权记录。参考页展开行因 `RendererTable` 无展开行改为主从布局（偏差，已告知）。
- **默认应用。** 应用系统列表显示“默认”标记，按 `ent_config` 字段写权限提供“设为默认/取消默认”，`updateEditingMember` 后按 id `saveChanges` 并回读核对；明确失败丢弃本地编辑，未知结果保留。登录三处落点改用 `enterEnterpriseLanding`：默认应用须在当前可见应用目录中才经项目切换进入首页，未设置、不可见、读取或切换失败均提示后进入应用列表。
- **仍开放的缺口。** 授权操作人未写（无当前用户值函数）；`authorized_at` 由后端或保持空；入驻场景 5914 的窄模型无七态状态机与申请类型字段（企业应用授权三场景均有，见下节）；`view_auth_ent_app` 不可用未绑定；`initEnt` 无正式命令模型；会话企业投影不保留 `ent_config` 扩展键；默认应用限当前可见应用。实服写入烟测（审核、密码、配置、授权、默认应用）须用户同意并指定企业，审核通过不可逆。
- **浏览器烟测（2026-11-13，用户手动登录，写入限用户指定的一家已入驻企业，审核通过不执行）。** 已核实：入驻列表、详情、导航树与模块授权只读；配置、密码、应用撤销/再授权、模块授权/取消经 DataView 提交并回读，全部恢复原值；当前企业设默认应用后重载仍标记，已恢复为“无”；平台工作台返回应用工场主页。无控制台错误与失败请求。
- **烟测断链修复。** 企业与导航视图分页放大且输出收窄到页面消费字段；企业对话框单列、`valueAlign` 取代 `align`、导航名称列加宽、操作列换行；`App.vue` 上下文守卫与导航守卫补平台分支；守卫的应用归属改按新增 `getApplicationNavTree()`（已提交应用导航，不随平台路由切换）核对，修复平台→应用目录报“导航归属不一致”，并补回归测试；登录失败经 `ElMessage` 呈现（登录后路由刷新使登录系统页身份失效，表单内错误不可见）。
- **烟测新增缺口。** 撤销说明随修改发送但实服通用 CRUD 未持久化，参考用专用撤销命令，后端不可改；设了默认应用的账号登录后停在 `/login` 并显示“无法确定系统页面”，从目录重放落点正常、无默认应用登录正常，根因未取证（用户不再重登；2026-11-13 已消除提示盲点与切换期误报，见下“应用切换期间的系统页状态”）；约 8 个对话框保存时闪现“原…已变化”；模块授权取消后可能留存“未授权”记录、再授权会改 `authorized_at`；工资应用导航有 system-page 未在 componentMap 声明的告警。
- **登录页迁入 SPARK data 与标准组件（2026-11-13，方案 `plan-login-standard-components`）。** 删除原 Element Plus 表单与页面直调 `lowcodeApi.platform.*`。登录前公开场景 `config/pages/platform/login/pagedata.json`（登记 `scope: public`，不参与应用/目录作用域解析）经 `loadLowcodePublicScenario` 装配：企业目录为逻辑视图投影，登录、注册账号、注册租户、发送验证码为命令视图，由 `PlatformAuthResource` 在数据层适配既有平台接口；回执不含密码，注册结果未知以同账号密码登录核验、不重发。页面分层：登录卡片只承载登录，注册账号/注册租户为右侧抽屉，均用 `RendererForm`/`FieldText`/`FieldSelect`/`RendererButton`/`RendererDrawer` 与 `useDataViewRecordEditing`。公共能力：`FieldText.prefixIcon`、`RendererForm` 回车 `submit`、`RendererDrawer.closeDisabled`（同对话框语义），ClassModel 由生成器刷新。明确失败后 DataView 以新对象替换已应用编辑的待新增行，固定行与单记录编辑按设计失效，宿主放弃原命令行、以非凭据输入新开命令行，密码须重输。验证：资源 9、公开装配 5、登录页 6 项及相关 137 个测试文件通过，typecheck、lint、arch/pages-config/class-model/lowcode-contracts/dirs/page-thin/rules/docs/send-code-parity 门禁通过。**浏览器烟测（2026-11-13，用户同意由代理退出、登录由用户手动完成）。** 已核实：退出后落公开首页，`/login` 卡片只含登录与两个注册入口；企业下拉经目录投影视图加载 12 项、可过滤选择；用户手动登录经登录命令视图成功进入应用列表，本机记住企业键已写、注册入口会话键已清。烟测断链：两个抽屉表单被压成单列窄条，根因是 `RendererDrawer` 默认插槽直接落入 24 列网格、只占 1 列，而 `RendererDialog` 已把默认插槽包在 `grid-column: 1 / -1` 的整行单元中；`RendererDrawer` 补同一包装并加组件回归测试，页面不再各自设 `grid-columns`；注册账号抽屉把验证码字段移到“发送验证码”按钮上方。两抽屉打开、默认值（女/邮箱；admin/手机号）、取消关闭并恢复入口均已核实。**仍待补**：错误密码提示未在线观察（由单测覆盖明确失败后重开命令行、保留账号、清空密码）；在线注册测试用户待用户提供企业、账号与联系方式及验证码；组件级包装修正后的抽屉布局待下次退出时目视复核（组件测试已覆盖插槽整行跨度）。对话框默认插槽已整行包装，未设 `grid-columns` 的对话框不受此问题影响。
- **全项目复跑（2026-11-13）。** `pnpm run verify`（typecheck、lint、verify:rules 全链）通过；全量 Vitest 527 文件 9844 项中 2 项在满载下 15 秒超时（工作流设计页、数据空间链），单独复跑 115/115 通过；`pnpm run build` 的前端打包发现 `DeliveryPane.vue` 仍按 `db01806c1` 迁移前路径引用 `../DevFileEditor.vue`、`../DevPreviewTab.vue`（`*.vue` 类型垫片使 typecheck 不报，开发态打开该面板同样失败），改为同目录引用后构建通过。
- **应用切换期间的系统页状态（2026-11-13，用户选定两项都做）。** 退出、进入应用、登录后进默认应用都先 `resetInstances()`：解析器锁定并把当前系统页标为错误，宿主在新导航提交前显示红色“无法确定系统页面 / 应用范围已切换”，即退出时的闪现。登录页本身是系统页，切换会卸载它；原 `enter()` 在卸载后 `if (!active) return` 吞掉落点链错误，失败时只剩该报错页、无任何提示。修正：解析器新增只读 `switching`（随 revision 变化），宿主锁定期间显示中性“正在切换应用…”（`role="status"`），路由 meta 仍为 `error`、不挂业务页；`enter()` 失败无论本页是否已卸载都经 `ElMessage` 提示，仅本页仍在时重开登录命令行。验证：新增宿主切换回归测试，原“重置后保持锁定”测试改断言中性状态；受影响 11 个测试文件 260 项、typecheck、`pnpm run verify` 通过（consumer ledger 经生成器刷新）。浏览器烟测：从应用列表进入应用，切换期间只观察到中性状态、未出现红色报错，随后落入目标应用（该应用“服务器管理”节点缺工具目标为既有导航配置缺口）。默认应用登录卡住的根因仍待下次该类账号登录时依提示取证。

## 企业应用授权三页（我的申请 / 申请应用授权 / 申请列表）

按参考原路径 `features/application/enterprise-app-auth-application/ui/` 迁入，三场景 47DA（我的申请）、0221（申请应用授权）、C06D（申请列表）登记为仓内场景并接入原导航节点。语义、纠偏与参考对照见历史证据「研读」— 路径 `research-enterprise-app-auth.md`（当前仓库未保留）。

- **排除项。** 角色类治理页与参考仓 `views/schema|appworks|system` 旧目录不迁移（用户裁决）。
- **参考仓缺陷纠正。** 申请列表只列别家发布的应用（`publisher_ent ≠ 本企业`，参考写成等于本企业）；我的申请加 `ent_shortname = 本企业`（只收窄，后端仍独立授权）。
- **常驻范围过滤 `scopeFilter`（公共能力）。** 视图配置新增常驻范围过滤：与用户过滤、级联约束按 AND 合并，用户输入或清空不替换；过滤字段可不在投影内，装配仅拒绝本地计算列。pagedata 校验、DataView 运行、数据空间视图编辑器同步支持。数据空间目录页自行拼接的作用域过滤是后续可迁到 `scopeFilter` 的候选，本轮未改。
- **同一 PageRuntime 多场景。** `useFeaturePageRuntime` 增加 `peerScenarioIds`、主视图 `queryContext` 及完整键 `optionViews`；我的申请与申请页以 0221、C06D 为伙伴场景取企业名与应用名。
- **已发布应用来源。** 实服 `View_AppSystem_Published` 视图不提供 `Memo/row_id`，0221 中该模型字段从表复制，查询报 `Unknown column 'row_id'`。按用户裁决改用 C06D `Base_AppSystemList@published`（`scopeFilter`: `app_status = PUBLISHED` 且 `publisher_ent ≠ 会话企业简称`），0221 不再绑定该视图模型。实服设计器写入（用户同意）：C06D 应用表 `app_status/publisher_ent/Memo` 设为输出；诊断时给 0221 视图模型临时打开的 5 个输出开关已恢复。两项均已核实（回读）。
- **标准组件修复：无主键视图的行操作。** `DATA_ROW` 行镜像传给无主键 DataView 的 `fieldAccess` 时无法识别原行，行按钮的字段读取判定全部失败（申请按钮不出现）。`RendererButton`、`RendererToolbar`、`RendererTail`、`SparkComponentRenderer` 统一经 `resolveDataViewRow` 换回原行；补渲染器回归测试（无修复时失败）。
- **标准组件补充。** `r-select` 增加按值着色的状态标签与同行标识悬浮显示，ClassModel 由生成器刷新。
- **导航重复节点。** 应用业务导航已承载同一节点身份的系统页时，“应用设计”分组不再重复挂出（D99 出现两条同名节点）。
- **验证（2026-11-14）。** 企业应用授权 12 项、渲染器工具栏回归通过；typecheck、lint、`verify:rules` 通过；全量 Vitest 528 文件 9864 项中 3 项满载 15 秒超时，单独复跑 120/120 通过。实服只读烟测：我的申请列表加载无错误（本企业暂无申请）；内嵌申请弹窗列出别家已发布应用 2 条，发布企业、备注与“申请”按钮正常；申请列表加载无错误（暂无待审）。未提交申请、未审批。
- **仍开放。** 审批通过触发不可逆初始化，实服验收须用户同意并指定企业；申请提交与取消/重新申请的实服写入未做。

## 应用系统列表（0C70）按参考 1:1 迁入标准组件与 SPARK data

用户指出原页“没有走标准组件”后按参考原路径 `features/application/application-manager/ui/` 重做；语义、实服元数据与用户裁决见历史证据「研读」— 路径 `research-application-manager.md`（当前仓库未保留）。

- **删除的错误实现。** 手写 header/h1 外壳、自加“所选应用关联信息”区（页面 TS 手解析 DataView 状态）与“暂不可用”横幅；新增/编辑/删除/项目管理不再禁用。
- **页面结构。** `RendererSection` 外壳（新增/导出/刷新），`RendererTable` 列表（简称单元格动作打开编辑、创建时间按日、状态字典）与行按钮；新增/编辑为 `RendererDialog` + `RendererForm`（参考两列、标签在上，24 栅格半行/整行），选择数据库为 93DF `_base_dbInfo@picker` 弹窗，关联数据库弹窗嵌入从 93DF 页抽出的 `application-database-relations-content.vue`。关联数据库页与企业应用授权三页外壳同改 `RendererSection`（偏差：方案原写 `RendererPageHeader`）。
- **数据链。** 0C70 pagedata 声明主表 default/form(staged)、关系 default/cleanup、负责人 default（`scopeFilter` 常量 RoleIdField/CategoryID 兼作新增默认值，前端不据此判断权限）、导航根 default/children；`viewCascades: []`。`ApplicationManagerRecord` 经 `DataSet.saveChangesInPhases` 编排：新增先主表、后默认数据库关联/负责人/导航根；编辑主表 + 负责人同阶段；删除仅 `AppType='6'`，导航根有子节点拒绝，先删负责人、全部 database 关联与导航根再删主表。主表已确认而伴随表抛错时区分“未确认”（刷新核验）与“明确未写入”（可再次保存补写），不重复写主表。写入值按列类型（含 `tinyint`、大写 `INT`）给数字、布尔或字符串。
- **租户门户。** 参考字段不存在，按裁决映射企业默认应用 `ent_config.defaultApplicationId`，仅编辑且有写权限时可改，应用保存确认后单独保存。
- **标准组件扩展。** `FieldText.cellAction/cellActionEnabled`；未绑定字段且显式 `modelValue` 的字段为纯受控控件（只发 `update:modelValue`、不写视图），`JsonTreeEditor` 独立模式随之只在字段模式调用能力链（否则重复发出）；ClassModel 与 lowcode 合同由生成器刷新。
- **仍开放的缺口。** 导出、报价管理未交付（提示）；小程序图片上传区未获批（`action '#'`，只读原值）；导航根参考字段 BeginGroup/HorizontalAlignment/ChildItemLocation/IsShowChildItem/status 非实服输出未写；分阶段保存非事务；负责人 createuser/createtime 交后端；行按钮按条件隐藏而非禁用；参考 `isSass` 更新缺陷已纠正；实服状态值“0”“web”等不在 `应用系统状态` 字典内，按原值显示（存量数据，未改）。实服新增/编辑/删除写入须用户另行同意。
- **验证（2026-11-14）。** 应用管理 22 项、应用目录 13 文件 180 项、组件与字段测试通过；typecheck、lint、`verify:rules`、`verify:pages-config` 通过；全量 Vitest 528 文件中 JSON 树修复前 2 项回归已修复复跑通过，另 2 项满载 15 秒超时单独复跑通过。实服只读烟测：列表 68 条分页与全部行按钮；编辑弹窗两列，负责人、状态、开关、图标、描述与默认数据库摘要回显，“选择”在编辑态禁用，取消关闭；关联数据库弹窗 4 条且服务器列齐全；新增弹窗无租户门户，选择数据库弹窗 10 条，均取消未保存。实服列类型已核实（标志列 int/tinyint、isRef INT、导航数字列 int、负责人常量列 varchar）。

## 现有页审计与返工（2026-11-14，方案“现有页审计与审批流程迁移”）

范围：`src/views/features` 现有 37 页、`FileDataManager/FileManager`、`DataBaseManage/DataBaseManage`；随后迁入参考 `features/workflow/**` 审批流程 8 个 Vue。排除角色类治理页与参考 `views/schema|appworks|system`；本轮不含报表设计/查看器、data-set-auth、脱敏规则、用户应用授权。

**审计矩阵（五项标准：标准外壳与入口 / DataView-DataSet 数据链 / 可被替代的页面 TS / 参考 1:1 布局与文案 / ClassModel 同步）。**

- **共性差距 A：手写外壳。** 除应用系统列表、关联数据库、企业应用授权三页已用 `RendererSection` 外，其余页面均为手写 `<header><h1>` 加逐页重复的 `<p role="status|alert">` 与“重试”按钮（`error && !loading && !ready`）；页内分区用 `<h2>`。参考为 `ListPageShell`/面板卡片（头部标题 + 头部操作区 + 主体），对应本仓 `RendererSection` 标题、header-actions 与主体。`RendererSection` 现无状态区，约 30 页重复同一状态模式，属真实公共缺口：补 `status`/`error`/`retryable`/`retryText`/`retry` 事件，页面不再手写。
- **共性差距 B：标题文案未对齐参考。** JSON 数据（参考“JSON 文件数据管理”）、数据编码（“编码列表”）、数据字典（“字典列表”）、逻辑视图（“逻辑视图列表”）、数据工作流（“工作流列表”）、外部服务（“外部服务管理”）、数据库管理旧页（“数据库列表”）；页面自加的说明副标题参考不存在，随外壳一并去除。
- **共性差距 C：页面直调。** ~~`use-application-function-page.ts`（`lowcodeApi.dataSpace.design.readModels`、`blueprint.submitDocument`）与应用系统列表 `blueprint.submitDocument`~~ **已下沉**（2026-11-14）至 `src/platform-adapters/resources/application/project-blueprint-document.ts`、`src/platform-adapters/resources/data-space/design/read-formal-models.ts`；业务 Vue 不再直调 `lowcodeApi.dataSpace.design` / `blueprint`。`readRequestScope()` 等作用域守卫仍可在页面/状态层使用，不属直调。
- **共性差距 D：page-thin 基线。** 页面层：`data-set-design-page.vue`（hand-passed-ids 4、static-copy 1）、`DataSpaceModelFields.vue`（hand-passed-ids 1）及设计器 11 个文件的 static-copy；`src/platform-adapters/data-space/*` 会话的 command-status 属数据层责任方，仅核归属。
- **共性差距 E：底层控件。** `el-*` 仅剩 `FileManager/index.vue`（`el-dialog`、`el-upload`）。

| 批 | 页面 | 外壳/状态 | 其他差距 |
| --- | --- | --- | --- |
| 1 系统运维 | BUG管理、缓存管理、数据恢复、流程监控 | A | 缓存/数据恢复分区 `<h2>`；流程监控详情断链待审批流程运行详情迁入 |
| 1 组织 | 机构管理、岗位管理、人员管理 | A | 岗位/人员“机构选项”二级状态 |
| 2 集成 | 外部服务管理、接口配置、接口列表、业务报表管理 | A（接口两页无标题外壳） | B（外部服务管理） |
| 3 数据平台 | 数据空间管理、服务器管理、表和视图、Excel 导入列表/编辑、JSON 数据、PDF 规则列表/编辑、编码列表/编辑、字典列表/字典数据、逻辑视图列表/设计、工作流列表/设计 | A | B（JSON、编码、字典、逻辑视图、工作流）；表和视图分区 `<h2>` |
| 4 应用 | 导航宿主管理、项目蓝图、企业审核 | A | C（项目蓝图）；项目蓝图分区 `<h2>` |
| 5 设计 | 数据空间设计、维度中心 | A | D；维度明细分区 `<h2>` |
| 6 旧页 | 文件管理、数据库管理 | A | E（文件管理）；B（数据库管理） |

数据链：各页读取/编辑/保存均经 `useFeaturePageRuntime` 与 DataView/DataSet（前序各页台账已核），本轮不改数据合同；仅项目蓝图的直调与设计器 page-thin 项为数据链差距。ClassModel：`RendererSection` 扩展后经生成器刷新。

- **标准组件：`RendererSection` 状态区（2026-11-14）。** 新增 `status`（`role="status"` 提示）、`error`（与参考一致的 `el-alert` 错误样式）、`retryable`/`retryText` 与 `retry` 事件，位于头部下方、主体上方；页面不再手写 `<p role>` 与“重试”按钮。组件测试覆盖状态、错误、重试事件与清空；ClassModel 与 lowcode 合同经生成器刷新。
- **批 1：系统运维 4 页 + 组织 3 页（2026-11-14）。** BUG管理、流程监控（参考无页标题与刷新按钮，删除自加刷新）、机构/岗位/人员管理（参考头部“当前租户”标签与刷新，改用 `DisplayTag`；范围说明改用 `DisplayAlert`）统一 `RendererSection` 外壳；缓存管理、数据恢复按参考左右面板改为两个带标题 `RendererSection`，数据恢复成功提示与失败提示分别交给面板 status/error。岗位、人员页删除手写机构选项读取与“重试机构选项”，改由 `useFeaturePageRuntime` 的 `optionModels`/`optionViews` 同批装配（公共合同：任一失败即入口失败、重试主视图与选项一并重读）；测试按新语义改写，岗位/人员夹具按本次请求自身的表判定失败（原按最后一次读取判定，在并行读取下失效）。烟测断链：数据恢复左栏两个插槽式 `RendererForm` 未设 `grid-columns`，字段只占 24 列网格中的 1 列（既有缺陷）；按仓内插槽式表单约定补 `:grid-columns="1"`。验证：组织/缓存/组件 49 项、typecheck、lint、`verify:rules` 通过。实服只读烟测：缓存管理两面板（8/3 条）、流程监控筛选与分页（255 条）、机构 9 条（标签、提示、刷新）、岗位 7 条、人员 10 条（机构选项 9 项）、BUG管理 15 条、数据恢复两面板与应用系统选项，均无错误。BUG管理、数据恢复与流程监控无页面测试（既有缺口）。“数据资产管理”应用业务导航中的“BUG管理”节点指向旧地址且无工具目标，属该应用导航配置缺口，原生页经“应用设计”分组正常进入。
- **批 2（第一部分）：外部服务管理、配置信息设置、业务报表管理（2026-11-14）。**
  - **外部服务管理。** 改用 `useFeaturePageRuntime`，请求配置空间作为 `peerScenarioIds` 进入同一 PageRuntime，不自动加载。页面结构按参考对齐：`RendererSection` 标题“外部服务管理”，头部“AI添加 / 新建”；表格四列为名称、API 基础 URL、修改人（`Base_UserInfo` 选项）、修改时间，操作列“提供商操作”固定在侧；行内“编辑 / 删除 / 接口列表 / 基础配置”；分页 10/20/50/100。新建和编辑走 `FeatureRecordDialog`，标题与占位文字按参考。AI添加接入已有 `AiDataEntryDialog`（用户裁决“接已有能力”）。
  - **删除提供商。** 用户裁决有下级记录时拒绝删除。实现先按 providerId 刷新接口、请求头、公共参数、认证账号四个下级视图，任一有记录就拒绝；没有下级时才走 DataView `removeRow` 和 `saveChanges` 单条删除。参考实现只删提供商行，这是有意的差异。
  - **配置信息设置。** 不再自建会话，消费父页 PageRuntime。对话框内四个页签（JWT设置、请求头部信息、公共参数、认证账号）首次打开时才读取，各页签只保存本页签的视图。认证接口按用户裁决存接口 rowid；存量按名称保存的值显示为失效引用，原值保留。令牌字段候选来自 `Base_TblField@jwt` 的字段级联。“接口列表”按钮打开真实的接口列表（参考只放了占位）。
  - **业务报表管理。** 外壳改为 `RendererSection`，标题“报表列表”，头部“新增”。去掉参考没有的刷新按钮和序号列。列、筛选顺序、占位文字和行内链接按钮按参考对齐。
  - **公共组件修正。** `RendererTable` 新增 `actionColumn`（标题、宽度、固定），只影响呈现，不改变动作绑定和权限。`RendererSection`、`RendererDialog`、`RendererDrawer` 的条件插槽判断由 computed 改为每次渲染时判断：插槽不是响应式来源，挂载后才出现的头部或底部插槽之前不会渲染。已加 5 项回归测试；ClassModel 已重新生成。
  - **仍有差距。**
    - 实服名称、URL 字段的 `allowAIAdd` 为 false，AI添加暂时生成不了字段。开启它属于实服写入，需要用户另行同意。
    - 本仓认证账号密码按掩码显示，参考显示明文。
    - 公共参数删除：参考允许，本仓规则仍拒绝（见上方“公共参数删除当前规则明确拒绝”）。按钮保留，由数据层置灰。
    - 参考“双击编辑”提示未搬，标准单元格本身就能直接编辑。
    - 报表的设计、上传模板、预览不在本轮。
    - 接口列表对话框仍是旧结构，参考的左侧接口栏和编辑页签留在批 2 第二部分。
    - 一行存量请求头的值函数格式无效，标准组件保留原文并提示，属数据问题。
  - **验证。** typecheck、lint、`verify:rules` 通过；API 79 项，API、报表与布局 16 个文件 243 项全绿。
  - **实服只读烟测。** 外部服务管理目录 10 行，修改人可解析；新建和编辑弹窗打开后取消，不留草稿行。配置信息设置四个页签逐个加载，没有加载错误。接口列表打开后关闭。业务报表管理 10 行，表头、筛选顺序和下拉占位与参考一致。整个过程没有写入。
- **批 2（第二部分）：接口列表按参考重建（2026-11-14）。**
  - **布局。** 对话框标题“〈提供商〉 - 接口列表”。左侧 240px 接口栏用标准 `RendererList`（新建 / 删除，当前项高亮，空态“当前提供商暂无接口，可先新建接口”）。右侧 `RendererSection` 标题“〈提供商〉 / 〈接口名〉”，头部“保存”。三个页签“接口编辑 / 调用输出 / 输出内容”，后两个首次打开才读取。原输出编辑、输出操作两个旧对话框已删除。
  - **接口编辑。** 基础表单：名称、认证账号、输出类型、请求类型、请求地址、描述说明。“请求参数”分区头部是参数类型单选，选项来自 `接口参数类型`（用户裁决“按参考”），下设 Params / Body-Json / Body-FormData / Header 四个子页签，另有“导入JSON”。右侧“输入参数”表按参考列名、类型、描述、参数测试值。
    - Params 存在 `PathStr`，形如 `{参数名: 值函数JSON}`。请求地址变化时，经 DataSet `editingFieldChanged` 事件按 `{名称}` 同步，已有值按名保留。
    - FormData 行以 JSON 数组存入 `BodyParamJsonStr`，每行含 `fieldName / fieldType / defaultValue / valueFun`。
    - 参数类型切换后，若原请求体格式不兼容（数组与对象互换）则清空。
    - 各表格工具栏统一用新的 `features/shared/table/feature-table-actions.ts`，配置信息设置页也改用它。
  - **删除接口。** 用户裁决有下级时拒绝。先刷新输入参数、请求头、输出字段、公共参数，任一有记录就拒绝，并列出各自数量；无下级时确认后走 DataView 单条删除。
  - **调用与重新设置输出。** 用户裁决走命令资源：新增数据层命令资源 `integration:registered-interface-call`（`RegisteredInterfaceCallResource`），页面只新增命令行并经 `dataSet.saveChanges` 提交，不直调接口。结果未知时锁定，需显式“放弃未知结果”。重新设置输出：同名字段保留并更新类型，因此原公共参数绑定不受影响；要移除的字段若已绑定公共参数则拒绝并提示先解绑；新字段写 `IsPKey: 0`。改动保存后生效。
  - **与参考的有意差异。**
    - 参数类型用单选（参考为复选框外观，语义也是单选）。
    - 新建是暂存，“保存”才提交；参考立即落库。
    - 公共参数改为行操作打开对话框，参考是单元格下拉。
    - 输入参数不能删除，参数名创建后不可改，均为实服规则。
    - FormData 的草稿保存/取消改为标准行内编辑。
    - Json 请求体的叶子按值函数编辑。
    - 输出类型映射纠正：数字区分整数和小数，null 按字符串处理。
    - 新建必须填写请求地址和请求类型，输出字段必须有 `IsPKey`，均为实服必填规则。
  - **标准化补充。** 公共参数绑定对话框与记录、报表新增/历史版本/选择模型三个对话框的手写 `<p role>` 提示改为 `DisplayAlert`；绑定窗口的插槽表单补 `grid-columns`。
  - **验证。** typecheck、改动范围 lint、`verify:rules` 通过。API 与报表 6 个文件共 112 项通过，覆盖新建与必填、地址同步与请求体清空、删除拒绝与无下级删除、命令调用、重设输出与已绑定拒绝、名称字段隐藏和脱敏。ClassModel 与 lowcode 合同已用生成器刷新。
  - **实服只读烟测（提供商“通义千问”）。** 接口列表打开，2 个接口；选中后标题、表单、参数类型单选与四个子页签正常，输入参数表渲染。“调用输出”只看到结果过滤和“调用”按钮，没有按。“输出内容”2 行，四列正确，“重新设置输出”没有按。“设置公共参数”对话框打开后用“关闭参数选择”关闭，再关闭接口列表。没有写入，也没有调用外部接口；唯一提示是外部服务管理页原有的修改人未解析。
  - **仍有差距。** 真实调用与重设输出须用户另行同意后在实服验证；存量接口的参数类型为空，打开后需选择才能保存。
- **宿主外壳标准化（2026-11-14，用户裁决“现在做”“宿主状态用本地 DataView”）。**
  - **标准组件补齐。** 新增 `RendererMenu`（`r-menu`）：纵向折叠、横向溢出、子菜单、分组、图标、徽标、禁用、分隔线；激活与 `aria-current` 由宿主判定；子菜单标题可选中；横向只在影响宽度的内容变化时重新测量（激活态变化不重测，避免 jsdom 下全部收进“更多”）。`DisplayIcon` 承接原 NavIcon 的旧图标别名与文本兜底；`RendererDropdown` 补 `onCommand` 与默认插槽触发区；`RendererButton`、`RendererPopover`、`RendererTooltip`、`DisplayBadge` 补插槽兜底。ClassModel 与 API.md 已同步。
  - **宿主改造。** 侧栏、顶部导航、头部工具与用户菜单、主题抽屉、项目上下文选择器、页签栏、面包屑、平台首页、加载失败页、上下文守卫与“刷新配置”按钮改用标准组件。宿主开关与选择器绑定本地 static-data DataSet（`HostLocalRuntime`，`staged`、不持久化），用 `RendererForm` 包裹 `FieldSwitch`/`FieldSelect`，用户编辑经 `onFieldEdit` 同步回宿主状态；宿主写回时屏蔽事件，避免回环。删除 `AppSidebarNode`、`NavIcon`、`IconPicker`。`ModuleContextBadge` 改用 `DisplayTag` 后保留，因为它有页面配置消费者（`r-module-context-badge`）。
  - **仍有差距。**
    - `RendererMenu` 与 `RendererDropdown` 的菜单项来自 props，没有接 DataView，因为导航树来自宿主导航服务，不是数据空间资源。
    - `ErrorFallback` 保留原生实现，因为它在应用启动失败后由独立 `createApp` 挂载，框架尚未就绪。
    - 主题抽屉中的风格、主题色、导航配色和导航模式卡片是自绘的视觉选择器，没有对应的标准组件。
  - **验证。** typecheck、改动范围 lint 通过；`verify:rules` 中 ai-codegen 只剩另一会话的 `Settings.vue`、`WorkflowDesigns.vue` 具名导入超限，其余均通过。菜单/下拉、顶部导航、侧栏、宿主本地状态、头部、图标、应用切换、开发编辑器等定向测试通过。
  - **只读烟测（已核实，应用工场主页）。** 顶部导航激活“应用列表”、图标与设置入口正常；页签图标正常；用户菜单五项及分隔线正常；“系统设置”打开主题抽屉，三个开关按标准开关渲染，状态正确，关闭后无残留。没有写入。
  - **提交后复核（系统设置页）。** 宿主改动随 `09e081263` 合入后，`verify:ai-codegen` 与系统设置页 2 项测试仍失败，复查得到两个公共组件缺口：`RendererCard` 无默认插槽，`createPassthrough`（`RendererRow`/`RendererCol` 等）在没有配置子节点时丢弃模板插槽，导致系统设置页主体整块空白。两处都改为“没有配置子节点时渲染插槽”，配置子节点仍优先，已补回归测试。系统设置页的应用名称、版本、主题模式改为绑定本地 DataView（主题选项也来自本地选项视图），主题变化经 `onFieldEdit` 回写宿主主题；本机页面缓存改用 `RendererTable` 绑定本地 DataView，行内“删除”走表格行动作；路由统计 `DisplayTag` 改用 `content`/`tagType`（原写法既不显示数量也不着色）。本地装配失败经页面服务提示，不再静默。`WorkflowDesigns.vue` 只改为命名空间导入；其中 ClassModel 根类输入和“新增节点”对话框仍是未绑定 DataView 的 `v-model` 字段，登记为差距，本轮不在范围内。验证：生成、typecheck、改动文件 lint、`verify:rules` 通过；`tests/ui` 与 `tests/app` 107 个文件 1426 项通过。
- **运行测试恢复与表格排序死循环（2026-11-14，用户裁决“我现在修”）。**
  - **起因。** `09e081263` 让业务页经 `consumeRequiredPageService` 取页面服务，但 `tests/runtime` 中直接挂载页面或只包 `RouterView` 的宿主没有提供 `PAGE_SERVICE`，报表、维度、服务器管理、企业应用授权、数据空间目录、正式专题目录共约 120 项在挂载时失败。全量运行还会卡死。
  - **测试宿主。** `tests/support/helpers/page-service-host.ts` 与 `App.vue` 一样经 `buildPageService` 构建服务，提供 `createTestPageService`、`provideTestPageService` 与包裹组件的 `withTestPageService`，各套件改用它；原有的 Element Plus 消息与确认观察点继续有效。维度删除确认按钮文字随页面服务改为“确定”；目录筛选顺序按 `09e081263` 的参考顺序（应用系统在前）更新断言。
  - **页面服务对话框不再吞异常。** `showConfirm`/`showPrompt`/`showAlert` 只把用户取消或关闭（`cancel`、`close` 及对应 action）视为取消，其余异常记录后抛给调用方；合同注释同步说明。报表新增对话框“确认框异常时明确显示错误”据此成立。
  - **`RendererTable` 排序死循环（产品缺陷）。** `09e081263` 在排序不可用时把视图排序回放到 el-table。`el-table.sort()` 会再发 `sort-change`；被阻止时处理函数又回放，形成纯微任务死循环，计时器永远得不到执行，浏览器页面会冻结。数据空间目录（视图排序 `createtime desc`）一进入新增或编辑就触发，这正是全量测试卡死的原因。另外，排序不可用时列不是 `custom`，回放还会让 el-table 就地重排查询结果，同值行的服务端顺序被颠倒（Excel 方案目录的 E1/E2 互换）。修正：与视图当前排序一致的 `sort-change` 直接忽略；排序不可用时只清除表头排序、不回放；`setSort` 被拒绝后仍回放一次视图排序。补两项回归测试：阻止期间不回放、不循环；`setSort` 被拒绝后只回放一次。已确认去掉守卫后测试会失败。
  - **lint 恢复。** 清除 `09e081263` 留下的 23 处未使用 `PAGE_SERVICE`/`useSparkComponent` 解构，以及 `db1eb60ef` 删除命令中两处数组类型写法。
  - **验证。** 生成、typecheck、lint、`verify:rules` 通过。`tests/runtime` 分三段全部通过（108 + 135 个文件；`data-space-chain` 在并发负载下超时两项，单独运行 26 项通过）；`tests/ui`、`tests/app`、`tests/page`、`packages/spark-component` 及 `tests/runtime/page` 根目录 145 个文件 1813 项通过。
  - **未做。** 浏览器未登录，排序修正未做实服烟测，待登录后在数据空间目录打开新增并取消复核。
- **批 3 数据平台目录外壳标准化（2026-11-14）。**
  - **范围。** 数据编码、逻辑视图、PDF 巡检、数据字典目录页按数据空间/JSON 目录样板：`RendererSection` 页头动作、`DisplayAlert` 状态提示、`consumeRequiredPageService`、表格 `border`；数据链与编辑弹窗语义未改。
  - **字典专项。** 页头「新增字典」绑定目录 `data-view-key` 与 `perm-action="create"`，恢复 `allowAdd` 权限禁用；目录测试改查页头按钮与 `DisplayAlert` 文案，禁用态断言改用 `element.hasAttribute('disabled')`。
  - **测试。** `dictionary-catalog` 50 项、`data-code-list`、`logic-view-list`、`formal-topic-pages`、`dictionary-workflow` 定向 vitest 全绿；typecheck、lint、`verify:rules` 通过。
  - **未做。** `excel-import-list` 等上轮已过关壳层未在本轮再统一。
  - **实服烟测（2026-11-14，鉴权纠正）。** 用户确认：**「数据资产管理」`00BE6ED455CD4BD7B785C61A12A1E67D` 为旧项目**；**AppWorks 主线应用为「元数据管理」`D99A1DCE9894698799101EFD70F8FC76`**（`WebUrl=/apps/appworks`、`config/navigation/appworks-system.json`）。下列结果均在旧应用 `00BE6ED…` 蓝图直链下取得，**仅作 UI 加载与批 3 外壳粗验，不能替代 AppWorks 正式导航验收**：数据空间「新增→取消」未冻页；编码/字典/逻辑视图页头与表格可用。PDF 直链重定向至 `ServerManagerment.html`（Config Page Target Error）。**后续烟测默认在 D99 AppWorks 应用内复跑**，不把 `00BE6ED` 与 D99 混为同一合同。
- **批 4 应用目录外壳（进行中，2026-11-14）。**
  - **data-menu-page。** 换 `RendererSection` 页头增删改 + `DisplayAlert` 提示 + 表格 `border`；动作权限绑定 `data-view-key`/`perm-action`。
  - **enterprise-regist-manager-page。** 换 `RendererSection`、页头刷新、`DisplayAlert` 承载 `openError`、`consumeRequiredPageService`、表格 `border`。
  - **AppWorks 烟测（D99 `D99A1DCE9894698799101EFD70F8FC76`）。** 导航宿主管理、入驻管理直链开页正常：页头新增/刷新、表格与行内「设计/授权/审核」等按钮可见，无 Config Page Target Error。
  - **页面直调下沉。** `project-blueprint-document`、`read-formal-models` 资源承接文档提交与设计态模型读取；蓝图工作台与应用系统列表改消费资源；共性差距 C 上述两项已核销。
  - **未做。** `application-function-page` 整页 `RendererSection` 外壳统一（工作区布局复杂，单独排期）；批 4 其余页面级 reg 无新增直调。
- **批 5 设计页外壳与 page-thin（2026-11-14）。**
  - **维度中心。** `RendererSection` 外壳 + `DisplayAlert` 业务提示；页头刷新；去掉长说明副标题。
  - **数据空间设计。** 仅无 `session` 入口态套 `RendererSection`；设计页模板去除四处 `:field-ids=`，`DataSpaceModelFields.fieldIds` 改可选并由视图派生；`page-thin-baseline` 清零该页 `hand-passed-ids`。
  - **验证。** 维度页 runtime 测试、`verify:page-thin`、typecheck 通过。
- **批 6 旧页外壳（2026-11-14）。**
  - **文件管理 / 数据库列表。** `RendererSection` 页头动作与状态区；数据库标题对齐「数据库列表」，左右面板双 `RendererSection`；`directory-page` 测试断言同步。
- **业务审批流程迁入（2026-11-14，阶段交付）。**
  - **范围。** 在 `src/views/features/workflow/**` 注册 8 个 Vue 入口（模型列表/设计/运行详情/办理 PC·移动/加签/工作台待办/业务明细）；`vue-pages.json` 与 `config/pages/workflow/**`；低代码入口 `src/platform-adapters/resources/system/workflow/manage/**`（模型编排 + 路由解析 + 设计场景常量）。
  - **场景合同。** 模型列表导航 `87F0EF6AD1B64D67FFE597E7E3285994` + `WFM_FLOW_MODLE`；设计场景 `6E462C4A39EE0D96F4D1A28FFE887C89`；运行/监控 `E328FBBF518141973C575D612CD75151` + `View_FlowObjList`（见 `notes/research-workflow-approval.md`）。
  - **流程监控断链。** `flow-monitor-page` 行内「运行详情」→ `flow-run-detail-page?wfid&flowid`。
  - **仍有差距。** 参考 `FlowDesign`/`FlowRunPage`/`FlowRunDetail` 全量图编辑与办理命令未 1:1 接回；设计/办理/详情页含占位提示；`pagedata` 中 `WFM_FLOW_MODLE` 缺实服 `modelId` 时须后端对齐；工作台待办为壳层。
- **门禁。** `tools/directory-limits-baseline.json` 登记既有 `src/platform-adapters/resources` 九子目录超限，本轮未做资源根重组。
- **D99 烟测（批 5–6 + 审批骨架，2026-11-14）。**
  - **环境。** 分支 `codex/spark-data-s1-command-safety`；`http://localhost:5273` HTTP 200；烟测应用 `D99A1DCE9894698799101EFD70F8FC76`；只读、未写库。
  - **自动化门禁。** `pnpm run typecheck`、`pnpm run verify:rules` 通过；定向 vitest：`dimension-design-page`（10）、`directory-page`（32）、`flow-runtime-route`（2）共 44 项通过。
  - **烟测中发现并核销的 P0。** `system-scenarios.json` 中 `flowMonitor` 与 `flowRunDetail` 重复登记同一 `scenarioId`（`E328…`），导致 `SYSTEM_SCENARIO_CONFIG_INVALID`、维度等 runtime 测试无法装配；已删除 `flowRunDetail` 条目及 `systemScenarioNames` 中的同名项，运行/详情页继续消费同一场景 ID，仓内场景正文以 `config/pages/system/flow-monitor/pagedata.json` 为准；**未登记的** `config/pages/workflow/flow-run-detail/pagedata.json` 草案已删除。
  - **矩阵（自动化 + 静态核对）。**

    | 项 | 结果 | 级别 |
    | --- | --- | --- |
    | 维度中心 | vitest 挂载：Tab/刷新/`RendererSection` 合同 | 通过 |
    | 数据空间设计入口 | 源码无四处 `field-ids`；`verify:page-thin` 已绿（全仓 rules） | 通过（未开 D99 设计对话框） |
    | 文件管理 | 源码 `RendererSection` + 刷新 | 通过（无专用 vitest） |
    | 数据库列表 | vitest 标题「数据库列表」+ 双区逻辑 | 通过 |
    | 流程模型列表 | `vue-pages` + `flowModelList` 场景登记 | P1 待 D99 列表查询实服回读 |
    | 流程设计入口 | 场景 `6E462C4A…` 登记 + 占位页 | P1 待 D99 打开设计 |
    | 流程监控→运行详情 | 源码 `运行详情` → `flow-run-detail-page?wfid&flowid` | 通过（静态）；P1 待 D99 跳转 |
    | 办理/移动/待办壳 | 路由解析 vitest + 占位 Alert | P1 |
    | `flow-append-user` | 未注册 `vue-pages` | 预期差距（非本轮） |

  - **D99 浏览器只读。** Cursor IDE Browser / CDP 访问带 `__sparkNavigationId` 的 D99 URL 时 `#app` 未挂载（`body` 空），无法在本次会话完成实机导航烟测；**Go 以自动化门禁 + 上表 P1 不升格为 P0**；建议你本机已登录 D99 后按蓝图逐项补验并注明控制台关键字。
  - **进入新一轮。** 无剩余 P0；`notes/plan-workflow-round2-deepening.md` 已审核通过（implementing）。
- **审批深化 R2 切片（2026-11-14，用户通过）。**
  - **设计对话框。** `flow-model-list-page` 增加 `peerScenarioIds: [6E462…]`；`prepareFlowDesignViews` 按 `FLOWID` 刷新 `WFM_FLOW_MODLE`/`WFM_FLOW_NODE`/`WFM_NODE_REALATION`；设计页改消费父 `PAGE_RUNTIME`（不再误用列表导航身份装配设计场景）。
  - **清理。** 删除未登记草案 `config/pages/workflow/flow-run-detail/pagedata.json`。
  - **测试。** `tests/runtime/page/structured-config/workflow/flow-design-runtime.test.ts`、`flow-model-list-contract.test.ts`。
  - **仍有差距。** SchemaGraph、节点属性编辑、办理命令、`modelId` 实服对齐、FlowAppendUser。
- **Round2 收工（2026-11-14）。**
  - **R5。** 新增 `flow-design-page-mount.test.ts`（父 `PAGE_RUNTIME` + 设计目标/SchemaGraph 占位/缺父实例报错）。
  - **R1。** 本环境未走授权实服模型回读 → **`WFM_*` modelId 记 deferred**（pagedata 仍 `modelName` 绑定）。
  - **门禁。** `typecheck`、`verify:rules`、workflow 相关 vitest **50** 项（含 mount）+ 维度/数据库回归通过。
- **D99 烟测 Round2 验收（2026-11-14）。**
  - **自动化/静态。** 流程模型列表合同（`peerScenarioIds`）、设计页 mount（目标标题/SchemaGraph 占位/缺父实例）、监控→详情路由合同、批 5 维度 + 批 6 数据库 vitest：**Go，无 P0**。
  - **实机浏览器。** 已启动 Edge 直达流程模型列表 URL；会话内未获得可读的 SPARK 页面截图（前台被其他窗口遮挡），**审批三项 D99 手工结论仍为 P1 待补**（列表数据、设计对话框节点/连线、监控跳转）。
  - **Round2 计划。** 烟测无 P0 → `notes/plan-workflow-round2-deepening.md` 标 **superseded**；后续见 `notes/plan-workflow-round3-graph-runtime.md`。
- **Round3 切片 G1–G3（2026-11-15，implementing）。**
  - **图载体。** 设计对话框接 `RendererGraph` 只读（`disabled`），`DesignJson` → `flow-design-graph-projection` → `nodePositions`/`edgePaths`。
  - **配置。** `flow-design/pagedata` 模型查询补 `DesignJson`/`DESIGNJSON` 字段。
  - **测试。** `flow-design-graph-projection.test.ts`；runtime/mount 测试同步 `graphLayout`。
  - **运行详情。** 文案对齐 G4 待接；实例列表读回不变。
  - **仍有差距。** 平台文件回退读取、图编辑保存、节点属性面板、办理命令、modelId 实服对齐、FlowAppendUser。
- **提交准备检查点（2026-11-16，用户要求提交推送）。**
  - **范围。** 分支 `codex/spark-data-s1-command-safety` 的工作流运行绑定、R16 诊断工具及证据共 93 个原暂存文件；提交目标为既有跟踪远端 `origin`。用户随后明确授权修复所有检查失败再提交，修复范围扩为工作流 lint、页面绑定与提示、共享属性解析及完整测试暴露的问题，继续只在主项目目录实施。
  - **检查。** 重新执行 `pnpm run verify`：typecheck 通过，lint 报 53 项错误，后续规则检查未执行。`pnpm exec vitest run tests/scripts/workflow --maxWorkers=1` 的 4 文件、15 项用例通过。全量 `pnpm run test:run --maxWorkers=4` 已出现关系编辑器 1 项、API 页面 5 项失败，后续数分钟无新增输出，已停止本轮测试进程；全量未完成，失败原因未确认。日志在 `cache/commit-push-verify-20261116.log`、`cache/commit-push-tests-20261116.log`（本机忽略目录）。
  - **状态。** 用户已明确选择“先修复全部检查失败，再提交推送”，本轮按该授权继续修复 lint、复现并修复失败用例，再执行 typecheck、lint、规则门禁与全量测试。按工作流数据层、页面链及共享组件分工修复，保持原数据与导航合同，不通过关闭规则或弱化断言过关。全部检查通过后提交推送；不得将本轮记为 R16 实服签收完成。`notes/plan-workflow-r16-signoff.md` 保留 blocked，6 项实服主键缺口仍按原证据保留，本轮未重放实服写入。
  - **已修复并定向验证。** 工作流数据层 44 项及页面/测试 9 项 lint；3 个脚本测试的类型边界；运行详情跳转测试按应用路径和导航身份补齐夹具。API 行按钮改传完整视图字符串键，公共占位符解析不遍历运行实例，并保护普通对象/数组循环、共享引用、源对象及稀疏空槽；API 与占位符 53 项、渲染消费者 64 项通过。设计工作区补回标准错误提示，关系 57 项及共用错误路径 6 项通过。工作流数据层 16 文件/40 项、运行页与详情 30 项已分别复验通过（初跑中 1 个路由夹具失败，修正后 2 项重跑通过）。
  - **生成与集成门禁。** 正式 `generate:class-model-surface` exit 0，补齐此前漏生成的 52 个源码 shard；本轮生成物差异共 93 文件。semantic gaps 3901 → 4230，新增 329 项仅来自新增 shard，属于被扫描后显露的既有缺口，未宣称已解决。随后 `pnpm run verify` 全链 exit 0，日志 `cache/commit-fix-verify-20261116.log`。
  - **字段循环修复。** `cache/commit-fix-all-tests-20261116.log` 在 631 项通过后遇到字段查询/销毁循环并中止。`DataSpaceModelFields.vue` 的加载身份已移除 `revision`，保留模型/显式字段身份及 Idle 失效后的重读；3 项有界回归加 2 项原阻塞用例均通过（`cache/field-workspace-revision-green-20261116.log`），覆盖草稿保留、模型/字段切换、解锁与增删字段。再次正式生成后，`cache/commit-final-verify-20261116.log` 对应完整 verify exit 0。
  - **完整测试结果及剩余修复。** `cache/commit-final-all-tests-20261116.log` 已完整结束：565 文件中 563 通过、2 失败；9,972 项中 9,953 通过、19 失败，耗时 996.48 秒。19 项均为报表/维度测试 mock 仍返回字符串，未遵循正式 `Ref<string>` 的 `viewKey` 合同；已统一修正，工作流两个 mount mock 同步对齐。另将报表、应用管理、入驻、我的授权申请和授权申请列表共 7 处按钮绑定改为 `viewKey.value`，不改变公共 runtime、权限或保存行为。报表目录/应用管理/授权申请 5 文件 65 项、维度 10 项、工作流 mount 3 项均通过；新增按钮完整键与应用管理刷新重查、同页显示更新回归已验证红转绿。日志为 `cache/feature-binding-green-20261116.log`、`cache/commit-ready-flow-mount-20261116.log`。修复后已正式刷新 ClassModel，并完成下述最终验证。
  - **最终提交门禁。** `pnpm run generate:class-model-surface`、`pnpm run verify`、`pnpm run test:run --maxWorkers=6 --silent --reporter=verbose` 全部 exit 0；对应日志 `cache/commit-ready-class-model-20261116.log`、`cache/commit-ready-verify-20261116.log`、`cache/commit-ready-all-tests-20261116.log`。最终根级全量为 **565 文件、9,973 项全部通过**，耗时 902.15 秒；仅关闭调试日志输出，未改变测试范围、断言、超时或规则。修复与生成物已独立复核，`git diff --check HEAD` 通过，219 个待提交文件的高置信凭据模式扫描无命中。本条随本轮检查点提交，推送目标 `origin/codex/spark-data-s1-command-safety`；**R16 的 6 项实服主键缺口及 blocked 状态保持，自动化通过不等于实服签收**。

<a id="appworks-full-migration-20261116"></a>

## 2026-11-16 当前项目重核与完整 AppWorks 迁移计划

状态：实施中（用户已要求按本方案持续迭代；I01至I10已形成提交推送检查点，完整20包继续实施；整体验收未完成）。本节是当前唯一总计划；前文各轮记录保留其日期、范围及原始证据，不自动沿旧编号继续实施。

- 本仓基线：`b9c14db6b10c52fcd8554b9eea319a4c979e633c`，单一目录 `D:/SPARK_AppWorks`；此前提交检查点已推送。
- 固定参考：`E:/r/sparkproject` 提交 `1147b00ee53a1476d4ee715c61368b453a215192` 的 `apps/appworks`，473 文件；参考仓当前 HEAD 的该目录已撤除，不能据此清零迁移范围。
- 本轮已取得只读服务端证据：历史证据「D99 蓝图及授权导航快照」— 路径 `evidence/appworks-migration-blueprint-20261116.json`（当前仓库未保留）。应用目录为 `DataSchemaManage / 元数据管理`，蓝图根为 `软件工坊[AppWorks]`，应用/根 ID 均为 `D99A1DCE9894698799101EFD70F8FC76`。正式蓝图查询校验到91个唯一且归属匹配节点；授权菜单返回58个唯一节点。
- 完整20包分母及四文件目标保持。现行增量入口包含 5 个 mp-open 页面及日志查看页。渠道概览及其余增量的现行证据见 [D99 增量入口实服复核](ledger-history-part-03.md#d99-added-entries-20261125)。各入口的业务验收依本节终点执行。

### A. 交付目标、依据与实施边界

**目标**：在当前 SPARK 底座上承接完整20包业务语义，保留蓝图URL及业务页面层级，补齐正式数据、取消/异常、运行消费与原页面交互；随后沿同一标准流程完成业务四文件化。原生 Vue 是可验收的中间阶段，不能包装整页 Vue 代替配置驱动。PDF与四文件工作台属于已确定范围，不能因参考目录未含对应独立业务页而删除。

依据分三层：历史证据「项目与蓝图核对报告」— 路径 `research-appworks-migration-current-state.md`（当前仓库未保留）、历史证据「473文件及页面/场景/路径处置清单」— 路径 `evidence/appworks-migration-inventory-20261116.json`（当前仓库未保留）、历史证据「逐域源码与测试证据」— 路径 `evidence/appworks-migration-domain-audit-20261116.md`（当前仓库未保留）。清单的全文件枚举用于防漏，关键业务链源码审计用于确定下列任务；枚举不声称对每一行代码完成语义验收。

本仓为8个 SPARK 功能包、1个 Vite 插件和应用壳；50个已登记页面、39个场景。D99是本次参考应用，当前前端仍支持多个应用。设计蓝图91节点与本会话授权导航58节点分别保留；47条有URL的蓝图记录中37条精确匹配本仓注册，10条未匹配、对应9个唯一URL。31个空URL的功能节点须按嵌入宿主和语义消费者核定，不能直接计缺页。上述数值均不是业务完成率。

**执行约束**：只在 `D:/SPARK_AppWorks` 主仓工作，服务能力由正式部署核验。所有业务数据经 SPARK Data，文件 owner 位于来源适配内部。保留现有权限守卫。新增治理按根规约第 7 节另行明确具体范围及正式服务前置。未知结果保留原命令或目标核验。普通保存只提交本次捕获变更，数据库与文件分别确认结果。

<a id="appworks-20-package-acceptance"></a>

### B. 当前20包差距、责任与业务验收

编号沿用前文 N1 的 20 包。每行列出本轮可核对的阶段状态。「已验」限定于列出的隔离用例或历史实服证据，整包签收须达到同一行的验收终点。「待实施」归对应源码责任层。「待服务承接」须取得正式协议或权威证据。「待实服」须在指定环境按正式身份执行并独立复核。

**2026-11-28 验收表复核。** 编号 01–20 全部在表内。19 包保留待实施项，20 包均保留待服务承接和待实服项。第 13 包 PDF 的后续已列为服务承接及实服，正式任务键、完整结果和下游消费仍开放。新增入口按正式登记及现行加载器核对，申请管理、模板目录、视频号渠道和我的小程序从获授权的 D99 节点装配独立工作 Dataset Plan；渠道概览的正式模型和 Plan、日志查看的场景及授权查询尚待承接。范围计数以表内明确状态为据，各项可以并存。 [六入口正式来源](ledger-history-part-03.md#d99-added-entries-20261125) [SmartBid Page11–14 验收证据](ledger-history-part-01.md#d849-parent-child-acceptance-evidence-20261128)

| 包 | 已有可复用能力 | 必须完成的迁移任务与责任落点 | 整包业务验收终点 | 现行状态与下一关口 |
| --- | --- | --- | --- | --- |
| 01 宿主与系统入口 | 应用作用域、导航、页面注册、PageRuntime 和共享场景 | 逐节点核蓝图身份、原 URL、真实宿主与空 URL 嵌入关系。统一承接新增入口并保留原 URL，覆盖按需装载、切应用取消旧异步、返回重开及实例释放。同路径不同主场景已在报表、流程模型确认宿主断点，按正式身份和伴随场景合同收敛。[现行证据](ledger-history-part-02.md#d99-system-page-scenarios-20261125) | 从正式菜单进入同一节点、应用与场景。刷新、深链、对话框、多个工具空间及切换后保持身份一致，失效查询不能继续编辑或保存 | **已验（隔离）** 父子导航、目录代次、系统伴随页和正式文件拒绝。 **已验（实服只读入口）** 六个新增入口中，申请管理、模板目录、视频号及我的小程序已接主仓并取得实际授权直链证据。 **已验（工程）** 原登录、退出及续期在传输前核原认证证明。根门禁和分段全仓 782 套、13,501 项通过。候选提交 `5caaab27f4007b2bc80439c1a7cbed7f158b70c4` 已生成、未推送，部署版实服复核仍待授权。 [原认证派发证据](ledger-history-part-02.md#aw01-authentication-dispatch-owner-20261130) **待实施** 渠道概览、日志查看和备用节点。重新进入原地址造成的跨应用错域已隔离复现，路由提交范围待审。 [当前地址对照](ledger-history-part-01.md#aw01-repeat-current-route-during-switch-20261130) 复合原生入口的原首读被同键后继查询替换，隔离候选通过，实施范围待审。 [首读对照](ledger-history-part-01.md#aw01-native-required-initial-query-20261130) **待服务承接** 平台个人入口及上述两个新增入口的正式读取模型。 **待实服** 其余入口及各业务终点。 [新增入口证据](ledger-history-part-03.md#d99-added-entries-20261125) |
| 02 应用、菜单与蓝图 | 应用CRUD、部分成功/未知回执、导航及蓝图基础/导航/数据/原型四区 | `src/views/features/application`及应用资源：补需求DOCX导入的实际挂载与输入校验、蓝图到工具设计/发布/预览的可达链；`project-blueprint-document.ts` 的直接提交包装收敛到正式命令资源，补文档任务→产物→下载/失败核验；关联删除按实际依赖处理。参考导出/报价管理自身有占位，单列产品未交付项，不当作原有成功功能 | 独立应用创建→菜单/模型/页面关联→保存重开→运行导航消费；取消不改正式数据；文档导入及生成有可打开产物和目标身份；共享引用删除不误伤 | **已验（隔离）** 应用记录局部编辑、原工作工具创建补偿及发布读取。 **已验（工程）** 应用地址回读验证原行键及地址字段可读后才提交门户。 [原行权限](#aw08-application-address-readback-visible-key-20261130) 企业默认应用首读、回读归属已隔离复验，服务合同及实施范围待确认。 [原企业对照](ledger-history-part-01.md#aw03-enterprise-default-identity-20261130) **待实施** 需求对话框可达和文档任务正式闭环。 **待服务承接** 附件、条件提交及文档产物。 **待实服** 创建至运行。 |
| 03 企业与应用申请 | 企业目录、入驻命令、授权申请及审核页、当前状态范围与 DataView 保存。无应用目录和三场景读取已有更新证据 | 企业授权对话框需补申请、审批、拒绝、初始化、失败重试、重新授权和撤销原因的完整状态语义。共用提交回执已接入，继续核待审重开状态、服务端条件提交和两方正式请求键。逐状态核正式服务字段与合法命令，恢复原主从交互并补整页装载测试。 [现行证据](ledger-history-part-02.md#governance-directory-application-auth-20261125) [状态机对照](ledger-history-part-02.md#governance-app-auth-operation-contract-20261125) | 申请→审核→初始化成功/失败→目标企业进入应用。撤销与重申有持久说明。跨企业身份切换、取消、异步失败不能误授权或显示别家数据 | **已验（隔离）** 三场景各持原输入，入驻初始化只派发一次，按同一企业键确认并独立重开。应用和模块授权按原批次核验，模块目标独立重开及另一企业记录保留已在隔离服务验证，主仓根门禁、生产构建及 12,884 项全量通过。 [原回执阶段](ledger-history-part-02.md#shared-save-consumer-boundary-20261127) **已验（工程）** 47DA 我的申请、C06D 审核与 0221 申请工具已入库。共享工具的未决提交重开、目录作用域、命令首次读取及入驻确认已通过 13,067 项全仓或对应净版验证。 [提交及证据](ledger-history-part-01.md#appworks-0221-admission-scoped-commits-20261127) **已验（隔离）** C06D 同键待审详情核当前范围，失效时零暂存及零业务写入，原拒绝回执可只读核验。 [待审范围](ledger-history-part-02.md#c06d-pending-detail-scope-20261128) 企业默认应用的当前登录企业键与正式目录行键映射待服务确认。 [原企业对照](ledger-history-part-01.md#aw03-enterprise-default-identity-20261130) **待实施** 授权对话框剩余状态分支及明确未应用时的原批次清理。五个正式入口已隔离复现同键后来草稿丢失，公共与宿主范围待审。 [原草稿对照](ledger-history-part-01.md#aw03-application-auth-original-draft-cleanup-20261130) **待服务承接** 入驻任务原请求和可查询终态、跨企业同请求键、条件提交、拒绝原因归属及合法状态转换。 [申请方拒绝回读反例](ledger-history-part-02.md#aw07-app-auth-rejection-reason-readback-20261130) **已验（实服只读）** 两次独立实例之间原企业键和已有审核状态一致。 **待实服** 当次平台人员正式入口授权、指定企业初始化受理及精确回读、新实例最终状态和双会话授权消费。 正式数据库准备阶段的零派发已隔离复验，公共实施待审。 [原派发证据](ledger-history-part-01.md#aw03-formal-save-transport-owner-20261130) |
| 04 数据空间目录与设计 | 单目标ID、元数据DataSet、模型/字段/命名视图/关系/级联/参数及文件适配；本次字段循环和错误提示已修复 | `src/platform-adapters/data-space`、`data-set-management/design`：逐项验数据库正式模型字段+pagedata视图/关系装配、分层按需加载、改什么存什么、改名/删除引用及部分结果。保留原生`resourceRelations`与输入级联的区别；聚合只用后端已支持合同，不前端拉全计算。补发布后模型来源跟随、旧实例重验及来源同步删除的服务合同。[来源变更证据](ledger-history-part-02.md#publication-model-source-evolution-20261125) | 同一目标空间设计→分来源保存→关闭重开→真实业务页面绑定消费；未加载定义不被删；跨空间同名模型、关系/级联、未知结果和取消均可解释并验证 | **已验（隔离）** 选中主键集合的 Plan 生成、装配和查询，元数据已有局部实服回读。工作区已验 v1 生成拒绝失真默认项，原工作定义可保存重开。关系已确认回执在画布读取故障下仍可见，后续草稿可独立提交。 [运行 Plan 证据](ledger-history-part-02.md#runtime-plan-view-defaults-20261127) [关系回执](ledger-history-part-01.md#aw03-relation-saved-graph-readback-20261128) 资源注册隔离验收已覆盖原新增键、完整分项、回读失败与独立重开。 [资源注册](ledger-history-part-01.md#aw03-file-resource-registration-20261128) **待实施** 工作 Plan 生成前的正式结果与字段证明、其余查询配置与发布后重验。 [字段权限及查询替换反例](ledger-history-part-01.md#aw03-runtime-plan-metadata-field-permission-20261130) **待服务承接** 固定版来源和字段变更条件。 **待实服** 设计对业务消费。 |
| 05 数据库与表视图 | 服务器注册、数据库/表/视图目录、建表设计、复制删除及元数据同步 | `database-management`与数据库资源：现有请求已移除 `rowid` 回退，继续核服务返回键的跨页唯一性、字段投影、实际资源权限与请求执行域；按明确服务能力完成 DDL、同步及失败回读。[现行证据](ledger-history-part-02.md#d99-physical-preview-20261125) | 正式服务器→库→表/视图→字段/数据预览；创建、修改、同步结果能由正式元数据及消费端读回。无稳定键时只读，数据源或权限失败明确呈现 | **已验（留存实服）** 部分正式物理数据预览。 **已验（隔离）** 服务器目录工具及原回执。 [目录工具](ledger-history-part-02.md#parallel-directory-tools-20261126) **待实施** 复制、DDL 和同步细节。 **待服务承接** 跨页稳定键及部分操作结果。 **待实服** 变更、独立重开及下游。 |
| 06 字典 | 设计/条目独立界面、六字段数据、DataView 查询编辑取消；已实服对账下游 8 组选项与一个正式引用 | 字典与服务责任方确认定义归属、完整引用范围、整删条件、并发及定义/条目各自回读。保持整删守卫，设计保存只提交定义，条目保存只提交条目。[现行实服证据](ledger-history-part-02.md#d99-dictionary-consumer-20261125) | 设计→条目维护→下游选择消费→重开；被引用拒删且指明依赖、无引用整删后正式定义和应删除内容一致，取消及部分结果可核验 | **已验（留存实服）** 八组选项、单个正式引用。 **已验（隔离）** 字典目录工具。 [目录工具](ledger-history-part-02.md#parallel-directory-tools-20261126) **待实施** 依引用整删和相关状态反馈。 **待服务承接** 完整引用与并发删除。 **待实服** 定义及条目独立写回。 |
| 07 维度设计 | 六个工作区覆盖来源、映射、事件、规则、维度和字典分类。来源及事件锚点通过原可读行打开蓝图节点，主仓实挂载已覆盖跨应用同名节点与失效行 | 补后端授权范围内统计、来源启用的状态和交互及正式物理约束。设计和草稿保留各自提交范围，正式启用另验 | 来源或规则配置 → 按原键保存重开 → 实际投影、事件和下游消费。节点动作继续复核当前行、应用切换、原目标和正式入口 | **已验（隔离）** 打开来源节点、原来源和规则的部分消费者。 **待实施** 正式启用相关交互。 **待服务承接** 统计、归属及启用合同。 **待实服** 节点跳转、事件和正式准用证据。 [节点动作](../../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue) [隔离挂载](../../../tests/runtime/application/dimension/dimension-design-page.test.ts) |
| 08 编码 | 分类及分段、日期/父编码/顺序号/固定串、示例、初始化和编码资源 | 补整方案删除及引用核验；第 10 包需正式建行领码合同和规则授权，未知分配只核验原请求。按实际来源恢复应用、库、表、视图、字典选择。[现行实服证据](ledger-history-part-02.md#workflow-code-creation-contract-20261125) | 方案→示例→初始化→业务记录取得编码→正式唯一记录回读；父子/并发/空候选/失败无重复发号；整删与引用保护成立 | **已验（隔离）** 编码主回执先于分段，跨域拒绝。 **待实施** 整方案删除和来源选择。 **待服务承接** 正式分配、授权与原请求结果。 **待实服** 并发领码及下游行。 |
| 09 逻辑视图 | 参数、来源、字段、过滤、连接及预览；已实服按原键重开工作设计并识别正式下游模型 | 确认来源入参责任、重复输出定义及场景运行绑定；当前发布仅接无子表的单根表，层次、聚合、去重与表达式须按服务能力分别验收。整删、改名与历史 `SaveView` 原结果恢复继续开放。[现行实服证据](ledger-history-part-02.md#d99-logic-view-consumer-contract-20261125) | 每类获服务支持的配置保存→发布→正式读取及业务查询；不支持项明确拒绝；旧未知结果核清后才判是否可重试；重命名/删除不留错误引用 | **已验（留存实服）** 工作定义同键重开、下游模型定位。 **已验（隔离）** 目录工具及正式字段权限。 [挂载回归](ledger-history-part-02.md#parallel-design-submission-20261127) **待实施** 发布覆盖与整删。 **待服务承接** `SaveView` 原请求、层次及聚合。 **待实服** 正式发布消费。 |
| 10 数据工作流 | 六类节点query/copy/add/edit/delete/merge、图/来源/布局/测试等 | `workflow-definition`领域先解除业务编码未确认造成的创建阻断，补整流删除、Cron 辅助及完整触发；核操作节点 `SystemData` 正式值、原执行结果及作用域。合并和执行归数据层命令。[现行实服证据](ledger-history-part-02.md#d99-data-workflow-execution-preflight-20261125) | 新建→节点/连线/字段配置→保存重开→触发/测试→真实输入输出及失败定位；merge等服务差距单列，未知执行不重放；删除覆盖引用/配置边界 | **已验（隔离和留存样本）** 目标流程及节点配置，触发表选择、条件字段、Cron 候选采用和原行保存已有隔离证据。 [Cron 验收](ledger-history-part-02.md#workflow-cron-assistance-20261126) **待实施** 触发执行和整删。 **待服务承接** 编码、merge 与执行契约。 **待实服** 创建至流程输出。 [触发配置证据](ledger-history-part-02.md#workflow-catalog-formal-view-identity-20261126) |
| 11 JSON与文件管理 | JSON新建/导入/编辑保存、单文件上传下载删除与原字节核验 | JSON 整定义删除待补，定义与文件分别确认。企业文件目录需核无应用 scope，原数字登记主键及文件大小需正式合同。核租户、路径、共享引用与并发。[现行实服证据](ledger-history-part-02.md#d99-json-and-file-readback-20261125) | JSON/文件创建→编辑→回读→下游消费→删除；下载字节与原件一致；覆盖冲突/取消/失效身份及分来源失败成立 | **已验（隔离和留存样本）** 目录、文件原字节与部分 JSON 保存。新增确认后目录受阻、后到草稿保留和只读重试已有固定版工程证据。候选提交 `745971842bda15c8c14a4fd01330ef5f499b4968` 已普通快进到 `origin/main`。 [目录回读](ledger-history-part-01.md#aw03-confirmed-directory-read-20261130) **待实施** JSON 整定义删除。 **待服务承接** 原数字登记及企业无应用范围。 **待实服** 分来源与业务消费。 |
| 12 Excel导入 | 配置树、模板上传发布、字段转换、业务编码及子树删除。布局由原节点视图单独保存，方案转换开关已有独立保存和重开隔离用例 | 补整方案删除、示例和布局查找选择细节。区分引用选择与目标选择，视图目标须明确正式写入合同。模板清除、原文件保留及多阶段未知结果按原命令核验。 [现行实服证据](ledger-history-part-02.md#d99-excel-import-readback-20261125) | 模板→多组/多表/字段/转换配置→上传实际工作簿→业务行/编码/回执/归档结果→重开消费。核无效行、部分成功、取消和整方案依赖清理 | **已验（隔离和留存样本）** 模板、节点、字段和规则的部分回读。布局只提交原节点，转换开关只提交原方案。原规则回执中断时按原键核验，业务写入保持一次，在独立实例读到已确认值，保留旧实例后来草稿。 [原回执阶段](ledger-history-part-02.md#shared-save-consumer-boundary-20261127) 新增方案与编码确认后，目录受阻和只读重试已有固定版工程证据。候选提交 `745971842bda15c8c14a4fd01330ef5f499b4968` 已普通快进到 `origin/main`。 [目录回读](ledger-history-part-01.md#aw03-confirmed-directory-read-20261130) **待实施** 整方案删除、布局查找和示例，工作簿执行的正式命令 DataView 与业务输出消费者。 **待服务承接** 方案身份、转换规则版本、View 目标写入、结果主键及失败分项的正式服务合同。 **已验（实服只读）** 原方案键和模板路径在新的目录实例中按键读取一致。 **待实服** 规则保存重开，实际工作簿执行后按正式键读业务行、编码及归档。 [正式编辑用例](../../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.test.ts) |
| 13 PDF专题 | 四文件规则目录和设计页、规则创建、正式文件与任务 command DataView、服务限制及历史/结果/恢复视图。实服已验规则回读、执行准备与历史读取 | 原请求在正式恢复视图实读返回业务码 404，无任务键。服务责任方核对原提交域内的入账与任务关联。文件输入及上传字节、逐条规则结果、下游消费和失败恢复继续验收。规则整删的正式命令及引用影响待核 | 真实 PDF→保存规则→执行→可核对字段/位置/错误→下游业务消费。空/坏/多页文件与未知执行有确定状态。[现行实服证据](ledger-history-part-03.md#d99-pdf-inspection-20261125) [回执隔离对照](ledger-history-part-03.md#pdf-history-result-proof-20261125) | **已验（留存实服）** 部分规则、执行准备及历史。 **已验（隔离）** 历史页与总数、完成态与文件明细的一致性。 **待实施** 执行准备、历史详情和冷恢复的本次查询归属，合版候选已有挂载证据。 [四个读取点](ledger-history-part-03.md#aw08-pdf-execution-preparation-20261130) **待服务承接** 原请求的权威接纳及终态、跨实例任务映射及规则整删。 **待实服** 原文件、执行和下游。 |
| 14 外部服务/API | 接口配置、参数、输出及调用命令。已实服读取同键提供方、认证接口配置及样本参数输出 | 原命令同次完整参数证明已有工程回归。空回执与原命令批次清理已通过根门禁、挂载回归和独立检出测试，以 `d17b1401`、`3bb5d7cc` 入库。正式调用回执、未知结果恢复和输出消费继续验收。 [原命令回执](ledger-history-part-01.md#registered-interface-exact-command-receipt-20261127) 异常回执分类已在主仓修订，根门禁及全仓 13,469 项通过，待入库和实服。 [原批次与零重发](ledger-history-part-01.md#registered-interface-transport-receipt-20261130) 新增 mp-open 五页按正式来源关口补全。[现行实服证据](ledger-history-part-01.md#d99-registered-interface-input-proof-20261125) | 参数→调用→真实响应及业务结果→输出模型→消费。切换目标保持数据和结果隔离。mp-open 五页逐一验正式入口、查询或状态转换、回执与下游消费 | **已验（隔离）** 服务商基础配置四文件、跨服务商重开、原核验零重写及旁支草稿保留。 [挂载证据](#provider-configuration-page-tool-20261126) **已验（主仓实服只读）** 申请列表、筛选和原键详情，微信与抖音模板目录的稳定分页，视频号运营号读取及专用账号拒绝与重试，我的小程序账号关系及迟到回包隔离。 **已验（主仓实服只读）** 我的小程序候选浏览、分页和重开，固定版工程门禁在跑。 **待实施** 渠道概览、模板维护与同步、安装与审批及输出结果消费。 **待服务承接** 概览阶段投影、正式企业显示及筛选字段、接口参数类型输出和动作结果合同。微信与抖音各有通过、驳回的线上线合同，个人动作授权和原状态条件仍待核。 **待实服** 视频号专用账号授权成功、正式动作回执、精确重开及产物。 [新增入口证据](ledger-history-part-03.md#d99-added-entries-20261125) [参数类型](ledger-history-part-01.md#registered-interface-parameter-type-20261127) |
| 15 报表 | 报表头、启用版本和按键重开已取实服读取证据。模型关联、启用与删除已有源码 | 先对齐两入口的正式主场景和报表引用的空间权限。恢复 `src/views/ReportManage/ReportDesign/index.vue` 与 `ReportViewer/index.vue` 业务入口及标准引擎宿主。沿现行 SPARK Data 承接 ReportHost/Stimulsoft 所需模板上传、设计保存、预览、导出与当前版本消费。[现行证据](ledger-history-part-02.md#d99-system-page-scenarios-20261125) | 报表→版本→模型/字段→模板设计/上传→保存重开→授权数据预览→导出可打开文件。核旧版本、启用版本、取消、覆盖冲突、脚本资源失败与正式运行数据 | **已验（隔离和留存样本）** 报表与版本的部分回读。 **待实施** 设计和查看入口。 **待服务承接** ReportHost 的 `.json` 版本、授权预览和运行器导出。另有服务端 `.docx` 合并端点的参考源码，两种模板及产物分别验收。 **待实服** 授权渲染、合并回执及可开产物。 [两条合同](#report-rendering-export-contracts-20261127) 正式数据库准备阶段的零派发已隔离复验，公共实施待审。 [原派发证据](ledger-history-part-01.md#aw03-formal-save-transport-owner-20261130) |
| 16 业务审批流程 | 模型目录、设计图、局部面板、待办/办理/详情/监控入口；已实服按键读取模型图及设计文件。办理准备、业务详情、选项与命令已在隔离环境验证原实例、模型和所需业务行归属 | 确认 `WFOBJ_FLOW_FORM` 正式来源键并恢复运行工作台装配。补节点候选/输入输出/提示/按钮/提醒、连线条件/退回/自动提交/时间/表单、表单关联完整 CRUD。文件、模型和关联分别确认。办理、加签与退回统一经命令资源，补选人、通知、回调、嵌入表单身份和移动交互。[现行证据](ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) | 正式模型设计→发布/重开→发起→业务表单保存→选分支/人/通知→办理/退回/加签→待办/历史/监控一致。PC/移动均验。R16 历史失败逐项复核 | **已验（隔离和留存样本）** 部分设计、办理入口及正式归属。审批设计工具的真实父入口已在隔离环境证明原目录回读与实例释放。 [审批工具](ledger-history-part-02.md#parallel-design-submission-20261127) **待实施** 图编辑、选择、表单及移动端。节点授权结果接纳后的失效与两条保存入口已隔离复现，保存 owner 范围待审。 [授权派发反例](ledger-history-part-02.md#aw08-approval-node-auth-after-acceptance-20261130) **待服务承接** 表单正式键、通知和回调。 **待实服** 设计至处理全链。 |
| 17 组织、岗位与用户 | 无应用作用域的三类正式只读投影、人员多任职分页实服读取及用户选择标准组件 | 维护 CRUD 在本包不适用。核组织树、候选范围、正式身份映射及不同场景作用域。用户选择的组织分支/含下级/未分配/搜索/多选/移动缺口回标准组件。[现行实服证据](ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) | 正式租户查询→分页/筛选→负责人/审批办理人等消费者；空候选不得放宽为所有人，不可读字段不泄露，切实例清旧选择 | **已验（留存实服）** 组织与多任职分页，D99 应用负责人单样本在本人原候选与组织任职按原键一致。无应用企业目录已核 `Prowid → DepID` 和按机构过滤任职。未分配投影已验隔离装配下的实服分页、姓名筛选和按原人员键重开，正式入口接入仍待实施。 [原键读取](ledger-history-part-02.md#d99-application-owner-person-key-readback) [机构筛选](ledger-history-part-02.md#d99-organization-hierarchy-readback) [未分配人员](ledger-history-part-02.md#d99-unassigned-people-service-readback) **已验（隔离）** 取消、关闭、替换、显式确认清空及原调用释放。 [生命周期](ledger-history-part-02.md#person-selector-lifetime-20261126) **待实施** 候选和移动交互。 **待服务承接** 当前人完整范围与同键映射。 **待实服** 原用户选择及审批消费。 [选择器回归](ledger-history-part-01.md#person-selector-cancel-20261126) |
| 18 系统运维 | BUG、缓存、恢复、监控及详情/办理跳转 | BUG正式字段能力及写回；缓存单键删除未知核验；恢复正式唯一主键与实际业务结果；新增日志查看页已对照当前接口登记，蓝图 `conid` 为空，待取得正式数据身份、分页和产物合同 | BUG变更回读；独占目标缓存删除结果；恢复后业务行可查且目标准确；监控跳同实例；日志正式范围筛选、链路完整性及输出 | **已验（工程）** 当前流程页按可读创建人原值过滤并按单值显示，办理和详情保持原流程键。根门禁和全量通过，待入库。 [原键证据](ledger-history-part-01.md#aw08-flow-monitor-creator-exact-key-20261130) **已验（隔离）** 缓存与恢复部分入口。恢复登记按原应用、库和表核撤销与回读，工程已验并推送，实际业务结果待实服。 [原目标证据](ledger-history-part-01.md#aw08-recovery-registration-target-20261130) **已核（部署文档）** 日志搜索、TraceId 链路、当前进程队列指标分别登记。 **待实施** BUG、缓存、恢复其余业务和日志。 **待服务承接** 日志正式数据身份、当前人授权及脱敏、命令回查与恢复键。 **待实服** 分支真实结果、原业务行恢复撤销与监控定版回归。 [新增入口](ledger-history-part-03.md#d99-added-entry-reference-20261125) |
| 19 治理与授权裁决 | 功能标签和既有查询保存守卫，正式脱敏规则页及三个持久引用来源已取实服读取证据 | 功能标签、导航/数据空间授权及用户应用授权按正式服务合同和批准范围推进。脱敏补引用保护、样例与运行规则合同、保存及导出的实服验收。[现行实服证据](ledger-history-part-01.md#d99-desensitization-consumer-references-20261125) | 配置维护与服务运行权限分别核验，覆盖表、行、字段、操作与查询失效。规则缺失、已引用、跨域及独立重开均可验证。完成须逐项清零差距或取得明确范围裁决 | **已验（留存实服）** 部分正式脱敏引用的可读范围。 **待实施** 标签及设计态引用保护。 **待服务承接** 配置权限、运行裁决和撤销。 **待实服** 当前人全链。 |
| 20 工作台与四文件推广 | 工具三文件和共享场景、PageRuntime、正式 workbench 读取，Agent 新建/删除/首次发布数据链 | 逐入口验蓝图需求、布局、数据、脚本、样式、预览及发布。Agent 先确认实际部署目录和内置定义正式身份，收敛本地根/节点输入并验证运行消费。逐包四文件化，清理被替代的页面通用 TS 与整页包装。[现行实服证据](ledger-history-part-01.md#d849-workbench-agent-file-and-instance-20261125) | 蓝图选页面→完整工具调用→三文件和共享 pagedata 保存重开→独立运行消费。多实例样式及状态隔离。Agent 首稿→配置→首次发布或更新→实际运行→整目录删除保护 | **已验（隔离和留存读取）** 工作工具原归属、快照、发布锁等待与当前发布读取。 [发布锁隔离证据](ledger-history-part-01.md#aw01-publication-lock-ownership-20261128) **已验（工程）** 原编号分配时复核面板归属，晚到原回执可由有效面板接续。 [快照证据](ledger-history-part-01.md#aw01-publication-snapshot-panel-ownership-20261130) 编号登记后的 HTTP 终检及未派发分项已有进程内候选，公共接口范围待批准。 [派发证据](ledger-history-part-01.md#aw01-publication-snapshot-http-dispatch-20261130) 工具目录删除和创建补偿已接入正文草稿保护，根门禁和同指纹分段回归已验。 [目录删除与补偿](ledger-history-part-01.md#aw03-tool-file-cleanup-preserves-drafts-20261130) 四文件预览的原执行域和本实例连续文件／投影读取已过根门禁与分段全仓，待入库及实服。 [四文件预览](ledger-history-part-02.md#aw01-preview-own-revision-20261130) **待实施** AI 内联交付的同视图原行范围与核验分项已有隔离证据，纳入场景定义公共批次待审。 [内联交付原行证据](ledger-history-part-01.md#aw03-inline-scene-original-rows-20261130) 逐包四文件推广、树侧栏编辑区发布预检及 Agent 入口。原工具与场景快照核验不再受后来工作稿影响的隔离修订已验，发布日志合同及宿主范围待审。 [原快照恢复](ledger-history-part-01.md#aw03-publication-snapshot-recovery-after-work-change-20261130) [侧栏预检](ledger-history-part-01.md#aw12-tree-editor-publication-binding-20261130) 已知节点撤销后的文件与逻辑视图传输终检待实施。 [派发反例](ledger-history-part-02.md#publication-resource-dispatch-after-nav-revocation-20261130) **待服务承接** 版本保留、条件提交、真实工作流。 **待实服** 正式发布独立重开与结果。 工具版本目录原行校验已接主仓，根门禁和分段全仓 782 套、13,503 项通过，待入库及实服。 [版本目录证据](ledger-history-part-01.md#aw08-tool-version-row-proof-20261130) |

<a id="blueprint-document-original-task"></a>

**第 02 包文档任务接续。** 正式登记的三个旧导出入口由共用适配器承接，现有回执止于菜单范围的 `submitted`，缺原任务键和文件定位。应用管理和蓝图工作台分别模拟首次提交已被接收、回执丢失。两个实际宿主在同项目、同文档的下一次点击均再次交给提交适配器，内存替身各观察到两次。应用管理提示结果未确认，蓝图工作台提示失败。共用传输已有零自动重试对照，复点是否引发重复实服任务仍待服务证明。两路挂载反例及原 wire 四项通过，无实服请求。取得正式任务合同后在同一 SPARK Data 命令入口成组接入原结果核验，并按原文件键验独立下载。需求 DOCX 导入另走输入和导入结果合同。 [共用适配](../../../src/platform-adapters/resources/application/project-blueprint-document.ts) [两路挂载对照](../../../artifacts/aw03-blueprint-document-attempt/vitest.config.ts)

### C. 分层实施顺序与可执行批次

沿现有S1—S4责任层推进；仅为本次全量交付补“S5推广与验收”收口名，不改变产品对象。此前冻结证据保留；当前业务证实上游缺口时，只重开对应能力与消费者回归，不能把页面补丁作为冻结层例外。

| 批次 | 先决条件 | 具体任务、主要修改范围 | 本批退出条件 |
| --- | --- | --- | --- |
| P0 合同与范围定稿 | 本次审计成果 | 在本节逐包追加“输入/前置/校验/读取/修改/输出/消费者/失败状态”，标明原实现事实、缺陷、目标、待核。对固定参考的 152 个测试套件逐项映射，同时核 2 个测试支持文件的迁移边界。取得新增 6 入口、PDF 执行及报表资源合同。[当前映射](#reference-test-mapping-20261126) | 每个未恢复用例有责任层、目标路径、服务证据或明确缺口。服务缺口只阻断依赖它的用例，20 包完整保留 |
| P1 / S1 公共数据层 | P0中对应能力合同 | `spark-data` 承接共享读写、原请求核验和结果结算。`src/platform-adapters/resources` 承接审批、文档任务、编码、正式预览及删除依赖，按 `backend-api-contracts` 装配服务合同。 | 真实缺口有回归反例→修复→目标消费通过；覆盖失败/部分成功/身份过期，旧旁路删除；未知结果仍未明确时不放开写入入口 |
| P2 / S2 标准组件 | 对应S1可用 | `spark-component`：按实际用例补人员组织选择、复杂字段/条件/图/报表窄宿主及源选择；完整dataViewKey/成员/字段合同。先查ClassModel目录→概要→指南；源声明变化先正式生成，再查询并同步生成物 | 标准组件实际消费DataView，取消/空候选/权限/切换/释放通过；属性声明、ClassModel、运行一致；页面无重复候选缓存/草稿源 |
| P3 / S3 宿主 | 相关S1/S2完成 | 应用壳/页面注册/运行模型：91节点与31空URL核定；审批嵌入页提供自己的路由与完整flow参数/回调；恢复工作台入口/工具实例；新增URL按原层级落位，不修改服务端导航 | 两个业务子页分别用useRoute与props读取同一正式目标，页签/实例切换不串身份；菜单→页面→数据→返回/重开真实连通；移除已替代旧宿主分支 |
| P4 / S4-A 管理与基础资源 | 对应用例的S1—S3通过 | 顺序01/02/03/17→04/05/06/11→08；完成申请状态、元数据与文件边界、整对象删除及下游选择。各专题保持“原理+方案设计+数据维护”分界 | 每包从原生界面到正式数据/消费者整链通过，并逐项对照参考布局、文案、入口、默认、校验、取消与异常 |
| P5 / S4-B 结构与执行 | P4中数据/编码/选择器已验 | 07/09/10/12：维度投影、逻辑视图发布、数据工作流创建/执行、Excel实际多组导入；按明确服务能力分项落地 | 配置保存、执行结果、下游消费三项分别取证；历史未知或后端未支持项保持未完成，不能前端伪造统计或执行 |
| P6 / S4-C 业务运行 | 对应组件/宿主与服务合同已验 | 15/16/13：报表引擎与产物、审批全设计/全办理、PDF文件→结构化结果；实际引擎资产及服务可用后实施依赖项 | 真实产物可打开、真实流程状态可回查、真实PDF结果可消费；PC/移动/生命周期及错误恢复通过 |
| P7 / S4-D 集成与运维增量 | 相应合同来源取得 | 14/18 的既有 API 与运维闭环。mp-open 五页及日志页逐页接正式数据和状态机 | 逐一验证 6 个入口的浏览器挂载、范围与身份、适用的保存/命令/回执、分页或产物及实际业务消费 |
| P8 / 治理专题 | 根规约第 7、12 节的对应服务前置已核实，具体治理方案已明确批准 | 第 19 包及相关包的功能标签、授权维护与运行裁决按正式权限合同实施。脱敏设计和执行按原模型与服务合同核实 | 配置维护和运行授权各有正式证据，保留原权限守卫，并以当前人、执行域、原授权结果、精确回读及撤销后的消费核验 |
| P9 / S5 四文件推广与总验收 | 每包原生语义及相应S1—S3成熟 | 20负责流程，逐包把页面结构/绑定/事件移到rule，必要编排到script，实例样式到style，共享场景仍为pagedata；先选字典设计+维护和一个复杂执行页证明流程可复用，再按20包推广 | 不包整页Vue；通用数据/权限/编辑/保存逻辑复用且旧实现删除；20包矩阵与所有新增入口完成，整体运行验收通过 |

**字典设计和条目的四文件准备。** 已核原设计、条目维护和共同的 `useDictionaryWorkspace` 装配。设计与条目共享编辑场景但各有独立实例和提交目的。新建定义另有应用选项伙伴空间，条目维护另有原 AI 宿主、候选与忙碌关闭保护。推广时从同一工作区的 PageRuntime 消费 PageTool，将表单、列表、按钮、条目 AI 与实例样式移入各自三文件。用现有 `RendererDialog.footer` 和 `ai-data-entry` 的配置合同，保留目录对关闭、重新打开和待核验原提交的协调。验收须实际重开已保存定义并核条目字段标题，覆盖只编辑设计、只编辑条目及未确认提交继续核验。

<a id="dictionary-workspace-page-tools-20261126"></a>

**第 06 包字典设计与条目工具的隔离实施。** 原目录分别打开定义和条目工具。共同工作区仍装配共享字典场景，并在设计新建时独立提供应用选项伙伴。原表单、条目表格、对话框、排序、AI 入口、按钮和样式由工具文件声明。原工作区继续负责两类保存、取消、关闭、AI 意图和未知回执。实际页面夹具按原键写回设计标题，关闭后新条目实例显示该标题，各次提交仅包含自己的正式视图。 [字典页面回归](../../../tests/runtime/page/dictionary/dictionary-catalog.test.ts)

**共享生命周期回归。** 旧渲染器关闭自动查询后仍会重置已选行。宿主加载模式保留原选择，自动模式继续使用原自动加载与选中规则。晚到的保存只由原工作区代次结算，释放后的页面不接收结果。定向消费者 5 文件、227 项，页面设计门禁 16 文件、415 项通过。 [共享渲染器](../../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue)

**固定版工程验收。** 根 `verify` 与 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0，773 文件、12,667 项通过，测试 722.01 秒，131 份输入指纹一致。组件包类型和 28 文件、227 项通过。正式生成 1,524 份 ClassModel 声明。Vite 隔离构建核两页配置、样式和脚本分片，以及对应 ClassModel 摘要。主仓提交 `8acb6dccd`。服务授权、原回执、按键生产回读、独立消费、整资源删除和其余四文件推广继续按总目标推进。 [度量](../../ai-code-metrics.md#2026-11-26-字典设计与条目四文件)

<a id="excel-designer-rule-composition-20261126"></a>

**第 12 包 Excel 复杂设计器的四文件组合。** 原入口先确认目录方案，随后装配原方案与设计场景。设计器左右栏、标题、三个主标签、版式延迟挂载，以及增强规则、物理目标和引用选择的位置由同一工具规则控制。原 Vue 宿主提供当前运行实例和已有控制器，不再按节点 ID 手工重组整页。逐节点对账确认 16 个原业务区域配置一致。标签切换继续使用原草稿和版式编辑实例，保存、取消及未决提交走原目标视图。 [设计工具](../../../src/views/features/data-platform/semi-structured/excel-import/ui/design-tool/rule.json) [正式回归](../../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.test.ts)

**隔离证据。** 改前主标签没有正式工具节点，改后回归用真实挂载验证两个标签组、原编辑实例和零额外查询或保存。Excel 专项 25 文件、315 项，根类型和页面设计门禁 16 文件、415 项通过。隔离生产构建确认配置、脚本、样式及 ClassModel 摘要。真实模板、工作簿执行、下游数据消费与未承接能力仍按第 12 包验收。

**固定版工程验收。** 根 `pnpm run verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0。773 文件、12,667 项通过，测试 786.39 秒，127 份输入指纹一致。正式生成 1,524 份 ClassModel 声明，核对发布构建中的设计工具分片及 ClassModel 摘要。主仓提交 `5a98f650b`。第 12 包实服授权、模板与工作簿执行回执、按键回读、独立重开及下游消费待验。动态列字典仍缺正式存储与运行消费合同。 [度量](../../ai-code-metrics.md#2026-11-26-excel-设计器四文件组合)

<a id="flow-runtime-detail-page-tool-20261126"></a>

**第 16 包流程运行详情四文件。** 正式原生入口由工具规则安排摘要、头部办理入口、运行轨迹和两类钻取弹窗。运行图读取原设计场景节点及连线视图，步骤弹窗引用同一份表格规则，按原工作台步骤视图派生查询。节点切换为发出视图、关闭节点弹窗后打开连线弹窗、办理导航继续验证同一正式流程实例。Vue 宿主交付当次运行态及已有命令，移除整页按配置节点重组。保留弹窗挂到页面外层的行为，并以组件样式属性保留原间距。 [页面工具](../../../src/views/features/workflow/flow-runtime/detail/ui/tool/rule.json) [正式入口回归](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)

**隔离证据。** 审批专题及流程监控联合 73 文件、749 项通过，最终配置的流程详情专项 6 文件、23 项通过。隔离前端构建核到规则、脚本及样式，ClassModel manifest 和详情分片字节一致。实服监控入口、真实实例、钻取与办理导航的独立重开、真实办理和下游结果沿第 16 包继续验收。

**参考细节对照。** 固定参考 `1147b00ee` 的 `flow-run-detail-page.vue` 中还有步骤待办标识、步骤状态字典标题、开始时间排序、四种连线关系标识，以及强退候选、目标选择与提交。当前详情工具只读保留；当前工作台已登记 `AppendStepStates`，后续需核可否在同一执行域用于详情，按原步骤行和待办记录对账后再完善标准表格。连线显示需核原模型正式字段及标准图组件消费。强退仍需从对应的服务条件、动作许可、原回执和按键读取验收，不能由详情可读推断。 [工作台场景](../../../config/pages/workflow/flow-workbench/pagedata.json)

**固定版工程验收。** 根 `pnpm run verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0。773 文件、12,667 项通过，测试 706.54 秒，102 份输入指纹一致。页面设计门禁 16 文件、415 项通过。正式 ClassModel 生成 1,524 份声明，详情分片只有生成时间变化。主仓提交 `7da09c978`。根门禁使用本进程的 8 GiB Node 堆，前一次默认堆的 ESLint 中止。 [度量](../../ai-code-metrics.md#2026-11-26-流程运行详情四文件)

<a id="flow-detail-step-presentation-20261126"></a>

**第 16 包步骤钻取显示。** 节点、连线和所有步骤沿原工作台 `WFOBJ_FLOW_RELATIONLINE_STEP` 派生视图。开始时间列使用标准服务排序。状态标题消费该工作台已登记的 `AppendStepStates`，字典拒绝时显示原因并继续提供原步骤结果和运行图。待办标签使用本次同一场景的 `WFOBJ_FLOW_Waiting` 查询，按正式步骤主键和流程实例对账，要求被读取字段可见。真实挂载夹具验证同键跨实例不会显示待办、字典拒绝不会消费字典标题。连线关系和强退继续核正式字段、运行能力和服务合同，真实授权、独立重开及业务结果仍待验。 [工具规则](../../../src/views/features/workflow/flow-runtime/detail/ui/tool/rule.json) [实际宿主回归](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)

**连线关系定位。** 固定参考 `1147b00ee` 的 `packages/ui/optional/graph/src/design/flow-submit-edge.ts` 用 `submitType` 决定起点和终点实心标识。仓内 wire `WFMNODEREALATION` 同时声明可选 `submitType` 和 `direction`。主仓设计场景 `WFM_NODE_REALATION@default` 的查询投影暂未声明 `submitType`，标准图的 `edgeLineTypeField` 表达几何线型。下一步须核当前正式关系模型是否登记且可读取提交类型，再协调统一组件呈现及设计、运行两个消费者。 [Wire 合同](../../../backend-api-contracts/common.ts#L713) [设计场景](../../../config/pages/workflow/flow-design/pagedata.json) [图组件契约](../../../packages/spark-component/src/components/containers/data-views/RendererGraph/RendererGraph.props.ts)

**强退接入边界。** 现有办理工作台已实现强退目标必须属于原办理选项，审批命令也要求原步骤和流程实例均唯一。详情读到某一步待办，仍须证实对该步骤的独立动作授权、目标候选及结果核验，才能复用现有工作台命令。 [办理参数核验](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L173) [命令原行核验](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L35)

**固定版工程验收。** 流程专题与监控 73 文件、751 项通过。真实表头点击后，派生视图请求 `Table[0].Fields` 中的 `STARTTIME` 为 `ascending`，原步骤视图排序未变。根 `verify` 与 `test:run` 退出 0，全量 773 文件、12,669 项通过，测试 701.18 秒，104 份输入指纹一致。隔离生产构建核目标分片和 ClassModel 摘要。主仓提交 `bf42c0c47`。本批未操作实服。 [度量](../../ai-code-metrics.md#2026-11-26-流程详情步骤显示)

<a id="workflow-relation-markers-20261126"></a>

**第 16 包连线类型标记。** 从 I13 独立实服输出快照核到 `WFM_NODE_REALATION` 的正式 `submitType` 字段，补进原共享场景查询。设计、运行详情、办理图共用同一标记映射。标准关系图只接受当前原行可读的严格匹配值，呈现空心或实心的起点圆、终点箭头及图例。缺值、未知、隐藏和脱敏时保持普通连线。实际画布验证四类起止标记引用均指向该画布的定义，保留原连线端点、布局、交互和保存链。 [独立输出快照](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-formal-outputs.fixture.json#L69) [场景查询](../../../config/pages/workflow/flow-design/pagedata.json#L85) [标准图合同](../../../packages/spark-component/src/components/containers/data-views/RendererGraph/RendererGraph.props.ts)

**隔离证据与待验。** 标准图、设计、运行详情和办理 44 文件、222 项通过。详情挂载核派发字段并消费关系图例，办理图关闭后重开继续呈现原关系。仍需在当前真实部署按同一正式关系键核字段授权、图例和独立重开。参考还对已通过的连线着色，待按正式步骤与同一关系身份核实。强退仍沿独立动作授权和回执验收。

**轨迹着色取证。** 固定参考 `flow-run-detail-graph.ts` 按 `SendNodeModelId → ReceiveNodeModelId` 配对；两个不同正式关系若端点相同，会同时被着色。当前正式步骤投影有两个端点和 `LastStepID`，未声明原关系行键。复用样式前须取得步骤到关系的正式映射，或取得服务对同模型同端点唯一性的保证，并明确作废步骤的着色语义。 [正式步骤投影](../../../config/pages/workflow/flow-workbench/pagedata.json#L77)

**固定版工程验收。** 标准组件包 28 文件、227 项及页面设计门禁 16 文件、415 项通过。根 `verify` 和全量 `test:run` 退出 0，773 文件、12,670 项，测试 671.44 秒，115 份输入指纹一致。正式生成 1,524 份 ClassModel 声明，验收生产分片及两个相关声明的原字节。主仓提交 `1710c252b` 包含两份相关生成声明及其索引增量。 [度量](../../ai-code-metrics.md#2026-11-26-流程关系端点标记)

<a id="provider-configuration-page-tool-20261126"></a>

**第 14 包服务商基础配置四文件。** 目录工具按原服务商行键挂载配置会话；JWT、请求头、公共参数、认证账号的顺序、字段、DataView 和动作逐项对账一致。`rule.json` 声明弹窗、页签、状态绑定及告警，`script.js` 消费按需加载状态，工具样式在当前 PageRuntime 限定配置区。Vue 控制器承担原查询、工具栏权限、待提交编辑和回执核验，移除了原规则树重组。共享场景及业务保存链保持。 [工具规则](../../../src/views/features/integration/api-management/ui/provider-tool/rule.json) [配置会话](../../../src/views/features/integration/api-management/ui/api-config-page.vue)

**隔离挂载证据。** 原有 API 专项 89 项通过。新增用例在同一目录 PageRuntime 先查第一家请求头，关闭后打开第二家，第二家按原主键查询 JWT，直到切入请求头页签才查询该家的请求头。保留的第一家工具栏回调改前会在第二家的视图创建草稿，配置会话释放后拒绝执行旧动作，改后第二家仍只有原行、无草稿、零提交。继续沿第 14 包验证真实授权、四类正式回执及独立重开。 [实际入口回归](../../../tests/runtime/page/api-provider/api-pages.test.ts)

**固定版工程验收。** API 专项 3 文件、90 项与页面设计门禁 16 文件、415 项通过。根 `verify` 和全量 `test:run` 退出 0，773 文件、12,671 项，测试 655.22 秒，107 份输入指纹一致。正式生成 ClassModel 并对摘要，隔离生产构建核两个相关声明和服务商工具分片。主仓提交 `00560abd8` 含源码、回归及相关派生声明和索引。接口列表工作区仍有一层 Vue 规则重组，后续在原工具内继续收敛。 [度量](../../ai-code-metrics.md#2026-11-26-服务商基础配置四文件)

<a id="api-interface-workspace-page-tool-20261126"></a>

**第 14 包接口列表工作区四文件。** 外部服务商目录按原提供商键打开独立接口工具，标准渲染器直接消费弹窗、侧栏、页头保存、空态和三个页签。原接口编辑、调用输出、输出内容子树，以及 JSON 导入和公共参数绑定规则均逐项比对。关闭交回本次宿主，编辑区按原接口键重建，子弹窗只接收本次打开的实例与正式身份。共享场景和保存路径保持。 [工具规则](../../../src/views/features/integration/api-management/ui/interface-list/rule.json) [运行宿主](../../../src/views/features/integration/api-management/ui/api-interface-list-page.vue)

**隔离挂载证据。** 同次接口页从 I1 切到 I2 后，遗留的 I1 请求头新增回调在改前会为当前视图增加草稿。修订后核当前页面、原父行与目标查询，旧动作留下 I2 原记录，当前工具栏仍能创建 I2 草稿，两次均未提交。正式目录夹具验证三页签入口、样式按实例隔离、无选中时不读参数明细，原关窗无失效脚本错误。API 专项 91 项、页面设计 415 项与隔离生产构建通过。真实接口调用、正式回执和业务输出消费仍待实服。 [实际入口回归](../../../tests/runtime/page/api-provider/api-pages.test.ts)

**固定版工程验收。** 关闭改经原宿主，修正返回类型后根 `verify` 和全量 `test:run` 均退出 0，773 文件、12,672 项，测试 661.47 秒，4,344 份工程输入指纹一致。正式生成 1,524 份 ClassModel 分片，接口宿主无声明内容增量。隔离生产构建核对接口工具分片及 ClassModel 摘要。主仓提交 `ab2fce1d3`。 [度量](../../ai-code-metrics.md#2026-11-26-接口列表工作区四文件)

<a id="data-recovery-page-tool-20261126"></a>

**第 18 包数据恢复动态列四文件。** 标准渲染器直接消费原工具布局、待恢复、已恢复和全部数据三个视图。待恢复和全部数据规则各自声明动态列消费，工具生成只读且禁排序的标准子组件。宿主只提交当前已完成的元数据查询所允许读取的字段和标题，恢复和撤销及原保存核验继续沿原 DataView 与 `DataRecoverySession`。共享场景与三表动作、分页及已恢复表字段逐项比对。 [工具规则](../../../src/views/features/system/data-recovery/ui/tool/rule.json) [运行宿主](../../../src/views/features/system/data-recovery/ui/data-recovery-page.vue)

**隔离挂载证据。** 旧逻辑同表刷新期间继续显示上一轮字段。新逻辑等待当前加载终态，也拒绝总数明确大于已读行数的结果。回归覆盖 T1 到 T2 切换、同表查询在途、部分字段结果及完整结果重新消费。全部数据保留库表输入校验及按标签查询；已恢复表保留六个原字段。专项 7 项、页面设计 415 项与隔离生产构建通过。恢复后的实际业务行、撤销结果和原回执仍待实服。 [实际入口回归](../../../tests/runtime/application/data-recovery/data-recovery-page.test.ts)

**共享分页证据。** `loadPage` 返回两条字段行和服务总数三时，DataView 可见总数三，现有只读结果组装未设置 `countReported`。本次用已有总数拒绝确定不完整的字段集合。公共结果对明确服务总数的标记需回 SPARK Data 层核消费者及分页语义。 [只读结果组装](../../../packages/spark-data/src/query/data-view-local-query.ts#L126)

**固定版工程验收。** 数据恢复页面和读取适配器 2 文件、9 项，页面设计 16 文件、415 项。首轮类型检查发现夹具调用超出当前编译库，替换成原兼容方法后根 `verify` 和全量 `test:run` 均退出 0，773 文件、12,672 项，测试 666.15 秒，4,344 份工程输入指纹一致。生成 1,524 份正式 ClassModel，宿主仅更新时间元数据。隔离生产构建核对动态渲染、双栏样式及 ClassModel 原字节，主仓提交 `c934ea821`。 [度量](../../ai-code-metrics.md#2026-11-26-数据恢复动态列四文件)

<a id="readonly-page-total-proof-20261126"></a>

**SPARK Data 只读分页总数来源。** 原只读结果组装保留数值，`countReported` 未接纳。公共结果在 `loadPage` 提供合法总数时明确标记，服务零行零总数也得到来源证明。完整本地行集合走原语义，投影、权限和原键处理不变。正式查询路径的第二页、空服务页和 PDF 历史三项改前均因标记缺失失败，空本地行对照通过。改后 6 文件、66 项通过，含 PDF 正式装配、数据恢复、字段类型字典等消费，SPARK Data 62 文件、1,471 项及包类型通过。 [公共结果组装](../../../packages/spark-data/src/query/data-view-local-query.ts) [PDF 实际装配](../../../tests/runtime/page/semi-structured/pdf-execution-resources.test.ts)

**暂存版本独立核验。** 只暂存本次三个文件的四个差异片段，保留工作区已有字段投影及其用例。通过同一 Vitest 入口对这三个文件使用 Git 暂存原文，逐个确认加载，2 套件、50 项通过。联合工作区另跑固定版工程门禁和全量。

**固定版工程验收。** 根 `verify` 与全量 `test:run` 均退出 0，773 文件、12,674 项，测试 688.04 秒，4,344 份工程输入指纹一致。正式生成 1,524 份 ClassModel，隔离生产构建核对只读结果分片和 ClassModel 摘要。提交 `f993a43e4` 仅含本次总数标记及回归，原投影增量仍在工作区。PDF 历史真实服务及原任务下游继续按第 13 包验收。 [度量](../../ai-code-metrics.md#2026-11-26-只读服务分页总数)

<a id="report-catalog-page-tool-20261126"></a>

**第 15 包报表目录和对话框四文件。** 原规则将历史版本、模型候选、编辑和新增的数据区域直接声明在各工具节点下。规则对照原目录及九个对话框子规则，保留字段、绑定、顺序和命令语义。工具脚本消费本次弹窗的正式键、组件、回调及实例代次，原 Vue 目录宿主移除对默认渲染的接管。报表头、初始版本、模型绑定、保存与原回执继续沿原 DataView 和各自对话框。 [工具规则](../../../src/views/features/integration/report/ui/tool/rule.json) [目录宿主](../../../src/views/features/integration/report/ui/report-management-page.vue)

**隔离实例证据。** 第一份新增取消后，旧确定回调改前会为第二份派发两笔保存，改后为零并保留第二份草稿。由第二份的当前按钮保存后，独立读取确认其原报表头与初始版本。模型窗口重开时，即使把本次合法候选传给上个窗口的回调也不选中，新回调保持可用。报表专项 3 文件、49 项和页面设计 16 文件、415 项通过。暂存版本复跑 3 文件、48 项，使用原夹具文件和暂存的混合测试文件，已有未提交改动继续留存。报表引擎、真实设计保存、预览、导出及实服回执继续按正式链验收。 [实际目录回归](../../../tests/runtime/application/report/report-management-page.test.ts)

**固定版工程验收。** 首轮根门禁发现测试等待同步回调，修正后根 `verify` 和全量 `test:run` 退出 0，773 文件、12,675 项，测试 613.59 秒，4,344 份工程输入指纹一致。隔离生产分片核对四个工具节点，正式 ClassModel 生成 1,524 份并核生产摘要。主仓提交 `39edb207b` 保留原测试和夹具增量。 [度量](../../ai-code-metrics.md#2026-11-26-报表目录与对话框四文件)

<a id="report-rendering-export-contracts-20261127"></a>

**第 15 包的两条报表产物合同。** 固定参考 `1147b00ee` 的原 `ReportDesign` 和 `ReportViewer` 通过 `ReportHost` 接收设计或预览模式、版本与所属应用的正式关系以及当前授权查询结果，`ReportComp.ts` 的设计服务按版本行标识寻址 `.json`，前端运行器的导出返回 PDF 或 Word `Blob`。本仓入口和依赖登记尚无该运行器。另在 `e1eccc1b56` 的 `ExportController.exportReportFile` 找到服务端 DOCX 模板合并。该路由接受原业务 `rowid`、主报表 `reportid`、`savePath`、`saveType` 及格式；按主报表启用版本及原数据集查询，应用授权域需 `X-FormKey`，结果是生成文件的 `fileName`、`filePath` 与 `state`。参考 DTO 的 `isCrossEnt` 默认为真，企业范围的用例必须按正式合同明确指定范围。两条链分别验 `.json` 设计文件、授权预览和运行器导出，及 `.docx` 模板、原业务行、正式派发回执、产物独立读取。已登记的导出端点属于参考源码证据，部署可用性、目标权限、原请求恢复及产物验收仍需实服证明。本轮只读参考对象和本仓登记。 [后端端点台账](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)

**引擎接入口核定。** 固定参考中的 `packages/ui/optional/report` 有 `ReportHost`、运行器加载、原数据绑定、模板和导出代码及脚本资源。静态资源插件同包还承载 OCR 与工作簿，可仅评审报表的运行依赖。参考两个 URL 的 `reportid` 取报表头的 `version_id`，不是报表头键。现行 `Base_Report@byReport` 以头键领取版本，当前目录没有设计或查看登记。历史 `DEB19…` 节点可读六个模型、无导航目标及独立工作 Plan，不提供真实预览授权。参考预览一次最多 500 条，不能据此确认业务数据读全。下一独立工程阶段可用固定模板和已授权行投影验证运行器渲染、PDF/Word 可开和实例释放，之后再按正式菜单、版本键、模板 owner、授权业务空间接真实入口。当前无新增路由或引擎挂载。

**当前网关只读取证。** 读取已有正式 `/api/v3/api-docs` 得 HTTP 200，文档 SHA-256 为 `3657bd2e08dc65364b29c526efb45c0d41c7998935f8b22569c7d2c52805f44c`。此文档没有登记报表合并的对应 POST 合同，部署能力继续归待核。本次没有调用报表业务端点或创建产物。

<a id="desensitization-rule-page-tool-20261126"></a>

**第 19 包脱敏规则维护工具四文件。** 工具规则装配新增、编辑和删除确认。新增由工具排除全局匹配字段，编辑保留原双字典、数字与文本兼容和样例计算。删除窗口通过标准表单预览固定原规则名称，错误、未决结果和动作由规则声明。Vue 删除会话保留原 `useDataViewRecordEditing` 权限、取消、精确提交和核验，回调绑定原弹窗。 [工具规则](../../../src/views/features/governance/desensitization-rule/ui/tool/rule.json) [删除会话](../../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-delete.vue)

**隔离证据。** 新增无全局匹配字段，数值与文本原规则样例一致。正常删除按第二条原规则键捕获与提交，独立实例按原场景重读只留第一条。隐藏名称不出现在预览，服务明确拒绝时保留原数据并显示原错误。夹具删除回执中断后保护离页，核验原捕获后恢复可离开，删除仍只派发一次。页面专项 8 项和页面设计 415 项通过。规则跨资源引用、实际脱敏运行和导出、实服回执及独立重开待继续验收。 [实际页面回归](../../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts)

**固定版工程验收。** 联合标准编辑记录与报表记录窗口 3 文件、37 项，页面设计 16 文件、415 项。根 `verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0，773 文件、12,677 项，全量 597.42 秒，4,344 份工程输入指纹一致。隔离生产分片含新增、编辑及删除节点，正式 ClassModel 生成 1,524 份并核对发布包 manifest 及两个相关分片。五文件提交 `0cc776b39`。 [度量](../../ai-code-metrics.md#2026-11-26-脱敏规则维护与删除四文件)

<a id="business-flow-detail-page-tool-20261126"></a>

**第 16 包业务流程详情四文件及共用表单装配。** 工具装配摘要、办理和运行详情按钮、标准页签及空态，正式子页仍由原路由宿主管理。详情与办理共用的 DataView 接纳先证明实例表单查询，再核 `WFOBJID`、`FORMID`、路由和参数的正式原行。仅在完整实例查询明确为空时采用同模型的设计表单，向设计视图传入其现有 `FLOWID` 参数。不可读字段、错归属、重复标识及未读全均明确拒绝。 [共用装配](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts) [页面规则](../../../src/views/features/workflow/flow-runtime/bus-detail/ui/tool/rule.json)

**隔离证据。** 原实现 8 项回归失败。最终流程专题与监控 72 文件、753 项通过，页面设计 16 文件、415 项通过。实际注册路由挂载读取本次业务行，同一路径以另一流程身份独立打开后只读新实例，未登记路由显示原因，错实例不会挂载业务页。保留原两条导航和工具 CSS 实例作用域。Vite 生产分片含两个工具渲染节点，ClassModel manifest 及两个相关分片与正式生成一致。实服仍待 [WFOBJ_FLOW_FORM 正式来源键](ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)，以及当前用户授权、正式办理回执、精确回读和下游结果。 [实际入口](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)

**固定版工程验收。** 根 `verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0，773 文件、12,686 项，全量 594.00 秒，4,348 份工程输入指纹一致。八个源码与回归文件提交 `79700e938`。 [度量](../../ai-code-metrics.md#2026-11-26-流程详情四文件与表单身份) [办理证据](#workflow-run-page-tool-20261126)

<a id="workflow-run-page-tool-20261126"></a>

**第 16 包办理四文件及加签窗口身份。** 页面工具组织业务表单、历史、操作栏、审批参数、加签及运行图。原正式命令、数据视图和回调由现有办理宿主承担。加签窗口打开前捕获原步骤与关系的读取证明，标题仅消费可读原描述。旧窗口动作绑定旧上下文，关闭后不会转发给新窗口。移动入口保留原身份独立的单栏规则。 [办理工具](../../../src/views/features/workflow/flow-runtime/run-page/ui/tool/rule.json) [步骤证明](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts)

**隔离证据。** 隐藏、脱敏描述及不可读关系共三项改前失败，可读描述对照通过。使用页面默认渲染与真实 DataView 的流程和监控联合 72 文件、756 项通过，覆盖原命令未知、回调异常、审批参数及关闭重开的加签查询。页面设计 16 文件、415 项通过。隔离生产分片核对布局、加签、流程图、移动标记及原静态规则，四个 ClassModel 文件与正式生成一致。正式表单来源键、实服办理及移动独立交互继续沿第 16 包验收。 [办理挂载](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) [独立加签回归](../../../tests/runtime/page/structured-config/workflow/flow-run-page/business/append-list-mount.test.ts)

**固定版工程验收。** 根 `verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 退出 0，773 文件、12,689 项，全量 589.49 秒，4,348 份工程输入指纹一致。脚本辅助函数命名修订后，两个实际挂载套件 31 项及隔离生产分片复验通过。九文件提交 `60c1d07ba`。 [度量](../../ai-code-metrics.md#2026-11-26-流程办理四文件与加签身份) [移动办理证据](#workflow-mobile-run-20261126)

<a id="workflow-mobile-run-20261126"></a>

**第 16 包移动办理入口。** 原移动页面身份使用页面工具底栏、独立全屏步骤历史和办理面板。历史沿原工作台步骤 DataView，图沿原节点与连线。返回复用路由历史，在途、待核验或已编辑参数由原办理工作区保护。办理面板直接复用原候选、意见、方向及人员视图，原步骤回包的方向通过同一办理节点视图展示。办理面板内可核原结果，保留原意见和未决命令。 [页面工具](../../../src/views/features/workflow/flow-runtime/run-page/ui/tool/rule.json) [办理参数](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts)

**隔离证据。** 改前缺返回入口，历史常驻；对照后以实际路由历史验证有未决操作不返回、清除后回原入口。移动独立历史读取原命名视图且隐藏不可读时点，图核原连线。移动提交与选人、普通退回、强制退回、退回发起人按原目标派发。丢回执后关闭受保护，核验沿原命令且派发计数保持一次。流程和监控联合 72 文件、765 项、页面设计 16 文件、415 项通过。隔离生产构建证明从移动入口分片进入同一办理工具，并对账三份 ClassModel 文件。实服来源键、办理回执、委托和协作到原办件及下游、移动待办正式入口继续待验。 [实际挂载](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts)

**移动表单地址对账。** 参考 `1147b00ee` 移动业务表单优先使用移动地址。正式场景已声明 `mobileUrl`。主仓保留实例表单 `FormPath`，只在实例结果已证为空后，由移动入口选择可读 `mobileUrl`。可读且为空时复用 `URL`，不可读则报错。桌面维持原顺序。改前断言实际收到了桌面地址，改后实际移动装配挂载登记的移动地址，保留流程和表单入参。结合桌面、移动及表单装配最终专项 47 项通过。正式生成后，发布分片与五份 ClassModel 文件完成对账。 [共同表单装配](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts) [装配回归](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts)

**固定版工程验收。** 根 `verify` 与 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 退出 0，773 文件、12,700 项，测试 587.21 秒，4,348 份工程输入指纹一致。九个源码和回归文件与四个正式派生文件提交 `6c86bdfdf`，ClassModel 索引只纳入本批办理变更。 [度量](../../ai-code-metrics.md#2026-11-26-移动办理与表单地址) [桌面待办续接](#workflow-workbench-todo-tool-20261126)

<a id="workflow-workbench-todo-tool-20261126"></a>

**第 16 包桌面待办四标签。** 工具三文件持有标签、表格、行操作和实例样式。原共享场景保留待处理、已处理、传阅分享、我发起四个命名视图。桌面监控伴随入口继续提供正式导航身份。切签释放原 DataSet，以当前登录人查询选中视图。加载及失败提示沿同一标签定义。原行导航须经当前实例、命名视图和字段读取证明。 [工具规则](../../../src/views/features/workflow/flow-workbench/ui/tool/rule.json) [共享场景](../../../config/pages/workflow/flow-workbench/pagedata.json)

**已验（隔离）。** 实际动态路由和页面挂载覆盖原行办理及详情跳转。新增时序回归验证当前人、应用及场景、仅查当前视图、原实例释放、迟到响应及拒绝后重试到确证空结果。流程与监控 73 文件、768 项，页面设计 16 文件、415 项。隔离构建核四张表格的绑定、筛选、分页和动作与迁移前一致，生产分片包含工具入口及四个命名视图，三份 ClassModel 文件与正式生成结果一致。 [切换回归](../../../tests/runtime/page/structured-config/workflow/flow-workbench-tool-transition.test.ts) [原入口回归](../../../tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts)

**固定版工程验收。** 根 `verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 退出 0，774 文件、12,701 项，测试 593.72 秒，4,349 份工程输入指纹一致。仅本批九个文件提交 `911bc43bb`，原入口测试中的在途修改继续保留。 [度量](../../ai-code-metrics.md#2026-11-26-桌面待办四标签)

**待实施、待服务承接与待实服。** 移动待办仍是独立隐藏登记。固定参考版本未找到该入口，当前登记未给出独立场景或监控伴随关系。移动入口作用域为 `app`，桌面监控宿主为 `enterprise`，注册表要求伴随入口与其可见宿主同作用域。先取得已授权的正式导航节点、应用及场景，再接移动入口。表单模型 `WFOBJ_FLOW_FORM` 的正式唯一来源键由服务和模型责任方确认。其后按实服的用户及原流程身份核办理回执、精确回读、独立重开、待办与监控消费。本批保持隔离。 [移动登记](../../../config/navigation/vue-pages.json#L497) [注册校验](../../../src/registries/vue-page-registry.ts#L269) [来源键证据](ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)

P0中的来源取证可与已明确合同的分层任务并行。业务实现不得越过其依赖层；例如报表资源待定不阻止字典整删，审批主键未确认不阻止只读宿主测试。批次是依赖顺序，不是未经估算的工期承诺；P0逐包用例与外部合同明确后，再按实际工作量安排人员和日期。

<a id="reference-test-mapping-20261126"></a>

#### P0 参考套件映射

2026-11-26 从参考仓 Git 对象 `1147b00ee53a1476d4ee715c61368b453a215192` 读取 `apps/appworks/tests/`，实数为 152 个 `.test.ts` 套件及 2 个支持文件，支持文件为 `support/appworks-runtime.ts` 与 `ui/setup.ts`。首批核对 8 个同名参考套件，8 个现行套件、121 项隔离用例通过。第二批核对 9 个参考套件，相关的 9 个现行套件、191 项隔离用例通过。第三批核对应用目录、模型和表设计 9 个参考套件，相关的 9 个现行套件、467 项隔离用例通过。第四批核对治理和配置 9 个参考套件，相关的 6 个现行套件、97 项隔离用例通过。第五批核对 10 个业务专题的场景契约，10 个现行套件、145 项隔离用例通过。第六批核对运维、数据及审批专题 10 个参考套件，10 个现行套件、84 项通过。第七批核对报表设计、运行、查看及两个目录支持套件，3 个现行套件、48 项隔离用例通过。第八批核对审批设计与办理的 8 个参考套件。第九批核对字典、逻辑视图、数据工作流与触发表的 7 个参考套件。第十批核对治理设计与运行裁决的 7 个参考套件。第十一批核对数据设计、外部接口与运行组件的 7 个参考套件。第十二批核对维度设计、原版本和读回的 7 个参考套件。第十三批核对导航、元数据及预览的 8 个参考套件。第十四批核对 Excel 导入目录、原配置、布局及转换规则的 9 个参考套件。第十五批核对人员、蓝图、表设计、工作区和基础组件的 17 个参考套件。第十六批核对工作流、编码、数据设计、应用设计及运行维护的 22 个参考套件。152 个参考套件和 2 份支持文件均已完成责任和现行入口的映射，未覆盖断言随业务包推进。已核对套件的未覆盖项按下表继续推进。实服回执和下游消费采用对应业务包的验收记录。

| 原参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `blueprint-node-verify.test.ts` | **保留并扩展。** 目录节点、发布地址、缺失交付、子节点失败、场景 ID、复用交付和缺子节点沿原语义验证。补配置调用、当前授权、环及不可读字段。 [现行套件](../../../tests/app/features/application/application-function-management/blueprint-node-verify.test.ts) |
| `dimension-rule-editor.test.ts` | **按现行 owner 改写。** 已覆盖结果引用删除约束、同批规则与条件及结果、正式回读和未决恢复。参考表单收集、上下文和结果目标控件逐项核现行输入输出。 [现行套件](../../../tests/runtime/application/dimension/dimension-rule-editor.test.ts) |
| `dimension-design-page.test.ts` | **部分改写。** 已覆盖来源锚点、按需工作区、级联与迟到明细。继续核参考的执行域往返、离开后回包、分类保存与列表回读失败。 [现行套件](../../../tests/runtime/application/dimension/dimension-design-page.test.ts) |
| `desensitization-rule-page.test.ts` | **待补页面时序映射。** 现行覆盖正则、编辑取消、字典行为及原删除回执。参考在旧请求结束后保留当次字典和错误状态的断言另核。 [现行套件](../../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts) |
| `report-management-page.test.ts` | **部分改写。** 现行覆盖原报表与版本操作、同记录不同实例的保存回执和历史行失效。参考迟到列表、权限随当前查询、卸载后提示逐项对照运行入口。 [现行套件](../../../tests/runtime/application/report/report-management-page.test.ts) |
| `data-recovery-page.test.ts` | **部分改写。** 已覆盖恢复和撤销各自权限、原行捕获、取消和只核原回执。同一真实 DataSet／DataView 夹具补 4 条隔离对照，恢复与撤销分别在确认期间撤销对应动作许可或重新执行原查询。四条均无暂存、无写入、无成功提示并保留明确失败信息。首轮两条的失败断言误读成功提示，改断言失败信息后同套 15 项通过，未改产品或常设测试。证据为 `artifacts/aw01-application-history-entries/data-recovery-confirm-scope-final.log`。正式换应用、执行域与个人授权变化的页面验收仍待。 [现行套件](../../../tests/runtime/application/data-recovery/data-recovery-page.test.ts) |
| `flow-monitor-page.test.ts` | **现行保留路由断言，列表时序待映射。** 同主场景读取的第二行分别进入运行详情和办理。正式定义身份被隐藏时停在原页。参考的创建人对照、旧失败及卸载迟到消息继续核。 [现行套件](../../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts) |
| `flow-append-user-model.test.ts` | **部分改写。** 现行核原撤销状态、不可变接收人及输入限制。参考接收人归一化、去重与后端格式还需沿命令和实际办理入口核齐。 [现行套件](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-append-user-model.test.ts) |

| 第二批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/application-fun-project-blueprint-owner.test.ts` | **按当前蓝图 owner 改写。** 现行覆盖固定执行域、精确叶节点和移动、原树回读投影、隐藏场景键及不完整读阻断。原工具文件归同一工作台生命周期验证。 [现行套件](../../../tests/app/services/project/blueprint-workspace-dataview.test.ts) |
| `data/api/data-dictionary-authorization.test.ts` | **部分改写。** 现行分离字典目录和条目查询，覆盖原应用键、缺作用域、生命周期与权限。跨企业及正式授权撤销按治理链验收。 [目录套件](../../../tests/runtime/page/dictionary/dictionary-catalog.test.ts) [工作流套件](../../../tests/runtime/page/dictionary/dictionary-workflow.test.ts) |
| `data/api/flow-run-page-scenario.test.ts` | **部分改写。** 现行覆盖办理实例、步骤和表单视图、刷新与实际挂载。参考未启动与读取拒绝后的写入路径继续沿正式办理键核验。 [现行套件目录](../../../tests/runtime/page/structured-config/workflow/flow-run-page) |
| `data/api/flow-run-detail-scenario.test.ts` | **部分改写。** 现行覆盖详情主附场景、下游业务详情与缺必需场景时拒绝装配。旧请求身份的等价性按正式服务键核验。 [现行套件目录](../../../tests/runtime/page/structured-config/workflow/flow-run-detail) |
| `data/api/tree-query-ssot.test.ts` | **部分改写。** 现行数据空间树覆盖显式查询依赖、独立重装、正式父键与文字投影、缺字段与正常空区分。参考人员选择、流程设计和导航的子节点语义仍需各自消费证据。 [现行套件](../../../tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-tree-query.test.ts) |
| `data/api/report-component-files.test.ts` | **待服务承接。** 既有报表管理已按当前 DataView 验证。模板文件原作用域、设计与查看引擎资源、取消及版本需随 ReportHost 合同覆盖。 [外部引擎依赖](#d-必须单列的断链与依赖任务) |
| `data/api/navigation-permission-root-nodes.test.ts` | **待现行同语义核对。** 以正式个人授权与当前应用树证明根、子节点及跨域隔离。参考过滤值先核其现行服务含义。 [权限合同](../../../docs/architecture/PERMISSION_SYSTEM.md) |
| `data/api/data-set-auth-resource.test.ts` | **待核正式资源映射。** 现行设计页可呈现模型描述，仍需验证授权结果中的资源类型和名称映射及其读取约束。 [数据链合同](../../../docs/architecture/DATAFLOW_ARCHITECTURE.md) |
| `data/appworks-spark-api-boundary.test.ts` | **按现行公开边界改写。** 旧模板包路径断言改由本仓特性导入门禁和 `verify:lowcode-contracts` 守护。服务交互继续沿当前 DataTable 和 DataView owner 核实际调用。 [架构门禁测试](../../../tests/scripts/verify-architecture-feature-import-paths.test.ts) |

| 第三批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/application-function-catalog.test.ts` | **部分改写。** 现行目录读取覆盖正式空间、模型、精确应用键、歧义拒绝和实例清理。参考功能页内人员和字典的 scope、迟到场景仍按其实际 DataView 核对。 [目录套件](../../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts) |
| `data/api/application-manager-tenant-scope.test.ts` | **部分改写。** 已验证企业默认应用设置与应用管理的正式读取、原创建回执及迟到结果。继续核参考的已授权切换、未授权拒绝、普通应用与清除复用原行关系。 [入口套件](../../../tests/runtime/application/application-manager/application-manager-page.test.ts) |
| `data/api/application-manager-web-url.test.ts` | **分开验证打开和维护。** 现行已练习已授权 URL、无效地址拒绝、创建中的正式字段回读。编辑 URL 的重复检测、同目标精确读取、明确失败和读回不一致仍待对照。 [应用维护模型](../../../src/views/features/application/application-manager/model/application-manager-model.ts) |
| `data/api/data-model-field-changes.test.ts` | **部分改写。** 现行覆盖单字段提交保持关联、未授权字段拒绝、模型字段合批后独立重开。新增字段不重写原字段的同等断言仍需逐路定位。 [字段编辑](../../../tests/runtime/page/design/native/fields/data-space-field-edit.test.ts) [合批](../../../tests/runtime/page/design/native/model/data-space-model-workspace-save.test.ts) |
| `data/api/data-model-primary-key.test.ts` | **按现行模型设计改写。** 实际测试核定声明及列标记合批、精确字段、清空、回读不一致、原数据库物理键边界。参考新建模型的主键输入及后端字面量兼容继续沿新建入口验收。 [主键套件](../../../tests/runtime/page/design/native/primary-key/data-space-primary-key.test.ts) |
| `data/api/data-set-api-info.test.ts` | **有现行等价消费。** 已验证在延迟装配的设计页取得正式 `modelName`、模型键及配置绑定键，交给 API 文本，不提前加载字段区、场景文件或写操作。 [数据空间链](../../../tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts) |
| `data/api/data-set-list-scenario.test.ts` | **按现行目录和人员视图改写。** 测试覆盖目录作用域、正式人员映射、隐藏姓名和冲突键，保留未解析用户。参考空键时零查询和缺场景拒绝继续按同套入口逐项核对。 [空间目录套件](../../../tests/runtime/auth-nav/data-space/lowcode-data-space-catalog.test.ts) |
| `data/api/table-design-field-readback.test.ts` | **部分改写。** 现行链覆盖正式字段权限、硬错误、原工作区和作用域变更。空输出、隐藏元字段及原始身份重复还须逐项匹配旧断言。 [数据空间链](../../../tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts) |
| `data/api/table-design-save-readback.test.ts` | **按资源责任拆开测试。** 设计元数据合批、未知恢复与独立重开已有覆盖。数据库资源登记验证分项回执和精确对象，数据空间字段继续核正式空值、清空和缺输出时的终态。 [模型合批](../../../tests/runtime/page/design/native/model/data-space-model-workspace-save.test.ts) [数据库目录动作](../../../tests/runtime/page/database/catalog/table-view-ops.test.ts) |

<a id="application-manager-web-url-edit-20261126"></a>

**应用维护的存量运行地址与重复地址。** 当前管理页能读取并打开既有 HTTP(S) 地址。改前修改应用名称时，原外部地址会被按新站点路径重验，正式主表派发为零。主仓已限定新建及本次确实修改的非空地址才执行校验，保留拒绝无效新地址与显式清空。名称修改只发送原键及改动字段，按原行确认 URL 保留。应用维护、正式目录、门户消费者 3 文件、86 项和目标 ESLint 通过。另两组对照把 APP-1 改成 APP-2 既有 URL 或未占用的 URL，两者都进入一次表更新并在夹具关闭弹窗。重复地址的生效范围、跨企业可见性、服务端原子拒绝及原目标回读需正式合同。 实施方案 `plan-application-manager-url-edit.md` [实际表单回归](../../../tests/runtime/application/application-manager/application-manager-page.test.ts)

**应用地址更新的精确回读缺口。** 实际管理表单按 `APP-1` 将地址改为指定值，正式 DataSet 在夹具确认一笔主表更新。再分别模拟保存后读正常、同键读到另一值、字段无可读范围和查询失败。四组均仅刷新目录列表一次，没有按应用正式键的原表单回读，并在取得保存回执后关闭弹窗、提示「保存成功」。回执仍证明原提交已获确认。当前值及其可读性须由独立按键回读确认。四项观察通过，尚未修改产品源码。 补充方案 `plan-application-manager-url-edit.md`

**2026-11-26 主仓接入。** 原应用地址更新获明确回执后，从同次 DataView 派生无缓存的原键读取，核唯一匹配的 `rowid` 及当前人可读的 `WebUrl`。读取不一致、不可读或失败时保留原保存确认，应用页显示核验入口，门户等待地址确认。执行域变化后，原实例后续核验在派发前被当前作用域拦截。五组挂载用例核对原应用仅保存一次，正常及同键恢复后按原流程提交门户。隔离页面 31 项、主仓管理页及两个实际消费者 91 项、目标 ESLint 均通过。地址唯一性与条件提交、不同视图部分成功后同批次读回继续跟踪。 补充方案 `plan-application-manager-url-edit.md`

**同批次部分成功的再核验。** 真实管理页与相同 SPARK Data 链中，首次取得应用地址更新回执，负责人视图本地编辑明确失败。续办负责人成功前，夹具把原应用地址变更为另一值，已有行为没有发出同键回读仍提交门户。增加分项接纳后保留原确认地址，负责人续办完成时回读原键。地址不一致时门户不派发，恢复可读且一致后的核验只读原地址，沿原意图保存门户，业务表总共各保存一次。改前断言失败，候选 32 项页面用例通过，目标 Vue 和 TS 检查通过，已接入主仓。 实施方案 `plan-application-manager-url-edit.md`

<a id="aw08-application-address-readback-visible-key-20261130"></a>

**2026-11-30 · 第 02 包应用地址回读核原行字段权限。** 实际应用编辑弹窗的普通保存和丢回执核验都能在隔离服务确认原应用单笔更新。只在后置原键读取里隐藏或脱敏 `rowid`，四条改前反例都提前提交了原门户变更。缺总数及无效总数的两条对照已由公共 owner 拒绝。首次失效点为应用编排用 DataView 内部主键与目标比较后，只核 `WebUrl` 可读性。主仓两文件修订沿本次派生查询取得 `rowid` 与 `WebUrl` 的原行证明。字段不可读时保留原保存确认及地址核验入口，门户本次零派发。恢复可读后按相同键只读回查，门户沿原意图写一次，应用主记录仍只写一次。 [已批准的同键读取范围](../../plan-application-manager-url-edit.md#application-address-edit-readback) [修订入口](../../../src/views/features/application/application-manager/model/application-manager-model.ts#L255) [实际页面回归](../../../tests/runtime/application/application-manager/application-manager-page.test.ts#L339)

**工程结算。** 改前根类型退出 0。改后目标 ESLint 与应用管理、企业门户、应用切换、正式查询 owner 四套 231 项定向验证通过。根 `pnpm run verify` 和 `pnpm run test:run --maxWorkers=4 --silent --reporter=dot` 均退出 0，全量 782 套、13,443 项通过，耗时 1,402.39 秒。4,400 份工程输入前后 SHA-256 均为 `8a5405eae4071668665d6976d7746545797766dec36d2825b394d5f9d88f834e`，运行中无工程输入修改时间更新。主仓 `a92684eac`，实查远端 `b2f50fc98`。两份文件的改前提交内容与远端一致，本批待入库。实服继续核当前人、本次应用及门户原回执、独立重开与导航下游消费，实服请求为零。 [AI 度量](../../ai-code-metrics.md#2026-11-30-aw-08-应用地址回读的原行权限)

| 第四批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/enterprise-app-auth-application-scenario.test.ts` | **按当前三个场景改写。** 同一运行实例按已声明主附场景启动，应用目录、申请及审批沿各自正式视图。当前覆盖各自常驻范围与写入状态。正式跨租户请求键和双会话回读仍按治理方案跟进。 [实际挂载](../../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts) |
| `data/api/enterprise-config.test.ts` | **部分改写。** 默认应用沿 `ent_config` 中单一成员读写已有测试，配置对话框其它成员由标准字段控制。参考密码规则默认值、租户覆盖项以及 Login Token 的配置读取与单成员提交需补实际对话框对照。 [默认应用测试](../../../tests/app/services/project/enterprise-landing.test.ts) [配置宿主](../../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue) |
| `data/api/enterprise-regist-manager-scenario.test.ts` | **映射至显式企业视图，授权仍开放。** 入驻配置和应用授权在正式企业管理页各有入口。直授和模块已有原挂载差异记录，继续验证精确关系键、状态前置和独立读回。 [当前差距](ledger-history-part-02.md#governance-app-auth-operation-contract-20261125) |
| `data/api/navigation-permission-scenario.test.ts` | **运行授权与设计维护分开。** 现行正式运行资源覆盖目标应用、根节点、执行域变化、失败保留和释放。旧配置中的功能标签目录、权限维护范围及宿主记录读取仍待第 19 包逐项验证。 [运行资源](../../../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts) |
| `data/api/function-node-auth-option-removal.test.ts` | **待第 19 包服务承接。** 本仓现有命令准备模型读取精确目标和前镜像，尚需正式定义的受引用记录范围、条件提交、分项回执、无法完整阅读及独立回读。不把准备命令认定为已执行删除。 [命令准备](../../../src/platform-adapters/api/platform/permission/design/permission-design-mutation.ts) |
| `data/api/role-auth-management-scenario.test.ts` | **拆成现行设计维护和个人运行入口。** 运行套件验正式授权读取。参考维护页面的单场景输入、保留必要目录及空批次语义按现行正式关系再核。 [导航授权回归](../../../tests/runtime/auth-nav/navigation/navigation-authorization-wire.test.ts) |
| `data/api/role-class-management-scenario.test.ts` | **待正式维护合同映射。** 旧角色分类及宿主 `DbName` 是后台配置候选。以正式资源身份验证新增、修改、租户范围和存量归属，在现行设计层承接。 |
| `data/api/role-user-integration.test.ts` | **待正式关联维护合同映射。** 旧分类参数、关联主键及清空人员的删除分别取证。当前人的运行许可继续来自授权结果。 |
| `data/api/source-record-static-fields.test.ts` | **部分改写。** 现行结构配置与字典分别读取正式资源定义。字典按 `ordIdx` 排序有回归。参考默认投影、JSON 默认顺序和非静态来源边界继续在正式元数据生成层定位。 [专题资源](../../../tests/runtime/page/structured-config/catalog/formal-topic-sources.test.ts) [字典工作流](../../../tests/runtime/page/dictionary/dictionary-workflow.test.ts) |

| 第五批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/api-manage-scenario.test.ts` | **部分改写。** 已核同正式提供方视图、按 Provider 查询、参数与未知提交。执行 JSON 接口的 caller 场景透传、`null` 及无效 JSON 仍沿正式执行入口核。 [提供方套件](../../../tests/runtime/page/api-provider/api-scenarios.test.ts) |
| `data/api/data-recover-scenario.test.ts` | **部分改写。** 实际页覆盖选定恢复对象、恢复与撤销权限、原键、回执和零重发。参考场景缺失及人员空集的组装边界继续核。 [恢复页回归](../../../tests/runtime/application/data-recovery/data-recovery-page.test.ts) |
| `data/api/data-workflow-scenario.test.ts` | **部分改写。** 已验证设计页按目标流程查询和写原节点。工作流定义目录、编码分配及首次创建的同空间实服合同继续核。 [原生设计场景](../../../tests/runtime/page/structured-config/workflow/workflow-native-design-scenario.test.ts) |
| `data/api/desensitization-rule-scenario.test.ts` | **部分改写。** 当前页覆盖正式数据和字典规则、拒绝无效表达式、撤销及原删除。另核缺正式场景及查询失败在写入前拒绝。 [脱敏页回归](../../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts) |
| `data/api/excel-import-config-scenario.test.ts` | **部分改写。** 设计入口已按指定方案和节点加载规则，字段、布局与转换各自提交。列表人员映射、正式编码分配和方案级转换开关继续核。 [Excel 设计场景](../../../tests/runtime/page/semi-structured/excel-import/excel-import-design-scenario.test.ts) |
| `data/api/flow-monitor-scenario.test.ts` | **部分改写。** 已按本次正式流程页取本页可读的创建人键，并验证办理和详情入口，缺主场景拒绝单独回归。 [实际监控页](../../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts) |
| `data/api/json-data-manager-scenario.test.ts` | **按当前文件 owner 改写。** 实际页覆盖精确资源身份与原 JSON、拒绝缺文件冒充空、切域失效及仅核原未知提交。参考目录创建人和空批次仍待核。 [JSON 正式宿主回归](../../../tests/runtime/page/semi-structured/json-data-page.test.ts) |
| `data/api/logic-view-design-scenario.test.ts` | **按当前定义与输出 owner 改写。** 目标视图、源节点、文件回执、输出字段和独立重开有隔离路径。原可选缺文件、服务 `SaveView` 结果以及实际消费者继续验收。 [逻辑视图设计](../../../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts) |
| `data/api/logic-view-scenario.test.ts` | **部分改写。** 现行目录使用共享宿主、原应用选项和原行，覆盖空名称、取消及原新增核验。人员未解析及缺空间仍需按现行场景核。 [逻辑视图目录](../../../tests/runtime/page/structured-config/logic-view/logic-view-list.test.ts) |
| `data/api/report-manage-scenario.test.ts` | **部分改写。** 当前真实目录覆盖报表与版本绑定、正式原行、候选模型和原操作回执。状态字典及数据空间补全错误的同语义断言继续核。 [原报表宿主](../../../tests/runtime/application/report/report-management-page.test.ts) |

| 第六批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/bug-manage-scenario.test.ts` | **部分改写。** 实际问题弹窗沿当前目录动作进入原问题键，读取权限不允许时保留姓名边界。两空间分别加载目录和选项的原时序另核。 [问题详情](../../../tests/runtime/application/bug/bug-detail-dialog.test.ts) |
| `data/api/cache-manager-pagination.test.ts` | **保留主要用例。** 正式命名视图按登记的 `page` 与 `size` 发查询，未给总数时保留未知，短页停止继续。错场景装配拒绝。部署端当前分页及删除许可待核。 [缓存宿主](../../../tests/runtime/auth-nav/data-space/cache/cache-scenario-bindings.test.ts) |
| `data/api/data-code-authorization.test.ts` | **部分改写。** 实际设计已核当前应用的原编码与节点，跨应用拒绝。保留新建主回执先于子节点，后续核列表创建人、原分类及整对象删除。 [编码场景](../../../tests/runtime/page/structured-config/data-code/data-code-scenario.test.ts) |
| `data/api/database-manager-scenario.test.ts` | **部分改写。** 正式数据库 DataView 绑定选中服务器，编辑局限原行，删除先核许可及原键并读回，未知保持原捕获。能力错误、未登记列表和实服新建各自取证。 [数据库目录](../../../tests/runtime/page/database/catalog/db-view-ops.test.ts) |
| `data/api/file-manager-class.test.ts` | **分开承接应用文件与原登记。** 现行正式 `FileDataCatalog` 有按文件身份的查询、下载和隔离删除证据，上传须原场景。原数字登记和企业目录无应用范围继续核服务，现有路径资源不代替数字登记。 [文件资源](../../../tests/runtime/page/semi-structured/file-data-resource.test.ts) [正式文件证据](ledger-history-part-02.md#d99-system-page-scenarios-20261125) |
| `data/api/flow-append-user-scenario.test.ts` | **部分改写。** 当前客户端核正式候选与提交 wire，显式否定结果不确认。当前办理实例和原追加记录的同次场景由正式运行宿主继续核。 [追加动作](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-append-user-client.test.ts) |
| `data/api/flow-design-catalog.test.ts` | **部分改写。** 现行原文件定位按正式应用和导航读回，无法确认目录时停止。业务模型目录、岗位条件及表单解绑清理逐项按现行 owner 验。 [原文件定位](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-file-context.test.ts) |
| `data/api/flow-model-scenario.test.ts` | **部分改写。** 当前目录保留原创建人身份、当前用户选项、原行权限及未知删回执。模型配置节点选项分页与完整返回沿各自原视图补核。 [模型目录](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-model-directory.test.ts) |
| `data/api/service-manager-scenario.test.ts` | **部分改写。** 实际页面覆盖登记、空场景拒绝、测试连接、原行编辑和删除。创建人身份透传与正式部署权限仍沿服务管理回读。 [服务管理页](../../../tests/runtime/page/database/server/service-management-page.test.ts) |
| `data/flow-design-navigation-url.test.ts` | **部分改写。** 同一 DataSet 内图和节点、表单关系的保存回读已有消费证据。参考 `vue:` 及多关系原 URL 的持久保留需逐条核写入和重开。 [流程图保存](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts) |

| 第七批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `ui/unit/features/integration/report/report-management-model.test.ts` | **按正式视图改写。** 现行新增使用两条 DataView 记录，覆盖取消、作用域和原保存回执。正式 `Base_Report.State` 为 varchar，实际写入 `'1'` 或 `'0'`，读取兼容数值与当前布尔表示。参考另接受的 `TRUE/yes/Y/on` 需现存数据或服务合同支持后纳入。 [原编辑态](../../../tests/runtime/application/report/report-create-dialog.test.ts) [状态解释](../../../src/views/features/integration/report/ui/report-format.ts) |
| `ui/unit/features/integration/report/report-management-service.test.ts` | **待实施。** 参考以报表版本键分别进入两个原入口，并报告无入口或未授权。当前目录只承接版本和模型维护，两个目标均未注册。保留原入口路径，待正式授权导航、版本与设计或预览的执行域确定后接入。 [现行管理页](../../../src/views/features/integration/report/ui/report-management-page.vue) [报表范围](#appworks-20-package-acceptance) |
| `ui/unit/features/integration/report/report-design.test.ts` | **待宿主接入。** 参考的 5 项验证当前版本键与模式、无键、刷新和锚点、保留页签隔离、宿主错误。现行目录套件不执行设计器。按当次 PageRuntime 与正式报表场景承接后逐项回归。 [报表留存证据](ledger-history-part-02.md#d99-system-page-scenarios-20261125) |
| `ui/unit/features/integration/report/report-runtime.test.ts` | **模板链待服务承接。** 参考 28 项验证实际模板 owner、精确写后读、按阶段取消、换域及正式文件 404。当前 48 项隔离的同类保护针对报表头和版本数据库记录。模板文件须定位原版本、正式 owner、文件回执和原字节，读取失败、无权、确实不存在与取消分别呈现。 [现行目录回归](../../../tests/runtime/application/report/report-management-page.test.ts) |
| `ui/unit/features/integration/report/report-viewer.test.ts` | **待授权预览消费者。** 参考 4 项验证原外键及无父键不改写、后续失败清旧结果、执行域变化和路由代次隔离。本仓先确认正式数据空间获准，按 DataView 加载当次数据、检完整性，再交引擎按原关系消费。 [报表链路](#appworks-20-package-acceptance) |

| 第八批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `ui/unit/features/workflow/flow-model/flow-design-edge-panel.test.ts` | **部分改写。** 连线表绑定正式视图，设计保存测试覆盖节点、关系和表单的同空间回读。参考按绑定表单删除条件与自动提交字段、起始边的退回和撤销限制尚待在配置入口承接，并按新实例回读。 [连线页](../../../src/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue) [设计保存](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts) |
| `ui/unit/features/workflow/flow-model/flow-design-node-panel.test.ts` | **待完整节点配置。** 当前节点列表绑定原模型并与画布联选。参考按已绑定表单枚举多业务表字段、回填所选表和兼容旧字段出处需取得正式表及字段身份，再接入节点配置。 [节点页](../../../src/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-panel.vue) [设计页](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts) |
| `ui/unit/features/workflow/flow-model/flow-design-state.test.ts` | **按当前图文件 owner 部分改写。** 保留原节点坐标、同键多段路径、节点和关系写后读，缺坐标才投影默认网格。参考自定义锚点、回折路径、旧边 ID 按端点匹配及解绑条件逐项回归。当前保存对原文件未返回正式图项会停，不能凭端点推断可替换。 [图投影](../../../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts) [图编辑](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-graph-edit.test.ts) |
| `ui/unit/features/workflow/flow-model/flow-model-list-page.test.ts` | **部分改写。** 原目录测试核创建人、同视图新增、原权限与原删除回执。参考旧响应失败、新结果才可通知、同键独立页权限及卸载后提示等 UI 时序仍按正式页验证。 [目录消费者](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-model-directory.test.ts) |
| `ui/unit/features/workflow/flow-runtime/flow-run-detail-graph.test.ts` | **按实际详情宿主对照。** 现行详情通过关联设计场景读取原图与步骤绑定。参考边 ID 变化时保留已保存的节点坐标，需沿详情图和设计文件两个来源断言。 [详情装配](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts) |
| `ui/unit/features/workflow/flow-runtime/run-page-actions.test.ts` | **部分改写。** 现行正式办理参数和命令预检覆盖继续办理、失效及未决阻断。参考取消驳回确认后不刷新选项也不派发，仍需按当前正式按钮、参数和取消交互验证。 [办理预检](../../../tests/runtime/page/structured-config/workflow/flow-run-page/command/approval-preflight.test.ts) [办理宿主](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) |
| `ui/unit/features/workflow/flow-runtime/run-page-history.test.ts` | **部分改写。** 同一标准业务提交助手承担办理前取消、明确回执及回调失败，退回制单走同一助手。参考用原步骤和意见核指定退回动作的全链及独立重开仍需正式服务。 [业务回调](../../../tests/runtime/page/structured-config/workflow/flow-run-page/business/flow-run-business-submit.test.ts) |
| `ui/unit/features/workflow/flow-runtime/run-page-operations.test.ts` | **按原办理实例部分改写。** 现行隔离挂载保持历史规则、原导航和办理参数，核旧查询卸载及较早结果无法覆盖。参考 Vue 作用域销毁、保留刷新回调、双实例交错及原业务失败继续按相同阶段补齐。 [实际办理](../../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) [详情释放](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-loading.test.ts) |

| 第九批参考套件（`ui/unit/features/data-platform/structured-config/`） | 本仓处置与未覆盖项 |
| --- | --- |
| `logic-view/logic-view-list-page.test.ts` | **部分改写。** 实际目录覆盖按正式应用新增、精确回执、不复发、保留定位字段及打开设计。参考创建人附查和过期、失败、卸载反馈仍需按同一正式查询的 UI 消费验证。 [目录入口](../../../tests/runtime/page/structured-config/logic-view/logic-view-list.test.ts) |
| `structure-type/structure-type-record.test.ts` | **按正式来源验证。** 参考对象仅保留 `rowid`、`Value`、`Name`、`Mrowid`。当前字典目录从 `Base_StructureType@default` 消费分类候选。按有权限的原模型和原父键确认树关系及输出字段，不迁移第二对象归一化层。 [正式场景](../../../config/pages/data-platform/data-dictionary/pagedata.json) |
| `workflow-definition/workflow-definition-model.test.ts` | **部分改写。** 现行标准字段保存触发类型、Cron、操作列表及状态，并核正式持久结果。参考操作顺序和未知值处理须对照当前实际枚举。参考 AI 以 `submit_workflow_cron` 提交结构化结果，现行 Cron 基本编辑已覆盖，生成能力与执行服务还各有正式接入关口。 [触发编辑](../../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) |
| `workflow-definition/workflow-definition-page.test.ts` | **部分改写。** 实际目录覆盖原行编辑、取消、执行域变化、未知回执、目录读回失败和状态选项。参考对迟到成功/失败、按当次行设置按钮及卸载无提示，继续从正式目录视图核定。 [配置目录](../../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) |
| `workflow-definition/workflow-trigger-table-selector.test.ts` | **按当前标准选择与写链改写。** 实际弹窗验证搜索空结果、取消、正式表确认并保存。目标 DataView 在权限不足、旧数据库、旧查询结果及字段失败时保留原草稿。参考跨页候选补按正式分页回读。 [触发选择](../../../tests/runtime/page/structured-config/workflow/trigger/workflow-trigger-selection.test.ts) [实际弹窗](../../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) |
| `data-dictionary/data-dictionary-list-page.test.ts` | **部分改写。** 实际目录服从正式排序和查找配置。下游设计与维护用例已有独立装配、切域、旧结果和关闭释放。参考目录创建人及结构候选应继续验证同次查询、最新错误与旧错误的区别。 [目录查询](../../../tests/runtime/page/dictionary/dictionary-catalog.test.ts) [下游用例](../../../tests/runtime/page/dictionary/dictionary-workflow.test.ts) |
| `data-dictionary/data-dictionary-model.test.ts` | **按标准字段与原编辑态改写。** 实际设计保存、非法字段和条目原回执沿各自 DataView 验证。参考任一未授权设计字段从提交剔除的对照需核同次设计权限与实际请求字段。 [字典实际保存](../../../tests/runtime/page/dictionary/dictionary-workflow.test.ts) |

| 第十批参考套件（`ui/unit/`） | 本仓处置与未覆盖项 |
| --- | --- |
| `features/governance/desensitization-rule/desensitization-rule-model.test.ts` | **用实际标准组件改写。** 原校验提示、首次及全局替换和字典原值已有样例验证。规则设计态的样例、内置模式及部署实际执行仍分开取证。 [隔离用例](../../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts) [留存实服](ledger-history-part-01.md#d99-desensitization-consumer-references-20261125) |
| `features/governance/navigation-permission/function-option-selection.test.ts` | **待正式维护入口。** 参考已保存但当前目录未返回的标签须保留，新增标签须来自本次正式可读候选。现行有标签写命令准备和目标核验，实际目录投影、无权或缺页、原行保存与独立回读继续按服务合同验证。 [命令准备](../../../src/platform-adapters/api/platform/permission/design/permission-design-mutation.ts) |
| `features/governance/navigation-permission/navigation-permission-scope.test.ts` | **运行裁决已映射。** 当前正式资源固定应用、导航根和个人执行域，变更后拒绝旧结果。参考原设计页的受托入口、目标选择与未决写入继续在正式设计维护链验证。 [运行范围](../../../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts) |
| `features/governance/role-management/role-auth-page.test.ts` | **待配置目录与实服。** 参考应用目录的最新结果、失败与卸载对照可复用现行请求代次。正式可维护对象目录、宿主人员及每条许可由后端返回，当前人的业务入口沿正式授权查询。 [设计与运行对照](../../../src/platform-adapters/api/platform/permission/permission-api.test.ts) |
| `navigation-permission-integration.test.ts` | **分为运行裁决和设计维护。** 当前核正式导航结果、执行域与释放，未接旧维护页。组织、岗位、固定角色宿主及节点标签须有原关系键；同键 A-B-A、切节点确认、迟到写结果、取消和目录之外的原标签，各按维护回执与独立重开验证。 [正式授权读取](../../../tests/runtime/auth-nav/navigation/navigation-authorization-wire.test.ts) [维护证据](ledger-history-part-02.md#governance-app-auth-operation-contract-20261125) |
| `role-management-integration.test.ts` | **待正式宿主配置。** 参考依类别数据库名选择原宿主表，按原关系保存后查询。当前明确配置数据和运行权限的职责，类别到宿主的正式模型、`DbName`、请求权限与同键回读仍待服务。 [设计快照](../../../src/platform-adapters/api/platform/permission/design/permission-design-api.ts) |
| `ui/unit/role-user-integration.test.ts` | **待正式人员关系。** 参考人员增改删按原关联键，原草稿、明确回执与新页状态隔离。当前底座有原回执与视图生命周期保护。应用、岗位类别、人员、关系键及服务端条件提交须正式确认后接入。 [权限运行边界](../../../docs/architecture/PERMISSION_SYSTEM.md) |

| 第十一批参考套件（`ui/unit/`） | 本仓处置与未覆盖项 |
| --- | --- |
| `features/integration/api-management/api-management-page.test.ts` | **部分改写。** 现行接口及提供方共享宿主，精确选择原接口及输出视图，核隐藏字段、旧请求、原写入和未决恢复。参考目录更新人附查、最新失败及卸载后反馈继续走真实目录宿主。 [接口实际消费](../../../tests/runtime/page/api-provider/api-pages.test.ts) |
| `features/data-platform/database-management/table-and-view-database-selection.test.ts` | **按正式数据源改写。** 现行首次按数据库 ID 装配物理表及视图，分页、作用域和正式目录边界由原模型负责。参考同名数据库、目标在未读页、关联移除及旧结果不覆盖继续按实际入口逐项核。 [表与视图宿主](../../../tests/runtime/page/database/catalog/table-and-view-page.test.ts) |
| `model-source-dialog-scope.test.ts` | **部分改写。** 当前按独立设计工作区核原来源模型与切换、草稿及保存，参考连续搜索和关闭后回包要在实际选择控件用同一 owner 判定。 [模型来源工作区](../../../tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts) |
| `schema-graph-readonly.test.ts` | **按标准图组件改写。** 当前覆盖读取权限、原数据绑定、布局、徽标、受控连线、旧事件及释放。参考只读编辑面板、HTML 徽标视口位置，以及换图时折线复原仍在实际对应的图消费者核对。 [标准图门禁](../../../tests/ui/renderer/renderer-graph.test.ts) |
| `table-design-readback.test.ts` | **按现行物理对象与原编辑态部分改写。** 同一实际入口覆盖读取失败、元数据同步、正式关系编辑、未知回执及按键取消。参考应用字段类型及长度写后重开、AI 字段结果归属和多个子页卸载分别追正式表和字段模型及实际消费者。 [设计及按键保存](../../../tests/runtime/page/database/catalog/table-and-view-page.test.ts) |
| `filter-builder-options.test.ts` | **按 DataView 和 ClassModel 候选改写。** 原规则向标准过滤字段提供同次选项视图，实际测试覆盖候选刷新并拒绝旧回调。参考的系统参数、聚合、流程节点和按需加载逐一映射需要的来源，缺少声明的候选显式处理。 [过滤选项](../../../tests/ui/renderer/filter-expression-input-options.test.ts) [值函数](../../../tests/runtime/page/design/data-space-value-function-editor.test.ts) |
| `platform/runtime-dependencies.test.ts` | **按当前依赖及正常入口改写。** 现行目录锁定 Vue Router 5 系列，生产入口通过真实 Router 契约，登录及路由测试走内存历史。当前宿主状态由 Vue 与 SPARK App 组合逻辑承接，参考 Pinia 直接建 store 的断言随旧依赖退役。 [版本真源](../../../pnpm-workspace.yaml) [真实路由](../../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts) |

| 第十二批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/dimension-design-execution-scope.test.ts` | **按原会话部分改写。** 当前覆盖来源节点归属、当前页查询失效、草稿和原批次。参考元数据预检、跨页、删除各阶段的 A-B-A 仍须分别核当前人和原视图。 [维度宿主](../../../tests/runtime/application/dimension/dimension-design-page.test.ts) [删除分阶段](../../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts) |
| `data/api/dimension-design-readback.test.ts` | **按原回执和同键读回改写。** 现行规则覆盖确认后回读失败、字段不可读、只重试读取及独立子项删除。其余维度定义、分类、字典类型逐对象核唯一回读、显式清空和服务部分成功。 [规则及回读](../../../tests/runtime/application/dimension/dimension-rule-editor.test.ts) |
| `data/api/dimension-model-event-design.test.ts` | **按正式事件范围改写。** 已覆盖按原绑定创建、拒绝内置码和异空间模型、引用保护、模板码重复及绑定失效。真实布尔、正式事件落点与消费者继续核原模型和服务。 [事件编辑](../../../tests/runtime/application/dimension/dimension-source-event-editor.test.ts) |
| `data/api/dimension-rule-design.test.ts` | **按当前规则和子项 DataView 改写。** 已覆盖结果先有身份、规则与子项同批、正式锚点、历史缺省、不重发未知及按键读回。账套内唯一性、跨应用锚点及服务启用和结果消费继续验。 [规则编辑](../../../tests/runtime/application/dimension/dimension-rule-editor.test.ts) |
| `data/api/dimension-source-binding-execution-scope.test.ts` | **部分改写。** 现行模型候选和平台事件经过原节点作用域，未决结果保留。参考全部分页、原绑定目标、保存后的回读和 A-B-A 的每个网络阶段继续核。 [绑定编辑](../../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts) |
| `data/api/dimension-source-binding.test.ts` | **按正式来源和子集合改写。** 当前核唯一绑定、原模型、平台合同不受覆盖、集合及映射同批、已使用绑定的台账保护。保留原来源归属、版本和台账，正式跨应用共享待服务。 [绑定编辑](../../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts) [台账保护](../../../tests/runtime/application/dimension/dimension-source-ledger-guard.test.ts) |
| `data/api/dimension-source-commit.test.ts` | **草稿与启用分开验。** 当前用原模型输出、不可变版本和事实字段保存草稿并精确回读，覆盖事实数量、绑定版本漂移和取消。参考物理表、视图、来源字段和下游正式启用继续按服务归属和实际数据链验。 [提交策略编辑](../../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts) |

| 第十三批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/data-menu-data-set-scope.test.ts` | **按蓝图和当前执行域改写。** 参考要求显式目标应用然后限制空间候选。当前蓝图、正式应用和目录查询分责，目录发现和企业共享各自验证。空间候选的当前人范围、取消及真实两应用回读仍待现场。 [蓝图原视图](../../../tests/app/services/project/blueprint-workspace-dataview.test.ts) [运行场景装配](../../../tests/runtime/auth-nav/data-space/lowcode-runtime-scenario-loader.test.ts) |
| `data/api/data-menu-scenario.test.ts` | **按声明的导航运行目标改写。** 当前动态菜单沿正式蓝图及后端授权投影，宿主按本次登记的空间加载。设计维护请求和运行入口各证原应用、节点与场景，旧独立 API 入口按实际 owner 行为验。 [系统导航](../../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts) |
| `data/api/data-model-bound-source.test.ts` | **按正式资源类型部分改写。** 数据库来源按实际数据库和稳定 ID，字典、JSON、逻辑视图和已登记接口各取本身身份。参考页总数不一致、同名数据库、字段精确补全及原字段保留继续逐源核定。 [来源读取器](../../../tests/runtime/auth-nav/data-space/model-source/lowcode-data-space-model-source-reader.test.ts) [来源编辑](../../../tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts) |
| `data/api/data-workflow-design-class.test.ts` | **按工作区、文件和命令各责任改写。** 当前设计和执行各经正式资源，夹具覆盖原执行条目、运行请求及结果。参考整图混合成功与失败、正式空间创建后回读、跨域、完整设计列表和目录失败需继续按已登记合同和独立消费者核。 [运行套件](../../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts) [执行合同](../../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-contract.test.ts) |
| `data/application-isolation.test.ts` | **保留断言意图。** 正式作用域、请求代次及服务端权限约束负责限制当前应用，企业目录沿无应用执行域。旧测试对前端按行过滤的断言按本次正式查询、拒绝和跨域回读改写。 [应用切换](../../../tests/app/services/project/application-switch.test.ts) [空间范围](../../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts) |
| `data/data-set-field-pagination.test.ts` | **按元数据完整集改写。** 当前设计与衍生 Plan 均按正式元数据视图，字段用途和多个页面的投影逐阶段对照。参考完读、计数变化、重复字段及空结果由读取与生成两段断言。 [原空间写后消费](../../../tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts) |
| `data/data-set-preview.test.ts` | **部分改写。** 正式命名视图及原参数、过滤、排序、输出与当前实例均有回归。参考整空间依赖图、连续页、预算、树形模式及父结果缺失须逐测试分类，业务汇总留在正式服务。 [真实预览](../../../tests/runtime/page/design/native/query-preview/data-space-query-preview.test.ts) [父结果](../../../tests/runtime/page/design/native/query-preview/data-space-parent-result-preview.test.ts) |
| `data/data-space-design-baseline.test.ts` | **按工作定义与正式查询共同改写。** 当前原设计视图及图文件保持各自来源，缺空间、无权、损坏、可读空内容及切域分别验。参考修复文件后重新读取、完整元数据先于编辑的断言继续沿正常工作区。 [设计工作区](../../../tests/runtime/page/design/native/data-space-design-page.test.ts) [原文件读链](../../../tests/runtime/auth-nav/data-space/lowcode-runtime-scenario-loader.test.ts) |

| 第十四批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/excel-import-design-integration.test.ts` | **按目录和设计场景改写。** 当前仅查询原方案和节点，拒绝借用目录场景或异模型。绑定的缺省、显式清空及服务赋码分别保留，正式写后重开仍待实服。 [原设计来源](../../../tests/runtime/page/semi-structured/excel-import/excel-import-design-source.test.ts) [登记查询](../../../tests/runtime/page/semi-structured/excel-import/excel-import-design-scenario.test.ts) |
| `data/api/excel-import-sheet-layout.test.ts` | **按原布局 JSON 合同改写。** 当前校验声明版本、结构身份、单明细与双明细坐标，保留扩展属性。原工作簿样例、树模式排斥及运行导出按实际文件和消费者复核。 [布局合同](../../../tests/runtime/page/semi-structured/excel-import/layout/definition.test.ts) |
| `ui/unit/excel-import-editor-integration.test.ts` | **按标准组件和原节点 DataView 改写。** 当前隔离设计资料与字段提交，跨节点及异步原引用各自校验。脱敏写入、排序及关窗后的异步响应按原字段 owner 核。 [实际编辑](../../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.test.ts) [结构编辑](../../../tests/runtime/page/semi-structured/excel-import/excel-import-structural-edit.test.ts) |
| `ui/unit/excel-import-list-integration.test.ts` | **按四文件目录部分改写。** 当前验证企业入口、本次原目录查询及换应用释放。候选分页晚到、同一行字段清空、上传结果的原表单归属按真实上传和候选控制交互继续核。 [目录入口](../../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) |
| `ui/unit/excel-import-sheet-layout-lookup-dialog.test.ts` | **按标准过滤和原字段编辑部分改写。** 保留嵌套过滤及值函数 JSON。原查询过滤原样保存、编辑后重读、显式清空三个动作须在布局查找弹窗继续核。 [布局消费者](../../../tests/runtime/page/semi-structured/excel-import/layout/pane.test.ts) [标准过滤控件](../../../tests/ui/renderer/filter-expression-input-options.test.ts) |
| `ui/unit/excel-import-transform-integration.test.ts` | **按真实方案、配置、规则视图改写。** 当前校验同批范围，保留 phase、未知 JSON 和空值，原回执未知时隔离另一行。跨配置 A-B-A 后同键的迟到查询和删除确认继续核。 [分项保存](../../../tests/runtime/page/semi-structured/excel-import/transform/save.test.ts) [转换面板](../../../tests/runtime/page/semi-structured/excel-import/transform/ui/pane.test.ts) |
| `ui/unit/features/data-platform/semi-structured/excel-import/sheet-layout-editor-model.test.ts` | **按已登记布局和字段契约改写。** 当前用原文件、原详情路由和字段引用，对照后端布局可编辑范围。工资表原样例、查找与脱敏配置经过实际编辑后重开仍待独立验证。 [布局面板](../../../tests/runtime/page/semi-structured/excel-import/layout/pane.test.ts) [原字段](../../../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts) |
| `ui/unit/features/data-platform/semi-structured/excel-import/sheet-layout-model.test.ts` | **按现行布局值合同及清理规则改写。** 当前保留新旧格式差异，原关联只在正式删除批覆盖时允许清理。参考原样例的逐值对照与真实工作簿消费仍待验。 [布局定义](../../../tests/runtime/page/semi-structured/excel-import/layout/definition.test.ts) [关系核验](../../../tests/runtime/page/semi-structured/excel-import/layout/references.test.ts) |
| `ui/unit/features/data-platform/semi-structured/excel-import/transform-rule-model.test.ts` | **按原规则和节点语义改写。** 已核支持范围、原 phase 和空值、真实映射值及行形规则冲突。导出仍须以原应用数据源、真实文件与下游结果闭环。 [转换定义](../../../tests/runtime/page/semi-structured/excel-import/transform/definition.test.ts) [导出引用](../../../tests/runtime/page/semi-structured/excel-import/transform/export-reference.test.ts) |

| 第十五批参考套件 | 本仓处置与未覆盖项 |
| --- | --- |
| `data/api/person-selector-scenario.test.ts` | **部分映射。** 人员维护已从当前企业的正式查询取行和权限。通用跨页人员候选仍须核显式场景缺失、无权限、未解析 ID 和批量展示。 [人员宿主](../../../tests/runtime/organization/user-management/user-management-page.test.ts) |
| `data/api/project-blueprint.test.ts` | **按正式模型和蓝图工作区改写。** 保留节点与数据空间各自身份，正式蓝图经原 DataView 读写。参考层次能力码、只显示节点与非法路径按模型版本逐项核。 [工作区](../../../tests/app/services/project/blueprint-workspace-dataview.test.ts) [蓝图文件](../../../tests/runtime/auth-nav/publication/project-blueprint-document-wire.test.ts) |
| `data/api/table-design-physics-del.test.ts` | **按登记和物理命令分责改写。** 实际消费者核 `hasDefaultFields`、原登记视图及真实命令回执。历史 `PhysicsDel` 与真实作用、正式基线缺失及写后重开按物理表责任方验。 [表命令](../../../tests/runtime/page/database/catalog/table-view-ops.test.ts) |
| `data/api/table-field-json-contract.test.ts` | **映射正式字段编辑，逐值待核。** 表字段的保存与回读通过原元数据视图。历史 JSON 编码、词典原值和其他类型不变，须用已登记字段及新建、读取、重存各自验证。 [表字段宿主](../../../tests/runtime/page/database/catalog/table-and-view-page.test.ts) |
| `data/api/tenant-organization.test.ts` | **按现行组织、岗位、人员三入口改写。** 读取由当前企业正式场景承担。层级、候选全页和同键回读按对应实际 owner 核。 [组织](../../../tests/runtime/organization/organization-structure/organization-structure-page.test.ts) [岗位](../../../tests/runtime/organization/job-management/job-management-page.test.ts) [人员](../../../tests/runtime/organization/user-management/user-management-page.test.ts) |
| `data/api/user-app-auth-scenario.test.ts` | **按三种授权关系拆分对照。** 当前企业授权已核对原证明，不从维护操作扩大当前人权限。授权表及字典是否在同一当前域、缺身份是否拒绝须在实际入口及正式回包验。 [企业授权证据](ledger-history-part-02.md#governance-directory-application-auth-20261125) |
| `data/data-space-design-layout-rebuild.test.ts` | **部分映射正式工作区和元数据全量边界。** 已区分图文件与正式模型、关系、字段和未读全。历史布局重建的只读命令、完整跨页及提交后的新实例仍需实际消费者复验。 [设计工作区](../../../tests/runtime/page/design/native/data-space-design-page.test.ts) [正式元数据链](../../../tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts) |
| `data/data-space-formal-model.test.ts` | **按各场景装配范围复核。** 正式目标、同名模型、原标识和存量文件由运行装配裁决。参考完整空间与仅选定模型的坏主键反例分别重放，范围收紧不得掩盖整空间缺陷。 [场景装配](../../../tests/runtime/auth-nav/data-space/lowcode-runtime-scenario-loader.test.ts) |
| `data/source-record-database-identity.test.ts` | **按正式来源归属改写。** 来源选择和数据库目录以稳定身份隔离同名对象。历史设计显示名与资源身份并存的写读断言须沿模型保存和独立重开。 [来源读取](../../../tests/runtime/auth-nav/data-space/model-source/lowcode-data-space-model-source-reader.test.ts) [来源编辑](../../../tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts) |
| `data/table-design-preview.test.ts` | **按正式宿主划清物理表与模型预览。** 物理表通过当前数据库资料与 DataView 查询，空间模型使用原命名视图。参考物理表选定字段、读取期间切域以及不触发异资源查询需逐入口核。 [表设计](../../../tests/runtime/page/database/catalog/table-and-view-page.test.ts) [模型预览](../../../tests/runtime/page/design/native/query-preview/data-space-model-preview-scope.test.ts) |
| `ui/person-data-source.test.ts` | **部分映射组织和人员消费者。** 原根目录不做无词全量搜索、组织路径与未解析 ID 按真正的人员选择器和正式组织视图复验。 [人员管理](../../../tests/runtime/organization/user-management/user-management-page.test.ts) [组织结构](../../../tests/runtime/organization/organization-structure/organization-structure-page.test.ts) |
| `ui/unit/app/design-target.test.ts` | **按正式路由与节点配置改写。** 当前应用从正式 scope 解析，工作区要求明确蓝图身份。参考特殊宿主输入参数切换需按实际入口验证其唯一绑定与缺失失败。 [应用作用域](../../../tests/runtime/auth-nav/navigation/application-scope.test.ts) [蓝图工作区](../../../tests/app/services/project/blueprint-workspace-dataview.test.ts) |
| `ui/unit/components/rich-text-editor.test.ts` | **按标准字段及正式文件入口改写。** 清洁规则和文件资源各有测试。参考实际挂载后的只读、上传状态和当前实例回调须在正式消费者补核。 [富文本规则](../../../tests/ui/field/rich-text-html-policy.test.ts) [图片文件资源](../../../src/platform-adapters/api/platform/resources/rich-text/rich-text-image-upload-resource.test.ts) |
| `ui/unit/composables/list-page-controller.test.ts` | **按各业务 DataView 改写。** 原分页、失败、换域与迟到结果由正式查询和宿主负责。搜索回到首页及未知总数分别验，不引回独立列表请求通道。 [目录消费者](../../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) [未知总数](../../../tests/ui/renderer/pagination/unknown-total.test.ts) |
| `ui/unit/composables/page-leave-guard.test.ts` | **按实际路由及原运行实例改写。** 已核原草稿、路由离开、外接草稿源与独立标签。历史一次绕行断言按新生存期验证，多次离开须逐次读当前实例。 [页面生命周期](../../../tests/runtime/page/runtime/page-runtime-tabs.test.ts) |
| `ui/unit/composables/unsaved-leave-prompt.test.ts` | **按实际挂载的保存、取消与离开流程改写。** 原草稿守卫使用当前实例，未决与未提交分开验证。实际保存只有正式回执确认后才允许完成。 [运行标签](../../../tests/runtime/page/runtime/page-runtime-tabs.test.ts) [目录设计原草稿](../../../tests/runtime/page/database/catalog/table-and-view-page.test.ts) |
| `ui/unit/utils/html/sanitize.test.ts` | **按标准富文本安全合同改写。** 复用规范标记、链接与原值清洁检查，历史编辑器类名按当前允许范围逐项核。 [富文本策略](../../../tests/ui/field/rich-text-html-policy.test.ts) |

| 第十六批参考套件（`ui/unit/`） | 本仓处置与未覆盖项 |
| --- | --- |
| `data-code-editor-integration.test.ts` | **按原应用和节点改写。** 以登记方案、正式 DataView 及回执核独立保存、失败后保留原草稿和正式回读。历史分类归属与现行规则需用明确旧版本根行对照。 [编码编辑](../../../tests/runtime/page/structured-config/data-code/data-code-editor.test.ts) |
| `data-code-integration.test.ts` | **按目录与设计分场景改写。** 当前实际查询依原作用域和视图。无应用时的拒绝、授权宿主以及手选应用切换按原调用复验。 [编码目录](../../../tests/runtime/page/structured-config/data-code/data-code-list.test.ts) |
| `data-set-auth-scope-isolation.test.ts` | **沿查询权限重新验收。** 默认配置与查询失败必须分别可见，维护标签不授予业务权，实际字段范围由正式查询返回。 [权限定责](../../../tests/runtime/auth-nav/data-space/permission-resolver.test.ts) [请求对照](../../../tests/runtime/auth-nav/data-space/formal-owner/data-space-permission-parity.test.ts) |
| `data-set-binding-dialog-lifecycle.test.ts` | **映射蓝图选择器与原设计页。** 当前显式蓝图场景及工作区范围可核。弹窗两次切回原空间、关闭晚回包及可读失败各按真实交互补验。 [场景选择](../../../tests/app/dev/blueprint/blueprint-scene-picker.test.ts) [蓝图入口](../../../tests/app/features/application/application-function-management/application-function-page-entry.test.ts) |
| `data-set-design-baseline-page.test.ts` | **按实际设计宿主改写。** 原布局缺失、失败与成功空文件各有入口，只有完整基线才可编辑。按原文件恢复后通过完整重读才可开放，继续核失效时新旧消费者。 [基线宿主](../../../tests/runtime/page/design/native/data-space-design-page.test.ts) |
| `data-set-design-source-sort.test.ts` | **部分映射模型来源。** 当前保存只写选定来源及原字段约束。字典模型成功、其他类型及失败三种面板展开行为须沿实际分组复验。 [来源编辑](../../../tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts) |
| `data-set-node-panel-readonly-open.test.ts` | **按查看与显式来源变更改写。** 原图身份、界面只读和正式编辑职责各有测试。保留计算字段、只更新显式差异及避免复活旧草稿仍按实际保存批验证。 [设计图](../../../tests/runtime/page/design/data-space-design-graph.test.ts) [来源编辑](../../../tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts) |
| `data-set-relation-readback.test.ts` | **按原关系、正式回执和精确回读改写。** 当前沿模型、关系及视图投影验收。保存失败、缺原关系和后端改写 join 各按同参数独立回读。 [关系编辑](../../../tests/runtime/page/design/native/relation/data-space-relation-editor.test.ts) [持久化](../../../tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-relation-persistence.test.ts) |
| `data-space-design-class.test.ts` | **按真实 PageRuntime 与设计会话改写。** 会话和空间实例隔离，挂载、释放和查询权限取本次合同。两个并行同名空间、双宿主释放仍按原身份复验。 [设计会话](../../../tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-design-session.test.ts) |
| `data-workflow-design-page-lifetime.test.ts` | **按独立工作流设计和执行改写。** 原工作区、步骤、测试输入和结果各有身份。多实例相同模型 A-B-A、对话框关闭晚回包及剩余实例可操作继续按实际入口核。 [工作流设计](../../../tests/ui/views/workflow-designs.test.ts) [运行验证](../../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts) |
| `data-workflow-design-surface.test.ts` | **按正式工作区与完整基线改写。** 当前正式图来源及编辑会话持有原身份，各面板缺实例和跨实例回调应在真实页面验证。 [设计工作区](../../../tests/app/services/workflow-designs.test.ts) |
| `features/application/application-catalog/application-record.test.ts` | **按正式目录投影改写。** 当前规范字段、标签、应用来源和授权入口各自验证，默认匹配需保留正式唯一身份。 [应用目录](../../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts) |
| `features/application/application-function-management/application-function-initialization.test.ts` | **按蓝图工作区及原请求执行改写。** 配置草稿、正式确认和发布各有责任。原写入未知时保留待查对象及后续恢复，禁止借其他草稿重发。 [工作区](../../../tests/app/services/project/blueprint-workspace-dataview.test.ts) [发布隔离证据](ledger-history-part-02.md#publication-pointer-concurrency-20261125) |
| `features/application/application-function-management/application-function-page-view.test.ts` | **按实际功能入口及蓝图配置改写。** 页面只承接声明的视图及节点。应用级生成提示、节点负面样例和允许字段需在当前模型与实际创建动作复验。 [实际入口](../../../tests/app/features/application/application-function-management/application-function-page-entry.test.ts) |
| `features/application/application-function-management/blueprint-dimension-source.test.ts` | **部分映射原节点和维度绑定。** 当前维度设计沿正式节点与模型原标识进入。两个节点交替后迟到结果不覆盖、缺应用或节点即拒绝按实际选择器补验。 [维度配置](../../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts) |
| `features/application/application-function-management/blueprint-source-commit-editor.test.ts` | **按不可变配置版本及原字段改写。** 原版本只读、显式草稿、原模型与字段核验及服务回执各自闭环。六类来源的实际启用和账本消费继续现场验。 [来源草稿](../../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts) |
| `features/application/application-manager/application-manager-model.test.ts` | **按实际应用管理编辑与正式字段改写。** 当前应用归属、原数据库引用和运行地址经同一视图。值归一、新增及已有缺省值要保留正式映射。 [应用管理](../../../tests/runtime/application/application-manager/application-manager-page.test.ts) |
| `features/application/application-scope-binding.test.ts` | **按当前 PageScope 及正式宿主输入改写。** 绑定与授权分开处理，服务作用域只取正式身份。各宿主 UI 的绑定缺失、显式绑定与允许动作分别验。 [应用作用域](../../../tests/runtime/auth-nav/navigation/application-scope.test.ts) |
| `features/system/cache-management/cache-management-model.test.ts` | **按正式缓存查询和标准组件改写。** 当前缓存条件、源行及删除回执通过真实宿主验证。原过滤语义不能更改本次查询的行身份及权限。 [实际缓存页](../../../tests/ui/cache/cache-management-page.test.ts) |
| `features/system/flow-monitor/flow-monitor-model.test.ts` | **按真实监控与原查询字段改写。** 当前用户详情仅用正式查询已返回且可读的字段，显示值和详情作用域各验。 [监控实际页面](../../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts) |
| `features/system/session/current-user.test.ts` | **按正式会话入口改写。** 当前身份取认证会话。缺身份和换人时需拒绝当前调用并清除早期结果。 [登录](../../../tests/app/views/platform/login-view.test.ts) [切域](../../../tests/runtime/auth-nav/navigation/application-scope.test.ts) |
| `value-function-flow-dialog.test.ts` | **按标准值函数选择和原模型视图映射。** 现行候选按正式类型和命名视图读取。真实工作流模型打开、选中后派发节点、重复选择去重须在该弹窗补验。 [值函数编辑](../../../tests/runtime/page/design/data-space-value-function-editor.test.ts) |

两份参考测试支持文件已映射。原 `support/appworks-runtime.ts` 用全局 Symbol 置入 API 与用户快照，当前测试在原宿主边界注入会话和 transport，并保留真实 `DataSpaceRuntimeApi`、`PageRuntime` 或 `NativePageRuntimeSession`。原 `ui/setup.ts` 统一自动卸载、清理浏览器存储。当前 `vitest.config.ts` 装载标准组件夹具，挂载宿主在各套件释放，登录或跨域用例按自身边界显式清理存储。迁移测试应映射各自的生存期与隔离断言。 [公共配置](../../../vitest.config.ts) [缓存宿主](../../../tests/ui/cache/cache-management-page.test.ts) [登录回归](../../../tests/app/views/platform/login-view.test.ts)

<a id="workflow-design-row-identity-20261126"></a>

**第 16 包设计画布的原行选择。** 用实际节点和连线面板及当前 PageRuntime 挂载两个正式 DataView。原节点行和原连线行可以触发各自的图选择。具有同键的复制行在旧实现也触发选择，旧代码取事件对象的同名列。按当前正式结果拒绝旧行的断言失败。候选从原 DataView 验证当前行对象和主键可读性，再用 `getPkKey` 取身份。两面板共用逻辑，正常 Vue 代理行、复制行、刷新前旧行、刷新后新行和原高亮回归共 9 项隔离通过。Vue 与 TypeScript 目标检查及 ESLint 通过，已接入主仓。 实施方案 `plan-workflow-design-row-identity.md`

**第 16 包画布操作的当前节点。** 实际新增节点后，原节点视图与草稿已更新，拖拽和连线输入仍保留旧名单。复用现行 DataView 更新信号和正式可读主键，新增与取消后两种输入与当前视图同步。实测消费者及根全量 12,578 项通过。发布工作台原场景草稿保护参与同组回归，109 份输入一致。画布单独依四个明确文件入库，提交 `ddd1c8683`。真实办件、正式权限和保存回读继续按第 16 包验收。 [设计页](../../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue) [实际挂载](../../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts)

第八、九批参考映射涉及的实际审批设计、办理、详情、逻辑视图、字典和触发选择，共 20 个现行套件、218 项隔离回归通过，用时 31.21 秒。正式生成物已更新。根工程门禁和 12,572 项固定版全量退出 0，109 份工程输入一致，提交 `212f8bff6`。

**第 18 包流程监控的创建人范围。** 固定参考的 `src/data/api/SystemSupportManager/FlowMonitor.ts` 先取该页流程，再按本页创建人去重后的原键查询 `Base_UserInfo`。改前三个现行路由对照均从 `Base_UserInfo` 发出 `Filter:null` 和每页 500 条请求，并接纳无关人员。主仓在当前流程 DataView 接纳结果后按可读的正式创建人键限定原选项 DataView。源页刷新撤销旧选项结果。隐藏或空创建人均无人员查询，迟到旧查询不能覆盖新结果，失败可重试。真实页面挂载、办理、详情与配置页绑定 4 文件、21 项、目标 ESLint 和 JSON 检查通过，使用隔离传输。 实施方案 `plan-flow-monitor-creator-query.md` [现行场景](../../../config/pages/system/flow-monitor/pagedata.json) [挂载回归](../../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts)

### D. 必须单列的断链与依赖任务

1. **整对象生命周期**：06字典、08编码、09逻辑视图、10数据工作流、11JSON、12Excel逐项补完整定义删除；13PDF补创建/删除。不能把字段/分段/配置子树删除当整对象删除。普通保存不核全空间；只有明确删除业务命令按引用语义检查依赖，区分共享资源、存量孤立记录、文件与数据库结果。
2. **审批配置和运行**：P1先让文件、模型、表单关系和办理命令通过同一SPARK data入口；多来源仍各自确认。P2补组织候选与条件等组件，P3补嵌入业务路由/flowid/flowobjid/stepid/workFormId/pageParam/busRowid及回调，P6恢复完整配置和PC/移动交互。`ExecUserList=[]`、通知未传、只调用flowSubmit而不完成End/Failed/Succeeded的现状分别建反例，不能用mock掉表单宿主的mount用例替代。
3. **参考外部依赖按实际使用承接**：17个`@spark-template`声明不等于17包都要搬。`workflow-ui`在固定AppWorks仅声明未import，审批实际使用自身链；`business-table-ui`负责表/视图/字典及字段选择，映射现有DataView级联与标准组件；`organization-ui`实际负责人员/组织选择，补到现有`r-user-picker`体系。旧core/communication/spark-api/vue-runtime、admin壳及通用UI能力按本仓现有层承担，禁止复制第二运行时。
4. **报表外部引擎**：固定参考`ReportDesign`/`ReportViewer`实际使用`@spark-template/report-ui`的ReportHost及Stimulsoft loader。先核已部署的脚本资源、授权配置来源、模板格式、设计快照/运行数据、版本文件路径、保存/导出/释放合同；不把密钥写入页面或计划。通用宿主进入标准组件，查询与模板保存走资源DataView；设计模拟数据与实际授权预览分开，保持未保存离开、切实例取消、事件清理。不能只移植两份Vue而漏实际引擎，也不整包迁入其中无关的OCR/工作簿能力。
5. **工作台可达与发布消费**：现蓝图四区不说明page-design-pane、usePageDesign、DOCX导入已挂载，旧`/dev`也不是现有入口。以正式导航节点/当前工具实例打通，保留原路径；Agent工作流属于20，不与10数据工作流、16审批互相核销。首次创建/发布已实现部分保留，补标准字段绑定和真实运行证据。
6. **新增 6 入口来源关口**。六页参考已定位。mp-open 的 `channels`、`catalog`、`my-miniapp`、`application` 四个空间已证实可装配独立 Dataset Plan、分页读取并按正式键重新装配回读。页面绑定、状态命令与下游消费仍待确认。`channel-overview` 有正式空间，目前无模型和 Plan，须确认概览阶段投影及动作合同。日志页 `conid` 为空，须取得正式查询身份。新增页面按原 URL 落到 `src/views/features/integration/mp-open/ui/` 与 `src/views/features/system/log-viewer/ui/`。 [逐页合同](ledger-history-part-03.md#d99-added-entry-reference-20261125) [分页与字段](ledger-history-part-03.md#d99-added-entry-query-contract-20261125) [实服证据](ledger-history-part-03.md#d99-added-entries-20261125)
7. **空URL身份**：31功能节点分类为20个已有嵌入/隐藏消费者、4个授权暂缓、1个报表设计缺口、6个身份/消费者仍待关联（应用选择、项目蓝图、业务选择、应用设计与交付、我的流程相关、人员选择）。已有组件只是候选承接者，逐个核正式参数和消费者；完整节点ID与证据在清单`classification.blankNavitem`，不得猜URL或补虚假注册凑数。
8. **参考本身缺陷**：旧占位页、router-view壳、图演示与应用导出/报价管理占位单列处置；参考RBAC、前端聚合、失效数据/孤立引用、直接请求和重复草稿不照搬。保留业务意图，按当前合同核缺口；当前已正确修复的关系错误、字段循环、报表CRUD及流程监控路由不重新列未实施。

### E. 服务与外部证据清单

| 待确认项 | 现有证据范围 | 责任与退出条件 |
| --- | --- | --- |
| 审批R16 | 已保存probe记录六项正式主键缺口及四项SPA失败；本次未重新执行这些写入/浏览器验收 | 服务正式模型与查询返回先确定稳定身份；本仓适配核对后重做目标读写/浏览器导航。不能据本地Java源码或工程测试核销；本轮基线9973项测试只证明其覆盖范围 |
| 逻辑视图SaveView | 台账中有旧未知提交，当前源码发布能力受限 | 保留原目标/意图权威回查；服务明确是否写入与支持范围，再决定原意图恢复，不盲目重放 |
| 数据工作流merge/执行及编码 | 旧服务样本不完整；当前新增有明确阻断 | 分别确认正式编码分配、模型身份、合并执行与结果合同；不以静态配置或局部节点测试当执行成功 |
| Excel/API/企业状态链 | 有本地资源与局部历史样本，未覆盖整条当前实服链 | 明确目标和预期结果，逐阶段核正式状态/产物/下游消费；失败记录不扩大为所有同类接口失败 |
| PDF、报表资源、mp-open、日志 | PDF 执行 owner 与服务读取已核，原任务接纳、终态及下游待验。报表引擎待接。新增六页参考已定位，四个小程序空间已取得正式读取证据 | 取得原 PDF 请求定位、当前部署与运行资源。按六页对照补命名视图、概览投影、日志身份及动作合同，再沿现行 SPARK Data 落地。 [六页对照](ledger-history-part-03.md#d99-added-entry-reference-20261125) |
| 数据聚合、文件大小、物理预览 | 当前服务支持有边界；字段/主键投影未完全确认 | 后端范围/身份/返回合同确认后实施；未支持能力保持显式限制，不能拉全数据、猜主键/字段值或伪授权 |

### F. 每批执行协议、测试与验收记录

每批先读本节未完成用例及当前源码，再执行“完整语义→数据合同→ClassModel目录/概要/指南→标准组件及必要业务编排→真实结果”。按需要更新同一台账的用例状态、修改路径、删除的旧逻辑、测试与服务证据；不另起总计划，也不把历史计划文件转为新入口。

有行为缺陷先写能复现真实断链的回归，再修责任层；不写只镜像实现或为文档改动新增测试。优先复用证据附录列出的目标测试：元数据`tests/runtime/page/design/native`、结构化/半结构化资源各专题、审批`tests/runtime/page/structured-config/workflow`与运行页、应用/报表/维度/组织目录及Agent的`tests/runtime/auth-nav/workflow`。新增工作台、报表引擎、PDF、mp-open、日志测试随对应正式合同放入相邻领域，不能以现有文件数量当覆盖率。

公共数据改动必须覆盖：完整绑定键与跨空间同名模型；查询失效/并发旧响应；字段与选择编辑/取消；未加载记录保留；保存成功/部分成功/冲突/未知和原意图核验。标准组件另验继承上下文、数据成员、字段权限、切换与释放。宿主另验真实子页的路由/参数/回调和多实例生命周期；不能一律mock掉关键消费者。

声明或公开源码变更执行 `pnpm run generate:class-model-surface` 后查询及验证产物。相关目标用例、`pnpm run verify` 及阶段集成时根级 `pnpm run test:run` 均须通过，记录实际执行参数和失败结果。根据变更、失败或真实影响扩测与重跑，保持断言和现有门禁。工程门禁、实服读取、写入回执和消费者证据各自记录。

每包记录以下交付凭证：原URL及真实入口、目标应用/节点/空间/模型/视图身份、输入与预期、正式查询/变更/回执、关闭重开、下游结果、取消/失败/未知路径、布局对照、组件/ClassModel依据、已删除旁路、测试及提交。批次收口形成可恢复检查点；有提交推送指令时核对远端HEAD，不把未推送说成已推送。

### G. 完整迁移完成判据与本轮收口

完整迁移以[现行 20 包验收表](#appworks-20-package-acceptance)为准。每项适用用例均需当前证据，范围包含五个小程序页及日志查看页、四文件推广、依赖底座的 SmartBid 正式交付及五层治理。历史 37 个缺 Vue 路径及 31 个空 URL 的语义处置须可追溯。保留原 URL 和目录层级，沿统一 SPARK Data 和标准绑定完成各适用页面。按当前人、正式写入、回执、精确回读、独立重开、下游与异常路径验收，清理已替代的旁路、重复状态和合同。

当期历史研究曾记录第 19 包部分接入暂缓。现行按根规约第 7 节、已明确的治理范围和正式服务前置逐项核对。新增来源、服务责任及原未知结果继续记录当前影响，阶段证据按源码、隔离、服务承接和实际验收分别核销。

本节原始研究交付为项目核对、服务端只读快照、完整文件清单、领域证据及依赖计划。当前实施进度以[台账顶部](ledger-history-part-01.md#appworks-current-implementation-review-20261125)为准。

本轮收口验证：`pnpm run verify:docs`通过（593文件）；`git diff --check`通过；JSON一致性核验通过，覆盖20包、固定参考473文件及Git对象哈希、37缺路径、31空URL分类、91蓝图节点归属/唯一性/父节点、58授权菜单、10未匹配记录/9URL及5新增页面。交付链接存在，高置信凭据模式无命中。独立只读复核纠正了被忽略cache路径引用及“报价管理”措辞，正式证据均指向本次归档。产品代码未变，未重复执行已在`b9c14db6b`通过的全量9973测试；本批形成独立文档检查点，推送目标仍为`origin/codex/spark-data-s1-command-safety`，最终提交及远端结果以实际Git回读为准。

### 2026-11-16 持续实施目标启动 / I01 审批嵌入身份

- 用户已授权按本节完整20包计划持续实现、纠错、烟测、检查及提交推送；目标已激活，整体未完成。烟测使用本轮授权身份，凭据不进入持久记录。
- 迭代顺序沿P0合同核对→对应S1数据/S2组件/S3宿主→S4业务闭环→S5四文件推广；新授权专题仍按现有暂缓范围。每批必须记录正式结果及阻断，局部通过不核销整包。
- I01首先复现审批嵌入业务页读取外层路由：真实useRoute子组件期望/business:first，实际/run:outer，回归已红。宿主提供独立响应式routeLocationKey后，同一测试覆盖目标切换、外层路由保持及卸载注册释放，已绿。此项不改数据读取/保存责任，不开启服务。
- 当前只完成I01第一项局部回归；完整flow上下文fallback、回调生命周期、类型/lint/生成门禁及真实烟测尚待，未提交、未称整体验收。继续从当前未提交差异推进，不重建已完成检查点。

### I01 迭代目标与当前证据（2026-11-16，执行中）
- 总目标：完整20包余下移植、前期错误纠正、标准组件与唯一SPARK data链、四文件运行消费及真实烟测；持续迭代至所有适用用例有当前证据。范围和验收按本节A—G，原权限专题暂缓裁决继续保留。烟测复用用户授权身份，凭据不落盘。
- 迭代顺序：I01审批宿主路由/参数/回调；随后S1正式命令和分来源回执→S2标准组件缺口→S3宿主完整链→S4各业务闭环→四文件推广。遇上游缺口回责任层，服务阻断只阻断对应依赖，不缩减目标。
- 本次新增真实子组件反例：Vue子页useRoute原读到外层/run:outer，修复为业务自身/business:first，切目标更新且外层路由不变；挂载事件原把VNode当组件实例，导致expose的flowSubmit注册为null，现从VNode.component读取公开暴露，卸载清理。两个反例均观察到失败后修复通过。
- 验证：flow-run-route-renderer.test.ts 2项通过；对应Vue与测试eslint exit0。正在正式生成ClassModel，日志cache/iteration-i01-class-model-20261116.log；生成未结束前不称完成。未执行实服办理写入，完整flow参数/回调状态链、集成门禁和真实烟测继续开放。
- Ruling: 使用现有主仓与唯一台账执行，覆盖通用技能的隔离工作树/第二执行台账建议，依据本仓用户明确约束；不增加兼容数据入口。
- I01续验：新增fallbackProps与显式业务query优先级回归通过；办理页目录9文件19项全部通过（cache/iteration-i01-tests-20261116.log）。正式生成首次exit0、1240文件/4230既有semantic gaps；后续类型检查发现resolved路由name可为null，已正规化undefined，类型检查通过后lint仍运行，句柄26797，不得重复启动该检查。最后源码修正后正式再生成句柄18501，日志cache/iteration-i01-class-model-final-20261116.log。
- 尚未修复的明确链路：待办行读取已有StepID但跳转只传wfid/flowid；办理目前从历史步骤rows首行取目标，不能据此猜当前办理身份。后续先补StepID传递/正式目标核验及反例，再接完整业务fallback上下文与提交回调，不把当前renderer局部修复算整流程完成。
- 烟测初始化：本机默认DPAPI凭据路径不存在，未登录、未执行业务写入；本轮用户已授权烟测身份，可继续核已有会话/临时登录，密码不写台账或文件。本问题不阻断源码与回归推进，不标整体blocked。
- I01后续进展：全链verify上一轮exit0（句柄26797已结束），正式生成亦exit0；增加StepID路由回归红转绿，待办跳转保留步骤，prepareFlowRunPage核明确步骤必须存在本次正式实例查询，页面各办理动作不再取历史首行。10文件25测试通过，定向lint通过。自动连续办理不能复用旧步骤，后续须正式后继步骤身份合同。最新源码完整门禁运行中：cache/iteration-i01-verify-steps-20261116.log；旧通过不能代表本次新增已全验。尚未提交，烟测及完整参数/回调仍开放。
- I01真实只读烟测：2026-11-16T10:26:30.742Z，复用.env.local已有wangtao登录配置（此前默认DPAPI路径缺失不代表账号缺失），授权导航GET实际HTTP200/Code200且有Result。白名单证据notes/evidence/appworks-iteration-i01-smoke-20261116.json；未输出凭据/令牌，未业务写入，不证明浏览器和办理提交完成。
- 最新verify修复exactOptionalPropertyTypes后运行句柄38011，测试句柄96256；继续观察原句柄，禁止据观察等待重启。前次步骤检查失败为可选属性显式undefined，已改条件传入；完整flow上下文、命令数据层统一、后继步骤合同仍待实施。
- 新增mount回归：同一实例只切stepid重新查询，未知步骤可见报错；原实现响应依赖已覆盖，测试先于新改动通过，因此保留防退化而未重复修机制。新测试定向lint exit0。最新完整verify句柄38011仍在eslint阶段，系统进程16488显示持续CPU工作，未重启或误判终止。
- I01实服只读继续：notes/evidence/workflow-metadata-read-20261116-i01.json保存wangtao四个流程空间按DataSetID正式过滤的元模型回读，目录3、设计17、监控4、工作台5模型，逐行归属与Count校验一致。未写业务记录；元模型PrimaryKeyFields响应不证明物理主键/运行查询身份，R16缺口不核销。
- 本批复核待处理：自动连续办理仍可能持有旧步骤意图，后继身份必须权威确定；完整上下文/回调成功失败状态和单DataSet命令仍未闭合。不能把renderer及StepID局部修复称审批完成。全量测试50832与门禁38011仍在运行，下一次从原句柄和日志接续。
- I01门禁收口：最新完整verify句柄38011已exit0（含类型/lint/规则/生成验证）；全量50832仍运行且持续产生测试结果，未重启。参照现有CacheDeleteCommandResource与createCacheScenarioBindings核对后续方案：审批应绑定既有pagedata命令视图、捕获原目标与查询身份、分别确认来源结果、未知保留不重放；仅移动HTTP到resources目录不构成统一数据链。后续实现前必须核正式命令协议与可核验结果，不照搬缓存模型或伪造审批身份。
- I01依赖核实：config/pages/system/flow-monitor/pagedata.json及workflow/flow-workbench/pagedata.json当前没有FlowSubmit/FlowBack等命令视图声明，现客户端仍是HTTP协议实现。下一阶段需在原场景声明本地语义command资源（不能伪造后端modelId/权限）、通过已有bindDataSetCommandSubmit统一捕获/提交/未知核验，再替换页面client调用；后端协议已有的FlowSubmitOrStart/FlowBack留适配层，服务没有命令结果查询时明确unknown不重发。
- 本轮是verified wait：全量原句柄50832仍活跃，日志18:32持续增长至252582字节，不能重启或称全通过；工程verify已exit0。源码未再变更，待全量结束后做当前范围审查与提交推送；不要忘记I01仍不是完整审批或20包验收。
- I01生成物复核纠偏：13份shard差异经去除编译器symbol数字后相同；flow-run-route-renderer.vue.json实际仅generatedAt变化、models仍空，不能称公共声明合同新增。正式生成执行证据保留，不手改产物。diff --check通过，实服两份证据均仅白名单业务元数据/状态，无凭据。全量50832仍持续输出；下一步以完整终止结果决定提交，不能提前标通过。
- I01本地检查点：全量原句柄50832 exit0，566文件/9977测试全部通过，689.93秒；日志cache/iteration-i01-full-tests-20261116.log。最新完整verify exit0，diff --check通过。交付范围为嵌入业务路由/公开回调注册、StepID从待办传入及正式实例归属验证、相关回归与只读实服证据；未完成审批命令统一、后继步骤、全上下文/回调状态、浏览器和写入验收，20包目标保持active。本批按授权提交推送到既有分支；不得据此冻结审批整包。

### I02 审批完整身份与统一命令（2026-11-16，执行中）
- I01已提交推送ff608c70ff57aed7f2e5bb97a98818b42ccfced2，远端独立核同哈希、工作区当时干净；566文件9977测试及完整verify通过。
- 本轮先补步骤唯一性：重复同实例/同rowid步骤原先some判断接受，新增反例观察失败；改为恰好一条匹配，runtime测试2项通过。未知/跨实例/重复身份不得发办理命令。完整上下文、异步失效、后继步骤与统一命令继续未完成；本改动未提交。
- I02异步反例：延迟旧实例装配查询，切到不存在的新步骤并拒绝后，旧查询返回仍把prepared写回，业务区被重新挂载；mount反例已观察失败。修正loadPage先等待局部result、核generation后再赋prepared。此测试验证实际宿主状态而不是静态源码；当前定向复验日志见当轮输出，未做实服写入。
- I02上下文断链：新增mount读取子页fallbackProps，原宿主未传而为空，观察失败；现在由本次prepared实例及每个form tab传flowid/flowobjid/stepid/workFormId/pageParam/busRowid，不建数据缓存。子页renderer保留显式业务query优先，读写仍由原PageRuntime/DataView负责。2文件5项通过、定向lint通过；扩展精确字段断言后正在重跑整个办理目录，日志cache/iteration-i02-context-tests-20261116.log。此为上下文接线，不核销提交回调及数据命令缺口。
- I02精确上下文断言首次失败系测试预期误把BUS-9参数文本当正式实例BUS-1；核夹具正式BusTblObjID后纠正预期，保留二者独立语义（不得据参数覆盖正式身份）。最新办理目录回归日志cache/iteration-i02-context-tests-20261116.log，verify运行cache/iteration-i02-verify-20261116.log。异步assertCurrent回调返回boolean而非抛错仍需补证与修复，当前只阻止迟到结果挂入prepared，不核销底层请求失效及统一命令。
- I02失效守卫反例：延迟旧refresh、切到新步骤后释放旧请求，记录正式实例rows读取次数，旧守卫返回false仍继续读（0→1），测试失败。将三处assertCurrent调用方改为assertGeneration失效抛错，保持既有void异常合同，不创建新状态真源；本次覆盖prepare/HTTP续体/图加载。红绿日志cache/i02-stale-{red,green}.log。当前verify句柄37980在源码变更前启动，若通过也须按最终改动复核，不能当最新全验。
- I02卸载生命周期：新增延迟refresh→卸载→释放旧查询反例，旧页面仍读实例rows，观察失败；onBeforeUnmount递增generation并清空原businessRegistry，失效守卫阻止旧续体，未增加新数据状态。定向eslint通过；办理目录回归见cache/i02-unmount-green.log。最新verify37980早于本次源码，不视为最终门禁。
- I02方案细化：现createWorkflowScenarioBindings实际仅负责0DD数据处理工作流，不能借同名视为审批已统一。审批运行拟在E328原场景声明command资源，动作限定submit/back/forceBack/toCreator/revoke，只读选项另按service-query消费；绑定捕获本次实例/模型/唯一步骤/查询身份与输入字段，派发前后复核，不将命令本地ID当后端幂等支持。服务异常或回执不充分一律原意图unknown，核验缺失时不允许放弃换ID重发。先做资源层DataSet回归再接装配/页面与删除直调，独立审查每一来源结果。
- 最新旧verify37980已exit0，但其检查起于I02最终守卫之前，不能当最终基线；现源码稳定后执行正式ClassModel生成cache/iteration-i02-class-model-20261116.log，待完成后再整合门禁。
- I02审批命令资源第一项：新增command/flow-run-command-resource与DataSet真实保存回归，缺模块红后实现通过；未知响应保留hasUnconfirmedSave，第二次save仅verify且dispatch仍1次，禁止放弃未知。此为未接入页面的实现草稿，尚缺正式输入全字段、目标读取身份捕获、动作回执校验、装配及页面切换；不能视为数据链已统一。日志cache/i02-command-{red,green}.log。本次没有服务写入。
- I02命令目标捕获：新增篡改stepId后直接提交反例，原资源仍调用dispatch，测试失败；准备命令时捕获不可编辑校验快照，submit/verify分别核原command主键及action/flowObjectId/stepId，篡改在派发前拒绝，原DataSet保存仍保留未知且不重发。定向测试通过。该捕获仅校验证据，不是可编辑数据真源；正式DataView读取/权限/完整输入及场景装配仍待，尚未接通页面。
- I02正式来源守卫：新增captureTarget合同，原查询失效但命令字符串不变时原资源仍派发，反例失败；准备输入捕获来源校验闭包，submit/verify及成功返回前核对该原来源，失效前置拒绝不冒充unknown。DataSet回归通过；实现仍待真正绑定DataView.captureReadRow，测试闭包不是实服权限证明。定向lint发现键unknown条件与无await异步，已按显式string/Promise核验修正，继续复验。
- I02资源级防重放反例：DataSet首次未知后直接再次调用原binding.submit，原资源dispatch变为2，测试失败；资源记录原命令已派发状态，未知/在途重复调用拒绝，已确认同命令只返回原回执。此为存储适配内部意图/回执状态，不新增页面草稿。DataSet回归红转绿、定向lint通过（初次局部变量遮蔽已修）。完整输入/正式来源DataView与场景/页面接入继续未完成。
- I02命令换ID绕过反例：原资源未知后仍可addRow新目标（即使DataView尚未记录unknown），观察失败。onPrepareInput检查资源内在途/未知派发；submit也阻断其它未确认命令，避免预先准备多行绕过。回归与定向lint通过，扩展办理目录回归运行cache/iteration-i02-command-suite-20261116.log。当前资源仍为未接通草稿，正式来源捕获与完整命令字段/HTTP适配/场景装配是下一步，不把单测试算审批完成。
- I02命令文本输入：意见被替换时原资源仍派发，新增反例观察失败；现将既有HTTP合同中的flowId/formKey/formUrl/formParams/busRowid/nodeId/idea/notifyType/type与原三项身份共同声明为命令输入并捕获校验，非string明确拒绝。回归与lint通过。nextNode/ExecUserList结构化输入和服务结果分类尚未承接，不能称完整办理命令；未进行正式业务写入。上一办理目录含命令回归已通过（原句柄40314 exit0），本次改动仍需后续集成。
- I02结构化输入：新增更换nextNode办理人反例，旧资源仍派发，观察失败；声明原生array字段，校验NodeId/ExecUserList及未知键，捕获结构化只读意图，比较仅正式输入元组签名（不序列化整业务行/草稿）。改人/改节点均派发前拒绝，回归与定向lint通过。仍未接原审批场景/正式人员候选，不据测试夹具声称权限已验或可办理。
- I02场景声明：原E328监控pagedata增加ApprovalCommand语义command资源（无伪modelBinding），正式文本输入、nextNode数组、原生命令主键/staged保存。ScenarioViewConfig声明回归先红后绿。当前尚未加入运行绑定factory，装配会显式缺binding失败；这是本轮未完成中间状态，必须下一步补绑定再整合，禁止提交或宣称可运行。没有修改服务器模型或导航。
- I02 Ruling：正式实例与步骤共同位于A5运行工作台，E328仅监控实例无步骤；将未提交ApprovalCommand声明归到原A5场景，避免跨空间拼接或伪造E328步骤。后端HTTP仍消费既有E328表单身份。声明回归同步目标，未改正式服务。
- 新增runtime-bindings草稿，用同DataSet的WFOBJ_FLOW与RELATIONLINE_STEP唯一行及captureReadRow捕获来源；退回/撤回等适配已有client。submit完整结构与未派发错误分类尚待，装配入口尚未接入，禁止称页面可用。本草稿下一步必须用真实DataSet装配回归确认合同与补齐HTTP适配，再启用；未提交。
- I02实际DataSet绑定回归：首次误将设计pagedata直接DataSet.fromJson（缺正式columns）导致夹具失败，已改用显式语义视图+原只读查询绑定，保留ScenarioViewConfig合同校验；随后准确复现submit适配缺失。补完整FlowSubmitOrStart已知文本/nextNode合同后红转绿，HTTP参数身份/办理人一致。已将createApprovalCommandBindings加入正式loadScenarioDataSet commandBindings合并，原A5命令声明不再缺factory。下一步页面改走原命令DataView、读取WFOBJ_FLOW与步骤后捕获、统一取消/未知提示；尚未删除直调，不称全链统一。
- I02正式命令来源装配：prepareFlowRunPage原只加载E328实例，A5命令捕获所需实例尚未查询；新增原A5.WFOBJ_FLOW refresh反例红转绿，保留两空间不同查询身份，不拿监控缓存冒命令来源。runtime/mount回归通过。新增submitApprovalCommand原DataSet提交编排草稿，严格拒绝在途/旧草稿/未知后新增，只提交ApprovalCommand视图；下一步替换五处页面直调并做整链回归，当前未称完成。
- I02页面写入换接：submitApprovalCommand→原ApprovalCommand DataView→DataSet.saveChanges→绑定资源→既有Flow API整链回归通过；五类页面写操作已替换为executeApproval调用（submit/back/forceBack/toCreator/revoke），删除这些页面直接client写入路径，查询客户端仍存在待统一只读专题。定向lint通过；办理目录与typecheck分别运行cache/iteration-i02-command-suite-20261116.log和cache/iteration-i02-command-typecheck-20261116.log。尚需未知核验呈现、正式模型/步骤与flowId/业务字段一致性、防并发及实服浏览器，不称审批完整交付。
- I02模型一致性：新增wrong flowId反例，初次误因nextNode默认空串提前拒绝而假绿；补nextNode=[]及精确模型错误断言后准确红。正式实例以WFMID校验submit.flowId并captureReadRow包含WFMID，fixture按正式字段纠正后绿。上轮办理目录12文件24项通过；最新类型句柄50768仍须回查。已发现非submit省略nextNode会被公共默认''影响，后续明确输入[]，不能放宽数组校验掩盖。
- I02五动作回归：扩展真实DataSet提交到back/forceBack/toCreator/revoke，省略nextNode原触发默认空串拒绝；submitApprovalCommand明确未传数组为[]，保留传入数组原值并由资源校验。红绿日志cache/i02-actions-{red,green}.log，定向lint见当轮输出。上轮类型50768 exit0仅对应当时源码；最终源码正式生成现运行cache/iteration-i02-final-class-model-20261116.log。下一项必须核Code200但业务Result=false的写入回执语义，不能只按HTTP或Code成功接纳。
- I02业务否定回执：模拟Code200/Result=false的撤回，原链仍成功，反例失败；写操作解包显式否定时抛未确认错误，原命令资源保留unknown（不假定无副作用），五种动作共享适配；只读布尔查询不受影响。整链回归绿。其他回执形态仍需实服合同取证，不能把只拒false当完整签收。
- I02整合检查已启动：审批整域vitest句柄83094/cache/i02-workflow-domain-20261116.log，类型句柄64007/cache/i02-typecheck-final-20261116.log；均实际仍运行，不重启。页面五类client写调用检索无命中，已改原A5 ApprovalCommand保存；只读选项/历史及加签仍各有未统一项，不把五类写替换扩大为整条审批链完成。
- I02整合结果：83094与64007均exit0；审批整域56文件624测试全部通过（97.76秒），类型检查通过。源码稳定后正式生成ClassModel运行cache/i02-class-model-final-20261116.log；本轮还需完整verify/审查/提交检查点及实服烟测，不把624项当20包验收。
- I02最终源码生成4720 exit0，ClassModel 1243文件/1848索引，semantic gaps4248（扫描结果，不称已修）。审批整域56文件624测试与typecheck已通过；当前完整verify与全量根测试并行执行，日志cache/i02-verify-final-20261116.log、cache/i02-full-tests-final-20261116.log。运行期间保持源码稳定；不得因生成中间状态大量文件变化而恢复/手改生成物。
- I02当前复核：业务页面中FlowSubmitOrStart/FlowBack/FlowForceBack/FlowToCreator/FlowRevoke直接协议检索无命中，五类写仅经原A5命令保存及资源适配。加签/只读办理选项/完整回调仍未统一，不扩大完成声明。54295最新verify类型已通过进入eslint；34981全量持续输出，两个原句柄均确认活跃，不重启。diff --check通过；实服业务写验收未执行。
- I02审查补项：资源层unknown禁止重发已覆盖，但系统原生办理页的离开保护/明确核验入口尚缺当前验收；对use-feature-page-runtime/system-navigation/page模型检索未找到本场景unknown离开拦截证据，不能借其它page-tool guard宣称覆盖。待当前源码检查点后按真实导航/关闭行为补反例及公共责任层接线。54295与34981原检查仍实际活跃，未因等待重启，当前未检出失败。
- I02浏览器入口盘点：CUA实际返回browsers=[]且browser access host unavailable，Chrome/Edge均无运行窗口；仅完成只读环境盘点，未打开页面/登录或烟测写入。不能据此称页面失败或验收通过；继续自动化与来源读取，并保留后续浏览器启动/实际可达性验收任务。不因此将20包目标blocked。
- I02浏览器尝试纠偏：原无窗口后通过CUA启动已安装Edge成功；getApp阶段工具因无法可靠判定当前浏览器URL而强制停止。本轮未导航、未输入凭据、未进行浏览器业务烟测；不得绕过该策略用其它UI通道。该限制只影响浏览器证据，源码/服务只读/自动化工作继续。
- I02检查进展：完整verify54295已exit0，全量34981仍活跃、约6975项输出通过。高置信模式扫描三处sk-样式命中均为既有cache/task-*文件名，逐行与HEAD一致，非新增凭据，未输出原匹配串。
- 离开保护核查纠偏：历史记录定位tests/runtime/page/runtime/system-page-dirty.test.ts及SystemPages.useSystemPageDirtySource，现文件确有单页路由/多实例守卫回归；此前仅检索几个目录的“未找到”不能解释为底座缺功能。下一步按原dirty source验证ApprovalCommand.hasUnconfirmedSave，再按实际缺口接线，不另建离开体系。
- I02本地检查点：最终生成4720 exit0，完整verify54295 exit0，全量34981 exit0，569文件9982测试全部通过（947.12秒），日志cache/i02-{class-model-final,verify-final,full-tests-final}-20261116.log。审批整域624测试/类型及diff --check通过。提交范围为原审批命令DataSet链、完整输入/来源/防重放回归、异步与卸载/重复身份及嵌入上下文；不含实服写入签收，不核销加签/只读选项/后继步骤/回调/离开保护缺口。浏览器CUA因无法可靠确认URL被策略停止，未绕过；后续继续独立烟测与公共dirty guard验证。按用户授权提交推送，整体20包目标保持active。
- I03接续核查：NativePageRuntimeSession.runtime公开当前PageRuntime，系统页useSystemPageDirtySource必须处于正式system-page owner下（缺owner显式抛错）；useFeaturePageRuntime目前没有登记该source。下一步仅给审批原宿主登记从原ApprovalCommand读取的isDirty getter，覆盖mutating/hasUnconfirmedSave/原编辑与变更，不存副本；测试须包含实际系统页owner的导航关闭与多实例隔离，不能只mock注册函数即称整体验收。

### I03 未知命令离开保护（执行中）
- 上轮I02已提交推送e558d6a124c40da3becfa30fcd1ac890c2c9ea44，569文件9982测试/完整verify通过，独立核远端一致。
- 本轮mount由真实SystemPageIdentityPool提供owner，原ApprovalCommand.hasUnconfirmedSave变true后assertClean/close原未拒绝，反例准确红（首跑导入路径错误已纠正，不作业务红）。办理页直接useSystemPageDirtySource读取原命令mutating/unknown/editing/pending，不复制状态，接原公共释放保护。正在复验cache/i03-leave-green.log；未知源用查询夹具，仍须真实DataSet未知+导航/多实例补验。
- I03实际未知链验收：使用真实DataSet+ApprovalCommand资源派发丢失回执，hasUnconfirmedSave由原保存链产生；真实SystemPageIdentityPool拒绝close，命令仍持有且dispatch=1。与系统页守卫回归2文件8项通过，日志cache/i03-original-command-leave.log。新增第二干净实例关闭不继承第一未知实例的隔离回归运行cache/i03-multi-instance-leave.log；不是浏览器/实服写入证据。
- I03核验入口：verifyApprovalCommand只对原ApprovalCommand视图saveChanges核验未知捕获，不refresh/addRow、不提交其它视图；真实DataSet未知回归红转绿、dispatch仍1。原生办理页标准RendererButton“核验原办理结果”已接此公共数据动作与可见错误；按钮缺失回归先红，绿复验cache/i03-verify-button-green.log运行中。服务缺原请求权威查询时仍明确unknown，按钮不伪造确认或重发。
- I03回调合同核对：固定参考runPageSubmission在派发前flowSubmitEnd，确认成功后Succeeded；本仓原仅flowSubmit。新增业务编排回归（缺模块红→实现绿2项）：前置取消不派发，确认提交后成功回调失败不调用Failed，错误明确已确认勿重发。实现位于flow-run-business-submit.ts，尚未接页面/完整载荷；后续必须区分unknown与明确失败，不能沿参考catch一律Failed导致回滚未知副作用。测试归business子目录，避免单目录超限。
- I03回调unknown语义：新增未确认提交不得触发Failed反例红转绿，编排接受原命令hasUnconfirmedSave读取函数，确认失败与未知分开；3项通过。接页面前发现现flow-run-handle-options仅保留id/title，丢失方向/选人等回调合同字段，不能猜forward或空人员构造完整载荷；下一步按正式选项合同补解析与标准选人，随后接调用，当前编排仍未接页面。
- I03办理选项合同：固定参考正式返回nextNodes/allowToBackSteps/forceBackNodes，节点有direction/isTurnBack，原当前消费者只识别旧别名且丢方向、小写title。新增正式payload反例红转绿；解析仅保留已声明方向/退回值，不猜forward默认，消费者补正式键并保留既有别名。2项通过。候选execUser范围/数量/可变更及标准选人尚待，不能构造空人员完成载荷。
- I03候选合同：参考FlowRunExecUserRecord明确nodeId/minNum/maxNum/allowChange/userList（UserId/UserName）。新增严格解析器及缺模块红→绿2项，保留空候选不扩大、重复节点/用户拒绝、缺少限制不猜值。当前未接DataView候选/标准选人，maxNum=0等业务含义须沿实际消费及实服再核，不能据解析器声称完整候选授权或选人完成。
- I03查询责任层核查：LowcodeDataSpaceAssemblerInput已有projectionBindings，实际仅对无modelBinding的logical-view接受显式只读factory；spark-data.bindDataSetReadonlyCommandQuery本身支持语义资源。办理选项是实际接口查询，不能为迁移方便伪作file/数据库模型，也不能直接把resourceType改service-query而不补装配/配置合同。下一步先检查ScenarioViewConfig资源定义及现有投影回归，按当前确实被阻断的接口查询补责任层，再接候选DataView。当前没有扩大后端协议、建新服务或前端角色逻辑。
- I03资源合同纠偏：ScenarioViewConfig/assembler的logical-view无modelBinding分支是正式只读投影，不等于后台SQL逻辑视图；platform-auth EnterpriseCatalog已用它承接接口结果，lowcode-scenario-assembly.test.ts有身份/派生/只读回归。故无需为办理选项增加service-query配置类型或公共框架；沿既有projectionBindings将正式接口输出映射为独立只读DataView，查询输入及来源身份仍由同数据链捕获。前条“需扩展资源合同”是未核现有消费者的初判，现撤回，避免重复建设。
- I03办理选项只读投影：新增options-binding及真实DataView回归，缺模块红后实现首跑因误以为captured QueryParams保留queryContext失败；核DataViewLocalQuery.captureParams后改为派发时从原view捕获输入，用WeakMap按该原查询对象传至loadRows，守卫复核原查询值与来源，不存第二候选缓存。只读、正式参数及空候选保留1项绿。尚未场景/页面接线；下一步补迟到/失效反例，再注册factory及候选视图。
- I03选项装配草稿：A5场景声明ApprovalOptions无后台模型只读投影，factory捕获唯一正式步骤+所属实例/WFMID及captureReadRow；loadScenario合并approvalOptions与原definitionBindings.projectionBindings，原definitions只计算一次，避免覆盖工具投影。页面尚未改用，新增factory尚缺实际装配回归；不得据lint或查询单测声称整条选项链完成。接续补输入切换/迟到/失效、原候选scope及页面替换。
- I03迟到选项回归：切stepId后释放旧HTTP，原捕获守卫已拒绝并loadingError=输入已变化；首跑测试错误要求rows清空，与公共DataView失败保留行语义不符。纠正为错误可见且不接纳OLD响应，未修改数据层清行策略。接页面时须消费当次Loaded/error/正式readFieldAccess，不能从保留旧rows绕过查询失效。
- I03实际选项factory回归已通过：同DataSet正式步骤/实例只读Context→createApprovalOptionsBindings→原HTTP→ApprovalOptions.payload，空userList保留。页面仍有optionData shallowRef副本待删；现spark-component useDataViewState是组件层内部能力，公开面未导出，不直接深引内部hook或借UI loading状态伪装响应绑定。下一步核公开绑定/事件观察合同，复用同View状态呈现，避免第二候选真源。
- I03公开状态复用：确认useDataViewState已有正式组件实现，但未从spark-component公开入口导出；新增公开导出复用原桥接，不增加观察算法。真实DataView切换/作用域释放回归缺导出红→绿；正式ClassModel生成exit0，并核ResolvedViewRef及DataViewRuntimeState的rows/requestState合同；函数不在当前ClassModel符号投影内，不手改生成物。日志cache/i03-public-state-red.log及green.log。
- I03页面选项接线：删除optionData shallowRef及两处client直查/赋值，原A5.ApprovalOptions通过queryContext→refresh→唯一payload及captureReadRow读取；呈现复用公共useDataViewState，对查询错误/不可读结果拒绝旧选项。实际页面挂载反例红→绿，原HTTP参数、原DataView响应与可见节点一致；不证明选人组件、回调、自动后继步骤或实服办理完成。
- I03重试纠偏：发现retryShell原先并发重建运行实例+加载页面，可丢失原待核验意图。新增真实系统页retry事件反例红→绿；同一原ApprovalCommand的mutating/unknown/editing/pending统一供离开保护、loadPage及retryPage检查，未处理时不重建。重试改为依次等待宿主装配再loadPage。16文件35项定向测试通过cache/i03-workflow-tests.log。
- I03检查在途：类型检查发现候选allowChange的unknown includes类型不匹配；lint发现复杂readonly数组和跨await getter窄化错误，两项均已按实际类型修正。最新正式生成cache/i03-class-model-final.log、完整verify cache/i03-verify.log与根全量cache/i03-full-tests.log运行中；旧I02通过不能替代本轮结果。尚未提交I03，浏览器策略阻断仍在，未新建服务/改Java/业务写入。
- I03实服只读诊断：2026-11-16T12:04:59.686Z复用授权wangtao登录，仅按当前正式用户ID查询A5.WFOBJ_FLOW_Waiting第1页1条；HTTP200/Code200、Count=0，无待办样本。证据notes/evidence/appworks-iteration-i03-readonly-20261116.json，不保存用户ID/响应业务行/令牌，不伪造PrimaryKeyFields、不回退其它人的第一行；无样本时身份存在性记null。该直读诊断不是SPARK data运行验收或浏览器烟测，没有派发任何办理写入。
- I03后续选人语义核查：固定参考runPageActions.ts:173-191把选人编码为id:name后交ExecUserList，且maxNum=0时不展示选择器、人数验证仍有上限；当前资源单测的裸U1只是夹具，不能当实服编码合同。allowChange扩大范围的参考分支也不能自动等于本仓数据授权。标准r-user-picker是createPickerPreset包装，完整合同沿REntityPickerProps→SparkOptionFieldProps，候选使用optionDataViewKey，字段值使用原命令视图；本轮只核合同，尚未接入，不能用空ExecUserList冒充选人完成。
- I03门禁续修：完整verify的typecheck/lint已通过，AI生成规则报两个函数位置参数过多；将createFlowRunOptionsBinding与submitFlowBusinessPage改具名输入对象，正式规则扫描1925文件通过。继续正式刷新ClassModel cache/i03-class-model-signatures.log。
- I03测试隔离复核：首轮全量已有3项失败且源码签名继续修改，故停止该轮，不把混合快照作为本次验收。限制maxWorkers=2，未改测试断言或15000ms超时，数据空间两个受影响文件+审批+公共状态共18文件66项全部通过（46.29s，cache/i03-bounded-tests.log）；首轮资源竞争为当前推断，未据此改业务或放宽超时。最新全量以同一并发限制重跑cache/i03-full-bounded.log，尚无完成结果。
- I03最终verify已exit0（cache/i03-verify-final.log），包含类型、全仓lint及完整verify:rules；历史AI模型2条warn与page-thin诊断保留，不称无警告。台账顶部改为持续实施20包/I03当前入口，旧2026-11-10唯一入口改历史分层索引，删除过期“维度规则整组编辑”接续提示；文档治理再验593文件exit0（cache/i03-docs-final.log）。全量maxWorkers=2仍运行；公开组件出口变更补pnpm run build cache/i03-build.log，仅构建CLI，不启动Node服务。
- I03后续合同核查（只读源码）：固定参考FlowRunPage.ts.canAutoSubmitAfter(curStepId,nextNodeIds)传下一节点列表；本仓客户端仅curStepId，本地Java参考FlowController:281/FlowService.canAutoSubmitAfter也仅curStepId。因此不能依据参考前端直接新增服务协议；后续须以实际服务响应/正式合同核自动提交语义与后继步骤身份。本轮不改Java、不更改该请求。完整build exit0（cache/i03-build.log，3包重建5包缓存，前端构建通过）；全量仍在途，尚未提交。
- I03接续用例（I04实施前合同核查）：标准r-json的valueFormat=native、valuePath及mode=rows/rowEditMode=inline已存在；JsonArrayRows以局部交互DataView接纳后写回原字段，不能误判为需要再造数组编辑器。选人须沿FieldUserPicker/createPickerPreset→REntityPickerProps→SparkOptionFieldProps及原候选DataView；先验证多节点各自候选隔离、原命令字段写回/取消、空候选不扩大、人数限制及ID:姓名传输，再接完整回调，不能用手传人员数组或第二业务草稿替代。下一步还须覆盖迟到错误不得写入新generation、选项失效不得沿旧selectedNode提交、unknown时不得换目标/重建、自动后继必须取得正式新步骤身份。上述仍为未实现/未验收项。
- I03检查点验收：最新完整根测试pnpm exec vitest run --maxWorkers=2退出0，573文件/9993测试全部通过，1369.11s；日志cache/i03-full-bounded.log。完整verify exit0（cache/i03-verify-final.log），完整pnpm run build exit0（cache/i03-build.log，3包重建/5包缓存跳过及前端产物），正式ClassModel生成exit0（cache/i03-class-model-signatures.log）。未放宽断言或测试超时；首轮失败及停止记录保留。
- I03交付范围：审批只读选项进入同实例DataView、页面删除选项响应副本、未知原命令核验按钮/系统页离开/重试保护；选人解析及回调编排目前只有针对回归，尚未接完整界面/载荷，仍列未完成。当前用户无待办样本，浏览器策略阻断与权威未知核验服务合同仍在；没有实服审批写入，不宣称包16或20包/四文件总体完成。计划继续按本节既定边界实施，不新开Node服务、不改/启停/部署Java。
- I03提交推送完成：实现提交ce76d83debae4fd15fe320af91afb3b1f27906ce已推送origin/codex/spark-data-s1-command-safety，git ls-remote独立返回同SHA；当时工作区干净。所有本轮生成、verify、构建和测试会话均已结束，无待恢复检查进程。当前继续目标仍为完整20包，不标complete；下一轮先按上条选人/原命令输入与完整业务回调的验收用例实施，保持原路径、标准组件和唯一数据链。实服/浏览器与unknown服务合同缺口继续保留，不以本次工程全绿销账。
- I04当前实施：新增ApprovalCandidates只读投影及A5场景声明/正式factory，从原ApprovalOptions.payload按nodeId读取execUser，捕获原DataView查询/行/字段证明，不请求人员目录、不扩大空范围；候选输出包含稳定ID、显示名及原参考协议ID:姓名值。独立节点、空候选、只读、原选项查询失效及实际factory回归3文件3项通过cache/i04-candidate-factory.log。
- I04标准组件纠偏：真实r-json(valueFormat=native,mode=rows,rowEditMode=inline)→r-user-picker组合复现迟到选人写入旧目标，先红再修。FieldEntityPicker在开窗前捕获现有字段/选项公共守卫，useEntityPickerState返回及受控异步写回时沿同一意图继续核验；无页面专用选人缓存。进一步复现原投影来源查询失效但候选视图未发事件时旧值仍可写，useFieldOptions.captureOptionsGuard复用原DataView查询元数据的身份核验getter，不只信Vue缓存状态，来源失效时拒绝写入；非新增授权算法。
- I04参数与命令边界：FlowRunCommandResource在addRow捕获不可变原意图，不能把早建命令当可编辑参数行；保留原防篡改测试与未知保护。复用已存在ensureDataSetStaticInputTable作为唯一可编辑参数源，标准字段编辑后，仅确认时才创建命令捕获；不可变命令不是第二可编辑草稿。真实DataSet集成4项通过（写回/取消不派发、候选节点切换、原选项来源切换、确认后派发最终ID:姓名），日志cache/i04-parameter-command.log。当前仍为实际组件/数据链组合验收，办理页的参数视图、完整选人/人数/多节点/回调接线尚未完成。
- I04合同纠错：I03记录中r-json原生格式属性误写storageFormat，已按实际公开RJsonProps及正式ClassModel纠正为valueFormat；原生路径属性为valuePath，不能猜memberPath。集成首跑因错误属性及全局表格替身没有真实字段而失败，纠正测试配置后才复现业务迟到缺陷；不把测试设置失败当产品反例。标准组件/JSON数组/级联等16文件167项通过cache/i04-binding-regressions.log；最新生成cache/i04-class-model-final.log与扩大影响回归cache/i04-impact-tests.log在途，旧I03全量不作本轮验收。
- I04扩大回归125文件1469项通过（266.05s，cache/i04-impact-tests.log），完整verify上一源码快照exit0（cache/i04-verify.log），完整build亦exit0（cache/i04-build.log）。随后新增开窗前原来源已失效反例：选择器未调用，但求值旧候选触发未处理异常，测试5项断言通过仍因Errors=1判失败（cache/i04-picker-open-red.log）；没有将其记成全绿。
- I04开窗入口补正：复用optionResult.captureOptionsGuard在读取候选/调用选人服务前核原查询；独立于写权限，合法只读查看仍保留。最新选人组合+字段预设/高级组件3文件34项通过且无未处理异常（cache/i04-picker-final.log）。最后源码正式生成cache/i04-class-model-confirmed.log、完整verify cache/i04-verify-confirmed.log、完整build cache/i04-build-confirmed.log运行中；不重用前一快照证明最后两行改动。
- I04检查点验收：扩大影响测试125文件/1469项通过（cache/i04-impact-tests.log），随后开窗前来源失效补正的3文件34项通过（cache/i04-picker-final.log）；最终候选/显式命名视图隔离、原来源失效、组件参数写回/取消、确认后命令提交及实际factory共4文件8项通过（cache/i04-candidate-final.log）。最后源码的完整verify exit0（cache/i04-verify-confirmed.log）、完整build exit0（cache/i04-build-confirmed.log）及正式ClassModel生成exit0（cache/i04-class-model-confirmed.log）。本轮未重跑根573文件全量，不把I03的9993测试快照写成本轮新全量；无已知未关闭检查失败。
- I04未完范围与接续：候选DataView工厂已进入正式A5装配，标准选人迟到/过期缺陷已在公共责任层修正；组合测试证明同一DataSet中的唯一可编辑参数视图与确认后的不可变命令可衔接，未新增第二可编辑业务草稿。本轮尚未把参数视图、人数/多节点限制、通知与完整业务回调接到实际办理页；下一轮先复用既有静态参数表能力及标准JSON/人员组件接完整业务，再确认新后继步骤与真实烟测。当前20包整体、四文件推广、包16及浏览器/实服写入均未验收；不新建Node服务，不修改/启停/部署Java。
- I04提交推送完成：实现提交e5d2dd8fc8590da457ec1fee4e5b06566dafa823已推送origin/codex/spark-data-s1-command-safety；git ls-remote独立返回同SHA，工作区干净。当前目标保持进行中。接续I05从实际办理页的单一参数DataView接线开始，保留不可变命令及原未知意图，不以本轮组件/数据组合通过替代整页及实服烟测。
- I05在途：从65d1238a干净检查点接续，目标是实际办理页参数/标准组件/确认/取消及完整回调，不缩减20包。新增FlowRunApprovalInputWorkspace，同一DataSet持有ApprovalInput和ApprovalNodeInput静态参数视图；候选仍是原ApprovalOptions的独立命名只读投影，原源captureReadRow守卫持续核验。确认时才捕获命令与协议值证明，不更改FlowRunCommandResource的不可变输入要求。已覆盖原查询失效、人数上下限、候选编码范围及参数变化；初跑因对静态输入设置queryConfig使结果标过期失败，按既有静态参数合同去掉不必要的查询配置后通过（cache/i05-input-green.log）。实际页面尚未接线，不能算整页完成。
- I05已证实并修正返回标志断链：现有FlowRunSubmitParams/HTTP已有isReturn合同，但命令资源字段、捕获和runtime-bindings漏掉它，真实DataSet→HTTP回归先红。已补布尔列、命令原捕获比较/类型校验和显式传递；submitApprovalCommand仅在正式列存在时补false，避免公用命令默认文本空串伪装布尔。命令目录回归cache/i05-return-green.log待核最终结果，不改后端Java协议。
- I05零人员节点语义：固定参考对已知nextNodes但无execUser项使用零人配置；候选投影现仅在该节点确属原正式nextNodes时返回空范围，未知节点仍拒绝，未扩大目录范围。反例红→绿，连同参数视图2文件2项通过cache/i05-terminal-green.log。allowChange扩展人员目录仍需按正式授权数据合同完成，不能把候选只读投影当作该专题已完。
- I05页面挂载反例在途：原页面仍有本地selectedNode/opinion、原生input及手传办理选项。测试开始要求正式ApprovalInput标准表单；先修正测试DataSet.getView替身重复包裹导致的递归，随后才复核真实页面缺口，日志cache/i05-page-input-red.log。不把测试夹具错误当产品缺陷。接续还需退回目标DataView、通知、全部业务回调与已确认/unknown分流；自动后继未有正式新步骤身份时不得沿旧步骤重发。

- I05实际页面接线：办理侧栏已移除本地意见/节点选择副本，RendererTable/RendererForm绑定同DataSet的ApprovalNodeInput/ApprovalInput；节点字段复用标准r-column-group行上下文及r-user-picker原候选视图。RTable正式属性showPagination、RJson正式属性valueFormat以源码及指南为准；没有另造页面列模型。6项挂载回归覆盖真实标准表单、通知、业务预处理取消保留参数、确认后一次派发与成功回调。首次确认后busy未释放的反例已修复（刷新页面递增generation前释放本次busy），cache/i05-page-submit-green.log。
- I05自动后继查询：新增ApprovalContinuation只读DataView及正式factory，复用现有CanAutoSubmitAfter(curStepId)接口，捕获原选项证明，只接受布尔结果；不猜未知=false。提交前查询并向原业务回调传enableNext，不沿旧步骤递归重复提交。组合3文件8项通过cache/i05-page-continuation.log；实际服务的后继自动办理效果仍待现场证据。
- I05协议纠偏：正式节点ROWID与MEMO标题消费已补齐，人数限制拒绝布尔/对象/数组及min>max（含max=0），2文件10项通过cache/i05-wire-limits-green.log。普通FlowBack历史目标由后端选定，现有控制器不消费nodeId，故删除前端虚假历史目标选择和该请求字段；强退仍须从原forceBackNodes选择并传真实目标。上述来自固定参考与本地Java只读核对，不等同实际服务验收；3文件12项通过cache/i05-ordinary-back-green.log。
- I05参数生命周期补验：取消重开复用已绑定候选owner，原捕获即使值相同也不能恢复有效；业务回调载荷深拷贝不改变不可变命令。另复现CANCEL/Cancel被误当继续，按原大小写无关取消合同纠正；2文件7项通过cache/i05-cancel-reopen-green.log。完整typecheck最新自然exit0；正式生成、扩大工作流测试、lint、构建仍在途，当前未提交，不将I03全量快照当成本轮全绿。
- I05未完：整页unknown/已确认回调异常与切换组合、allowChange目录扩大合同、整页标准组件及四文件收敛、其余20包和真实业务写入/读回烟测继续开放；浏览器策略与当前账号待办0限制仍未消失。本轮未开Node服务、未改/启停/部署Java，也未向实服提交审批业务写入。

- I05整页结果回归：挂载用例扩为成功/unknown/已确认但回调异常三路径，8项通过cache/i05-outcomes.log，原命令未知不能关闭参数或二次派发，已确认回调异常不再重复办理。进一步以“审批结果未知”可见文案反例复现原capture.assertCurrent在提交后误做新命令清理检查、遮蔽真实unknown；将私有原参数证明与公开新命令入口检查分开，原禁止新命令/取消守卫保留，2文件9项红→绿cache/i05-unknown-message-{red,green}.log。旧扩测有修复前CANCEL两项失败，后续19文件51项已通过cache/i05-page-final.log；不将修复前在途快照判绿。
- I05构建首跑Vite显示built后进程Windows状态3221226505异常退出，未算通过；相同正式build命令复跑自然exit0，cache/i05-build-final.log。最后原参数证明小修之后继续正式生成和相关复验，最终结果待后续记录。当前扩大影响测试及完整verify尚在运行，不能提前提交或宣称全绿。

- I05最终门禁接续：完整verify首轮在verify:lowcode-contracts发现appworks-consumer-ledger.json过期，未算通过；正式pnpm run generate:lowcode-contracts已完成（611 endpoints/243 consumers），没有手改生成合同。最后ClassModel正式生成cache/i05-class-model-last.log自然exit0，最后涉及的workspace与挂载测试lint exit0（cache/i05-last-lint.log）。完整verify重跑cache/i05-verify-confirmed.log会话24914、完整build重跑cache/i05-build-confirmed.log会话83968、扩大影响回归cache/i05-impact-final.log会话26896均在途；保留原句柄收终态，不重复启动全套。下一轮完成门禁后提交推送并独立核remote，然后沿原20包计划继续整页标准组件/四文件与未完业务语义，不据本地通过提前核销现场验收。

- I05扩大影响回归自然exit0：127文件/1483项通过，355.49s，cache/i05-impact-final.log；该进程从最后提示小修前启动，最后小修另有2文件9项通过与目标lint补验。最后源码完整build亦自然exit0（cache/i05-build-confirmed.log，会话83968结束）。完整verify会话24914尚在lint阶段，不伪报通过。
- I06候选接续（未实施）：已只读核现有RendererTabs/RendererTabPane/DisplayEmpty源码，原生slot、lazy及index合同可复用，不需要再造标签宿主。正式ClassModel目录/概要/指南仍须在I06生成前查询。后续须一起核业务页签切换、所有已确认动作的旧步骤防重入、allowChange和完整参考交互；不能只替换el-tabs名称就称整页1:1或四文件完成。当前I05提交范围不包含这些后续实现。

- I05最终工程验收：完整pnpm run verify自然exit0（cache/i05-verify-confirmed.log，最后源码typecheck/lint及全部规则），完整pnpm run build自然exit0（cache/i05-build-confirmed.log，8包缓存有效/前端重建），最后正式ClassModel生成exit0（cache/i05-class-model-last.log）。扩大回归127文件1483项通过，最后unknown提示修正另补2文件9项及目标lint通过；未重跑根全量，不冒用I03的9993项。page-thin对本轮JSON签名的提示已审：它只校验已捕获命令输入是否变化，不承载编辑/取消基线；唯一编辑源仍是原参数DataView，不新增草稿或保存算法。服务、浏览器和整20包验收仍未完成，目标保持active。

- I05实现提交推送完成：89781b25fcff7853bf8b88277c9fae68be295e25已推送origin/codex/spark-data-s1-command-safety，独立git ls-remote与本地HEAD一致，当时工作区干净。所有I05生成、测试、lint、verify、构建会话均已收终态，无待恢复检查。下一轮从本节I06候选接续及完整20包矩阵继续，不能将本轮工程验收视为审批实服或整体完成；不新建Node服务，不修改/启停/部署后端Java。

- I06起点：a1589f136cd0292e7dc594e580ad91c6c5dbfb3c，工作区干净；上轮实现/验收/推送为实质进展，无待恢复进程。本轮不缩减20包，不新建工作树/Node服务，不改或启停/部署Java。
- I06原查询防重复的语义纠偏：只读核本地FlowController.CanRevoke/FlowRevoke及FlowServiceImpl.flowRevoke发现撤回恢复parent原rowId，故不能将同一步骤ID永久封锁；I05页面按submit+stepId行存在直接拒开参数的判断也会误伤合法恢复，已删除。FlowRunCommandResource对同action/flowObjectId/stepId的已确认命令复核原captureTarget证明：原正式查询仍有效时拒绝创建新命令；原查询已被替代且新目标捕获有效时允许重新办理。未知命令原有禁止新增/重发守卫保持，不能借此绕过未知核验。5动作反例修复前5项失败，cache/i06-query-repeat-red.log；测试覆盖命令视图刷新不解除原查询防重、重新取得目标证明后同ID合法办理及不同步骤。实际恢复步骤合同/状态仍须实服验收；本地Java只作参考。
- I06正式factory回归维护：旧样本最后用同一原查询重复revoke并期望进入HTTP未知，现在会在派发前正确拒绝；改为先刷新原步骤/实例DataView取得新正式捕获，再验证HTTP false的unknown保留，未弱化未知断言。命令及实际页面4文件17项通过cache/i06-native-tabs-green.log。
- I06标准组件查询：正式生成cache/i06-class-model-initial.log完成后，从manifest.classIndex定位RTabsProps/RTabPaneProps/REmptyProps/LayoutDataContextProps，读取对应models.typeAlias成员/关系及schema；沿LayoutDataContextProps确认数据上下文继承。实际RendererTabs/RendererTabPane源码支持原生slot、lazy和index，业务页改用标准标签/空态，不再直接拼el-tabs/el-tab-pane/el-empty。该变动只证明组件与绑定收敛，布局1:1及四文件推广仍开放。
- I06业务页签目标：通过selectBusinessForm接纳合法切换，办理参数打开、命令在途或未知时保留原业务表单，取消原参数后才允许切换；workspace原证明同时捕获wfid/flowid/stepid及表单身份，route改变而原参数保留时不得沿旧目标派发或调用新表单回调。watch显式包含stepid。新增真实标签点击+参数取消重开+formid查询+旧目标零派发用例；业务路由子页本文件仍为替身，不能冒充实际业务子页或实服烟测。
- I06标准组件真实缺陷：受控modelValue父级拒绝后，RendererTabs及底层ElTabs仍本地选中新页签。先前false替身导致空组件是夹具错误，不作产品红例；替换为已安装真实ElTabs/ElTabPane后1红1绿（cache/i06-tabs-controlled-real-red.log），实际页面点击也复现aria-selected与父值不符（cache/i06-real-page-tabs.log）。根因核到已安装ElTabs.setCurrentName先提交本地currentName、父值未变不会触发其watch；仅将wrapper选择换computed仍不足。现由标准组件内部before-leave桥接受控更新请求、nextTick后确认父级接纳，再允许底层切换；非受控仍用原默认选择。两文件11项通过cache/i06-controlled-bridge-green.log。后续又复现接纳时重复model更新（1红2绿，cache/i06-tabs-emits-red.log），已在已接纳值分支去重，RTabsProps同步说明受控语义。
- I06在途门禁：最后受控/非受控、一次更新、原数据上下文/布局及办理页/命令回归cache/i06-target-final.log会话33119；最后正式ClassModel生成cache/i06-class-model-confirmed.log会话81518。收终态后扩大影响测试、完整verify/build与提交推送。原查询防重仅覆盖当前DataSet捕获，不能称跨实例服务幂等；服务尚无权威未知核验合同，现场验收继续未完成。

- I06最终目标回归22文件81项通过（cache/i06-target-final.log）；最后正式ClassModel生成exit0（cache/i06-class-model-confirmed.log），完整build自然exit0（cache/i06-build.log，包含标准组件及其依赖构建）。完整verify cache/i06-verify.log会话55240、扩大影响cache/i06-impact.log会话15322在途。标准标签公共面变动须补当前根全量，保持maxWorkers=2避免已证实的宿主资源争用超时，不放宽超时或断言；全量前收敛所有源码修改，测试期间不再修改源码快照。
- I06浏览器实查：cua.getState仍返回browserCount=0及The browser access host is unavailable；未启动替代自动化、未输入凭据、未操作页面、未写实服业务。最小证据notes/evidence/appworks-iteration-i06-browser-20261116.json不保存无关应用清单。该断点只阻止当前浏览器烟测，不把完整20包目标标blocked，因为仍有可实施任务；正式服务写入/回读与其余包验收继续开放。

- I06门禁纠错：verify首轮因flow-run-page.vue平铺导入10个组件违反既有规则失败；沿Settings.vue等现有模式改用SparkComponent命名空间，代码生成规则复验1934文件通过（cache/i06-codegen-final.log）。随后挂载测试的Vitest部分模块mock拦截Vue.__v_isRef导致9项失败，按已有测试模式补mock元信息false，最后9项整页通过cache/i06-namespace-page-final.log；不作为产品运行缺陷，也没有弱化业务断言。最后正式生成cache/i06-class-model-last.log自然exit0。
- I06扩大影响测试自然exit0：128文件1492项通过，291.52s，cache/i06-impact.log；最后命名空间改动另有9项整页补验。最后build自然exit0（cache/i06-build-final.log）。完整verify重跑cache/i06-verify-final.log会话28621在途；当前根全量pnpm exec vitest run --maxWorkers=2 --reporter=verbose已启动，日志cache/i06-full-root.log，待记录工具返回会话。全量期间源码冻结，继续采集原进程终态，不按观察超时重启。

- I06当前接续句柄：根全量cache/i06-full-root.log会话21596，最近write_stdin确认仍活跃，verbose日志已出现70项通过且当次未见失败标记，绝非全量通过结论。完整verify cache/i06-verify-final.log会话28621仍活跃，已通过typecheck/lint/架构/配置/代码规则/文档，当前ClassModel检查在途。下一轮必须继续轮询这两个原句柄，不重复启动，不以工具观察超时判断停止。I06未提交/推送，最后远端检查点仍a1589f136；源码冻结，待终态后修失败或提交推送并独立核远端。目标继续active，不完成、不缩小、不另开总计划。
- I07只读预核线索（非新总计划、未实施）：字典workspace.canRemoveDefinition固定false，要求覆盖数据库、配置与代码引用；当前删除分支仍有entries→definition逆序owner提交但remove入口拒绝。只读Java DictController有{Name}/DeleteDict且说明级联由当前DictService决定，存在接口不能证明完整级联或全局引用；下一步须读服务真实删除/引用合同及本仓消费者，不可仅打开开关。该预核不改本轮I06源码冻结/验证范围，不核销包06整删验收。

- I06接续复核（22:24）：上一轮有实现/测试证据，为实质进展；本轮原根全量句柄21596仍活跃，verbose已出现466项通过、当次未见失败标记，尚无终态，不重复启动。原verify句柄28621已自然exit1，准确失败为tests/ui/renderer/layout文件11/10超限；已收终态，不能再称verify在途。其他规则到该处已通过，但完整verify未通过。待根全量结束后将新增renderer-tabs-controlled.test.ts归入layout/tabs子目录（仅公开包导入，无相对路径依赖），再跑新路径测试/目录规则及必要verify；当前不移动正在采样的测试、不放宽目录规则。I06继续未提交，最后远端仍a1589f136。
- I07只读预核补证：DictServiceImpl.deleteDict先按rowId删BASE_DICT_TYPE，再按typeId删BASE_DICT_DATA；本方法没有配置/代码引用查询，返回值仅定义删除计数，name参数也未参与实际表选择。@AutoCommit与本地源码不证明当前实服级联/授权完整；不能据此开启整删。包02的ProjectPlanningDocumentImportDialog仅定义、未有正式业务挂载；useDevState文件选择调用的uploadProjectPlanningAttachment与后续bindProjectPlanningAttachmentRef均为显式拒绝stub，故当前没有实际上传后的孤立附件证据。附件→绑定→蓝图AI链需正式服务及SPARK data责任方恢复，不能只接按钮；在本地Java全仓未找到planningAttachment命名命中，只能说明此轮源码搜索未定位，不能推断实服必无能力。
- 审批后续只读合同：固定参考runPageActions.createSubmitActionRow以allowChange=1解除candidateUsers选择范围；当前ApprovalCandidates仍仅投影原候选，尚未实现该目录选择语义。prepareFlowRunPage只返回Base_UserInfo完整绑定键，并未因此查询目录；后续须按需查询正式DataView、捕获范围及原选人证明，不能以返回键或手传数组称已完成。三类预核均未修改本轮源码/测试快照，完整20包目标保持active。

- I06根全量终态：原句柄21596自然exit0，578文件/10021测试全部通过，1348.83s（cache/i06-full-root.log）。源码/断言在全量期间未变，未因观察超时重启，也未放宽超时。此前全量中间通过计数不是终态，现以上述完整汇总为准。
- I06目录门禁修正：全量结束后将新增标签受控测试从tests/ui/renderer/layout/renderer-tabs-controlled.test.ts移动到tests/ui/renderer/layout/tabs/renderer-tabs-controlled.test.ts；前后SHA256均为915C16B9D010525F3B1EFB28BCC35F4CFED4667E95893D4EC098FF1677529D51，内容与断言完全一致。目录规则自然exit0。新路径3项验证cache/i06-moved-tabs.log会话46007与完整pnpm run verify重跑cache/i06-verify-confirmed.log会话25423在途；产品源码没有再次改动，不为纯测试路径调整重启根全量或构建，待收终态后提交推送。

- I06最终工程门禁：完整verify自然exit0（cache/i06-verify-confirmed.log，会话25423已结束），移动后测试3项自然exit0（cache/i06-moved-tabs.log，会话46007已结束），目录规则已通过。最后产品源码的根全量578文件10021项、完整构建cache/i06-build-final.log及正式ClassModel生成cache/i06-class-model-last.log均有当前终态证据。全量后仅做测试路径等内容迁移与过程文档更新，未改变产品源码/测试断言；所有I06检查会话已结束，无待恢复进程。
- I06知识候选继续留台账，不未经确认写knowledge或用户记忆：受控标签必须在底层本地选中前确认父级接纳，仅wrapper computed不足；审批步骤可被撤回恢复而复用ID，防重须区分原查询与新正式查询。过程度量按仓内规则追加notes/ai-code-metrics.md，不另建迁移总计划。I06提交的是上述工程修复检查点，浏览器连接/真实审批写入与回读、跨实例原未知核验服务合同、allowChange目录选择、完整布局/四文件及其余20包仍开放。后续须补已确认命令重复入口与业务预回调的组合验收，不能将命令零重复派发扩大成所有业务副作用的幂等保证。

- I06提交推送回执：实现62eb4db7c77f8f24bc7bf5cc15b2b5a3045787b3已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD一致，当时工作区干净。根全量/verify/构建/生成及补验所有句柄已收终态，无待恢复检查。整体目标维持active，不把工程检查点当20包或实服签收。
- 接续工作次序（沿原完整20包矩阵，不另起计划）：先核审批已确认命令重复入口与业务预回调组合、allowChange目录选择及原页完整办理语义，按标准组件与同实例DataView完成；字典整删、DOCX附件/蓝图链等预核服务与引用缺口继续保留并取得正式合同。浏览器host不可用、当前账号无待办的历史只读证据、原未知核验服务合同均不得通过mock/源码推断销账。只在主仓；不新建Node服务，不改/启停/部署后端Java，凭据不写日志文档或提交。

- I07实施起点与范围：从715df7e927854fe26a3720c058b957724e6414c7干净检查点接续，I06验证/推送为实质进展。本轮沿包16办理原查询身份与完整业务回调，明确缺口为已确认动作被重复点击时虽然命令owner拒绝第二次派发，但业务flowSubmitEnd已再次调用；不缩减20包、不开Node服务、不改/启停/部署Java。改动责任方为原FlowRunCommandResource、command/submit及办理页调用链，回归落原command与mount测试，不创建平行计划或公共查询/保存框架。
- I07原整页反例：首次提交确认但成功回调异常后重开/再提交，flowSubmitEnd由2次变3次，原命令HTTP仍1；cache/i07-repeat-callback-red.log明确1失败8通过。目标是重复原意图在业务前置回调前即拒绝，同时保留新正式查询下恢复同ID步骤的合法办理。
- I07已撤回的实施方向：曾用原DataView先暂存命令行、业务取消按pk释放再提交，5文件19项通过；但补“业务回调整个DataSet.saveChanges”反例证明该提前暂存行被一并提交（cache/i07-early-save-red.log，1失败2通过），因此撤回PreparedApprovalCommand及早建命令租约，不将早期绿测试当成安全证明。旧生成cache/i07-class-model.log/构建cache/i07-build.log均属撤回快照，不能当最后验收。首次实现还误把pendingCreateIds的ReadonlySet当数组，已查正式声明；该写法随撤回删除。旧verify因测试DataRow|CrudResult索引类型失败，不作当前结论。
- I07当前实现：原FlowRunCommandResource把已有正式目标/输入/原查询确认检查抽为同一assertAvailable，由原query guard激活的WeakMap仅索引owner函数句柄（不存另一份命令、行、权限或回执）；static assertCanPrepare只调用该原owner。command.assertApprovalCommandAvailable经原view.refresh取得原绑定后只读核验，业务回调前先调用；正式submitApprovalCommand再经同一校验后才addRow/saveChanges。没有早建命令行、没有新后端协议、没有页面层第二防重算法，未知原命令在任何刷新前仍拒绝。ClassModel正式生成cache/i07-class-model-final.log会话96438在途；须刷新后查新公开方法指南并验证。
- I07验证在途：新approval-preflight.test覆盖预检无pending行、业务一般DataSet保存零HTTP、已确认原意图拒绝、新正式目标证明后同ID合法、未知原捕获不变；首次当前源码1失败为测试错要求“核验”文案，原正式提示为“结果未知”，已按未知语义和原捕获断言修正，未放宽派发/身份断言。全部工作流及标签回归cache/i07-workflow-final.log待收会话终态；整页另补业务预回调抛错后保留参数、无命令pending且无HTTP。当前未提交，后续检查与真实烟测仍须分开。

- I07当前回归终态：全部工作流与相关标准标签65文件665项通过，172.22s（cache/i07-workflow-final.log）；完整verify cache/i07-verify-final.log与完整build cache/i07-build-final.log均自然exit0，属于只读预检实现的快照，不包含其后最后原视图保持补正。该补正使submitApprovalCommand在预检前持有原view，并在await后核同一实例才addRow，避免重取同名视图；相关5文件20项通过cache/i07-original-view.log。最后正式生成cache/i07-class-model-confirmed.log自然exit0，已查新static assertCanPrepare的原DataView/input参数及void返回guide；旧PreparedApprovalCommand/prepareApprovalCommand不再存在于源码和生成合同。
- I07最后门禁在途：完整verify cache/i07-verify-confirmed.log、完整build cache/i07-build-confirmed.log已对最后原视图补正重跑；工具会话待下一条记录。不重用I06根578文件10021项快照称当前根全量，也不为局部审批owner改动在没有新影响面的情况下机械重复根全量。当前未提交，原未知结果的权威核验、allowChange正式目录、完整原页/四文件与其余20包、实际业务子页/实服烟测仍开放。

- I07最后原视图补正门禁句柄：verify cache/i07-verify-confirmed.log会话82896，build cache/i07-build-confirmed.log会话79417；继续原句柄收终态，不因观察超时重跑。最后正式生成69172已收exit0，最后相关测试56824已收5文件20项通过。新的owner句柄索引仅由原绑定guard激活，预检与onPrepareInput共用同一assertAvailable，没有额外行副本、早建命令、许可表或第二防重算法。
- I07现场连接复查：在最终门禁期间仅调用cua.getState(emit:false)输出连接摘要，仍browserCount=0/host unavailable；没有启动服务、输入凭据或操作页面。最小证据notes/evidence/appworks-iteration-i07-browser-20261116.json。该现场缺口继续保留，不将本地夹具或代码结果称为真实审批烟测；当前仍有可实施事项，不满足整体blocked或complete条件。

- I07最终检查终态：最后完整verify自然exit0（cache/i07-verify-confirmed.log）、最后完整build自然exit0（cache/i07-build-confirmed.log）、最后正式ClassModel生成自然exit0（cache/i07-class-model-confirmed.log）。全部工作流与标签65文件665项通过，最后原view保持补正另补5文件20项通过；未重跑根全量，不冒用I06的10021项作当前新结果。早期失败/撤回快照与最后检查句柄已逐一收终态，无待恢复I07进程。
- I07边界及知识候选：预检不能通过早暂存正式命令行实现，其他同实例保存会见到该行并可能提前提交；只读资源owner校验与最终命令捕获须复用同一规则。该发现仅保留唯一台账与过程度量，不未经确认写knowledge或用户记忆。当前工程修复不是包16/20包或实服烟测完成；继续allowChange正式目录、原页面完整语义、四文件及其它业务包，保持唯一数据层和现有权限守卫。

- I07提交推送完成：实现dcb655d15c0c58d964837e8ec40ad8e8fc721f0f已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD相同，当时工作区干净。最终检查及早期撤回方案各会话均已收终态，无待恢复进程。当前完整20包目标保持active；接续正式allowChange人员目录/候选身份、原页面完整办理流程及其它包的未完事项，不重建已删除的早暂存预检方案，不把工程检查点当现场或整体验收。

- I08实施范围及依据：从e5c35ead7a73554622a344c00c7abea228f4b1e3干净检查点接续包16允许扩选人员语义；完整20包仍为唯一目标。参考冻结1147b00的runPageActions明确allowChange=1不限制为原候选，默认选择仍用原候选且受maxNum约束；现有实现忽略allowChange，已用失败用例cache/i08-directory-red.log复现。正式目录由prepareFlowRunPage给出E328场景Base_UserInfo完整键，原pagedata已配置allPages及rowid/UserName；不新建后端模型、角色或协议。
- I08实际阻断及方案补充：原DataView.captureReadRow不能证明空结果，现有captureChildResult只适用于正式父子查询，不能借用到目录。最小补充captureReadResult公开能力仅捕获原结果引用、请求代次、实例和查询身份，不暴露权限或复制数据；字段仍经原captureReadRow/fieldAccess。先红后实现，原13项加2项共15通过cache/i08-result-confirmed.log；早期空结果夹具误改绑已使用owner，查原合同后改为首次绑定直接返回空结果，没有放宽owner约束。正式ClassModel生成cache/i08-class-model.log自然exit0，并查DataView新方法概要/指南，参数空、返回同步校验函数、字段权限不由此授予。
- I08当前实现：workspace仅存在allowChange=true且maxNum>0的下一节点时刷新宿主正式目录；命名候选视图按原选项及原目录的查询/字段证明只读投影，限制节点和零人数节点不加载目录。参数确认沿原候选DataView核ID:姓名、防伪名、人数及过期；保留原候选默认值与原命令/业务回调顺序。目录完整查询、可读字段、同值刷新、实例替换均须核验，不增可编辑候选副本。已通过workspace及候选3文件5项cache/i08-directory-workspace.log，实际标准r-json→r-user-picker目录选择和迟到刷新拒绝6项cache/i08-picker.log；尚待边界扩大回归、完整verify/build和现场连接核对，当前未提交，不称包16/整体验收。
- I08扩大回归终态：spark-data全测试、工作流及标准标签127文件2060项通过，208.59秒，cache/i08-data-workflow.log自然exit0；最后可选参数类型修正后，整页补正式目录完整键解析→原workspace→命令输入链（含受限节点不查询目录）与目录业务测试2文件13项通过cache/i08-host-final.log。该整页宿主仍使用部分业务/路由夹具，不冒称实服或完整业务子页验收。新增边界6项cache/i08-scope-green.log覆盖零人数不扩选、空目录、不可读姓名、有限结果、maxRows与目录替换；零人数旧候选错误先红后纠正。最早verify因exactOptionalPropertyTypes拒绝显式undefined，已改条件提供可选getter，不修改类型规则；最后生成及verify重跑在途。
- I08现场：CUA连接摘要仍browserCount=0/host unavailable，最小证据notes/evidence/appworks-iteration-i08-browser-20261116.json；无UI操作、凭据输入或业务写入。没有启动Node服务或修改/启停/部署Java。工程测试不销账现场阻断，目标维持active。
- I08后续源码预核：flow-append-user.vue仍直接el-table/el-select与自建selectedIds/candidates/userOptions；use-flow-append-user直接FlowAppendUserClient添加/撤回，绕过SPARK data命令保存，网络未知可再次派发。下轮沿原包16继续恢复追加参与人真实语义、原步骤/范围与未知回执，删掉被替代的页面数据/提交旁路，不能把本次主审批目录扩选当作追加参与人已迁移。完整20包及四文件分母保持，字典整删、DOCX附件/蓝图链、实服身份与其它已登记缺口继续开放。
- I08最后补正在途：完整verify第二次在lint拦住两处生产代码非空断言（没有规则豁免），已改显式存在性检查；候选/目录3文件10项通过cache/i08-last-candidates.log，原候选身份与字段读取规则不变。最后正式生成cache/i08-class-model-complete.log已自然exit0；完整verify cache/i08-verify-complete.log在途，会话54142。完整构建cache/i08-build-final.log已exit0；生产改动仅上述两处类型收窄后补前端构建cache/i08-build-fe-complete.log，公共包源码与已构建DataView相同。不机械重跑已通过的127文件，但以最后补验与完整门禁收口。
- I08最终自审新增真实竞态：workspace参数确认到submitApprovalCommand内部refresh/保存存在await，原字段证明仅在调用前校验，期间目录可刷新后仍派发。新增refresh/save两种反例cache/i08-dispatch-race-red.log均失败（命令错误地成功），因此本轮扩至原命令owner，不延后掩盖。原FlowRunCommandResource仅索引本次校验函数句柄，onPrepareInput与实际dispatch前复核；证明归原captures持有，不复制参数/权限，确认防重仍只用正式目标证明，不因关闭参数而允许重复已确认命令。
- I08原命令接续：submitApprovalCommand在业务门槛之后才分配命令键和登记参数证明，绝不提前暂存供业务回调一般保存看见；原owner清理函数仅释放确定未派发的同一键，已派发/未知捕获不删。refresh/save失效无HTTP且不残留未派发命令，改正后可重新办理；未知命令即使参数证明失效，仍保留原ID且不再派发。5项cache/i08-proof-unknown.log通过。先前cache/i08-verify-complete.log、build-fe-complete.log已自然exit0，但在本次竞态补正之前，不能当最终快照；最后工作流、正式生成与verify重新执行，随后重建应用。
- I08竞态补正后终态：最后全部工作流及标准标签67文件679项通过，166.62秒，cache/i08-workflow-proof-final.log自然exit0；最后应用构建cache/i08-build-fe-proof-final.log自然exit0。spark-data未再修改，沿本轮127文件2060项的完整数据层回归及完整包构建cache/i08-build-final.log证据；不把前一快照冒称竞态补正后的根全量。最后正式生成cache/i08-class-model-proof-final.log已exit0，并查原owner新增registerInputProof的参数/返回指南（原view、命令键、参数校验函数、未派发清理函数）。完整verify cache/i08-verify-proof-final.log在途，会话23226；高置信新增凭据模式扫描0，diff --check通过。
- I08最终门禁已收齐：完整verify cache/i08-verify-proof-final.log自然exit0（23226已结束），最后正式ClassModel生成exit0，最后工作流67文件679项与最后前端构建均exit0。本轮spark-data完整回归127文件2060项、完整包/应用构建已独立记录，最后改动仅应用审批owner与同调用链并已扩大重验；未重跑根全量，不冒用I06的10021项。自审确认原参数证明与正式目标证明分别承担派发校验和已确认防重；原未知ID保留，未派发清理严格限原键。全部I08检查句柄（含早期失败/旧快照）已收终态，无待恢复进程。
- I08范围结论：主审批allowChange目录扩选及异步派发前证明已工程落地；浏览器host不可用，未执行实服审批写入/重开回读。完整20包、追加参与人旧旁路、原页完整细节、四文件及已登记服务缺口继续开放。知识候选仅留唯一台账与度量，不未经用户确认写knowledge或用户记忆；下一轮沿追加参与人完整输入/输出、步骤列表、添加/撤回与未知结果责任推进。
- I08提交推送回执：实现1784747ead30e9e427b305a1913881eb9d591979已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD一致，当时工作区干净。完整verify、正式生成、最后工作流67文件679项与最终应用构建均已收自然终态，所有旧检查句柄已结束。当前目标仍为完整20包持续实施；下一轮先消除追加参与人页面的直接HTTP/底层控件/人员副本与未知重放风险，原正式步骤、目录及数据权限守卫保留，不新建Node服务、不改/启停/部署Java，不把本轮检查点当真实烟测或整体验收。

- I09实施起点（跨2026-11-16/17）：从6e73c5b193e4d960ea319515c9276db60e5d8fb2干净检查点接续，I08属实质进展。继续完整包16追加参与人语义，不缩减20包。冻结参考FlowAppendUser.ts/UI已核：列表按WFOBJID、发送/接收节点、LastStepID及StepState=0/1；受限候选排除已有办理人，扩选仍默认原候选而非整目录；添加/撤回沿步骤身份执行。当前源码错误为E328监控场景没有步骤模型，页面硬编码该场景并复制appendList；GetExeUsers默认首配置/allowChange=1、直接HTTP与底层选人均仍为后续明确缺口。本轮先落实正式列表及原目标身份，后续继续命令/选人迁移，不将读闭环当整页完成。
- I09列表方案与实现：在A5原正式步骤模型声明appendParticipants命名视图，四个关系输入加活动状态过滤交原查询owner执行，不再浏览器过滤历史页；宿主提供原stepViewKey，先captureReadRow核原步骤及关系，再加载独立命名视图。标准RendererTable绑定完整键，标准字段children/行toolbar替代el-table/列；列表副本删除，当前状态的单行撤回禁用值用DataTable计算列表达，不授予数据权限，操作仍复核原可读行。ClassModel查询了RTableProps/RToolbarProps/RTextProps/RButtonProps目录与声明关系，原有action子节点合同保持；本轮没有组件公开声明改动。真实服务能力仅源码参考，未修改/启停Java，不新增Node服务。
- I09当前验证：新append-list.test按正式pagedata声明查询，同关系有效两行、其它关系/已完成排除、历史原行不替换、伪造上下文与原查询失效拒绝1项通过cache/i09-list-confirmed.log；首次夹具混用命令column.primary与原生isPrimaryKey造成查询拒绝，已按原生声明纠正，不修改查询规则。列表消费者与完整目标切换/挂载回归仍在实施；当前未提交。
- I09列表挂载与身份边界：真实RendererTable/标准字段/行toolbar的挂载2文件2项通过cache/i09-list-mount-fixed.log，最终消费者补守卫后2项cache/i09-list-consumer-final.log通过；两行不同STATUS对应撤回可用/禁用，同stepId换LastStepID触发正式源不符且不查询、不展示旧表。补空结果不回退历史、异步宿主失效、缺少上下文拒绝回归cache/i09-list-empty-race.log通过。公开原过滤函数filterFlowAppendUserList及两层导出已删，旧镜像过滤测试删除，由正式命名查询/标准绑定回归承接；未保留兼容入口。
- I09检查纠偏：第一次扩大回归在清理旧测试时已枚举该路径，收尾报旧文件不存在（68文件通过、679项通过，失败套件是已删除文件），不是业务断言失败；已收自然exit1并在清理后重跑cache/i09-workflow-confirmed.log。完整verify cache/i09-verify.log仍在途，会话82650，后续须对最后公开面删除正式刷新再收门禁，不把早期快照当最终。现场连接复查仍host unavailable，证据notes/evidence/appworks-iteration-i09-browser-20261117.json，零UI/业务写入；未输入凭据或新建Node/Java服务。
- I09最后公开面清理后：旧完整verify亦因lint已枚举的旧测试被移除而自然exit2，已收会话82650；最后正式生成cache/i09-class-model-confirmed.log自然exit0（1252声明文件），完整verify cache/i09-verify-confirmed.log会话15097在途，扩大工作流cache/i09-workflow-confirmed.log会话78777在途。最后源码已冻结，不再在检查途中变更文件集合。完整构建cache/i09-build.log随最后生成启动。
- I09仍未交付项明确保留：选人仍有userOptions/candidates/selectedIds与底层el-select，GetExeUsers默认首配置和allowChange=1、添加/撤回直接HTTP与未知重发尚未收敛到spark-data；状态文案仍为原当前页的原始状态值，参考字典标签未恢复。本轮标准列表/目标守卫不宣称整页或整包完成。后续命令须保留原步骤与目录证明、未知ID、不伪造后端模型；服务源码GetExeUsers支持可选curStepId但实际部署合同未验证，不据此新增前端协议，FlowAddReceiveUser的ID:姓名语义亦须结合实际服务证据核验。
- I09最终扩大与构建终态：清理后的工作流及标准标签68文件679项通过，155.55秒（cache/i09-workflow-confirmed.log，78777已自然exit0）；完整build cache/i09-build.log自然exit0（72876已结束）。最后ClassModel生成已exit0，源码/生成合同中filterFlowAppendUserList均无残留。当前完整verify仍按15097原句柄等待，不因观察耗时重启或把等待当停止；没有根全量新结论。
- I10接续设计方向（仍属本唯一计划，待按当前源码/正式合同落实，不记为实现事实）：优先复用A5已有审批命令owner扩展追加动作及独立receiveUsers输入，避免第二套通用防重/未知算法；撤回追加行须显式携带并验证本次命名步骤视图身份，不能回退历史默认视图或搜首个同ID行。GetExeUsers应由只读DataView承接，原参数及候选由DataView持有，允许扩选消费正式目录、默认仍为原候选，人数以服务正式配置为准，不用已加载行数发明聚合/授权。内外对话框关闭与原未知核验须保持同命令、同ID和原证明；完成这些后再销账追加页。该方向不新增Node服务或后端协议、不改Java，实际接口支持须单独取得现场证据。
- I09最后完整门禁：cache/i09-verify-confirmed.log自然exit0，15097已结束；最后正式生成、68文件679项工作流回归和完整构建均exit0。全部本轮检查（包括旧失败快照）已收终态。当前列表从宿主完整键到原步骤证明、同模型命名查询与标准子组件消费成立；旧浏览器列表过滤与副本已删。工程检查点待提交推送，现场host仍不可用，追加命令/选人/状态字典及20包整体未完成，目标维持active。
- I09提交推送回执：实现dcb1b32d43966773410eab30a20be7efbe6ea353已推送origin/codex/spark-data-s1-command-safety，push自然exit0；git ls-remote独立与本地HEAD一致，当时工作区干净。最后暂存核验补清新测试EOF空行，只有格式改变，全部暂存diff --check通过、含新文件的高置信凭据模式扫描0；没有为格式重复已通过的行为测试。完整verify、ClassModel、68文件679项及build均已收终态；当前无待恢复检查。目标继续完整20包，下一轮按前条I10方向实施追加写链和选人，现场host与原未知权威核验合同缺口不以本次读闭环销账。

- I10实施起点与方案：从c3ea882e2805db438ab268900718cf682921de13干净检查点接续，I09正式列表为实质进展。本轮先完成撤回追加行的整条写闭环，复用A5原ApprovalCommand/FlowRunCommandResource，内部增加targetStepViewKey并严格验证本空间、正式步骤模型及appendParticipants命名视图；字段不发送后端，不新建第二套防重/保存owner。原parent步骤、选中child行、关系和业务状态证明跨预检/保存交原owner保留，原未知只核验、不换ID。将可撤回前置条件归流程资源层复用，页面删除直接FlowAppendUserClient.revokeAppendStep入口；标准Dialog沿现有closeDisabled合同阻止在途/未知关闭。添加与人员输入仍随后沿完整20包同一计划实现，不把本次撤回当追加页完成。
- I10反例在途：新append-revoke-binding.test用真实DataSet及正式factory验证显式外空间键不能回退默认父步骤、仅命名视图存在的child可派发、已确认与未知不能换键重放；先对原实现执行cache/i10-revoke-binding-red.log。已核标准RendererDialog源码及ClassModel RDialogProps.closeDisabled（已有boolean合同），不造私有关闭协议或新底层控件，不修改/启停Java，不新增Node服务。
- I10反例与当前实现：原代码对OTHER空间显式目标键仍成功撤回默认父步骤，cache/i10-revoke-binding-red.log两项均失败；已增加内部targetStepViewKey并原owner捕获，factory严格核空间/正式模型/appendParticipants及原行状态，错误键不回退。合法仅存在命名视图的child派发同一FlowRevoke合同，已确认原查询拒重复，未知保留ID。业务可撤回规则从页面model移至流程资源供factory/页面共用，旧FlowAppendUserClient.revokeAppendStep方法及页面直接调用已删，不保留兼容旁路。
- I10原证明链：captureFlowAppendStep抽取既有父步骤/关系核验供查询与撤回共用；原parent、child行、命名结果和UI上下文证明交原registerInputProof，在预检后及实际dispatch前复核。标准useDataViewState消费同ApprovalCommand的pending/unknown，核验按钮只verify原捕获，不刷新列表或新增命令；命令未明时添加及列表重查拒绝，外层Dialog使用已有closeDisabled保护。不是第二套命令、防重或权限状态；添加/选人仍未迁移，后续继续。
- I10当前验证终态：命名factory与不可变目标字段2文件8项通过cache/i10-revoke-owner-final.log，覆盖外空间键、原child、STATUS拒绝、目标键篡改、成功/未知防重；真实标准列表挂载5项通过cache/i10-revoke-mount.log，覆盖读绑定、成功DataSet提交及回查、未知原ID核验零重派、refresh/save期间失效零HTTP且不残留未派发命令。第一轮8文件28项通过cache/i10-initial-consumer.log含父页未知时外层Dialog关闭保护；两处lint条件写法已按原类型规则改正，不放宽规则。最后正式生成、完整verify及扩大回归继续，当前未提交。
- I10前一扩大快照：71文件701项通过cache/i10-workflow-final.log，174.29秒，72565已自然exit0。完整verify cache/i10-verify-final.log在lowcode-contracts检查发现消费者生成台账过期后exit1（41733已结束），原因是删除旧HTTP撤回适配已改变静态消费者；按正式pnpm run generate:lowcode-contracts刷新（611 endpoints/242 consumers），未手改生成物或放宽检查。
- I10收口自审补正：撤回前先规范化原记录会在字段证明前读取STATUS及不必要的人员字段，现改为先捕获原DataView必要字段再读原值提交；旧normalizeFlowAppendUserListRecord、FlowAppendUserListRecord及无消费者导出同步删除。撤回中的字符串rowId仅作UI忙标志，改为revoking布尔值，不再缓存第二个记录身份。最后ClassModel已按正式链刷新，完整verify-confirmed 27310、最后工作流与Dialog/view-runtime-state回归、完整build在途；旧快照不冒称最后源码结果。
- I10最终门禁终态：最后完整verify cache/i10-verify-confirmed.log自然exit0（27310已结束），正式ClassModel与lowcode-contracts生成均exit0；最后工作流、标准Dialog及view-runtime-state共71文件701项通过，143.32秒，cache/i10-workflow-confirmed.log自然exit0（28992已结束）；完整build cache/i10-build-final.log自然exit0（81100已结束）。所有本轮检查句柄含旧失败快照均已收终态。未重跑根全量，不将I06历史10021项当当前结果。
- I10现场与范围：本轮仅复查CUA连接，仍browserCount=0/host unavailable，证据notes/evidence/appworks-iteration-i10-browser-20261117.json；无UI/实服业务写入或凭据输入。撤回追加行已工程闭环进入原命令owner，unknown/防重与父对话框保护均有当前夹具/挂载证据；实际撤回、持久回读和权威未知核验仍缺现场支持，不称包16或20包验收。添加、GetExeUsers及选人仍有已登记旧入口，下一轮继续同一命令和DataView承接，不新建Node服务、不改/启停/部署Java。
- I10提交推送回执：实现557e1b15078799fea62b2166e3d6d36c67f07d34已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD一致，当时工作区干净。最后完整verify、正式两类生成、71文件701项及完整build均已收终态；暂存diff --check通过，含新文件的高置信凭据模式扫描0。当前无待恢复检查。下一轮按I11继续GetExeUsers→原参数/候选DataView→标准选人→同一ApprovalCommand添加动作，纠正首配置猜测、allowChange默认扩选与max=0无限人数等旧逻辑；默认仍以原候选为准，服务未确认协议不凭Java源码新增。完整20包、真实撤回回读/未知核验及四文件仍开放，目标保持active。

- I11当前实施（2026-11-17，从89ee5c75f6f550a6ad15a874b8c52f2b6fdae425干净检查点）：继续添加参与人完整链，不缩减20包。新AppendOptions只读语义资源用原parent步骤证明调用既有GetExeUsers，按ReceiveNodeModelId匹配而非首项；保留原payload，严格复用parseFlowRunExecUsers，未声明allowChange不扩大。选项测试cache/i11-options-green.log通过；不新加curStepId等未确认服务协议。client.getExecutionUsers已改返回原数组、固定isAdd=true，旧宽松转换类型已移除，页面旧调用/导出仍待整体替换，当前工作区为未提交中间态，不能称typecheck已通过。
- I11候选共享纠偏：扩选是原runtime候选加可读目录，不得因目录未包含某原候选而缩小其已获准范围；原候选ID重叠时保留原值。createFlowRunCandidatesBinding增加显式append资源ID、assigned只读原列表及isDefault投影；排除已知已有办理人并捕获原列表/目录/选项证明，默认标志仅来自原候选，目录不整批默认。先红cache/i11-candidates-red.log，改后options/candidates/directory-scope共3文件9项通过cache/i11-query-stage.log；原空/隐藏目录测试按原候选仍获准的语义改正，未放宽不可读目录项、完整性或失效断言。A5已声明AppendOptions/AppendCandidates并在现有options runtime factory接入。
- I11后续落实次序（同一计划，非完成事实）：1) 原参数AppendInput静态DataView、每次打开独立候选命名视图并在非未知关闭时释放，防组件重开绑旧owner；2) 共享选择校验从候选DataView捕获，不另建人员数组；3) 原ApprovalCommand增加append动作/receiveUsers/candidateViewKey，原target证明含parent+AppendOptions，候选与编辑参数证明归input守卫，关闭候选不能解除已确认防重；4) 标准Form/UserPicker替代el-select，UI移除lowcodeHttp/userOptions/candidates/selectedIds及旧model，内外Dialog及页面dirty守卫消费同DataView；5) 当前完整门禁/烟测/提交推送。当前仅局部查询测试结束，无运行检查进程；下一步从上述工作区继续，不新建Node服务、不改/启停/部署Java。

- I11参数/命令实施：新增同DataSet的AppendInput静态参数视图，每次打开建立独立selection候选命名视图，复用原步骤、AppendOptions、已有办理人及目录查询证明；仅原候选isDefault参与默认值，max=0拒绝，不猜首节点或默认扩选。命令仍为原ApprovalCommand/FlowRunCommandResource，append的receiveUsers/candidateViewKey是内部输入，既有FlowAddReceiveUser合同不变；正式配置证明归target，临时候选/编辑证明归input，关闭临时候选不能解除已确认防重。显式Result=false经原操作回执助手拒绝确认，已派发仍保留unknown/原ID，不盲重发。
- I11页面替换：标准RendererForm+UserPicker完整绑定AppendInput/AppendCandidates，人数只读绑定AppendOptions；旧el-select、userOptions/candidates/selectedIds及直接HTTP调用移除，旧页面model删除，HTTP适配公开barrel收窄。父子Dialog和系统页owner消费原DataView参数/命令状态，未处理参数不能重建运行实例、切换业务表单或另开办理；取消已知输入释放本次候选。自审补目标切换后取消重查，避免新标题展示旧列表；未知仍不得关闭/换ID。
- I11已收局部门禁：原查询3文件9项、选择校验1项、参数/命令5种结果通过；标准列表/加人挂载最终10项cache/i11-target-cancel.log通过，覆盖原默认、排除已有办理人、取消零POST、成功POST后回查、unknown原ID核验零重派、迟到选择拒绝、目标变化拒绝并取消重查。父页新增动态AppendInput/关闭保护2文件21项cache/i11-dialog-guard.log通过；标准Dialog/Tabs/view-runtime-state 4文件35项cache/i11-dialog-runtime-final.log通过。前端完整build cache/i11-build-final.log已exit0，但后续目标取消与签名补正仍须最终重验，不冒称旧快照。
- I11检查纠偏：旧加人挂载扩展夹具误将整表声明传addTable(columns)，9项在夹具装配失败，已改正式DataSet.fromJson装配后9项通过；父页关闭保护误用了不存在loading属性，改按RequestState后11项通过。lint4处已修（可选链、unknown数组返回、??=），后续规则发现5位置参数超限，已改命名options对象，不放宽门禁。当前完整verify-confirmed会话45986、正式ClassModel-confirmed会话89813在途；之前verify-final已自然exit1，完整工作流75697仍按原句柄等待，不重复启动。未提交。
- I11现场复查：CUA browserCount=0且host unavailable，证据notes/evidence/appworks-iteration-i11-browser-20261117.json，零UI/业务写入/凭据输入。未开Node服务、未改/启停/部署Java。追加状态字典、真实持久回读/撤回、权威unknown核验、完整20包及四文件总验收继续开放，工程测试不替代现场验收。

- I11最终源码冻结后：正式ClassModel cache/i11-class-model-confirmed.log自然exit0（89813结束）；最后完整verify cache/i11-verify-confirmed.log自然exit0（45986结束），typecheck、全仓lint及完整规则均通过；最后完整build cache/i11-build-confirmed.log自然exit0（69256结束）。工作流最后扩大cache/i11-workflow-confirmed.log仍按95541原句柄等待；前次扩大72文件697项177.74秒已结束，仅作前一快照，不将其当命名参数补正后的最后证明。独立只读代码审查review_i11在途；未经确认候选仍只留本台账，不写knowledge或记忆。
- I11最后扩大已收终态：cache/i11-workflow-confirmed.log 76文件733项全部通过，178.51秒，95541自然exit0。完整verify、最后两类正式生成与完整build均已结束；没有待恢复检查进程，独立审查仍在途。未重跑根全量，I06历史578文件10021项不作为本轮当前结论。
- I11独立审查已结束：review_i11只读审查给出Ready（仅本轮局部），无需阻断的重要新增问题；核对配置/目录/已有办理人原证明、target与input防重责任、unknown原ID、取消及父页保护。真实烟测/持久回读/权威unknown核验、20包/四文件总验收列为既有开放范围，生成细节由正式生成和门禁核验，不将局部Ready扩大。当前所有检查与审查均已收终态，准备提交推送。
- I12接续只读核查：冻结参考追加页状态显示消费应用级字典“流程办理状态”与“流程步骤状态”，本仓追加表当前仍展示原码；E328已有Dict_state用于实例status，不等同这两类步骤字典，不能套用。下一轮先核同一SPARK data对应用级字典的资源接入合同及标准Select只读标签消费，再实施/重验；不伪造正式模型身份，不加第二套标签数组或前端权限，不为此修改后端或新开Node服务。
- I11提交推送回执：实现2047b96eb79aa17b88dd3087bb835a4ddccaad97已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD一致，当时工作区干净。暂存含新文件diff --check通过，高置信凭据模式扫描0；最后76文件733项、完整verify、正式两类生成与完整build、独立只读审查均已结束，无待恢复检查。当前目标仍active，下一轮沿前条I12状态字典与原页完整语义继续；未开Node服务、未改/启停/部署Java，局部检查点不称现场烟测或20包完成。

- I12实施起点（dde29aa0d7e439482b6d6f911cbc6db8730ac1be干净检查点）：继续完整20包，先恢复追加列表原“流程办理状态”/“流程步骤状态”标签。已核冻结参考以应用级字典读取，不带场景模型身份；本仓DataSpaceDesignApi.readRelationDependencyOptions已有同类应用级GetData字典查询/完整分页，但用途固定、内联HTTP不可被业务页直接复用。方案按真实缺口抽取同一字典资源读取适配，原依赖字典沿该适配保留原合同；新增只读语义DataView工厂及正式配置，由标准Select字段完整绑定消费，不伪造正式模型/权限，不复制标签数组。先补跨页/未知主键/原scope与异步失效反例，再接页面并回归。
- I12现场只读诊断：授权本地环境的企业/账号及最新凭据一致，登录实际HTTP200/Code1003、无Result；确认响应合同后停止继续重试，未发起字典查询/工作流写入，不推断字典服务缺失。证据notes/evidence/appworks-iteration-i12-dictionary-readonly-20261117.json不含凭据/token/业务行；这不是SPARK data运行或浏览器验收。前端仍可按已有正式请求合同实现和验证，不将此局部登录失败作为20包停止理由。
- I12当前实现：已抽取ApplicationDictionaryResource及内部应用字典完整读取适配，原关系依赖字典复用同适配；读取保留真实rowid与原val/txt，不造场景模型身份，验证全部分页/主键/当前scope及候选代码标签。A5声明AppendStepStates/AppendHandleStates只读逻辑视图，标准Select字段消费完整键，页面无标签数组。第一个只读视图测试因默认分页只显示20行而失败，改为正式pagination=none配置；原先计算optionValue列实际有值但read=invisible，已改适配内规范化value/label投影，未放宽数据权限。挂载11项cache/i12-labels-green.log已通过，继续补字典查询失败及失效后不展示旧标签。
- I12阶段验证：API包正式配置全量52文件1570项cache/i12-api-full.log通过（30493已结束）；随后字典新增异常值/重复代码与原设计读取共2文件183项cache/i12-resource-confirmed.log通过。包内原ROWID输出测试夹具把来源主键ID和模型声明rowid混用，已按该用例目的声明ID，不修改生产主键一致性守卫。该缺陷不由本次字典提取引入，但已按用户修复全部检查失败要求处理。当前有全仓lint2810、ClassModel76142及标签扩大挂载在途；未提交，最终全量门禁尚未完成。

- 智能投标 I0（2026-11-17，独立任务，完整20包原任务继续保留）：为独立资源与新APP创建修复企业资源目录入口。确认目录/服务器/表视图owner及数据库页生命周期标识错误硬依赖readRequestScope；复用既有lowcodeCatalogDataSpace/readAuthenticatedRequestScope，仅未选应用时使用认证目录，已选应用仍走原dataSpace。三owner合并同一捕获与失效守卫，精确模型预检显式传本次dataSpace，不搜索替代空间，不放宽租户/权限。I0相关生产影响面为database/catalog/scenario.ts、table-view.ts、database/directory.ts、server/resource.ts及DataBaseManage/index.vue；测试为原数据库范围与新增directory-enterprise-scope。原计划已授权直接实施，范围仍属独立资源创建阻断，不另开平台计划。
- 智能投标 I0反例与检查：修改前typecheck exit0；正式generate:class-model-surface exit0（1258声明），核LowcodeApi两个scope合同及DataSpaceApi原owner。三目录12项中9项在原代码因no application selected失败，改后12项全过。数据库扩大首轮19文件453项仅1项错误文案断言不匹配（实际守卫正常），已同步公共错误语义；随后现场数据库空白由页面scopeFingerprint造成，新挂载反例按预期失败于同一readRequestScope，已改消费共用fingerprint，待复验。日志cache/smart-bid-directory-scope-red.log、smart-bid-directory-scope-green.log、smart-bid-database-regression.log、smart-bid-directory-mount-red.log。局部结果不证明完整平台或新APP完成。
- 智能投标 I0现场：当前会话已通过用户授权账号登录本地5273前端；企业级服务器页真实显示5条服务器记录，不再要求选择业务应用。未创建/关联新资源、未提交新APP；数据库页面修复后继续现场验收。其他会话字典/工作流/标准组件与生成物改动保留，未纳入本任务提交。完整智能投标目标已由create_goal建立active，依docs/smart-bid/iteration-plan.md推进I0–I7，不把本次入口修复当总体完成。
- I12补正与现有证据：最后API全包52文件1572项cache/i12-api-confirmed.log通过，47614已结束。真实标准列表/Select共2文件19项cache/i12-labels-scope-green.log通过，27588已结束，覆盖值0的规范化标签、查询失败不展示旧表、原执行域失效不保留旧标签。失效测试先仅改未声明queryContext，不能代表应用字典目标变化；已改实际scope与正式queryConfig变更。随后确实暴露useFieldOptions旧来源失效向渲染抛异常，公共链改为从原查询metadata捕获诊断、拒绝旧候选，不改权限。原红证据cache/i12-labels-scope.log，修复后绿色。lint单项strict-boolean已改显式length>0，未放宽规则。
- I12共享主仓观察：检测到非本轮数据库目录源码/测试改动及SmartBid文档提交（5ad955bee位于本轮检查点之后）；它们不由本轮生成，不回滚、不覆盖、不默认并入本轮提交。后续正式生成/全仓门禁针对实际共享工作区快照，提交前须重核HEAD及文件归属，不能把他人未提交源码的派生合同冒称本轮独立成果。当前正式生成65652、完整verify93598、工作流/choice/picker扩大14339在途；独立只读I12审查review_i11在途，最后源码稳定，未提交。
- I12独立审查及补正：review_i11给出局部Ready，无新增阻断；明确无事件scope变化依赖宿主失效通知，不扩大为任意外部变量自动刷新。审查指出既有optionValueTrim先求trimmedOptionSource的路径仍可抛原scope异常；该问题属同一公共链，已增加真实只读绑定挂载反例cache/i12-trimmed-red.log（出现原scope未处理异常），实施前移原结果诊断、求修剪源前拒绝失效视图，未增加权限或页面映射，当前重验9874在途。
- I12共享协作确认：用户已明确“有其他任务并行修改”，故保留数据库目录与SmartBid变更，不覆盖/回滚、不将它们默认纳入本轮提交。完整verify-final93598已在lint发现数据库catalog/table-view.ts及directory.ts的2处consistent-type-imports错误后失败，均为另一并行任务改动，本轮不冒称全仓通过。最后源码仍需统一门禁重验；当前工作流/choice/picker旧扩大14339按原句柄等待，正式生成65652已完成，之后修剪链补正仍须最后生成。
- I12修剪路径已收口：cache/i12-trimmed-green.log两文件36项通过，9874已结束；独立复核无依赖循环、有效来源的坏配置仍按原合同报错，修剪路径原set-aside已解决。无事件外部scope变化仍由宿主失效通知，不宣称任意变量变化自动清理。前次扩大84文件809项cache/i12-workflow-options.log已自然exit0，仅作补正前快照；最后扩大93882、正式生成1245、API与本轮消费者lint45874、完整build与rules各按原句柄等待，不重复启动。
- 智能投标I0 MySQL现场（2026-11-17）：用户指定MySQL；独立库spark_bid经原DataView/DataSet一次创建，正式ID=8C0FC2087F5D4103987A0D1FC6C3045B。回执、GetData和按ID冷重开一致；物理表查询Code200/空列表。证据notes/evidence/smart-bid-i0-mysql-20261117.json，不含凭据。未提交注册表或凭据测试，未关联旧库；新应用关联继续执行。
- 智能投标I0新增修复：实际元模型State为非输出列，原新增默认值导致DATA_VIEW_NEW_ROW_FIELD_UNKNOWN，红例复现后删除页面State写入。实际服务重分配Id，原页面查临时ID误报失败；DataView已正确接纳新主键，但公开保存统计未传映射。现仅在确认回执中增加createdIdentities，DataSet原视图统计原样传递；页面保存已确认身份，回读失败只读重试，分页外目标使用同模型createQueryView正式过滤并释放，不猜同名行、不增权限、不重放新增。22项保存用例通过（含Id/rowid、断读、分页外及同名不代替），最初误用过滤构造器及增量合并完整集合边界已由测试发现并按原合同纠正，不放宽数据层规则。先前三目录与整页19文件454项已通过；最新扩大数据层/目录、正式生成和verify仍在途，不冒称全量完成。
- I12最后一轮公共链纠偏：先前“options求修剪源前直接拒绝”的实现吞掉坏级联配置，完整扩大cache/i12-workflow-confirmed.log最终83文件通过/1文件失败、809项通过/1项失败（93882已结束），不是全部通过。已改trimmedOptionSource先校验原配置，再检查原结果/请求状态后才读行；scope异常转诊断仍成立。全部choice与追加列表11文件112项cache/i12-options-validation.log通过，62655已结束，独立复核最终局部Ready。完整build-final曾因提取后遗留未使用private client而失败，已删除旧client/import；补正后完整build-proof已构建成功，等待收原句柄45934终态。最终ClassModel-proof53758、工作流-proof54434、typecheck-proof36482、API/消费者lint-proof84703按原句柄收尾。
- I12门禁归属：用户明确将数据库目录两项type-only import交给数据库任务修复，本轮不修改其文件。共享快照后续typecheck-proof又见该任务db-view-ops.ts使用不存在DataViewFilter.create，记录其准确来源，不改它、不缩减全仓门禁。当前检查范围能通过不代表完整verify通过；待并行任务收口后统一重验并按本轮文件清单提交。
- I13接续只读核查（尚未实施）：设计页保存为直接文件上传→模型/节点/连线/表单DataSet.saveChanges→再直接SaveFlowAndFormRelation，存在两次表单写入口；序列化还对FORMID/FlowID作rowid/目标回退，末端只看rows而非原编辑覆盖证明。只读Java源说明该关系接口是删除重插且拒空，但不是实际部署能力证据。另发现设计页等调用方向()=>void的assertCurrent传()=>own===generation，false返回不会中止；后续需按原目标身份、真实DataView证明与同一保存owner整体修复，不凭源码改Java/新协议、不把局部检查点当完整业务冻结。
- I12最后行为门禁：cache/i12-workflow-proof.log 84文件810项全部通过，308.82秒（54434已结束）；API包52文件1572项、全部choice与追加列表11文件112项均已记录。最后完整build-proof45934已自然exit0；最后API与本轮消费者lint84703自然结束无错误。旧typecheck-proof因并行数据库DataViewFilter.create失败已结束，用户已将该文件收口归数据库任务，当前已观察其改为condition及type导入，故启动完整verify-proof68806重验；当前typecheck已过、全仓lint在途，不重复重启。正式ClassModel-shared-final88367当前生成已完成，仍须收原句柄并核本轮/并行源码的派生产物归属。
- I13只读核查补充：prepareFlowDesignViews、syncFlowDesignNodeAuthView与saveFlowDesignInfo的assertCurrent正式类型均为()=>void，页面多处传布尔返回后未抛错；file读取catch还会吞掉非404及assertCurrent异常再退回旧模型文本。当前流程图/关联保存缺真实DataView目标证明和同一文件保存owner，需按完整输入→正式目标→分来源实际提交/回执→回读/取消的阶段语义纠正；不因找到单点bug就对整体保存冻结或增加后端协议。尚未实施I13，I12工作区保持冻结待门禁与提交。
- I12检查等待事实：最后84/810、完整build-proof、正式ClassModel-shared-final、API及本轮消费者lint均已自然完成；当前唯一活跃本轮检查是完整verify-proof68806，已过typecheck、仍运行原eslint进程。只读进程观察显示该eslint持续消耗CPU，系统同时有并行任务的全量测试/类型进程，不据耗时终止或重复启动；不把未终态写成通过。数据库源码已观察其修复，当前未修改对方文件。
- I12完整verify-proof已收失败终态：68806结束，数据库两处导入及create问题消失，随后在共享spark-data/src/data-view.ts报7项lint（1项非简单数组类型、6项旧withViewQueryDefaults辅助函数的非必要??=）。当前并行任务已加入createdIdentities回执映射，观察其数组声明已修正为Array<...>；未把其余6项归因为本轮引入，也未修改对方公共数据层。当前无本轮运行检查；最后本轮84/810、API52/1572、choice/追加11/112、完整构建、两类生成和独立审查都有结束证据，完整verify仍未通过，待共享收口不能提交为全仓通过。
- 智能投标I0应用与用户纠偏：新APP D8490EC99436A8B9AFDE205BE3153802（spark-bid/智能投标平台）主表与默认库/负责人/根导航两阶段均Code200，默认库8C0FC2087F5D4103987A0D1FC6C3045B。用户明确SAAS及软件项目，两字段最新回执均1；不将软件项目标志恢复为否。冷重开已见应用、负责人、两标志与默认库，原字段响应继续补核；完整蓝图/业务未完成。证据与截图沿notes/evidence/smart-bid-i0-mysql-20261117.json及smart-bid-i0-saas-20261117.jpg。
- 智能投标I0门禁进展：数据层/数据库79文件1845项、完整build均自然exit0；首次最终verify只在新增映射数组类型写法被lint拒绝，已修为Array<T>，正式ClassModel重新生成exit0，verify复验在途1403。根全量85497在途，已出现部分设计页超过15000ms的失败，尚未收终态或定因；不得称全部通过或抹掉失败。未改规则/超时阈值，未提交本轮代码，其他任务文件继续保留。
- I12共享lint复核：对当前data-view.ts执行无缓存pnpm exec eslint的23616已自然exit0，cache/i12-shared-data-lint-recheck.log为空。该文件已由并行任务修正数组写法，正式QueryParams可选属性的6项错误在当前文件未复现，未删除默认逻辑或关闭规则。由于前次typed lint期间文件被并行修改，不能把旧诊断当当前源码缺陷；现按实际最新源重跑完整verify-shared-confirmed，不冒用旧失败结果或无缓存单文件通过代替全仓。
- I12当前提交约束：用户要求适时提交推送并确认同仓并行、数据库问题由该任务收口。将按明确文件清单提交本轮工作流/字典/选项修复，不能git add -A夹带数据库、公共回执或SmartBid未提交变更；正式ClassModel全局索引及时间戳缓存由同一生成链产生，已注意其包含并行源元信息，提交前须核当前HEAD、未提交源与对应shard归属，不手改生成产物。I13当前仅只读研究，未进入代码实施，以保持I12检查快照可追溯。
- I12最终完整门禁终态：cache/i12-verify-shared-confirmed.log自然exit0，30591已结束；当前共享快照typecheck、全仓lint及全部规则门禁通过。最后本轮84文件810项、API52文件1572项、全choice与追加列表11文件112项、完整build-proof、正式ClassModel与消费者台账生成、独立3轮只读审查均已有结束证据，无本轮待恢复进程。不将并行任务的根全量进程当成本轮结果，未重跑本轮根全量。
- I12提交范围已复核：按清单暂存本轮源码/测试/配置及相应ClassModel shard和正式全局索引/缓存，未暂存数据库源码/测试、其业务shard、公共createdIdentities源及SmartBid工作。全局生成元信息来自当时共享源码快照，非本轮产品shard留给对应并行任务，不手改生成物或把缓存时间戳当产品事实。暂存diff --check通过，高置信凭据模式扫描0。当前仅工程局部达到检查点，20包、原页完整细节、四文件及真实业务验收继续开放，I13按前述保存/身份语义继续。
- I12提交推送回执：实现d3e4ad7a23fa6a4209b744e536405343c37fee14已推送origin/codex/spark-data-s1-command-safety，push自然exit0；独立git ls-remote与本地HEAD一致。仅30个本轮文件入提交，本轮工作流/字典/选项源无未提交余项，index为空；共享主仓仍有并行数据库、公共回执、SmartBid、cache及其派生产物未提交，不称工作区干净、不覆盖/清理。最后完整verify-shared-confirmed、84/810、API52/1572、完整build及正式生成/独立审查均已结束，无本轮待恢复检查；目标保持active，I13继续设计保存/原目标/取消与未知结果整段语义，不新建Node服务、不改/启停/部署Java。
- 智能投标I0审查补正：冷GetData已证实新应用软件项目/SAAS均1、默认MySQL及负责人关系一致。原完整verify-confirmed（1403）已自然exit0，仅作审查补正前快照。独立审查发现企业目录元数据/命令有守卫而普通模型运行缺少应用代次，9个红例证实加载后旧写可派发及迟读可接纳；三目录现用正式DataSpaceRuntimeApi承接同一捕获守卫，应用切换/往返均拒绝旧读写。新增真实owner反例还证实服务端换主键且丢回执时，临时键缺失被错误判未生效；运行owner已将该新增结果保留未知，不据缺失解除原捕获，不重放。更新/删除原核验语义保留，补正在途回归、生成和门禁；完整目标仍active。

- I13实施起点：从9a5c3a0355e05a31c60e0ebec86cbd4fad54e748接续，本轮I12已完成实质提交，不缩减20包。共享主仓仍有用户确认的数据库/公共回执/SmartBid工作，保留并按本轮文件清单提交。I13先落实已证实的原目标与读取异常边界：文件只在真实404或成功空文本时使用已授权模型字段，403/网络/失效不得吞掉；()=>void守卫的调用方须抛错中止旧代次，卸载及A→B目标切换后旧读取不能继续文件IO，成功文件返回后的失效也不得退旧图。验证先以原API/页面挂载反例覆盖。随后仍继续同一阶段文件DataView owner、原正式行证明、改什么存什么、删除表单重复写入口及分来源回执；本段不是整体设计保存或包16冻结。
- 智能投标I0审查终态与入口新证据：review_database_save最终无阻断，聚焦2文件48项、运行owner/保存/字典3文件362项、API全包52文件1572项通过。失效在途保存拒绝迟到接纳、草稿保留且再提仍拒，未将旧context的hasUnconfirmedSave假作可用身份。原根全量586/588文件通过、10085项通过/3项15000ms超时；原阈值单worker复验2文件31项通过，最终4worker全量在途96374，verify5298、build17896待终态。现场新应用项目管理先依赖运行菜单，NavigationAuthorization返回1003导航菜单不存在，switchAndReload失败，设计页未到达；零蓝图写入。新应用无业务菜单时系统设计入口的承接须下一闭环核查，不以伪造授权或吞错修复。
- I13原读取/生命周期反例已执行：cache/i13-identity-read-red.log两文件14项中7项失败，证实403/网络/请求已失效仍退回old，以及模型查询pending期间卸载/切目标后仍调用原FM-1文件IO。已实施严格404/成功空文本边界和IO前后抛错守卫；设计页、模型目录、运行详情、业务详情原()=>void回调改为真断言并核本次runtime/目标，业务详情先本地接收结果再确认当前调用后投影，节点配置旧请求不覆盖新节点键/错误。保存中Graph禁用继续沿现有标准disabled合同，不扩大权限。文件DataView接入、真实模型行证明及表单重复写入口仍未销账，不能称整体设计保存链或包16完成。当前两文件绿色11340旧红句柄已结束、88452绿色待收；新增缺失flowId拒绝及完整相关回归继续。
- I13句柄与现场补证：11340为两文件7红/7绿的原反例，已结束；88452为修复后两文件14项全部通过，源缺失flowId新增用例及节点配置旧错误抑制随后纳入最后回归。原现场连接复查仍browserCount=0/host unavailable，证据notes/evidence/appworks-iteration-i13-browser-20261117.json，未输入凭据或执行业务写入；I12登录1003只作该时点服务证据，不据此宣称当前登录/权限或真实CRUD完成。
- SmartBid I0（本轮续验）：MySQL资源、SAAS及软件项目标志的正式身份与冷回读结论不变。最终源码正式ClassModel生成、完整verify及build均已通过；通用新增核验不再把提交键缺失判为未生效，受影响模型/字段、JSON、报表、维度规则测试已按来源可证明事实修正，保留真实更新/删除及文件未生效恢复。四文件128项复验127通过、1项仅是报表提交按钮已切换为核验按钮的旧断言，修正后与设计页新增恢复一起聚焦6项全部通过；完整最终回归仍在收取，不能称全量通过。独立审查确认上述测试及工作流相同语义调整无阻断。当前仍未提交本轮代码；工作流I13源码/测试/证据属于另一任务，保留且不混入本任务提交。
- SmartBid I0入口续修：正式蓝图DataView先读取，只有可读的空目标容器根及明确未发布子项才直接装配既有系统设计菜单；缺根、缺失/隐藏/未知字段、根已移动或已发布业务项仍执行真实授权查询。11个边界用例及原导航回归共58项通过、独立审查通过。实服项目管理已到达新APP蓝图，冷重开仍见同一根；随后根选择反例证实旧检查只搜索根的children，已补正式根定位并保持选择代次/应用/工作区守卫。三文件192项通过、独立审查通过，冷UI已选中同APP/同节点ID并展示名称及描述。负责人候选又暴露正式应用成员视图缺appId查询参数，当前按原scopeFilter接线并补正式pagedata夹具；尚未核销。上一根全量96374自然结束577/588文件通过、10096通过/20失败，均为运行中较早快照的未知新增断言、3超时、导航红例及另一任务保存解锁红例；不将其当最终绿色。最终生成、verify/build、全量回归与提交仍待完整收口。
- SmartBid I0根蓝图读取消费已核验：根选择修复后冷重开，应用与节点均为D8490EC99436A8B9AFDE205BE3153802，导航名“智能投标平台”、能力名spark-bid、六模块描述一致。负责人候选通过members.queryContext.appId绑定目标应用，复用正式pagedata scopeFilter并删除重复过滤；真实参数解析两项反例由红转绿，页面完整45项通过，独立审查无阻断。冷UI阶段/负责人控件可用，展开负责人只有王涛，未选择或提交；截图notes/evidence/smart-bid-i0-blueprint-20261117.jpg。三文件192项含旧页面45项，计数不相加。源码新增后重新正式生成→verify→build按顺序运行于40074，日志cache/smart-bid-entry-{class-model,verify,build}-final.log。未启动新的重复全量；另任务当前根全量仍在进行，须收取终态并核最后变更覆盖后再提交。

- I13扩大回归第一终态：cache/i13-workflow-final.log 71文件705项通过（188.77秒），此快照先于保存解锁新用例。并行公共owner已纠正新增临时主键缺失不能证明未生效，本轮只更新5项工作流旧预期，验证unknown原身份/未决状态保留、取消和放弃拒绝、不重派；未派发原生列校验拒绝仍可放弃的正例保留。首次替换误改该正例被回归发现后恢复，不为绿测试回退公共owner。
- I13独立只读审查发现保存成功load递增generation导致saving永久true，本轮图disabled扩展触发真实交互回归。新增挂载用例先发现RendererSection无title使头部操作不可见，核正式生成RSectionProps/title指南及实际hasHeader合同后补本页标题；补齐mock上传依赖后，cache/i13-save-unlock-real-red.log确证已执行1次保存而图仍disabled。saveDesign增加同步单次在途守卫，finally独立于读取generation释放交互锁，结果采纳仍守原runtime/目标/代次；审查补正给出局部Ready，最后测试/生成/verify/build待收，不据审查替代运行结果。
- I13最终新增交互回归：cache/i13-design-runtime-final.log设计与运行页38文件133项通过，91.89秒，55420自然exit0；包含真实标准按钮触发保存后重载完成，图disabled=false且保存按钮恢复。cache/i13-build-confirmed.log完整build完成（最后vite built 41.49秒）；cache/i13-class-model-confirmed.log正式编译生成完成149.004秒，随后同一句柄15632执行完整verify在途。前一71/705与本次38/133有重叠，不相加为独立全量。
- I13冻结参考再核：1147b00:apps/appworks/src/ui/features/workflow/flow-model/design/ui/use-flow-design-page.ts 的handleSaveDesign按nextNodes/nextConnectors生成displayGraph，同时提交FlowModId、DesignJson、DesignImg、FlowNodes、FlowNodeRelations；原图像导出失败回退空值不自动成为本仓规则。本仓当前saveFlowDesignInfo未承接DesignImg、仍有额外表单自定义POST及全DataSet保存，下一闭环须逐项核正式模型/实际服务/下游消费者后恢复，不能用本轮读取和锁状态修复代替完整保存语义。等待本轮门禁时仅只读研究，未扩大代码改动或改Java。
- I13冻结参考数据责任补证：1147b00:apps/appworks/src/data/api/FlowManage/FlowDesign.ts 的save仅按已查询流程模型解析文件目标，写EJ2.json，DesignImg非空才写同目标.png，再提交模型/节点/连线；saveFormRelations为独立CRUD提交WFM_WORKFORM，并未调用SaveFlowAndFormRelation。当前本仓保存后的自定义表单POST不能称此冻结参考必需语义；应在下一闭环按同一DataView变更提交删除该重复入口，保留空关联删除及部分/未知结果证明，不照搬参考先全查再整批删加的旧算法。
- I13提交依赖边界：工作流source/workflow-query-model-create.test.ts、source/workflow-query-source-edit.test.ts及graph-layout/workflow-boundaries.test.ts的5项unknown预期依赖并行数据库任务修正公共DataSpaceRuntimeApi新增缺失键语义。提交前核HEAD；公共owner未入库时，不单独提交这3文件，也不擅自暂存其生产改动。原读取/生命周期6源文件及flow-design两测试可形成独立检查点；上述3测试保留工作区，须与公共owner按同一合同收口，不能回滚正确unknown语义。
- I13完整门禁终态：cache/i13-verify-confirmed.log（正式生成完成后同句柄15632）完整typecheck、全仓lint及全部verify:rules通过，15632自然exit0；保留AI model 2项既有warning及page-thin诊断候选，不将提示当已修复事实。cache/i13-root-full-confirmed.log以4worker跑当前根全量在途76673，未得终态前不称全量通过或提交就绪。独立审查补正局部Ready、设计/运行38/133及前一工作流71/705终态均已收。
- SmartBid I0身份与命名纠偏：用户提醒旧平台可能已存在并要求改名。正式目录核实旧应用“领码智能投标 / SMART_BID_DEMO”ID=84A0E416D20FCB87F1CB48159F4173E1、创建于2026-07-29；本次spark-bid ID=D8490EC99436A8B9AFDE205BE3153802、创建于2026-11-17，是不同记录。已将本次应用AppDesc及同ID根节点FunName改为“领码投标全生命周期平台”，两次更新均Code200，应用正式回读及刷新后根表单一致；技术名称、MySQL、SAAS/软件项目及原身份不变，零新增应用/根节点，旧应用未改动。核验截图与脱敏身份记录见notes/evidence/smart-bid-i0-{application-identity,renamed}-20261117；主证据JSON已更新，历史过程记录保留原时点名称。最终源码ClassModel生成已结束，40074的verify因测试夹具调用private require失败且未运行build，已改用公共DataViewFilter.parse；98032正在顺序复验verify/build，未把旧通过结果当当前通过。
- I13当前根全量终态：cache/i13-root-full-confirmed.log（pnpm exec vitest run --maxWorkers=4）588文件10124项全部通过，1264.93秒；76673自然exit0。当前源码快照包含并行数据库/公共owner工作与5项unknown预期补正，不能宣称仅本轮补丁或已提交HEAD独立全量。完整verify、正式生成、完整build、定向回归与独立审查均已结束。准备显式暂存本轮6源/2测试/6对应shard/正式全局元信息/现场连接证据/台账及指标；公共owner未提交，按前述依赖边界保留3个unknown测试，不提交其孤立预期、不回滚或擅自暂存并行源码。
- I13暂存边界复核：19个显式白名单文件（6源、2挂载/读取测试、6正式shard、2生成全局元信息、现场连接证据及2记录）；暂存diff --check通过，高置信凭据模式扫描0。3个unknown测试及并行数据库/公共owner/SmartBid源、测试与对应shard未暂存。生成全局元信息是正式生成的共享源码快照，不能称本轮孤立源码合同或手改缓存；当前588/10124同样是当前共享工作区验证，不证明3个未提交测试已独立进入HEAD。原目标与读取交互检查点准备提交，整体目标active。
- I13提交推送回执：实现b40e766831e90758323430f7030d6509a6144642已推送origin/codex/spark-data-s1-command-safety，push自然exit0，独立git ls-remote与本地HEAD一致。19个白名单文件进入提交；index为空，原目标读取/生命周期源与2测试无未提交余项。3个unknown工作流测试按前条依赖保留工作区，须随公共owner源收口；共享数据库/SmartBid等未提交改动保留，不称工作区干净。当前根全量588文件10124项、完整verify、正式生成与build、独立审查均已收终态，无本轮待恢复检查。目标保持active，下一轮在同一I13阶段继续文件DataView/正式行证明/改什么存什么/重复表单写入删除与完整原页差距，不新建Node服务、不改/启停/部署Java；局部检查点不称20包或真实烟测完成。
- SmartBid I0最终检查续点：共享根全量cache/i13-root-full-confirmed.log已终态588文件10124项全部通过；最后测试夹具公共parse修正后页面45项、根选择可选链规范修正后89项分别通过（已有集合内重叠，不相加）。98032自然exit1仅余useDevState可选链lint，已修；58426按根选择回归→正式生成→完整verify→build顺序继续，当前cache/smart-bid-final-verify.log处于typecheck。DatabaseCatalogScope的4个新成员补齐正式JSDoc，发生在上一生成采集之后，须在本链结束后刷新正式ClassModel并核新指南产物，不能提交过期声明。另一任务已独立提交b40e766831e90758323430f7030d6509a6144642，其源码未混入本任务暂存；3个unknown工作流消费测试仍留给本次公共owner同合同提交。改名已完成冷UI验收；完整蓝图/业务未实现，目标保持active。
- SmartBid I0最终门禁：58426自然exit0，最后根选择89项、正式生成、完整verify及完整build均通过；页面公共parse夹具45项已另行通过。共享根全量588文件10124项通过作为本批影响面证据，后续仅可选链等价修正及JSDoc完善，未改业务语义。现运行cache/smart-bid-documented-class-model-final.log正式刷新4个目录作用域成员指南；产物确认后执行显式暂存、凭据检查、提交推送及远端核验。仍未提交本批，完整业务蓝图及I1–I7待实施。

- I13保存责任段接续（153308bf4）：上轮改变权威源码并推送，属于progress；上一用户关于10124项的质疑已核实统计范围为425根测试文件+163包测试文件，参数化声明展开不代表独立业务场景或质量证明。本轮不以数量验收，保留能发现独立业务断链的反例，替换设计保存/运行处仅假视图接线的测试。共享主仓现另有应用/蓝图并行修改，继续保留。
- I13保存段方案补正：源码证实DataView默认commitMode=immediate，当前流程设计pagedata未声明staged，节点操作后refreshPrepared又刷新原视图；需先以正式配置/装配/owner验证保存前不落库及取消。按原阶段统一完成：目标模型及所属行/文件定位正式读取证明；配置明确过滤及图所需完整查询，维护视图staged；EJ2文档声明为文件语义资源并走公共文件DataView，原file owner只在transport内部；画布布局回写同一文档而不另存草稿；保存仅明确工作区视图变更、分来源确认，不再整DataSet或重复表单POST。UI保存失败保留原DataView，unknown只核验不新派发，父对话框及导航沿同一脏状态阻止丢失。保留完整原页/DesignImg等后续细节，不将本责任段局部证据充作整包完成。
- SmartBid I0提交推送回执：f3da30736e7e553ad867b094518bfbe87c2bd9b2已推送origin/codex/spark-data-s1-command-safety，push自然exit0，独立git ls-remote与HEAD完全一致。77文件含独立数据库作用域/正式回执身份/未知新增保护、空应用设计入口/根选择/成员参数及对应测试和正式生成物、改名现场证据。最后完整verify/build通过，正式指南刷新28794自然exit0并确认4成员JSDoc；根588文件10124项及最后45/89项回归证据沿前条范围使用，不重复相加。提交后唯一台账仍有另一任务并行修改、cache过程文件未跟踪，未覆盖或清理。下一步继续I0六模块21节点19逻辑页面及逐项业务映射，I1–I7未完成，总目标active。
- SmartBid I0模块现场反例：在同APP正式蓝图点击一次“新增根模块”，页面报“蓝图 DataView 未正式输出根模块新增字段 BeginGroup”。源码addRootModule在addRow及DataSet保存之前逐字段hasOutput检查，因此本次未创建模块、未派发新增保存；未重复点击。下一步核正式Base_NavigationInfo模型输出与BeginGroup导航分组语义，再确定来源合同或新增默认字段责任；不得伪造输出/权限或直接POST绕过。正式方案已复核六模块21节点与19页归属，平台页01–03由宿主承接、权限消费嵌各页、AI四节点共用作业页，不能逐节点机械造页面。CUA保留tab2供继续，无待运行检查。
- SmartBid I0 BeginGroup责任核对：BlueprintWorkspaceDataView构造器只从正式view.queryColumns捕获输出，再限定查询字段；不是新增点击后丢字段。BeginGroup在平台project-blueprint-api字段白名单、wire序列化和beginGroup布尔导航投影中均存在；addRootModule/addModuleNode固定默认0且强制要求正式输出。现有测试夹具统一补齐全部字段，未覆盖实际服务缺输出的新增情况。尚不能据此断定服务漏配或该字段不应写；下一步精确读正式元模型输出/查询配置，区分字段未登记、非输出、映射或视图选择，按真实合同修复，保留原权限守卫。另一任务flow-design-save测试改动已观察并保留，未混入。
- SmartBid I0输出合同实证与修复中：冷加载捕获正式模型7AB874097A1E8711A42FD845939A6E05p000，BeginGroup字段129CB6646A6540FE9FBB7161CA0F8A06的IsOutput=0、无别名；物理字段存在，正式导航行不返回它，证据notes/evidence/smart-bid-i0-blueprint-output-20261117.json（脱敏、零写入）。已将根/子模块默认BeginGroup=0限制为正式可输出时才初始化；非输出时不写、不伪造值，也不修改模型输出或权限。其余新增字段与已输出BeginGroup仍走原读写/校验。当前代码未验未提交；后续补服务形状反例、回归与真实新增/冷回读，不能据此次修复宣称蓝图完成。
- SmartBid I0模块输出回归在途：application-function-page-entry新增根/子模块两项真实owner用例，queryColumns明确排除BeginGroup，验证仅一次保存且新增记录不含该字段；bindRows仅增加可选omitOutput夹具。当前vitest句柄20012，日志cache/smart-bid-module-output-test.log，尚未收终态；待定位失败或收绿后补可输出无权反例并现场新增。生产修复仍未提交，另一任务工作流测试保留。
- SmartBid I0模块新增验证：7418已自然exit0，包含真实非输出字段的根/子新增两项在内完整47项通过。新加可输出无权用例首轮因fixture隐藏现有行不等于新行权限而错误成功，已明确mock同一view.newRowFieldAccess的BeginGroup写拒绝复验；未改生产权限逻辑。正式生成→verify→build链29468正在运行，日志cache/smart-bid-module-{class-model,verify,build}.log；权限复验日志cache/smart-bid-module-output-permission-confirmed.log在途。尚待真实模块新增/回读、审查及提交，不将工程局部通过当蓝图完成。
- SmartBid I0现场新增续验：权限回归49118自然exit0，完整48项通过。修复后仅点击一次新增根模块，BeginGroup阻断消失，随后正式列校验报“是否显示子项 必须是有效的数字”，页面保留一条本地新模块草稿，新增按钮disabled；未重复操作或刷新丢草稿。实服字段定义确认IsShowChildItem/IsShowAtNav/BeginGroup/FunOrderValue均FieldType=int，当前新增默认字符串1/0与列合同冲突。下一步按正式列类型纠正默认值，并处理原草稿后再验，不能把本地树出现当保存成功。29468生成/verify/build仍按原句柄收取，不重启。
- SmartBid I0数字默认值修复中：已复用原排序值按正式列类型转换的同一助手，根/子新增的IsShowAtNav、IsShowChildItem及可输出BeginGroup依列类型提供number或字符串，不改公共校验。两项新增回归现在按实服形状声明数字标志，检查保存后值为number；cache/smart-bid-module-numeric.log运行中。29468检查的是前一源码快照，后续须按新源码正式生成及verify/build，不将旧结果当最终。页面原本地草稿仍待取消或正式修正核验，不重复派发。
- SmartBid I0现场下一断链：96930数字形状完整48项通过；29468自然exit1，typecheck过、lint仅另一任务flow-design-document-resource.ts两错，build未运行，不修改其源码。当前页面热更新后未见旧本地草稿，新增按钮可用；只点击一次后实际保存返回Code500 MySQL NavigationType整数列拒绝空字符串，owner保留原新增待核验、按钮disabled。实服元字段NavigationType/NavigationShowType均int、Value=null；已删除根/子模块这两个未指定可选枚举的空字符串默认，不猜枚举0、不改服务。此请求已派发，后续只沿原owner核验，不能因500或查不到临时键重建。尚未成功创建业务模块。待修复最终回归/生成/verify/build，原请求与完整蓝图仍开放。
- SmartBid I0恢复风险新证据：根/子模块回归已增加NavigationType/NavigationShowType字段不存在断言，3文件回归32394已启动，日志cache/smart-bid-module-final-related.log。修改源码后CUA页面实例ID改变、原待核验草稿及报错消失，新增按钮重新enabled，说明热更新后的原owner恢复不能依赖页面显示；未再次点击。尝试从既有CDP缓冲分页找原Batch请求无匹配，不能据此认定请求未发送或未生效（上一现场已见SQL拒绝）。下一步核热更新/作用域owner生命周期及原请求定位，恢复未决身份前禁止再次新增。当前没有成功业务模块证据，目标active。
- SmartBid I0恢复责任核对：useDevState的blueprintOwnerBundles是模块内WeakMap，按ProjectWorkspace对象续接；release会保留busy/dirty/hasPendingBlueprintCommand，但DataSpaceRuntimeApi未确认批次也是实例内Map，未发现跨模块热更新/整页重载的正式恢复日志。故前述UI丢失不能证明原请求结果；继续隔离该未决现场写入，不重复新增。默认值修复最终相关32394已自然exit0，3文件156项通过。已请求原只读审查代理复核源/测试及恢复缺口；正式生成→verify→build新链已启动，日志cache/smart-bid-module-final-{class-model,verify,build}.log。完整蓝图、I1权威请求恢复与后续业务仍开放；不为热更新恢复先造第二套业务草稿或绕过SPARK data。
- SmartBid I0审查续点：独立只读审查初步确认模块root/child默认修复保留hasOutput及当前写权限，另指出useDevState新增工具子页面仍含旧字符串/空枚举默认；已请审查确认生产消费者再决定同合同影响面，不机械修改未使用分支。源码检索还确认project-planning-agent-workflow-binding实际通过owner.addChildNode(s)提交字段，后续需核规划字段生成合同，避免19页入口复发。77947仍有正式生成进度（1180源码声明采集）且句柄live，尚未进入最终verify/build；未启动重复生成。当前全部相关156项已通过，现场原SQL拒绝请求仍未决，不再次新增。
- SmartBid I0规划入口核对：project-planning-agent-workflow-binding对creates先按owner.hasOutput过滤正式字段后交同一addChildNode(s)，缺失默认字段由diff assertAvailableFields仅允许空/0跳过；没有新增第二保存通道。当前手工模块修复不修改AI调用协议。新增工具子页面旧默认的生产消费者仍待只读审查结论。77947正式生成已自然完成（collect42.980s/build9.407s），同句柄verify处于typecheck，未得终态不宣称通过。源/测试仅当前两文件（7行默认/类型变更及对应回归），另一任务文件及生成物不暂存。
- SmartBid I0审查补正：当前两文件无阻断；旧useDevState工具子页仅定义/导出/测试，无已发现生产消费者，本轮不扩改。活跃AI规划确实由通用wire补空枚举；为不改变既有更新/清空语义，仅在project-planning-blueprint-diff新增记录命令中删除未指定NavigationType/NavigationShowType，显式枚举保留，公共wire未改。已补对应新增/显式值用例，cache/smart-bid-planning-enum.log在途。77947自然exit2，当前共享typecheck被另一任务重复标识/对象属性/上传签名/测试夹具错误阻断，build未运行；未修改其文件或放宽门禁。最终生成须在本次规划修正后刷新，原真实请求恢复仍未决。
- SmartBid I0规划收口验证：60475自然exit0，六文件197项通过（包含前156项，不相加）；AI规划枚举增量10项通过，随后补原有更新清空语义断言cache/smart-bid-planning-enum-confirmed.log自然exit0。独立审查无阻断，单条/同父及跨父批量/混合新增均直接消费command.fields，未重补空串，expected仅比较实发字段；身份/父级/权限/unknown均保持。55185正式生成→完整verify→build运行中，日志cache/smart-bid-module-planning-{class-model,verify,build}.log；无重复检查。原HMR丢失捕获的实际请求仍未闭环，未新建替代模块，全部蓝图和业务目标保持开放。
- SmartBid I0最终覆盖补齐：新增矩阵扩为根/子×BeginGroup输出/非输出四种，输出数字列必须落0，非输出必须不提交；保留可输出但写拒绝正反边界、枚举不写空及显式配置/更新清空保护。仅测试变化，生产源码未再改；35068日志cache/smart-bid-module-grouping-final.log在途。55185正式生成已完成55.886秒，同句柄完整verify处于typecheck。未将旧局部通过折算产品验收；真实SQL拒绝与HMR原捕获恢复缺口仍开放。
- SmartBid I0最终类型补正：55185自然exit2，正式生成完成后typecheck发现本次新增fields推断成仅prowid而删除枚举索引报TS7053；已明确使用已有WireFields类型，无行为修改。另余另一任务flow-design-page.vue fileUpload参数及flow-design-page-mount undefined两项，未改其源。60579运行cache/smart-bid-module-typecheck-confirmed.log复验，尚待终态。35068已自然exit0、页面完整50项通过；前六文件197项与新增50项有重叠不相加。不提交失败快照；下一轮先收60579、刷新最后生成并恢复完整verify/build，原现场请求恢复及完整蓝图继续开放。
- SmartBid I0证据收口：正式输出证据JSON已补本次观察的8字段类型及后续Code500/原owner丢失未决状态，不含认证凭据；其中writes=0只指原只读元模型核验，后续保存尝试独立登记，不抹除历史。60579原typecheck句柄再次确认live、当前仍未得终态，未重启检查。源码diff仅默认初始化和新增规划字段字典修正；不改公共wire、权限或未知判定，不以类型声明完善代替真实模块保存。
- SmartBid I0类型复验终态：60579自然exit2，仅余flow-design-page.vue:246 fileUpload签名与flow-design-page-mount.test.ts:112 undefined两项工作流并行错误，本批字段字典错误消除。本批四文件直接eslint已无输出并进入后续正式生成，7693按lint→最终声明→build顺序运行，日志cache/smart-bid-module-own-lint.log、smart-bid-module-final-declarations.log、smart-bid-module-final-build-confirmed.log。公共SPARK data/runtime检索未发现跨重载原请求查询键/摘要恢复日志，现仅原内存query context及未确认Map；I1权威请求恢复须据服务合同补齐，不能伪造客户端原子性。原未决现场仍隔离，不新派发；完整目标active，可继续独立领域实现，不将此局部门禁当全量绿色或产品完成。
- SmartBid I1/I2接续语义核对：正式规格§1–2明确项目根复用ContentProject.projectId、根可空仅承载独立义务；document必须toc? chapter+，chapter首位唯一heading且最多6级，同级index连续，节点type终身固定，data数字字符串。WorkingDraft只存草稿/服务端版本，ContentRevision只插入，Projection可从固定快照重建；ContentAdoption必须随原请求键/摘要及commitCheckRef原子保存。下一业务实施先按此合同实现内容树完整结构/引用/哈希纯校验，再接正式DataTable/View与权威保存，不能把纯校验或通用DataSet CRUD宣称正式采用。当前无新业务运行资源或伪ID。7693继续live，最终声明投影进度550/1259，build尚未开始；等待原句柄，不重启。

- I13保存段原理补正：默认immediate不等于已提前落库，shouldDirectCommitCrud在正式query owner存在时返回false；不再把配置默认值推断成实服写入事实。真实红例cache/i13-save-original-owner-red.log证实目标混入FM-2、保存无关应用草稿及失回执后重复上传；删除图项红例证明deleteRowById只移除显示行而未登记pending-delete。已用真实DataSet/正式owner夹具替代保存/运行/文件定位假视图；节点显式身份改addRowWithIdentity，删除改removeRow。
- I13保存段当前实现：声明FlowDesignDocument文件表、标准注册factory及按模型目标派生命名视图，文件IO在公共createFileResourceAdapterExecutor transport内部；stage/取消/unknown仍由同一DataView持有。原模型fileTarget命名读取视图承接定位证明，编辑视图的记录替换不能冒充原查询证明；不新增后端模型或第二份图草稿。页面去掉layoutOverride真源与新增后刷新，单次坐标交互回写原文档视图；保存仅当前工作区，取消保护unknown；父对话框closeDisabled及系统页dirty source沿同一脏状态。文件根属性/原节点附加属性保留，未返回正式定义的旧图项拒绝覆盖，不猜重建。当前核心3例后扩至4业务例、图操作7项及真实挂载7项已局部通过，最终相关/门禁未完成。
- I13文件目标尚存缺口：冻结参考targetApplicationId由平台映射到协议应用身份，本仓LowcodeFileLocator/uploadWorkingText未暴露目标应用；源码FileInfo本身不接applicationId，X-AppId归后端所有者校验。当前资源显式拒绝跨应用误写，不能称该用例已迁移。继续只读核现有协议与实际服务，不改Java、不向当前APP目录回退、不伪造权限；DesignImg及原页完整细节仍待补。
- SmartBid I1/I2结构实现起点：新增src/services/smart-bid/content-tree-structure.ts纯结构校验，输入固定修订节点结构投影，项目根不造记录；核节点身份、父子允许类型、同级连续顺序、document/toc/章节首标题、非空容器、figure及环/六级深度。先红（缺实现）cache/smart-bid-content-structure-red.log，再绿4项cache/smart-bid-content-structure-green.log；当前仅初始结构用例，完整反例、历史type不可变、引用/数据/哈希尚待补齐，未接持久化或宣称正式采用。7693自然exit0，前一蓝图源码四文件lint、正式生成及完整build通过；其后新增业务源码须重新生成/检查。全仓typecheck仍沿前条两项并行工作流错误，未提交本批。原现场请求未决，未重复新增。
- SmartBid I1/I2结构边界续验：补独立孤点/负序/缺序/非法类型/目录顺序及六级允许七级拒绝反例，共11项；红例实证未知容器__proto__会误取对象原型使includes抛错，已限定类型映射own property，拒绝非法类型而不崩溃。cache/smart-bid-content-structure-boundary-red.log为1红10绿，修复后green与定向lint链33361收终态中。结构实现尚未覆盖全部数据引用、hash和历史type合同，也未接页面/持久化；不计完整内容树交付。
- I13保存段补正与当前证据：默认immediate本身不证明提前落库，源码shouldDirectCommitCrud在query owner存在时明确返回false，已纠正先前表述；staged仍按设计合同显式声明。正式图行通过addRowWithIdentity与removeRow登记变更，不再用低层deleteRowById冒充删除。fileTarget命名视图只提供同一正式模型定位字段/权限证明，可编辑模型行应用覆盖后不再冒充原查询行；普通保存不重新查询导航或全依赖。当前真实owner核心4业务例/图操作共7项与系统页owner挂载7项通过；源码还在收口，不称完整门禁。
- I13保存段删除旁路：确认无活跃测试/ClassModel采集进程后，删除flow-design-form-relation及flow-design-table-sync两个错误源和对应旧接线测试，收窄两级barrel。表单条目仍由WFM_WORKFORM DataView提交，最后一条删除及无关草稿保护由真实装配例验证；不再上传后重复POST或将图JSON反向猜为数据库行。新的目录/原行、graph/file与挂载回归继续。
- I13实服复查仍无browser：已按computer-use技能读取入口并用CUA inventory确认browserCount=0、host unavailable，随即完成CUA摘要；证据notes/evidence/appworks-iteration-i13-save-browser-20261117.json，零凭据输入、零业务写入。跨应用目标文件原参考用targetApplicationId，本仓现有公开文件参数不支持，资源先拒绝跨应用写错目录；继续核现有X-AppId合同和实服能力，不以本地Java源码当已部署支持，不改Java。
- I13并行检查边界：本轮类型检查初次仅报旧页面fileUpload参数/挂载mock返回值，已随统一接线移除；后续同名日志出现并行SmartBid新测试缺content-tree-structure模块，当前公共源码仍在并行编辑，不据该瞬时快照擅改其文件。最后门禁须重新收取当前终态。
- SmartBid I1/I2引用实现：新增content-placeholders.ts仅核占位语法/名称1–64码点、首尾空白/花括号/控制符、闭合及data自身键双向覆盖；不展开原文、不猜值、不将键存在当引用类型或授权通过。先红缺实现cache/smart-bid-placeholders-red.log，再执行两结构/引用文件与lint链78596，日志cache/smart-bid-content-validation{,-lint}.log。继承属性不算数据，重复引用允许，零/false存在性不按真假判断；原始data类型验证、表格/数值分类、事实版本/敏感引用等仍待完成。全部实现未接正式保存和页面，不称人工六步或I1完成。
- SmartBid I1/I2引用值形状：新content-reference.ts按规格§1.2支持8种引用的规定字段、缺失与额外字段、十进制字符串（拒指数/千分位）、真实日历日期及bool false；fact不接受私造version，xref show仅title/number。先红缺实现cache/smart-bid-reference-red.log，三文件回归/lint链41083收取中。ownerRef规格未给内部结构，仅核字段存在及非空，不将其当Person/受控授权已验证；后续须以正式身份合同解析，不能猜字符串协议。纯引用形状仍未证明业务事实版本或采用；完整I0–I7保持active，未决现场不重复派发。
- SmartBid正式数据接线起点：get_goal查得已有完整目标且工具状态blocked，未创建重复目标/未输出凭据；当前用户明确续接，按完整原目标工作，工具不提供active更新入口。现场登录已恢复并进入同APP数据空间目录（真实导航90A82E287930A234FEC3E687C94A93EA），列表显示当前未按应用过滤的1565条，不能误当本APP已有模型。零新空间/模型/业务写入，未重复原蓝图请求。下一步在目录明确选择本APP并精确核既有空间，再按FactVersion/Baseline/ContentProject正式合同创建独立数据模型及命名视图，沿同DataSet提交和冷回读；不把纯引用41项通过当接线完成。
- SmartBid正式空间创建：目录按sysid=D8490EC99436A8B9AFDE205BE3153802精确过滤先No Data；仅一次新增，显式选择同APP，名称“投标项目与内容”，描述含项目范围/事实版本/选版/内容/草稿/候选/采用边界。保存后目录Total1、创建人王涛、2026-11-17T04:24:18；打开设计器读取同名描述、模型0。模型来源数据库表候选No Data，未选来源/未保存模型；取消来源和配置并取消布局，空壳节点已撤销。重新打开触发后当前画布未恢复、复制API禁用，未取得正式空间ID或完成冷回读；截图notes/evidence/smart-bid-content-space-20261117.jpg为该时点，不宣称全链验收。下一步核独立spark_bid物理表创建/注册合同及新空间正式ID，只沿正式SPARK data管理，不触及旧库或原蓝图未决请求。目标工具仍blocked且无active恢复参数，已有完整目标不重复创建；本轮按用户续接实际执行。
- SmartBid业务空间身份与冷回读完成：正式GetData Code200返回rowid=D3BBA1F0780056C837AC35E9825CAD5A、sysid=D8490EC99436A8B9AFDE205BE3153802、名称/描述一致；证据notes/evidence/smart-bid-content-space-20261117.json。随后浏览器reload按正式ID查询，等待结束后Total1且同应用/名称/创建时点，冷截图smart-bid-content-space-cold-20261117.jpg。没有重建空间；设计器重新打开后先前画布缺失与元数据空间身份分别记录，未伪称模型完成。表管理源码目前查得registerTable注册已有物理表，尚需核创建物理表正式能力，不把注册接口当建表、不直连旧资源。
- SmartBid物理建表合同定位：参考前端D:/metadatamanagement-wangt/src/api/DataBaseManage/AddTable.ts通过_Base_TblList与Base_TblField正式CRUD保存新表/字段；只读Java参考TableFieldServiceImpl.addTable核dbId/所有者、主键及默认字段后执行实际建表，registerTable控制器明确只注册既有物理表。当前AppWorks table/view-ops.ts的DataSet.saveChanges新增_Base_TblList可达同责任层；对话框“注册物理表”旧说明不代表能力只能注册。下一现场按独立库ID进入表管理执行真实建表并核物理表/字段；本轮尚未建表，不改Java、不直连数据库，不用候选空集制造空模型。
- SmartBid实际建表烟测阻断：新APP无表管理独立导航身份，直接业务URL被正式路由归回蓝图，未改导航；沿企业应用列表→数据库管理→表和视图管理进入正式导航A8FB2B2B161125A16FD15ED9581CD15B，精确选spark_bid（非smart_bid_demo），查询空表结束新增可用。点击新增仅一次，生成本地行9B29A0056006C660020A4A3FC46EE2B6；对话框数据库ID正确，但表名/中文名/全部字段disabled，非加载中，尚未填写或提交，零建表HTTP。源码beginCreate已setCurrentRow和selection，表单autoColumns/currentRow；下一步核新行标准Form字段权限/编辑成员真实链，修复责任层后完成原本地草稿，不通过脚本或HTTP旁路建表。原导航SQL未决请求不受触碰。
- SmartBid建表权限实证：原新增草稿未填值且零提交，已通过标准取消撤销，再仅刷新当前spark_bid表查询捕获正式响应：Code200、allowAdd=true、Items0、Action=get。表级新增获准不等于字段可写；UI此前全部字段disabled仍须核正式列/新行fieldAccess和Form消费，不设置全可写。CDP只输出白名单，不记录table签名。原本地草稿已取消（非unknown，不涉及任何服务器撤销）；原蓝图SQL未知仍独立保留。下一步沿QueryContext新行字段合同和组件绑定写反例后修复，当前未建业务表。
- SmartBid建表只读责任候选：DataView.fieldAccess对pendingCreateIds明确走queryNewRowFieldAccess，不把本地新行当既有无权限行；Form当前行同链。autoColumns公共sparkColumnToAutoFieldNode仅识别有限type，未知类型回落r-text readonly:true；与现场所有字段显示文本且disabled一致，但须先读实际正式列type确认，不能凭一致现象就修公共权限。数据库新增对话框已用显式标准children而非autoColumns，表新增仍autoColumns。下一步读取正式表目录字段类型并用对应形状挂载复现，优先按实际字段语义声明标准表单，权限仍由同DataView消费。
- SmartBid建表只读已复现修复并实际保存：冷查询正式模型A8FB2B2B161125A16FD15ED9581CD15Bp001返回tblname=VARCHAR、dbid=CHAR、tbldesc=TEXT且IsOutput1；自动字段生成按小写switch误落readonly。实际类型反例3红1绿，column-auto-field统一小写识别并支持char，4项转绿；不改DataView权限。现场新草稿表名/中文名可编辑、ID仍只读；仅一次确定沿DataSet保存bid_fact_version/投标事实版本，独立库8C0FC2087F5D4103987A0D1FC6C3045B、schema spark_bid。保存后提示已新增，刷新目录Total1、同名/创建人U00031/2026-11-17T04:36:45。截图notes/evidence/smart-bid-fact-table-created-20261117.jpg。尚待正式表ID/物理字段冷回读、业务字段定义和模型绑定，不把目录新增当完整FactVersion交付；原蓝图未决未重发。待补实际标准Form挂载拒写/可写反例及公共组件影响回归/生成门禁。
- SmartBid事实表正式身份冷回读：页面实例被共享热更新重建后重新enable网络，精确选spark_bid并等待表查询，GetData Code200回读正式表rowid=CB8A4A1F4314977E144C9513ED3025F7、dbid=8C0FC2087F5D4103987A0D1FC6C3045B、名称bid_fact_version/投标事实版本，Total1；证据notes/evidence/smart-bid-fact-table-20261117.json。同表字段查询12个默认列含id主键、租户/应用标识及审计字段；尚无业务字段，不把默认列当FactVersion完成。表设计现仅已有字段网格，须核新增字段真实入口与原DataSet保存责任；不再创建第二张同名表或额外register。原蓝图未知未触碰。
- SmartBid字段新增责任缺口实施中：tableDesignFieldToolbar确无新增入口；只读服务参考Base_TblField批量新增按tblid定位同一已拥有表并执行addField。已在原field-view-ops增加准备新字段草稿方法，限定同DataSet/正式tableFields/单个已选表/已加载查询与新增授权，fields.addRow只写tblid/enname/cnname并选中；表设计标准Toolbar增加“新增字段”，仍用原网格/原DataSet保存，不新HTTP或第二草稿。当前未验证实现，需新增真实owner失败用例和挂载编辑/取消/保存/失效/拒权回归再烟测；初始两文件回归cache/smart-bid-field-create-initial.log在途。未新建第二事实表，未保存业务列。
- SmartBid字段新增回归补齐中：新增真实LowcodeDatabaseTableView/DataSpaceRuntimeApi夹具用例验证选表→字段草稿tblid归属→原DataView取消零写入，并验证无选表拒绝。97011日志cache/smart-bid-field-create-owner.log在途；19685原两文件回归仍live，未重启。定向lint链日志cache/smart-bid-field-create-lint.log另运行；后续必须实测字段类型选择、保存物理回读与禁止跨表/拒权/失效边界，不把新增按钮或草稿准备当字段落库。共享热更新仍可能重建页面，写入前后保持同原操作核验，不动其他任务。
- I13真实登录诊断纠偏：源码公开企业目录明确shortName才是登录entName，中文ShortCName为显示名。先前I12及本轮直传中文的HTTP200/1003只证明错误域输入请求失败，不能当服务或授权账号不可用证据。经公开LowcodePlatformApi.listEnterprises唯一精确匹配授权企业后，取该正式shortName、同一账号/原本地受保护凭据调用既有login，HTTP200/Code200，内存session有效；证据notes/evidence/appworks-iteration-i13-save-catalog-login-20261117.json。零工作流查询/业务写，未保存密码/双token/个人记录。不另换账号、不开Node服务；接续先核真实6E场景/模型身份再烟测，浏览器host不可用仍是独立限制。
- I13最新扩大检查仍未闭合：56747的完整verify已过typecheck/lint但停在并行SmartBid content-reference.ts:15禁用类型断言（其I1/I2在途源），未运行后续build；3139当前根全量还在执行，已出现flow-run-detail-page-mount旧假视图缺新读取合同的一项失败。本轮不将定向39/40项或独立审查局部Ready称完整门禁通过；本轮影响的运行页夹具将按真实读取成员补齐，保留并行SmartBid源给原任务修复。
- I13依赖回执：并行任务已提交f3da30736，公共新增unknown源及前轮3个工作流unknown预期测试已同提交收口，先前“等待公共owner”的测试依赖已解；不重新暂存这些文件。当前根检查仍为共享工作区快照，并行SmartBid后续文件继续存在。
- I13并行门禁必要微修：content-reference.ts原非null/object/非Array判断与spark-utils.isRecord源码完全等价，故将该3条件+被禁用as断言替换为现有类型守卫，仅此必要修复，不改SmartBid引用规则或其余并行内容；文件仍由原任务提交，本轮不暂存。原verify红输出保留，随后以同一AI规则及该引用测试复验，不用关闭规则或忽略文件骗绿。
- SmartBid字段新增/类型接线实证（2026-11-17）：59327自然exit0，field-view-ops 5项通过；19685自然exit0，原两文件87项通过；79709定向lint自然exit0。当前正式目录只有四个核心模型，缺TblField_type场景模型；因此field-metadata按既有合同降级r-text，不能编辑类型，并非权限应放开。表设计“取消”只关闭对话框，主网格仍保留未提交fact_key（纠正前述“取消已撤销”的措辞）；因零保存，随后重载清除本地草稿。新增AuthenticatedDictionaryResource复用原字典查询/分页/只读绑定；原ApplicationDictionaryResource继续要求X-AppId。目录缺类型模型时从同名真实字典接入同DataSet logical-view，不伪造正式模型、应用头或编辑权限。缺模型反例先红；相关两文件21项通过（含原应用字典拒无应用、认证目录无应用头、scope失效），正式ClassModel生成92550 exit0，定向lint4465 exit0。真实网格出现类型combobox。加密字典NONE的空白标签被公共校验拒绝，故仅接阻断业务的类型字典，加密维持原缺失只读；该差距开放，未改原字典数据。
- SmartBid事实业务字段真实写入/冷回读：同表CB8A4A1F4314977E144C9513ED3025F7内一次准备14字段；只点击一次保存，CDP原响应62208.39240 HTTP200/Code200，Extras明确7个JSON类型字段失败，页面SPARK_SAVE_UNCONFIRMED锁定，原owner留在tab2，未重放或整体重建。独立tab4正常登录/目录同库同表查询，GetData冷回读19列：12默认+fact_key(A525F8D9456251BA2BB6F230B788ADB4)、project_id(30EF082E32ADB2DB933059DF6178660F)、version(882B34CF75210B6F5C59B45B50C82E2B)、kind(BDC4D2156AAC10EE4A126E405981ECAD)、unit(09E1698873DFE5DB97F29F103D51470D)、claim_id(F92EC1F44E9ED80E9080841F90BCDD84)、status(F98252260D41EF38DCB3A6D05121C37C)。value/source_ids/scope_ref/decision_refs/dependency_refs/promise_terms/source_record缺失；原回执失败原因“不支持的字段类型：JSON类型”。只读Java FieldBizTypeEnum.JSON标签为小写json类型且from大小写精确，属于来源字典/实际服务合同差异，不能修改Java或擅改全局字典掩盖。证据notes/evidence/smart-bid-fact-fields-save-20261117.json含原14身份/Extras及19列冷回读，冷截图smart-bid-fact-fields-cold-20261117.jpg。剩余7列、原批次逐项恢复、完整约束和空间模型绑定未完成；不将目录/纯校验当业务采用。最新typecheck81071、相关回归30058在途，尚未提交本批；原蓝图未知仍未重发。
- I13保存责任段续核：上一用户问答为统计口径澄清，不算实施完成。本轮发现最终verify的运行详情挂载夹具仍有2处旧design对象引用，已改为原designDataSet.getView；未更改生产行为、跳过测试或放宽检查。65511已自然exit2；修复后的verify→build在24733，当前根全量在32876（cache/i13-save-root-repaired.log），均须收终态，不以启动或局部通过代替全绿。目前根日志已有metadata/chain的命名视图用例失败，待完整错误和独立复现归因，未宣布通过。
- I13实服来源主键证据：使用既有SDK正式查询View_TblList/Base_TblField，精确限定既有库及四张工作流来源表，实际HTTP/Code200。notes/evidence/appworks-iteration-i13-save-source-keys-20261117.json记录：WFM_FLOW_MODLE、WFM_FLOW_NODE、WFM_NODE_REALATION来源主键rowid；WFM_WORKFORM来源主键ROWID。与前份正式模型字段对照，MODLE与REALATION字段Name=ROWID而来源=rowid；不能靠大小写猜测通用改写，也不放松唯一有效输出字段守卫。后续沿原元数据DataSet核引用、字段编辑及真实保存，当前零业务/元数据写入，不称工作流现场闭环。该来源目录仍是正式服务目录证据，不冒直接物理数据库审计。
- 上述来源探测首试脚本错误使用enterpriseId作为tenant头并取session.current，导致Code1003；已按根LowcodeApi.readRequestScope源码纠正为enterprise.shortName与session.get后成功。该失败属于探测上下文错误，不作为服务或账号不可用证据；所有凭据/令牌仅内存，未保存登录态、未写文档日志。
- SmartBid同空间模型绑定真实推进：tab4按原空间ID精确查询Total1，设计器模型0；仅一次选择原spark_bid.bid_fact_version来源，14748.2072 Batch Code200/Extras空，生成正式模型A29690B8AB3630C6C8C943A10835E0AA、dataSetId=D3BBA1F0780056C837AC35E9825CAD5A、DbId=8C0FC2087F5D4103987A0D1FC6C3045B。沿注册名预览只改本模型Name，原模型/表ID不变、蓝图无工具；确认14748.2096 Code200，UI显示FactVersion及“注册名、本空间引用及已扫描工具绑定已保存并回读确认”。证据smart-bid-fact-model-bound-20261117.json/.jpg。未再次建表或空间；来源仍仅19列，7JSON缺口保留；字段候选未完整读取、正式主键未设置及视图配置未验，未宣称完整FactVersion/冷重开通过。已关闭窄配置、留空间画布。
- SmartBid本批门禁与审查：81071 typecheck自然exit2，仅另一工作流flow-run-detail-page-mount.test.ts:83/84的design未定义；30058三文件91项通过（含原87及SQL生成4，不相加）；30159实际RendererForm SQL类型编辑/拒写3项通过，随后82206整RendererForm文件32项通过（包含3，不相加）；61480最终定向lint与13758完整build均exit0，92550正式ClassModel已生成。独立只读审查指出可选模型catch全吞使新字典fallback可能掩盖网络/权限/重复/字段损坏，接受并修复中；仅正式完整查询确认零行允许fallback，其余失败须传播，原应用字典要求保持。先加三类失败反例，29781日志cache/smart-bid-field-dictionary-failure-red.log在途，未重跑已通过门禁，尚未提交。原14字段部分成功owner不重放；JSON类型大小写合同差异未解决。
- I13正式元数据责任层修复实证：两条原字段ID 7528A19A34B04DA684C0841F67BAD04F（MODLE p000）与457C9A575655426593DB3F43500C59CA（REALATION p002）经当前源码LowcodeDataSpaceAssembler装配正式Base_DataModel_Field模型及原modelFields模板，派生两个明确目标视图；原DataView读权限visible、Name写权限allowed、行编辑enabled，确认无别名/计算且IsPKey/IsOutput均1。再次正式查询来源表与字段确认唯一来源主键rowid后，仅经updateEditingValue改Name ROWID→rowid，同一DataSet.saveChanges显式提交两视图，一次派发，回执“更新2，新增/删除0”、success=true，双方hasUnconfirmedSave=false。未修改任何业务行、物理表、Java或前端校验。证据notes/evidence/appworks-iteration-i13-save-metadata-repair-20261117.json；owner证据中的findings是提交前原值，同次运行含2次元数据更新，已正确标注，不伪称全程零写入。
- 提交后readModelBatch重新正式查询8个绑定数据库模型，全部通过现有来源/主键/输出校验，primaryKey均rowid（WFM_WORKFORM原来源ROWID依旧保留、未改该字段）。原“WFM_FLOW_MODLE正式主键无法映射”当前已解除；不把该模型装配回读当页面烟测、图文件保存或20包完成。下一步沿真实工作流设计读取/文件归属/保存重开验证，仍不自动新增或重放未知结果。
- 验证接续：24733后自然失败于API consumer ledger过期，此前typecheck、全仓lint、架构、规范、文档、ClassModel49项已过；使用正式generate:lowcode-contracts刷新后81941重新完整verify→build，当前typecheck/lint阶段。32876全量仍在途，日志除2个约15秒超时还出现并行table-view-catalog的5项失败，须收终态归因，不能称最新全仓通过。诊断CLI首次因显式dist与tsx源码混用导致ScenarioViewConfig instanceof不同失败，未发生写入；改同一包源码入口后完成上述正式owner验证和修复。cache诊断脚本不纳入产品或提交。
- SmartBid JSON字段合同修复及真实补齐（2026-11-17）：上次source热更新已重建tab2原内存owner，DOM回到未选库；原14字段身份/逐项Extras/19列独立冷回读均保留在证据，未据UI消失视为撤销、未整体重放。用户明确授权“依据冷回读缺失7列准备仅缺失字段新批次”。新增field-type-options只读投影仅把字典val=JSON类型映射服务json类型，原标签/字典数据/查询范围/只读权保持，别名冲突拒绝；反例先红，16项catalog回归84366 exit0。重新查询同表Total19，新增且仅新增value/source_ids/scope_ref/decision_refs/dependency_refs/promise_terms/source_record；一次保存原响应62208.40216 Code200、三类失败message均空，页面保存disabled无待提交。新字段正式ID依次445BC6FD7088AB3FF4B3A34F3F60D33D、3BA9934AD301E414185DD5D2127B0124、64DD2947DB85778939719172BC593E14、9B9610C51BCC447B3242C8B7124D12D7、16F2E3EF87621AAB56E8EFA6AEF5859A、D666F7D0EAA4EF35B5BDA7E30362621F、6F00DBBD6A7E892F77404AE876D748B0。随后browser reload，原库/原表两页GetData合并唯一26列；7列DataType=json、DataTypeName=json类型，非空/允许空与设置一致，已有7列未重复。证据smart-bid-fact-json-fields-20261117.json含独立新批次/回执/26列冷回读，截图smart-bid-fact-fields-complete-20261117.jpg。这里只确认物理字段定义，不宣称事实追加/项目内版本唯一/采用并发等业务约束已实现。下一步同步原FactVersion模型字段和默认视图并验查询保存。
- SmartBid审查修正门禁：三类吞错反例29781先3红，修正后13316自然exit0（根配置实际运行catalog14+dictionary10=24项；不将未命中include的设计API文件计入）。再用包内vitest配置实际执行正式设计API与dictionary，46287两文件190项通过，含零行/缺总数/重复/脱敏分类。Typed DataSpaceModelNotFoundError仅result.total=0且rows0产生，catalog仅接同空间同名实例；独立复审通过。30906定向lint exit0；78432正式ClassModel生成exit0且日志完整1261文件/1850索引。5942完整verify已过typecheck进入全仓lint，仍在途；JSON投影新增后须最终刷新和定向检查，未重启已有verify、未提交本批。
- I13现场纠错（不得沿旧绿测自证）：真实正式模型装配暴露pagedata请求DesignJson/DESIGNJSON不存在，进一步逐表核出NODETYPE、PARENTID/CHILDID、连线MEMO、MobileUrl及若干导航/功能候选字段与真实输出不符。原测试fixture按pagedata.fields反造正式字段，掩盖错误；现改为从独立实服正式输出快照flow-design-formal-outputs.fixture.json构建模型，原8项保存测试先因假字段全红（cache/i13-real-formal-output-red.log），不能将此前40项绿当正式模型接线证明。
- 按正式字段和冻结参考语义恢复：节点TYPEID（普通审批新节点11），连线UpNodeID/NextNodeID；条件ConditionExpress与备注description分别绑定，表单mobileUrl；导航/功能候选移除不存在或未输出且无实际消费者的别名。未向数据库新增字段或扩大IsOutput。设计保存删除DB DesignJson写入；图文件由原文件DataView作为唯一布局真源，文件可写在前端受原fileTarget正式行编辑状态限制，文件服务继续独立授权，未伪造字段权限。图投影必须显式documentText，删除无生产消费者的旧flow-design-data-json读取旁路及假模型字段回退、对应旧测试。声明及产物须正式刷新，当前尚未新提交。
- 实服原运行链读取/取消实证：配置应用下正式目录3个流程，选择31F8D1A61E8048C4884CF783556DF325，经当前LowcodeDataSpaceAssembler→PageRuntime→prepareFlowDesignViews加载模型1、节点5、连线4、表单1及原EJ2文件。原DataView可编辑节点MEMO暂存、stageFlowDesignGraph原文件视图，再cancelFlowDesignChanges后dirty清零且原行/有效读值一致。notes/evidence/appworks-iteration-i13-save-live-read-20261117.json记录prepared/editTracked/cancelRestored均true，业务/文件/元数据写入均0、uiSmoke=false；与前述2条元数据实际修复分别计数，不称CRUD或UI验收。探测断言曾错误期待getEditingRow返回undefined/null；源码合同未编辑时返回当前行，纠正为dirty与有效/原值共同核对后通过，没有改变生产取消逻辑。
- 下游审查补正：独立只读审查发现办理页流程图仍用旧端点字段；真实设计DataSet挂载用例先红（cache/i13-run-chart-contract-red-confirmed.log：旧字段读值undefined），已同步UpNodeID/NextNodeID，并纠正设计页对用户的DesignJson错误保存提示。review_i11最终local Ready，仅本责任段代码审查，不代表正式写入或20包完成。
- 检查真实范围：旧8worker根全量32876已自然exit1，590文件/10193项中7失败（2个15秒超时、并行数据库目录5项）；两个超时用例与本责任段低并发15文件76项已通过，数据库当前源码单独16项也已通过（cache/i13-database-owner-current.log），不能把旧失败日志改称全绿。81941前快照完整verify/build自然exit0；其后本轮字段及消费者已变化，该结果不能作新源码最终门禁。50107新链自然exit2于本轮context缺少modelView空值守卫，已补回；89508当前工作流最终回归在途，须收终态后正式重新生成/verify/build/全量，再白名单提交推送。原目标保持active。
- I13最后消费者回归89508自然exit0：设计/详情/办理页共14文件58项通过（包含新实际端点挂载反例，删除7项无生产消费者的旧模型字段回退测试，不将数量增减当质量证明）。86540低并发15文件76项也已自然通过，覆盖旧根全量的2个超时用例；数据库当前目录16项独立通过。最后审查review_i11两项原问题已闭环，local Ready。38840按正式ClassModel生成→API合同生成→完整verify→build→maxWorkers4根全量依序运行，当前须接续该原句柄与cache/i13-current-*.log，不能仅因观察超时重启；本轮源码暂不继续扩展，待这套最终结果收口再白名单提交推送。共享manifest/consumer ledger及外部未提交shard须核提交依赖，不把并行SmartBid/数据库源码混入。
- CUA最新重核仍browserCount=0、browser access host unavailable；无UI动作、无凭据输入，已completion_summary。实际SDK/DataSet服务验证与浏览器烟测分别记录，浏览器阻断不重新解释为账号或实服不可用。正式写入后重开、DesignImg、完整原页差距、跨应用文件正式路由、20包四文件与整体验收均仍待完成，目标active，不新建Node服务或修改/启停Java。
- SmartBid事实模型字段/输出真实同步：既有模型A29690B8AB3630C6C8C943A10835E0AA重开为FactVersion，来源不变；从来源更新字段预览确认新增7、删除0、旧19保留，14748.3105 Batch Code200/Extras空并新增7条Base_DataModel_Field。字段呈现显式输出14业务字段，保留正式主键id/租户主键输出；通过AsName将fact_key→key、project_id→projectId、source_ids→sourceIds、claim_id→claimId、scope_ref→scopeRef、decision_refs→decisionRefs、dependency_refs→dependencyRefs、promise_terms→promiseTerms、source_record→sourceRecord，其余同名。14748.3116 Batch Code200/Extras空，UI“本次字段配置已批量保存”，非只建空模型。证据smart-bid-fact-model-bound-20261117.json补全同步/输出回执。
- SmartBid默认视图新未决现场：原模型无命名视图，新增本地default，配置单表查询/分页/不读取完整集合/暂存后提交，点击“保存视图配置”仅一次；随后tab4跳平台首页，原响应缓冲truncated，未取得该提交成功/失败回执，不能据此重发。恢复正常登录后同应用/原空间/原模型重开，File/content/text 14748.5112 Code200读到scenarioId匹配、tables={}且layout存在。当前default视图未证实落库；原视图提交未知，不新建同名视图替代、不宣称查询保存已验。现有ScenarioDefinitionResource.#pending及ScenarioViewFile.#submission为实例内，原owner丢失后不能仅凭当前空tables证明原请求未应用；需要原请求恢复能力或可靠终态证据。模型/26列已保存与此文件提交分开。
- SmartBid本轮门禁终态：5942完整verify自然exit0（typecheck、全仓lint及全部规则均通过）；60419 JSON投影定向lint exit0；16项catalog回归已通过。JSON投影新增后最后正式生成→build新链日志cache/smart-bid-fact-fields-final-{class-model,build}.log运行中，未并行启动重复verify。完整目标仍开放，默认视图原请求、业务查询/写回、领域追加/采用约束、其余模型和蓝图未完成。
- SmartBid本轮最终验证（2026-11-17）：81532正式生成→完整build自然exit0，正式生成59.112s，完整前端构建成功（既有动态导入分块警告未作为失败）；日志cache/smart-bid-fact-fields-final-{class-model,build}.log。5942完整verify已exit0；JSON映射定向lint与16项catalog测试通过；190项包内正式API/字典、91项数据库相关、32项Form回归均已记录，重叠计数不累加。独立只读复审确认JSON投影不改原数据/标签/主键/guard/只读权限，别名冲突拒绝，无阻断项。git diff --check相关增量通过。完成事实表26列、FactVersion字段同步及输出别名；默认视图原提交恢复及业务数据查询保存仍开放，未重放该未知提交。工作区并行工作流改动保留，本轮未提交/推送，不称完整I0–I7完成。
- I13门禁接续10858：38840自然exit2于新增办理页挂载断言属性可能undefined，仅补显式字段存在守卫后重验；当前完整verify、build均已结束通过（cache/i13-typed-chart-{verify,build}.log），同句柄已进入maxWorkers4全量cache/i13-typed-chart-root.log。未启动第二套全量、未取消超时规则。metrics已按真实局部/现场范围补记，待全量终态与白名单提交。
- 提交依赖只读核实：共享manifest引用HEAD缺失的data-space-model-not-found-error、database/catalog/table/field-type-options及3个SmartBid content源对应shard，且包含AuthenticatedDictionaryResource等外部合同。正式--source/--model会合并当前manifest并保留非目标，不能净化为I13独立快照；禁止手改产物、stash/回滚并行源码或新建工作树。已异步询问由并行任务先提交已验证依赖，或用户指定本任务统一收口；等待协调不停止原全量与后续语义核查，不擅自stage外部文件或发布破碎目录。
- SmartBid文件owner恢复实施（2026-11-17续）：研究确认ScenarioViewFile.#submission与ScenarioDefinitionResource.#pending只有内存；lowcode-runtime响应拦截器遇HTTP401会清会话并location.href='/'，可中断原回执交付。原default未知提交捕获已丢，不从当前tables={}补造原capture/未应用结论，历史审计保留。新增scenario-submission-journal：宿主按当前租户/用户/应用localStorage分区，记录原文、写前基线和本地attemptId（非服务端幂等键），不存token/权限。ProjectWorkspace在正式写请求前同步记捕获，存储失败禁止派发；重开恢复同owner unknown文件；源DataView只读展示原捕获，新增/编辑/删除拒绝，通过原生verifySourceWriteAttempt只读核验。恢复后remote==baseline仍unknown，不重传；remote==submitted确认文本并结算审计。旧实时owner正常核验语义保留；不宣称本地日志是后台事务或跨标签页锁。
- SmartBid恢复代码验证：新测试先因缺实现红；核心/既有scenario-view-file两文件213项通过；原生ScenarioDefinitionResource测试新两例初因测试误用不存在getFieldValue报错，改为正式查询row后整76项通过（仅测试修正，不掩盖生产失败）。新DataView只读恢复与source核验、无额外写入已覆盖；typecheck10497自然exit0。定向lint首次3条新journal风格错误已修；最终lint11856和正式ClassModel70114在途；已请求原独立只读审查代理复核捕获/作用域/误核验，不改其源/不操浏览器。UI核验按钮已避免恢复后DataSet空保存误报成功，改走原生来源核验；正式现场重开烟测尚待完成，不称默认视图已恢复。
- 用户最新明确授权由本任务统一检查并提交相关并行改动；此前等待外部先提交的依赖不再作为收口前置。统一白名单须包含共享目录所引用的实际源码、新journal及测试/派生产物，仍排除cache、凭据和无关文件。
- 用户进一步纠偏“简化owner，走SPARK Data”：本轮不增加owner类或页面保存通道。ScenarioDefinitionResource的pending去掉无消费file/text副本，保留原查询签名/上下文/原生回执；流程设计去掉无用model包装。WorkflowFlowModelManager两处保存仅传绑定DataView目标给DataSet.saveChanges，避免全DataSet夹带其他工作区草稿；真实DataSet+原SDK反例先红（cache/i13-model-view-save-red.log：不相关节点被错误写入），修后与unknown组4文件305项通过。独立审查仍local Ready，不扩大为业务总体验收。
- 共享unknown审查补正已落地：同会话/冷恢复回读基线一律保留未知及原捕获，不推断未应用，不重派；ProjectWorkspace.verifyScenarioViews仅能确认回读原提交文本。删除无消费者confirmNotApplied盲目结算方法及资源适配里的错误not-applied核验分支；原明确ScenarioViewWriteNotAppliedError拒绝路径保留。原DataSet与持久journal先红证明旧路径误判NOT_APPLIED；后续延迟原提交确认、新编辑单独再次显式提交的3文件296项通过（cache/i13-unified-unknown-green.log），与305有重叠不相加。
- 全量10858已终态589文件10186项中2失败，都是并行journal新增导出在该轮采集时尚未就绪；当前相同资源+新增journal两文件83项已独立通过。该旧全量不改称全绿；当前源增加上述修复，须重新正式生成/verify/build/根全量收终态。cache/i13-unified-source-snapshot.json记录当前实现/测试/工具内容指纹，最终需核是否有在途并行漂移。
- 真实模型创建专题未完成：第一次独立烟测ID 3220ab6c-c63a-4331-b395-6ab142789750因TITLE过长Code500明确拒绝，冷查精确ID为0；第二次536f1b16f8ca4acdb1df5db492ed8baa因必需CRTUSER未提供Code500拒绝，原查询hasUnconfirmedSave=false，精确冷查为0，均未重放原请求。第三个隔离ID a083448803fa455d8d3b5b9ae6778cd8在本地正式输入列检查前阻断，未派发。当前零业务行/图文件新增，不能称CRUD通过。归档model-crud-rejected及带原ID的rejected证据保留原错误；model-crud主证据明确第三次未派发。
- 创建合同梳理：冻结参考新增显式提供CRTUSER=当前登录用户ID、CRTDATE=本地yyyy-MM-dd、STATE='1'、BusinessTable=''及应用ID；当前manager漏默认值。正式目录87F0模型确有输出CRTUSER/CRTDATE/BusinessTable，STATE为非输出字段；设计6E读取视图不能冒充目录创建视图。正式来源DataLen/DefaultValue等声明存在，但本次查询未返回可消费值，不宣称已经核定最大长度或数据库默认；不因探测短名称可容纳就猜约束、不扩模型输出或绕公共字段守卫。下一责任项须沿87F0创建语义/正式输入配置恢复，不另造保存owner。
- owner证据后续只读重核得到Name=rowid是修复后的当前事实；原2条元数据更新及前后值以metadata-repair证据为准。save-live-read当前已用纯读取+编辑取消再次重核（prepared/editTracked/cancelRestored=true），不再混入创建失败请求；创建上下文另记model-crud-context。源约束缺失不当成权限放开理由，所有凭据/令牌仅内存，无Java改动/服务启停或Node服务。
- 统一检查链1378已启动，接续cache/i13-unified-{class-model,contracts,verify,build,root}.log；源/测试快照为cache/i13-unified-source-snapshot.json。最终提交前须检查并行漂移、正式shard闭合与凭据白名单，不因局部305项通过就提前宣称全仓通过。用户“简化owner走SPARK Data”已落3处职责收敛并由独立审查复核local Ready；未知原捕获留在存储适配内部，页面没有新owner/草稿或第二提交入口。前述模型目录新增默认值与正式输入字段承接继续下一责任项，不能通过放开查询字段或另开owner掩盖。
- SmartBid标准数据/组件约束复核（2026-11-17）：人工内容树命令只消费绑定WorkingDraft的原DataView，每次重核项目身份与字段读取/写入权限，变更进入原draft编辑覆盖；无页面草稿、查询、保存或采用通道，取消交原DataView。现有r-json标准组件补outlineRootValue，严格区分身份类型，拒绝根标记与节点身份冲突，只读投影保留原数组及选择路径。正式ClassModel生成19279完成，已按目录/概要/指南核对r-form、r-json及值路径合同，未以整页自建Vue代替标准组件。相关组件22项与内容树5项合27通过；这仅为组件及编辑合同，不证明WorkingDraft业务模型、真实页面、持久化或修订采用已完成。
- SmartBid提交恢复收敛：未知捕获保留原文/基线/身份，已结算审计仅留摘要且每owner上限20，未知记录不自动清理；独立只读复核已通过。journal+原生来源两文件85项历史通过；共享链随后强化为同会话及冷恢复回读基线均保留未知，以当前源码为准。最新内容增量typecheck45866自然exit0，定向lint首次发现optional-chain及非空断言两项，已修且24179复验exit0。四文件联合回归79532在途，日志cache/smart-bid-data-component-confirmed.log；不把历史全仓通过移用于当前新增增量。
- SmartBid本轮联合回归终态：79532自然exit0，四文件113项全部通过（journal、原生场景来源、内容树DataView编辑、标准r-json树），cache/smart-bid-data-component-confirmed.log；定向diff --check通过。未重复派发历史默认视图未知提交，真实业务持久化与整页验收继续开放。
- SmartBid内容树联动（2026-11-17续）：新增content-tree-editor-layout.ts配置工厂，以同一r-form/contextRowId绑定原草稿，r-json outline选择原数组路径，右侧r-json form仅声明value成员；完整DataView键须由公共解析入口定位同一原view，另核项目及draft可读。正文类型之外readonly，不覆盖节点身份/data或responseChanges，原查询字段写权限由标准组件公共链消费。挂载先暴露测试选择器及取消后选择已清理的断言问题，按实际控件与正式取消合同纠正；使用DataSpaceQueryContext补不可写反例后，布局/命令/outline三文件30项通过。独立只读复核无阻断，并明确当前仅配置与挂载，生产宿主、结构重排清选及真实持久化尚未完成；不称页11整页通过。
- SmartBid未知视图保存审计续查：只读Java源发现UploadFile操作日志与/api/logs/query，不修改/启动Java。实际用现有平台SDK、正式企业目录身份及内存会话查询，按2026-11-17T00:00Z至07:00Z、operation和UploadFile路径分别加/不加应用过滤，两次Count=0/Items=[]。这不证明原请求未应用、日志覆盖或终态，未重传default；证据notes/evidence/smart-bid-view-save-audit-20261117.json。中间一次登录误用企业中文显示名被1003拒绝，随后按目录返回shortName登录；未持久化凭据。浏览器正常登录另因自动填充叠加一次凭据错误，替换原字段后已正常到达工作台；未作业务写入。
- SmartBid完整门禁33367自然exit1：正式ClassModel生成完成、typecheck和lint通过，AI生成规则扫描发现journal断言、layout多余断言、node内部5位置参数三项。已改isRecord收窄、unknown声明及命名节点输入，规则扫描1962文件通过，五文件116项联合回归通过。93984正式生成→verify→build→根全量(maxWorkers4)接续运行，日志cache/smart-bid-content-final-{class-model,verify,build,root}.log；旧失败链保留，不并行重启。尚无新提交/推送，不将局部116项充作全仓验收。
- SmartBid全量回归闭环续修（2026-11-17）：共享i13-unified-final-root终态592文件中589过/3失败，10206过/5失败，未称全绿。source-edit及model-remove两文件旧反例把回读基线当NOT_APPLIED并允许重发，改为连续核验仍unknown、取消/保存不重传、原捕获文本迟到后确认；各193/72项自然exit0。整页3失败中另2为真实接线遗漏：元数据宿主source代理未转发verifyWriteAttempt，且ViewEditor只检查视图定义而遗漏绑定删除的原query pending。已沿原ScenarioDefinitionResource转发来源核验，核验分流改查两类定义表全部原view.hasUnconfirmedSave；原pending仍走DataSet捕获，冷恢复才走只读来源核验，无新owner/保存通道。
- 冷恢复宿主新增真实DataSet/ProjectWorkspace集成夹具（非实服业务验收）：data-space-page.fixture可注入journal；scenario-submission-host.test.ts经旧宿主丢回执、新宿主加载原捕获、原生view.verifySourceWriteAttempt确认并清journal，总文件写入仍1。该例与整页3反例共4项定向通过（其余375未运行，不称378整页全绿）；source-edit/remove/冷宿主3文件266项通过，相关6文件lint通过。独立只读复审无阻断，已按建议删除layout.verify及原生page提示中的不可达not-applied分支，同步删除来源同步/模型删除责任层2处无生产者的NOT_APPLIED catch，不放宽明确拒绝路径。
- 旧65076完整verify、13331完整build均自然exit0，但其后上述生产接线已改变，不能作为最终快照门禁。只读审计临时cache/smart-bid-read-operation-audit.ts导致93984全仓lint拒绝未入类型项目的缓存TS，证据归档后已删除该本轮过程脚本，未修改lint规则掩盖。当前20150正式生成→verify→build→根全量(maxWorkers4)→包全量顺序运行，日志cache/smart-bid-recovery-closure-{class-model,verify,build,root,packages}.log；正式生成已自然完成35.107s，原句柄仍live，不重启或并行另开全量。完整目标仍active，真实默认视图原捕获已丢/无终态，不重放；生产内容页/持久化/采用尚未完成。发现共享index由并行任务暂存当前相关改动，未覆盖索引、提交或推送；HEAD仍f3da30736。
- SmartBid检查快照续点：20150自然exit1于共享spark-data file-resource-adapter新增收窄后两处多余可选链lint（427/458）；只移除该两处?.，定向lint60743 exit0，适配器/重绑定捕获两文件74项通过。恢复审查建议的原生page不可达未应用提示已删除；未修改其他任务意图。当前56304为唯一新检查链：cache/smart-bid-verified-{class-model,verify,build,root,packages}.log；正式生成前记录src/packages/tests/config/scripts/tools及包配置SHA256，全部检查后再次比对（cache/smart-bid-verified-{source-snapshot,final-source-snapshot}.json），防并行漂移后误报当前状态。原失败链均保留，当前仅原句柄live尚无全链终态，不重启；未提交/推送，完整目标active。
- I13 owner 收敛接续（2026-11-17）：用户要求“简化 owner，走 SPARK Data”。公共 file-resource-adapter 的新增/修改/删除、source 核验与历史核验原先把回读旧基线/暂时缺失当作未应用，且允许 abandon 清除未知捕获；5 个原生反例先失败后修正。现仅回读本次目标状态才确认，未确认保留原捕获且不重发；删除盲目 abandon，普通取消保留未知原提交，明确来源拒绝路径不变。ProjectWorkspace 复用同一纯回读判定；未增加 owner、草稿真源或保存入口。8 文件 655 项定向通过，另原生取消后迟到回执反例通过；独立只读审查核心与宿主增量均 local Ready，不等于全仓/实服验收。
- I13 全量旧终态：cache/i13-unified-final-root.log 为 592 文件中 3 失败、10211 项中 5 失败，已保留。并行任务修正旧 NOT_APPLIED 测试及宿主核验转发/待确认分流；本任务当前4文件定向复核句柄20585仍运行。共享另有唯一完整链 cache/smart-bid-verified-* 已完成正式生成、verify、build并进入根全量；不再重复启动完整门禁。新核心与宿主改动尚需更新统一索引和读取最终检查终态，未提交/推送。仍不称20包完成；真实流程新增、全业务烟测等缺口继续保留。
- I13 下阶段原生目录核查（只读，不改变当前检查快照）：WorkflowFlowModelManager.canAdd 仍调用 fieldAccess(null,'TITLE')，而原生 DataView 对无行 fieldAccess 明确拒绝；新增应消费 newRowFieldAccess/本次正式新增合同。beginAdd({}) 缺少参考页的 CRTUSER/CRTDATE/STATE/BusinessTable 业务输入，且 createuser 名称水合直接覆盖查询行，应改由标准选项绑定呈现。当前仅登记已证实差距，未新增输入权限旁路或把非输出字段强行授予输出；须在本轮一致检查点后按原生查询输入合同修复并做实际新增/回读/清理验收。
- I13 当前收口状态（07:20 前后）：显式暂存187个相关候选，1264个ClassModel引用闭包核验通过、敏感模式0命中，git diff --check通过；只读复审新核心与宿主均无阻断。共享检查快照2195文件SHA256核对0变更，正式生成33.423s、完整verify与build已通过，根全量仍运行；本任务20585四文件定向仍运行，未宣称终态。除台账记录外未继续修改生产源码，以保持本轮待验快照。检查完需更新最终结果、再次核对索引并提交推送；当前不提交失败或未决检查。
- I13 当前方案补正：共享全量已检出 workflow-node-removal 旧测试错误依赖“旧布局回读=未应用”。同一公共文件合同下，删除命令保留数据库已确认阶段，布局继续沿原DataSet捕获核验；移除页面/命令自行判定未应用及重提布局入口、重复布局基线副本。新增反例连续核验不重传、原布局迟到后完成，数据库不二次删除。此为当前公共适配修复的真实消费者收口，非新增平行计划；共享正在运行的快照将标明此后增量，终态后补正式生成和必要检查。
- I13 节点删除消费者收口完成：删重复布局基线/自行未应用状态/retryLayout及Vue入口，保留原DataSet捕获核验、正式身份与精确结果回读。替换错误旧断言为迟到原结果反例；源码清理后cache/i13-node-removal-simplified.log 35项通过，3文件eslint句柄1399自然exit0；独立只读复审local Ready。原共享全量仍运行，已知1项旧版本失败保留，后续正式生成与全仓重验须覆盖此增量，不能复用更早快照宣称全绿。
- I13 定向复核终态：20585自然exit0，cache/i13-native-current.log 四文件644项全部通过，耗时791.65s，包含整页、模型修改/删除和冷恢复宿主；不与其他655/35计数相加冒充业务验收。共享全量1196仍由进程确认live，已知旧节点删除断言失败；此断言对应源码清理后35项已过。未启动第二套根全量。
- I13 新增输入责任补证（只读）：DataView.queryNewRowFieldAccess/getColumn与SaveRuleValidator.allowedFields仍以本次输出列为限，SDK DataSpaceQueryContext.prepareSaveRow又只resolveOutputFields，故非输出STATE不能靠页面默认值直接提交。只读Java参考BasicFunServiceImpl新增分支会按物理字段过滤并补空值函数，但此仅源码推断，不证明当前实际服务部署/授权支持；未改Java、未构造旁路请求。下一阶段须定义并验证正式新行输入、默认值与输出/行编辑权限的独立语义，避免把输出开关扩成新增授权或改元数据掩盖公共链缺口。
- SmartBid日志时间窗纠偏（2026-11-17 07:10+08:00）：clock UTC=2026-11-16 23:10，确认此前00Z至07Z范围没有覆盖本地凌晨原提交；原零匹配不作覆盖证据。已实际按16日16Z至17日00Z查access/operation/error的UploadFile，以及16日00Z至17日16Z按上传操作关键字查询，均Count0/Items[]/无下一页；NavigationType错误关键字同范围亦0。仍无日志覆盖或原终态证明，不重发。原证据JSON追加纠偏及真实查询结果，未覆盖旧记录；SDK会话与凭据仅内存，未新增缓存TS脚本。
- SmartBid独立哈希用例准备：按正式规格§1.1及RFC8785，notes/evidence/smart-bid-node-hash-vectors-20261117.json记录9个正向、2个拒绝样例，涵盖NFC等价/键冲突、孤立代理项、UTF16对象键与码点class排序差异、同类去重、业务数组次序、id映射、移动/排序、非载荷元数据排除；Python规范文本与SHA256经Node crypto独立核9份摘要/字节数及排序/拒绝前提。仅为静态样例，不称生产hasher、完整树/有效/根哈希、引用授权或采用已实现。节点data的数字串保持原文；ownerRef只作为原JSON参与载荷，不假称已核身份。
- I1权威采用责任继续核定：只读参考CrudModelRequest/CrudModel仅行集，BasicFunServiceImpl当前参考update按主键谓词而无期望头比较；现有SDK事务模式反例在其包目录定向1过/144跳过，保留草稿且事务要求派发前拒绝。根命令首次未命中包内测试已保留日志，按包配置纠正后exit0；不将这一夹具推断为所有部署服务无能力。能力研究记录smart-bid-adoption-capability-research-20261117.json；不能以前端预查+普通头更新代替动作39的权威提交，仍须核实实际绑定能力或可证明的存储安排。
- 56304检查接续：正式生成33.423s、verify、build已经通过，根全量仍经原句柄确认live，已检出工作流节点删除旧用例1失败。已读实际owner的原DataSet捕获/公共来源核验链，不仅凭标题判定；并行任务已删除其额外布局基线、推断未应用状态及重传入口，原scope3文件修改后35项通过/定向lint与独立审查通过；另644项定向自然通过。当前SHA256核对相对本链起点恰3个文件改变（node-removal.ts、其Vue入口和35项测试），无新增/删除源；本任务未重复覆盖对方修改（尝试补丁前像不匹配，未写入），未重启活的根全量。终态后需要正式生成与最终检查覆盖此增量，不把旧成功门禁套用于当前3处变化。
- SmartBid 56304自然终态exit1：593文件592通过/1失败，10216通过/1失败，耗时994.07s；唯一失败为运行前版本workflow-node-removal旧用例，其后原责任任务3文件清理及35项已过。包全量因顺序链遇根失败未运行，最终源码快照比较也未执行，不能称全绿或源不变。下一检查须覆盖该3文件更新后的ClassModel、verify/build、根及包测试；旧失败日志保留。
- I13 共享根全量终态：cache/smart-bid-verified-root.log 593文件592通过/1失败，10217项10216通过/1失败，994.07s；进程1196已消失，无重复根全量。唯一失败为已确认加载旧断言的workflow-node-removal（预期未生效，实际FILE_RESOURCE_UNRESOLVED）；当前源码删除重复布局恢复后35项通过。以下由本任务接续唯一新链 cache/i13-owner-final-{class-model,contracts,verify,build,root,packages}.log：正式生成→合同→完整verify→build→根全量4→包全量；开始前记录源码指纹，结束再核。未提交。
- I13 旧全量终态：cache/smart-bid-verified-root.log 为593文件592过/1失败，10217项10216过/1失败，994.07s；唯一失败是已删除的旧节点删除“基线=未应用”断言，保留其红证据。本轮修正后35项已过。当前唯一检查链53394依次正式生成→消费者合同→完整verify→完整build→根全量maxWorkers4→包全量，日志cache/i13-owner-final-*；正式生成42.788s、合同生成通过，后续尚在运行；2208文件指纹已记录。不重复开根全量。
- I13 当前实服复核（23:31Z）：原SDK/DataSet同一链读到1流程/5节点/4连线/1表单与原文件，编辑已跟踪、取消恢复true，业务/元数据/文件写入均0；notes/evidence/appworks-iteration-i13-save-live-read-20261117.json刷新。此为正式配置应用上下文的读取/取消验证，uiSmoke=false，未验证保存或目录新增；未重发已拒绝试次。
- I13 最终链阶段结果：53394已完成当前正式ClassModel/合同生成、完整verify（typecheck、全仓lint和全部规则）及完整build，前端7.41s；原句柄进入cache/i13-owner-final-root.log根全量maxWorkers4，随后才执行包全量，尚无终态。仅剩门禁收取/源码指纹复核/统一提交收口，本轮源码不继续变化。当前实际读取与取消已复核通过；总20包目标与流程新增/真实保存等仍开放，未提交推送或宣称总体验收。
- I13 浏览器工具复核：browser host仍不可用；按已返回的Chrome应用ID打开浏览器后，Computer Use因无法可靠识别Windows当前URL而强制停止本轮操作，已按要求停止并完成工具总结，无页面烟测、无凭据输入、无业务动作。原browser证据保留并追加此次复核，不以原生Chrome能启动当作浏览器已可验收，不绕过URL安全检查。
- I13 新增合同实服只读补证：notes/evidence/appworks-iteration-i13-new-row-contract-20261117.json，87F0正式DataSet目录查询加载成功。TITLE等输出字段newRowFieldAccess为allowed，fieldAccess(null)均denied，证实目录canAdd接口选错；STATE非输出仍denied。CRTUSER/BusinessTable在完整正式输出列可定位，但现queryConfig.fields未列入，后续还须核保存字段范围，不把getColumn存在等同已获提交合同。全程三类写入0、无新增派发；缓存诊断已保留原queryConfig字段列表，不更改生产快照。53394根全量仍运行，未重复启动。
- SmartBid蓝图独立子级方案实服核查（零写入）：源码确认原未知addRootModule默认“新模块”且prowid=000000，本次只考虑既有APP根D849...下的规划子项（不重放原根模块）。UI项目管理冷进入、精确选中同APP根后，新增根/同级可用、子级禁用。GetData14320.6981 Code200确认该根allowAdd=true、权限对象e有28字段，但未观察明确布尔c=true；模型14320.6954 Code200为Base_NavigationInfo/7AB...p000，selfType=child、OutputType=Table、parentField/PrimaryKeyFields/topValue=null；本仓default却声明rowid/prowid树。c消费链严格要求true，不从allowAdd、字段e、账号或角色推导。未点击创建、未派发DB/文件保存，未改共享模型或授权、未改guard/转addRow旁路；证据smart-bid-blueprint-child-contract-20261117.json及对应jpg，当前tab5保留。已请原只读审查者核配置/查询/权限边界，不能仅凭参考Java的自引用c生成断定部署根因；非整目标阻断，继续内容业务。
- 节点哈希静态样例独立复核完成：审查者从input另写只读Node重建载荷，9例canonical逐字、UTF8字节数、SHA256一致，2拒绝正确，另核RFC8785，明确NFC是本项目预处理，不是JCS本身。无阻断；不是生产hasher或业务采用验收。已暂存本任务JSON/截图/产品记录，未提交或推送，保留共享index其它条目。原临时Python生成脚本已删除。
- I13 包级检查补证：53394根全量593文件10217项全部通过（894.09s），包递归随后仅AI的DTS知识测试在默认5000ms超时，原失败日志完整保留；53394自然exit1，未宣称全链绿。相同测试在原5000ms门限、单worker运行2项通过（测试810ms，总2.67s），未改断言/超时。62419正以workspace-concurrency=1串行包运行同一完整测试集合，验证是否为多个包同时启动Vitest池的资源竞争；若证据成立，只修包级调度命令，生产源码/类型及测试不变，原根全量证据继续对应相同代码。
- I13 包级实际差距收口：62419串行运行AI 176项通过，随后组件包9项失败均因filter-expression-editor.test.ts引用根setup专有GlobalElButtonStub。方案仅修测试定位：使用生产已有data-function-confirm标记捕获确认回调，取消按Teleport body真实按钮定位；补断言原save回调确为函数，保留失效/旧回调/新草稿/错误引用全部预期，不改组件生产行为。包内及根环境该文件各62项通过。包调度固定workspace-concurrency=1，原5000ms门限/测试集不变；独立只读确认调度无阻断。
- I13 最终复验接续57512：根定向62已过，正在正式pnpm run test:packages:run，随后完整verify。相较根593文件10217全过快照，2208指纹仅package.json（调度）和上述测试文件2项变化，生产源码与正式生成物未变，因此不重复无关全量或改超时；必要包全集及完整verify仍须取得终态。旧并发/串行失败日志均保留，未提交。
- I13 统一检查点最终验收（08:00前后）：57512自然exit0。当前根全量593文件10217项通过；最后仅测试定位/包调度2文件变化已分别根与包环境62项通过，正式8包全集全部通过（各包明细见owner-checkpoint证据，不与根计数相加）。完整verify最终通过；正式生成42.788s、消费者合同及完整build已通过，生产源码未再变化。2208文件指纹除上述2项外一致；同范围文件清单无新增/删除，3个被Git忽略的历史tools探针仍在原地，审计未将忽略误认为删除。最终集成/测试修正只读复审均无阻断。
- I13 提交范围按用户“由本任务统一检查并提交相关改动”授权，统一相关工作流、元数据/数据库/SmartBid源码、回归、正式产物、台账与脱敏证据；不含cache、凭据或Java。敏感模式与1264shard闭包须最终再核后提交推送。业务状态仍为：实服读取/暂存取消通过，目录新增及真实保存重开、UI烟测、20包/四文件整体未完成；下一轮继续正式新增输入/默认值与标准选项消费，不把此代码检查点作为整体完成。
- I13统一检查点已提交并推送：代码提交b1acaa644366ecce5dea8f9ede125daefa524fd0（208文件），git push成功，随后ls-remote核对远端codex/spark-data-s1-command-safety与代码提交一致。未提交cache或凭据，未修改/启停/部署Java或开Node服务。owner-checkpoint证据补入代码提交和远端核对时间。
- 当前接续断点：I13代码/回归检查点已落远端，整体20包目标仍active。下一轮先按参考流程目录完整新建语义恢复canAdd/newRow、认证用户/日期/状态/业务表默认、标准用户选项呈现，前提是正式新行输入能沿同一SPARK data提交且不扩大输出/权限、不走页面旁路；之后真实创建→回读→更新→清理及保存重开/页面烟测分别验收。现阶段尚无成功目录CRUD或UI烟测，未知结果仍保留，不重发历史原捕获丢失的提交。
- SmartBid节点载荷摘要续做：按正式规格§1.1与已独立复核向量新增纯领域函数content-node-hash，不新增数据/保存/权限入口。13项定向测试及lint通过；正式生成→类型检查64605在途。此处仅生成规范载荷和摘要，不代表人工页、正式资源、权威采用、子树或有效摘要完成。当前共享证据文件改动保持原归属，未随本轮提交；旧未知写入仍不重发。
- SmartBid本轮生成/类型检查64605自然exit0，正式生成36.125s、typecheck通过；相关6文件62项及生成规则1965文件通过。已接续完整verify→build→根全量（cache/smart-bid-node-hash-*），原共享提交全量不替代本轮代码验收。当前未提交/推送新摘要代码，未混入其他任务工作流源/测试/证据及其ClassModel变化。
- SmartBid蓝图零写入SelfRef补证：临时原生DataSet/DataView沿已有SDK查询正式Base_NavigationInfo，显式rowid/prowid/000000 child并过滤既有新APP，成功返回精确根但raw无c。CLI最初误将行ID传给createChildActionState（应传行对象），该disabled观察已作废保留；纠正后真实行得到hidden。模型来源主键可解析rowid，注册parentField/PrimaryKeyFields仍null；不能把前端树呈现或查询树请求视为服务端子级授权。已留独立JSON、释放临时DataSet、未改共享模型/guard、未创建模块或重发历史未知提交。完整检查99134仍在途，verify已过并进入build。
- 99134续验：verify与build均通过（build5.34s）；根全量仍由原句柄运行，已有data-space-chain整页命名视图用例失败（15543ms），终态详情待收。未重启/并跑根全量，未把相关62项替代全量；其它任务工作流源码/测试在共享工作区有变化，需最终据实际快照验收，当前不提交。
- SmartBid权威能力研究补充：参考Java存在CallProcedure→Anyline Procedure，可能由DB过程承接事务，但当前SDK无已核SPARK data绑定，部署/过程发布/可信执行者及范围授权均未证；未调用/创建过程，不猜后端协议，不将caller userId作为授权。研究JSON已追加候选与缺项。蓝图正式模型实服sourceType为数据库表，rowid为来源主键、SysId/prowid输出；原模型PK编辑器禁止手改数据库表主键，不能为了c授权绕过该合同或普通新增旁路。根全量99134仍活跃，已见第二项整页用例失败，待终态定位。
- SmartBid K1继续实施：同一content-node-hash模块补工序id与null根父合同，规范化与摘要私有实现共用；不新增DataView外读写。3项先红后绿，内容/工序16项、lint通过。原99134/node19752仍活跃（08:15启动），保留其2项失败并等待终态；工序新改动发生在该链启动后，旧ClassModel/typecheck/full结果不外推至最新源，待原链终态后统一刷新及复验。未提交/推送，保留共享工作流及new-row-input改动。
- SmartBid全量失败初步隔离：12789自然exit0，同样原15秒门限、单worker跑原2项失败，2文件2项通过/29跳过（测试9.76s、总27.15s），未改测试或超时。只说明当前未复现，资源竞争仍是假设；原99134保留运行至终态，完整错误待收。最新工序源码已启动正式生成→typecheck91282，未将旧生成结果当最新合同。
- SmartBid检查终态补证：99134自然exit1，根594文件592过2败、10231项10229过2败，两例均15秒超时，原日志保留；66289完整原2文件31项在原门限/单worker全部通过，未改测试。91282正式生成43.517s通过，typecheck exit2，Shared newRowFields导致ScenarioViewConfig穷举表和视图设计全属性样例未配齐；原责任任务仍实施中，本任务未抢改。hash-checkpoint JSON已记录原失败、隔离及最新源范围；不能把原verify/build或相关测试替代最新全量，未提交/推送。
- SmartBid编辑消费者接线：ContentTreeDraftEditor结构检查后、原DataView唯一写回前调用同一规范载荷校验，不保存或重算既有摘要。新增反例先红后绿，89010自然exit0，相关7文件66项与lint通过；非法数字/NFC重名/非JSON值/坏Unicode/环都不污染原编辑覆盖或查询行。仅命令链已证，标准组件直接编辑后的提交校验与真实资源保存重开仍待实施。共享newRowFields声明缺项仍存在，未用定向绿测宣称完整类型/门禁通过或抢改其范围；未提交。
- SmartBid标准组件→原生保存约束补齐：正式ClassModel85784生成35.941s通过后查DataTable目录、概要、setQuerySaveRule指南；新增规则工厂及共享内容载荷校验，不扩展spark-data/组件API，不设第二保存入口。挂载标准r-json直接编辑坏Unicode，经原DataSet保存拒绝且原owner派发0，修正后到达测试探针（该探针故意抛错，不是保存成功）；结构孤点、跨项目也首写前拒绝，编辑值与原查询保留。81039七文件67项、96503最新两文件11项通过，计数重叠；实际生产宿主/资源注册及保存版本、请求键、恢复/采用未验。定向lint/规则25687在途，完整类型/全量仍待共享声明收口；未提交。
- SmartBid资源与门禁接续：原生同spark_bid目录登记表Total1/原FactVersion、未登记物理表No Data，取消核查，无创建/保存。原默认主键实为id/32，元记录rowid不能替代；默认审计字段与业务作者/保存时点须分别策划。WorkingDraft规格明确平台保证缺失时本地编辑、远端待建，不以空表冒充版本保存。已留working-draft-resource-check JSON。25687 lint及1968文件规则扫描自然exit0；共享newRowFields两类型缺项现已补齐，已启动content-milestone快照检查链（正式生成/verify/build/root maxWorkers4/串行packages），当前无终态，不改门限/断言、不提交。
- SmartBid新增表实服闭环：发现autoColumns表单暴露超出原新增命令范围字段（functiondesc及其它元数据），两次预检拒绝均未派发（CDP窗口无截断且请求为空）；HMR后未派发77A草稿消失，不将其记未知写入。新反例先红，按同boundCreateFields生成标准r-text子组件、dbid只读，未扩白名单，3项定向及lint通过。已核RFormProps目录/概要及autoColumns指南，children沿SparkNodeProps继承查证。原生新草稿一次创建14320.17025 Code200，正式F00A6AB6FE193E124331B1946D70A8BB/bid_working_draft，冷重开14320.17914 Code200回读同身份，默认12字段已读。10业务字段/模型/视图/草稿并发和恢复待建，无业务行写入；白名单JSON与截图留证，不存权限凭据。
- 20787原门禁自然exit1：生成39.810s/typecheck通过，verify在共享新增输入范围5项lint失败（DataView两项、runtime-api shadow、query-context delete、ScenarioViewConfig可选链），build/root/packages未执行；没有宣称全绿或改原失败日志。表单新修需后续正式刷新与全量；完整两文件60548在途，未提交。
- 60548自然exit0，新增表单/表编排完整2文件122项通过，77.61s；实服一笔创建及同身份冷回读已留证。表单仍标准组件绑定原视图，完整门禁与WorkingDraft业务闭环未完成，未提交。
- SmartBid门禁局部收口：原5项lint仍在，按当前源最小修正unknown候选/保留readonly string[]类型、空串length、投影变量inputFields、Reflect.deleteProperty；保留原新增输入范围/授权/未知语义，不回滚或扩白名单。94475 lint通过；新行SDK13项、领域保存/内容8文件114项通过。SDK首个日志相对路径错误导致未执行，已以本仓绝对日志路径真正通过，未混算。新content-final完整快照链已启动（正式生成/verify/build/root4workers/串行packages），本任务冻结源码、仅资源配置，尚无终态不提交。
- 18300终态自然exit1：正式生成、typecheck/全仓lint/规则/文档及ClassModel4文件49项通过，verify在消费者合同派生台账过期停止；正式generate:lowcode-contracts已刷新611端点244消费者，不手改产物。快照确认view-design/lowcode-data-space-view-fields.ts及对应view-design测试2共享文件发生变化，不能沿用旧最终源。已实际启动content-closure新全链并纳入正式消费者合同生成（生成→合同→verify→build→root4workers→串行packages），本任务源码冻结。原生草稿表设计新字段未提交，HMR重置后无新增字段写入；原表F00A...保持，不重建、不重发未知原笔。
- 41824核实自然exit1：正式生成48.127s/消费者合同/完整verify/build5.99s通过，root原生日志Zone Allocation OOM且句柄报告node启动System.OutOfMemoryException；无完整root总计，packages与最终源快照未完成。另观测同仓PID26600/maxWorkers2全量于10:23:56启动且存活（i13-directory-root-bounded.log），不并跑第二套全量。后续若需本任务补跑，计划原生分片串行单worker并核文件全集，不缩断言/门限，尚未派发。现场编辑仍未提交就HMR重置，10业务字段未保存；已实启同构建静态preview72945/PID17804/127.0.0.1:5274，原代理沿用，正常账号登录及既有表目录可读，tab6保留，旧无draft dev tab5关闭。非新增业务Node服务，不改Java/不重发未知；独立content-closure-audit JSON留证。
- SmartBid草稿表十业务字段闭环：同表F00A...原生标准网格及DataSet一次保存31980.163 Code200（Added10/Changed0/Deleted0），字段捕获已脱敏保留。冷目录首遇31980.253 HTTP200 JSON标量“服务未找到”，非分页对象导致缺Count；该事件窗口截断，不作全集/缺席证明。只重试读后恢复；31980.258 Code200/Count22，十字段同ID/名/型/主键/可空/唯一标记，六字符串长度一致，四非长度类型DataLen0回空。业务行0，原12默认字段保留。实际数据查询31980.261被原守卫拒绝（无空间基线、IsVisible0），不改公开、不拼权限，下一步正式模型/场景绑定；服务端草稿版本/原结果/采用仍待建。新增capture/cold/query JSON及截图，原未知请求不重发。
- 同仓26600全量失败终态已核：597文件596过1败/10256项10255过1败，1535.56s，旧控件数量16/17断言与newRowFields有关；现源改逐属性断言仍需重验。verify-serial和packages-final exit均0，另有root-final/PID16264 maxWorkers4 verbose存活；最终root和源范围未核，不并跑、不报全绿、不提交。
