import {
  LayoutDashboard,
  Search,
  Files,
  MessagesSquare,
  Columns3,
  Plus,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  Sparkles,
  MapPin,
  BriefcaseBusiness,
  CheckCheck,
  FileText,
  PanelLeft,
  History,
  Upload,
  Clock3,
  X,
  Bookmark,
  Send,
  ArrowUp,
  Info,
  CircleDashed,
  CheckCircle2,
  AlertCircle,
  Play,
  ClipboardList,
  RotateCcw,
  Menu,
} from 'lucide'
import { questions } from './questions.js'
import * as W from './workspace.js'
import * as C from './core/library.js'
import { redact } from './core/redact.js'
import { buildDraft, suggestions } from './tailor.js'
import { dimensionsOf, dimensionById } from './core/interview-rubric.js'
import { trainingContextKey } from './core/training.js'
import { jdText, findTask } from './core/task.js'
import { today, STATUSES, canTransition, computeHint, ROUNDS, END_REASONS } from './core/status.js'
import { recommend } from './core/recommend.js'
import { rankLexicalDocuments } from './core/search.js'
import { readFile } from './import.js'
const icons = {
  LayoutDashboard,
  Search,
  Files,
  MessagesSquare,
  Columns3,
  Plus,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  Sparkles,
  MapPin,
  BriefcaseBusiness,
  CheckCheck,
  FileText,
  PanelLeft,
  History,
  Upload,
  Clock3,
  X,
  Bookmark,
  Send,
  ArrowUp,
  Info,
  CircleDashed,
  CheckCircle2,
  AlertCircle,
  Play,
  ClipboardList,
  RotateCcw,
  Menu,
}
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[
    name
  ][2]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('')}</svg>`
const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const $ = (s) => document.querySelector(s)
const btn = (action, label, cl = '', ico = '') =>
  `<button type="button" class="${cl}" data-act="${e(action)}">${ico ? icon(ico, 16) : ''}${label}</button>`
const key = 'workshop-jq-v2'
const libOf = (s) => W.preparation(s.apps.find((a) => a.id === s.current)).library
let state,
  screen = 'home',
  active = 'main',
  filter = '',
  category = '',
  exclude = new Set(),
  clock,
  round = null,
  uploadTicket = 0,
  noticeTimer
const current = () => state.apps.find((x) => x.id === state.current)
const nav = {
  home: ['LayoutDashboard', '求职工作区'],
  jobs: ['Search', '找岗位'],
  cv: ['Files', '我的简历'],
  practice: ['MessagesSquare', '面试准备'],
  board: ['Columns3', '投递看板'],
  records: ['History', '练习记录'],
}
const art = $('#art').innerHTML
const modal = $('#modal')
const logo = `<svg viewBox="0 0 40 40" width="35" height="35" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#5b4bed"/><path fill="#c8c7ff" d="m6 11 8 1 4 15-7 1z"/><path fill="#fff" d="M11 28 20 9l7 1-9 17z"/><path fill="#dddfff" d="m20 9 7 1 3 17-7 2z"/><path fill="#fff" d="M23 29l7-17h6l-6 15z"/></svg>`
function mark(i) {
  const paths = [
    'M4 22 15 5l7 11-5 8-4-6-3 4zM19 25l6-10 4 10z',
    'M6 20Q6 4 26 5 30 25 12 25l10-15z',
    'M4 5h10v10H4zM17 5h10v10H17zM4 18h10v10H4zM17 18h10v10H17z',
    'M5 23 11 9l6 7 6-9 5 16z',
  ]
  return `<span class="mark c${i % 4}"><svg viewBox="0 0 32 32" width="23" height="23"><path fill="currentColor" d="${paths[i % 4]}"/></svg></span>`
}
function addVersion(s, version) {
  if (s.resumes.some((v) => v.versionName === version.versionName))
    throw Error('这个简历版本名已使用，请换一个名字。')
  s.resumes.push(version)
}
function save(fn) {
  const next = structuredClone(state)
  fn(
    next,
    next.apps.find((x) => x.id === next.current),
  )
  localStorage.setItem(key, JSON.stringify(next))
  state = next
}
function notify(s) {
  const t = $('#toast')
  clearTimeout(noticeTimer)
  t.hidden = false
  t.textContent = s
  noticeTimer = setTimeout(() => (t.hidden = true), 3400)
}
function showError(error) {
  const target = modal.open ? $('#err') : $('#error')
  if (target) {
    target.hidden = false
    target.textContent = error.message
  } else notify(error.message)
}
function pop(title, body, wide = false) {
  document.body.classList.remove('open')
  uploadTicket++
  modal.className = wide ? 'wide' : ''
  modal.innerHTML = `<div class="dialogHead"><h2>${e(title)}</h2><button aria-label="关闭" data-act="close">${icon('X')}</button></div><div class="pad">${body}<p id="err" class="warning" role="alert" hidden></p></div>`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function go(page, tab = 'main') {
  if (modal.open) modal.close()
  $('#toast').hidden = true
  document.body.classList.remove('open')
  clearInterval(clock)
  round = null
  screen = page
  active = tab
  filter = ''
  category = ''
  exclude = new Set()
  render()
  window.scrollTo(0, 0)
}
function render() {
  const job = current()
  $('#rail').innerHTML =
    `<button class="word" data-act="nav:home">${logo}Workshop</button><p class="label">工作台</p>
 <nav>${Object.entries(nav)
   .map(([k, [ic, n]]) =>
     btn(
       'nav:' + k,
       n + (k === 'board' ? ' <small>' + state.apps.length + '</small>' : ''),
       screen === k ? 'chosen' : '',
       ic,
     ),
   )
   .join('')}</nav>
 <div class="rule"></div><p class="label">我的岗位 ${btn('add', icon('Plus', 16) + '<span class="visuallyHidden">添加岗位</span>', 'tiny')}</p>
 <div class="pinned">${state.apps.map((a, i) => btn('focus:' + i, mark(i) + '<span>' + e(a.company) + '</span>', a.id === state.current ? 'current' : '')).join('')}</div>
 <div class="bottom">${btn('about', '作品说明', '', 'Info')}${btn('reset', '重置演示', '', 'RotateCcw')}
 <div class="author"><b>JQ</b><div>JQ 的作品集<small>产品设计 · UI/UX · 开发</small></div></div></div>`
  $('#top').innerHTML =
    `<div class="row"><button class="menu" data-act="menu" aria-label="菜单">${icon('Menu', 22)}</button><span class="crumb">${icon('PanelLeft', 18)} 工作台 ${icon('ChevronRight', 14)}</span><b>${nav[screen][1]}</b></div>
 <div class="row">${btn('about', '作品演示', 'quiet', 'Play')}${btn('upload', '导入简历', 'outline', 'Upload')}${btn('add', '添加岗位', 'primary', 'Plus')}</div>`
  $('#main').innerHTML =
    `<p role="alert" class="warning" id="error" hidden></p>` +
    { home, cv: resumes, board, practice, jobs: finder, records }[screen](job)
}
const intro = (title, note, actions = '') =>
  `<div class="heading"><div><h1>${e(title)}</h1><p>${e(note)}</p></div>${actions}</div>`
const tag = (s, cl = '') => `<span class="tag ${cl}">${e(s)}</span>`
const statuses = {
  met: ['已匹配', 'green', 'CheckCircle2'],
  partial: ['部分匹配', 'orange', 'AlertCircle'],
  gap: ['待补充', 'muted', 'CircleDashed'],
  pending: ['待核对', 'blue', 'Search'],
}
const actions = (a) => `<div class="actions">${a}</div>`
function evidence(job, fit) {
  return fit.requirements
    .map((r, i) => {
      const [label, color, ico] = statuses[r.status]
      const f = W.source(job).facts.find((f) => f.id === r.sourceIds[0])
      return `<details class="req" ${i === 0 ? 'open' : ''}><summary><i class="${color}">${icon(ico, 19)}</i><strong>${e(r.text)}</strong>${tag(label, color)}${icon('ChevronDown', 16)}</summary>
  <div class="proof"><p>${f ? e(f.title) + ' · ' : ''}${e(r.note)}</p>
  ${fit.summary ? (r.status === 'partial' ? btn('train:' + W.getFixture(job).needs[i][4], '针对这点练习 →', 'text') : r.status === 'gap' ? btn('stories', '整理相关经历 →', 'text') : '') : btn('verify:' + i, '选择原文并核对 →', 'text')}</div></details>`
    })
    .join('')
}
function home(j) {
  const fit = W.matches(j),
    r = W.source(j),
    score = fit.summary?.total
  const completed = fit.requirements.filter((x) => x.status !== 'pending').length
  const last = state.sessions.filter((x) => x.job === j.id && x.version === r.versionId)
  const curr = W.getFixture(j) === W.jobs[0]
  const hint = curr
    ? '你的简历有改版前后的数据，但没有做过随机对照实验。试着解释这两个数字能说明什么。'
    : fit.summary
      ? '从还没讲清的要求开始。选一段相关经历，说清你在团队中具体做了什么。'
      : fit.requirements.some((x) => x.status === 'pending')
        ? '逐条选择能支持岗位要求的简历原文。词语相同的段落只作为核对线索。'
        : '所有要求都已核对。可以按当前岗位练习，注意区分个人贡献与团队成果。'
  const next = fit.requirements.find((x) => (fit.summary ? x.status !== 'met' : x.status === 'pending'))
  return `<section class="hero"><div class="art">${art}</div><div class="heroBody">
 <div class="row role">${mark(state.apps.indexOf(j))}<b>${e(j.company)}</b>${btn('switch', '切换岗位 ' + icon('ChevronDown', 13), 'switch')}</div>
 <h1>${e(j.position)}</h1><div class="row meta">${j.city ? icon('MapPin', 15) + e(j.city) : ''}${icon('BriefcaseBusiness', 15)}${e(j.industry || '自定义岗位')}${icon('FileText', 15)}${e(r.versionName)}</div>
 <div class="row">${r.kind === 'submitted' ? btn('nav:practice', '开始面试练习 ' + icon('ArrowRight', 16), 'primary') : btn('tailor', '诊断并调整简历 ' + icon('ArrowRight', 16), 'primary')}${btn('detail', '查看岗位详情', 'glass')}</div></div></section>
 <div class="steps">${[
   ['jobs', '找到岗位', j.company, 'BriefcaseBusiness'],
   ['cv', '简历诊断', r.kind === 'submitted' ? '投递版已锁定' : '已绑定版本', 'FileText'],
   ['practice', '面试准备', last.length ? last.length + ' 次练习' : '开始练习', 'MessagesSquare'],
   ['board', '投递跟进', j.status, 'Columns3'],
 ]
   .map(([page, t, v, ic], i) =>
     btn(
       page === 'cv' && r.kind !== 'submitted' ? 'tailor' : 'nav:' + page,
       `<i>${icon(ic, 19)}</i><div><strong>${t}</strong><small>${e(v)}</small></div>`,
       i === (r.kind === 'submitted' ? 2 : 1) ? 'focusStep' : '',
     ),
   )
   .join(icon('ChevronRight', 16))}</div>
 <div class="grid"><section class="card match"><div class="between"><h2>岗位匹配分析</h2>${btn('bind', r.kind === 'submitted' ? '查看投递版' : '切换简历', 'text', r.kind === 'submitted' ? 'FileText' : 'RefreshCw')}</div>
 <div class="score">${fit.summary ? `<div class="ring" style="--p:${score}%"><b>${score}</b></div><div><h3>${fit.summary.level} ${tag('示例评分')}</h3><p>技能 ${fit.scores.skills}　经历 ${fit.scores.experience}　教育 ${fit.scores.education}</p></div>` : `<div><h3>${completed} / ${fit.requirements.length} 条要求已核对</h3><p>按简历原文逐项核对，未使用示例分数。</p></div>`}</div>
 <div class="between mini"><b>岗位要求与简历依据</b><small>${fit.requirements.length} 项要求</small></div>${evidence(j, fit)}</section>
 <div class="stack"><section class="card assistant"><div class="row"><i class="spark">${icon('Sparkles', 19)}</i><h2>求职助手</h2></div>
 <small>${curr ? '下一步建议' : next ? '建议先核对' : '准备下一步'}</small><h3>${e(curr ? '别把前后对比说成 A/B 实验' : next?.text || '用自己的话再练一次')}</h3>
 <p>${e(hint)}</p>${btn(curr ? 'replay' : fit.summary || !next ? 'nav:practice' : 'verify:' + Math.max(0, fit.requirements.indexOf(next)), (curr ? '查看纠错示例' : fit.summary || !next ? '按岗位练习' : '核对简历原文') + icon('ArrowUpRight', 16), 'link')}
 <form id="ask"><input name="query" required placeholder="在简历中查找经历" aria-label="查找经历"><button aria-label="查找">${icon('ArrowUp', 16)}</button></form></section>
 <section class="card compact"><div class="between"><h2>投递进度</h2>${btn('nav:board', '查看看板', 'text')}</div><div class="row">${tag(j.status, 'blue')}<span>${j.task.submitted ? '已保存投递快照' : '尚未记录投递'}</span></div>${btn('stage:' + state.apps.indexOf(j), '更新状态 ' + icon('ChevronRight', 14), 'outline full')}</section></div></div>`
}
function finder() {
  const list = filter
    ? recommend(W.jobs, { position: filter }, { today: today(), apps: state.apps }).map((x) => x.row)
    : W.jobs
  return (
    intro('找岗位', '虚构岗位用于体验。你也可以粘贴自己的岗位描述。') +
    `<form class="search" id="search"><input name="query" placeholder="搜索岗位名称或行业" value="${e(filter)}"><button class="primary">搜索</button>${filter ? btn('nav:jobs', '全部岗位', 'outline') : ''}</form><div class="tiles">${
      list
        .map((j) => {
          const i = W.jobs.indexOf(j),
            idx = state.apps.indexOf(findTask(state.apps, j))
          return `<section class="card"><div class="row">${mark(i)}${j.company} ${tag(j.city)}</div><h2>${j.position}</h2><p class="pre">${e(j.jdText)}</p>${btn(idx >= 0 ? 'focus:' + idx : 'take:' + i, idx >= 0 ? '进入工作区 →' : '准备申请', 'primary')}</section>`
        })
        .join('') || '没有匹配的岗位。'
    }</div>`
  )
}
function board() {
  const apps = state.apps
  const groups = [['待投递'], ['已投递', '测评', '笔试'], ['面试'], ['Offer', '已结束']]
  const colors = ['muted', 'blue', 'orange', 'green']
  const submitted = apps.filter((a) => a.task.submitted).length
  const interview = apps.filter((a) => a.history.some((entry) => entry.to === '面试')).length
  const offers = apps.filter((a) => a.history.some((entry) => entry.to === 'Offer')).length
  const metrics = [
    ['目标岗位', apps.length, 'BriefcaseBusiness'],
    ['已提交', submitted, 'Send'],
    ['进入过面试', interview, 'MessagesSquare'],
    ['收到 Offer', offers, 'CheckCheck'],
  ]
  const rows = filter ? apps.filter((a) => a.status === filter) : apps
  const card = (a) => {
    const i = apps.indexOf(a),
      r = W.source(a)
    const hint = computeHint(a)
    const note = a.history.at(-1)?.note
    const status = [a.status, a.status === '面试' ? a.round : a.endReason].filter(Boolean).join(' · ')
    return `<section class="card jobCard">
    <div class="row">${mark(i)}<b>${e(a.company)}</b></div>
    ${btn('focus:' + i, e(a.position), 'titleButton')}
    <div>${tag(status, colors[groups.findIndex((group) => group.includes(a.status))])} ${a.city ? tag(a.city, 'muted') : ''}</div>
    <small>${icon('FileText', 14)} ${e(r.versionName)}</small>
    ${a.deadline && a.status === '待投递' ? `<small>${icon('Clock3', 14)} ${e(a.deadline)} 截止　${e(hint.text)}</small>` : ''}
    ${note ? `<p>${e(note)}</p>` : ''}
    ${btn('stage:' + i, '更新进度 ' + icon('ChevronRight', 14), 'text')}
    </section>`
  }
  return (
    intro(
      '投递看板',
      '跟踪每次申请，面试准备沿用投递时的简历。',
      btn('nav:jobs', '浏览岗位', 'outline', 'Search'),
    ) +
    `<div class="metrics">${metrics.map(([label, value, ico], i) => `<div class="card"><i class="${colors[i]}">${icon(ico, 20)}</i><div><small>${label}</small><strong>${value}</strong></div></div>`).join('')}</div>
 <div class="between boardBar"><div class="filters">${btn('tabBoard:main', '看板', active === 'main' ? 'selected' : '', 'Columns3')}${btn('tabBoard:list', '列表', active === 'list' ? 'selected' : '', 'ClipboardList')}</div>
 <select id="boardFilter" aria-label="筛选申请状态"><option value="">全部状态</option>${STATUSES.map((t) => `<option ${filter === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` +
    (active === 'list'
      ? `<div class="asList">${rows.map(card).join('') || '<p>没有符合条件的岗位。</p>'}</div>`
      : `<div class="board">${groups
          .map((group, n) => {
            const matches = rows.filter((a) => group.includes(a.status))
            return `<div class="col"><h3>${['待投递', '已投递 / 测评', '面试', '结果'][n]}　${matches.length}</h3>${matches.map(card).join('') || '<small>暂无岗位</small>'}</div>`
          })
          .join('')}</div>`)
  )
}
function factList(facts) {
  return facts
    .map(
      (f) =>
        `<article class="fact"><strong>${e(f.title)}</strong><small>${e(f.subtitle)}</small><p class="pre">${e(f.bullets.join('\n'))}</p></article>`,
    )
    .join('')
}
function resumes(j) {
  const r = W.source(j)
  return (
    intro(
      '我的简历',
      j.position + ' · ' + (r.kind === 'submitted' ? '投递时的版本已锁定' : '切换版本只影响当前岗位'),
      btn('upload', '导入简历', 'primary', 'Upload'),
    ) +
    `<div class="tiles">${state.resumes.map((v, i) => `<section class="card"><div class="between"><h2>${e(v.versionName)}</h2>${v.versionId === r.versionId ? tag('当前版本', 'green') : ''}</div>${factList(v.facts)}${actions(btn('download:' + i, '导出文本', 'text') + btn('edit:' + i, '另存为新版本', 'outline') + (r.kind !== 'submitted' && v.versionId !== r.versionId ? btn('attach:' + i, '绑定到当前岗位', 'primary') : ''))}</section>`).join('')}</div>`
  )
}

function field(label, name, value = '', max = 140, lines = 0, optional = false) {
  const attr = `name="${name}" maxlength="${max}" ${optional ? '' : 'required'}`
  return `<label>${e(label)}${lines ? `<textarea ${attr} rows="${lines}">${e(value)}</textarea>` : `<input ${attr} value="${e(value)}">`}</label>`
}
const submit = (t) => `<button class="primary" type="submit">${t}${icon('ArrowRight', 16)}</button>`
function versions() {
  const id = W.source(current()).versionId
  return `<label>使用简历<select name="version">${state.resumes.map((v, i) => `<option value="${i}" ${v.versionId === id ? 'selected' : ''}>${e(v.versionName)}</option>`).join('')}</select></label>`
}
function resumeForm(v) {
  pop(
    v ? '另存简历版本' : '导入简历',
    `<form id="import"><p>所有文件均在本机读取。核对内容并删除联系方式后再保存。</p>
 ${v ? '' : `<label class="drop">${icon('Upload', 24)}选择 PDF、DOCX 或 TXT · 最多 10 MB<input id="file" type="file" accept=".pdf,.docx,.txt"></label><p id="readStatus" role="status">也可以直接在下方粘贴经历。</p>`}
 ${field('简历版本名称', 'name', v ? v.versionName + ' · 修改版' : '我的简历', 65)}
 ${field('核对简历原文 · 每行一条经历，可用「标题｜内容」分隔', 'facts', v ? v.facts.map((f) => [f.title, f.subtitle].filter(Boolean).join(' · ') + '｜' + f.bullets.join(' ')).join('\n') : '', 30000, 9)}
 <small>最多 30 条，每条正文不超过 1000 字。保存后可在工作区切换版本。</small>
 ${submit('确认并保存版本')}</form>`,
    true,
  )
}
function practice(j) {
  const labels = { main: '推荐练习', bank: '全部题库', stories: '我的故事', answers: '答案库', review: '记忆卡' }
  const tabs = `<div class="tabs">${Object.entries(labels)
    .map(([k, t]) => btn('tab:' + k, t, k === active ? 'selected' : ''))
    .join('')}</div>`
  const lib = libOf(state),
    r = W.source(j)
  let body = ''
  if (active === 'stories') {
    body = `<section class="card"><div class="between"><h2>STAR 故事卡</h2>${btn('story', '写一个故事', 'primary', 'Plus')}</div>
 <p>把经历拆成情境、任务、行动和结果。在练习题中按能力标签和内容检索。</p>
 ${lib.stories.map((s, i) => `<article class="fact"><div class="between"><b>${e(s.title)}</b>${btn('story:' + i, '编辑', 'text')}</div><p class="pre">${e(C.storyText(s))}</p>${s.tags.map((t) => tag(t)).join('')}</article>`).join('')}</section>
 <section class="card"><h2>经历问卷</h2>${C.QUESTIONNAIRE.map((q, i) => `<details><summary>${e(q.title)} ${icon('ChevronDown', 16)}</summary><p>${e(q.prompt)}</p><p>${e(q.example)}</p>${btn('prompt:' + i, '用这个主题写故事', 'text')}</details>`).join('')}</section>`
  } else if (active === 'review') {
    const queue = C.practiceQueue(lib, questions)
    const id = [...queue.due, ...queue.fresh][0]
    const a = lib.answers[id]
    body = `<section class="card"><h2>今日复习 · ${queue.total} 题</h2>${!id ? '<p>今天没有待复习的回答。把练习结果存入答案库，就可以安排复习。</p>' + btn('tab:answers', '查看答案库', 'outline') : `<h2>${e(questions.find((q) => q.id === id).text)}</h2><details><summary>想好了，查看自己的答案 ${icon('ChevronDown')}</summary><p class="pre">${e(a.text)}</p>${[5, 3, 1].map((g, i) => btn('grade:' + id + ':' + g, ['记得', '有点忘', '忘了'][i] + ' · ' + C.nextText(lib.cards[id], g), 'outline')).join('')}</details>`}</section>`
  } else {
    let list =
      active === 'main'
        ? W.suggested(j, lib, exclude)
        : questions.filter((q) =>
            active === 'bank' ? !category || q.category === category : C.hasAnswer(lib, q.id),
          )
    body = `<section class="card"><div class="between"><h2>${active === 'main' ? '按岗位要求推荐' : labels[active] + ' · ' + list.length}</h2>${active === 'main' ? btn('more', '换一批', 'text', 'RefreshCw') : ''}</div>
 ${active === 'bank' ? `<div class="filters">${['', ...C.CATEGORIES].map((c) => btn('cat:' + c, c || '全部', category === c ? 'selected' : '')).join('')}</div>` : ''}
 ${active === 'main' ? `<p>依据岗位描述和能力维度选题。展开题目可核对相关简历原文。</p>` : ''}
 ${list.map((q, i) => questionRow(q, i, r, lib)).join('') || '<p>这里还没有保存的回答。</p>'}
 </section>`
  }
  return (
    intro(
      '面试准备',
      j.company + ' · ' + j.position + '　/　' + r.versionName,
      W.getFixture(j) === W.jobs[0]
        ? btn('replay', '查看纠错示例', 'outline', 'Play')
        : btn('detail', '查看岗位要求', 'outline'),
    ) +
    tabs +
    body
  )
}
function questionRow(q, i, r, lib) {
  const a = lib.answers[q.id]
  const selected = C.pickStories(q, lib.stories, lib.answers).picked
  return `<details class="question"><summary><small>${String(i + 1).padStart(2, '0')}</small><div>${e(q.text)}<small>${dimensionsOf(
    q,
  )
    .map((id) => dimensionById(id).name)
    .join(' · ')}　${q.seconds} 秒</small></div>${icon('ChevronDown', 16)}</summary>
 <div class="inside"><b>面试官想听什么</b><p>${e(q.lookFor)}</p><b>回答思路</b><p>${e(q.frame)}</p>
 <b>常见误区</b><p>${e(q.pitfalls.join('、'))}</p>
 ${suggestEvidence(q, r)}
 ${selected.length ? '<b>相关故事</b><p>' + e(selected.map((s) => s.title).join('、')) + '</p>' : ''}
 ${a ? `<b>我的答案</b><p class="pre">${e(a.text)}</p>${lib.cards[q.id]?.due ? tag('下次复习 ' + lib.cards[q.id].due) : ''}` : ''}
 ${actions(btn('train:' + q.id, '开始练习', 'primary', 'Play') + btn('editAnswer:' + q.id, '编辑我的答案', 'outline'))}</div></details>`
}
function suggestEvidence(q, r) {
  const docs = r.facts.map((f) => ({ id: f.id, text: f.title + ' · ' + f.bullets.join(' ') }))
  const index = C.bm25Index(docs.map((f) => C.tokenize(f.text)))
  const terms = C.tokenize(C.queryText(q))
  const best = docs
    .map((d, i) => ({ ...d, score: C.bm25(index, i, terms) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)[0]
  return best
    ? `<div class="quote"><small>相关简历原文 · 请自行判断相关性</small>${e(best.text)}</div>`
    : '<p>没有匹配的经历，请自行选择真实例子。</p>'
}
function story(s, i) {
  const keys = { title: '标题', situation: '情境', task: '任务', action: '行动', result: '结果' }
  pop(
    '我的故事',
    `<form id="story" data-id="${i ?? ''}">${Object.entries(keys)
      .map(([k, t]) =>
        field(t, k, s?.[k], k === 'title' ? 16 : 1000, k === 'title' ? 0 : 2, k !== 'title' && k !== 'action'),
      )
      .join(
        '',
      )}<b>能力标签 · 最多 3 个</b><div class="filters">${C.TAGS.map((t) => `<label class="chip"><input type="checkbox" name="tag" value="${t}" ${s?.tags?.includes(t) ? 'checked' : ''}>${t}</label>`).join('')}</div>${actions(submit('保存故事') + (i !== undefined ? btn('deleteStory:' + i, '删除故事', 'outline') : ''))}</form>`,
    true,
  )
}
function train(id) {
  const q = questions.find((x) => x.id === id)
  const job = current()
  round = { q, job: job.id, r: W.source(job), history: [], start: Date.now() }
  const dims = dimensionsOf(q)
  pop(
    '模拟练习',
    `<form id="train"><div class="between">${tag(job.position)}<span class="row">${icon('Clock3', 15)}<span id="time">${q.seconds} 秒</span></span></div>
 <h2>${e(q.text)}</h2><p>${e(q.lookFor)}</p>${suggestEvidence(q, round.r)}
 ${field('我的作答', 'answer', '', 4000, 6)}<small>完成后按${dims.map((id) => dimensionById(id).name).join('、')}进行自查，不生成虚拟得分。</small>
 ${submit('完成并复盘')}</form>`,
    true,
  )
  clearInterval(clock)
  clock = setInterval(() => {
    if (!$('#time')) return clearInterval(clock)
    const rem = Math.max(0, q.seconds - Math.floor((Date.now() - round.start) / 1000))
    $('#time').textContent = rem ? rem + ' 秒' : '建议时间已到，可继续作答'
    if (!rem) clearInterval(clock)
  }, 500)
}
function localReview(entry, follow) {
  const q = questions.find((q) => q.id === entry.qid)
  const dims = dimensionsOf(q).map(dimensionById)
  pop(
    '练习复盘',
    `<h3>${e(q.text)}</h3><p class="quote pre">${e(entry.answer)}</p>
 <h3>对照行为标准自查</h3>${dims.map((d) => `<details open><summary>${d.name} ${icon('ChevronDown', 16)}</summary>${[1, 3, 5].map((n) => `<p><b>第 ${n} 级</b>　${e(d.anchors[n])}</p>`).join('')}</details>`).join('')}
 ${entry.history.map((t) => `<h3>${e(t.question)}</h3><p class="quote">${e(t.answer)}</p>`).join('')}
 ${follow && entry.history.length < q.followUps.length ? `<form id="follow" data-id="${entry.key}">${field('追问 · ' + q.followUps[entry.history.length], 'answer', '', 4000, 3)}${submit('保存补充回答')}</form>` : ''}
 ${actions(btn('remember:' + entry.key, '存入答案库', 'outline', 'Bookmark') + btn('train:' + q.id, '再练一次', 'outline', 'RefreshCw'))}`,
    true,
  )
}
function records(job) {
  const list = state.sessions.filter((x) => x.job === job.id && x.version === W.source(job).versionId)
  return (
    intro(
      '练习记录',
      job.company + ' · ' + job.position + '　/　' + W.source(job).versionName,
      btn('nav:practice', '继续练习', 'primary', 'Play'),
    ) +
    `<section class="card">${list.map((t) => `<button class="record" data-act="record:${t.key}"><div>${e(t.question)}<small>${e(t.name)} · ${new Date(t.ts).toLocaleString('zh-CN')} · ${t.history.length} 次追问</small></div>${icon('ChevronRight')}</button>`).join('') || '<p>这个岗位还没有练习记录。完成一次练习后，可在这里查看原始作答和追问。</p>'}</section>`
  )
}
function replay(sample = current()) {
  const { answer, reference, result } = W.replay(sample)
  const fix = result.corrections[0]
  pop(
    '回答复盘 · 虚构示例',
    `<div class="between">${tag('固定示例 · 已校验引文', 'green')}<b>示例评分 ${result.score} / 100</b></div>
 <h2>${e(W.demoQuestion.text)}</h2><div class="quote">${e(answer.slice(0, answer.indexOf(fix.quote)))}<mark>${e(fix.quote)}</mark></div>
 <h3>与简历不一致</h3><p>简历原文「${e(fix.sourceQuote)}」，作答却说「${e(fix.quote)}」${e(fix.reason)}</p>
 <h3>可以补充</h3><p>${e(result.missing[0].reason)} 依据「${e(reference.points[1].quote)}」。</p>
 <h3>示范改写</h3><p class="quote">${e(result.rewrite)}</p>
 <h3>下一道追问</h3><p>${e(result.followUp)}</p>${sample.id !== current().id ? btn('close', '返回我的工作区', 'primary') : actions(btn('train:' + W.demoQuestion.id, '我来练这题', 'primary', 'Play') + btn('detail', '查看简历依据', 'outline'))}`,
    true,
  )
}

function tailor(job) {
  const rows = suggestions(job)
  const notes = rows.filter((row) => row.notes.length || row.example)
  const fit = W.matches(job)
  const recommended = notes.length ? notes[0] : rows[0]
  pop(
    '简历诊断与修改',
    `<form id="tailor">
 <div><h2>${e(job.company + ' · ' + job.position)}</h2>
 <p>${e(W.source(job).versionName)}　/　${rows.length} 条描述，${notes.length} 条建议</p>
 <details><summary>对照岗位要求 ${icon('ChevronDown', 16)}</summary>${fit.requirements.map((r) => `<p>${tag(statuses[r.status][0], statuses[r.status][1])}　${e(r.text)}</p>`).join('')}</details>
 <p>只保存勾选的修改，原版保留。${notes.length ? '' : '本机未发现套话或过长的描述。可自行修改原句。'}</p></div>
 <div>${rows
   .map(
     (
       row,
       i,
     ) => `<details class="change" ${row === recommended ? 'open' : ''}><summary>${e(row.title)}<small>第 ${row.index + 1} 条</small> ${row.example ? tag('示例建议', 'blue') : row.notes.length ? tag('表达建议', 'orange') : ''} ${icon('ChevronDown', 16)}</summary>
 <p class="quote">${e(row.original)}</p>${[...row.notes, row.example]
   .filter(Boolean)
   .map((n) => `<p>${e(n)}</p>`)
   .join('')}
 ${field('修改稿', 'edit' + i, row.rewrite || row.original, 1000, 3, true)}
 <label class="choice"><input type="checkbox" name="accept" value="${i}">采纳这条修改</label></details>`,
   )
   .join('')}</div>
 ${field('新版本名称', 'name', job.company + ' · ' + job.position + '版', 65)}
 ${submit('另存并用于这个岗位')}</form>`,
    true,
  )
}
function exportResume(v) {
  const body = v.facts.map((f) => [f.title, f.subtitle, ...f.bullets].filter(Boolean).join('\n')).join('\n\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF', body], { type: 'text/plain;charset=utf-8' }))
  a.download = v.versionName + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function stage(i) {
  const app = state.apps[i]
  pop(
    '更新投递记录',
    `<h3>${e(app.company + ' · ' + app.position)}</h3><p>只记录已发生的进展，不会向企业发送任何内容。首次投递后会冻结当前简历版本。</p>
 <form id="stage" data-id="${i}"><label>投递状态<select name="status">${STATUSES.map((s) => `<option ${s === app.status ? 'selected' : ''} ${canTransition(app, s).ok ? '' : 'disabled'}>${s}</option>`).join('')}</select></label>
 <label id="round" ${app.status === '面试' ? '' : 'hidden'}>面试轮次<select name="round">${ROUNDS.map((t) => `<option ${t === app.round ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
 <label id="endReason" ${app.status === '已结束' ? '' : 'hidden'}>结束原因<select name="endReason"><option value="">未填写</option>${END_REASONS.map((t) => `<option ${t === app.endReason ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
 ${field('跟进备注（选填）', 'note', '', 250, 2, true)}${submit('确认记录')}</form>
 <h3>状态记录</h3>${app.history.map((t) => `<p>${e([t.to, t.round, t.note].filter(Boolean).join(' · '))}　${new Date(t.ts).toLocaleString('zh-CN')}</p>`).join('')}`,
  )
}
function chooseJob(i) {
  save((s) => {
    s.current = s.apps[i].id
  })
  go('home')
}
function versionList(job) {
  if (job.task.submitted) {
    detail(job)
    return
  }
  pop(
    '为当前岗位选择简历',
    `<p>版本变化后需要重新核对岗位要求。历史作答仍然保留。</p>${state.resumes.map((v, i) => btn('attach:' + i, e(v.versionName) + ' ' + icon('ChevronRight'), 'record')).join('')}${btn('upload', '导入简历', 'outline', 'Upload')}`,
  )
}
function detail(job) {
  const r = W.source(job)
  pop(
    '岗位与简历',
    `<h2>${e(job.company + ' · ' + job.position)}</h2><p class="pre">${e(jdText(job))}</p>
 <h3>${e(r.versionName)}　${tag(r.kind === 'submitted' ? '投递时的版本' : '当前绑定版本', 'blue')}</h3>
 ${factList(r.facts)}${actions(btn('nav:cv', '管理简历', 'outline') + btn('nav:practice', '按岗位练习', 'primary'))}`,
    true,
  )
}
function verify(i) {
  const item = W.matches(current()).requirements[i]
  pop(
    '核对原文',
    `<h3>${e(item.text)}</h3><p>选一条确实支持这个要求的经历。没有证据时，可标记为待补充。</p><form id="verify" data-id="${i}">${W.source(
      current(),
    )
      .facts.map(
        (f) =>
          `<label class="choice"><input required type="radio" name="fact" value="${e(f.id)}"><span>${e(f.title)}<small>${e(f.bullets.join(' '))}</small></span></label>`,
      )
      .join(
        '',
      )}<label class="choice"><input type="radio" name="fact" value="gap">待补充</label>${submit('确认')}</form>`,
  )
}
function act(action) {
  const [t, id, g] = action.split(':'),
    i = Number(id),
    j = current()
  switch (t) {
    case 'menu':
      document.body.classList.toggle('open')
      return
    case 'nav':
      return go(id)
    case 'close':
      return modal.close()
    case 'about':
      return pop(
        'Workshop · 求职工作区',
        `<h2>从一份简历追到一次面试复盘</h2>
 <p>JQ 独立完成产品设计、UI/UX 与开发。岗位和林夏的简历均为虚构样本。</p>
 <h3>01　看一条证据</h3><p>在「澄海科技」下展开 A/B 实验要求。改版前后有对比数据，简历明确写着未做随机对照实验。</p>
 <h3>02　试着纠错</h3><p>打开纠错示例，查看作答与简历的冲突。示例匹配分和点评是预设输入，程序会计算加权结果、检查引用。</p>
 <h3>03　换一个岗位</h3><p>切到产品经理，比较推荐问题。也可以导入简历、新建岗位、核对原文，完成后按题目标准自查。</p>
 <p>全部内容在浏览器本机处理并以明文保存。不调用云端模型。请使用脱敏资料，重置可清空本机记录。</p>
 ${btn('tour', '从示例开始', 'primary', 'Play')}`,
      )
    case 'tour': {
      const k = state.apps.findIndex((a) => W.getFixture(a) === W.jobs[0])
      if (k < 0) return replay(W.initial().apps[0])
      chooseJob(k)
      return replay()
    }
    case 'reset':
      return pop(
        '重置演示？',
        '<p>将清除当前浏览器中的自定义简历、岗位、故事和练习记录，恢复虚构示例。此操作无法撤销。</p>' +
          btn('clear', '清除并恢复示例', 'primary'),
      )
    case 'clear':
      localStorage.removeItem(key)
      state = W.initial()
      localStorage.setItem(key, JSON.stringify(state))
      return go('home')
    case 'switch':
      return pop(
        '切换岗位',
        state.apps
          .map((a, n) =>
            btn('focus:' + n, mark(n) + e(a.company + ' · ' + a.position) + icon('ChevronRight'), 'record'),
          )
          .join('') + btn('nav:jobs', '找更多岗位', 'outline', 'Plus'),
      )
    case 'focus':
      return chooseJob(i)
    case 'take':
      return pop(
        '准备申请',
        `<h3>${e(W.jobs[i].company + ' · ' + W.jobs[i].position)}</h3><p class="pre">${e(W.jobs[i].jdText)}</p><form id="take" data-id="${i}">${versions()}${submit('加入工作区')}</form>`,
      )
    case 'add':
      return pop(
        '添加岗位',
        `<form id="add">${field('公司名称', 'company', '', 80)}${field('岗位名称', 'position', '', 80)}${field('工作城市（选填）', 'city', '', 40, 0, true)}<label>投递截止日（选填）<input type="date" name="deadline"></label>${field('粘贴岗位描述 · 每行一项要求，最多 30 项', 'jdText', '', 8000, 6)}${versions()}${submit('创建求职任务')}</form>`,
      )
    case 'tailor':
      return tailor(j)
    case 'download':
      return exportResume(state.resumes[i])
    case 'upload':
      return resumeForm()
    case 'edit':
      return resumeForm(state.resumes[i])
    case 'attach':
      save((s, a) => W.attach(a, s.resumes[i]))
      return go('home')
    case 'detail':
      return detail(j)
    case 'stage':
      return stage(i)
    case 'bind':
      return versionList(j)
    case 'verify':
      return verify(i)
    case 'tabBoard':
      active = id
      return render()
    case 'tab':
      return go('practice', id)
    case 'cat':
      category = id
      return render()
    case 'more': {
      W.suggested(j, libOf(state), exclude).forEach((x) => exclude.add(x.id))
      if (exclude.size === questions.length) exclude.clear()
      return render()
    }
    case 'train':
      return train(id)
    case 'stories':
      return go('practice', 'stories')

    case 'replay':
      return replay()
    case 'prompt':
      return story({ title: C.QUESTIONNAIRE[i].title.slice(0, 16), tags: C.QUESTIONNAIRE[i].tags })
    case 'story':
      return story(libOf(state).stories[i], id === undefined ? undefined : i)
    case 'deleteStory':
      return pop('删除这张故事卡？', btn('removeStory:' + i, '确认删除', 'primary'))
    case 'removeStory':
      save(
        (_, a) =>
          (W.preparation(a).library = C.deleteStory(
            W.preparation(a).library,
            W.preparation(a).library.stories[i].id,
          )),
      )
      return go('practice', 'stories')
    case 'editAnswer': {
      const q = questions.find((q) => q.id === id),
        a = libOf(state).answers[id]
      return pop(
        '我的答案',
        `<form id="answer" data-id="${id}"><h3>${e(q.text)}</h3>${field('回答', 'text', a?.text, 4000, 6)}${[0, 1, 2].map((n) => field('记忆点 ' + (n + 1), 'k' + n, a?.keyPoints[n], 16, 0, true)).join('')}${submit('保存')}</form>`,
      )
    }
    case 'grade':
      save((_, a) => (W.preparation(a).library = C.rateCard(W.preparation(a).library, id, Number(g))))
      return render()
    case 'record':
      return localReview(
        state.sessions.find((t) => t.key === id),
        true,
      )
    case 'remember': {
      const x = state.sessions.find((t) => t.key === id)
      if (C.hasAnswer(libOf(state), x.qid))
        return pop(
          '用这次作答更新答案库？',
          '<p>原回答会被替换，练习记录仍然保留。</p>' + btn('replace:' + id, '确认更新', 'primary'),
        )
      return act('replace:' + id)
    }
    case 'replace':
      save((s, a) => {
        const x = s.sessions.find((t) => t.key === id)
        W.preparation(a).library = C.setAnswer(libOf(s), x.qid, { text: x.answer, keyPoints: [] }, Date.now(), {
          resetCard: true,
        })
      })
      return go('practice', 'answers')
  }
}
document.addEventListener('click', (event) => {
  const b = event.target.closest('[data-act]')
  if (!b) {
    if (!event.target.closest('aside')) document.body.classList.remove('open')
    return
  }
  try {
    act(b.dataset.act)
  } catch (err) {
    showError(err)
  }
})
modal.addEventListener('close', () => {
  if (!modal.open) {
    clearInterval(clock)
    uploadTicket++
  }
})
document.addEventListener('change', async (ev) => {
  const f = ev.target
  if (f.id === 'boardFilter') {
    filter = f.value
    return render()
  }
  if (f.name === 'status') {
    $('#round').hidden = f.value !== '面试'
    $('#endReason').hidden = f.value !== '已结束'
  }
  if (f.id !== 'file' || !f.files.length) return
  const ticket = ++uploadTicket,
    form = f.form
  form.elements.facts.value = ''
  const locked = [...form.querySelectorAll('button,textarea')]
  locked.forEach((b) => (b.disabled = true))
  $('#err').hidden = true
  $('#readStatus').textContent = '正在本机读取…'
  try {
    const { raw, experiences } = await readFile(f.files[0])
    if (ticket !== uploadTicket) return
    form.elements.facts.value = raw
    $('#readStatus').textContent = '已读出原文。请检查每一行，只保留需要的经历。'
    if (experiences) {
      const select = document.createElement('button')
      select.type = 'button'
      select.className = 'text'
      select.textContent = '提取项目、实习与校园经历'
      select.onclick = () => {
        const field = form.elements.facts
        if (field.value === raw) {
          field.value = experiences
          select.textContent = '恢复已读取的原文'
        } else if (field.value === experiences) {
          field.value = raw
          select.textContent = '提取项目、实习与校园经历'
        } else showError(Error('已手动修改内容，无法直接覆盖。'))
      }
      $('#readStatus').append(select)
    }
  } catch (err) {
    if (ticket === uploadTicket) {
      $('#readStatus').textContent = '文件未导入。'
      showError(err)
    }
  } finally {
    if (ticket === uploadTicket) locked.forEach((b) => (b.disabled = false))
  }
})
document.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  const form = ev.target,
    d = new FormData(form),
    fields = Object.fromEntries(d),
    id = form.dataset.id
  try {
    switch (form.id) {
      case 'search':
        filter = fields.query.trim()
        return render()
      case 'ask': {
        const docs = W.source(current()).facts.map((f) => ({
          id: f.id,
          text: [f.title, f.subtitle, ...f.bullets].join('\n'),
        }))
        const rows = rankLexicalDocuments(fields.query.trim(), docs, 4)
        return pop(
          '简历中的相关原文',
          rows.map((r) => `<p class="quote pre">${e(r.text)}</p>`).join('') || '<p>没有找到相关原文。</p>',
        )
      }
      case 'take':
      case 'add': {
        save((s) => W.addJob(s, form.id === 'take' ? W.jobs[id] : fields, s.resumes[fields.version]))
        return go('home')
      }
      case 'tailor': {
        const rows = suggestions(current())
        const changes = d.getAll('accept').map((i) => ({ ...rows[i], value: fields['edit' + i] }))
        const version = buildDraft(current(), fields.name, changes)
        save((s, j) => {
          addVersion(s, version)
          W.attach(j, version)
        })
        go('home')
        return notify('已另存新版本，请按新的简历重新核对岗位要求。')
      }
      case 'import': {
        const facts = redact(fields.facts)
          .split(/\r?\n/)
          .filter((x) => x.trim())
          .map((line, n) => {
            const k = line.indexOf('｜'),
              title = k < 0 ? '经历 ' + (n + 1) : line.slice(0, k).trim(),
              text = line.slice(k + 1).trim()
            if (!title || title.length > 300 || !text || text.length > 1000)
              throw Error('第 ' + (n + 1) + ' 条内容缺失或过长，请核对。')
            return { id: 'fact' + n, title, subtitle: '', bullets: [text] }
          })
        if (!facts.length || facts.length > 30 || !fields.name.trim())
          throw Error('请填写版本名并保留 1 至 30 条经历。')
        const v = { versionName: fields.name.trim(), versionId: crypto.randomUUID(), facts }
        save((s) => addVersion(s, v))
        modal.close()
        go('cv')
        if (!current().task.submitted)
          pop(
            '简历已保存',
            `<p>将「${e(v.versionName)}」绑定到${e(current().company)}的${e(current().position)}？</p>${actions(btn('close', '暂不绑定', 'outline') + btn('attach:' + (state.resumes.length - 1), '绑定并匹配', 'primary'))}`,
          )
        return
      }
      case 'stage':
        save((s) =>
          W.advance(s.apps[id], fields.status, {
            round: fields.status === '面试' ? fields.round : undefined,
            endReason: fields.status === '已结束' ? fields.endReason : undefined,
            note: fields.note.trim(),
          }),
        )
        modal.close()
        render()
        return
      case 'verify':
        save((s, j) => {
          W.preparation(j).notes[id] = fields.fact
        })
        modal.close()
        render()
        return
      case 'train': {
        if (!fields.answer.trim()) throw Error('请先写下回答。')
        const { job, q, r } = round
        const ctx = W.context(current(), q)
        const stamp = await trainingContextKey(ctx)
        if (!modal.open || !form.isConnected || current().id !== job || W.source(current()).key !== r.key) return
        const entry = {
          key: crypto.randomUUID(),
          job,
          qid: q.id,
          question: q.text,
          answer: fields.answer.trim(),
          version: r.versionId,
          name: r.versionName,
          history: [],
          stamp,
          ts: Date.now(),
        }
        save((s) => s.sessions.unshift(entry))
        clearInterval(clock)
        return localReview(entry, true)
      }
      case 'follow': {
        if (!fields.answer.trim()) throw Error('请先回答追问。')
        save((s) => {
          const entry = s.sessions.find((t) => t.key === id)
          entry.history.push({
            question: questions.find((q) => q.id === entry.qid).followUps[entry.history.length],
            answer: fields.answer.trim(),
          })
        })
        return localReview(
          state.sessions.find((t) => t.key === id),
          true,
        )
      }
      case 'answer': {
        if (!fields.text.trim()) throw Error('请填写回答。')
        save(
          (_, a) =>
            (W.preparation(a).library = C.setAnswer(
              W.preparation(a).library,
              id,
              { text: fields.text, keyPoints: [fields.k0, fields.k1, fields.k2] },
              Date.now(),
              { resetCard: true },
            )),
        )
        return go('practice', 'answers')
      }
      case 'story': {
        const tags = d.getAll('tag')
        if (tags.length > 3 || !fields.title.trim() || !fields.action.trim())
          throw Error('请填写标题和行动，最多选三个标签。')
        save(
          (_, a) =>
            (W.preparation(a).library = C.upsertStory(W.preparation(a).library, {
              ...fields,
              id: id === '' ? C.newId() : W.preparation(a).library.stories[id].id,
              tags,
            })),
        )
        return go('practice', 'stories')
      }
    }
  } catch (error) {
    showError(error)
  }
})
try {
  const saved = localStorage.getItem(key)
  state = saved === null ? W.initial() : JSON.parse(saved)
  if (saved === null) localStorage.setItem(key, JSON.stringify(state))
  render()
} catch (err) {
  showError(err)
}
