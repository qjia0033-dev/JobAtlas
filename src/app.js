import {
  emptyWorkspace,
  postingUrl,
  validatePosting,
  editApplication,
  removeApplication,
  removeResume,
} from './core/personal.js'
import { exportBackup, readBackup, MAX_BACKUP_BYTES } from './core/backup.js'
import { practiceProgress, updateDraft } from './core/practice-progress.js'
import { mountAtlas } from './atlas.js'
let disposeMemory
import { recallIndex, recallView, preview as memoryPreview } from './recall-view.js'
import { recallItems, cleanCues } from './core/recall.js'
import { review as gradeRecall } from './core/review.js'
let memoryKey = null
import { preparationGraph, makeProbe } from './preparation.js'
import { graphView } from './graph-view.js'
import { confirmedDetails } from './core/prep-kit.js'
import { searchBank } from './core/preparation-bank.js'
let mapView,
  bankQuery = ''
import samples from '../eval/cases.json' with { type: 'json' }
import { retrieve } from '../eval/retrieve.js'
import { guardChatInput, chatScroll } from './core/chat-interactions.js'
import { mountWorkspaceSplit } from './core/workspace-split.js'
import { middleEllipsis } from './core/file-name.js'
import {
  BookOpen,
  BriefcaseBusiness,
  History,
  Check,
  CheckCircle2,
  FileUp,
  Layers3,
  MapPin,
  ScanLine,
  ChevronLeft,
  Download,
  Columns3,
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  ChartNoAxesColumn,
  Trash2,
  Moon,
  Sun,
  PenLine,
  Printer,
  FileText,
  PanelLeft,
  Upload,
  Clock3,
  X,
  Bookmark,
  Search,
  Info,
  Play,
  ClipboardList,
  RotateCcw,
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
  BookOpen,
  BriefcaseBusiness,
  History,
  Check,
  CheckCircle2,
  FileUp,
  Layers3,
  MapPin,
  ScanLine,
  ChevronLeft,
  Download,
  Columns3,
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  ChartNoAxesColumn,
  Trash2,
  Moon,
  Sun,
  PenLine,
  Printer,
  FileText,
  PanelLeft,
  Upload,
  Clock3,
  X,
  Bookmark,
  Search,
  Info,
  Play,
  ClipboardList,
  RotateCcw,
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
// Keep the original storage namespace for existing local users.
const scenario = new URLSearchParams(location.search).get('example') === 'museum' ? 'museum' : 'product'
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
const steps = [
  ['practice', '面试准备'],
  ['records', '练习记录'],
  ['home', '岗位匹配'],
  ['diagnose', '简历诊断'],
  ['board', '投递看板'],
]
const modal = $('#modal')
const split = mountWorkspaceSplit()
const scroller = chatScroll($('#assistantConversation'))
const input = $('#assistantInput')
guardChatInput($('#assistantForm'), input)
$('#assistantClear').innerHTML = icon('Trash2', 16)
$('#assistantSend').innerHTML = icon('Search', 18)
const dark = () => document.documentElement.dataset.theme === 'dark'
let loadedScope = null

const logo = `<svg width="30" height="31" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M2 25 12 5 18 8 9 27Z" fill="currentColor"/><path d="M13 26 21.7 8.5 30 26H23L21.6 22.4H16.7L15 26Z" fill="currentColor"/><circle cx="22" cy="4" r="2.8" fill="#eba650"/></svg>`
const resources = () =>
  [
    ['jobs', '职位库', 'BriefcaseBusiness'],
    ['cv', '我的简历', 'FileText'],
    ['library', '能力题库', 'BookOpen'],
  ]
    .map(
      ([key, name, glyph]) =>
        `<button type="button" title="${name}" aria-label="${name}" data-act="nav:${key}" ${screen === key || (key === 'library' && screen === 'practice' && active === 'bank') ? 'aria-current="page"' : ''}>${icon(glyph, 17)}<span>${name}</span></button>`,
    )
    .join('')
function topbar() {
  const embedded = window.parent !== window
  $('#top').innerHTML =
    `<div class="brandArea"><button type="button" class="word" data-act="${embedded ? 'homepage' : 'nav:practice'}" aria-label="${embedded ? '返回 JobAtlas 首页' : 'JobAtlas 面试准备'}">${logo}JobAtlas</button><button type="button" class="openPanel" data-act="panel" aria-label="展开申请与检索">${icon('PanelLeft')}</button></div>
 <nav class="steps" id="workflow" aria-label="求职工作区">${steps.map(([key, name]) => `<button type="button" data-act="nav:${key}" ${key === screen ? 'aria-current="page"' : ''}>${name}</button>`).join('')}</nav>
 <div class="utilities">
 <nav class="pocket" aria-label="资料库">${resources()}</nav>
 <button title="切换深浅外观" aria-label="切换深浅外观" aria-pressed="${dark()}" data-act="theme">${icon(dark() ? 'Sun' : 'Moon', 17)}</button>
 <button title="查看检索评估" aria-label="检索评估" data-act="evaluation">${icon('ChartNoAxesColumn', 18)}</button>
 <button title="使用与隐私" aria-label="使用与隐私" data-act="about">${icon('Info', 17)}</button>
 ${embedded ? `<button type="button" data-act="project" class="project" aria-label="项目介绍与实现"><b>JQ</b><span>项目介绍</span></button>` : ''}
 <button class="mobile" data-act="menu" aria-label="申请与检索" aria-controls="assistantPanel" aria-expanded="false">${icon('PanelLeft', 20)}</button></div>`
  $('.deskResources').innerHTML = resources()
}
const marks = {
  澄屿科技: '<path d="m3 18 7-12 4 7 3-5 6 10h-6l-3-5-3 5z"/>',
  棱镜云: '<path d="m12 2 10 6-10 6L2 8zM3 13l2-1 7 4 7-4 2 1-9 6zm0 5 2-1 7 4 7-4 2 1-9 5z"/>',
  向量工坊: '<path d="M3 5h5l4 9 4-9h5l-7 15h-4z"/>',
}
function monogram(company) {
  const mark = Object.hasOwn(marks, company) ? marks[company] : null
  return `<i class="companyMark${mark ? ' custom brand' + Object.keys(marks).indexOf(company) : ''}" aria-hidden="true">${mark ? `<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor">${mark}</svg>` : e(Array.from(company)[0])}</i>`
}
let boardExample = null
function applicationScope() {
  const examples = boardExample ?? W.isExample(current())
  return { examples, items: state.apps.filter((a) => W.isExample(a) === examples) }
}
function assistant(job) {
  const scope = job.id + ':' + W.source(job).versionId
  if (loadedScope !== scope) {
    loadedScope = scope
    $('#history').replaceChildren()
    scroller.reset()
    input.value = ''
  }
  const { examples, items } = applicationScope()
  const switcher =
    items.length === state.apps.length ? '' : btn('switch', '切换分组', 'changeGroup', 'ChevronDown')
  $('#context').innerHTML =
    `<div class="between"><h2>${examples ? '示例申请' : '我的申请'} <span>${items.length}</span>${switcher}</h2><div class="row quick"><button type="button" data-act="upload" title="导入简历" aria-label="导入简历">${icon('FileUp', 17)}</button><button type="button" data-act="panel" title="收起侧栏" aria-label="收起侧栏">${icon('PanelLeft', 17)}</button></div></div>`
  $('#advice').innerHTML =
    `<nav class="pinned" aria-label="切换申请">${items.map((a) => `<button data-act="focus:${state.apps.indexOf(a)}" title="${e(a.company + ' · ' + a.position)}" class="application" aria-pressed="${a === job}">${monogram(a.company)}<span class="companyInfo"><strong>${e(a.position)}</strong><small>${e(a.company)}</small></span><span class="jobState">${e(a.status)}</span></button>`).join('')}</nav>
 <div class="roleTools">${btn('add', '添加岗位', 'addRole', 'Plus')}</div>`
  const currentButton = $('.pinned [aria-pressed=true]')
  if (currentButton) {
    const list = currentButton.parentElement
    list.scrollTop = Math.max(0, currentButton.offsetTop + currentButton.offsetHeight - list.clientHeight)
  }
  $('#assistantConversation').scrollTop = 0
}
const desktop = matchMedia('(min-width:901px)')
function placeReview() {
  const reader = $('.reader')
  const docked = desktop.matches && !$('#workspaceLayout').classList.contains('assistant-closed')
  if ($('#graphRoot')) {
    const panel = $('#graphInspector')
    const target = docked ? $('#analysis') : $('#graphRoot')
    if (panel.parentElement !== target) target.append(panel)
    return
  }
  if (!reader) return
  const host = docked ? $('#analysis') : reader
  const notes = $('.match')
  if (notes.parentElement !== host) host.append(notes)
  reader.classList.toggle('docked', docked)
}
desktop.addEventListener('change', placeReview)
function searchResume(query) {
  if (!query.trim()) throw Error('请输入想查找的关键词。')
  const docs = W.source(current()).facts.map((f) => ({
    id: f.id,
    text: [f.title, f.subtitle, ...f.bullets].filter(Boolean).join('\n'),
  }))
  const rows = rankLexicalDocuments(query.trim(), docs, 4)
  $('#error').hidden = true
  scroller.beforeRender()
  $('#history').insertAdjacentHTML(
    'beforeend',
    `<section class="lookup"><b>${e(query.trim())}</b><div class="reply">${rows.map((r) => `<p class="pre">${e(r.text)}</p>`).join('') || '<p>没有找到相关原文。</p>'}</div></section>`,
  )
  input.value = ''
  scroller.afterRender()
}
// Unsaved edits stay in memory and belong to one application and one version.
const drafts = new Map()
document.addEventListener('input', (event) => {
  const form = event.target.form
  if (form?.id === 'tailor') drafts.set(loadedScope, new FormData(form))
})
function restoreDraft() {
  const form = $('#tailor')
  const draft = drafts.get(loadedScope)
  if (!form || !draft) return
  const accepted = new Set(draft.getAll('accept'))
  for (const control of form.elements) {
    if (control.name === 'accept') control.checked = accepted.has(control.value)
    else if (draft.has(control.name)) control.value = draft.get(control.name)
  }
}
function render() {
  const job = current()
  if (job && !W.isExample(job) && window.parent !== window)
    window.parent.postMessage('jobatlas:personal', '*')
  mapView?.dispose()
  disposeMemory?.()
  mapView = null
  disposeMemory = null
  const opening = screen === 'start' || !job
  $('#firstRun').hidden = !opening
  $('header.top').hidden = opening
  $('.wrap.wb').hidden = opening
  if (opening) {
    $('#main').replaceChildren()
    $('#analysis').replaceChildren()
    $('#advice').replaceChildren()
    $('#context').replaceChildren()
    $('#top').replaceChildren()
    modal.replaceChildren()
    return firstUse()
  }
  $('#firstRun').replaceChildren()
  topbar()
  $('#analysis').replaceChildren()
  assistant(job)
  $('#main').innerHTML = { home, diagnose: diagnosis, cv: resumes, board, practice, jobs: finder, records }[
    screen
  ](job)
  $('#main').dataset.view = screen
  placeReview()
  mapView?.draw()
  disposeMemory = mountAtlas($('.memoryMap'))
  restoreDraft()
  showLine(0, false)
  const selected = $('#workflow [aria-current]')
  if (selected) $('#workflow').scrollLeft = selected.offsetLeft - $('#workflow').offsetLeft - 20
}

function mark(i) {
  return '<span class="mark" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span>'
}
function addVersion(s, version) {
  if (s.resumes.some((v) => v.versionName === version.versionName))
    throw Error('这个简历版本名已使用，请换一个名字。')
  s.resumes.push(version)
}
let stored
const conflictMessage = '另一个页面已更新工作区。请先复制未保存的内容，再刷新页面。'
function persist(next) {
  const serialized = JSON.stringify(next)
  if (localStorage.getItem(key) !== stored) throw Error(conflictMessage)
  localStorage.setItem(key, serialized)
  stored = serialized
  state = next
}
function save(fn) {
  const next = structuredClone(state)
  fn(
    next,
    next.apps.find((x) => x.id === next.current),
  )
  persist(next)
}
function notify(s) {
  const t = $('#toast')
  clearTimeout(noticeTimer)
  t.hidden = false
  t.textContent = s
  noticeTimer = setTimeout(() => (t.hidden = true), 2500)
}
function showError(error) {
  const target = modal.open ? $('#err') : $('#error')
  if (target) {
    target.hidden = false
    if (modal.open) target.textContent = error.message
    else target.querySelector('span').textContent = error.message
  } else notify(error.message)
}
function pop(title, body, wide = false) {
  closeDrawer()
  uploadTicket++
  modal.className = wide ? 'wide' : ''
  modal.innerHTML = `<div class="dialogHead"><h2>${e(title)}</h2><button aria-label="关闭" data-act="close">${icon('X')}</button></div><div class="pad">${body}<p id="err" class="warning" role="alert" hidden></p></div>`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function go(page, tab = 'main', picked = null) {
  if (modal.open) modal.close()
  $('#error').hidden = true
  $('#toast').hidden = true
  closeDrawer()
  clearInterval(clock)
  round = null
  if (page !== 'board') boardExample = null
  screen = page
  active = tab
  memoryKey = picked
  bankQuery = ''
  filter = ''
  category = ''
  exclude = new Set()
  render()
  split.revealPreview()
  $('#workspaceProducts').scrollTop = 0
  window.scrollTo(0, 0)
}

const intro = (title, note, actions = '') =>
  `<div class="heading"><div><h1>${e(title)}</h1><p>${e(note)}</p></div>${actions}</div>`
const tag = (s, cl = '') => `<span class="tag ${cl}">${e(s)}</span>`
const statuses = {
  met: ['已匹配', 'positive'],
  partial: ['部分匹配', 'orange'],
  gap: ['待补充', 'muted'],
  pending: ['待核对', 'blue'],
}
const actions = (a) => `<div class="actions">${a}</div>`
function noteButtons(refs) {
  return refs
    .map(
      (x) =>
        `<button class="note-number" data-act="note:${x.n}" aria-label="查看第 ${x.n + 1} 条批注">${x.n + 1}</button>`,
    )
    .join('')
}
function paper(j, links) {
  const r = W.source(j)
  const sections = {
    education: '教育经历',
    kb: '项目经历',
    discovery: '调研经历',
    'refund-flow': '产品设计',
    school: '教育经历',
    funnel: '项目经历',
    store: '工作经历',
    research: '其他项目',
  }
  const sample = r.facts.find((f) => ['school', 'education'].includes(f.id))
  return `<section class="document">
 <div class="paperTop between"><span class="meta">${icon('FileText', 16)} ${e(r.versionName)}</span>${btn('print', '打印简历', 'text', 'Printer')}</div>
 <article class="ws-resume-paper">
 <header class="rt-head"><h2>${sample ? (sample.id === 'education' ? '周宁' : '沈砚秋') : e(r.versionName)}</h2>
 <p class="resume-contact"><span>意向岗位　${e(j.position)}</span>${sample ? '<span>' + e(sample.title) + ' · 本科</span>' : ''}</p></header>
 ${r.facts
   .map((f) => {
     const section = Object.hasOwn(sections, f.id) ? sections[f.id] : null
     const whole = links.filter((x) => x.factId === f.id && x.index === null)
     return `<section class="resume-section">
  <h3 class="rt-title">${e(section || f.title)}${noteButtons(whole)}</h3>
  ${section ? `<div class="resume-entry-head"><strong class="rt-entry-title">${e(f.title)}</strong><span>${e(f.subtitle)}</span></div>` : ''}
  <ul>${f.bullets
    .map((b, k) => {
      const refs = links.filter((x) => x.factId === f.id && x.index === k)
      return `<li id="line-${e(f.id)}-${k}"><span>${e(b)}</span>${noteButtons(refs)}</li>`
    })
    .join('')}</ul>
  </section>`
   })
   .join('')}</article></section>`
}
function showLine(n, scroll = true) {
  const ref = $(`[data-act="note:${n}"]`)
  document.querySelectorAll('.document .lit').forEach((x) => x.classList.remove('lit'))
  if (!ref) return
  const row = ref.closest('li,.resume-section')
  row.classList.add('lit')
  ref.classList.add('lit')
  if (scroll) row.scrollIntoView({ block: 'nearest' })
}
function evidence(j, fit) {
  const r = W.source(j)
  return fit.requirements
    .map((item, i) => {
      const [label, color] = statuses[item.status]
      const f = r.facts.find((x) => x.id === item.sourceIds[0])
      const practice = fit.summary
        ? item.status === 'partial'
          ? btn('train:' + W.getFixture(j).needs[i][4], '针对这点练习', 'text')
          : item.status === 'gap'
            ? btn('stories', '整理相关经历', 'text')
            : ''
        : btn('verify:' + i, '选择原文并核对', 'text')
      return `<details id="note-${i}" class="req" name="requirements" ${i === 0 ? 'open' : ''}>
  <summary><span class="note-number">${i + 1}</span><span>${e(item.text)}<small class="${color}">${label}</small></span>${icon('ChevronDown', 15)}</summary>
  <div class="proof"><p>${item.status === 'pending' && f ? '候选原文 · ' : ''}${e(item.note)}</p><div class="row">${f ? btn('locate:' + i, '查看原文', 'text') : ''}${practice}</div></div>
  </details>`
    })
    .join('')
}
function taskHeader(j, action) {
  return `<div class="heading jobHead"><div><div class="row"><h1>${e(j.position)}</h1>${tag(j.status)}</div>
 <p>${e([j.company, j.city, j.industry].filter(Boolean).join('　·　'))} ${btn('switch', '切换岗位', 'text')}</p></div>
 <div class="row">${btn('detail', '岗位详情', 'outline')}${action}</div></div>`
}
function documentLayout(j, links, content) {
  return `<div class="reader">
 <div class="paperViews">${btn('view:notes', screen === 'home' ? '岗位分析' : '修改建议', 'selected')}${btn('view:paper', '简历原文')}</div>
 ${paper(j, links)}<aside class="match">${content}</aside></div>`
}
function home(j) {
  const fit = W.matches(j),
    r = W.source(j)
  const count = fit.requirements.filter((x) => x.status !== 'pending').length
  const links = fit.requirements.flatMap((item, n) => {
    const fact = r.facts.find((x) => x.id === item.sourceIds[0])
    if (!fact) return []
    // Custom matching retrieves a whole experience. Only a verified quote can point to a single line.
    const index = fit.summary ? fact.bullets.indexOf(item.note) : null
    if (index === -1) throw Error('简历原文已变化。')
    return [{ factId: fact.id, index, n }]
  })
  const score = fit.summary
    ? `<details class="rating"><summary>示例评分 <strong class="scoreNumber">${fit.summary.total}</strong> / 100 ${icon('ChevronDown', 14)}</summary><p>技能 ${fit.scores.skills}　经历 ${fit.scores.experience}　教育 ${fit.scores.education}</p></details>`
    : `<div class="rating"><strong class="scoreNumber">${count} / ${fit.requirements.length}</strong> 条已核对</div>`
  const example = W.supportsReplay(j) ? btn('replay', '查看纠错示例', 'text') : ''
  const annotations = `<div class="need"><div class="between"><h2>岗位要求</h2>${btn('bind', r.kind === 'submitted' ? '查看投递版' : '切换简历', 'text')}</div>${evidence(j, fit)}</div>
  <div class="between resultLine">${score}${example}</div>
  <div class="progressRow between"><span>${j.task.submitted ? '投递版本已锁定' : '尚未记录投递'}</span>${btn('stage:' + state.apps.indexOf(j), '更新状态', 'outline')}</div>`
  return (
    taskHeader(
      j,
      r.kind === 'submitted'
        ? btn('nav:practice', '面试练习', 'primary')
        : btn('tailor', '调整简历', 'primary', 'PenLine'),
    ) + documentLayout(j, links, annotations)
  )
}
function diagnosis(j) {
  const r = W.source(j)
  if (j.task.submitted)
    return (
      taskHeader(j, btn('nav:practice', '面试练习', 'primary')) +
      documentLayout(
        j,
        [],
        `<div class="score"><h2>已锁定投递时的简历</h2><p>${e(r.versionName)}</p>${btn('nav:cv', '管理其他版本', 'outline')}</div>`,
      )
    )
  const rows = suggestions(j)
  const notes = rows.filter((x) => x.notes.length || x.example)
  const ordered = [...notes, ...rows.filter((x) => !notes.includes(x))]
  const changes = ordered
    .map((row, n) => {
      const i = rows.indexOf(row)
      return `<details class="change" name="edits" id="note-${n}" ${n === 0 ? 'open' : ''}><summary><span class="note-number">${n + 1}</span><span>${e(row.title)}<small>第 ${row.index + 1} 条${row.example ? ' · 示例建议' : row.notes.length ? ' · 表达建议' : ''}</small></span>${icon('ChevronDown', 15)}</summary>
   <div class="editBlock">
   <p class="quote">${e(row.original)}</p>
   ${[...row.notes, row.example]
     .filter(Boolean)
     .map((note) => `<p>${e(note)}</p>`)
     .join('')}
   ${field('修改稿', 'edit' + i, row.rewrite || row.original, 1000, 4, true)}
   <label class="choice"><input type="checkbox" name="accept" value="${i}">采纳这条修改</label>
   ${btn('locate:' + n, '在简历中查看', 'text')}</div></details>`
    })
    .join('')
  const form = `<form id="tailor"><div class="diagnosisIntro"><h2>${rows.length} 条描述，${notes.length} 条建议</h2>
 <p>只保存勾选的修改，原版会保留。</p></div>${changes}
 <div class="editBlock">${field('新版本名称', 'name', j.company + ' · ' + j.position + '版', 65)}${submit('另存并用于这个岗位')}</div></form>`
  return (
    taskHeader(j, btn('bind', '切换简历', 'outline')) +
    documentLayout(
      j,
      ordered.map((x, n) => ({ ...x, n })),
      form,
    )
  )
}
function setPaperView(mode) {
  $('.reader').classList.toggle('paperOnly', mode === 'paper')
  document
    .querySelectorAll('.paperViews button')
    .forEach((b) => b.classList.toggle('selected', b.dataset.act === 'view:' + mode))
}

function finder(job) {
  if (!W.isExample(job)) {
    const query = filter.toLowerCase()
    const rows = state.apps.filter(
      (a) =>
        !W.isExample(a) &&
        [a.company, a.position, a.city, a.note, jdText(a)].some((value) =>
          (value ?? '').toLowerCase().includes(query),
        ),
    )
    return (
      intro(
        '我的岗位',
        '按公司、职位、城市、要求或备注查找已保存的岗位。',
        btn('add', '添加岗位', 'primary', 'Plus'),
      ) +
      `<form class="search" id="search"><input name="query" placeholder="搜索我的岗位" aria-label="搜索我的岗位" value="${e(filter)}"><button class="primary">搜索</button>${filter ? btn('nav:jobs', '全部岗位', 'outline') : ''}</form>
      <div class="tiles">${
        rows
          .map((a) => {
            const i = state.apps.indexOf(a)
            return `<section class="card ownPosting"><div class="row">${monogram(a.company)}<b>${e(a.company)}</b>${tag(a.status, 'muted')}</div>
        <h2>${e(a.position)}</h2><small>${e([a.city, W.source(a).versionName].filter(Boolean).join(' · '))}</small>
        <p class="pre">${e(jdText(a))}</p>${postingDetails(a)}
        ${actions(btn('prepare:' + i, '准备面试', 'primary') + btn('editPosting:' + i, '管理申请', 'outline'))}</section>`
          })
          .join('') || '<p>没有找到匹配的岗位。</p>'
      }</div>`
    )
  }
  const list = filter
    ? recommend(W.catalog, { position: filter }, { today: today(), apps: state.apps }).map((x) => x.row)
    : W.catalog
  return (
    intro('找岗位', '虚构岗位用于体验。你也可以粘贴自己的岗位描述。') +
    `<form class="search" id="search"><input name="query" placeholder="搜索岗位名称或行业" value="${e(filter)}"><button class="primary">搜索</button>${filter ? btn('nav:jobs', '全部岗位', 'outline') : ''}</form><div class="tiles">${
      list
        .map((j) => {
          const i = W.catalog.indexOf(j),
            idx = state.apps.indexOf(findTask(state.apps.filter(W.isExample), j))
          return `<section class="card"><div class="row">${mark(i)}${j.company} ${tag(j.city)}</div><h2>${j.position}</h2><p class="pre">${e(j.jdText)}</p>${btn(idx >= 0 ? 'focus:' + idx : 'take:' + i, idx >= 0 ? '进入工作区' : '准备申请', 'outline')}</section>`
        })
        .join('') || '没有匹配的岗位。'
    }</div>`
  )
}
function board() {
  const { examples: showSamples, items: apps } = applicationScope()
  const scopeTabs = !state.apps.some(W.isExample)
    ? ''
    : `<div class="scopeSwitch">${[
        ['own', '我的申请'],
        ['sample', '示例申请'],
      ]
        .map(
          ([k, name]) =>
            `<button type="button" data-act="scope:${k}" aria-pressed="${(k === 'sample') === showSamples}">${name}</button>`,
        )
        .join('')}</div>`
  const groups = [['待投递'], ['已投递', '测评', '笔试'], ['面试'], ['Offer', '已结束']]
  const colors = ['muted', 'blue', 'orange', 'positive']
  const submitted = apps.filter((a) => a.task.submitted).length
  const interview = apps.filter((a) => a.history.some((entry) => entry.to === '面试')).length
  const offers = apps.filter((a) => a.history.some((entry) => entry.to === 'Offer')).length
  const metrics = [
    ['目标岗位', apps.length],
    ['已提交', submitted],
    ['进入过面试', interview],
    ['收到 Offer', offers],
  ]
  const rows = filter ? apps.filter((a) => a.status === filter) : apps
  const card = (a) => {
    const i = state.apps.indexOf(a),
      r = W.source(a)
    const hint = computeHint(a)
    const note = a.history.at(-1)?.note
    const status = [a.status, a.status === '面试' ? a.round : a.endReason].filter(Boolean).join(' · ')
    return `<section class="card jobCard">
    <div class="row">${monogram(a.company)}<b>${e(a.company)}</b></div>
    ${btn('focus:' + i, e(a.position), 'titleButton')}
    <div>${tag(status, colors[groups.findIndex((group) => group.includes(a.status))])} ${a.city ? tag(a.city, 'muted') : ''}</div>
    <small>${icon('FileText', 14)} ${e(r.versionName)}</small>
    ${a.deadline && a.status === '待投递' ? `<small>${icon('Clock3', 14)} ${e(a.deadline)} 截止　${e(hint.text)}</small>` : ''}
    ${note ? `<p>${e(note)}</p>` : ''}
    ${postingDetails(a, false)}<div class="between">${btn('stage:' + i, '更新进度 ' + icon('ChevronRight', 14), 'text')}${!W.isExample(a) ? btn('editPosting:' + i, '管理申请', 'text') : ''}</div>
    </section>`
  }
  return (
    intro('投递看板', '跟踪每次申请，面试准备沿用投递时的简历。', btn('add', '添加岗位', 'primary', 'Plus')) +
    scopeTabs +
    `<div class="metrics">${metrics.map(([label, value]) => `<div class="card"><div><small>${label}</small><strong>${value}</strong></div></div>`).join('')}</div>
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
function visibleResume(job, v) {
  return W.isExample(job) || !sampleResume(v) || v.versionId === W.source(job).versionId
}
function resumes(j) {
  const r = W.source(j)
  return (
    intro(
      '我的简历',
      j.position + ' · ' + (r.kind === 'submitted' ? '投递时的版本已锁定' : '切换版本只影响当前岗位'),
      btn('upload', '导入简历', 'primary', 'Upload'),
    ) +
    `<div class="tiles">${state.resumes.map((v, i) => (!visibleResume(j, v) ? '' : `<section class="card"><div class="between"><h2>${e(v.versionName)}</h2>${v.versionId === r.versionId ? tag('当前版本', 'positive') : ''}</div>${factList(v.facts)}${actions(btn('download:' + i, '导出文本', 'text') + (!sampleResume(v) && !state.apps.some((a) => a.prep[v.versionId]) ? btn('removeVersion:' + i, '删除', 'text') : '') + btn('edit:' + i, '另存为新版本', 'outline') + (r.kind !== 'submitted' && v.versionId !== r.versionId ? btn('attach:' + i, '绑定到当前岗位', 'outline') : ''))}</section>`)).join('')}</div>`
  )
}

function field(label, name, value = '', max = 140, lines = 0, optional = false) {
  const attr = `name="${name}" maxlength="${max}" ${optional ? '' : 'required'}`
  return `<label>${e(label)}${lines ? `<textarea ${attr} rows="${lines}">${e(value)}</textarea>` : `<input ${attr} value="${e(value)}">`}</label>`
}
const submit = (t) => `<button class="primary" type="submit">${t}${icon('ArrowRight', 16)}</button>`
function versions(role) {
  const id = W.source(current()).versionId
  const extra =
    role && !state.resumes.some((v) => v.versionId === W.sampleVersion(role).versionId)
      ? '<option value="sample" selected>' + e(W.sampleVersion(role).versionName) + ' · 岗位示例</option>'
      : ''
  return `<label>使用简历<select name="version">${extra}${state.resumes.map((v, i) => `<option value="${i}" ${!extra && v.versionId === id ? 'selected' : ''}>${e(v.versionName)}</option>`).join('')}</select></label>`
}

function importedResume(fields) {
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
  if (fields.name.trim().length > 65) throw Error('简历版本名不能超过 65 个字。')
  if (!facts.length || facts.length > 30 || !fields.name.trim())
    throw Error('请填写版本名并保留 1 至 30 条经历。')
  const v = { versionName: fields.name.trim(), versionId: crypto.randomUUID(), facts }

  return v
}
function fileDrop() {
  return `<label class="dropTarget">${icon('Upload', 19)}<span>选择或拖入简历</span><small>PDF、DOCX、TXT · 10 MB 以内</small><input type="file" aria-label="选择简历文件" id="file" accept=".pdf,.docx,.txt"></label><p id="readStatus" role="status"></p>`
}

const sampleResume = (v) => [W.cv.versionId, W.aiCv.versionId].includes(v.versionId)
function postingFields(job) {
  const submitted = job?.task.submitted
  return `${
    submitted
      ? '<p>已投递。公司、职位、岗位要求和简历均按投递时的记录保存。</p>'
      : `
  <div class="twoFields">${field('公司名称', 'company', job?.company, 80)}${field('岗位名称', 'position', job?.position, 80)}</div>
  <label>岗位要求<textarea name="jdText" rows="${job ? 6 : 5}" maxlength="8000" required placeholder="粘贴岗位描述，每行一条要求，最多 30 条">${job ? e(jdText(job)) : ''}</textarea></label>`
  }
  <details class="secondaryFields" ${job ? 'open' : ''}><summary>链接、城市与跟进备注（选填）${icon('ChevronDown', 15)}</summary>
  ${field('招聘页面链接', 'url', job?.url, 2048, 0, true)}
  <div class="twoFields">${field('工作城市', 'city', job?.city, 40, 0, true)}<label>投递截止日<input type="date" min="0001-01-01" max="9999-12-31" name="deadline" value="${e(job?.deadline)}"></label></div>
  ${field('联系人与跟进备注', 'note', job?.note, 1000, 2, true)}</details>`
}

function applicationForm(first = false) {
  const existing = state.resumes.filter((v) => !sampleResume(v))
  const selected = existing.at(-1)
  const names = new Set(state.resumes.map((v) => v.versionName))
  let name = '我的简历'
  for (let n = 2; names.has(name); n++) name = '我的简历 · ' + n
  const saved = state.resumes
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => !sampleResume(v) || (!first && W.isExample(current())))
  const importing = !selected
  return `<form id="add">
  <section class="jobInput">${first ? '<h2>目标岗位</h2>' : ''}${postingFields()}</section>
  <section class="resumeInput">${first ? '<h2>我的简历</h2>' : ''}
  <div class="versionSource" ${saved.length ? '' : 'hidden'}><button type="button" data-act="resumeSource:saved" aria-pressed="${!importing}">已有简历</button><button type="button" data-act="resumeSource:new" aria-pressed="${importing}">导入新简历</button></div>
  <label id="savedVersion" ${importing ? 'hidden' : ''}>申请使用的简历<select name="version" ${importing ? 'disabled' : ''}>${saved.map(({ v, i }) => `<option value="${i}" ${v === selected ? 'selected' : ''}>${e(v.versionName)}${sampleResume(v) ? '（示例）' : ''}</option>`).join('')}</select></label>
  <fieldset id="newVersion" ${importing ? '' : 'hidden disabled'}>${fileDrop()}${field('简历版本名', 'name', name, 65)}
  <label>简历原文<textarea name="facts" rows="5" maxlength="30000" required placeholder="也可以粘贴经历，每行一条。建议格式为「项目名称｜具体工作」。"></textarea></label></fieldset></section>
  <div class="saveLine"><small>${first ? '简历和回答只保存在此浏览器，建议定期备份。' : '仅在此浏览器保存。'}</small><button type="submit" class="primary">保存并准备面试${icon('ArrowRight', 16)}</button></div>
  </form>`
}
function addApplication() {
  pop('添加岗位', applicationForm(), true)
}
let unsavedApplication = null
let lastPersonal = null
function firstUse() {
  const embedded = window.parent !== window
  const mine = state.apps.find((a) => !W.isExample(a))
  const canResume = state.apps.some((a) => W.isExample(a))
  $('#firstRun').innerHTML =
    `<div class="introBar"><button type="button" class="word" data-act="${embedded ? 'homepage' : 'about'}">${logo}JobAtlas</button>
  <div>${btn('about', '数据与隐私', 'text')}${btn('sampleWorkspace', canResume ? '继续示例' : '打开示例', 'outline')}</div></div>
  <main><h1>准备你的第一份申请</h1>
  <p class="welcomeNote">导入简历，对照岗位要求准备面试。</p>
  ${applicationForm(true)}
  <div class="restoreRow">${btn('restore', '从备份恢复', 'text', 'Upload')}${state.resumes.some((v) => !sampleResume(v)) ? btn('savedResumes', '管理已有简历', 'text', 'FileText') : ''}${mine ? btn('focus:' + state.apps.indexOf(mine), '返回我的岗位', 'text') : ''}</div></main>`
  if (unsavedApplication) {
    const form = $('#firstRun #add')
    const { fields, importing, version, details } = unsavedApplication
    for (const [name, value] of Object.entries(fields)) form.elements.namedItem(name).value = value
    const index = state.resumes.findIndex((v) => v.versionId === version)
    if (index !== -1) form.elements.version.value = String(index)
    act(importing || index === -1 ? 'resumeSource:new' : 'resumeSource:saved')
    form.querySelector('details').open = details
  }
}

function activateExample() {
  const form = $('#firstRun #add')
  if (form) {
    const fields = Object.fromEntries(
      [...form.querySelectorAll('input[name]:not([type=file]),textarea[name]')].map((el) => [
        el.name,
        el.value,
      ]),
    )
    unsavedApplication = {
      fields,
      importing: !form.querySelector('#newVersion').disabled,
      version: state.resumes[Number(form.elements.version.value)]?.versionId,
      details: form.querySelector('details').open,
    }
  }
  if (current() && W.isExample(current())) return
  if (current()) lastPersonal = state.current
  // Viewing a sample must not change the active application in other tabs.
  const existing = state.apps.find(W.isExample)
  if (existing) state.current = existing.id
  else {
    const sample = W.initial(scenario)
    for (const v of sample.resumes)
      if (!state.resumes.some((r) => r.versionId === v.versionId)) state.resumes.push(v)
    state.apps.push(...sample.apps)
    state.current = sample.current
  }
}

function showSample() {
  activateExample()
  go('practice', 'graph')
}
function postingDetails(job, showDeadline = true) {
  const link = job.url
    ? `<a href="${e(postingUrl(job.url))}" target="_blank" rel="noreferrer noopener">打开招聘页面 ↗</a>`
    : ''
  return `<div class="postingInfo">${link}${showDeadline && job.deadline ? `<span>截止日　${e(job.deadline)}</span>` : ''}${job.note ? `<p class="pre">${e(job.note)}</p>` : ''}</div>`
}
function editPosting(i) {
  const job = state.apps[i]
  if (!job || W.isExample(job)) throw Error('请选择个人申请。')
  pop(
    '管理申请',
    `<form id="editPosting" data-id="${e(job.id)}">
 ${postingFields(job)}${!job.task.submitted && Object.values(job.prep).some((p) => Object.keys(p.practiceDrafts ?? {}).length) ? '<label class="choice"><input type="checkbox" name="dropDrafts">若更改公司、岗位或要求，同意清除这份申请下各简历版本的未完成草稿</label>' : ''}${job.task.submitted ? '' : '<small>更改公司、岗位名称或要求后，需重新核对简历来源。已完成的练习仍保留在记录中。</small>'}
 <div class="between">${btn('removePosting:' + i, '删除申请', 'text', 'Trash2')}${submit('保存修改')}</div></form>`,
    true,
  )
}
let restoreCandidate = null
function backup() {
  const text = exportBackup(state)
  const href = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = href
  link.download = 'JobAtlas-' + today() + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
function restoreDialog() {
  restoreCandidate = null
  pop(
    '从备份恢复',
    `<p>选择 JobAtlas 导出的 JSON 文件。先核对内容，再决定是否替换当前资料。</p><label>工作区备份<input type="file" id="backupFile" accept=".json,application/json"></label>
 <div id="restoreInfo" role="status"></div>${actions(btn('close', '取消', 'outline') + btn('backup', '备份当前资料', 'outline') + '<button type="button" class="primary" data-act="applyBackup" disabled>确认替换</button>')}`,
  )
}
async function readArchive(control) {
  const target = $('#restoreInfo')
  const apply = modal.querySelector('[data-act=applyBackup]')
  restoreCandidate = null
  apply.disabled = true
  target.textContent = ''
  $('#err').hidden = true
  const file = control.files[0]
  if (!file) return
  const ticket = ++uploadTicket
  try {
    if (!file.size || file.size > MAX_BACKUP_BYTES) throw Error('请选择非空、20 MB 以内的 JobAtlas 备份。')
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (ticket !== uploadTicket || !control.isConnected || !modal.open) return
    const restored = readBackup(raw)
    target.textContent = `备份包含 ${restored.apps.length} 个岗位、${restored.resumes.length} 个简历版本、${restored.sessions.length} 条练习记录。确认后将覆盖本机当前工作区，无法撤销。`
    restoreCandidate = restored
    apply.disabled = false
  } catch (err) {
    if (ticket === uploadTicket) showError(err)
  }
}
function resetView() {
  unsavedApplication = null
  lastPersonal = null
  drafts.clear()
  loadedScope = null
  boardExample = null
  restoreCandidate = null
  uploadTicket++
  $('#history').replaceChildren()
  input.value = ''
  if (modal.open) modal.close()
  modal.replaceChildren()
  go(current() ? 'practice' : 'start', 'graph')
}

function resumeForm(v) {
  pop(
    v ? '另存简历版本' : '导入简历',
    `<form id="import"><p>所有文件均在本机读取。核对内容并删除联系方式后再保存。</p>
 ${v ? '' : fileDrop()}
 ${field('简历版本名称', 'name', v ? v.versionName + ' · 修改版' : '我的简历', 65)}
 ${field('核对简历原文 · 每行一条经历，可用「标题｜内容」分隔', 'facts', v ? v.facts.map((f) => [f.title, f.subtitle].filter(Boolean).join(' · ') + '｜' + f.bullets.join(' ')).join('\n') : '', 30000, 9)}
 <small>最多 30 条，每条正文不超过 1000 字。保存后可在工作区切换版本。</small>
 ${submit('确认并保存版本')}</form>`,
    true,
  )
}
function rolePicker(job) {
  const saved = (examples) =>
    state.apps
      .map((a, n) =>
        W.isExample(a) !== examples
          ? ''
          : `<option value="saved:${n}" ${a === job ? 'selected' : ''}>${e(a.position)} · ${e(a.company)}</option>`,
      )
      .join('')
  const examples = (W.isExample(job) ? W.catalog : [])
    .map((a, n) =>
      findTask(state.apps.filter(W.isExample), a)
        ? ''
        : `<option value="sample:${n}">${e(a.position)} · ${e(a.company)}</option>`,
    )
    .filter(Boolean)

  return `<div class="roleSelect"><h1>${e(job.position)}</h1>${icon('ChevronDown', 19)}<select aria-label="切换岗位题图" id="rolePicker">${saved(false) ? '<optgroup label="我的申请">' + saved(false) + '</optgroup>' : ''}<optgroup label="示例申请">${saved(true)}</optgroup>${examples.length ? ' <optgroup label="其他示例岗位">' + examples.join('') + '</optgroup>' : ''}</select></div>`
}
function nextAction(plan) {
  const target = plan.next ?? plan.items.find((item) => item.draft)
  const label = target ? (target.draft ? '继续草稿' : plan.done ? '继续练习' : '开始练习') : '复习已练题'
  return `<button id="practiceNext" type="button" class="primary" data-act="${target ? 'roleTrain:' + target.id : 'nav:records'}">${icon(target ? 'Play' : 'History', 16)}${label}</button>`
}
function prepHeading(job, plan) {
  const version = W.source(job)
  return `<div class="prepTitle heading">
 <div class="prepIdentity">
 <div class="roleHeading">${rolePicker(job)}${W.isExample(job) ? '<span class="exampleTag">示例</span>' : [W.cv.versionId, W.aiCv.versionId].includes(version.versionId) ? '<span class="exampleTag">示例简历</span>' : ''}${btn('add', '添加岗位', 'mobileAdd', 'Plus')}</div>
 <div class="metaLine"><button type="button" data-act="detail">${icon('BriefcaseBusiness', 15)}${e(job.company)}</button>${job.city ? `<span>${icon('MapPin', 15)}${e(job.city)}</span>` : ''}<button data-act="bind" type="button">${icon('FileText', 15)}${e(version.versionName)}</button></div>
 </div>
 <div class="prepActions"><div class="prepProgress"><span>练习进度</span> <b>${plan.done} / ${plan.total}</b><progress max="${plan.total}" value="${plan.done}"></progress></div>
 ${nextAction(plan)}</div></div>`
}
function queueMarkup(job) {
  const plan = practiceProgress(job, state.sessions)
  return `<div class="practiceQueue"><div class="between inspectorHead"><h2>${e(job.position)}</h2><small>练习清单</small></div>
 <div class="roleQueue">${plan.items
   .map((item) => {
     const finished = !!item.entry
     return `<button class="queueItem" data-queue="${item.id}" data-act="map:${item.id}" title="${e(item.drill.text)}"><i>${finished ? icon('Check', 14) : String(item.index + 1).padStart(2, '0')}</i><span><b>${e(item.drill.label)}</b><small>${e(item.requirement)}</small></span>${item.draft ? '<em>草稿</em>' : finished ? '<em>已练</em>' : icon('ChevronRight', 15)}</button>`
   })
   .join('')}</div>
 <div class="queueLinks"><button data-act="detail" class="detailLink">${icon('FileText', 15)}岗位与简历</button><button type="button" data-act="map:bank" class="detailLink">${icon('Layers3', 15)}按题组练习</button></div></div>`
}
function refreshPractice() {
  if (!mapView || !$('#practiceNext')) return
  $('#practiceNext').outerHTML = nextAction(practiceProgress(current(), state.sessions))
  const queue = $('.practiceQueue')
  if (queue) queue.outerHTML = queueMarkup(current())
}
function practice(j) {
  const labels = {
    graph: '岗位题图',
    main: '推荐练习',
    bank: '全部题库',
    stories: '我的故事',
    answers: '答案库',
    review: '记忆卡',
  }
  const tabs = `<div class="tabs">${Object.entries(labels)
    .map(([k, t]) => {
      const title = t.length === 4 ? '<span>' + t.slice(0, 2) + '</span>' + t.slice(2) : t
      return `<button type="button" class="${k === active ? 'selected' : ''}" aria-label="${t}" aria-pressed="${k === active}" data-act="tab:${k}">${title}</button>`
    })
    .join('')}</div>`
  const lib = libOf(state),
    r = W.source(j)
  let body = ''
  if (active === 'graph') {
    mapView = graphView({
      graph: preparationGraph(j, state.sessions),
      overviewPanel: () => queueMarkup(current()),
      btn,
      e,
      pop,
      icon,
      formField: field,
      submit,
    })
    body = mapView.markup()
  } else if (active === 'stories') {
    body = `<section class="card"><div class="between"><h2>STAR 故事卡</h2>${btn('story', '写一个故事', 'outline', 'Plus')}</div>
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
        : (active === 'bank' && bankQuery ? searchBank(bankQuery) : questions).filter((q) =>
            active === 'bank' ? !category || q.category === category : C.hasAnswer(lib, q.id),
          )
    body = `<section class="card"><div class="between"><h2>${active === 'main' ? '按岗位要求推荐' : labels[active] + ' · ' + list.length}</h2>${active === 'main' ? btn('more', '换一批', 'text', 'RefreshCw') : ''}</div>
 ${active === 'bank' ? `<form id="bankSearch" class="search"><input name="query" value="${e(bankQuery)}" placeholder="搜索练习题和考察要点" aria-label="搜索全部练习题"><button type="submit" class="outline">检索</button>${bankQuery ? btn('tab:bank', '清除', 'text') : ''}</form><div class="filters">${['', ...C.CATEGORIES].map((c) => btn('cat:' + c, c || '全部', category === c ? 'selected' : '')).join('')}</div>` : ''}
 ${active === 'main' ? `<p>依据岗位描述和能力维度选题。展开题目可核对相关简历原文。</p>` : ''}
 ${list.map((q, i) => questionRow(q, i, r, lib)).join('') || (active === 'bank' ? '<p>没有符合条件的练习题。</p>' : '<p>这里还没有保存的回答。</p>')}
 </section>`
  }
  return (
    (active === 'graph'
      ? prepHeading(j, practiceProgress(j, state.sessions))
      : intro(
          '面试准备',
          j.company + ' · ' + j.position + '　/　' + r.versionName,
          W.supportsReplay(j)
            ? btn('replay', '查看纠错示例', 'outline', 'Play')
            : btn('detail', '查看岗位要求', 'outline'),
        )) +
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
 ${actions(btn('train:' + q.id, '开始练习', 'outline', 'Play') + btn('editAnswer:' + q.id, '编辑我的答案', 'outline'))}</div></details>`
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
        field(
          t,
          k,
          s?.[k],
          k === 'title' ? 16 : 1000,
          k === 'title' ? 0 : 2,
          k !== 'title' && k !== 'action',
        ),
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
  if (entry.roleKey)
    return pop(
      '岗位练习记录',
      `<h3>${e(entry.question)}</h3><p class="quote pre">${e(entry.answer)}</p>${entry.history.map((x) => `<h3>${e(x.question)}</h3><p class="pre">${e(x.answer)}</p>`).join('')}`,
    )
  if (entry.probe)
    return pop(
      '原文追问',
      `<h3>${e(entry.question)}</h3><p class="quote pre">${e(entry.probe.quote)}</p><h3>我的作答</h3><p class="pre">${e(entry.answer)}</p>`,
    )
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
function recallTarget(job, key) {
  const row = recallItems(state.sessions, job).find((item) => item.entry.key === key)
  if (!row) throw Error('请选择当前岗位练习过的问题。')
  return row
}
function records(job) {
  const rows = recallItems(state.sessions, job)
  const sample = W.getFixture(job)
  $('#analysis').innerHTML = recallIndex(rows.length ? rows : memoryPreview(sample), memoryKey, {
    e,
    preview: !rows.length,
  })
  $('#findRecall')?.addEventListener('input', (ev) => {
    const term = ev.target.value.trim().toLowerCase()
    const panel = $('.recallIndex')
    for (const b of panel.querySelectorAll('[data-terms]')) b.hidden = !b.dataset.terms.includes(term)
    panel.querySelector('p').hidden = !!panel.querySelector('[data-terms]:not([hidden])')
  })
  const list = state.sessions.filter((x) => x.job === job.id && x.version === W.source(job).versionId)
  return (
    intro(
      '练习记录',
      job.company + ' · ' + job.position + '　/　' + W.source(job).versionName,
      `<div class="recordActions">${rows.length ? btn('notes', '导出复习笔记', 'outline', 'Download') : ''}${btn('nav:practice', '继续练习', 'primary', 'Play')}</div>`,
    ) +
    recallView(rows, memoryKey, { e, btn, icon, fixture: sample }) +
    (list.length
      ? `<section class="card"><h2>全部作答</h2>${list.map((t) => `<button class="record" data-act="record:${t.key}"><div>${e(t.question)}<small>${e(t.name)} · ${new Date(t.ts).toLocaleString('zh-CN')} · ${t.history.length} 次追问</small></div>${icon('ChevronRight')}</button>`).join('')}</section>`
      : '')
  )
}
function replay(sample = current()) {
  const { answer, reference, result } = W.replay(sample)
  const fix = result.corrections[0]
  pop(
    '回答复盘 · 虚构示例',
    `<div class="between">${tag('固定示例 · 已校验引文', 'positive')}<b>示例评分 ${result.score} / 100</b></div>
 <h2>${e(W.demoQuestion.text)}</h2><div class="quote">${e(answer.slice(0, answer.indexOf(fix.quote)))}<mark>${e(fix.quote)}</mark></div>
 <h3>与简历不一致</h3><p>简历原文「${e(fix.sourceQuote)}」，作答却说「${e(fix.quote)}」${e(fix.reason)}</p>
 <h3>可以补充</h3><p>${e(result.missing[0].reason)} 依据「${e(reference.points[1].quote)}」。</p>
 <h3>示范改写</h3><p class="quote">${e(result.rewrite)}</p>
 <h3>下一道追问</h3><p>${e(result.followUp)}</p>${sample.id !== current().id ? btn('close', '返回我的工作区', 'primary') : actions(btn('train:' + W.demoQuestion.id, '我来练这题', 'primary', 'Play') + btn('detail', '查看简历依据', 'outline'))}`,
    true,
  )
}

function exportResume(v) {
  const body = v.facts.map((f) => [f.title, f.subtitle, ...f.bullets].filter(Boolean).join('\n')).join('\n\n')
  return saveText(body, v.versionName)
}
function saveText(body, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF', body], { type: 'text/plain;charset=utf-8' }))
  a.download = name + '.txt'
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
  if (screen === 'records') go('records')
  else if (screen === 'practice' && active === 'graph') go('practice', 'graph')
  else go('home')
}
function versionList(job) {
  if (job.task.submitted) {
    detail(job)
    return
  }
  pop(
    '为当前岗位选择简历',
    `<p>版本变化后需要重新核对岗位要求。历史作答仍然保留。</p>${state.resumes.map((v, i) => (!visibleResume(job, v) ? '' : btn('attach:' + i, e(v.versionName) + ' ' + icon('ChevronRight'), 'record'))).join('')}${btn('upload', '导入简历', 'outline', 'Upload')}`,
  )
}
function detail(job) {
  const r = W.source(job)
  pop(
    '岗位与简历',
    `<h2>${e(job.company + ' · ' + job.position)}</h2><p class="pre">${e(jdText(job))}</p>
 <h3>${e(r.versionName)}　${tag(r.kind === 'submitted' ? '投递时的版本' : '当前绑定版本', 'blue')}</h3>
 ${postingDetails(job)}${!W.isExample(job) ? btn('editPosting:' + state.apps.indexOf(job), '管理申请', 'outline', 'PenLine') : ''}${factList(r.facts)}${actions(btn('nav:cv', '管理简历', 'outline') + btn('nav:practice', '按岗位练习', 'primary'))}`,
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
function evaluation() {
  const rows = samples.flatMap(retrieve)
  const rate = (kind) => {
    const set = rows.filter((x) => x.kind === kind)
    const hits = set.filter((x) => (kind === '无证据' ? x.first !== null : x.first === x.factId))
    return hits.length + ' / ' + set.length
  }
  const missed = rows.filter((x) => x.factId !== x.first)
  const featured = (x) => x.candidate?.id === 'prototype' && x.factId === null
  // Open the same counterexample as the case study if this browser reproduces it.
  missed.sort((a, b) => Number(featured(b)) - Number(featured(a)))
  pop(
    '检索评估',
    `<div class="evaluation">
 <h2>哪些要求容易匹配错？</h2>
 <p>用 ${samples.length} 份虚构简历和 ${rows.length} 条岗位要求，在本机复测 BM25。</p>
 <dl>${[
   ['直接术语', '第一条就找对'],
   ['中文改写', '第一条就找对'],
   ['无证据', '仍返回候选'],
 ]
   .map(([kind, label]) => `<div><dt>${kind}</dt><dd>${rate(kind)}<small>${label}</small></dd></div>`)
   .join('')}</dl>
 <p>全部结果需本人核对。不同浏览器的分词可能有差异。</p>
 <h3>查看偏差 · ${missed.length} 条</h3>
 ${missed
   .map((x) => {
     const target = samples.find((s) => s.position === x.position).facts.find((f) => f.id === x.factId)
     const selected = featured(x)
     return `<details name="case" ${selected ? 'open' : ''}><summary><span>${e(x.text)}<small>${e(x.position)} · ${e(x.kind)}</small></span>${icon('ChevronDown', 16)}</summary>
 <div class="quote"><small>检索结果</small>${x.candidate ? e(x.candidate.title + ' · ' + x.candidate.text) : '未返回候选'}</div>
 <p>预先标注　${target ? e(target.title + ' · ' + target.text) : '没有支持这条要求的经历。'}</p>
 ${selected ? '<p>原型能说明交互设计经验，无法证明候选人写过前端代码。</p>' : ''}
 </details>`
   })
   .join('')}
 </div>`,
    true,
  )
}

function act(action) {
  const [t, id, g] = action.split(':'),
    i = Number(id),
    j = current()
  switch (t) {
    case 'sampleWorkspace':
      if (window.parent !== window) window.parent.postMessage('jobatlas:sample-opened', '*')
      return showSample()
    case 'backup':
      return backup()
    case 'restore':
      return restoreDialog()
    case 'applyBackup':
      if (!restoreCandidate || !modal.open || !$('#backupFile')) throw Error('请重新选择有效备份。')
      persist(restoreCandidate)
      resetView()
      return notify('已恢复备份')
    case 'editPosting':
      return editPosting(i)
    case 'removePosting': {
      const job = state.apps[i]
      return pop(
        '删除这份申请？',
        `<h3>${e(job.company)} · ${e(job.position)}</h3><p>会同时删除该申请的草稿、练习和跟进记录。简历版本仍保存在本机。删除后无法撤销。</p>${actions(btn('close', '取消', 'outline') + btn('deletePosting:' + i, '确认删除', 'primary'))}`,
      )
    }
    case 'deletePosting': {
      const job = state.apps[i]
      save((s) => removeApplication(s, job.id))
      for (const key of drafts.keys()) if (key.startsWith(job.id + ':')) drafts.delete(key)
      const own = state.apps.find((a) => !W.isExample(a))
      if (own && W.isExample(current()))
        save((s) => {
          s.current = own.id
        })
      boardExample = null
      go(own ? 'board' : 'start')
      return notify('已删除申请')
    }
    case 'savedResumes':
      return pop(
        '已有简历',
        state.resumes
          .map((v, n) =>
            sampleResume(v)
              ? ''
              : '<div class="between"><b>' +
                e(v.versionName) +
                '</b>' +
                actions(
                  btn('download:' + n, '导出文本', 'text') + btn('removeVersion:' + n, '删除', 'text'),
                ) +
                '</div>',
          )
          .join(''),
      )
    case 'removeVersion':
      return pop(
        '删除简历版本？',
        '<p>' +
          e(state.resumes[i].versionName) +
          ' 删除后无法撤销。</p>' +
          actions(btn('close', '取消', 'outline') + btn('deleteVersion:' + i, '确认删除', 'primary')),
      )
    case 'deleteVersion':
      save((s) => removeResume(s, s.resumes[i].versionId))
      modal.close()
      if (screen === 'start' || !j) go('start')
      else go('cv')
      return notify('已删除简历版本')
    case 'homepage':
      window.parent.postMessage('jobatlas:view-home', '*')
      return
    case 'project':
      window.parent.postMessage('jobatlas:view-project', '*')
      return
    case 'theme':
      document.documentElement.dataset.theme = dark() ? 'light' : 'dark'
      localStorage.setItem('workshop-theme', document.documentElement.dataset.theme)
      topbar()
      return
    case 'panel':
      if (matchMedia('(max-width:900px)').matches) return act('menu')
      $('#workspaceLayout').classList.toggle('assistant-closed')
      split.revealPreview()
      placeReview()
      return
    case 'clearSearch':
      $('#history').replaceChildren()
      $('#error').hidden = true
      scroller.reset()
      $('#assistantConversation').scrollTop = 0
      return notify('查找记录已清空')
    case 'dismiss':
      $('#error').hidden = true
      return
    case 'view':
      return setPaperView(id)
    case 'print':
      return window.print()
    case 'locate':
      setPaperView('paper')
      return showLine(i)
    case 'note': {
      setPaperView('notes')
      const target = $('#note-' + i)
      target.open = true
      showLine(i, false)
      target.scrollIntoView({ block: 'nearest' })
      target.querySelector('summary').focus({ preventScroll: true })
      return
    }
    case 'menu': {
      const open = document.body.classList.toggle('open')
      $('[data-act="menu"]').setAttribute('aria-expanded', String(open))
      $('#workspaceProducts').inert = open
      if (open) $('#context button').focus()
      return
    }

    case 'nav':
      return id === 'library' ? go('practice', 'bank') : id === 'practice' ? go('practice', 'graph') : go(id)
    case 'reviewQuestion':
      recallTarget(j, id)
      return go('records', 'main', id)
    case 'recall':
      closeDrawer()
      if (modal.open) modal.close()
      memoryKey = id
      render()
      $('#workspaceProducts').scrollTop = 0
      window.scrollTo(0, 0)
      return
    case 'memoryCue':
    case 'clue': {
      const rows = recallItems(state.sessions, j)
      const list = rows.length ? rows : memoryPreview(W.getFixture(j))
      const selected = list.find((x) => x.entry.key === memoryKey) ?? list[0]
      const cue = t === 'memoryCue' ? list[i].cues[Number(g)] : selected.cues[i]
      const matches = list.filter((x) => x.cues.includes(cue))
      return pop(
        '记忆点 · ' + cue,
        `<p>同一条线索关联了 ${matches.length} 道题。</p>${matches.map((row) => btn('recall:' + row.entry.key, e(row.entry.question), 'record')).join('')}`,
      )
    }
    case 'editCues': {
      const { entry, cues } = recallTarget(j, id)
      return pop(
        '编辑记忆点',
        `<form id="editMemory" data-id="${id}"><h3>${e(entry.question)}</h3><p>用一两个词提示自己。相同的记忆点会把题目连起来。</p>${[0, 1, 2].map((index) => field('记忆点 ' + (index + 1), 'cue' + index, cues[index], 24, 0, true)).join('')}${submit('保存记忆点')}</form>`,
      )
    }
    case 'recallGrade': {
      const selected = recallTarget(j, id)
      const next = gradeRecall(selected.card, Number(g))
      save((s) => {
        s.sessions.find((t) => t.key === id).recallCard = next
      })
      memoryKey =
        recallItems(state.sessions, j).find((row) => row.due && row.entry.key !== id)?.entry.key ?? id
      render()
      return notify('下次复习 ' + next.due)
    }
    case 'roleTrain': {
      const item = mapView.graph.nodes.get(id)
      if (!item?.drill) throw Error('请选择本次岗位的题目。')
      const draft = practiceProgress(j, state.sessions).items[item.index].draft
      const evidence = mapView.graph.neighbors(id).find((n) => n.node.type === 'experience')
      return pop(
        item.drill.label,
        `<form id="rolePractice" data-id="${id}">
       <small>${e(j.position)} · ${e(item.requirement)}</small>
       <h2>${e(item.title)}</h2>
       ${evidence ? `<details><summary>查看${e(evidence.link.label)} ${icon('ChevronDown', 14)}</summary><p class="quote pre">${e(evidence.link.reason)}</p></details>` : '<small>简历暂无对应依据，可以讲你会如何处理。</small>'}
       ${field('我的作答', 'answer', draft?.answer ?? '', 4000, 5)}
       <details id="roleFollow" ${draft?.follow ? 'open' : ''}><summary>展开追问 ${icon('ChevronDown', 14)}</summary>
       ${field(item.drill.followUp, 'follow', draft?.follow ?? '', 4000, 3, true)}</details>
       <div class="saveLine"><small id="draftStatus" role="status">${draft ? '已恢复本机草稿' : '输入后自动保存草稿'}</small><button type="submit" class="primary">完成练习</button></div></form>`,
        true,
      )
    }
    case 'returnMap':
      return mapView.select('role', true)
    case 'map':
    case 'pinQuestion':
    case 'nextNetwork':
    case 'overviewLink':
    case 'mapOpen':
    case 'mapClear':
    case 'mapBack':
    case 'mapPage':
    case 'newProbe':
    case 'answerProbe':
    case 'link':
    case 'openRelated':
      return mapView.action(t, id)
    case 'requirement':
      go('home')
      return act('note:' + i)
    case 'clarify': {
      const { gaps } = mapView.graph
      const answers = W.preparation(j).confirmations ?? {}
      const r = W.source(j)
      return pop(
        '核对本场资料',
        `<form id="clarifications">
        <h3>${e(j.company)} · ${e(j.position)}</h3><p>${e(r.versionName)} · ${r.kind === 'submitted' ? '投递版' : '当前绑定版'}</p>
        <details><summary>岗位要求与简历原文 ${icon('ChevronDown')}</summary><p class="pre">${e(jdText(j))}</p>${factList(r.facts)}</details>
        ${gaps.length ? '<p>不确定的可以留空。补充内容单独标为本人确认。</p>' : '<p>未发现需要补问的日期、数字或个人职责。</p>'}
        ${gaps.map((gap, n) => '<p class="quote">' + e(gap.quote) + '</p>' + field(gap.question, 'gap' + n, answers[gap.key], 1000, 3, true)).join('')}
        ${gaps.length ? submit('保存并回到图谱') : btn('close', '返回图谱', 'outline')}</form>`,
        true,
      )
    }
    case 'close':
      return modal.close()
    case 'evaluation':
      return evaluation()
    case 'about':
      return pop(
        '工作区数据与隐私',
        '<p>简历、投递记录和回答只保存在这个浏览器。清除网站数据或更换设备前，请先导出备份。备份含明文个人资料，请妥善保存。</p>' +
          actions(
            btn('backup', '导出备份', 'primary', 'Download') +
              btn('restore', '从备份恢复', 'outline', 'Upload'),
          ) +
          '<p>文件解析、原文检索与练习都在本机完成。不会上传简历或向企业投递。示例岗位使用虚构资料，示例分数不用于个人申请。</p>' +
          actions(
            (j ? btn('tour', '查看纠错示例', 'outline') : '') + btn('reset', '清空工作区', 'text', 'Trash2'),
          ),
      )
    case 'tour':
      return replay(W.supportsReplay(j) ? j : W.initial(scenario).apps[0])
    case 'reset':
      return pop(
        '清空工作区？',
        '<p>将删除这个浏览器内的所有岗位、简历、草稿和练习记录。此操作无法撤销。</p>' +
          actions(btn('close', '取消', 'outline') + btn('clear', '确认清空', 'primary')),
      )
    case 'clear':
      persist(scenario === 'museum' ? W.initial(scenario) : emptyWorkspace())
      resetView()
      if (scenario === 'museum') go('home')
      return

    case 'switch':
      return pop(
        '切换岗位',
        [false, true]
          .map((examples) => {
            const buttons = state.apps
              .map((a, n) =>
                W.isExample(a) !== examples
                  ? ''
                  : btn(
                      'focus:' + n,
                      monogram(a.company) + e(a.company + ' · ' + a.position) + icon('ChevronRight'),
                      'record',
                    ),
              )
              .join('')
            return buttons ? '<h3>' + (examples ? '示例申请' : '我的申请') + '</h3>' + buttons : ''
          })
          .join('') + btn('add', '添加岗位', 'outline', 'Plus'),
      )
    case 'prepare':
      save((s) => {
        s.current = s.apps[i].id
      })
      return go('practice', 'graph')
    case 'focus':
      return chooseJob(i)
    case 'take':
      return pop(
        '准备申请',
        `<h3>${e(W.catalog[i].company + ' · ' + W.catalog[i].position)}</h3><p class="pre">${e(W.catalog[i].jdText)}</p><form id="take" data-id="${i}">${versions(W.catalog[i])}${submit('加入工作区')}</form>`,
      )
    case 'add':
      return addApplication()
    case 'resumeSource': {
      const importing = id === 'new'
      $('#savedVersion').hidden = importing
      $('#savedVersion select').disabled = importing
      $('#newVersion').hidden = !importing
      $('#newVersion').disabled = !importing
      for (const b of document.querySelectorAll('#add .versionSource button'))
        b.setAttribute('aria-pressed', String(b.dataset.act === action))
      if (modal.open) $('#err').hidden = true
      $('#error').hidden = true
      return
    }
    case 'tailor':
      return go('diagnose')
    case 'notes': {
      const rows = recallItems(state.sessions, j)
      if (!rows.length) throw Error('当前简历还没有完成的作答。')
      const header = [j.position, j.company, W.source(j).versionName].join(' · ')
      const blocks = rows.map(({ entry, cues, count, card }, n) =>
        [
          n + 1 + '. ' + entry.question,
          '练习 ' + count + ' 次' + (card ? '　下次复习 ' + card.due : ''),
          ...(cues.length ? ['记忆点　' + cues.join(' / ')] : []),
          '我的回答',
          entry.answer,
          ...entry.history.flatMap((turn) => ['追问　' + turn.question, turn.answer]),
        ].join('\n'),
      )
      return saveText([header, ...blocks].join('\n\n'), j.company + '-' + j.position + '-复习笔记')
    }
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
    case 'scope':
      boardExample = id === 'sample'
      filter = ''
      return render()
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
        W.preparation(a).library = C.setAnswer(
          libOf(s),
          x.qid,
          { text: x.answer, keyPoints: [] },
          Date.now(),
          {
            resetCard: true,
          },
        )
      })
      return go('practice', 'answers')
  }
}
function closeDrawer() {
  document.body.classList.remove('open')
  $('#workspaceProducts').inert = false
  $('[data-act="menu"]')?.setAttribute('aria-expanded', 'false')
}
matchMedia('(max-width:900px)').addEventListener('change', closeDrawer)
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.body.classList.contains('open')) {
    closeDrawer()
    $('[data-act="menu"]').focus()
  }
})
document.addEventListener(
  'toggle',
  (ev) => {
    if (!ev.target.matches('.req,.change')) return
    if (ev.target.open && ev.target.isConnected)
      showLine(
        Number(ev.target.id.split('-')[1]),
        ev.target.contains(document.activeElement) && !!$('.docked'),
      )
    else if (!$('.req[open],.change[open]'))
      document.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit'))
  },
  true,
)
document.addEventListener('click', (event) => {
  const b = event.target.closest('[data-act]')
  if (document.body.classList.contains('open') && !event.target.closest('#assistantPanel,.mobile')) {
    closeDrawer()
    return
  }
  if (!b) {
    if (!event.target.closest('#assistantPanel')) closeDrawer()
    return
  }
  try {
    act(b.dataset.act)
  } catch (err) {
    showError(err)
  }
})
document.addEventListener('input', (ev) => {
  const form = ev.target.form
  if (form?.id !== 'rolePractice') return
  const item = mapView.graph.nodes.get(form.dataset.id)
  const data = { answer: form.elements.answer.value, follow: form.elements.follow.value }
  try {
    save((_, job) => updateDraft(job, item.drill.key, data))
    $('#draftStatus').textContent =
      data.answer.trim() || data.follow.trim() ? '草稿已保存到本机' : '草稿已清空'
    $('#err').hidden = true
  } catch (error) {
    $('#draftStatus').textContent = '草稿未保存'
    showError(error)
  }
})
modal.addEventListener('close', () => {
  if ($('#rolePractice')) refreshPractice()
  if (!modal.open) {
    restoreCandidate = null
    clearInterval(clock)
    uploadTicket++
  }
})
document.addEventListener('change', async (ev) => {
  const f = ev.target
  if (f.id === 'backupFile') return readArchive(f)
  if (f.id === 'boardFilter') {
    filter = f.value
    return render()
  }
  if (f.name === 'status') {
    $('#round').hidden = f.value !== '面试'
    $('#endReason').hidden = f.value !== '已结束'
  }
  if (f.id !== 'file' || !f.files.length) return
  readResume(f.form, f.files[0])
})
for (const name of ['dragover', 'dragleave', 'drop'])
  document.addEventListener(name, (event) => {
    const zone = event.target.closest('.dropTarget')
    if (!zone) return
    event.preventDefault()
    zone.classList.toggle('over', name === 'dragover')
    if (name !== 'drop') return
    if (event.dataTransfer.files.length !== 1) return showError(Error('一次请选择一份简历。'))
    if (!zone.querySelector('input').matches(':disabled'))
      readResume(zone.closest('form'), event.dataTransfer.files[0])
  })
async function readResume(form, file) {
  const ticket = ++uploadTicket
  // Keep the previous text if parsing the replacement fails.
  const locked = [
    ...form.querySelectorAll('button:not(:disabled),textarea:not(:disabled),input[type=file]:not(:disabled)'),
  ]
  locked.forEach((b) => (b.disabled = true))
  if (modal.open) $('#err').hidden = true
  $('#error').hidden = true
  $('#readStatus').textContent = '正在本机读取…'
  try {
    const { raw, experiences } = await readFile(file)
    if (ticket !== uploadTicket) return
    form.elements.facts.value = raw
    $('#readStatus').textContent = middleEllipsis(file.name) + ' 已读出。请核对后保存。'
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
    if (form.isConnected) {
      locked.forEach((b) => (b.disabled = false))
      if (ticket !== uploadTicket)
        form.querySelector('#readStatus').textContent = '读取已取消，请重新选择文件。'
      form.querySelector('#file').value = ''
    }
  }
}
document.addEventListener('change', (event) => {
  if (event.target.id === 'rolePicker') {
    try {
      const [type, id] = event.target.value.split(':')
      if (type === 'saved') chooseJob(Number(id))
      else if (type === 'sample') {
        save((s) => W.addExample(s, W.catalog[Number(id)]))
        go('practice', 'graph')
      } else throw Error('请选择有效岗位。')
      mapView.select('role', true)
    } catch (error) {
      showError(error)
    }
    return
  }
  if (event.target.matches('#pinQuestion select'))
    $('#pinText').textContent = event.target.selectedOptions[0].textContent
  if (event.target.matches('#probe [name=line]')) {
    const line = event.target
    $('#probeQuote').textContent = mapView.graph.nodes.get(line.form.dataset.id).fact.bullets[
      Number(line.value)
    ]
    line.form.elements.anchor.value = ''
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
      case 'editMemory': {
        recallTarget(current(), id)
        const cues = cleanCues([fields.cue0, fields.cue1, fields.cue2])
        save((s) => {
          s.sessions.find((t) => t.key === id).cues = cues
        })
        memoryKey = id
        modal.close()
        render()
        return notify('记忆点已保存')
      }
      case 'rolePractice': {
        if (!fields.answer.trim()) throw Error('请先写下回答。')
        const item = mapView.graph.nodes.get(id)
        const history = fields.follow.trim()
          ? [{ question: item.drill.followUp, answer: fields.follow.trim() }]
          : []
        save((s, j) => {
          const v = W.source(j)
          updateDraft(j, item.drill.key, { answer: '', follow: '' })
          s.sessions.unshift({
            key: crypto.randomUUID(),
            job: j.id,
            version: v.versionId,
            name: v.versionName,
            roleKey: item.drill.key,
            topic: item.drill.label,
            hints: item.hints,
            question: item.title,
            answer: fields.answer.trim(),
            history,
            ts: Date.now(),
          })
        })
        modal.close()
        render()
        mapView.select(id)
        return notify('本题作答已保存')
      }
      case 'mapSearch':
        return mapView.search(fields.query)
      case 'bankSearch':
        bankQuery = fields.query.trim()
        category = ''
        return render()
      case 'clarifications': {
        const { gaps } = mapView.graph
        const answers = Object.fromEntries(
          gaps.flatMap((gap, n) => (fields['gap' + n].trim() ? [[gap.key, fields['gap' + n].trim()]] : [])),
        )
        const confirmed = confirmedDetails(gaps, answers)
        save((s, j) => {
          W.preparation(j).confirmations = answers
        })
        modal.close()
        render()
        if (confirmed.length) mapView.select(confirmed[0].id)
        return notify(
          '已确认 ' + confirmed.length + ' 条，待核对 ' + (gaps.length - confirmed.length) + ' 条',
        )
      }
      case 'pinQuestion': {
        if (fields.qid && mapView.graph.nodes.get(fields.qid)?.type !== 'question')
          throw Error('请选择本岗位的题目。')
        save((s, j) => {
          const p = W.preparation(j)
          p.practiceLinks ??= {}
          if (fields.qid) p.practiceLinks[id] = fields.qid
          else delete p.practiceLinks[id]
        })
        modal.close()
        render()
        mapView.select(id)
        return notify(fields.qid ? '已关联到这段经历' : '已恢复自动推荐')
      }
      case 'probe': {
        const node = mapView.graph.nodes.get(id)
        const probe = makeProbe(node.fact, {
          kind: fields.kind,
          line: Number(fields.line),
          anchor: fields.anchor.trim(),
        })
        save((s, j) => {
          const prep = W.preparation(j)
          prep.probes ??= {}
          prep.probes[id] = probe
        })
        modal.close()
        render()
        return mapView.select('p' + id.slice(1))
      }
      case 'probeAnswer': {
        const item = mapView.graph.nodes.get(id)
        const answer = fields.answer.trim()
        if (!answer) throw Error('请先写下回答。')
        save((s, j) => {
          const prep = W.preparation(j)
          prep.probes ??= {}
          prep.probes[item.fid] = { ...item.probe, answer }
          const v = W.source(j)
          s.sessions.unshift({
            key: crypto.randomUUID(),
            job: j.id,
            version: v.versionId,
            name: v.versionName,
            question: item.title,
            probe: { ...item.probe, factId: item.fid },
            answer,
            history: [],
            ts: Date.now(),
          })
        })
        modal.close()
        render()
        mapView.select(id)
        return notify('作答已存入本次练习记录')
      }
      case 'search':
        filter = fields.query.trim()
        return render()
      case 'assistantForm':
        return searchResume(fields.query)
      case 'editPosting': {
        save((s) => editApplication(s, id, fields))
        go('board')
        return notify('申请已更新')
      }
      case 'take':
      case 'add': {
        const fromGraph = !!mapView || !current() || screen === 'start'
        const fresh =
          form.id === 'add' && !form.querySelector('#newVersion').disabled ? importedResume(fields) : null
        save((s) => {
          if (fresh) addVersion(s, fresh)
          if (form.id === 'take' && fields.version === 'sample') return W.addExample(s, W.catalog[id])
          const row = form.id === 'take' ? W.catalog[id] : validatePosting(fields)
          W.addJob(s, row, fresh ?? s.resumes[fields.version])
        })
        if (form.id === 'add') unsavedApplication = null
        if (fromGraph || fresh) {
          go('practice', 'graph')
          return mapView.select('role', true)
        }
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
        drafts.delete(loadedScope)
        go('home')
        return notify('新版本已保存，请重新核对岗位要求。')
      }
      case 'import': {
        const v = importedResume(fields)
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
          const prep = W.preparation(j)
          if (prep.notes[id] !== fields.fact && practiceProgress(j, s.sessions).items[id].draft)
            throw Error('这道题还有草稿。请先在面试准备里完成练习，或清空该题的回答和追问，再更换原文。')
          prep.notes[id] = fields.fact
        })
        modal.close()
        render()
        return
      case 'train': {
        if (!fields.answer.trim()) throw Error('请先写下回答。')
        const { job, q, r } = round
        const ctx = W.context(current(), q)
        const stamp = await trainingContextKey(ctx)
        if (!modal.open || !form.isConnected || current().id !== job || W.source(current()).key !== r.key)
          return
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
// Never let an older open tab reintroduce cleared records.
function checkWorkspace() {
  if (localStorage.getItem(key) === stored) return
  if (modal.open || $('#firstRun #add') || drafts.size || unsavedApplication || $('#main form textarea')) {
    showError(Error(conflictMessage))
    return
  }
  location.reload()
}
try {
  const themeChoice = localStorage.getItem('workshop-theme')
  document.documentElement.dataset.theme =
    themeChoice || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')

  stored = localStorage.getItem(key)
  state = stored === null ? emptyWorkspace() : JSON.parse(stored)
  const routeWindow = location.href === 'about:srcdoc' ? window.parent : window
  const initialRoute = routeWindow.location.hash
  const embedded = window !== window.parent
  const sampleRoute = scenario === 'museum' || initialRoute === '#preparation' || initialRoute === '#memory'
  if ((!current() && sampleRoute) || (embedded && initialRoute === '#preparation')) activateExample()
  if (initialRoute === '#memory') screen = 'records'
  else if (initialRoute === '#preparation' || initialRoute === '#workspace' || embedded) {
    screen = 'practice'
    active = 'graph'
  }
  if (!current() || (!sampleRoute && !state.apps.some((a) => !W.isExample(a)))) screen = 'start'
  if (!sampleRoute && current() && W.isExample(current()) && screen !== 'start') {
    const own = state.apps.find((a) => !W.isExample(a))
    state.current = own.id
  }
  render()
  if (mapView) mapView.select('role', true)
  function openSection(hash) {
    if (hash === '#memory') {
      if (!current() || screen === 'start') showSample()
      go('records')
    } else if (hash === '#preparation') {
      showSample()
    } else if (hash === '#workspace' || !hash) {
      const own =
        state.apps.find((a) => a.id === lastPersonal && !W.isExample(a)) ??
        state.apps.find((a) => !W.isExample(a))
      if (!own) return screen === 'start' ? undefined : go('start')
      if (W.isExample(current())) state.current = own.id
      go('practice', 'graph')
      mapView.select('role', true)
    }
  }
  if (embedded) {
    window.addEventListener('message', (event) => {
      if (event.source !== window.parent) return
      if (event.data === 'jobatlas:example') openSection('#preparation')
      else if (event.data === 'jobatlas:memory') openSection('#memory')
      else if (event.data === 'jobatlas:workspace') openSection('#workspace')
    })
  } else {
    window.addEventListener('hashchange', () => openSection(location.hash))
  }
  window.addEventListener('storage', (ev) => {
    if (ev.key === key || ev.key === null) checkWorkspace()
  })
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) checkWorkspace()
  })
} catch (err) {
  $('.wb').hidden = true
  $('#dismiss').hidden = true
  showError(
    err.name === 'SecurityError' ? Error('浏览器禁止本机存储，无法打开工作区。请允许使用本机存储。') : err,
  )
}
