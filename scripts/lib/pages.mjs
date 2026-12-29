/**
 * Page templates.
 *
 * Each function returns a complete HTML document. Everything a reader or a
 * crawler needs is inlined here at build time — no runtime rendering.
 */

import { escapeHtml, extAttrs, newTabHint } from './render.mjs';
import * as B from './blocks.mjs';
import * as ld from './jsonld.mjs';
import { PAGES, LANGS, pagePath } from './sitemap.mjs';
import { whatsappFirst } from './contact.mjs';
import { icon } from './icons.mjs';
import {
  ENGINE_ANCHOR,
  detailPages,
  detailName,
  detailTitle,
  detailDescription,
  detailImage,
  detailIndexable,
  engineOf,
  productStatus,
  servicePages,
  serviceDemo,
  serviceTitle,
  serviceDescription,
} from './details.mjs';

const e = escapeHtml;
const PAGE_KEY = { '': 'home', about: 'about', work: 'work', projects: 'projects', showcase: 'showcase', automation: 'automation', chat: 'chat', contact: 'contact', privacy: 'privacy' };

/* What the stylesheets call a page (`data-page` on the body): its own name,
   or the kind of thing a page one level down is about. */
const DETAIL_KIND = { projects: 'project', automation: 'system', showcase: 'site', services: 'service' };
const nameOf = (page, lost = false) => {
  const [list, id] = page.split('/');
  return lost ? 'not-found' : id ? DETAIL_KIND[list] : PAGE_KEY[page];
};

/* Which whole-page background each page runs — one visual family, one
   metaphor per page. */
/* The 'For AI assistants' block on the contact page is hidden for now.
   Everything it advertised still exists and works — llms.txt, robots.txt,
   /api/*.json and the MCP server are untouched; only the visible section
   is suppressed. Flip to true to bring it back. */
const SHOW_MCP_SECTION = false;

const PAGE_VARIANT = { '': 'graph', about: 'orbit', work: 'flow', projects: 'grid', showcase: 'grid', automation: 'branch', chat: 'drift', contact: 'signal' };

/* The galleries' stylesheet, only where a gallery is on the page. */
const GALLERY_PAGES = new Set(['', 'projects', 'showcase', 'automation']);

/**
 * A link to another page *in the same language*, from the site root.
 *
 * Root-relative so it also works from the 404 page, which is served at
 * whatever address was not found. See `pagePath` for why there is no `.html`.
 */
const rel = pagePath;

/**
 * His name in the other script: Latin on the Arabic pages, Arabic on the
 * English ones.
 *
 * Each language used to show only its own spelling, so someone who searched
 * the Latin name and landed on the Arabic home page found no trace of what
 * they typed. `lang` and `dir` travel with the text, so a screen reader
 * pronounces it and the browser lays it out as the script it is.
 */
function otherName(db, lang) {
  const other = lang === 'ar' ? 'en' : 'ar';
  return { text: db.profile.name[other], lang: other, dir: other === 'ar' ? 'rtl' : 'ltr' };
}

/**
 * The address of a file, from the site root.
 *
 * Never relative to the page: a page one level down (`/en/projects/<id>`),
 * and the 404 page, which is served at whatever address was not found, would
 * each resolve a relative address somewhere else.
 */
const asset = (path) => `/${path}`;

/**
 * The same path, fingerprinted when the loader fingerprints it.
 *
 * Only stylesheets, scripts and the CV carry a hash: the browser caches them
 * hard. A picture keeps its bare address, so it is the same one in the page,
 * in `og:image` and in the structured data. `llms.txt` and the JSON API keep
 * clean URLs on purpose too: those are addresses other people quote, and a
 * hash in them would rot the moment we rebuild.
 * See `VERSIONED_ASSETS` in load.mjs for why the query string is there.
 */
const assetV = B.assetUrl;

/**
 * The portrait, as a plain link to the full-size file.
 *
 * With scripts off it simply opens the image — which is why it is an anchor
 * and not a button. `main.js` upgrades the same anchor into the dialog at the
 * foot of the page. Nothing here depends on JavaScript to be reachable.
 */
function portraitTrigger(db, lang, cls) {
  const c = db.copy[lang];
  const name = e(db.profile.name[lang]);
  return `<a class="${cls} portrait-open" href="${asset(db.profile.image)}" aria-label="${e(c.ui.viewPortrait)}">
          <img src="${asset('assets/img/nour-96.png')}" alt="${name}" width="36" height="36" decoding="async">
        </a>`;
}

/**
 * Marks where the reader is in a navigation. On the page itself that is
 * `aria-current="page"`. On a page one level down, the link to its list page
 * is marked as the current section instead: it is where the reader is, but
 * it is not the page they are on, and the link still leads somewhere.
 */
const currentMark = (item, page, section) =>
  item === page ? ' aria-current="page"' : item === section ? ' aria-current="true"' : '';

/**
 * `here` is where the reader is, as `{ page, section }`, for the mark in the
 * navigation. It is empty on the 404 page: that page is laid out as the home
 * page is, but the reader is not on the home page, so no link says so.
 */
function header(db, page, lang, here = { page, section: page }) {
  const c = db.copy[lang];

  const nav = PAGES.map((p) => {
    return `          <a href="${rel(p, lang)}"${currentMark(p, here.page, here.section)}>${e(c.nav[PAGE_KEY[p]])}</a>`;
  }).join('\n');

  // The language switch points at the same page in the other tree.
  const otherHref = pagePath(page, lang === 'ar' ? 'en' : 'ar');

  return `  <header class="site-header">
    <div class="container site-header__inner">
      <div class="brand">
        ${portraitTrigger(db, lang, 'brand__mark')}
        <a class="brand__name" href="${rel('', lang)}">${e(db.profile.name[lang])}</a>
      </div>
      <nav class="site-nav" aria-label="${e(c.ui.navMain)}">
${nav}
      </nav>
      <div class="header__tools">
        ${B.whatsappIcon(db, lang)}
        <a class="lang-switch" href="${otherHref}" lang="${lang === 'en' ? 'ar' : 'en'}" hreflang="${lang === 'en' ? 'ar' : 'en'}">${e(c.meta.langLabel)}</a>
        <button class="theme-toggle" type="button" aria-label="${e(c.ui.toggleTheme)}" aria-pressed="false"><span class="theme-toggle__icon" aria-hidden="true">☀</span></button>
      </div>
    </div>
  </header>`;
}

