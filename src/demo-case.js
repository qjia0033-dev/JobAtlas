import interviews from './role-examples.json' with { type: 'json' }
// Fictional museum case. Each interview set follows its own posting, in requirement order.
const fact = (id, title, subtitle, ...bullets) => ({ id, title, subtitle, bullets })
export const cv = {
  versionId: 'museum-field-v1',
  versionName: '沈砚秋 · 现场交付版',
  facts: [
    fact('school', '测控技术与仪器', '东岭工学院 · 本科', '主修传感器原理、工程测量与仪器校准。'),
    fact(
      'funnel',
      '青铜厅展柜告警试点',
      '现场交付 · 联调专员',
      '用便携温湿度计与柜内探头做同点比对，发现三处湿度读数偏移。',
      '对照两周告警日志、开柜记录和空调启停时间，逐条复核告警。',
      '试点只覆盖青铜厅 12 座展柜，未在全馆 26 个展厅上线。',
    ),
    fact(
      'store',
      '跨馆展签核对',
      '现场巡检助理',
      '记录断电演练中门禁、补光灯与新风的恢复顺序，整理值班处置卡。',
      '逐件比对二维码导览与展签，补齐台账中的英文别名和年代。',
    ),
    fact('research', '恒温库搬迁交接', '点位复核', '参与恒温库搬迁，负责传感器编号、拍照和交接签认。'),
  ],
}
function role(n, company, city, needs, scores) {
  const { role: position, qs: roleQuestions } = interviews[n]
  if (needs.length !== roleQuestions.length) throw Error('每一条岗位要求都需要对应的主问题和追问。')
  return {
    company,
    position,
    city,
    cities: [city],
    industry: '文博展陈',
    kind: 'pos',
    type: '社招',
    needs,
    scores,
    roleQuestions,
    jdText: needs.map(([text]) => text).join('\n'),
  }
}
export const jobs = [
  role(
    0,
    '栖光展陈',
    '杭州',
    [
      ['排查展柜探头读数偏移', 'funnel', 0, 'met'],
      ['核对二维码导览与展签台账', 'store', 1, 'met'],
      ['有全馆告警系统上线经验', 'funnel', 2, 'partial', 'data-solve'],
      ['独立设计过物联网平台者优先', null, 0, 'gap'],
    ],
    [85, 75, 90],
  ),
  role(
    1,
    '知简文库',
    '南京',
    [
      ['核对展签和导览字段', 'store', 1, 'met'],
      ['比对多系统日志时间', 'funnel', 1, 'met'],
      ['独立负责库房资产追踪', 'research', 0, 'partial', 'team-role'],
      ['制定跨馆数据标准', null, 0, 'gap'],
    ],
    [79, 77, 85],
  ),
  role(
    2,
    '望川策展',
    '上海',
    [
      ['管理开放周现场风险', 'funnel', 0, 'partial', 'team-role'],
      ['编写值班交接操作卡', 'store', 0, 'met'],
      ['管理全馆验收与变更', 'funnel', 2, 'partial', 'data-solve'],
      ['编制展览预算', null, 0, 'gap'],
    ],
    [69, 65, 84],
  ),
  role(
    3,
    '云栈测控',
    '苏州',
    [
      ['比对传感器同点读数', 'funnel', 0, 'met'],
      ['记录断电恢复顺序', 'store', 0, 'met'],
      ['实施全馆平台压力测试', 'funnel', 2, 'partial', 'data-solve'],
      ['编写自动化回归用例', null, 0, 'gap'],
    ],
    [84, 74, 90],
  ),
  role(
    4,
    '拾卷文化',
    '成都',
    [
      ['核实文物英文别名', 'store', 1, 'met'],
      ['核对展签年代信息', 'store', 1, 'met'],
      ['统筹导览内容审核', 'store', 1, 'partial', 'team-role'],
      ['独立完成策展叙事', null, 0, 'gap'],
    ],
    [76, 67, 77],
  ),
  role(
    5,
    '鹿原馆藏',
    '宁波',
    [
      ['登记搬迁设备与交接记录', 'research', 0, 'met'],
      ['按开柜记录复核告警', 'funnel', 1, 'met'],
      ['统筹全馆传感点位', 'funnel', 2, 'partial', 'team-role'],
      ['起草文物借展协议', null, 0, 'gap'],
    ],
    [77, 71, 82],
  ),
]
