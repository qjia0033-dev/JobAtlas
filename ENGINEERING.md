# RoleTrace 技术实测

[项目介绍](README.md) · [系统架构](docs/architecture.md) · [操作与排障](docs/runbook.md) · [检索评估](eval/README.md)

用简历里的「搜索页面原型」去匹配「负责搜索页面的前端开发」，程序能找到相同的词，但这份经历没有说明候选人写过代码。我把检索和确认分开，先给出候选原文，再由求职者选择依据或标为待补充。

## 从原句到追问

我先用岗位描述和简历原文在 100 道题里[分组检索](src/core/preparation-bank.js)，再把候选题、个人确认和回答分别关联到当前申请。[关系索引](src/core/relationships.js)保留两端的出处，每次沿一条连接查找。点「岗位全貌」能看到多步关系。

用户从简历里选取一段话，指定想练的方向。[出题校验](src/core/fact-questions.js)检查引文、关键词和数字。例如从「12 家门店」中选出「2 家门店」，即使这几个字连续出现，也不能据此出题。[回归测试](test/preparation-graph.test.js)覆盖了整数、小数和跨版本隔离。

## 哪些地方容易出错

| 情况 | 实测结果 | 实现与回归测试 |
| --- | --- | --- |
| 岗位要求换一种说法 | 直接使用原词时，首条命中 12/12。换成中文改写后，首条命中 4/12。另有 8 条缺少依据，其中 4 条仍返回候选。全部 32 条都留给用户核对。 | [BM25 检索](src/core/search.js) · [样本与错例](eval/README.md) · [标签隔离测试](test/retrieval.test.js) |
| 投递后又改了简历 | 测试修改了当前绑定的简历，面试准备仍读取投递时的内容。删除投递副本后，系统停止读取并报错。 | [投递快照](src/core/task.js) · [版本测试](test/workspace.test.js) |
| 两个标签页打开同一份工作区 | 在一个标签页重置，另一个标签页更新后再切换岗位。已清除的自定义记录没有重新出现。 | [本机存储](src/app.js) · [浏览器测试](scripts/browser.js) |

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
npm run test:site
```

本机验证使用 Node.js 24.13.0 和 Chromium。单元测试通过 49 项，失败 0 项。[工作区操作](scripts/browser.js)通过 78 项，失败 0 项。[交互规则](scripts/ux-test.js)通过 10 项，失败 0 项。[准备图谱](scripts/graph-test.js)通过 31 项，失败 0 项。[作品页](scripts/site-test.js)通过 18 项，失败 0 项。检索命中率另算，测试全部通过也可能检索到无关原文。

浏览器实际打开打包后的 HTML，使用虚构简历和岗位。手机布局通过调整视口验证。示例评分与点评使用预设数据，评估未涉及线上模型、真实用户或录用结果。
