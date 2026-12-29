/**
 * Entry point.
 *
 * This file never renders content — every word on the site is already in the
 * HTML before JavaScript runs. Everything here is enhancement: theme, motion,
 * the workflow background, and the cookie choice, which shows a bar that is
 * already in the page and loads Google Analytics only once it is accepted.
 * After it, a click on WhatsApp, a call or an email is counted, for a visitor
 * who accepted only (leads.js).
 *
 * Navigation is deliberately absent: the phone tab bar and the desktop nav are
 * both plain links, and the sheet behind the last tab is a native popover, so
 * they work with scripts disabled.
 */

import {
  initReveal,
  initCounters,
  initSpine,
  initHeader,
  initTranscript,
} from './motion.js';
import {
  initConsent,
} from './consent.js';
import {
  initLeads,
} from './leads.js';
import {
  initLogos,
} from './logos.js';
import { createWorkflowBackground } from './workflow-bg.js';

/* ----------------------------------------------------------------- theme */

const KEY = 'nt-theme';
const root = document.documentElement;

/* The width phone.css is for. */
const PHONE = window.matchMedia('(max-width: 767px)');

function currentTheme() {
  // Light is the site default; dark only ever comes from the user's toggle.
  return root.dataset.theme || 'light';
}

function initTheme() {
  // The button of the header, and the switch in the sheet of a phone, which
  // ships hidden because it does nothing without this script.
  const buttons = [...document.querySelectorAll('.theme-toggle')];
  if (!buttons.length) return;

  const sync = () => {
    const isLight = currentTheme() === 'light';
    buttons.forEach((button) => {
      if (button.getAttribute('role') === 'switch') {
        button.setAttribute('aria-checked', String(!isLight));
        button.hidden = false;
        return;
      }
      button.setAttribute('aria-pressed', String(isLight));
      const icon = button.querySelector('.theme-toggle__icon');
      if (icon) icon.textContent = isLight ? '☀' : '☾';
    });
  };

  const flip = () => {
    const next = currentTheme() === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private browsing — the toggle still works for this session */
    }
    sync();
  };

  buttons.forEach((button) => button.addEventListener('click', flip));
  sync();
}

/* -------------------------------------------------------------- language */

/* The head script redirects arrivals to the stored language; this remembers
   the choice whenever the visitor uses the switch. */
function initLang() {
  document.querySelectorAll('.lang-switch').forEach((s) =>
    s.addEventListener('click', () => {
      try {
        localStorage.setItem('nt-lang', s.getAttribute('hreflang') || 'ar');
      } catch {
        /* private browsing — the link still navigates */
      }
    }),
  );
}

/* ----------------------------------------------------------------- phone */

/* What the address of a part of a page names, or null. */
function named(hash) {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

/* Brings one item of a row that scrolls sideways whole into view. Only the
   row moves: scrollIntoView moves the page as well, and under a bar that has
   stuck to the top it scrolled back until the header lay over the list. */
function slideTo(item) {
  const row = item.parentElement;
  const edge = getComputedStyle(row);
  const [around, own] = [row.getBoundingClientRect(), item.getBoundingClientRect()];
  const before = own.left - around.left - (parseFloat(edge.scrollPaddingLeft) || 0);
  const after = own.right - around.right + (parseFloat(edge.scrollPaddingRight) || 0);
  if (before < 0 || after > 0) row.scrollBy({ left: before < 0 ? before : after, behavior: 'instant' });
}

/* The sheet with every page opens, and closes on a tap outside, without a
   script (`mobileTabs` in pages.mjs). It is closed here when the page is left,
   or the back button would come back to an open one, and when the keyboard
   goes on to anything but the sheet and its button, which it would cover. */
function initSheet() {
  const sheet = document.getElementById('all-pages');
  if (!sheet?.hidePopover) return;
  const close = () => {
    if (sheet.matches(':popover-open')) sheet.hidePopover();
  };
  window.addEventListener('pagehide', close);
  document.addEventListener('focusin', ({ target }) => {
    if (!target.closest('.sheet, [popovertarget]')) close();
  });
}

/* A row that scrolls sideways brings the whole card into view with the focus,
   not only the edge of the link in it. And iOS shows what is pressed only on
   a page that listens for a touch. */
function initTouch() {
  document.addEventListener('focusin', ({ target }) => {
    if (!PHONE.matches || !target.matches(':focus-visible')) return;
    const item = target.closest(".shelf > *, #quotes .grid > *, [data-page='home'] #projects .grid > *, .filter");
    if (item) slideTo(item);
  });
  document.addEventListener('touchstart', () => {}, { passive: true });
}

/* The line under a long list shows the rest of its rows, which stand before
   the line. The focus goes to the first of them, so the keyboard and a screen
   reader go on with what was asked for, not with what follows the list. */
function initRows() {
  document.querySelectorAll('.more-rows > summary').forEach((summary) => {
    const more = summary.parentElement;
    let first = null;
    summary.addEventListener('click', () => {
      first = more.open ? null : [...more.previousElementSibling.children].find((row) => !row.getClientRects().length);
    });
    more.addEventListener('toggle', () => {
      if (!more.open || !first) return;
      first.tabIndex = -1;
      first.focus({ preventScroll: true });
    });
  });
}

/* -------------------------------------------------------------- portrait */

/* The trigger is a plain link to the image file, so it already works with
   scripts off. Here it is upgraded to open the dialog that is already in the
   HTML — nothing is rendered, only shown. */
function initPortrait() {
  const dialog = document.getElementById('portrait');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  document.querySelectorAll('.portrait-open').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      // Let modified clicks do what the visitor asked: new tab, save, etc.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      dialog.showModal();
    });
  });

  // Clicking the backdrop closes it. The dialog fills no more than its image,
  // so a click landing on the element itself but outside that box is a
  // backdrop click.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

