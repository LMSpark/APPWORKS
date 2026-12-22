# lowcode-jdk17 后端 API 契约

本目录根据 `E:\lowcode-jdk17` 的 Controller、请求 DTO、枚举和 Jackson
字段定义整理，为 SPARK Data owner adapter、宿主 `src/platform-adapters` 及剩余迁移消费者提供 TypeScript
出入参参考。源码合同不证明当前部署已支持该能力或授权本次调用；实际查询、提交与结果仍须分别验证。
`backend-api-contracts` 是 wire 与 endpoint 事实源，不是可运行客户端，也不承载业务权限或 query/save owner。

## 文件

| 文件 | 说明 |
| --- | --- |
| `common.ts` | 后端公共请求体、响应包、枚举、流程、数据查询、文件和 Excel DTO。 |
| `endpoints.ts` | 完整接口注册表；每个参数都标明名称、位置、类型、必填性和含义。 |
| `api-metadata.json` | 机器可读的控制器索引、序列化规则和契约入口。 |
| `index.ts` | 统一导出。 |
| [lowcode-endpoint-ledger.json](lowcode-endpoint-ledger.json) | 参考控制器的请求方法、路径、处理方法和出处。 |
| [appworks-consumer-ledger.json](appworks-consumer-ledger.json) | 主项目、包、测试与工具中的静态路径引用及分派位置。 |

## 怎样核对一条调用

用 `pnpm run generate:lowcode-contracts` 从同一参考源码重新生成两份登记，`pnpm run verify:lowcode-contracts` 检查是否一致。消费者登记第 2 版沿用原数组，一条记录表示源码中一处路径表达式。按 `sourceFile` 与 `sourceLine` 定位，再回查实际的 DataView、适配器、HTTP 方法和服务实现。

- 只扫描 `src`、`packages`、`scripts`、`tools` 的 JS、TS 及 Vue 脚本，排除声明文件。`scope` 先区分 `test`，再按目录区分 `app-composition`、`package` 和 `tooling`。`productionConsumerCount` 只统计前端主项目和包的非测试引用，包含声明及默认配置。根目录的测试集不在此扫描范围内。
- 只提取以 `/api/` 开头的字符串和模板，去掉查询串和片段。模板插值保留为 `{dynamic}`。私有实例方法以单个枚举形参占据完整路径段时，`dispatches` 可列出同类中实际出现的 `this` 调用常量及行号。未展开的参数、拼接、间接调用和其他前缀仍须查源码。
- `pathCandidateCount` 按大小写和整段占位符比较产品引用与所有映射。遇到同一请求对象中能确定的字面量 `method`，另列 `methodCandidateCount`。子项沿用模板的请求方法。多候选保留原数，不默认选第一个。零候选时还需查看分派、共用查询和请求参数。
- `directUnmatchedCount` 沿用全部范围忽略大小写的字面路径比较，包含测试。它不能用于计算缺失接口数。路径匹配也无法证明部署、当前用户授权、原次回执或独立回读。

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
具体数据、流程或 QYAPI 配置决定。文件下载、Excel 导出使用二进制响应；
SSE 连接使用 `text/event-stream`；文件鉴权仅返回 HTTP 200 或 403。

接口注册表可以直接用于文档生成、请求构造器或 Mock：

```ts
import { backendApiEndpoints } from "./backend-api-contracts";

const endpoint = backendApiEndpoints.find(
  (item) => item.id === "table.syncData",
);
```

## 控制器索引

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
