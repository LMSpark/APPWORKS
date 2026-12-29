# spark-batch

Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。保留原文件和原规则，恢复定位不能证明执行成功。上传和任务派发归原命令。

只从 `@spark-appworks/spark-batch` 导入。

## 使用和验证

[recovery-journal](src/pdf-inspect/recovery-journal.ts) 与[宿主调用](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts)对应。读取原请求定位，核验只接纳原任务结果。

[任务核验](src/pdf-inspect/task-identity.ts)由每个命令视图单独持有。初始化、恢复和历史结果在同一实例内核对请求号与任务号。冲突时保留原对应关系，只复核原请求。有原清单时先逐个核文件键，完成态要求全部匹配。冷开只能证明服务返回的键和明细，ZIP 展开对应关系仍需服务提供。

[转换类型](src/excel-import/transform/definition.ts)约束字段、方向和切型。按[导出投影](src/excel-import/transform/export-projection.ts)定位原物理列，同序规则不能互供输入。宿主只按原应用查询这些列，原配置仍由原视图提交。

`selectExcelTransformInputs` 只决定需要查询的导入和导出来源。未提交行须沿用本次重读的对象。该行方向未知时不提供字段，修改稿即使同键也须校验方向。查询后将完整原集合与修改后集合交给 `assertExcelTransformReferenceTransition` 核对下游依赖，不以导出子集替代。

[版式预检](src/excel-import/preview.ts)由[原设计场景](../../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts)接收。仅在主动预检、同一工作簿和保存配置均未变化时上传。v3 高亮按零基行转换，扫描行可能包含空行。截断指网格范围，解析明细数和源行号都不能当作已写入的记录。

[工作表行定位](src/excel-import/source-position.ts)按原格判断空行。试算的 `sourceRow` 指输入明细序号，`worksheetRow` 才是工作表行号。无法逐格还原时保留明细序号，工作表行号为空。问题视图列全部问题，摘要只列前十二项。原批目标复查另须核对直接文本主键与原格，禁止把同键定位用于重发或判断写入成功。

多工作表方案按发布动作的原节点键查证。各根节点的主表、明细和表尾须落在该节点指定的一张表上，其他根节点的主表或明细不能写入待核物理表。仅核本节点导入转换。预演未回显页号时，每个明细原格须与原请求的网格相符。错页或缺格不定位。

单行和明细页的 `locate` 都要传入 [ExcelSourceGridReader](src/excel-import/preview.ts)。仅在 v3 正常解析、默认网格确实截断且本人同意时，宿主用同一工作簿补读原表。范围取原表实际行列数，最大 10,000 行、512 列。先核返回的工作表目录、完整尺寸和重叠格，再按同一明细区逐格核原值、停止位置、跨页重复与直接键。缺少尾行或补读仍截断时不出坐标。版式预检和规则试算不补读。

[分表复查](src/excel-import/import-ledger.ts)按原日志和全部可见分表键比较状态、物理库表与写入数，返回顺序可以不同。原表定位期间任一分表变化都停止交付，已核准的目标只能证明本次可见关系。

对 v3 单明细的直接文本主键，`prepareExcelSourcePage` 在原件的指定明细区全量检查重复后再按明细分页。`excelSourceQueryKeys` 只交出本页全表唯一键，空集合跳过目标查询。调用方按原日志和这些键向本人 DataView 查询。`reconcileExcelSourcePage` 依原件顺序核对分表和可见行，未匹配的键不进入输出。同键无法证明历史写入结果，所有行均禁止重发。

[原批登记](src/excel-import/import-ledger.ts)按完整上传标记和原凭据回读单文件与分表。参数行用 `prepareExcelBatch`。只有复核时才可向 `reviewTarget` 交付凭据和另一个目标的正式主键。原行业务直接用 `prepareExcelTarget`。本人可读的目标已换批或引用明确为空时，两种入口均只展示原文件与分表。核对中发生变化、目标不可读或仍关联已作废文件时中止。不得把当前关系当作逐行历史或重发许可。

在原件键不可用时，用 `readExcelTargetPage` 核对同批目标。目标 DataView 按原日志号过滤并按主键排序，传入本次查询实际报告的页码、容量、可见总数和原生键。只有只读复核可传入 `choose` 回调。返回的 `targetPage` 只描述本次可见范围，`targets` 只含复读一致的目标页，不能和原件按位置配对。

在根目录运行 `pnpm --filter @spark-appworks/spark-batch run test:run` 验证包内合同。
