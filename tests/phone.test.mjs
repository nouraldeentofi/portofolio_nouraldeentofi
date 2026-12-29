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
import { detailPages, servicePages } from '../scripts/lib/details.mjs';
import { ICONS, icon } from '../scripts/lib/icons.mjs';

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
    const list = sheet.match(/<ul class="sheet__pages"[\s\S]*?<\/ul>/)[0];
    assert.deepEqual(hrefs(list), PAGES.map((p) => pagePath(p, lang)), at);
    assert.deepEqual(words(list), PAGES.map((p) => nav[p || 'home']), at);
    assert.match(sheet, /<button class="sheet__close" type="button" popovertarget="all-pages" popovertargetaction="hide" aria-label="[^"]+">/, at);
  }
});

test('the sheet holds the three ways to reach him, the other language and the dark mode', () => {
  const { profile } = db;
  for (const { lang, at, doc } of everyPage) {
    const { sheet } = frame(doc);
    const chat = whatsappUrl(profile, db.copy[lang].contact.whatsappText);
    const reach = sheet.match(/<ul class="sheet__reach"[\s\S]*?<\/ul>/)[0];
    // The order of every other page: WhatsApp leads on the Arabic ones, email on the English ones.
    const [first, second] = lang === 'ar' ? [chat, `mailto:${profile.email}`] : [`mailto:${profile.email}`, chat];
    assert.deepEqual(hrefs(reach).map(unescape), [first, second, `tel:${profile.phone}`], at);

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

  const onPhone = two();
  run(code, { phone: true, hash: '', folds: onPhone });
  assert.deepEqual(onPhone.map((f) => f.open), [false, false]);

  const onLaptop = two();
  run(code, { phone: false, hash: '', folds: onLaptop });
  assert.deepEqual(onLaptop.map((f) => f.open), [true, true]);

  // The logo of an employer leads to the role: what he did there is open when it is reached.
  const asked = two();
  run(code, { phone: true, hash: '#khwarizm-frontend', folds: asked, byId: { 'khwarizm-frontend': { contains: (f) => f === asked[1] } } });
  assert.deepEqual(asked.map((f) => f.open), [false, true]);

  // An address nobody can read is no reason to leave them all open.
  const broken = two();
  run(code, { phone: true, hash: '#%E0%A4%A', folds: broken });
  assert.deepEqual(broken.map((f) => f.open), [false, false]);
});

/* An employer scrolls through the jobs first: what each was, where and when is
   always in view, and so are the first two things he did in the two newest.
   The two newest recommendations are told in full. */
test('on the experience page a fold never hides whose a job or a recommendation is, nor how the newest jobs begin', () => {
  for (const lang of LANGS) {
    const doc = files.get(pageFile('work', lang));
    const jobs = doc.split('<li id="').slice(1).map((part) => part.split('\n  </li>')[0]).filter((part) => part.includes('timeline__'));
    assert.equal(jobs.length, db.experience.length, lang);
    const { jobMore, jobRest } = db.copy[lang].work;
    const lines = (html) => html.match(/<ul class="timeline__bullets">([\s\S]*?)<\/ul>/)?.[1].match(/<li>/g).length ?? 0;
    jobs.forEach((job, i) => {
      const { id, bullets } = db.experience[i];
      const [[label, inside]] = foldsOf(job);
      const outside = job.split('<details')[0];
      assert.ok(label.startsWith(i < 2 ? jobRest : jobMore), `${lang}: ${id}: "${label}"`);
      assert.ok(outside.includes('timeline__period') && outside.includes('timeline__role') && outside.includes('timeline__org'), `${lang}: ${id} hides what it was`);
      assert.deepEqual([lines(outside), lines(inside)], i < 2 ? [2, bullets[lang].length - 2] : [0, bullets[lang].length], `${lang}: ${id}`);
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
   a phone shows. */
test('a phone shows the newest certificates and the first accounts, and the rest on a tap', () => {
  assert.match(phone, /\n\.creds--grid:has\(\+ \.more-rows:not\(\[open\]\)\) > :nth-child\(n \+ 5\),\n/);
  assert.match(phone, /\n\.linklist--grid:has\(\+ \.more-rows:not\(\[open\]\)\) > :nth-child\(n \+ 5 of :not\(\.linklist__direct\)\) \{ display: none; \}/);
  for (const lang of LANGS) {
    const { work, contact } = db.copy[lang];
    const certificates = sectionOf(pageOf('work', lang), 'credentials');
    assert.deepEqual(restOf(certificates), [work.allCertificates], lang);
    assert.equal(certificates.match(/<li class="cred"/g).length, db.credentials.filter((x) => x.kind === 'certification').length, lang);

    const links = sectionOf(pageOf('contact', lang), 'links');
    assert.deepEqual(restOf(links), [contact.allProfiles, contact.allPlatforms], lang);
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
      assert.ok(!folds.some(([, inside]) => inside.includes('detail__steps') || inside.includes('detail__outcome')), `${lang}/${d.page}: the steps or the result fold`);
      assert.equal(folds[1][0], `${ui.details}: ${ui.canvasCaption}`, `${lang}/${d.page}`);
    }
  }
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

/* A window that was a phone and is wide now (a tablet turned on its side)
   keeps the label of a fold that is closed: it is the only way to open it. */
test('a wide window shows no trace of a fold, unless the fold is closed', () => {
  const layout = sheet('layout');
  const wide = layout.split('@media (min-width: 768px), print {').slice(1).map((part) => part.split('\n}')[0]).join('\n');
  assert.match(wide, /\.fold\[open\] > summary \{ display: none; \}/);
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

test('the websites page shows the same four over the way down to its list', () => {
  for (const lang of LANGS) {
    const doc = pageOf('showcase', lang);
    const jump = doc.match(/<a class="only-phone jump jump--shots" href="#sites">[\s\S]*?<\/a>/)[0];
    assert.deepEqual([...jump.matchAll(/<img src="([^"]+)" alt=""/g)].map((m) => m[1]), opening().map((s) => `/${s.images.phone}`), lang);
    assert.ok(jump.includes(db.copy[lang].ui.allSites) && doc.includes('id="sites"'), lang);
    const systems = pageOf('automation', lang);
    assert.ok(systems.includes('<a class="only-phone jump" href="#systems">') && systems.includes('id="systems"'), lang);
  }
});

/* The rest of an offer waits for a tap; the job, the example that proves it,
   the prices and every way on do not. */
test('an offer folds how he starts, and nothing a client decides by', () => {
  for (const lang of LANGS) {
    const cards = articles(sectionOf(pageOf('', lang), 'offers'));
    cards.forEach((card, i) => {
      const offer = db.copy[lang].home.offers[i];
      const [[label, inside]] = foldsOf(card);
      const open = unescape(card.replace(/<details[\s\S]*?<\/details>/g, ''));
      assert.equal(label, `${db.copy[lang].ui.offerFold}: ${offer.title}`, lang);
      assert.ok(unescape(inside).includes(offer.next), `${lang}: ${offer.id}`);
      for (const part of ['title', 'body', 'example', 'prices', 'cta']) if (offer[part]) assert.ok(open.includes(offer[part]), `${lang}: ${offer.id} folds its ${part}`);
      assert.ok(open.includes('service-links'), `${lang}: ${offer.id} folds the way to its services`);
    });
  }
});

/* On a phone a system is a row: its status, its name and what it changed. The
   words stand in the card a second time for a laptop, which shows all of it. */
test('a system on a phone says what it changed, beside the shape of its own flow', () => {
  for (const lang of LANGS) {
    const cards = articles(pageOf('automation', lang)).filter((c) => c.includes('data-filter-item'));
    assert.equal(cards.length, db.workflows.length, lang);
    for (const w of db.workflows) {
      const card = unescape(cards.find((c) => c.includes(` id="${w.id}"`)));
      const drawn = card.match(/<svg class="glyph"[\s\S]*?<\/svg>/g) ?? [];
      assert.equal(drawn.length, w.flow ? 1 : 0, `${lang}: ${w.id}`);
      const line = card.match(/<p class="system__line">([\s\S]*?)<\/p>/)?.[1];
      // The one with no page of its own keeps every word of its card, so it needs no line instead.
      assert.equal(Boolean(line), card.includes('card__foot'), `${lang}: ${w.id}`);
      if (line) assert.equal(line.replace(/<[^>]+>/g, ''), w.outcome[lang], `${lang}: ${w.id}`);
    }
    // The one he runs for a client opens with its flow across the whole row.
    assert.equal(cards.filter((c) => c.includes('<div class="cover" aria-hidden="true"><svg class="glyph"')).length, 1, lang);
  }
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
  assert.equal([...sheet('layout').matchAll(/\n@media ([^{]+) \{\n(?=(?:[^}]*\}){0,3}[^}]*\.fold)/g)].filter((m) => m[1] === '(min-width: 768px), print').length, 2);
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