/**
 * The year comes from the build's own date (`db.build.modified`, see
 * scripts/build.mjs), not from the clock, so the same data always gives the
 * same page. Rendered without a build date, the line simply has no year.
 *
 * It opens with the logos of who he has worked with (`logoStrip` in
 * blocks.mjs), on every page, under the words the home page says it in: a
 * line of the footer here, not a heading of the page.
 *
 * The last two links are the privacy page, which is in no navigation and is
 * reached from here on every page, and the control that reopens the cookie
 * bar (`consentSettings` in blocks.mjs). `here` marks the privacy link on
 * the privacy page itself, and nothing on the 404.
 */
function footer(db, lang, here = {}) {
  const c = db.copy[lang];
  const year = db.build?.modified?.slice(0, 4);
  const alt = otherName(db, lang);
  const settings = B.consentSettings(db, lang);

  return `  <footer class="site-footer">
    <div class="container site-footer__label"><p>${e(c.home.workedWithTitle)}</p>${B.logosPause(db, lang)}</div>
${B.logoStrip(db, lang, { names: false })}
    <div class="container site-footer__inner">
      <div>
        <p class="footer__built">${e(c.footer.tagline)}</p>
        <p>© ${year ? `${year} ` : ''}${e(db.profile.name[lang])} · <span lang="${alt.lang}" dir="${alt.dir}">${e(alt.text)}</span><span class="footer__built"> · ${e(c.footer.builtWith)}</span></p>
      </div>
      <ul class="footer__links">
        <li><a href="${asset('llms.txt')}" target="_blank" rel="noopener">llms.txt${newTabHint(c.ui.opensInNewTab)}</a></li>
        <li><a href="${asset('api/resume.json')}" target="_blank" rel="noopener">resume.json${newTabHint(c.ui.opensInNewTab)}</a></li>
        <li><a href="mailto:${e(db.profile.email)}">${e(c.ui.emailMe)}</a></li>
        <li><a href="${rel('privacy', lang)}"${here.page === 'privacy' ? ' aria-current="page"' : ''}>${e(c.nav.privacy)}</a></li>${settings ? `\n        ${settings}` : ''}
      </ul>
    </div>
  </footer>`;
}

/* The four pages a phone keeps in reach: the home page and the three that
   show the work. The others stand one tap further, in the sheet. */
const TABS = ['', 'showcase', 'automation', 'projects'];

/**
 * The phone navigation, the only one below 768px, in two parts.
 *
 * Four tabs and "More". Five places, because eight left no room for a word
 * that can be read or for an icon that says something. More opens a sheet
 * that lists every page of `PAGES`, the four tabs among them, so a page added
 * to the site is in it with no other change: a bar with a list of its own is
 * how About, Work and Chat once came to be unreachable on a phone. Under the
 * pages stand the three ways to reach him, in the order the page's language
 * gives them everywhere else, and his CV, which an employer who came from
 * LinkedIn looks for. The title says "main pages": the service pages are
 * reached from the pages that sell the work.
 *
 * The sheet is a native `popover`: the browser opens it, closes it on a tap
 * outside or on Escape, and hands the focus back, with no script. A browser
 * without popovers shows the sheet over the tab bar, where every page of it
 * can still be reached.
 * On a page that has no tab of its own, More is the tab that is marked.
 *
 * The language stands in the header too. The dark mode switch needs a script,
 * so it ships hidden, as the filters do, and main.js shows it.
 *
 * The two navigation landmarks of a page are told apart by their labels
 * (`ui.navMain` in the header, `ui.navTabs` here): both used to carry the
 * word of the Home link, which named neither.
 */
function mobileTabs(db, lang, here) {
  const c = db.copy[lang];
  const { email, phone } = db.profile;
  const other = lang === 'ar' ? 'en' : 'ar';
  const inSheet = PAGES.includes(here.section) && !TABS.includes(here.section);
  const chat = B.whatsappHref(db, lang);
  const reach = {
    whatsapp: `<a href="${e(chat)}"${extAttrs(chat)}>${icon('whatsapp')}<span>${e(c.contact.whatsappLabel)}</span>${newTabHint(c.ui.opensInNewTab)}</a>`,
    email: `<a href="mailto:${e(email)}">${icon('email')}<span>${e(c.contact.emailLabel)}</span></a>`,
    phone: `<a href="tel:${e(phone)}">${icon('phone')}<span>${e(c.contact.phoneLabel)}</span></a>`,
  };

  return `  <nav class="mobile-tabs" aria-label="${e(c.ui.navTabs)}">
${TABS.map((t) => `    <a class="tab" href="${rel(t, lang)}"${currentMark(t, here.page, here.section)}>${icon(PAGE_KEY[t])}<span>${e(c.nav[PAGE_KEY[t]])}</span></a>`).join('\n')}
    <button class="tab${inSheet ? ' is-here' : ''}" type="button" popovertarget="all-pages">${icon('more')}<span>${e(c.ui.more)}</span></button>
    <div class="sheet" id="all-pages" popover>
      <div class="sheet__head">
        <p class="sheet__title" id="all-pages-title">${e(c.ui.mainPages)}</p>
        <button class="sheet__close" type="button" popovertarget="all-pages" popovertargetaction="hide" aria-label="${e(c.ui.closeMenu)}">${icon('close')}</button>
      </div>
      <ul class="sheet__pages" aria-labelledby="all-pages-title">
${PAGES.map((p) => `        <li><a href="${rel(p, lang)}"${currentMark(p, here.page, here.section)}>${icon(PAGE_KEY[p])}<span>${e(c.nav[PAGE_KEY[p]])}</span></a></li>`).join('\n')}
      </ul>
      <ul class="sheet__reach">
${(whatsappFirst(lang) ? ['whatsapp', 'email', 'phone'] : ['email', 'whatsapp', 'phone']).map((way) => `        <li>${reach[way]}</li>`).join('\n')}
      </ul>
      <div class="sheet__rows">
        <a class="sheet__row" href="${e(assetV(db, db.profile.cv[0].file))}" download>${icon('cv')}<span>${e(c.ui.downloadCv)}</span></a>
        <a class="sheet__row lang-switch" href="${pagePath(here.page ?? '', other)}" lang="${other}" hreflang="${other}">${icon('language')}<span>${e(c.meta.langLabel)}</span></a>
        <button class="sheet__row theme-toggle" type="button" role="switch" aria-checked="false" hidden>${icon('dark')}<span>${e(c.ui.darkMode)}</span><i class="switch" aria-hidden="true"></i></button>
      </div>
    </div>
  </nav>`;
}

/**
 * The full-size portrait.
 *
 * Written into the HTML rather than assembled by script, so the image is in
 * the document for a crawler whether or not the dialog ever opens. `<dialog>`
 * brings focus handling and Escape-to-close for free; `main.js` only calls
 * `showModal()`.
 */
