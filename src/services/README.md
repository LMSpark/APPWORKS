# 前端服务目录索引

`src/services/` 存放根应用层的前端服务与协议适配，负责把认证、路由、HTTP、页面缓存和 SSE 事件等能力组织成可调用接口。

## 当前内容特征

- 请求与路径：HTTP 封装、API 路径拼装、租户路径工具。
- 平台级能力：项目切换、页面缓存、SSE 事件订阅、AI 轮次桥接、工作流设计、策划绑定。
## 放置原则

- 应用层跨域集成逻辑放这里；不导入 `views`（`verify:placement` 检查），可以导入 `platform-adapters`。
- 纯基础工具优先沉到 `packages/spark-utils/`。
- 只属于单一业务域的服务放对应页面域目录，例如 smart-bid 领域逻辑在 `views/features/application/smart-bid/domain`；`src/services/smart-bid` 已退役，门禁禁止重建。
- 归属与依赖方向见[代码归属地图](../../docs/architecture/code-placement.md)。

## 相关目录

- [../components/README.md](../components/README.md)
- [../views/README.md](../views/README.md)
- [../../packages/spark-utils/README.md](../../packages/spark-utils/README.md)
