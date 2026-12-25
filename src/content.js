// After the user follows someone, opens X's own "Add/remove from Lists" dialog.
// Where X has no "⋯" menu for that person (suggestions, hover cards, search), it
// asks page.js to open the dialog through X's router. If that fails, it shows a
// notice that opens the profile and the dialog in a small window.
// No network requests, no storage, and it never clicks anything inside the
// dialog. The user picks the list.
(() => {
  const L = globalThis.XFL_LABELS;
  const N = globalThis.XFL_NOTICE;
  const POLL_MS = 80;
  const FOLLOW_TIMEOUT_MS = 8000;
  const MENU_TIMEOUT_MS = 2500;
  const MENU_ATTEMPTS = 4;
  const DIALOG_PATH = '/i/lists/add_member';
  const DIALOG_TIMEOUT_MS = 3000;
  const PAGE_LOAD_TIMEOUT_MS = 20000;
  // The small window is recognised by its name, so its address stays a plain profile URL.
  const POPUP_NAME = 'xfl-add-to-list-';

  // Changes on every real user click or Escape, which cancels any flow in progress.
  let currentRun = 0;

  class Stop extends Error {}

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const label = (el) => el.getAttribute('aria-label') || el.textContent;
  const buttons = (root) => [...root.querySelectorAll('button, [role="button"]')];
  const menuItems = (menu) => [...menu.querySelectorAll('[role="menuitem"]')];
  const moreButtons = (root) =>
    buttons(root).filter((b) => b.getAttribute('aria-haspopup') === 'menu' && L.isMore(label(b)));
  const inPost = (el) => el.closest('article, [role="article"]');
  const openMenu = () => document.querySelector('[role="menu"]');
  const isFollowing = (handle) =>
    buttons(document).some((b) => L.followingHandle(label(b)) === handle);
  const profileMore = () => {
    const main = document.querySelector('main');
    return main && moreButtons(main).find((b) => !inPost(b));
  };
  const pathParts = () => location.pathname.toLowerCase().split('/').filter(Boolean);

  async function waitFor(check, timeout, run) {
    const deadline = Date.now() + timeout;
    for (;;) {
      if (run !== undefined && run !== currentRun) throw new Stop('cancelled by the user');
      const result = check();
      if (result) return result;
      if (Date.now() > deadline) return null;
      await sleep(POLL_MS);
    }
  }

  // The "⋯" that shares the closest ancestor with the Follow button.
  function nearestMore(el) {
    const limit = inPost(el);
    for (let node = el.parentElement; node; node = node.parentElement) {
      const more = moreButtons(node)[0];
      if (more) return more;
      if (node === limit) return null;
    }
    return null;
  }

  // The Follow control that was clicked, if any, and whose it is.
  function findFollow(clicked) {
    const el = clicked.closest?.('button, [role="button"], [role="menuitem"]');
    const handle = el && L.followHandle(label(el));
    if (!handle) return null;
    // Handles are compared in lowercase but shown as X writes them.
    return { el, handle, shownHandle: label(el).trim().split('@').pop() };
  }

  // Works out which "⋯" belongs to a click on Follow. Nothing is returned when the
  // page has none for that person (suggestions, hover cards, search results).
  function findTarget({ el, handle }) {
    // "Follow @user" inside a post's "⋯" menu.
    if (el.getAttribute('role') === 'menuitem') {
      const menu = el.closest('[role="menu"]');
      const owner = document.getElementById(menu?.getAttribute('aria-labelledby'));
      const more = owner || moreButtons(document).find((b) => b.ariaExpanded === 'true');
      return more && { handle, more, post: true };
    }

    // Follow button inside a post.
    if (inPost(el)) {
      const more = nearestMore(el);
      return more && { handle, more, post: true };
    }

    // Follow button for the person whose profile or post is being viewed.
    const main = document.querySelector('main');
    const [owner, section] = pathParts();
    if (!main || owner !== handle) return null;
    if (section === 'status') {
      const more = moreButtons(main).find((b) => L.mentions(inPost(b)?.innerText, handle));
      return more && { handle, more, post: true };
    }
    const more = profileMore();
    return more && { handle, more, post: false };
  }

  async function openMenuFrom(more, run) {
    if (!more.isConnected) throw new Stop('the "⋯" button is gone');
    more.click();
    const menu = await waitFor(
      () => {
        const candidate = openMenu();
        return candidate && menuItems(candidate).length ? candidate : null;
      },
      MENU_TIMEOUT_MS,
      run,
    );
    if (!menu) throw new Stop('the "⋯" menu did not open');
    return menu;
  }

  async function closeMenu(more, run) {
    if (openMenu()) more.click();
    await waitFor(() => !openMenu(), MENU_TIMEOUT_MS, run);
  }

  async function openListDialog({ handle, more, post }, run) {
    if (post) {
      // Let X close the menu the user followed from, if there was one.
      await waitFor(() => !openMenu(), MENU_TIMEOUT_MS, run);
      await sleep(300);
    } else {
      const following = await waitFor(
        () => isFollowing(handle),
        FOLLOW_TIMEOUT_MS,
        run,
      );
      if (!following) throw new Stop('the button never changed to "Following"');
    }

    for (let attempt = 1; attempt <= MENU_ATTEMPTS; attempt++) {
      if (run !== currentRun) throw new Stop('cancelled by the user');
      const menu = await openMenuFrom(more, run);
      const items = menuItems(menu);

      if (!items.some((i) => L.mentions(label(i), handle))) {
        await closeMenu(more, run);
        throw new Stop('the menu belongs to another account');
      }
      // Posts have no "Following" button, but their menu offers "Unfollow @user".
      const confirmed = !post || items.some((i) => L.followingHandle(label(i)) === handle);
      if (confirmed) {
        const addToList = items.find((i) => L.isAddToList(label(i)));
        if (addToList) {
          addToList.click();
          return;
        }
        await closeMenu(more, run);
        throw new Stop('the menu has no "Add/remove from Lists" option');
      }
      await closeMenu(more, run);
      await sleep(400 * attempt);
    }
    throw new Stop('the follow could not be confirmed');
  }

  function openProfileWindow(handle) {
    const width = 640;
    const height = 760;
    const left = Math.round(window.screenX + (window.outerWidth - width) / 2);
    const top = Math.round(window.screenY + (window.outerHeight - height) / 2);
    window.open(
      `https://x.com/${handle}`,
      POPUP_NAME + handle,
      `popup,width=${width},height=${height},left=${left},top=${top}`,
    );
  }

  // The account id, read by page.js at click time, before X redraws the button.
  function askUserId({ el, handle }) {
    let id = null;
    const receive = (event) => {
      id = event.detail;
    };
    document.addEventListener('xfl:user', receive);
    el.dispatchEvent(new CustomEvent('xfl:find-user', { bubbles: true, detail: handle }));
    document.removeEventListener('xfl:user', receive);
    return id;
  }

  async function openDialogHere(id) {
    document.dispatchEvent(new CustomEvent('xfl:open-dialog', { detail: id }));
    return waitFor(
      () => location.pathname === DIALOG_PATH && document.querySelector('[role="dialog"]'),
      DIALOG_TIMEOUT_MS,
    );
  }

  // For places without a "⋯" menu. If the user has clicked something else in the
  // meantime, the notice is shown so that the dialog does not interrupt them.
  async function openListAnywhere(follow, run) {
    const { el, handle, shownHandle } = follow;
    const id = askUserId(follow);
    const following = await waitFor(
      () => L.followingHandle(label(el)) === handle || isFollowing(handle),
      FOLLOW_TIMEOUT_MS,
    );
    if (!following) throw new Stop('the button never changed to "Following"');
    if (id && run === currentRun && (await openDialogHere(id))) return;
    N.show(shownHandle, L.notice(document.documentElement.lang), () => openProfileWindow(handle));
  }

  // Runs in the small window: the user already asked for the dialog in the notice.
  async function continueInWindow() {
    if (!window.name.startsWith(POPUP_NAME)) return;
    const handle = window.name.slice(POPUP_NAME.length);
    window.name = ''; // Reloading or browsing on must not open the dialog again.
    if (pathParts()[0] !== handle) return;
    const run = ++currentRun;
    const more = await waitFor(
      () => isFollowing(handle) && profileMore(),
      PAGE_LOAD_TIMEOUT_MS,
      run,
    );
    if (!more) throw new Stop('the profile did not load');
    await openListDialog({ handle, more, post: false }, run);
  }

  function report(error) {
    if (error instanceof Stop) console.debug(`[Add to List Shortcut] Stopped: ${error.message}.`);
    else console.error('[Add to List Shortcut]', error);
  }

  // Capture phase: read the page before X reacts to the click.
  document.addEventListener(
    'click',
    (event) => {
      // Clicks made by scripts, this one included, are not trusted.
      if (!event.isTrusted) return;
      const run = ++currentRun;
      const follow = findFollow(event.target);
      if (!follow) return;
      const target = findTarget(follow);
      (target ? openListDialog(target, run) : openListAnywhere(follow, run)).catch(report);
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.isTrusted && event.key === 'Escape') currentRun++;
    },
    true,
  );

  continueInWindow().catch(report);
})();
