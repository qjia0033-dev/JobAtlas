# RoleTrace · 求职工作区

**江倩**　独立完成产品设计、UI/UX、开发与测试。

面试前，怎么找回投出的简历，知道该练什么？我把每份申请的岗位要求、简历原文和练习题连成了一张可检索的图。

[下载工作区](https://github.com/qjia0033-dev/RoleTrace/raw/refs/heads/main/demo/RoleTrace.html)　·　[案例 PDF](docs/RoleTrace.pdf)　·　[演示文稿](docs/RoleTrace.pptx)　·　[English](docs/RoleTrace-en.pdf)　·　[技术实测](ENGINEERING.md)

[![面试准备图谱，从岗位要求追到简历原文和练习题](docs/images/network.png)](docs/images/network.png)

下载后用 Chrome 或 Edge 打开，进入 **面试准备** 搜 `SQL`。点击经历或连线查看依据，也可以从原句出一道追问。内置虚构案例，无需上传简历。

## 关键设计

| 问题 | 实现 |
| --- | --- |
| 为什么推荐这道题？ | 我按岗位和简历检索五组题。点[图谱连线](docs/images/graph.png)查看来源，用户可以自己[关联练习题](src/preparation.js)。 |
| 做了前后对比，就能写成 A/B 实验吗？ | [编号联动](docs/images/evidence.png)让人能直接核对实验条件。[逐条改稿](docs/images/tailor.png)只保存勾选的修改。 |
| 一份简历继续改，怎么保留投递记录？ | 每次投递都[保存独立副本](src/core/task.js)。后续练习读取原副本，缺失时明确报错。 |
| 做过搜索页原型，能证明写过前端代码吗？ | [32 条检索实测](eval/README.md)中，8 条缺少依据的要求仍有 4 条返回候选。因此，检索只给出建议，由本人确认。 |

[查看动图，从改稿到投递](docs/images/walkthrough.gif)　·　[从原文出题](docs/runbook.md#从准备图谱核对一次追问)

## 本地运行

使用 Node.js 22.13 或更新版本。[下载完整项目](https://github.com/qjia0033-dev/RoleTrace/archive/refs/heads/main.zip) 后解压，打开 `index.html` 浏览作品页。

```sh
npm ci
npm start
```

[系统架构](docs/architecture.md)　·　[使用与排障](docs/runbook.md)　·　[测试方法](ENGINEERING.md#如何复测)　·　[两页中文案例](docs/RoleTrace-zh.pdf)

工作区在浏览器本机运行，不提交申请。评分与点评来自预设案例，导入资料只保存在当前浏览器。
