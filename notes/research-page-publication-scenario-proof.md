状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 配置页发布前场景校验研读

D849 Page05 的发布文件和场景装配可以就绪，`PageRuntime.materialize()` 因 `ResourceVersion@versionHistory` 未找到而失败。当前设计入口的 `resolvePageToolCall()` 校验规则引用的场景集合，首个快照之前缺少对具体视图的装配校验。 [实际发布与装配证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125)

`PageRuntime.materialize()` 使用 SPARK Data 的组件绑定遍历，处理主绑定、选项绑定、边、附加节点和结构化工具栏等声明。由本次调用的主场景解析局部键，完整键按语义模型名称和命名视图解析。装配校验独立释放 DataSet，三文件和场景发布仍使用原捕获内容。

发布恢复日志通过调用、捕获摘要及发布基线识别原意图。已确认指针直接独立回读。原有工具或场景快照沿原编号及正文核验，新快照与新指针提交进入结构校验。

实施范围经用户确认，覆盖页面设计发布入口和调用真实发布动作的定向用例。服务合同、生产宿主动作、第二版原文件固定及坏 Plan 实服恢复沿各自审批。 [实施方案](plan-page-publication-scenario-proof.md)