/* --------------------------------------------------------------- filters */

/* A gallery's cards are all in the HTML; a filter only hides the ones that
   do not match. The bar ships `hidden` and appears here, because without
   this script it would be buttons that do nothing. One bar per page. */
function initFilters() {
  const bar = document.querySelector('[data-filter-bar]');
  if (!bar) return;
  const buttons = [...bar.querySelectorAll('[data-filter]')];
  const items = [...document.querySelectorAll('[data-filter-item]')];
  const scopes = [...document.querySelectorAll('[data-filter-scope]')];

  const apply = (key) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === key)));
    items.forEach((item) => {
      const groups = (item.dataset.group || '').split(' ');
      item.classList.toggle('is-filtered-out', key !== 'all' && !groups.includes(key));
    });
    scopes.forEach((scope) => {
      const visible = scope.querySelector('[data-filter-item]:not(.is-filtered-out)');
      scope.classList.toggle('is-empty', !visible);
    });
  };

  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    // On a phone the bar stays at the top of the screen while the list goes
    // by. A choice made further down shortens the list, so the page goes back
    // to where it starts instead of leaving the reader past its end.
    const sticky = getComputedStyle(bar).position === 'sticky';
    const stuck = sticky && bar.getBoundingClientRect().top <= 1;
    apply(button.dataset.filter);
    if (stuck) bar.parentElement.scrollIntoView({ block: 'start' });
    if (sticky) slideTo(button);
  });

  /* A link to a card the filter is hiding would land on nothing: the card is
     in the HTML but not laid out. Asking for a hidden card clears the filter.
     Returns whether it had to. */
  const reveal = (hash) => {
    if (!named(hash)?.classList.contains('is-filtered-out')) return false;
    apply('all');
    return true;
  };

  // A link on the page itself: the card is shown before the browser follows
  // the link, so the jump lands. Heard on the click and not only on the hash
  // changing, because the same link clicked twice changes no hash.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link) reveal(link.getAttribute('href'));
  });

  // Back and forward: the jump has already happened, and went nowhere.
  window.addEventListener('hashchange', () => {
    if (reveal(location.hash)) named(location.hash).scrollIntoView();
  });

  /* On a phone the filters are one row that goes on past the edge. Where the
     edge fell between two of them, nothing said that there were more. The room
     beside the words (`--room` in phone.css) is set to the pixel that leaves
     about three fifths of the last one in view: its word is cut, not its end. */
  let room = 14;
  const cut = () => {
    if (getComputedStyle(bar).position !== 'sticky') return;
    const around = bar.getBoundingClientRect();
    const boxes = buttons.map((b) => b.getBoundingClientRect());
    const rtl = boxes.at(-1).left < boxes[0].left;
    const starts = boxes.map((b) => (rtl ? around.right - b.right : b.left - around.left) + Math.abs(bar.scrollLeft || 0));
    /** How far the edge falls from there, were the room this wide. */
    const miss = (next) => {
      const more = 2 * (next - room);
      const seen = boxes.map((b, i) => (around.width - starts[i] - i * more) / (b.width + more)).find((share) => share < 1);
      return seen === undefined ? 0 : Math.abs(Math.max(seen, 0) - 0.6);
    };
    const best = [14, 15, 13, 16, 12, 17, 11, 18, 10, 19, 20].reduce((a, b) => (miss(b) < miss(a) ? b : a));
    room = miss(14) < 0.2 ? 14 : best;
    bar.style.setProperty('--room', `${room}px`);
  };

  bar.hidden = false;
  cut();
  document.fonts?.ready.then(cut);
  window.addEventListener('resize', cut);
}

