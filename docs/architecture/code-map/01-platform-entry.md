# 第 1 层 平台入口与执行域

这一层确定当前登录人、租户和应用执行域，把导航投影成路由，把浏览器请求送到外部 SPARK。它不保存业务行，也不从菜单标题授予数据权限。

## 代码落点

| 位置 | 做什么 |
|---|---|
| `src/main.ts` | 调用 `SparkApp.start`。注入场景装载、工具文件读取、导航回执、页面准备、导航加载和启动认证 |
| `packages/spark-app/src/app/start.ts` | `createApp` 创建 Vue 应用。`main.ts` 里的 `createApp` 只用于启动失败时的错误页 |
| `src/platform-adapters/application-access/application-scope.ts` | `resolveExecutionProjectId`：`/apps/{projectId}/` 取路径中的项目；`/platform` 取目录项目 `homepage`；其余路径没有执行项目 |
| `src/services/project/navigation/project-navigation-guard.ts` | `ProjectNavigationGuard`。`beforeEach` 走 `resolve`，`beforeResolve` 走 `commit` |
| `src/platform-adapters/lowcode-http.ts` | SPARK 请求客户端、认证目录执行域和会话 |
| `src/platform-adapters/application-access/lowcode-application-entry.ts` | 登记正式目录读取器，提交应用选择或回到企业目录 |
| `src/platform-adapters/application-access/lowcode-navigation.ts` | 装配应用运行导航，解析正式入口回执 |
| `src/services/tenant/enterprise-landing.ts` | 读取本企业默认应用，经过路由守卫进入应用首页 |
| `packages/spark-app/src/router/dynamic.ts` | 登记路由，并把发布回执、文件读取交给 `PageRuntimePool` |
| `packages/spark-app/src/navigation/useNavigation.ts` | 应用壳调用一次 `useNavigation`，经 provide 注入导航上下文。`useNav` 只消费。它做跳转、区域和动态路由刷新，不定义 DataSet |
| `src/registries/vue-page-registry.ts` | 把 `config/navigation/vue-pages.json` 绑到 Vite 组件加载器。范围是 `public`、`platform`、`enterprise`、`app`。`buildPreAuthNavTree` 给出登录前树，`buildComponentMap` 给出系统页组件，`hidden` 页不进菜单 |

物理路径是：浏览器 → 同源 `/api` 代理 → `lowcodeHttp` → 外部 SPARK。仓内没有后端。`lowcodeHttp` 超时 30 秒。

`/platform` 的目录执行域不是业务应用。路径解析会得到项目 id `homepage`，但没有选中应用时不补 `X-AppId`。`readLowcodeCatalogRuntimeRequestScope` 与已选应用互斥。另一个目录 DataSpace 客户端 `lowcodeCatalogDataSpace` 使用已认证 scope，选中应用时仍可调用。

`readRequestScope()` 的 token 带会话代次和应用代次。请求头是 `tenant-id`、`visit-tenant-id`、`x-FirstFolder` 和 `X-AppId`，不含用户 id。没有选中应用时抛 `SPARK_EXECUTION_SCOPE_REQUIRED`。

`LowcodeApi` 把同一个 `onScopeChange` 交给会话存储和应用存储，回调是 `dataSpace.runtime.invalidateQueryCache()`。会话在登录身份或企业变化、以及 `clear` 时触发。应用在 id、企业 id 或企业简称变化、以及 `clear` 时触发。同一次保存若这些字段没变，不清理缓存。

`LowcodeCatalogApi.getDatabaseCatalog` 经 `/api/DataOperation/GetBaseData` 读五张目录表，用 `x-FormKey` 绑定数据空间。`LowcodeDesignApi` 读取设计文件：`DownFile`、`content/text`、`v2/stat`、`lastModifiedTime`、`list`，删除走 `RemoveFile`。上传在 `lowcode-design-file-upload.ts`，不是数据空间设计 API。

生产代码引用 `backend-api-contracts` 时，只从 `common` 再导出 `SendCodeType`、`SendCodeScene`、`OrderType`、`WireFilterOperator`、`GroupFunType`。本轮全仓 grep 没有找到从 `backend-api-contracts` 的 `endpoints.ts` 导入的生产代码。

## 一次进入应用

