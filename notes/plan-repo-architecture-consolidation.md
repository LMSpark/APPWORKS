状态：implementing

# 仓库架构全面梳理

用户于 2026-12-02 批准按 Cursor 方案《仓库架构全面梳理》实施，并要求完成全部迭代。迭代 4 到 6 涉及产品代码，方案原文要求在迭代 0 基线之后各自写计划；本文件按迭代记录范围、顺序和验证，每个迭代开工前先在对应章节补全逐文件清单。

## 目标

1. 一个主题只有一个文档真源，其余只链接。
2. 宿主依赖单向：`views -> services -> platform-adapters -> packages`。
3. 每条边界都有可执行门禁；存量违规用只减不增的基线。
4. 不动红线：`src/views/` 原相对目录、蓝图 URL、导航 ID、`PageScope`、`dataSpaceId`、既有入驻/申请/审核/应用与功能管理/数据空间/维度页、`src/views/app/AppList.vue`。

## 迭代

| 迭代 | 范围 | 触及产品代码 |
|---|---|---|
| 0 | 基线、存量违规清单、现场处置，写 `notes/research-repo-architecture-baseline.md` | 否 |
| 1 | 文档真源收敛：`architecture/` 并入 `docs/architecture/`，`docs/README.md` 作为唯一入口 | 否 |
| 2 | `notes/` 治理：台账切分归档、计划状态核实、research 补状态 | 否 |
| 3 | 仓根整洁与 `verify:root-layout` | 否（门禁脚本） |
| 4 | 宿主层向门禁、反向导入修复、域级入口 | 是 |
| 5 | 宿主巨型文件拆分与行数棘轮 | 是 |
| 6 | packages 内巨型文件拆分 | 是 |

## 现场处置约定

- 主仓 `main` 上 11 个未提交文件（`AGENTS.md`、`architecture/*`、`docs/architecture/*`、`src/main.ts`、一份 research 笔记）来自此前的文档核对任务，内容是统一“层号”用语，彼此一致。本方案不暂存、不提交它们；迭代 1 在其基础上继续修改，提交由用户决定。
- 删除已跟踪文件、归档计划等不可逆动作，只在用户明确确认的范围内执行，其余只列清单。

## 验证命令

`pnpm run typecheck`、`pnpm run verify`、`pnpm run test:run`；文档迭代另跑 `pnpm run verify:docs`；产品代码迭代按受影响面补定向 vitest、`verify:arch`、`verify:page-thin`，包迭代补 `pnpm --filter` 与 `pnpm run build`。
