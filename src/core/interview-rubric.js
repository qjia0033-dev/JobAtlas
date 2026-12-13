// 面试「模拟训练」评价标准：与代码一起版本化。按行为描述分级。
// 评分只给每个维度 1–5 的行为锚定描述，不给总分、百分比或「通过率」。
//
// 来源（2026-10-25 复核：OPM 三个链接返回 200，页面标题分别为 "Structured Interviews" / "Competencies"，指南 PDF 文件时间为 2008-09；
// Indeed 的 STAR 文章返回 403、正文没有读到，标「待核实」。以下措辞是本产品的具体化，不是原样翻译）：
// - 美国人事管理局（OPM）结构化面试指南（评分量表 + 行为示例，即行为锚定评分的做法）：
//   页面 https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/
//   指南 PDF https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/guide.pdf
// - OPM 胜任力（competencies）：https://www.opm.gov/policy-data-oversight/assessment-and-selection/competencies/
// - STAR 行为面试法（情境 / 任务 / 行动 / 结果）：
//   Indeed「STAR 面试回答法」https://www.indeed.com/career-advice/interviewing/how-to-use-the-star-interview-response-technique（待核实）
//
// 「待核实」：指南正文是否逐字使用「BARS」一词、其评分量表示例是几级，本文件没有逐段对照；本产品用 1–5 级、只写 1/3/5 三级锚定，级数不宣称与指南一致；
// STAR 的细节描述因 Indeed 页面读不到而未逐段对照；六个胜任力维度是产品自拟组合，不宣称 OPM 或其他机构恰好定义这六个。
// BARS 的 1/3/5 三级锚定文字是本产品依据 STAR 与胜任力维度自己写的可观察描述。
export const RUBRIC_VERSION = 'interview-rubric-1';

export const SOURCES = Object.freeze({
  opm: Object.freeze({
    title: 'U.S. Office of Personnel Management — Structured Interviews',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/',
  }),
  opmGuide: Object.freeze({
    title: 'OPM — Structured Interviews: A Practical Guide（含行为锚定评分量表）',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/guide.pdf',
  }),
  opmCompetencies: Object.freeze({
    title: 'U.S. Office of Personnel Management — Competencies',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/competencies/',
  }),
  indeedStar: Object.freeze({
    title: 'Indeed — How To Use the STAR Interview Response Technique（待核实）',
    url: 'https://www.indeed.com/career-advice/interviewing/how-to-use-the-star-interview-response-technique',
  }),
});

