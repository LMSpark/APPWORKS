状态：implementing

# 审批流程设计的表格选择沿原查询身份

审批设计节点表和连线表使用同一 PageRuntime 的不同正式 DataView。现行两个面板各自从事件行读取 `rowid` 或 `ROWID`。相同值的复制行也会触发图选择，即使该行已经退出当前查询结果。选择变化继续更新节点权限面板或删除目标。

按持续实施与隔离验证的授权，范围限两个表格事件与共同高亮逻辑。现有流程、表格、图、节点权限和保存 owner 继续经原正式视图。

| 文件 | 改动 |
| --- | --- |
| `src/views/features/workflow/flow-model/design/ui/use-flow-design-view-highlight.ts` | 复用当前运行实例解析绑定视图。表格行可以由 Vue 代理包装，解析原对象后核其属于本次查询、正式主键可读，再向图返回 DataView 的身份。保持图到表格的高亮同步。 |
| `src/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-panel.vue` | 统一当前行切换与行点击的入口，用共同逻辑取得活动节点键，删除本页的列名猜测。 |
| `src/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue` | 同样通过原连线视图选择正式键，保留当前图与表格联动。 |
| `tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts` | 加入实际两个面板、标准表格和正式 DataView 挂载。原行与原行 Vue 代理正确选择。同键复制对象、刷新前旧对象均不选择。刷新后本次行可重新选择。 |

接入前核主仓状态、原文件指纹与类型基线，避免改到运行中的固定版本。通过实际页面、图编辑和设计保存的联合隔离回归。ClassModel 按正式生成器更新，根工程门禁及固定全量测试留证。部署验收仍核实际流程模型、原节点或连线键、当次操作许可及后续正式调用。

已取得当前实现的反例。候选使用两个实际面板，9 项设计页隔离用例通过。Vue 与 TypeScript 目标检查和四个文件 ESLint 通过。2026-11-26 按明确指纹接入主仓，联合回归继续进行。 [第 16 包实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#workflow-design-row-identity-20261126)

接入后以主仓正式生成器更新 ClassModel，并检查三份源码分片。审批设计、办理、详情、逻辑视图、字典和触发选择共 20 个现行套件、218 项通过，用时 31.21 秒。固定版根 `verify` 和全量 772 文件、12,572 项通过，109 份工程输入指纹一致，提交 `212f8bff6`。业务现场核验仍随第 16 包完成。

## 补充 画布操作同步到当前正式节点

实际流程设计页使用原节点 DataView 驱动画布。原拖拽和连线名单只跟踪首次解析的视图引用，DataView 节点草稿新增后，两个名单仍只有原节点。真实页面挂载的新增动作可复现，新增一行和页面脏状态均已成功，画布仍无法操作新增节点。

- `src/views/features/workflow/flow-model/design/ui/flow-design-page.vue` 复用当前宿主已订阅的 DataView 变化，随节点增删、撤销和刷新重新读取同次视图。取当前节点正式可读的主键，和标准画布的原身份一致。原布局暂存、连线命令与保存合同继续沿当前 owner。
- `tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts` 在已有实际新增和取消用例验证两个画布输入。新增后包含新节点，取消后恢复到原节点。隔离候选 9 项通过，改前新增后名单断言失败。主仓接入后复测实际工作区、图层、部门与节点权限消费者，并核 ClassModel 和根验收。

主仓已接入。工作台、流程设计挂载、设计保存和发布读取共 4 文件、113 项通过。其余画布、交付、正式定义装配及节点权属 9 文件、158 项通过。四个目标 ESLint 和差异检查通过，按正式生成器更新分片。隔离 Vite 生产构建包含相应审批设计和发布工作台入口，ClassModel manifest SHA256 与源一致。

## 补充 节点授权随当前选择切换

在实际流程模型目录打开设计。从节点 A 切到 B 时，功能标签候选等待期间旧授权行仍显示。设计宿主统一处理节点、连线和图选择变更，先核原授权视图是否可替换，再撤下旧绑定，等当前选择的授权结果就绪后发布。候选等待后、写入查询上下文前再次校验视图可替换及本次选择代次。现有草稿或待核验结果留在原节点。新增草稿节点不会立即请求正式授权。

生产范围限设计宿主和节点授权适配器，测试沿现有父目录挂载及授权视图。回归覆盖等待、A 到 B 再回 A 后释放最旧结果、保留草稿及新增节点。接入主仓后与设计保存及工具消费者共同回归，实服按第 16 包核节点授权及下游办理。

补充原节点读取证明。在实际父目录，选中节点等待授权候选时，节点视图重读并删除原行或替换为同键新行，旧选择也应失效。设计宿主从原节点 DataView 捕获正式原行及键的读取证明，与现有选择代次一起传给授权适配器，候选返回后、正式授权派发及面板接纳前复核。回归两条已复现的旧节点零读取、零写入，随后实际选择可读新节点应正常显示自己的授权。保留待保存草稿及新增节点的原边界。 [现行隔离反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw08-workflow-node-read-proof-20261128)

同一草稿切换守卫须同步回复真实画布事件。候选保持原 DataView 授权草稿和原选择，拒绝时经既有 GraphSelection `control.cancel` 阻止标准图移动节点表的当前行。沿现有目录挂载用真实节点点击核图、表、草稿和读写计数。宿主和原回归文件范围与原节点读取批次相同。 [统一台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw08-workflow-node-read-proof-20261128)

## 2026-12-06 节点授权面板和保存持续核对原节点

- 从流程模型目录打开设计，节点授权沿当前 PageRuntime 的原节点 DataView 捕获可读主键和流程号。节点重读、切换或原视图释放会撤下旧面板。授权表格复用标准 DataView 状态，在草稿变化后更新保存按钮。
- 面板保存和整页保存都经 FunctionNodeAuth 对应 DataTable 的首次保存约束。正式 owner 在请求交给传输前复核同一节点证明。失效时零派发、保留草稿，仍可显式取消。已经派发的原回执和查询继续按原批次核验，无需重选节点，也不会重复提交。
- 目录挂载的四个对照在改前有三项失败，分别是同键刷新仍显示旧授权、面板按钮滞留禁用、整页保存准备期间移除节点仍派发。原回执丢失后的核验对照改前通过。定版 16 项定向通过，合并 13 套 234 项在 34.92 秒内通过。SPARK Data 67 套 1662 项、工程门禁、ClassModel 生成、前端构建以及归档文档和布局检查通过。 [改前](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/baseline-node-auth-red.log) · [定向](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/candidate-node-auth-smoke.log) · [合并](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/candidate-integrated-smoke.log) · [SPARK Data](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/candidate-data-package.log) · [工程](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/candidate-verify.log)
- 领码科技以 wangtao 从元数据管理的实际授权导航冷开流程模型。候选前端打开真实设计工具，使用本地模型行、图文件和节点授权样本，在画布选中节点后显示对应授权。实服查询限会话、菜单和结构元数据。正式节点授权写入、原回执和办理消费待获准样本。 [浏览器证据](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/node-auth-design-browser-20261206054204221.json)
- 远端 main 提交 268aca964724e7a90b1ea8cd1078e0021946dad8 已独立回读，14 个源码和测试路径及 13 个生成路径与定版一致。 [远端记录](../artifacts/.responsibility-layout-implementation/aw08-node-authorization-submit-release/remote-delivery.json)
