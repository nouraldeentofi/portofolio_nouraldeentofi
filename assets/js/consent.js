/**
 * The cookie choice, and Google Analytics only after the visitor accepts.
 *
 * No page names a Google script. The bar, its sentence, the link to the
 * privacy page and both buttons are already in the HTML of every page, with
 * `hidden`, and the id of the Google tag rides on the bar as `data-tag`
 * (`consentBar` in scripts/lib/blocks.mjs). This module only:
 *
 *   - shows the bar while no choice is stored,
 *   - keeps the choice in localStorage under `CONSENT_KEY`,
 *   - loads the tag on a page whose stored choice is "accepted", and on the
 *     page where the visitor accepts,
 *   - lets the footer's control reopen the bar to change the choice.
 *
 * Declining stores the choice and loads nothing. A visitor who accepted and
 * then declines keeps the tag on the page already loaded (a script cannot be
 * taken back), and no page after it loads the tag again. Cookies Google has
 * already set are not touched: the privacy page says they can be cleared in
 * the browser.
 *
 * With scripts off there is no bar and no analytics.
 *
 * `analyticsOn` tells the rest of the site whether this page may report an
 * event: leads.js asks it before it counts a click on a way to reach him.
 *
 * The decisions are plain functions of their input (`choiceOf`, `decide`,
 * `tagSource`). `loadTag` and `initConsent` touch a page only through the
 * document and the window they are handed, so a test hands them stand-ins.
 */

/** Where the choice is kept, in localStorage. */
export const CONSENT_KEY = 'nt-analytics-consent';

/** The two answers. Nothing else stored under the key counts as a choice. */
export const ACCEPTED = 'accepted';
export const DECLINED = 'declined';

/** A Google tag id as Analytics gives it: a GTM- container or a G- stream. */
const TAG_ID = /^(G|GTM)-[A-Z0-9]{4,}$/;

/** A stored value as a choice: "accepted", "declined", or null for none. */
export const choiceOf = (value) => (value === ACCEPTED || value === DECLINED ? value : null);

/**
 * What a page does with what is stored: ask while there is no choice, and
 * load the tag only for "accepted", and only a tag that is really an id.
 */
export function decide(stored, id) {
  const choice = choiceOf(stored);
  return { ask: choice === null, load: choice === ACCEPTED && TAG_ID.test(id ?? '') };
}

/**
 * The address of the Google script for an id. Analytics hands out one of
 * two: a GTM- tag is a container, a bare G- id is a stream loaded by gtag.js.
 */
export const tagSource = (id) =>
  id.startsWith('GTM-') ? `https://www.googletagmanager.com/gtm.js?id=${id}` : `https://www.googletagmanager.com/gtag/js?id=${id}`;

/* The windows the tag was loaded into, so a second "accept" loads nothing more. */
const started = new WeakSet();

/* The choice that holds on each page now: what was stored when it opened, then
   each answer given in the bar. Kept here too, because storage may refuse. */
const choices = new WeakMap();

/**
 * Whether this page may send an event to Analytics: only while the tag is on
 * it because the visitor accepted, and only while that is still the answer.
 * A visitor who accepted and then declines keeps the loaded tag (a script
 * cannot be taken back), and from then on nothing more is sent from the page.
 * Nothing here loads anything: a page without the tag stays without it.
 */
export const analyticsOn = (win) => started.has(win) && choices.get(win) === ACCEPTED && typeof win.gtag === 'function';

/**
 * Loads the tag into the page, once, with the start Google gives for its
 * kind: a container is told when the page started, a G- stream is named.
 * Returns whether it loaded it now.
 *
 * Both kinds get the standard `gtag`, which pushes its arguments onto the
 * data layer as they are: it is how the page reports an event (leads.js).
 */
export function loadTag(doc, win, id) {
  if (!TAG_ID.test(id ?? '') || started.has(win)) return false;
  started.add(win);

  const layer = (win.dataLayer = win.dataLayer || []);
  // gtag.js and the Google tag in a container read the arguments object itself, so it is pushed as it is.
  win.gtag =
    win.gtag ||
    function gtag() {
      layer.push(arguments);
    };
  if (id.startsWith('GTM-')) {
    layer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  } else {
    win.gtag('js', new Date());
    win.gtag('config', id);
  }

  const script = doc.createElement('script');
  script.async = true;
  script.src = tagSource(id);
  doc.head.appendChild(script);
  return true;
}

/* localStorage can be missing or refuse (private browsing, storage turned
   off). Then nothing is stored: the bar asks again on the next page, and the
   choice made holds for the page it was made on. */
function readStored(win) {
  try {
    return win.localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

function store(win, choice) {
  try {
    win.localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    /* the choice still holds for this page */
  }
}

/**
 * Wires the bar on a page. Nothing happens on a page without one.
 *
 * While the bar is shown, the page gains room at its foot as tall as the bar
 * (`--consent-space`, read by the stylesheets), so the bar never covers the
 * last lines of the page or a link that has focus. The bar holds no focus:
 * after a choice it hides, and if the footer's control had opened it, focus
 * goes back to that control.
 */
export function initConsent(doc = document, win = window) {
  const bar = doc.getElementById('consent');
  if (!bar) return;
  const id = bar.dataset.tag;
  const root = doc.documentElement;
  let opener = null;

  const room = () => root.style.setProperty('--consent-space', `${bar.offsetHeight}px`);
  const show = () => {
    bar.hidden = false;
    room();
  };
  const hide = () => {
    bar.hidden = true;
    root.style.removeProperty('--consent-space');
  };

  const stored = readStored(win);
  choices.set(win, choiceOf(stored));
  const first = decide(stored, id);
  if (first.load) loadTag(doc, win, id);
  if (first.ask) show();

  bar.querySelectorAll('[data-consent-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      const choice = choiceOf(button.dataset.consentChoice);
      if (!choice) return;
      choices.set(win, choice);
      store(win, choice);
      hide();
      if (decide(choice, id).load) loadTag(doc, win, id);
      if (opener) {
        opener.focus();
        opener = null;
      }
    });
  });

  // The control in the footer ships hidden: without this script it would do nothing.
  doc.querySelectorAll('[data-consent-settings]').forEach((item) => {
    item.hidden = false;
  });
  doc.querySelectorAll('[data-consent-open]').forEach((control) => {
    control.addEventListener('click', () => {
      opener = control;
      show();
      bar.focus();
    });
  });

  // The bar's height moves when the window does and its sentence wraps anew.
  if (typeof win.ResizeObserver === 'function') {
    new win.ResizeObserver(() => {
      if (!bar.hidden) room();
    }).observe(bar);
  }
}
