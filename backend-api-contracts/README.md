# lowcode-jdk17 后端 API 契约

本目录根据 `E:\lowcode-jdk17` 的 Controller、请求 DTO、枚举和 Jackson
字段定义整理，为 SPARK Data owner adapter、宿主 `src/platform-adapters` 及剩余迁移消费者提供 TypeScript
出入参参考。源码合同不证明当前部署已支持该能力或授权本次调用；实际查询、提交与结果仍须分别验证。
`backend-api-contracts` 是 wire 与 endpoint 事实源，不是可运行客户端，也不承载业务权限或 query/save owner。

建议先用只读的 `E:\lowcode-jdk17\docs\API与Swagger\后端全景\后端全景.html` 和同目录接口目录按业务动作定位服务域，再核 Controller、DTO、实际处理与本仓适配。相同方法和路径可落到不同服务。例如 `POST /api/ai/turns` 有多个静态映射，必须核当前网关与实际受理方，不能按第一项匹配，也不能拿另一服务的任务号查证。

## 文件

| 文件 | 说明 |
| --- | --- |
| `common.ts` | 后端公共请求体、响应包、枚举、流程、数据查询、文件和 Excel DTO。 |
| `endpoints.ts` | 已建模的类型化接口子集，按条目核参数名、位置、类型、必填性及响应类型。 |
| `api-metadata.json` | 已建模的控制器索引、序列化规则和契约入口。`baseApplication` 相对本仓根目录，契约文件相对本目录。 |
| `index.ts` | 统一导出。 |
| [lowcode-endpoint-ledger.json](lowcode-endpoint-ledger.json) | 参考控制器的请求方法、路径、处理方法和出处。 |
| [appworks-consumer-ledger.json](appworks-consumer-ledger.json) | 主项目、包、测试与工具中的静态路径引用及分派位置。 |

## 怎样核对一条调用

类型化条目、控制器映射、消费端路径表达式分别计数。先用 `pnpm run verify:lowcode-contracts` 静态核对两份登记。确需刷新时，在已授权范围内用 `pnpm run generate:lowcode-contracts` 从参考控制器及前端源码生成两份登记，再验证。该检查不证明类型表已涵盖所有端点。消费者登记第 2 版沿用原数组，一条记录表示源码中一处路径表达式。按 `sourceFile` 与 `sourceLine` 定位，再回查实际的 DataView、适配器、HTTP 方法和服务实现。

- 只扫描 `src`、`packages`、`scripts`、`tools` 的 JS、TS 及 Vue 脚本，排除声明文件。`scope` 先区分 `test`，再按目录区分 `app-composition`、`package` 和 `tooling`。`productionConsumerCount` 只统计前端主项目和包的非测试引用，包含声明及默认配置。根目录的测试集不在此扫描范围内。
- 只提取以 `/api/` 开头的字符串和模板，去掉查询串和片段。模板插值保留为 `{dynamic}`。私有实例方法以单个枚举形参占据完整路径段时，`dispatches` 可列出同类中实际出现的 `this` 调用常量及行号。未展开的参数、拼接、间接调用和其他前缀仍须查源码。
- `pathCandidateCount` 按大小写和整段占位符比较产品引用与所有映射。遇到同一请求对象中能确定的字面量 `method`，另列 `methodCandidateCount`。子项沿用模板的请求方法。多候选保留原数，不默认选第一个。零候选时还需查看分派、共用查询和请求参数。
- `directUnmatchedCount` 沿用全部范围忽略大小写的字面路径比较，包含测试。它不能用于计算缺失接口数。路径匹配也无法证明部署、当前用户授权、原次回执或独立回读。

