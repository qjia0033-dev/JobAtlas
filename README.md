# JobAtlas · 岗位题图

**[产品官网](https://qjia0033-dev.github.io/JobAtlas/)**　·　**[直接进入工作区](https://qjia0033-dev.github.io/JobAtlas/#workspace)**　·　[试试记忆图谱](https://qjia0033-dev.github.io/JobAtlas/#memory)　·　[项目介绍](https://qjia0033-dev.github.io/JobAtlas/#case)　·　[两页作品 PDF](docs/JobAtlas-zh.pdf)　·　[演示文稿](docs/JobAtlas.pptx)

**江倩**　独立完成产品设计、UI/UX、开发与测试

左侧的练习清单随岗位切换。点右上角「开始练习」进入第一道未完成的题。有草稿时，点「继续草稿」接着写。用示例体验无需登录或导入简历。

[![AI 产品经理的岗位要求、面试题和简历原文](docs/images/network.png)](https://qjia0033-dev.github.io/JobAtlas/#workspace)

## 试一道 AI 产品经理面试题

**离线命中率从 71% 升到 84%，能说明线上解决率提高了吗？**

**不能。** 在这组虚构的 200 条历史工单里，前五条检索结果包含正确依据的工单从 142 条增至 168 条。线上解决率还没有测。

在澄屿科技 AI 产品经理的清单中选第 3 题「命中率与解决率」，核对周宁的简历原句。回答主问题和追问时，草稿会随输入保存在本机。点「完成练习」后，这次作答才进入记忆图谱。

[![按岗位和简历版本隔离的记忆图谱](docs/images/recall.png)](https://qjia0033-dev.github.io/JobAtlas/#memory)

## 换个岗位试试

切换到 AI 解决方案工程师或大模型应用工程师，比较同一段经历会引出哪些追问。加上六个博物馆相关岗位，共 9 个示例岗位、36 道专属题。

- [岗位题图](src/preparation.js)把岗位要求、问题和简历原文连起来。两张图都用 [D3 力导向布局](src/atlas.js)，可以拖动、缩放。
- [投递副本](src/core/task.js)保留当时的简历。后来改稿，旧申请仍用原版。
- [记忆图谱](src/core/recall.js)用共享记忆点串起多道题。题目颜色显示最近自评。「记得」「有点忘」「忘了」由本人选择，未选择时显示「未自评」。
- [检索评估](eval/README.md)用另一组 32 条虚构岗位要求检查原文匹配。8 条缺少依据的要求中有 4 条仍返回候选，因此保留人工核对。

点「添加岗位」，选「导入新简历」，拖入 PDF、DOCX、TXT 或粘贴经历，与岗位描述一起保存。「投递看板」默认显示当前岗位所属的类别，可切换个人申请和示例。在「练习记录」可以导出复习笔记。简历与进度只保存在当前浏览器，工作区不会向企业发送申请。

[操作演示](docs/images/walkthrough.gif)　·　[项目 PDF](docs/JobAtlas.pdf)　·　[English](docs/JobAtlas-en.pdf)　·　[工程实测](ENGINEERING.md)　·　[系统架构](docs/architecture.md)　·　[操作手册](docs/runbook.md)

## 本地运行

可以下载 [单文件工作区](https://github.com/qjia0033-dev/JobAtlas/raw/refs/heads/main/demo/JobAtlas.html)，用浏览器直接打开。开发环境需要 Node.js 22.13 或更高版本。

```sh
npm ci
npm start
```
