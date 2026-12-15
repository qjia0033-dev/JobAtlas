# JobAtlas · 从原文核对到练习复盘

[打开工作区](https://qjia0033-dev.github.io/JobAtlas/#workspace) · [系统架构](docs/architecture.md) · [操作手册](docs/runbook.md) · [两页作品 PDF](docs/JobAtlas-zh.pdf)

## 为什么支持换词查找

[两套固定样本](eval/README.md)包含 7 份模拟简历和 56 条岗位要求。旧版会因为一句话里出现了「的」，把统计成交金额的经历推荐给要求排查重复记账的岗位。

我把中文改为按连续两个汉字查找，保留英文技术名。只靠单字推荐的情况由 9 次变为 0 次。同时，42 项有对应经历的要求中，第一条找对的次数从 32 次降为 28 次。用户可以[换词查找、比对原文并选择其他经历](src/matching-view.js)。[完整记录](eval/comparison.json)保留每次搜索的前几条结果和分数。

## 如何验证设计

| 要检查的行为 | 实现与测试 |
| --- | --- |
| 换岗位后问题跟着变 | [岗位题图](src/preparation.js)连接要求、专属题和简历原文。[AI 岗位测试](scripts/ai-test.js)检查示例切换。自填岗位按[核对状态](src/core/role-questions.js)提问。 |
| 修改简历不影响旧申请 | [首次投递保留副本](src/core/task.js)。[版本测试](test/workspace.test.js)覆盖后续改稿和副本缺失。 |
| 拖动节点，连线仍指向原来的材料 | [D3 力导向布局](src/atlas.js)负责显示位置。[图谱交互测试](scripts/atlas-test.js)检查拖动、平移和缩放。 |
| 共用记忆点的两道题保留各自的作答 | [记忆图谱](src/core/recall.js)按申请、简历版本和题目归并。[复习测试](test/recall.test.js)检查最近作答和自评。 |
| 写到一半可以继续 | [练习进度](src/core/practice-progress.js)把草稿保存在当前申请和简历版本下。[流程测试](scripts/workflow-test.js)验证切换、刷新和完成练习。 |
| 真实输入能否在另一台设备上继续 | [浏览器验收脚本](scripts/personal-test.js)在桌面和手机视口用自填资料建岗、核对、练习、记录投递，再删除申请并用[备份](src/core/backup.js)恢复。跨设备需手动导入备份。 |
| 个人申请单独统计 | [个人申请测试](scripts/application-test.js)用虚构简历走完建岗、作答和笔记导出，并核对看板。 |

## 如何复测

在仓库根目录使用 Node.js 22.13 或更新版本。

```sh
npm ci
npm test
npm run evaluate
npx playwright install chromium
npm run test:ai
npm run test:atlas
npm run test:graph
npm run test:recall
npm run test:personal
npm run test:application
npm run test:matching
npm run test:workflow
npm run test:browser
npm run test:ux
npm run test:site
```

浏览器测试使用本地 HTML、虚构资料和模拟手机视口。部分脚本会更新截图，评估命令会重新生成报告。示例点评采用预设输入，记忆图谱的复习状态由本人选择。
