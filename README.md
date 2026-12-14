# JobAtlas · 求职工作区

导入简历，粘贴岗位要求，按每份申请准备面试、跟进投递。

**[进入工作区](https://qjia0033-dev.github.io/JobAtlas/#workspace)**　·　[看 AI 产品经理示例](https://qjia0033-dev.github.io/JobAtlas/#preparation)　·　[下载离线版](https://github.com/qjia0033-dev/JobAtlas/raw/refs/heads/main/demo/JobAtlas.html)

[![准备第一份申请，左边填岗位要求，右边导入自己的简历](docs/images/application.png)](https://qjia0033-dev.github.io/JobAtlas/#workspace)

## 每次申请都能找回当时的简历

- **投递前**　导入 PDF、DOCX、TXT 或粘贴经历。岗位要求每行一条，逐条核对简历原文，缺少依据的可以标成「待补充」。
- **准备面试**　从岗位题图选一条要求，沿线查看关联经历，练习主问题和追问。草稿自动保存，完成的回答会进入记忆图谱。
- **投递后**　在看板记录进度、截止日和跟进备注。首次记录投递会锁定当时的简历。以后改稿，旧申请仍能接着练。

免登录。资料以明文保存在当前浏览器。换设备或清除浏览器数据前，请在「使用与隐私」导出备份。工作区不代投简历。

## 我做了哪些设计

**江倩**　独立完成产品设计、UI/UX、开发与测试

| 我遇到的问题 | 实现与验证 |
| --- | --- |
| 检索到的经历真的符合岗位要求吗？ | [32 条虚构岗位要求的测试](eval/README.md)中，8 条缺少依据的要求里有 4 条仍返回候选。于是我保留原文和手动核对，让用户决定是否采纳。 |
| 改一份简历，会影响以前的投递吗？ | [投递时保存副本](src/core/task.js)，[按申请和版本关联练习](src/core/practice-identity.js)。投递前未写完的答案可以继续。 |
| 一段经历能回答哪些问题？ | [岗位题图](src/preparation.js)连接要求、经历和追问。[记忆图谱](src/core/recall.js)通过共享记忆点串起已练题目，按自评安排复习。 |

[![在记忆图谱中按记忆点回看自己的作答，图中使用虚构资料](docs/images/recall.png)](https://qjia0033-dev.github.io/JobAtlas/#memory)

[官网](https://qjia0033-dev.github.io/JobAtlas/)　·　[项目介绍](https://qjia0033-dev.github.io/JobAtlas/#case)　·　[两页作品 PDF](docs/JobAtlas-zh.pdf)　·　[English](docs/JobAtlas-en.pdf)　·　[演示文稿](docs/JobAtlas.pptx)　·　[工程实测](ENGINEERING.md)　·　[系统架构](docs/architecture.md)　·　[操作手册](docs/runbook.md)

## 本地运行

使用 Node.js 22.13 或更高版本。运行后打开 [本机工作区](http://127.0.0.1:4173/#workspace)。

```sh
npm ci
npm start
```
