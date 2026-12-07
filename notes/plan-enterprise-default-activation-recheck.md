状态：implementing

# 登录提交项目选择前复核企业默认配置

已发布的 `a6f64603b` 在实际提交应用会话前，沿原企业正式查询核对默认项目，并消费本次应用目录的正式状态。目录重组保留当前 `ProjectNavigationGuard`，其自动入口遗漏这条回读。原守卫测试中与回读变化相关的用例同时未迁入当前测试文件。此批恢复已定案行为。

登录首次读取使用同一企业的 `tenantEnterprise` DataView。保留其查询实例到导航结束。应用与导航根均已取得时，由现有选择提交回调复核本次应用状态并回读原企业行。读取失败、字段不可读或配置改变时沿现有目录恢复。等待期间若有新导航，旧选择结束前再次校验选择代次，保留新的导航。

恢复现有线上合同的单元与路由反例。验证默认不变、默认更换、取消、字段不可读以及新导航优先。主仓变更局限于企业落点、项目守卫和对应测试；相关 ClassModel 由正式生成流程核对。实服仅在已有只读授权下核对企业配置与应用状态，阶段 Git 交付按定版验收。

## 实施与烟测

- 改前四种配置样本均只调用一次原企业查询。改后保留原 `tenantEnterprise` 实例，平台选择提交前按一次正式目录状态复核、一次原企业行查询，认定原目标。查询完成后复核应用意图，过时结果没有提交旧自动目标。
- 源码类型检查、定向 ESLint、企业落点、项目守卫和入口切换三套 125 项通过。正式生成器更新企业落点与项目守卫两份分片，直接核对复核方法和来源选项，ClassModel 门禁 52 项通过。 [改前](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-recheck-red.log) · [源码烟测](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-recheck-green.log) · [ClassModel](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-class-model-verify.log)
- 本轮用领码科技账号登录后，从当前落点代码两次按同一正式企业行键读取配置。实服该企业当前未配置默认项目，因此验证的是原行重复读取和空配置行为。检验过程只读取正式企业配置，业务写入为零。配置有效时自动落点由本轮回归用例和上一发布批实服证据覆盖，当前源码的配置有效实服路径仍待验。源码已随 `eceade2fc` 推送，远端完整提交与本地一致。 [本轮实服证据](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/enterprise-default-live-evidence.json) · [上一发布实服证据](../artifacts/.responsibility-layout-implementation/d-default-tuple-before-activation-release/stage-log.md)