function portraitDialog(db, lang) {
  const c = db.copy[lang];
  return `  <dialog class="portrait" id="portrait" aria-label="${e(db.profile.name[lang])}">
    <form method="dialog">
      <button class="portrait__close" aria-label="${e(c.ui.closePortrait)}">&times;</button>
    </form>
    <img src="${asset(db.profile.image)}" alt="${e(db.profile.name[lang])}" width="720" height="720" loading="lazy" decoding="async">
  </dialog>`;
}

/**
 * The typeface of the first screen, asked for with the stylesheets and not
 * after them: the words stood in the phone's own font first, and when the
 * site's font came a line was gone and the page jumped under the thumb.
 * Figtree is one file; of the Arabic the running text and the headings are
 * asked for, the two that decide how many lines a page has. The addresses are
 * those of fonts.css, letter for letter: another one is a second download.
 */
const FIRST_FONTS = { ar: ['ibm-plex-sans-arabic-400-arabic', 'ibm-plex-sans-arabic-700-arabic'], en: ['figtree-latin'] };
const earlyFonts = (lang) => FIRST_FONTS[lang].map((name) => `<link rel="preload" href="${asset(`assets/fonts/${name}.woff2`)}" as="font" type="font/woff2" crossorigin>`).join('\n');

/**
 * What closes the folds of a page on a phone (`fold` in blocks.mjs), or
 * nothing on a page without one.
 *
 * Inline and right after the content, so it runs before the first paint: the
 * page never moves under a reader, and the address of a part of it still
 * lands on that part. What the address asks for stays open: the fold it is in,
 * or those of the one thing it names, a job or a system. The address of a
 * whole section, or of the page, opens none. It writes no word, and without it
 * every fold is open.
 */
const closeFolds = (main) =>
  main.includes('<details class="fold')
    ? `<script>
(function(){if(typeof matchMedia!=='function'||!matchMedia('(max-width: 767px)').matches)return;
var t=null;try{t=document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch(e){}
var one=t&&!t.matches('main, section');
document.querySelectorAll('.fold').forEach(function(d){if(!(t&&(d.contains(t)||one&&t.contains(d))))d.open=false;});})();
</script>
`
    : '';

/**
 * The document around a page's content.
 *
 * `page` is the key of the page: one of `PAGES`, or `projects/<id>`,
 * `automation/<id>` and `showcase/<id>` for a detail page, and
 * `services/<id>` for a service page. Either also passes `section`,
 * the list page it belongs to, which decides the navigation mark, the
 * background and the stylesheets, and hands its own head in through
 * `opts.meta` and `opts.nodes` (see `headMeta` and `headLd` in blocks.mjs).
 *
 * The cookie bar (`consentBar` in blocks.mjs) comes straight after the skip
 * link, outside `<main>`: a keyboard or screen reader user meets it before
 * the header, while on screen it floats at the foot. It ships hidden.
 */
