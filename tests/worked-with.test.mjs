/**
 * The logos of the companies and clients he has worked with: a strip that
 * moves by, right under the hero of the home page and at the head of the
 * footer of every page.
 *
 * He chose who is on it. The heading claims "worked with" and no more, because
 * employers, clients and one person stand side by side, and each logo leads to
 * the page of this site that says what he did there.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadDb, workedWithProblems } from '../scripts/lib/load.mjs';
import { imageSize } from '../scripts/lib/image-size.mjs';
import { buildSite, pageFile, sitePages } from '../scripts/lib/site.mjs';
import { LANGS, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildLlmsTxt, buildLlmsFullTxt } from '../scripts/lib/llms.mjs';
import { alessaProblems } from '../scripts/lib/gates.mjs';
import { initLogos } from '../assets/js/logos.js';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-12-29T00:00:00+03:00' } };
const files = buildSite(db);

const nameIn = (w, lang) => (typeof w.name === 'string' ? w.name : w.name[lang]);
const strip = (lang) => files.get(pageFile('', lang)).split('id="worked-with"')[1]?.split('</section>')[0] ?? '';
/** Each logo of a strip, by the id of its entry. Every one says its place in the row, which is what sets its start. */
const logosIn = (html, at) => {
  const found = [...html.matchAll(/<li class="logos__item" style="--i:(\d+)">([\s\S]*?)<\/li>/g)];
  assert.deepEqual(found.map((m) => Number(m[1])), db.workedWith.map((_, i) => i), `${at}: a logo for each entry, in their order`);
  assert.ok(html.includes(`<ul class="logos__row" style="--n:${db.workedWith.length}">`), `${at}: the row says how many there are`);
  return new Map(db.workedWith.map((w, i) => [w.id, found[i][2]]));
};
const items = (lang) => logosIn(strip(lang), lang);
/** Every page of the site in both languages, the 404 pages with them, as [file, html, lang]. */
const everyPage = LANGS.flatMap((lang) => [...sitePages(db), '404'].map((page) => [pageFile(page, lang), files.get(pageFile(page, lang)), lang]));
const footerOf = (html) => html.split('<footer class="site-footer">')[1]?.split('</footer>')[0] ?? '';
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const pictures = (html) => [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);

test('the home page shows who he has worked with, the newest first', () => {
  // Who he works with now, the clients of his own work, the latest first, then his employers by the month they ended.
  assert.deepEqual(db.workedWith.map((w) => w.id), ['alessa', 'khiot', 'alaa-tofi', 'circle', 'gambit', 'dfs', 'wais', 'nexlead', 'khwarizm', 'minicodeleader']);
  for (const lang of LANGS) {
    assert.ok(strip(lang).includes(`<h2>${db.copy[lang].home.workedWithTitle}</h2>`), `${lang}: the heading`);
    for (const [id, html] of items(lang)) {
      const name = nameIn(db.workedWith.find((w) => w.id === id), lang);
      assert.equal(text(html).trim(), name, `${lang}/${id}: the name is printed under the logo, once`);
    }
  }
});

test('every logo is drawn on the same canvas, three pixels to each it is shown at', () => {
  const named = db.workedWith.flatMap((w) => Object.values(w.images));
  for (const file of named) assert.deepEqual(imageSize(readFileSync(file)), [288, 192], file);
  // A logo that is no longer named is not left behind.
  assert.deepEqual(readdirSync('assets/img/logos').map((f) => `assets/img/logos/${f}`).sort(), [...named].sort());

  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const w = db.workedWith.find((x) => x.id === id);
      const tags = pictures(html);
      assert.deepEqual(tags.map((t) => t.match(/ src="\/([^"]+)"/)[1]), [w.images.light, w.images.dark].filter(Boolean), `${lang}/${id}`);
      const alt = db.copy[lang].ui.logoOf.replace('{name}', nameIn(w, lang));
      // The name stands under it, so the drawing is not read out as well.
      for (const tag of tags) assert.ok(tag.includes(` alt="${alt}" aria-hidden="true" width="96" height="64" `), `${lang}/${id}: ${tag}`);
    }
  }
});

