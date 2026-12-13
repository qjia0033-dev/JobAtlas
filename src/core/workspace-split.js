// Resize only the existing sidebar and document panes; drafts and selected tabs stay in place.
const mounted = new WeakSet();
const HANDLE_WIDTH = 24;
const MIN_CHAT = 260;
const MIN_PREVIEW = 260;
const COLLAPSE_PREVIEW = 220;
const DESKTOP = '(min-width: 901px)';

export function mountWorkspaceSplit() {
  const layout = document.getElementById('workspaceLayout');
  if (!layout || mounted.has(layout)) return;
  const assistant = document.getElementById('assistantPanel');
  const products = document.getElementById('workspaceProducts');
  if (!assistant || !products) throw new Error('工作区分屏缺少侧栏或预览区域');
  // 导航在窄屏可能溢出 header 盒子；工作区按实际可见高度避让，不改导航。
  const header = document.querySelector('header.top');
  const workspace = layout.closest('.wrap.wb');
  if (header && workspace) {
    const measureHeader = () => {
      const top = header.getBoundingClientRect().top;
      const bottom = Math.max(...[header, ...header.querySelectorAll('.wrap, .nav, .nav-links')].map(node => node.getBoundingClientRect().bottom));
      workspace.style.setProperty('--wb-nav-h', `${Math.ceil(bottom - top)}px`);
    };
    const observer = new ResizeObserver(measureHeader);
    [header, ...header.querySelectorAll('.wrap, .nav, .nav-links')].forEach(node => observer.observe(node));
    window.addEventListener('resize', measureHeader);
    measureHeader();
  }
  const media = window.matchMedia(DESKTOP);
  const handle = document.createElement('div');
  handle.className = 'ws-split-handle';
  handle.tabIndex = 0;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-label', '调整侧栏与预览宽度');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-controls', 'assistantPanel workspaceProducts');
  handle.title = '拖动调整宽度，双击均分；拖动时按 Esc 恢复';
  assistant.after(handle);
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.className = 'btn btn-line btn-small ws-preview-restore';
  restore.textContent = '展开预览';
  restore.setAttribute('aria-controls', 'workspaceProducts');
  restore.hidden = true;
  assistant.querySelector('.ws-context').append(restore);
  layout.classList.add('ws-split-ready');

  let state = { ratio: null, collapsed: false };
  let reopenRatio = null;
  let drag = null;
  const available = () => Math.max(0, layout.getBoundingClientRect().width - HANDLE_WIDTH);
  const active = () => media.matches && !layout.classList.contains('assistant-closed');
  const currentWidth = () => assistant.getBoundingClientRect().width;
  function render() {
    const width = available();
    if (state.ratio !== null && width > 0) {
      const chat = Math.min(width - Math.min(MIN_PREVIEW, width / 2), Math.max(Math.min(MIN_CHAT, width / 2), width * state.ratio));
      layout.style.setProperty('--ws-assistant-size', `${chat}px`);
    } else layout.style.removeProperty('--ws-assistant-size');
    layout.classList.toggle('ws-preview-collapsed', state.collapsed);
    restore.hidden = !state.collapsed;
    restore.setAttribute('aria-expanded', String(!state.collapsed));
    handle.setAttribute('aria-valuemin', width ? String(Math.round(Math.min(MIN_CHAT, width / 2) / width * 100)) : '0');
    handle.setAttribute('aria-valuemax', '100');
    const value = state.collapsed ? 100 : width ? Math.round(currentWidth() / width * 100) : 50;
    handle.setAttribute('aria-valuenow', String(value));
    handle.setAttribute('aria-valuetext', state.collapsed ? '预览已收起' : `侧栏 ${value}%，预览 ${100 - value}%`);
  }
  function releaseDrag(restoreStart) {
    if (!drag) return;
    const previous = drag;
    drag = null;
    if (restoreStart) { state = previous.start; reopenRatio = previous.reopenRatio; }
    previous.overlay.remove();
    document.documentElement.classList.remove('ws-split-dragging');
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', finish, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', escape, true);
    window.removeEventListener('blur', cancel);
    if (handle.hasPointerCapture(previous.pointerId)) handle.releasePointerCapture(previous.pointerId);
    render();
  }
  function move(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const width = available();
    if (!width) return;
    const wanted = drag.startWidth + event.clientX - drag.startX;
    if (width - wanted <= COLLAPSE_PREVIEW) {
      state = { ratio: drag.start.ratio, collapsed: true };
      reopenRatio = drag.start.collapsed ? drag.reopenRatio : drag.start.ratio;
    } else {
      // Explicit pane minimums; no inertia or spring animation during a resize.
      state = { ratio: Math.max(MIN_CHAT, Math.min(width - MIN_PREVIEW, wanted)) / width, collapsed: false };
    }
    render();
  }
  function finish(event) { if (drag && event.pointerId === drag.pointerId) releaseDrag(false); }
  function cancel() { releaseDrag(true); }
  function escape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    releaseDrag(true);
    handle.focus({ preventScroll: true });
  }
  function equal() {
    if (!active()) return;
    releaseDrag(false);
    state = { ratio: .5, collapsed: false };
    render();
  }
  handle.addEventListener('pointerdown', event => {
    if (!active() || event.button !== 0 || event.isPrimary === false || drag) return;
    event.preventDefault();
    const overlay = document.createElement('div');
    overlay.className = 'ws-split-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.append(overlay);
    drag = { pointerId: event.pointerId, startX:event.clientX, startWidth:currentWidth(), start: { ...state }, reopenRatio, overlay };
    document.documentElement.classList.add('ws-split-dragging');
    handle.setPointerCapture(event.pointerId);
    window.addEventListener('pointermove', move, { capture: true, passive: false });
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', cancel);
    handle.focus({ preventScroll: true });
  });
  handle.addEventListener('lostpointercapture', cancel);
  handle.addEventListener('dblclick', equal);
  handle.addEventListener('keydown', event => {
    if (!active() || !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Enter') { equal(); return; }
    const width = available();
    if (!width) return;
    const step = event.shiftKey ? 64 : 16;
    const requested = event.key === 'Home' ? MIN_CHAT : event.key === 'End' ? width - MIN_PREVIEW : currentWidth() + (event.key === 'ArrowLeft' ? -step : step);
    state = { ratio: Math.min(width - MIN_PREVIEW, Math.max(MIN_CHAT, requested)) / width, collapsed: false };
    render();
  });
  function revealPreview() {
    if (!state.collapsed) return;
    state = { ratio: reopenRatio, collapsed: false };
    render();
  }
  restore.addEventListener('click', () => {
    revealPreview();
    handle.focus({ preventScroll: true });
  });
  media.addEventListener('change', () => { cancel(); render(); });
  window.addEventListener('pagehide', cancel);
  const resize = new ResizeObserver(() => { if (drag && !active()) cancel(); render(); });
  resize.observe(layout);
  render();
  mounted.add(layout);
  return { revealPreview };
}
