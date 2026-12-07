状态：implementing

# 登录提交项目选择前复核企业默认配置

已发布的 `a6f64603b` 在实际提交应用会话前，沿原企业正式查询核对默认项目，并消费本次应用目录的正式状态。目录重组保留当前 `ProjectNavigationGuard`，其自动入口遗漏这条回读。原守卫测试中与回读变化相关的用例同时未迁入当前测试文件。此批恢复已定案行为。

登录首次读取使用同一企业的 `tenantEnterprise` DataView。保留其查询实例到导航结束。应用与导航根均已取得时，由现有选择提交回调复核本次应用状态并回读原企业行。读取失败、字段不可读或配置改变时沿现有目录恢复。等待期间若有新导航，旧选择结束前再次校验选择代次，保留新的导航。

恢复现有线上合同的单元与路由反例。验证默认不变、默认更换、取消、字段不可读以及新导航优先。主仓变更局限于企业落点、项目守卫和对应测试；相关 ClassModel 由正式生成流程核对。实服仅在已有只读授权下核对企业配置与应用状态，阶段 Git 交付按定版验收。

## 实施与烟测

- 改前四种配置样本均只调用一次原企业查询。改后保留原 `tenantEnterprise` 实例，平台选择提交前按一次正式目录状态复核、一次原企业行查询，认定原目标。查询完成后复核应用意图，过时结果没有提交旧自动目标。
- 源码类型检查、定向 ESLint、企业落点、项目守卫和入口切换三套 125 项通过。正式生成器更新企业落点与项目守卫两份分片，直接核对复核方法和来源选项，ClassModel 门禁 52 项通过。 [改前](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-recheck-red.log) · [源码烟测](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-recheck-green.log) · [ClassModel](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-class-model-verify.log)
- 本轮用领码科技账号登录后，从当前落点代码两次按同一正式企业行键读取配置。实服该企业当前未配置默认项目，因此验证的是原行重复读取和空配置行为。检验过程只读取正式企业配置，业务写入为零。配置有效时自动落点由本轮回归用例和上一发布批实服证据覆盖，当前源码的配置有效实服路径仍待验。源码已随 `eceade2fc` 推送，远端完整提交与本地一致。 [本轮实服证据](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-live-evidence.json) · [上一发布实服证据](../artifacts/.responsibility-layout-implementation/d-default-tuple-before-activation-release/stage-log.md)

## 默认项目原配置字段完整性

当前主仓从 `b5965b2e4` 接续。`5914` 的 `tenantEnterprise` 同时请求原 `rowid` 与 `ent_config`。DataView 允许读取空 JSON 的成员，源字段未返回与正式空值都会产生缺失成员。在有权读取的原企业行上漏返 `ent_config` 时，默认项目入口把该成员结果认成已确认的空配置。登录回落、保存前的成员合并、停用前核默认引用、清除后原键回读都会经过这个判断。

复用企业配置资源的正式行筛选与字段声明。持久 JSON 源字段必须由本次原行读取实际提供，明确的空 JSON 继续按原成员合同消费。数据与权限来源维持正式 DataView。使用实际 DataSet 与服务响应夹具重现漏返字段，核对登录结果、保存前与停用前零派发、清除后的原回执保留和仅重试读取。覆盖显式空配置、旧会话、已配置落点及应用目录消费者。以领码科技获准会话复验两次读取同一正式原行，服务验收限原企业配置读取。

改前三个反例分别复现登录提示错误、字段漏返后的设置继续派发，以及清除后错误结算回读。实际领码科技会话经修订后两次按认证原企业键读取配置，当前默认项目为空，业务读写均为零。ClassModel 定向生成仅更新企业落点分片和声明清单。 [改前反例](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/projection-red.log) · [实服只读回执](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/enterprise-default-live-evidence.json) · [定向生成](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/projection-class-model-generation.log)

改后类型及定向 Lint 退出 0。企业落点、应用切换、导航守卫、应用管理及入驻管理五套共 272 项通过，包括四个新增对照。清除后的字段漏返保留已确认回执，重试只读取原行，未再次写入。 [五套实际烟测](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/projection-smoke.log)

主仓标准门禁及 844 套、14,406 项全量回归均已通过。报告逐套覆盖完整收集清单，门禁前后源文件指纹一致。当前获准企业的明确空值已实服核对，已设且可见的默认项目继续按正式样本验收。 [全量验收回执](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/main-projection-full-coverage-acceptance.json)