test('a logo with a drawing for each theme shows one of them at a time', () => {
  const css = readFileSync('assets/css/logos.css', 'utf8');
  assert.match(css, /\n\.logos__img--dark \{ display: none; \}/);
  assert.match(css, /\n {2}:root\[data-theme='dark'\] \.logos__img--light \{ display: none; \}/);
  assert.match(css, /\n {2}:root\[data-theme='dark'\] \.logos__img--dark \{ display: block; \}/);

  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const [first, second] = pictures(html);
      const pair = Boolean(db.workedWith.find((w) => w.id === id).images.dark);
      assert.equal(first.includes('logos__img--light'), pair, `${lang}/${id}: a logo with one drawing is never hidden`);
      assert.equal(Boolean(second), pair, `${lang}/${id}`);
      if (pair) assert.ok(second.includes('logos__img--dark'), `${lang}/${id}: ${second}`);
    }
  }
});

test('a logo leads to the page that says what he did there, and that page names it', () => {
  const fileAt = new Map(LANGS.flatMap((lang) => sitePages(db).map((page) => [pagePath(page, lang), pageFile(page, lang)])));
  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const w = db.workedWith.find((x) => x.id === id);
      const [, to] = html.match(/<a class="logos__logo" href="([^"]+)">/) ?? [];
      assert.equal(Boolean(to), Boolean(w.proof), `${lang}/${id}`);
      if (!to) continue;
      const [address, role] = to.split('#');
      assert.ok(fileAt.has(address), `${lang}/${id}: ${address} is not a page`);
      let there = files.get(fileAt.get(address));
      // An employer leads to the role itself, not to the top of a long page.
      assert.equal(Boolean(role), w.proof.kind === 'job', `${lang}/${id}`);
      if (role) there = there.split(`<li id="${role}" `)[1].split('<li id="')[0];
      assert.ok(text(there).includes(nameIn(w, lang)), `${lang}/${id}: ${to} does not name it`);
    }
  }
});

/* Nothing about this work has a page yet, and he asked for the logo alone. */
test('Alessa and Khiot are a logo and a name, with nothing to open', () => {
  assert.deepEqual(db.workedWith.filter((w) => w.proof === undefined).map((w) => w.id), ['alessa', 'khiot']);
  for (const lang of LANGS) for (const id of ['alessa', 'khiot']) assert.ok(!/<a |href=/.test(items(lang).get(id)), `${lang}/${id}`);
});

/* He works with Alessa now, and asked for the logo. The rest of the old rule
   stands: no page, no figure and no product is tied to it, and the name with
   "Group" in it is one he calls wrong. The word in the drawing is the drawing. */
test('Alessa stands among the logos, and nowhere else on the site', () => {
  for (const [file, html] of files) {
    if (file.endsWith('.html')) assert.deepEqual(alessaProblems(html), [], file);
    else if (/\.(json|xml)$/.test(file)) assert.ok(!/alessa|العيسى/i.test(html), file);
  }
  for (const lang of LANGS) {
    const line = `${db.copy[lang].home.workedWithTitle}: `;
    for (const text of [buildLlmsTxt(db, lang), buildLlmsFullTxt(db, lang)]) {
      assert.ok(!/alessa|العيسى/i.test(text.split('\n').filter((l) => !l.startsWith(line)).join('\n')), `${lang}: outside the line of names`);
      assert.ok(!/alessa group|العيسى غروب|مجموعة العيسى/i.test(text), lang);
    }
  }
  const { workedWith, ...rest } = loaded;
  assert.ok(!/alessa|العيسى/i.test(JSON.stringify(rest)), 'in the data, only the entry of the logo names it');
  assert.deepEqual(workedWith.find((w) => w.id === 'alessa').name, { en: 'Alessa', ar: 'العيسى' });

  // And the check that holds the pages to it does fail.
  const logos = '<ul class="logos__row" style="--n:1">\n<li><img alt="Logo of Alessa"></li></ul>';
  assert.deepEqual(alessaProblems(`<main><p>Smart Scanner</p>${logos}</main>`), []);
  assert.match(alessaProblems(`<main><p>Built for Alessa</p>${logos}</main>`)[0], /outside the logos/);
  assert.match(alessaProblems(`<main><p>مع العيسى</p>${logos}</main>`)[0], /outside the logos/);
  assert.match(alessaProblems('<ul class="logos__row"><li><img alt="Alessa Group"></li></ul>')[0], /"Alessa Group"/);
});

/* ------------------------------------------------------------ the footer */

