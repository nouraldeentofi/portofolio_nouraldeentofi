/**
 * The phone layout, held where a photo of the page cannot hold it.
 *
 * Most visitors open the site on a phone. What is tested here are the few
 * rules of the stylesheets that make it work under a thumb, and that nobody
 * would miss until a visitor does.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadDb } from '../scripts/lib/load.mjs';
import { LANGS, PAGES, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildSite, pageFile, sitePages } from '../scripts/lib/site.mjs';
import { whatsappUrl } from '../scripts/lib/contact.mjs';
import { detailPages, engineOf, productStatus, serviceDemo, servicePages, serviceProofs } from '../scripts/lib/details.mjs';
import { ICONS, icon } from '../scripts/lib/icons.mjs';
import { byCompany } from '../scripts/lib/experience.mjs';
import { workTimeline } from '../scripts/lib/blocks.mjs';

const db = { ...loadDb('data'), build: { modified: '2026-12-29T00:00:00+03:00' } };
const files = buildSite(db);
/** Every page a visitor can open in both languages, the 404 among them. */
const everyPage = LANGS.flatMap((lang) => [...sitePages(db), '404'].map((page) => ({ lang, page, at: `${lang}/${page || 'index'}`, doc: files.get(pageFile(page, lang)) })));

/** A stylesheet without its comments, and with one kind of line end. */
const sheet = (name) => readFileSync(`assets/css/${name}.css`, 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const phone = sheet('phone');
/** What the phone sheet says for one selector: the first rule that is headed by it alone. */
const rule = (selector) => phone.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

/* A laptop has to look the same whatever is done for the phone. The rules of
   the phone stand in a sheet of their own, and its link says how wide a window
   it is for, so none of them can reach a wider one. */
test('the phone has a stylesheet of its own, loaded last and for a phone only', () => {
  for (const { at, doc } of everyPage) {
    const links = [...doc.matchAll(/<link rel="stylesheet" href="([^"]+)"([^>]*)>/g)];
    const [last] = links.slice(-1);
    assert.match(last[1], /^\/assets\/css\/phone\.css\?v=[0-9a-f]{8}$/, `${at}: the last stylesheet is ${last[1]}`);
    // For a screen only: a sheet of paper is as narrow as a phone, and was laid out as one.
    assert.equal(last[2], ' media="screen and (max-width: 767px)"', at);
    assert.equal(links.filter((l) => l[1].includes('phone.css')).length, 1, at);
  }
});

/* The tab bar lies over the foot of the page. A link reached with the
   keyboard is scrolled to the edge of the page, which is behind the bar
   unless the page counts it (WCAG 2.4.11). A laptop zoomed in is a phone. */
test('what has focus is never behind the tab bar', () => {
  const room = 'calc(var(--tabs) + env(safe-area-inset-bottom, 0px) + var(--consent-space, 0px))';
  assert.match(rule(':root'), /--tabs: \d+px;/);
  assert.ok(rule('html').includes(`scroll-padding-block-end: ${room};`), rule('html'));
  assert.ok(rule('body').includes(`padding-block-end: ${room};`), rule('body'));
});

/** The layer a selector is on, read from the rule it heads in one sheet. */
const depth = (name, selector) => Number(sheet(name).split(`\n${selector} {`)[1]?.split('}')[0].match(/z-index: (\d+);/)?.[1]);

/* The filter takes the place of the header while a list is read, the cookie
   row stands on the tab bar, and nothing lies over the bar itself. A section
   with a blur is a layer of its own, and what is in it, the filter too, could
   never come to lie over the header. */
test('the bars of a phone lie over each other in one order', () => {
  const layers = [depth('layout', '.site-header'), depth('phone', '.filters'), depth('phone', '.consent'), depth('phone', '.mobile-tabs')];
  assert.ok(layers.every(Number.isFinite), `a bar without a layer: ${layers}`);
  assert.deepEqual(layers, [...layers].sort((a, b) => a - b));
  assert.equal(new Set(layers).size, layers.length, `two bars on one layer: ${layers}`);
  assert.match(phone, /\n\.section,\n\.site-footer \{ -webkit-backdrop-filter: none; backdrop-filter: none; \}/);
});

/* Without the blur the words of the page read through the words of the bar. */
test('a bar lets the page shine through only where the browser can blur it', () => {
  const [solid, ...glass] = sheet('layout').split('@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {');
  for (const bar of ['.site-header', '.mobile-tabs']) {
    const plain = [solid, ...glass.map((part) => part.slice(part.indexOf('\n}')))].join('\n');
    const grounds = [...plain.matchAll(new RegExp(`\\${bar} \\{[^}]*?background: ([^;]+);`, 'g'))].map((m) => m[1]);
    assert.deepEqual(grounds, ['var(--panel)'], `${bar} without a blur`);
    assert.ok(glass.some((part) => part.split('\n}')[0].includes(`${bar} {\n    background: color-mix(`)), `${bar} with one`);
  }
});

/* Two lines of Arabic stood 1.85 of the type size apart on a phone, because
   base.css sets that on every Arabic element and the phone's own setting on
   the body reached none of them. It is what made the text feel big. */
test('Arabic text takes the line height of the phone, not the one of the laptop', () => {
  assert.match(rule(':lang(ar)'), /line-height: inherit;/);
  const [, line] = rule('html:lang(ar) body').match(/line-height: ([\d.]+);/) ?? [];
  assert.ok(Number(line) >= 1.6 && Number(line) <= 1.7, `the Arabic line is ${line}`);
});

/** A colour of the tokens as [r, g, b, a]. */
function colour(value) {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1);
  return value.match(/^rgba\(([^)]+)\)$/)[1].split(',').map(Number);
}
const token = (css, name) => css.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
const over = ([r, g, b, a], ground) => [r, g, b].map((v, i) => v * a + ground[i] * (1 - a));
const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('the small grey text of a phone can be read, by day and by night, on every ground of the page', () => {
  const tokens = sheet('tokens');
  const night = tokens.split(":root[data-theme='dark'] {")[1];
  for (const [theme, grounds, selector] of [['day', tokens.split(":root[data-theme='dark'] {")[0], ':root'], ['night', night, ":root[data-theme='dark']"]]) {
    for (const ground of ['bg', 'panel', 'raised']) {
      const under = colour(token(grounds, ground));
      const text = over(colour(token(rule(selector), 'faint')), under);
      assert.ok(contrast(text, under) >= 4.5, `${theme}, on ${ground}: ${contrast(text, under).toFixed(2)}`);
    }
  }
});

/* ------------------------------------------------- the frame of a phone */

/** The bar at the foot of a page: its tabs, and the sheet behind the last one. */
const frame = (doc) => {
  const [tabs, sheet] = doc.match(/<nav class="mobile-tabs"[\s\S]*?<\/nav>/)[0].split('<div class="sheet"');
  return { tabs, sheet };
};
const hrefs = (html) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1]);
const words = (html) => [...html.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);
const unescape = (html) => html.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
/** The pages that have a tab of their own. */
const TABS = ['', 'showcase', 'automation', 'projects'];

/* Eight tabs left no room for a word that can be read, nor for an icon that
   says something. Four of them and "More" do, and "More" leaves no page out:
   a bar with a list of its own is how three pages once came to be unreachable
   on a phone. The sheet is a native popover, so it opens with no script. */
test('the tab bar holds four pages, and the sheet behind the fifth tab holds every page', () => {
  for (const { lang, at, doc } of everyPage) {
    const { nav, ui } = db.copy[lang];
    const { tabs, sheet } = frame(doc);
    assert.deepEqual(hrefs(tabs), TABS.map((p) => pagePath(p, lang)), at);
    assert.deepEqual(words(tabs), [...TABS.map((p) => nav[p || 'home']), ui.more], at);
    assert.match(tabs, /<button class="tab[^"]*" type="button" popovertarget="all-pages">/, at);
    assert.match(sheet, /^ id="all-pages" popover>/, at);
    // Its title promises what it holds: the service pages are reached from the pages that sell the work.
    assert.ok(sheet.includes(`<p class="sheet__title" id="all-pages-title">${ui.mainPages}</p>`), at);
    const list = sheet.match(/<ul class="sheet__pages"[\s\S]*?<\/ul>/)[0];
    assert.deepEqual(hrefs(list), PAGES.map((p) => pagePath(p, lang)), at);
    assert.deepEqual(words(list), PAGES.map((p) => nav[p || 'home']), at);
    assert.match(sheet, /<button class="sheet__close" type="button" popovertarget="all-pages" popovertargetaction="hide" aria-label="[^"]+">/, at);
  }
});

test('the sheet holds the three ways to reach him, his CV, the other language and the dark mode', () => {
  const { profile } = db;
  for (const { lang, at, doc } of everyPage) {
    const { sheet } = frame(doc);
    const chat = whatsappUrl(profile, db.copy[lang].contact.whatsappText);
    const reach = sheet.match(/<ul class="sheet__reach"[\s\S]*?<\/ul>/)[0];
    // The order of every other page: WhatsApp leads on the Arabic ones, email on the English ones.
    const [first, second] = lang === 'ar' ? [chat, `mailto:${profile.email}`] : [`mailto:${profile.email}`, chat];
    assert.deepEqual(hrefs(reach).map(unescape), [first, second, `tel:${profile.phone}`], at);

    // An employer who came from LinkedIn looks for one thing, and the menu had everything else.
    const cv = sheet.match(/<a class="sheet__row" href="([^"]+)" download>([\s\S]*?)<\/a>/);
    assert.equal(cv?.[1].split('?')[0], `/${profile.cv[0].file}`, at);
    assert.deepEqual(words(cv[2]), [db.copy[lang].ui.downloadCv], at);

    const switches = [...doc.matchAll(/<a class="[^"]*\blang-switch"[^>]*?href="([^"]+)" lang="(\w+)"/g)].map((m) => [m[1], m[2]]);
    assert.equal(switches.length, 2, at);
    assert.deepEqual(switches[0], switches[1], `${at}: the header and the sheet lead to two different pages`);
    // It does nothing without a script, so it is a script that shows it.
    assert.match(sheet, /<button class="sheet__row theme-toggle" type="button" role="switch" aria-checked="false" hidden>/, at);
  }
});

