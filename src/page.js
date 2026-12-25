// Runs in X's own JavaScript context (world: MAIN), which is needed for two things:
//   1. Reading the id of the account a Follow button belongs to, which X already
//      keeps in memory next to the button.
//   2. Asking X's router to show its list dialog over the current page.
// It makes no requests of its own. These are X internals and may change at any
// time, so every failure is silent: content.js then falls back to the notice.
(() => {
  const DIALOG_PATH = '/i/lists/add_member';
  const MAX_DEPTH = 25;

  function* fibersAbove(el) {
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let fiber = el[key]; fiber; fiber = fiber.return) yield fiber;
  }

  const handleOf = (el) =>
    el.getAttribute('aria-label')?.match(/@([A-Za-z0-9_]+)$/)?.[1].toLowerCase();

  function findUserId(button, handle) {
    let depth = 0;
    let outermost = button;
    for (const fiber of fibersAbove(button)) {
      if (depth++ > MAX_DEPTH) return null;
      if (fiber.stateNode instanceof Element) outermost = fiber.stateNode;

      const user = fiber.memoizedProps?.user;
      if (!/^\d+$/.test(user?.rest_id ?? '')) continue;

      // Better no id than someone else's: check the name when X includes it, and
      // that this part of the page does not also hold another person's button.
      const name = user.core?.screen_name;
      if (name && name.toLowerCase() !== handle) return null;
      const others = [...outermost.querySelectorAll('button[aria-label]')]
        .map(handleOf)
        .some((h) => h && h !== handle);
      return others ? null : user.rest_id;
    }
    return null;
  }

  function findRouter() {
    const link = document.querySelector('a[href]');
    if (!link) return null;
    for (const fiber of fibersAbove(link)) {
      const router = fiber.memoizedProps?.router;
      if (typeof router?.navigate === 'function') return router;
    }
    return null;
  }

  // content.js asks with one event and gets the answer in another, synchronously.
  document.addEventListener('xfl:find-user', (event) => {
    try {
      const id = findUserId(event.target, event.detail);
      if (id) document.dispatchEvent(new CustomEvent('xfl:user', { detail: id }));
    } catch {}
  });

  document.addEventListener('xfl:open-dialog', (event) => {
    if (!/^\d+$/.test(event.detail)) return;
    try {
      const done = findRouter()?.navigate({
        to: DIALOG_PATH,
        search: { user_id: event.detail },
        resetScroll: false,
      });
      done?.catch?.(() => {});
    } catch {}
  });
})();
