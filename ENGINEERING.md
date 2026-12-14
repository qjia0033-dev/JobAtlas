# JobAtlas · 从原文核对到练习复盘

[打开工作区](https://qjia0033-dev.github.io/JobAtlas/#workspace) · [系统架构](docs/architecture.md) · [操作手册](docs/runbook.md) · [两页作品 PDF](docs/JobAtlas-zh.pdf)

## 两组数字分别说明什么

**200 条历史工单是虚构简历里的项目案例。** 周宁应聘澄屿科技的 AI 产品经理。同一批工单中，前五条检索结果包含正确依据的工单从 142 条增至 168 条。离线命中率从 71% 到 84%，提高 13 个百分点。线上解决率还需要用户问题处理结果才能计算。

**32 条岗位要求用于复测 JobAtlas。** [评估脚本](eval/run.js)用四份虚构简历检索原文，再与事先标注的依据比对。[结果](eval/README.md)显示，8 条没有对应经历的要求中，仍有 4 条返回候选。因此，检索结果由本人核对。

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
npm run test:workflow
npm run test:browser
npm run test:ux
npm run test:site
```

浏览器测试使用本地 HTML、虚构资料和模拟手机视口。部分脚本会更新截图，评估命令会重新生成报告。示例点评采用预设输入，记忆图谱的复习状态由本人选择。
