// The small "Add to list" notice shown after following someone from a place
// where X offers no "⋯" menu. It lives in a shadow root so that X's styles and
// the notice's styles cannot affect each other.
(() => {
  const VISIBLE_MS = 10000;
  const MAX_NOTICES = 3;

  const CSS = `
    :host {
      position: fixed; inset: auto 0 88px 0; z-index: 2147483647;
      display: flex; flex-direction: column; align-items: center; gap: 8px;
      pointer-events: none;
    }
    .notice {
      display: flex; align-items: center; gap: 12px;
      max-width: calc(100vw - 32px); box-sizing: border-box;
      padding: 8px 8px 8px 16px; border-radius: 12px;
      background: #1d9bf0; color: #fff; pointer-events: auto;
      font: 500 14px/20px system-ui, sans-serif;
      box-shadow: 0 4px 16px rgb(0 0 0 / 30%);
    }
    .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    button {
      flex: none; border: 0; border-radius: 999px; cursor: pointer;
      font: inherit; min-height: 32px;
    }
    .add { padding: 0 14px; background: #fff; color: #0f1419; font-weight: 700; }
    .close { width: 32px; background: transparent; color: #fff; font-size: 18px; }
    .close:hover { background: rgb(255 255 255 / 20%); }
    button:focus-visible { outline: 2px solid #0f1419; outline-offset: 2px; }
  `;

  let host;
  const notices = new Map();

  function container() {
    if (!host) {
      host = document.createElement('div');
      host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = CSS;
      host.shadowRoot.append(style);
    }
    if (!host.isConnected) document.documentElement.append(host);
    return host.shadowRoot;
  }

  function make(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }

  function show(handle, texts, onAdd) {
    notices.get(handle)?.();
    if (notices.size >= MAX_NOTICES) notices.values().next().value();

    const notice = make('div', 'notice', '');
    notice.setAttribute('role', 'status');
    const add = make('button', 'add', texts.add);
    const close = make('button', 'close', '×');
    close.setAttribute('aria-label', texts.close);
    notice.append(make('span', 'text', texts.followed(handle)), add, close);

    let timer;
    const pause = () => clearTimeout(timer);
    const dismiss = () => {
      pause();
      notice.remove();
      notices.delete(handle);
    };
    const resume = () => {
      pause();
      timer = setTimeout(dismiss, VISIBLE_MS);
    };

    add.addEventListener('click', () => {
      dismiss();
      onAdd();
    });
    close.addEventListener('click', dismiss);
    notice.addEventListener('pointerenter', pause);
    notice.addEventListener('pointerleave', resume);
    notice.addEventListener('focusin', pause);
    notice.addEventListener('focusout', resume);

    container().append(notice);
    notices.set(handle, dismiss);
    resume();
  }

  globalThis.XFL_NOTICE = { show };
})();
