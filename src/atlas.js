import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force'
import {
  ZoomIn,
  ZoomOut,
  Scan,
  Maximize2,
  Minimize2,
  BriefcaseBusiness,
  Check,
  MessageCircle,
  MessageSquareText,
  FileText,
  FileCheck,
  BookOpen,
  Library,
  CornerDownRight,
  CircleHelp,
  Minus,
  X,
  Target,
  Lightbulb,
} from 'lucide'

const glyph = (paths, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[2]
    .map(
      ([el, attr]) =>
        `<${el} ${Object.entries(attr)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ')}/>`,
    )
    .join('')}</svg>`
const symbols = {
  job: BriefcaseBusiness,
  requirement: Target,
  roleQuestion: MessageCircle,
  question: MessageCircle,
  experience: FileText,
  probe: CornerDownRight,
  gap: CircleHelp,
  note: FileCheck,
  answer: MessageSquareText,
  story: BookOpen,
  bank: Library,
  fresh: MessageCircle,
  known: Check,
  fuzzy: Minus,
  forgot: X,
  shared: Lightbulb,
}
// Use the same mark in the graph, legend and detail panel, even in monochrome.
export function nodeMark(kind, size) {
  return `<i class="nodeMark${size ? ' orb' : ''}" aria-hidden="true">${kind === 'cue' ? '' : glyph(symbols[kind], size ?? 12)}</i>`
}
const compact = (text, n) =>
  Array.from(text).length > n
    ? Array.from(text)
        .slice(0, n - 1)
        .join('') + '…'
    : text

// All coordinates are local to the graph. Labels and controls remain native buttons.
export function atlas({ nodes, edges, legend, mode, foot = '', actions = '' }, e) {
  const descriptions = new Map(legend)
  const controls = [
    ['out', '缩小', ZoomOut],
    ['fit', '复位图谱', Scan],
    ['in', '放大', ZoomIn],
    ['expand', '展开图谱', Maximize2],
  ]
  const points = nodes.map((node) => {
    const { id, kind, label, title, action, selected, weight = 1, subtitle = '', question = false } = node
    const key = kind === 'cue' && weight > 1 ? 'shared' : kind
    const large = kind === 'job' || question || kind === 'roleQuestion'
    const size =
      kind === 'job'
        ? 44
        : question
          ? Math.min(44, 30 + Math.round(4 * Math.log2(weight)))
          : kind === 'roleQuestion'
            ? 32
            : key === 'shared'
              ? 25
              : kind === 'cue'
                ? 15
                : kind === 'experience'
                  ? 29
                  : kind === 'requirement'
                    ? 24
                    : 19
    const description = descriptions.get(key)
    return `<button type="button" class="point${selected ? ' center' : ''}" data-node="${e(id)}" data-kind="${key}" data-act="${e(action)}" aria-label="${e(label)}" aria-description="${e(description)}" aria-pressed="${!!selected}" title="${e(title)}" style="--diam:${size}px">
    ${nodeMark(key, size > 40 ? 21 : size >= 30 ? 17 : 14)}
    <span class="pointLabel${large ? ' strong' : ''}">${e(compact(label, kind === 'job' ? 18 : 15))}${subtitle ? '<small>' + e(subtitle) + '</small>' : ''}</span>
   </button>`
  })
  const wires = edges.map(
    ({ a, b, action, label, status }) =>
      `<g data-a="${e(a)}" data-b="${e(b)}" ${status === 'unknown' ? 'class="uncertain"' : ''} ${action ? 'data-act="' + e(action) + '"' : ''}><path class="ink"/><path class="hit"/>${label ? '<title>' + e(label) + '</title>' : ''}</g>`,
  )
  return `<section class="atlas ${mode}" aria-label="${mode === 'memoryMap' ? '记忆点关系网' : '岗位关系网'}">
  <div class="atlasHead"><div class="atlasLegend">${legend.map(([k, name]) => `<span data-legend="${k}">${nodeMark(k)}${e(name)}</span>`).join('')}</div>
  <div class="atlasTools">${controls.map(([key, name, shape]) => `<button type="button" title="${name}" aria-label="${name}" data-zoom="${key}">${glyph(shape)}</button>`).join('')}</div></div>
  <div class="atlasPan"><div class="atlasWorld">
   <svg class="wires" aria-hidden="true" width="100%" height="100%">${wires.join('')}</svg>
   <div class="${mode === 'memoryMap' ? 'memTopics' : 'mapTopics'}">${points.join('')}</div>
   ${edges.map(({ label, action }) => (label && action && mode === 'neighborhood' ? `<button type="button" class="mapEdge" data-act="${e(action)}">${e(label)}</button>` : '')).join('')}
   </div></div>
   <div class="atlasFoot"><span>${e(foot)}</span>${actions}</div>
 </section>`
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
function place(nodes, edges, w, h) {
  const scale = Math.min(1, Math.sqrt((w * h) / (nodes.length * 13500)))
  const width = w / scale,
    height = h / scale
  if (edges.some((e) => e.tag) && nodes.length > 1) {
    // A single-hop graph is a star. Put its root at the centre, spaced for edge captions.
    const [center, ...ring] = nodes
    center.x = width / 2
    center.y = height / 2 + center.offset
    const rx = width / 2 - Math.max(...ring.map((n) => n.w)) / 2 - 18
    const ry = height / 2 - Math.max(...ring.map((n) => n.h)) / 2 - 12
    for (const [i, n] of ring.entries()) {
      const angle =
        (2 * Math.PI * i) / ring.length +
        (width < height ? Math.PI / 2 : 0) +
        (ring.length === 1 ? -0.4 : ring.length === 2 ? 0.27 : ring.length === 4 ? Math.PI / 4 : 0)
      n.x = width / 2 + rx * Math.cos(angle)
      n.y = height / 2 + n.offset + ry * Math.sin(angle)
    }
    return scale
  }
  const links = edges.map(({ a, b }) => ({ source: a, target: b }))
  forceSimulation(nodes)
    .stop()
    .force(
      'links',
      forceLink(links)
        .id((d) => d.id)
        .distance(115)
        .strength(0.69),
    )
    .force('repel', forceManyBody().strength(-1100))
    .force('space', forceCollide((d) => (d.id === 'role' ? 68 : 51)).iterations(3))
    .force('x', forceX(0).strength((0.1 * height) / width))
    .force('y', forceY(0).strength((0.1 * width) / height))
    .tick(140)
  const extents = (axis) => [Math.min(...nodes.map((n) => n[axis])), Math.max(...nodes.map((n) => n[axis]))]
  const [l, r] = extents('x'),
    [t, b] = extents('y')
  const spread = (v, min, max, span, pad) =>
    max === min ? span / 2 : pad + ((v - min) * (span - 2 * pad)) / (max - min)
  const padX = Math.max(...nodes.map((n) => n.w)) / 2 + 11
  const padY = Math.max(...nodes.map((n) => n.h)) / 2 + 6
  const spanX = Math.min(width, Math.max(r - l + padX * 2, Math.min(nodes.length / 8, 1) * width))
  const spanY = Math.min(height, Math.max(b - t + padY * 2, Math.min(nodes.length / 8, 1) * height))
  for (const n of nodes) {
    n.x = (width - spanX) / 2 + spread(n.x, l, r, spanX, padX)
    n.y = (height - spanY) / 2 + spread(n.y, t, b, spanY, padY)
  }
  // Resolve measured label collisions in world coordinates, then fit the whole world
  // with one uniform scale. A viewport boundary must never push two labels together.
  for (let k = 0; k < 80; k++) {
    let delta = 0
    nodes.sort((a, b) => a.x - b.x)
    for (const [i, a] of nodes.entries()) {
      for (let j = i + 1; j < nodes.length; j++) {
        const other = nodes[j]
        if (other.x - a.x > padX * 2 + 10) break
        const dx = (a.w + other.w) / 2 + 12 - Math.abs(other.x - a.x)
        const dy = (a.h + other.h) / 2 + 12 - Math.abs(other.y - a.y)
        if (dx <= 0 || dy <= 0) continue
        const axis = dx / width < dy / height ? 'x' : 'y'
        const shift = (axis === 'x' ? dx : dy) / 2 + 0.15
        delta = Math.max(delta, shift)
        const sign = other[axis] >= a[axis] ? 1 : -1
        a[axis] -= shift * sign
        other[axis] += shift * sign
      }
    }
    if (delta < 0.1) break
  }
  const left = Math.min(...nodes.map((n) => n.x - n.w / 2)) - 7
  const right = Math.max(...nodes.map((n) => n.x + n.w / 2)) + 7
  const top = Math.min(...nodes.map((n) => n.y - n.h / 2)) - 6
  const bottom = Math.max(...nodes.map((n) => n.y + n.h / 2)) + 6
  const fitted = Math.min(scale, w / (right - left), h / (bottom - top))
  for (const n of nodes) {
    n.x += w / (2 * fitted) - (left + right) / 2
    n.y += n.offset + h / (2 * fitted) - (top + bottom) / 2
  }
  return fitted
}

export function mountAtlas(root) {
  if (!root) return
  const pan = root.querySelector('.atlasPan'),
    world = root.querySelector('.atlasWorld')
  const all = [...world.querySelectorAll('[data-node]')]
  const tags = world.querySelectorAll('.mapEdge')
  const edges = [...world.querySelectorAll('g[data-a]')].map((el, i) => ({
    el,
    a: el.dataset.a,
    b: el.dataset.b,
    tag: tags[i],
  }))
  let index,
    base = 1,
    z = 1,
    x = 0,
    y = 0,
    down = null,
    suppress = false,
    focus = null
  function transform() {
    world.style.transform = `translate(${x}px,${y}px) scale(${z})`
  }
  function paint() {
    for (const node of index.values()) {
      node.button.style.left = node.x + 'px'
      node.button.style.top = node.y + 'px'
    }
    for (const edge of edges) {
      const a = index.get(edge.a),
        b = index.get(edge.b)
      const dx = b.x - a.x,
        dy = b.y - a.y
      const curve = dy > 0 ? 0.085 : -0.085
      const cx = (a.x + b.x) / 2 - dy * curve,
        cy = (a.y + b.y) / 2 + dx * curve
      const path = `M ${a.x},${a.y} Q ${cx},${cy} ${b.x},${b.y}`
      for (const p of edge.el.querySelectorAll('path')) p.setAttribute('d', path)
      if (edge.tag) {
        edge.tag.style.left = cx / 2 + (a.x + b.x) / 4 + 'px'
        edge.tag.style.top = cy / 2 + (a.y + b.y) / 4 + 'px'
      }
    }
  }
  function emphasize(id) {
    const hovered = !!id
    const key = id || focus
    const lit = new Set([key])
    for (const edge of edges) {
      const hit = edge.a === key || edge.b === key
      edge.el.classList.toggle('bright', hit)
      if (hit) {
        lit.add(edge.a)
        lit.add(edge.b)
      }
    }
    root.classList.toggle('highlight', hovered)
    for (const el of all) el.classList.toggle('linked', lit.has(el.dataset.node))
  }
  let prior = ''
  function fit(reset = false) {
    const w = pan.clientWidth,
      h = pan.clientHeight
    if (w < 1 || h < 1 || (!reset && prior === w + 'x' + h)) return
    prior = w + 'x' + h
    const list = all.map((button) => {
      const label = button.querySelector('.pointLabel')
      const d = button.querySelector('.orb').offsetHeight
      return {
        id: button.dataset.node,
        button,
        w: Math.max(d + 16, label.offsetWidth),
        h: d + 18 + label.offsetHeight,
        offset: -(10 + label.offsetHeight) / 2,
      }
    })
    index = new Map(list.map((n) => [n.id, n]))
    base = place(list, edges, w, h)
    z = base
    x = 0
    y = 0
    focus = root.classList.contains('network') ? null : root.querySelector('.point.center')?.dataset.node
    paint()
    transform()
    emphasize()
  }
  function zoom(factor, ox = pan.clientWidth / 2, oy = pan.clientHeight / 2) {
    const next = clamp(z * factor, base * 0.5, Math.max(base * 4, 2))
    x = ox - ((ox - x) * next) / z
    y = oy - ((oy - y) * next) / z
    z = next
    transform()
  }
  function expand(toggle) {
    const tool = root.querySelector('[data-zoom="expand"]')
    root.classList.toggle('atlasLarge', toggle)
    tool.title = toggle ? '收起图谱' : '展开图谱'
    tool.setAttribute('aria-label', tool.title)
    tool.innerHTML = glyph(toggle ? Minimize2 : Maximize2)
    fit(true)
  }
  const observer = new ResizeObserver(() => fit())
  observer.observe(pan)
  fit(true)
  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-zoom]')?.dataset.zoom
    if (!action) return
    if (action === 'fit') fit(true)
    if (action === 'in' || action === 'out') zoom(action === 'in' ? 1.25 : 0.8)
    if (action === 'expand') expand(!root.classList.contains('atlasLarge'))
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('atlasLarge')) expand(false)
  })
  pan.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const box = pan.getBoundingClientRect()
      zoom(Math.exp(-event.deltaY * 0.006), event.clientX - box.left, event.clientY - box.top)
    },
    { passive: false },
  )
  pan.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || down) return
    const button = event.target.closest('[data-node]')
    const n = button ? index.get(button.dataset.node) : null
    suppress = false
    down = { px: event.clientX, py: event.clientY, x: n ? n.x : x, y: n ? n.y : y, n, id: event.pointerId }
  })
  pan.addEventListener('pointermove', (event) => {
    if (!down || down.id !== event.pointerId) return
    const dx = event.clientX - down.px,
      dy = event.clientY - down.py
    if (!suppress && Math.hypot(dx, dy) < 5) return
    if (!suppress) {
      pan.setPointerCapture(down.id)
      suppress = true
      pan.classList.add('dragging')
    }
    if (down.n) {
      down.n.x = down.x + dx / z
      down.n.y = down.y + dy / z
      paint()
    } else {
      x = down.x + dx
      y = down.y + dy
      transform()
    }
  })
  const release = (ev) => {
    if (down?.id !== ev.pointerId) return
    down = null
    pan.classList.remove('dragging')
    emphasize()
  }
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pan.addEventListener(ev, release)
  pan.addEventListener(
    'click',
    (ev) => {
      if (suppress && ev.detail) {
        ev.preventDefault()
        ev.stopPropagation()
        suppress = false
      }
    },
    true,
  )
  for (const b of all) {
    for (const ev of ['pointerenter', 'focus']) b.addEventListener(ev, () => emphasize(b.dataset.node))
    for (const ev of ['pointerleave', 'blur'])
      b.addEventListener(ev, () => {
        if (!down) emphasize()
      })
  }
  return () => observer.disconnect()
}
