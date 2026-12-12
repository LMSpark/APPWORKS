# 静态资源目录索引

`public/` 存放需要以静态文件方式直接暴露给前端的资源，不经过应用源码编译流程。

## 当前内容

- `favicon.*`：站点图标。
- `config/`：静态配置资源与默认配置文件。

## 结构约束

- 页面配置运行时只从 lowcode-jdk17 API 读取；`backend-api-contracts/characterization-fixtures/` 仅保存旧行为差分样本，不是运行时回退源。
- 浏览器按清单 URL 获取 ClassModel 元数据。默认由 Vite 将生成的 JSON 发布到 `/dts-class-model/`，指定 `VITE_CLASS_MODEL_MANIFEST_URL` 时由对应站点提供清单和分片。`public/` 不保存副本。
- 只放静态资源，不放运行时业务代码。
- 如果某个资源需要参与类型检查、打包或模块引用，应优先放进 `src/`。

## 相关文档

- [../docs/guides/CONFIG_SYSTEM.md](../docs/guides/CONFIG_SYSTEM.md)
- [../src/platform-adapters/api/index.ts](../src/platform-adapters/api/index.ts)
