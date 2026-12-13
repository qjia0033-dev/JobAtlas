# JobAtlas · 岗位题图

**[打开工作区](https://jobatlas-jq.furryarch128.chatgpt.site/)**　·　[试试记忆图谱](https://jobatlas-jq.furryarch128.chatgpt.site/#memory)　·　[项目介绍](https://jobatlas-jq.furryarch128.chatgpt.site/#case)　·　[演示文稿](docs/JobAtlas.pptx)

**江倩**　独立完成产品设计、UI/UX、开发与测试

面试前，从岗位要求找到该练的题和投递时的简历。练完后，凭几个关键词回想自己怎么答。

[![博物馆现场交付工程师的岗位要求、面试题和简历原文](docs/images/network.png)](https://jobatlas-jq.furryarch128.chatgpt.site/)

## 试一道题

**青铜厅 12 座展柜完成了试点，可以直接签收全馆 26 个展厅吗？**

点图中的「试点验收范围」，回到简历原句核对。写下回答，展开追问，保存后打开「查看记忆图谱」。可以编辑记忆点、找到同样用过它的题，再按回忆情况安排复习。

[![按岗位和简历版本隔离的记忆图谱](docs/images/recall.png)](https://jobatlas-jq.furryarch128.chatgpt.site/#memory)

## 我做了什么

| 设计问题 | 实现 |
| --- | --- |
| 为什么练这道题？ | [岗位题图](src/preparation.js)把每条要求连到问题、追问和简历依据。点连线可以检查原文。 |
| 检索找错了怎么办？ | 我用 [32 条标注样本](eval/README.md)验证 BM25。8 条缺少依据的要求中，有 4 条仍返回候选，所以保留人工核对。 |
| 面试时简历已经改了怎么办？ | [投递副本](src/core/task.js)单独保存。练习时读投递的那一版。 |
| 练过很多遍，怎么复习？ | [记忆图谱](src/core/recall.js)将同题归在一起，保留每次作答。先看记忆点，展开回答后自评。 |

六个虚构岗位各有四组专属题，打开即可试用。也可以自填其他职位，按岗位要求和核对结果生成练习。支持导入文字型 PDF、DOCX、TXT 或粘贴简历。简历和作答保存在本机浏览器，工作区不会向企业发送申请。

[操作演示](docs/images/walkthrough.gif)　·　[项目 PDF](docs/JobAtlas.pdf)　·　[English](docs/JobAtlas-en.pdf)　·　[工程实测](ENGINEERING.md)　·　[系统架构](docs/architecture.md)　·　[操作手册](docs/runbook.md)

## 本地运行

可以下载 [单文件工作区](https://github.com/qjia0033-dev/JobAtlas/raw/refs/heads/main/demo/JobAtlas.html)，用浏览器直接打开。开发环境需要 Node.js 22.13 或更高版本。

```sh
npm ci
npm start
```