// 每个维度：name 名称、meaning 含义、anchors 的 1/3/5 三级可观察行为描述、types 适用题型（题目分类）。
// 锚定描述是给模型和界面看的「可观察行为」，不是给用户看的「多少分」。
export const DIMENSIONS = Object.freeze([
  Object.freeze({
    id: 'communication', name: '沟通表达', meaning: '能不能把一件事讲清楚：直接回应问题、有结构、有重点，听者不用反复追问就能跟上。',
    anchors: Object.freeze({
      1: '回答零散、跑题或只说感受，关键经过和信息缺失，听者需要反复追问才能明白。',
      3: '能按一定顺序把主要经过讲完，结论和做法基本清楚，但重点不突出，部分细节含糊。',
      5: '一开头就给出结论，按清晰的结构（如 STAR）展开，关键数字和本人做法突出，听者一次就能抓住重点。',
    }),
    types: Object.freeze(['自我介绍', '动机', '实习深挖', '行为', '自我认知', '压力', '情境', '群面', '收尾']),
  }),
  Object.freeze({
    id: 'problem-solving', name: '解决问题', meaning: '会不会分析和拆解问题、用依据支撑做法、根据结果复盘和调整。',
    anchors: Object.freeze({
      1: '只讲感受或重复结果，没有说明自己怎么分析、怎么做的。',
      3: '能说出自己做了什么和大概的依据，但缺少拆解过程，结果和做法之间的关系没讲清。',
      5: '清楚说明问题怎么拆、依据是什么、为什么选这个做法、结果和复盘能对得上。',
    }),
    types: Object.freeze(['实习深挖', '行为', '压力', '情境']),
  }),
  Object.freeze({
    id: 'teamwork', name: '团队协作', meaning: '能不能讲清自己在团队里的角色、如何推进共同目标、如何协调分歧。',
    anchors: Object.freeze({
      1: '把团队成果说成个人成果，或只讲自己，看不出和其他人的配合。',
      3: '能说明自己在团队里的分工和一次配合，但遇到分歧、掉链子等冲突时的处理比较含糊。',
      5: '讲清本人角色、如何推进共同目标、遇到分歧时的具体做法和最终结果。',
    }),
    types: Object.freeze(['行为', '情境', '群面']),
  }),
  Object.freeze({
    id: 'initiative', name: '主动性/驱动力', meaning: '是不是主动发现问题、承担额外的事，并在困难里自己驱动、坚持做下去。',
    anchors: Object.freeze({
      1: '都是被安排才做，没有主动承担、提前发现或坚持到底的例证。',
      3: '有主动做事的例子，但为什么主动、遇到阻力后怎么坚持没有讲清。',
      5: '主动发现问题或承担额外任务，讲清动机、坚持过程和最终结果。',
    }),
    types: Object.freeze(['动机', '实习深挖', '行为', '自我认知']),
  }),
  Object.freeze({
    id: 'motivation', name: '岗位动机匹配', meaning: '为什么做这个岗位/行业、对岗位的了解程度、和自身经历是否一致。',
    anchors: Object.freeze({
      1: '动机空洞（如“想学习”“平台好”），和自身经历对不上。',
      3: '能说出一个理由和一点自身准备，但对岗位要求或行业了解不深。',
      5: '动机具体、有经历支撑，讲清对岗位/行业的理解和自己的准备，和投递方向一致。',
    }),
    types: Object.freeze(['自我介绍', '动机', '收尾']),
  }),
  Object.freeze({
    id: 'expertise', name: '专业能力', meaning: '岗位所需的方法、工具、专业知识是否说对、用对，并能落到具体工作场景。',
    anchors: Object.freeze({
      1: '讲不出具体方法或工具，或明显说错，回答停留在概念和套话。',
      3: '能提到相关方法/工具和一个例子，但深度不够，或和题目要解决的场景脱节。',
      5: '方法、工具和概念用得准确，能结合具体工作场景说明取舍、过程和结果。',
    }),
    types: Object.freeze(['实习深挖', '行为', '情境']),
  }),
]);

export const DIMENSION_IDS = Object.freeze(new Set(DIMENSIONS.map((d) => d.id)));
export const dimensionById = (id) => DIMENSIONS.find((d) => d.id === id) || null;

// 旧题目没有 dimensions 字段时，按能力标签归到维度（一个标签只归一个维度，取并集去重）。
// 新题直接写 dimensions，这个映射只用于老题和选题时算维度覆盖。
export const TAG_DIMENSIONS = Object.freeze({
  '沟通说服': 'communication',
  '自我认知': 'communication',
  '分析解决': 'problem-solving',
  '失败复盘': 'problem-solving',
  '时间管理': 'problem-solving',
  '团队协作': 'teamwork',
  '冲突处理': 'teamwork',
  '领导力': 'teamwork',
  '主动性': 'initiative',
  '抗压': 'initiative',
  '学习能力': 'initiative',
  '成就': 'initiative',
  '动机匹配': 'motivation',
  '行业理解': 'motivation',
});

// 题目适用的评价维度 id 列表：先看显式 dimensions，再看 tags 映射；都不认识就返回空（不猜测）。
export function dimensionsOf(question) {
  const q = question || {};
  const ids = Array.isArray(q.dimensions) && q.dimensions.length ? q.dimensions : (Array.isArray(q.tags) ? q.tags : []).map((t) => TAG_DIMENSIONS[t]).filter(Boolean);
  return [...new Set(ids.filter((id) => DIMENSION_IDS.has(id)))];
}
