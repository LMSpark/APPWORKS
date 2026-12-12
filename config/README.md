# SPARK AppWorks 配置目录

`config/` 是手写配置的 canonical source。配置只表达系统行为声明，不承载执行逻辑。

## 分层规则

- `config/`：源码仓库级配置，供构建工具、运行时 adapter、AI 工具和校验器读取。
- `public/config/`：部署期/租户运行配置，由浏览器启动时加载，可被环境覆盖。
- `src/registries/`：把 JSON 配置绑定到代码资源，如 Vue 组件动态 import。
- `src/services/`：业务服务和生成产物消费者，不放手写配置源。
- `packages/`：通用 loader、validator、协议解析能力，不放根应用私有配置数据。

## 当前配置

- `navigation/vue-pages.json`：Vue 系统页注册（路径、组件、`scope` 平台/企业/应用层级、分组与顺序），作为路由组件、平台与企业菜单（`src/platform-adapters/application-access/system-navigation.ts` 投影）和设计器页面选项的配置源。
- `pages/system-scenarios.json` 按系统和公开两组登记名称、场景身份和 `pagedata.json` 路径。名称类型、开发宿主与运行时解析都读取这份登记。登记正文由 SPARK Data 的文件 DataView 读取，开发态可保存，构建态只读。未登记场景按自身正式来源读取。
- `schemas/*.schema.json`：配置协议的 JSON Schema。

用户应用的目录记录、导航与业务页面由其正式 lowcode 来源提供；应用末尾的“应用设计”分组与平台、企业菜单由系统页注册投影，页面数据权限仍由各页正式查询结果决定。页面配置样本只作为迁移与差分证据保存在 `backend-api-contracts/characterization-fixtures/pages-config/`，样本清单见同目录 `manifest.json`，并由 `pnpm run verify:pages-config` 校验。

## 格式约定

- 纯声明数据使用 JSON，并通过 `protocol` + `schemaVersion` 标识协议。
- 需要 import、函数、组件绑定或派生 helper 的逻辑放在 `src/registries/` 或 loader 中。
- generated JSON/TS 不放在本目录；生成物应靠近消费方或进入专门的 generated 目录。
