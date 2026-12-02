状态：archive（自 [台账](../../data-space-retirement-ledger.md) 原文切出，第 7/12 块，不再更新；仍可作历史证据引用，是否现行以当前源码与实服回读为准）

### 2026-11-02 分类新增、按行取消与独立目录保存
- 从已推送88847c32d干净树继续，上一轮归类progress。固定参考1147b00ee分类目录handleAdd/createEmptyRow/handleEditDialogSave：空字段和当前业务表名进入编辑，确认只留目录、取消不留新行，目录独立保存；参考的临时数组/副本不迁入，本仓复用原DataView.addRow、pendingCreateIds及discardPendingChanges([id])。
- ClassModel核addRow的原查询生成身份、表级新增守卫与staged语义，以及按ID丢弃合同后实施。目录新增以标准RendererButton perm-action=create消费原正式查询；业务表ID/名称取当前主设计可读编辑覆盖，原DataView生成行身份。局部编辑允许空引用表进入，不查询空ID的引用字段，映射选择前字段只读；经已有来源弹窗选表后核字段并确认。确认仅保留原待新增行，保存仍只提交Base_CodeClassTable，不夹带主设计或节点。
- 父目录只保存本次新增身份/编辑状态，取消与退出仅丢弃尚未确认的该ID；已有分类检查点、此前目录草稿及主设计草稿保留。子编辑显式accepted事件与close区分确认/取消，不另建草稿、保存入口或权限逻辑。
- 两项新增测试先RED（缺新增入口），实现后GREEN；加原正式查询allowAdd=false的新增拒绝，原DataView身份和权限守卫保持不变。最终分类/编码/API来源相关13文件93项通过，覆盖新建→来源选择→确认→目录单表保存、取消只移除新行、既有草稿保留及新增拒绝。
- 实服原生新增取消：按原编码设计5F320C95270EF5410F257C8FA4B90452精确只读取得原应用身份，再以原868…场景装配；目录7项。原查询允许新增，addRow生成身份并进入pending-create；局部Name编辑检查点恢复后，按该IDdiscard，再正式refresh核目录行集完全一致、该ID不存在、原节点未变。11次读取，写入/拦截写均0，无SaveView/目录保存调用。证据evidence/data-chain-smoke/2026-11-02-code-class-create-cancel-audit.json；这是实服原生暂存/取消，不冒充浏览器或真实持久化新增验收。
- 92104正在正式ClassModel生成、完整verify/build，终态待补后提交推送。来源表名筛选细节、完整浏览器/真实分类保存及全架构旧缺口继续；sys_edit一次SaveView未知仍不重放、不核销，未改后端。根目标active。
- 最终92104退出0：正式ClassModel生成、完整verify及build全部通过，既有两项AI模型警告与动态导入提示保留。审阅新增身份由原查询生成、原生新增权限、确认/取消事件区分、按行丢弃及不夹带主设计/节点提交边界；相关13文件93项与实服11读0写证据成立，git diff --check通过后提交推送origin/1031。下一轮继续按参考补来源筛选及整页浏览器链，真实分类CRUD仍未作为通过项。

### 2026-11-02 浏览器入口复核与编码新增交接断链
- 从99842f8ee干净树继续，上一轮progress。原拟补来源选择器四区/筛选；固定参考再核后发现标准表格筛选入口与原表头布局仍有差距，不在业务Vue手拼底层输入或谎称1:1。Ruling：先做真实浏览器链路，优先修实际阻断的入口/新增交接，再回四区细节；原因是组件测试不能替代整页入口可达和真实数据效果；成本是布局细节继续显式未完成。
- 当前前端5273未监听，按现有配置仅启动Vite前端84987，正常代理现有服务；未启动/修改Java。IAB原tabs为空，新标签5正常登录授权测试账号，不保存密码或打印令牌；旧sys_edit未知owner未重建、未重放。先误将列表首项“数据资产管理”(00BE6ED455CD4BD7B785C61A12A1E67D)当参考主线入口，实际它是另一应用。浏览器入口返回HTTP200，但原蓝图DataView严格检查报父闭包缺失0F6317265D4A2F3BFAA31F4F6DC311FA→05F5F4DC24CE42FB815359EB84FFD33D；记录为该应用数据/范围待核实，不猜重挂、不放松闭包或权限，也不把它归为D99参考主线不可达。
- 从正式应用列表选择“元数据管理”(D99A1DCE9894698799101EFD70F8FC76)成功进入AppWorks服务器管理，再点结构化配置到正式编码目录A133…，导航身份正确；应用候选仅DataSchemaManage、当前目录为空，与原生来源证据一致。历史其他应用编码仍不可从此候选到达，未猜测切换查询头或扩大权限。
- 实服直接发现新增入口断链：目录createCode仅产生正式待用ID，宿主未传create给编辑器；编辑器只查询已有记录，因此“新增编码”弹窗报未找到。新增模式现由目录prop明确传递，不从URL/结果缺失推断；编辑器沿原主记录DataView查询权限与主键合同，addRowWithIdentity准备宿主ID、进入pending-create，默认字段留空而不猜业务表/规则，不保存。重复身份显式拒绝，不覆盖既有行。
- 测试先RED缺create prop；GREEN过程中又实证取消时序断链：原生丢弃已成功，但主记录移除触发级联读取，宿主因瞬时busy拒绝关闭。调整先取消子节点再取消主记录；仅当显式discardChanges返回成功且hasPending/unknown均为false时允许关闭本次owner，不把取消触发的迟到只读查询当保存，不绕过未知结果守卫。按旧场景默认已有设计/目标输入合同保持。
- 浏览器复测：正常“新增编码”出现可编辑名称，输入SMOKE_DATA_CHAIN_CODE_LOCAL_ONLY后普通关闭被草稿守卫禁用；显式“放弃修改并关闭”成功回到目录并发起原GetData回读。CDP本次事件无截断/分页剩余，11个API请求全部/api/DataOperation/GetData，业务写入0，未点击保存。证据evidence/data-chain-smoke/2026-11-02-code-design-create-browser-audit.json及artifacts/data-chain-smoke/code-create-{missing-before,draft-after,cancel-after}.jpg。
- 本段只修新增交接与取消，业务表选择及分段新增/删除等完整参考语义仍未恢复，真实编码持久化验收未通过；不以出现空白表单宣称整个新增已完成。来源四区/筛选、历史应用可达性、SaveView未知及全架构旧缺口继续；根目标active。最终相关测试与门禁终态另补。
- 最终相关11文件79项通过，另补标准FieldText失焦后原主视图getEditingRow.Name确实改变的断言，定向项通过。首次截图过早尚未显示刚输入文字，未以空截图证明输入；再次正常开新增弹窗、输入/失焦后只读DOM核值，再独立截图核文字可见，显式放弃后关闭成功。复核批另10次GetData、0写入；两批合计21次读取。IAB标签5已markHandoff保留在无草稿的编码目录，后续复用；不保留密码或新建未知SaveView owner。
- 76718正在最终正式ClassModel生成/完整verify/build，终态另补后提交推送。当前已修的是新增模式交接及可取消性，尚未实现业务表/完整分段恢复；不将该局部检查点作为完整新增验收。
- 最终76718退出0：正式ClassModel生成、完整verify/build全部通过；既有两项AI模型警告与动态导入提示保留。审阅宿主create显式传递、原查询主键/新增权限、重复身份拒绝、代次失效防迟到新增、按原视图取消与仅显式成功取消后释放owner的边界，暂存差异检查后提交推送origin/1031。本轮不改后端、不恢复未知SaveView写入、不把整体目标判完成。

### 2026-11-02 编码业务表来源绑定与创建提交前置语义
- 从2a32ac30d干净树继续，上一轮progress。固定参考1147b00ee use-data-code-editor-page.handleBusinessTableConfirm只写BusTableRowid、BusTableName、KeyFields；来源BusinessTableSelector仍要求显示/值两个字段，业务表模式将值字段作为主键字段。复用原34…正式来源空间与同一PageRuntime按需装配，不改执行应用、后端合同或模型数据。
- 当前CodeReferenceTableDialog增加明确class/business目标语义，共用原生应用→数据库→表→两字段视图绑定；分类父调用同步改为recordId+targetKind，不保留旧classId别名分支。原分类五字段映射仍逐项固定，业务表只映射三字段，不将来源说明/显示字段写入主记录或改节点。两个真实用例共用原DataView字段读写预检/检查点原子应用，未复制另一套草稿或保存责任。
- 编码页新增“设置业务表及其字段”，捕获原主记录行/ID、代次、调用参数、新增模式及旧业务表身份。打开与确认时核同一运行实例、查询目标、原AppID、本次权限、在途/未知保存；主表或调用身份改变后拒绝旧来源确认。来源取消只改来源选择，不改主草稿；主设计取消沿原DataView恢复三个字段并保留既有正式行。查询/选项由标准组件直接绑定，不逐控件传候选数组。
- 测试先RED缺业务表设置入口；确认、来源取消保留此前Name草稿、同源只装配一次、原查询目标变动拒绝旧确认、原子应用第二字段中断时恢复已写第一字段且保留无关Name草稿均通过。分类新增/编辑/取消回归仍通过。正式ClassModel按源码再生成，产物不手改。
- 浏览器复用保留的标签5与原前端84987。Get-NetTCPConnection检查未列出5273，但另起Vite返回端口占用；随即轮询原84987确认仍running，复用原服务，无终止/重启原进程。正常页面操作：当前D99…应用新增原生草稿、输入本地名称，打开来源34…，选择DataSchemaManage→QYVirtualPlat→可见Base_CodeNodeDesign，再选显示字段“参数”和主键“唯一标识 ID”，确认后主业务表显示Base_CodeNodeDesign。重新打开后取消，表名与此前名称保持；最终显式放弃整条新编码，弹窗关闭、目录回读，标签无草稿并再次markHandoff。
- 本次CDP事件21个API请求全部GetData，业务写入0，无截断或剩余页，未点击保存。证据evidence/data-chain-smoke/2026-11-02-code-business-table-browser-audit.json与artifacts/data-chain-smoke/code-business-selected.jpg；浏览器直接证明候选/选择/主表名及取消，KeyFields原生patch与原子回滚由组件/命令测试证明，不冒充持久化回读。
- 业务表恢复后补查创建语义：固定参考保存校验明确“请先维护分段设计数据”，现有saveDataCodeDesign却可只新增主定义。测试先RED且内存正式管线实证保存1个主视图新增1成功，确认真实缺口。仅新增主记录提交在没有分段时显式拒绝、保留原pending-create；不为普通已存记录名称编辑增加全量依赖扫描，不修改原生pending父记录守卫；未知保存优先仍沿原DataSet核验，绝不被新业务校验阻断。该负向保存只在夹具执行，不在未授权实服新增范围点击保存。
- 42936对应添加最终空分段创建校验前源码已退出0，不能充当最终门禁；7299正在最终相关组/生成/完整verify/build，终态另补后提交推送。完整分段新增/删除、表头筛选与四区布局、真实编码保存及全架构旧缺口继续；sys_edit未知SaveView不重放，未改后端，根目标active。
- 最终7299退出0：最终11文件83项、正式ClassModel生成、完整verify/build通过；既有两项AI模型警告与动态导入提示保留。审阅主映射三字段/分类五字段显式范围、全字段权限预检、原子检查点回滚、调用/业务表目标变化拒绝、来源与主草稿取消边界，以及仅创建时空分段拒绝且未知核验优先；git diff --check通过，提交推送origin/1031。下一段须沿本仓正式合同恢复分段操作，先核新父记录与子节点的身份/新增/保存责任，不绕过现有pending父守卫或为套接口造本地数组。整体目标未完成。

### 2026-11-02 分段原生链恢复进行中（本轮接续）
- 执行主线仍为参考APPWorks 1147b00ee与本仓原DataSet/DataView；未改后端，未持久写入编码/分类。用户已授权sys_edit首节点描述临时修改与恢复，但前次SaveView结果未知的证据继续优先：不重放、不盲目恢复，现仍待确认。
- 现有编码补原视图新增分段、选择、类型切换原子清空旧规则、针对新增行取消及持久行确认后暂存删除；根宿主复用原保存/取消责任。原生pending-create父记录禁止新增级联子记录的守卫有既有测试，当前不绕过，不造无绑定视图/本地数组，完整新编码创建仍是缺口。
- 实服正式Base_CodeNodeDesign字段读取确认NodeNo/NodeType为int且输出，description不输出；不能把未读取说明当空值覆盖。Dict_CodeNodeType原val为文本，新增DataTable单行computeExpression `val * 1`作为选项valueField，保留原val并沿正式计算字段链，修复实际DATA_VIEW_SAVE_VALIDATION数值校验失败。
- 标准r-number缺逐行表格控件，先新增测试RED，按既有r-text/r-select合同扩展FieldTableCellScope+showCellControl/cellReadonly，2项标准组件测试GREEN；数值编辑写原行数值patch，不移动currentRow，隐藏/脱敏不渲染输入且只读不能放权。接下来正式生成ClassModel再由业务消费，最终整组/verify/build及实服暂存取消尚待完成，不声明通过。
- 本轮新增末分段删除负向测试RED；保存守卫补为本次分段变更导致空节点时拒绝（新增主记录仍拒绝空节点），unknown核验优先不变，普通仅改主名称不新增全量查询。当前改动未提交，终态另记。
- 下游消费补验发现新增的类型切换原patch已改变，但根规则入口、分类/顺序号弹窗及两项选择命令仍按旧行NodeType判断；新增测试先RED不能打开切换后的顺序号弹窗，再修为同一DataView的getEditingRow覆盖，规则JSON与参数仍原视图持有。日期/父编码公共弹窗已从current()取覆盖，不重复修。最终12文件89项通过，含空分段保存拒绝、暂存删除确认与取消、原有分类/来源回归。
- 实服原SPARK data适配/组装链对既有5F320C95270EF5410F257C8FA4B90452按原AppID输入查询，执行应用头继续D99未切换：原3分段→addCodeSegment→数值计算选项→类型/参数暂存→removeCodeSegments定向取消→独立refresh逐值一致。10读取、0写入、0被阻止写入，未尝试save。证据evidence/data-chain-smoke/2026-11-02-code-segment-stage-audit.json。浏览器新增编码页面实证“新增分段”disabled，随后显式放弃关闭；截图artifacts/data-chain-smoke/code-segment-pending-parent.jpg，未点保存。HMR曾刷新尚在读取的弹窗，最终稳定版本重验后正常丢弃，无外部写入。
- sys_edit按用户已授权范围仅追加只读核实一次GetView：compactHash仍daa42a2ff97b0a5998eb96fa57990f62703d2552c5b6966df9bb8cfa9a650564，marker不存在，0重放/0恢复。证据evidence/data-chain-smoke/2026-11-02-logic-design-readonly-followup.json；不能因基线仍在而将先前未知回执改写为成功，SaveView持久化仍未验收。未改后端或权限。
- 初次完整verify发现新UI的选中值类型允许boolean而命令只接受string/number，以及测试隐式any；已在选择边界拒绝boolean并补显式DataRow，不扩大写入身份。中途verify/build通过仅代表其运行时版本，补下游消费后最终正式生成+完整verify/build由66931执行，最终终态待追加再提交。根目标active，未把本切片当全架构完成。
- 最终66931退出0：正式ClassModel再生成、完整verify（含49项ClassModel门禁）、build全部通过；相关12文件89项GREEN，git diff --check通过。保留既有AI模型警告与动态导入提示，无后端改动。提交当前分段修复及脱敏证据推送origin/1031；全架构目标未完成，下一轮继续新编码父子新增合同、规则完整性/布局差距与原台账服务/数据缺口，sys_edit真实落盘失败仍单列且不重放。

### 2026-11-02 新编码父子链纠偏：区分保存与示例生成
- 上轮a1d36a193及此前25398b31c确有错误语义判断，当前显式撤回“保存必须至少一个分段”的活动规则。重新核定固定参考1147b00ee：use-data-code-editor-page.ts 的validateRefreshPreconditions仅由handleRefreshExample调用，校验Name/BusTableRowid及非空分段；handleSave仅form.validate后调用codeDesign.save。DataCodeEdit.ts的AppWorksCodeDesignManager.save允许payload.nodes为空，无至少一段保存校验。台账4887—4889及4896—4901关于“参考保存要求非空”的结论为历史误读，不得继续作为实施合同，先前GREEN测试也不能证明该判断正确。
- 原生SPARK data级联父记录pending-create禁止子新增有正式代码/测试，继续保留。删除页面领域额外空分段保存门槛，恢复参考允许的先保存主定义→回读/重新进入→维护分段的流程，不改spark-data守卫，不加新权限、无绑定视图、本地草稿或第二提交器。主定义创建后宿主原saved关闭并刷新目录，重开不再create；新增页展示“先保存主定义，再进入设计维护分段”，状态来自原DataView pendingCreate。
- 测试先RED两处错误空段保存门槛（code-parent-first-red.log），移除后GREEN：正式新主保存仅写主视图，回读后新增原身份子节点，原DataSet编译与保存固定串，独立refresh逐值匹配，原C1/C2节点不变；确认删除末分段允许保存空描述。旧UI删除取消测试保留，不再断言错误保存规则。
- 新UI流程测试先RED缺新增状态提示，补后11文件89项通过；另补父保存回执中断：原主视图unknown期间addCodeSegment被拒绝，再次saveDataCodeDesign仅原管线核验，写次数保持1，确认后子新增启用，6项场景测试通过。当前实服编码创建范围经异步问题待用户确认，不以等待时间推定同意；可独立工作继续。完整生成/verify/build及实服状态终态另补，整体目标active，sys_edit未知保存不重放。
- 最终补验11文件90项通过；67744正式生成、完整verify/build终态退出0。浏览器原标签5复用会话观察新增提示与disabled父守卫，显式放弃草稿后回目录并markHandoff，截图artifacts/data-chain-smoke/code-parent-first-notice.jpg；未点保存。脱敏证据evidence/data-chain-smoke/2026-11-02-code-parent-first-audit.json。
- 实服预检首次401后沿原refresh合同正常续用会话，无密码读写。预检还纠正诊断脚本此前误把旧来源ID D85E…当编码节点表/物理字段ID的假设：实际字段为部门类且主键字段名rowid。最终按本次查询的唯一物理表名Base_CodeNodeDesign分页选中，再从本次字段视图读取rowid，经生产projectCodeReferenceSelection/applyCodeBusinessTable仅写原主草稿并丢弃；29读0写，phase=preflight-complete。没有改来源记录或沿旧ID执行持久化。该纠正属于诊断目标选择，不将脚本假设误报为业务来源损坏。
- 当前真实临时编码创建/分段保存/清理仍待异步问题回答，等待不等于同意；已准备artifacts/data-chain-smoke/code-parent-first-write.mts，带显式allowTemporaryCode、精确新身份/SMOKE标记、原查询来源映射、未知owner保留/不重放及子先父后清理；预检模式禁止CRUD端点。未真实创建编码记录，不能据内存测试和预检宣称实服新增闭环通过。
- 下一项源码明确缺口：本仓dialogs/code-init-dialog.vue仅文案占位，无原设计/节点目标、日期/循环组或查询保存；参考原生code-init-dialog与DataCodeEdit.codeInitDataList依赖designer.code initialize-code-data（参考目录映射/Codeing/CodeInitDataList）及原Base_CodeSerialPerform查询/保存，须先核实际服务合同，不把占位弹窗算验收，不向前端发明新协议。整体目标active，适时提交当前纠偏至origin/1031。

### 2026-11-02 实服编码新增闭环通过与初始化身份核查
- 上一goal turn已修正保存/示例校验并推送360e9a780，属于progress。本轮用户明确授权一条SMOKE_DATA_CHAIN_CODE_主定义及一个固定字符串分段，经原DataSet保存/回读并清理，立即执行准备脚本，未另行询问。
- 实服精确主ID3C4EAA07275C4CAD80FF04F29C9F3089，临时节点54D2BDF2C38A47396F0B09B5F482E89E：正式34BDB来源查询/生产映射→原868E主视图创建并保存→独立新PageRuntime重开确认主定义、子新增由disabled转enabled→addCodeSegment+数值类型2+固定串SMOKE→saveDataCodeDesign→规则JSON回读→编辑取消→SMOKE_UPDATED修改保存→独立再装配核主描述/节点JSON/所属ID→原查询逐行核删除权限→先节点删除保存/空回读，再主定义删除保存/同ID空回读。48读5写，5保存确认、0重放、cleanupConfirmed=true，无未知owner；未触碰已有定义、业务记录或后端。证据evidence/data-chain-smoke/2026-11-02-code-create-save-audit.json；这证明新编码父子新增/修改/取消/清理链已实服通过，不继续把它列为未解阻塞，不推广成全部编码页或全架构通过。
- 编码初始化参考语义完整核查：code-init-dialog要求已保存主定义、无节点修改及首个顺序号段；从该段StartNo/EndNo取循环前段；递归父编码查首个日期格式，日期变化重新查询；CodeInitDataList按codeid/nodeid/date返回组合，前段字符串按节点编号拼接，界面编辑InitVal，持久化目标Base_CodeSerialPerform的Code。保存与设计分离；参考的双份sourceRows/tableData草稿、canAdd统管更新及新增、忽略Incre的decrementByRange不照搬。参考代码还存在两位以上字母/最小值前驱等边界，不能拿“已有实现”当正确算法。
- 真实GET /api/Codeing/CodeInitDataList（原D99执行头、868E场景）对5F320C95270EF5410F257C8FA4B90452/510B7FEDA1F27B121C926333BAB4132C、空日期返回HTTP200/Code200，18候选，字段1/2/min/max/InitVal/rowid，区间001-999，2个既有ID，16个未持久组合，不带权限。证据evidence/data-chain-smoke/2026-11-02-code-initialization-service-audit.json；只读函数可用，不能据其结果授写权，也不能用当前页自行排列组合替代后端。
- 沿实际正式模型核到身份差异：按CodeDesignID+NodeDesignId查询原Base_CodeSerialPerform返回0；只读按同一精确CodeDesignID查询返回64且完整可读NodeDesignId均null。函数2个既有ID均在64行中，codeowner匹配，nodeowner=null；模型正式字段name/sourceField均NodeDesignId、输出varchar，无别名偷换证据。本地Java CodeSerialPerform实体旧结构无nodeDesignId，仅作为源码线索，不证明实服部署版本或自动判断存量错误。不得把函数既有ID当新增、不得猜补64个节点归属或覆盖旧数据。证据evidence/data-chain-smoke/2026-11-02-code-initialization-identity-audit.json。
- 后续初始化资源方案：以本次函数结果的稳定组合身份作为语义DataView结果，所有InitVal编辑仅由该DataView持有；原Base_CodeSerialPerform查询上下文在数据适配内部提供真实持久身份与权限。既有候选按函数返回的精确ID+当前CodeDesignID查询获得原基线，Code-only修改保留原NodeDesignId=null（不作归属迁移）；非空且冲突的节点归属、缺失/重复ID必须拒绝。新组合由原查询prepareNewRow生成真实ID，显式当前code/node与前段NodeCode，新增权限不借既有行更新权限。写入沿同一DataSet/DataView→资源适配→原DataSpaceRuntimeApi.save，不造后端模型/权限、第二草稿、页面批量提交器。捕获实际物理新增ID/映射命令后不可变；unknown保留原owner，下次只核验原提交；除正式Code回读外须函数InitVal再次回读匹配才交付成功，文件/跨源事务不承诺。
- InitVal↔Code转换须按已确认格式与Incre语义核验，不能固定减1；最小待用值可能以Code=null表达须再核实际合同，未确认不发新协议。标准控件不加逐控件候选数组，布局按参考序号区间/日期/前段/待用值/保存/确定恢复，输入参数来自当前PageRuntime/DataSet且原草稿/unknown时禁止打开或切目标。当前仍是占位弹窗，完整恢复未实现，不将本轮服务/身份核查冒充UI验收。既有sys_edit未确认SaveView继续不重放。当前只新增证据/台账，未改变运行源码；整体目标active。

### 2026-11-02 初始化单一语义DataView核心实施中
- 上轮7f149c14d的实服编码CRUD/清理与初始化身份核查属于progress。当前继续完整初始化页面目标，先落实服务/转换/资源适配与原生测试，再恢复标准组件布局；不是用只读列表替代编辑保存，也不把本轮核心切片当整页通过。
- 在spark-lowcode-api的data-code资源层新增CodeInitializationClient（已验证GET合同、固定当前场景/应用、拒绝异步失效）与CodeSequenceRange（本行格式/配置增量转换，BigInt避浮点，最小值前驱null，不固定减1）。19合同测试先缺模块RED后GREEN；覆盖十进制、hex、单/多位字母、正/负增量、非规范值及执行域变化。混合或未确认格式明确拒绝，不默猜转换；最小值null写入未做实服验收。
- 新CodeInitialization语义DataTable的候选身份是当前code/node/date/prefix的稳定组合键，不冒充正式rowid。InitVal唯一编辑态在该DataView，正式Base_CodeSerialPerform下只新增initializationSource命名查询视图，由同一runtime.executeQuery按正式模型字段/权限查询；原查询owner不可改绑，最初尝试被DATA_VIEW_QUERY_IDENTITY守卫拒绝后已改为独立命名查询，未放松守卫。源视图仅查询且无另一份编辑/保存入口，原default owner保持。
- 函数既有ID精确回查当前codeOwner下原记录；核CodeDesignID/NodeCode/节点可读，null/空节点归属原样保留，冲突非空归属、缺失ID、重复prefix/ID拒绝，不当新增。新组合由原context.prepareNewRow准备真正rowid，原create字段合同消费。候选.Code不可见/脱敏时移除函数原明文InitVal，不能把它当已脱敏值展示；写权限由原Code字段或原新增模板派生，不按canAdd统管更新。
- 语义视图保存只映射本次变更，调用原runtime.save，既有只写rowid/Code，新建写当前code/node/NodeCode/Code。第一次捕获物理新增ID后固定，runtime未知沿原签名核验；正式保存成功后仍须重新查询函数及正式源，InitVal/真实ID匹配才生成原DataView回执。函数回读失败保留适配attempt并将视图标为unknown，下次不重发已确认CRUD。原正式源查询不挂另一份unknown保存状态，防止全DataSet核验重复提交源视图空变更。
- 当前新增10项原生资源测试与19项合同测试，权限负向用例正在核。测试发现DataView.updateEditingValue允许先暂存无权字段，真正保存再拒绝；测试应验证无HTTP写入及保存拒绝，不能错误断言该草稿API必须抛错。组件仍须按正式fieldAccess禁用。源码尚未接回现有占位弹窗；核心最终typecheck/lint/正式生成/verify/build与实际只读资源烟测终态后追加。整体active，未改后端、未对历史64行做修复、未重放sys_edit SaveView。
- 核心最终新增身份回读测试先RED：函数返回另一条同前段同待用值的ID时，旧适配会误认成功；现捕获并核本次实际物理ID，既有/新增都不得换ID。另补正式值独立回读RED：即使函数待用值匹配，原Base_CodeSerialPerform.Code仍旧也必须unknown；现同时核正式Code及原节点归属（新建必须当前节点、既有null保持null），未知核验不再次CRUD。支持本行ASCII单字母区间及逐位混合大小写格式，hex补零按既有服务合同；共13文件124项最终通过，focused lint通过。
- 实服新CodeInitialization原生视图对既有5F320…/510B…读取18组合，2个既有ID仅精确查询2个正式源行（不拉64行），正式源无草稿；候选InitVal编辑→定向取消→独立refresh逐值不变，13读0写，未save。证据evidence/data-chain-smoke/2026-11-02-code-initialization-resource-audit.json。该实服证据覆盖读取、身份承接和原生取消，不覆盖初始化真实保存或最小值null落库。
- 首次verify暴露闭包内scenarioId类型未收窄，已在创建时捕获正式identity且核DataSet场景不变；后续verify暴露新增HTTP消费使静态consumer台账过期，按正式generate:lowcode-contracts刷新（611源端点/202静态consumer，不当实服能力证明）。最终63039退出0：正式lowcode合同生成、ClassModel再编译生成、完整verify（含49 ClassModel项）、build通过；代码冻结后最终影响面124项及focused lint通过，git diff --check通过。无Java/后端修改。
- 以当前核心快照提交推送。下一轮必须把现有占位dialogs/code-init-dialog.vue完整恢复为参考布局及标准组件：初始化资源只在本次PageRuntime/DataSet创建一次，弹窗重开复用同一视图，不重新改绑原owner；同步目标计划由已保存主/节点原视图生成，阻止新主/待编辑/unknown并取首个顺序号段、实际JSON格式/循环范围，日期与父编码递归经原正式查询确认。根宿主统一持有readTarget闭包，日期输入走标准数据上下文、候选绑定完整空间键。查询/取消/保存/关闭/切日期均沿原资源视图；不得把暂存源命名视图或函数数组交页面另存草稿。未完成该UI及实服保存前不宣布初始化页完成，整体active。

### 2026-11-02 初始化原路径页面接线进行中
- 上轮5cd97419b已落原生初始化DataView核心，124项与实服13读0写读取/取消证据，属于progress。本轮按同一已授权总计划继续完整初始化页面，不缩成只读替代品。
- 已添加getCodeInitializationPlan：同一原主/节点DataView已Loaded且唯一、AppID/当前queryContext目标一致、无pending-create/编辑/dirty/unknown后才能开；节点身份、读取、JSON、段号唯一及类型均核，首个顺序号从实际JSON取Format/Incre/StartNo/EndNo并取有序循环前段。不把空字符串/null转换成默认0。循环end按现有服务源码允许等于当前段号，不额外猜业务禁令。
- 日期解析读取实际DateFormat，不用ParameterName显示标题；当前有时间段优先，否则按父编码顺序递归。专用initializationDateSource命名视图复用本次runtime正式模型查询，按原管理AppID+精确父ID核rowid和AppID，节点核CodeDesignID；不改原parents规则选择视图、也不覆盖当前主/节点。循环、缺失/跨应用父引用与未确认日期格式明确失败。来源JSON只读，不持另一份定义真源。5项计划测试含月份/日格式、保存守卫、无顺序段与父循环/跨应用，已先RED后GREEN。
- CodeInitializationWorkspace同一DataSet仅一次资源owner（LowcodeDataCode WeakMap工厂）；重开先核清洁旧资源再clear，复用原DataView而不改绑owner。range/date是本地static-data参数视图的原生编辑覆盖，不参加正式保存；本地参数取消用discardEditingRows，不能借强正式查询discardPendingChanges。日期更改前核候选清洁并clear旧结果，再由标准日期字段默认写入参数；参数editingChanged触发新日期查询；同值日期不clear/不重查。3项workspace测试覆盖重开、日期变化、草稿/关闭、只存初始化行及保留null归属。
- 原占位ui/dialogs/code-init-dialog.vue已删除，真实业务落参考原相对路径ui/code-init-dialog.vue，宿主直接import该业务文件，无路径包装壳或后端导航修改。主页面仅新增同步入口getPlan守卫及完整主viewKey传入，198行；不允许缺空间/错误模型/非default视图身份。弹窗按参考980宽、区间/日期/保存、前段/待用值表格和确定布局，用RendererDialog/Form/Table/Button、FieldDate/Text完整绑定参数/候选视图；没有候选数组/手传字段值/新保存器。待用值直接原生编辑，unknown期间日期与输入只读，保存按钮变核验；脏/unknown阻止普通关闭，显式取消或放弃关闭。4项组件测试含日期与保存、关闭保留/取消切日期、unknown不重放及同值日期保留。
- 当前16文件136项（新增2项根入口测试后最终另记）通过；两个focused lint错误（shadow及optional-chain）已修，正式ClassModel编译、完整verify/build由12729执行。真实初始化保存需要1主+固定/日期/顺序号3段+1分配=5条新的临时记录，超出已执行完毕的单固定串授权；异步问题待回答，等待不等于同意。期间只读/暂存取消继续，未写历史64行或重放sys_edit SaveView。整体目标active。
- 最终94528退出0：移动本仓新增共享hook到ui/dialogs/use-code-node-rule-dialog.ts并改父/日期弹窗导入，原生Vue目录及文件名均保持参考路径，ui文件10/10通过；没有为目录门禁挪动原生业务页或新增包装壳。此前55279通过主体检查后在目录上限11/10失败，不能算最后验收；94528的正式ClassModel再生成、完整verify（含49项ClassModel门禁）、build通过，最终16文件138项GREEN，git diff --check通过。exactOptionalPropertyTypes暴露now?:Date不能显式传undefined，已改为仅有clock时才传。
- 核过本次正式生成FieldDate指南的dataViewKey/readonly/format/dateType/valueFormat与RendererTable.maxHeight/children、FieldText.showCellControl合同；新页按这些公共属性消费，组件测试验证实际取值与回写，不以传入props本身冒充接线。公开数据层无新声明变化，原初始化源代码/权限规则保持上轮已验证合同。
- 实服浏览器原标签5的未保存入口守卫通过：正常当前DataSchemaManage→新增原生草稿→初始化数据，显示“请先保存当前编码设计及分段修改，再设置编码初始值”，没有打开占位页或初始化弹窗；未点保存，随后显式放弃并关闭回目录，markHandoff。截图artifacts/data-chain-smoke/code-initialization-unsaved-guard.jpg。开发HMR曾在前一空草稿加载时重载，最终稳定源码重新执行守卫与显式丢弃，不把前次中断操作当验收。证据evidence/data-chain-smoke/2026-11-02-code-initialization-ui-audit.json。
- 初始化完整实服UI和保存仍待5条临时记录授权回复，不以10余分钟等待推定同意。准备脚本artifacts/data-chain-smoke/code-initialization-ui-fixture.mts，显式allowInitializationFixture及INIT前缀/新ID，seed只原DataSet写1主+固定/日期/顺序号3节点，独立回读后退出；inspect精确目标/ID/日期/Code读取，cleanup只原查询按分配→三个节点→主定义分阶段删除并独立核空，未知原owner保留、不重放。脚本本轮未运行，无该组临时记录已创建的声明。
- 当前页面接线快照提交推送，完整布局目视对照、真实日期切换/初始化保存及最小值null、原台账其余架构缺口继续，不称整页/全架构全部通过；整体目标active。

- 最终43850快照：新增NodeNo=null不可被Number(null)误判为0的回归，先RED后修复，保留合法数字0。最终16文件139项通过；正式ClassModel重新生成、完整verify及build日志均完成通过（init-ui-*-complete.log），替代此前138项快照。旧终端句柄已回收，直接核对落盘日志末尾确认结果，没有重启测试或重放实服写入。五条新临时记录授权仍待回复，准备脚本未运行；现提交前端初始化接线检查点，整体目标继续active。

### 2026-11-02 编码示例链路实服核查
- 上轮4b57f3fa9已提交并推送，属于有效progress；本轮未将等待五条临时数据授权当作同意，未运行初始化seed脚本，转向同一编码页尚缺的示例完整链路。
- 固定参考1147b00ee的data-code-editor-page.vue和use-data-code-editor-page.ts:583-638：刷新先核名称/业务表及非空分段，用当前编辑分段按NodeNo排序调用DataCodeEdit.refreshExample，成功仅更新CodeExample草稿，保存设计时才落库；失败保留原示例，loadRevision/active拒绝过期返回。原参考api.create(designer.code,test-code)只是服务路由抽象，不等于本仓已接SPARK data，也不能直接搬入业务Vue。
- 追至正式路由POST /Codeing/TestGetCodeString/{busTableRowid}，请求根codeNodesList；Java CodeNodesList的JsonProperty验证实际名称，不照抄Controller注释中的nodes/type/value示例。Java实现testGetCodeString先查业务表、库和第一行业务数据，按段号排序，固定/日期/顺序/父引用各按示例分支计算；顺序号isExample在持久分配分支前返回，父编码示例读取已有CodeExample而不递归正式取号。仅为本地源码推断，不修改/编译/启动Java，不据此宣称实服全能力。
- 实服先沿本仓原DataSet读取正式主/节点/字典及可读BusTableRowid，然后诊断调用固定字符串示例，HTTP200/Code200且Result字符串与输入一致；再发送固定串+yyyyMMdd日期+001-999/Incre2顺序号的纯请求配置，返回符合固定前缀+8位日期+001。总计3次函数POST，0次CRUD、0次正式GetCodeString取号；未新增或保存设计记录。函数诊断使用fetch，不能把它描述为业务页已接DataView。
- 首次组合前后查询误沿default的CodeDesignID+空NodeDesignId范围，返回0，证据不足；随后在同一临时只读实例中按精确当前CodeDesignID查询全部64条正式分配记录，再调用同一示例函数并重新查询，64条完整返回值排序比较未变。未重挂null节点归属、未写64条，未以空查询假称完整基线。证据evidence/data-chain-smoke/2026-11-02-code-example-service-audit.json；结果不证明其他类型/其他范围绝无副作用。
- 已定位下一实施链：当前生效主/分段DataView（含未保存编辑）→数据层语义示例查询→原函数→目标及编辑版本仍匹配→原主DataView.CodeExample编辑覆盖→原saveDataCodeDesign持久化。固定串须从当前ParameterName编译，不能发送保存前过期JSON；失败、换目标、权限变化和并发修改都不得覆盖原草稿。当前生产编辑器仍只有只读CodeExample，没有刷新入口，本轮只确认实服合同与断点，不称恢复完成。其余全架构缺口继续按原台账；sys_edit未知保存未重放，整体目标active。

### 2026-11-02 编码示例原生DataView断链修复
- 上轮7fd8a576a已实证示例函数可用，本轮依据同一整体批准计划恢复刷新链，不改变后端、不扩大权限、不执行五条尚未授权的初始化fixture。using-superpowers/executing-plans/TDD/verification-before-completion用于本轮执行；独立只读review_code_example按executing-plans末尾审查要求核全改动，未发现确定缺陷，未代替本轮实际验证。
- CodeExampleClient仅实现已实测POST /api/Codeing/TestGetCodeString/{busTableId}及codeNodesList请求根、字符串Result，原执行头+固定场景；捕获token和headers副本，原对象在await期间被原地修改租户/token也会STALE拒绝。保留业务错误，不把对象结果猜成字符串，不重试CRUD或正式取号。包合同3测试先缺模块RED再GREEN。
- getCodeExamplePlan从原主/节点DataView读取当前编辑覆盖，核场景、唯一currentRow、查询应用/编码身份、可读名称/业务表/CodeExample、原CodeExample可写及节点归属。节点按实际类型字典解析，拒绝空/null/重复/非法序号、不可读/无效规则JSON；固定字符串由本次ParameterName编译到请求JSON，其他规则原样语义序列化，按NodeNo排序，不修改节点草稿或另造记录。
- 同一DataSet的CodeExampleWorkspace由LowcodeDataCode.example WeakMap复用；新增code-example/TestGetCodeString语义资源CodeExamplePreview，只有一次查询结果，没有后端伪模型或可编辑副本。原生DataView.refresh进入数据层client，结果只读且无增删改权限；异步前后重核业务签名、当前正式权限、原CodeExample草稿值和生命周期，符合后才updateEditingValue写回原Base_CodeDesign。失败保留原示例，后续明确刷新才再查询；原saveDataCodeDesign才提交主/节点变更，原discardPendingChanges取消示例。
- 原生编辑页新增完整mainKey绑定的标准RendererButton“刷新示例”，由已有saving/loading及离开守卫管理操作锁定；没有页面HTTP/候选数组/新保存入口。正式ClassModel编译刷新后查RendererButton的dataViewKey/disabled/label及实现click合同，再接按钮；Vue标准FieldText显示原CodeExample覆盖。组件测试先缺factory RED，再验证点击→原主草稿→标准字段显示→取消恢复，0保存。
- 相关18文件153测试通过：覆盖当前规则编译/只在设计保存时持久化、单独取消保留节点编辑、节点/示例/应用并发改变及实例释放时迟到响应不覆盖、服务失败/明确重试、原查询响应中CodeExample不可写和节点JSON脱敏时0函数调用。源码lint已过。完整门禁第一轮发现rows.includes(row)推断过窄的TS2345，已显式DataRow[]修复，当前33125正在重新生成ClassModel并执行verify/build，不把首轮失败算通过。
- 新生产接线实服烟测（非仅诊断fetch）成功：原DataSet/PageRuntime装配当前真实3节点→CodeExamplePreview.refresh→CodeExampleClient HTTP→原主CodeExample草稿匹配→原主取消→独立主定义回读及精确编码所属64条分配记录回读均不变。19正式读取+1函数POST，0CRUD、0正式取号、0保存，结果字符串只记录长度6，不泄漏业务值。证据evidence/data-chain-smoke/2026-11-02-code-example-workspace-audit.json。代码类型注解修正不改变此运行逻辑。
- 实服CodeExample真实持久化、当前应用完整浏览器布局及五条初始化fixture仍需后续验证，本轮没有借读/取消证明落库；正式保存链以同一原查询权限夹具核验。sys_edit SaveView未知继续不重放，其余全架构缺口继续按唯一台账推进；整体目标active。

- 最终33125退出0：正式ClassModel重新编译生成、完整verify（类型检查、全仓lint、规则及ClassModel检查）、build全部通过；目录及page-thin门禁通过。18文件153项相关测试通过，独立只读审查未发现确定缺陷；证据JSON同步最终门禁状态。首轮TS2345失败日志保留为历史，不能替代最终通过快照。本轮按已授权提交/推送检查点，整体目标仍active，不声称全架构/整页已完成。

### 2026-11-02 五条授权临时记录实服初始化闭环与日期断链修复
- 上轮40dfcb419已推送，属于有效progress。本轮用户明确回复“允许创建、验证并清理这5条临时记录”，不再等待/重复询问；以同一D99/DataSchemaManage执行应用、原868E编码DataSet新建SMOKE_DATA_CHAIN_INIT_1793626530494，主ID34D948423536420C8EA5AADC84F2590B；固定/日期/顺序号节点389A2D3075C7DE72FD233735B8702E90、EEE099084C21EFB2C6BCBF9DC286838F、D76AB60E1604115F50C772B84507E364，最后只生成一条分配9EDF77A3462B67831CF50DDA24EB594E。seed原主保存→节点新增保存→新PageRuntime独立回读通过（40读2写）；不触碰已有业务定义。
- 真浏览器沿原目录应用选择→选中标记行→方案设计→初始化数据发现新断链，尚未分配写入时停下：date=20261102的GET返回日期段+202611020101，date=2026-11-02返回20261102；同一已保存yyyyMMdd规则下的4个GET还核2026-11/2026各补默认日/月。源码DateUtil.formatDate按非数字分隔，8位紧凑字符串被当作整年，此为原参考valueFormat与displayFormat相同的真实缺陷，不按错误参考照搬，也不改Java。
- TDD新增3个RED覆盖yyyyMMdd显示/ISO日请求、yyyyMM显示/分隔月请求、yy显示/完整四位年请求；初始化日期合同增加valueFormat，与format分开，FieldDate沿标准valueFormat写入原输入DataView（YYYY-MM-DD / YYYY-MM / YYYY），传入原GET，服务端按DateFormat生成真正业务前段。旧测试中的紧凑请求断言改为实证合同，fixture模拟服务端输出时去除请求分隔符，不改变持久前段A202611。16项日期/工作区/组件测试先RED后GREEN；未增加第二草稿或页面日期转换请求旁路。
- 浏览器修复后重新选择同一已存临时记录（HMR重载清了目录选择，未重建记录），初始化展示SMOKE20261102/001；输入005后日期与普通关闭锁定，一次原保存确认，独立新实例检查物理Code003/节点归属/前段/唯一真实ID通过（9读0写）。再改007一次原保存确认，独立回读同一ID物理Code005通过；暂存009期间日期锁定，原取消恢复007；切20261103查询SMOKE20261103/001不保存，再切原日期回读007。没有第二条分配，没有未知重放。
- 在同一已授权临时主定义上追加相邻示例闭环，无新增记录：真实“刷新示例”得到SMOKE20261102001→原“保存设计”保存后返回目录→第三个独立新实例核原主CodeExample已落库、同一分配仍Code005（9读0写）。因此上一轮“示例持久化仅夹具验证”的缺口现已补实服证据；不扩展为任意业务字段来源/父编码或全页面1:1通过。
- 清理严格按原查询与权限：分配删除保存并回读0→精确3节点删除保存并回读0→主定义删除保存并回读主/分配0，13读3写、3确认保存、cleanupConfirmed=true、unknownOwnerRetained=false；最终浏览器目录刷新No Data并保存截图。总对象严格5条；脚本测得写请求5（seed2+cleanup3），另浏览器明确点击初始化保存2次、主设计保存1次，浏览器网络请求数量未独立仪表化，不伪称全程测得8个HTTP请求。0未知写重放。
- 完整证据evidence/data-chain-smoke/2026-11-02-code-initialization-live-lifecycle-audit.json，含独立seed/inspect/cleanup回执及日期GET差异；旧初始化UI/示例workspace快照增加followUpAudit指向新证据，旧时间点的“待授权/未落库”限制不当作当前状态。截图artifacts/data-chain-smoke/code-initialization-live-save.jpg、code-example-live-design-save.jpg、code-initialization-live-cleanup.jpg。
- 最终94018退出0：正式ClassModel重新生成、完整verify、build全部通过；34013的18文件156项相关测试通过。按executing-plans要求review_init_date独立只读审查整组日期改动，未发现确定缺陷，未代替主会话实服证据。无后端修改、无权限扩展、无原sys_edit SaveView重放；后者仍未确认。初始化最小值null、其他格式/父链/多顺序号的真实写入及整页视觉仍未验，不能称整个编码或全架构通过。
- 本轮另核到下一处真实源码断点（尚未修复）：data-code-editor-page.vue:132的时间/父编码openRule仍读owner['BusTableRowid']基线，而业务表选择applyCodeBusinessTable已把新ID写入原主getEditingRow；未保存新表时规则字段目录会继续沿旧表查询。共享use-code-node-rule-dialog.current也没有对主视图当前有效业务表重核。下一步先用当前原生主视图暂存新表、开时间/父规则的测试复现，再统一读取有效业务身份并拒绝打开后目标变更；不为它新建业务记录。原选择器四面板/筛选/回显差距继续登记，未用今日日期修复掩盖。整体目标active。

### 2026-11-02 业务表编辑覆盖到日期/父规则的断链修复中
- 上轮2cf14bdb5实服五条临时记录完整清理并推送属于progress。本轮沿同一批准计划推进，不重建已清理fixture，不更改后端与权限。
- 参考1147b00ee的handleChooseParameter与原生模板以当前formData.BusTableRowid传日期/父编码，目标是当前编辑值；当前根页openRule仍取owner基线，已由两个根页真实标准组件测试复现T_NEW暂存后仍传T1。共享规则弹窗也在主有效业务表改为T2后继续确认旧目录，两个time/parent回归RED；共4失败、26原项通过。
- 本次影响面：data-code领域新增rule-target统一核当前主/节点查询身份与有效业务表；根页按此传目标，现有共享规则hook在打开、异步返回、写入/确认时复核同一目标及类型，字段确认核原选项视图的表归属。测试继续沿原DataSet编辑覆盖、查询权限与检查点；不添加页面状态真源、缓存或保存器。取消须保留打开前主/节点无关编辑。所需公共API已有getEditingRow/fieldAccess/queryContext，标准组件及属性无新增。
- 新rule-target已实现：入口及共享规则hook从同一原DataSet/DataView核主/节点真实modelBinding、查询应用/编码身份、原字段读取权限与当前编辑覆盖；原主rows保持基线，BusTableRowid使用getEditingRow的有效值。未把可读当可写、未新增权限或实体。节点类型现在在每次规则写入/确认时重核，字段目录的queryContext及候选tblid必须匹配捕获目标。
- 首轮4回归GREEN后补延迟字段响应，RED证实旧目标变化后仍多发一次父编码查询（2次主表读取而非1次）；字段await后立即current()，不再为失效目标继续父查询。主业务表已改后取消只恢复原节点检查点，保留主T2编辑。两个正式查询响应夹具覆盖主BusTableRowid脱敏与可读字段tblid错误；无新增角色分支或模拟前端授权。
- 首轮权限测试实际被节点重查清当前行更早拦下，不能算字段权限已覆盖；改为等待正式节点新查询Loaded并原生选中N1后，确实走主业务表不可读拒绝。审查review_rule_target指出原hook.cancel在重查导致DATA_VIEW_CHECKPOINT_STALE后无法关闭；补测试RED复现，随后只对明确STALE且主/节点均Loaded、非mutating、非unknown释放旧检查点并关闭，不恢复旧字段。断言新查询后的ParameterName草稿保留，原新查询及其他编辑不被覆盖。
- 完整门禁第一轮88290因使用DataView私有getRowById及一个测试map回调隐式any失败；现改用公开rows+getPkKey及DataRow注解。先前实服运行虽可调用TS私有方法，不作为公共API合同通过；最终源码已按公开API重新实测，不能用首轮日志冒充通过。
- 最终相关95099退出0，18文件163项通过。实际服务原DataSet/PageRuntime额外按需装配34B来源空间，沿正式应用/数据库/表/字段级联选择唯一Base_CodeNodeDesign（10CEED2E242C4DB1872964D30BCB2FDA），原applyCodeBusinessTable暂存3项映射→新helper读取有效ID→原Base_TblField查询返回18字段且tblid全匹配→原主取消恢复旧目标→正式独立回读原主未变，33读0函数POST/0CRUD/0保存。没有新造测试记录，也没有业务持久化；证据evidence/data-chain-smoke/2026-11-02-code-rule-business-target-audit.json。
- review_rule_target只读整体复核及新增取消修复复核未发现新增确定缺陷；不替代主会话实服。最终48280正在正式ClassModel生成/完整verify/build，结束后补最终状态。两类弹窗交互由真实标准组件挂载及原查询权限夹具验证，本轮实服验证原生有效值/查询/取消，不把它说成实服浏览器两弹窗持久化通过。原选择器布局/筛选/回显与sys_edit未知SaveView等全架构缺口仍在，整体目标active。

- 最终48280退出0，正式ClassModel重新生成、完整verify及build全部通过，目录/page-thin门禁通过；95099的163项已通过。证据JSON补最终门禁，当前只提交本轮规则有效业务目标及失效检查点取消修复，整体目标仍active；未触碰后端、未扩大权限、未重放sys_edit。

<a id="appworks-ai-production-plan-20261102"></a>
### 2026-11-02 APPWorks 全量迁移方案与 AI 工艺/工位执行总表

> **执行者：**按本节逐工作包使用 `superpowers:executing-plans`；需要跨边界裁决或完整复核时使用高阶模型。工位表示职责和交付步骤，不是前端权限角色，也不先建设新的 Agent 平台。本节及其工作卡替代 2026-11-01 的旧执行队列，历史已验结果不清零；原删除事实及未确认提交继续保留。

**目标。**以固定参考 APPWorks 的完整业务链为主线，按本仓对象及正式服务合同恢复整页与下游消费；通过烟测持续定位、修复、回读和核销，直到有效范围全部闭环。当前用户增加“利用高阶模型，按 AI 工艺流程＋AI 工位组织完整可行方案”，因此先固定范围、依赖、验收和下一批工作卡，再执行；不继续用一连串小补丁代替完整页面交付。

**分析来源。**已实际委派高阶模型 `gpt-6-astra / high`，只读检查固定参考、本仓 AGENTS、运行数据链与近期证据；主控交叉核查后采纳其业务包、工位及排程建议。模型建议不是产品事实源。以下已证事实来自代码/文件，服务结果来自原烟测时间点，本轮未重跑全部线上页面。

**方案及代码栈。**Vue 原生系统页先恢复完整业务语义，使用本仓 spark-component、spark-data、spark-project-model、spark-lowcode-api；随后在同一数据合同上推进 rule.json / script.js / style.css ＋场景共享 pagedata.json。原生页与四文件分开标记完成阶段；不能用整页 Vue 包装壳冒充四文件，也不能因原生页可用便永久取消配置化目标。

**正式依据。**AGENTS.md 0.2—0.7；docs/architecture/DATAFLOW_ARCHITECTURE.md；docs/guides/resource-topic-template.md；packages/spark-data/src/dataset.ts、data-view.ts、core/data-view-key.ts；packages/spark-project-model/src/page/runtime-page.ts、page/page-tool.ts、scenario/scenario-definition-resource.ts；本节引用的固定参考路径、正式模型/JSDoc及实服证据。本文是执行约束，不替代上述产品真源。

#### 一、范围冻结及当前事实

本轮机器清点：`evidence/data-chain-smoke/2026-11-02-appworks-migration-inventory.json`，编制代码基线 `59d849f84f80f1f4ee7eacb551934c8ac8c253c7`，参考固定 `1147b00ee53a1476d4ee715c61368b453a215192`。

| 清点对象 | 当前值 | 如何使用 |
| --- | --- | --- |
| 参考 apps/appworks/src/ui | 238文件，116 Vue，其中 features 93 Vue | 包含页面、弹窗、宿主及窄组件，逐项归属工作包，不按文件机械搬运 |
| 参考按 page.vue 命名的文件 | 45 | 仅命名统计；另有 list.vue、非 feature 报表页等，不作为全部功能分母 |
| 本仓 src/views | 96 Vue；与全部参考 Vue 精确同路径31 | 同路径不证明功能成立，不计算“31/116迁移完成率” |
| 本仓蓝图与注册 | 85记录、42条有URL、发布26节点/18 URL、37注册项；42 URL中18已注册、24未注册 | 发布入口是本轮可达性子集；未发布页面仍登记，不借发布状态静默删需求 |
| 仓内正式场景资源 | 16，见config/applications/appworks.json | 场景数与完整页面数不同；以当前配置核实，不再引用早期4/7场景旧结论 |
| 已注册URL的原路径对齐 | 16条对齐；应用管理和缓存管理2条错落点 | 原URL分别仍指src/views/app/AppList.vue、CacheManager.vue；随整页迁移真实实现，不补空包装壳 |

有效范围是“参考 APPWorks 业务语义＋本仓已经接入的相关专题与平台运行底座”的并集。参考非 feature 的 views、宿主和公共组件必须分类：真业务页纳入相应包，宿主/适配入口核导航及生命周期，通用组件按本仓标准能力复用或替换；不把116 Vue都当独立页面，也不漏掉其中真业务。平台登录、首页、示例属于底座回归，不与业务迁移完成率混算。PDF是本仓既有专题，参考没有 features/.../pdf-inspect 原生页，不伪称它有1:1参考页面；其业务合同须从实际消费者与正式API核定。

权限专题继续遵守0.3的当前暂缓指令：已有查询/保存守卫保持；功能标签和授权配置保留；不引入角色判断。参考角色页、空间授权、导航授权及企业申请中涉及新授权接线的分支逐项标记“暂缓＋用户依据”，不记通过，不自动扩大本阶段。最终交付必须披露暂缓边界，不能以它们已通过宣称完整产品验收。

#### 二、路线裁决与对象/持久化映射

采用“先完整语义和服务可行性，再按原路径恢复，最后补细节和推广配置化”。不采用整页拷贝、仅换控件名、逐按钮补丁、复用业务层旧HTTP owner，或先造AI生成平台的路线。

```mermaid
flowchart LR
  A[固定参考业务与下游] --> B[用例合同与实际服务核查]
  B --> C[DataTable及字段资源策划]
  C --> D[ClassModel目录 概要 指南]
  D --> E[原路径标准组件与配置]
  E --> F[按消费创建DataView及显式级联]
  F --> G[原DataSet提交及来源回读]
  G --> H[重开 下游消费 整页验收]
  H -->|新断点| B
```

| 语义/对象 | 本仓唯一责任 | 不可替代的验证 |
| --- | --- | --- |
| 空间、模型、字段 | DataSet → DataTable → columns；已有正式DB记录仍为真源 | 空间/模型ID、正式名称、来源及字段映射唯一，不能重存一份元模型JSON |
| 参考元模型与前端模型 | 合并为一个DataTable | 不保留双定义；原分栏不决定领域归属 |
| 列表、详情、选项、请求与预览 | 所属模型下按消费创建命名DataView | 查询输入、输出、过滤排序分页、值/当前/选择及编辑隔离分别验证 |
| 稳定模型关系 | 原生resourceRelations完整端点和filterExpression | 不把Base_DataModel_Relation或depType自动当同一合同 |
| 页面联动 | 显式viewCascades/原生绑定 | 不是由模型关系或控件类型自动推导；空值、迟到响应、取消须验证 |
| DB与pagedata | DB保正式空间/模型/字段；pagedata保模型引用、视图及原生配置 | 统一经DataView/DataSet，资源适配内部执行IO；分别确认，不承诺跨来源事务 |
| UI与数据 | 标准数据容器绑定完整“空间ID@模型名称@视图名称”，标准字段子组件绑定字段/成员 | 实际读写覆盖和权限生效，不能页面手传数组、忽略空间或退回首模型 |
| 设计与数据维护 | 独立界面、入口及提交范围 | 数据页消费已保存设计；保存设计不夹带业务条目，反之亦然 |
| 示例、初始化、流程测试等命令 | 明确领域编排或数据层语义资源 | 函数名称或HTTP方法不能证明无副作用；先核前置、目标、回执和恢复 |
| 四文件 | 工具结构/交互/样式三文件＋场景共享pagedata | 配置实际驱动运行；下一页复用相同公共链，不为每页复制一套状态 |

代码实施必须保留：普通保存只提交已加载、已修改的视图/记录；未加载不等于删除，不为普通保存核全目录。新增公共能力须证明阻断当前业务，补在spark-data或标准组件并删除替代逻辑。聚合按既定后端查询范围和权限执行，不在浏览器拉全数据统计。Java仍只读参考，不修改、启动、编译或部署，不凭源码推断服务已支持。

#### 三、AI工艺与工位

每个工位产生能交给下一工位的具体产物，全部挂同一工作包卡。工位可以由本会话依次承担；研究/评审按用户要求使用高阶模型，实施保持单写者。高阶模型用于语义、跨边界裁决、复杂根因及整包审查，不为每个字段重复启动完整分析。

| 工位 | 输入 | 交付物 | 质量门与返工 |
| --- | --- | --- | --- |
| 范围与语义 | 固定参考UI、配套TS/API、导航、下游 | 用例表；原事实/目标/缺陷/待核实四类依据 | 输入输出、取消、失败、持久结果、消费者任一缺失，退回补读 |
| 数据策划 | 用例及本仓对象合同 | 模型/字段/资源映射，参数、稳定关系，设计/数据提交边界 | 身份混用、双真源、猜默认值，退回语义工位 |
| 服务可行性 | 准确目标、正式接口/模型 | 实服只读证据；可写范围；服务/数据/环境阻塞 | 本地Java和夹具与实服分列；缺协议不造接口，保留阻塞并继续可执行分支 |
| 标准能力查询 | 数据策划及交互需求 | ClassModel目录→成员概要→所属模型指南使用记录 | 源码/公开声明变化先正式生成；缺项分清过期、投影遗漏、真实缺口 |
| 页面与配置设计 | 上述合同 | 原路径完整布局、标准子组件、命名视图、显式级联、专有命令 | 明确配置/公共能力/领域差异，不包住整页参考Vue，不另开数据链 |
| 成组实现 | 冻结工作卡、影响文件与验收 | 原DataView链上的实现，必要公共扩展，删除被替代逻辑 | 一名写者；失败按根因退回责任工位，不无限追加小补丁当交付 |
| 针对性验证 | 当前快照及合同 | 有意义的RED/GREEN、相关回归、生成/verify/build | 不用测试数量证明业务等价；普通可逆文档不强造测试 |
| 实服整页验收 | 正常入口、授权会话/隔离目标 | UI读/改/取消/保存、独立回读、重开及下游证据 | 数据库与文件分别确认；未知不重放；清理只有精确授权对象 |
| 独立复核与交付 | 冻结差异及完整矩阵 | 页面结论、剩余阻塞、提交推送、下一工作卡 | 每条需求都有当前证据才核销；历史部分通过不顶替整页结论 |

**工位交接最小卡。**工作包/用例ID；固定参考文件及提交；本仓准确文件；输入身份；现有接口及来源；前置/校验；读取、变更、取消及提交范围；预期可见/持久输出；下游消费者；ClassModel依据；失败/部分成功/未知状态；RED或烟测失败；实施步骤；相关测试命令；实服样本边界与清理；证据路径；当前状态/下一责任工位。凭据及原始权限载荷不入卡。

工位不是新应用功能，不为实施本方案先开发调度器、提示词系统或第二套模型目录。正式编译器、ClassModel、PageRuntime与数据层是现成执行能力。每包只冻结一组合同和一张矩阵，不为每个按钮新建审批或总计划；已有明确授权持续有效，超出具体写入范围才准备完整可审脚本并一次说明差异。

#### 四、全范围工作包与依赖

此表是完整范围目录；文件逐项清单以本节机器清点为附件。新建业务Vue落固定参考的同一相对路径，现存窄组件可在所属领域增补。未实现包的准确API/函数签名由数据与服务工位核定，不在总计划中冒充已存在。

| 工作包 | 固定参考/本仓落点 | 完整交付边界与当前起点 |
| --- | --- | --- |
| 宿主与系统入口 | src/main.ts、lowcode-runtime.ts、vue-page-registry.ts、config/navigation、PageRuntime | 应用/节点/工具/场景身份、原URL、隐藏编辑入口、多空间绑定、切换释放；37注册/18发布仅入口基线 |
| 应用、菜单与蓝图 | features/application/application-manager、data-menu、application-context、application-function-management；本仓project-blueprint及AppList | 应用及来源关系→菜单/功能标签/工具配置→发布入口→页面消费；真实业务迁移原路径，授权接线分支暂缓 |
| 企业与应用申请 | features/application/enterprise-regist-manager、enterprise-app-auth-application | 登记/申请/处理等实际状态流逐项核定；新授权接线与其他可恢复业务分支分开标记 |
| 数据空间目录与设计 | features/data-platform/data-set-management；src/platform-adapters/data-space；config/pages/data-platform | 单目标设计、字段/模型/视图、两类关系、参数、布局、DB＋文件保存及重开；下游真实运行消费才闭环 |
| 数据库与表视图 | features/data-platform/database-management | 服务器/数据库→表视图/字段→模型来源→正式查询；连接/物理DDL命令先核实际副作用和可用合同 |
| 字典 | structured-config/data-dictionary；dictionary/resource.ts | 独立设计与六字段条目维护、标题与编码类型、选项消费、引用/删除完整性；32修复已回读不重复执行 |
| 维度设计 | structured-config/dimension-definition/ui/dimension-design-page.vue及dimension-rule-editor.vue | 补完整原业务语义与消费者，不能以蓝图中的维度编辑片段当原页面已迁移 |
| 编码 | structured-config/data-code；已有18文件相关测试组 | 五类现已核类型：分类/固定/日期/顺序/父级；成组核选择器、分类、分段、示例、初始化及实际使用。已验CRUD/示例落库/五条清理/日期wire/有效目标不重做 |
| 逻辑视图 | structured-config/logic-view及logic-view资源 | 原画布、来源、字段、函数、参数、输出、预览、保存重开与运行模型消费；SaveView未知保持开放 |
| 数据工作流 | structured-config/workflow-definition，Base_WorkflowDefinition，5E967目录/0DD8设计 | 查询/操作/API等节点、输入输出、连线、布局、取消、分阶段保存、单节点/整流测试；原节点首次绑定、操作CRUD及声明命令已有分项证据；目录领码与剩余整页验收仍开放 |
| JSON与文件管理 | semi-structured/json-data；参考views/FileDataManager及本仓文件资源 | 目录/原文实服两端已分项闭环，JSON来源模型1+6定义已验、运行被Base_JsonData权限拒绝；FileManager已定位登记，正式来源查询0条、原导航plan/conid空；引用特定拒删/运行消费及完整包仍开放 |
| Excel导入 | semi-structured/excel-import；Base_Import_solution；0F93设计 | 目标表与字段、父子节点/替换、过滤排序、Sheet布局、转换规则、保存重开→真实导入/导出消费；不能以JSON文本框代替完整业务交互 |
| PDF专题 | 本仓semi-structured/pdf-inspect；Base_FileInspectConfig | 本仓既有专题的规则、目标、保存及实际识别消费者；参考来源待逐项核，不发明不存在的参考原生PDF页 |
| 外部服务/API | integration/api-management及api-provider/config/interface资源 | 服务商→请求方案→接口/输入输出→保存重开→模型/页面调用；数据维护与真实外部副作用分别核定 |
| 报表 | features/integration/report及views/ReportManage | 目录、模板/数据源、设计、预览及消费；缺服务/运行加载合同即明确受阻，不用导出空文件假通过 |
| 业务审批流程 | features/workflow/flow-model、flow-runtime、flow-append-user | 流程模型/设计→启动→任务推进→详情、移动入口及追加处理人；与数据工作流分开，不能互相核销 |
| 组织、岗位与用户 | features/organization | 组织树、岗位、人员、租户等原数据维护与实际状态；不建立前端角色授权算法，通知/账号副作用先核目标范围 |
| 系统运维 | features/system/cache-management、bug-manage、data-recovery、flow-monitor | 状态读取、精确命令、真实结果、恢复和监控；缓存页也要原路径真实迁移，不能仅换注册映射 |
| 治理与授权裁决 | features/governance及data-set-auth、企业授权分支 | 逐分支保留功能配置与服务端结果；参考角色逻辑不照搬；新增权限接线仍暂缓，不记为通过或悄悄删除 |
| 工作台与四文件推广 | 本仓开发工作台、ProjectWorkspace、PageTool、spark-ai/ClassModel，参考公共宿主/组件 | 工具与场景配置生成/编辑→保存重开→运行与多页复用；附件/正文等未证消费保留缺口，不先另建AI平台 |

**依赖规则。**所有包依赖其实际使用的入口、身份、DataSet与标准组件合同；依赖“所需能力已有证据”，不强迫全部上游功能完成后才允许下游，也不在普通运行保存时核全依赖。数据空间/数据库提供模型来源；字典/维度/API为编码、逻辑、流程、Excel等提供资源；工具和菜单消费已保存场景；业务审批引擎是单独执行合同。

**排程规则。**同一时间只有一个业务包写入主线；可以并行只读研究或服务阻塞核查。共享阻断先修，随后按完整页面/用例交付。一个外部阻塞只挂其依赖分支，其他可执行工作包继续；同输入、同代码、同服务状态不反复跑已绿项冒充进展。每个包开始就一次列全交互及验收，不每次发现按钮才把它加入目标。

#### 五、烟测、证据和完成判据

每页矩阵至少覆盖：正常入口/身份 → 正式读取及归属/分页 → 筛选排序选择 → 打开/默认值/联动 → 编辑及局部取消 → 变化集合与保存 → 同目标独立回读 → 新PageRuntime重开 → 下游真实消费 → 换应用/空间/记录及迟到响应 → 权限变化 → 明确失败/部分成功/未知 → 精确清理。

证据字段为：目标提交、固定参考提交、页面/用例、执行应用、导航节点/工具、场景、模型、视图、目标记录、操作/输入、预期/实际、来源回执、独立回读/重开/消费者、清理、证据文件、当前责任层。无账号密码/token/原始权限凭据。

矩阵状态：未调查、语义已核、本地通过、实服读取通过、实服写回通过、整页闭环；另记录前端失败、服务受阻、数据待核、环境受阻、结果未知、用户暂缓、不适用＋合同依据。夹具与实服分列；路径存在、测试通过、HTTP200、成功提示、JSON已保存均不能单独升格整页闭环。

每个业务页以正式页面路径为稳定键，另设“原生业务闭环”“四文件配置化闭环”“已保存场景/下游消费者”三列独立状态。原生闭环可以阶段交付，但不核销四文件目标；四文件推广必须列对应页面、复用能力及实际消费者，不能成为无期限的笼统尾项。每族先用样板证明两种表达消费同一数据合同及下一页复用，再扩面；纯宿主/窄交互可记不适用，但须有合同依据，业务整页不能借宿主分类免验。

| 质量门 | 必须成立 | 不成立时处理 |
| --- | --- | --- |
| 语义门 | 全操作、输入输出、前置/取消/失败、持久和消费者已核 | 退语义/数据策划，不凭原AI代码或已有错误数据推默认值 |
| 合同门 | 原身份、来源、权限、组件/资源API确可承接 | 公共缺口按影响面补齐；服务未知或不可用明确挂起分支 |
| 实现门 | 单一编辑真源、标准绑定、按需加载/变化保存、旧替代逻辑删除 | 修责任层，不能加旁路“先跑起来” |
| 本地门 | 必要RED/GREEN、相关根/包回归、正式生成、verify/build | 核最后实际源码快照；中途失败/旧日志不算最终结果 |
| 实服门 | 正常页面读写、真实回执、独立读/重开、下游消费、原权限及清理 | 未授权写入先准备精确范围；未知沿原owner核验，不重放 |
| 交付门 | 完整工作包矩阵逐项证明，必要独立复核，提交推送同HEAD | 保留开放/受阻/暂缓；不以单个切片结题 |

现有外部/数据阻塞单独追踪，不通过改前端掩盖：sys_edit（D0624BDE07FA475B90D5653994A6493D）单次SaveView返回成功而原/独立GetView仍基线，原marker没有读到，0重放/0恢复写；最新证据为2026-11-02-logic-design-readonly-followup.json。此前审计822个字典来源模型、130项查询失败，随后32项经用户授权修复并逐项元数据回读/消费者查询通过，另98项未核销；不能把32项再次列为待修。逻辑16设计中12项GetView1003、关系26条/3空间含14空端点、个别模型/来源缺失等沿各自证据核当前身份/范围，不自动删除、猜同名来源或重挂。上述数字是对应烟测时点，不是本轮线上复验的新统计。

核心命令按包及影响面选择，不每个微小改动全仓重复：`pnpm exec vitest run <本包tests及受影响packages测试>`；公开声明变化先 `pnpm run generate:class-model-surface`，再查ClassModel；冻结包执行 `pnpm run verify` 和 `pnpm run build`，公共底座变动扩大对应根/包回归。原生系统页、工具运行、文件和DB来源均需实际消费者证据。文档/清点变更运行文档与清单核对，不伪造业务测试。

全目标完成须有效范围所有完整页面及跨页消费有当前证据，所有要求逐项审计，原未知提交有权威结果，授权样本清理，公开声明和门禁正确。受阻、未知、未运行都不是通过；用户暂缓专题保留阶段范围声明，不由AI自行恢复或核销。目前明确未完成。

#### 六、下一批按部就班工作卡

**当前卡：数据工作流完整节点业务包（implementing）。**总方案已批准并执行，生产源码检查点为8be226ce0。基础定义与触发表/条件/操作方式/时间类型/Cron已分别完成真实保存、独立回读、重开及临时记录清理；不代表工作流整页或执行完成。下一动作是查询节点的“创建/选择来源→模型与字段→输入输出映射→范围保存/取消/重开”完整闭环，详见下述工作卡和本台账最新证据。用户已持续授权烟测完整CRUD，不再逐夹具人工确认；保留原权限、unknown不重放与测试记录精确清理。正式新建领码顺序、启用执行、层次输出消费者等仍独立开放。

**下一主线：数据工作流完整节点业务包。**

文件：参考 `apps/appworks/src/ui/features/data-platform/structured-config/workflow-definition/design/ui/use-workflow-design-page.ts`、node-panel、edge-panel及相关data API；本仓 `src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue`、`src/platform-adapters/resources/structured-config/workflow-definition/`、`config/pages/structured-config/workflow-editor/pagedata.json`；测试 `tests/runtime/page/structured-config/workflow/`，资源/底座变更增加对应包测试。

- [ ] 语义工位：列全节点类型、创建/来源选择、输入输出、删除连线、布局、单节点/整流测试、AI草案确认和运行消费者；与业务审批流程明确分界。
- [ ] 数据/服务工位：核node_type、node_config、dataOperateModId、所属workflow身份的真实合同；缺失模型A8A70…只作待核ID，不猜它必然是每类节点共用源。用原查询对类型、所属ID、可读写字段、创建模板和真实执行命令逐项取证，区分数据遗漏、权限范围和服务能力。
- [ ] 设计工位：按参考完整工作区/工具栏组织标准组件；ClassModel查RendererGraph、标准字段/选项/JSON窄编辑合同。节点/连线与布局分别用原DataView跟踪、保存和回读；只有真实公共缺口才扩底座。
- [ ] 实施工位：先RED复现完整新增节点闭环断点，再实现已证服务支持的节点/映射/连线/取消/分阶段保存；同步删除替代的页面临时状态。字段类型/枚举与命令签名以本包确认后的合同为准，不在总计划中虚构。
- [ ] 验收工位：纯查询节点先验读→新建/修改/取消→保存独立回读→重开→单节点/整流输出；写入或外部接口类型先核实际副作用及授权目标，不能用纯查询通过证明所有节点可执行。真实阻塞只挂对应分支，继续其他类型。
- [ ] 交付工位：矩阵逐项结论、精确服务阻塞、独立复核、必要门禁、提交推送；只有完整包通过才标整页闭环，否则保持开放并明确下一个未通过用例。

**查询节点当前实施卡（高阶模型2026-11-03补核）。**以同一工作流DataSet承接节点、模型及字段，不加载第二套数据空间设计会话。普通query节点的workflow_id、position_type、node_type、node_config分别校验；node_config为查询模型rowid，dataOperateModId不可偷换。模型dataSetId=workflowId、requestType=query，字段dataModelId/modelId及dataSetId归属一致，来源输入为inputParams、输出为dataModel。参考来源选择后直到node-panel保存才写requestType；本地Java executeQueryNode精确查询requestType=query，必须成组补齐才能验收。config中的既有分页配置保留，不照搬参考清空query.config。下列步骤仍待实施，不作已完成事实：

1. 只读取证：刷新0DD8正式节点/模型/字段及六类来源输出、长度/必填/创建权限；抽现有query节点核node_config→模型requestType→字段→映射，并核工作流同ID的Base_DataSet及共享模型引用。
2. 宿主适配：现有source-catalog/source-reader复用字段映射与可读性校验，但reader硬限DATA_SPACE_DESIGN_FORM_KEY，需支持当前正式来源视图并保留身份守卫；既有model-create-session还要求dataSpaceId/modelInputFields，不能直接当现成工作流创建器。
3. 按需目录：workflow-editor补必要来源候选/详情、工作流模型核名目录、模型输入字段视图及DbId投影，选中模型视图不能假装完整核名目录。不能为普通保存全量核依赖。
4. 原生命令：一次确定节点/模型/字段身份，按源支持读取字段及输入，保留未改成员；显式views/ids分阶段保存及回读，已确认部分成功不重写，unknown保留原身份核验。
5. 完整交互：标准组件表达来源/字段/输入输出映射、取消与重开；源替换和节点删除先核本流引用，不照搬无条件模型级联删除；items字段与根Count不能猜成执行路径。
6. 验收：跨工作流/应用切换、迟到、取消、字段身份、部分成功及未知不重放，加真实查询节点定义CRUD、独立回读、重开和清理；后续再推进copy/CRUD/merge/连线，API_CALL需核正式普通节点合同。本地Java只作源码证据，不修改或启动。

**随后：Excel完整导入方案包。**文件：参考 `features/data-platform/semi-structured/excel-import/ui/` 全六Vue及use-excel-import-editor-page.ts；本仓同路径、`src/platform-adapters/resources/semi-structured/excel-import/resource.ts`、`config/pages/semi-structured/excel-import-editor/pagedata.json`；测试 `tests/runtime/page/semi-structured/excel-import-*`。

- [ ] 核方案/配置/目标字段/父子映射/Sheet布局/转换规则的正式字段及真实消费者，不再重修已经正确的Base_Import_solution模型名。
- [ ] 复用已验34B来源空间，但先核Excel要求的表/字段/多选/父子语义，不能照抄编码选择器的五项映射。按参考恢复来源选择、字段替换、布局及规则，标准组件不足先补对应能力。
- [ ] 完整取消与变化提交、分来源保存/重开通过后，用授权小文件验证实际导入/导出输出及业务落点；导入写入范围与配置保存分开确认。仅保存sheet_layout_json不能核销运行消费。
- [ ] 保存整页矩阵、下游结果及清理证据；服务不支持的转换保持明确缺口，不在浏览器伪造后端聚合/执行结果。

**再后：应用/菜单入口及原路径整页包。**参考application-manager/data-menu/application-context；当前AppList.vue、应用服务、正式模型/场景、vue-pages.json、导航树。本包把真正业务迁到参考原路径，复用原DataSet，保留原URL及宿主节点身份，删除被替代逻辑；验证应用CRUD/上下文、菜单及工具/场景消费。CacheManager错路径随系统运维整页包处理，不用仅搬文件或加wrapper算业务迁移。进入实现前补本包准确API/模型和测试文件卡。

**编码有限收尾队列。**一次列全选择器四区/筛选/已有值回显、分类与五类规则、初始化最小值null/其他格式/父链/多顺序号、整页视觉及正式使用消费者，保留最新已验结果。只有成为上述主线真实公共阻断才提前修，避免无限在编码页发现一个修一个。

**并行只读阻塞线。**SaveView、字典/逻辑读取、关系及来源问题按精确身份输出服务/数据处理包：原请求合同、预期/实际、最后时间、代码/数据版本、回执、独立hash/ID及禁止重放状态。只在代码、服务或数据状态有变化时复验；不擅自写入原业务记录、联系第三方或修改Java。

#### 七、当前决策与下一动作

本方案已经把新目标与既有授权合并；不因重整方案清零已验结果，不为工位重复询问已明确的权限。该方案只改变组织和优先级，不扩大后端/权限/业务数据写入范围。

本轮下一动作：核机器清单覆盖性及文档一致性→保存并推送本检查点→下一执行轮从“数据工作流：节点语义及正式服务可行性”第一项开始。当前源码无未提交实施；本轮选择器回显只完成调查，未生成新业务补丁。全目标active。

**本轮方案审查与交付记录。**高阶模型完成分析及写入后的只读复核，未发现阻止执行的重大问题。已采纳两项收紧：字典822/130/32/98的历史证据含义明确，原生与四文件验收分列且绑定具体页面/消费者。机器附件逐项覆盖116参考Vue、42蓝图URL、37注册项、96当前Vue及16场景，均有工位工作包归属；非feature项仍保留细分裁决状态，不因此算完成。20工作包及9工位数量已核。`pnpm run verify:docs`通过（563文件），`pnpm run verify:pages-config`通过，生产/测试/配置源码变化为0；不以这两项检查冒充业务实服验收。复核证据 `evidence/data-chain-smoke/2026-11-02-appworks-ai-production-plan-audit.json`。按已授权提交推送本方案，下一轮从数据工作流完整语义/服务工位开始；全目标继续active。

#### 2026-11-02 工作流语义工位与节点归属断链实服修复

以固定参考提交1147b00ee为准完成高阶模型只读分析，范围为数据工作流，不混入审批流。参考 DataWorkFlowDesign.ts、use-workflow-design-page.ts、节点/边面板与 runtime-api.ts。节点边界由position_type（0开始、1普通、2结束）确定；普通编辑类型为query/copy/add/edit/delete/merge。query/copy的node_config是查询模型ID，增改删用dataOperateModId；copy的config表达目标库表且执行会写数据；merge使用input_mapping树及output_mapping，不能按普通模型节点处理。api_call仅见类型/历史入口，普通编辑及已部署执行能力仍待核实，不自动改写历史节点。

开始参数实际承接Base_DataSet（rowid=流程ID、Type=workflow、inputParams），须保留Description、ValueFun及额外字段，不能照搬参考清空字段行为。连接器sourceID/targetID是节点ID；参考条件使用Base_DataModel_Relation的parentModId/childModId匹配节点端点。当前asParent/asChild的模型关系视图继续保留，不能全局改成节点条件或擅自重挂历史关系。参考装载时隐式创建缺失DataSet/边界、删除节点时直接删除关联模型、AI应用时跳过不支持项等行为均不作为目标要求。布局仍独立文件提交；单节点及全流程test端点可能执行真实写入，不作为只读烟测调用。本地Java只支持源码判断，本轮未修改、运行或部署Java，未调用执行端点。

**正式服务事实。**设计场景0DD8D28D462F51C5790AA6FBFAE39366中Base_DataSet正式模型6ef78ae1-e97e-4749-8f3a-5b2f01ba0995已经存在；抽查流程CA2428C178AC4E088D2E573263AC0F08有同ID的workflow记录，inputParams为有效JSON数组（不保存业务参数值）。该流程查询返回3节点、2连线；按dataSetId查询模型关系返回0条，不能据此捏造条件配置。当前pagedata尚未接入Base_DataSet。

**已修复一处真实断链。**节点正式模型7d1d8b43-7067-4f80-99d8-11dabd683b2a的workflow_id字段FC441DFADA6B66DD4F2C945C13FDC6C6原IsOutput=0，导致装配缺列、新增字段访问denied，原DataView无法派生查询归属默认值。预检6次读取、0写入，精确核对场景/模型/字段及原IsOutput修改权限；用户明确授权后，仅经原元数据DataSet将该字段IsOutput改为1，1次写请求、16次读取，独立实例及正式模型均确认输出已开启。无权限规则修改、无后端修改、无未知结果、无重放。

新建运行实例实服回读（9次读取、0写）确认归属列存在、新增字段访问allowed。再独立实服查询（9读、0写）后执行原DataView内存addRow：未手传workflow_id，原查询默认值自动填当前流程ID；discardPendingChanges取消后恢复原3节点、脏状态清空。未保存任何节点、未执行工作流，不能将此核销为节点CRUD或整页验收。原页queryConfig仍未显式投影workflow_id；历史output=false夹具仍有回归价值，不据本次数据修复删除拒绝测试。探针readableRows表示字段访问计数，不证明响应值存在；createAllowedWithoutOwner为策略标记，不是实服创建结果。

证据：`evidence/data-chain-smoke/2026-11-02-workflow-owner-output-repair-audit.json`。本轮生产源码未改；下一步按完整用例补节点归属投影、开始参数/节点源与输出/条件的原DataView配置及测试，删除过时缺口提示前先落实对应能力，再做明确范围的真实保存/重开/清理。原5条编码初始化临时记录此前已验并清理，不重复创建。SaveView未知结果仍按原记录禁止重放。全目标继续active。

**后续实施中：节点归属投影及节点语义。**沿已批准完整工作流包继续implementing，不另建计划。涉及workflow-editor/pagedata、workflow-design-page及该页原测试；本次只接通已修复正式归属列、按已核实六类节点及边界语义决定模型读取，不新增业务写入范围。验证原生新增/取消/保存夹具、跨流程隔离、拒绝新增及旧非输出模型保护；实服只读查询和本地新增取消。正式ClassModel生成已完成（999文件），按manifest定位DataView目录及摘要，再查data-view.ts.json的fieldAccess、refresh指南；沿原DataView消费权限及查询，不新建页面数据链。开始参数、来源及条件仍属同一整页包未完成项，不能以本次子步骤核销。

**本轮阶段结果。**页面节点queryConfig已正式投影workflow_id，实服9次只读查询返回的3节点归属实际值全部等于当前流程；内存新增不手传归属时自动填入当前流程，取消恢复3节点且无脏记录，网络写入0。新证据`evidence/data-chain-smoke/2026-11-02-workflow-node-projection-smoke-audit.json`。测试先复现缺少归属值，再通过正式投影修复；夹具验证新增/取消/保存/重查、其他流程记录不变、拒绝新增，另验证当前投影遇正式模型不输出归属时装配拒绝，保留旧配置非输出字段拒绝写入的历史测试。

页面同时修正节点模型读取：边界位置0/2、merge、api_call及未知类型不按拥有模型的节点加载；query/copy读取node_config，add/edit/delete读取dataOperateModId；保留原记录配置。测试先复现5种错误查询，再验证修复。移除已过期的“归属尚缺正式模型合同”提示，不因此新增节点创建或执行入口。高阶模型只读复核未发现确定重要缺陷；明确普通addRow显式data可覆盖默认归属，当前证明仅为不手传时自动填入，不能宣称显式错误归属已被拒绝；后续新增业务命令必须固定当前流程身份并校验目标，不能接纳任意外部归属。

验证：工作流5文件37测试通过；`pnpm run typecheck`、受改Vue/TS的ESLint、verify:pages-config、verify:workflow-designs、verify:docs（563文件）、verify:page-thin通过。正式ClassModel编译生成999文件已刷新；核对12个无源码变化的生成分片仅有编译器iterator/unscopables数字ID变化后恢复这些噪声，保留页面生成分片和来源清单更新，未手改产物。`pnpm run build:check`在额外严格vue-tsc步骤失败，诊断为多个本轮未修改文件中的TS6133/TS6196未使用声明（含lowcode-data-space-view-design.ts、既有测试和vite.config.ts）；不能声称该命令通过，也未扩大本轮范围批量清理。随后单独运行`node scripts/build-frontend.mjs`生产打包成功（依赖注解/动态导入警告仍有）。本轮实服无业务写入、无节点保存、无执行；真实CRUD/重开、完整开始参数/来源/条件及四文件闭环均未核销。整体目标active，下一实施继续同一工作流整页包。

**开始参数工位implementing。**完整语义：选择位置0节点时按需加载同流程、Type=workflow的Base_DataSet记录及节点start命名视图；字段inputParams由标准FieldJson rows及标准子字段直接编辑，公共组件负责行草稿与取消。领域仅校验参数名称/稳定身份、保留Description/ValueFun/额外成员，生成开始节点output_mapping并沿同一DataSet保存两份正式记录，分别消费回执，不承诺事务。start命名视图隔离普通节点编辑提交范围；缺失/重复定义明确报错，不在装载时创建。未确认保存只调用原owner核验，不重新生成或重放。页面与pagedata、workflow领域窄命令及对应测试成组修改；先类型基线（通过），沿已刷新ClassModel的FieldJson目录/摘要查mode、children、rowAdapter、onEditingChange指南及DataSet保存合同。验收包含参数行增改删、取消/未确认输入、名称校验、额外值保留、输出消费、跨流程隔离、拒绝权限及未知结果。现有业务记录只读核实；真实写入另按具体临时记录范围授权。

**开始参数本轮落地与验证。**已接入正式Base_DataSet模型6ef78ae1-e97e-4749-8f3a-5b2f01ba0995及节点start命名视图，均只在选中开始节点时查询；其他节点继续原查询链。FieldJson rows按正式字段绑定标准子组件，不维护页面参数数组/二次草稿。领域窄命令start-parameters.ts保留原参数Description/ValueFun/额外成员和默认值空白，检查非空且唯一名称、稳定身份、当前查询目标及两份记录权限，再生成开始输出并明确两视图/两目标提交。其他普通节点草稿不参加保存。名称/身份或输出格式非法时保留草稿，缺失正式定义不隐式创建；删除参数同步移除对应输出。未确认结果仅走原DataSet核验入口，剩余未提交修改需后续显式保存，不承诺原子事务。

测试先复现读取缺口和页面无开始参数入口，再接通。补验先复现保存刷新后丢失当前节点选择、queryContext.workflowId变化仍提交两问题；现按原主键恢复选择，并在派生/保存前检查两视图当前workflowId。后者是当前领域目标守卫，不能泛称公共DataView的任意queryContext变更都会自动撤销旧结果；本次未扩大公共数据层。高阶模型只读审查发现已有非字符串rowid会被误当缺失并换GUID；新增123/false/{}先红后绿测试，现拒绝非法已有身份且保留草稿，只对缺失/null/空字符串补身份。审查修正后未发现确定重要阻塞；模型审查未运行测试或实服。

最终工作流6文件56测试通过，含实际标准行组件编辑、待确认输入阻止保存/离开、保存后的输出消费、整页取消、名称/ID校验、跨流程隔离、其他节点草稿不提交、正式查询字段拒写夹具、未知提交不重放。`pnpm run typecheck`、受改Vue/TS的ESLint、verify:pages-config、verify:workflow-designs、verify:page-thin、verify:docs（563文件）及`node scripts/build-frontend.mjs`通过。正式ClassModel生成1000文件，保留新领域模块及页面/索引产物；核验后恢复12个仅编译器符号数字变化的无关分片，未手改产物。上一轮完整build:check的未修改文件未使用声明问题仍未核销，本轮未重跑该已知失败门禁，不把单独打包成功冒充全量门禁通过。

实服最初只读请求会话到期401（3读0写），复用已授权内存refresh会话后完成11读0写：1份同流程workflow参数定义、1开始节点、1参数，inputParams与output_mapping原写访问均allowed；原DataView本地清空参数后取消恢复逐字基线，未保存参数或节点、未执行工作流。证据`evidence/data-chain-smoke/2026-11-02-workflow-start-parameters-read-audit.json`不保存参数内容或凭据。README同步纠正旧归属缺口和节点类型说明。开始参数的实服保存/重开与执行消费、原参考字段候选及交互细节，来源选择、节点新增、连线条件与完整四文件闭环仍为本工作流包未完成项；下一轮继续完整语义，不用本轮测试替代整页验收。真实工作流临时记录写入范围尚未授权；现有编码/参数/设计临时写入授权不挪用。全目标active。

**真实开始参数保存烟测准备：新增发现状态来源反置。**上一轮为实质进展（代码、56测试、实服读取及取消证据已提交93b82e40d），本轮先读取当前干净工作树及原创建/保存合同。初始诊断脚本假设停用状态0，预检16读0写在正式选项核验处拒绝；该0假设已撤回。精确读取目录场景5E9676B1E38860B023921F48FB4370DE的workflowStatus正式模型8475c6ee-0d8f-48cb-936f-27892ba774e5，来源F64D7DC20CA14DC99C6729DEA36C63D6，val/txt无别名、计算或映射调换。实际两条条目：25438B7DDF3643DDB82C401D807824EE为val=停用/txt=2；267730441E724E2A8980F6F6D97C1C12为val=启用/txt=1。原DictionaryWorkspace精确核对typeid/两ID及原值、字段写访问allowed（7读0写）。正式模型当前4条工作流status均为number2；真实浏览器目录4行均显示裸数字2。标准字典及参考公共选项合同是val编码/txt显示文本，不能在前端猜状态0或逐页反向适配错误来源。读取DbId=该来源的正式元模型消费者有2项（countReported=true）；不含未显式DbId的名称回退消费者，不能宣称影响面只有两页。

已准备原DictionaryWorkspace仅纠正这两条为val=2/txt=停用、val=1/txt=启用的诊断脚本，独立回读且核其余成员不变；未修改字典定义、元模型或后端。另备3记录临时fixture：当前DataSchemaManage应用D99A1DCE9894698799101EFD70F8FC76下停用status=2的SMOKE_DATA_CHAIN_WORKFLOW_定义、同ID的Base_DataSet参数定义、1个位置0开始节点；JSON内最多2个参数，不创建触发/定时/执行记录，不调用执行端点。原创建字段权限和正式身份API预检通过（16读0写），创建模式仍强制要求状态来源先修正并回读，不把反置状态当可用。三条创建均独立回读目录/设计并核全部提交字段；真实浏览器编辑、取消、保存后独立读取两份记录，再按原权限逐条清理并独立核空。

高阶模型审查先发现脚本3项问题：字典进程内计数不能防跨进程重放、fixture失败尝试会覆盖旧检查点、创建回读声明超出实际证据。已修正：字典wx持久提交意图、既有意图阻止任何新repair，preflight/inspect与意图文件分离；fixture生命周期与尝试审计分离，拒绝分支不覆盖原身份，写前pending、确认ack、逐条删除及独立核空，pending时停止不重放；补齐三条全部字段独立回读。补查已确认部分创建的清理：creating且无pending时只清理acknowledged对象，节点未创建不要求nodeId；未ack对象意外存在则只查不删。5项纯离线检查通过（未提供实际HTTP能力），覆盖旧检查点保护、pending保护、旧字典意图保护及1/2条部分创建清理。脚本位于artifacts/data-chain-smoke/workflow-status-source-repair.mts、workflow-start-ui-fixture.mts、workflow-smoke-guard-check.mjs，均为本机忽略诊断脚本，不替代产品入口；SHA256与最终预检保存在证据中。

最终两个预检分别7读/16读、均preflight-ready且0写；原状态仍未修、临时工作流尚未创建。已向用户一次确认上述2条正式条目修正及3条临时fixture的具体范围，等待答复；不将历史32个DbId或编码fixture授权挪用于本次写入。证据`evidence/data-chain-smoke/2026-11-02-workflow-status-source-preflight-audit.json`；真实页面截图artifacts/data-chain-smoke/workflow-status-source-before.png。浏览器原AX包装器报browser.user不可用，使用已有tab的正式Playwright DOM API继续读取成功，未重建登录/浏览器。当前只导航到工作流目录、无写入，后续按答复执行精确源修复和真实保存烟测；全目标active，不能核销工作流整页或全仓完成。

**连线条件工位implementing（与待答复写入独立）。**沿已批准工作流整页包推进，状态源修复与3记录fixture继续待确认且不执行。本轮文件：workflow-editor/pagedata、workflow-design-page、workflow领域connector-condition窄命令及该页测试。固定参考edge-panel确认条件位于Base_DataModel_Relation，以workflowId/dataSetId及源/目标节点ID定位；清空只删除条件，不删除连接器。原asParent/asChild模型关系视图不改义。新增connector命名视图，选连线后按需查询，显式本地新增条件才创建DataView草稿；标准RendererFilterExpression直接绑定filter字段，format=spark-json，公共组件承接树/JSON/应用/取消及字段目录，页面不维护第二份过滤草稿。来源字段来自源节点已保存output_mapping，类型/名称/说明按实际声明，不把节点ID偷换模型ID。新增、更新、清空及取消统一原DataSet，重复关系或端点不唯一、跨流程、权限拒绝/上下文改变时明确阻断；未知提交仅核验原owner。类型基线通过；已沿当前ClassModel目录定位RendererFilterExpression、摘要/指南核format、columns、functionContext、onEditingChange及原DataView保存合同，源码未改变对应公共声明。验证含源输出字段、完整SPARK条件值、CRUD/取消、模型关系不变、跨流程、重名/重复、未知回执、标准编辑器真实绑定；实服仅查询，真实条件写入不在当前待批3记录范围内，另待完整fixture范围确定。

**2026-11-03 授权写入及开始参数真实浏览器烟测。**用户已明确允许上述两条正式workflowStatus纠正及三条临时工作流创建、验证、清理，前文“等待答复”仅为历史状态。原DictionaryWorkspace经DataSet完成1写、16读，独立确认val=2/txt=停用、val=1/txt=启用，其余成员未变，0重放；浏览器原四条正式流程显示停用。临时身份固定F457501D2C214563940FFFF1E3A67AF6、开始节点B1C6805F250FB0D1578BEEB128BCBDA2，标记SMOKE_DATA_CHAIN_WORKFLOW_1793634913131。创建诊断准备不充分造成四次明确失败：status数字被本地校验拒绝（0写）；长workflow_key被服务拒绝；漏version被服务拒绝；定义确认后参数定义漏Name被服务拒绝。每次均独立核对缺失/已存在身份，确认过的定义不再创建；改为正式varchar状态、短编码、原参考version/触发配置及Name/sysid后，只补建缺失参数和节点。无未知结果，无重放；这些失败不得当成功隐藏，具体逐次审计见证据。

真实浏览器发现目录打开设计丢失导航身份导致空白，现沿本仓目录对话框模式在原目录导航身份下打开原路径业务组件，以rowid传目标；不新增隐藏导航身份、不改后端蓝图URL。浏览器实际完成：选中开始节点→修改默认值后整页取消恢复before→将原参数Value改为字符串0并保存→独立回读inputParams与output_mapping→新增第二参数并保存回读→删除第二参数并保存回读。稳定rowid、Description、ValueFun:null及smokeKeep:false保留，输出映射增删同步；未执行流程、未创建布局、未改连接器/业务条件记录。关闭无草稿对话框后，原DataSet清理节点、参数定义、流程定义，3次保存确认、57读，独立确认三条不存在，0重放、无未知owner。首次独立只读2请求401，刷新原已授权内存会话后回读成功，未重放写入。证据：evidence/data-chain-smoke/2026-11-03-workflow-start-browser-lifecycle.json。截图还暴露表单默认24列使内容近乎不可见，沿正式ClassModel刷新后查RFormProps概要及SparkGridLayoutProps.gridColumns、SparkTableModelProps.dataViewKey继承指南，改本页单列，待重新看图核验；不能把AX可编辑当可视验收通过。

连线条件实现中真实阻断修正：DataView暂存删除遗留同一行editing overlay导致保存失败，公共removeRow成功跟踪删除后仅清该行编辑覆盖，拒绝删除不清草稿；原查询基线取消可恢复。标准过滤器新增监听原DataView.editingDiscarded，取消本行/全部时清未应用输入，其他行不清。高阶模型复核发现条件明确删除失败后rows空而pendingDelete保留，原入口却显示新增、无法重试；已先红后绿补资源及页面测试，禁止混入新增，重试同一原删除或取消恢复，未知仍走原owner核验。当前资源11、设计页23、目录6测试通过，公共CRUD相关310测试此前通过；最终类型、lint、生成、规则及打包待本轮收口。

本包仍有明确缺口：层次output_mapping的合法同名字段（根Count和items下Count）不能全局当重复；待核实际后端字段路径合同，不猜路径、不取第一项。目录“新增工作流”仍未恢复正式新建表单与持久链，不能因打开对话框修复而称新建通过。连线条件仅夹具验证，未获本次真实条件写入范围；节点新增、完整字段/关系配置、执行消费、参考1:1布局及四文件整页仍未核销。旧sys_edit SaveView未知结果继续0重放/0恢复写入。整体目标active，继续同一台账。


本轮收口：最终工作流及目录8文件75测试、公共编辑/CRUD14文件310测试通过；pnpm run typecheck、受改Vue/TS ESLint、verify:pages-config/workflow-designs/page-thin/docs和node scripts/build-frontend.mjs通过。正式ClassModel生成1001文件；仅恢复12份经全文归一化证明只有编译器iterator/unscopables数字变化的无关分片，真实数据/组件/页面/新领域模块及索引产物保留。此前build:check在未修改文件上的unused声明错误仍开放，未用单独打包冒充全量门禁。只读重开既有多节点流程，截图确认单列后参数表可见（artifacts/data-chain-smoke/2026-11-03-workflow-form-visual.png）；380px侧栏仍需横向查看多列，完整1:1布局不算通过。目录清理截图workflow-cleaned.png为原4条记录，临时记录0残留。

高阶模型补核本地Java HEAD e1eccc1b56c225212481ba276302d5e6b288e883：WorkflowExec.evaluateCondition对结果行allMatch，matchesJoinCondition直接data.get(field)，未见pid/点路径解析；特殊计数是lingma_sys_count，不能猜等同Count；该比较函数仅见NULL/NOT_NULL/EQUAL/NOT_EQUAL/GREAT/LESS，其余返回false。仅本地源码，实际部署待核，前端IN等完整JSON保存夹具不代表执行支持。现对层次输出明确诊断，保留原条件原文只读；正常编辑/新增不猜路径，未知保存及原删除核验仍保留。新增根Count+items.Count夹具先红后绿。下一工位继续工作流正式新建及参考原生整页差距，再按已批主线推进Excel等完整包；不得跳为总体验收通过。

限定最终复核：高阶模型静态复核未发现本轮保护逻辑的确定重要阻塞；层次输出保留原文，资源及页面双层限制，原未知owner核验和删除重试先于目录检查，模型关系视图独立。模型未运行测试或访问服务。


**2026-11-03 继续：正式新建服务可行性与定义表单当前行断链。**上一轮5d0369294已推送且工作区干净，属实质进展。沿固定参考核新建：映射信息设置含名称、正式状态候选、版本默认1、触发类型/时间/表/操作/条件及描述，提交先businessCode.assign固定rowid与E06753D019382D5E479264B70258ADE0规则，再创建定义。参考新增却硬编码activeType=table，不能当正确时间触发合同。实服3读0写核实该规则确绑定Base_WorkflowDefinition、KeyFields=rowid、BusTableRowid=F73ED4B293524AD7A251D37DEE659CCF，分段WF+顺序；Base_DataModel精确MetaName=Base_CodeAndBusInfo返回0，只证明该查询范围无正式回读模型，不能证明分配记录不存在。未调用有副作用的GetCodeString GET。证据evidence/data-chain-smoke/2026-11-03-workflow-create-feasibility.json。

高阶模型复核参考先领码后创建与本地Java首次领码要求业务行存在相冲突；GetCodeValue同样查询正式业务行，不能靠新增字段值函数绕过。部署行为仍待核，不改后端，不先插空码占位、不生成随机码、不用示例编码替代。完整新建须分别确认编码分配/计数、定义、同ID数据空间、开始/结束节点，布局仍独立；未知只核原提交，部分成功仅处理未完成步骤，不能假事务或自动回退计数。编码独立只读核验、业务码约束、启用时机、边界节点合同及databaseName/dbName映射继续开放。Ruling：移除当前随机UUID直接打开不存在设计的错误新建分支，明确报告尚不能创建；这是删错及服务缺口显式化，不是新建完成，也不缩减完整恢复范围。后续先恢复标准新建表单/取消及既有流程编辑，真实保存待服务顺序与核验合同成立。

浏览器截图暴露定义头部名称/编码空白，已由实际标准字段测试先红复现：定义查询结果存在但default.autoCurrentFirst=false，Form消费currentRow为空。仅设计场景精确workflowId视图改autoCurrentFirst=true，保留目录视图、autoSelectFirst=false及唯一目标校验；W1/W2夹具各显示本目标、缺失目标仍不装载设计。真实浏览器刷新重开既有流程后显示上期填报数据/WF00001，未修改记录。截图artifacts/data-chain-smoke/2026-11-03-workflow-definition-header.png。当前工作流/目录77测试及类型检查通过；新增错误分支删除的测试先红，最终检查待收口。全目标active。

本轮最终：工作流及目录8文件78测试通过，受改Vue/TS ESLint、verify:pages-config/workflow-designs/docs及单独前端打包通过；正式ClassModel生成1001文件，仅恢复12份已全文核对为纯编译器符号数字变化的无关分片。真实目录点击新增只显示业务编码能力未确认，不再打开随机不存在设计；没有领码、占位、执行或清理写入。pnpm run typecheck最终回执exit0。新建完整方案未通过，不将修复头部及删除伪入口作为整页验收；继续既有流程完整编辑/新建表单恢复，领码合同待实际部署证据。


**2026-11-03 既有工作流基础信息编辑工位。**上一轮f876f837c已推送。按固定参考映射信息设置语义，先恢复既有定义的名称、状态、版本、描述；编码/所属应用及尚未恢复完整选择链的触发字段只读保留，不称完整表单或新建通过。目录同一DataSet新增Base_WorkflowDefinition.edit，以definitionId精确按rowid查询并自动当前行；标准Form/Text/Select/Textarea直接绑定完整键，正式状态视图供选项，原DataColumn校验名称必填、正整数版本及状态候选，原DataSet.saveChanges仅提交edit视图当前ID；取消同ID原生discardPendingChanges。关闭/路由守卫保留草稿和unknown，保存已确认但目录刷新失败分阶段提示，重试0重复写。ClassModel目录、概要、属性及方法指南已查询（workflow-edit-guides证据）；公共数据逻辑不在页面重写。

测试发现并修复scope失效后的选择computed抛出未处理渲染异常：现显式显示原错误并返回空选择，不放行旧查询。最初模拟只改X-AppId而固定token不符合正式DataSpaceRequestScope合同，已核LowcodeApi.readRequestScope的token确含应用ID和修订，修正夹具后原owner拒写0请求，未另造页面scope算法。高阶模型静态复核未见确定重要阻塞，建议的刷新失败与执行应用改变测试均补。当前目录12测试通过无Unhandled error；后续真实数值状态选择回归又复现保存0写失败，正在核类型。

实服定义status/version和状态字典val正式声明均varchar，但GetData返回status=number2、val=number2/1；浏览器名称/停用/版本1可读，名称本地修改后取消恢复且关闭重新可用，未点保存；独立回读原定义完全相同。证据evidence/data-chain-smoke/2026-11-03-workflow-definition-edit-read-cancel.json及截图workflow-definition-edit-cancel.png。单记录新fixture脚本已准备，当前仅预检7读0写因val严格字符串检查拒绝；后续精确查询确认val数字，非来源再次反置。预检脚本将按已知编码语义比较字符串，生产选项仍需按正式字段类型经本仓计算列承接，不能页面逐值强转或忽略保存错误。新临时记录尚未创建、未获本轮新增保存范围授权。全目标active。

本轮继续：真实数字状态候选通过标准下拉选择后保存被拒，新增回归先红；现statusCode=val+空字符串计算列及原视图valueField、DataColumn.optionsView共用它，原val与原已有状态不改。目录13测试通过，新增状态选择实际保存string1，未修改状态时number2仍保留。实服原配置装配8读0写确认val为number、statusCode为string1/2、选项view.valueField=statusCode，4定义/2选项可读且edit视图未自动加载；证据workflow-status-option-types.json。修正诊断脚本的严格字符串比较后单记录fixture预检7读0写ready；没有创建记录。脚本高阶模型静态核wx意图、范围、unknown保留，补齐已确认删除后的只读续核、inspect数量。已提出新的1条停用临时定义浏览器保存/回读/清理范围确认，当前待答复，不挪用已结束三记录授权。

本轮最终检查：工作流及目录8文件84测试、pnpm run typecheck、受改Vue/TS ESLint、verify:pages-config/workflow-designs/page-thin/docs和单独前端打包通过。正式ClassModel已生成1001文件，保留目录页面真实产物；恢复12个仅编译器iterator/unscopables数字变化的已核无关分片。高阶模型复核与真实读取/取消、类型计算列8读0写及单记录fixture预检均已归档。本轮没有任何正式CRUD保存或领码/执行调用；单记录创建待用户答复。完整触发表/时间/条件/应用候选、正式新建及四文件/执行验收仍开放，build:check既有unused声明错误未核销。


**2026-11-03 触发表选择链恢复及零写入浏览器验收。**继续固定参考1147b00ee的数据库→表目录→确认草稿→外层保存/取消语义，不改Java、不改蓝图URL。目录同一DataSet接入正式_base_dbInfo（09e9afae-a093-494e-8699-4f0ed4cfe68e，PK Id）和_Base_TblList（75ea2f93-1a69-44c5-a1df-9f3664437ce8，PK rowid），仅投影Id/Name/Remark与rowid/dbid/tblname/tbldesc，不读取连接凭据。数据库选择的原生级联按选中PK数组以in约束dbid；初始eq不接数组已纠正。表分页20及手动名称/描述查询由原DataView和RendererFilter承接。autoQuery=false同时阻止父级联时，公共RendererFilterApi.search公开原查询按钮动作；页面在数据库选择时调用同一动作，不另造过滤或查询。公共声明正式生成1002个ClassModel文件后，重新查询目录、概要、属性和search方法指南；证据workflow-trigger-guides。

选择命令核当前结果及readSnapshot、唯一库表归属、目标模型/rowid/queryContext、当前字段权限；只对实际变化字段建立原DataView检查点，失败仅回滚四字段，保留无关草稿。高阶模型发现同库同表且filter空时空检查点报错，现完整核验后空变化正常返回，补零编辑/零保存且保留无关草稿回归。选择器还核打开时四字段签名、目标切换及迟到结果，不以旧页缓存确认；取消选择器不写定义，确认只改原编辑视图，外层取消恢复。

实服只读核数据库32条，QYVirtualPlat下表目录222条。原WF00001绑定表9137069151984ECE97083EE72E967F2F与字段在当前查询范围返回0，登记为当前范围未返回，不能当物理删除或猜同名重挂。Base_TblField的tblid/DataTypeName当前非输出，条件字段目录未恢复，不扩权限。真实浏览器完成选库、20条分页呈现、Base_NavigationInfo筛选唯一、确认入本地草稿、外层取消恢复HR_New_XC_GZFPJL；独立精确回读dbName=spark_payroll、原tblid/tblName/filter未变，探针1读0写，无保存点击、无流程执行。证据2026-11-03-workflow-trigger-browser-cancel.json及本机截图workflow-trigger-picker.png。此前两条workflowStatus修正及三记录fixture已经完成并清理，本次用户重复到达的同一范围答复不重放；新的单定义编辑fixture仍未获对应答复且未创建。

当前相关76测试、typecheck、受改文件ESLint、pages-config/workflow-designs/page-thin/docs及单独前端打包通过；最终目录/工作流组合回归与提交尚在进行，不能核销完整工作流、正式新建领码顺序、触发执行或全架构目标。生成器11个只含iterator/unscopables数字变化的分片经归一比对后恢复，保留实际公共search合同及页面产物。

最终组合回归11文件104测试通过（另公共筛选53测试已通过），typecheck及上述检查/打包全部确认exit0。独立回读原定义1读0写通过，选择器浏览器截图已保存。待提交检查点；正式触发表保存、正式新建及执行仍未验收。


**2026-11-03 触发设置字段及公共选项编码工位。**上一轮06ba5f38e已推送且远端一致，旧待提交字样仅历史状态。本轮沿固定参考workflow-definition-page/model完整触发语义继续：activeType=table/time、timeExp原Cron字符串、tableOperate=delete/add/edit逗号编码，切换不擅自清空表/条件/其他触发配置。Java仅只读核消费者：WorkflowServiceImpl按activeType/status及操作类型过滤、按dbName@tblName分组；WorkflowQuartzSyncService在status1/time/nonblank Cron时创建计划。此为源码证据，未当实际部署证明。正式服务禁止本轮保存或执行时间触发。

先查当前ClassModel目录/概要/继承属性指南，首次猜SparkDataFieldProps无此类，沿源码继承纠正为SparkFieldSemanticProps后成功，未凭缺项重造组件。标准FieldRadio、FieldText直接绑定原edit视图，新增真实控件保存/取消回归先因缺组件失败后通过。操作方式发现SparkOptionFieldProps已有valueMode/valueSeparator声明，但useFieldOptions普通多选链未消费；不在页面实现parse/serialize，补公共helper显式模式读取/写回，缺省行为不变，旧field cascade优先。页面使用标准FieldCheckboxGroup valueMode=separated-string、separator逗号及固定领域枚举，不持第二份数组。公共测试先复现原字符串被显示为[]，再补原字段写回/清空、自定义分隔符、只读、显式auto保留原形与array。数据权限和取消/保存仍原DataView。

高阶模型指出新增通用转换会丢多选级联嵌套数组、混淆1与字符串1、空分隔符仅保留首值；已改原生Array原样保留结构/类型，只有字符串token做候选解析且编码歧义拒绝，空分隔符多值及非标量序列化拒绝。补field-value-mode覆盖上述范围，原field-cascade-options回归通过。参考操作编码固定排序在消费者只是集合匹配，本仓保留标准控件的选择次序，不以重排制造页面草稿。

另实服表单状态显示裸2而非停用，尝试复用公共findOptionLabel导致既有typed0生命周期回归失败（数字0不得借字符串0候选显示），该尝试已撤回，未修改测试放宽合同。保留严格原始类型身份，状态来源varchar实际返回number的显示/读入类型差距继续开放，不能说上一轮计算列已解决表单显示。

真实浏览器三字段activeType=time/Cron=0 0 9 * * ?/add+edit只写原草稿，取消后表类型、空Cron/操作全部恢复；原绑定表未变，关闭守卫恢复。独立精确回读1读0写确认activeType/table、原tblid/dbName/tblName/filter及status2，0流程执行、无保存点击、未创建任何fixture。证据workflow-trigger-fields-browser-cancel，指南workflow-trigger-fields-guides；截图本机workflow-trigger-fields-cancel.png。10文件92选择组件与页面测试通过，受改ESLint通过；最终typecheck/正式ClassModel及高阶复核进行中，后续按结果登记。完整工作流/正式创建领码、条件目录、AI Cron和触发实际执行未验收，全目标active。

最终检查：选择类及页面10文件92测试、工作流/目录11文件106测试均通过；typecheck首次因新增测试从未导出的barrel导入SparkOptionValueMode失败，改为测试引用已有shared-types真源后重跑exit0，无产品扩导出。受改ESLint、pages-config/workflow-designs/page-thin/docs、独立前端打包exit0。正式ClassModel1002文件已刷新；11个编号噪声及3个只含时间戳/顺序/编号的无关分片经比对恢复，保留公共helper和页面真实产物。高阶模型最终复核确认四项问题已修，本范围无其他确定重要阻塞。真实保存/执行仍未验收，新的单定义fixture授权仍待答复且未创建；本轮不消费此前已清理的三记录授权。准备提交本轮完整触发字段编辑检查点。


**2026-11-03 基础定义单记录真实保存烟测闭环。**用户已明确批准此前新的1条SMOKE_DATA_CHAIN_WORKFLOW_EDIT_定义范围，前文待答复转为历史状态。固定身份A2D43973F22F47668B563CA46D39ACFE、标记SMOKE_DATA_CHAIN_WORKFLOW_EDIT_6D39ACFE、夹具短码SE39ACFE；不调用正式领码，不创建参数/节点/布局，不启用或执行。因目录配置新增库表来源，忽略脚本load只保留本次两张所需模型并去掉无关级联，未改生产逻辑。新预检首次2请求401、0写，刷新原RAM授权后7读0写ready；创建1写15读确认并逐字段独立回读。

原tab5正在被切换到其他业务页面，改独立后台tab6，正常使用用户已授权领码科技/wangtao登录，未保存或输出凭据。浏览器唯一标记定位→名称/版本/描述三字段试改并取消→独立精确回读原定义→三字段设为标记_UPDATED/版本2/标记_DESCRIPTION→wx记录唯一浏览器保存意图→点击保存定义一次→原目录显示修改结果、关闭重新可用→独立精确回读，与取消后整行基线逐字段比较，仅这3字段变动，其余字段包括status2、sysid、编码及触发配置不变。原DataSet清理同一条：1写14读、确认ack及独立不存在；目录真实刷新恢复原4行。无unknown、无重放、无执行/编码分配。证据workflow-definition-edit-browser-lifecycle.json及saved/cleaned本机截图。该单记录授权已完整消费并清理，不为后续filter/触发保存重建。

**2026-11-03 触发条件字段目录及原定义绑定工位。**实服精确按Base_TblField.tblid过滤，投影rowid/enname/cnname/DataType，Base_NavigationInfo表返回63字段（1读0写），DataType实际VARCHAR/INT/DATETIME等；非输出tblid/DataTypeName未提升。目录配置接正式模型7ad74f84-9a3c-4dcf-9b9b-32cc0814cd60、按输入triggerTableId过滤、allPages且不自动加载。首次只建triggerFields命名视图被原ScenarioViewConfig拒绝缺default，遵循原生约束改为唯一default视图，不另设无用默认查询。夹具补真实非输出tblid声明，不把过滤字段偷加到输出。按当前生产配置实服原生装配12读0写、无diagnostics，字段视图63条、edit不自动装载。

领域WorkflowTriggerCondition校验同一空间/定义edit行/输入ID及有效编辑tblid，原DataView查询并验证归属；从只读快照投影DataColumn目录，按字段访问拒绝不可读、缺名/类型及重复名，不猜字段值。字段类型保留正式类型小写；当前BIGINT等特殊类型的编辑控件识别仍须核，不把字段列表存在当日期比较服务已支持。值函数目录取有效tblName及当前字段，与标准DataViewFilterFunctionContext合同一致，不声称后端任意函数可执行。窄Vue组件绑定原filter，标准RendererFilterExpression format=spark-json，目录错/空时保留原文只读，迟到响应受原查询代次及组件generation/tableId复核约束；未应用编辑纳入父页dirty，阻止保存、关闭和换触发表，外层取消沿原DataView事件释放。普通保存仍只原定义edit目标ID，字段目录不参加提交。

ClassModel目录/概要/columns/format指南已读，onEditingChange是方法投影不是属性，改查正式methodGuide成功；证据workflow-trigger-condition-guides。新增领域测试先因实现缺失红，继而暴露default及非输出过滤夹具错误，按正式合同修正；真实标准组件集成补未应用守卫、应用/取消/保存同一filter及目录不入保存。目录权限夹具曾错用hidden读状态，按正式invisible修正；新增测试unknown类型parseStored问题按类型收窄修正，未改产品许可。

浏览器原WF00001字段目录未返回时显示只读及原空filter；选择QYVirtualPlat/Base_NavigationInfo只改草稿→字段63条→标准编辑器选人数（Number/INT）→空值应用被缺显式值拒绝→显式输入数字0后应用成功，摘要人数等于0→外层取消恢复原HR_New_XC_GZFPJL及空filter→独立1读0写逐字段匹配原绑定。未点击正式保存，未执行流程。证据workflow-trigger-condition-browser-cancel.json及本机condition-draft截图。

高阶模型核定义filter消费者与连线不同：本地WorkflowServiceImpl.filterMatchData→ConvertCondUtils.matchesJoinCondition(data,BaseCondition)，可含字符串/IN，不套此前连线有限操作符结论；日期比较、动态函数的部署执行仍未验。delete/del需精确登记：缓存/事件del可被LIKE/contains匹配delete，不能说delete不触发；但主键回读仅完整tableOperate=delete跳过，add,delete及历史del不等价，保留部署/执行缺口，不改存量编码。高阶最终限定范围无重要阻塞；若未来另加同目标字段目录刷新入口，Loading会变readonly并重置未应用草稿，需届时补保护；当前仅ID/tblid变化加载，无关字段编辑不重查。全目标active，真实filter保存/触发执行、新建领码、完整布局及四文件仍未核销。

本轮最终：目录与工作流12文件113测试通过，新增领域5测试在最终目标失效守卫修正后再次通过；typecheck、受改ESLint（最后两处非空断言已改显式失效诊断）、pages-config/workflow-designs/page-thin/docs及前端独立打包通过，最终正式ClassModel刷新进行中。高阶复核新增functionContext无重要问题；配置编辑不等于部署函数执行已支持。基础定义单记录完整生命周期证据已归档，保存时产品HEAD=d7443692f，并记录本机夹具脚本SHA256。本轮真实写入仅授权夹具创建/三字段浏览器保存/清理，条件环节始终0写/0执行；准备提交条件编辑与烟测证据检查点。

最终typecheck再次exit0，ClassModel正式生成1004文件；15个仅编译编号/时间戳/对象顺序变化的旧分片经语义归一比对恢复。所有本轮检查已终结，未保留未知写入owner。单记录夹具已清理，独立后台tab6保留作为后续烟测入口，原tab5不再操作；当前准备提交推送。


**2026-11-03 触发配置真实保存验收准备。**上一轮8be226ce0已推送。基础定义单记录授权已完整结束且清理，不复用。新增唯一停用夹具806B196D9DA046DC8043DF41830B647D（SMOKE_DATA_CHAIN_WORKFLOW_TRIGGER_830B647D，短码ST0B647D）只准备未创建；原生DataSet预检7读0写ready。计划同一条status2定义在浏览器保存QYVirtualPlat/Base_NavigationInfo触发表映射、Number=0条件及add/edit/delete，再切time并存Cron=0 0 9 * * ?，两次均独立回读全部字段，再按原权限清理。只读现有表的元数据，不调用该表业务CRUD；不领码、不建参数/节点/布局、不启用或执行。浏览器每步wx独立意图，结果未独立确认则cleanup脚本也拒绝，unknown停止不重放。方案与SHA见workflow-trigger-save-preflight.json，当前新增写入范围待确认，实际创建0。


**2026-11-03 用户更新持续目标授权。**用户明确“烟测允许CURD全套操作，不用人工确认”，后续在既定迁移/烟测范围直接执行，不再为每个夹具或CRUD重复询问；本轮触发夹具也已单独明确允许。仍以原SPARK data、当次权限和真实回执执行，使用有唯一标记的测试记录并清理，未知结果停止重放，不扩后端/权限，不把此授权理解为任意删除存量业务数据。当前806B196D9DA046DC8043DF41830B647D已创建1写15读并独立确认，status2，原定义表全字段基线1读0写已取得；浏览器执行中，不重建同一夹具。


**2026-11-03 触发配置完整保存与重开烟测闭环。**同一夹具806B196D9DA046DC8043DF41830B647D（产品HEAD8be226ce0）经原页面/标准组件选择QYVirtualPlat/Base_NavigationInfo、三操作delete/add/edit、人数Number等于显式数字0。表配置只点击保存一次，独立精确回读1读0写确认dbName/tblName/tblid/tableOperate及filter，原生DataViewFilterCodec解码为{field:Number,operator:eq,value:0}，除5目标字段外全行基线不变，status2。关闭重开真实查询恢复三选项及条件摘要。

再切时间类型并填0 0 9 * * ?后取消，界面恢复表类型/空Cron且已保存的条件、多选不变，独立1读0写整行等于表保存结果；重新设置time/Cron，仅一次保存，独立1读0写只activeType/timeExp改变，其余含状态/表/条件/三操作未变。关闭重开显示时间类型、Cron、原表及Number=0。两次浏览器保存均wx意图且独立确认，无unknown/重放。清理第一次2预读401且0写，原RAM会话刷新后1次删除保存14读确认并独立核空；目录可视Total4恢复。无正式编码分配、不建参数/节点/布局、不修改目标业务表、不启用或调用执行。实际调度/事件消费仍未验证，不能以配置保存通过核销执行。完整证据workflow-trigger-save-browser-lifecycle.json；截图reopened/cleaned；准备提交推送本轮证据，不为文档/只读验证重跑无关全仓编译。

**查询节点下一工位只读基线。**高阶模型完整分析已合入当前工作卡，主控复核本地WorkflowExec.executeQueryNode按node_config+requestType=query查模型，现有source-reader仍硬限数据空间设计场景，不能直接当工作流来源读取器。实服原SPARK data在0DD8查询node_type=query共10条、抽前5条，再精确读取5个模型与2个workflow同ID空间（共3读0写）：均模型存在、requestType=query、dataSetId与节点workflow_id对应，2空间均存在。position_type实际number1，dataOperateModId为空，不能把参考字符串型目标当已验证服务类型。样本外5条、来源可达、映射、共享引用和执行尚未核，不能外推全10条通过或重建既有模型。证据workflow-query-node-chain-readonly.json。下一步按当前卡补来源宿主与查询节点完整闭环；全目标active，CRUD持续授权不再逐项询问。


**2026-11-03 查询节点来源链实服核验与正式投影纠错。**继续当前完整节点业务包，不另起总计划。LowcodeDataSpaceModelSourceReader允许显式绑定本次元数据DataSet，保留缺省设计场景限制，逐次核实例身份、命名视图、模型绑定、当前应用/token和查询签名；同场景替换实例及销毁实例拒绝，不复制来源查询/保存逻辑。新回归已先红后绿43测试；与工作流组合10文件125测试exit0。工作流同一pagedata接8个正式来源模型，候选10条分页、详情allPages，均懒加载；View_TblList/View_ViewList正式无PK，不伪造主键。Base_TblField非输出description未提升，呈现按已有cnname回退。

实服28读0写核正式字段后发现_Base_DictType.TypeName/functiondesc、Base_TblField.IsPKey三项IsOutput=0。经原元数据DataView当次字段写权限精确修正，仅3个标志；6读0写预检，1写20读取得ack及独立正式模型回读，unknown=false、重放0，意图complete。TypeName和IsPKey分别阻断来源名称及字段主键策划；functiondesc为呈现/过滤完整性，不夸大为所有来源硬阻断。IsOutput是投影配置，不是授权算法；原服务权限未修改。证据workflow-source-output-repair.json。

修复后原生配置20读0写，无装配diagnostics，字典/表候选分别351/1148总量、每页10条，Base_NavigationInfo字段63/63；再15读0写核六来源候选均Loaded：表1148、字典351、接口87、JSON11、逻辑视图16、数据库视图126。非查询来源保持未加载；无额外保存/执行。证据workflow-source-native-readback及workflow-all-source-candidates-readonly。该结果只证明原生候选/字段读取和投影恢复，尚未证明source-reader.prepare、浏览器来源选择、节点新增、模型字段提交、映射/共享引用和执行。下一步仍按当前完整节点卡接模型目录/字段宿主与来源选择，再做完整保存取消重开，不将本检查点称整包完成。

当前typecheck、受改TS ESLint、pages-config、workflow-designs均exit0；正式ClassModel已生成1004文件，11份纯compiler符号编号及4份仅时间戳/对象顺序的无关分片经全文或JSON归一核对恢复，保留来源构造合同、manifest与semantic-gaps真实产物。新增三字段修复已归档，不存在未核验写入owner；既有sys_edit未知与完整新建领码/执行缺口继续开放。全目标active。

高阶模型限定静态复核本轮无确定阻塞；指出后续无PK来源需沿当前行指针确认，不能调用要求selectedRows的selected()。ClassModel构造语义位于概要，不属于methodGuide；首次把constructor当方法查询失败后按正式query概要+query/prepare方法指南完成并归档workflow-source-guides。docs检查exit0。


**2026-11-03 查询模型新增宿主接入进行中。**上一检查点01c59f3af已推送。补原createModelCreateHost显式models/fields视图地址，缺省不变；先红复现仍用default，改后原56测试通过，并核仅保存本命令视图，其他选中模型草稿保留。当前工作流pagedata补modelCatalog完整核名目录与modelInputFields所属字段模板，均按需加载。新增query-model-create资源复用原ModelCreateHandle及DataSpaceDefinitionSave，核当前工作流和同ID参数定义，固定requestType=query；未创建第二数据空间设计实例。尚未接浏览器来源选择和节点提交，不称完整节点包完成。

集成测试真实复现Field.IsOutput被声明string导致DATA_VIEW_SAVE_VALIDATION，未改前端强转或放松校验。实服12读0写取三模型合同，5读0写对照8D1正式设计及唯一物理表6F8C35ECCE554F4881C965D271DF5FC8，另1读核30物理字段：0DD8的Base_DataModel_Field中11处FieldType错误均varchar，实际8处INT、2处DATETIME、1处BIGINT。经同一原8D1元数据DataView精确11身份修正FieldType；预检6读0写，修复1写16读含独立元数据及正式模型回读，ack/confirmed=true、unknown=false、重放0、意图complete。未改物理表结构/后端代码/权限。证据workflow-query-field-type-repair.json；测试fixture仅按已实服修正的整数成员更新，不通过改fixture掩盖原故障。修复后新增query模型及所属字段、取消、独立夹具回读2测试通过，正在补跨目标、迟到和权限拒绝组合回归。

纠正前文高阶模型关于无PK来源必须改用指针的建议：当前DataView的valueField=rowid已支持keyless选择值，既有两项完整测试核controls.selected()及选择值与currentRow分离，不能改成指针旁路；后续来源组件继续复用原DataSpaceSourceControls选择值链。全目标active；新公共声明、完整门禁、浏览器节点CRUD仍待完成。

最终组合12文件186测试、typecheck、受改ESLint全部exit0；pages-config/workflow-designs/docs及单独前端打包通过。高阶复核发现完整ModelCreateHandle的createArray可绕过query来源prepare，已在类型和运行对象同时移除；新增先红后绿回归。另补参数异步加载期间出现目录草稿时的再次clean检查、捕获视图身份及持续参数归属核验，保留并发草稿0提交。高阶限定最终复核未见新增确定阻塞。正式ClassModel再次生成完成；15份纯编号/时间戳/对象顺序噪声经归一核对恢复，保留真实宿主、工作流编排模块及索引产物。

新配置实服11读0写无diagnostics，同IDBase_DataSet返回1条、modelCatalog完整4条，选中模型default与字段default/modelInputFields均未加载；证据workflow-query-model-host-readonly。实际新查询模型/字段保存目前仅HTTP夹具验收，不冒充浏览器或实服模型新增通过；本轮实服写入仅已独立确认的11项FieldType元数据。下一动作：新来源确认窄组件复用DataSpaceSourceControls和当前查询模型owner，接完整节点创建/映射命令及保存/取消/重开，再用唯一停用夹具做浏览器真实CRUD与精确清理。正式创建领码、层次输出执行、四文件及全架构目标均保持开放。


**2026-11-03 查询节点创建与来源页面接线进行中。**生产HEAD ab99f7bb1。新增query-node-create复用上一工位模型owner，在同一DataSet先确认模型及字段，再依实际所属字段派生参考items/Count输出目录，节点原生新增固定workflow_id、position_type=1、node_type=query、node_config=modelId；节点精确ID保存及独立queryview回读，不保存无关节点草稿，不清空既有节点config。新窄组件workflow-query-node-create复用DataSpaceSourceControls和标准Dialog/Form/Select/Text/Table，主页面接dirty、全局取消保护及新增后选中；标准组件目录/概要/指南已归档workflow-query-create-ui-guides。已先红复现无新增入口，来源选择→预览取消→模型字段节点创建的26项页面集成测试通过；领域新增/权限拒绝/unknown核验不重放8测试通过。

实际物理表538A408204004315BB5D336BA6A95C85及22字段只读各1请求，核对Node正式模型发现7处FieldType错误（2TEXT、2DATETIME、2INT、1BIGINT），含position_type原varchar阻断原DataSet保存。经8D1正式元数据DataView原权限预检6读0写、修复1写16读并独立正式模型回读确认；意图complete，无unknown/重放，不改物理表/Java/权限。证据workflow-query-node-type-repair.json。fixture只在实服修复后将position_type设INT，未用字符串强转规避验证。

高阶复核发现节点unknown核验为SPARK_SAVE_NOT_APPLIED后第三次核验会重发：已补nodeNotApplied状态，普通核验入口锁定，只有独立明确的重提原身份命令可重新提交；原创建值被后续修改时阻止核验/提交，保留修改。两项回归先红后绿，正在补确认ack后独立回读失败只读重试。公开model只允许preview/setName/getState，避免外部跳过节点命令丢失模型身份；模型恢复仍沿原owner。首次页面测试找不到传送到body的页脚，按RendererButton组件定位后通过，未改产品页脚合同。弹窗关闭使用正式closeDisabled，不猜底层属性。

当前新增三记录停用夹具workflow-query-create-fixture仅17读0写预检ready，实际创建0；其脚本从已验原三记录生命周期独立复制，使用新标记/意图，start.position_type按实服INT为数字0，不重放历史夹具。浏览器来源确认、真实模型/节点保存、独立回读、重开及清理仍待执行；当前没有新未清理夹具或未知owner。全目标active。


**2026-11-03 实服查询节点创建通过、立即编辑暴露公共回执凭据断链。**新夹具DF08C3D072FE487CA60451755FFCD657，标记SMOKE_DATA_CHAIN_WORKFLOW_QUERY_1793648269460，短码SMCD657；原DataSet创建停用定义/同ID参数定义/开始节点FDEFAE7E2C1BC7AC6F78ABCE052195EE共3写44读独立确认，无unknown。浏览器tab6真实JSON来源TestJSON0819选择→精确prepare六字段→预览取消，独立2读确认模型0、只有原开始节点，关闭守卫恢复。再同来源预览改唯一模型名SMOKE_DATA_CHAIN_QUERY_MODEL_5FFCD657，wx意图后只点击创建一次，来源/模型字段/节点沿原DataSet确认。独立4读核1模型0459FB33D84B30C0C49B2CFA41A8E0CB（dataSetId=夹具、requestType=query、DbId=EB63C2BFA0394BD58D777E56B3810F09）、6字段、1普通节点B0875CB705BC22DC04BE30407AC50E26（position_type数字1，node_config精确模型ID），输出8项items/Count+6字段的rowid及pid对应；原参数整份inputParams不变。

普通节点描述改后取消，独立1读整行等于创建结果。随后单次保存描述SMOKE_DATA_CHAIN_QUERY_NODE_UPDATED被服务500明确拒绝：编辑权限token的pkValue类型不支持；独立1读描述仍空、整行基线不变，未重放保存；取消本地拒绝草稿并关闭设计。根因源码已定位共享DataSpaceQueryContext.acceptSaveReceipt将snapshot.systemKey表新增凭据赋给新行lingma_sys_key，save-parity测试还断言新行后续Changed用model-token，违背正式查询行凭据身份。当前正在按原数据链补公共确认后新行查询/权限回接，不绕过服务或放松权限，也不把编辑失败称通过。证据workflow-query-create-browser-lifecycle.json当前状态created/edit-rejected/cleanup-pending。

**当前待清理精确11记录**：上述定义1、参数定义1、开始节点1、查询模型1、普通节点1、所属字段6（字段ID见同证据creationIdentity.fieldIds和本机workflow-query-browser-create-intent.json）。本轮尚未清理，均已知确认落库，无unknown；不得调用create重建。浏览器tab6当前目录、无草稿，后续先修公共新行凭据断链→验证编辑/重开→先清理精确新node/6fields/model，再原三记录fixture cleanup并独立确认全空。无布局文件、无流程执行、无编码分配。


**本轮夹具已全部清理，前述待清理转历史状态。**同一节点重开设计后由正式查询获得当前行凭据，保存不同描述SMOKE_DATA_CHAIN_QUERY_NODE_AFTER_REOPEN一次成功，独立1读确认仅description改变、其余含模型ID和8项输出逐字段不变。此为根因诊断，不能当新增回执链已修复；没有重放先前明确拒绝的编辑。保存截图workflow-query-reopened。

原SPARK data新鲜查询原权限预检8读0写，按明确node1/fields6/model1依次3写40读ack及独立核空；再原三记录fixture 3写60读删除开始节点、同ID参数、停用定义并独立核空。总11临时记录全部清理，unknown=0、重放0；目录浏览器Total4原四条恢复，截图workflow-query-cleaned，tab6已handoff、无草稿。证据workflow-query-create-browser-lifecycle已改为creation/cancel/reopen/fresh-query-edit/cleanup confirmed，immediate-edit-chain failed。

**下一工位公共数据链修复方案（当前完整查询节点包内必要阻断）。**影响src/platform-adapters/api/platform/data-space/runtime/query/data-space-query-context.ts、data-space-runtime-api.ts及原save-parity/runtime测试，必要时同一DataView执行器恢复合同。正常新增回执不得将table systemKey作为row token；新增尚未正式查询的行要保持权限待读，不伪造授权。原owner按本次新增正式ID精确查询并通过私有受信context接回行权限，保留原列表总数、其他行、草稿与选择；正常ack和unknown核验均覆盖。save的mutation队列内不能调用等待自身的普通query通道；只在当前持锁内部精确读取，其他查询/写串行边界不变。ack后读失败不得变写unknown或再次POST，须有已确认待读及只读恢复。高阶模型已核具体设计；下一轮先把parity中错误断言新行Changed用model-token改成红测试，再成组修公共链并真实新增后立即编辑验收。不能在页面加整页refresh掩盖问题，不能扩大权限或改Java。完整字段/输入映射配置、执行消费、1:1/四文件及其余工作包仍开放；全目标active。

最终门禁193测试（12文件）、typecheck、受改ESLint、pages-config/workflow-designs/page-thin/docs及单独前端打包均exit0。ClassModel正式刷新1007文件；16份只含compiler编号/时间戳/对象顺序的分片、1份仅JSON Schema required集合顺序变化的分片均经全文归一比对恢复，保留新节点命令、窄组件、manifest与semantic-gaps真实产物；新公开节点save/cancel/resubmitNotApplied指南已查询并归档workflow-query-node-guides。当前没有未确认写入owner、临时数据0残留，准备提交推送本完整创建检查点；查询节点整包继续因新增回执行凭据、完整映射及执行等缺口保持开放。

最后复核又发现仅检查原values会漏掉后续新增dataOperateModId等字段；已改为复用原definitionTargetDraftSignature捕获并核对整条原生创建意图（含patch/diff、创建/删除状态），不另造字段比较算法。新增该反例先红后绿，最终12文件194测试、typecheck、受改ESLint和前端打包再次exit0；正式ClassModel再次刷新1007文件，17份纯噪声按同一规则核对恢复。此强化在实服烟测后完成，未重建已清理夹具；新增后即刻编辑的共享回执问题仍未修复。下一轮先补该公共链红测试和完整修复，再以新唯一夹具真实复验；全目标active。

**2026-11-03 公共新增回执行权限修复进行中（未提交、未实服复验）。**已删除acceptSaveReceipt给新增行复制table systemKey的错误逻辑；已确认新增行先只读待正式权限，原runtime对本批新增ID精确查询并以受信私有context回接，失败保留已确认待读而非写unknown。新增DataView只读恢复入口及查询节点读回恢复接线；unknown核验携带原正式模型和私有权限上下文。补数值主键0、缺失/重复/越界、隐藏/脱敏/只读与原总数测试。包内runtime当前132测试通过，parity119测试上一轮通过；typecheck已启动（日志save-row-permission-typecheck），ClassModel正式刷新正在执行，尚未称门禁完成。原有删除新增行已主动清理overlay，旧测试期望再次discard=1已纠正为0。高模型只读复核发现别名主键、恢复并发owner转移、旧pending行被后次新增隐式恢复三项；前两项已修并补延迟读并发保存防护，第三项已限制自动恢复仅本批新增ID，待补回归。实服新增后立即编辑仍待新唯一夹具验证；无新实服写入，前11临时记录清理结论不变，整体目标active。

**2026-11-03 公共新增行权限链修复与真实回归通过。**正常保存只对本批新增ID精确读取正式行权限，删除表新增凭据向行凭据的错误继承；回读失败时写已确认、行保持只读，可沿DataView.refreshSavedRowPermissions只读恢复，禁止重放POST。未知新增核验保留受信查询context及别名主键正式请求字段。自动恢复不顺带替换此前pending行，避免其DataView值与基线分离。恢复期间同视图保存/替换互斥；只读恢复不消费原context，参数直接改变导致DataView拒收后，原基线和草稿仍可恢复参数重试（只有成功写入消费基线）。高模型两轮复核的四项边界均补回归。255包内runtime/parity测试、1035 spark-data测试、95工作流测试共1385项通过；typecheck/受改ESLint/前端打包及pages-config/workflow-designs/page-thin/docs通过。最后纯缩进整理不改行为，最终生成与全仓lint仍执行中。

实服新夹具F94EE9E8E46345EDA32F5C0B8E05FF5F（SMOKE_DATA_CHAIN_WORKFLOW_PERMISSION_1793650514417），原链3写47读确认停用定义/参数/开始节点89D0CF4694F7637EED5E09A655541D40。浏览器tab6选择JSON TestJSON0819→六字段预览→唯一名称SMOKE_DATA_CHAIN_QUERY_MODEL_8E05FF5F→仅一次创建：模型803A991AFB2D552BAB038E93D0B1B89B、六字段及普通节点E9DDB1EABB57EDA386F25AFBE5C72D48。不重开设计、不整页刷新，立即描述SMOKE_DATA_CHAIN_QUERY_NODE_IMMEDIATE_EDIT保存成功；独立原SPARK data回读确认2节点、1模型、6字段和输出8项归属正确，未发生此前pkValue类型token错误。截图artifacts/data-chain-smoke/2026-11-03-query-immediate-edit.png；可提交证据evidence/data-chain-smoke/2026-11-03-new-row-permission-browser-lifecycle.json。

清理前8读0写精确权限预检；新增节点/六字段/模型3写40读确认全空，原三夹具3写60读确认全空，11条临时记录全部清理。unknown=0、重放=0、无执行/领码/布局文件写入，浏览器目录Total4恢复。首次预检401为授权会话到期，正常刷新已授权会话后17读0写通过；清理运行器phase实际complete，主控最初误判期望cleaned只阻止后续动作，没有重跑已确认清理。全目标仍active：查询完整映射和执行、1:1与四文件及后续工作包未完成，不能以公共修复通过宣称全部迁移通过。此检查点验证后按用户授权提交推送1031。

最终全仓 pnpm run lint exit0；正式ClassModel刷新1007文件exit0，18份纯时间/编译编号/required集合顺序噪声经全文归一比对恢复，保留11份实际公开合同及关联类型变化分片。DataView.refreshSavedRowPermissions目录/概要/动作指南已用正式provider查询并归档saved-row-permission-guides。1385测试、类型/全仓lint/前端打包及上述四项门禁均通过；未将已知历史完整build:check的未使用声明基线称为通过。所有新增临时数据清理确认，无unknown owner残留。

**2026-11-03 查询节点完整配置与下游消费工作包 implementing（接续582817ff2，非完成声明）。**高阶模型已按固定参考1147b00ee核对：A字段输出/别名/类型/值函数/排序分组及派生输出目录，B模型Filter与来源type=inputParams的ValueFun（节点input_mapping非这两者真源），C正式连线祖先输出到下游消费；以同一停用临时流程连续验证编辑取消、保存独立回读、重开、消费及精确清理。影响原workflow-editor pagedata、原生工作流设计目录及workflow-definition领域命令；最大限度复用标准FieldValueFunction/RendererFilterExpression与原DataSet，按实际缺口扩展已有公共能力，不复制参考fieldRows草稿。先提取节点创建已验证的输出派生规则供新建与编辑共用，编辑保留items/Count和字段原ID、未知属性，禁止无声丢弃无法理解的旧映射；随后统一字段变化与所有引用该查询模型节点的output_mapping提交/恢复，分别确认来源。不清空query.config，Java参考已有分页消费者；层次输出items/Count与实际行列表路径须实服单独验证，不能猜路径、不能改Java。未知结果仍原owner核验且不重放。共享字段改名/关闭输出需明确依赖命令核查，普通保存不全空间扫描。各阶段及ClassModel指南/实现/真实证据继续同台账记录，整包和全目标保持active。

**查询字段配置实施进度（未提交、实服进行中）。**新增query-output.ts统一新建/编辑派生，保留items/Count与字段ID、未知属性，拒绝非法/无法归属映射；query-node-create已复用。query-fields.ts只组合原DataView/DataSet，维护说明、输出别名/勾选、排序分组，并同步同模型query/copy节点真实变更输出；未变化输出不要求节点写权限。原生UI绑定标准r-checkbox/r-text/r-select/r-number，保存/取消接同一领域命令；FieldType/ValueFun/Filter、祖先输出和下游迁移仍属后续A/B/C未完成部分。高模型两项复核（未变化输出误需权限、遗留派生草稿遗漏）已修，测试含同模型多节点、其他节点草稿、部分生效保持unknown/不重放、读回完整后原捕获接纳、取消前派生草稿清理；无字段草稿但有无法归属节点输出时明确冲突，不能返回空保存成功。最后定向26测试绿；全工作流108测试上一轮绿（新增主键输出保护后将复跑），typecheck与受改lint最近均无错误，ClassModel已正式刷新1009文件；正式组件目录/概要/指南及继承数据绑定指南已归档workflow-query-field-ui-guides、workflow-query-field-binding-guides。

当前新实服夹具**1DBEADD828574315899578486A9FB28D**，标记SMOKE_DATA_CHAIN_WORKFLOW_FIELDS_1793652127626，短码SMFB28D；新鲜17读0写预检后，3写47读独立确认停用定义、同ID参数定义和开始节点0419E93543DEBBEE0C52DD912E946CF4。尚未浏览器创建查询节点、尚未清理这3条；unknown=0，不重跑create。后续同一夹具浏览器新建JSON查询模型/6字段/节点，验证别名/输出勾选/取消/保存/独立回读/重开，再精确清理全部夹具。未执行流程、未领码、未改布局。独立临时脚本workflow-query-fields-fixture.mts及checkpoint持有精确生命周期；前两轮11记录均已清理，不复用其结束意图。

查询字段最新验证：工作流108测试已通过，主键输出保护及后续取消/类型修正后定向26测试通过；最近typecheck/受改ESLint均无错误，正式ClassModel已刷新。发现测试it.each传数组会被展开成参数，已改为对象用例，确保反例实际校验目标字段而非因参数形状错误抛错。原字段说明UI测试补齐正式输出元数据，覆盖不输出字段说明保存不要求节点写权限、不夹带节点名称草稿；输出实际改变且同一节点有独立草稿时明确冲突。新增UI仍在原节点工作区内，1:1完整布局尚未验收，不宣称完成。浏览器已对新夹具发出一次创建查询节点意图（模型名SMOKE_DATA_CHAIN_QUERY_MODEL_6A9FB28D），当前等待原owner完成，不重复点击；artifacts/data-chain-smoke/workflow-fields-browser-create-intent.json phase=prepared尚待独立回读转confirmed。该夹具仍待清理，禁止重建或使用旧轮次已结束脚本。

**本轮字段输出/别名/排序分组链实服通过，前述待清理状态已结束。**查询模型9E2F32BCDE1091A1A04FB436122651E3、普通节点E7A4E248E8FFD068EF3D63A6518847B7及6字段在同一夹具中创建；浏览器将name别名smokeTitle、pid输出取消、name.Order=2先暂存再取消，独立回读确认6字段原值不变。重复明确编辑并单次保存，独立2读确认3处字段变更与节点输出同步为7项（根2+有效字段5），items根97A131E46ECE468F9D51B23E26682441、Count根C8C2F002724F493EB5A4BD9899217AAD均保留原ID；逐成员核对其余字段和开始节点完全未变。关闭后重开并选中同一节点，浏览器确认smokeTitle、pid输出0、Order2恢复。截图query-fields-reopened，正式证据workflow-query-fields-browser-lifecycle已归档。

清理8读0写精确权限预检通过；新增节点/六字段/模型3写40读确认删除，再开始节点/参数/停用定义3写60读确认删除；本轮11条临时记录全部独立核空。无unknown、无重放，无流程执行/领码/布局写入。浏览器目录Total4恢复，截图query-fields-cleaned，tab6已handoff且无草稿。109工作流测试（11文件）、typecheck、受改ESLint、前端打包、pages-config/workflow-designs/page-thin/docs通过；最终正式ClassModel刷新1009文件完成，18份纯时间/编译编号/required集合顺序噪声已全文归一核对恢复，仅保留新增两命令真实派生合同及manifest/semantic-gaps变化。高阶最后限定复核未发现新增确定阻断。全仓lint正在最后执行，不冒充已通过。

**续接工位**：A尚余FieldType/计算字段/值函数与更完整配置流程；B模型Filter、来源inputParams.ValueFun与祖先候选；C真实连线/输出取值路径及实际服务消费；原字段表仍在380px侧栏，完整参考1:1布局和四文件尚未完成。当前对有下游连接的输出结构修改是未核定依赖时的显式诊断，不是永久产品规则；必须继续恢复下游引用维护，不能将该限制当成完整迁移。未知部分生效保留原捕获并只读核验；全目标active。此为可恢复检查点，不称完整查询节点工作包交付。

本轮最终全仓pnpm run lint已exit0；typecheck、受改lint、109工作流测试、前端打包及四项门禁均有exit0证据。正式生成1009文件后18份纯噪声核对恢复，实际产物为两个新领域命令分片及manifest/semantic-gaps，不手改生成合同。当前全部临时数据0残留、unknown0、重放0。按用户授权提交推送字段配置检查点，完整查询节点工作包和全仓总目标继续active。

**B查询输入与条件工作包 implementing（接续f83d3beb1）**。已按高阶模型建议及本机只读Java源码核对：顶层GetInputParam的ParamName=节点ID.字段名只取两段；items.name不是递归路径，不能照搬参考平铺根/子字段。先完整接通常量来源ValueFun、平面开始输出引用及模型Filter编辑/取消/保存/独立回读，保留node.input_mapping/config。实际消费仍须实服独立验证（本地源码不代表部署支持）；新增候选不开放尚未核定的查询层次输出，保留诊断和原定义。候选由同DataSet的只读临时投影视图绑定标准组件，原节点/连线DataView的当次可读身份与字段决定候选，非第二数据真源。当前RendererFilterExpression缺inputParameterDataViewKey标准选项视图接线，先按标准组件优先原则补同FieldValueFunction的公共选项合同，复用useFieldOptions并提取实际重复的输入函数上下文合并逻辑；同步组件回归/正式ClassModel刷新，再按目录概要指南接业务界面。影响标准过滤组件props/vue、实际共享候选hook、现有值函数字段、对应测试及原工作流目录/领域命令/场景配置。只改前端与实服定义测试记录，不改Java，不执行任意既有业务流程。

**2026-11-03 B输入/Filter公共链继续实施，尚未实服验收。**新增原DataSet上的只读临时候选视图，沿正式连线检查归属、循环、可读输出、失效端点和共享模型消费者交集；仅开放已核定的平面开始输出，层次输出继续诊断。标准FilterExpression补完整inputParameterDataViewKey并与FieldValueFunction复用原useFieldOptions，候选变化保留未确认内容且拒绝旧回调。来源ValueFun和模型Filter解析/校验复用DataSpaceDesignApi/DataViewFilter，原节点input_mapping/config不动。原查询字段保存命令扩展为同一查询配置范围（字段、ValueFun、模型Filter及说明），unknown恢复优先交原捕获批次核验，不因后来连线变化重建或重放提交；22项领域组合测试通过。下一界面将明确统一“保存查询配置”，移除查询模式下独立模型说明保存入口，避免同一模型草稿被另一按钮夹带。

新增真实标准组件回归先红复现：取消指定行但原值未变时，值函数未确认弹窗未关闭。已监听原DataView.editingDiscarded，精确对应行或全部取消时释放弹窗并拒绝迟到确认，其他行取消不干扰；43项候选/过滤/值函数/保存组合测试通过。正式ClassModel再次编译生成正在执行，界面指南查询、B浏览器烟测及实际服务消费尚未完成。本工位无实服新增写入、无新临时记录、无unknown残留；上一轮11条已清理结论不变。全目标active。

**2026-11-03 B查询配置定义链实服检查点通过，执行消费仍开放。**原设计页接标准FieldValueFunction和RendererFilterExpression，完整视图键绑定原字段ValueFun/模型Filter，明确单组“保存查询配置/取消查询配置修改”。高阶复核发现仅未应用编辑时取消事件未命中，现整组取消精确通知当前模型和已加载字段身份；真实组件回归覆盖弹窗未确认、Filter未应用及原DataView零提交。公共FieldValueFunction同步处理editingDiscarded，旧回调失效。字段类型目录原仅存在组件层，已将同一算法下沉DataViewFilter.fields，编辑器委托、保存校验复用。

门禁曾指出业务TS自建static-data候选表，未放宽基线。尝试将候选目录写场景配置被ScenarioViewConfig正式校验明确拒绝（静态来源非正式场景模型），已完整撤销该配置尝试。现DataViewOptionCatalog在公共spark-data承接本次派生选项目录创建、稳定替换和释放，业务只从当次可读定义投影value/label，不复制正式记录、权限或草稿；失权清空的原测试仍覆盖。page-thin和pages-config已通过，无门禁豁免。正式ClassModel已再编译生成，目录概要指南归档workflow-query-input-ui-guides和input-data-guides；23份纯时间/编译编号/已知required集合顺序噪声全文归一核对后恢复，保留实际公开合同。

实服新夹具F12D0C3E33F64A828E95869EF3DD8046，标记SMOKE_DATA_CHAIN_WORKFLOW_INPUT_1793654815740，短码SMD8046：17读0写预检后3写47读确认停用定义、参数定义及开始节点C5BA7D19CC5FCAA92A745D14E904F84D。浏览器JSON TestJSON0819创建模型FE10DA0DAECCF42BA6746153A202D2B2、6字段与查询节点074544398EADF5D4468F79886104BDE5；独立3读核1模型/6字段/2节点。未应用Filter输入SMOKE_INPUT_FILTER_CANCEL后整组取消，浏览器恢复0条件。随后name字段ValueFun={Type:GetConstValue,Value:0}和模型Filter(name=SMOKE_INPUT_FILTER_SAVED)经单次原DataSet保存，独立两轮各3读确认，两节点含input_mapping/config/output_mapping完全未变，其余五字段不变；关闭并重开同节点，浏览器显示同Filter和值0，截图query-input-reopened。期间界面热加载曾按新公共导出整页重载，发生于已确认保存之后，无未知owner、无重放。

清理8读0写精确预检后，查询节点/六字段/模型3写40读确认全空，再开始节点/参数/停用定义3写60读核空；共11条临时记录全部清理。证据evidence/data-chain-smoke/2026-11-03-workflow-query-input-browser-lifecycle.json。无流程执行/领码/布局写入。140工作流及输入UI组合测试、239公共过滤回归已通过；最新typecheck/前端打包/门禁与全仓lint正在收尾，不能提前宣称最终门禁全绿。包内独立filter测试曾9项找不到根级GlobalElButtonStub，改用项目正式根vitest配置后239项全绿，未修改测试预期来掩盖产品故障。

下一工位仍需完整B/C：实参来源API/逻辑视图的inputParams.ValueFun真烟测、正式连线祖先引用、实际部署流程取值与查询结果消费、层次输出/共享模型引用维护，以及A类型/计算字段、完整1:1与四文件。当前只证明定义编辑和持久链，不称整个查询节点或全仓完成；整体目标active。

最终门禁已确认：typecheck、全仓pnpm run lint、前端build:fe、pages-config/workflow-designs/page-thin/docs均exit0；140项工作流/输入UI组合和239项共享过滤测试通过，最后目录实现纯lint整理后8项候选归属/失权/释放回归再次exit0。最终正式ClassModel编译生成1013文件exit0，23份纯噪声已逐份归一核对恢复；保留2份既有实际变更分片、4份新增分片及关联manifest。高阶最后限定只读复核未见新增确定阻断。浏览器目录Total4已恢复，query-input-cleaned截图已保存、tab6无草稿并handoff。所有11条夹具独立核空、unknown0、重放0。此检查点按用户授权提交推送1031；B/C执行消费及全架构总目标继续active，不标完成。

**2026-11-03 B/C完整消费工作卡 implementing（接续8d4b4b210）。**上一轮为progress：正式提交推送且11条实服夹具核空。本轮高阶只读核定同一停用流程“开始→参数化查询A→消费A实际输出的查询B→结束”，完整页面创建正式连线、输入映射、保存重开、单节点/整流执行和精确清理；不以只保存ValueFun或单节点冒充此卡完成。固定参考执行为runSingleNodeTest({workflowId,nodeId,inputParams:{ancestorId:[row]}})及runWorkflowTest({workflowId,startParams:[业务行]})；参考把多参数拆成多行是待纠正缺陷。完整测试可能异步存节点实例、返回列表可能包含失败/缺失/裁剪结果，均须实服核定且按精确归属清理，不能用HTTP200代替通过。

只读实服1请求核sys_edit的sysid参数，未返回parzdtype。进一步源码发现工作流来源prepare仍沿公共reader的varchar缺省，和本任务保留未发布类型要求不符；先红复现其未传missingInputType=preserve，现工作流包装固定传preserve，来源定义不改、权限不放宽，未知类型保持空白，不能据此假称来源支持完整类型。此修复属于原B来源合同范围。

当前缺口：本仓没有数据工作流测试客户端，既有bindDataSetCommandSubmit语义可复用但资源身份类型限定file；不能伪造designer.execution后端模型或文件来源。按既有完整工作包补数据层真实workflow-execution命令适配，使用原scope、原DataSet/DataView一次提交/原未知捕获，verify无实际服务查询协议则明确持续未知且禁止重放；业务页面不发HTTP。先以固定不存在目标负向核服务路由，再对独立确认的唯一停用只读查询夹具执行；完整流程的实例落库能力及清理合同须先核定。正式连线CRUD复用原Connectors视图，端点归属/重复/自连/环及未确认提交由本领域命令与原数据链承接；不把布局JSON当正式连线。以上与原工作卡同台账，不另起总计划，不改Java/启动部署后端。

**B/C实施进度（当前未提交、有效执行未验收）。**已新增真实workflow-execution语义命令资源，复用原bindDataSetCommandSubmit，资源身份不再伪装file；请求retry=0，未知保留原捕获，服务无按请求核验协议时verify持续明确未知且不重发。正确包内配置11项执行资源测试通过，覆盖0/false/空/null、业务行保持、外来身份、未知重复核验0重放、失败结果与递归剥离内部权限回执；首次根vitest未选中colocated测试，已纠正，未以“未选中”当有效测试。实服唯一不存在节点负向1读1POST明确[1003]节点不存在；首探针因服务消息带代码前缀误标unknown，经目标已独立核空+原明确不存在响应核定为已知拒绝后释放旧诊断owner，新增前缀反例先红修正，再用新唯一负向目标复验knownRejection=true、子进程exit0，无定义写入、无实际节点执行。

新增原Connectors领域新增/精确保存，原Graph.connectableKeys/onConnect接线；自连、重复、跨流程、开始/结束边界与环拒绝，取消0请求，未知保存沿原批次只读确认不重发；领域和页面定向回归已绿。新增测试面板直接绑定同DataSet命令输入/只读回执，未确认JSON输入与全页dirty/运行锁衔接，取消0执行，单节点0/false输入及回执绑定UI回归已绿。高阶发现整流成功子集误判success，已先红修正：响应接纳与complete/partial/unverified分开，外来节点不可接纳；条件分支不机械要求全图。新增WorkflowExecutionContext在显式整流执行前沿原关系查询视图按当前连线端点读取条件，捕获可达图及可证明必经节点；同端点重复条件拒绝，不在前端求值条件、不扩大普通保存。原关系视图保留；必经与条件分支领域回归已绿。当前12文件124工作流测试、11执行资源测试通过；新typecheck/受改ESLint及ClassModel正执行，未称最终门禁完成。

只读实服核sys_edit来源：GetView经原设计DataView返回一个数据库表Base_AppSystemList，按rowid=GetInputParam(sysid)过滤，含数据库子表，无接口执行源；源码前端参数未声明类型保持未知。真实触发表唯一1FD4DFAF725F4F759A45700BC6838F3C、连接EBEFF17BBB6443B185D6FB32FF69F0BB、库QYVirtualPlat。完整测试的表触发启动行会按主键回库，必须配置这个真实触发表并以rowid启动，不将activeType临时改time绕过。Base_WorkflowNodeInstance当前正式模型查询为0条：整流可能异步生成实例，需先沿真实物理表来源建立可核验清理的正式SPARK data承接（不伪造后端模型/权限），或确认已有正式清理通道；在此之前不发有效整流执行。此为待补能力，不是全目标blocked，仍可推进参数化来源、单节点和连线完整链。

本工位尚无新增正式夹具、无实际流程执行；上一轮11条仍全空。授权会话一次只读401后已正常刷新并完成1读来源结构核对，未重放写入。后续按同一完整工作卡继续有效夹具、祖先实际输出、整流实例精确清理；全目标active。

**完整消费夹具已创建，待继续，不可重建。**7755BA4C36A64752A09527680B8F2D19，标记SMOKE_DATA_CHAIN_WORKFLOW_CONSUMPTION_1793658601528，短码SMF2D19。原链17读0写预检后3写47读确认停用定义、同ID参数定义及开始节点FE6F513F737167E35EA5B36478136FD0。定义触发表真实Base_AppSystemList/QYVirtualPlat/1FD4DFAF725F4F759A45700BC6838F3C，activeType=table、tableOperate=edit、status=2；参数Name=rowid、Value=本应用ID，保留额外成员。当前只有这3条临时记录，未清理、无unknown，不重跑create；独立生命周期脚本workflow-consumption-fixture及checkpoint持有原身份。尚未创建运行实例清理模型、查询A/B、结束节点、连线，尚未有效执行。

纠正前文实例来源检索：实际Java常量为Base_Workflow_NodeInstance，按类名Base_WorkflowNodeInstance查空不是来源缺失证据。以实际表名重新核定：正式模型0，物理表唯一E7F71B1AADC24EFA914E8E0E7963FA29，QYVirtualPlat/EBEFF17BBB6443B185D6FB32FF69F0BB，18字段完整读取，实际主键rowid、node_id、workflow_instance_id、status；禁止猜camelCase列。sys_edit根来源DbId/DbName已独立GetView匹配同连接。高阶只读确认临时清理模型绑定真实物理来源、原数据权限与精确实例身份的方案无确定原则阻断；实例查询可用不代表每行删除可用，须由当次返回逐行核权；四节点实例须同一workflow_instance_id、终态后清理核空，不重跑整流、不猜额外主实例表落库。

**消费夹具扩展已确认（仍未执行，待继续清理）。**同一7755BA4C36A64752A09527680B8F2D19中，浏览器经真实表来源创建临时清理模型1360452C6FF13895882EE85FF0423A0F，名称SMOKE_DATA_CHAIN_QUERY_MODEL_RUNTIME_0B8F2D19，绑定Base_Workflow_NodeInstance/QYVirtualPlat/EBEFF17BBB6443B185D6FB32FF69F0BB；18字段及附带查询节点FCAC42A05DF02BE154F0A8012BD84087均3读独立确认。仅将node_id（19339A0F2BEDE700D1D3AADA785647D1）、status（373B6D29914123B5EC41CDD99A91A15A）、workflow_instance_id（7384D9664449C884C4686BE7C1700D35）的IsOutput改1，原rowid主键输出保留；单次保存，6读独立核正式模型四输出及运行查询本次start.node_id返回0，未读取输入/输出日志正文。原source字段均来自18项正式物理字段，无伪造模型、文件或权限。创建与输出保存意图分别workflow-consumption-runtime-model-create-intent、runtime-output-save-intent，phase=confirmed，18精确新字段IDs见前者，不重建/重放。

清理模型附带节点已按计划退役，以免进入执行图：边界脚本8读0写预检后，一次原节点DataSet混合新增/删除（1写17读）删除FCAC42A05DF02BE154F0A8012BD84087并创建结束节点B1E803B125E2F94E42EBB9E4B413BB5A（position_type=2、node_type=query），独立核只剩原开始与结束两节点、开始整行未变；boundary-intent phase=confirmed。清理模型与18字段保留到实例核空之后再删除。

当前正式待清理共23条：定义1、参数1、开始1、结束1、清理模型1、字段18；无连线、无查询A/B、无运行实例、无unknown、无实际执行。浏览器tab6当前目录、此设计已正常关闭无草稿。下一步同夹具重开保存开始参数派生输出，UI创建sys_edit查询A/B与三条正式连线；映射A.sysid=START.rowid，真实单节点验证输出后再开放B对A的平面字段引用；再按同工作卡执行整流、终态实例精确回读/核权/删除核空及全部夹具清理。不得调用base create重建；base cleanup前须先清理结束/其他节点和所有模型/字段/连线/实例，使其只剩原三记录范围。

**参数来源类型核对纠偏。**此前8D1默认查询没有返回parzdtype，不能据此认定工作流实际来源未声明类型。A创建后回读为varchar，最初“应为空”断言失败；未重放保存或改数据。已沿实际0DD8的_Base_ParamList正式模型+显式parzdtype投影5读0写核定：该字段已发布，来源参数AA6B31630F2840D0AF890B06AAF194C0（pid=sys_edit、parname=sysid）真实parzdtype=varchar；新模型与源一致。相应保护保留未发布类型的实现仍有效，但本例不是未发布类型验收。来源事实以实际宿主模型/投影为准，不以另一场景缺省输出替代。

查询A已确认：模型84208BBFE4FC133DFC382DD959205B6E，节点20962673DE207205AFBC0759AE2AD752，31字段（30输出定义+sysid来源入参5D3954E771DE8D0EE32D54EF170CA7DD，FieldType=varchar、ValueFun空），Name=SMOKE_DATA_CHAIN_QUERY_MODEL_A_0B8F2D19、Type=视图、MetaName=sys_edit、DbId=D0624BDE07FA475B90D5653994A6493D、requestType=query。4读独立核2模型/3节点/49字段/0连接器；创建意图query-a-create-intent已phase=confirmed，精确31字段IDs见同文件，不可重建。开始输出单次保存已2读确认只有rowid平面输出，整份参数保留原字节；中途RAM读取401只刷新已授权会话再读，未重放写入。当前待清理56记录：原23+查询A模型1/字段31/节点1；尚无B、连线或实际执行，unknown0。


**2026-11-03 完整消费工作卡真实阻断检查点（上述待清理记录已结束）。**同一7755BA4C36A64752A09527680B8F2D19中，UI创建查询B模型898E5AB0089B80EEEBEF9DD7C86809DC/节点3F2C34EE227F0B15748A89F66D9D7B77/31字段，独立回读确认；画布创建并逐条回读START→A→B→END三条连线。适配画布前误连START→B仅原生取消草稿，无提交。A来源sysid.ValueFun通过标准设置器保存为GetInputParam(START.rowid)，独立回读保留node.input_mapping/config。勾选A.rowid输出后真实触发过宽的“有下游一律阻断”守卫，保存前拒绝且草稿保留，无未知提交；两次拒绝均非后端写入。新增回归先红复现，现只在原输出rowid/pid/Name/FieldType/isParent完整保留时允许增量输出，仍阻止删除/重命名，原DataSet同步保存字段与输出目录。开发热更新重建工作区后重新从已保存定义勾选，真实回读确认输出字段23ADA85AA4682F36A361AFB7B5B25EEC与items/Count原根ID同时保留；不把开发热更新当成草稿持久化。

经原WorkflowExecution语义资源/DataSet仅发一次A单节点实服测试，输入为START到完整rowid业务行数组；服务返回“[1004] 节点执行失败；根因：请填写合适的分页参数！”。原请求按unknown保留、禁止重跑，浏览器锁住关闭/取消/执行；未凭500认定没有副作用。随后沿真实Base_Workflow_NodeInstance清理模型按本轮四节点ID查询0条，无运行实例可删。没有执行B或完整流程，不开放尚未实服核定的查询层次输出候选，不称A→B/整流通过。本机Java当前源码有分页处理，仅为参考，不能证明实际部署已支持；不改/启动/部署后端，不增未确认分页协议。截图artifacts/data-chain-smoke/workflow-consumption-single-a-service-blocker.png，单次执行意图已记unknown/noReplay，机器可读证据evidence/data-chain-smoke/2026-11-03-workflow-consumption-checkpoint.json。

清理9读0写逐行权限/精确身份预检后，按边→额外节点→80字段→3模型，原DataSet四写十八读确认89条附加记录独立不存在；再原基础脚本三写六十读确认开始/参数/定义三条不存在。本轮92条临时正式记录全清理，当前正式待清理0；执行结果unknown审计保留不重放，不能把夹具核空当作原执行结果核验。高阶限定静态复核无新增确定阻断。125工作流测试与12执行资源测试已绿、全仓lint exit0；最新typecheck/前端打包/正式ClassModel最终检查仍执行，完成后补结果。C实际执行消费仍开放，A类型/计算字段、完整1:1布局/四文件及其余全页链路继续同总目标active。


本轮最终验证补录：125工作流测试（12文件）、12执行资源测试（独立package配置）、typecheck、全仓lint及pages-config/workflow-designs/page-thin/docs均exit0；正式ClassModel编译生成完成。首次build:fe与生成并行时manifest短暂被替换导致失败，属本次检查调度错误；待生成完全结束后顺序重跑build:fe exit0，不隐瞒首轮失败。25份生成文件经完整JSON去generatedAt/编译器编号/JSONSchema required集合顺序比较完全等价后git restore，保留真实服务资源语义、来源类型JSDoc、新类/视图及manifest/semantic-gaps实际产物，不手改生成文件。高阶限定复核未发现新增确定阻断。当前数据夹具0，原执行unknown审计不重放，A→B/整流明确未通过，全目标继续active；下一轮先核现有服务分页正式合同与最小可验证路径，不改Java、不以本地源码或定义保存冒充执行通过。


**2026-11-03 分页断点继续验证，新旧请求严格分离。**上一轮为有效进展。参考1147b00ee查询节点保存默认config为空，不能把参考行为当服务已通过；本机JavagetQueryPageParam有显式PageParam分支且底层checkPageParam拒绝非法范围，但默认2000与本机MAX2000相符，无法仅凭当前源码解释部署错误，不猜服务版本/上限。实际0DD8查询全部10个query节点，3条既有config明确保存PageParam1/1（机器证据workflow-pagination-existing-configs），只证明存储，不证明执行。高阶复核允许新身份、新配置、新请求验证，并要求真实rowid准确一致及不存在rowid负例零行，防止size1掩盖未过滤；旧执行unknown不回填、不重放。

新停用分页夹具901113477F9A430498D8F821B896A44B，SMOKE_DATA_CHAIN_WORKFLOW_PAGINATION_1793661068254，start=3DD01372B7987B3D0644BFE1BA27E23D；17读0写预检、3写47读确认定义/参数/开始三记录，真实触发表与rowid参数同上轮，尚无模型/连接或执行。独立workflow-pagination-fixture脚本/checkpoint持有创建及清理身份，不可重建。当前正式待清理3，unknown提交0；旧执行unknown审计保留。下一步新A明确保存PageParam1/1及参数映射后单次实服验证，若再报错停止，不自动改分页继续碰撞；有效时仍须B实际消费及整流全卡，不以单页单节点缩小目标。


新分页A已实服正反例通过，旧unknown不变。模型6BD2E609E4465EB8310F0D7691166992、节点B799F13DEC5B26188907BBAEEC7C82AE、31字段单次创建确认；首次独立RAM读401只刷新授权会话后重读，未重放创建。准备脚本零写预检误按字符串2判断实际数值2，修正断言后12读0写通过，4写14读分别保存开始派生输出、START→A边E6270A8DDF3BCA763C767FDBD64E3CDB、A.config.PageParam1/1、A.sysid=START.rowid及rowid输出；4读独立核对，prepare-intent已confirmed。浏览器关闭干净视图重开，确认正式PageParam值后，新A正例执行SUCCESS/complete/count1，实际平面output[0].rowid精确等于输入本应用ID；独立不同命令以不存在主键执行SUCCESS/count0/output[]，排除分页size1掩盖过滤未生效。结果只落最小身份/状态/主键，截图与positive/negative-intent均confirmed，无未知新请求、无重跑旧请求；默认空分页配置及其它来源不据此宣称通过。

依据该真实平面行输出开始补查询叶候选：正式目录items/Count根保留配置归属，但GetInputParam只生成A.叶Name，绝不生成A.items.Name或合成Count。仅普通query节点开放；copy及其它未执行类型继续诊断。新领域测试先红复现缺少候选，已绿覆盖叶别名、根排除、坏pid/parent/点名/空类型/重复ID及copy未核定保护；完整回归及ClassModel刷新待执行。当前新分页夹具37条（基础3+A33+边1），尚无B/END/清理模型，未执行整流，未清理，不可调用base cleanup，须先清掉额外节点/字段/模型/边。旧92已全清理结论不变。


新分页图B准备已落库并独立确认：模型574EDECCB9321EF72284444C7D729BD2、节点7F1BF1E317A18E2E3780BB2563C71A63及31字段；B准备12读0写预检后5写16读保存END及A→B→END、B.PageParam1/1、B.sysid=GetInputParam(B799F13DEC5B26188907BBAEEC7C82AE.rowid)与rowid输出。4读核4节点/3边及B映射，精确END身份见workflow-pagination-end-identity.json。尚未执行B/整流；现73条临时记录待清理，需先取得实例清理来源才发整流。查询叶126工作流测试exit0、受改lint exit0、正式ClassModel生成exit0并查询WorkflowQueryInputs目录/概要/指南（evidence/data-chain-smoke/2026-11-03-workflow-query-leaf-guides.json）。全目标active，不称整卡完成。


**2026-11-03 新分页完整消费工作卡实服通过（严格限定明确PageParam1/1）。**B参数标准设置器重开恢复A.rowid，候选只有START参数和A真实叶字段，无items/合成Count；取消设置器不改定义。单B输入使用已确认A实际rowid，SUCCESS/count1且输出主键一致。运行实例清理模型E438BD6B2FDFEE096F554100BC4B38D3沿真实Base_Workflow_NodeInstance创建18字段，附带节点1C90784A8C7E3079C330817CDC7B371B退役，节点/实例ID/status及原rowid四输出1写确认；独立四节点实例查询0。

随后原浏览器WorkflowExecution/DataSet发唯一整流请求，startParams=[{rowid:本应用ID}]，表触发按真实Base_AppSystemList主键重载。正式图START 3DD01372B7987B3D0644BFE1BA27E23D→A B799F13DEC5B26188907BBAEEC7C82AE→B 7F1BF1E317A18E2E3780BB2563C71A63→END 9118597CDD5D08457422A3A1AB3A0CDE，回执success/complete，四节点均SUCCESS；START/A/B各count1且实际rowid均精确等于启动主键，END count0/output[]。编辑器虚拟化DOM只含首节点，改用正式只读编辑器全选复制读取整份JSON，逐节点校验身份/状态/主键后只保存最小摘要，不把首屏片段当完整结果。单独实例DataView返回4条同workflow_instance_id=E994A33076F549D5BCD215E52C350F7C，节点ID集合与执行图完全一致、均终态SUCCESS。

清理：四实例6读0写逐行权限/终态预检，原DataSet1写12读确认精确4条删除，再按四node_id查询独立0；清理模型保留至此。随后9读0写精确预检，按边→额外节点→80字段→3模型四写十八读确认89附加记录独立不存在；基础三写六十读确认开始/参数/停用定义三记录不存在。本轮收尾92条定义+4实例共96条记录独立核空；计入执行前已退役的清理模型附带节点，累计97条不同临时记录全部清理，当前待清理0。高阶限定静态复核查询叶投影无确定阻断。机器证据evidence/data-chain-smoke/2026-11-03-workflow-pagination-consumption-lifecycle.json；截图workflow-pagination-b-flat-option/single-a-positive/single-a-negative/single-b/whole-success见artifacts/data-chain-smoke。旧unknown请求审计保留，不回填通过、不重放；默认空分页服务错误仍开放，不能将明确单页成功扩大为默认全量、所有来源或copy已通过。完整查询节点A类型/计算字段/全量分页语义及参考1:1/四文件和全仓余页继续同总目标active。


新分页检查点最终验证：126工作流测试（12文件）、typecheck、全仓lint、前端build:fe、pages-config/workflow-designs/page-thin/docs均exit0；ClassModel正式生成完成后再打包，无并发manifest问题。高阶限定复核无确定阻断，源码仅query-inputs及相应回归；生成噪声继续完整JSON归一比较后恢复，保留真实查询叶合同JSDoc派生及manifest。目录浏览器刷新Total4恢复，截图workflow-pagination-cleaned-directory，tab7无草稿handoff；tab6保留上一unknown现场，不重跑。按用户授权提交推送此真实消费检查点，全目标仍active。

**2026-11-03 查询计算字段完整工作卡（接5419f81f0，implementing）。**高阶与主控固定参考核对：新增/编辑计算字段为type=dataModel、FieldType=计算字段、IsPKey=0；参考新增初始不输出，编辑仅计算字段，保持rowid。参考syncDataModelFields按缺失列表删除旧字段，但node-panel未核到专门删除入口，不能说参考已有完整CRUD交互。目标明确新增/编辑/删除及取消、共享节点输出同步、下游引用保护与实际消费一起验收，不退化为单按钮。

Ruling: 数据空间field-create/edit/remove宿主的dataSpaceId及模型关系/GetRefData引用语义不能伪装成workflowId/祖先GetInputParam；不临时追加假上下文套用。公共新增行身份、编辑、删除、取消、权限与未知保存复用原DataView/DataSet，工作流输出派生复用query-output、统一保存复用query-fields；确有重复的纯字段约束应抽取共用，而不是复制整个会话状态机。结构字段改名/删除须核工作流范围内模型Filter、字段ValueFun、节点输入/输出及连线条件的真实引用；现有数据空间remove-references明确跳过GetInputParam，不能当作工作流无依赖证明。普通保存不因此全查，只有显式结构命令按需求读取依赖。原查询守卫和服务授权不变。

完整验收卡：原视图暂存新增、取消0写；新增保存/独立回读/重开；稳定fieldId修改名称/说明/ValueFun，取消及保存；输出根与共享节点同步；有明确下游引用时列位置拒绝删除/改名且保留草稿，显式清除引用保存后才允许结构修改；删除取消、实际删除核空、重开无残留。实服新停用图沿已验证PageParam1/1：常量0准确类型→开始参数引用→B消费A计算结果→整流；关闭输出须同时查目录与实际返回。Java只读getCalcData按FieldType精确识别、alias作结果键、GetInputParam多值变数组，其他函数没有绑定当前结果行，且未按IsOutput筛选；这些只列待实服缺陷，不能声称支持任意本行公式或关闭输出已生效。名称/别名碰撞可能putAll覆盖实际数据，必须阻止。最后精确实例/全部定义清理核空。当前无新实服写入、无夹具残留；本卡尚未实施/验收完成，全目标active。


**计算字段卡已开始实现，未关闭。**新增WorkflowComputedFields.add只在原Base_DataModel_Field/default暂存，身份由原DataView产生；默认不输出，与参考一致。保存query-fields纳入原生pendingCreate并按同批同步节点输出、取消丢弃新增、不创建第二份会话草稿；未知提交先交原DataSet核验。公共query-field-context统一范围/完整性/身份验证，只有字段视图计入原生新增/删除数量；query-inputs相应接受合法待新增数量，字段归属/读取仍检查。默认字段投影补实际allowAIAdd以保存新增固定值0，没有放宽保存校验；Expression空/allowAIAdd0作为本次新增固定属性保护。新增时任何相关原视图unknown都先拒绝，避免往原未知捕获混入新意图。

真实重复约束已抽到computed-field-definition纯构建函数，原数据空间field-create-session与工作流共用名称/别名、说明长度、输出标志和正式默认定义；值函数及引用仍按各自领域校验，不伪造dataSpaceId宿主上下文。测试先红确认工作流无新增合同，随后分别暴露pendingCreate完整性、allowAIAdd保存投影缺口，修正后新增/取消0写/稳定原生ID/输出同步及丢失回执后原批次核验不重放通过。新增同名、未知节点提交拒绝同样有回归。

扩大共享回归发现旧数据空间field-create测试“retries a failed readback”失败；将创建宿主临时换成HEAD原文复跑仍失败，随后逐字恢复当前文件（workflow-computed-shared-readback-head-baseline.log），证明非纯定义抽取造成。根因：failNextFieldRead在派发前设置，被新增行权限刷新先消耗，正式readback反而成功；现只在原fields.loadFromServer正式读回处注入真实查询失败，原owner.verify恢复且写入仅1次。不是修改产品忽略错误，也未放宽断言。

当前14文件186相关测试exit0（工作流128+共享58），最新新增unknown守卫后定向20测试exit0；typecheck、全仓lint、build:fe、pages-config/workflow-designs/page-thin/docs通过。正式ClassModel已生成并查询WorkflowComputedFields目录/概要/指南，待提交前只保留真实派生。高阶限定静态复核无确定阻断。本轮无新增实服写入/无临时数据，旧未知执行审计不重放。下一步同一完整卡：标准原视图新增/编辑Dialog、名称/函数/输出绑定；显式结构命令按工作流依赖拒绝有引用的改名/删除、取消与原捕获恢复；新停用图计算常量0→祖先参数→B实际消费→关闭输出真实对照→引用清除后删除→实例/定义清理核空。不能把此底层检查点称完整CRUD或实服计算消费通过。


**计算字段界面/结构命令继续实施，实服新夹具已创建未清理。**新增原生空白字段行begin与confirm（确认只applyEditingRows不提交），标准RendererDialog/Form/Text/FieldValueFunction直接绑定原Base_DataModel_Field/default，新增/编辑取消分别处理本次原行，不复制表单值；公开声明变动后已正式生成并查询组件及WorkflowComputedFields指南。当前UI回归覆盖未填新增取消0写、确认后统一保存、既有说明/常量0编辑取消/保存、删除暂存取消及保存，真实组件通过；JsonTreeEditor沿该测试文件既有窄stub避免VXE全局列桩导致的渲染错误，不改产品。

结构命令query-field-references仅显式改名/撤销输出/删除时由原视图派生正式依赖查询（模型Filter、全工作流字段ValueFun、关系filter、同ID参数inputParams），普通修改不补查。顶层GetInputParam精确按共享节点ID.原输出名检查，常量内不递归；不透明表达式及未核定下游协议拒绝猜测。正式字段身份、旧名称/别名/种类/输出/主键及最新结构写/删权限重核；源定义或权限变化拒绝。删除只暂存计算字段，取消恢复；保存再次核依赖并沿原DataSet提交字段及共享节点输出。名称确认使原行进入dirty后曾丢失旧名称，先红复现，现从原dirtyTracking.diff.from取得结构基线；改名与删除/引用反例、常量同名字串、参数定义引用、源定义变化、删除权限回收均已绿。14文件190测试通过；先前类型/ESLint问题已修正正在重查，不称最终门禁。

新计算字段实服夹具81F8E6E413FE4C9794CAB0A15CE438D7，SMOKE_DATA_CHAIN_WORKFLOW_COMPUTED_1793665434202，开始55CBE463FC1A7D2D653979F2B7FF377A，17读0写预检、3写47读确认基础三记录。真实触发表/rowid参数沿已验证合同，停用2不启用不执行时间任务。workflow-computed-fixture/checkpoint持有生命周期，当前待清理3，未创建A/B或计算字段、无执行、无unknown新写入，不可重跑create。下一步同一完整卡使用新A明确PageParam1/1、浏览器计算字段0/参数函数CRUD/下游引用/实际输出对照及清理；旧unknown执行审计不重放，旧97记录已全清理。


计算字段实服A已准备37记录，随后浏览器空白新增取消独立4读核31字段未变；标准函数设置器选择数字类型0，确认原字段对话框后独立4读仍31，统一保存后4读确认32。字段ED8DF93DE7ACE2B43616EA989007013E属于模型CA02335F8213C844EF880DD6A98AAD7A，Name=smokeComputedZero、FieldType=计算字段、IsPKey0、IsOutput0、AsName/Expression空、allowAIAdd0、ValueFun精确GetConstValue数值0。创建意图workflow-computed-field-create-intent confirmed，字段ID由原DataView生成，不重放。

单A新命令以START.rowid真实输入执行SUCCESS/complete/count1，整份原回执明确包含smokeComputedZero:0且typeof=number，主键正确；正式IsOutput0且节点output_mapping无该字段。该“关闭输出目录/实际回包不一致”已记待核合同缺口，不把它掩盖成通过、不前端裁剪，也不据此猜所有资源输出/权限合同。源码getCalcData未筛IsOutput与实服现象一致，仍将源码/服务证据分别记录，高阶正在限定语义复核。单次命令已confirmed，不是unknown；仍未执行完整计算图。当前正式待清理38（原37+计算字段1），尚无B、END、运行清理模型，不能调用基础cleanup，未知新写入0。准备和回读/执行文件均workflow-computed前缀，旧97已清理和旧unknown执行不重放结论不变。


高阶限定复核发现并采纳两项真实保护缺口：GetTableField正式Field不能按普通字符串跳过，以及异步依赖读取期间的迟到草稿可能与旧输出快照错配。先红复现关联字段与remove/save两条延迟修改反例，现关联字段引用在工作流语义未核定时明确诊断拒绝（常量内部仍不递归）；复用definitionTargetDraftSignature捕获原视图身份集合/原生delta，依赖查询、保存派生前和删除前均重核，迟到overlay保留且0提交、0删除。25项定向领域测试通过；追加类型/lint/ClassModel重查中。高阶将IsOutput0证据限定为“已证单节点执行回包超出声明目录，整流下游及正式运行影响待核”，主控采纳，不直接宣称全消费者泄漏或仅调试显示差异。修复前后均无额外实服写入，当前38记录已确认待清理，计算字段IsOutput0/常量0不变。


计算字段后续实服：IsOutput由0改1一次保存，独立回读字段ID不变且output_mapping新增同ID叶字段，items/Count原根保留。编辑说明临时标记后取消，独立核原说明空、常量0及输出1未变；随后标准函数设置器改为GetInputParam(55CBE463FC1A7D2D653979F2B7FF377A.rowid)，确认/统一保存，RAM读401只刷新会话再读取，未重放保存。独立回读函数与同fieldId一致；A新单节点命令SUCCESS/complete/count1，实际smokeComputedZero等于真实启动主键、typeof string，已与此前数值0实际结果对照。两命令均confirmed非unknown。当前仍38条确认夹具，B来源选择器已打开但尚未创建；下一步B.sysid引用A.smokeComputedZero，完整图及有引用改名/删除拒绝、引用清除后结构CRUD、运行实例和定义清理全部仍需收口。

计算字段B创建已独立确认：模型2FBE8208A31D99C48E937AA002BB12AA、节点6405718B79C6C252C36FDED14B50F86E及31字段，创建意图confirmed不可重放。B准备12读0写预检，5写16读逐项确认END及A→B→END、B.PageParam1/1、B.sysid=GetInputParam(9ED06BA379B43095AD04F5EFDF18CCFD.smokeComputedZero)和rowid输出；独立4读核四节点三边及函数配置。当前74条正式临时记录未清理，尚未整流执行或创建实例清理模型，全卡仍进行中。

B标准函数设置器重开恢复A.smokeComputedZero，取消后单B唯一命令SUCCESS/complete/count1，实际rowid等于A已确认计算结果；最小证据workflow-computed-b-value-intent及single-b截图。运行清理来源模型1C30AE05FA06FD4FB379ADBF2DE2EE32沿真实节点实例表创建18字段，附带节点6476BA3D4236C428363CB28E3C09C765经原删除权限退役，三个业务输出加原主键四输出供精确清理。12读0写预检及1写12读确认，四正式节点实例查询当前0；当前93条正式定义残留待清理，已退役节点另计累计94。整流唯一意图prepared未执行，不得重放create/prepare。追加review类型、lint与ClassModel三命令均实际exit0。

完整计算图唯一执行已确认：START→A→B→END四节点均SUCCESS/complete，A.smokeComputedZero为真实启动主键字符串，B按此实际查询返回相同主键，END空输出0。独立实例查询4条同实例8351A8319CBF44E3A3E95A6720A4CE94且各节点终态一致；原DataSet精确1写12读删除四实例，再按四node_id独立查询0，实例无残留。浏览器A删除/改名有引用均明确列出B字段6B224A0C187F6346E362FAC2272417D0.ValueFun拒绝；取消恢复并独立确认旧Name。B.sysid随后原界面显式改START.rowid并独立确认引用解除。
新断点：解除引用后A编辑Name确认显示smokeComputedRenamed，统一保存无报错但正式字段及输出均旧名。CDP仅观察请求URL/方法确认点击0网络请求（不保存凭据），取消能恢复旧值。新增真实组件改名回归通过，当前13文件183测试exit0，但实服该步未通过；已取消草稿，正用临时固定无敏感日志定位宿主提前return/事件，日志必须移除后提交。当前仍93条定义待清理，所有新执行均confirmed，旧unknown不重放，全目标active。

静默保存与依赖签名误阻断已定位公共根因：DirtyTrackingDelegate首次修改基线仅WeakRef，applyEditingRows后原基线可被GC回收，dirtyIds仍在而getDiff变{}。高阶只读实际GC实验复现；新增child Node --expose-gc正式回归先红，明确actual{}对expected Name old→new。现只将原dirty快照改强引用，生命周期沿已有clearDirty/trackDelete/clearAll释放，不加第二份草稿、不放宽签名或权限。13文件278数据层CRUD及editing-checkpoint测试exit0；新增组件改名回归也绿。临时SMOKE_SAVE_FIELDS/SMOKE_REF_DELTA源码日志全部移除，正式ClassModel生成中；待同一实服夹具GC后改名/删除最终验收与93定义清理。热更新前失败均0写、未有unknown，不重放旧执行。

**2026-11-03 计算字段CRUD与明确单页完整消费检查点实服通过（限定范围）。**公共脏基线修复后，同一夹具Name改smokeComputedRenamed经浏览器统一保存成功，独立回读同fieldId及output_mapping同ID新名一致，原items/Count根保留。浏览器尝试手动GC被工具拒绝，未执行该命令，不能称浏览器强制GC验收；真实GC前红后绿由独立Node回归证明。删除暂存时独立正式字段仍存在，取消恢复；再次删除统一保存后独立字段及对应输出叶皆不存在。未再执行删除后流程，不把此项写成通过。
收尾精确清理：四实例此前已1写12读独立核空；89附加定义9读0写预检后4写18读独立核空；基础开始/参数/停用定义3写60读独立核空。计入执行前退役的清理附带节点及本次实际删除的计算字段，共94条不同定义+4条运行实例=98全部清理，当前待清理0，浏览器目录Total4。清理预检401仅正常刷新RAM会话后再做0写预检，无写入重放。机器证据evidence/data-chain-smoke/2026-11-03-workflow-computed-consumption-lifecycle.json及artifacts对应截图；无凭据落盘。
最终检查：13文件183工作流/共享创建测试exit0，spark-data全包50文件1036测试exit0（其中真实GC及CRUD/checkpoint13文件278绿）；typecheck、全仓lint、build:fe、pages-config、workflow-designs、page-thin、docs均实际exit0。正式ClassModel生成exit0，随后查询DirtyTrackingDelegate/WorkflowComputedFields目录概要指南；完整JSON去generatedAt/编译器临时符号编号及required集合顺序比较后仅恢复30份等价噪声，保留真实生成合同。高阶限定静态复核无新确定阻断。
范围未关闭：IsOutput0单节点回包超声明目录已证，整流消费者合同影响待核；默认空分页服务错误未修；本检查点只证sys_edit明确PageParam1/1下新增/编辑/取消/结构引用保护/删除、计算0→开始参数→B→整流链，不证明任意本行函数、copy/其他节点类型、参考1:1/四文件或全仓余页完成。Java及后端未修改，旧unknown执行不重放。全目标active，按用户授权提交推送本检查点后继续同一台账余项。

**2026-11-03 查询叶输出→条件分支完整工作卡（接81f4931ed，implementing）。**上一轮为progress：公共GC断链修复、完整计算CRUD/消费实服及98记录清理、提交推送均有实际证据，当前工作区干净。继续执行既定executing-plans工艺，高阶只读核优先本卡：connector-condition.columns仍一刀拒绝查询目录items/pid，已验证的query真实平面叶不能进入条件编辑器，是真实主线缺口。copy另有参考targetDatabaseName与Java targetDbName/多页写入结果等待核，不以查询通过放行copy。
参考1147b00ee的workflow-edge-summary/edge-panel沿源输出目录构造字段，原页直接平铺items/Count也是待纠正缺陷；当前Java WorkflowServiceImpl按节点端点关联Base_DataModel_Relation，条件WorkflowExec.evaluateCondition对源实际平面行allMatch、零行通常false，比较只读取ValueFun.getValue，不能套GetInputParam祖先取值。源码仅推断，需实服分别验证；不改Java。
本卡：先RED复现合法query叶被拒绝，再从query-inputs抽共用严格输出叶投影，items/Count根不作行字段、别名保留、坏身份/pid/重复/点路径及未验copy明确拒绝；开始平面输出既有合同保留。条件用原connector视图编辑、取消及保存回读；新条件字段与操作/值函数须按真实消费者核定，不让任意函数或不支持运算伪装有效，已有未改原文保留/给诊断。新停用只读图明确PageParam1/1，A→B条件命中、未命中、A零行三次各自明确新命令；按实际节点集合/输出和独立实例逐条核对，不把分支未执行判失败，也不把缺少必经节点判成功。每次确认实例精确清理，最后条件、边、节点、字段、模型及基础三记录全部核空。完整工作卡还含条件新增/修改/取消/清空删除/重开、不改模型关系，迟到/身份/权限/unknown不重放，标准组件ClassModel刷新查询及必要门禁提交。当前新夹具0，旧unknown不重放，全目标active。

条件卡实现进展：RED实测合法query items/Count根+别名叶被旧columns拒绝；另RED准确复现条件Field=resultAlias时原结构守卫未拒删物理Name不同的计算字段（最初手写wire格式错误已改用正式DataViewFilterCodec，最终RED为未抛错）。现output-fields纯投影由query-inputs与connector-condition共用，实际叶名/别名保留、合成根不暴露、复制等未验类型拒绝；引用检查区分模型Filter物理名和节点端点条件的输出别名，48项定向绿，条件/字段原视图不复制草稿。
标准能力缺口：FilterExpressionEditor/RendererFilterExpression增加可选allowedOperators，与字段类型目录取交集；原不支持条件保留并校验拒绝，JSON和树及绑定事件共用约束，动态变更保留草稿废弃旧应用。先红复现，再绿组件单测；根配置双文件71项绿。误用spark-component包配置跑这两个依赖GlobalElButtonStub的测试导致9项旧夹具失败，根配置包含正式tests/vitest-setup后全过，不改产品迁就桩。附新增绑定测试对undefined无patch改为hasEditingChanges断言，非放宽产品。上一卡GC回归路径改按import.meta.url所在源文件解析，根/包两入口均通过，避免依赖cwd。
条件保存仅对实际新增/修改过滤定义校验已核对比较子集与标量常量，拒绝未支持运算/祖先函数/合成根字段，原未改旧条件原文保留；节点/模型关系视图及unknown原核验不变。新增拒绝反例先红，领域组合已绿。标准公开声明及当前domain已正式刷新ClassModel，正重新查询指南再由原页面消费allowedOperators，不先手写另一套控件。本轮当前新实服夹具0、无执行或未知写入，完整条件分支与清理仍待实际验收，全目标active。

Ruling（条件卡实服数据策划）：除命中/未命中/零行，还需核源多行全满足/部分满足，不能用PageParam1/1冒充allMatch。新A选择真实Base_DataModel_Field表作为只读来源，仅查询本夹具工作流中两条SMOKE标记计算字段记录（同一A原字段视图新增，IsOutput分别0/1）；正式源过滤限定dataSetId与两条唯一Name，分页明确1/2。A声明输出源IsOutput/rowid及一个新计算输出conditionProbe；先单行条件与引用保护，再两行条件IsOutput ne2/eq1对照全满足/部分满足，最后零行。B保持已证sys_edit，入参用开始真实应用主键；本卡验证A输出控制B是否执行，不将未验多行GetInputParam数组消费混入。全过程不修改业务源表数据，只用原SPARK data维护本夹具正式元数据并精确清理；若此表来源实际查询失败，保留服务证据不自动改协议碰撞。

条件新夹具已真实创建且未清理：workflowId=76C4EA03D56D4FC296BE4650A86B9A66，start=742FB7465A666FA4B474FDBA77B91EB7，marker=SMOKE_DATA_CHAIN_WORKFLOW_CONDITIONAL_1793670428970；17读0写预检及3写47读独立确认停用定义/同ID参数/开始三记录。checkpoint=artifacts/data-chain-smoke/workflow-conditional-fixture-checkpoint.json生命周期created，只可沿此身份续做，不再create。当前正式待清理3，尚无A/B/边/条件/实例，无执行无unknown。浏览器tab7复用王涛授权会话，重新绑定同一标签后目录Total5可见。

条件A已创建并准备，当前38条正式夹具未清理：模型F1FDAB84436D03A564DC7D37B46B7D0A、节点FC673D8E6BA84CED847573FB5D333C09，真实Base_DataModel_Field来源6F8C35ECCE554F4881C965D271DF5FC8（QYVirtualPlat）30源字段独立确认。12读0写准备预检后4写15读确认开始输出、START→A边42A68556E9F3A8E33752B23E8D7F4E19、明确PageParam1/2、两条本夹具计算字段及原Filter/output同步；计算字段原生ID和Name见workflow-conditional-calculation-identities.json，不得重建。A源Filter同时限定dataSetId本workflow及唯一ZERO Name，准备后32字段/conditionProbe同ID别名/分页独立回读一致。尚未单A或整流执行，无B/END/清理模型/条件记录/实例，无unknown；下一步真实A仅读验证此来源回包，再续完整条件分支卡及全部清理。

条件单A唯一命令已confirmed：SUCCESS/complete/count1，仅返回ZERO字段E04BAAEC951FAEC6B7792AA31820D604，实际IsOutput数值0、conditionProbe数值1，证明只读表源与计算别名实际落到回包。B模型DF9D7F664781DBE0B5E444FAC40191AF/节点A0E595A06E0A81B4AAED359AA17FA4FF及31字段已独立确认，12读0写后5写16读完成END、A→B→END、B.PageParam1/1及B.sysid=START.rowid。独立图4节点3边、条件0；当前74条正式定义待清理，尚无运行清理模型/条件/整流实例或执行，旧unknown不重放。

条件运行实例清理来源已确认：模型675B85CEC8C14CF72572BD698D8E6F58及18字段；附带节点FCC78464775EF7519A299E00D724D65B经12读0写预检、1写12读四输出/退役确认（同生命周期不能重做）。正式四节点实例查询当前0。当前正式待清理93定义，另累计已清理附带节点1；尚未创建条件或发整流命令，单A已confirmed、不重放。标准与页面14文件211测试绿、类型/全仓lint实际exit0；类型与lint完成后仅新增一条alias稳定时物理Name改名允许的回归并定向绿，生产未新增变化。完整真/假/零行/多行/清空条件及最终定义清理继续本卡。

条件新增与取消实服：标准查询字段候选仅真实Name/rowid/IsOutput/企业字段/conditionProbe五叶，无合成items/Count；新增草稿及应用后分别独立核条件0，取消回到无记录。正式条件810928A771ADFDD6DE21581E34E87488绑定A→B节点端点，Field=conditionProbe、equal、GetConstValue字符串1（不是数字），独立保存一致；未应用改2取消及应用改2后取消均独立原文未变。
单行真分支唯一整流已confirmed：四节点SUCCESS/complete，A仅ZERO源行、probe数值1，B预期应用主键、END空0；独立四条同实例6EA65F0941594D4FB15842DC2A9B3953终态SUCCESS，精确1写12读删除并四节点查询0。RAM只读401正常刷新后再读，无执行重放。当前94条定义未清理、实例0；同一条件随后明确改字符串0并保存独立确认，single-false意图prepared尚未执行，计划只观察START/A两节点及两实例，产品不能据前端判断升级complete。

单行假分支唯一整流已confirmed（受控期望符合，产品完整性仍unverified）：仅START/A两节点SUCCESS、A仍ZERO行且probe数值1，B/END既无回执也无独立实例。独立两条同实例DC1C77189EA3425E9E8B1DB55D0FFB17，精确1写12读删除后按全部四node_id查询0；累计6实例清理，当前94定义未清理、实例0。截图/摘要workflow-conditional-single-false.*。不能将此结果擅自提升产品complete，服务没有明确分支剪枝证明。下一步同一原图条件引用保护、条件改为源IsOutput、多行全部/部分、零行及清空无条件；所有新命令各自唯一，旧unknown不重放。

条件别名引用保护已实服复现并通过：删除ONE字段被精确Base_DataModel_Relation[810928A771ADFDD6DE21581E34E87488].filter.field拒绝；改输出别名conditionProbeRenamed统一保存也同位置拒绝，原草稿保留，独立读字段及旧alias未变，随后原生取消。
多行矩阵沿产品原WorkflowExecutionResource→DataSet命令保存链执行（没有业务层HTTP提交器/本地条件求值）。每个case有独立wx意图，定义变化原视图提交与独立回读，实例前置0、实际返回及实例比对后才清理。all-true(ne2)两行flags1/0放行4节点，partial-false(eq1)仅两节点；gt(-1)/gt(1)、lt(2)/lt(0)真/假均符合受控预期，各轮2或4实例逐次原DataSet精确清理。先前driver预检误将表来源ID当DbId、随后漏投影DbId，均0写0执行；按正式DbId数据库连接/MetaName表名并显式查询DbId后18读0写预检通过，不修改产品协议。
**实服已证新缺口，不能核销：**is-null用于实际非空IsOutput=1/0却放行四节点；is-not-null反而只返回START/A两节点。两命令各执行一次，实际服务结果已确认非unknown，保留planned expected与observed mismatch，不重放。独立实例分别4/2且终态SUCCESS，按实际节点/实例ID与原预期分别记录，6实例已精确清理，四节点范围现0。Java只读isAlwaysTrue/False仅按NULL/NOT_NULL运算符、未限定系统计数哨兵，与现象相符，但服务与源码证据分列。接下来前端新增编辑目录移除这两项并在显式测试前诊断已存不支持条件；不改后端、不改写历史条件，不把它们伪装成通过。94定义仍待清理，零行/清空及解除引用后的结构操作仍待完成。

服务空值缺口后的保护：新增isnull/isnotnull保存及旧定义显式执行反例先红，现allowedOperators仅eq/ne/gt/lt，validateWorkflowConditionFilter同时服务实际变更保存与ExecutionContext.capture，不执行表达式、不改原文。旧isnotnull条件真实19读0写0执行已被明确诊断，不能继续误执行。ClassModel再编译生成中，待最终类型/lint/回归复核。
剩余实服零行/清空对照已完成：empty-false，A真实count0仅START/A两节点，产品unverified；清空同一条件记录经原save删除并独立核空后empty-unconditional，A仍0而B/END执行，四节点SUCCESS/complete。两轮2/4实例分别清理核空。12次整流不同命令共36条实例（含两次已证语义异常），均已逐次精确清理；所有命令结果已确认，无新增unknown、无重放；单A另属无实例命令。当前原条件已删除，93条定义仍待最终清理，累计已退役运行来源附带节点1；未称空值运算已修后端。下一步引用解除后的alias保存/同ID验证、实际字段删除/输出同步、全部93定义清理及门禁提交。


**2026-11-03 条件分支卡收尾检查点（限定范围，前述待清理断点已关闭）。**清空条件后，浏览器同一ONE字段AsName保存为conditionProbeRenamed，独立回读字段ID与output_mapping同ID叶同步；随后删除并保存，独立字段及输出均不存在。未执行删除后流程，不记为执行通过。最终89附加定义10读0写预检后4写20读确认核空；基础开始/同ID参数/停用定义3写60读独立核空。计入此前退役附带节点、已删ONE字段和条件，共95条不同定义（定义1、参数1、节点5、模型3、字段81、边3、条件1）及36条运行实例=131全部清理，当前待清理0，目录Total4截图已保存。定义与参数虽同ID按表+ID分别计数。所有12次整流命令确认非unknown且未重放；2次空值语义异常保持observed-mismatch，10次受控期望相符，剪枝结果仍按产品unverified记录，不能宣称12次全通过。
最终14文件215相关测试、独立执行资源12测试、标准过滤器71测试均exit0；真实GC回归根/包入口均绿；typecheck、全仓lint、build:fe、pages-config、workflow-designs、page-thin、docs均exit0。正式ClassModel重新编译生成exit0并查询最终目录/概要/指南，完整JSON归一比较仅恢复32份等价生成噪声，保留真实派生合同；高阶限定复核无确定回归。机器证据evidence/data-chain-smoke/2026-11-03-workflow-conditional-consumption-lifecycle.json及同日conditional-guides，截图artifacts/data-chain-smoke/workflow-conditional-cleaned-directory.png。
未关闭缺口：实服is-null/is-not-null错误，前端仅限制新增/实际修改为eq/ne/gt/lt标量常量，已有原文不重写、显式执行前拒绝不支持条件；这不等于后端修复。其他字段类型/日期比较未覆盖，默认空分页、IsOutput0实际回包超目录、查询来源替换/节点删除共享模型语义、copy与其余节点、参考1:1/四文件和全仓余页仍开放。Java/后端未修改。全目标active；本轮提交推送后继续原主线，下一完整卡优先查询来源替换及节点删除的引用/共享模型完整语义，再推进copy，不另起总计划。

**2026-11-03 来源替换/节点删除完整结构维护卡（接4cfb2e3dc，implementing）。**上一轮为progress：12次真实条件执行、两项服务语义缺口证据、131记录清理及已推送4cfb2e3dc；当前无残留夹具。继续已授权executing-plans/TDD工艺，复用原高阶工位只读分析，不另起总计划。高阶按固定参考1147b00ee核实：参考来源替换全量生成字段ID且sync删除旧缺失项、节点删除无条件连带模型/字段、未先核共享消费者，均不能照搬。当前页面来源只读、无替换/节点删除入口，不能以字段保护测试代替这些功能。
完整卡方案：显式结构影响分析覆盖node_config/dataOperateModId实际消费、同模型全部消费者、模型/字段/输入/计算字段、Filter/ValueFun/input_mapping/config/连接params、节点条件与模型关系、布局精确对象。来源替换默认当前节点；独占可保留模型ID，共享须建立独立模型后只改当前节点，保留原模型及其他消费者；共享替换若提供须展示全影响并明确选择，不能自动改变不同节点requestType。复用现有正式来源目录/prepare及来源差异逻辑，兼容对应字段保留ID/别名/说明；映射、新增、移除、参数和类型/主键变化显式确认，计算字段不能因来源列表不存在而丢失。模型/字段确认后才改节点，部分成功保留身份，不补造另一份草稿、不重放。节点删除保护开始/结束，展示入出边及条件，先解除仍引用该节点输出的正式位置；共享消费者删除保留模型/字段，末消费者再核模型关系及其他正式引用，不能自动重连。现有布局精确删目标节点和边并保留未知成员；缺文件不制造新文件；数据库与文件分别确认，文件失败不重放数据库。现成来源owner的dataSpaceId/关系语义须适配实际合同，不能仅换入口冒称可用。
验证矩阵不变：同来源0写；兼容替换保ID及真实消费；不兼容字段/参数明确处理；共享模型单节点隔离；计算字段保留消费；替换取消；有引用删除拒绝及解除后成功；共享消费者删除后剩余节点执行；末消费者专属定义清理；删除取消；拒绝/部分成功/unknown原意图恢复；所有运行实例及定义精确清理核空。完整卡必须含成功替换和成功删除，当前均未验收。
**已证并修复的公共前置断链（尚未实服烟测）**：三项RED准确复现普通字段无引用有边时被一刀误拒、共享模型旧output_mapping=[]时AsName/IsOutput变化可绕过旧保护并破坏已存条件。现所有既有字段结构变化共用原正式引用检查，移除uncheckedStructural旧分支；纯新增输出0→1仍不补查。另独立RED复现连接params里的GetInputParam祖先引用遗漏，现沿原连线视图遍历，常量内部不递归。31项定向GREEN，含共享节点同步、真实条件别名引用和草稿保留；高阶限定静态复核无确定回归。未新增数据入口/角色/后端协议。当前无新实服夹具或执行，不能称完整卡通过，继续实现与实服矩阵。

结构维护实服新夹具已创建并持有，不能再create：workflow10335E6A43E44DA09F27C560EF1D343B，marker SMOKE_DATA_CHAIN_WORKFLOW_STRUCTURE_1793675017270，startFD491ABE6A7B63AD4B4C42A102616FC4；17读0写预检后3写47读确认基础三记录。RAM会话401只刷新后重做只读，最初helper传错RAM字段在请求前退出0写，不含任何重放。原浏览器来源选择器创建模型2F264852340D4641727ECA886061E316、节点152CDA1387F2AB99FB68E41F65FA0A06及30字段，独立5查询确认，intent workflow-structure-query-a-create-intent.json=confirmed。
12读0写预检后6写21读确认开始输出、共享同模型节点5B747CE390FBF1E6A7282C75C3A863B9、END641E4DA28CEB23DD748F471AF8E3E7DA、三边与明确PageParam1/1、A模型Filter仅本workflow且Name=IsOutput、源IsOutput输出alias fieldFlag及共享两节点输出同步。随后条件add因未先load端点被原scope守卫拒绝，条件0且无unknown；不重跑前六步。新条件专用续建先13读0写核原图，再14读1写经原load/add/save确认354BA371EBC7A742AE3738298D877F93，A→SHARED、fieldFlag eq数值1。独立回读1模型/4节点/30字段/3边/1条件；加定义及同ID参数共41条正式临时记录尚未清理，运行执行0、实例0、布局文件未创建。
浏览器普通字段IsOutput（字段227914F5E281705046D7F99F55B75522）的AsName改fieldFlagRenamed，被原引用检查精确Base_DataModel_Relation[354BA371EBC7A742AE3738298D877F93].filter.field拒绝，草稿保留；独立字段alias仍fieldFlag、输出1、共享两节点同alias、条件原文未变。截图workflow-structure-alias-blocked.png。将原“计算字段”错误提示改为通用“字段”后开发热更新重载了设计实例，不能将该次卸载写成用户取消验收；当前重选原A继续输出关闭拒绝/显式取消及解除引用后的同ID成功修改。未宣称来源替换或删除已成功。
高阶进一步细化：复用来源owner不能仅改view名称；须完整模型投影、父子模型关系独立于节点条件、正式工作流祖先输入策略，prepareContract只核候选，不把new:index写进节点；complete仅数据库回读后用真实新增字段ID构建output并捕获原节点批次，两个阶段各自恢复。真实A源字段rowid和lingma_sys_ent均IsPKey1，而原sourceowner候选keys.length>1拒绝，复合来源键/本仓单primaryKey需核合同，不能清主键或裁字段迁就owner。147工作流回归、类型/lint及ClassModel生成均exit0，完整生成归一比较恢复31等价噪声、保留3真实产物；提示文案后尚需最终复验。完整结构维护卡及全目标active。

普通字段实服后半段确认：关闭IsOutput也被同一正式条件精确拒绝，独立回读flag1和条件1；用户动作“取消查询配置修改”明确恢复勾选1，不能与前次HMR卸载混同。浏览器清空/应用/保存条件后独立0；再将同fieldId227914F5E281705046D7F99F55B75522的AsName保存fieldFlagRenamed，独立字段与A/SHARED两个节点目录同ID同新alias。唯一单A执行意图workflow-structure-single-a-intent.json confirmed：SUCCESS/complete/count1、实际行rowid227914F5E281705046D7F99F55B75522、fieldFlagRenamed为数值1，单节点不产生工作流实例；无重放。之后普通字段关闭输出保存已确认，独立flag0、同alias保留且两个共享节点目录均不再含该fieldId，其他字段/根保留。工具原生uncheck观察超时后读取DOM发现实际checkbox=false，未重复写入或执行；随后一次保存并独立核定正式结果。
当前正式待清理40（累计创建41，条件1已删）：定义1、同ID参数1、节点4、模型1、字段30、边3；执行仅单A一次confirmed，整流0、实例0、无新unknown、无布局文件。A/SHARED仍共用模型2F264852340D4641727ECA886061E316，A现PageParam1/1、Filter本workflow+Name=IsOutput，普通字段flag0和alias fieldFlagRenamed。不得再执行任何create/prepare旧helper；workflow-structure-prepare-a-intent记已确认前六步和条件scope拒绝，条件已由单独原load/add/save续建并明确删除。下一步沿同一实例身份继续正式来源owner适配/来源替换与共享隔离/节点删除完整卡及最终清理，不将本前置修复当作整卡交付。机器进展证据evidence/data-chain-smoke/2026-11-03-workflow-structure-progress.json，原证据与截图均workflow-structure前缀。浏览器tab7已标handoff，原源码3文件及台账/证据尚未提交，已推送基线仍4cfb2e3dc。

提示统一后最终工作流12文件147测试exit0，正式ClassModel再次生成exit0，完整JSON归一比较恢复31份等价噪声、保留真实产物，git diff --check exit0。类型及lint在本轮逻辑修复后已exit0，随后仅三处提示文字统一；尚未作本整卡最终构建/实服替换及删除验收，保持implementing与40条夹具待清理，不作提交交付声明。

**来源 owner 正式适配实施（2026-11-03续）。**当前实服重新5项查询确认40条原夹具仍在，来源替换/删除未派发，原条件0、普通字段alias fieldFlagRenamed。高阶查证纠正前述“本仓单primaryKey”表述：原生PrimaryKeyDelegate支持本地多列_pk；限制是正式远端主键投影。DataSpaceDesignApi.readFormalSourceKeys原已排除物理lingma_sys_ent，要求唯一非租户业务键，raw字段IsPKey不变。owner却统计全部flag并以第一条为previous键，属确定不一致。新增tenant-first完整保留/保存回归先RED；现抽正式resolveSourcePrimaryKey供正式查询及新来源候选共用，旧previous按需投影也使用它，保留两条flag、字段和远端单键语义；实际双业务键仍拒绝，不能伪造远端_pk。189项owner回归曾发现旧无键来源修复被提前阻断，已恢复旧声明仅做差异比较、previous按需求值，189全绿；双业务键测试保留0写/原声明不变，仅更新更精确的错误文本断言。API175测试绿。
按既定完整卡方案补最小正式宿主扩展：createModelSourceEditHost可选同DataSet模型/初始字段/关系/字段模板视图；模板身份须仍注册且同字段表，默认不改。Lifecycle可选输入候选读取及校验策略，四处预览/配置/重评/保存沿同一策略，默认保留原空间参数合同。两项测试先RED：旧host忽略指定视图、旧参数读取未使用宿主策略；正在GREEN核验，策略保存反例必须在派发前重新拒绝迟到失效输入。工作流领域负责实际祖先输入、节点条件/模型关系分离、共享隔离和分阶段节点输出，不向通用owner灌工作流模型知识。当前仅通用适配代码，无新实服写入；全卡仍implementing、40待清理。


**公共来源适配实服检查点（完整卡仍implementing）**：原生tsx直接加载来源reader因其前端依赖.vue不能执行，改用本仓Vite SSR编译器加载原源码；首轮RAM token401只读刷新，之后补足原会话及应用上下文。测试宿主仅用已签发JWT实际用户/企业身份在内存恢复原session，并从仓内正式application/navigation配置读取同一应用根，未发明权限身份、未用角色放行、凭据不落盘。最终workflow-structure-source-noop-audit confirmed：26读0写、blockedWrites0、执行0，原reader→owner preview/discard/preview/save得到原模型ID、状态idle、30字段及两条IsPKey标志保留，前后有效业务键rowid，节点输出和原模型记录均未变。此为原API/owner实服合同验证，不冒充UI换源或共享fork成功。
最终15文件402相关测试、数据空间API12文件838测试exit0；类型、全仓lint、build:fe、ClassModel正式生成、pages-config/workflow-designs/page-thin/docs均exit0。初次lint的数组类型/布尔表达式/可空模板提示已在同范围修正复验，不放宽规则。最终指南按DataSpaceDesignApi/ModelSourceEditHostInput/ModelSourceEditLifecycle查询；高阶限定静态复核无确定新阻断。机器证据evidence/data-chain-smoke/2026-11-03-workflow-source-owner-adaptation.json。
当前原40条停用夹具不变，单A旧confirmed不重放，无整流执行/实例/新unknown/布局。该检查点只交付已验证公共根因修复，后续必须继续真实UI来源替换、候选到正式新增字段身份、共享隔离、节点删除及清理，不关闭完整卡/全目标。按用户授权提交推送可恢复检查点后继续；不得再次运行旧create/prepare脚本。

最终正式ClassModel再查询指南exit0，完整JSON去generatedAt/编译器临时符号编号及required集合顺序比较后仅恢复31份等价生成噪声，保留真实源合同；浏览器恢复后目录Total5，王涛登录态保留且tab7已标handoff。40夹具仍按唯一生命周期继续，不重新创建。

**2026-11-03 节点删除领域链实施断点（完整结构卡仍 implementing）。**已推送基线 fc47827c5b4335e38c47069b8640f431c8c4ac36；本轮未新增实服写入/执行，原40条夹具继续持有，禁止重建。按原方案补普通查询节点删除命令：原DataView派生查询核正式范围/身份/权限、共享消费者含dataOperateModId、删除后祖先输入校验、精确节点/边/条件及独占模型字段暂存、原DataSet保存捕获与数据库独立回读；布局按捕获ID清理保留未知成员，缺文件不创建，文件与DB分别确认且不重放DB。开始/结束保护，不自动重连。新增共享workflowQueryAncestors与WorkflowLayoutDocument.remove，模型引用检查允许显式同批删除关系集合，其他调用默认不变。
TDD：布局缺方法/祖先缺导出/删除owner缺模块均准确RED，初次布局身份及apply回执错误已修正；同批删除条件不透明表达式误阻断先RED后GREEN；三文件48测试通过。补两项RED实际复现保留共享模型关系引用漏查、保留字段未独立回读，现删除文件10测试GREEN，所有元数据保留范围均独立核对。包括取消0写、共享保留、末消费者清理、CRUD消费、权限变化、迟到原视图编辑保留、间接祖先失效/已存替代路径、布局未知结果核验不重放DB。初次lint问题修复中，尚需最终typecheck/lint、正式ClassModel生成/查询、UI接线、异常状态补验及真实浏览器成功删除；当前不能宣称删除功能或整卡验收完成。来源成功替换/共享fork仍待实施，现有40条原夹具不清理、不重复创建；最终全卡须精确清理核空。最新用户触发字段单记录授权已接收，须核既有台账生命周期，不能据重复授权重放历史烟测。

节点删除续验：原页面新增标准RendererButton/Dialog窄交互，原owner持续挂载，选择因删除消失时不卸载原捕获；待处理事件纳入系统页脏态/路由/关闭与取消守卫。页面完整31测试+领域15测试=46通过。只读高阶复核指出三项确定缺口，均已修：拒绝回执显式读取采用原范围，完整初始范围未变才判not-applied允许取消；模型关系child模型映射存活节点消费者，补间接祖先检查；JoinFilter同Filter检查。数据库失回执核验0重放、布局原attempt未生效独立证明后显式仅重提文件均通过；后续限定复核无新增确定阻断。布局未知不凭异常文本猜状态，复用DataView.verifySourceWriteAttempt，重提前再核证明并释放原捕获，数据库阶段不重放。
门禁裁决：page-thin发现直接JSON序列化view.rows。该处用途为结构命令正式依赖并发核验/独立回读证据，不是编辑基线或另算CRUD；现改为正式DataView.readSnapshot的权限投影，只保存不可编辑证据，原生dirtyTracking仍唯一决定删除提交。未加例外/放宽门禁/改基线；15领域测试通过。最终类型已exit0、受改lint修正shadow后exit0、build:fe exit0，pages-config/workflow-designs exit0；须在此最后变更后复验page-thin和必要定向门禁及ClassModel刷新。实服独立五查询第一次401全失败0写，原RAM session刷新后五查询成功：模型1/节点4/字段30/边3/关系0，与原40待清理一致。浏览器仅打开原夹具选择节点，无新暂存/保存/执行，开发热更新重建宿主不当取消验收。真实成功删除及来源替换/fork仍未验收，完整卡不关闭。

共享节点删除实服准备：新增独立临时节点0002B5989B20679C5FDA2071E19E9D71（name末尾_DELETE_SIBLING），仍绑定原模型2F264852340D4641727ECA886061E316，PageParam1/1、原输出目录，未连接/未执行。专用wx意图workflow-structure-remove-sibling-intent.json confirmed，8读0写预检后1写10读独立5节点确认；当前待清理41（原40+此节点1）。首次helper传相对路径编译前退出0请求；第二次模型目录未显式dataSpaceId导致8读0写原范围守卫拒绝，按正式目录合同补空间输入后预检ready，不改产品查询/权限、不重放写入。后续仅删除此新节点，原A/SHARED/模型字段保留供完整换源卡；未称删除已成功。

**共享消费者删除真实成功（限定范围，不关闭完整结构卡）**：浏览器同节点0002B5989B20679C5FDA2071E19E9D71预览准确显示边0/条件0及共享模型保留；暂存后独立五查询与创建后逐行完全一致，取消关闭且无alert，独立正式范围仍完全一致。重新预览/暂存，wx唯一保存意图pending后仅点击一次保存，最终对话框关闭、四原节点画布恢复且无alert。独立正式五查询精确仅缺新临时节点；模型1/字段30/原节点4/边3/关系0逐行等于删除前扣该节点，原共享输出及条件过滤等未变。新节点已清理，当前待清理恢复原40，累计新创建42/已删条件与新节点2；无新unknown/重放/布局文件。原A/SHARED保留用于后续来源fork，不重新创建。
随后按独立wx新执行意图仅测试原A一次（不重放此前single-a）：原产品WorkflowExecutionResource/DataSet返回SUCCESS/complete/count1，output精确Name=IsOutput、rowid227914F5E281705046D7F99F55B75522、tenantNewApp；执行后五查询正式定义全原文未变。此证明确认共享消费者删除后原模型仍能实际消费，未执行整流，不外推所有查询/输出服务缺口已修。截图workflow-structure-after-remove-single-a.png、已清理图workflow-structure-remove-sibling-cleaned.png；机器证据evidence/data-chain-smoke/2026-11-03-workflow-node-removal-lifecycle.json。末消费者浏览器删除、带边/条件真实删除、成功换源及共享隔离、原40完整清理仍开放；领域已覆盖相应删除分支，不把测试等同实服验收。

最终检查点：正式ClassModel最后编译生成exit0并重查WorkflowNodeRemoval/LayoutDocument及标准Dialog/Button目录、概要、指南，DataView.readSnapshot/verifySourceWriteAttempt/abandonUnconfirmedSave指南已归档。34份无关生成噪声已完整JSON归一或全文diff证实仅编译器编号/时间/required与enum集合顺序后恢复，真实派生合同保留，不手改产物。15文件427相关回归exit0；随后仅新增部分失败原范围测试，领域16测试exit0：混合正式结果保持database/原目标、拒绝cancel、不冒充complete、0重放。typecheck、全仓lint、build:fe、pages-config、workflow-designs、page-thin、docs均实际exit0，diff --check exit0；所有实服诊断子进程已结束，无新增unknown owner。真实共享节点CRUD/取消/保存/独立回读/删除后剩余消费已通过，其他矩阵和全目标继续active。准备按授权提交推送1031可恢复检查点，原40夹具继续同生命周期，下一步优先完整来源替换/共享fork与末消费者真实删除，最后全量精确清理。

**2026-11-03 来源替换/共享fork继续（接已推送1f359c178，完整卡仍implementing）。**上一轮为实质progress：共享临时节点删除/取消/精确保留回读及原A实际消费成功，git远端HEAD一致、工作区已清。现仓内状态为准，原40夹具同生命周期，不重建；本轮至此无实服写入/执行。按用户持续高阶分析授权复用原工位只读核源码，确认四处必须承接：模型关系和节点条件分开供source owner；原create owner缺正式fork入口，不能伪造Reader；输出生成器旧叶字段ID迁移；JoinFilter仍被source owner整体诊断，不可当完整换源恢复已完成。实施次序与原完整卡一致，不另起总计划。
已实施输出transition纯合同：fromModelId+原正式字段+明确removedIds+正式旧新fieldIds，验证归属/唯一性/映射覆盖，原items/Count根及叶未知成员保留；兼容身份原样、明确移除才删叶、候选new:index映射拒绝。两个成功迁移反例先RED后GREEN，其他反例覆盖foreign/unknown/重复/缺映射/同时移除映射，尚未接正式UI保存。
为正式fork提取现有注册名改名纯投影LowcodeDataSpaceModelNameProjection，原改名路径复用它，不另写一套解析。完整本地带点字段优先、物理来源限定名保留、结构化GetTableField与注册名函数精确迁移，常量/GetInputParam不递归改、不透明自引用诊断；新纯投影缺模块RED后GREEN，与改名及输出三文件90测试通过。新增LowcodeDataSpaceModelForkDefinition复制正式业务成员、保留计算字段/输出别名/未知业务值，剔原ID/归属/lingma凭据及自动维护值；复用该纯投影改复制定义的自引用，不修改原共享模型或其他消费者。3测试缺模块RED后GREEN。
原model-create-session新增窄fork({modelId,name,fields:DataView})：同实例注册源定义精确重读、投影完整和可读守卫、原字段查询范围和迟到依赖证明，经原modelCreateSaveDefinition/addRow/联合DataSet/独立回读创建，getState.fork保留原模型/新模型/旧新字段ID及confirmed信息供原捕获恢复。新建查询节点公开面主动不暴露fork，不把其当无参数来源创建入口。新增真实装配测试初次因测试宿主缺WorkflowLayout owner在领域前失败，裁成仅正式模型/字段元数据宿主；后因测试误查询内部_pk被原投影守卫拒绝，排除技术列后进入领域。实际RED复现自身原生待新增模型被完整源范围错误计入，现只排除本命令原生pendingCreate已捕获ID，不放宽其他草稿或正式范围；新身份/计算自引用/原模型字段不变及失回执verify不重放2测试GREEN。正在扩大原create/rename/workflow回归、类型及lint，未称API终验/浏览器fork/成功换源已完成；原40夹具未变。

正式fork复核新增三项已证修正：准备期先取得generation及previewing，第二fork拒绝、取消代次使旧读失效，延迟读测试0写通过；旧注册名/目标注册名有重叠而只持本模型字段时创建前诊断，不按局部字段猜唯一性（其他候选模型字段精确补读仍属未承接范围）；引用迁移后再核完整本地字段碰撞与目标限定名歧义，两个反例先RED后GREEN。原RenameReferences曾因提取时提前read全部AsName扩大权限，隐藏AsName且无相关引用反例准确RED；现只读getter保持原按需读取，GREEN。上述不能被写成任意复杂模型fork均已支持。
扩大回归183测试时原create“verifies readback”稳定失败；将model-create-session临时替换为git HEAD原字节执行同一测试，确认基线同失败，finally已恢复当前工作字节。根因是failNextFieldRead被更早的已保存行权限回查消耗，未命中领域回读；仅修测试在实际createModel字段refresh阶段注入，原恢复断言未放宽，定向GREEN，再跑7文件186全绿。复核修改后7文件191全绿；后续只新增维护字段范围反例及对应修复，定向12测试绿，最终门禁仍待最新源复验。
实服正式fork只读能力验证：首轮2读0写401，原RAM会话刷新后8读0写preflight-ready。完整声明投影获准读取，原模型1/所属字段30；两条原始IsPKey标志rowid/lingma_sys_ent保留、计算字段0、modelAdd/fieldAdd均enabled，不含查询凭据。此为正式API/纯投影预检，不是创建/fork/UI换源保存成功。该读还发现完整模型成员含flowstate/wfid/ReportID；本仓navigation消费者及Java只读DefaultFields明确为流程/报表自动维护值（源码依据与服务实测分列），新增创建不应复制旧实例状态。测试先RED后GREEN，fork仅剔这些记录属性及审计/身份/lingma成员，保留业务description和同名字段定义Name=flowstate；不删除任何字段记录、不改后端。当前仍原40夹具，全部0新实服写入/执行。

**公共fork/输出身份前置最终检查点（完整结构卡保持implementing）。**最新源18文件313相关测试exit0；typecheck、全仓lint、build:fe、pages-config、workflow-designs、page-thin、docs均实际exit0。正式ClassModel最后编译生成exit0并重新查询ModelCreateHandle/ForkDefinition/NameProjection目录、概要、指南；34份等价生成噪声经全文JSON归一（仅generatedAt/编译器符号号/required与enum集合顺序）证明后恢复，保留真实派生合同。最终只读实服再8读0写确认完整30字段、原两条主键标志、无查询凭据及不复制flowstate/wfid/ReportID；机器证据evidence/data-chain-smoke/2026-11-03-workflow-source-fork-readonly.json。浏览器原图仍4节点/3边、没有新草稿，王涛登录态保留，tab7已标handoff。当前无实服新记录/执行/unknown，仍原40待清理。
此检查点交付真实所需公共能力，不能称已完成UI换源/共享隔离或完整业务卡。下一连续工位明确为openWorkflowQuerySourceEdit工作流编排与原页面来源入口：正式模型关系视图分离节点条件；原source owner和fork owner共用本次DataSet；目标节点拟用新模型的祖先参数投影；源模型/字段分别确认后按transition生成正式叶ID、仅切原节点node_config/output_mapping；每阶段unknown保留原捕获不重建；实服兼容换源/共享隔离、末消费者及带边条件删除，最后原40及新建定义/实例精确清理。已配JoinFilter/PId等原来源迁移缺口和重叠限定名范围尚未承接，继续明示，不以保护性拒绝当最终功能。全目标active，按用户“适时推进推”及此前提交推送授权准备推送1031检查点。

**2026-11-03 来源替换连续实施（未关闭整卡）**：新增拟绑定正式模型的输入投影，仍核本次DataSet注册视图、完整查询与模型归属，独立隔离模型只使用目标节点祖先输入；旧共享模型保持交集规则。新增来源确认后的原节点收口owner，只改node_config/output_mapping，输出叶身份使用明确旧新字段映射，独立回读原完整节点属性。source owner清空兄弟视图后使用自有正式查询回读；无delta幂等0写、丢回执只核验、确认未生效显式重提、独立修改保留均有正式API装配测试。
补验捕获“派发后新增本地修改被误判完成”真实失败，已沿原editingFieldChanged及原批次核验/明确放弃API修正：后续修改保留，明确放弃只作用原目标，不重放模型/节点提交。3文件18测试通过（workflow-source-node-late-edit-green2.log），尚未完成类型/全门禁、来源控制器及UI和真实fork烟测；本段没有实服写入/执行，仍原40夹具待完整卡验收及清理。用户新增触发定义烟测授权已保留；不因该授权重建此前已完成夹具或重放未知写入。
高阶限定复核发现两项确定问题并补准确RED→GREEN：无效回执采用前必须核后续编辑及原完整草稿签名，明确放弃才可清原目标并核原范围；拟用字段投影必须精确modelIds及正式两条参数过滤/allPages，不准用错误模型空查询或额外过滤子集冒充完整。两文件11测试绿，复核无新增确定Important（静态意见与测试/实服分列）。实服五查询首轮401，原RAM会话刷新后全成功：模型1/节点4/字段30/边3/关系0，本轮0写0执行；机器证据2026-11-03-workflow-source-node-readonly.json。该证据不包含workflow/parameter两表回读，不称全部40已逐条回读，更不称来源替换/隔离真实写入成功。台账确认此前触发单定义已完整保存重开与清理，重复授权不重建。
**本轮前置能力最终门禁与范围**：最新源工作流16文件191测试、typecheck、全仓lint、build:fe均实际exit0；pages-config/workflow-designs/page-thin/docs已exit0。最终正式ClassModel生成exit0并重查WorkflowQuerySourceNodeCommit/WorkflowQueryModelProjection目录概要指南；33份等价生成噪声经全文JSON归一比较后恢复，真实合同与索引保留。高阶修正复核未见新增确定Important。准备提交推送本前置能力检查点；全目标仍active，完整来源替换控制器/UI、实服共享隔离及末消费者带边条件删除和原40/后续夹具精确清理均仍开放，不因本检查点改为完成。

**2026-11-03 来源编排工位（接b2e82feb5，完整卡implementing）**：上一轮为实质progress且远端一致，本轮同一工作区继续。现新增openWorkflowQuerySourceEdit组合原fork/source/node owner，打开与取消0写，独占换源、明确创建隔离模型后只改当前节点、fork失回执保留旧新身份、source失回执只核原source再接节点、node失回执0重写、类型明确确认后正式输出、删除不用旧字段与独立依赖证明、节点条件与模型关系分离，共10正式装配测试通过；原source公共合同getter只从当前原owner投影，不建第二份草稿。原字段引用检查新增node-output限定，仍查目标输出在模型/字段/条件/连线/节点中的实际GetInputParam，保留旧共享消费者和物理来源引用；2测试通过。全门禁、UI、实服尚未通过，测试准备中无新实服写入/执行。
Ruling: 共享模型含模型关系时暂不执行fork — 原fork只确认模型/字段，自动漏掉关系会改变业务；本轮保留明确未承接诊断与原定义，不称完整关系隔离已实现，后续须按原关系保存owner补齐。孤立或混合关系端点先诊断，不隐藏记录或猜重挂。当前仍原40保留夹具。
来源编排进一步覆盖三阶段失回执、预派发错误名称修正、显式类型确认和不用字段删除，10测试绿；输出依赖及原根结构/当前节点字段权限在来源写入前预检，完整node查询投影开工即核定。原参考node-panel“选择模型”已核调用requestSourceDialog replace/create；本仓同入口已接新workflow-query-source-edit，位于原工作流目录且按loadedTarget常驻，不因来源owner清空兄弟模型视图而卸载。复用原DataSpaceModelSource业务来源选择/字段映射/移除/参数/合同/恢复UI，session类型收窄为实际消费的三个能力，不伪造LowcodeSession。隔离注册名只是标准Form/FieldText绑定的临时输入DataView；保存仍原owner。ClassModel编译后已查询WorkflowQuerySourceEdit、DataSpaceModelSourceProps及Dialog/Form/Text，并沿交叉类型查询SparkNodeProps/SparkFieldSemanticProps，证据2026-11-03-workflow-source-composition-guides.json。当前UI回归中，首次对teleport内容误用wrapper.text已改body；组件身份核对改原Vue实例uid，不以VueWrapper新代理对象判卸载。实服仍0新写入/执行，不称UI/完整卡完成。
整体高阶静态复核提出3项Important，均已准确RED→GREEN：新增new:候选不再短路旧输出根/叶身份核定，assertWorkflowQueryOutputIdentity与原builder共用原结构解析；公开并按原fork owner提供明确放弃not-applied与明确丢弃目标后续草稿的恢复（真实原API fixture先证明not-applied，不用mock DataSet回执冒充）；正式模型依赖投影增加JoinFilter，复用GetInputParam引用遍历。三文件38测试通过。旧输出非法+新增字段反例原先实际已产生2个fixture写入，修后0写；这只是内存正式管线测试，不是实服写入。page-thin发现本页自建static输入，现直接复用原DataSpaceSourceControls.registration，删除该页自建表和释放逻辑，page-thin复验通过。整页常驻+取消用例通过，首次mock身份比较已解释并修成原实例uid。当前已重新绑定IAB2/tab7原王涛会话，打开原40夹具、选原A仅读取，无实服创建/修改/执行；还未点击创建隔离。
**真实隔离创建拦截（不重放）**：唯一wx意图workflow-source-isolation-a-intent.json，名称SMOKE_DATA_CHAIN_ISOLATED_A_EF1D343B；原A点击创建仅一次。原DataSet在发送保存前报DATA_VIEW_SAVE_VALIDATION：Base_DataModel.DISTINCT是否去重必须是字符串，原已存值为数值，暴露正式元数据/来源数据合同不一致。随后独立完整工作流五查询原文等于创建前（模型1/节点4/字段30/边3/关系0，无候选模型），未创建任何正式记录，未改绑、未执行。准备暴露原捕获ID时修改模板触发HMR，实际重建目录宿主，原本地owner丢失；这是本次可避免的调试失误，不能记为取消/原owner恢复通过。已停止写入，不按超时或HMR重建创建。继续只读核物理Base_TblField.DataType及正式元字段；原DataSet源码1478起先对所有active目标prepare/assertQuerySaveColumns，再进入实际capture/save，须修正协调层过早标派发的恢复差距并加准确反例。
**实服类型合同修复已确认（非后端代码变更）**：正式0DD8 Base_DataModel模型2ce52b10-5aeb-4422-98f7-5da8e05898f0的DISTINCT/IsBusiness/IsBusinessMain/flowstate声明varchar，但Base_TblField物理5438CCE06B5F4D21B8110CEBF2565E0F对应唯一字段均int，当前原模型值均number。只修此4条正式FieldType，未按文本别名/时间字符串差异盲改其余列。持续stdin工位保留原DataSet和捕获：10读0写核源/核权，再原DataSet 1次写入，16读总量含独立全39元字段精确保留回读及正式模型readModel消费int确认；四外元字段全不变。唯一意图workflow-source-metadata-types-intent.json已confirmed，工位finish终止，无unknown；证据2026-11-03-workflow-source-model-type-repair.json。原工作流五查询仍完全等于最初基线，原40夹具无增删改；原隔离意图按确定原生派发前校验拒绝+完整原文回读登记not-applied-native-preflight，不复用/重放，不把HMR丢owner写成恢复通过。
原生恢复补齐：DataSet只对任何保存派发前的原有prepare/assert阶段抛DataSetSavePreflightError，未知网络/真实提交阶段错误不作此证明；原定义协调器据原生证明标原批次not-applied，原fork verify/明确放弃得以恢复，未复制预检或按消息字符串猜提交结果。实际varchar声明+number反例准确RED（原捕获消失无有效回执）→GREEN；含原query-save-validation共36测试通过。工作流正式fixture更新真实四数值类型，旧错误类型仅在对应历史反例显式保留，下一步扩大回归与重新读取稳定界面后新唯一隔离意图，不因上次超时/HMR直接重建。
**共享隔离实服已确认（仍不关闭不同来源替换/完整结构卡）**：修正正式类型后以新唯一wx意图workflow-source-isolation-a-v2-intent.json创建SMOKE_DATA_CHAIN_ISOLATED_A_V2_EF1D343B，实际新模型4E222C09D403DF2AAB37EED000798EBF及30新字段。第一次独立回读401仅刷新原RAM会话后读回，不重放创建；按type+Name唯一映射全部30旧新字段ID，14字段投影比较仅身份/所属变化，原五表投影保留。UI同一owner进入来源编辑，已绑定Base_DataModel_Field同步预览30条全保留/新增0/删除0，无source delta。另wx绑定意图仅点击确认同步一次，原A152CDA1387F2AB99FB68E41F65FA0A06切此模型，输出根保留、5条输出沿原builder精确迁移。改绑前另读正式已发布完整投影：模型37列/2行、字段27列/60行、节点12列/4行；保存后逐行原文精确比较，仅目标node_config/output_mapping变化，其余模型/字段/节点全不变，原来源工位关闭且父页可关闭。当前待清理71=原40+新模型字段31。
独立wx隔离后单节点执行意图仅UI执行A一次：原WorkflowExecutionResource/DataSet显示SUCCESS/success/complete/count1，输出Name=IsOutput、rowid227914F5E281705046D7F99F55B75522、tenantNewApp，返回3列；执行后三表完整已发布投影未变，未执行整流、未领码/建布局。当前PageParam1/1保留；所查询物理表是模型字段定义表，创建隔离后同workflow+Name=IsOutput物理范围已有原/副本2行，返回1行不当作业务总数证明，也不把相同来源相同结果当作不同来源或区分消费者已通过。证据2026-11-03-workflow-source-isolation-lifecycle.json。后续须验证隔离模型独立修改的可区分消费与真正不同来源替换、末消费者带边条件删除及全部夹具精确清理。
元字段修复证据范围补充：39元字段的独立全行比较覆盖本次查询rowid/dataSetId/dataModelId/Name/FieldType五列，正式readModel另验证四类型int；不可将未查询的全部原始属性也写成已独立回读。修复仍只经原DataSet提交四FieldType，无后端代码/权限变更。native recovering预检不产生未派发证明反例准确RED→GREEN，SparkData dataset/crud24文件414测试绿，最新typecheck/全lint与ClassModel生成绿；最终前端build及其余门禁须在后续代码最终稳定时执行。
**共享隔离可区分消费闭环已实测**：先将副本条件Name=Name作局部未应用修改并取消，UI恢复IsOutput、父页可关闭；三表完整已发布业务投影独立读与原文一致。新wx filter意图仅保存一次副本Filter，独立读确认只4E222C09D403DF2AAB37EED000798EBF.Filter及服务自动updatetime改变，原共享模型/60字段/4节点其余投影全不变。另两份wx单节点意图各执行一次：A仍绑定副本并返回Name=Name、rowid411D8DFEFA03A70AC96867F685C1503A、SUCCESS/complete/count1；SHARED5B747CE390FBF1E6A7282C75C3A863B9仍绑定原2F264852340D4641727ECA886061E316并返回Name=IsOutput、rowid227914F5E281705046D7F99F55B75522、同样SUCCESS/complete/count1，tenant均NewApp。两次后模型37列/字段27列/节点12列的非lingma已发布投影再次原文一致。由可区分实际数据证明新节点读取独立副本，原消费者未被副本过滤污染；不把首次相同来源相同结果当唯一证据。当前本轮共3个独立单节点执行，未执行整流；未独立查询实例表，不对服务是否额外产生实例作超范围保证。71测试定义仍保留供真正不同来源替换及末消费者删除，再统一清理；新副本Filter当前保留Name=Name，不恢复为IsOutput冒充未发生。证据同2026-11-03-workflow-source-isolation-lifecycle.json已补完整链。
对照执行后的第一次三表回读实际全401；诊断脚本未先检查success，曾把false误打印为definition changed，未据此改写任何数据或重放执行。现已分开读取成功与差异判断，刷新原RAM会话后重读全部成功且完整投影精确一致，再生成上述最终机器证据；不将401当业务数据变化或把不成功查询记通过。
**本检查点最终核验**：最新工作流18文件209测试、原source owner191测试、原生dataset/crud24文件414测试均通过；typecheck、全仓lint、最终build:fe、pages-config/workflow-designs/page-thin/docs均exit0。正式ClassModel已编译刷新，37份生成差异经完整JSON归一比较仅时间/编译临时编号/required或enum集合顺序等价后恢复，真实新合同保留，diff --check通过。共享节点实服结果截图已落artifacts/data-chain-smoke/workflow-source-isolation-shared-effect.jpg。此检查点准备按授权提交推送；当前71正式测试定义保留、无未知提交，后续继续真正不同物理来源替换、关系隔离差距、末消费者带边条件删除及最终实例/定义清理，不将局部通过写成全架构完成。
**接e3fe1f598已推送检查点继续真实不同来源替换。**发现新的可复现断链：来源目录实服同搜索独立查询5条，浏览器只有当前Base_DataModel_Field1条。CDP只读捕获实际GetData参数证明tblname contains Base_DataModel与遗留contains Base_DataModel_Field被and叠加；未输出认证头。原source owner先用reader.query定位当前来源，写入命名sourceCandidates筛选，标准候选控件createQueryView继承此瞬时筛选，之后级联仅叠加。新增回归准确RED；候选控件在创建其独立视图时用正式filterExpression setter清空继承的运行筛选，再由自身显式级联管理搜索，保留原命名视图及其筛选，不改后端/权限/查询引擎。首次configure(undefined)不清空，仍RED，已改正式setter，44项GREEN。类型/lint/build/正式ClassModel生成均exit0，page-thin/docs通过。38份生成等价噪声经完整JSON归一后恢复，仅真实编译清单变化保留。
真实UI按原关闭流程释放干净宿主并重开后，同搜索显示5条，明确选Base_DataModel。预览原30字段、保留3输出身份；新来源缺失的15字段逐项明确勾选移除、不猜大小写type到Type、不引入新字段。原生隐藏checkbox input的自动点击超时不当业务写入或绑定失败；改点其可见label并等待input非disabled后逐项核checked，原owner异步评估完成后再下一项。全程正式独立回读仍原文不变，再创建唯一wx workflow-source-physical-change-intent，确认替换仅点击一次。原source及节点收口完成、窗口关闭；完整非lingma已发布模型37列/字段27列/节点12列独立比较：仅隔离4E222C09D403DF2AAB37EED000798EBF.MetaName从Base_DataModel_Field变Base_DataModel及自动updatetime，精确15字段删除；其余45字段/全部4节点/原共享模型原文不变，无新增记录。输出三叶ID无需改变，未写原模型。
另唯一filter意图仅保存副本Filter Name=SMOKE_DATA_CHAIN_QUERY_MODEL_STRUCT_A_EF1D343B，独立确认仅其Filter/updatetime变化。另唯一execute意图单A仅执行一次，实服SUCCESS/success/complete/count1/execTime0.011，返回模型表rowid2F264852340D4641727ECA886061E316、Name为原模型注册名、tenant NewApp，区别于此前字段表的IsOutput/Name记录，证明实际后端消费新物理来源；执行后三表完整已发布投影原文不变。截图workflow-source-physical-change-success.jpg，机器证据2026-11-03-workflow-physical-source-lifecycle.json。原累计73创建/已清17=当前56正式测试定义仍保留；全部意图confirmed，无未知提交、不重放。未整流执行，未查询实例表，不能外推无实例。关系隔离/Join等差距、末消费者带边条件删除、实例核查及全部夹具清理仍开放，全架构目标active，不以此局部完整换源关闭整卡。
最终来源候选页面回归74项通过（305项非本次匹配跳过），reader44项通过；类型、全lint、build、ClassModel正式生成、page-thin/docs与diff --check均通过。当前准备提交推送本真实换源及候选修复检查点，后续仍按同一台账推进，不重新创建现有夹具。
**2026-11-03 接52ad914bf继续，上一目标轮为实质progress。**当前工作区起始干净；原RAM会话独立五查询成功确认2模型/4节点/45字段/3边/0关系，56测试定义同生命周期。复用高阶工位核关系隔离：固定参考applySourceSelectionToNode仅就地改同模型/重建字段，无共享关系fork依据；本地Java关系递归/导出消费者会读取父模型全部child，故仅复制P→M为P→M副本会扩大原父分支。Ruling：关系隔离不能以保护性拒绝判通过，也不能机械复制incident关系；须按模型关系连接分量形成完整模型/字段/关系映射，原关系图保持，跨模型注册名结构化迁移、节点条件排除，按原owner分阶段确认/未知核验/精确清理。真实关系消费者仍须独立验证，本地Java仅参考不修改、不当部署能力证明。该方案承接原完整结构卡，不另起总计划。
**末消费者带边条件的真实删除已完成。**当前IAB2/tab7原会话保留；因SVG连线超出当前视口/底层SVG定位交互未成功，未据工具动作失败宣称产品条件失败或写入；新夹具准备改用既有WorkflowConnectorCondition及原DataSet。专用新脚本workflow-structure-remove-a-condition.mts核当前隔离模型已换Base_DataModel、15字段、4节点3边、流程停用，13读0写预检ready；唯一wx意图仅原API创建并保存一条条件99C64EED93631DEB7860A9B92FC136EC（A152C…→SHARED5B74…，Name等于原模型注册名），14读1写acknowledged无unknown，独立完整五查询确认仅新增该条件，其余逐行等于原56，当前57。
浏览器原“删除查询节点”预览精确A/独占4E22…模型+15字段/2条incident边/1条条件/模型关系0。暂存后独立正式五查询原文不变；取消关闭无alert，再独立五查询原文全不变。重新预览/暂存，唯一wx workflow-structure-remove-a-intent在保存前捕获20个目标ID，保存仅点击一次。原owner完成且对话框关闭；独立五表精确仅移除这20条，原模型/30字段/其余3节点/剩余SHARED→END边全部原文保留；另按已发布完整非lingma模型37列/字段27列/节点12列回读精确等于基线扣目标，其余值未变，无新记录。当前累计74创建/37清理=37定义待最终清理。
另唯一wx remove-a-shared-execute意图仅UI单SHARED执行一次，真实SUCCESS/complete/count1/execTime0.389，返回Name=IsOutput、rowid227914F5E281705046D7F99F55B75522、tenantNewApp，证实独占副本和incident清理后原模型仍实际可消费；执行后五表完整查询投影原文全不变。未自动重连、不整流执行、不建布局、不领码；实例表尚未独立核查，不声称无实例。截图workflow-last-consumer-removal-shared-success.jpg；机器证据2026-11-03-workflow-last-consumer-removal-lifecycle.json。无生产源码改动，不为本轮纯实服证据重复跑既有代码门禁；随后仅台账/证据提交推送。全目标active；关系分量隔离/Join等合同、真实关系消费者、实例核查及剩余37定义精确清理仍须继续。
补充最终独立回读：首轮五项均401，组合诊断错误文本不能当定义变化证据；已刷新原RAM授权会话，仅重读，五项success且精确等于删除后基线，再将执行意图及机器证据标confirmed。没有重放删除/执行。
**2026-11-03 关系分量隔离实施断点（接已推送1a9dfd069，全目标active）**：上一轮真实整组删除与剩余消费为实质progress。本轮起始工作区干净，至此无实服写入/执行；只读正式模型目录22条确认现有工作流模型未包含可复用实例查询模型，因此实例专题仍未验收，不能以节点执行假定实例0。当前37正式测试定义保留。
新增LowcodeDataSpaceModelForkGraph纯定义层及独立测试，先准确RED模块缺失，再GREEN：模型关系双向连接闭包、入/出边、自关系/环去重、节点条件分离、孤立/混合/身份重叠诊断、完整新ID/注册名映射、跨模型Filter及计算字段引用、物理GetRefData/关系限定名/常量/节点参数保留、原定义不变与字段归属。此层尚未接保存owner/UI，绝不称关系隔离完成，不为微小helper先单独提交推送。
高阶工位限定静态复核发现3项确定问题：PId并非rowid，本地PermissionUtil.java751-759按nodeByName解析父注册名；原测试ID与Name相同掩盖差别，已改分离Registered_P/ID P夹具准确RED→GREEN，闭包按唯一Name解析且副本回写新注册名，部署合同仍待实服核定。最终注册名目录一起可能让Fork.Detail.id歧义，准确RED→GREEN后扩展原ModelNameProjection可选nextModels，仍复用原解析、以全部新名目录校验，原单改名默认不变。关系右侧GetTableField须parent上下文而非child，子恰有完整P.id反例准确RED→GREEN，过滤左child/右parent分别解析。最新3文件83测试通过，lint/type检查首次发现测试索引属性写法和非空断言，正在同范围修正与复验，不放宽规则。下一步必须将分量准备值接原DataSpaceDefinitionSave/原DataView创建、完整未知/回读恢复及workflow选择来源入口，再真关系消费/清理，不能留成永久未使用规划器。


### 2026-11-03 关联模型隔离实服续验（进行中）
- 已实现整关系分量隔离，原 DataView 跟踪模型、字段与关系变更，由原 DataSpaceDefinitionSave 提交；预览列出全部新注册名，取消/未知结果/未生效放弃复用原捕获。当前未提交。
- 真实夹具新增父模型及30字段、独立消费者与1关系共33条，独立回读保留原37条，当前保留70条测试定义。失败的前次 aiSort 预检为0写；补齐新字段查询投影后新意图创建成功。
- 首次浏览器整分量隔离被 cascadeDel 字符串声明校验拦截，未落库；经原界面“放弃已确认未生效的隔离创建”清除63条本地新增，刷新登录态后五范围回读与原70条一致。未重放该写入。
- 实服物理列 cascadeDel 为 int，正式元字段 DBC5CACD05AF3C58C94C41E45C59BC5B 却为 varchar；已由原 SPARK data 保存链修正为 int，1写及独立回读确认，另外17字段已查询投影不变。证据见 evidence/data-chain-smoke/2026-11-03-workflow-relation-cascade-type-repair.json。生产者改用数值0，针对旧错误声明保留拒绝及放弃回归；两文件44测试通过。
- 关系后端运行消费尚未实证。已核源码 report/export 需要正式报告/版本/模板且根模型不可显式指定，不能把查询节点成功当成关系消费成功。下一步新独立意图验证整分量创建与节点绑定。

- 续验完成：新独立 V2 浏览器创建2模型/60字段/1关系共63条，完整分模型回读避开100条分页上限；原70条已发布查询投影不变。新关系 B14B07B173BFC161FBE33B401E961815 的两端及父模型注册名引用均指向新图。当前保留133条测试定义，尚待清理。
- 当前 SHARED 节点绑定新模型 53046CED5B6F883B3C4C9D89B4E1A3E2，原消费者 CD448F41F631562B33DBC15E49FDD802 仍指向2F264852340D4641727ECA886061E316；输出字段ID匹配新字段，另外3节点完整已查询投影不变。
- 三次单独节点实服执行均 SUCCESS/complete：新模型初始 IsOutput（0.386秒）；界面保存新模型 Name 条件后返回 Name（0.427秒）；原消费者仍返回 IsOutput（0.388秒）。这是差异查询消费证据，不是模型关系后端消费证明。证据 evidence/data-chain-smoke/2026-11-03-workflow-relation-component-smoke.json。无整流执行，未创建布局。19文件230测试、typecheck及正式ClassModel生成均通过；最终lint/门禁仍在运行。

- 最终仓库门禁差距：总verify停在AI规则。新代码4处规则违例已修正（身份运行校验、声明式数组类型、命名参数），受改文件与HEAD比较剩余相同5项既有违例；不改规则/基线。原目录门禁4处既有超限保留；新图测试改放已有 native/relation 目录，未扩大原超限目录。
- 全量test:run观察到失败后约8分钟仍未出最终统计，已只停止本次测试进程树，不称全量通过。失败两文件单独重现6失败85通过；以只读HEAD源码load-hook对照相同两份未修改测试，仍同名6失败85通过。具体为创建/不兼容路由断言及4种其他模型草稿共存时读取次数断言，尚须逐项核语义修复，不能仅改断言放行。详见 evidence/data-chain-smoke/2026-11-03-workflow-component-checkpoint-verification.json。
- 最后机械规则修复后：4文件59测试、迁位图9测试、typecheck/lint/build:fe/page-thin通过，ClassModel再生成/目录概要指南/正式verify:class-model（4文件49测试）通过。其余门禁AI模型/蓝图SSOT/Ajax/领码/wire-query通过；lowcode-contracts发现既有消费索引过期，经正式生成器刷新为205消费者后检查通过，未修改后端。完整结构卡及全目标继续 implementing。

### 2026-11-03 基线失败语义核查（implementing）
- 上轮已推送19afec1ec，实服关联隔离与三次差异查询为实质progress；本轮起始工作区干净，typecheck通过。沿同一目标核6项失败，不重建133条正式夹具。
- 根因依据：DataSpaceRuntimeApi.save 在新增回执确认后调用原 refreshSavedPermissions，只按新增主键回读正式权限；失败保留已确认写入及待恢复行权限，不重放。其正式运行测试已覆盖独立行凭据与恢复。因此两个最后请求断言及四个单次读取断言已过期，不能删除权限回读迁就它们。
- 实施限两份原失败测试：分别断言唯一写入端点/原生回执、按新增ID的后置权限查询、返回正式行权限；字段组合保存区分精确权限回读与本模型结构回读，同时保持其他模型草稿/未加载视图/重开数据验收。先保留原6项RED证据，再运行两文件、公共新增权限与相关保存回归；不改生产权限行为、后端或规则门禁。
- 首次增强断言后两端点场景通过，四字段场景的严格范围断言准确揭示读取顺序：两次均在写入后，先新增ID权限、后本模型字段结构。前述“新增前结构读取”假设已由原 FieldEditSession.confirm/readback 与请求证据否定，现按实际合同修正顺序断言；未改变生产代码。

- 基线6失败已按正式权限回读合同对齐：两文件91测试全通过；API包以其自身vitest配置执行 runtime/data-space-runtime-api.test.ts，136测试通过。注意根vitest配置不包含此API目录内联测试，不能把根命令传入该路径当作已经执行。新增断言核唯一写入、精确新ID回读、正式新行权限、同模型结构回读和异模型草稿保留；未修改生产权限代码。受改测试lint通过。机器证据 evidence/data-chain-smoke/2026-11-03-saved-row-permission-test-alignment.json。
- 实服会话401只刷新原RAM会话并重做只读；正式模型目录按 MetaName=Base_Workflow_NodeInstance 查询成功且总数0，当前无可复用实例模型。Java runSingleNodeTest 只构建结果的源码事实不能当作实服实例不存在证明；独立实例查询及133条正式夹具清理仍未完成。

- 关联最后消费者真实删除已验证：原UI预览/暂存34条（SHARED节点、隔离模型及30字段、新关系、1连线），独立7范围证明暂存0库变化；明确取消后再次读回原投影一致。新wx意图仅保存一次，独立确认精确34条消失，其他已查询投影保留，3节点画布恢复/父页关闭，无布局文件创建。当前正式临时定义99=3模型+90字段+3节点+1关系+定义/参数2；原关系及原消费者保留。证据 evidence/data-chain-smoke/2026-11-03-workflow-relation-node-removal.json。

- 实例审计与最终清理方案（同卡进行中）：原来源选择器创建节点实例模型18字段/节点，以及流程实例模型13字段/节点，共35条审计定义；均未执行。前者按本轮含已删除节点的7身份查询总数0，后者按workflow_id查询总数0，真实读合同已确认。最终清单134条=5模型/121字段/5节点/1关系/参数及定义2，连线0。以原创建ID和本次查询权限逐项核准，原DataSet一次精确删除批次及独立回读；先重核两类实例0，结果未知保留原owner且不重放。清单 artifacts/data-chain-smoke/workflow-structure-cleanup-manifest.json；额外审计模型也在清单内，不保留新入口。

- 最终清理已真实完成：原DataSet当次权限预检19读0写；重新核两类实例均0及精确134身份后，1次原Batch提交、累计45读独立确认134删除，结果confirmed/pending=false。原交互owner finish后exit0，不留未知捕获。外部独立五表查询总数全0，同ID参数0；可见目录从5变4，另外4条的7字段投影逐行不变，真实浏览器刷新Total4且临时标记消失。初次误将可见5条当成同sysid，额外只读仅返回本夹具1条；此时0写，已沿原目录无sysid附加过滤读取正式5条后再执行，不放宽权限。
- 两审计模型与31字段/2节点均随批清理，当前本结构夹具正式临时定义0；正式cascadeDel等已证实类型修复保留。原fixture checkpoint已标cleaned，禁止重新创建；历史各片段保留当时范围，不代表当前仍有99/119/134条。证据 evidence/data-chain-smoke/2026-11-03-workflow-structure-final-cleanup.json。
- 完整目标继续active：关系图保存/改绑/差异模型查询/有关联最后消费者删除及清理已有实服证据；模型关系本身的后端运行消费仍缺独立实证，Join/PId/Foreign来源迁移未全部验收，全仓测试及全局代码/目录门禁尚未证明通过。不能以本轮夹具清空或91+136测试通过宣布全架构完成。下一步沿同一台账继续这些明确缺口，复用已有高阶分析，不重建已清理夹具。

### 2026-11-03 Join/PId/Foreign迁移工作卡（implementing）
- 上轮8fbba903a已推送、工作树干净，原夹具清空；本轮typecheck与ClassModel源核验通过，已查询FieldRemoveReferences/ModelMigration/RelationMigration/ModelDependencies目录、概要、指南，证据2026-11-03-model-join-source-guides.json。沿原高阶工位核定PId为父注册Name、ForeignKeyFields为子单字段、JoinType保留。
- 完整实施次序：先修结构命令依赖读取及删除/改名检查对PId身份的误用、Foreign无条件拒绝；再按明确字段和有效SQL限定名补源替换迁移与完整预览/保存/取消/重开；最后核运行子模型请求及实服。不能把前置修复当成全卡完成。前置影响面为 model/lowcode-data-space-model-dependencies.ts、removal/lowcode-data-space-field-remove-references.ts 及原字段/数组引用测试；复用原DataView权限、捕获和保存，不修改后端、门禁或权限规则。
- 三个准确RED已复现：合法PId=Orders使无关计算字段删除被错误拒绝（有/无Foreign各一），错误PId=M1却被按rowid放行。实际父字段引用的拒绝负例仍通过。继续补子工作区依赖范围及Foreign精确引用/未知语法反例。
- 高阶确认另一关键执行边界：SQL有效限定名=ShortName，否则MetaName（空再Name）；已限定JoinFilter引用不会自动由注册名转换。换源无ShortName时须迁移物理前缀，固定ShortName则保持。原前缀不符或同物理表缺独立别名不能猜修。DataSpaceQueryTable在Join模式发送ChildTables空数组，普通DataView成功不能证明Join/PId真正消费；后续公共查询工位须核既有ChildTables合同，不从所有原生关系自动推导SQL连接。

- 前置修复已成组通过：PId依赖读取只传解析后的rowid；Foreign声明触发其所属字段读取；删除检查精确保护父字段和子外键，无关字段可删；外键随稳定字段ID改名。HEAD只读对照明确显示旧queryContext.modelIds含虚假模型ID Orders，新查询仅M1/M2。原字段删除、数组改名、模型删除、源替换、注册名改名5文件420测试通过；typecheck/受改lint/page-thin/build:fe通过，ClassModel正式编译及四目录概要指南刷新通过，生成归一仅保留真实source hash。未放宽权限/门禁。
- 新增测试夹具纠偏：数组改名夹具最初未授ForeignKeyFields写权限，原保存守卫正确0写；仅为该测试启用既有来源属性权限后验收。子工作区初版调用模型M2的完整删除入口，原fixture只投影M1正式字段，因真实定义不符正确拒绝；已改为直接测原ModelDependencies读取层并保留完整删除入口其他用例，不伪造正式定义。测试释放调用按正式release合同修正。上述试错不当作生产断链。高阶只读复核未发现新的确定Important。
- 本轮实服0新增/0执行/0写入，没有重建已清理夹具，最新结构夹具保留0。此补丁尚无新的实服Join/来源替换证明；完整卡保持implementing。证据 evidence/data-chain-smoke/2026-11-03-parent-foreign-reference-repair.json。

- 同一PId合同的下游复查又发现两个真实遗漏，属于本结构前置闭环必须同步处理：ModelRenameReferences未迁移子PId，改父Name会留下旧注册名；ModelRemoveReferences把PId与modelId比较，合法父Name引用未阻止删父模型。已先增加原改名/删除管线准确RED，再把前置影响面补入 rename/lowcode-data-space-model-rename-references.ts、removal/lowcode-data-space-model-remove-references.ts 与原模型生命周期测试。原fixture的allowModelRename增加PId属性的正式响应权限，仅用于验证同批改名及拒绝分支，不改生产权限。没有因此关闭来源替换和运行消费范围。

- 同一PId生命周期3项新增RED→GREEN：改父注册名与子PId进入同一原DataSet批次，重开父来源不变且子PId正确；子PId不可写在派发前0写；合法PId注册名阻止删父模型。高阶限定复核确认previousName残留核验与现有依赖回读组合成立；部分落库仍保留错误，不能冒充全部确认。正在跑全部原生设计及工作流回归。
- 实服只读元数据盘点：PId非空8条、Foreign非空2条，7空间目录均完整返回；7个父注册名唯一解析，1个正式缺口为场景397857021CCB4CE53D07FEA9CF470003中DepTable（397857021CCB4CE53D07FEA9CF470003p001）PId=UserInfo，而目录仅Base_DataAccountRole、DepTable。该资源涉及暂缓授权配置，未猜重挂、未自动清洗、未改正式数据；只证明声明引用不完整，尚未执行其业务Join。证据 evidence/data-chain-smoke/2026-11-03-existing-join-registry-read.json。

- 扩展验收状态：默认并行的59文件原生设计/工作流批次，在与声明编译并行时出现 data-space-view-parameter-input 的15秒异步测试超时；该文件独立5项全通过且未改超时/断言。已只停止该已失败批次，编译产物固定后用同范围 --maxWorkers=2 重跑，原exec session=25449，当前真实进程仍在运行；不得因观察超时重建测试批次。最终结果待核，不能称59文件已通过。
- 下一运行工位补充审计要求：高阶本地源码核查发现SQL Join返回扁平行，父1:N会重复根rowid，primaryKeyField仍为根业务键；JOIN_QUERY分支不返回QUERY分支的逐行签名权限。不能只补ChildTables后伪造可编辑DataView、合并权限或制造后端主键。无JoinFilter的层级Foreign支路还须实服核“子取回但未挂接”的反例。本地源码仅证合同风险，不证明部署服务已坏；原始实际接口与结果需分别核验。源码换源与注册名改名的SQL限定名（含ShortName独立于Name）仍须在后续完整工位处理。

- 最终扩大回归已结束：同范围59文件2017测试全部通过，--maxWorkers=2、原断言/15秒超时不变，409.36秒，原exec25449 exit0；没有未结束测试批次。长等待诊断时仅在最后一个自有测试worker激活临时loopback inspector，未连接调试器/暂停/改写脚本，随后批次正常完成且进程/端口均已消失；该过程不作为产品性能通过证据。首次并行超时及独立5项通过仍保留。
- 四个生产helper最终typecheck/lint通过，最终build:fe通过；ClassModel再正式生成、六对象目录概要指南及verify:class-model（4文件49测试）通过，page-thin通过。归一比较恢复44份等价编译噪声，仅保留真实.dts-manifest源hash；受改文件AI规则对比HEAD仅同一既有ModelRemoveReferences.validate四位置参数违例，没有新增违例；未放宽门禁。整仓430文件与全局门禁仍未证明通过。
- 完整卡下一步仍为：源替换按SQL实际限定名保留/迁移JoinFilter、子单字段Foreign与父注册名，补显式父子依赖读取；然后对ChildTables请求、扁平/嵌套结果身份及原权限回包建立正式公共承接并实服匹配/不匹配、LEFT/INNER、无JoinFilter层级对照。先核合同，不能凭前端拼主键/合并权限/拉全行伪造Join闭环；当前叶Join不冒充这些能力。实服存量UserInfo父注册名缺口继续保留不自动修正。当前提交是该完整卡的结构前置检查点，目标保持active。

- 53c5263ba推送后继续同卡换源迁移：原owner三条RED证明子Foreign/Join与父换源（空/固定ShortName）被统一拒绝；现补显式父子字段ID查询、独立JoinFilter SQL限定名变换及子单字段Foreign映射。Filter继续原注册Name合同；PId/JoinType保留，未变化不要求额外写权限。仍沿原expressionChanges→DataSet批次与回读/未知捕获，不增第二保存通道。
- 高阶工位发现目标SQL限定名碰撞与非SQL/跨库来源转换两处漏检；均补准确RED再修复。首次碰撞测试重预览清空映射，已重新显式映射后复现空诊断；非SQL首稿label不符会被旧守卫拒绝，已改成来源类型一致的JSON候选，准确证明缺Join转换诊断。受影响Join现检查原/新端点数据库表/视图、同非空DbId及独立有效限定名；无JoinFilter的Foreign层级仍不套SQL同库限制。
- 原换源/表达式两文件246测试通过，扩大原改名/删除/字段/关系/数组共7文件496测试通过；typecheck/受改lint通过，AI规则本次受改文件HEAD与当前均0违例。ClassModel正式再编译并查询六对象目录概要指南，43份已证明等价噪声恢复，保留实际nextModel输入合同及源hash。最终ClassModel验证/构建正在同一exec3867等待终态，不能提前称通过。证据2026-11-03-join-source-migration.json。
- 本轮实服写入0/执行0/新夹具0，原清理记录不重建。配置维护真实换源预览/取消/保存/独立回读/重开/精确清理仍待本卡后续；ChildTables与SQL返回身份/权限、Foreign层级实服消费仍未通过，整体active。
- 最终exec3867已真实exit0：ClassModel验证4文件49项通过、build:fe通过、page-thin通过；未放宽规则或断言。当前为换源元数据迁移本地验证检查点，后续先跑实服临时模型CRUD与清理，再核运行消费；不将496项本地测试冒充全架构或实服Join完成。

### 2026-11-03 原生换源实服烟测（implementing）
- 32c9877c4推送后进入真实服务。原生openLowcodeDataSpaceDesignSession入口17读0写预检通过，正式Base_DataModel/Field/DataSet来源同库；Node诊断宿主补真实相对URL基址，不改产品。受保护凭据仍存在，外层为EnterpriseName/TenantName/Credential封装；EnterpriseName登录返回企业不存在，按原已授权TenantName=NewApp的受保护admin测试身份登录成功，密码仅解密到内存且未输出/落盘。不是新建前端身份放行规则。
- 原目录8读0写预检后仅创建新标记SMOKE_DATA_CHAIN_JOIN_SOURCE_1793711957374，空间7741F82DD5609C786F5D1441B282B2C6；原DataSet确认2次写入，共空间1/模型2/字段7=10条，未执行流程或查询业务数据。模型5BA2D7CD561945B0E96F2AA6314F99FA（父）/77E9576ED889F1E9FDC6BED43118078D（子），精确字段ID见artifacts/data-chain-smoke/join-source-native-lifecycle-checkpoint.json。
- 初次独立回读断言误用loadModelFields复用视图：切换子模型后父DataView引用同步指向新字段，计数失真；原批次已返回成功且pending空。已修检查器为读取当下拷贝，只读16次确认原10条身份/归属/父引用/来源/别名，0重放/0新增。原owner保留进程35708；后续核验与换源进程35512。父来源预览/取消正在同一后续进程中；夹具仍在，不能写已清理或实服验收完成。
- 两次真实来源替换均已完成：父Base_DataModel→Base_DataModel_Field，原owner预览/取消后DB不变，单批保存同时迁移子JoinFilter右端物理前缀并独立重开；子Base_DataModel_Field→Base_DataModel，dataModelId→dataSetId，原字段ID82C88B0F6B09F9AE2CDCD9C539DAEB76、输出AsName=dataModelId及ShortName=smokeChild保留。后续owner128读2写，全部pending空，未重放。额外独立SPARK进程完整回读模型2/字段7/关系0，正式SQL原文和Foreign正确。
- 已经原模型删除入口先清子+4字段、再父+3字段、最后原目录无模型检查后删空间；清理owner104读3写，精确删除10身份。额外独立四表Base_DataSet/Model/Field/Relation回读总数均0。全生命周期创建2+换源2+清理3=7次数据库批次，流程执行0、业务数据改动0、文件写0，夹具checkpoint已标cleaned，禁止重建。原创建/换源owner已exit0，清理ownerfinish已发送，终态仍待进程核验。证据evidence/data-chain-smoke/2026-11-03-join-source-native-live.json。
- 高阶下一运行工位已复核：先通过原数据层/HTTP身份链做已有TableInput非空ChildTables只读协议探针，核一父两子重复根键、LEFT未命中、别名冲突与真实字段/行权限；再补显式子查询配置与明确只读结果投影，完整绑定/重复行保留/释放一起验收。禁止根rowid冒充结果唯一键、拼伪主键、表token冒充行权限、前端合并父子权限或借聚合标志绕开合同。Foreign层级独立验收。源码和本轮配置回读均不冒充部署Join执行通过；全架构目标保持active。本轮无浏览器UI验收，需在整页矩阵中保留该范围限制。
- 本轮三个原进程最终均真实exit0（创建35708、换源35512、清理19560）；清理finish后关闭stdin才释放readline句柄，没有终止未决批次。无未确认所有者、无保留夹具。verify:docs与diff --check通过；本轮仅新增实服证据和同一台账，无生产代码变化，不重复冒称新跑496测试。下一卡按上述协议探针继续，目标active。

### 2026-11-03 非空ChildTables运行协议探针（implementing）
- 上轮ebe3a54fa已推送且旧换源夹具为cleaned。本轮先沿原DataSpaceRequest/DataSpaceQueryTable做受控GetData只读探针，不在页面另拼请求、不改后端。现有8D元数据端点父独立1/子独立2行；非空子树先发现leaf.ChildTables=null，显式leaf[]后再发现正式JoinType空。各7读0写，实际响应分别留join-runtime-protocol-null-leaf.json/null-type.json；不能仅填ChildTables即称完成。
- 新运行夹具首次创建意图340088360783A41937F8CEBA0CE8FBA5被诊断认证白名单挡住refresh，实际数据库批次0；原保存包装为unconfirmed。沿原刷新协议取得真实新令牌后，独立查该精确ID总数0，确认为本地未派发/未应用，未重放原意图。已保留not-applied证据及原checkpoint，使用新唯一意图，不复用该ID。诊断白名单补允许原认证refresh，未扩大业务写端点。
- 当前新夹具SMOKE_DATA_CHAIN_JOIN_RUNTIME_1793713552776，空间645E7932F41EFEE6E8F96AFA74AA2DCF，模型2/字段7/空间1=10条，原目录+DataSet2批确认。正式LEFT/PId/JoinFilter和smokeParent/smokeChild双端别名。原DataSet再1批仅改子3字段AsName，独立读回childRowId/childName/childParentId，正式输出唯一；最初请求端Name别名不同触发实际400冲突，保留原响应，不误记为Join条件错误。
- 真实SQL连接已返回：一子1行，两子2行且根rowid重复；最终重复输出别名被实际服务400拒绝。原始Join行无lingma_sys_key/params；诊断Context缺省导致单行edit/add enabled，重复根键则操作/字段隐藏。这是既有上下文默认消费及身份冲突，不是部署行授权。此前中途曾据edit状态口头误判有行权限，已查原始响应并明确更正；实际签名存在性均false。当前ChildTables公共入口/只读投影/重复行绑定仍缺，不能以原Context默认可编辑当授权。
- 子Filter无匹配返回0；含常量的ON无匹配也返回0，尚不判原因。正在同一新夹具做纯字段与字段不匹配、正式LEFT与请求显式LEFT对照，区分类型传播及表达式消费。尚未清理，未执行工作流或修改业务来源行。所有临时ID与原owner见join-runtime-native-lifecycle-checkpoint.json，不能称清理完成。
- 最终只读对照已结束：显式子IsBusinessMain=0与请求显式LEFT均未改变无匹配0行；真实匹配1/2行，根键1:N重复、无行签名、冲突别名400均已取得完整脱敏请求/响应。高阶与本会话只读核到参考CrudServiceImpl递归子默认条件、ConditionUtils把子condition合入根WHERE；可解释LEFT的NULL子行被排除，但部署原因未证实，不能声称已定位到某个授权/租户/逻辑删除条件。未改后端或前端补造父行。
- 新运行夹具10条已原生顺序删除并独立四表确认全0，原未派发ID也仍0。新原owner创建2+删除3批，别名owner1批，共6次元数据数据库批次，业务来源修改0/文件写0/流程执行0/重放0；原owner108读5写，别名28读1写。所有相关原进程exit0；原not-applied认证拦截意图保留独立缺席证明。证据evidence/data-chain-smoke/2026-11-03-join-runtime-protocol-live.json，旧换源夹具保持cleaned，当前运行夹具亦cleaned。
- 本工位仅证明真实SQL协议和暴露差距，不代表运行组件闭环。下一步在原spark-data/DataView查询合同承接显式子查询与严格只读结果投影，保留重复根行、正式字段来源、原查询权限与释放；不能用伪主键、聚合标志或改全局缺失权限缺省掩盖问题。LEFT部署完整性继续登记服务缺口；INNER/Foreign/字段拒绝掩码/真实整页矩阵与全仓门禁仍未通过。目标active。
- 进程证据范围纠正：可持续跟踪的创建/别名/最终协议探针所有者均exit0；首次正式别名冲突探针30724完成结果文件后已查OS进程不存在，因诊断变量作用域未保留退出码，不把其终结冒称捕获到exit0。后续统一用持久actor启动器保留句柄。此限制不影响已有完整响应或独立清理证明。

### 2026-11-03 Join公共查询承接（implementing）
- 6b05e6ed1为当前已推基线，原运行夹具cleaned。本轮编译基线typecheck通过，正式ClassModel七根目录/概要/指南已查（DataView/DataTable/DataViewQuery/QueryParams/QueryContext/Resource/Table），生产源码尚未改。沿已批准整体卡继续，不另开总计划。
- 高阶只读设计确认三项必须成组完成：显式子计划、非实体结果身份、正式结果列。第一阶段先使DataSet/DataView及API Context承接真实一对多只读投影；resultKind显式join，reportedPrimaryKey保留来源rowid，resultPrimaryKey表示可写实体键并为空，显示/选择沿现有行引用；不是伪造后端无主键或借aggregateResult。来源DataTable主键/字段/兄弟视图保持原定义。
- 随结果原子接纳本视图columns及列索引，不能把子字段并入共享DataTable，也不能用queryColumns查询候选目录充当返回列。失败保留旧行与旧列，切回实体恢复原合同。之后同卡补DataView查询配置中显式children（正式modelName/fields/filter/children，场景继承根，不从关系自动展开）、递归过滤捕获/缓存与wire、正式模型/类型/同库/循环/别名检查，再经公开DataView与标准Table做实服。当前LEFT部署语义缺口继续保留，不补造父行。
- 第一阶段已实现：DataSpaceQueryContext显式区分join并保留reportedPrimaryKey，禁止其实体新增/保存；仅join默认缺签名可见只读，普通实体权限缺省不变。DataView原子承接结果columns和索引，拒绝未声明字段，复用现有无实体键的行引用选择；重置、失败回滚、切回实体及保存上下文替换均恢复正确列合同。未修改共享DataTable字段/主键、兄弟视图或持久配置。
- 准确RED覆盖Join身份/列缺失、reset残留列索引、未声明返回字段可见；新增14项数据层测试及2项标准RendererTable真实绑定消费测试。后两项首次即通过，未据此修改标准组件源码，不将其冒称RED修复。最终数据层60文件1553项、组件消费者14文件103项，共74文件1656项通过；该范围不是整仓全通过。
- 正式ClassModel重新编译，九根目录/概要/指南回查完成；verify:class-model四文件49项、根typecheck、受改四文件lint、build:fe、page-thin通过。生成归一比较只保留12份真实变更，恢复96份等价噪声。受改packages/tests规则与HEAD均无新违例。包级类型检查仍有spark-data51项、API9项既有错误；同编译器HEAD overlay对照新增0，不宣称包级检查通过。
- 本阶段实服读取0/写入0，无新夹具、无新浏览器验收；前序夹具保持cleaned。公开DataView查询配置children、递归请求/缓存捕获、正式模型解析与结果列组装尚未接通，直接runtime.query亦尚未按Join指定新上下文；当前只证明承接基础，不能宣称Join整体通过。下一步继续同卡完成公开输入至请求和标准消费链，再做真实回读；LEFT服务差距、Foreign及整页矩阵继续开放，完整目标active。
- 32fee1bc5已推送且基线干净。本轮继续同卡，复用executing-plans/TDD；公开配置新增DataViewQueryChild（正式modelName/非空唯一fields/过滤树/children），DataViewQuery.parse/capture及ViewMetadata.queryConfig统一承接，序列化重开保持。仅显式Join可声明children；不允许场景覆盖、子分页、同层重名或祖先循环，原生关系不自动展开。Ruling: 子计划最大64层，空叶children允许；用于拒绝无界递归，确需更深计划须明确扩展与验证，不静默截断。
- 两项有效行为RED先证明合法子计划被旧解析器拒绝及根/子字段验证混淆；负例原先已被未知属性拒绝，仅错误路径不符，不把这些重复算作独立缺陷。新增边界RED又证明稀疏子/字段数组空洞被保留、64层带空叶误拒绝，已修正。最终两个配置文件53项通过，含16项新子计划测试。子字段正式存在性仍由下游所属模型解析负责，不能拿根字段目录误判。
- 公共DataSpaceQueryResource现在在创建上下文时按实际outputType=Join标记只读，直接runtime查询无需等bindFormalModel；0/1/2行新增三项先RED再通过，保留reportedPrimaryKey及所有行，实体键为空且签名/allowAdd均不能开放保存。普通Table及其他输出原行为保持。回归旧三处Join根键/可编辑断言更新为来源键保留、无实体身份/隐藏编辑；两处Join聚合拒写断言更新为更明确的SPARK_JOIN_RESULT_READONLY，未删除任何拒写检查。
- 数据层扩展回归61文件1570项全部通过（边界追加前）；追加两项边界后配置范围53项通过、受改lint通过。根typecheck通过，包级HEAD overlay同编译器对照仍spark-data51/51、API9/9，新增0，旧错误未清零。正式ClassModel最终编译完成，十根目录/概要/指南含DataViewQueryChild回查；49项ClassModel检查、build:fe、page-thin通过，受改规则HEAD/current均空。按语义归一恢复98份等价生成噪声，保留5份实际变化；证据2026-11-03-join-children-guides.json。
- 本轮实服读写0、临时夹具0、无浏览器实服验收；旧夹具保持cleaned。公开children当前尚未通过API capture白名单，因此携带该配置的真实查询会在派发前明确拒绝，尚未支持非空ChildTables；不能把配置可重开或只读分类称为子连接完成。下一工位仍按已有高阶方案从本实例绑定的正式DataTable解析子模型、检查SQL来源/同库/PId/字段/别名，补递归过滤捕获/缓存/wire与正式结果列，再走公开DataView/标准Table和实服。全架构目标active，LEFT部署语义缺口及Foreign/全局门禁仍开放。
- af5b69b51已推送且本轮起点干净。本轮完成同卡公开接线：children进入DataView捕获白名单，子过滤沿根queryContext绑定GetInputParam并捕获为JSON，递归转原SPARK过滤封包及ChildTables，子IsBusinessMain=0、leaf[]，不从原生关系自动展开。DataSpaceQueryJoin从本实例DataSet.tables的正式modelBinding和原runtime绑定解析注册名，不按内部表键或物理名猜测；校验SQL同DbId、直接父PId、正式非空JoinType/JoinFilter、根/祖先循环、全图有效SQL限定名及输出名唯一。
- 最终正式投影生成本视图结果列，仅保留规范name/type/label，不复制来源编辑规则、optionsView或计算函数，不修改共享DataTable。Join不自动补根主键；报回来源键仍保留，可写实体键为空。Context裁剪未声明返回字段并拒绝其readFieldAccess，原行隐藏/脱敏仍由原权限对象消费，签名不开放Join写入。全树正式模型/表实例/绑定/列定义快照在派发、逐页、缓存命中和结果上下文读取时核验；内部投影不进入GetData线协议。
- 业务边界：显式非空子Join的全图分组/聚合目前派发前SPARK_JOIN_AGGREGATE明确拒绝；根原请求聚合、子模型正式Group/GetGroupData均核，普通常量不算聚合。原无子树叶Join聚合保持；这是开放能力，不把拒绝误称全功能完成。原低层runtime.query仍按其模型字段请求合同消费children，正式DataView路径额外执行本实例模型图校验；层级Foreign不套flatJoin结果。
- 高阶提交前只读复核发现Important：projection.owner=DataSet但守卫捕获具体view，两个命名view同参数并发时共享首view Context，释放首view误伤另一view。新增准确RED后改owner为具体view实例，页面结果缓存释放归属仍为DataSet；并发视图回归通过，高阶未发现其他确定Important/Critical。此前上下文裁剪遗漏也有有效RED；测试初版误用GetInputData/Value而非GetInputParam/ValueFun、数组缺items夹具、直接executeQuery漏传查询配置、table.getView缺default等均已按原API纠正，不把这些夹具错误当产品断链，曾临时无操作的Group参数项已删除并改为实际字段Group负例。
- 验证范围：成组大回归76文件1689项通过（owner修复前）；owner修复后API runtime+标准Table/DataView消费者25文件637项通过；最终公开链16项再独立通过，含三级子计划、根不选key而子选rowid、连续刷新不把子列送根、缓存过滤参数变化、子表移除/迟到响应/旧Context失效、隐藏掩码及签名拒写、双命名view并发独立。根typecheck、全部runtime lint通过；包级同编译器HEAD overlay最终51/51与9/9，新增0，旧类型错误未清零。原AI规则仅同一refreshSavedPermissions五位置参数既有违例、无新增；未改门禁。build:fe/page-thin/verify:docs通过。正式ClassModel重新编译及八根目录/概要/指南查询完成，49项检查初轮通过；发现13项新成员说明缺口后已补JSDoc并再次正式生成，最后指南/49项核验进程82814仍待终态，不重启。
- 主合同DATAFLOW_ARCHITECTURE.md同步纠正原仅leaf[]描述。本轮实服读0/写0、无新夹具、无浏览器实服验收；前序夹具保持cleaned。下一步沿公开DataView和标准Table做新唯一临时SQL模型夹具的真实1:N/过滤/分页/列绑定回读及清理，不重建旧ID；LEFT无匹配部署语义、显式子Join聚合、Foreign、全页及全仓门禁继续开放。完整目标active。
- 最终终态：原82814进程exit0，最后49项ClassModel检查与八根指南回查通过；新语义缺口0（既有gapCount3637保持），最终16项公开链、runtime lint及包级类型对照均已完成。无未结束验证批次。证据evidence/data-chain-smoke/2026-11-03-join-public-chain.json；本工位仅证明配置至公开请求/结果消费的响应夹具闭环，实服工位继续下一步。
- 新实服工位进行中（e8e11c6d6已推）：17读0写重新核来源目录，原会话刷新exit0。唯一夹具SMOKE_DATA_CHAIN_JOIN_PUBLIC_1793721376198，空间39884246908CD17CCC85A3F65B33A8D8，父5BA327B2AA676CE9558023A6E2969DEA、子D648EB860E705E71C308B67D2E1B9F5B；7字段精确ID见artifacts/data-chain-smoke/join-public-native-lifecycle-checkpoint.json。原目录+DataSet共2批保存，42读，独立回读确认seed-confirmed、pending空。原owner PID35156持续存活，尚未清理，不可重建或重放；公开DataView只读验收进程已启动，浏览器复用原已授权Tab7，尚未记录本轮UI通过。
- 2026-11-04 工具运行时切换：原Node RAM/进程句柄及浏览器控制工具失效，OS已证原创建owner35156不存在；原创建两批均seed-confirmed且pending空，未重放。公开实服进程32976此前已exit0并保存14读0写、8组通过证据。浏览器实际已验证两行、第二子行独立当前行、仅Name过滤、第一页，总9读0写并保存2026-11-04-join-public-browser-page1.jpg；浏览器第二页/实体切回未完成，不冒称通过。5273前端代理已单独恢复，后端未启动或修改。首次恢复清理owner31404因控制句柄作用域丢失，已核其checkpoint starting/0读0写/pending空后停止，保留原空白检查点；使用新的recovery-cleanup检查点和持久顶层句柄重新预检，不重建夹具。认证错误对象曾意外输出请求载荷，已清内存原始输出并改仅输出脱敏状态码，不落盘凭据。

### 2026-11-04 公开Join实服与标准组件验收（匹配路径已核、整卡继续）
- e8e11c6d6为本轮源码基线，未改生产代码。新来源预检17读0写；本次唯一临时空间39884246908CD17CCC85A3F65B33A8D8、父5BA327B2AA676CE9558023A6E2969DEA、子D648EB860E705E71C308B67D2E1B9F5B及7字段，首次保存即含子输出别名。创建owner42读2批保存后独立核定10条；无业务来源数据写入、无文件配置保存、无流程执行。
- 正式readModelBatch/readSpaceDefinition/readRelations→原LowcodeDataSpaceAssembler→公开DataView→原GetData链完成8组实际观测（14读0写）：1:N两行且父键重复、总数2的两页各1行且子键不同、子Name过滤1行、子过滤不匹配0、窄投影仅Name/childName且不补根键、实体切回1行和rowid身份恢复、再次Join恢复两行及5列，兄弟视图及共享模型列未变。子过滤无命中0只作为部署过滤行为观测，不单独证明LEFT错误；此前纯ON不匹配0的独立探针仍是LEFT语义缺口，未以当前匹配通过将其关闭。
- Browser原已授权Tab7真实标准RendererTable完整键绑定当前空间+父正式Name+default，内部表键为InternalParent；已见两条重复父键行，第二子行current= rowid且实体键undefined，筛选仅Name返回1行，第一页显示1/total2。观察到该截图时9读0写，原始JPEG已保存并视觉核对；浏览器第二页与实体切回被工具切换中断，不计通过。诊断页原在新tab无sessionStorage，按原宿主合同改在原授权tab验证；初始化失败的诊断页未派发请求，不是产品断链。此RAM ScenarioViewConfig用例不证明设计器子计划编辑与pagedata保存重开已验收。
- 精确清理已完成：独立恢复owner104读、依次3批删子+4字段、父+3字段、目录空间；原预检核2模型/7字段/关系0及目录精确身份，全部pending空。额外独立进程17700四读0写核Base_DataSet/Model/Field/Relation总数及返回行均0。恢复清理owner13772与独立核空17700均真实exit0；原创建owner在工具切换后OS缺失，未捕获退出码，不能冒称exit0。原空白清理owner31404仅starting/0读0写后受控停止，保留证据，不是重放删除。创建2+清理3共5次元数据数据库批次，无未知写入、无重放，原生命周期checkpoint已按独立证明标cleaned，禁止重建旧ID。
- 同一主合同已更新实服范围；证据evidence/data-chain-smoke/2026-11-04-join-public-live.json及2026-11-04-join-public-browser-page1.jpg。仅文档/证据变更，未重复冒称新跑源码测试；verify:docs与diff检查继续最终核验。前端5273在工具切换后已恢复运行，后端未启动/修改，当前无未结束验证批次。
- 高阶下一工位只读结论：冻结参考edge-panel在JoinFilter空时会清Foreign/PId，不能当作目标业务规则；本地JavaForeign独立查询后可能被matchesJoinCondition(null)排除，尚无部署证明。Navigation按注册模型名挂子数组，HierarchyData混入Items且无模型标签，不能按行键/字段形状猜归属；响应无Count须保留未报告，不以当前列表长度补总数。嵌套子QUERY可能有各自行凭据，当前Context仅清顶层；先做实服协议正反例，再按模型路径由原owner提供只读子结果，不能前端重连后宣称服务通过、不能借static-data数组适配丢身份。保留多父/双子、空子、过滤、别名、分页及权限完整范围，与flatJoin分别验收。
- 全目标保持active：Foreign实服装配、显式子Join聚合、LEFT纯ON缺口、设计器子计划及持久重开、剩余Browser/整页矩阵与全仓门禁继续开放。本轮实服匹配路径和夹具核空不是全架构完成。

### 2026-11-04 Foreign层级运行协议工位（implementing）
- 19c376022已推、起点干净，上轮Join夹具cleaned。本轮按高阶卡先核部署协议，不预先开放生产嵌套子树。已直接读取固定1147b00ee的resource-api.tableFromPlan及edge-panel：前者递归显式Foreign/JoinFilter/children，后者空JoinFilter会清Foreign/PId，不能照搬为目标规则。本地Java仅供解释：Foreign独立查子IN父键后processTableData仍调用matchesJoinCondition(null)，null最终false；尚不当作部署事实。
- 新来源预检17读0写。新夹具SMOKE_DATA_CHAIN_FOREIGN_1793722850830，空间1613D8192D8CADB28938EB3391F1B7BB，父00E3632ED3AE7B1210F56F580D20E785、子3CB56F796DB31E1D8B9CCCD91D3F3461及7字段，精确清单位于artifacts/data-chain-smoke/foreign-native-lifecycle-checkpoint.json。原目录+DataSet两批保存、42读后独立seed-confirmed/pending空；Foreign=dataModelId、PId=父注册Name、JoinFilter为空、主外键尚无别名。原owner21888存活，尚未清理，不可重建/重放。只读探针沿原DataSpaceRequest/Table显式诊断ChildTables，不将诊断子类当作生产DataView闭环。
- 用本次两条模型记录作两个父行、七字段记录作所属子行，源业务数据零改动；将分别核独立查询、Navigation/HierarchyData的全/部分/单父/空过滤、无分页和显式两页、Count与子凭据存在性。原响应递归脱敏，不向页面暴露嵌套原凭据；源码中的null装配疑点须由实际响应判定。
- Foreign-only诊断原进程16540已exit0，17读0写：独立父2/子7（3+4），Navigation与HierarchyData的全/部分/单父及两页均保留正确根行但未挂任何子集合；无子过滤对照根2/子0；原响应未报Count，当前公共分页叶查询两模式均准确拒绝缺总数。仅证明本部署该路径丢子集合，内部子查询是否实际读到及部署根因尚未证实。本地null匹配可解释但不代替部署因果证明。为排除诊断封包整体有误，新增单变量正式对照：仅临时子模型JoinFilter写合法smokeChild.dataModelId=smokeParent.rowid，经原metadata DataSet保存/独立回读；未知结果不重放，控制owner见foreign-joinfilter-control.json，当前尚未清理。
- 单变量正向对照已完成：控制owner4452仅改临时子模型JoinFilter，24读1批、原SPARK data保存及独立回读confirmed；对照探针29636已exit0，17读0写，同一Navigation/HierarchyData全/部分/单父/空过滤及两页全部正确挂3+4、2+2或单父1子等集合，归属一致；Navigation注册Name属性、Hierarchy Items，实际父子各自行凭据均存在，原响应递归脱敏。此对照排除诊断封包整体不成立，将部署差距收敛为空JoinFilter Foreign路径；本地null匹配解释仍非部署根因证明。根Count依然未报告，snapshot.total只为当前返回行数，不能作正式总数。两模式公共分页拒绝保留。原creator21888已收到唯一cleanup意图，按子/父/空间顺序执行；控制ownerfinish已发送，无重放，当前清理终态待核。
- 最终清理：原creator沿原getModelRemove先子+4字段、再父+3字段、最后目录删空间，累计108读5批（创建2+删除3），pending空/cleanup-confirmed/lifecycle cleaned。控制owner另24读1批；全生命周期元数据数据库共6批，源业务数据写0、文件配置写0、流程执行0、重放0。独立27568进程四读0写核Base_DataSet/Model/Field/Relation总数与返回均0。来源预检19220、creator21888、Foreign探针16540、控制4452、对照29636、核空27568全部真实exit0，无未结束验证批次。旧Foreign夹具已cleaned，禁止重建旧ID；无需先恢复即将删除的临时JoinFilter。
- 主合同已区分Foreign-only部署缺口和JoinFilter正向嵌套。证据evidence/data-chain-smoke/2026-11-04-foreign-runtime-protocol-live.json保存原封包及递归脱敏响应，私有成员仅保留[present]，已核无原始凭据。每组17读0写；原始Count缺失不能被snapshot.total的返回行数掩盖。本轮无生产代码变更、无Browser或新源码测试通过声明。
- 高阶提交前复核与下一连续工位：当前applyResult深克隆嵌套值，Context构造只剔顶层系统凭据；逻辑视图/接口返回带Count的嵌套授权行，或低层无分页查询，可走到公开rows。此为源码可达性，尚未观测某个既有正式逻辑视图实际泄露。先在公共Context发布前明确拒收尚无路径owner的后代系统权限成员，错误仅带路径、不带凭据/业务值，覆盖直接runtime、逻辑视图装配、DataView失败保留旧结果、失败不缓存；普通JSON保持，不递归删凭据后冒充已消费子h/m。随后同卡由原查询owner按正式模型路径提供只读子结果并绑定同DataSet命名视图，父子分别消费读取状态，切父/刷新/关闭/换应用同步失效，标准父子Table验收。Navigation多子模型路径与字段冲突、Hierarchy单子及混合子模型判别缺口、Count与有界无分页分别保留；守卫通过不等于完整嵌套卡完成。
- 全目标active。Foreign空条件、LEFT纯ON、显式子Join聚合、设计器子计划与pagedata重开、剩余Browser/全页矩阵和全仓门禁均未关闭。当前进展是部署断链和可用对照已获证据，继续前端发布边界修复，不修改后端、不用前端重连伪造Foreign输出。

### 2026-11-04 公共查询发布边界检查点

- 已实施Context公共发布守卫：正式投影裁剪后检查后代系统授权成员，包含null/空值也拒收；错误仅含JSON路径。普通JSON、普通token/params业务键和字符串保持原样，不递归删凭据后冒充独立子权限。无后端修改、无新临时记录。
- TDD初始12例中11失败；实现后修正测试本身的DataView行与快照表示差异（框架_pk），同时明确失败后的readSnapshot应拒绝过期读取；未修改DataView生产代码。最终13例覆盖直接runtime四输出、正式逻辑视图绑定、失败保留旧行/选择、失败不缓存、成功重查和正式投影排除。
- 相关范围77文件1704测试通过；根类型检查、受改源文件及测试lint通过。包级历史诊断spark-data 51/51、API 9/9，无新增，不宣称全仓类型通过。规则基线HEAD/current均空。正式ClassModel生成完成，49项校验通过；build:fe、verify:page-thin通过。仅恢复已规范比较证明等价的generatedAt、内部编译编号和无序集合噪声，保留本次真实派生差异。
- 实服进程15044实际exit0，原runtime普通正式元数据查询1读0写，Count已报告、根私有成员未公开、字段读取可见；无新增夹具。嵌套拒收由受控响应测试验证，本轮未新增实服嵌套或浏览器验收。证据2026-11-04-nested-result-boundary.json及同名前缀guides.json。高阶提交前复核未发现新的确定重要问题。
- 下一连续工位已高阶核对：现有allPages仍要求Count、isPaginated不是无分页合同；须显式设计有界无分页并保留countReported未知语义。随后原查询owner沿声明路径拆出每层独立只读Context，以DataView内部原行引用定位命名子视图，处理父切换/刷新/失效/销毁，不能页面缓存或按主键猜归属；Hierarchy混合模型缺判别仍开放。此为待实现建议，不是已实现事实。
- 全目标继续active；Foreign空条件服务缺口、LEFT纯ON、完整嵌套消费、子Join聚合、设计器子计划/pagedata重开、剩余整页烟测和全仓门禁均未关闭。

### 2026-11-04 嵌套消费前置：显式无分页（实施中）

- 延续同一嵌套工位，不另起总计划。前一工位已提交推送20e07db2a；本轮新增queryConfig.pagination=paged/none，none不补页参数，明确拒绝页码/页大小及allPages冲突，公共SPARK查询按maxRows拒超限，DataView及readSnapshot保留countReported=false，不以返回长度冒充正式总数。
- 已完成受控RED→GREEN：配置与持久往返、原分页偏好保留、低层wire无PageParam/冲突零派发/预算、正式视图未知Count、完整选项独立查询。高阶复核发现并修复save未知结果核验、新增权限回读和完整选项继承none后强制分页的冲突：独立辅助读取明确paged，原业务视图none不变。未知回执不重放及带别名新增权限回读纳入paged/none组合。
- 通用HTTP owner尚未声明无分页及预算合同：明确派发前返回DATA_VIEW_UNPAGED_UNSUPPORTED，不透传前端pagination标志；此来源能力仍是开放项，不宣称所有来源都支持none。数组/文件沿公共isPaginated消费。
- 当前相关回归77文件1711测试通过，包独立runtime-api 139测试通过。根typecheck正式脚本已exit0；直接无参数vue-tsc曾报既有未使用声明，不能混同正式门禁。首次lint命令参数被壳层合并导致未执行，已改显式文件列表；后修复低层枚举校验的lint诊断，最终lint待记录。ClassModel刷新及49校验、build/page-thin已有通过，源文件最后调整后再次刷新已exit0，最终产物核验待收口。
- 实服：发现5273前端代理未运行，已仅恢复前端dev server，受保护凭据登录成功；内存工具状态丢失、探针脚本const声明错误及观察超时导致前两次没有可采信完成证据，均已核原node进程不存在，无写入授权请求。修正只读脚本后改用可持续exec进程91513执行，不因观察超时重放。当前实服对照尚待终态，不记通过。
- 后续仍须原owner拆分层级结果、独立只读子Context、精确父行引用绑定及生命周期、标准组件与实服嵌套验收。全目标active，Foreign/LEFT等服务缺口及整页矩阵保留。

- 实服终态更正：exec91513已真实exit0，修正脚本经原runtime完成同一正式模型分页/无分页对照2读0写、0新夹具，分页请求带PageParam，无分页不带；两者实际Count均报告，未验证实服缺Count或嵌套owner。先前内存工具探针无artifact且OS进程已缺失，不采信其exit或请求数；未重放写入。前端dev server由exec94527持续托管，未动后端。
- 最后补充已报Count与返回行数不符的无分页拒收，109项协议测试通过；正式根typecheck及受改文件lint已exit0，包级HEAD/current诊断51/51与9/9、无新增。最终整范围回归及最后编译派生产物检查继续执行，待终态后记录。

- 本段最终收口：最后源码相关77文件1712测试通过，独立runtime-api139通过；ClassModel正式再次生成后查询目录/概要/指南，49校验通过，build:fe与page-thin通过。根正式typecheck、受改文件lint通过；规则基线有同一既存refreshSavedPermissions五位置参数告警（HEAD/current各1），无新增，不宣称全仓规则全绿。ClassModel等价归一比较后恢复102份无语义噪声，保留7份真实公开合同/派生位置变更，semantic-gaps差异仅原诊断行号移动。
- 证据evidence/data-chain-smoke/2026-11-04-unpaged-query.json与guides.json；实服2读0写0新夹具，已无待清理记录。高阶最终静态复核无新确定Important/Critical，未独立执行服务或测试。此段为嵌套完整消费的前置能力，后续原owner拆分、子视图绑定/生命周期和整卡实服仍开放；全目标继续active。

### 2026-11-04 正式层级结果owner（实施中）

- 延续原嵌套工位：在正式DataView配置开放Navigation/HierarchyData显式子计划，SQL模型图解析器由原Join改名合并为DataSpaceQueryGraph，扁平结果全图唯一列与分层结果逐模型列分开；原非显式Navigation/Hierarchy叶封包保持原样。正式元数据字段核对为ForeignKeyFields，不能用协议Foreign冒充正式记录字段；SQL数据库身份核实际DbId，不能使用含PId回退的通用sourceId证明。
- 新DataSpaceQueryNested由原Resource/projection内部调用，发布前沿声明集合拆出每层原行凭据并创建独立navigation/hierarchy只读Context，父公开行不携带声明子集合，未知授权对象仍拒收，不递归删权限后冒充消费。WeakMap按原公开父行引用索引，DataView.readChildResult用既有#queryOriginalRows定位当前行，重复业务键不能串父；空父返回所属声明模型空只读结果。Count未知保留。
- Navigation按正式子模型注册名，多子模型各自路径；Hierarchy单子模型Items可唯一判定，多模型混合派发前拒绝。路径/字段冲突、非法形状、64层显式子计划、10000模型节点、50000结果Context及总后代maxRows有界拒收，不截断。SQL层级来源按每个模型独立DbId核对，扁平Join才要求同库/全图限定名唯一；跨库与Foreign空JoinFilter服务消费仍未通过实证。
- TDD及高阶复核发现并修正：深层scope重复祖先链曾指数增长，guard计数RED→GREEN后只调用一次根守卫；Foreign正式字段错名正反例RED→GREEN；缺DbId误用PId回退正反例RED→GREEN；父queryContext改变后读取子结果需比对#queryResultRefreshIdentity，重复父键/查询失效/销毁测试已通过。上一无分页检查点最后改错误文案后未重跑独立runtime-api，当前检出2条SelfRef文案断言失败，已恢复原SelfRef文案并139项通过，不把该问题归为服务失败。
- 已有相关回归78文件1731通过（后续新增边界仍待最终扩大回归）；独立runtime-api139通过；正式root typecheck与改动lint已通过一轮。包基线新增2条仅新测试夹具类型诊断已修，最后基线待核。ClassModel最后源码调整后需再次正式刷新并验证，不将先前生成当最新。
- 实服只读exec32370/原进程7580真实exit0：4读0写0新夹具，原正式metadata分页、无分页、Navigation叶、Hierarchy叶均1行；两种层级叶实际countReported=false、entityKey为空、只读kind正确。仅叶查询，不代表正式子模型图、具名子DataView或Browser验收，证据待写nested-owner.json。
- 尚未实现parentResult具名子DataView绑定、父切换/刷新自动更新及应用/失败/迟到结果的整条失效接线；当前仅原Context失效/根实例销毁的后代失效及DataView当前查询身份核验。不可把原owner解析测试当成全卡完成。下段须补正式绑定和生命周期，再用新临时元数据夹具实服嵌套+标准Table验证并清理；禁止重建已清理旧ID。
- 全架构目标active，既有Foreign空条件/LEFT纯ON服务缺口、Join聚合、设计器子计划/pagedata重开及剩余完整页面矩阵保留。未改后端，未新增角色/权限逻辑，未新建正式业务记录。

- 下一连续工位高阶只读设计已回收，接在同一卡执行：queryConfig.parentResult只引用完整父视图键及直接childModelName，目标保持自身正式modelBinding并显式none；同DataSet、唯一父/子模型、无循环，拒绝子自己的远程过滤/排序/树/聚合/children/allPages，不能静默忽略调用参数。runtime原executor先分派该来源，沿父readChildResult返回原只读Context，不进第二次HTTP或新保存owner。
- 生命周期须按公共链完成：DataView只捕获父view/结果/当前行/子Context的引用及核验函数，不复制业务行/权限；接纳前、异步验收后、读取时复核。沿CascadeDelegate现有setup/teardown与generation释放扩展专门分支，比较引用而非结构相等，不伪造filterBindings。父切换/开始刷新/失败/同键新响应即时使子旧结果不可消费；空父采用原owner空结果，autoQuery=false等待显式刷新，父Failed不自动重试HTTP。子消费者失效不能invalidate共享Context而误伤兄弟。
- 同步补公共释放事件（父在removeAllListeners前明确不可再查询）及parentResult配置变化重挂订阅；依赖环需涵盖原查询依赖。子refresh只重读当前父派生结果，不触发原executor全局清父HTTP缓存。验证延迟接纳、共享兄弟释放、父/子销毁、应用scope、跨空间/错误模型/冲突参数0派发及新增修改删除保存0写。
- 实服验收工位使用全新唯一临时空间、父模型及两个不同注册子模型（可同物理表，明确JoinFilter），原DataSet创建与独立回读；3个标准Table绑定父及两个具名子视图，核父切换、子选择、空集合、过滤刷新、失败恢复、关闭重开/应用切换与释放；单子Hierarchy沿同链验证，最后精确清理全部临时记录。Foreign空条件和混合Hierarchy判别继续单列，不用假数据显示通过。此段仅待执行设计，不是已实现能力或实服证据。

- 本段最终证据：相关78文件1736测试通过；原runtime-api独立139通过；最后规则形状守卫调整39项针对性测试通过，之后仅补类型别名JSDoc。正式root typecheck及所有受改源/测试lint通过；包级HEAD/current51/51与9/9，无新增；规则HEAD/current同一既存位置参数告警各1，无新增。正式ClassModel最终重新编译后7根目录/概要/指南已查询，49项校验、build:fe与page-thin通过。semantic-gaps 3637→3636、无新增，补齐移动模型别名JSDoc；规范比较恢复105份等价派生噪声，保留15份真实修改以及正式新增/删除产物，不手改生成合同。
- 高阶复核提出的指数scope、层级误用flatJoin命名空间、ForeignKeyFields错名及DbId/PId回退均已用针对性RED→GREEN修正。最后源码由本会话结合回归核对；不将高阶静态意见当作其独立执行测试或实服证据。实服leaf证据4读0写0新夹具，无清理遗留；完整子模型树和具名子视图Browser尚未验收。证据evidence/data-chain-smoke/2026-11-04-nested-owner.json及guides.json。全目标active，继续上列parentResult工位，不将本次owner检查点当整卡完成。

### 2026-11-04 parentResult具名子视图（实施中）

- 延续8cecbdf72之后的同一卡。新增queryConfig.parentResult完整父键+直接childModelName，显式none；同DataSet/正式目标模型/无环，禁止子独立过滤、排序、输入、投影改写、查询级联与聚合等被忽略输入。原Runtime executor在派发前核模型及默认投影，沿公共DataViewParentResult等待父原查询，再读取原child Context，不发第二次HTTP。Generic owner缺parentResults能力在派发前拒绝。
- DataView.captureChildResult捕获原父请求代次/currentRow/rootContext，派发返回后和异步validate后核原capture；每次消费已接纳结果沿#parentResultGuard核验。CascadeDelegate独立按引用/代次订阅，不用结构相等代替父身份；父切换/开始查询/失败/释放清旧子rows与selection，manual等待显式刷新，auto沿原requestData/requestRefresh合并最新读取。子refresh/destroy不清父HTTP缓存，不invalidate共享child Context。disposing事件在移除监听前发出，_isDisposing阻止新查询/写入但保留内部销毁getter清理能力。
- 高阶复核2项Important已RED→GREEN：加载中父切换曾被busy空行分支吞掉，现保留一次最新源的延期刷新；无效配置曾留下半提交并拆旧订阅，现候选完整校验后再提交，失败保留原配置及订阅。createQueryView首次绑定前不reset请求代次，避免误判owner改绑。另明确阻止context/投影/查询级联静默忽略，投影配置按结构比较但父行身份仍按引用。
- 针对测试已44项通过，覆盖初次依赖/直接父在途/重复父键/空父/手动/自动晚到/失败不重试父HTTP/兄弟释放/缓存/错误配置原样保持/跨空间/环/独立h-m与写入口拒绝。扩大回归已有78文件1753通过，独立runtime139通过（后续预检调整尚待最终回归）；root typecheck、改动lint及包HEAD/current51/51、9/9已通过一轮，规则同一旧告警各1无新增，最终编译和检查尚待收口。
- 实服准备：parent-result-native-preflight-run原进程21544/exec66080已真实exit0，原source reader/catalog 17读0写，三个来源唯一且可准备。新parent-result-native-lifecycle-checkpoint.json尚不存在，准备使用全新唯一marker/ID，原DataSet创建并精确清理，不重建已清理旧ID；当前尚无新临时记录写入。后续拟3个模型及11字段+1空间共15条元数据，2个不同注册子模型可读同物理表，Navigation验证多路径，Hierarchy仍单子。只修改自有临时元数据，不改源业务行/后端/授权/流程，不领码；未知写入结果只核验不重放。
- 全目标active。本段尚未实服父子图或标准Table Browser验收，未提交本段代码；其他历史开放项保持。

- 实服过程如实收敛：首夹具marker SMOKE_DATA_CHAIN_PARENT_RESULT_1793735850980（父注册名51字符）在第二行PId保存时报500超长，exec37905退出1且原creator OS进程已不存在；未重放写入。独立33812/exec49061四读确认仅空间2182108E1F6493602C3CA2BE045CCF70存在，3模型/11字段/关系均0；27436/exec69291经原catalog DataSet仅删该空空间，15读1批，四表回读均0，pending=false/cleaned/exit0。该失败批次以独立结果核验关闭，原失败checkpoint保留历史pending，不伪改为成功；不据此猜后端列精确上限或修改后端。
- 新夹具SMOKE_DCPR_1793736127735使用短注册名，空间1F49F13969BD165B93B527C8FA5BC799，原creator31828/exec94999创建3模型+11字段+空间共15条，44读2批独立确认。首只读探针19108语法错误退出1、无验收证据；修脚本后20616实读6次但原生装配scope误拒（未通过），由DataSet.fromJson重开RED确认DataTable.setDataSet先于tables注册，已改为结构就绪统一重挂订阅，26868同一夹具再读9次0写confirmed、10项观测。2注册子模型同物理来源，各父3/4条完整字段与1条Name字段，父切换/空父/子刷新不新发HTTP，父计划改过滤仅增1读；单子Hierarchy成功，Count未知/只读键均保留。不以9读覆盖此前失败6读，未重建/重放任何旧记录。
- 浏览器IAB tab1经原登录表单复用受保护授权账号，再经真实AppWorks URL进入既有导航身份。诊断页消费同一PageRuntime/DataSet，3个标准RendererTable绑定完整键；实际点击第二父行得到4+1、子当前行独立、清空得0+0（读数仍7）、恢复首行3+1、刷新父时旧子行先清空且增1读、完成恢复3+1、重开新实例再次7读。两文档8+7读0写，截图与DOM摘要保存evidence/data-chain-smoke/2026-11-04-parent-result-browser.png/json；配置来自诊断模块RAM，不是pagedata已保存重开，未称整页或四文件验收。
- 浏览器关闭后原creator按other/child/parent/space原删除owner清理，累计135读6批（创建2+删除4）、pending空、cleaned，真实exit0；22076/exec63754独立4读0写核Base_DataSet/Model/Field/Relation总数和返回均0，exit0。首失败空间与成功15条均无遗留，不重建这些ID。无源业务数据写、无流程执行/领码、无文件配置写、无后端或授权变更。
- 最后补目标输入元数据守卫：等待validate期间或接纳后目标投影/过滤变化也拒收，不能只检查父引用；47项针对测试通过，相关78文件1759通过，root typecheck与改动lint通过，包诊断51/51、9/9无新增，规则既存位置参数各1无新增。真实9读/Browser验证先于此最后拒收守卫，末段仅受控响应和回归验证，没有为重测重建夹具；ClassModel刷新/最终门禁进行中。
- 开放项须继续：parentResult独立子过滤/排序本段明确不支持（应改父计划），但RendererTable仍给子表显示排序入口；源码确认会调用setSort，当前未点击该未适配入口，不将组件完整行为计为通过。下一步沿标准组件能力消除此误导入口并验收；另需原pagedata设计保存/重开、真实失败/应用切换/多级及更多权限矩阵。PId字段对合法长注册名的容量/校验合同仍待核，不凭短夹具成功关闭。全目标active，Foreign/LEFT/聚合与全页矩阵旧项保留。

- 本段检查点：正式ClassModel刷新及指南查询完成，ClassModel 4文件49测试通过，build:fe与verify:page-thin通过；相关回归78文件1759测试、目标47测试及runtime独立139测试如上。生成器输出按语义等价比较恢复无关时间戳/编译符号漂移，保留真实公共合同变更。主架构说明已纠正parentResult未实现的过期文字，正式证据汇总evidence/data-chain-smoke/2026-11-04-parent-result.json，浏览器证据及截图同目录。准备提交推送本段；全目标仍active，下一段先消除标准子Table排序入口与实际支持能力不一致。

### 2026-11-04 parentResult标准查询交互收敛（实施中）
- 高阶模型只读复核给出最小一致边界：spark-data公开独立排序/过滤能力，组件消费同一能力，不按只读身份猜权限；最终FieldContextRenderer收窄排序覆盖auto/explicit/group/slot；Filter按自身有效绑定，不能随Table一律关闭；沿既有configRevision响应。查询ClassModel目录/概要/指南（RTableProps、FieldContextProps、DataViewRequestAndAggregateState、DataViewQuery），结果在ignored artifacts/data-chain-smoke/parent-result-table-guides.json。
- RED复现公共setSort先改sortExpression再后续查询拒绝导致污染；随后增加公共supportsQuerySorting/Filtering及提前拒绝。filterExpression非空直接赋值同样早拒，undefined允许清理非法旧值；原owner最终校验保留。标准Table提供computed能力至最终字段投影，陈旧sort事件按当前绑定能力拦截；禁用时清原生排序呈现。Filter独立绑定父视图仍可用，自身parentResult则完整编辑器/查询/重置禁用、autoQuery不改、公共panel自动/search/reset不写表达式。4文件69tests通过，待扩回归/门禁/浏览器证明；本段未新增实服写夹具，全目标active。

- 高阶静态审查发现Important：Filter原autoQuery cleanup在同一视图从普通切parentResult时会删除显式autoQuery=false。新增测试RED复现（5pass/1fail），cleanup加当前查询过滤能力核验后GREEN。最终17文件171测试通过（含原48查询图、auto/explicit/两层group/slot、同view配置切换、显式sortable=false、过滤自动/search/reset）；root typecheck、改动eslint、ClassModel 4文件49、build:fe、verify:page-thin通过。ClassModel完整重生成后110个语义等价漂移恢复，semantic-gaps仍3636无新增。
- IAB tab2本地受控标准组件诊断页实际点击普通/子绑定与父Filter绑定：子auto/slot均无排序按钮，普通恢复2入口，显式父Filter可用，子Filter disabled并说明沿父查询配置。期间源码HMR重开过文档，最终状态在HMR后独立核对；截图及DOM摘要为evidence/data-chain-smoke/2026-11-04-parent-result-table-browser.png/json，汇总parent-result-table.json。仅本地受控交互，无新实服查询或写入，不把此段当成正式配置重开验收；tab已关闭。
- 下一断点已定位待证：ScenarioViewConfig的getTableRemovalReferences与projectScopedConfig循环目前只处理filterLookups，尚未看到parentResult父键依赖；需以正式配置测试验证按模型装配投影、删除引用及保存重开，再进入新临时夹具实服回读。不能以RAM配置全量装配通过代替依赖投影通过。全架构目标active，旧Foreign/LEFT/聚合/长名PId及全参考页面矩阵仍保留。

### 2026-11-04 parentResult持久配置依赖闭包（实施中）
- 延续fd9952d0f。高阶只读分析沿loadScenarioDataSet先裁剪后readModelBatch、DataSpaceQueryGraph从同DS正式模型取children，确认仅补parentResult不够：ChildA→Parent.children=[A,B]仍会漏B。保持原关系/级联，统一从queryConfig提取parentResult父完整键、filterLookups和递归children正式模型依赖，不生成等待边。ClassModel ScenarioViewConfig/DataViewParentResult/ScenarioDefinitionRecords目录/概要/指南查询完毕（ignored artifacts/data-chain-smoke/parent-result-config-guides.json）。
- 首RED 4fail/198pass复现裁剪丢父/兄弟/后代、反向校验与删除引用缺失；当前queryModelDependencies供selectTables闭包和getTableRemovalReferences共用，正式名唯一定位、父空间/view存在及consumer childModelName核验；精确删除路径含parentResult.dataViewKey与children[i].modelName，源配置不变。runtime单向加入必要依赖，变更校验复用原reverseLookups双向消费，无关坏引用在范围外。
- 2文件240测试通过：207原文件/配置测试含跨空间、内部表键误用、重复注册名、错误childName、多级链和原DataSet文件适配RAM存储重开；33原loader测试含只请求Child时批读Parent/Child/Extra且不读Unavailable、旧关系或业务。早期测试自身误用resources.tables及viewCascades省略断言已按实际合同纠正，未改生产合同迎合测试；RAM写callback不自动标记file已确认，因此只核捕获文本与新实例，不伪称实服保存。
- 扩展回归session69849、root typecheck/lint session76075确认OS进程仍live，继续等待同handle，未重启。高阶review进行中，尚未提交本段或启动新实服写夹具。有效子路径/输出类型及两类循环的完整静态设计验收未在本段宣称完成，正式pagedata落盘/独立回读仍需下一步。全目标active。

- 高阶review Important已RED→GREEN：原统一匹配把file内部表键当children正式名，存在真正式模型时反报歧义；依赖formalModelOnly只对children生效，查询闭包和删除引用同步排除file冒名。filterLookups/parentResult保持既有完整视图键合同。最终2文件243测试通过，含named父view删除保护及原DataSet装配具体view循环拒绝，不用模型依赖闭包误拒正常Parent.children↔Child.parentResult。
- 扩回归69文件2931通过、611.10秒；首修快照先启动，最后file身份收窄及3个新增用例由最终243项覆盖，不声称整批已在最后快照重跑。首worker占CPU时通过本地Inspector只读采样及Vitest当前任务元数据定位大型设计页文件，后续观察case变化确认持续执行，未重启；实际exit0后9229连接拒绝，调试进程已结束。最终root typecheck/lint、ClassModel49、build:fe与page-thin通过；生成语义等价漂移恢复110，semantic-gaps3636不变。
- 正式指南、汇总证据evidence/data-chain-smoke/2026-11-04-parent-result-config-guides.json及parent-result-config.json，架构正文已更新。未新增实服读写或夹具，当前准备提交推送依赖闭包检查点。下一步先确认既有pagedata基线与恢复路径再做正式DataViewDefinition保存/独立重开；新空间文件创建后没有公共删除文件能力的清理方案尚未证实，不能只清DB留文件。全目标active，正式存储/有效子路径及原开放服务/全页矩阵继续，不宣称全架构完成。

### 2026-11-04 parentResult正式文件实服烟测（实施中）
- d992f8784后继续。旧dev handle94527缺失、HTTP5273不可达且OS仅有其他仓vite；新dev52241已ready。受保护凭据复用，首次误用Windows PowerShell5执行要求ArgumentList的脚本，auth子程序未正常启动、AUTH_FAILED，无目标写入；改同一pwsh7运行。metadata目标8D1A...原链8读0写，文件来自repository注册资源，owner/preview hash一致但不作为实服文件写入目标。
- 正式目录初次9读0写取得72项，脚本误用按name查内置资源的函数导致分类本地失败；终态exit0、audit failed明确保留；修为resolveBuiltinScenarioResource(id)，新9读0写confirmed。只对目录中的LivePilot_T_20261017（944DEE5A0E5170F903E0E008172C4CD2）及四文件编辑验收（97DC...）各10读检查，实际出现File/content/text。前者3表6视图、canonical且新增/清具名视图/清绑定的原Records算法往返逐字相同，SHA b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3；后者非canonical、roundtrip不相同，排除本次写入。
- 高阶只读方案确认沿原DataViewDefinition.addRow及DataSet.saveChanges新增3具名视图/隐式绑定，先取消再真保存、改字段取消、再改labelField真实保存；独立loader按子模型范围重开读取父+双子模型，标准Table验收；先清3具名视图，再原removeModelBinding清3绑定，精确恢复原文后原模型移除清14条DB临时记录。无跨源事务承诺。
- 当前脚本仅ignored artifacts，TS语法及PS解析通过，ClassModel LowcodeDataSpaceDesignSession/DataView/DataSet/ScenarioDefinitionRecords目录概要指南已查询。准备启动唯一actor；预检/创建/文件保存每步checkpoint，DB写仅owned IDs且目标固定，文件写仅该existing场景pagedata，未修改部分保持原文语义，最多4 DB批及4文件替换。未知结果保留原creator、不重放。全目标active，本段尚未触发正式写入。

- 本卡实服marker SMOKE_DCPP_1793760832909。首actor6087/creator30272（实际tsx child27572）preflight16读0写、seed34累计读1DB批确认14条（父C1CCC5B01916634A2316F1BE70150333、子9DB8B8ABE1E4D2B2429703B61A7C4BC0、other AB662396E47E6DB7B19D75C618B23910及11字段）；新增取消35读不写；保存视图在options.validate期间40读报命名Child:smoke尚未关联DataTable，文件上传0。保留creator后用独立27540/69595再次10读0写核文件SHA仍b914...。原ScenarioDefinitionResource.validate在file.setText/workspace.save及unknown捕获之前，因此明确本次文件未派发未应用；原checkpoint历史pending保留，不伪改成功。
- 精确RED复现DataSet.fromJson双方非default视图：DataTable.fromJson先DataView.fromJson再attach，queryConfig setter末端严格this.dataSet getter提前抛。仅将该离线阶段重挂条件改为this._dataTable?.dataSet；正式结构ready继续同一resolve及循环/空间/身份守卫。高阶静态复核确认。首RED48pass/1fail，GREEN49，补跨空间/缺父/错子/循环后53通过，最终正例逆序child先于parent仍通过。相关54文件1151通过，typecheck/lint通过。
- 证明首文件写前失败后，v2唯一actor75710/creator20304只复用并独立核对原14条，不重放DB创建；25读seed确认、26读取消、44读1文件替换具名视图保存并独立重开、55读编辑取消不写、73读2文件替换labelField=Name更新并回读。sdk首34904/17读0写断言错误将keyless rowAction预期disabled，而正式Context合同为hidden；未改产品或放宽权限，修探针保留失败audit后30012/17读0写confirmed，父2行、子3/4、第二子各1、父切换/空父/子刷新不新HTTP、保存labelField实用。
- IAB tab3正常登录原授权账号并经AppWorks既有服务器导航建立应用身份，再诊断页从实服Definition DataView读文件SHA cc2ea1cb7bf7d570ce80148fbd3c9bc87d2a581ffeb668f3289cecf78ae35fb8，按child modelScope原loader只装3临时模型。标准3Table点击父PARENT3+1、子lingma_sys_ent当前行独立、清空0+0读数17不变、父刷新仅增1读、新document重开17读。两文档18+17读0写，截图及DOM摘要evidence/data-chain-smoke/2026-11-04-parent-result-pagedata-browser.png/json；fullPage截图失败改正常viewport成功。诊断宿主不是完整原生参考页验收。tab已关闭。
- v2 cleanup：100累计读第3文件替换清3具名视图，148读第4替换清3绑定并逐字恢复原文，然后原getModelRemove清other/child/parent，224累计读3DB批、4文件替换、pending空、cleaned、真实CREATOR_EXIT=0/75710 terminal exit0。含首seed总4DB批及4文件替换。23628/36097独立12读0写 confirmed：原4模型ID全保留，3owned模型与11字段分别rows/total0且Count报告，文件SHA精确b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3。之后核旧actor命令身份停止27572/30272、旧6087中断exit1；后续Get-Process两PID均缺失，未称旧失败进程成功。无源业务数据/后端/授权修改、无遗留临时数据或新文件。
- 最终ClassModel49、build:fe、page-thin通过；全部执行handle已核终态（dev52241除外仍提供开发服务）。准备整理正式证据并提交推送。本卡真实文件CRUD/重开/恢复已闭环，整体目标active；有效子路径/输出模式设计校验、真实失败及应用切换/多级权限矩阵、原Foreign/LEFT/聚合/长PId及全参考页面矩阵仍开放。

- 本段正式证据汇总evidence/data-chain-smoke/2026-11-04-parent-result-pagedata.json及guides.json；架构正文已改为本卡实服持久化/独立消费/恢复已验收。生成器完成后111个语义等价漂移恢复，仅派生.dts-manifest更新；没有手改生成合同。工作区仅本段单行DataView离线初始化守卫、命名视图正反例、文档与证据。复用受保护NewApp/admin身份，浏览器经正常表单及原AppWorks导航，未声称wangtao或多账号权限矩阵已验收，未按用户名放行。准备提交推送检查点；整体目标继续active。

### 下一连续工位：保存前查询定义与实际消费一致性（高阶只读方案，待实施）
- 当前实服修复检查点d01b0376a已推送。下一工位沿ScenarioDefinitionRecords.validationScope的变更及双向依赖范围，候选DataSet全部模型/命名视图/级联绑定完成后、原文件写入前，复用原runtime owner正式模型图作无业务查询的定义校验。共同assembler需覆盖设计会话和definitionExecutors两个保存入口，失败释放candidate且保留原草稿/文件，不新增后端协议。
- 拟在runtime补窄同步只读校验入口（名称暂定，先查ClassModel与公开合同），抽取executeQuery已有纯准备步骤复用DataSpaceQueryGraph.resolve和Nested.validatePlan，保留同一根字段投影、别名、隐式依赖与Navigation字段/集合冲突、Hierarchy单子、深度/节点预算；不能用空fields冒充真实投影，也不复制正式PId/FK/权限判定。
- parentResult先沿原DataViewParentResult.resolve与原请求/投影冲突守卫核同实例完整键、子身份、具体view等待循环，再由持有正式图的runtime解析有效直接子树。普通父须Navigation/Hierarchy并唯一直接命中childModelName；派生父沿上游继承子树，不要求派生父另写被禁止的children。不能借同模型另一视图的计划，也不能用模型闭包判运行环。
- 设计校验与运行输入绑定分开：当前captureDataSpaceViewQuery会执行bindInputParams，不得因设计时缺值误拒合法运行参数占位；先结构准备/引用检查，执行仍沿原输入校验。测试覆盖非default/多级正例、兄弟Navigation/单子Hierarchy；错父view/只在孙层/Table或Join父/缺子、children重复祖先与直接重名、字段集合冲突、parentResult与原query级联成环、子独立输入冲突；改父反向消费校验、无关坏引用隔离、scope过期和失败候选释放。
- 验收先受控响应证明负例业务查询0/文件上传0且不进unknown，原草稿可修正后保存；再沿已证明可精确恢复的受控实服空间，两个代表负例零上传、有效多级具名计划保存/独立回读/标准Table消费，按既有依赖顺序清配置与元数据并核原SHA和原模型集合。原Foreign/LEFT部署缺口、聚合、长PId及全参考页面矩阵仍独立保留。以上为方案，尚非已实现事实；全目标active。

### 2026-11-04 重复到达的触发烟测授权核对
- 用户再次确认的单条停用WORKFLOW_TRIGGER授权对应上文806B196D9DA046DC8043DF41830B647D已完成的历史生命周期；本次仅核对台账与既存证据，不重建、不重放保存或删除。配置保存/独立回读/重开/清理已记载，实际事件或调度执行仍未验收。当前工作区另有保存前查询定义校验的5文件未完成修改，保持原状，未冒称通过或提交；全架构目标继续active。

### 2026-11-04 保存前查询定义校验与三级消费工位（实施中）
- 复用executeQuery纯准备步骤，新增同步定义校验，所有绑定完成后沿共同assembler接入两保存入口；根/深层参数占位只验结构，运行继续求值。具体父视图按原nested投影逐层取直接子树，Table/Join、跨层跳取拒绝；源映射结构与值求值分离。原RED真实复现无nested父定义被保存；首102及扩21文件893通过，后补scope和隐式主键冲突61通过；根typecheck/lint、ClassModel49、build/page-thin通过。包typecheck仍15诊断，未宣称全仓全绿。
- 实服唯一负例探针86678/31000已真实exit0：Table和Join两次原DataSet保存SPARK_PARENT_PLAN，46读0写、blockedWrites0、无unknown、草稿保留、owner不变；独立回读SHA仍b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3。无新正式记录。
- 下一步用新SMOKE_QDM标记的3模型11字段验证Root→Child→Grand：仍既有受控944DEE...文件，原DataViewDefinition保存/回读/标准Table消费，先清具名视图再绑定再逆序清模型；仅owned IDs及固定file允许写入，未知不重放，原基线须精确恢复。旧已清理fixture不复用不重建。全目标active，合法实服三级消费尚未验收。

- 本卡实服合法三级闭环：marker SMOKE_QDM_1793763533555，3模型CC2603BB3145861E265DEEF6615D1717/5D5E5788D01712A25A68666A532D69A2/B3A96EA85E7948FBBDE5AE7869D68A7E及11字段；actor17424/creator34056，16读预检、34读1DB批创建、35读取消、53读1文件保存、64读编辑取消、82读2文件修改保存。正式图Root→Child→Grand，最下层modelScope独立loader恢复恰好3模型；SDK先17读0写通过父2、子孙3/3和4/4、逐子切换不新HTTP；补充显式child.refresh后grand恢复断言再次17读0写通过，未重放写入。
- IAB tab4正常受保护登录及原AppWorks导航，诊断PageRuntime三个标准Table从实服hash e3dce78bec8615c4acce19542e5755276858c00fbcc5852ed0474b56a51a57d8重开。父切换及子lingma_sys_ent切换17读不变、空父两层0、父刷新增1读至18，新document重开17读两层4；独立子/孙排序过滤均false，父true。JSON及截图query-definition-multilevel-browser已归档；不是完整参考页验收，tab已关闭、凭据RAM变量清空。
- 原链清理109累计读第3文件替换清具名视图、157读第4替换清绑定并精确恢复原文、233读共4DB批清3模型11字段，pending空/lifecycle cleaned，CREATOR_EXIT0且17424真实exit0。43271/28436独立12读0写exit0：3模型及11字段rows/total均0且Count报告，原4模型ID全保留，SHA b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3精确恢复；Get-Process两PID缺失。无未知结果、无未清夹具。
- 最后21文件895测试、包独立runtime139、根typecheck、受改lint、ClassModel49、build:fe/page-thin/docs563通过；API包typecheck仍15诊断（本轮新测试undefined常量诊断已修），不宣称全仓类型通过。高阶最终静态复核无新确定重要问题；正式生成后111份等价时间戳/符号漂移按归一证明恢复，保留5份真实合同/位置/manifest产物。证据2026-11-04-query-definition-validation.json及guides.json。当前保存前校验与三级持久消费已验证，整体目标active，下一工位正在核真正设计器UI入口和参考完整语义，原服务及全页矩阵缺口保留。

### 下一连续完整工位：设计器层级查询编排及原生预览（高阶方案，已开始RED）
- 本卡查询定义校验13287a5368d2e436f6366bb3db7b83793484b3d5已推送，ls-remote refs/heads/1031与本地一致。高阶只读复核与主控源码复核确认下一断链是UI+预览，不能只补schema：DataSpaceViewEditor.vue的querySchema/requestSections缺pagination/children/parentResult，虽完整JSON入口可手填，但没有正式模型/字段/子过滤/重排/具体父命名视图编排；DataSpaceQueryPreview.vue调用bindInputs给全部视图注入输入级联，LowcodeDataSpaceQueryPreview.query又给全部视图写context，直接违反parentResult无独立输入合同。现有单Table+JSON未提供同一PageRuntime的完整父子预览。
- 冻结参考1147b00ee53a1476d4ee715c61368b453a215192已再次核对：node-panel原生页保留1.2请求设置、预览条件、输出结果、结果数据顺序；原design/preview.ts的buildDataModelPreviewQuery主要单模型options，并未证明参考已有本仓children/parentResult编排。依参考工作区语义恢复本仓DataView合同，不搬另一前端模型、不从后台关系猜查询树。
- A模式与冲突：在原请求设置配置普通/派生结果及分页/无分页；具体父完整键及child身份沿原合同，切换冲突显式呈现受影响成员并保留取消；打开不补默认，未知原值保留。B子树完整编辑：queryConfig为唯一编辑字段，标准FieldJson outline只读目录+当前节点valuePath/form/rows，显式增删数组/子树、同层重排、正式模型/字段按需候选、子过滤；重排/换行/失权/异步迟到使旧回调失效，不能另建定义草稿DataSet。
- 最小公共能力先查当前ClassModel后扩展：FieldJson已有native/form/rows/outline/valuePath，outline不承担写入；RendererFilterExpression当前仅整字段写回、须补JSON子路径并复用公共路径与字段链；缺filter成员需明确建立而非静默默认，合并最新字段保留兄弟，失权/取消/路径变化守卫。动态候选复用DataViewOptionCatalog；JsonDataViewChoice当前只标量，不能假称支持多选，字段数组用标准显式数组合同。字段目录复用session.readModelColumns/loadViewFields，不核全空间。
- C原生预览：解析目标的具体parentResult来源链，输入只进真正发查询的根来源，派生视图不挂独立查询级联；同一PageRuntime绑定实际父/子/孙标准Table，不手工截数组。无分页隐藏无效分页输入，Count未报告不冒充总数；子排序过滤关闭、根仍可用；配置/应用切换、失败/迟到/关闭沿原lifecycle及DataView。D原入口CRUD：原目录对话框进入设计器，无手写JSON完成Navigation双子/三级与Hierarchy单子、具体派生及无分页；新增/修改/重排/子树删除及确认前后取消，原DataSet保存独立重开和真实消费，先清视图绑定再清临时元数据，核原SHA/模型集合。
- 阶段验收矩阵：完整编辑及CRUD取消；错父/跨级/循环/重复子/字段集合冲突写前拒绝保留草稿；公共子路径兄弟保持/候选迟到/路径切换/失权/旧回调失效；保存仅改定义、unknown核验不重放；根输入/父切换/空父/兄弟与孙层/子刷新0额外HTTP及失败不留旧行；各层原权限、重复业务键精确父行归属、跨应用失效；最后独立清理。Foreign空条件、LEFT无匹配、层级聚合及完整其他页面矩阵继续单列，UI通过不能关闭服务缺口。
- 已先写3项定向RED：tests/runtime/page/design/native/query-preview/data-space-parent-result-preview.test.ts，对Root/Child/Grand三个预览目标均复现派生Child被加独立输入级联，实际3失败，日志artifacts/data-chain-smoke/parent-result-preview-red.log；测试尚未提交，生产预览尚未修改。此为新工位起点，不称回归全绿或预览已修。上一已推送895+139通过范围只属于13287a536快照。全目标active，继续按本整卡实施，不另起并行总计划。
### 2026-11-04 层级查询编辑与原生预览进度核对
- 重复到达的WORKFLOW_TRIGGER单条停用定义授权已与历史完成记录核对，不新建、不重放；本轮无实服写入或新待清理夹具。
- 当前未提交实现：原预览沿parentResult定位真正根输入，按原DataView父子孙结果刷新和标准Table展示；补countReported快照。FieldJson与FilterExpression复用严格JSON子路径，原定义视图承载层级计划编辑、显式清理和来源切换，Main跨编辑区互锁避免丢失未确认行草稿。模型字段目录独立读取正式模型字段，不受default视图窄投影限制；default视图仍为正式必需结构，未放宽合同。
- 已核日志：query-plan-preview-green4为3文件13通过；query-plan-native-save为1项原UI保存/独立重开通过（受控RAM文件，非实服）；preview-snapshot-count-green为1通过5跳过。以上各自快照，不代表当前全量回归。当前仍需完整编辑/取消/重排/失效矩阵、最终编译ClassModel及指南、实服原入口整卡CRUD与精确清理，未提交推送。全架构目标继续active，服务缺口与其他页面矩阵保持开放。
- 当前四文件定向回归实际exit0：原生层级计划、字段目录、父子结果预览、过滤子路径共33测试通过，日志artifacts/data-chain-smoke/hierarchical-current-regression.log；未执行新增实服写入，整卡实服验收及全架构目标仍开放。
- 本轮增补原控件边界：祖先/自身循环拒绝、失权结构写入拒绝、完整子树重排/删除/整页取消；Navigation与HierarchyData三级计划均由原标准行/字段控件创建、原DataSet保存并独立重开，两项通过（受控文件，非实服保存）。高阶只读复核未确认新正常操作Important/Critical，根过滤弹窗后台迟到更新互锁被原回归证实：初次扩大45文件1840通过1失败，修复filterPending反向锁后原失败用例单独通过；新测试保留原FilterExpressionEditor UID和未应用JSON草稿。不能称普通指针穿透弹窗故障。
- 最终root typecheck、build:fe、受改源lint及测试lint修正后通过；正式ClassModel1037文件编译、6根目录/概要/指南查询和49校验通过，page-thin通过。等价比较恢复114份派生噪声，只保留真实合同及新增文件；仍待最终扩大回归完成，不将先前快照当最新。
- 实服原入口浏览器：受保护凭据正常登录NewApp/admin，经应用列表→元数据管理→数据空间目录精确筛选944DEE5A0E5170F903E0E008172C4CD2→设计对话框→SourceScope_20261018/default。临时暂存Navigation/children[]、新增未确认子行、核外围互锁与本行取消、取消行后取消全部；原提示“视图与绑定的未提交修改已取消”，保存/取消均禁用，未点击保存、未新建正式记录。截图evidence/data-chain-smoke/2026-11-04-query-plan-native-cancel.png。此为真实取消切片，不代表实服完整CRUD或文件hash独立回读通过。
- 发现待核公共交互缺口：空新增行取消后无记录，但编辑/删除按钮仍可用，疑JsonArrayRows.selected未清；已请高阶只读复核，尚未修。新模型夹具尚未创建；下轮继续整卡D原入口完整保存/重开/消费/精确清理。全目标active。
- 公共空新增行取消缺口已闭环：两反例RED后，JsonArrayRows仅取消新增清selected，edit/delete模板和入口核selectedIndex，既有行取消保留选择；原控件联合QueryPlan两文件39测试通过，含旧按钮回调零commit。实服原入口重新暂存Navigation/children[]→新增→取消，空表edit/delete/move均禁用，截图2026-11-04-query-plan-row-cancel-fixed.png；再取消全部，提示和保存/取消禁用恢复，关闭模型及设计对话框回目录，仍原4模型。本轮未提交任何实服保存、未创建新夹具。
- 收口证据按快照区分：扩大49文件1942通过属于最后rowfix前；最后rowfix后两文件39通过及真实浏览器取消通过。最后root typecheck/build:fe/受改lint、563文档检查和page-thin通过；再次正式编译ClassModel1037、6根指南查询，等价归一恢复115份噪声，无新增semantic gap（3636）；49项合同测试属于相同公开合同的前轮生成快照。高阶最终只读复核两修复无新确定问题，不冒充其运行测试或实服。
- 证据evidence/data-chain-smoke/2026-11-04-hierarchical-query-editor.json、guides.json及两png。此为A-C代码与取消行为检查点，整卡D真实持久CRUD、独立重开/消费/精确清理尚待执行；其他页面/服务缺口继续开放。准备适时提交推送代码检查点，不将其称全架构完成。
- 代码检查点61b9bafb9已提交并推送origin/1031（a40273bdb→61b9bafb9，非强推）；补充新预览测试模板字符串lint修正后6项通过。新实服夹具仍0、保存动作0、无待清理或unknown新增；浏览器tab5已关闭模型和设计对话框，停在筛选后的原目录并保留交接。下一步沿既定D：新唯一标记/原文件基线/原DataSet种子、原UI双子与三级计划及具名父来源的完整CRUD/消费，再精确清理并独立核SHA和原模型集合；不得重放已清理SMOKE_QDM或WORKFLOW_TRIGGER。全目标active。
### 2026-11-04 原生层级查询实服完整CRUD（D工位，实施中）
- 上一goal turn为进展：61b9bafb9代码及bd6da609e记录已推送，本轮核工作区clean。按既定D执行，不新建总计划、不重放历史夹具。
- 新唯一actor hierarchical-native-crud脚本/driver/run已完成TS语法和PS解析，高阶只读复核4模型15字段精确owner、pending/noReplay、原文件保护和逆序清理，无确定阻断；unknown时保留原owner而非driver自动恢复。真实preflight进程33868/exec52736仍活，phase preflight-confirmed，16读0DB写0文件写0blocked，marker SMOKE_QUI_1793770856942，target944DEE5A0E5170F903E0E008172C4CD2，原4模型与原hash b9144...吻合。尚无新临时记录。
- 拟创建原Base_DataModel来源根及Base_DataModel_Field来源子/孙/兄弟共4模型15字段，通过原metadata DataSet一次保存并独立回读；原UI隐式binding使用正式modelName，仅owned配置允许变化。先清命名/默认配置，再解除binding精确恢复文件，最后孙→子→兄弟→根经原删除owner清理19记录，独立核不存在/原模型集合/原hash；不动后端、源业务数据或授权，不执行流程。
- 新夹具已创建并独立回读：marker SMOKE_QUI_1793770856942，root FFE042ED5A032B55B708FDB5E6059E5B、child7E99C23ED24FFD5C0B1D4E9E5A6CE461、grand88BDB215FE8F9B51EA75635D3BD12CE9、sibC6BD288C2303393E1B9D3C24461F2CEE，15字段共19正式记录；36读/1DB批/0文件写/0blocked，pending空，phase seed-confirmed。原actor33868/exec52736仍保留，不能重建seed；当前待清理19条，尚未保存视图或执行查询消费。旧浏览器tab5不可取回，新tab6正常登录后由原应用菜单进入目录。
- D已保存并独立回读4个smoke具名视图/绑定：原UI4次初始创建、根Navigation双子/三级计划1次、CHILD/GRAND/SIB具体parentResult各1次，共8次保存动作均显示“已保存并回读确认”；actor独立inspect累计112读/1DB写（仅seed）/0actor文件写（UI文件写另计），文件hash88b3fde8784c13c30043589c2a0ee84a3c5de2c454b8372f2d147b90933b2d3d，原表和根配置保持。根Name starts-with本marker由标准过滤控件生成。
- 独立消费进程14876/exec97621已exit0，文件phase confirmed：18读0写，首次4父模型/子孙兄弟3或4行逐ID吻合、只读边界、兄弟不同原Context、Count未知、空父清空/恢复、子刷新不加根HTTP；显式根refresh后rootQueries=2（初次1+强制刷新1）。首探针错误将private原型方法当Context比较，已改为公开root.readChildResult；该断言失误不是产品缺陷，未重放任何写入。
- 原生预览从SIB具名视图打开，真实根输入/4标准Table消费；CDP仅1次Navigation根HTTP（无PageParam），切到ROOT行后子/兄弟/孙均精确3字段，子行切换和子refresh新增HTTP0。根过滤改NO_MATCH→四层0、恢复→四层4，累计根HTTP3。预览关闭后保存/取消均禁用，未改持久定义。截图hierarchical-native-preview.png及ignored browser-before-count-fix.json保存证据。
- 实服发现真实公共显示断链：DataView.countReported=false，但DataViewMetaBar显示“总数3/0”，与预览正文“未报告总数”矛盾。标准MetaBar/原生预览两文件3项RED已复现；当前修复公共state保留boolean|undefined、7容器透传、MetaBar仅false显示未知且Boolean prop显式default undefined，Filter补传既有paginated；未修改total算法或后端。高阶已只读核范围，正在回归；19临时记录尚待清理，actor33868/exec52736保持，不重建seed。
- D真实CRUD继续：整子树重排原UI保存并独立回读，hash40e5940d...、children顺序SIB/CHILD。保留SIB具名消费者时删除SIB子计划，原DataSet保存前SPARK_PARENT_PLAN拒绝，CDP数据库/文件mutation均0、草稿仍在，原取消恢复两子树。取消后旧mutatingError在多个标准容器仍重复显示，已确认为待核错误状态残留，不冒称异常取消全通过；关闭后合法保存会清旧错，未放宽校验。
- 按原UI先删除SIB/smoke并保存，再删根SIB子树并保存，actor独立snapshot after-delete确认SIB仅default、根仅CHILD→GRAND，原配置保持。随后原UI切HierarchyData并保存，独立hash25892e...、3模型范围消费；真实原预览1个根HierarchyData HTTP/无分页/无告警/3标准表。公共Count修复后正文与元信息均“未报告总数”，截图2026-11-04-hierarchical-native-count-fixed.png。
- Hierarchy独立探针32052/exec36674已exit0，18读0写，4父逐ID子孙3/4行、空父/恢复、子刷新不加根HTTP、显式根刷新后rootQueries2均通过。首脚本残留sibling变量已修正重跑只读，不是服务缺陷。当前正恢复Navigation双子，并恢复SIB/smoke为显式autoQuery:false手动派生；尚待最后回读和手动刷新验证。具名smoke_cancel新增后原取消0mutation、未持久化。
- Count修复已正式编译1037文件，DataView及DataViewRequestAndAggregateState目录/概要/指南重新查询，32文件417相关组件测试及49合同测试、root typecheck、受改lint通过；尚未最终构建/提交。19正式夹具仍在，actor33868/exec52736持续保留，不重建seed；完成恢复消费后原顺序清理。
- D最终恢复与消费已确认：根Navigation双子恢复、SIB/smoke显式autoQuery:false，独立hashc8b28ffecc289f7a69367d67504b921c08daf4017d045fb7c2ba3df7b274b60a，原配置保持。最终Nav独立进程21352/exec47902真实exit0，18读0写/rootQueries2，4父逐ID子/孙/兄弟、空父与恢复、只读/未知Count及根刷新均通过。UI从SIB打开4表，切根ROOT后自动CHILD/GRAND各3，manual SIB清空等待，点击刷新后3；全过程只有1个Navigation根HTTP、子刷新不追加，4表Meta均“未报告总数”。browser.json及manual.png记录；原preview/模型/设计对话框均干净关闭，tab6已关闭。
- 原生UI累计14次保存确认，含创建4具名视图/绑定、双子三级结构、3父来源、重排、删除消费者/子树、Hierarchy与恢复manual配置；1引用删除拒绝0mutation，1新增具名取消0mutation。此数字指UI保存动作确认，不把actor.fileWrites计成浏览器上传计数。
- 原actor33868/exec52736已全部清理并exit0：views-cleared206读/file1，file-restored262读/file2，cleaned360读/DB5（seed1+逆序删除4）/file2/blocked0，pending空、lifecycle cleaned。原文件逐字恢复后才删DB，19owned记录按孙→子→兄弟→根删除。独立清理核验进程29500/exec63646运行中，尚不将最终不存在与哈希声明为独立验证通过。下一步处理已证失败保存取消后的旧错误残留，保持全架构目标active。
- 独立清理核验进程29500/exec63646已真实exit0：12读0写0blocked，临时4模型+15字段精确ID查询均rows0/total0/countReported true；原4模型集合保持，fileHash与baselineHash均b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3。19夹具已确认清理，无新unknown或待清理记录；不得重跑原seed/cleanup。
- 已证取消旧错误残留的底座修复：仅discardPendingChanges确实取消目标并在同步事件后无剩余overlay/dirty、非busy、非destroyed、无unknown保存/新增权限恢复时清mutatingError并发原mutatingChanged(false)。no-op/部分取消/恢复责任及事件中新草稿保留错误；原8项新增条件先2RED后GREEN，query-save-validation+query-source两文件65通过。未知夹具先前错误地在已结束捕获后才设flag，已纠正为派发异常时由原owner声明unknown，不把夹具错误当产品缺陷。
- 本轮源仍未提交，正在跑spark-data完整测试、最终ClassModel/类型检查；随后用原4模型上的无效父来源零写反例重验取消错误清理，不创建新夹具。全架构目标仍active。
- 原生“保存拒绝→全部取消”最终回归已通过：tab7沿原登录/元数据应用/目录进入原4模型，SourceScope_20261018/default暂存SourceInputScope/default父来源，唯一保存SPARK_PARENT_PLAN拒绝；全部取消后afterCancelAlerts=[]，保存/取消禁用，CDP全段0数据库/文件mutation、无事件截断。截图2026-11-04-known-save-error-cancel-fixed.png，browser JSON保存，tab7已关闭，无新夹具。随后独立14956/exec96692再12读0写确认19 ID仍不存在、countReported true、原4模型及原hash b9144...保持。
- 两公共修复最终验证：53文件1078底座及关联界面、32文件417组件、49正式ClassModel合同测试通过；最后root typecheck、受改源/测试lint、build:fe、page-thin及563文档检查通过。ClassModel正式编译1037文件、DataView及请求聚合态2根目录/概要/指南查询，3636语义gap无新增，归一恢复120份等价生成噪声。高阶只读复核未发现Important/Critical，两处误传给el-pagination的无效count属性已删除，仅7个MetaBar消费。
- 证据evidence/data-chain-smoke/2026-11-04-hierarchical-native-crud.json、2026-11-04-count-discard-guides.json及4张PNG，分别保留初/末Navigation、单子Hierarchy、合法删除/恢复、manual、根过滤空结果、0写反例与独立清理。准备提交推送当前检查点；本轮19记录均已精确清理，无unknown/待清理。C剩余跨应用/迟到/网络失败恢复整条原生链及其他完整页面、Foreign空条件/LEFT无匹配/聚合等服务缺口继续开放；全架构目标active。

### 2026-11-04 D工位提交及下一连续C生命周期验收
- 公共修复与实服证据检查点8842380ceb668105a40fa2c97572bd7a45502ff1已提交，git push origin 1031实际exit0，远端推进bd6da609e→8842380ce。随后ls-remote首次复核遇schannel握手失败，属于远端复核网络失败，不撤销已取得的push回执；继续核远端。当前19夹具清理和原SHA恢复均已独立确认，无unknown。
- 下一工位沿同一原生ROOT→CHILD→GRAND与SIB完整链：新唯一19条夹具及基线→首次/已有结果根只读失败和显式恢复→暂停真实根响应后关闭预览/设计器并重开→实际应用A→B→A→Hierarchy三级关键路径→恢复Navigation/manual兄弟→精确清理和独立回读。不得重放本轮已清理marker。
- 仅按本轮正式GetData读操作、当前应用/空间/根模型精确注入单次失败或延迟，真实响应不伪造，提交/上传/登录/清理正常放行，超时及finally释放。忙时遵守按钮约束，不调用隐藏对象强造并发。旧响应不得填入新实例，子刷新不追加根HTTP，失败后旧派生结果不可继续当有效结果；关闭的DOM证据与公共生命周期单测分别验收。
- 执行前核当前账号确实可进入第二应用、浏览器能精确暂停读请求；无第二应用则跨应用项继续开放，目录清空或重登不冒充A→B。新driver须在清理异常时保留原owner核验，未知不重提。以上为下一工位方案，尚未实施；Foreign空条件、LEFT无匹配、聚合、长PId、其余页面矩阵及包级15项类型基线继续开放，全目标active。
- C生命周期工位已启动：新SMOKE_QLC_1793776947846，actor18248/exec64002活跃，16读0写预检确认原SHA/4模型；36读1DB创建4模型15字段；79读1DB/1文件经原DataViewDefinition批保存并独立回读四具名视图/绑定，pending空，当前19条待清理。Ruling：已完成D的14次原生编辑不重复，在原DataSet使用上轮已验证结构替换全新marker建立本轮夹具，再从原目录重开做完整链生命周期——保持同一持久owner，成本是本轮不新增编辑器CRUD覆盖。浏览器tab8精确XHR/Fetch拦截可用，清理须Fetch.enable patterns:[]；候选第二应用数据资产管理导航加载失败，不计跨应用通过。台账6c27bdc89经命令级openssl后已实际push成功（未修改持久Git配置）。

### 2026-11-04 C生命周期整批实服验收检查点
- 原生Navigation首次根读失败、已有结果根刷新失败均清四层结果和选择并显示来源错误；解除单次传输失败后原查询按钮恢复。父切换自动子孙3行、manual兄弟清空待刷新，子及兄弟刷新追加HTTP0（该定向事件段无截断）。真实200根响应暂停后原关闭中止ERR_ABORTED/canceled=true，重开新预览无旧结果，独立新查询恢复。
- 原菜单A(D99)→实际B（AI交付工单BE7C7452A333B0EB675F1EACBA035E8F仪表盘）→A成功，旧预览0、新A从目录重新装配；数据资产管理候选导航失败单列。模态要求先关闭才能操作应用菜单，所以尚活跃查询跨应用竞态不冒称实服通过；公共受控测试补证scope失效/close时忽略abort的旧响应不能发布，旧/新返回数据可区分，释放/退订各一次、旧视图销毁且清空、新链无额外查询。
- 同批经原DataViewDefinition切Hierarchy单子三级，28读/1文件保存并独立回读hash45460a0b...；原浏览器三级成功、根失败全清、显式恢复、暂停真实200关闭整设计器成功。再28读/1文件恢复Navigation/manual，独立hashb63ac63d...，从原目录重开四表及manual清空/刷新通过。22个浏览器case与3PNG归档；跨应用长段网络truncated=true，不据该段承诺完整HTTP/零写计数，定向片段分开保留。
- actor18248/exec64002终态exit0：累计270读/DB5（seed1+逆序删除4）/file3（配置1+清视图1+清绑定1）/blocked0；模式切换两个owner另各1文件写，不能漏计。清理无unknown，原SHA先逐字恢复再删19条；独立24360/exec33281实际exit0，12读0写，4模型及15字段精确ID均rows0/total0/countReported true，原4模型集合及b9144ecd5f26bce4d888f876a99ac177a83d38723115daaa043c8fbc1ed3d9a3恢复。
- 仅新增验证测试，无生产源码改动：最终5文件109通过，root typecheck、受改测试lint通过，高阶只读复核无Important阻断；采纳新旧响应区分建议后复跑仍109通过。初Hierarchy响应夹具误用Navigation属性，已改正式Items，不当成产品缺陷。本批不重复正式合同生成或生产构建；原884源码验证范围不外推全仓。
- 证据evidence/data-chain-smoke/2026-11-04-hierarchical-lifecycle.json及lifecycle-nav-recovery/hierarchy-recovery/final-restored PNG；拦截已全部恢复、tab8关闭，待清夹具0。全目标active；下一批回到既有20业务包总表，更新实际覆盖后继续未闭环的数据工作流节点/整流及下游消费，不再对已绿层级链重复拆工位；服务缺口和其他完整页面仍开放。

### 2026-11-04 用户要求新会话接替：操作节点完整卡交接
- 当前已推产品基线3233c55d7，用户明确要求“搞个新会话接替当前会话”。本会话停止业务实施，只整理交接及启动新会话；同D:\SPARK_AppWorks、1031本地工作区继续单写者，不能丢弃未提交源码。完整全架构目标不缩小、不认完成，授权CRUD烟测不再逐项确认，适时提交推送；不改/启动/部署后端，不扩权或用户名放行。
- 新卡经高阶核定：恢复add/edit/delete完整创建/目标/输入值与过滤/保存取消/换源删除及实际CRUD与整流。固定参考1147b00ee的process-target把字段转inputParams、节点写dataOperateModId；Java参考executeCrudNode按模型requestType=操作、非空ValueFun消费，不能仅改query类型。参考mapListAdd/Edit/Delete输出目录与Java平面行返回不一致，须实服确认后才开放操作祖先输出。copy目标targetDatabaseName/targetDbName不一致及API_CALL非通用API已另记，不能伪称支持。
- 未提交实现：query-model-create共用原模型owner并新增操作策略（仅已核SQL表目标、requestType对应操作、字段inputParams、ValueFun清空待显式配置）；query-node-create类扩为WorkflowModelNodeCreate，原query函数保留，三类操作绑定dataOperateModId而node_config空，初始output_mapping=[]不伪造输出；原生创建组件共用来源UI增加3入口；query-field-context/query-inputs承接操作目标和输入字段列、共享消费者祖先交集；新operation-fields只保存ValueFun/说明/Filter和原取消；原设计页/配置组件接该操作差异。仍须完整复核，不称整卡完成。
- 验证：create4RED（缺入口）→36通过；fields新增RED（缺模块）后两文件通过；3UI入口RED后workflow-design完整35通过。日志artifacts/data-chain-smoke/workflow-operation-{create-red,create-green,fields-red,fields-green,ui-red,ui-green}.log。ClassModel开始前已查ModelCreateHandle/DataView/RSelectProps/RFormProps/RValueFunctionProps目录概要指南（正式证据workflow-operation-guides）；新增源码后尚未正式重新编译生成。root typecheck最后失败2项，仅测试495/510行reader.prepare mock返回source.type被推为json而新用table，待按正式SourceReader类型拓宽夹具。尚未全回归/lint/rules/build/实服写入，不可宣称绿色交付。
- 下一首个RED已尝试：operation-execution模块不存在，vitest转换失败/no tests，不能记业务RED通过。为保证当前创建/配置测试可独立运行，未实现的import和3用例已移出活动测试，精确保存在artifacts/data-chain-smoke/workflow-operation-execution-next-test.txt。下一会话先实现前置校验：精确读取操作模型/输入字段，校requestType、至少一非空合法ValueFun、edit/delete无Filter时需明确主键输入；普通保存不全查。WorkflowExecutionContext增加执行时按需核验，单节点/整流都复用，不让缺映射零操作冒充业务成功。再核实际回包、完整CRUD及清理，不能只交创建helper。
- 实服只读预检已confirmed：25读0写0blocked，真实Base_InterfaceProvider来源、Base_Workflow_NodeInstance/Instance来源字段和服务商目录基线已核。进程1480/exec27118实际exit0。业务目标拟使用独立SMOKE标记临时服务商（BaseURL example.invalid，不调用外部API），尚未创建任何新正式记录/执行/实例，无新unknown、无待清理。结果evidence/data-chain-smoke/2026-11-04-workflow-operation-preflight.json；原受保护NewApp/admin授权凭据仍在C:\Users\lgf22\AppData\Local\SPARK_AppWorks\credentials\newapp-test-admin.clixml，复用RAM/正常登录不输出密码，不声称wangtao或多账号验收。run-protected-read-smoke.ps1现存可复用；旧seed/cleanup/执行意图禁止重放。
- 为防接替丢失，未提交src/tests变更及新operation-fields的备份补丁在evidence/data-chain-smoke/2026-11-04-workflow-operation-handoff.patch；现工作区已有同样修改时绝不能再次apply。先核git diff与补丁，不重做已通过实现。上一层级C的19条及历史workflow134/97等清理结论保留，各marker不得重建。Foreign/LEFT/聚合/长PId、全20包/116参考Vue矩阵及包级类型基线继续开放。新会话直接从本交接和源码继续，避免重新写总计划或再问整体授权。

### 2026-11-04 操作节点卡新会话接管与执行前校验（继续实施）
- 已核1031保留9个src/tests修改与新operation-fields.ts，未restore、未apply备份。全迁移目标已建立为active，继续同一卡，不重新审批；当前没有新实服夹具、写入或执行。
- root typecheck基线复现两项mock json/table窄类型错误，已按PageDataSpaceModelSourceReader正式签名拓宽vi.fn返回合同。
- 只读核Java WorkflowExec.executeCrudNode确认目标缺失/requestType不符或无非空输入字段时返回空数组；此为本地参考源码事实，非实服输出证据。WorkflowExecutionContext新增validateNode：原模型/字段派生视图仅查本目标、消费字段读取权限和正式值函数/过滤校验、拒绝无映射及无Filter的edit/delete缺主键输入、阻止未处理定义草稿并finally释放。单节点面板与整流load复用；不扩普通保存范围。
- 三操作断言已真实RED（显式未实现校验stub引发期望值函数错误不匹配，非模块转换失败）→42通过；补主键/Filter/整流反例后夹具误存前端filter对象曾2失败，已改正式DataViewFilterCodec.serializeStored，最后该文件45通过。原生设计页35通过（同次扩大回归为78通过/2夹具失败，已修夹具，后续还需整批复跑）。日志workflow-operation-execution-{red,green,regression,regression2}.log。
- 正式ClassModel生成进程exec77720已启动，待收终态。换目标/删除入口仍只接受query，已核原owner；下一段扩操作删除原owner及操作目标切换，不搬查询输出推导到操作节点。实服CRUD/整流、输出核定和清理、最终门禁/提交仍未完成，不称整卡完成。
- 用户续补：强化统一SPARK data唯一结构、标准组件直接绑定DataView、清理被替代参考owner；指定领码科技/wangtao验收。已通过原登录UI登录，显示王涛与应用列表；不记录密码。此前NewApp/admin预检不外推为本账号证据。本轮无新实服业务写入/执行/夹具。
- 第一轮阶段检查：18工作流文件240测试、根typecheck、全部受改文件lint、正式ClassModel编译及49校验均exit0；两次生成后按归一语义恢复123份等价噪声，保留实际模型产物。随后高阶只读审查发现问题继续修，不把该轮绿色作为最终交付。
- 高阶只读审查两项Critical均以本地Java/前端源码核实，非实服事故：Filter命中主键可被字段ValueFun覆盖；空and/or组在Java不产生约束。禁止实服使用未修路径。当前已2RED→47GREEN加入物理目标精确核验与Filter+真实业务主键映射拒绝：公共SourceReader.readTableTarget复用正式sourceDetails私有queryView及统一字段解码，核DbId/MetaName/DbName、完整源字段和唯一非租户主键；不覆盖来源控件选择/筛选，finally释放。不强制全部物理列注册；定义每字段须对齐真实名称/类型。空组递归拒绝已实现，额外边界测试待补。
- 执行校验从按钮移入WorkflowExecutionResource必需prepare回调，解析捕获mode/nodeId后、POST前await并复核guard，DataSet整批保存无法绕过。包独立命令2RED→14GREEN；首次根vitest未收集包测试(no tests)，不作为RED。原UI不重复调用前置读取。
- 操作保存未知批次先交原DataSet核验再考虑新祖先；取消前拒绝字段结构及超白名单草稿，避免擦除另一入口Name/来源修改。4RED→48GREEN（workflow-query-model-create），日志workflow-operation-recovery-{red,green}.log。
- 高阶其余Important仍待收口：CRUD函数仅常量/已核两段祖先，通用聚合/对象数组函数不等于CRUD可执行；单节点实际payload缺祖先行/字段需零派发；add Filter被后端忽略，应隐藏可写入口并拒新增修改，存量单列；旧operation requestType缺失/不符需显式修复/隔离或只删节点保留模型，不能困死；rowid/row_id服务别名与字段冲突须拒绝歧义。执行Critical新增源码后尚待最终type/lint/全回归和ClassModel刷新，不以早一轮240/49外推。
- 换目标语义经固定参考核：原目标同模型复用、SQL字段转inputParams；参考仅在内存nextModel设Filter空不证明已落库，旧式输出未实服核定。现公共source-edit须加明确操作目标策略（新增空输入允许、同字段类型/显式映射保留值、Filter明确迁移或显式清空纳同次真实捕获）；共享模型先原分量fork隔离再改，节点收口仅dataOperateModId不借query输出生成；存量非空未知输出先阻断/界定。上述为下一实施依据，不新建第二owner或真源。
- 高阶后续修复进展：值函数保存3RED→48GREEN，操作字段仅允许GetConstValue/GetInputParam，标准FieldValueFunction/RendererFilterExpression以同一functionContext禁用其他函数；常量内部业务JSON仍不是引用。新增UI不呈现Filter并提示已有条件不参与执行，save拒add Filter修改；存量原值不自动删除，执行不校验后端忽略的Filter。UI新用例首次误读detached wrapper的document.body，已改wrapper.text，不能把这次夹具失败算业务RED；现36UI通过。
- 对物理源SQL字段的统一sourceFields解码已供普通来源prepare与精确目标读取共用；需注意此公共改动尚待来源读取专项回归。执行后核定真实主键、拒Filter+键覆盖；无Filter显式空/对象/布尔主键常量拒绝，合法0保留。空组递归守卫已写但专门边界用例待补，rowid/row_id别名冲突仍待补。单节点实际输入payload核验尚未实现，prepare目前只接mode/nodeId。避免在上述差距补齐前实服写入。
- 当前未提交源码保留，尚无新marker/实例/unknown/待清理实服记录；领码科技/wangtao仅完成UI登录。根typecheck2进程exec47935运行中，改动全量lint正在执行；最近最后稳定定向为48字段/执行定义测试、36UI、19删除、14包级命令测试。ClassModel仍是Critical修正前一轮产物，需要最后正式再编译查询校验；不可把此前49/240外推当前全量。下一步补实际payload/空组/别名/旧requestType恢复与操作目标策略，然后整批门禁、实服完整CRUD整流及精确清理，持续同一完整卡与active目标。
- 最近门禁更正：受改src/tests/packages全部lint已exit0（workflow-operation-after-review-lint2.log）。typecheck2发现functionContext精确可选属性与定义数组undefined类型问题，及之前已修Value索引写法；现已改查询默认上下文与definitions空数组、可选链。typecheck3 exec73004尚待终态，最后源码差异后需复核，不预报通过。36UI、48字段执行测试、14独立命令、19删除均为各自最新定向证据，尚未新一轮全部组合。
- 高阶审查会话operation_semantic_review已结束，仅只读未写文件/未执行实服。复核给出的换目标策略与所有未完项均保留上述台账。浏览器tab1已标记handoff，停在wangtao已登录应用列表；未导出登录凭据、未建新临时记录。本地5273已有服务，尝试新启动因端口占用exit1即停止，没有重启/动后端。
- typecheck3 exec73004最终exit1，发生于definitions精确可选类型修正前解析；不得记通过。最后修正后需重跑正式root typecheck，现源码保留不提交。

### 2026-11-04 操作节点卡续行：真实输入与公共换目标合同
- 上一goal回合为progress；本轮未改目标、未提交不完整卡。保留全部原src/tests和新operation-fields，未restore/apply。上一definitions修正后的根typecheck4实际exit0。
- 实际命令输入已由WorkflowExecutionResource.prepare传本次解析payload（仍在DataSet命令适配器POST之前），原生单节点转给context.validateNode；整流不预演尚未产生的祖先输出。缺祖先/空行/缺字段/空或布尔主键拒绝，合法0保留。单节点1RED→49GREEN，包独立15GREEN；inputmap缺失不再凭定义目录通过并派发。证据workflow-operation-{payload,command-payload}-{red,green}.log。
- 物理key边界补齐：空and及嵌套空or拒绝用例通过；真实来源同时含rowid/row_id服务别名时2RED→GREEN，不能误把旧IsPKey当实际主键。相关与公共SourceReader两文件93通过；无实服写入。legacy requestType不符删除改为仅删除节点/连线/条件、明确提示保留不明模型及字段，避免既不能执行又不能退出；1RED→20删除通过，不自动修正或删除旧模型。
- 正式ClassModel在公共换源策略前重新编译完成（exec15651，耗时56秒），ModelSourceEditHost/Lifecycle/Handle、RValueFunctionProps、RFilterExpressionProps、RButtonProps的目录概要指南已查，证据2026-11-04-workflow-operation-source-guides.json。之后新公开合同尚需最后再编译，不以旧产物充新合同。
- Ruling：现SourceContractChange.after是只承接dataModel的查询投影，不能把inputParams伪装为输出。采用同一model-source-edit-session生命周期的显式inputTarget策略与只读SourceInputTargetChange；查询原合同不改。策略复用同一个flow.contractPlan、DataSet捕获/保存/回读/未知恢复，不建新writer或可编辑草稿。当前已实现common链，尚未接原生操作换目标入口，不称换目标整链完成。
- common策略：只承接SQL目标，reader真实输出字段在本次来源策划中转inputParams；已有正式ID及同类型值函数保留，新列ValueFun空/IsOutput0；类型变更带值时明确阻断，不能猜转换。requestType纠偏与明确Filter delta同次捕获；字段可显式映射/删除、过滤沿LowcodeDataSpaceFilterMigration.rewrite无损改Field，ValueFun和常量不递归。删仍被Filter引用的列先阻断，setInputTargetFilterReset(true)才清空并和来源变化保存；取消/重新选择清该选择，目标禁止query同步和查询输出列选择。
- common目标源用例初次因fixture丢workflowId导致查询缺参数，是夹具错误非业务RED；补上下文后真实RED为code用途不符、查询主键投影和缺查询迁移合同。新策略后26通过，再补正式清空取消/重开/来源+Filter真实回读场景仍26通过。后加稳定ID输入引用映射：LowcodeDataSpaceFieldRemoveReferences增加仅目标模型fieldPurpose与精确原文modelFilterChange，别的模型仍dataModel，不提升运行输出；自身Filter已按拟目标验证后只校基线，不重复替换。1RED→27GREEN，连同原生字段删除两文件96通过。
- common内部已将明确字段映射的模型Filter/关系及同模型ValueFun差异接回原expressionChanges/relationChanges/fieldExpressionChanges；其他模型输入取值引用尚不在本来源owner可写域，遇到明确阻断，不夹带保存。此项保留实际合同差距，不能宣称所有跨模型输入迁移已支持。
- 最新root typecheck2（workflow-operation-source-strategy-typecheck2.log，exec86903）实际exit0；初轮typecheck新candidate values类型缺DataRow索引已修。受改全量lint首轮2诊断（requestType展示fallback、字段可选链）已修，最后两公共文件lint2实际exit0；全量最终lint和最终生成/build/整批回归仍待本卡收口。
- 精确下一段：将query-source-edit及source-node-commit共用为模型来源业务编排，增加明确operation入口，按node.dataOperateModId锁定；修复入口允许旧requestType，执行仍严格。操作inputTarget回调须沿原视图确认拟字段/值函数/Filter及删除依赖（使用新scoped reference checker，before原文精确匹配），不可用query-output生成器。共享目标先原分量fork，确认后只改当前节点dataOperateModId；未知来源/节点批次只核原捕获。原生source UI仅table、隐藏同步/输出列选择、用标准按钮绑定原DataView触发显式Filter清空。随后真实wangtao CRUD/整流、独立读业务结果及实例、精确清理；无新夹具或业务执行进程，历史marker仍禁止重放。
- 浏览器状态补充：当前listTabs确认tab1仍为已登录应用列表，但本轮markHandoff返回browser.user不可用；已按browser-troubleshooting核验，不把失败标记说成已保留。未重登、未更换浏览器或导出令牌；若后续tab清理，沿同一浏览器重开正常登录。

### 2026-11-04 操作节点卡续行：换目标入口及提交前核验

- 已核当前工作区，操作换目标已接共同来源owner及原生入口：WorkflowModelSourceEdit / WorkflowModelSourceNodeCommit按明确operation定位dataOperateModId；操作字段保持inputParams，不生成查询输出。共享定义沿原fork隔离后只改选定节点，保留其他节点及原模型；SQL候选、显式Filter清空、取消及来源/节点未知捕获恢复的现有测试留在同卡。尚未提交，不称整卡完成。
- 复核权限前置缺口：服务端正式权限响应移除dataOperateModId可写后，isolate仍返回新模型ID，新增测试真实RED。修复为fork之前检查原节点editActionState及将改绑字段权限；操作候选及提交前再次检查，仅在模型身份变化时要求改绑权限，不扩大普通独立模型来源保存的权限范围。证据workflow-operation-isolation-permission-{red,green}.log；整文件34通过。
- 复核消费者竞态：预览后仅在后端添加新消费者、不刷新页面，旧逻辑仍保存MODEL，新增测试真实RED。来源计划assertCurrent现以私有正式节点DataView读取选定节点及目标模型消费者，核完整回读、原节点业务投影、当前已知消费者身份集合；变化拒绝并要求重新打开确认隔离范围，finally释放私有视图。查询及操作共用此核验，未新建写通道。证据workflow-operation-source-consumers-{red,green}.log；整文件35通过。最后读取与实际写入间仍无后端原子条件提交合同，不能宣称事务隔离。
- 当前尚待闭合的审查项：实际来源变化对Join/PId/ForeignKeyFields及不透明回调配置的结构依赖；无模型Filter的其他模型字段ValueFun依赖读取；节点首次正式回读须与数据库阶段已确认目标合同钉定；SQL目录唯一持久键与所选目录身份一致性。此前交接提到的三个竞态测试并未实际落盘，本续行已核对并独立新增上述两个RED，不引用不存在的日志。
- 根项目typecheck终态exit0（workflow-operation-source-preflight-typecheck.log，exec52409）；最终ClassModel生成、全量lint/build、真实wangtao CRUD/整流、独立读取及精确清理仍待完成。本续行无实服写入、无新smoke夹具、无提交/推送，历史marker不得重放。

### 2026-11-04 操作节点卡续行：正式目标合同与指定账号新夹具

- 上轮为进展：权限前置及消费者回读各经RED→GREEN。本轮继续原卡，不将局部绿测缩为全目标完成。
- 首次节点回读竞态已复现：数据库确认NextSource后、workflowSourceCommit首次读取前仅后端改MetaName=ThirdTarget，旧逻辑仍改绑成功。现WorkflowModelSourceNodeCommit必传WorkflowConfirmedSource；在来源owner完整回读成功时只捕获一次模型与所属字段只读证明，所有首次/提交前/派发后读取逐字段核对，恢复不替换证明。外部恢复原NextSource后只续原节点写入、不重存来源；对应RED→GREEN两文件46通过。
- 操作prepare新增purpose=operation-target，创建与换目标共用实际SourceReader及既有readTableTarget，核DbId+MetaName唯一来源、DbName、所选目录ID及可见源元数据。目录ID唯一而持久执行身份重复的真实Reader测试RED→GREEN；既有查询来源不改变策略。无新HTTP协议。
- 显式操作换源在私有字段视图读取当前工作流模型字段，补无模型Filter的其他模型GetTableField依赖；明确映射不能夹带改写其他模型字段，诊断保留，普通保存不全读。跨模型无Filter引用测试RED→GREEN。实际来源变化时，目标/模型关系端点/PId命名子模型的JoinType、JoinFilter、PId、ForeignKeyFields、RequestComplete、items及增改删API已有配置明确阻断，未发明迁移或执行语义；无关模型不阻断。结构配置8反例及端点/无关3例通过；此类迁移能力尚非已实现。
- 独立只读复核又发现两项Important，均已RED→GREEN：去掉节点owner重复的原始字段顺序证明，沿同一排序合同核验集合；fork前先正式回读原节点/消费者，再复查本地写权，避免别的客户端已改绑原节点仍写隔离副本。两文件最新60通过，最后6文件214通过（workflow-operation-current-card-regression.log）。根typecheck与受改全量lint实际exit0，build:fe已exit0；正式ClassModel终态exit0并仅恢复121份语义等价噪声，真实合同保留；指南查询正在沿同一脚本执行。
- 指定领码科技/wangtao已重新正常登录，正式AppWorks导航进入数据工作流目录。账号只读预检28读0写，操作/实例表来源及业务目标读取confirmed（workflow-operation-wangtao-preflight.json）；新夹具原生预检18读0写，明确身份API、创建字段权限及停用状态通过。凭据与token仅RAM管道，不写凭据文件；不重用旧NewApp结果作本账号证据。
- 新夹具唯一意图workflow-operation-live-fixture-checkpoint.json：marker=SMOKE_DATA_CHAIN_OPERATION_1793786434946，workflowId=673B1CC678BA4666B4BE451E4D138FDF，workflowKey=SM38FDF，startNodeId=BF0887E90116335AEEC83A674B52226A。原进程5530已exit0，定义/同ID参数/开始节点3写均确认，独立原生新实例39读核对成功、unknown=false、lifecycle=created。不可重建或重放create。原生目录已刷新看到该marker并进入设计器，当前仅打开新增add来源选择并筛选Base_InterfaceProvider，尚未确认来源或创建模型/操作节点。
- 当前浏览器2/tab2为指定账号原生设计器；上轮tab清理已确认列表空后才新开。目录createFlow仍明确“业务编码生成能力尚未确认”，本烟测显式隔离夹具不充当目录新增功能已实现的证明。后续须完成三类操作创建/取消/重开/配置/换源删除与实服CRUD/整流消费，独立回读及精确清理所有该marker资源后收口提交推送。无当前实服业务CRUD执行，不称整卡或20包完成。
- 原生add预览已完成并明确取消，独立18读0写确认仅开始节点1、模型0、字段0；保留workflow-operation-cancel-independent-read.json。真实预览发现rowid虽为inputParams仍显示输出，补三种操作创建断言均真实RED；创建策略显式IsOutput=0后49测试GREEN、对应ESLint exit0。重开原生预览已实见“rowid / 来源入参 / 是主键 / 否输出”，不把旧输出标记当已核定操作输出。
- 新add唯一意图workflow-operation-add-create-intent.json，modelName=SMOKE_OPERATION_ADD_673B1CC6、来源Base_InterfaceProvider/747639AF23E2467FB5D8DB0E4CAD97B6；点击创建仅一次。页面报Network Error及“模型来源查询已失效”，随即独立探测127.0.0.1:5273拒绝连接，本地前端监听实际消失。未重点击，未将错误猜为后端缺口。只启动前端：首次默认localhost仅IPv6可连、127仍拒绝，原exec83885经CtrlC确认终态exit1后才以pnpm dev --host 127.0.0.1重启；当前exec25424仍为前端服务，log workflow-operation-live-dev-ipv4.log。未启动/修改/部署Java后端。
- 前端恢复后同账号inspect进程exec52456实际exit0，18读0写、inspection-confirmed、error空，testedAt=2026-11-04T10:09:02.487Z；原工作流仅开始节点1、模型0、字段0，证明本次创建未落库而非推断。保留workflow-operation-add-attempt-independent-read.json，原意图phase=confirmed-not-created。后续可在同一夹具用新明确意图继续，不重放该意图或重建基础夹具；无未知保存owner，未执行业务CRUD。浏览器重连可能重建前端宿主，不称原owner恢复验收。
- 最后门禁：6文件214通过后，执行资源包独立15通过；输出标记修复另整文件49通过。当前卡typecheck、受改全量lint已exit0（在最后单行输出标记修复前），标记修复对应lint另exit0。ClassModel正式生成31.6秒exit0，指南查询exit0，仅恢复语义等价产物121份；最终完整门禁仍待本卡实服闭环后收口。基础夹具lifecycle仍created，待完成操作与运行、独立回读、清理再提交推送，整目标保持active。

### 2026-11-04 操作节点实服检查点：CRUD、修正定义整流、换目标和精确清理

- 上轮为实际进展；本轮核验前端5273为200且exec25424仍活跃后继续同一673B1CC678BA4666B4BE451E4D138FDF夹具，未重建基础夹具或重放旧failed add意图。浏览器临时tab已清理，脚本通过PageRuntime、正式场景和原生业务命令执行后续实服检查，不把脚本当另一业务数据链。
- 原生openWorkflowOperationNodeCreate连续创建add/edit/delete：workflow-operation-nodes-create-intent.json及live-nodes-audit记录75读6提交、unknown=false；独立新实例确认3模型/78输入字段/3操作节点（加原start共4节点），dataOperateModId精确指向相应模型，requestType一致、ValueFun空、IsOutput全0、output_mapping=[]。节点ID依次313AB51926C88666D3F145B6AF2E7D72、FFCFE6169C4A4E8D86B9526C1D388A7B、3AC6A2D38FF5396C713E56AF379D7750；模型ID依次8FF3F8B7B8ED42000F448E800869FACC、D0739BF663F7C5E14F36DE668EBBF6F8、535935938364B1ABE31C5CC9C0A78566。
- 原saveWorkflowOperationFields / cancelWorkflowOperationFields实服51读3提交：三类均先编辑取消并正式重读无ValueFun落库，再配置常量保存，独立新实例逐字段核相同原文。workflow-operation-config-intent.json记录业务目标rowid=4E5CBD485E2440EFBD305C364565993E，Name为本marker_BUSINESS；新增description=operation-created、编辑=operation-edited、删除只配置主键。没有改其他业务记录或创建新物理表。
- 单节点执行沿WorkflowExecutionResource→DataSet命令保存→正式prepare，共3次POST且retry=0。先创建2个同夹具正式查询模型观察实例；首次预检因未正式输出node_id而在0次执行时失败，保留原审计（workflow-operation-crud-observer-preflight-failure.json），只补这2模型的必要IsOutput再接续，不重建。最终89读2次观察字段提交、executions=3、unknown=false；add/edit/delete均SUCCESS/count=1，每步独立业务查询确认新行存在→description实际改变→行不存在。单节点测试实读两种实例表均0，未猜造实例。
- 初次整流准备真实保存end节点4827845E87EE87F1C6F7BDBA0F24C902及4连线，整图5节点。使用[{}]非空启动行时，实服1004“数据库ID或名称不能为空”，原命令0224e342-5eaa-4d5e-853d-0aae83936988保持unknown，禁止重放。15读0写独立确认此时业务行、5节点范围的实例记录及该工作流实例均0；Java参考reloadStartDataByPrimaryKeys在非空且非time/delete时先按dbName/tblName取主键，与空触发表事实和实服错误相符，仅记录为源码归因，不充作服务端执行查询协议。
- 补前端真实断点：WorkflowExecutionContext.load接本次实际启动行，非空、非time/delete且缺dbName/tblName在POST前报错，UI prepare传解析后的input；空数组、time、delete及正确触发表保留正式合同。5例1RED/4GREEN→全GREEN，两文件94通过。不是通过自动换成空数组避开业务启动。按原触发表选择器applyWorkflowTriggerSelection保存真实DB/表，并经独立回读；用正式provider DataView创建本夹具独立STARTUP行，再以其真实主键建立新的修正定义测试意图（workflow-operation-full-flow-v2-intent.json），不重发原未知请求。
- 修正定义新整流实服71读2提交、executions=1、unknown=false：5节点SUCCESS/complete，真实启动行被服务端读取，操作业务行最终不存在。独立查询确认5条SUCCESS节点实例，同一workflow_instance_id=FCF1C91EB04447DA81D50D9DFC8B7D48且节点身份集合完全吻合；流程实例表0。Java参考中该测试接口创建virtual实例，与实读相符，但生产流程实例持久化未据此验收。原unknown历史没有改写为success。
- 三类操作换目标与删除实服452读6提交、unknown=false（workflow-operation-live-source-delete-audit.json）：均先预览Base_JsonData取消并独立确认旧provider/26字段；重开后明确移除新目标不存在的旧字段，保存并独立确认同模型ID、requestType和dataOperateModId，14个inputParams/非输出字段及节点output_mapping=[]。再逐类stage删除→cancel→独立存在，重新原命令stage/save后分别确认节点/模型/字段/关联连线均缺失。没有执行新JSON目标上的CRUD；本轮真实CRUD与完整整流针对provider目标，不能把换源后的定义回读说成新目标CRUD执行。
- 精确清理实服111读5提交、unknown=false：删除明确属于新成功实例的5条节点记录，独立两实例表0；删除本夹具STARTUP行，独立确认STARTUP及操作业务rowid均0；删除2观察模型及所属字段、start/end；再删除同ID参数及工作流定义。各阶段和最终独立回读均缺失，布局文件未创建且正式布局视图0行。workflow-operation-cleanup-intent.json phase=confirmed，基础checkpoint.lifecycle=cleaned。确认所有该夹具资源缺失后，校验原unknown进程11192确为本次full-flow runner才停止其RAM保留进程；原命令ID及unknown结果继续保留在证据，不宣称取消、回滚或核验成功。
- 最终门禁实际范围：输入检查后6文件219通过，执行资源包15通过；根typecheck、lint和build分项运行。完整pnpm verify首轮在AI codegen规则失败34项；AST读取同文件HEAD 81b74dd91证明其中29为存量，本轮5新增已消除（来源比较共用无断言函数、内部模型scope及输入校验改命名参数、列类型从DataView正式属性派生）。再次扫描current=29、baseline=29、added=[]，未改门禁或加allowlist。修复时漏了2处DataColumn类型引用，typecheck明确失败后已补齐，正在最后重检；不能引用先前类型检查代替当前结果。
- 全量pnpm test --run首轮出现包括本卡UI在内的15秒超时/其他失败，未取得全量通过；保存失败日志后明确停止。相同超时和断言、maxWorkers=2的全量运行长时间停在tests/runtime/page/design/native/data-space-design-page.test.ts，观察到worker替换，仍未形成终态测试报告；仅短暂检查本机自有Node测试worker文件名，不检查账号/环境凭据。确认本次bounded根PID27756的命令身份后停止该测试树，未停止其他用户测试。全量测试仍属未完成门禁，不认定存量/资源原因已经证实。最后对当前源码6文件、maxWorkers=2重新运行，219全部通过（workflow-operation-checkpoint-regression.log，27.2秒）。
- 用户目标仍是完整20业务包迁移，本检查点不充作全仓、完整1:1页面或所有目标验收。29条既有编码规则及全量测试未通过保留为公开缺口；按用户要求保存可复核提交/推送检查点后继续沿唯一台账推进，不另起总计划。当前无实服测试资源残留、无新的业务执行、无运行中的未知测试进程。
- 检查点最后复核：typecheck2、全仓lint、build:fe、6文件219、ClassModel合同4文件49均真实exit0；ClassModel最终生成30.4秒exit0，正式指南重查。仅恢复120份完整JSON语义等价的编译噪声，真实合同和JSDoc保留，暂存检查点49文件而非生成时的169噪声文件。独立复核未发现新的Critical/Important。严格ClassModel零缺口检查另失败：原HEAD gate=684，先发现本轮3个新增及3个改名构造说明缺项，补齐源码职责/边界/AI用途及类型/构造JSDoc并正式重生后current=681、added=0；未改门禁、未手改生成物，681存量缺口仍公开保留。
- 脱敏复核证据保存到evidence/data-chain-smoke/2026-11-04-workflow-operation-live-checkpoint.json，含实服阶段身份/计数、原unknown与新成功意图区分、清理结果、原审计SHA-256及未完成门禁；不含密码、token或业务认证值。原始可用文件仍在artifacts/data-chain-smoke对应命名路径。按用户持续提交/推送指令，仅提交此可复核中间检查点，不宣称CONTRIBUTING全仓verify/test已通过或全20包可交付；后续先处理未完成门禁和换目标后的运行消费证据，再继续完整迁移。
- 代码检查点已实际提交c3b523b3256ade55c3349997686e2b0dc7923a26（49文件），push origin HEAD:1031实际exit0、远端接受81b74dd91..c3b523b32，随后HEAD...origin/1031为0/0、工作区干净。推送原始回执workflow-operation-checkpoint-push.log。此行只记录可复核检查点，不核销上述全仓门禁、换目标后CRUD及全20包剩余范围；下一轮不得重放已cleaned的本夹具或任何旧意图。

### 2026-11-04 换目标后的实际运行消费补验

- 上轮为进展，已核HEAD=4d40a5979且工作区干净、5273为200、旧673B夹具lifecycle=cleaned。本轮另开唯一新意图，不重放旧夹具、旧unknown命令或旧创建：workflow-operation-swapped-fixture-checkpoint.json，marker=SMOKE_DATA_CHAIN_SWAPPED_1793790650674，workflowId=9788734DB45C479AAE5767CF491B48AB，startNodeId=5553B03E2CBAE765440543C0806FC2FC，workflowKey=SMB48AB。创建39读3提交及独立回读confirmed，指定领码科技/wangtao凭据仍仅RAM管道。
- 先按真实SQL来源核Base_JsonData唯一身份81F00D878D684AE9A7E077578F04249E、DB=EBEFF17BBB6443B185D6FB32FF69F0BB/QYVirtualPlat：10读0写，14物理字段，唯一业务主键rowid，名称字段小写name。本样本验证该SQL表行操作，不充作JSON文档内容/文件保存验收。
- 原生节点创建75读6提交：3个新provider目标模型/78输入字段/3操作节点均独立确认。随后通过原换目标命令逐类换到JSON目标，203读6提交：明确移除不存在的旧字段、保存并重开14输入字段；在新name输入上编辑→取消→正式重读未落库，再保存新目标常量配置并独立重开。全过程unknown=false，无新查询/保存旁路。审计workflow-operation-swapped-{nodes,config}-audit.json。
- 两次烟测准备失误如实保留：独立JSON查询投影漏继承排序createtime，DataView在派发前拒绝（6读0写0执行）；补齐同一正式投影后7读0写正式查询成功、目标rowid不存在。另复制脚本时误把元数据Name替换成业务name，2个观察模型已创建后准备输出列失败（42读2提交0执行）；修正后沿原2模型补必要输出，未重建。分别保留business-probe-original及swapped-observer-preflight-failure。没有把这些准备失败称后端缺口，也没有放宽DataView校验。
- 换后目标单节点真实CRUD最终89读2次观察字段提交、executions=3、unknown=false：add/edit/delete各一次SUCCESS/count=1，独立JSON目录DataView逐步确认同一新rowid在Base_JsonData存在、description由swapped-created变为swapped-edited、最终不存在；name精确为本marker_ROW。证明服务端真实消费了换后的模型及字段，而非只看前端预览或旧provider数据。
- 新整流从一开始沿正式触发表选择器保存Base_JsonData，并用原JSON目录DataView创建独立STARTUP行（只作SQL行，不保存文件）。定义、5节点4连线、真实启动行分别独立重开后派发一次：91读7提交、executions=1、unknown=false，5节点SUCCESS/complete；实读同一workflow_instance_id=72B54542227746B68D4D71657B1C2ADB的5条SUCCESS节点记录，操作行最终0，流程实例表0仍按测试接口边界披露。没有先发空触发表请求或用空启动数组回避读取。审计swapped-flow-audit.json。
- 消费后3类节点沿原删除命令120读3提交，各确认模型合同与14字段范围、保存并独立核节点/模型/字段/连线缺失；再111读5提交精确清理5日志、JSON STARTUP行、2观察模型及所属字段、边界、参数与定义，最终独立缺失。新checkpoint.lifecycle=cleaned、cleanup phase=confirmed、unknown=false；不得重放。新证据evidence/data-chain-smoke/2026-11-04-workflow-operation-swapped-runtime.json含各阶段身份与原审计SHA-256，旧检查点的“换后CRUD未测”仅对旧轮次成立，本补验关闭该项，未核销20包或完整视觉对照。
- 全量测试停顿判断纠偏：原文件data-space-design-page.test.ts实际含379项。先隔离首例1/1通过，再以单worker逐例日志运行完整文件，379/379全部通过，336.09秒（其中测试322.81秒）。事实表明原先静默不足以推断卡死；原full-suite中断及超时失败记录仍保留，不能改称全量已通过，下一次全量应据逐例进度等待，不按静默重启。
- 对本卡已证实存量门禁做两处等价收敛：WorkflowModelSourceEdit私有构造将四原DataView集中为命名views，保持同一引用/生命周期；workflowModelFieldScope用逐项检查的原生getView返回取代元组断言，不另建状态或保存。改前2文件60通过，改后3文件114通过；typecheck、定向eslint、build:fe均exit0。编码规则由29降至27，未改门禁或加豁免。正式ClassModel重编exit0，完整JSON语义等价恢复121份噪声，仅保留真实source manifest；guide schema检查通过。全仓门禁及完整20包仍未完成，操作运行消费只按上述实服范围核销。
- 上述5文件检查点24bd63b84实际提交并推送origin/1031，HEAD...origin/1031=0/0，工作区干净。随后保持源码冻结，以双worker逐例日志完整等待根测试终态：440文件中439通过/1失败，8034项中8033通过/1失败，994.78秒、exit1；唯一失败为lowcode-runtime-scenario-loader的命名子视图完整父计划。单文件重现33通过/1失败；溯源为资源关系夹具被该用例扩成Navigation计划时遗漏正式SQL DbId、直接父PId及ForeignKeyFields。只在此用例补足3模型的正式元数据，未改生产守卫、共享夹具或断言，随后34/34通过，定向eslint及diff检查通过。证据evidence/data-chain-smoke/2026-11-04-workflow-full-suite-checkpoint.json；没有将全量失败报告抹掉或将定向重跑冒称完整重跑，全量修正后尚未重跑、27编码规则和完整20包仍开放。
- 下一业务断点只读核查：固定参考1147b00的DataWorkFlow.create先用固定规则E06753D019382D5E479264B70258ADE0经公共businessCode.assign领码，再正式创建；本仓目录createFlow仍明确拒绝，现有底座未找到相同公共能力。Excel参考也复用该能力。后续先核当前部署合同、领码副作用与失败/未知结果，再在同一数据层接入；不能以手工烟测短码或随机workflow_key充作目录新增已完成。

### 2026-11-04 操作删除及执行目标的正式快照纠错

- 当前HEAD=f0497324e，开始时工作区干净。只读编码预检workflow-code-preflight.json：10读0写0领码，固定方案存在于原00BE应用，按D99执行应用过滤0行、精确ID正式查询1方案/2分段。Java参考首次领码须业务行已存在，与参考前端先领码后创建冲突；本轮未调用领码、未创建业务占位，不将源码推断当部署合同。
- 独立复核发现：删除stage到save期间远端可新增共享消费者/边；保留merge.input_mapping顶层rowid引用未检查；执行前可能使用本页旧node_type/dataOperateModId而服务执行远端新目标。以上属当前链实际缺陷，优先于继续旧基线验证。根全量workflow-full-suite-fixture-corrected.log原exec56192在持续推进时明确Ctrl-C停止并收exit1，随后无vitest/tinypool进程；不是静默卡死判断，不称通过。
- 本卡实施：先加远端变更0写/0执行反例；删除prepare以原SPARK data私有查询核原已读取的结构依赖快照/权限并保留可取消暂存，merge只解释顶层表项rowid，不误认Fields中的字段ID；执行前正式重读目标节点及整流图/定义，变化拒绝并要求刷新。继续同一DataSet和保存责任方，不扩普通保存全扫描、不造并行owner。按RED/GREEN、关联回归、实服精确夹具和独立回读/清理、正式生成及提交推送验收；服务无条件写的请求间竞态边界继续披露。
- 定向删除/执行首轮18文件298项、平台执行15项通过；新增依赖时序复核又发现单节点仅比较目标而沿用旧祖先/共享消费者，以及物理来源读取期间目标改绑。增加6例：远端边删除、祖先输出移除、共享消费者新增、定义变化、晚到改绑、远端与页面同步刷新。前5例旧实现均接受（其中定义夹具由非投影旧字段纠正为正式tblid），late-refresh独立RED复现。最终操作校验捕获首轮定义/全节点/边的不可变投影与查询合同，各正式重读前后及末轮沿同一签名校验；不随页面刷新重置基线。限定复核未再发现Critical/Important，未将源码复核冒称实服或独立测试。
- 新实服夹具8C39AD73C4A24A74B60D737880ECB19C，双客户端guard 92读4提交0执行、unknown=false：远端改node_type时旧页面拒绝执行，恢复后独立核验；删除stage后新同模型消费者阻止提交，原暂存可取消，新增共享节点精确删除且原操作节点仍在。预备脚本相对URL失败0读0写0执行保存为原审计，仅在精确空状态允许恢复，不重放已提交步骤。来源只读10读0写；三目标换绑与取消/重开211读6提交；新目标单节点134读4观察元数据提交3执行、unknown=false，add/edit/delete各成功，独立业务回读最终不存在。目前继续本夹具整流及清理，未清理前不得称闭环。
- workflow-stale-target-full-suite在本卡追加复核期间仍持续运行，未按静默中止；因随后生产源码和测试继续修正，该次仅记中间基线检查，最终冻结版本须另有完整终态。冻结关联测试、typecheck、eslint、build和正式ClassModel生成正在收终态；全20包、目录正式编码领用、完整视觉对照及全仓门禁继续开放。
- 最终冻结关联18文件304项通过；typecheck、定向eslint、build:fe、正式ClassModel重编和guide jsonSchema门禁均exit0。生成产物仅保留实际manifest与现存dispose指南缺口行位变化，未新增语义缺口或手改合同。verify:ai-codegen仍26项违规、exit1（未改检查器/豁免）。
- 新夹具整流120读7提交1执行，五节点成功且同实例独立回读；3操作删除141读3提交，各独立核删除；最终111读5提交清理5日志、启动行、2观察模型及字段、边界、参数与定义，checkpoint.lifecycle=cleaned/cleanup.confirmed/unknown=false。证据evidence/data-chain-smoke/2026-11-04-workflow-operation-concurrency-runtime.json保存源码与审计SHA256、明确SSR/非原子及SQL行边界，不重放本夹具。
- 中间全量workflow-stale-target-full-suite已完整收exit1：440文件439通过/1失败、8055项8049通过/6失败，1036.96秒；仅失败本卡新加6个时序反例（该worker仍使用其启动时旧生产模块）。记录为修复过程RED/中间基线，不宣称最终全量通过。当前源码已冻结，另启动workflow-stale-frozen-full-suite.log完整验证；等待终态，不因静默重启。
- 冻结期间仅只读查询当前部署OpenAPI：/api/v3/api-docs正式返回GetCodeString和TestGetCodeString路由、业务行ID及方案ID参数；保存workflow-code-openapi-preflight.json，1读0写0领码。它证明接口已登记，不证明支持先领码后新增，也不消除原Java参考的已存在业务行前置冲突；未调用有分配副作用的GET或测试POST，目录新增仍明确开放。
- 用户已明确确认三条均沉淀；按knowledge/README.md格式写入knowledge/page-design.md：结构删除派发前正式引用重核、执行首轮不可变合同、merge顶层与字段rowid语义区分。追加notes/ai-code-metrics.md过程度量；两者为赋能层记录，不替代产品源码或本唯一实施台账。未写入个人memory目录。
- 最终冻结全量workflow-stale-frozen-full-suite终态exit0：440文件/8055项全部通过，1004.75秒；两生产与两测试SHA256仍与实服证据捕获一致。已将全量结果与原日志SHA256写入concurrency-runtime证据并更新度量。当前完成本卡执行/删除并发纠错及知识沉淀，不核销全20包；26项编码规则、目录正式领码、新增完整产品闭环及视觉验收继续开放。下一步仅提交本卡10文件并推送1031，不重放已清理夹具。
- 本卡10文件已实际提交14825165f并推送origin/1031；推送后核对HEAD...origin/1031=0/0、工作区干净。三条用户确认知识与度量、实服清理证据均随同提交。完整目标保持进行，续做时从本节开放项及20包主表读取，不因本卡全量通过而宣称全产品已交付。

### 2026-11-04 正式领码顺序的实服核验与隔离观察清理

- 上轮为实际进展（并发纠错、8055项冻结全量通过、实服清理、三条知识及14825165f/be6f4f339推送），完整目标仍active。本轮起始HEAD=be6f4f339、工作区干净；先验证真实服务的目录新增前置，不把本地Java推断或OpenAPI登记当运行结果。
- 只读正式来源预检12读0写0领码，确认Base_CodeAndBusInfo及Base_CodeSerialPerform各唯一来源、均16真实字段。随后通过原LowcodeDataSpaceCatalog和原模型创建/DataView提交链创建隔离datasource空间236B4D5F5ED78CF51E328782A8D6805A及Allocation/Sequence两模型、32字段，60读5提交、unknown=false；模型与空间独立回读，运行观察用原生DataSet装配，无pagedata文件或第二查询owner。
- 一次关闭重试的实际GET /api/Codeing/GetCodeString/{业务行ID}/{方案ID}：规则E06753D019382D5E479264B70258ADE0，新目标7B69834627B74534AEE3DCC45E092EDB在正式工作流查询中不存在；服务明确返回“业务表数据为空!”。23读0 CRUD写、领码请求尝试1次/成功分配0次；独立正式分配查询前后均0条，流水前后均1条且完整投影相同，unknown=false。没有新建空编码/随机业务编码的占位定义，没有调用示例代替正式编号，也没有重置或回滚流水。
- 精确清理48读2提交：2观察模型、32字段及datasource空间已独立核空，fixture.lifecycle=cleaned、cleanup.confirmed、unknown=false，所有进程已正常终态。禁止重放本轮意图或复用该空间/目标ID。证据evidence/data-chain-smoke/2026-11-04-workflow-code-allocation-contract.json包含前后流水SHA256及7份原审计SHA256；SSR不冒称浏览器1:1。
- 当前服务确实要求业务行先存在，与固定参考1147b00前端先assign后create冲突。部署OpenAPI仅有Workflow测试/运行入口，尚未确认能完整创建并领码的公共命令；发现internal/ai/platform-tools/invoke明确要求委托令牌和三项内部HMAC签名，未调用或绕过。GetCodeValue仅见本地参考，不作为已部署完整创建方案。目录createFlow继续明确报缺口，未用前端临时流程绕过；config/pages/structured-config/workflow-catalog/README.md已纠正仍称运行前置待确认及旧触发只读/待授权的说明，历史证据保留范围。
- 下一连续工作仍在同一数据工作流包：核copy/merge完整创建、配置、取消、保存重开、删除及实际消费。初读固定参考merge包含顶层节点rowid/pid/Name/JoinFilter/JoinType及Fields字段身份、别名、输出选择；后端参考merge执行归服务端，不在浏览器实现join。API_CALL在所读参考函数中是开始/结束节点占位类型，不能据此发明一个新接口节点协议；接口来源查询与独立动作按实际消费者再核。按原语义→DataTable/DataView→ClassModel目录/概要/指南→原路径标准组件→完整真实结果推进，不另起总计划，不因领码一项服务缺口停止其他可实施业务。

### 2026-11-04 copy 实服执行合同核验与清理

- 上次知识确认只核对已有提交，没有推进产品迁移；本轮实际推进为核清固定参考的copy合同冲突并取得实服证据。HEAD=f042914a1起始干净，产品源码未变；没有新增owner、绕过SPARK data、修改参考仓或Java。固定参考1147b00的applySourceSelectionToNode把目标写成config.targetDatabaseName；Java参考WorkflowExec读取targetDbName，并按requestType=copy查询来源模型。Java只作参考，下面真实结果才界定实际服务支持范围。
- 新隔离停用工作流8942DDDD4FA243D08D46D689DA0367CD，marker=SMOKE_COPY_CONTRACT_1793799775958，SM367CD仅为明确烟测编号，不是正式领码或目录新建实现。原Catalog/PageRuntime/DataSet创建定义、同ID参数、开始节点39读3提交并独立重开。沿原openWorkflowQueryNodeCreate创建来源模型A4E62F97A6D5BF6C5ED12AAE0A29ABD9及节点7DD9EFC28EC20C7996CCF12CE912314D，再在原DataView保存正式矛盾过滤（同一rowid同时eq/ne同一值），独立回读后查询单节点SUCCESS/count=0/output=[]；仅通过空来源后才测试copy，不从现有业务数据抽样执行迁移。
- 原样参考目标配置、node_type=copy及requestType=copy保存重开后，一次正式runSingleNodeTest返回[1004]“节点目标配置错误”。WorkflowExecutionResource将该HTTP错误保守记为未知：命令d5d2d8fa-f736-45ae-bfd9-1a160fe283b8保持unknown，原审计48读5提交2执行，不重发、不改写成功，不把错误文本当作已确认回滚。原审计及RAM捕获保留至后续独立核验和清理完毕。
- 修正意图单独建立workflow-copy-canonical-probe-intent.json，先独立确认原模型requestType、Filter、节点与错误配置未变，并以JSON目录正式DataView再次查询同一矛盾过滤，countReported=true/total=0。只改当前节点config为targetDbName=QYVirtualPlat、targetTableName=Base_JsonData、size=1，保存并新实例重开后发一次新命令：30读1提交1执行、unknown=false、SUCCESS/count=0/output=[]；随后独立空来源查询仍0。不重发原未知命令，不因成功新意图核销原错误历史。空来源证明该组合被服务接受，不证明有数据迁移、首批返回、分页全写或字段覆盖规则已验收。
- 原模型新增owner创建2个观察模型2743C228D00790AB1934194ED39CDACF、22D111A44B0C33B0B88260A3C726474D，必要输出字段沿原DataView保存；44读4提交0执行，正式模型绑定运行查询确认本流程及2节点范围的Base_Workflow_Instance和Base_Workflow_NodeInstance均0，countReported=true。未靠Java推断代替日志清理核验。
- 精确清理47读3提交、unknown=false：同一SPARK data删除2节点、3模型/45字段，独立确认元数据缺失，再删除参数及原定义；最终所有目标独立缺失，fixture.lifecycle=cleaned、cleanup.phase=confirmed。所有正常runner终态0；确认旧26428进程命令确为本次unknown probe且清理完成后，仅停止其RAM保留进程树，wrapper终态1按人工停止记录，原unknown未改为成功。不得重放本轮任何意图或复用已清理身份。
- 证据evidence/data-chain-smoke/2026-11-04-workflow-copy-execution-contract.json包含4产品源码SHA256、10原审计SHA256、不同意图/结果、实例及清理身份。SSR不充作浏览器1:1；没有产品代码修改，因此不重复全量8055项、构建或ClassModel生成。本轮验证JSON、哈希、源码未变、diff与提交状态；26条编码规则及完整20包剩余验收仍开放。
- config/pages/structured-config/workflow-editor/README.md已将早期“节点/执行仍未恢复”放回历史范围，补当前操作实测及copy边界，避免旧记录反向约束实施。下一步按已实证的copy模型/目标合同恢复完整创建与目标选择、取消、保存重开、换源删除及有数据执行，继而merge；不得用本轮空执行或守卫补丁代替这些闭环，也不能将局部证据视作迁移完成。

### 2026-11-04 copy 原生闭环恢复（实施过程，终态见下节）

- 本轮从f267ad767干净工作区连续实施：原模型/节点创建链增加copy来源分支，保留dataModel输出字段及requestType=copy；标准来源候选组件选择目标后只暂存原节点config，取消与保存沿原DataView；查询字段、换源、共享隔离及删除链按copy的node_config归属扩展。执行前复用首轮正式合同与私有模型/字段、真实来源和目标查询，不在浏览器搬运数据。新增copy-target.ts及原路径workflow-copy-target.vue，没有第二份业务草稿或保存器。
- 18文件323项工作流回归、根typecheck均真实exit0（workflow-copy-workflow-regression.log、workflow-copy-typecheck-final.log）；定向lint修正变量遮蔽及Vue可选字段后通过。正式ClassModel生成42.95秒exit0，生成后又修复下述字段引用断点，最终冻结重检、生成噪声等价清理和提交尚待完成。编码规则仍26项，未改检查器或豁免。requesting-code-review技能安排只读复核未发现确认的Critical/Important；提醒实际input预检和输出/目标兼容尚须结合实服合同，不当作已全验。
- 新夹具FB756EE0872549B6B1B051C6BD7D23C4，marker=SMOKE_COPY_LIVE_1793801704178，workflow-copy-live-fixture-checkpoint.json当前lifecycle=created。开始节点身份以该意图文件正式startNodeId为准；copy节点F947DEA11E3C5FA9B0BA42F30BE305B6，来源模型E4312B6CF35FC70148FC5AD57D581961。来源Base_JsonData、目标Base_InterfaceProvider，实际来源预检12读0写。两条隔离来源行137306313A9C4646B10AC6665B0D021D、FA0E1A1B291C4A3B9EB3F5F1D7A38916已正式创建，尚未清理，禁止重放创建脚本。
- 首次配置91读3提交0执行因字段引用检查误将copy静态目标config视为未知下游输入而在派发前阻断，unknown=false；已补已知四目标属性的静态语义，未知扩展仍保守阻断结构变化。1RED→1GREEN；原失败审计不覆盖。新resume意图独立确认原字段/Filter未保存后沿同一模型继续：102读2提交0执行、unknown=false，取消预览/目标/字段均核验，保存重开3输出字段（name别名Name）、限定两rowid过滤与size=1目标后独立创建两来源行。配置审计workflow-copy-live-config-resume-audit.json confirmed。
- 首次有数据单节点执行workflow-copy-live-execute-audit.json：45读0CRUD写、1执行，HTTP1004“Field 'BaseURL' doesn't have a default value”，命令76ceff31-b14d-4007-8159-0aa740118776保持unknown，不重发。RAM保留进程9448/session94625在下述全部清理确认后按命令身份停止，不能因错误文本宣称回滚或未写入。随后workflow-copy-live-corrected-run.mts独立核来源2及目标0，沿原WorkflowComputedFields新增BaseURL常量字段并原查询配置保存、重开，45读1提交0执行、unknown=false；单独的新修正意图未重发未知请求。
- 该进行中记录不声明copy交付、夹具已清理或最终门禁已通过。下一步先核修正审计和目标独立状态，再新执行意图验证两批真实写入/首批返回；检查日志、整流、换源与删除并精确清理本夹具及运行记录，冻结复验后提交推送。所有原始文件以workflow-copy-live-*为前缀，唯一台账继续承接，禁止另起总计划。

### 2026-11-04 数据库表copy双向消费、整流和清理终态

- 本轮真实推进15生产文件、5既有测试文件；原模型创建、字段、来源替换、隔离、删除与执行链直接承接copy，没有新参考仓owner、缓存或第二份可编辑真源。原路径新增workflow-copy-target.vue只编排RendererDialog/Form/Table/FieldText及来源DataView；copy-target.ts只解析/核验物理目标并暂存原节点config。PageRuntime/DataSet/DataView负责正式元数据与命令保存；数据迁移完全由实际后端执行，未修改、启动或部署Java。
- 账号与应用仍按既有授权RAM管道；来源预检12读0写，确认Base_JsonData与Base_InterfaceProvider的正式身份及字段。新停用夹具FB756EE0872549B6B1B051C6BD7D23C4，marker=SMOKE_COPY_LIVE_1793801704178，开始039C59BD2E2E0F43C489405FEF85DC0C、copy F947DEA11E3C5FA9B0BA42F30BE305B6、结束D64D8B425C13882D30085A9220EFADF2；SM编号只用于隔离烟测，不是目录正式领码实现。39读3提交创建与独立重开后，原生copy命令创建来源模型E4312B6CF35FC70148FC5AD57D581961，取消来源预览0写，目标暂存/取消、字段编辑/取消均独立核无落库，再保存重开真实来源、Name别名、两rowid过滤及size=1目标。
- 配置首次91读3提交0执行的静态目标依赖误拦截已按原语义修复；resume独立确认原字段改动未生效后沿原模型继续，102读2提交0执行。代码复核又发现无关/空copy目标被误当执行前置：3RED→3GREEN后，依赖扫描仅识别相关分支已知目标属性的标量值，不校验无关节点执行完整性；目标完整性仍由执行预检负责。字段引用、首次合同、未知回执、取消与原视图身份均保留。复核者只读确认P2已解决，没有实现委派。
- 第一次有数据请求确因缺少目标BaseURL被服务拒绝：45读0 CRUD写、1执行、unknown=true，原命令76ceff31-b14d-4007-8159-0aa740118776不重放、不改为成功。新修正意图独立确认来源2/目标0，再沿原WorkflowComputedFields新增BaseURL常量并保存、重开（45读1提交0执行、unknown=false）。新的单节点意图59读0 CRUD写、1执行、unknown=false，SUCCESS/count=1/output首批1；独立供应商目录DataView确认两条实际写入、Name别名和BaseURL一致，来源两行未变。证明size=1时服务写全部分页而只返回首批，不能把返回1说成只写1或将结构Count当全部写入总数。
- 整流111读5提交1执行、unknown=false：先独立确认已写入两条并仅清除本意图目标行以准备新的完整流程，再正式保存end及两连线、JSON触发表，用实际存在的第一条来源rowid启动。3节点SUCCESS/complete；独立目标再次2行，来源仍2行。实例观察44读4提交创建的2模型沿正式模型绑定查询，确认同一workflow_instance_id=C2A31AA3AA1243B4976EFA75C4160244的3条SUCCESS节点实例，流程实例表0，继续保留测试接口与生产实例持久化边界。
- 换源及目标取消→保存重开→消费同样沿原命令。先取消provider来源预览并独立确认原JSON模型/字段；删除已不适用的BaseURL计算字段后，明确移除JSON来源消失的3字段并完成原来源替换。124读3提交0执行后，烟测误以为会自动引入全部26字段而停止；独立只读29读0写确认实际11个保留字段、模型requestType=copy、同模型ID和节点绑定均正确，原源替换确已完成。未重建或把缺失候选当正式删除；续接显式includeField(Name)，新增所需path计算字段，合计13字段、4输出，再取消并保存JSON目标，148读5提交0执行。新定义重开后，单独反向执行59读0 CRUD写、1执行、unknown=false：provider→JSON同样SUCCESS/count=1，独立JSON两行且name别名/path正确，provider两行不变。此轮验证SQL行，不充作JSON文档内容/文件持久化验收。
- 原删除命令111读1提交0执行，先stage/cancel并独立确认节点/13字段仍在，再stage/save并独立确认copy节点、所属模型/字段、两连线缺失；两侧业务各2行仍在，删除定义没有误删迁移来源或目标业务记录。最后精确清理115读6提交0执行：3条匹配实例记录→独立两实例表0；provider2行与JSON2行分别删除并独立核空；2观察模型/31字段及开始结束节点、同ID参数与原定义分别清理，最终正式查询全部缺失、布局0行。fixture.lifecycle=cleaned、cleanup.phase=confirmed、unknown=false。禁止重放本轮任一意图或复用已清理身份。
- 全部正常runner终态0。核对旧unknown进程9448确为workflow-copy-live-execute-run.mts且清理已完成后，仅停止其RAM保留树，原wrapper终态1按人工停止记录；不据此宣称原请求回滚、取消或成功。独立目标曾核0及最终所有夹具缺失，与历史请求结果未知分别记录。脱敏证据evidence/data-chain-smoke/2026-11-04-workflow-copy-lifecycle-runtime.json保留各意图、实际响应、双向独立业务回读、实例、清理、源文件及原审计SHA256。
- 冻结业务逻辑后根全量真实终态0：440文件8082项全部通过，974.55秒（workflow-copy-frozen-full-suite.log）；当前工作流18文件331项通过，新增27项不累计重叠运行。根typecheck、定向eslint通过。全量运行期间仅补2处模块AI用途JSDoc，没有再改运行逻辑；随后正式重编ClassModel28.13秒，完整JSON语义等价恢复125份生成噪声，不手改合同。语义缺口baseline/current均3641、门禁681、added=0；编码规则baseline/current均26、added/removed=[]，不声称全仓verify通过，不改规则或豁免。最终构建、ClassModel49项及指南/schema结果以同名原始日志和本节后续提交记录为准。
- ClassModel流程：变更前查询DataView、RJsonProps、RDialogProps、RFormProps、RSelectProps、RTextProps、RTableProps目录/概要/指南后生成绑定与代码；变更后正式生成并重查DataSet/DataView、WorkflowModelNodeCreate、WorkflowModelSourceEdit、WorkflowNodeRemoval、WorkflowExecutionContext及标准组件，原始查询workflow-copy-final-guides.json与实现/测试对应于同一证据。所有来源与目标查询仍消费当次正式数据权限，未增加角色映射或借菜单/缓存放行。
- 用户再次强调“通过烟测验证结果”，本节以真实数据写入、独立查询、精确清理和原始审计落实，不以8082项测试替代实服。完整20包目标保持active；当前只验明数据库表copy的本轮闭环，非数据库来源copy、merge完整业务、参考布局浏览器1:1及生产启用/定时仍开放。接续merge先核固定参考的重复rowid后缀、pid层级、输出别名/选择和服务端合并结果：新读TableParamVo按精确rowid构树、WorkflowExec按精确rowid取输入且缺pid父项回退根，仅属Java参考，不能猜截断后缀或当作实际服务已支持，更不在浏览器实现join。
- 最终分项门禁已取终态：build:fe、定向eslint、根typecheck均0；正式ClassModel重编28.13秒0，后续4文件49合同测试0、10类目录/概要/指南查询0、指南JSON schema门禁0。严格ClassModel门禁仍以681失败，编码规则仍26失败，与本轮前逐项/语义一致且无新增，均未改门禁。证据实际核对20份生产/测试源哈希、28份本轮原意图/审计及验证日志哈希，JSON可解析且无认证字段。正式重读不与后端执行构成原子提交，不承诺条件执行或跨来源事务；本次保存可复核检查点继续推进，不宣称完整20包验收。

- copy实现与实服证据已实际提交2f953fae2（31文件，15生产/5测试/7生成合同及文档证据），push origin HEAD:1031真实exit0并接受f267ad767..2f953fae2；推送后HEAD...origin/1031为0/0、工作区干净。该提交是可复核迁移检查点，未核销上述既有门禁、浏览器1:1、merge及完整20包范围；下一轮禁止重放已cleaned的FB756夹具。

### 2026-11-04 merge 参考语义与实服差距核验

- 上轮为实际进展：copy代码/实服/清理和8082项全量已提交推送；本轮起始HEAD=0066a21c6、工作区干净。继续同一数据工作流包，先核固定1147b00参考的根/子输入、Fields输出选择、AsName、JoinFilter及LEFT/RIGHT/INNER/FULL，而不是把参考Vue或旧owner直接复制到本仓。Java仅阅读WorkflowExec、TableParamVo、ConvertCondUtils与GetTableField，没有修改、启动、构建或部署后端。
- 新停用夹具E1191EB8D7A44632B494F2A0FF7EB04C，marker=SMOKE_MERGE_CONTRACT_1793805558797，39读3提交并独立重开。沿原openWorkflowQueryNodeCreate注册2个真实模型及query节点，原查询字段命令发布rowid/name/description三字段；新merge定义和3条原生连线形成开始→A→B→merge，77读10提交0执行，独立核4节点/3边、2模型及正式字段。A节点11C365412FC0911E441A3422CD31F06D/模型D02FB0D6CCAC73A8856E78994D3D60D8；B节点1F4479D6B62CE53D5584D2D8E6857AEE/模型470F12DA1AF257B05B8C321A5360A4C4；merge节点2C6DF9416D80C691785F8D55B97630BF。SM编号只作烟测身份，不充作目录新建/领码。
- 每例只经原DataView改当前merge的input_mapping/output_mapping，DataSet保存并新PageRuntime独立重开后，由原WorkflowExecutionResource命令DataView派发一次retry=0请求。11例231读10定义提交11执行、unknown=false；INNER有/无匹配复用同一正式定义、只改输入，因此实际定义提交10而非11。所有响应status=SUCCESS只是实服执行状态，不等于以下业务合同通过。调用输入是本夹具的合成行映射，A/B正式注册但没有执行实际SQL来源查询，不冒称整流或真实业务数据合并已验收。
- 根投影：声明rowid→aId、name→aName、description关闭，根-only两行仍返回rowid/name/description原字段；全部Fields.IsOutput=0仍返回原字段，Fields=[]也原样通过。两个根相同原输入去重为一行，但别名仍未生效。有匹配INNER时子项bId/bDescription生效，父项仍携带未投影的rowid/name/description。已排除“属性没有送到服务”的猜测：原定义逐例独立核回、同一字段协议在子项生效。不能以客户端后处理冒充服务已遵循Fields与输出目录。
- 连接语义：父K1、子K2无匹配时，INNER返回父项aId=K1而非空；LEFT返回未投影父行；RIGHT/FULL均仅父K1，未保留选中的未匹配子K2，FULL也只有1行。与参考界面四种连接及字段选择/别名存在实际能力差距。当前服务阻断完整merge消费，不向前端加入猜测的新协议或另造join/投影执行器，不将根-only/LEFT子集替代完整目标。
- 身份/层级负例：将顶层rowid改为真实A节点ID加_1、输入仍以真实A为键，服务SUCCESS/count=0；参考重复来源的后缀不是已确认的源绑定，禁止截断、猜重挂或复制输入伪造正式身份。B配置pid=MISSING_PARENT时被服务作为根返回，不代表层级有效；前端须保留并报告错误引用，不能用服务回退根遮蔽孤立项。Fields[].rowid仍是正式字段身份，与顶层节点身份分开。
- 观察与清理：原模型owner再注册2个实例观察模型，44读4提交0执行，正式模型绑定查询确认全部4节点及本流程的两类实例表均0、countReported=true。精确清理48读3提交、unknown=false：3边/4节点/4模型/59字段独立核缺失，再删除同ID参数与定义，最终全部正式查询为空、布局0。fixture.lifecycle=cleaned、cleanup.phase=confirmed，所有runner正常终态0；没有未知命令或RAM保留进程。禁止重放workflow-merge-contract-*意图和复用已清理身份。
- 证据evidence/data-chain-smoke/2026-11-04-workflow-merge-service-contract.json含11例完整声明/输入/响应、10份原审计/意图SHA256、独立观察和清理身份，固定参考及Java仅参考的内容哈希分开记录。产品源码改动0，已复核上轮20份生产/测试源哈希全部未变；本轮不重复8082项、构建或ClassModel生成。JSON、哈希、fixture清理状态、diff及提交状态作为本轮文档/证据检查。
- 后续仍可推进前端配置和其他业务包，整体目标active而非全局blocked。已查当前FieldJson/JsonArrayOutline：outlineChildrenField仅支持嵌套子数组，缺少平面rowid/pid合同；selectedPath/valuePath可定位原JSON编辑域，但不能据此声称平面层级已实现。沿0.4先补当前直接需要的可复用标准能力，再用原节点DataView恢复参考配置/取消/保存重开；merge实服投影与连接差距继续独立开放。没有另起总计划，没有把源码参考或HTTP成功当成完整交付。

- merge实服合同证据已实际提交ccc6b120d（4份文档/证据，产品源码0改动），push origin HEAD:1031真实exit0并接受0066a21c6..ccc6b120d；随后HEAD...origin/1031为0/0、工作区干净。该检查点保留真实服务差距，不称merge已验收；下一工作继续标准平面层级配置能力和其他可推进范围，禁止重放已cleaned的E119夹具。

### 2026-11-05 merge配置所需的标准平面JSON层级（进行中）

- 从fc1aac284干净工作区继续同一工作包。merge实服差距仍开放，E119及此前所有夹具已cleaned，不重放。当前直接缺口是标准FieldJson outline只支持嵌套子数组，不能绑定merge的平面rowid/pid；先补标准层，不在业务Vue维护另一份树/字段草稿。
- 已查当前RJsonProps目录/概要/指南及JsonArrayOutline实现，再扩展outlineIdField/outlineParentField，二者同时配置且与outlineChildrenField互斥。只读投影保留原JSON及原数组下标选择路径，数字/字符串身份严格区分、0可作父身份；重复ID、孤立父项和循环报错，不截断、重挂或回退根。临时DataView仍只作标准字段呈现，没有查询、保存或业务身份。3生产文件/1既有测试文件，尚未接入完整merge编辑页，不声称服务缺口已修复。
- 7RED/2旧GREEN后实现；现JSON六文件123项通过、工作流18文件331项通过，根typecheck通过。正式ClassModel生成45.56秒0，初核语义门禁681→680、无新增缺口（补齐既有JsonArrayOutline模块AI用途）。编码规则仍26；独立只读复核未发现确认的Important/Critical。定向lint、生成噪声等价恢复、最终属性指南/构建及合同检查仍在收尾，最终以同前缀原始日志为准。当前未创建新实服夹具。

- 2026-11-05最终收尾：标准平面JSON层级及工作流只读consumer共4生产/2测试文件；同一nodesKey/input_mapping，无新查询、草稿或保存owner。新增页用例先RED后GREEN；最终24文件455项通过（90.22秒）、根typecheck、6文件lint及前端构建5.20秒exit0。ClassModel正式再生成58.778秒、4文件49合同测试、属性指南及schema通过；继承dataViewKey沿SparkFieldSemanticProps声明查询。恢复124份完整JSON语义等价噪声，保留6份真实生成变更；语义缺口3641→3639、门禁681→679、无新增。编码规则仍26既有违规，未重跑8082全量，不称全仓verify通过。
- 独立只读复核标准能力与consumer均无确认Important/Critical。证据evidence/data-chain-smoke/2026-11-05-json-flat-outline-binding.json含6源码及最终日志哈希；挂载测试不冒称浏览器1:1，无新实服夹具。完整merge来源/字段/连接编辑、实服投影及连接差距和20业务包继续开放。用户确认三条均沉淀，核对knowledge/page-design.md既有三条完整并追加确认说明，避免重复。

### 2026-11-05 merge选中项编辑的后续实施

- 固定参考node-panel源码已核：Fields[].IsOutput以1/0保存，AsName/Description属于选中输入的字段配置；参考mergeSelectedDraft/mergeItems双份状态不迁入。按原DataView字段的selectedPath/valuePath接入，先证明取消、保存重开和未知成员保留。
- 已确认标准缺口：JsonArrayRows当前总是提供新增/删除，rowAdapter.canEdit仅限制新增/编辑而不限制删除，不能用它假称固定来源字段不可增删。下一步先为标准rows补明确操作集合，覆盖界面及实际命令/inline守卫、动态收窄和旧事件；刷新ClassModel后供merge固定来源字段复用。沿同一台账推进，不另起计划，不新增业务owner。

- 实施结果：标准FieldJson新增rowOperations（默认原三操作、空集合全禁、重排独立），JsonArrayRows同时约束界面、实际命令及inline字段；操作集合变化重置未确认上下文，不能扩大原DataView权限或承诺回滚已派发提交。3新增标准用例覆盖固定来源编辑、绕过disabled按钮直接发事件及inline禁改/允许删除；初RED验证新增按钮仍可用，后29项通过。测试曾错误要求只读字段无input，实际组件可呈现disabled input，已按真实合同修正，不改产品只读规则。
- merge选中项字段已沿原input_mapping与valuePath=[选中下标,Fields]接线，UI只保存选择路径；无新增业务草稿、查询或保存owner。Name/FieldType只读，AsName/IsOutput(1/0)/Description可改，来源字段禁止新增删除。未确认行输入期间拒绝切换，节点/空间切换清路径；高级原文编辑与选中编辑互斥。页用例先RED后GREEN，确认取消无写、保存/挂载重开、未知成员/兄弟输入/原字段身份保留；实际服务配置生命周期尚未补验，不冒称浏览器或实服成功。
- 标准能力及consumer分别独立只读复核，无确认Important/Critical；正式ClassModel生成47.085秒，新增属性按RJsonProps查询，继承children沿SparkNodeProps、dataViewKey沿SparkFieldSemanticProps查询。125份完整JSON语义等价噪声恢复，仅2份真实生成变更；未手改合同。最终整组回归、typecheck等收尾结果以workflow-merge-fields-*日志和后续证据为准。完整来源增删、连接编辑、输出生成、merge实服差距及20业务包继续开放，无新实服夹具。
- 最终检查点：24文件459项通过（67.14秒），根typecheck、6文件lint、前端构建5.62秒exit0；4文件49项ClassModel合同测试及指南schema通过。语义缺口3639、门禁679均未新增；编码规则仍26既有违规，不称全仓verify通过。证据evidence/data-chain-smoke/2026-11-05-workflow-merge-field-editing.json保存最终6源码及9日志哈希。未重复此前8082全量，未创建或重放实服夹具；下一轮继续来源/连接/输出及新配置实服生命周期，不缩减完整目标。

### 2026-11-05 merge连接配置接入

- 7dd8afdaa已实际推送且工作区干净，上一轮为有效进展。参考JoinFilter使用SPARK对象(Type/Field/Operator/ValueFun)，所在input_mapping为JSON文本；当前RendererFilterExpression.valuePath仅接原生对象，format仅tree/spark-json文本，不能靠页面转换草稿绕过。
- 先按TDD补标准valueFormat文本根及spark-object叶格式：默认保持原生根/旧格式；沿JsonFieldPath定位、合并最新原值，条件转换复用DataViewFilterCodec，清空对象叶显式null；格式切换旧应用失效，畸形原文保留。刷新ClassModel并查指南，再接选中merge非根连接类型及条件；以真实字段目录和原节点保存/取消验收。来源增删、输出生成和实服生命周期仍在完整目标内，不以本次边界补齐替代。

- 标准实现：RendererFilterExpression增加valueFormat=text（默认native不变）及format=spark-object，通过现有JsonFieldPath合并最新原字段、DataViewFilterCodec编解码条件；清空SPARK对象叶写null，换格式旧回调失效。4项新RED后修复通过；undefined空叶测试改成真正缺失成员，未放宽原生JSON合法性。新的helper只读元数据，精确核正式祖先节点、rowid/pid、字段身份、重复/孤立/循环，不生成来源身份或执行join。连接类型、条件、字段行按原字段互锁，根不显示连接控件；页面新增RED→GREEN，9项身份/范围/只读反例通过。
- 正式ClassModel最终生成29.359秒；RFilterExpressionProps目录/概要及valueFormat/valuePath/format/columns/functionContext指南、继承LayoutDataContextProps.dataViewKey均已查。最终28文件494项通过（68.93秒）、4文件49合同测试、根typecheck、7文件lint、前端构建6.44秒均exit0。124份完整JSON语义等价噪声恢复，保留4份已有生成变化和1份新模块产物；语义缺口3639、门禁679均无新增，编码规则仍26，不称全仓verify通过。标准能力及consumer独立只读复核均无确认Important/Critical。
- 新停用夹具C52CDD4CC16049FD88AC7AD35C8D6BDA / SMOKE_MERGE_JOIN_LIVE_1793813152848，全新身份未复用旧cleaned记录。首次认证引导及第二次企业名称编码比较失败时均未创建记录；显式UTF8进程流与非ASCII转义后，授权账号正式登录成功，会话仅RAM，未输出或写入凭据。夹具39读3提交；原query创建/发布及4节点3边准备77读10提交；真实配置45读3提交，执行0、unknown=false：初始化保存独立重开，取消无提交，别名/1或0输出/说明/LEFT/父字段条件保存再次独立重开，未知成员、兄弟输入及原字段身份保留；清空input_mapping后4节点仍保留。挂载UI与实服原生数据链分开记录，不冒称同一次浏览器1:1或上游SQL/整流运行。
- 清理48读3提交、unknown=false：4节点/3边/2模型/28字段及参数、定义独立缺失，布局0。fixture.lifecycle=cleaned，cleanup.independentAbsence=true，所有runner正常exit0，会话RAM随driver终止。禁止重放workflow-merge-join-live-*意图或复用C52夹具。实服配置生命周期证据evidence/data-chain-smoke/2026-11-05-workflow-merge-join-configuration.json含最终7源码/9日志及8份审计/意图哈希、完整原/改配置及精确清理身份。
- 当前仅既有merge输入的字段与连接配置经真实存储验证；来源增删、输出目录生成、完整浏览器工作区、先前已证实的实服字段投影/INNER/RIGHT/FULL差距以及20业务包均继续开放。没有前端join补算、第二草稿真源或新保存owner，没有修改或部署Java参考仓。下一轮继续原输入的来源命令/输出编排，不将局部通过当完成。

### 2026-11-05 merge来源增删

- 从0235b15f0干净工作区继续，上一轮代码、实服配置生命周期及清理均为实际进展。来源命令仍写原节点input_mapping，不搬参考mergeItems/mergeSelectedDraft owner；候选复用DataViewOptionCatalog只读投影及标准表格，实际源身份始终正式祖先节点ID。
- 先复用并抽取现有merge输入范围/父链核对；增加候选选择、新根/选中父项下新增、精确级联删除。字段来自原节点已发布output_mapping的实际Name，不回落物理模型原名；重复来源不能加_1。选择捕获原图/输入及查询合同，确认前保持同一基线；改配置、换目标、失权、未知保存或旧选择拒绝写回。删除只移除输入子树，保留业务节点/模型；保留条件仍引用被移除输入则拒绝，不自动改写引用。
- 按TDD覆盖命令、取消/保存重开及旧会话；刷新ClassModel后查标准组件及新命令指南，再接页面。输出生成及其正式引用/重复输出身份合同另沿同一目标继续核，不以来源增删替代完整merge交付或实服执行差距。

- 来源命令实现及页面：3生产/2既有测试文件。WorkflowMergeSourceOptions使用原DataViewOptionCatalog只读投影，捕获原图/查询/输入首轮基线；新增字段使用已发布Name及原字段ID，不退物理原名、不造后缀。移除有标准确认窗口，精确级联输入项，保留实际节点/模型；保留条件仍GetTableField引用被删输入或有不透明GetExpData时拒绝。来源/条件/字段输入互锁，换绑重新订阅并释放，取消来源窗口同步清pending；原节点保存/取消仍唯一责任方。
- 验证纠偏：4项新命令RED后实现；静态DataView字段可编辑不代表正式行授权，写命令正例改为原DataSpaceRuntimeApi→Assembler→PageRuntime及权限响应夹具，不放宽生产守卫。测试初始化一度误用不存在的静态fromJson/assemble，已按真实构造合同纠正。后续静态未授权拒绝、隐藏发布目录排除、旧会话释放和数组重排旧移除反例均通过。ClassModel新增Target公开参数类型暴露4项JSDoc缺口，补真源文档后正式重编消除，未改生成字段。
- 额外补验实际复现旧窗口确认借用新options的问题：保存旧按钮回调，取消再打开并选择新源，旧回调误确认新窗口（RED）。增加每次open/close的会话版本，确认与取消闭包捕获版本并校验active/visible；按真实onClick属性绑定，纠正初次kebab接线后GREEN，旧回调不写新会话且正常完整生命周期仍通过。独立只读复核核心、consumer及此修复，未留确认Important/Critical。
- 最终28文件502项通过（63.82秒），ClassModel4文件49项、根typecheck、5文件lint、前端构建5.85秒exit0。正式生成38.825秒并查WorkflowMergeSourceOptions目录/概要、view/dataViewKey及refresh/add/remove/dispose指南、标准dialog/table/button目录概要；124份完整JSON语义等价噪声恢复，保留3份已有产物变化及1份新窄组件模块。语义缺口3639、门禁679均无新增，编码规则仍26，不称全仓verify通过；未重跑此前8082全量。
- 新停用实服夹具8EBE14491C6B445ABFFEE2EBF3A2B14A / SMOKE_MERGE_SOURCES_LIVE_1793815223287：39读3提交创建；85读10提交准备2个正式查询模型、独立发布published_a_name/published_b_name及4节点3边。原生产来源命令54读3提交：新增根/子后取消无提交；再新增保存独立重开；确认级联移除后取消恢复，再独立核旧配置；移除保存核空输入；用相同原节点身份再添加并保存重开。配置中保留正式字段ID及已发布别名，4业务节点始终存在；没有执行来源SQL、merge或整流。总226读19提交0执行、unknown=false。
- 清理48读3提交确认4节点/3边/2模型/28字段及参数、定义独立缺失、布局0；fixture.lifecycle=cleaned，cleanup.independentAbsence=true，全部runner正常exit0，凭据/会话只在RAM。禁止重放workflow-merge-sources-live-*意图或复用8EB夹具。证据evidence/data-chain-smoke/2026-11-05-workflow-merge-source-lifecycle.json含最终5源码/9日志、旧回调RED/GREEN、8份原审计/意图哈希、原/再添加输入与精确清理身份；挂载UI和实服原生存储分开记录，不称真实浏览器1:1。
- 下一步仍是输出目录生成及其身份/引用合同、来源字段结构引用精化、剩余来源及重复来源服务合同、完整参考工作区，继而沿20业务包推进。当前已加载图的选择基线不是跨记录事务或服务并发原子保证；既有实服字段投影/INNER/RIGHT/FULL差距未核销，没有前端join补算或修改Java。知识核对沿既有首轮合同与过期上下文原则，本轮不新增未经确认的knowledge条目。

### 2026-11-05 merge输出链的源字段结构引用

- 85e4e86a1工作区干净、上一轮来源命令/实服/推送为实际进展。核参考输出生成后反查下游，发现query-field-references把非空merge输入一律按未知协议拒绝，连未被Fields或JoinFilter引用的源输出别名修改也被阻断。先按已确认输入合同精化此责任方，再推进输出生成，不另起总计划。
- 同一merge输入范围/父链/身份校验供正式引用读取复用，不能为通过而跳过坏配置或只做字段名搜索。Fields按正式来源节点与字段ID/实际已发布Name识别引用；连接条件按当前输入字段及GetTableField/GetInputParam路径识别，常量内容不当引用，不透明表达式仍拒绝。保留原正式依赖查询、首轮草稿/上下文守卫、权限和释放；不增加页面保存/查询通道。

- 实现2生产/1既有测试文件：merge-inputs的同一范围校验增加正式只读模式，引用检查拒绝独立merge草稿，不把producer本次字段编辑当成已发布引用；query-field-references仅为后代merge输入增加精确分支，保留其他未知协议守卫。Fields以消费者节点+字段ID或已发布名匹配，连接按原SPARK wire及Codec核验后检查Field/GetTableField/GetInputParam，常量不深入当引用，未知函数及损坏身份拒绝。4RED后GREEN，再补不透明表达式、独立草稿及坏参数/字段路径，共8新反例/正例；原依赖查询、权限、首轮上下文/草稿守卫和finally释放保持原责任方。独立只读复核未见确认安全/引用回归。
- 最终28文件510项90.11秒通过、ClassModel4文件49项、根typecheck、3文件lint、前端构建7.32秒exit0；正式ClassModel生成60.963秒。补原query-field-references模块AI用途，语义缺口3639→3638、门禁679→678，无新增；124份完整JSON语义等价噪声恢复，4份真实生成变更保留。编码规则仍26，不称全仓verify通过，未重跑此前8082全量。
- 新停用夹具4B5713A676314199BA62D79358BBBC23 / SMOKE_MERGE_REFERENCE_LIVE_1793818391097：创建39读3提交；准备85读10提交；引用烟测77读3提交0执行，unknown=false。真实merge引用存在时，未引用字段path的别名改为unreferenced_alias并独立重开确认；已引用name改名在提交前被拒，原published_a_name不变。第三次恢复path原空别名的提交已确认，但独立回读与原空字符串不一致，configure.phase=failed及3次ack原样保留，未重发。
- 新进程仅只读13读0写确认path.AsName实际null、原值为空字符串；merge输入未变、已引用别名未变。未捕获原出站标量，不能归因前端或后端，也不把null与空字符串当作严格同值恢复。差异单独登记未核销，引用检查正反例成立不代表整轮烟测全通过。随后仅按已确认无pending/unknown、3次ack及独立读证据授权精确清理，48读3提交，4节点/3边/2模型/28字段及参数/定义独立缺失、布局0；fixture.lifecycle=cleaned，所有runner正常结束，凭据/会话仅RAM。共262读19提交0执行；不重放workflow-merge-reference-live-*或复用4B57夹具。
- 证据evidence/data-chain-smoke/2026-11-05-workflow-merge-source-reference-checks.json含3源码/8日志及9份审计意图哈希、明确的通过/失败分项与清理身份。输出目录生成仍待继续；空别名往返差异、旧merge执行差距、完整参考工作区及20业务包保持开放。本次没有新增页面owner、模型身份、权限算法、前端join或修改Java。

### 2026-11-05 merge输出目录生成

- dd096a197工作区干净，上一轮引用修复/清理/提交为实际进展；空别名标量回读null差异保持未解决，不在本轮扩散。直接恢复生成输出模型、原DataView取消/保存重开及生成后变更的引用检查。
- 输出目录是配置元素，不伪造后端模型/字段身份。新元素rowid以正式来源节点ID与正式已发布字段ID组成稳定配置键；原不冲突的旧字段键保留。这样支持共享模型的不同查询节点引用同一字段，避免参考实现直接复用字段ID产生重复；不向输入节点加_1。重复输出名称须明确调整别名，不静默覆盖。来源字段身份/名称/类型先核已发布目录；未知旧元素保留可追踪成员，不猜对应来源。
- 生成只写原output_mapping编辑域，不执行合并、不创建数据模型或新草稿owner。结构改变检查正式工作流定义依赖；抽取已有只读依赖查询供两条真实路径复用，保持首轮守卫及释放。节点实际保存前重核本次输出结构引用，未知保存继续原核验，不重发新意图。运行消费仍不把未通过实服语义的merge输出冒充已支持。

- 本轮检查点仅实现原DataView输出生成命令，尚未接页面：读取正式来源已发布字段核对ID/Name/FieldType，0/1输出标志及唯一名称检查；跨来源共用字段以来源限定配置身份区分，保留可无歧义匹配旧元素的未知成员。原输出无法对应或已发布输出删除/改名/类型变化先阻断，正式引用读取与实际保存前重核尚未实现，上述方案项仍为待做，不能作为已完成事实。无新业务草稿、保存owner、运行merge支持或后端协议。
- 新增7项测试，首项RED为缺失生成函数；覆盖原编辑/取消、共享字段ID、重复名称、过期字段、非法标志、无法匹配旧输出及已发布删除阻断。19文件366项38.16秒、ClassModel4文件49项8.04秒、typecheck、2文件lint、前端构建通过；正式生成32.881秒，语义缺口3638不变，代码规则仍26既有。124份完整JSON语义等价噪声恢复，只保留生成manifest真变化。独立只读复核无确认问题。
- evidence/data-chain-smoke/2026-11-05-workflow-merge-output-generation-command.json保留范围、未完成项和源码/日志哈希。本轮未运行实服写入或浏览器烟测，不把命令测试当作保存重开验收。接下来继续正式输出引用检查、页面接线及实服生成/取消/保存/独立重开/清理；全部20业务包目标保持开放。