function shell(db, page, lang, main, opts = {}) {
  const c = db.copy[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const section = opts.section ?? page;
  const detail = section !== page;
  // The 404 is served wherever an address was not found: no link is "here".
  const here = opts.noindex ? {} : { page, section };
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
${B.headMeta(db, page, lang, opts)}
<script>
/* Set before first paint so reveals never flash, and the stored theme never
   flickers. Also tells CSS that JavaScript is available: without this class
   nothing is ever hidden. It is set only where module scripts can run, and
   taken back when main.js cannot load (its onerror) or when one of the
   site's own scripts fails as it is read or run (the listener below), so a
   reveal that will never come leaves the content shown. */
(function(){var r=document.documentElement;if(typeof HTMLScriptElement!=='undefined'&&'noModule' in HTMLScriptElement.prototype)r.classList.add('js');
if(typeof addEventListener==='function')addEventListener('error',function(e){if(((e&&e.filename)||'').indexOf('/assets/js/')!==-1)r.classList.remove('js');});
try{var t=localStorage.getItem('nt-theme');if(t==='light'||t==='dark')r.dataset.theme=t;}catch(e){}
/* honour the visitor's last language choice on every arrival. The query and
   the fragment travel with it: ids are the same in both languages, so a link
   to one item still lands on that item. */
try{var L=localStorage.getItem('nt-lang');var p=location.pathname;var q=location.search+location.hash;
var en=p==='/en'||p.slice(0,4)==='/en/';
if(L==='en'&&!en){location.replace((p==='/'?'/en/':'/en'+p)+q);}
else if(L==='ar'&&en){location.replace((p==='/en'?'/':(p.slice(3)||'/'))+q);}}catch(e){}})();
</script>
<link rel="icon" type="image/png" sizes="180x180" href="${asset('assets/img/icon-180.png')}">
<link rel="icon" type="image/png" sizes="32x32" href="${asset('assets/img/icon-32.png')}">
<link rel="apple-touch-icon" sizes="180x180" href="${asset('assets/img/icon-180.png')}">
${earlyFonts(lang)}
<link rel="stylesheet" href="${assetV(db, 'assets/css/fonts.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/tokens.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/base.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/layout.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/components.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/logos.css')}">
<link rel="stylesheet" href="${assetV(db, 'assets/css/motion.css')}">${
    GALLERY_PAGES.has(section) ? `\n<link rel="stylesheet" href="${assetV(db, 'assets/css/gallery.css')}">` : ''
  }${
    detail ? `\n<link rel="stylesheet" href="${assetV(db, 'assets/css/detail.css')}">` : ''
  }${
    page === 'chat' ? `\n<link rel="stylesheet" href="${assetV(db, 'assets/css/chat.css')}">` : ''
  }
<link rel="stylesheet" href="${assetV(db, 'assets/css/responsive.css')}">${
    lang === 'ar' ? `\n<link rel="stylesheet" href="${assetV(db, 'assets/css/rtl.css')}">` : ''
  }
<link rel="stylesheet" href="${assetV(db, 'assets/css/phone.css')}" media="screen and (max-width: 767px)">
${B.headLd(db, page, lang, opts)}
</head>
<body data-page="${nameOf(page, opts.noindex)}">
<canvas class="site-bg" data-workflow data-variant="${PAGE_VARIANT[section] ?? 'drift'}" aria-hidden="true"></canvas>
<a class="skip-link" href="#main">${e(c.ui.skipToContent)}</a>
${B.consentBar(db, lang)}
${header(db, page, lang, here)}
<main id="main">
<div class="page-spine" aria-hidden="true"><span class="page-spine__fill"></span></div>
${main}
</main>
${closeFolds(main)}${footer(db, lang, here)}
${mobileTabs(db, lang, here)}
${portraitDialog(db, lang)}
<script src="${assetV(db, 'assets/js/main.js')}" type="module" onerror="document.documentElement.classList.remove('js')"></script>${
    page === 'chat' ? `\n<script src="${assetV(db, `assets/js/chat/boot.${lang}.js`)}" type="module"></script>` : ''
  }
</body>
</html>
`;
}

/**
 * A page section.
 *
 * `more` turns the heading into a link and adds a second link beside it, so
 * a summary block on the home page leads to the page that covers it in full.
 * The label says where it goes ("All projects", "All systems"): a link that
 * only says "see all" tells nobody what is behind it.
 *
 * `wide` is for a body that runs from edge to edge of the screen, the strip
 * of logos: it stands under the container and not inside it. `control` is a
 * button at the end of the heading's row, which is where that strip is
 * stopped.
 */
const section = (id, eyebrow, title, lead, body, more = null, { wide = false, control = '' } = {}) => `  <section class="section" id="${id}">
    <div class="container">
      <div class="section__head" data-reveal>
        ${eyebrow ? `<p class="section__eyebrow">${e(eyebrow)}</p>` : ''}
        <div class="section__titlebar">
          <h2>${more ? `<a class="section__titlelink" href="${e(more.href)}">${e(title)}</a>` : e(title)}</h2>
          ${more ? `<a class="section__more" href="${e(more.href)}">${e(more.label)}<span class="section__more-arrow" aria-hidden="true">→</span></a>` : control}
        </div>
        ${lead ? `<p class="section__lead">${e(lead)}</p>` : ''}
      </div>
${wide ? `    </div>\n${body}` : `${body}\n    </div>`}
  </section>`;

/**
 * Every page opens with the same visual idea: the animated workflow graph.
 * The home hero runs it at full density; subpages run a sparser, quieter
 * version of the same graph, so the whole site reads as one system.
 *
 * `altName` is the heading again in the other script (see `otherName`), as a
 * quiet line directly under it. Only the home page, whose heading is his
 * name, passes one.
 *
 * Under the heading a page has either a `headline`, one short line set like
 * a headline, or a `lead`, a few sentences that say what the page offers and
 * where, set as running text so a paragraph is not shouted. `note` is one
 * short line of plain text: the role he is open to. It carries no dot and no
 * colour of its own, because a live dot reads as "available now", which no
 * page says. It stands above the buttons, or under them when `noteAfter` is
 * set: on the home page the buttons are the invitation to a client, and the
 * sentence for an employer follows them, so the two never read as one ask.
 * `noteLink` is where that sentence leads, a plain text link right after
 * it: on the home page the experience page, which holds the CV. Both buttons
 * there are ways to write to him, and a text link does not compete with them.
 * A service page that sells websites uses the same line for a client's site a
 * reader can try. A link that leaves the page carries `attrs` and `hint` with
 * it, as every external link on the site does.
 * `stack` is the quiet last line of the home hero: the names of the tools,
 * one left-to-right run in either language, for the reader who looks for them.
 *
 * `shelf` is what only a phone shows under the buttons: pictures of the work,
 * on the first screen instead of at the foot of the page. Already markup, and
 * hidden on every wider screen (layout.css). `phoneActions` are the buttons of
 * a page whose hero has none on a wide screen, where the header and the end of
 * the page are near: on a phone both are far.
 *
 * A detail page adds three things, all already markup: `crumbs`, the trail
 * back to its list page, above the heading, `facts`, the quiet line of
 * status, kind and year under the headline, and `role`, on a phone, what his
 * part in a project was. A picture in the link of the note (`media`) is
 * markup as well.
 */
function heroBlock({ crumbs = null, eyebrow = null, heading, headingClass = '', altName = null, headline = null, facts = null, role = null, lead = null, intro = null, note = null, noteAfter = false, noteLink = null, actions = null, phoneActions = null, shelf = null, stack = null }) {
  const noteTo = noteLink ? ` <a href="${e(noteLink.href)}"${noteLink.attrs ?? ''}>${noteLink.media ?? ''}${e(noteLink.label)}${noteLink.hint ?? ''}</a>` : '';
  const noteLine = note ? `      <p class="hero__note${noteAfter ? ' hero__note--after' : ''}">${e(note)}${noteTo}</p>\n` : '';
  // "Websites I" was a line of its own on a phone: the word stays with its verb.
  const title = heading.replace(/\bI /g, 'I\u00a0');
  return `  <section class="hero">
    <div class="container">
${crumbs ? `      ${crumbs}\n` : ''}${eyebrow ? `      <p class="hero__eyebrow">${e(eyebrow)}</p>\n` : ''}      <h1${headingClass ? ` class="${headingClass}"` : ''}>${e(title)}</h1>
${altName ? `      <p class="hero__altname" lang="${altName.lang}" dir="${altName.dir}">${e(altName.text)}</p>\n` : ''}${headline ? `      <p class="hero__headline">${e(headline)}</p>\n` : ''}${facts ? `      ${facts}\n` : ''}${role ? `      ${role}\n` : ''}${lead ? `      <p class="hero__headline hero__headline--lead">${e(lead)}</p>\n` : ''}${intro ? `      <p class="hero__intro">${e(intro)}</p>\n` : ''}${noteAfter ? '' : noteLine}${actions ? `      <div class="hero__actions">\n${actions}\n      </div>\n` : ''}${phoneActions ? `      <div class="hero__actions only-phone">\n${phoneActions}\n      </div>\n` : ''}${shelf ? `${shelf}\n` : ''}${noteAfter ? noteLine : ''}${stack ? `      <p class="hero__stack"><span dir="ltr">${e(stack)}</span></p>\n` : ''}    </div>
  </section>`;
}

/**
 * The small line above a page's heading: the page's label in the navigation.
 *
 * Left out when the heading itself opens with that word, in either language,
 * so that both versions of a page are built alike: "Experience" above
 * "Experience and recommendations" says one thing twice. `key` is the page's
 * key in the copy, which holds both its `nav` label and its `title`.
 */
const eyebrowOf = (db, lang, key) =>
  LANGS.some((l) => db.copy[l][key].title.startsWith(db.copy[l].nav[key])) ? null : db.copy[lang].nav[key];

/**
 * Whether the pages may say he is open to work.
 *
 * It is a claim about today, so the data decides it, in one place: the home
 * hero and the work hero both ask here, and neither keeps the claim in a
 * sentence that would stay behind when the data changes.
 */
const availableNow = (db) => Boolean(db.profile.availability.openToWork);

/**
 * The two ways on from any page: the contact page and a WhatsApp chat.
 *
 * The contact page holds everything else (email, LinkedIn, the role he is
 * open to, the CV), and WhatsApp is the one channel that opens a
 * conversation in a tap. Which of the two is the primary button follows the
 * language (`whatsappFirst` in contact.mjs): WhatsApp on the Arabic pages,
 * the contact page on the English ones. The pair is the same in the hero of
 * the home, automation and showcase pages and in the closing block of every
 * page, so the next step never changes its words. `text` is the first line of
 * the WhatsApp message, where a page has one of its own (a service page).
 */
function contactActions(db, lang, text) {
  const c = db.copy[lang];
  const first = whatsappFirst(lang);
  const toContact = `<a class="btn${first ? ' btn--ghost' : ''}" href="${rel('contact', lang)}">${e(c.home.ctaButton)}</a>`;
  const toWhatsapp = B.whatsappButton(db, lang, first ? 'btn' : 'btn btn--ghost', text);
  return (first ? [toWhatsapp, toContact] : [toContact, toWhatsapp]).map((a) => `        ${a}`).join('\n');
}

/** The CV as a button, at its fingerprinted address (see `assetV`). */
const cvButton = (db, lang, cls = 'btn') =>
  `<a class="${cls}" href="${e(assetV(db, db.profile.cv[0].file))}" download>${e(db.copy[lang].ui.downloadCv)}</a>`;

/**
 * The closing call to action: a question, a sentence that says what to send
 * and what comes back, and the two buttons of `contactActions`.
 *
 * It ends the home page and every page a reader may land on from a search,
 * so nobody reaches the foot of a long page with nowhere to go next. The
 * words default to the home page's, which speak of both offers. A page with
 * one reader passes its own: the showcase and the automation page speak of
 * their one offer, the projects page of the frontend and AI work its products
 * prove, and the experience page, where an employer lands from the CV, ends
 * with the CV and the contact page, not with an offer to clients.
 */
function ctaBlock(db, lang, { title = db.copy[lang].home.ctaTitle, body = db.copy[lang].home.ctaBody, actions = contactActions(db, lang) } = {}) {
  return `  <section class="section">
    <div class="container">
      <div class="cta">
        <h2>${e(title)}</h2>
        <p>${e(body)}</p>
        <div class="cta__actions">
${actions}
        </div>
      </div>
    </div>
  </section>`;
}

/**
 * The row of links from a page that sells a kind of work to the page of each
 * service it covers (`serviceLinks` in blocks.mjs), on a line of its own
 * after what precedes it. Nothing when the page covers none.
 */
const serviceRow = (db, parent, lang) => {
  const row = B.serviceLinks(db, parent, lang);
  return row ? `\n${row}` : '';
};

/* ------------------------------------------------------------------ pages */

function home(db, lang) {
  const c = db.copy[lang];
  const p = db.profile;

  const main = `${heroBlock({
    eyebrow: c.home.eyebrow,
    heading: p.name[lang],
    headingClass: 'hero__name',
    altName: otherName(db, lang),
    // The line a visitor reads says what he does and for whom, in plain
    // words. `profile.headline`, with the names of the tools, stays what the
    // structured data, the share card and the llms files call him.
    headline: c.home.headline,
    intro: c.home.intro,
    actions: contactActions(db, lang),
    shelf: B.homeShelf(db, lang),
    note: availableNow(db) ? c.home.availability : null,
    noteAfter: true,
    // The one sentence for an employer leads to the page with the CV.
    noteLink: { href: rel('work', lang), label: c.home.availabilityLink },
    stack: c.home.stack,
  })}

${section('worked-with', null, c.home.workedWithTitle, null, B.logoStrip(db, lang), null, { wide: true, control: B.logosPause(db, lang) })}

${section('offers', null, c.home.offersTitle, null, `      <div class="grid grid--3">\n${B.homeOffers(db, lang)}\n      </div>`)}

${section('proof', c.home.proofLabel, c.home.proofLabel, null, B.homeProof(db, lang), { href: rel('about', lang), label: c.nav.about })}

${section('featured', c.home.featuredLabel, c.home.featuredLabel, null, B.homeFeatured(db, lang), { href: rel('projects', lang), label: c.ui.allProjects })}

${section('automation', c.home.automationLabel, c.home.automationLabel, c.home.automationLead, `      <div class="grid grid--3">\n${B.homeAutomation(db, lang)}\n      </div>`, { href: rel('automation', lang), label: c.ui.allSystems })}

${section('projects', c.home.projectsLabel, c.home.projectsLabel, c.home.projectsLead, `      <div class="grid grid--3">\n${B.homeProjects(db, lang)}\n      </div>`, { href: rel('projects', lang), label: c.ui.allProjects })}

${section('showcase', c.home.showcaseLabel, c.home.showcaseLabel, c.home.showcaseLead, `      <div class="grid grid--3">\n${B.homeShowcase(db, lang)}\n      </div>`, { href: rel('showcase', lang), label: c.ui.allSites })}

${section('quotes', c.home.quoteLabel, c.home.quoteLabel, null, `      <div class="grid grid--2">\n${B.homeQuote(db, lang)}\n      </div>${recommendationsSource(db, lang)}`, { href: `${rel('work', lang)}#testimonials`, label: c.ui.allQuotes })}

${ctaBlock(db, lang)}`;

  return shell(db, '', lang, main);
}

function about(db, lang) {
  const c = db.copy[lang];
  // The portrait and the story share one row on a wide screen.
  const portrait = B.aboutPortrait(db, lang);
  const story = portrait ? `<div class="about-intro">\n${portrait}\n${B.aboutBody(db, lang)}\n</div>` : B.aboutBody(db, lang);

  // No eyebrow: the heading opens with the very word the nav label is.
  const main = `${heroBlock({ heading: c.about.title, headline: c.about.lead, phoneActions: workActions(db, lang) })}

  <section class="section">
    <div class="container">
${story}
    </div>
  </section>

${section('principles', null, c.about.principlesTitle, null, `      <div class="stack">\n${B.aboutPrinciples(db, lang)}\n      </div>`)}

${section('skills', null, c.about.skillsTitle, null, `      <div class="stack">\n${B.aboutSkills(db, lang)}\n      </div>`)}

${section('personal', null, c.about.personalTitle, null, `      <div class="stack">${B.aboutPersonal(db, lang)}</div>`)}

${section('faq', null, c.about.faqTitle, null, `      <div class="stack">\n${B.aboutFaq(db, lang)}\n      </div>`)}

${ctaBlock(db, lang)}`;

  return shell(db, 'about', lang, main);
}

/* Under the quotes: where every one of them can be checked, on LinkedIn. */
function recommendationsSource(db, lang) {
  const url = db.profile.recommendationsUrl;
  if (!url) return '';
  const c = db.copy[lang];
  return `\n      <p class="quote-source" data-reveal><a href="${e(url)}"${extAttrs(url)}>${e(c.work.testimonialsSource)}${newTabHint(c.ui.opensInNewTab)}</a></p>`;
}

/* What the experience page offers its reader, at the top and at the foot:
   the CV, then the contact page with the role and the places he is open to. */
const workActions = (db, lang) =>
  `        ${cvButton(db, lang)}
        <a class="btn btn--ghost" href="${rel('contact', lang)}">${e(db.copy[lang].home.ctaButton)}</a>`;

/* The parts of the experience page, by the names over them: a phone lists
   them under the buttons, because the last of them is six screens down. */
const WORK_PARTS = ['timeline', 'testimonials', 'credentials', 'education'];
const workJumps = (c) => `      <nav class="only-phone jumps" aria-label="${e(c.ui.onThisPage)}">
${WORK_PARTS.map((id) => `        <a href="#${id}">${e(c.work[`${id}Title`])}</a>`).join('\n')}
      </nav>`;

function work(db, lang) {
  const c = db.copy[lang];

  const main = `${heroBlock({
    eyebrow: eyebrowOf(db, lang, 'work'),
    heading: c.work.title,
    lead: c.work.lead,
    note: availableNow(db) ? c.work.availability : null,
    // The page an employer lands on from LinkedIn: the CV is one tap away.
    actions: workActions(db, lang),
    shelf: workJumps(c),
  })}

${section('timeline', null, c.work.timelineTitle, null, B.workTimeline(db, lang))}

${section('testimonials', null, c.work.testimonialsTitle, null, `      <div class="masonry">\n${B.workTestimonials(db, lang)}\n      </div>${recommendationsSource(db, lang)}`)}

${section('credentials', null, c.work.credentialsTitle, c.work.credentialsLead, B.workCredentials(db, lang))}

${section('education', null, c.work.educationTitle, null, B.workEducation(db, lang))}

${ctaBlock(db, lang, { title: c.work.ctaTitle, body: c.work.ctaBody, actions: workActions(db, lang) })}`;

  return shell(db, 'work', lang, main);
}

function projects(db, lang) {
  const c = db.copy[lang];

  // Under the list, the row of the services these products prove (the
  // frontend work), and a closing block for the reader who came for that.
  const main = `${heroBlock({ eyebrow: eyebrowOf(db, lang, 'projects'), heading: c.projects.title, headline: c.projects.lead })}

  <section class="section">
    <div class="container">
${B.projectsList(db, lang)}${serviceRow(db, 'projects', lang)}
    </div>
  </section>

${ctaBlock(db, lang, { title: c.projects.ctaTitle, body: c.projects.ctaBody })}`;

  return shell(db, 'projects', lang, main);
}

function showcase(db, lang) {
  const c = db.copy[lang];

  const main = `${heroBlock({ eyebrow: eyebrowOf(db, lang, 'showcase'), heading: c.showcase.title, lead: c.showcase.lead, actions: contactActions(db, lang), shelf: B.sitesPreview(db, lang) })}

${section('offer', null, c.showcase.offerTitle, null, `${B.showcaseOffer(db, lang)}${serviceRow(db, 'showcase', lang)}`)}

  <section class="section" id="sites">
    <div class="container">
${B.showcaseList(db, lang)}
    </div>
  </section>

${section('lab', null, c.showcase.labTitle, c.showcase.labLead, B.showcaseLab(db, lang))}

${ctaBlock(db, lang, { title: c.showcase.ctaTitle, body: c.showcase.ctaBody })}`;

  return shell(db, 'showcase', lang, main);
}

/* Both tiers sit under one filter bar. Each section is a filter scope, so a
   tier with nothing left to show hides itself instead of leaving a heading
   over an empty grid. */
function automation(db, lang) {
  const c = db.copy[lang];

  const main = `${heroBlock({ eyebrow: eyebrowOf(db, lang, 'automation'), heading: c.automation.title, lead: c.automation.lead, actions: contactActions(db, lang), shelf: B.systemsJump(db, lang) })}

${section('services', null, c.automation.servicesTitle, null, `      <div class="grid grid--3">
${B.automationServices(db, lang)}
      </div>${serviceRow(db, 'automation', lang)}
      <div class="process">
        <h3 class="process__title" data-reveal>${e(c.automation.processTitle)}</h3>
${B.automationProcess(db, lang)}
        <div class="process__next" data-reveal>
          <p>${e(c.automation.pricing)}</p>
          <p>${e(c.automation.processNext)}</p>
          <div class="process__actions">
${contactActions(db, lang)}
          </div>
        </div>
      </div>`)}

  <section class="section" id="systems" data-filter-scope>
    <div class="container">
${B.automationFilters(db, lang)}
${B.automationLegend(db, lang)}
      <div class="section__head" data-reveal>
        <div class="section__titlebar"><h2>${e(c.automation.systemsTitle)}</h2></div>
        <p class="section__lead">${e(c.automation.systemsLead)}</p>
      </div>
      <div class="systems">
${B.automationSystems(db, lang, 'system')}
      </div>
    </div>
  </section>

  <section class="section" id="builds" data-filter-scope>
    <div class="container">
      <div class="section__head" data-reveal>
        <div class="section__titlebar"><h2>${e(c.automation.buildsTitle)}</h2></div>
        <p class="section__lead">${e(c.automation.buildsLead)}</p>
      </div>
      <div class="systems systems--compact">
${B.automationSystems(db, lang, 'build')}
      </div>
    </div>
  </section>

${section('cost-case', null, c.automation.caseTitle, null, `${B.automationCase(db, lang)}`)}

${ctaBlock(db, lang, { title: c.automation.ctaTitle, body: c.automation.ctaBody })}`;

  return shell(db, 'automation', lang, main);
}

function contact(db, lang) {
  const c = db.copy[lang];
  const p = db.profile;
  const linkedin = p.sameAs.find((x) => x.platform === 'LinkedIn')?.url;

  // The two direct ways to write to him, then LinkedIn. WhatsApp is the
  // primary button where its readers write there first (`whatsappFirst`),
  // and stands beside email everywhere else: never in its place. GitHub is
  // a profile, not a way to reach him, so it stays in the list below.
  const first = whatsappFirst(lang);
  const byEmail = `<a class="btn${first ? ' btn--ghost' : ''}" href="mailto:${e(p.email)}">${e(c.ui.emailMe)}</a>`;
  const byWhatsapp = B.whatsappButton(db, lang, first ? 'btn' : 'btn btn--ghost');
  const direct = first ? [byWhatsapp, byEmail] : [byEmail, byWhatsapp];

  // No eyebrow, for the same reason as the about page.
  //
  // Under the hero the page turns to each reader once: the client's block,
  // then the employers' block with the role and the CV, then the list of
  // details and profiles. The experience page sends an employer here for the
  // role and the places he is open to, and the three buttons of the hero
  // already carry email, WhatsApp and LinkedIn, so the list can come last.
  const main = `${heroBlock({
    heading: c.contact.title,
    headline: c.contact.lead,
    actions: `${direct.map((a) => `        ${a}`).join('\n')}
        <a class="btn btn--ghost only-phone" href="tel:${e(p.phone)}">${e(c.ui.callMe)}</a>${
      linkedin ? `
        <a class="btn btn--ghost" href="${e(linkedin)}"${extAttrs(linkedin)}>LinkedIn${newTabHint(c.ui.opensInNewTab)}</a>` : ''
    }`,
  })}

${section('project', null, c.contact.projectTitle, c.contact.projectBody, '')}

${section('details', null, c.contact.hiringTitle, null, `      <div class="grid grid--2">
        <div class="card" data-reveal>
          ${B.contactAvailability(db, lang)}
        </div>
        <div class="card" data-reveal>
          <h3 class="card__title">${e(c.contact.cvTitle)}</h3>
          <p class="card__body">${e(c.contact.cvNote)}</p>
          ${B.contactCv(db, lang)}
        </div>
      </div>`)}

${section('links', null, c.contact.linksTitle, null, B.contactLinks(db, lang))}

${SHOW_MCP_SECTION ? section('mcp', null, c.contact.mcpTitle, c.contact.mcpBody, B.contactMcp(db, lang)) : ''}`;

  return shell(db, 'contact', lang, main);
}

function chat(db, lang) {
  const c = db.copy[lang];

  const main = `${heroBlock({ eyebrow: eyebrowOf(db, lang, 'chat'), heading: c.chat.title, headline: c.chat.lead })}

  <section class="section">
    <div class="container">
      <div class="chat" id="chat">
        <div class="chat__head">
          ${portraitTrigger(db, lang, 'brand__mark')}
          <span class="chat__who"><b>${e(db.profile.name[lang])}</b><span>${e(c.chat.status)}</span></span>
        </div>
        <div class="chat__thread" id="chat-thread" role="log" aria-live="polite" aria-label="${e(c.nav.chat)}" tabindex="0"></div>
        <div class="chat__typing" id="chat-typing" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="chat__replies" id="chat-replies"></div>
      </div>
    </div>
  </section>

${section('transcript', null, c.chat.transcriptTitle, c.chat.transcriptNote, `      <details class="transcript" id="chat-transcript">\n        <summary>${e(c.ui.readTranscript)}</summary>\n<!-- @gen:chat-transcript -->\n<!-- /@gen:chat-transcript -->\n      </details>`)}`;

  return shell(db, 'chat', lang, main);
}

/**
 * The privacy page: what the site learns about a visit, what stays in the
 * browser, and the choices a visitor has. In no navigation: the footer of
 * every page and the cookie bar link to it. Its heading is its nav label, so
 * there is no line above it, and under the lead is the day it last changed
 * (`privacyUpdated` in data/profile.json). Every fact it names about him,
 * his name, his city and the address to write to, is read from the data.
 */
function privacy(db, lang) {
  const c = db.copy[lang];

  const main = `${heroBlock({
    eyebrow: eyebrowOf(db, lang, 'privacy'),
    heading: c.privacy.title,
    headline: c.privacy.lead,
    facts: B.privacyUpdated(db, lang),
  })}

  <section class="section">
    <div class="container">
${B.privacyBody(db, lang)}
    </div>
  </section>`;

  return shell(db, 'privacy', lang, main);
}

/* ---------------------------------------------------------- detail pages */

/**
 * The page of one project, one automation system or one client website (see
 * details.mjs for which entries get one).
 *
 * The heading is the name, the line under it says what the thing is in the
 * words people search for, and the lead is the entry's own tagline or
 * summary. Below that a project shows its screenshots, the problem, what he
 * built and his role, and the workflow behind it when it names one; a system
 * shows what it handles, how it works, the real canvas and the outcome; a
 * site shows its screenshots, the idea, the highlights and the tags, with the
 * button to the live site in the hero. An entry a service stands on leads to
 * that service right after its own story. All end with their neighbours and
 * the same call to action as their list page.
 */
function detailPage(db, lang, d) {
  const c = db.copy[lang];
  const x = d.entry;
  const project = d.kind === 'project';
  const site = d.kind === 'site';
  // The address of a product in private beta opens a sign-in form: said under its button, with the way to see it.
  const beta = project && x.url && productStatus(db, x) === 'beta';
  const chat = B.whatsappHref(db, lang);

  const actions = project
    ? x.url
      ? `        ${B.liveLink(c, x.url, x.name, 'btn', productStatus(db, x))}`
      : null
    : site
      ? `        ${B.visitSite(c, x.url, x.name[lang])}`
      : null;

  const hero = heroBlock({
    crumbs: B.detailCrumbs(db, lang, d),
    heading: detailName(d, lang),
    headline: B.detailHeroLine(d, lang),
    facts: B.detailFacts(db, lang, d),
    role: project ? B.projectRole(db, lang, x) : null,
    intro: B.detailIntro(d, lang),
    actions,
    phoneActions: project || site ? null : contactActions(db, lang),
    note: beta ? c.ui.betaNote : null,
    noteAfter: true,
    noteLink: beta ? { href: chat, label: c.ui.betaAsk, attrs: extAttrs(chat), hint: newTabHint(c.ui.opensInNewTab) } : null,
  });

  const wantOne = B.detailServices(db, lang, d);
  const body = `  <section class="section" id="overview">
    <div class="container">
${project ? B.projectBody(db, lang, x) : site ? B.siteBody(db, lang, x) : B.systemBody(db, lang, x)}${wantOne ? `\n${wantOne}` : ''}
    </div>
  </section>`;

  const engine =
    project && engineOf(db, x)
      ? `

  <section class="section" id="${ENGINE_ANCHOR}">
    <div class="container">
${B.projectEngine(db, lang, x)}
    </div>
  </section>`
      : '';

  const more = B.detailRelated(db, lang, d)
    .map((g) => `\n\n${section(g.id, null, g.title, null, `      <div class="grid grid--3">\n${g.cards}\n      </div>${g.all ? `\n      ${g.all}` : ''}`)}`)
    .join('');

  // A system is an automation offer, so its page ends as the automation page
  // does, and a client site as the websites page does. A project page ends
  // with the words of the home page, for both offers.
  const closing = project
    ? {}
    : site
      ? { title: c.showcase.ctaTitle, body: c.showcase.ctaBody }
      : { title: c.automation.ctaTitle, body: c.automation.ctaBody };

  const main = `${hero}

${body}${engine}${more}

${ctaBlock(db, lang, closing)}`;

  return shell(db, d.page, lang, main, {
    section: d.parent,
    // The page of a site whose copy is kept out of search follows that decision.
    listed: detailIndexable(db, d),
    meta: B.detailHead(db, lang, d, {
      title: detailTitle(db, d, lang),
      description: detailDescription(d, lang),
      image: detailImage(db, d),
    }),
    nodes: [ld.detailBreadcrumbLd(db, lang, d), ld.detailLd(db, lang, d)],
  });
}

/** Every detail page in one language, as `{ page, html }`. */
export function buildDetailPages(db, lang) {
  return detailPages(db).map((d) => ({ page: d.page, html: detailPage(db, lang, d) }));
}

/**
 * The page of one service (see `servicePages` in details.mjs), laid out as a
 * detail page is: the trail back through the page it belongs to, the
 * service named in the words a buyer uses as the heading, its lead and the
 * two ways to write to him. Then what a client gets, how it goes, the work
 * on this site behind it, the questions, how it is priced, and a closing
 * block in the words of this service: what the reader needs, and what to
 * send. A service with no words of its own there closes as the page it
 * belongs to does. The line above the heading is the one the home page opens
 * with: where he is and in which languages he works.
 *
 * Both WhatsApp buttons open the chat with a first line that names the
 * service (`whatsappText`), so he knows what a message is about before the
 * reader has typed a word. Under the first pair, a service that sells
 * websites links to one that is working (`serviceDemo` in details.mjs), on a
 * phone with its picture.
 *
 * Its markup is the trail, the service as the home page describes each
 * offer, and the questions as they are printed. Nothing states a price.
 */
function servicePage(db, lang, d) {
  const c = db.copy[lang];
  const s = c.services;
  const t = d.text[lang];
  const actions = contactActions(db, lang, t.whatsappText);
  const demo = serviceDemo(db, d);

  const main = `${heroBlock({
    crumbs: B.detailCrumbs(db, lang, d),
    eyebrow: c.home.eyebrow,
    heading: t.name,
    lead: t.lead,
    actions,
    note: demo ? s.demoLabel : null,
    noteAfter: true,
    noteLink: demo ? { href: demo.url, media: B.phoneShot(db, demo, lang, { named: true }), label: demo.name[lang], attrs: extAttrs(demo.url), hint: newTabHint(c.ui.opensInNewTab) } : null,
  })}

${section('what-you-get', null, s.getsTitle, null, B.serviceGets(db, lang, d))}

${section('how-it-goes', null, s.stepsTitle, null, B.serviceSteps(db, lang, d))}

${section('work', null, s.workTitle, t.workLead, `      <div class="grid grid--3">\n${B.serviceWork(db, lang, d)}\n      </div>`)}

${section('questions', null, s.faqTitle, null, `      <div class="stack">\n${B.serviceFaq(db, lang, d)}\n      </div>`)}

${section('pricing', null, B.pricingTitle(db, lang, d), null, B.servicePricing(db, lang, d))}

${ctaBlock(db, lang, { title: t.ctaTitle ?? c[d.parent].ctaTitle, body: t.ctaBody ?? c[d.parent].ctaBody, actions })}`;

  return shell(db, d.page, lang, main, {
    section: d.parent,
    meta: { title: serviceTitle(db, d, lang), description: serviceDescription(d, lang), image: null },
    nodes: [ld.detailBreadcrumbLd(db, lang, d), ld.serviceLd(db, lang, d), ld.faqPageLd(t.faq, lang)],
  });
}

/** Every service page in one language, as `{ page, html }`. */
export function buildServicePages(db, lang) {
  return servicePages(db).map((d) => ({ page: d.page, html: servicePage(db, lang, d) }));
}

function notFound(db, lang) {
  const c = db.copy[lang];
  const main = `${heroBlock({
    heading: '404',
    headline: c.meta.notFound.heading,
    actions: `        <a class="btn" href="${rel('', lang)}">${e(c.nav.home)}</a>`,
  })}`;
  // The host serves this file, with status 404, at whatever address was not
  // found, and with status 200 at /404 itself. So it says noindex, names no
  // address as its own (see `headMeta`), and carries its own title. It is laid
  // out as the home page is, but it is not the home page, so it leaves out the
  // structured data that describes one.
  return shell(db, '', lang, main, { noindex: true, pageLd: false });
}

/**
 * The shortcut URLs, as real files.
 *
 * Each shortcut ships as a page that redirects three ways: a meta refresh for
 * browsers, a canonical for crawlers that follow it, and a plain link for
 * anything that honours neither. All are noindex: the destination is the
 * thing worth indexing, not the doorway. They work on any host, with or
 * without `_redirects`.
 *
 * `canonical` is always the full address, host included: Google asks for an
 * absolute one, and a relative canonical is resolved against wherever the
 * stub happens to be served. It also differs from `target` where the target
 * carries a fingerprint. The refresh and the link must name the fingerprinted
 * address, or a visitor gets the copy the CDN still holds; the canonical must
 * name the bare one, or every new version reads to a search engine as a new
 * document.
 */
function redirectStub(target, label, canonical) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="robots" content="noindex, follow">
<meta http-equiv="refresh" content="0; url=${target}">
<link rel="canonical" href="${canonical}">
<title>${e(label)}</title>
</head>
<body>
<p><a href="${target}">${e(label)}</a></p>
</body>
</html>
`;
}

export function buildRedirects(db) {
  /* One CV. /cv/auto stays so links already shared for the old automation CV still land.
     `_redirects` has no rule for either on purpose: Cloudflare would answer it before
     these pages, and a rule can only name the bare PDF, which the CDN keeps for a day
     after a new CV ships. These carry its fingerprint instead.

     The canonical is the other way round: absolute and without the fingerprint, the
     one address the CV keeps across versions. `_headers` sends the same one with
     the PDF itself. */
  const cv = db.profile.cv[0];
  const v = db.assetVersions?.[cv.file];
  const cvUrl = v ? `/${cv.file}?v=${v}` : `/${cv.file}`;
  const site = db.profile.site.replace(/\/$/, '');
  const cvCanonical = `${site}/${cv.file}`;

  /* /resume and /profile are answered by `_redirects` with a 301 where the
     host reads that file; their targets carry no fingerprint, so a rule can
     name them. The pages stay for a host that does not. */
  return [
    { path: 'cv/index.html', target: cvUrl, label: 'CV', canonical: cvCanonical },
    { path: 'cv/auto/index.html', target: cvUrl, label: 'CV', canonical: cvCanonical },
    { path: 'resume/index.html', target: '/api/resume.json', label: 'Résumé (JSON Resume)', canonical: `${site}/api/resume.json` },
    { path: 'profile/index.html', target: '/api/profile.json', label: 'Profile JSON', canonical: `${site}/api/profile.json` },
  ].map((r) => ({ ...r, html: redirectStub(r.target, r.label, r.canonical) }));
}

export const TEMPLATES = { '': home, about, work, projects, showcase, automation, chat, contact, privacy };
export { notFound };
