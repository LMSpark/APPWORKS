状态：draft

# 既有取证 04 · 文件、导入与外部集成

既有专项执行和取证资料。现行承接工作包为 [W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

本计划细化 v0.7.0 第 11–15 包，供产品、架构、服务和验收负责人评审。文档出口为一份可逐项审阅的 §4.2、§5.1、§7 和附录 A 修订建议。源码对照取主仓 `main@73a02ffe3`，实服范围及排期以唯一实施台账为准。各专题的恢复验收预算是建议上限，须在取得合同、获准样本和排定工作令后逐项确认。 [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md) · [唯一实施台账](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)

## 1. 追踪及共用判据

| 专题 | 功能需求 | 交接与验收 | 差距和外部前置 |
| --- | --- | --- | --- |
| 11 JSON 与文件 | FR-11-01、FR-11-02 | DX-10；AT-11，AT-13 的模板字节分支 | 附录 A 无独立 G 编号，引用持久化、企业文件范围和替换合同沿台账第 11 包、F-1 |
| 12 Excel 导入 | FR-12-01、FR-12-02 | DX-11；AT-11 | G-21，F-1；规则版本、执行结果键和整方案依赖沿第 12 包 |
| 13 PDF 专题 | FR-13-01、FR-13-02 | DX-12；AT-11 | G-14，F-1；跨实例正式映射、原请求终态及整规则删除沿第 13 包 |
| 14 外部服务 API | FR-14-01、FR-14-02 | DX-13；AT-12 | G-12，A、F-1；日志分支由第 18 包及 AT-16 跟踪 |
| 15 报表 | FR-15-01、FR-15-02 | DX-05、DX-10、DX-14；AT-13 | G-11、G-16，F-1；人员字段投影沿 DX-05 与前置 C 的适用范围 |

- DX-10 的共用证据是实际文件传输、原定位、内容核验和当前执行域。JSON 正文与登记、文件目录、Excel 模板命令与原方案、PDF 上传与核验命令、报表模板与版本各自持有原视图、权限、回执及业务目标。`LowcodeDesignFileUpload` 的复用支持字节能力，调用方仍须凭自己的 DataTable/DataView owner 取得本次凭证和执行结果。报表模板接入待正式合同。 [上传传输](../src/platform-adapters/api/design/lowcode-design-file-upload.ts) · [专题资源链](../docs/guides/resource-topic-template.md)
- 共同记录当前人、租户和适用应用、运行实例、资源及原正式键、捕获字段／原件、逐阶段真实派发数、分项回执、同键独立读回和下游再消费。文件 ACK 提供可核验定位，读比对原字节后才确认内容。关联写入另凭原回执签收。保留未提交、明确失败、部分成功、未知和已确认但读回失败的区别。未派发的取消只处理本次草稿。未知阶段只核验原请求，已确认的文件或业务阶段保持原结算。 [说明书 §7.3](../docs/architecture/appworks-functional-requirements.md#73-验收记录与零回归判定)

## 7. 文档复核出口

- 每个修订候选完成专题内核对与总索引交叉复核。每条 FR 能追到相应 DX 和 AT，发现差异后按首个失效条件修订并复核受影响编号，直到同一候选全部闭合。正文的目标要求、附录 A 的代码差距、唯一实施台账的证据及责任各按其归属维护。
- 对照 DX-10 的正式通用文件交接及 DX-11、DX-12 的独立上传 owner、DX-05 的报表双分支、DX-13 的四宿主及概览、DX-14 的双记录及兄弟版本。机械核编号、相对路径、章节锚点和 AT ↔ DX，确认 `fileCount`、人员视图、文件改写能力、渠道登记及引擎现状均有对应源码或台账证据。
- 计划通过评审只形成说明书修订依据。需要端到端写入和消费的业务链按原 AT 核 E4。局部已获 E2 的渠道读取或 E1 的 PDF、Excel 和报表夹具证据沿台账记实际覆盖，保留受阻分支、责任方及恢复步骤。达到建议批数或下一项缺服务合同、授权、正式样本时，停止该验收并在台账登记。