/* ----------------------------------------------------------------- folds */

/* A link to a part of the page the reader is already on opens what is folded
   there: the logo of an employer, at the foot of the experience page, leads to
   what he did for them. A link to a whole section, or to the page itself as
   the one for the keyboard is, asks for no fold in it (`closeFolds` in
   pages.mjs keeps the same rule). The folds themselves need no script. */
function initFolds() {
  const folds = [...document.querySelectorAll('.fold')];
  if (!folds.length) return;

  const openIn = (hash) => {
    const target = named(hash);
    if (!target) return;
    const one = !target.matches('main, section');
    folds.filter((fold) => fold.contains(target) || (one && target.contains(fold))).forEach((fold) => { fold.open = true; });
  };
  window.addEventListener('hashchange', () => openIn(location.hash));
  // Heard on the click as well: the same link followed twice changes no hash.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href*="#"]');
    if (link && link.pathname === location.pathname) openIn(link.hash);
  });

  // A phone turned on its side may be a wide window, where nothing folds. The
  // stylesheet shows there what is closed (layout.css). For a browser that
  // cannot, it is opened here, and closed again once the phone stands.
  if (window.CSS?.supports?.('selector(::details-content)')) return;
  let opened = [];
  PHONE.addEventListener?.('change', () => {
    const turned = PHONE.matches ? opened : folds.filter((fold) => !fold.open);
    turned.forEach((fold) => { fold.open = !PHONE.matches; });
    opened = turned;
  });
}

/* What is closed is not printed: the folds of a phone and the answers to the
   questions open for the paper, and close again after. */
function initPrint() {
  let closed = [];
  window.addEventListener('beforeprint', () => {
    closed = [...document.querySelectorAll('main details:not([open])')];
    closed.forEach((part) => { part.open = true; });
  });
  window.addEventListener('afterprint', () => closed.forEach((part) => { part.open = false; }));
}

/* --------------------------------------------------------------- dialogs */

/* A link to a full-size image that, with scripts on, opens the dialog that is
   already in the HTML beside it. Modified clicks still open the file. */
function initDialogs() {
  document.querySelectorAll('[data-dialog-open]').forEach((trigger) => {
    const dialog = document.getElementById(trigger.dataset.dialogOpen);
    if (!dialog || typeof dialog.showModal !== 'function') return;
    trigger.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      dialog.showModal();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
}

/* -------------------------------------------------------------- diagrams */

/* Pulses run only while a diagram is on screen — dozens of animated paths
   off-screen would cost battery for nothing. */
function initDiagrams() {
  const diagrams = document.querySelectorAll('svg.wf');
  if (!diagrams.length) return;
  if (!('IntersectionObserver' in window)) {
    diagrams.forEach((d) => d.classList.add('is-live'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => entries.forEach((entry) => entry.target.classList.toggle('is-live', entry.isIntersecting)),
    { rootMargin: '80px 0px' },
  );
  diagrams.forEach((d) => io.observe(d));
}

/* ------------------------------------------------------------------ boot */

// One part that fails must not stop the others: the reveal among them is
// what shows the content that .js hides until it runs.
const run = (part) => {
  try {
    part();
  } catch (error) {
    console.error(error);
  }
};

// The cookie choice first, so an accepted tag starts as early as it can; the
// count of clicks on WhatsApp, a call or an email follows it, and sends
// nothing unless that choice was to accept.
[initConsent, initLeads, initTheme, initLang, initSheet, initTouch, initRows, initPortrait, initFilters, initFolds, initPrint, initDialogs, initDiagrams, initLogos, initHeader, initReveal, initCounters, initSpine, initTranscript].forEach(run);

// Every hero carries a variant of the workflow animation, the page's own
// metaphor in the shared visual language. One instance per canvas.
document.querySelectorAll('canvas[data-workflow]').forEach((canvas) => run(() => createWorkflowBackground(canvas)));
