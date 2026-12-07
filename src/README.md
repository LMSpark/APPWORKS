# 应用源码目录索引

`src/` 是仓库根应用的前端源码目录，负责把各工作区包组装成实际运行的应用外壳。

## 主要分层

- `components/`：应用层组件和 UI 宿主组件。
- `views/`：页面级视图与平台页面入口。
- `services/`：跨域应用服务（项目切换、页面缓存、SSE、AI 轮次桥接、工作流设计、策划绑定）。
- `platform-adapters/`：平台会话和 wire 客户端，以及应用接入、企业目录、项目网关、页面交付、数据空间和资源适配。
- `services/tenant/`：本企业默认项目和登录落点。
- `layout/`：布局、导航和应用骨架。
- `registries/`：由 `config/` 投影出的页面与场景登记。
- `composables/`：应用层组合式逻辑。

依赖方向、新文件放哪和门禁规则以[代码归属地图](../docs/architecture/code-placement.md)为准。

## 边界原则

- 通用能力优先沉到 `packages/`，不要在这里复制一套基础设施。
- `src/` 负责“应用组装”和“平台页面宿主”，不是通用运行时核心。
- 当目录开始呈现明确业务域边界时，再建立独立业务域目录，避免提前保留空壳。

## 相关入口

- [main.ts](main.ts)
- [App.vue](App.vue)
- [components/README.md](components/README.md)
- [composables/README.md](composables/README.md)
- [../docs/architecture/code-placement.md](../docs/architecture/code-placement.md)
- [../config/README.md](../config/README.md)
- [layout/README.md](layout/README.md)
- [services/README.md](services/README.md)
- [views/README.md](views/README.md)
- [../packages/README.md](../packages/README.md)
