# Contributing to SPARK AppWorks

感谢你的贡献！本文件包含提交流程、代码质量要求和提交信息规范的快速说明。

## 开发准备

按[根规约](AGENTS.md)在指定主仓和分支工作。Node 与 pnpm 版本取自 [package.json](package.json) 的 `engines` 与 `packageManager`。修改前检查分支、暂存与未提交内容，不覆盖其他任务。在无监听的工作令中，不启动开发、预览、代理或模拟服务。

## 质量检查（必须通过）

代码及结构性配置按[根规约的工程门禁](AGENTS.md#9-代码门禁与验证命令)验证，实际脚本以根及所属包清单为准。

- 类型检查：`pnpm run typecheck`
- 静态检查（ESLint）：`pnpm run lint`
- 每批做定向与受影响消费者验证。定版执行 `pnpm run verify` 及一次 `pnpm run test:run`。`verify` 含类型、Lint 和规则检查，不含根全量。`test:all` 包含根全量与独立包测试，同一候选不要重复跑根全量。
- 纯文档修改核 `pnpm run verify:docs`、相关静态核验和差异。记录实际运行结果，未运行的业务测试不列通过。

## 提交信息规范（Conventional Commits）

本仓库约定使用 Conventional Commits 格式。

格式：
```
<type>(<scope>): <short description>

<body> (可选)

<footer> (可选)
```

- 常用 `type`：`feat`, `fix`, `chore`, `docs`, `refactor`, `perf`, `test`, `style`, `ci`, `build`, `revert`
- 允许的 `scope`（仓库约定）：
  - `deps`, `docs`, `scripts`, `spark-data`, `spark-app`, `spark-ai`, `spark-component`, `spark-utils`, `spark-project-model`

示例：
```
feat(spark-data): add createDataView factory

- add factory wrapper for DataView
- update API docs and tests
```

## 提交与三端交付

提交、推送须有对应的明确授权。只暂存已验证且归本任务的内容。按[主仓交付要求](AGENTS.md#3-工作区与-git-安全)从本地 `main` 固定同一完整提交，在可安全快进时更新以下引用。

| 远端 | 正式分支 | 独立回读 |
| --- | --- | --- |
| origin | main | `git ls-remote origin refs/heads/main` |
| gitlab | 1031 | `git ls-remote gitlab refs/heads/1031` |
| github | master | `git ls-remote github refs/heads/master` |

三端完整哈希均等于本次本地提交才确认代码交付。中断后先查已成功的步骤，仅补缺失端。分叉、回读失败或无法隔离无关改动时保留现场，不强推、不改写历史。建分支或创建 PR 按用户另行要求执行。

## 其他约定

- 核验构建与发布产物时按根脚本执行 `pnpm run build`、`pnpm run verify:dist`，线上版本及实际业务另验。
- 对于 Breaking Change，请在 PR 标题或正文中明确标注并在 CHANGELOG 中记录

感谢你的贡献 — 任何问题请先在 Issue 中讨论。
