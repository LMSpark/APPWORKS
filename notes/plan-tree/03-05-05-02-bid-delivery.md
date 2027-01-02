# 03-05-05-02 配置专项业务交接

[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

## 目标与边界

围绕同一标包、轮次和实际办理身份组织交付。单项目先交 13 个能力节点，资源与知识、受控 AI 各增 4 个，外部办理扩展其中 3 个。21 个能力节点和 61 项业务动作沿用正式业务合同编号。

## 责任与前置

**标书产品交付负责人** 牵头。业务范围以[完整解决方案](../../docs/smart-bid/overall-solution.md)为准。由企业确认获准原件、有效版本、用途、渠道和接收人。只读核查不得新建引用。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-05-05-02-01 <a id="03-05-05-02-01"></a> | [单项目投标](03-05-05-02-01-bid-project.md) | 四层设计已交接，可按出处取得原版并通过指定渠道人工办理。 | 产品交付负责人交同一轮次的证据索引，串起主体授权、来源选用、审定文件、交接复验和原操作。 | 企业工作区负责人接收。五组契约及后续移交均能正查、反查并复现缺项停点，由产品交付负责人记首期结论。 | 无原件、未定版本或无法按原操作重开不得放行 |
| 03-05-05-02-02 <a id="03-05-05-02-02"></a> | 资源协调、知识共享与配置管理 | 首期相应业务范围已放行，所用项目、资源版本及用途授权可回查。 | 企业主管交调配决定，知识维护人交可人工取材的目录和指南，平台发布负责人交公共版本的分发范围、有效期。 | 项目负责人核授权和占用，业务人员重开原件，企业管理员核获准版本；配置负责人交启停和原发布回读。企业工作区负责人汇集四项结论，按实际引用交付。 | 撤销后仍能新用资料，或同名资源取代原引用 |
| 03-05-05-02-03 <a id="03-05-05-02-03"></a> | 受控 AI | 取首期业务凭据、已验目录与指南及现行取材范围。使用公共能力或受调配资源时加核相应发布或调配记录。 | 模型负责人交函数定义，知识维护人交绑定，运行及验证负责人交试次、实发值、返回、验证结论及独立依据。 | 调用域负责人验查询、生成、自主批准采用及审计纠正，按返回用途核原结果；从实际片段或业务凭据查调用、实发和授权。<br>换版、撤权、缺证能定位退回。本阶段可在外部渠道接入前独立放行。 | 错误绑定、缺少原返回、未验证的自动采用 |
| 03-05-05-02-04 <a id="03-05-05-02-04"></a> | 外部办理与服务保障 | 取首期企业授权、审定文件或拟填值及原操作查询依据，核现场渠道。涉及调配、指南或公共能力时才取对应二期凭据。 | 交付负责人交实发批次及渠道对账，运维交恢复和容量实测，项目负责人交退出清单及在途事项。 | 项目负责人凭回执反查实发及截止依据，运营负责人验恢复、防重发和服务指标，企业接收人验退出后可续办。<br>人工路径凭本渠道证据独立放行。 | 只见发出未证接收。渠道结果未知时不得自动重发 |

## 交付与接收

实现分工见[业务蓝图与合同](../../docs/smart-bid/delivery/scope-blueprint.md)、[页面与场景](../../docs/smart-bid/delivery/pages-scenarios.md)、[业务函数及 AI 交接](../../docs/smart-bid/delivery/implementation-ai.md)。将原始证据和实际版本交[03-05-05-03 验证实际使用](03-05-05-03-bid-acceptance.md)，按术语、模型和动作交叉复核。每次办理只采信当前人、当前企业和原对象许可。

### 上下游交接条件

第三、四阶段**独立放行**，各记结论。每份记录列企业、项目或服务范围、版本、核验时点、接收人和未决项。

| 进入下一阶段时 | 谁核、核到哪里 |
|---|---|
| 交已有成果 | 上游负责人交获准对象及版本、验收结果和原始凭据位置。接收人从自己的权限入口回读，缺版本或缺凭据退原出具人。 |
| 核本阶段依赖 | 产品交付负责人对照本行入场条件列实际取用范围。某部分尚未通过验收，只暂停依赖该部分的工作，并登记接手人。 |
| 准备与放行 | 可先准备待验对象供接收人核对。正式放行须满足该范围全部必需条件，未决项交原问题记录跟踪。 |
| 依赖后来变化 | 上游责任人通知实际引用方。接收人复核所用版本、授权及结果是否仍适用，产品交付负责人更新受影响范围的放行结论。 |

| 使用条件 | 执行与取证 |
|---|---|
| AI 发起外部办理前 | 同时核该动作版本的第三阶段验证和第四阶段渠道放行依据。缺一项，只暂停该动作。 |
| AI 发起外部办理后 | 查本试次实际返回及接收方凭据。结果未知交原经办人查询，保留对应原操作。 |
| 现场凭据不足 | 必经环节仅有设计或模拟证据时，该范围保持待验，由原责任人补证。核验样本见[企业协作验收](../../docs/smart-bid/contracts/action-index.md#acceptance-sources)和[项目级验收依据](../../docs/smart-bid/contracts/action-index.md#bid-amendment-acceptance)。 |

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-05-05-02-01](#03-05-05-02-01) 单项目投标 | [FR-BID-01](../../docs/architecture/appworks-functional-requirements.md#fr-bid-01) 首期人工业务闭环 <a id="fr-bid-01"></a> | 部分 | [smart-bid-page-call.ts 43](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L43)、[adoption-recovery.ts 70](../../src/views/features/application/smart-bid/domain/content/adoption/adoption-recovery.ts#L70)、[production-request.ts 52](../../src/views/features/application/smart-bid/domain/content/review/production/production-request.ts#L52) | 正式页面调用准备、采用恢复和制件请求有路径 | 按同一项目及轮次核移交、六步、冻结模板和两册实件。指定草稿与实际制件按原键复验 | [G-18](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-05-05-02-02](#03-05-05-02-02) 资源协调、知识共享与配置管理 | [FR-BID-02](../../docs/architecture/appworks-functional-requirements.md#fr-bid-02) 企业资源与知识复用 <a id="fr-bid-02"></a> | 部分 | [resource-use-decision.ts 185](../../src/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.ts#L185)、[configuration-release-decision.ts 46](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.ts#L46) | 资源使用决定重查与有效配置解析可定位 | 资源企业与使用企业独立查引用、占用、撤权、知识取材和启停放行 | — |
| [03-05-05-02-03](#03-05-05-02-03) 受控 AI | [FR-BID-03](../../docs/architecture/appworks-functional-requirements.md#fr-bid-03) 受控 AI 办理 <a id="fr-bid-03"></a> | 部分 | [class-model-catalog-script-host.ts 14](../../src/views/features/application/smart-bid/knowledge/class-model-catalog-script-host.ts#L14)、[smart-bid-page-call.ts 193](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L193) | 有目录宿主及调用绑定。模型可读不证明 AI 已调用或业务已采纳 | 逐次核真实函数、原返回、可信实例、受控自动采用、纠正和撤销，不借定义发布代证 | [G-19](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-05-05-02-04](#03-05-05-02-04) 外部办理与服务保障 | [FR-BID-04](../../docs/architecture/appworks-functional-requirements.md#fr-bid-04) 渠道与正式产物 <a id="fr-bid-04"></a> | 部分 | [content-submission-script-host.ts 134](../../src/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host.ts#L134)、[channel-receipt-pairing.ts 76](../../src/views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing.ts#L76) | 有递交动作与渠道回执配对逻辑 | 分别核签发、实发、接收、截止有效、人工撤回与服务退出在途，独立回查原件 | — |

2026-12-21 [第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)（03-05-05-02-03，本地已验）。[第 18 页规则](../../src/views/features/application/smart-bid/authoring/page18/rule.json#L68)和[本次宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L49)按操作、请求和实例回查已核验的派发。错配、过期或交接损坏时不补造原件。执行端原文和独立重开仍待正式服务证明。

## 验收标准

2027-01-02（发布消费）。页05发布场景快照版本 5 没有 `ResourceVersion` 命名视图，正式模型目录也不含该模型。页05仍不接入生产派发。页06分派后的用途回查同样要等该场景发布对应模型。页07仍待占用快照与释放来源。

2027-01-02（本地入口）。页06[发布分派](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L68)已按认证企业与当前项目接入用途决定回查。页07仍待占用快照与释放来源。实服独立查引用、占用和撤权仍待验。

2027-01-02（本地缺陷）。用途变更未列原用途时撤销已许可字段；代表权在已生效撤销后不再被后续变更恢复；Agent 在 SSE 结果不明时保留原请求键；页09章节追查改送宿主所需指针；正文头未核时不把所用基线报成未形成；页15提交把取消信号交给命令派发。详见[单项目节点](03-05-05-02-01-bid-project.md#验收标准)。实服与独立签收仍待验。

第 1084 批（路线回查，本地验证）。[原试次核对](../../tests/app/features/application/smart-bid/domain/operation/route-compose-craft.test.ts#L190)覆盖指南、配置锁、派发引用、输入、试次、返回引用、项目和输出被替换。异步核对期间及下游复用前均拒绝失效证明。正式服务接入及新实例回读待验。

第 1074 批（03-05-05-02-02，本地验证）。页19回读配置版本时复核[停用决定](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L117)与[启用决定和指针](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L151)，[替换来源](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L278)后零提交。[历史回查](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-recovery.ts#L50)按原键、摘要、版本、动作和指针复核，[生效回执](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L490)或[终结凭据](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L515)被改写后原证明失效。实服条件更新及独立重开仍待验。

第 871 批反查交付链。[入口复核](03-05-05-03-bid-acceptance.md#03-05-05-03-01)已覆盖带主场景菜单。项目链仍缺页 04–10 正式绑定，资源链待核正式来源及企业知识版本，编制链待核 AI 实际调用和原子采用，交付链待核 ZIP 文件传输与渠道在途结果。分别按下列四项原键回查，不能用普通菜单打开证明办理成功。

第 870 批（03-05-05-02-04，电子封装）。[宿主动作 49](../../src/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host.ts#L236)与[页 13 正式按钮](../../src/views/features/application/smart-bid/authoring/page13/rule.json#L8)按同一封装选择引用发送命令。原冻结请求键及摘要仅核冻结来源。ZIP 字节与校验函数留在本地候选，[命令构造对照](../../tests/app/features/application/smart-bid/domain/content/review/package/content-delivery-freeze-reader.test.ts#L248)核不同的冻结键和封装键。[原登记](../../src/views/features/application/smart-bid/authoring/model/review/package/content-submission-package-reader.ts#L60)和[原包](../../src/views/features/application/smart-bid/authoring/model/review/package/content-submission-package-reader.ts#L139)在写查询条件前保护在途读取，核精确范围及本次刷新，[附加筛选](../../tests/app/features/application/smart-bid/domain/content/review/package/content-delivery-freeze-reader.test.ts#L218)不得产生登记结论。未找到正式封装选择读取、文件传输及按原封装请求登记的服务合同。待文件与办理服务方交正式绑定、资源版本及原登记回执，按原键重开实包并比对原候选摘要和成员，结果未知不补发。

第 869 批（03-05-05-02-04，外部办理）。[四项提交](../../src/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host.ts#L145)在准备后、提交返回时及页面再次消费时复核本次调用、作用域、办理入口、目标和依据。提交端接收原取消信号。已派发请求由原办理方结算，页面失效不补发。[签署](../../tests/app/features/application/smart-bid/domain/content/review/submission/authority-grant-decision.test.ts#L302)验摘要期间取消和换键，[冻结与封装](../../tests/app/features/application/smart-bid/domain/content/review/package/content-delivery-freeze-reader.test.ts#L228)验换选件零派发与重载失效，[递交](../../tests/app/features/application/smart-bid/domain/content/review/submission/content-submission-preflight.test.ts#L176)验换键与迟到结果。此处用注入的提交函数核调用次数。装封候选含二进制及校验函数，需单独核查正式命令的数据合同，不能据此认定已传输文件或正式登记。

第 868 批（03-05-05-02-04，渠道回执与原办理交接）。[渠道拒绝撤回](../../src/views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing.ts#L105)时，唯一配对的撤回操作保留所指旧批，[截止对账](../../tests/app/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing.test.ts#L119)仍按原接收判定，不把拒收当作撤回生效。多笔可能匹配时不推定目标。[原回查](../../src/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host.ts#L377)在后续查询和结果消费时复核项目、场景及本次输入。[回执对照](../../tests/app/features/application/smart-bid/domain/content/review/submission/content-channel-receipt-pairing-reader.test.ts#L88)换目标不再查询候选，[办理对照](../../tests/app/features/application/smart-bid/domain/content/review/submission/content-submission-request-reader.test.ts#L119)换批、换键或换摘要不再读取原事件，均无写入。仍需渠道与项目负责人交原接收、撤回拒绝及实际在途移交凭据，核实原批次和截止效力。

第 867 批（03-05-05-02-03，采用依据与原结果回查）。[采用预检](../../src/views/features/application/smart-bid/domain/content/adoption/adoption-preflight.ts#L47)分别保存预演和实核时的依据，摘要生成后及使用前检查原申请、实选范围、当前头、阶段、基线和依据记录。[预检对照](../../tests/app/features/application/smart-bid/domain/content/adoption/adoption-preflight.test.ts#L39)覆盖两侧同时换版与重做原因失效。预检仅有本地验证，未找到正式提交入口调用。正式制件另按[原项目](../../src/views/features/application/smart-bid/authoring/model/adoption/adopted-production-reader.ts#L38)核验采用登记，若请求、观察和凭据同时切换项目，[同名合并修订](../../tests/app/features/application/smart-bid/domain/content/readers/content-adoption-reader.test.ts#L312)不得继续读取。原头后续移动不改变已证采用。仍待内容及平台负责人提供正式预演、原子提交实核、原次终态和独立回读，核对实际采用片段及其验证依据。

第 866 批（03-05-05-02-03，受控 AI）。[页 18 派发](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L97)与[原参数回查](../../src/views/features/application/smart-bid/authoring/model/operation/content-operation-parameter-reader.ts#L32)核实会话、轮次、状态和动作回执。回执中实际返回的命令字段按[原提交](../../src/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command.ts#L56)比对，错项目、错键或替换输入不得用于返工。核验后的参数及嵌套回执只读。[派发反例](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-sse-dispatch.test.ts#L87)核矛盾结果不补发，[返工反例](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-parameter-reader.test.ts#L61)核错配和改写。此处仅核交接一致性。正式调用、独立验证、采用及审计纠正仍需运行方与业务接收人提供原试次和正式结果回读。

第 865 批（03-05-05-02-02，知识共享与配置管理）。[指南发现与重开](../../src/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery.ts#L44)保留原路径和材料快照，原目录撤项、替换、换根或换版本后旧条目失效，[目录对照](../../tests/app/features/application/smart-bid/domain/operation/guides/operation-action-guide.test.ts#L70)核实不再调用工具。[配置选用](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.ts#L54)重核作用域顺序、指针、版本及显式停用。[页 19 发布绑定](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L370)和[运行宿主](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L67)核对原管理目标，[切换企业](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L428)时不追加停用提交。[停用影响](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-disable-impact.ts#L54)核对原锁、当前权限、实发状态及清单完整性，[变化对照](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L454)验证旧结论失效。技术动作目录与企业正式知识目录仍分开。待知识维护人、配置发布方及企业提供正式目录、候选和启停决定，验证跨企业分发、撤下后重开及原发布回读。

第 864 批（03-05-05-02-02，资源协调）。[资料使用决定](../../src/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.ts#L138)在摘要生成后及消费前重新核对原申请和来源企业的决定。换请求键、改接收人、增减授权字段均须重新核定，字段顺序变化不影响原决定。[登记对照](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.test.ts#L202)覆盖计算中与计算后的变化。[使用方扩大取用范围](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.test.ts#L173)时仍按来源方原授权拒绝。正式页 06 装配、双方原键回查和撤权后的实际访问仍待平台与两家企业提供正式入口和样本核实。

第 683 批（03-05-05-02-04，渠道对账和在途交接）。[原渠道事件](../../src/views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing.ts#L93)保留操作及对象引用。[按获知时间列出](../../src/views/features/application/smart-bid/domain/content/review/submission/submission-receipt-effects.ts#L39)待配对、已拒收、待判定及已有判定的事件，保留撤回操作和所指旧批。已判定仅指列出的义务，是否计入截止结果另按生效时点核定。[交接结果](../../src/views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-reconciliation.ts#L76)与逐义务截止证据并列。[对照](../../tests/app/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing.test.ts#L52)核同一包两批、拒收、撤回决定迟到及后取得来源。

[页 14 启动装配](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L63)尚未注入整组履行凭据。渠道方交原事件、实发对象及规则裁决，项目负责人另列尚无回执的在途操作、接手人和下次查询。企业退出仍需运营方提供停派、导出范围及摘要、签收、迟回处理和到期处置记录。交接人须从独立会话逐笔回查，不能以回执清单为空推定没有在途操作。

第 682 批（03-05-05-02-04，制件登记）。[纸件](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host.ts#L100)和[签后件](../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host.ts#L124)的预查与提交共用原登记读取。已有记录时返回原登记，核纸件份次、页序及见证，签后件按登记资源重开并核摘要。[签署回查](../../src/views/features/application/smart-bid/authoring/model/review/submission/content-signature-request-reader.ts#L17)限原签署视图、项目、请求键和摘要，拒绝附加筛选、缓存和在途覆盖。[纸件反例](../../tests/app/features/application/smart-bid/domain/content/review/production/production-request.test.ts#L67)及[签后件反例](../../tests/app/features/application/smart-bid/domain/content/review/submission/authority-grant-decision.test.ts#L156)验证首次提交一次，已有登记或证据冲突零追加。

仅核宿主注入选件与本地视图。空查询不能证明原办理未发生。正式接入由制作服务方提供选件、动作 41 原子去重和结果合同，签署方提供动作 46 终态与签后实件。须复验并发登记、未知回执只查原次、新实例按键读取、独立验签以及实际递交包的引用。

第 681 批（03-05-05-02-03，采用与返工）。[原采用登记](../../src/views/features/application/smart-bid/authoring/model/adoption/content-adoption-reader.ts#L42)只按项目、候选修订和原请求键查询，先保护在途读取，再核[本次刷新确实返回结果](../../src/views/features/application/smart-bid/authoring/model/adoption/content-adoption-reader.ts#L55)。[附加筛选](../../tests/app/features/application/smart-bid/domain/content/readers/content-adoption-reader.test.ts#L177)不得把登记变成空结果，[第二请求](../../tests/app/features/application/smart-bid/domain/content/readers/content-adoption-reader.test.ts#L187)不得改写原查询或排队重读。原登记仍须另核提交检查、合并修订和正式终态。

[页 18 返工交接](../../src/views/features/application/smart-bid/authoring/model/operation/content-operation-parameter-reader.ts#L111)遇到 SSE 中断或缺动作回执时只交原操作定位信息和补证要求，[原输入仍可查](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-parameter-reader.test.ts#L47)，不凭交接重发。发现动作回执与未办理状态矛盾时拒绝。[动作 06](../../src/views/features/application/smart-bid/domain/operation/agent-module/models/knowledge-action-modules.ts#L42)可定位调用入口。验证负责人仍须按原试次交逐字段独立依据、判据版本及适用用途，采用责任方核同次授权、原子检查、采用回执与新实例消费。纠正涉及对外效果时交原经办人逐笔查证。未据本地查询认定自动采用或正式纠正已完成。

第 680 批（03-05-05-02-03，受控 AI）。[页 18](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L90)在调用前固定命令，返回后核动作、原请求、运行实例、完整参数和输入摘要，再登记当前实例可回查的凭据。[错配反例](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-sse-dispatch.test.ts#L66)要求零补发，错配结果不能作为返工原件。

路线试次另核[冻结时刻](../../src/views/features/application/smart-bid/domain/operation/operation-route-context.ts#L58)、[清单原文及输入摘要](../../src/views/features/application/smart-bid/domain/operation/operation-route-recovery.ts#L23)、[实发记录状态](../../src/views/features/application/smart-bid/domain/operation/operation-route-dispatch-evidence.ts#L40)和[回查期间的指南版本](../../src/views/features/application/smart-bid/domain/operation/operation-route-recovery.ts#L47)。同名字段的条款或版本与原清单不符时，不交实际取材证明。[试次反例](../../tests/app/features/application/smart-bid/domain/operation/route-compose-craft.test.ts#L105)覆盖换条款、换试次、错误摘要及指南中途换版。当前只在测试中找到路线恢复函数的调用。服务方需给原试次清单、实发明细、原返回及读权合同，运行负责人对接正式来源并在新实例按原键复核。当前实例的 SSE 交接与路线候选均不能代替独立验证及正式采用凭据。

第 679 批（03-05-05-02-02 交 03-05-05-02-03）。[页 16 的技术动作入口](../../src/views/features/application/smart-bid/knowledge/page16/rule.json#L5)和[页 18 的发现结果](../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L129)标明 ClassModel 来源。[动作名不生成材料引用](../../src/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery.ts#L106)。提供目录条目时，[冻结原路径和材料引用](../../src/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery.ts#L58)，同一指南、版本、类型及动作出现多笔或目录不符时拒绝。[重开原指南](../../src/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery.ts#L122)仍核原条目有效性。见[撤下及歧义反例](../../tests/app/features/application/smart-bid/domain/operation/guides/operation-action-guide.test.ts#L46)与[技术目录入口](../../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-guide-reader.test.ts#L27)。

现行页 16 没有注入业务目录条目。知识发布方交编审路径、版本、个人范围和原文引用后，取材人须能独立重开原文，另核材料用途。动作绑定只在模型负责人交付同版定义、实例及验证规则后进入受控调用。未将可达动作数计为业务条目数或已获准材料数。

第 678 批（03-05-05-02-02，资源协调）。[页 07](../../src/views/features/application/smart-bid/authority/resource-allocation-script-host.ts#L119)把本次调整申请与原占用对应，按[当前快照的占用键和修订](../../src/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict.ts#L43)核对后才排除该笔。同范围另一笔仍计入。[调整反例](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict.test.ts#L27)验证错申请、空修订和换版。[释放预查](../../src/views/features/application/smart-bid/authority/resource-allocation-script-host.ts#L83)保留本次各项终止证据的核验入口，[清单被替换](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release.test.ts#L26)后旧结果仍受原证据约束。资料不全待核，义务未结束保持占用，预查通过仅交主管决定。

资源服务方需提供申请所指原占用及修订、完整占用与义务清单的正式来源，宿主再接启动入口。正式命令须按原申请和预期修订有条件办理，回读本笔并独立复核另笔占用。本地使用的修订引用仅为前端核验输入，服务字段尚未确认。[页 16 所用读取器](../../src/views/features/application/smart-bid/authoring/model/operation/content-operation-guide-reader.ts#L15)只查 ClassModel。知识发布方仍需提供业务目录、正式条目版本、原文及个人可读范围，按 AT-19 复核换版和撤下前后的取材。

第 677 批（03-05-05-02-02，配置启停）。页 19 分别核[停用](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L120)及[启用](../../src/views/features/application/smart-bid/configuration/configuration-release-script-host.ts#L155)决定与本次操作一致。[停用生效时刻](../../src/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.ts#L93)按来源日历与时区核实。[提交反例](../../tests/app/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision.test.ts#L263)覆盖平年闰日、24 点、缺时区和启停决定互换，两个提交入口均零调用。

[发布装配](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L69)只绑定项目范围和 60、61 提交方法。配置服务方仍需提供候选、停用决定和受影响原锁的正式查询合同，宿主按当前人和原作用域绑定后再验原请求、当前指针、新选用和既有未执行任务。项目指针不能证明企业取得公共版本分发权。[页 16](../../src/views/features/application/smart-bid/knowledge/knowledge-directory-script-host.ts#L13)查询操作目录与同版指南，人工取材另需原资料版本及用途回查。[页 07](../../src/views/features/application/smart-bid/authority/resource-allocation-script-host.ts#L56)要求占用快照和释放证据，仍需核正式启动绑定及调配决定。

第 658 批（03-05-05-02-02，本地）。[用途决定](../../src/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.ts#L60)与[字段、调配核验](../../src/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-coverage.ts#L18)共用带时区的时刻解析，先按原文日期核对年月日，避免自动顺延导致授权延长。[时效反例](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision.test.ts#L143)拒绝 11 月 31 日、平年闰日、24 点及缺时区输入。合法闰日按偏移换算，到期前一毫秒有效，到期即失效。原决定重查经页面读取器调用，未定位原件字节核验和用途覆盖结果的正式联合消费者。需由服务方提供原版文件定位、授权证明及用途链，按原项目、版本和接收人复验撤销与换版。

每期逐项核[验收条件和实物证据](../../docs/smart-bid/delivery/delivery-acceptance.md#stage-acceptance)。第一阶段接收人独立重开同一项目原件和正式成果。第二阶段检查授权、占用、版本和撤销后的既有及新调用。第三阶段核实例与实发参数、原返回和人工或获准自动采用。第四阶段按原渠道分别核实发、接收、截止、故障恢复和退出。

## 异常与恢复

接收人列明未决条件与可用范围。人工编制不以受控 AI 为前置，第三、四阶段各按独立前提放行。AI 外办须两者均具备且本次获准。缺送达凭据时保留待核，已证送达但缺件包对应关系时只暂缓版本结论。