test('the bar says where the reader is, in the sheet when the page has no tab, and nowhere on the 404', () => {
  const parent = new Map([...detailPages(db), ...servicePages(db)].map((d) => [d.page, d.parent]));
  for (const { lang, page, at, doc } of everyPage) {
    const { tabs, sheet } = frame(doc);
    const marked = (html) => [...html.matchAll(/<a [^>]*?href="([^"]+)"[^>]*aria-current="(\w+)"/g)].map((m) => [m[1], m[2]]);
    const place = parent.get(page) ?? page;
    const here = PAGES.includes(place) ? [[pagePath(place, lang), place === page ? 'page' : 'true']] : [];
    assert.deepEqual(marked(sheet), here, `${at}: the sheet`);
    assert.deepEqual(marked(tabs), TABS.includes(place) ? here : [], `${at}: the tabs`);
    assert.equal(tabs.includes('is-here'), here.length > 0 && !TABS.includes(place), `${at}: the fifth tab`);
  }
});

/* WhatsApp is where a client in Saudi Arabia writes first. On a laptop the
   header has the names of the pages there. */
test('WhatsApp is one tap away in the header of a phone, and the icon has a name', () => {
  for (const { lang, at, doc } of everyPage) {
    const { contact, ui } = db.copy[lang];
    const link = doc.match(/<header[\s\S]*?<\/header>/)[0].match(/<a class="header__chat"[^>]*>/)?.[0] ?? '';
    assert.ok(unescape(link).includes(`href="${whatsappUrl(db.profile, contact.whatsappText)}"`), at);
    assert.ok(unescape(link).includes(`aria-label="${ui.whatsappMe} (${ui.opensInNewTab})"`), at);
  }
  assert.match(sheet('layout'), /\.header__chat[^{}]*\{ display: none; \}/);
});

test('an icon is decoration: hidden from a screen reader, beside a word or a name that says it', () => {
  for (const name of ICONS) assert.match(icon(name), new RegExp(`^<svg class="icon icon--${name}" viewBox="0 0 24 24" aria-hidden="true">.+</svg>$`));
  assert.throws(() => icon('nothing'), /nothing/);
  for (const { at, doc } of everyPage) {
    for (const [, tag, attrs, inside] of doc.matchAll(/<(a|button)\b([^>]*)>((?:(?!<\/\1>)[\s\S])*?<svg class="icon[\s\S]*?)<\/\1>/g)) {
      const said = inside.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim() || attrs.match(/aria-label="([^"]+)"/)?.[1];
      assert.ok(said, `${at}: a <${tag}> that is an icon and says nothing: ${attrs}`);
    }
  }
});

/* The sheet stands on every page, and an id it shared with a section would
   take the link to that section with it. */
test('no page uses an id twice', () => {
  for (const { at, doc } of everyPage) {
    const ids = [...doc.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], at);
  }
});

/* A rule of the phone that lays a card out once beat the one line that hides
   a card the filter leaves out, and every choice showed the whole list. */
test('nothing can show a card that the filter leaves out', () => {
  assert.match(sheet('gallery'), /\[data-filter-item\]\.is-filtered-out \{ display: none !important; \}/);
});

/* ------------------------------------------------ what folds on a phone */