同一处理方法显式声明多个 `RequestMethod` 时，静态登记按方法逐一列出。`ANY` 表示未从映射中解析出方法，仍须核对原声明。例如 `/api/Table/SyncMetaData/{db}/{table}` 的类型表和[实际适配器](../src/platform-adapters/resources/database/dataset-extensions.ts#L551)采用 POST。旧客户端兼容 GET。两种方法都会更新元数据并清理缓存，均不得用于只读验证。按[登记回归](../tests/scripts/lowcode-endpoints.test.ts)核对两个方法及消费者候选数。

### 运行结果与签收

从实际入口沿 DataTable 契约、DataView、owner 和传输层核方法、执行域、授权结果及派发次数。接口无同名条目时先查通用操作、模型绑定和动态分派。空查询先区分不可见、未读全和确实无记录。按[三阶段证据](../docs/architecture/appworks-project-planning/project-governance-regression.md#5-实施后三阶段证据)分别记录工程、正式服务、业务接收。获准的只读查证不授权触发真实写入。

## 参数位置

| location | 含义 |
| --- | --- |
| `path` | URL 路径占位符，例如 `{dbId}` |
| `query` | URL 查询参数 |
| `header` | HTTP Header |
| `body` | JSON 或原始字节请求体 |
| `form` | 表单字段，包括 multipart 附加字段 |
| `file` | multipart 文件字段 |

## 必须保留的后端原始字段

- 通用响应不是常见小写字段，而是 `Code`、`Message`、`Result`、`Type`、`Extras`、`Time`。
- `FlowBackInput` 请求字段为 `flowObjId`。
- `SyncDataRequest` 使用 `source_db`、`source_table`、`target_db`、`target_table`。
- `CodeNodesList` 请求字段为 `codeNodesList`。
- `TableInput`、`TableParam`、`FieldParam` 中同时存在大写开头字段和小写字段，调用时不可自行统一大小写。

## 返回值说明

后端 Controller 没有为大量业务结果声明更细的泛型，因此这些接口标为
`AjaxResult<unknown>`。这表示响应外壳已确定，但 `Result` 的运行时结构由
具体数据、流程或 QYAPI 配置决定。对 JSON 业务信封，只有数字 `Code` 是公共类型的必填字段。按具体操作核验 `Type`、`Result` 等实际字段，再区分受理、拒绝、部分成功、未知与回读失败。不能从 HTTP 200 或当前值相同推定本次写入成功。失联后只核原操作，不自动重发。文件下载、Excel 导出使用二进制响应；
SSE 连接使用 `text/event-stream`；文件鉴权仅返回 HTTP 200 或 403。

接口注册表可以直接用于文档生成、请求构造器或 Mock：

```ts
import { backendApiEndpoints } from "./backend-api-contracts";

const endpoint = backendApiEndpoints.find(
  (item) => item.id === "table.syncData",
);
```

## 控制器索引

下表对应已整理的类型目录。更广的静态映射见 [Controller 登记](lowcode-endpoint-ledger.json)，运行时路由和本人授权另核。

| 控制器 | basePath | 用途 |
| --- | --- | --- |
| CodeController | `/api/Codeing/` | 代码设计与代码生成 |
| LoginController | `/api/LoginAuthority/` | 注册、登录、令牌、组织与会话 |
| MessageController | `/api/message/` | 消息、离线消息与验证码 |
| DataInterfaceController | `/api/dataInterface/` | QYAPI 调用、通用数据接口与语音识别 |
| BasicFunController | `/api/DataOperation` | 通用表查询、聚合、取值与批量 CRUD |
| FlowController | `/api/Flow` | 流程运行、提交、撤回、退回与执行人 |
| FormDesignController | `/api/FormDesign/` | 导航菜单与权限菜单 |
| WorkflowController | `/api/Workflow/` | 工作流执行与测试 |
| DbInfoController | `/api/Db/` | 数据库服务器和数据库注册 |
| TableFieldController | `/api/Table/` | 表元数据、数据同步与字段迁移 |
| ViewController | `/api/View` | 数据库视图注册 |
| ViewDataController | `/api/ViewData/` | 视图定义和视图数据 |
| JsonDataController | `/api/JsonData/` | JSON 数据增删改查和结构转换 |
| UserController | `/api/User/` | 验证码场景与用户名检查 |
| FileController | `/api/File` | 文件、流程设计和系统数据初始化 |
| SheetDataController | `/api/File/` | Excel 导入导出 |
| SseController | `/api/sse` | SSE 连接、统计与踢出 |
| Sm2Controller | `/api/sm2` | SM2 临时公钥协商 |
