# 03-05-05-03 验证实际使用

[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

## 目标与边界

按[03-05-05-02 配置专项业务交接](03-05-05-02-bid-delivery.md)的交付范围逐项查证。第一组验收从单项目进入。受控 AI 与外部渠道按各自条件另验，不能以首期通过签收全量。

## 责任与前置

**标书联合验收负责人** 牵头。固定正式版本、受影响页面和全部适用分支。确认缺合同的正式操作及接手方。保留原凭据和已有反例。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-05-05-03-01 <a id="03-05-05-03-01"></a> | 入口与蓝图冻结 | 应用、模块、节点及授权范围 | D849 的 6 模块、21 能力、当前授权导航、`PageId`、`NavigationUrl`、`VersionId` | 实施人员取得唯一入口与版本清单 | 不允许同名旧应用、错误能力号或无 proof 的菜单绑定。 |
| 03-05-05-03-02 <a id="03-05-05-03-02"></a> | 平台共同底座 | 会话、资源、原请求 | 页01–03对应的企业状态、公共发布、原操作与恢复；SPARK data 统一身份、权限、unknown 与冷重开 | 平台运维可从原请求独立核结果 | 不允许平台页仍直调业务接口、复制凭据或仅返回本地成功。 |
| 03-05-05-03-03 <a id="03-05-05-03-03"></a> | 企业资源底座 | 有权资料及用途 | 页04–07的主体委托、资源版本、用途授权、跨项目占用及引用查询 | 资料管理员与项目方取得可复查的授权与占用 | 不允许授权作为角色、用户名或缓存标记；来源与用途分开持久化。 |
| 03-05-05-03-04 <a id="03-05-05-03-04"></a> | 项目执行底座 | 项目与标包的当前有效决定 | 页08–10的项目/阶段/依据/要求/响应/事实/批准；固定版本、基线、递交义务 | 商务与编制人获得固定基线及同版批准 | 不允许最新记录冒充当次选版、空查询冒充无依赖或前端聚合代替服务聚合。 |
| 03-05-05-03-05 <a id="03-05-05-03-05"></a> | 编制主链 | 已批准事实与模板 | 页11–12的 WorkingDraft、候选、三版比对、采用、模板、制件及实件反查 | 复核人核对原请求、两册和修改位置 | 不允许草稿保存代替正式采用，也不允许 `ValueFun`、本地 JSON 或预览冒充权威制件。 |
| 03-05-05-03-06 <a id="03-05-05-03-06"></a> | 递交与协作 | 放行成果、经办人、渠道 | 页13–16的原操作、签署/封装/递交/接收、任务、问题、指南 | 接收人从渠道凭据追到实际文件和未决事项 | 不允许重复队列、只按 HTTP 200 标成功，或关闭问题后丢失原办理和后续复验。 |
| 03-05-05-03-07 <a id="03-05-05-03-07"></a> | AI 与配置 | 获准工具、规则及目标版本 | 页17–19的 ClassModel、执行证据、原返回、验证、配置编审/启停 | 业务人核每次试用、采用和生效范围 | 不允许类声明冒充可执行函数、编译产物冒充已发布配置，或以当前结果覆盖原试次。 |
| 03-05-05-03-08 <a id="03-05-05-03-08"></a> | 全生命周期联合验收 | 各项正式结果与未决清单 | 从公开原件到结果、移交、知识复用，贯通正常、撤权、换版、并发、迟回、部分成功及恢复 | 联合验收人从输出反查原件，从原件正查所有接收人 | 不允许只验某页；必须从最上游来源反查每个下游结果，并从实件/回执反查到原决策。 |
| 03-05-05-03-09 <a id="03-05-05-03-09"></a> | 最终完整性复核 | 同版验收、变更清单和取证用途 | 复核前序各项已经逐批清场后的源码、服务数据、发布及文档闭包；只删除最终审查新发现的精确残项 | 交付负责人接收同版结果、遗留责任及复验证据 | 不接收前批垃圾；任何可归因临时数据、过程文件、旧入口或悬挂进程都将对应批次退回重做。 |

## 交付与接收

实现分工见[单页证据和跨阶段验收条件](../../docs/smart-bid/delivery/delivery-acceptance.md#design-acceptance)。页面只消费获准数据视图，受理、已办、结果未知与回读失败分别交接。阶段验收看实际授权的业务范围，不以页面先后作为唯一依赖。

### 从业务交付反查实现

| 交付定位 | 需要核对的实现及配置 | 签收条件 |
| --- | --- | --- |
| [03-05-05-03-01](03-05-05-03-bid-acceptance.md#03-05-05-03-01) | 先从[标书业务方案和交付合同](../../docs/smart-bid/README.md)逐项确定生命周期、模块、节点、页面、ClassModel、函数、契约及验收，再按能力目录查原有实现；逐项记直接复用、原责任层补齐、替换或退出。 | 产品交付负责人核输入来源、唯一主责、输出接收及缺证接手。新流程不套旧工单结构；不满足合同的旧实现不得成为验收基准，新增和合并同步映射。 |
| [03-05-05-02-01-08](03-05-05-02-01-bid-project.md#03-05-05-02-01-08) | 平台配置负责人交真实注册及现有执行绑定；内容开发人接项目头、依据版本、权限、请求键与摘要、同次提交及原结果查询。 | 同头竞争只生效一笔；同键异内容拒绝；丢回执后查原笔且不覆盖后续头。不能承接时保留明确待建项，查其他已有能力；不得前端先查后写冒充通过。 |
| [03-05-05-02-01-13](03-05-05-02-01-bid-project.md#03-05-05-02-01-13) | 接通页11编辑、个人草稿、共用事实、候选预演、正式修订；页12按冻结模板制作两册并登记来源；接实件反查。 | 按首期人工编制六步联合验收。独立重开两册，核正文、三栏报价、同版批准及修订；验文字改写、换模板、改口径、同额异版、丢回执与他人改稿。 |
| [03-05-05-02-01](03-05-05-02-bid-delivery.md#03-05-05-02-01) | 完成首期15任务与13必交节点，覆盖来源、主体、范围、用途授权、基线、响应、审定、递交和对账。 | 各任务接收人核输入充分、输出有人接；首办无循环，结果未知有原操作与续查责任。按首期全部变体验收后交第二阶段。 |
| [03-05-05-02-02](03-05-05-02-bid-delivery.md#03-05-05-02-02) | 完成企业资源协调、知识目录与指南、公共配置发布；复用已有企业授权、版本和办理记录。 | 资源归来源企业；竞争企业隔离，联合投标按用途授权；换版撤权通知真实消费者，已办事实仍可反查。 |
| [03-05-05-02-03](03-05-05-02-bid-delivery.md#03-05-05-02-03) | 按正式源声明接ClassModel编译、注册发现、可信实例、输入装配、工具执行、原返回验证、反悔恢复及审计纠正。 | 全部模型及方法从生成物对应实际函数；验错类错实例、迟回、换版、坏回传、部分成功。授权AI自主办理留实际记录，未知不重办。 |
| [03-05-05-02-04](03-05-05-02-bid-delivery.md#03-05-05-02-04) | 完成外部渠道、授权件、签署封装、递交对账、故障恢复、服务保障及企业退出；补齐评审、结果、后续履责及移交。 | 第三、四阶段按自身条件独立放行；AI外办另验双方条件。从截止有效包、实际评审材料及后续移交反查原文与原操作。 |
| [03-05-05-03-09](03-05-05-03-bid-acceptance.md#03-05-05-03-09) | 清理已替代入口、重复逻辑及过时配置；补全所有页面、辅助方法和异常分支的证据。按同一最终版本完成正向与反向验收。 | 全部需求逐项有实现和实测依据，已知缺陷归零；相关测试、构建及仓库必需门禁通过。未证、跳过和待建不能计入通过。 |

正式采用等待原请求、同头并发和原结果查询合同。个人编辑、解析及制件准备可先行，须说明尚未生效的范围。

## 验收标准

2026-12-21 [第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)（03-05-05-03-07）。[第 18 页按钮](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-guide-reader.test.ts#L153)从派发到回查只提交一次。执行结果未知或缺少业务回执时，不移交返工输入。未验证新实例取回原执行结果。

2026-12-21 第 1260 批（03-05-05-03-02，本地）。[动作 51](../../docs/smart-bid/contracts/actions/delivery-lifecycle.md#bid-action-51)沿原操作查证。[发布入口](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L236)遇到原请求线索，要求键、试次和摘要均为有效单值。新办与原键、原试次分别比对，任一沿用或原线索不完整，均停止动作 51。完整的原回查和同页冻结仍可用。[交接反例](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L1121)经路由和发布池挂载，按钮与宿主均未派发。[页面规则](../../src/views/features/application/smart-bid/authoring/page13/rule.json#L13)沿用无撤回目标为 null 的原约定。[首次递交](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L77)及合并撤回分别核本地原回执。未核在服版本、实际授权、渠道状态或跨调用查重。[合并结果](../data-space-retirement-ledger.md#appworks-submission-route-1260)。

第 1259 批（03-05-05-03-01、09，本地）。接第 691、1258 批，[原规则与发布夹具](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L1102)从导航运行池挂载四页。改前有项目时，同一页只要有宿主，缺来源的命令也能点击。[制件、递交和任务宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L125)按当前项目、工具及回查来源判定，[启停宿主](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L74)按启用和停用分别核对决定读取方与提交入口。按钮、脚本和实际派发共用命令选择。页 12、13、15、19 各有 7、8、3、4 个缺来源的按钮禁用，仍保留纸件实填、原请求、已接入派发和配置指针读取。页 15 的新登记与原请求回查沿用原互斥条件。恢复条件为各责任方按原清单补齐检查、制件、递交和启停决定来源，再从同一项目、版本和原请求独立重开核对。未声明这些业务已办结。公共合同见[页面动作](04-03-actions.md#验收标准)。

第 879 批（03-05-05-03-09，最终完整性复核）。从 e599c9c7c 至 7755317b9 的 36 次提交含标书源码 51 份、测试 33 份、记录 8 份。唯一新增源码为[实件字节核验](../../src/views/features/application/smart-bid/domain/content/review/production/verified-output-bytes.ts#L10)，由原制件、签后件、原生报价及制件复核消费。差异检查通过，只有主工作树，未见需删除的本批残项。根回归检出的[定义联合回读问题](03-04-01-resource-design.md#验收标准)已在原节点修复，复验 893 文件 17,710 例通过。构建清单及 1,870 份相对路径 JSON 全部可解析且与生成源字节一致，未跟踪生成数据。此处仅验本地候选，正式入口、服务合同、实件、渠道结果及接收人签收仍按各项待验。

第 878 批（03-05-05-03-08，联合验收）。现行[验收定义](../../docs/smart-bid/contracts/acceptance-actions.md#bid-lifecycle-acceptance)逐行核得 201 项，含带小数编号的 25 项及生命周期 LC1–LC18。历史 188 项不作当前分母。页 04–19 的 16 份规则共 84 处命令声明，逐页数与下表相符。声明数量不证明已接线。

- LC6、LC8 的本地移交部分沿[页 08](../../src/views/features/application/smart-bid/collaboration/handoff/bid-handoff-script-host.ts#L41)读取[原清单](../../src/views/features/application/smart-bid/collaboration/handoff/bid-handoff-reader.ts#L61)，按事项版和接收人核原任务签收。[前后清单变化](../../tests/app/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence.test.ts#L216)时，当前清单换号不查签收，前版换号不再追加前版签收，已对照的旧结果失效。原签收和未决退款仍须从原清单追查。
- 联合签收待补。平台及企业方交授权版本、原件和用途，项目与内容方交固定基线、批准、采用和两册制件，渠道方交实收包与撤回终态，任务方交更正前后每项签收及未决跟踪。联合验收人沿同一项目、标段、轮次和阶段从原件逐项查接收人，再从回执反查实包、制件、修订和批准。知识复用另核用途。分段夹具不能证明同一笔跨服务交接。

第 877 批（03-05-05-03-07，配置历史回查）。[页 19 宿主](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L89)在读取和消费时核本次输入，[原结果](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-recovery.ts#L49)核作用域、操作、请求键与摘要、目标版本和预期指针。[换键反例](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L345)验证迟到回执不追加停用影响查询。[三种结果](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L472)在换请求或换版本后均失效，历史回执不证明当前生效。待配置服务方交真实启停原键、版本及指针记录，由实际消费者重开核生效范围。AI 试用与采用仍须分别核原执行及返回。

第 876 批（03-05-05-03-06，原问题与复验）。页 15 的[登记](../../src/views/features/application/smart-bid/collaboration/tasks/page15/rule.json#L6)和[复验](../../src/views/features/application/smart-bid/collaboration/tasks/page15/rule.json#L9)回查都要求业务项目。[发布宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L243)按打开时的入口分别核原检查引用、原问题与预期版本，以及各自的请求键和摘要。[本地装配验证](../../tests/runtime/page/smart-bid/finding-original-scope.test.ts#L104)覆盖缺项目隐藏按钮、逐项改值零查询、原参数查询一次且无保存。正式验收待协作服务方提供原登记、问题版本、复验依据和结果，由经办人与接收人独立重开核同一问题及后续处理。

第 875 批（03-05-05-03-05，原采用登记恢复）。[编制宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/content-authoring-script-host.ts#L333)回查原采用时，[读取方](../../src/views/features/application/smart-bid/authoring/model/adoption/content-adoption-reader.ts#L53)在重新查询前核项目、候选、请求键、摘要及预演引用，读取后核本次错误与结果。上次失败撤销旧证明，允许显式重查。[有记录与空结果](../../tests/app/features/application/smart-bid/domain/content/readers/content-adoption-reader.test.ts#L336)两组均验失败不续查合并修订、不自动重试、不保存。原键重查命中后重算合并修订根摘要，查空仍待原结果凭据。待内容服务方交原子采用回执及正式制件，再由复核人按原键独立核两册和修改位置。

第 874 批（03-05-05-03-04，固定基线）。[原基线读取](../../src/views/features/application/smart-bid/authoring/model/content-baseline-reader.ts#L102)在写入项目和基线参数前保护在途读取，仅接受原项目和基线两个约定条件。[修订索引](../../src/views/features/application/smart-bid/authoring/model/content-baseline-reader.ts#L134)持续核对原选版用途、阶段和基线，事实与要求另核[原宿主](../../src/views/features/application/smart-bid/authoring/model/content-baseline-reader.ts#L247)。[并发读取](../../tests/app/features/application/smart-bid/domain/content/readers/content-baseline-reader.test.ts#L339)验原请求未被覆盖、附加筛选零新增派发，[选版反例](../../tests/app/features/application/smart-bid/domain/content/readers/content-baseline-reader.test.ts#L359)验换项目、换基线和候选改为采用均失效。待项目服务方提供页 08–10 正式入口、原阶段基线及同版批准记录，再从商务与编制两端独立重开核版本和递交义务。

第 873 批（03-05-05-03-03，企业资源调配）。页 07 宿主按原企业、项目和申请核对[占用依据](../../src/views/features/application/smart-bid/authority/resource-allocation-script-host.ts#L106)与[释放依据](../../src/views/features/application/smart-bid/authority/resource-allocation-script-host.ts#L83)。读取期间换资源版本或占用引用，旧结果失效。[占用变化](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict.test.ts#L52)后重查超额返回冲突，快照未读全保持待核。[终止证据或义务变化](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release.test.ts#L42)后不得沿用原可释放结论。待企业资源服务方提供页 04–07 正式入口、主体委托、用途授权、版本及跨项目调配回执，按原引用从资料方与使用项目分别重开核实占用和释放。

第 872 批（03-05-05-03-02，平台移交原办理）。[页 03 移交](../../docs/smart-bid/delivery/pages-scenarios.md#bid-page-03)后，[页 13 宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L243)按入口快照逐项核试次、请求键和摘要，项目只取本次宿主绑定。[错配反例](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L1066)验证修改入口对象后换键、换试次、换摘要及夹带另一项目均未解析视图。[按钮回归](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L167)仍按原请求查事件，查无登记保持未知。待平台方提供企业状态、分发版本及原故障移交记录，办理服务方提供个人查询授权、原次回执及防重结果，再独立重开核同一原次和跨实例未重发。

第 871 批（03-05-05-03-01，入口与蓝图冻结）。[导航生成](../../src/platform-adapters/application-access/application-scope.ts#L89)会附主场景。页 14、16–19 原先把该菜单误判为缺业务项目的办理请求。[菜单识别](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L227)保留无查询入口，仅对原应用节点路径且唯一参数等于蓝图主场景的地址补认普通菜单。[两种入口](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L369)均经路由和发布夹具打开，[办理反例](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L1051)核错节点、错场景、空项目及夹带请求键，显式项目仍传入场景。待发布方和企业授权方交正式版本、个人入口清单及同次查询结果后逐节点重开核验。

第 692 批（03-05-05-03-09）。第 684–691 批共 35 个差异文件，git diff --check 通过。候选 3eff03bcc 的全仓用例见第 691 批记录。构建后逐个解析 dist/dts-class-model/manifest.json 的相对文件路径，1870 条指向 1870 份不同 JSON，清单和所有分片与生成源逐字节一致。此项只证明本地发布文件完整，不证明线上 URL 可达或企业已启用。仅主工作树，构建后 Git 状态干净，未写服务数据。正式入口、七组合同、接收人独立签收和原渠道结果仍待对应服务及业务方，留在原项待验。

第 691 批（03-05-05-03-08，联合验收，LC6、LC8）。[原清单](../../src/views/features/application/smart-bid/collaboration/handoff/bid-handoff-reader.ts#L70)返回本次查询的清单号。[页 08 对照](../../src/views/features/application/smart-bid/collaboration/handoff/bid-handoff-script-host.ts#L68)同时交前后两份清单号、项目、标段、轮次及阶段。[按事项对比](../../src/views/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence.ts#L130)保留原接收人、原签收和未决事项，新版须按新接收人和版本独立签收。未签收时仍由原经办人跟踪。[签收反查](../../tests/app/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence.test.ts#L157)及[迟到更正](../../tests/app/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence.test.ts#L269)验证改派、原凭据失效和未决退款。没有任务签收或复用途径的正式凭据时，不能从移交推定完成或知识授权。

本批按 [标书 19 页](../../docs/smart-bid/delivery/pages-scenarios.md#page-design)核本地规则、[启动装配](../../src/main.ts#L337)及[发布宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)。下表按 rule.json 内命令按钮出现次数统计，同一命令的不同输入保留各自入口。该数不计入验收分母。

| 页面 | 命令按钮 | 从入口追到的消费者及未决事项 |
|---|---:|---|
| 01–03 | 平台承接 | 见第 685 批。须从服务、分发和故障原记录返回应用核结果。 |
| 04–07 | 1、3、1、2 | 页04、06已接入[发布分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L66)，企业取当前认证会话。获准只读会话核发布场景 `5__pagedata.json` 与正式模型目录均只有正文九表，没有 `AuthorityGrant`、`ResourceVersion`、`ResourceUseDecision`。页05发布规则只有 `ResourceVersion@versionHistory`，没有资料目录或选择来源。页07仍缺占用快照与释放来源。 |
| 08–10 | 5、7、6 | 项目、补遗、响应及移交共用原作用域，待正式入口接入和独立签收。 |
| 11 | 9 | [正文命令](../../src/views/features/application/smart-bid/authoring/ui/entry/content-authoring-script-host.ts#L154)接草稿、原表、候选和采用查询。制件仍须按正式采用版反查。 |
| 12 | 10 | 发布分派直接处理纸件观察和两项 41 登记。覆盖、平台和文件实填、制作恢复、导出登记、签后和纸件准备七项仍需原来源接入。 |
| 13 | 13 | 原请求回查与 48、49、46、51 派发有入口。冻结、封装、签署、原签署、待发、包内、纸包准备及清点八项仍缺正式来源。 |
| 14 | 4 | 原办理、接收凭据、阶段结果及截止记录可查。缺渠道和履行来源时[截止结果保持未知](../../src/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host.ts#L351)。 |
| 15 | 7 | 登记和复验各有回查与派发。原检查覆盖、登记准备和复验准备三项待任务来源。 |
| 16–18 | 1、3、6 | 目录、指南和派发分别装配。[同次回查](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L105)只接收原实例核验过的结果，不能证明独立重开后的原试次，须由执行方补原结果查询。 |
| 19 | 6 | 指针与原结果可查，四项启停准备和提交仍需真实决定，见第 690 批。 |

按模型源码逐个核对生成清单、分片源路径、类名、方法参数引用和返回定义，47 类、01–61 各一次。该检查仅证明声明可定位。业务定义 BP 6、H 16、AI 41、D 45、K 6、LC 18、OP 51、P 11、S 7 共 201 项，另有 14 项页面和 4 项编译验收。七组合同与逐变体实服取证仍待各原责任方，不能以本地测试或编号完整代签。

第 690 批（03-05-05-03-07，配置启停）。[页 17](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L180)供目录与指南读取，[页 18](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L193)另由本次实例装配执行者。[页 19](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L200)固定原决定、授权依据、版本与摘要，启用还核候选审核凭据和原指针，停用还核生效时点和范围。[版本查询中换决定或候选](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L301)时零提交。[已发后依据改变](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L396)不把迟回结果交给新上下文，不重发，须按原请求回查。

[实际入口](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L69)已绑定项目范围和提交函数，候选、停用决定及停用影响的读取仍缺正式注入。[发布测试](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L914)由夹具补齐决定。待配置服务提供正式来源、版本和权限回读，按原键确认启停、独立重开核指针，并检查页 18 新试次和原试次各自的版本与返回。目录、模拟执行及配置实际采用分别验收。

第 689 批（03-05-05-03-06，问题登记和复验回查）。[页 15](../../src/views/features/application/smart-bid/collaboration/tasks/page15/rule.json#L5)用[标准按钮](05-01-03-02-component-interactions.md#验收标准)区分新办与回查。带登记摘要时不提供登记准备和提交，带复验摘要时同样收起对应动作。[宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L168)按打开时的原入口阻止直调对应的 43 或 44。[发布页](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L460)核原项目、原问题及版本、请求键、摘要、缺证和未知，只读查询不派发。

仍待正式任务来源提供覆盖、登记准备与复验证据，签署方提供原选件及回执，渠道方提供接收凭据及截止结果。须在已发布版本独立重开，从问题与复验追到原操作及实件，并由服务验证跨实例防重。

第 688 批（03-05-05-03-05，编制实例隔离）。[共用会话](../../src/views/features/application/smart-bid/authoring/model/content-authoring-host.ts#L112)从认证信息取得企业并在后续调用复核，页 11 原生和发布入口、页 12 制件及其他标书页共同消费。企业不经页面参数传入。[原生实例](../../src/views/features/application/smart-bid/authoring/model/content-authoring-host.ts#L168)按企业区分同一作者、应用、项目和草稿键。未保存输入先由原上下文处理，失效回调不能撤销保护。切换后新实例独立读项目与个人草稿。

[两企业同键测试](../../tests/app/features/application/smart-bid/domain/content-authoring-host.test.ts#L669)另验加载中换企业不发业务查询、无企业不开草稿。[发布通知](../../tests/runtime/page-delivery/publication/project-publication-notices.test.ts#L193)复验不同应用的同键工具及版本指针。真实企业仍需各自证明正式草稿、候选、三版比对、采用回执和两册实件按原版本反查，隔离测试不代替正式采用。

第 687 批（03-05-05-03-04，项目执行底座）。[页 08 和 09](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L235)在准备调用时固定企业，换企业须重新进入。[通知及义务](../../src/views/features/application/smart-bid/followup/tender-followup-script-host.ts#L49)在查询和消费时核原项目、场景、标段、轮次、主体、阶段和截止证据来源。[页 10](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L345)重核原范围、用途、时点、计价方式及批准、任职、承诺、响应分工和固定事实来源。绑定改指其他项目或基线后，旧调用不能继承新证据。[三页反例](../../tests/app/features/application/smart-bid/domain/content/workspace/content-authoring-target.test.ts#L387)沿相同应用和登录人切换企业，另核同实例换轮次、换用途、替换来源和原对象改版。

[已发布应用分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)仍缺这三页正式绑定。待发布方提供正式节点、工具、版本和场景，由商务与编制人凭独立会话按原项目、标段、轮次及基线重开。核补遗影响、递交义务、原请求和批准版，变更后再查固定事实实际取用。宿主失效验证不证明批准已办理。

第 686 批（03-05-05-03-03，企业资源宿主）。页 04 主体委托、05 资源版本、06 用途授权和 07 调配在[调用准备](../../src/views/features/application/smart-bid/authoring/model/content-authoring-host.ts#L119)时固定认证企业，切换企业后原调用不能再创建实例。[页 05](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L273)同时核原资源，[页 07](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L157)核调配来源的原企业绑定。来源改指其他企业时，旧实例停止查占用。[资源反例](../../tests/app/features/application/smart-bid/domain/content/workspace/content-authoring-target.test.ts#L343)和[调配反例](../../tests/app/features/application/smart-bid/domain/content/workspace/content-authoring-target.test.ts#L365)覆盖准备后换企业、同会话换件及原来源未声明企业后改挂。

2027-01-02（联合验收收尾）。页05发布规则仍只绑定 `ResourceVersion@versionHistory`。页12发布规则仍走原制作与登记命令。既有只读会话记录：场景 `D3BBA1F0780056C837AC35E9825CAD5A` 的工作文件、发布快照和正式模型目录只有正文九表，没有 `ResourceVersion`、`ProducedFile`、`AnswerLocation`、`AuthorityGrant` 或 `ResourceUseDecision`。不发明资料选择或实件来源。03-05-05-03 联合验收仍待办。

2027-01-02（发布消费）。获准只读会话核页05发布清单指向场景 `D3BBA1F0780056C837AC35E9825CAD5A` 的 `5__pagedata.json`。该快照、当前工作文件和 `Base_DataModel` 九行均只有正文模型，没有页04–07所需的委托、资料版本和用途决定模型。页05发布规则只绑定 `ResourceVersion@versionHistory`，URL 禁止 `resourceId`，也没有资料选择目录。因此页05仍不接入生产派发，不发明资料选择。页04、06虽已分派，原登记回查仍会因缺命名视图失败关闭。发布方须先把正式模型与命名视图纳入该场景后，才能做独立重开。

2027-01-02（本地入口）。获准只读会话核 SmartBid 蓝图 28 个节点：页04 `bid-node-04`／`smart-bid-authority-page04`、页06 `bid-node-05`／`smart-bid-authority-page06`，场景均为 `D3BBA1F0780056C837AC35E9825CAD5A`，且有 `VersionId`。导航地址不含查询参数。[发布分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L66)现按认证企业装配页04、按认证企业与当前项目装配页06。普通菜单仍走四文件页。URL 不得覆盖企业或给页04带项目。[发布测试](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L1142)改前因未登记工具失败，改后页04／06可创建宿主；缺命名视图时原登记回查失败，登记命令仍关闭。页05、07–10仍不接入，不发明资料选择、占用快照或 `stageId`=`stageRef`。实服登记、独立重开和业务签收仍待验。

[应用分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)第 686 批时尚未接入四个准备函数。当时要求发布方提供正式节点与工具、场景和版本证明，资源方提供当前选择、占用及释放凭据。按原版、用途决定、调配版分别查正式引用，重开核占用与释放，不能用宿主测试代替实际入口及服务验收。

第 685 批（03-05-05-03-02，平台未决事项返回原办理）。按[平台分工](../../docs/smart-bid/delivery/pages-scenarios.md#bid-page-03)，移交只带原操作线索。经办人独立重开[页 13](../../src/views/features/application/smart-bid/authoring/page13/rule.json#L4)，须具备项目、试次、请求键和摘要才显示原请求查询。原请求未查到仍为未知，事件失败可重查。[本次入口](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L161)禁止操作 51 沿用回查链接中的原键或原试次提交。[渲染验证](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L167)覆盖缺项目、错项目、原请求为空、事件失败重查、换键或换试次。跨实例防重仍须服务按正式记录核验。

- 页 01 的[入驻管理](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L62)可审核、配置及授权。待平台运营提供服务生效历史、停复用、退出未决签收和交接后独立回查。
- 页 02 由发布方提供来源版本、分发许可、目标企业范围及撤下凭据，须由接收方在撤下前后复验。应用使用授权不能证明公共资源分发。
- 页 03 由运维方提供正式故障记录、原操作索引、当前人查询范围和接手记录。按原业务回查页 13、14 或 18，断线后独立重开，核无新增派发并由接手人签收。缺原标识时只登记故障，保留业务未知。

第 684 批（03-05-05-03-01，入口与业务项目）。[运行池](../../packages/spark-app/src/router/page-runtime-pool.ts#L528)和[启动接线](../../src/main.ts#L337)按已发布节点装载。页 11 另核草稿与固定场景。[页 12–19](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)分开普通菜单与显式工作区。页 13 无项目可开菜单，场景只带当前人，原请求回查与派发均须先选项目。[项目工作区](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L316)和[页 18](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-target.ts#L25)不从应用路径补投标项目。[反例](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L983)核缺项目回查和指定场景，[页 19](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L345)当前启停绑定 PROJECT，单有应用入口不能指定项目。

待发布方提供 D849 六模块、21 能力的正式节点、PageId、NavigationUrl、VersionId 和成组发布证明。由实施人与当前人授权导航逐项比对，核普通菜单、明确项目、错版及无权直达，独立重开复验。源码分派通过不能冻结实服清单。

同一候选先从系统蓝图、模块、页面、模型、函数查到原输出，再从实件、渠道确认和移交记录反向追踪。分别核平台保证、应用实现及消费者，复验旧问题时不得减少分母。缺平台正式绑定、未实测或材料不足按项待验。

第 1258 批补查[本地生产构建](../data-space-retirement-ledger.md#appworks-package-consumers-1258)。只统计直接引用公共包的文件。32 个未保留值引用的 SmartBid 文件分两组。

- 25 个已被解析但没有输出代码，涉及页 04–10 的专项宿主以及制件、审定和渠道凭据的读取。对照[已发布工具分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)，页 04、06 已按认证企业接入生产派发；页 05、07–10 仍沿用第 686、687 批的正式绑定缺口。页 12 仍有纸件观察和登记入口，不能将其他独立宿主的测试计作这一路的正式采用。
- 7 个未进入主线程构建图。页 11 的独立离开钩子未进入该版，实际命令通过[当前页面实例](../../src/views/features/application/smart-bid/authoring/ui/entry/content-authoring-commands.ts#L45)登记输入状态。另外 6 个为工艺路线候选、结构、预演、分支、返回和恢复模块。页 18 现有[派发与原次读取](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L79)不能证明这 6 个模块在浏览器执行。路线候选仍须按[服务端核验合同](../../docs/smart-bid/contracts/configuration-process.md#61-工位与工序)验原执行记录。

#### 固定验收范围

| 范围入口 | 全量核验对象 | 合格证据 |
|---|---|---|
| [完整方案生命周期](../../docs/smart-bid/overall-solution.md#bid-lifecycle-closure) | 机会、决策、资格申请、响应批准、编制、签署递交、截止评审、后续事项、结果退出、移交及知识复用。 | 每阶段均能正向交接、反向取证，允许并行和有据不适用；不能因暂缺样例漏掉阶段。 |
| [模块与页面](../../docs/smart-bid/delivery/pages-scenarios.md#page-design) | 六模块、21节点、19页，以及47类、61主动作和原接口表的全部辅助方法。 | 每项唯一主责；每个输入有来源、输出有接收、缺证有接手。页面、函数和模型定义能逐层对上。 |
| [契约归属](../../docs/smart-bid/delivery/scope-blueprint.md#contract-register) | 七组契约及238处首次、条件、退回、反查引用；实际新增分支另纳入。 | 核原事实拥有者、版本及时点；无重复登记、循环开工、把事后凭据提前作条件。 |
| [验收定义](../../docs/smart-bid/contracts/acceptance-actions.md#bid-ai-acceptance) | 当前201项业务定义及各自变体，另含14项页面、4项编译验收；首期15任务的全部交接。 | 逐变体比较预期、合法写入、禁止副作用及退回人。编号保留或哈希相同只证明未删文，不能证明无退化。 |
| [实现交接](../../docs/smart-bid/delivery/implementation-ai.md#capability-implementation) | 每个真实执行绑定、存取约束、并发与原结果查询保证、通用AI层及四阶段依赖。 | 明确谁建设、交谁、凭何验收；当前能力未证列待建待验。第三、四阶段分别放行，交叉调用另验共同条件。 |

数量是当前清单，不是上限。扩展或合并须同步主责、引用和验收；第9节当前46条含参数说明，不将条数当作独立方法数。

#### 按依赖推进

| 步骤 | 本步交付 | 验收及下一步 |
|---|---|---|
| 1．锁定范围与证据 | 用上述原目录固定对象、分支、既有验收和代码待建边界；纠正此前局部通过被记成整体完成。 | 入口盘点完成；范围和原验收均保留。首查结论与最终全审分开，不能凭数量认定无退化。 |
| 2．统一共性规则 | 核主体权限、原据版本、批准事实、内容格式、执行恢复、审计纠正、制作选件和对外效力的唯一归属。 | 共性规则首查及修正完成，其他章节引用原责任规则；最终全审继续核所有消费者。 |
| 3．逐层正反核验 | 生命周期→模块→页面→ClassModel→函数→输入输出，再从最终实件、回执及移交记录反查。 | 按全量清单逐项留语义判据，查输出无人接、跨层错权和时点倒置；不得仅验证最近改动。 |
| 4．覆盖异常组合 | 换版、撤权、改派、同额异版、并发、迟回、缺证、重复、部分成功及恢复，核各适用边界及相互组合。 | 每个适用分支给正反条件；不适用注明规则。发现共性问题后复查全部消费者和受影响验收。 |
| 5．核实现与建设顺序 | 逐项核页面参数、业务函数、编译定义、宿主实例、原对象及七组契约；按依赖补任务交接。 | 已有、待建、待验分别列证；不靠前端状态模拟权威保证，不新增重复内核。首期输出足够后期按自身条件开工。 |
| 6．完整回归与收口 | 最近一次修订后，正向与反向两轮完整复查，覆盖全部既有及新增要求，再核文件和静态门禁。 | 两轮均无新增断链、冲突、遗漏或退化，全部已知方案问题有复验证据，才可宣称方案收口。 |

## 异常与恢复

退回原责任方，保留已证事实和缺口。只核原次，禁止未知重发。更换依据、授权或版本后，复验所有受影响的节点。收尾只处理获准且能确认归属的临时记录和过程文件，保留唯一证据。
