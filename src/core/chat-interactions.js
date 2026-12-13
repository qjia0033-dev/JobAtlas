const inputGuards = new WeakMap();
const scrollControllers = new WeakMap();
const COMPOSITION_SETTLE_MS = 500;
const BOTTOM_DISTANCE_PX = 80;

// 首页和两种聊天共用；同一个表单只注册一次，避免一次 Enter 发送两遍。
export function guardChatInput(form, input) {
  if (inputGuards.has(form)) return inputGuards.get(form);
  let composing = false, compositionEndedAt = -Infinity;
  const settling = () => composing || performance.now() - compositionEndedAt < COMPOSITION_SETTLE_MS;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; compositionEndedAt = performance.now(); });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.keyCode !== 229) return;
    // 输入法仍需收到候选词确认键，这里只停止应用层发送。
    if (composing || event.isComposing || event.keyCode === 229) return;
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    if (settling()) { event.preventDefault(); return; }
    event.preventDefault();
    form.requestSubmit();
  });
  form.addEventListener('submit', (event) => {
    // 用户明确点击/按下发送按钮可以立即继续；没有 submitter 的隐式提交需等输入法稳定。
    if (!event.submitter && settling()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  const guard = { settling };
  inputGuards.set(form, guard);
  return guard;
}

// 推荐与岗位对话共用同一视口。重绘期间保存位置，只有原本在底部时继续跟随。
export function chatScroll(viewport) {
  if (scrollControllers.has(viewport)) return scrollControllers.get(viewport);
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.id = 'assistantJumpLatest';
  jump.className = 'ws-jump-latest';
  jump.textContent = '跳至最新';
  jump.setAttribute('aria-controls', viewport.id);
  jump.hidden = true;
  viewport.after(jump);
  if (!viewport.hasAttribute('tabindex')) viewport.tabIndex = -1;
  let following = true, rendering = false, top = 0, frame = null, userScrolled = false, touchY = null;
  const nearBottom = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= BOTTOM_DISTANCE_PX;
  const updateButton = () => { jump.hidden = following || nearBottom(); };
  const latest = () => {
    const returnToConversation = document.activeElement === jump;
    following = true;
    viewport.scrollTop = viewport.scrollHeight;
    updateButton();
    if (returnToConversation) viewport.focus({ preventScroll: true });
  };
  viewport.addEventListener('scroll', () => {
    if (rendering) { if (userScrolled) top = viewport.scrollTop; return; }
    following = nearBottom();
    userScrolled = false;
    updateButton();
  }, { passive: true });
  const stopFollowing = () => { following = false; userScrolled = true; top = viewport.scrollTop; };
  viewport.addEventListener('wheel', (event) => {
    if (event.deltaY < 0) stopFollowing();
  }, { passive: true });
  viewport.addEventListener('touchstart', (event) => { touchY = event.touches[0]?.clientY ?? null; }, { passive: true });
  viewport.addEventListener('touchmove', (event) => {
    const nextY = event.touches[0]?.clientY;
    if (touchY !== null && nextY > touchY) stopFollowing();
    touchY = nextY ?? null;
  }, { passive: true });
  viewport.addEventListener('touchend', () => { touchY = null; }, { passive: true });
  viewport.addEventListener('touchcancel', () => { touchY = null; }, { passive: true });
  jump.addEventListener('click', latest);
  const controller = {
    beforeRender() {
      if (!rendering) top = viewport.scrollTop;
      rendering = true;
    },
    afterRender() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!following && userScrolled) top = viewport.scrollTop;
        viewport.scrollTop = following ? viewport.scrollHeight : top;
        rendering = false;
        userScrolled = false;
        updateButton();
      });
    },
    reset() { following = true; },
  };
  scrollControllers.set(viewport, controller);
  return controller;
}
