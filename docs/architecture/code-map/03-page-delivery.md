# 第 3 层 页面交付

这一层覆盖检查点 3「发布与页面调用」和检查点 5「组件与业务交互」。一次调用一个 `PageRuntime`。它装载工具三文件和场景，把标准组件绑到本次 DataView，把声明式动作派回这次调用。实例释放后，脚本、样式、订阅和迟到结果都停在本实例。

## 代码落点

| 位置 | 做什么 |
|---|---|
| `packages/spark-project-model/src/page/runtime-page.ts` | `PageRuntime`。`instanceId` 缺省时为 `crypto.randomUUID()`，调用方可传入 `options.instanceId`。`resolveView` 再调用 `resolveDataViewKey` |
| `packages/spark-app/src/router/page-runtime-pool.ts` | 配置页的 `getPageRuntime`。构造实例，不在这里执行 `load()` |
| `packages/spark-component/src/page/renderer/SparkPageRenderer.vue` | `loadConfig` 调用 `runtime.load()` 和 `materialize()` |
| `packages/spark-app/src/router/native-page-runtime-session.ts` | 原生系统页会话。不经过 `PageRuntimePool` |
| `src/views/features/shared/runtime/use-feature-page-runtime.ts` | 原生页获取会话并自己 `refresh` |
| `packages/spark-app/src/navigation/useTabPages.ts` | 工具实例的标签 id 用 `instanceId`。关闭标签调用 `closePageRuntime` 或 `closeSystemPageInstance`。未保存编辑由 `SparkPageRenderer.loadConfig` 在换到其他运行实例或重载前以 `PAGE_RUNTIME_DIRTY` 拒绝 |
| `packages/spark-data/src/core/data-view-key.ts` | 绑定键 `scenarioId@modelName@viewId` |

`SparkPageRenderer` 按 `instanceId` 隔离样式。配置页和原生页最终都调用 `loadLowcodeRuntimeScenario`，但装载步骤不同。

## 配置页

`getPageRuntime` 只处理 `config-page`。缺 `pageId` 或 `projectId`，或路径项目与工具项目不一致，直接抛错。

实例键是：`published` 或 `design`、`projectId`、`nodeId`、`pageId`、蓝图场景、排序后的 query、hash。同键且未销毁则复用。只有发布实例，或带了 `preparePageCall` 的实例，复用时才会 `assertCurrent`。设计页且没有页面准备函数时，这个检查是空的。

发布运行的 `resolveSource` 走 `resolveLowcodePageNavigationReceipt`。回执不是 `READY`、缺文件 proof、缺 manifest 或 `publicationRef` 都抛错。授权入口与发布指针通过后，同一个目录场景 DataSet 的 ProjectToolFile 版本视图先读清单，再读取对应的规则、脚本和样式，完成或失败均释放该 DataSet。设计运行不读发布清单，`sourceRevision` 用 `working:` 加上项目、页面、`instanceId` 和 generation。

`loadTool` 核对 manifest 的 `pageId`、场景集合和文件数。v1 使用随清单固定的 pagedata 全文。v2 使用 Dataset proof 核正式工作 Plan。v3 使用清单中的固定 Plan 原文及证明。每份清单按其格式核摘要，Dataset proof 与 pagedata proof 互斥。文件文本来自 READY 回执或对应受注入读取器，并按正式 SHA-256 核对。

`loadScenario` 把 proof 交给注入的装载器。发布实例在返回前 `bindFormalQueryGuard`，检查 generation、导航节点、宿主准备、回执和 publication。装载失败则 `dataSet.destroy()`。

`acceptApplicationNavigation` 不把新导航树存进实例。发布实例只在投影对不上已登记节点时，把 `publishedBindingInvalidated` 设为 true。之后的检查仍从 `readApplicationNavTree` 或 `readNavTree` 读当前树。路由或节点变了抛 `PAGE_RUNTIME_STALE`。

池只构造 `PageRuntime`。真正装载从 `SparkPageRenderer.loadConfig` 开始：

1. `runtime.load()`：增加 generation，解析来源，装工具，并行装非延迟场景，核对 DataSet 与 `scenarioId` 唯一，把场景入参写入 `queryContext`，再 `bindPeerDataSets`。
2. `materialize()`：克隆 `rule.json`，用 `mainScenarioId` 展开 `modelName@viewId`。绑定的视图缺失就抛错。
3. 提供 `PAGE_RUNTIME`，编译 `script.js`，订阅 `onAnyViewChange`。`requestCompleted` 转到 `view.onRequestComplete`。
4. 等待 `__init__`。`autoLoad` 为真时 `triggerAutoLoad` 和 `initAutoSelection`。

配置页的调用身份检查由实例池（`page-runtime-pool.ts`）的 `assertCurrent` 和发布实例的 `bindFormalQueryGuard` 承担。原生页不走池，见下一节。

## 原生系统页

`useFeaturePageRuntime` 用 `NativePageRuntimeSession.acquire`，再 `current.load()`。来源是 `design` 或工作区 Dataset Plan。这里不调用 `bindFormalQueryGuard`。它自己刷新主视图以及选项模型和选项视图，初始读取完成之后才 `sparkProvide(PAGE_RUNTIME)`。`independentInitialReads` 为真时，提供时机不同。

## 组件绑定

组件不直接调用 `resolveDataViewKey`。容器 `useContainerDataSource`、字段 `useActiveFieldRow`、以及展示、字段选项、筛选列、记录编辑、JSON 选择、AI 数据入口、`action-executor`、`buildPageContext` 都调用 `PageRuntime.resolveView`。`resolveView` 再交给 `resolveDataViewKey`。

`resolveDataViewKey` 在缺少 DataSet、键非法或 scope 不符时返回空。同场景 `modelName` 重复时，`resolveBindingTable` 抛错。未声明场景、缺少 `mainScenarioId` 在 `resolveView` 抛错。容器和字段在没有 `PAGE_RUNTIME` 时抛错。动作助手在 `resolveView` 得到空时返回空的数据能力，不把整次动作抛掉。不退回第一个视图。`#` 前缀只兼容读取。

列来自 `DataView.columns`。字段权限走 `useFieldPermission` → `DataView.fieldAccess`。按钮经 `runActionDescriptor` 执行 `action` 和 `then`。`refresh` 调 `view.requestRefresh`。保存调 `DataSet.saveChanges`。

DataView 不是 Vue 响应式对象。容器用 `useDataViewEventBridge` 加版本号。字段组件另外 `view.events.on/off`。

`useFieldOptions` 先看字段级联是否已有选项定义。有级联定义就用级联视图；视图缺失，或组件上的选项键、成员、值字段和级联定义冲突，直接抛错，不回落静态选项。没有级联、也没有 `optionDataViewKey` 时，才回落 `props.options`。设了 `optionDataViewKey` 但运行时或视图缺失时同样抛错，不回落。`column-auto-field.ts` 只在列类型是 `enum` 且 `enumOptions` 非空时，把它们写入 `r-select` 的 `props.options`；空的 enum 落到只读 `r-text`。这条静态候选列表不读 `fieldAccess`。绑定字段的值由 `useOptionField` 再交给 `useFieldPermission`。

容器绑定失败在取视图时直接抛错。生产容器不调用 `diagnoseDataViewKey`。

## 交给第 4 层

本次调用的 `instanceId`、已解析的 `scenarioId@modelName@viewId`，以及发布配置页上的 `formalQueryGuard`。原生页没有这道守卫。组件不自己创建 DataSet，不自己发 HTTP。
