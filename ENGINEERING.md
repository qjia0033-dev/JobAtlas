# JobAtlas · 从岗位要求到练习复盘

[项目介绍](README.md) · [系统架构](docs/architecture.md) · [操作与排障](docs/runbook.md) · [检索评估](eval/README.md)

虚构案例中，沈砚秋参与了青铜厅 12 座展柜的告警试点。栖光展陈的岗位要求有全馆上线经验。能找到「告警」这两个字，但不能据此认定 26 个展厅都已上线。

## 两张图解决两个问题

**岗位题图帮我判断该练什么。** 点「试点验收范围」，可以核对岗位要求、问题、追问和简历原句。切到文博数据治理专员，同一段经历对应的问题变成「日志时间对齐」。[示例岗位](src/role-examples.json)配有定制题。自填岗位根据[每条要求和核对状态](src/core/role-questions.js)出题，缺少依据时只问准备思路。

**记忆图谱帮我回想自己怎么答。** 保存作答后，进入「练习记录」。先看记忆点，再展开回答与追问。点同一个记忆点可以找到相关题目。图中按题展示最近的作答，下方保留历次记录。[归并规则](src/core/recall.js)按申请和简历版本隔离数据。尚未作答时，示例岗位配套的虚构简历可预览本岗位的复习题，自填材料只显示练习入口。

## 如何检查结果

| 检查 | 可核对的依据 |
| --- | --- |
| 找到原文后，能否据此确认匹配 | [32 条虚构样本](eval/README.md)中，直接用词与中文改写的命中情况不同，缺少证据时也可能返回候选。[检索测试](test/retrieval.test.js)检查标签隔离和人工否决。 |
| 简历修改会不会影响旧申请 | [投递时保存副本](src/core/task.js)。[版本测试](test/workspace.test.js)检查后续改稿和副本缺失的处理。 |
| 练习时能否回到原句 | [岗位图测试](scripts/graph-test.js)从题目查看连线，再根据简历中的原句出追问。 |
| 复习是否串题 | [记忆图谱测试](test/recall.test.js)核对题目标识、最近作答、提示和复习顺序。[浏览器脚本](scripts/recall-test.js)从实际作答表单开始操作。 |

## 如何复测

在仓库根目录使用 Node.js 22.13 或更新版本。

```sh
npm ci
npm test
npm run evaluate
npx playwright install chromium
npm run test:browser
npm run test:ux
npm run test:graph
npm run test:recall
npm run test:site
```

浏览器脚本使用本地 HTML 和虚构资料，手机布局使用模拟视口。部分脚本会更新截图，评估命令会重新生成检索报告。示例评分和点评采用预设输入，结果只反映这些样本和测试环境。