test('the footer of every page opens with the same logos, said and linked as on the home page', () => {
  assert.ok(everyPage.length > 100 && everyPage.every(([, html]) => html), `${everyPage.length} pages`);
  for (const [file, html, lang] of everyPage) {
    const footer = footerOf(html);
    const at = `${file}: the footer`;
    assert.ok(text(footer).trim().startsWith(db.copy[lang].home.workedWithTitle), `${at} says what the logos are, first`);
    // A line of the footer and not a heading of the page.
    assert.ok(!/<h\d/.test(footer), at);
    const there = logosIn(footer, at);
    const home = items(lang);
    for (const [id, logo] of there) {
      assert.deepEqual(pictures(logo), pictures(home.get(id)).map((tag) => tag.replace(' aria-hidden="true"', '')), `${at}/${id}: the same drawings, with the same words for them`);
      assert.equal(logo.match(/ href="([^"]+)"/)?.[1], home.get(id).match(/ href="([^"]+)"/)?.[1], `${at}/${id}`);
      // Smaller here: the drawing speaks, and its alt text names it.
      assert.equal(text(logo).trim(), '', `${at}/${id}`);
    }
  }
});

/* ------------------------------------------------------------ the motion */

test('the strip is one list in the page, and moves only where a script can stop it', () => {
  const css = readFileSync('assets/css/logos.css', 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // Everything that moves is inside the one block for visitors who have not asked for less motion, and needs scripts.
  const [still, moving] = rules.split('@media screen and (prefers-reduced-motion: no-preference) {');
  assert.ok(moving, 'the motion has a block of its own');
  assert.ok(!/animation|@keyframes/.test(still), 'nothing moves outside it');
  assert.match(moving, /\.js \.logos:not\(\.is-still\) \.logos__item \{[^}]*animation: logos-pass [^;]*linear infinite paused;/);
  assert.match(moving, /\.js \.logos\.is-live:not\(\.is-still, \.is-paused\) \.logos__item \{ animation-play-state: running; \}/);
  assert.ok(!/\b(left|right)\b/.test(rules), 'no physical side: the Arabic strip is the mirror of the English one');
  assert.match(rules, /\[dir='rtl'\] \.logos \{ --dir: -1; \}/);

  for (const [file, html, lang] of everyPage) {
    const strips = html.split('<div class="logos').slice(1);
    const home = /^(en\/)?index\.html$/.test(file);
    assert.equal(strips.length, home ? 2 : 1, `${file}: one strip in the footer, one more on the home page`);
    // Each has a button beside the words above it, where it covers no logo.
    // It ships hidden: without the script nothing moves, and a button would do nothing.
    const button = `<button class="logos__pause" type="button" data-logos-pause aria-pressed="false" aria-label="${db.copy[lang].ui.pauseLogos}" hidden></button>`;
    const title = db.copy[lang].home.workedWithTitle;
    assert.equal(html.split('data-logos-pause').length - 1, strips.length, file);
    assert.ok(footerOf(html).replace(/>\s+</g, '><').includes(`<p>${title}</p>${button}</div>`), `${file}: the button of the footer`);
    if (home) assert.ok(strip(lang).replace(/>\s+</g, '><').includes(`<h2>${title}</h2>${button}</div>`), `${file}: the button of the section`);
    assert.ok(html.includes('/assets/css/logos.css?v='), `${file}: the stylesheet`);
  }
});

/* A stand-in for the page, with what logos.js touches and nothing more. */
function page({ reduce = false, observer = true, strips = 2 } = {}) {
  const on = (o) => Object.assign(o, { heard: {}, addEventListener(type, f) { (o.heard[type] ??= []).push(f); }, say(type, event = {}) { (o.heard[type] ?? []).forEach((f) => f({ ...event })); } });
  const make = () => {
    const classes = new Set();
    const attrs = { 'aria-pressed': 'false' };
    const button = on({ hidden: true, setAttribute: (k, v) => { attrs[k] = v; }, attrs });
    const row = on({ contains: (x) => x?.row === row });
    return on({ classes, classList: { toggle: (c, yes) => (yes ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) }, button, row, querySelector: () => row });
  };
  const all = Array.from({ length: strips }, make);
  const query = on({ matches: reduce });
  const seen = [];
  const win = { matchMedia: () => query, ...(observer && { IntersectionObserver: class { constructor(f) { this.f = f; seen.push(this); } observe(el) { (this.els ??= []).push(el); } } }) };
  return { doc: { querySelectorAll: (s) => (s === '[data-logos]' ? all : all.map((x) => x.button)) }, win, all, query, look: (el, isIntersecting) => seen[0].f([{ target: el, isIntersecting }]) };
}

test('a strip moves while it is on screen, and its button stops every strip of the page', () => {
  const { doc, win, all, look } = page();
  initLogos(doc, win);
  const [first, second] = all;
  assert.deepEqual([...first.classes], [], 'nothing runs before it is seen');
  assert.equal(first.button.hidden, false, 'what moves can be stopped');
  look(first, true);
  assert.deepEqual([...first.classes], ['is-live']);
  look(first, false);
  assert.deepEqual([...first.classes], []);

  second.button.say('click');
  for (const s of all) {
    assert.ok(s.classes.has('is-paused'));
    assert.equal(s.button.attrs['aria-pressed'], 'true');
  }
  first.button.say('click');
  for (const s of all) {
    assert.ok(!s.classes.has('is-paused'));
    assert.equal(s.button.attrs['aria-pressed'], 'false');
  }

  // A browser that cannot tell what is on screen still shows it move.
  const old = page({ observer: false });
  initLogos(old.doc, old.win);
  assert.ok(old.all.every((s) => s.classes.has('is-live')));
  // A page without a strip is left alone.
  assert.doesNotThrow(() => initLogos(page({ strips: 0 }).doc, win));
});

test('a visitor who asked for less motion is offered no button, and is believed when that changes', () => {
  const { doc, win, all, query } = page({ reduce: true });
  initLogos(doc, win);
  assert.ok(all.every((s) => s.button.hidden));
  query.matches = false;
  query.say('change');
  assert.ok(all.every((s) => !s.button.hidden));
});

/* A logo that is moving cannot be followed with the keyboard: the one that has
   focus may be out of sight. The row then stands still and scrolls to it. */
test('the row stands still for a visitor on the keyboard, and not for a click', () => {
  const { doc, win, all: [strip] } = page();
  initLogos(doc, win);
  const logo = (visible) => ({ row: strip.row, matches: () => visible, shown: 0, scrollIntoView() { this.shown += 1; } });

  const clicked = logo(false);
  strip.row.say('focusin', { target: clicked });
  assert.ok(!strip.classes.has('is-still'), 'a click must not move the logo from under the pointer');
  assert.equal(clicked.shown, 0);

  const tabbed = logo(true);
  strip.row.say('focusin', { target: tabbed });
  assert.ok(strip.classes.has('is-still'));
  assert.equal(tabbed.shown, 1);
  strip.row.say('focusout', { relatedTarget: logo(true) });
  assert.ok(strip.classes.has('is-still'), 'still on the row');
  strip.row.say('focusout', { relatedTarget: null });
  assert.ok(!strip.classes.has('is-still'));
});

test('the loader refuses a logo it cannot print', () => {
  const problems = (change) => {
    const rows = structuredClone(loaded.workedWith);
    return workedWithProblems(change(rows) ?? rows, loaded);
  };
  assert.deepEqual(problems(() => {}), []);
  assert.match(problems(() => ({}))[0], /worked-with\.json: expected an array/);
  assert.match(problems((r) => { r[1].id = 'Khiot Co'; })[0], /an id is lowercase/);
  assert.match(problems((r) => { r[2].id = 'khiot'; })[0], /"khiot" is used twice/);
  assert.match(problems((r) => { r[1].name = { en: 'Khiot' }; })[0], /\(khiot\): "name" .*"en" and "ar"/);
  assert.match(problems((r) => { delete r[1].images.light; })[0], /\(khiot\): "images\.light"/);
  assert.match(problems((r) => { r[1].images.dark = 'assets/img/showcase/khiot.webp'; })[0], /\(khiot\): "images\.dark" .*assets\/img\/logos/);
  assert.match(problems((r) => { r[3].proof = { kind: 'project', id: 'gone' }; })[0], /\(circle\): the proof project "gone"/);
  assert.match(problems((r) => { r[3].proof = { kind: 'client', id: 'circle' }; })[0], /\(circle\): the proof client "circle"/);
});

test('llms.txt names them too, in the same order', () => {
  for (const lang of LANGS) {
    const line = `${db.copy[lang].home.workedWithTitle}: ${db.workedWith.map((w) => nameIn(w, lang)).join(', ')}.`;
    assert.ok(buildLlmsTxt(db, lang).split('\n').includes(line), line);
  }
});
