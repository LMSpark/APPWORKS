# native-runtime

DTS ClassModel / Runtime API metadata → 可执行脚本 API 的运行时层。

## 职责

- `native-script-context.ts`：`createAiApiScriptContext`、`executeAiApiAction`；Proxy 链式 API、参数归一化、schema 校验、反射调用。
- `native-script-runner.ts`：`createAiNativeScriptContext`、`executeAiNativeScript`；metadata 解析 + 沙箱入口。
- `native-runtime-shared.ts`：`createNativePathContext`；native / DTS native 两条运行入口共用的根路径上下文构造。

## 消费方

| API | 调用方 |
|-----|--------|
| `createAiApiScriptContext` | `ClassModelAgentAdapter`（`model_script` 的 `this`）、单测 |
| `executeAiNativeScript` | Runtime API metadata 执行入口、单测 |
| `executeModuleScript` | native sandbox 内部执行器 |

## 文档

[`docs/native-runtime-and-agent-flow-zh-cn.md`](../../../docs/native-runtime-and-agent-flow-zh-cn.md)