启动时 `SparkApp.start` 先 `registerRoutes()`，再 `bootstrap`。这时 `isAuthenticated` 仍为假，第一次登记只提交登录前导航树。`main.ts` 在 `beforeMount` 里装上守卫之后，认证导航才在第一次跳转时提交。

`ApplicationNavigationGuard.resolve` 读目标路径的执行项目。没有执行项目就改去 `/apps/{已选应用或 homepage}`。已选应用或当前导航树的 `projectId` 和目标不一致时，`chooseProject` 再登记：

1. 目标是 `homepage` 时调用 `enterLowcodeApplicationCatalog`，否则调用 `activateLowcodeApplication` 读取正式目录和导航根。
2. `beforeCommit` 检查原导航意图、页面草稿和默认项目的目录状态。登录自动进入时，沿同一企业视图重读原行的默认项目。回读结束后，平台再次验证原意图才提交应用会话。
3. `registerProject` 先确认页面可释放，再 `resetSystemPageInstances`、`disposePageRuntimes`，然后 `dynamic.refreshRoutes`。
4. 失败时恢复来源项目，否则落到 `/apps/homepage/app-list`。

`readLowcodeRuntimeNavigation` 不直接读授权 wire。它打开一次 `NativePageRuntimeSession`（`pageId` 为 `lowcode-runtime-navigation`），用正式目录场景的 `savedProjectNodes` 读已保存蓝图，每次等待前后都核对执行 scope。读完释放这次会话。

若根节点是模块、导航地址为空，且其余记录都不在导航中显示，则直接返回空的业务子树，不读授权。否则按记录 id 读授权 DataView。

`assembleLowcodeRuntimeNavigation` 只保留 `publishInMenu` 且授权表里有同一 `nodeId` 的记录。父节点不在候选集里的记录升到顶层。`applicationNavigation` 再附上系统设计项。落地页优先第一个业务页，否则第一个设计项。`cfg:` 目标变成 `/__page/{nodeId}`，并带上 `tool: { projectId, pageId }`。

`commitNavigation` 同时登记四样东西：`/apps/:projectId` 下的应用树、`/__tool/:pageId` 的程序化工具路由、身份伴随页、以及 `/platform` 下由会话是否存在决定的平台树。然后替换系统页 owner，并调用 `runtimePool.acceptApplicationNavigation`。任一步失败则整次回滚。应用树的 `projectId` 必须和当前选择一致。

`dynamic.ts` 里，配置页没有 `tool` 时用 `InvalidSystemPage` 组件，路由类型是 `invalid-config-page`。系统页不在组件表里时，类型才是 `invalid-system-page`。

## 发布回执

生产宿主向页面运行池注入 `resolveLowcodePageNavigationReceipt`，由它装配获准的配置页发布证明。运行池按 `nodeId` 核回执调用身份，缺少该身份时抛 `PAGE_NAVIGATION_RECEIPT_IDENTITY_CONFLICT`。`spark-app` 的通用发布扩展点服务于单独提供发布解析器的宿主。

回执按这个顺序核：会话存在且当前应用等于 `projectId`；蓝图记录存在、已发布到菜单、节点已授权；`cfg:` 目标与授权目标和 `pageId` 一致；蓝图场景等于调用的主场景；`VersionId` 能解析；按版本读 manifest；三份工具文件的 SHA-256 与 manifest 一致。状态是 `AUTH_MISSING`、`IDENTITY_CONFLICT`、`BLUEPRINT_ONLY`、`SCENARIO_MISSING`、`MANIFEST_MISSING` 或 `READY`。

`readLowcodePageFiles` 临时装载目录场景 DataSet。同一批必须属于同一个应用、工具和版本，文件名不能重复，读完 `destroy`。

导航授权的对外读取是 `readNavigationAuthorizationDataView`。`lowcodeNavigationAuthorization` 只被这个资源包装使用，不是第二条独立的页面读法。

AjaxResult 的解包不只有 `LowcodeClient` 和 `flow-http.ts`。导航授权 wire 和蓝图文档导出直接调用 `requestAjaxResult`。设计文件 API 和上传客户端另外按 AjaxResult 形状手写判断。

## 交给第 2 层

`projectId`、导航节点 `nodeId`、工具 `pageId`、当前 scope token，以及发布页的导航回执。第 2 层「应用设计」用这些身份打开蓝图和场景。
