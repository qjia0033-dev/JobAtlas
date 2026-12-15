# JobAtlas ｜ 求职工作区

同一份简历改了几版，面试前怎么找回投给这家公司的那一份？我把简历、面试题和上次写到一半的回答都存在这份申请里。

**[打开工作区](https://qjia0033-dev.github.io/JobAtlas/#workspace)**　·　[练一道 AI 产品经理面试题](https://qjia0033-dev.github.io/JobAtlas/#preparation)　·　[看两分钟操作](https://qjia0033-dev.github.io/JobAtlas/docs/walkthrough.mp4)　·　[下载离线版](https://github.com/qjia0033-dev/JobAtlas/raw/refs/heads/main/demo/JobAtlas.html)

[![从 AI 产品经理的岗位要求找到面试题和简历原文](docs/images/network.png)](https://qjia0033-dev.github.io/JobAtlas/#preparation)

## 岗位写「多记的款项」，简历写「重复录入」

旧版把「订单统计」排在第一位。查了匹配记录，两段话只对上了一个「的」字。我改了中文查找方式，还让求职者自己换词查。输入「重复录入」，就能选中核对流水号的那段经历。

<img src="docs/images/matching.png" alt="改搜重复录入，选中真正查过重复交易的经历" width="530">

我用 7 份模拟简历、56 项岗位要求[比较了两版检索](eval/README.md)。只靠单个汉字推荐经历的情况从 9 次降到 0 次。有相关经历的 42 项要求中，第一条选对的次数从 32 次降到 28 次，漏掉的从 3 次增至 9 次。遇到换了说法的经历，可以展开其他段落，或重新搜索。

## 从投递到面试

| 要做的事 | 在哪里完成 |
|---|---|
| 新建申请 | [导入 PDF、DOCX、TXT](https://qjia0033-dev.github.io/JobAtlas/#workspace)，或粘贴简历。岗位要求每行写一条。 |
| 核对经历 | 在「岗位匹配」选原文，缺少经历的标成待补充。导出准备清单，带走题目、追问和自己的回答。 |
| 根据岗位练习 | 在[岗位题图](https://qjia0033-dev.github.io/JobAtlas/#preparation)沿线查看经历，回答主问题和追问。首次记录投递会保存当时的简历，换一份工作也能回头继续练。 |
| 复习 | 点[记忆图谱](https://qjia0033-dev.github.io/JobAtlas/#memory)上的一个记忆点，回看相关问题和历次作答。 |

资料保存在本机浏览器。换设备前，在「使用与隐私」导出备份。

**江倩**　独立负责产品设计、交互与开发。浏览器在本机解析简历，用 BM25 查找经历，用 D3 展示关联。

[产品案例](https://qjia0033-dev.github.io/JobAtlas/#case) · [架构与数据流](docs/architecture.md) · [评测记录](eval/comparison.json) · [工程测试](ENGINEERING.md) · [部署与使用](docs/runbook.md) · [中文 PDF](docs/JobAtlas-zh.pdf) · [English](docs/JobAtlas-en.pdf) · [演示稿](docs/JobAtlas.pptx)

## 本地运行

用 Docker 启动 `docker compose up --build`，打开 [localhost:4173](http://127.0.0.1:4173/)。

使用 Node.js 22.13 或更高版本。运行后打开 [本机工作区](http://127.0.0.1:4173/#workspace)。

```sh
npm ci
npm start
```
