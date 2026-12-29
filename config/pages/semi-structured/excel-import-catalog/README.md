# Excel 导入方案目录场景

场景 `36B01771C627B9BF5CD493DC75B996A1` 引用实际服务的 `Base_Import_solution`、`Base_DataSet` 和 `Base_UserInfo`。目录使用 `solutionName`、`coding`、`dataSetId` 等正式字段；空间/创建人由命名视图提供显示标签，不复制业务数组。空间名称选项使用原 SPARK data 全页查询，每请求 500 条。

应用内选择模板后，TemplateUpload 以原文件和上传回执核对字节。TemplateVerification 只读视图在方案路径写回前、独立回读后或明确保留文件时重新核对，结果限本次操作使用。旧场景缺此视图时可浏览目录，上传前须更新场景。核验失败保留已确认步骤，按原方案恢复，不重传。正常发布共一次上传和三次下载。正式导入时仍须验证文件版本和规则。

非输出的增强开关、版本及哈希字段不参与查询。方案目录与独立配置设计分别提交；工作表/字段/布局/转换规则及执行链仍须按参考专题恢复，旧设计 owner 不作为真实服务验收依据。

## 导入批次

在已进入的业务应用中，使用目录工具栏的“导入批次”，按批次 ID 或原文件名筛选后选“核对批次”。只查当前人可见的 Excel 单文件日志，不关联目录选中的方案。同名文件分别按批次复核。无应用目录不提供此操作。

打开窗口后在本场景独立查正式表登记。需要当前空间唯一登记 `Base_ImportData_log` 和 `Base_ImportData_log_table`，各有可读的正式主键投影 `rowid`。前者读取 `batch_id`、`type`、`import_status`、`uploadFileName`，后者按 `log_id` 查 `db_name`、`table_name`、`row_count`。按实际模型名装配，不能把物理表名当作场景模型键。未登记或字段不可见时保留原目录，不自动建表、登记或补权限。参考升级脚本 `20260919_ImportFileLedger.sql` 维护物理表与字段目录。验收时还要核本空间的正式模型、实际输出字段和当前人的查询结果，不能只查物理表是否存在。

`success` 表示原写入曾登记，部分作废后仍可能保留该状态。`voided` 表示整文件已作废。数量来自原写入日志，不能代表当前存量。无可见分表记录时不推断写入零行。原日志选中时及查完明细后各按键复查一次，失效请重新打开。核对不会重新导入或作废。日志未提供源行到目标键的逐行对应，不能作为重试依据。

核原件时还要独立验证归档。参考服务先提交业务数据及日志，随后另存工作簿。归档失败时仍返回“导入成功”。原文件名只用于筛选，不能证明原件可取或映射版本一致。

## 业务页读取目标

在已发布的 `host-command` 中声明当前主场景的 `dataViewKey` 与本人获准的 `tagId`。目标模型须将物理列 `lingma_sys_task_id` 登记为可读业务别名。只查别名，不开放原系统列。目标视图、应用与数据库关系、物理表、日志分表须一致，已指定目标的正式导入还要在原方案内核对该库表。

- `business.readExcelImport` 从所选目标行的 `logField` 反查。结果 `target` 单独复核当前行，`targets` 返回所选页的正式目标。
- `business.verifyExcelImport` 用原方案、工作簿和 `evidenceField` 复核。参数行可另配同场景的 `targetViewKey` 和 `targetLogField`，不与 `logField` 混用。需要精确核对时，再将 `targetKeyField` 指向原参数行中可读的正式目标键字段。该配置仅用于独立复查，按键下推，不扫描分页。
- 绑定 `logField` 的新实例按原凭据查唯一上传标记，再按原日志号核文件和分表。原行在重开前已换批或外键明确为空时，返回 `targetScope=file-only` 和 `reason=different-log` 或 `no-log`。本次只交付 `batch`、`proofs` 和本人可读的 `records`。`target` 为空，`targets`、`sources` 无记录，不上传原件、不认领当前行、不重发。核对期间再换批、重复标记、撤权或原凭据不符时中止。新提交仍须核到新的目标外键。
- 查目标页适用于原行反查，以及独立目标复核未指定 `targetKeyField` 和 `sourceNodeId` 的情况。按原日志号和正式主键升序查询，每页 20 条。本人可见记录超过一页时选择页码。返回 `targetPage.page`、`pageSize`、`visibleTotal`、`hasNextPage`。取消、超范围、换批、撤权、计数不完整或复读时键序变化均中止。正式导入只预览首页，重开从原凭据选择目标页，不再次导入。拆并和换键后可查实际目标，不能按其位置反推工作表行。
- 在复核动作静态指定 `sourceNodeId` 后，用户再次选择原工作簿并单独同意上传，系统才调用只读版式预检。限 v3 原方案指定节点的单明细、无过滤、未填充的直接文本主键。其他根节点不得共写同一目标表。逐行转换须保持行数且不写主键。空白目标字段按来源字段核对。拆分、过滤、合并、行列转换、改键及未识别的规则均不能按原格配对。原格按版式跳过空行。若只有默认网格截断，确认框会说明可能再次上传原工作簿。核本人当前许可后才在原只读视图调用 `POST /api/File/excel-transform/layout/sheet-grid`。最多补读一次，范围不超过 10,000 行和 512 列。错页、网格仍截断、原格不符或同批任一可见分表变化时中止。绑定 `logField` 或 `targetKeyField` 时核对唯一目标。通过 `resultPath=sources` 读取 `nodeId`、`sheetNumber`、`worksheetRow`、`sourceRow`，后三者依次为从 1 开始的工作表、原件行、明细序号。
- 同时声明 `sourceNodeId`、`targetViewKey`、`targetLogField` 且不指定单行时，核对弹窗接收原件页码，每页 20 条明细。只查原日志与本页全表唯一键的交集。返回 `sourcePage`、`sourceCount`、`hasNextPage` 及原顺序的 `sources`。仅 `matched` 回显本次可见的同键目标。重复（`duplicate`）、缺少直接文本键（`unkeyed`）、未核到（`unconfirmed`）均返回空键。核对中换批、撤权、结果不完整或两次可见键不一致时中止。全部状态只供查证，均不得重发。
- 结果视图通过 `resultPath=targets` 接收模型、主键、日志键、物理库表和明细键 `detailKey`，通过 `resultPath=records` 接收原分表写入记录。`targetScope` 为 `exact`、`page`、`source-page`、`file-only`、`none` 或 `pending`。未核实时 `visibility=unverified`，不能将空数组显示为零写入。目标键不能还原源行次序，`rowOutcome=unknown` 时禁止重发。