/** Every fold of a page, as [what its label says, what it holds]. */
const foldsOf = (doc) => [...doc.matchAll(/<details class="fold[^"]*" open>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => [m[1].replace(/<[^>]+>/g, ''), m[2]]);
/** The few lines after a page that close its folds on a phone. */
const closer = (doc) => doc.split('</main>')[1]?.match(/^\n<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

/* The words are in the HTML and the fold is open there: without scripts, for a
   crawler and on a laptop nothing is folded at all. */
/* A reader who sets the browser's text to twice its size (WCAG 1.4.4) saw the
   lower half of a "3": the circle around the number of a step was 32 pixels
   wide whatever the size of the number. */
test('the circle around the number of a step grows with the number', () => {
  const rule = sheet('components').split('\n.steps__num {')[1].split('}')[0];
  assert.match(rule, /inline-size: 2rem;/);
  assert.match(rule, /block-size: 2rem;/);
  assert.match(rule, /font-size: 0\.85rem;/);
});

test('what folds on a phone is open in the HTML, behind words that say what is in it', () => {
  let found = 0;
  for (const { at, doc } of everyPage) {
    const folds = foldsOf(doc);
    assert.equal((doc.match(/class="fold[ "]/g) ?? []).length, folds.length, `${at}: a fold that is not an open <details>`);
    // "What I did there", three times over, tells nobody who hears them read out which job each one is.
    assert.equal(new Set(folds.map(([label]) => label)).size, folds.length, `${at}: two folds have one name`);
    for (const [label, inside] of folds) {
      assert.ok(label.trim().length > 3, `${at}: a fold with no words on it`);
      assert.ok(inside.replace(/<[^>]+>/g, '').trim().length > 40, `${at}: "${label}" folds next to nothing`);
    }
    assert.equal(closer(doc).includes("'.fold'"), folds.length > 0, `${at}: ${folds.length} folds and ${closer(doc) ? 'a' : 'no'} script to close them`);
    found += folds.length;
  }
  assert.ok(found > 0, 'no page folds anything, so this proves nothing');
});

test('a phone starts with its folds closed, but for the one the address asks for', () => {
  const run = (code, { phone: isPhone, hash, folds, byId = {} }) =>
    new Function('document', 'matchMedia', 'location', code)(
      { getElementById: (id) => byId[id] ?? null, querySelectorAll: () => folds },
      (query) => ({ matches: query === '(max-width: 767px)' && isPhone }),
      { hash },
    );
  const code = closer(files.get(pageFile('work', 'en')));
  const two = () => [{ open: true, contains: () => false }, { open: true, contains: () => false }];
  const named = (tag, holds) => ({ matches: (of) => of.split(/, ?/).includes(tag), contains: holds });

  const onPhone = two();
  run(code, { phone: true, hash: '', folds: onPhone });
  assert.deepEqual(onPhone.map((f) => f.open), [false, false]);

  const onLaptop = two();
  run(code, { phone: false, hash: '', folds: onLaptop });
  assert.deepEqual(onLaptop.map((f) => f.open), [true, true]);

  // The logo of an employer leads to the role: what he did there is open when it is reached.
  const asked = two();
  run(code, { phone: true, hash: '#khwarizm-frontend', folds: asked, byId: { 'khwarizm-frontend': named('li', (f) => f === asked[1]) } });
  assert.deepEqual(asked.map((f) => f.open), [false, true]);

  // A link that names a whole part of a page, or the page itself, asks for no fold in it.
  for (const whole of ['section', 'main']) {
    const all = two();
    run(code, { phone: true, hash: '#timeline', folds: all, byId: { timeline: named(whole, () => true) } });
    assert.deepEqual(all.map((f) => f.open), [false, false], whole);
  }

  // What stands inside a fold is on the screen when its address is followed.
  const within = two();
  const line = named('section', () => false);
  within[0].contains = (x) => x === line;
  run(code, { phone: true, hash: '#line', folds: within, byId: { line } });
  assert.deepEqual(within.map((f) => f.open), [true, false]);

  // An address nobody can read is no reason to leave them all open.
  const broken = two();
  run(code, { phone: true, hash: '#%E0%A4%A', folds: broken });
  assert.deepEqual(broken.map((f) => f.open), [false, false]);
});

/* An employer scrolls through the jobs first: what each was, where and when is
   always in view, and so are the first two things he did in the two newest
   and the first one in every other: a title over a closed fold read as an
   empty card. The two newest recommendations are told in full. */
test('on the experience page a fold never hides whose a job or a recommendation is, nor how the newest jobs begin', () => {
  for (const lang of LANGS) {
    const doc = files.get(pageFile('work', lang));
    const jobs = doc.split('<li id="').slice(1).map((part) => part.split('\n  </li>')[0]).filter((part) => part.includes('timeline__'));
    assert.equal(jobs.length, db.experience.length, lang);
    const { jobRest } = db.copy[lang].work;
    const lines = (html) => html.match(/<ul class="timeline__bullets">([\s\S]*?)<\/ul>/)?.[1].match(/<li>/g).length ?? 0;
    const newest = byCompany(db.experience).slice(0, 2).flatMap((g) => g.roles);
    jobs.forEach((job, i) => {
      const { id, bullets } = db.experience[i];
      const told = newest.includes(db.experience[i]) ? 2 : 1;
      if (bullets[lang].length <= told) return assert.deepEqual(foldsOf(job), [], `${lang}: ${id}`);
      const [[label, inside]] = foldsOf(job);
      const outside = job.split('<details')[0];
      assert.ok(label.startsWith(jobRest), `${lang}: ${id}: "${label}"`);
      assert.ok(outside.includes('timeline__period') && outside.includes('timeline__role') && outside.includes('timeline__org'), `${lang}: ${id} hides what it was`);
      assert.deepEqual([lines(outside), lines(inside)], [told, bullets[lang].length - told], `${lang}: ${id}`);
      assert.ok(inside.includes('class="badges"'), `${lang}: ${id}`);
    });

    const quotes = doc.split('<figure data-reveal class="quote"').slice(1).map((part) => part.split('</figure>')[0]);
    assert.equal(quotes.length, db.testimonials.length, lang);
    quotes.forEach((quote, i) => {
      assert.equal(foldsOf(quote).length, i >= 2 ? 1 : 0, `${lang}: ${db.testimonials[i].id}`);
      // The name comes before the words, so a folded recommendation still says who wrote it, in the order the keyboard goes.
      assert.ok(quote.indexOf('class="quote__author"') < quote.indexOf('<blockquote'), `${lang}: ${db.testimonials[i].id}`);
      assert.ok(!foldsOf(quote).some(([, inside]) => inside.includes('quote__author')), `${lang}: ${db.testimonials[i].id}`);
    });
  }
});

/* The next job he takes goes first and starts with a line or two, and an
   employer may give him a second role: "the rest of what I did" over a row of
   tools, or twice over with one name, is what the data must not bring. */
test('a job with little to tell folds nothing, and two roles at one employer fold under two names', () => {
  const [newest, ...before] = db.experience;
  const twice = before.find((x) => x.id === 'dfs-frontend');
  for (const lang of LANGS) {
    const { jobRest } = db.copy[lang].work;
    const short = { ...newest, bullets: { ...newest.bullets, [lang]: newest.bullets[lang].slice(0, 1) } };
    const second = { ...twice, id: 'a-second-role', role: { en: 'Another role', ar: '\u062f\u0648\u0631 \u0622\u062e\u0631' } };
    const html = workTimeline({ ...db, experience: [short, ...before.flatMap((x) => (x === twice ? [second, x] : [x]))] }, lang);
    const folds = foldsOf(html);
    assert.equal(folds.length, before.length + 1, `${lang}: a fold for each role but the short one`);
    assert.equal(new Set(folds.map(([label]) => label)).size, folds.length, `${lang}: ${folds.map(([label]) => label)}`);
    for (const [label, inside] of folds) assert.ok(label.startsWith(jobRest) && inside.includes('timeline__bullets'), `${lang}: "${label}" holds no word of it`);
    const [first] = html.split('<li id="').slice(1);
    assert.ok(first.startsWith(newest.id) && first.includes('class="badges"') && !first.includes('<details'), `${lang}: the tools of the short job`);
  }
});

/* The words of a job are told in two lists where a part of them folds, and on
   a laptop, where nothing folds, they read as one. */
test('the two halves of what he did in a job stand as one list on a laptop', () => {
  const css = sheet('components');
  assert.match(css.split('\n.timeline__bullets {')[1].split('}')[0], /gap: var\(--space-2\);/);
  assert.match(css, /\n\.timeline__bullets \+ \.fold > \.timeline__bullets \{ margin-block-start: var\(--space-2\); \}/);
});

/* Said three times over, "freelance" was a line of its own under the title,
   and "remote" stood twice in one line. */
test('the line under the title of a job repeats nothing, and no dot opens a row of it', () => {
  for (const lang of LANGS) {
    const jobs = pageOf('work', lang).split('<li id="').slice(1).map((part) => part.split('\n  </li>')[0]).filter((part) => part.includes('timeline__'));
    jobs.forEach((job, i) => {
      const x = db.experience[i];
      const line = unescape(job.match(/<p class="timeline__org">([\s\S]*?)<\/p>/)[1]);
      const parts = [...line.matchAll(/<span class="timeline__fact">([\s\S]*?)<\/span>(?=<span class="timeline__fact">|$)/g)].map((m) => m[1].replace(/<span class="visually-hidden">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/^ · /, '').trim());
      assert.ok(parts.length >= 2 && parts.length <= 4, `${lang}: ${x.id}: ${parts}`);
      assert.ok(parts.includes(x.location[lang]), `${lang}: ${x.id} does not say where`);
      const said = [x.role[lang], ...parts].map((p) => p.toLowerCase());
      said.forEach((p, n) => said.forEach((q, m) => assert.ok(n === m || !q.includes(p), `${lang}: ${x.id} says "${p}" and "${q}"`)));
      // Nothing is lost: what the line leaves out is in the title or in the place.
      for (const p of x.type[lang].split(' \u00b7 ')) assert.ok(said.some((q) => q.includes(p.toLowerCase())), `${lang}: ${x.id} lost "${p}"`);
    });
  }
});

/** The control under a long list: a phone shows its first rows until it is tapped. */
const restOf = (html) => [...html.matchAll(/<\/ul>\s*<details class="more-rows only-phone"><summary><span>([^<]+)<\/span><\/summary><\/details>/g)].map((m) => m[1]);

/* Thirteen certificates and nineteen accounts stood between a reader and what
   comes after them. Every row is in the list, in the HTML, on a laptop and for
   a browser that does not know the rule: the control only says how many rows
   a phone shows, and its words say how many there are. */
test('a phone shows the newest certificates and the first accounts, and the rest on a tap', () => {
  assert.match(phone, /\n\.creds--grid:has\(\+ \.more-rows:not\(\[open\]\)\) > :nth-child\(n \+ 5\),\n/);
  assert.match(phone, /\n\.linklist--grid:has\(\+ \.more-rows:not\(\[open\]\)\) > :nth-child\(n \+ 5 of :not\(\.linklist__direct\)\) \{ display: none; \}/);
  for (const lang of LANGS) {
    const { work, contact } = db.copy[lang];
    const certificates = sectionOf(pageOf('work', lang), 'credentials');
    const taken = db.credentials.filter((x) => x.kind === 'certification').length;
    assert.deepEqual(restOf(certificates), [`${work.allCertificates} (${taken})`], lang);
    assert.equal(certificates.match(/<li class="cred"/g).length, taken, lang);

    const links = sectionOf(pageOf('contact', lang), 'links');
    const accounts = db.profile.sameAs.filter((s) => s.url && s.contactChannel !== false);
    const platforms = accounts.filter((s) => s.group === 'freelance').length;
    assert.deepEqual(restOf(links), [`${contact.allProfiles} (${accounts.length - platforms})`, `${contact.allPlatforms} (${platforms})`], lang);
    // The ways that reach him himself are never among what waits for a tap.
    const direct = [...links.matchAll(/<li class="linklist__direct"><a href="([^"]+)"/g)].map((m) => unescape(m[1]).split(/[:?]/)[0]);
    assert.deepEqual([...direct].sort(), ['https', 'mailto', 'tel'], lang);
  }
});

test('a phone can call him from the top of the contact page', () => {
  for (const lang of LANGS) {
    const hero = pageOf('contact', lang).split('<section class="hero">')[1].split('</section>')[0];
    assert.ok(hero.includes(`<a class="btn btn--ghost only-phone" href="tel:${db.profile.phone}">${db.copy[lang].ui.callMe}</a>`), lang);
  }
});

/* Whoever opens the about page or the page of a system on a phone met no
   button before its very end, five screens down. */
test('the pages that opened with no button have one on a phone', () => {
  const systems = detailPages(db).filter((d) => d.kind === 'system').map((d) => d.page);
  assert.ok(systems.length > 5);
  for (const lang of LANGS) {
    for (const page of ['about', ...systems]) {
      const hero = pageOf(page, lang).split('<section class="hero">')[1].split('</section>')[0];
      const row = unescape(hero.split('<div class="hero__actions only-phone">')[1] ?? '');
      const wanted = page === 'about' ? [db.profile.cv[0].file, pagePath('contact', lang)] : [whatsappUrl(db.profile, db.copy[lang].contact.whatsappText), pagePath('contact', lang)];
      for (const to of wanted) assert.ok(row.includes(to), `${lang}/${page}: no way to ${to}`);
    }
  }
});

/* A shop owner passed two and a half screens of drawings to learn what a
   system changes. The result follows what the system does, the steps stay in
   the open, and each drawing waits for a tap. */
test('on the page of a system the result comes before how it is built, and the drawings fold', () => {
  assert.match(phone, /\n\.detail__part:has\(> \.detail__steps\), \.detail__part:has\(\.canvas-shot\) \{ order: 1; \}/);
  for (const lang of LANGS) {
    const { detail, ui } = db.copy[lang];
    for (const d of detailPages(db)) {
      const doc = pageOf(d.page, lang);
      const steps = doc.includes('detail__steps');
      const folds = foldsOf(doc);
      const drawn = folds.filter(([, inside]) => /<svg class="wf"|<figure class="canvas-shot/.test(inside));
      const pictures = (doc.match(/<svg class="wf"/g) ?? []).length + (doc.match(/<figure class="canvas-shot/g) ?? []).length;
      assert.equal(drawn.length, pictures, `${lang}/${d.page}: a drawing that is always open`);
      if (!steps) continue;
      assert.equal(folds[0][0], detail.seeDiagram, `${lang}/${d.page}`);
      assert.ok(folds[0][1].includes(unescape(detail.diagramNote)) || folds[0][1].includes('detail__note'), `${lang}/${d.page}: the note is with the drawing`);
      // How to read the drawing is told beside it, not four lines before the steps of a drawing that is closed.
      assert.ok(unescape(folds[0][1]).includes(`<p class="detail__note only-phone">${detail.howNote}</p>`), `${lang}/${d.page}: how to read the drawing`);
      assert.ok(!folds.some(([, inside]) => inside.includes('detail__steps') || inside.includes('detail__outcome')), `${lang}/${d.page}: the steps or the result fold`);
      assert.equal(folds[1][0], `${ui.details}: ${ui.canvasCaption}`, `${lang}/${d.page}`);
    }
  }
});

test('the words on how to read a drawing are not told twice on a phone', () => {
  assert.match(phone, /\n\.detail__part:has\(> \.detail__steps\) :is\(\.section__lead, \.detail__lead\) \{ display: none; \}/);
});

test('a principle of the about page is its title on a phone, and its words on a tap', () => {
  for (const lang of LANGS) {
    const cards = articles(sectionOf(pageOf('about', lang), 'principles'));
    cards.forEach((card, i) => {
      const { title, body } = db.copy[lang].about.principles[i];
      const [[label, inside]] = foldsOf(card);
      assert.ok(unescape(card.split('<details')[0]).includes(`>${title}</h3>`), `${lang}: ${title}`);
      assert.equal(unescape(label), `${db.copy[lang].ui.details}: ${title}`);
      assert.ok(unescape(inside.replace(/<[^>]+>/g, '')).includes(body.slice(0, 40)), `${lang}: ${title}`);
    });
  }
});

/* A phone on its side is a wide window: what is closed is shown there by the
   stylesheet and stays closed, so the page is as short as it was once the
   phone stands again. A browser that cannot do that keeps the label of a
   closed fold: it is the only way to open it. */
test('a wide window shows no trace of a fold, closed or open', () => {
  const wide = sheet('layout').split('@media (min-width: 768px), print {').slice(1).map((part) => part.split('\n}')[0]).join('\n');
  assert.match(wide, /\n {2}\.fold > summary \{ display: none; \}/);
  assert.match(wide, /\n {2}\.fold,\n {2}\.fold::details-content \{ display: contents; content-visibility: visible; \}/);
  const [, without] = wide.split('@supports not selector(::details-content) {');
  assert.match(without, /\.fold \{ display: grid;/);
  assert.match(without, /\.fold:not\(\[open\]\) > summary \{ display: flex; \}/);
  assert.match(sheet('components'), /\.quote__author:first-child \{ order: 1; \}/);
});

/* Eleven more websites under a website were almost half of its page. A phone
   shows four and the way to the list, which has them all. */
test('a phone shows four of the other things of a kind, and then the way to the whole list', () => {
  assert.match(phone, /\n:is\(#more, #more-systems\) \.grid > \.card:nth-child\(n \+ 5\) \{ display: none; \}/);
  let long = 0;
  for (const lang of LANGS) {
    for (const [kind, label] of [['projects', 'allProjects'], ['automation', 'allSystems'], ['showcase', 'allSites']]) {
      for (const page of sitePages(db).filter((p) => p.startsWith(`${kind}/`))) {
        const doc = files.get(pageFile(page, lang));
        for (const id of ['more', 'more-systems']) {
          const part = doc.split(`<section class="section" id="${id}">`)[1]?.split('</section>')[0];
          if (!part) continue;
          const cards = part.split('<article').length - 1;
          const all = part.match(/<a class="more-all" href="([^"]+)">([^<]+)</);
          assert.equal(Boolean(all), cards > 4, `${lang}/${page} #${id}: ${cards} cards`);
          if (!all) continue;
          long += 1;
          const to = id === 'more-systems' ? ['automation', 'allSystems'] : [kind, label];
          assert.equal(all[1], pagePath(to[0], lang), `${lang}/${page} #${id}`);
          assert.equal(all[2].trim(), db.copy[lang].ui[to[1]], `${lang}/${page} #${id}`);
        }
      }
    }
  }
  assert.ok(long > 0, 'no page has more than four, so this proves nothing');
  // On a wide screen all of them are there, and the link would lead to what is already on the page.
  assert.match(sheet('layout'), /\n\.more-all \{ display: none; \}/);
});

/* ------------------------------------------------ what a phone opens with */

/** A page of one language, by its key. */
const pageOf = (page, lang) => files.get(pageFile(page, lang));
/** One section of a page, up to the next one. */
const sectionOf = (doc, id) => doc.split(`<section class="section" id="${id}">`)[1].split('</section>')[0];
const articles = (html) => html.split('<article').slice(1).map((part) => part.split('</article>')[0]);
/** The newest site of each kind and one more shop, in the order of the data. */
const opening = () => {
  const left = { people: 1, companies: 1, shops: 2 };
  return db.showcase.sites.filter((s) => (left[s.segment] -= 1) >= 0);
};

/* A shop owner knows a picture of a website at once, and the pictures stood
   fifteen screens down. They now stand right under the buttons, and the
   section a laptop shows them in is not shown a second time. */
test('a phone opens the home page with four sites he built, the newest first', () => {
  const sites = opening();
  assert.equal(sites.length, 4);
  assert.equal(sites[0].id, db.showcase.sites[0].id, 'the newest site does not lead');
  for (const lang of LANGS) {
    const hero = pageOf('', lang).split('<section class="hero">')[1].split('</section>')[0];
    const shelf = hero.split('<div class="only-phone hero__shelf">')[1];
    assert.ok(hero.indexOf('hero__actions') < hero.indexOf('hero__shelf'), `${lang}: the buttons come first`);
    const cards = [...shelf.matchAll(/<a class="shot" href="([^"]+)">\s*<img src="([^"]+)" alt="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(cards, sites.map((s) => [pagePath(`showcase/${s.id}`, lang), `/${s.images.phone}`]), lang);
    for (const s of sites) assert.ok(unescape(shelf).includes(`>${s.name[lang]}</span>`) && unescape(shelf).includes(`>${s.role[lang]}</span>`), `${lang}: ${s.id}`);
    assert.ok(shelf.includes(`href="${pagePath('showcase', lang)}"`), `${lang}: no way to all of them`);
  }
  assert.match(phone, /\n\[data-page='home'\] #showcase \{ display: none; \}/);
});

/* The four pictures were one link to the top of the list: whoever tapped the
   restaurant landed on another client, five swipes above it. */
test('the websites page shows the same four, each leading to its page, over the way down to its list', () => {
  for (const lang of LANGS) {
    const doc = pageOf('showcase', lang);
    const shots = doc.match(/<ul class="only-phone jump__shots">[\s\S]*?<\/ul>/)[0];
    const links = [...shots.matchAll(/<li><a href="([^"]+)"><img src="([^"]+)" alt="([^"]+)"/g)].map((m) => [m[1], m[2], unescape(m[3]).includes('Nour')]);
    assert.deepEqual(links, opening().map((s) => [pagePath(`showcase/${s.id}`, lang), `/${s.images.phone}`, false]), lang);
    const jump = doc.match(/<a class="only-phone jump" href="#sites">[\s\S]*?<\/a>/)[0];
    assert.ok(jump.includes(db.copy[lang].ui.allSites) && doc.includes('id="sites"'), lang);
    assert.ok(doc.indexOf(shots) < doc.indexOf(jump), lang);
    const systems = pageOf('automation', lang);
    assert.ok(systems.includes('<a class="only-phone jump" href="#systems">') && systems.includes('id="systems"'), lang);
  }
});

/* Three offers of two paragraphs each were a quarter of the home page. The
   example and the first step wait for a tap; the job, the prices and every
   way on do not. */
test('an offer folds its example and how he starts, and nothing a client decides by', () => {
  for (const lang of LANGS) {
    const cards = articles(sectionOf(pageOf('', lang), 'offers'));
    cards.forEach((card, i) => {
      const offer = db.copy[lang].home.offers[i];
      const [[label, inside]] = foldsOf(card);
      const open = unescape(card.replace(/<details[\s\S]*?<\/details>/g, ''));
      assert.equal(label, `${db.copy[lang].ui.offerFold}: ${offer.title}`, lang);
      for (const part of ['example', 'next']) assert.ok(unescape(inside).includes(offer[part]), `${lang}: ${offer.id} shows its ${part}`);
      for (const part of ['title', 'body', 'prices', 'cta']) if (offer[part]) assert.ok(open.includes(offer[part]), `${lang}: ${offer.id} folds its ${part}`);
      assert.ok(open.includes('service-links'), `${lang}: ${offer.id} folds the way to its services`);
      // The way to the prices is a row among names of pages, so it is a name as well.
      if (offer.prices) assert.ok(offer.prices.length < 24 && !/[.\d]/.test(offer.prices), `${lang}: "${offer.prices}"`);
    });
  }
});

/* "494 automated tests" of what? The figures come from two products and stood
   on a phone with the name of neither. */
test('a figure on the home page says which product it counts', () => {
  for (const lang of LANGS) {
    const items = sectionOf(pageOf('', lang), 'proof').split('<li class="proof__item">').slice(1);
    const products = items.map((item) => item.match(/<span class="proof__of only-phone">([^<]+)<\/span>/)?.[1] ?? null);
    const owners = items.map((item) => {
      const value = unescape(item.match(/data-count>([^<]+)</)[1]);
      const label = unescape(item.match(/<span class="proof__label">([^<]+)</)[1]);
      return db.projects.find((p) => p.metrics?.some((m) => m.value === value && m.label[lang] === label))?.name ?? null;
    });
    assert.deepEqual(products, owners, lang);
    assert.ok(products.filter(Boolean).length >= 4, lang);
  }
});

/* The link beside two recommendations was called "Experience" and opened a
   list of jobs; the other recommendations stood four swipes further down. */
test('the link beside the recommendations opens all of them', () => {
  for (const lang of LANGS) {
    const head = sectionOf(pageOf('', lang), 'quotes').split('<div class="grid')[0];
    assert.deepEqual([...new Set(hrefs(head))], [`${pagePath('work', lang)}#testimonials`], lang);
    assert.ok(head.includes(`>${db.copy[lang].ui.allQuotes}<`), lang);
    assert.ok(pageOf('work', lang).includes('id="testimonials"'), lang);
  }
});

/* A recruiter had two taps and eight swipes to the certificates, and nothing
   at the top of the page said they are there. */
test('the experience page says at its top what it holds, and leads there', () => {
  for (const lang of LANGS) {
    const { work, ui } = db.copy[lang];
    const doc = pageOf('work', lang);
    const nav = doc.match(/<nav class="only-phone jumps" aria-label="([^"]+)">([\s\S]*?)<\/nav>/);
    assert.equal(nav?.[1], ui.onThisPage, lang);
    const parts = ['timeline', 'testimonials', 'credentials', 'education'];
    assert.deepEqual(hrefs(nav[2]), parts.map((id) => `#${id}`), lang);
    assert.deepEqual([...nav[2].matchAll(/>([^<>]+)<\/a>/g)].map((m) => unescape(m[1])), parts.map((id) => work[`${id}Title`]), lang);
    for (const id of parts) assert.ok(doc.includes(`id="${id}"`), `${lang}: #${id}`);
  }
});

/* Two screens of even grey text before the first heading: most readers of a
   phone skipped the good first paragraph with the rest. */
test('the story on the about page opens with its first paragraph, and the rest is a tap away', () => {
  for (const lang of LANGS) {
    const { body, storyMore } = db.copy[lang].about;
    const story = pageOf('about', lang).split('<div class="narrative">')[1].split('</section>')[0];
    const [[label, inside]] = foldsOf(story);
    const plain = (html) => unescape(html.replace(/<[^>]+>/g, ''));
    assert.equal(label, storyMore, lang);
    assert.ok(plain(story.split('<details')[0]).includes(body[0].slice(0, 60)), lang);
    for (const p of body.slice(1)) assert.ok(plain(inside).includes(p.slice(0, 40)), `${lang}: "${p.slice(0, 40)}"`);
  }
});

/* On a phone a system is a row: its status, its name and what it changed. The
   words stand in the card a second time for a laptop, which shows all of it.
   Two of the sixteen used to break the list: one with a drawing across the
   whole row, and one, the smallest, with every word it had. */
test('every system on a phone is the same row, and says what it changed', () => {
  for (const lang of LANGS) {
    const cards = articles(pageOf('automation', lang)).filter((c) => c.includes('data-filter-item'));
    assert.equal(cards.length, db.workflows.length, lang);
    for (const w of db.workflows) {
      const card = unescape(cards.find((c) => c.includes(` id="${w.id}"`)));
      const drawn = card.match(/<svg class="glyph"[\s\S]*?<\/svg>/g) ?? [];
      assert.equal(drawn.length, w.flow ? 1 : 0, `${lang}: ${w.id}`);
      const line = card.match(/<p class="system__line">([\s\S]*?)<\/p>/)[1];
      assert.equal(line.replace(/<[^>]+>/g, ''), w.outcome[lang], `${lang}: ${w.id}`);
      assert.ok(!card.includes('class="cover"'), `${lang}: ${w.id} opens with a drawing of its own`);
      // One with no page of its own has the rest of its words in the row, a tap away.
      const folds = foldsOf(card);
      assert.equal(folds.length, card.includes('card__foot') ? 0 : 1, `${lang}: ${w.id}`);
      if (!folds.length) continue;
      assert.equal(folds[0][0], `${db.copy[lang].detail.how}: ${w.name[lang]}`, `${lang}: ${w.id}`);
      for (const h of w.highlights[lang].slice(0, 3)) assert.ok(folds[0][1].includes(h.slice(0, 30)), `${lang}: ${w.id}: "${h.slice(0, 30)}"`);
    }
  }
  assert.ok(!/\.system:not\(:has\(> \.card__foot\)\)/.test(phone), 'a row that keeps every word again');
});

/* Twelve projects looked alike on a phone: the button that says "private
   beta" is on a laptop only, and two small tools said nowhere what they are. */
test('a project says where it stands, on its card on a phone and on its own page', () => {
  const silent = [];
  for (const p of db.projects) {
    const status = productStatus(db, p);
    // What an engine is, its product is: the data says it once.
    if (engineOf(db, p)) assert.equal(p.status, undefined, `${p.id} has a status of its own beside the one of its engine`);
    if (!status) silent.push(p.id);
    for (const lang of LANGS) {
      const said = status ? `<span class="status status--${status} only-phone">${db.copy[lang].ui.status[status]}</span>` : null;
      const card = articles(pageOf('projects', lang)).find((a) => a.includes(` id="${p.id}"`));
      const facts = pageOf(`projects/${p.id}`, lang).match(/<p class="card__meta detail__meta">[\s\S]*?<\/p>/)[0];
      for (const [where, html] of [['card', card], ['page', facts]]) {
        assert.equal(/class="status /.test(html), Boolean(said), `${lang}: the ${where} of ${p.id}`);
        if (said) assert.ok(html.replace(' only-phone', '').includes(said.replace(' only-phone', '')), `${lang}: the ${where} of ${p.id}`);
      }
    }
  }
  // One was built for the inside of a company, which its kind says, and one has left the store it was on.
  assert.deepEqual(silent, ['dfs-dashboard', 'goldentag']);
});

/* The two products he puts forward showed a drawing of nodes on their cards,
   and the least of the small tools a figure in the largest type. */
test('the card of a product with no picture opens with its two best figures', () => {
  const shown = {};
  for (const lang of LANGS) {
    for (const card of articles(pageOf('projects', lang)).filter((a) => a.includes('card--summary'))) {
      const id = card.match(/ id="([^"]+)"/)[1];
      const p = db.projects.find((x) => x.id === id);
      const best = [...card.matchAll(/<li class="proof__item is-best"><span class="proof__value" data-count>([^<]+)</g)].map((m) => unescape(m[1]).replace('&lt;', '<'));
      assert.ok(!card.includes('class="cover"'), `${lang}: ${id}`);
      if (p.images) assert.deepEqual(best, [], `${lang}: ${id} has a picture`);
      else shown[id] = best;
      for (const value of best) assert.ok(p.metrics.some((m) => m.value === value), `${lang}: ${id}: ${value}`);
    }
  }
  assert.deepEqual(shown['smart-scanner'], ['494', '~10']);
  assert.deepEqual(shown['cv-screener'], ['1,189', '5,000']);
  for (const id of ['business-card-extractor', 'mcp-search-server']) assert.deepEqual(shown[id], [], id);
  assert.match(phone, /\n\.card--summary \.proof:not\(:has\(\.is-best\)\), \.card--summary \.proof__item:not\(\.is-best\) \{ display: none; \}/);
});

/* The first question of whoever reads a project, what did you do, was
   answered two swipes down, and three on the page of Circle. */
test('the page of a project says his role in its first lines on a phone, and once', () => {
  for (const lang of LANGS) {
    for (const p of db.projects) {
      const doc = pageOf(`projects/${p.id}`, lang);
      const hero = unescape(doc.split('<section class="hero">')[1].split('</section>')[0]);
      const line = hero.match(/<p class="hero__role only-phone">([\s\S]*?)<\/p>/)?.[1].replace(/<span class="visually-hidden">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '');
      assert.equal(line, `${db.copy[lang].ui.role}: ${p.role[lang]}`, `${lang}: ${p.id}`);
      assert.match(doc, /<h2 class="detail__title detail__role">[^<]+<\/h2>\s*<p class="detail__text detail__role">/, `${lang}: ${p.id}`);
    }
  }
  assert.match(phone, /\n\.detail__role \{ display: none; \}/);
});

/* The button of the product he puts forward opens a sign-in form, and nothing
   said so before the tap. */
test('a product in private beta says at its button that it needs an account, and how to see it', () => {
  let betas = 0;
  for (const lang of LANGS) {
    const { ui, contact } = db.copy[lang];
    for (const p of db.projects) {
      const hero = unescape(pageOf(`projects/${p.id}`, lang).split('<section class="hero">')[1].split('</section>')[0]);
      const beta = productStatus(db, p) === 'beta' && Boolean(p.url);
      betas += beta;
      assert.equal(hero.includes(ui.betaNote), beta, `${lang}: ${p.id}`);
      if (!beta) continue;
      const [, to, words] = hero.match(/<p class="hero__note hero__note--after">[^<]+<a href="([^"]+)"[^>]*>([^<]+)</);
      assert.equal(words, ui.betaAsk, lang);
      assert.equal(to, whatsappUrl(db.profile, contact.whatsappText), lang);
      assert.ok(hero.indexOf('hero__actions') < hero.indexOf('hero__note--after'), lang);
    }
  }
  assert.equal(betas, 2, 'no product is in beta, so this proves nothing');
});

/* The page that sells a restaurant its website showed no picture of one. */
test('a service proved by websites shows them, and a price stands under its own name', () => {
  let withDemo = 0;
  for (const lang of LANGS) {
    const { services, ui } = db.copy[lang];
    for (const s of servicePages(db)) {
      const doc = pageOf(s.page, lang);
      const at = `${lang}/${s.page}`;
      const hero = doc.split('<section class="hero">')[1].split('</section>')[0];
      const demo = serviceDemo(db, s);
      const shot = (site) => `<img class="only-phone" src="/${site.images.phone}" alt="`;
      assert.equal(hero.includes('<img'), Boolean(demo), at);
      if (demo) {
        withDemo += 1;
        const link = hero.match(/<p class="hero__note hero__note--after">[^<]*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
        assert.ok(link[1] === demo.url && link[2].includes(shot(demo)) && unescape(link[2]).includes(demo.name[lang]), at);
      }
      const rows = articles(sectionOf(doc, 'work'));
      serviceProofs(db, s).forEach((proof, i) => assert.equal(rows[i].includes('<img'), proof.kind === 'site' && rows[i].includes(shot(proof.entry)), `${at}: ${proof.id}`));

      // "How it is priced" over a fixed price sounded like "it depends".
      const title = s.entry.pricing === 'plans' ? services.plansTitle : services.pricingTitle;
      assert.ok(unescape(sectionOf(doc, 'pricing')).includes(`<h2>${title}</h2>`), at);
      for (const [, words] of doc.matchAll(/<p class="card__go"><a href="#pricing">([^<]+)<\/a><\/p>/g)) assert.equal(unescape(words), title, at);
    }
    assert.ok(ui.status.concept, lang);
  }
  assert.ok(withDemo >= 4, 'no service has a site to show, so this proves nothing');
});

test('a product a phone has already told among the systems is not shown to it twice', () => {
  for (const lang of LANGS) {
    const doc = pageOf('', lang);
    const systems = hrefs(sectionOf(doc, 'automation')).map((to) => to.split('#')[0]);
    for (const card of articles(sectionOf(doc, 'projects'))) {
      assert.equal(card.includes('is-told'), systems.includes(hrefs(card)[0]), `${lang}: ${hrefs(card)[0]}`);
    }
  }
  assert.match(phone, /\n\[data-page='home'\] #projects \.is-told \{ display: none; \}/);
});

/* Whoever comes from a search lands on a service page, and the cookie row lay
   over its two buttons on a first visit. They now follow the heading, and the
   paragraph follows them. What is moved holds nothing to tap: the keyboard
   goes through the page in the order it is seen in. */
test('on a service page the ways to write to him come right after the heading', () => {
  assert.match(rule("[data-page='service'] .hero .container"), /display: flex; flex-direction: column;/);
  assert.match(rule("[data-page='service'] .hero :is(.hero__headline, .hero__note)"), /order: 1;/);
  for (const lang of LANGS) {
    for (const s of servicePages(db)) {
      const hero = pageOf(s.page, lang).split('<section class="hero">')[1].split('</section>')[0];
      const moved = [...hero.matchAll(/<p class="hero__headline[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
      assert.ok(moved.length > 0, `${lang}/${s.page}: no paragraph`);
      for (const words of moved) assert.ok(!/<a |<button/.test(words), `${lang}/${s.page}: a link that is seen after the buttons and reached before them`);
    }
  }
});

/* A column of a grid is as wide as the longest word in it, unless it is told
   that it may be narrower: with text at twice its size one such word pushed
   the whole page sideways. */
test('a panel of rows is never wider than the phone', () => {
  const panel = phone.split('\n').find((line) => line.startsWith(':is(.creds--grid, .systems, ') && line.endsWith(') {'));
  assert.ok(panel, 'no rule for the panels');
  assert.match(phone.split(`\n${panel}`)[1].split('}')[0], /grid-template-columns: minmax\(0, 1fr\);/);
});

/* A recruiter saw thirteen numbers and no way to check one. Twelve of them
   open the page of Coursera that says whose they are. */
test('a certificate opens the page that confirms it, and one without such a page is no link', () => {
  for (const lang of LANGS) {
    const { ui } = db.copy[lang];
    const rows = sectionOf(pageOf('work', lang), 'credentials').split('<li class="cred"').slice(1).map((part) => part.split('</li>')[0]);
    const certificates = db.credentials.filter((x) => x.kind === 'certification');
    assert.equal(rows.length, certificates.length, lang);
    certificates.forEach((x, i) => {
      const link = rows[i].match(/<a class="cred__check" href="([^"]+)" target="_blank" rel="noopener noreferrer">([\s\S]*?)<\/a>/);
      assert.equal(link?.[1] ?? null, x.url, `${lang}: ${x.id}`);
      if (!x.url) return;
      const said = unescape(link[2].replace(/<[^>]+>/g, ''));
      assert.ok(said.includes(x.credentialId) && said.includes(ui.opensInNewTab), `${lang}: ${x.id}: "${said}"`);
    });
  }
});

/* Who gave a certificate stood over its date where the reader's text is large. */
test('a certificate is told on as many lines as its words need', () => {
  assert.match(rule('.creds--grid .cred'), /display: flex; flex-flow: row wrap;/);
});

/* In an Arabic line two Latin names around a dot change places: the title of
   one recommender read as "noon · Codeforces Master" run together. Each part
   of a title is set apart from the sentence around it. */
test('the parts of the title of a recommender keep their order in both languages', () => {
  let split = 0;
  for (const lang of LANGS) {
    const shown = [pageOf('work', lang), pageOf('', lang)].map((doc) => [...doc.matchAll(/<span class="quote__role"[^>]*>([\s\S]*?)<\/span><\/?(?:span|figcaption)/g)].map((m) => m[1]));
    assert.equal(shown[0].length, db.testimonials.length, lang);
    for (const role of shown.flat()) {
      const said = unescape(role.replace(/<[^>]+>/g, ''));
      const parts = said.split(' \u00b7 ');
      assert.deepEqual([...role.matchAll(/<bdi>([\s\S]*?)<\/bdi>/g)].map((m) => unescape(m[1].replace(/<[^>]+>/g, ''))), parts, `${lang}: ${said}`);
      if (parts.length > 1) split += 1;
    }
  }
  assert.ok(split > 0, 'no title has two parts, so this proves nothing');
});

/* The words stood in the phone's own font first, and when the site's font
   came a line was gone and the whole page jumped under the thumb. */
test('a page asks for the typeface of its first screen together with its stylesheets', () => {
  const named = [...sheet('fonts').matchAll(/font-family: '([^']+)';[^}]*?font-weight: ([\d ]+);[^}]*?url\('([^']+)'\)[^}]*?unicode-range: ([^;]+);/g)].map(([, family, weight, url, range]) => ({ family, weight, url, range }));
  const wanted = {
    en: named.filter((f) => f.family === 'Figtree' && f.range.includes('U+0000-00FF')),
    ar: named.filter((f) => f.family === 'IBM Plex Sans Arabic' && ['400', '700'].includes(f.weight) && f.range.includes('U+0600-06FF')),
  };
  assert.deepEqual([wanted.en.length, wanted.ar.length], [1, 2]);
  for (const { at, lang, doc } of everyPage) {
    const head = doc.split('</head>')[0];
    // Letter for letter the address in the stylesheet: another one would be a second download.
    const early = [...head.matchAll(/<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin>/g)].map((m) => m[1]);
    assert.deepEqual(early.sort(), wanted[lang].map((f) => f.url).sort(), at);
    assert.ok(head.indexOf('rel="preload"') < head.indexOf('rel="stylesheet"'), `${at}: asked for after the stylesheets`);
  }
});

/* A recruiter who printed the experience page got blank sheets: what appears
   on scroll had not appeared, a heading painted with a gradient has no colour
   of its own on paper, and the tab bar lay over the text of every sheet. */
test('a printed page holds the words of the page', () => {
  const paper = sheet('responsive').split('@media print {')[1]?.split('\n}')[0] ?? '';
  assert.match(paper, /\[data-reveal\] \{ opacity: 1 !important; transform: none !important; \}/);
  assert.match(paper, /:is\(h1, \.proof__value, \.figure__value, \.card__index\) \{ background: none !important; color: inherit !important; \}/);
  for (const part of ['.site-header', '.mobile-tabs', '.consent', '.site-bg']) assert.ok(paper.split(' { display: none !important; }')[0].includes(part), `${part} is printed`);
  // The night is for a screen: on paper its light words would have no ground, and its dark ground takes the ink.
  assert.match(sheet('tokens'), /\n@media screen \{\n {2}:root\[data-theme='dark'\] \{/);
  assert.match(sheet('logos'), /\n@media screen \{\n(?: {2}:root\[data-theme='dark'\] \.logos__img--(?:light|dark) \{[^}]*\}\n){2}\}/);
  // The logos pass by on a screen, and stand in a list on paper.
  assert.match(sheet('logos'), /\n@media screen and \(prefers-reduced-motion: no-preference\) \{\n {2}@supports \(inline-size: 1cqi\)/);
  // A fold is laid out as on a wide screen, where there is none.
  assert.match(sheet('layout'), /\n@media \(min-width: 768px\), print \{\n(?:[^}]*\}){0,3}[^}]*\.fold::details-content/);
  // A drawing wider than the sheet lost its last steps, and an address nobody can tap lost its end.
  assert.match(paper, /:is\(\.wf, \.canvas-shot__scroll img\) \{ inline-size: auto; min-inline-size: 0; max-inline-size: 100%; block-size: auto; \}/);
  assert.match(paper, /\.linklist \.value \{ overflow: visible; overflow-wrap: anywhere; white-space: normal; \}/);
  // What is closed is not printed, neither a fold of the phone nor the answer to a question.
  const listeners = {};
  const folds = [{ open: false }, { open: true }];
  const page = { querySelectorAll: (of) => { assert.equal(of, 'main details:not([open])'); return folds.filter((f) => !f.open); } };
  new Function('window', 'document', printing())({ addEventListener: (name, fn) => { listeners[name] = fn; } }, page);
  listeners.beforeprint();
  assert.deepEqual(folds.map((f) => f.open), [true, true]);
  listeners.afterprint();
  assert.deepEqual(folds.map((f) => f.open), [false, true]);
});

/** The few lines of main.js that open the folds of a page while it is printed. */
const printing = () => readFileSync('assets/js/main.js', 'utf8').replace(/\r\n/g, '\n').match(/\nfunction initPrint\(\) \{\n([\s\S]*?)\n\}/)?.[1] ?? '';

/* What is written into a page for a phone must never appear on a laptop. */
test('what only a phone shows is out of the layout of every wider window', () => {
  const layout = sheet('layout');
  const hidden = layout.match(/\n((?:\.[\w-]+,\n)+\.sheet) \{ display: none; \}/)[1].split(',\n');
  assert.deepEqual(hidden, ['.only-phone', '.header__chat', '.offer__icon', '.system__line', '.glyph', '.cover', '.sheet']);
  assert.match(layout, /@media \(min-width: 768px\), print \{\n[^}]*\.only-phone \{ display: none !important; \}/);
});

/* ------------------------------------------- what main.js does on a phone */

/** One function of main.js, as it is written there. */
const part = (name) => readFileSync('assets/js/main.js', 'utf8').replace(/\r\n/g, '\n').match(new RegExp(`\\n(function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?\\n\\})`))?.[1] ?? assert.fail(`main.js has no ${name}`);
/** Starts a part on a page made of a few objects, with the helpers it calls. */
const start = (name, page, helpers = []) => new Function(...Object.keys(page), `${[...helpers, name].map(part).join('\n')}\n${name}();`)(...Object.values(page));
/** A document, a window or an element that remembers who listens to it. */
const listening = (rest = {}) => {
  const on = {};
  return { on, addEventListener: (name, fn) => { on[name] = fn; }, ...rest };
};
/** An element that finds itself, or what it stands in, by a class or an attribute. */
const standing = (known, rest = {}) => ({ closest: (of) => (of.split(', ').some((one) => known.includes(one)) ? true : null), ...rest });

/* Every tap on a filter that had stuck to the top moved the page 59 pixels
   and brought the header back over it: bringing the button into view scrolls
   the page as well as the row. On the automation page a tap moved it by 291,
   for what was measured there is hidden on a phone. */
test('a filter moves the page to the start of its list once it has stuck, and never otherwise', () => {
  const tap = (top, { position = 'sticky', left = 40 } = {}) => {
    const moved = [];
    const button = { dataset: { filter: 'people' }, setAttribute() {}, scrollIntoView: () => moved.push('the page, for the button'), getBoundingClientRect: () => ({ left, right: left + 80 }) };
    const bar = listening({
      style: { setProperty() {} },
      querySelectorAll: () => [button],
      getBoundingClientRect: () => ({ top, bottom: top + 57, left: 0, right: 390 }),
      scrollBy: ({ left: by }) => moved.push(`the row, ${by}`),
      parentElement: { scrollIntoView: ({ block }) => moved.push(`the page, to the ${block} of the list`) },
      // The legend of the automation page: on a phone it is not laid out.
      nextElementSibling: { getBoundingClientRect: () => ({ top: 0, bottom: 0 }) },
    });
    Object.assign(button, { parentElement: bar, closest: () => button });
    const document = listening({ querySelector: () => bar, querySelectorAll: () => [], getElementById: () => null });
    start('initFilters', { document, window: listening(), location: { hash: '' }, getComputedStyle: () => ({ position, scrollPaddingLeft: '20px', scrollPaddingRight: '32px' }) }, ['named', 'slideTo']);
    bar.on.click({ target: button });
    return moved;
  };
  assert.deepEqual(tap(350), [], 'the bar is still in the middle of the screen');
  assert.deepEqual(tap(0), ['the page, to the start of the list']);
  assert.deepEqual(tap(0, { left: 330 }), ['the page, to the start of the list', 'the row, 52'], 'a button cut at the far edge');
  assert.deepEqual(tap(200, { left: -30 }), ['the row, -50'], 'a button cut at the near edge');
  assert.deepEqual(tap(0, { position: 'static' }), [], 'a laptop');
});

/* A card that a keyboard reaches was brought into view on the websites shelf
   and not on the two others: every second project stood almost off the screen. */
test('a card or a filter the keyboard reaches is brought whole into its row, and the page stays', () => {
  const rows = ['.shelf > *', '#quotes .grid > *', "[data-page='home'] #projects .grid > *", '.filter'];
  const shelves = phone.match(/\n:is\(([^\n]+)\) \{\n {2}position: relative;\n {2}display: flex;/)[1].split(', ').map((row) => `${row} > *`);
  assert.deepEqual([...shelves, '.filter'], rows, 'a row that goes sideways is not among them');
  const moved = [];
  const row = { getBoundingClientRect: () => ({ left: 0, right: 390 }), scrollBy: (how) => moved.push(how) };
  const card = { parentElement: row, getBoundingClientRect: () => ({ left: 328, right: 625 }) };
  const reach = (known, { matches = true } = {}) => {
    const document = listening();
    start('initTouch', { document, PHONE: { matches }, getComputedStyle: () => ({ scrollPaddingLeft: '20px', scrollPaddingRight: '20px' }) }, ['slideTo']);
    document.on.focusin({ target: { matches: (of) => of === ':focus-visible', closest: (of) => (of.split(', ').includes(known) ? card : null) } });
    return moved.splice(0);
  };
  for (const known of rows) assert.deepEqual(reach(known), [{ left: 255, behavior: 'instant' }], known);
  assert.deepEqual(reach('.card'), []);
  assert.deepEqual(reach(rows[0], { matches: false }), [], 'a laptop has no such rows');
});

/* The sheet is the last thing in the page, so a Tab past its end left the
   document first, and the sheet stayed over the links that had the focus. */
test('the sheet closes as soon as the focus is neither in it nor on its button', () => {
  let open = true;
  const shown = standing([], { matches: () => open, hidePopover: () => { open = false; }, addEventListener() {}, contains: () => false });
  const document = listening({ getElementById: (id) => (id === 'all-pages' ? shown : null) });
  start('initSheet', { document, window: listening() });
  for (const [target, stays] of [[standing(['.sheet']), true], [standing(['[popovertarget]']), true], [standing(['main']), false]]) {
    open = true;
    document.on.focusin({ target });
    assert.equal(open, stays);
  }
});

/* A tap on the dimmed page closed the sheet and pressed what lay under the
   finger as well: a link to WhatsApp, another page, a filter. */
test('while the sheet is open nothing behind it can be pressed', () => {
  assert.match(phone, /\nhtml:has\(\.sheet:popover-open\) :is\(\.site-header, main, \.site-footer, \.consent__inner\) \{ pointer-events: none; \}/);
});

/* One turn of the phone left the long page behind. */
test('a phone that is turned on its side and back has its folds as they were', () => {
  const turn = (supports) => {
    const folds = [{ open: true }, { open: false }, { open: false }].map((f) => ({ ...f, contains: () => false }));
    const PHONE = listening({ matches: true });
    const document = listening({ querySelectorAll: () => folds, getElementById: () => null });
    start('initFolds', { document, PHONE, window: listening({ CSS: { supports: () => supports } }), location: { pathname: '/work', hash: '' } }, ['named']);
    const states = [];
    for (const matches of [false, true]) {
      PHONE.matches = matches;
      PHONE.on.change?.();
      states.push(folds.map((f) => f.open));
    }
    return states;
  };
  // The stylesheet shows what is closed on a wide window, and nothing has to be opened.
  assert.deepEqual(turn(true), [[true, false, false], [true, false, false]]);
  assert.deepEqual(turn(false), [[true, true, true], [true, false, false]]);
});

test('a link on the page opens the one thing it names, not everything in a section', () => {
  const job = [{ open: false }, { open: false }];
  const target = { li: { matches: () => false, contains: (f) => f === job[1] }, section: { matches: (of) => of === 'main, section', contains: () => true } };
  job.forEach((f) => { f.contains = () => false; });
  const follow = (to) => {
    job.forEach((f) => { f.open = false; });
    const document = listening({ querySelectorAll: () => job, getElementById: (id) => target[id] });
    start('initFolds', { document, PHONE: listening({ matches: true }), window: listening(), location: { pathname: '/work', hash: '' } }, ['named']);
    document.on.click({ target: { closest: () => ({ pathname: '/work', hash: `#${to}` }) } });
    return job.map((f) => f.open);
  };
  assert.deepEqual(follow('li'), [false, true]);
  assert.deepEqual(follow('section'), [false, false]);
});

/* "All certificates" opens rows that stand before it. The keyboard went on
   after the list and past every one of them. */
test('the rows a long list had left out take the focus once they are shown', () => {
  const row = (shown) => ({ getClientRects: () => (shown ? [{}] : []), focus(how) { focused.push([this, how]); } });
  const focused = [];
  const list = [row(true), row(true), row(false), row(false)];
  const more = listening({ open: false, previousElementSibling: { children: list } });
  const summary = listening({ parentElement: more });
  start('initRows', { document: { querySelectorAll: (of) => (of === '.more-rows > summary' ? [summary] : []) } });
  summary.on.click();
  assert.deepEqual(focused, [], 'before they are there');
  more.open = true;
  more.on.toggle();
  assert.deepEqual(focused, [[list[2], { preventScroll: true }]]);
  assert.equal(list[2].tabIndex, -1);
  // Closing the list leaves the focus where it is.
  summary.on.click();
  more.open = false;
  more.on.toggle();
  assert.equal(focused.length, 1);
});

test('the dark mode switch of the sheet appears with the script, and says which way it stands', () => {
  const button = (role) => listening({ role, hidden: role === 'switch', state: {}, getAttribute: (name) => (name === 'role' ? role : null), setAttribute(name, value) { this.state[name] = value; }, querySelector: () => null });
  const [head, inSheet] = [button(null), button('switch')];
  const stored = {};
  const root = { dataset: {} };
  const page = { root, KEY: 'nt-theme', document: { querySelectorAll: (of) => (of === '.theme-toggle' ? [head, inSheet] : []) }, localStorage: { setItem: (key, value) => { stored[key] = value; } } };
  start('initTheme', page, ['currentTheme']);
  assert.equal(inSheet.hidden, false);
  assert.equal(inSheet.state['aria-checked'], 'false', 'the site opens by day');
  inSheet.on.click();
  assert.deepEqual([root.dataset.theme, stored['nt-theme'], inSheet.state['aria-checked']], ['dark', 'dark', 'true']);
  head.on.click();
  assert.deepEqual([root.dataset.theme, inSheet.state['aria-checked']], ['light', 'false'], 'both buttons say the same');
});

/* Rules nobody would look for until they are gone. Each was taken out once,
   and every test stayed green: a phone without its tab bar, a sheet that
   never opens, a laptop with a tab bar. */
test('the rules the phone stands on are there, and a laptop has none of them', () => {
  const layout = sheet('layout');
  const narrow = layout.split('\n@media (max-width: 767px) {')[1].split('\n}')[0];
  assert.match(layout.split('\n.mobile-tabs {')[1].split('}')[0], /display: none;/);
  assert.match(narrow, /\n {2}\.mobile-tabs \{ display: flex; \}/);
  assert.match(narrow, /\n {2}\.site-nav \{ display: none; \}/);
  assert.match(rule('.sheet:popover-open'), /display: block;[^}]*position: fixed;/);
  assert.match(rule('.header__chat'), /display: grid;/);
  assert.match(rule('.fold--title > summary'), /position: absolute;[^}]*inset-inline: 0;/);
  // "The result comes before how it is built" is an order among the children of a grid.
  assert.match(sheet('detail').split('\n.detail {')[1].split('}')[0], /display: grid;/);
  // The script and the stylesheets call the same window a phone.
  assert.match(readFileSync('assets/js/main.js', 'utf8'), /const PHONE = window\.matchMedia\('\(max-width: 767px\)'\);/);
});

/* Out of the layout of every window until the phone sheet gives it a place: a
   line and three pictures written for the phone were in no window at all. */
test('what is written for a phone is laid out on one', () => {
  assert.match(phone, /\np\.only-phone, img\.only-phone \{ display: block; \}/);
  const later = ['components', 'gallery', 'detail', 'responsive'].map(sheet).join('\n') + phone;
  const seen = new Set();
  for (const { at, doc } of everyPage) {
    for (const [, tag, classes] of doc.matchAll(/<(\w+)\b[^>]*? class="([^"]*\bonly-phone\b[^"]*)"/g)) {
      if (seen.has(tag + classes)) continue;
      seen.add(tag + classes);
      const own = classes.split(' ').filter((name) => name !== 'only-phone');
      assert.ok(['p', 'img'].includes(tag) || own.some((name) => new RegExp(`\\n[^{}]*\\.${name}(?![\\w-])[^{} ]* \\{[^}]*display: (?!none)`).test(later)), `${at}: <${tag} class="${classes}">`);
    }
  }
  assert.ok(seen.size >= 8, [...seen].join(' | '));
});

/* In the Arabic pages the angle of a fold lost to a rule of a wider sheet and
   stood square: one drawing for both directions, and no second one to lose to. */
test('the angle that opens a fold is drawn once for both languages', () => {
  for (const name of ['layout', 'components', 'chat', 'rtl', 'detail']) assert.ok(!/summary::after \{[^}]*transform: rotate/.test(sheet(name)), name);
  assert.match(phone, /\n:is\(details\[open\] > summary, [^{]*\)::after \{ margin-block-start: 4px; rotate: 225deg; \}/);
  // The arrow of a contact row is a letter on a wide screen, turned for Arabic,
  // and an angle on a phone: the turned letter may not weigh more than the angle.
  assert.match(sheet('rtl'), /\n:where\(\[dir='rtl'\]\) \.linklist a::after \{ content: '←'; \}/);
  assert.ok(!/\[dir='rtl'\][^{,]*::(?:after|before)[^{]*\{[^}]*content:/.test(sheet('rtl').replaceAll(":where([dir='rtl'])", '')));
});

/* 360px is the width of most Android phones, and there the two English buttons
   stood one under the other: a row of the first screen for nothing. */
test('the two buttons of a hero share a row on a phone 360px wide', () => {
  assert.match(phone, /\n\.hero \.hero__actions \.btn \{[^}]*padding-inline: min\(var\(--space-4\), 2\.6vw\); font-size: min\(var\(--t-text\), 4vw\); \}/);
});

/* On a service page the picture of a site stood over its words, in a corner of
   an empty line, once it was shown at all. */
test('the picture of a site stands beside its words on a service page', () => {
  assert.match(phone, /\n#work \.card:has\(> img\) \{ display: grid; grid-template-columns: \d+px minmax\(0, 1fr\); /);
  assert.match(phone, /\n#work \.card > img \{ grid-row: 1 \/ span 4; /);
});

/* ------------------------------------------------ what a reviewer tripped on */

const day = () => sheet('tokens').split(":root[data-theme='dark'] {")[0];
const night = () => sheet('tokens').split(":root[data-theme='dark'] {")[1];

/* The tab bar took on the colours of every picture that passed under it, and
   the cookie row on it had a ground of its own: two pieces, one of them dirty.
   At night its two buttons were darker than the row, like holes in it. */
test('the tab bar and the cookie row on it are one solid piece, by day and by night', () => {
  assert.match(phone, /\n:is\(\.site-header, \.mobile-tabs\) \{ background: var\(--panel\); -webkit-backdrop-filter: none; backdrop-filter: none; \}/);
  assert.match(rule('.consent__inner'), /background: var\(--panel\);/);
  // Where a pixel of the page is not a whole pixel of the screen (most Androids), two edges that only touch let a line of the page through.
  assert.match(rule('.consent'), /inset-block-end: calc\(var\(--tabs\) - 1px \+ env\(safe-area-inset-bottom, 0px\)\);/, 'the row reaches under the tab bar');
  assert.match(rule('.consent__button'), /background: var\(--raised\);/);
  assert.match(phone, /\n:root:has\(\.consent:not\(\[hidden\]\)\) \.mobile-tabs \{ border-color: transparent; \}/);
  const [button, row] = ['raised', 'panel'].map((name) => light(colour(token(night(), name))));
  assert.ok(button > row, 'at night a button is lighter than what it stands on');
});

test('the dark mode switch can be seen while it is off', () => {
  const track = colour(rule('.switch').match(/background: (#[0-9a-f]{6});/i)[1]);
  const knob = colour('#ffffff');
  const row = colour(token(day(), 'raised'));
  for (const [what, ratio] of [['the track on its row', contrast(track, row)], ['the knob on its track', contrast(knob, track)]]) assert.ok(ratio >= 3, `${what}: ${ratio.toFixed(2)}`);
});

/* An iPhone held sideways: the page asks for the whole screen, and the first
   letters of every line went under the island. */
test('the text of a page keeps clear of what is cut out of the screen', () => {
  const edges = ['env(safe-area-inset-left, 0px)', 'env(safe-area-inset-right, 0px)'];
  for (const [name, css] of [['tokens', sheet('tokens')], ['phone', phone]]) {
    const gutter = css.match(/\n\s*--gutter: (max\([^;]+\));/)?.[1] ?? '';
    for (const edge of edges) assert.ok(gutter.includes(edge), `${name}: ${gutter}`);
  }
  for (const edge of edges) assert.ok(sheet('layout').split('\n.consent {')[1].split('}')[0].includes(edge), `the cookie card: ${edge}`);
});

/* On a phone held sideways the steps stood in two columns, and the line that
   joins them ran from the first to the third. */
test('the line that joins the steps has one column to run down', () => {
  assert.match(rule('.steps--row'), /grid-template-columns: minmax\(0, 1fr\);/);
});

/* The name stands under the picture, and the alt text of the picture says it
   again: a shelf of links took twice as long by ear. */
test('a link says its name once, though it has a picture and the name beside it', () => {
  let found = 0;
  for (const { at, doc } of everyPage) {
    for (const [, inside] of doc.matchAll(/<(?:a|span)\b[^>]*class="(?:shot|logos__logo)"[^>]*>([\s\S]*?)<\/(?:a|li)>/g)) check(at, inside);
    for (const [, inside] of doc.matchAll(/<p class="hero__note hero__note--after">[^<]*<a [^>]*>([\s\S]*?)<\/a>/g)) check(at, inside);
  }
  function check(at, inside) {
    const pictures = [...inside.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    if (!pictures.length) return;
    const words = unescape(inside.replace(/<span class="visually-hidden">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '')).trim();
    for (const picture of pictures) {
      assert.match(picture, / alt="[^"]+"/, at);
      assert.equal(picture.includes(' aria-hidden="true"'), words.length > 0, `${at}: "${words}" ${picture}`);
    }
    found += 1;
  }
  assert.ok(found > 100, `${found} links with a picture`);
});

test('no line of an English heading ends on a lone I', () => {
  const headings = everyPage.filter(({ lang }) => lang === 'en').flatMap(({ at, doc }) => [...doc.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => [at, unescape(m[1].replace(/<[^>]+>/g, ''))]));
  assert.ok(headings.some(([, text]) => /\bI\u00a0/.test(text)), 'no heading has one, so this proves nothing');
  for (const [at, text] of headings) assert.ok(!/\bI /.test(text), `${at}: "${text}"`);
  // The title of the page keeps its plain space.
  assert.ok(!pageOf('showcase', 'en').match(/<title>[^<]*<\/title>/)[0].includes('\u00a0'));
});

test('every status a page shows has a look of its own, and the sheet that gives it', () => {
  const looks = sheet('gallery');
  const shown = new Set();
  for (const { at, doc } of everyPage) {
    const here = [...doc.matchAll(/class="status status--([\w-]+)/g)].map((m) => m[1]);
    if (here.length) assert.match(doc, /href="\/assets\/css\/gallery\.css\?v=/, at);
    here.forEach((status) => shown.add(status));
  }
  for (const status of shown) assert.ok(looks.includes(`\n.status--${status} {`), status);
  assert.ok(shown.has('concept'));
});

/* The row of filters ended exactly at the edge of an iPhone, and nothing said
   that two more stood behind it. */
test('where the filters go on past the edge, one of them is cut by it', () => {
  /** The room inside a filter, once the row is laid out with words this wide. */
  const lay = (words, { position = 'sticky', width = 390, rtl = false } = {}) => {
    let room = 14;
    const gap = 6;
    const at = (i) => words.slice(0, i).reduce((x, w) => x + w + 2 * room + gap, 20);
    const button = (i) => ({ dataset: { filter: 'x' }, setAttribute() {}, getBoundingClientRect: () => {
      const [from, to] = [at(i), at(i) + words[i] + 2 * room];
      return rtl ? { left: width - to, right: width - from, width: to - from } : { left: from, right: to, width: to - from };
    } });
    const buttons = words.map((_, i) => button(i));
    const bar = listening({
      style: { setProperty: (name, value) => { assert.equal(name, '--room'); room = parseFloat(value); } },
      querySelectorAll: () => buttons, getBoundingClientRect: () => ({ top: 300, bottom: 357, left: 0, right: width, width }),
      get scrollWidth() { return at(words.length) + 32; }, clientWidth: width,
    });
    const page = { document: listening({ querySelector: () => bar, querySelectorAll: () => [], getElementById: () => null, fonts: { ready: { then() {} } } }), window: listening(), location: { hash: '' }, getComputedStyle: () => ({ position, scrollPaddingLeft: '20px', scrollPaddingRight: '32px' }) };
    start('initFilters', page, ['named', 'slideTo']);
    assert.equal(bar.hidden, false);
    const cut = buttons.map((b) => b.getBoundingClientRect()).map((b) => (Math.min(b.right, width) - Math.max(b.left, 0)) / b.width).filter((seen) => seen > 0 && seen < 1);
    return { room, cut };
  };
  for (const rtl of [false, true]) {
    for (const width of [320, 360, 375, 390, 393, 412, 430]) {
      for (const words of [[40, 60, 75, 65, 80, 90], [52, 48, 61, 70, 58, 96, 40], [34, 82, 77, 91, 66]]) {
        const { cut } = lay(words, { width, rtl });
        assert.ok(cut.some((seen) => seen >= 0.3 && seen <= 0.8), `${width}, ${words}, ${rtl ? 'rtl' : 'ltr'}: ${cut.map((c) => c.toFixed(2))}`);
      }
    }
  }
  // Three short ones fit, and a laptop breaks the line: nothing to widen.
  assert.equal(lay([40, 40, 40]).room, 14);
  assert.equal(lay([40, 60, 75, 65, 80, 90], { position: 'static' }).room, 14);
});

test('a page wider than its phone, zoomed in until the tabs collide, keeps the word of the tab it is on', () => {
  assert.match(phone, /\n@media \(max-width: 270px\) \{\n {2}\.mobile-tabs \.tab:not\(\[aria-current\], \.is-here\) span \{ position: absolute; clip-path: inset\(50%\); inline-size: 1px; block-size: 1px; overflow: hidden; \}\n\}/);
});
